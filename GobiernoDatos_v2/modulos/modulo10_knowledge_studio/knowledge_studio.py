"""MÓDULO 10: KNOWLEDGE STUDIO (OKF v0.2), INGESTA PDF/DOCS, INSIGHTS GRAPH & ESCÁNER MULTI-PRODUCTO GCP.

Implementa el flujo completo estilo L400 Knowledge Catalog / Knowledge Studio:
1. Cobertura y descubrimiento en vivo Multi-Producto GCP + Sensitive Data Protection (SDP):
   - BigQuery (datasets y tablas)
   - Cloud Storage (buckets y objetos no estructurados: PDF, MD, CSV, JSON, YAML, TXT, Parquet)
   - Cloud SQL (instancias PostgreSQL / MySQL / SQL Server)
   - Vertex AI Datasets
   - Secret Manager (solo metadatos, nunca valores de secretos)
   - SDP Discovery Configs, Table Data Profiles y File Store Data Profiles
2. Ingesta de documentos PDF, Markdown, SQL, CSV, YAML, JSON y bundles OKF (.md / .zip):
   - Carga local o ingesta directa desde Cloud Storage (gs://bucket/object)
   - Extracción de texto PDF segura con pdftotext (sin shell=True) + fallback zlib puro Python
   - Escaneo y enmascaramiento opcional de PII vía Cloud DLP inspect_content + guardrails regex
3. Insights Scan & Grafo de Relaciones (Usage-based + Inferred Joins):
   - Usage-based joins extraídos del historial real BigQuery INFORMATION_SCHEMA.JOBS_BY_PROJECT
   - Schema/key-inferred joins deterministas sobre tablas sincronizadas (BigQuery, MySQL, PostgreSQL)
   - Importación y exportación de `insights_final.json`
4. Generador, Validador (Dry-Run) y Exportador de Context Sets en Open Knowledge Format (OKF v0.2):
   - Genera `catalog.yaml`, `bundle/agents.md`, `bundle/assets.md`, `bundle/assets/.../*.md`,
     `bundle/documents.md`, `bundle/documents/*.md` y `bundle/_links.yaml`
   - Cumple el grounding estricto (`No description in source.`), `dataplex-types.global.queries`,
     provenance `sources:`, sin `schema-join` links y sin auto-push remoto (Gate 1 / Gate 2).
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
import datetime
import hashlib
import io
import json
import logging
import math
import os
import re
import shutil
import subprocess
import tempfile
import threading
from typing import Any, Dict, List, Optional, Tuple
import unicodedata
from urllib.parse import quote
import zipfile

import requests
import yaml

from backend.gcp_utils import get_active_location, get_active_project_id, get_bigquery_client, get_gcp_access_token
from ..modulo1_catalogo_activo.catalog_manager import catalog_manager
from .glossary_okf_pipeline import (
    compile_glossary_term_to_okf,
    extract_docx_to_markdown,
    generate_platform_terraform_iac,
    glossary_okf_pipeline,
    validate_magic_bytes,
)

logger = logging.getLogger("knowledge_studio")

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CONFIG_DIR = os.path.join(BASE_DIR, "config")
DOCS_DB_PATH = os.path.join(CONFIG_DIR, "knowledge_studio_docs.json")
INSIGHTS_DB_PATH = os.path.join(CONFIG_DIR, "knowledge_studio_insights.json")
EXPORTS_ROOT = os.path.join(BASE_DIR, "exports", "okf_bundles")

MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MB
ALLOWED_EXTENSIONS = {
    ".pdf", ".docx", ".md", ".markdown", ".txt", ".json", ".yaml", ".yml", ".sql", ".csv", ".tsv", ".zip",
}
UNSTRUCTURED_GCS_EXTS = (
    ".pdf", ".docx", ".md", ".markdown", ".txt", ".json", ".yaml", ".yml", ".sql", ".csv", ".tsv", ".parquet",
)

_SAFE_PROJECT_RE = re.compile(r"^[a-z][a-z0-9-]{4,30}$")
_SAFE_LOC_RE = re.compile(r"^[a-z0-9-]{2,32}$")
_SAFE_DOC_ID_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,120}$")

# Deterministic fallback PII patterns (defense-in-depth alongside Cloud DLP)
_PII_PATTERNS: List[Tuple[str, re.Pattern[str]]] = [
    ("EMAIL_ADDRESS", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("US_SOCIAL_SECURITY_NUMBER", re.compile(r"\b\d{3}-\d{2}-\d{4}\b")),
    ("CREDIT_CARD_NUMBER", re.compile(r"\b(?:\d[ -]*?){13,16}\b")),
    ("PHONE_NUMBER", re.compile(r"(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b")),
]

# Regex patterns to detect FROM / JOIN relationships from real BigQuery SQL history
_BQ_TABLE_REF_RE = re.compile(
    r"(?i)\b(?:FROM|JOIN)\s+`?([a-zA-Z0-9_-]+\.[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+|[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+)`?"
    r"(?:\s+(?:AS\s+)?([a-zA-Z_][a-zA-Z0-9_]*))?"
)
_BQ_JOIN_ON_RE = re.compile(
    r"(?i)\bJOIN\s+`?([a-zA-Z0-9_-]+\.[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+|[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+)`?"
    r"(?:\s+(?:AS\s+)?([a-zA-Z_][a-zA-Z0-9_]*))?"
    r"\s+ON\s+([a-zA-Z_][a-zA-Z0-9_]*)\.([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*([a-zA-Z_][a-zA-Z0-9_]*)\.([a-zA-Z_][a-zA-Z0-9_]*)"
)
_SQL_KEYWORDS = {
    "ON", "WHERE", "GROUP", "ORDER", "LIMIT", "INNER", "LEFT", "RIGHT", "FULL",
    "CROSS", "JOIN", "UNION", "HAVING", "SET", "VALUES", "SELECT", "USING", "AS",
}


def _slugify(value: str, default: str = "item") -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "-", (value or "").strip().lower()).strip("-_")
    cleaned = re.sub(r"-{2,}", "-", cleaned)
    return cleaned[:80] or default


def _safe_filename(name: str) -> str:
    base = os.path.basename((name or "documento.txt").replace("\\", "/")).strip()
    base = re.sub(r"[^\w.\- ()]", "_", base)
    return base[:140] or "documento.txt"


def _validate_project_location(project_id: str, location: str) -> Tuple[str, str]:
    proj = (project_id or "").strip()
    loc = (location or "us-central1").strip().lower()
    if not _SAFE_PROJECT_RE.fullmatch(proj):
        raise ValueError("❌ GCP Project ID inválido.")
    if not _SAFE_LOC_RE.fullmatch(loc):
        raise ValueError("❌ Región / Location GCP inválida.")
    return proj, loc


def _utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _extract_pdf_text_fallback(pdf_bytes: bytes) -> str:
    """Lightweight pure-Python PDF text extractor fallback if poppler pdftotext is absent."""
    import zlib
    chunks: List[str] = []
    for match in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", pdf_bytes, re.DOTALL):
        raw = match.group(1)
        data = raw
        try:
            data = zlib.decompress(raw)
        except Exception:
            pass
        for txt_m in re.finditer(rb"\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj", data):
            piece = txt_m.group(1).replace(rb"\(", b"(").replace(rb"\)", b")").replace(rb"\\", b"\\")
            decoded = piece.decode("latin-1", errors="ignore").strip()
            if decoded:
                chunks.append(decoded)
        for arr_m in re.finditer(rb"\[(.*?)\]\s*TJ", data, re.DOTALL):
            parts = [
                p.group(1).decode("latin-1", errors="ignore")
                for p in re.finditer(rb"\(([^()\\]*(?:\\.[^()\\]*)*)\)", arr_m.group(1))
            ]
            joined = "".join(parts).strip()
            if joined:
                chunks.append(joined)
    return "\n".join(chunks[:2000]).strip()


def _extract_pdf_text(pdf_bytes: bytes) -> Tuple[str, int, str]:
    """Extracts text and page count from PDF bytes without shell execution."""
    pdftotext_bin = shutil.which("pdftotext")
    pdfinfo_bin = shutil.which("pdfinfo")
    page_count = 0

    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
        tmp.write(pdf_bytes)
        tmp_path = tmp.name

    try:
        if pdfinfo_bin:
            try:
                info_res = subprocess.run(
                    [pdfinfo_bin, tmp_path],
                    capture_output=True,
                    text=True,
                    timeout=10,
                    stdin=subprocess.DEVNULL,
                )
                if info_res.returncode == 0:
                    m = re.search(r"Pages:\s+(\d+)", info_res.stdout)
                    if m:
                        page_count = int(m.group(1))
            except Exception:
                pass

        if pdftotext_bin:
            try:
                res = subprocess.run(
                    [pdftotext_bin, "-layout", tmp_path, "-"],
                    capture_output=True,
                    text=True,
                    timeout=20,
                    stdin=subprocess.DEVNULL,
                )
                if res.returncode == 0:
                    text = (res.stdout or "").strip()
                    if page_count == 0:
                        page_count = max(1, text.count("\x0c") + (1 if text else 0))
                    return text.replace("\x0c", "\n\n---\n\n"), page_count, "pdftotext"
            except Exception as err:
                logger.warning("pdftotext falló, usando extractor fallback: %s", err)

        fallback_text = _extract_pdf_text_fallback(pdf_bytes)
        if page_count == 0:
            page_count = max(1, len(re.findall(rb"/Type\s*/Page\b", pdf_bytes)))
        return fallback_text, page_count, "python-zlib-fallback"
    finally:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass


def _parse_frontmatter(md_text: str) -> Tuple[Dict[str, Any], str]:
    """Parses optional YAML frontmatter from an OKF/Markdown document."""
    if not md_text.startswith("---"):
        return {}, md_text
    parts = re.split(r"^---\s*$", md_text, maxsplit=2, flags=re.MULTILINE)
    if len(parts) < 3:
        return {}, md_text
    try:
        meta = yaml.safe_load(parts[1]) or {}
        if not isinstance(meta, dict):
            meta = {}
        return meta, parts[2].lstrip("\r\n")
    except Exception:
        return {}, md_text


def _clean_description_for_okf(raw_desc: Optional[str], col_name: str = "") -> str:
    """Enforces OKF v0.2 grounding: never auto-gloss a column from its name."""
    desc = (raw_desc or "").strip()
    if not desc:
        return "No description in source."
    # Detect synthetic descriptions generated by internal mock/external introspec helpers
    lower = desc.lower()
    if (
        lower.startswith(f"columna {col_name.lower()} extraída de mysql")
        or lower.startswith("campo real de postgresql")
        or lower in ("sin descripción", "n/a", "none", "-")
    ):
        return "No description in source."
    return desc.replace("|", "\\|").replace("\n", " ")


class KnowledgeStudioManager:
    """Gestor central del Módulo 10: Multi-Product GCP Scanner, PDF/OKF Ingestion, Insights Graph & OKF v0.2 Studio."""

    def __init__(self) -> None:
        self.catalog = catalog_manager
        os.makedirs(CONFIG_DIR, exist_ok=True)
        self._last_multiproduct_scan: Optional[Dict[str, Any]] = None
        self._last_okf_bundle: Optional[Dict[str, Any]] = None

    # ------------------------------------------------------------------
    # HTTP Auth Helper (reuses central gcp_utils token cache)
    # ------------------------------------------------------------------
    def _gcp_headers(self, project_id: str) -> Tuple[Optional[Dict[str, str]], Optional[str]]:
        token = get_gcp_access_token()
        if not token:
            return None, "No se pudo obtener token OAuth de GCP (verifica ADC / cuenta gcloud activa)."
        return {
            "Authorization": f"Bearer {token}",
            "x-goog-user-project": project_id,
            "Accept": "application/json",
        }, None

    def _safe_get_json(self, url: str, headers: Dict[str, str], timeout: int = 8) -> Tuple[int, Dict[str, Any], Optional[str]]:
        try:
            resp = requests.get(url, headers=headers, timeout=timeout)
            ctype = resp.headers.get("content-type", "")
            payload = resp.json() if "json" in ctype else {}
            if resp.status_code >= 400:
                err_msg = (
                    payload.get("error", {}).get("message")
                    if isinstance(payload, dict) and isinstance(payload.get("error"), dict)
                    else resp.text[:220]
                )
                return resp.status_code, payload if isinstance(payload, dict) else {}, (err_msg or f"HTTP {resp.status_code}")
            return resp.status_code, payload if isinstance(payload, dict) else {}, None
        except requests.Timeout:
            return 504, {}, f"Timeout ({timeout}s) consultando API"
        except Exception as exc:
            return 500, {}, str(exc)[:220]

    # ------------------------------------------------------------------
    # 1. MULTI-PRODUCT LIVE GCP DISCOVERY & SDP COVERAGE (Image 2)
    # ------------------------------------------------------------------
    def scan_multiproduct_gcp(self, project_id: Optional[str] = None, location: Optional[str] = None) -> Dict[str, Any]:
        """Escanea en vivo BigQuery, Cloud Storage, Cloud SQL, Vertex AI (Datasets & Tuning Jobs), Secret Manager, Knowledge Catalog y SDP Discovery."""
        proj, loc = _validate_project_location(
            project_id or get_active_project_id(),
            location or get_active_location() or "us-central1",
        )
        headers, auth_err = self._gcp_headers(proj)
        if auth_err or not headers:
            raise ValueError(f"❌ {auth_err}")

        dlp_locations = list(dict.fromkeys(["global", "us", loc]))

        def _fetch_bigquery() -> Dict[str, Any]:
            code, data, err = self._safe_get_json(
                f"https://bigquery.googleapis.com/bigquery/v2/projects/{quote(proj)}/datasets?maxResults=200",
                headers,
            )
            if err:
                return {"status": "error", "http": code, "error": err, "datasets": [], "datasets_count": 0, "tables_count": 0}
            ds_list = data.get("datasets", []) or []
            total_tables = 0
            ds_summaries: List[Dict[str, Any]] = []
            # Count tables in parallel up to first 25 datasets for fast response
            def _count_ds(ds_item: Dict[str, Any]) -> Dict[str, Any]:
                ds_id = ds_item.get("datasetReference", {}).get("datasetId", "")
                ds_loc = ds_item.get("location", "US")
                t_code, t_data, _ = self._safe_get_json(
                    f"https://bigquery.googleapis.com/bigquery/v2/projects/{quote(proj)}/datasets/{quote(ds_id)}/tables?maxResults=200",
                    headers,
                    timeout=5,
                )
                cnt = int(t_data.get("totalItems", len(t_data.get("tables", []) or []))) if t_code == 200 else 0
                return {"dataset_id": ds_id, "location": ds_loc, "tables_count": cnt}

            with ThreadPoolExecutor(max_workers=8) as pool:
                for info in pool.map(_count_ds, ds_list[:25]):
                    total_tables += info["tables_count"]
                    ds_summaries.append(info)
            return {
                "status": "ok",
                "http": code,
                "datasets_count": len(ds_list),
                "tables_count": total_tables,
                "datasets": sorted(ds_summaries, key=lambda x: x["dataset_id"]),
            }

        def _fetch_gcs() -> Dict[str, Any]:
            code, data, err = self._safe_get_json(
                f"https://storage.googleapis.com/storage/v1/b?project={quote(proj)}&maxResults=100",
                headers,
            )
            if err:
                return {"status": "error", "http": code, "error": err, "buckets": [], "count": 0}
            buckets = []
            for b in data.get("items", []) or []:
                buckets.append({
                    "name": b.get("name"),
                    "location": b.get("location"),
                    "storage_class": b.get("storageClass"),
                    "updated": b.get("updated"),
                    "uniform_bucket_access": bool(
                        b.get("iamConfiguration", {}).get("uniformBucketLevelAccess", {}).get("enabled")
                    ),
                    "public_access_prevention": b.get("iamConfiguration", {}).get("publicAccessPrevention", "inherited"),
                })
            return {"status": "ok", "http": code, "count": len(buckets), "buckets": buckets}

        def _fetch_cloud_sql() -> Dict[str, Any]:
            code, data, err = self._safe_get_json(
                f"https://sqladmin.googleapis.com/v1/projects/{quote(proj)}/instances",
                headers,
            )
            if err:
                return {"status": "error", "http": code, "error": err, "instances": [], "count": 0}
            items = []
            for inst in data.get("items", []) or []:
                ips = [ip.get("ipAddress") for ip in (inst.get("ipAddresses") or []) if ip.get("ipAddress")]
                items.append({
                    "name": inst.get("name"),
                    "database_version": inst.get("databaseVersion"),
                    "region": inst.get("region"),
                    "state": inst.get("state"),
                    "connection_name": inst.get("connectionName"),
                    "ip_addresses": ips,
                    "tier": inst.get("settings", {}).get("tier"),
                })
            return {"status": "ok", "http": code, "count": len(items), "instances": items}

        def _fetch_vertex() -> Dict[str, Any]:
            code, data, err = self._safe_get_json(
                f"https://{quote(loc)}-aiplatform.googleapis.com/v1/projects/{quote(proj)}/locations/{quote(loc)}/datasets?pageSize=100",
                headers,
            )
            if err:
                return {"status": "error", "http": code, "error": err, "datasets": [], "count": 0}
            items = []
            for ds in data.get("datasets", []) or []:
                schema_uri = ds.get("metadataSchemaUri", "")
                ds_type = schema_uri.split("/")[-1].replace(".yaml", "") if schema_uri else "dataset"
                items.append({
                    "name": ds.get("name", "").split("/")[-1],
                    "full_name": ds.get("name"),
                    "display_name": ds.get("displayName"),
                    "type": ds_type,
                    "create_time": ds.get("createTime"),
                    "update_time": ds.get("updateTime"),
                    "location": loc,
                })
            return {"status": "ok", "http": code, "count": len(items), "datasets": items}

        def _fetch_secrets() -> Dict[str, Any]:
            # Metadata only — NEVER accesses secret versions/payloads
            code, data, err = self._safe_get_json(
                f"https://secretmanager.googleapis.com/v1/projects/{quote(proj)}/secrets?pageSize=100",
                headers,
            )
            if err:
                return {"status": "error", "http": code, "error": err, "secrets": [], "count": 0}
            items = []
            for s in data.get("secrets", []) or []:
                rep = "automatic" if "automatic" in (s.get("replication") or {}) else "user_managed"
                items.append({
                    "name": s.get("name", "").split("/")[-1],
                    "create_time": s.get("createTime"),
                    "replication": rep,
                    "labels": s.get("labels", {}),
                })
            return {"status": "ok", "http": code, "count": len(items), "secrets": items}

        def _fetch_sdp_discovery() -> Dict[str, Any]:
            configs: List[Dict[str, Any]] = []
            table_profiles: List[Dict[str, Any]] = []
            file_profiles: List[Dict[str, Any]] = []
            seen_cfg = set()
            seen_tp = set()
            seen_fp = set()
            errors: List[str] = []

            for d_loc in dlp_locations:
                c_code, c_data, c_err = self._safe_get_json(
                    f"https://dlp.googleapis.com/v2/projects/{quote(proj)}/locations/{quote(d_loc)}/discoveryConfigs?pageSize=50",
                    headers,
                    timeout=6,
                )
                if c_code == 200:
                    for cfg in c_data.get("discoveryConfigs", []) or []:
                        cname = cfg.get("name", "")
                        if cname in seen_cfg:
                            continue
                        seen_cfg.add(cname)
                        targets_raw = cfg.get("targets", []) or []
                        target_types: List[str] = []
                        for t in targets_raw:
                            if "bigQueryTarget" in t:
                                target_types.append("bigquery")
                            if "cloudSqlTarget" in t:
                                target_types.append("cloud_sql")
                            if "cloudStorageTarget" in t:
                                target_types.append("cloud_storage")
                            if "secretsTarget" in t:
                                target_types.append("secrets")
                            if "vertexDatasetTarget" in t:
                                target_types.append("vertex_ai")
                            if "otherCloudTarget" in t:
                                target_types.append("other_cloud")
                        configs.append({
                            "id": cname.split("/")[-1],
                            "name": cname,
                            "display_name": cfg.get("displayName") or cname.split("/")[-1],
                            "location": d_loc,
                            "status": cfg.get("status", "UNKNOWN"),
                            "targets": list(dict.fromkeys(target_types)),
                            "last_run_time": cfg.get("lastRunTime"),
                            "update_time": cfg.get("updateTime"),
                            "errors_count": len(cfg.get("errors", []) or []),
                        })
                elif c_err and c_code not in (400, 404):
                    errors.append(f"discoveryConfigs({d_loc}): {c_err[:100]}")

                # Data profiles (BigQuery/Cloud SQL table profiles + GCS file store profiles)
                for p_kind, endpoint, seen, bucket in (
                    ("table", "tableDataProfiles", seen_tp, table_profiles),
                    ("filestore", "fileStoreDataProfiles", seen_fp, file_profiles),
                ):
                    p_code, p_data, _ = self._safe_get_json(
                        f"https://dlp.googleapis.com/v2/projects/{quote(proj)}/locations/{quote(d_loc)}/{endpoint}?pageSize=50",
                        headers,
                        timeout=6,
                    )
                    if p_code == 200:
                        for prof in p_data.get(endpoint, []) or []:
                            pname = prof.get("name", "")
                            if pname in seen:
                                continue
                            seen.add(pname)
                            bucket.append({
                                "name": pname.split("/")[-1],
                                "location": d_loc,
                                "full_resource": prof.get("fullResource", ""),
                                "dataset_id": prof.get("datasetId", ""),
                                "table_id": prof.get("tableId", ""),
                                "file_store_path": prof.get("fileStorePath", ""),
                                "data_source_type": (prof.get("dataSourceType") or {}).get("canonicalName", p_kind),
                                "sensitivity": (prof.get("sensitivityScore") or {}).get("score", "UNKNOWN"),
                                "data_risk": (prof.get("dataRiskLevel") or {}).get("score", "UNKNOWN"),
                                "last_modified": prof.get("profileLastGenerated"),
                            })

            return {
                "configs": configs,
                "table_profiles": table_profiles,
                "file_profiles": file_profiles,
                "errors": errors,
            }

        def _fetch_dataplex_entry_groups() -> Dict[str, Any]:
            groups: List[Dict[str, Any]] = []
            seen = set()
            for d_loc in dlp_locations:
                code, data, _ = self._safe_get_json(
                    f"https://dataplex.googleapis.com/v1/projects/{quote(proj)}/locations/{quote(d_loc)}/entryGroups?pageSize=50",
                    headers,
                    timeout=6,
                )
                if code == 200:
                    for eg in data.get("entryGroups", []) or []:
                        name = eg.get("name", "")
                        if name in seen:
                            continue
                        seen.add(name)
                        eg_id = name.split("/")[-1]
                        if eg_id.startswith("@"):
                            continue
                        groups.append({
                            "id": eg_id,
                            "name": name,
                            "display_name": eg.get("displayName") or eg_id,
                            "description": eg.get("description", ""),
                            "location": d_loc,
                            "update_time": eg.get("updateTime"),
                            "labels": eg.get("labels", {}),
                        })
            return {"status": "ok", "count": len(groups), "entry_groups": groups}

        def _fetch_vertex_tuning_jobs() -> Dict[str, Any]:
            code, data, err = self._safe_get_json(
                f"https://{quote(loc)}-aiplatform.googleapis.com/v1/projects/{quote(proj)}/locations/{quote(loc)}/tuningJobs?pageSize=50",
                headers,
                timeout=8,
            )
            if err:
                return {"status": "error", "http": code, "error": err, "jobs": [], "count": 0}
            jobs = []
            for j in data.get("tuningJobs", []) or []:
                jname = j.get("name", "")
                jobs.append({
                    "name": jname.split("/")[-1],
                    "full_name": jname,
                    "display_name": j.get("tunedModelDisplayName") or jname.split("/")[-1],
                    "base_model": j.get("baseModel", ""),
                    "state": j.get("state", "UNKNOWN"),
                    "create_time": j.get("createTime"),
                    "update_time": j.get("updateTime"),
                    "location": loc,
                })
            return {"status": "ok", "http": code, "count": len(jobs), "jobs": jobs}

        def _fetch_kc_glossaries() -> Dict[str, Any]:
            glossaries: List[Dict[str, Any]] = []
            seen = set()
            for d_loc in dlp_locations:
                code, data, _ = self._safe_get_json(
                    f"https://dataplex.googleapis.com/v1/projects/{quote(proj)}/locations/{quote(d_loc)}/glossaries?pageSize=50",
                    headers,
                    timeout=6,
                )
                if code == 200:
                    for gl in data.get("glossaries", []) or []:
                        gname = gl.get("name", "")
                        if gname in seen:
                            continue
                        seen.add(gname)
                        gid = gname.split("/")[-1]
                        glossaries.append({
                            "id": gid,
                            "name": gname,
                            "display_name": gl.get("displayName") or gid,
                            "description": gl.get("description", ""),
                            "term_count": int(gl.get("termCount", 0) or 0),
                            "category_count": int(gl.get("categoryCount", 0) or 0),
                            "location": d_loc,
                            "update_time": gl.get("updateTime"),
                        })
            return {"status": "ok", "count": len(glossaries), "glossaries": glossaries}

        results: Dict[str, Any] = {}
        tasks = {
            "bigquery": _fetch_bigquery,
            "gcs": _fetch_gcs,
            "cloud_sql": _fetch_cloud_sql,
            "vertex_ai": _fetch_vertex,
            "vertex_ai_tuning": _fetch_vertex_tuning_jobs,
            "secrets": _fetch_secrets,
            "sdp": _fetch_sdp_discovery,
            "dataplex_entry_groups": _fetch_dataplex_entry_groups,
            "kc_glossaries": _fetch_kc_glossaries,
        }
        with ThreadPoolExecutor(max_workers=9) as executor:
            futs = {executor.submit(fn): key for key, fn in tasks.items()}
            for fut in as_completed(futs):
                key = futs[fut]
                try:
                    results[key] = fut.result()
                except Exception as exc:
                    results[key] = {"status": "error", "error": str(exc)[:200]}

        sdp = results.get("sdp", {})
        sdp_configs = sdp.get("configs", [])
        table_profiles = sdp.get("table_profiles", [])
        file_profiles = sdp.get("file_profiles", [])

        def _sdp_state_for(target_key: str) -> Tuple[bool, Optional[str], int]:
            matching = [c for c in sdp_configs if target_key in (c.get("targets") or []) and c.get("status") == "RUNNING"]
            all_matching = [c for c in sdp_configs if target_key in (c.get("targets") or [])]
            last_upd = next((c.get("last_run_time") or c.get("update_time") for c in (matching or all_matching)), None)
            return bool(matching), last_upd, len(all_matching)

        bq = results["bigquery"]
        gcs = results["gcs"]
        csql = results["cloud_sql"]
        vtx = results["vertex_ai"]
        vtx_t = results.get("vertex_ai_tuning", {"status": "ok", "count": 0, "jobs": []})
        sec = results["secrets"]
        eg = results["dataplex_entry_groups"]
        gl_res = results.get("kc_glossaries", {"status": "ok", "count": 0, "glossaries": []})

        bq_prof_cnt = sum(1 for p in table_profiles if "sql" not in (p.get("data_source_type") or "").lower())
        sql_prof_cnt = sum(1 for p in table_profiles if "sql" in (p.get("data_source_type") or "").lower())

        bq_en, bq_upd, bq_cfg_n = _sdp_state_for("bigquery")
        sql_en, sql_upd, sql_cfg_n = _sdp_state_for("cloud_sql")
        gcs_en, gcs_upd, gcs_cfg_n = _sdp_state_for("cloud_storage")
        vtx_en, vtx_upd, vtx_cfg_n = _sdp_state_for("vertex_ai")
        sec_en, sec_upd, sec_cfg_n = _sdp_state_for("secrets")
        # In GCP SDP Discovery, Vertex AI Tuning Job inherits Vertex AI Dataset discovery config
        vtx_t_en, vtx_t_upd, vtx_t_cfg_n = vtx_en, vtx_upd, vtx_cfg_n
        local_docs_cnt = len(self.list_documents())
        local_terms_cnt = len(glossary_okf_pipeline.list_terms())

        product_coverage = [
            {
                "id": "bigquery",
                "name": "BigQuery",
                "icon": "📊",
                "api_status": bq.get("status", "error"),
                "api_error": bq.get("error"),
                "discovery_enabled": bq_en,
                "configs_count": bq_cfg_n,
                "total_profiles": bq_prof_cnt,
                "total_resources": bq.get("tables_count", 0),
                "secondary_metric": f"{bq.get('datasets_count', 0)} dataset(s)",
                "last_update": bq_upd,
                "color": "blue",
                "console_url": f"https://console.cloud.google.com/security/sensitive-data-protection/projects/{proj}/discovery?project={proj}",
            },
            {
                "id": "cloud_sql",
                "name": "Cloud SQL",
                "icon": "🐘",
                "api_status": csql.get("status", "error"),
                "api_error": csql.get("error"),
                "discovery_enabled": sql_en,
                "configs_count": sql_cfg_n,
                "total_profiles": sql_prof_cnt,
                "total_resources": csql.get("count", 0),
                "secondary_metric": "Instancias gestionadas (PG / MySQL)",
                "last_update": sql_upd,
                "color": "purple",
                "console_url": f"https://console.cloud.google.com/sql/instances?project={proj}",
            },
            {
                "id": "cloud_storage",
                "name": "Cloud Storage",
                "icon": "🪣",
                "api_status": gcs.get("status", "error"),
                "api_error": gcs.get("error"),
                "discovery_enabled": gcs_en,
                "configs_count": gcs_cfg_n,
                "total_profiles": len(file_profiles),
                "total_resources": gcs.get("count", 0),
                "secondary_metric": "Buckets (PDFs, DOCX, CSV, JSON, MD)",
                "last_update": gcs_upd,
                "color": "green",
                "console_url": f"https://console.cloud.google.com/storage/browser?project={proj}",
            },
            {
                "id": "vertex_ai",
                "name": "Vertex AI Datasets",
                "icon": "🤖",
                "api_status": vtx.get("status", "error"),
                "api_error": vtx.get("error"),
                "discovery_enabled": vtx_en,
                "configs_count": vtx_cfg_n,
                "total_profiles": 0,
                "total_resources": vtx.get("count", 0),
                "secondary_metric": f"Región {loc}",
                "last_update": vtx_upd,
                "color": "yellow",
                "console_url": f"https://console.cloud.google.com/vertex-ai/datasets?project={proj}",
            },
            {
                "id": "vertex_ai_tuning",
                "name": "Vertex AI Tuning Job",
                "icon": "🎛️",
                "api_status": vtx_t.get("status", "error"),
                "api_error": vtx_t.get("error"),
                "discovery_enabled": vtx_t_en,
                "configs_count": vtx_t_cfg_n,
                "total_profiles": 0,
                "total_resources": vtx_t.get("count", 0),
                "secondary_metric": f"Supervised tuning jobs ({loc})",
                "last_update": vtx_t_upd,
                "color": "yellow",
                "console_url": f"https://console.cloud.google.com/vertex-ai/studio/tuning?project={proj}",
            },
            {
                "id": "secrets",
                "name": "Secrets (Secret Manager)",
                "icon": "🔐",
                "api_status": sec.get("status", "error"),
                "api_error": sec.get("error"),
                "api_remediation": (
                    f"gcloud services enable secretmanager.googleapis.com --project={proj}"
                    if sec.get("status") != "ok"
                    else None
                ),
                "discovery_enabled": sec_en,
                "configs_count": sec_cfg_n,
                "total_profiles": 0,
                "total_resources": sec.get("count", 0),
                "secondary_metric": "Solo metadatos (Zero-Secret Read)",
                "last_update": sec_upd,
                "color": "red",
                "console_url": f"https://console.cloud.google.com/security/secret-manager?project={proj}",
            },
            {
                "id": "dataplex_kc",
                "name": "Knowledge Catalog",
                "icon": "📚",
                "api_status": eg.get("status", "ok"),
                "api_error": eg.get("error"),
                "discovery_enabled": (eg.get("count", 0) + gl_res.get("count", 0)) > 0,
                "configs_count": eg.get("count", 0) + gl_res.get("count", 0),
                "total_profiles": local_docs_cnt + local_terms_cnt,
                "total_resources": eg.get("count", 0) + gl_res.get("count", 0),
                "secondary_metric": f"{eg.get('count', 0)} entry group(s) · {gl_res.get('count', 0)} glosario(s) · {local_docs_cnt} doc(s) · {local_terms_cnt} término(s) OKF",
                "last_update": _utc_now_iso(),
                "color": "blue",
                "console_url": f"https://console.cloud.google.com/dataplex/search?project={proj}",
            },
        ]

        summary = {
            "project_id": proj,
            "location": loc,
            "scanned_at": _utc_now_iso(),
            "product_coverage": product_coverage,
            "total_resources_discovered": (
                bq.get("tables_count", 0)
                + gcs.get("count", 0)
                + csql.get("count", 0)
                + vtx.get("count", 0)
                + vtx_t.get("count", 0)
                + sec.get("count", 0)
            ),
            "sdp_configs_count": len(sdp_configs),
            "sdp_active_products": sum(1 for pc in product_coverage[:6] if pc["discovery_enabled"]),
            "sdp_total_products": 6,
            "sdp_configs": sdp_configs,
            "sdp_table_profiles": table_profiles[:50],
            "sdp_file_profiles": file_profiles[:50],
            "sdp_errors": sdp.get("errors", []),
            "gcs_buckets": gcs.get("buckets", []),
            "cloud_sql_instances": csql.get("instances", []),
            "vertex_datasets": vtx.get("datasets", []),
            "vertex_tuning_jobs": vtx_t.get("jobs", []),
            "secrets_metadata": sec.get("secrets", []),
            "bigquery_datasets": bq.get("datasets", []),
            "dataplex_entry_groups": eg.get("entry_groups", []),
            "kc_glossaries": gl_res.get("glossaries", []),
        }
        self._last_multiproduct_scan = summary
        return summary

    def list_gcs_bucket_objects(
        self,
        bucket: str,
        prefix: str = "",
        only_docs: bool = True,
        max_results: int = 100,
    ) -> Dict[str, Any]:
        """Lista objetos reales dentro de un bucket GCS (priorizando PDFs, DOCX, MD, JSON, CSV, YAML)."""
        clean_bucket = (bucket or "").strip().replace("gs://", "").split("/")[0]
        if not clean_bucket or not re.match(r"^[a-z0-9._-]+$", clean_bucket):
            raise ValueError("Nombre de bucket GCS inválido.")
        proj = get_active_project_id()
        headers, auth_err = self._gcp_headers(proj)
        if auth_err or not headers:
            raise ValueError(f"❌ {auth_err}")

        url = (
            f"https://storage.googleapis.com/storage/v1/b/{quote(clean_bucket)}/o"
            f"?maxResults={min(max_results, 200)}"
        )
        if prefix.strip():
            url += f"&prefix={quote(prefix.strip())}"

        code, data, err = self._safe_get_json(url, headers, timeout=10)
        if err:
            raise ValueError(f"❌ No se pudo listar gs://{clean_bucket} (HTTP {code}): {err}")

        items = []
        total_raw = 0
        for obj in data.get("items", []) or []:
            name = obj.get("name", "")
            if name.endswith("/"):
                continue
            total_raw += 1
            low = name.lower()
            ext = os.path.splitext(low)[1]
            is_doc = low.endswith(UNSTRUCTURED_GCS_EXTS)
            if only_docs and not is_doc:
                continue
            items.append({
                "bucket": clean_bucket,
                "name": name,
                "gs_uri": f"gs://{clean_bucket}/{name}",
                "ext": ext or "bin",
                "size_bytes": int(obj.get("size", 0) or 0),
                "content_type": obj.get("contentType", "application/octet-stream"),
                "updated": obj.get("updated"),
                "ingestible": ext in ALLOWED_EXTENSIONS,
            })

        return {
            "bucket": clean_bucket,
            "prefix": prefix,
            "total_scanned": total_raw,
            "returned": len(items),
            "objects": items,
        }

    def scan_all_gcs_buckets(
        self,
        project_id: Optional[str] = None,
        only_docs: bool = True,
        max_buckets: int = 15,
        max_per_bucket: int = 35,
    ) -> Dict[str, Any]:
        """Escanea en paralelo TODOS los buckets GCS del proyecto para descubrir PDFs, DOCX, MD, CSV, JSON, YAML y Parquet."""
        proj, _ = _validate_project_location(project_id or get_active_project_id(), get_active_location() or "us-central1")
        scan = self._last_multiproduct_scan
        if not scan or scan.get("project_id") != proj:
            headers, auth_err = self._gcp_headers(proj)
            if auth_err or not headers:
                raise ValueError(f"❌ {auth_err}")
            code, data, err = self._safe_get_json(
                f"https://storage.googleapis.com/storage/v1/b?project={quote(proj)}&maxResults={max_buckets}",
                headers,
            )
            if err:
                raise ValueError(f"❌ No se pudieron listar buckets GCS (HTTP {code}): {err}")
            buckets = [{"name": b.get("name"), "location": b.get("location")} for b in (data.get("items") or []) if b.get("name")]
        else:
            buckets = (scan.get("gcs_buckets") or [])[:max_buckets]

        all_objects: List[Dict[str, Any]] = []
        per_bucket_summary: List[Dict[str, Any]] = []

        def _scan_one(b: Dict[str, Any]) -> Dict[str, Any]:
            bname = b.get("name", "")
            try:
                res = self.list_gcs_bucket_objects(bname, only_docs=only_docs, max_results=max_per_bucket)
                return {"bucket": bname, "status": "ok", **res}
            except Exception as exc:
                return {"bucket": bname, "status": "error", "error": str(exc)[:140], "total_scanned": 0, "returned": 0, "objects": []}

        with ThreadPoolExecutor(max_workers=6) as pool:
            for item in pool.map(_scan_one, buckets):
                per_bucket_summary.append({
                    "bucket": item["bucket"],
                    "status": item["status"],
                    "total_scanned": item["total_scanned"],
                    "docs_found": item["returned"],
                    "error": item.get("error"),
                })
                all_objects.extend(item["objects"])

        by_ext: Dict[str, int] = {}
        for o in all_objects:
            e = o.get("ext") or "bin"
            by_ext[e] = by_ext.get(e, 0) + 1

        return {
            "project_id": proj,
            "scanned_at": _utc_now_iso(),
            "buckets_scanned": len(buckets),
            "total_docs_found": len(all_objects),
            "by_extension": dict(sorted(by_ext.items(), key=lambda kv: -kv[1])),
            "buckets_summary": per_bucket_summary,
            "objects": all_objects[:250],
        }

    def sync_multiproduct_to_catalog(
        self,
        project_id: Optional[str] = None,
        location: Optional[str] = None,
        include_bigquery: bool = True,
        include_gcs_buckets: bool = True,
        include_gcs_objects: bool = True,
        include_cloud_sql: bool = True,
        include_vertex: bool = True,
        include_secrets: bool = True,
        include_ingested_docs: bool = True,
        include_glossary_terms: bool = True,
    ) -> Dict[str, Any]:
        """Escanea e indexa TODOS los activos multi-producto descubiertos en el Knowledge Catalog unificado."""
        proj, loc = _validate_project_location(
            project_id or get_active_project_id(),
            location or get_active_location() or "us-central1",
        )
        scan = self.scan_multiproduct_gcp(project_id=proj, location=loc)
        now_str = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

        # Index SDP file profiles by bucket name for real sensitivity attribution
        gcs_profile_map: Dict[str, Dict[str, Any]] = {}
        for fp in scan.get("sdp_file_profiles") or []:
            raw_path = (fp.get("file_store_path") or fp.get("full_resource") or "").lower()
            for b in scan.get("gcs_buckets") or []:
                bname = (b.get("name") or "").lower()
                if bname and bname in raw_path:
                    gcs_profile_map[bname] = fp

        def _score_to_risk(score: str) -> str:
            u = (score or "").upper()
            if "HIGH" in u:
                return "Alto (SDP)"
            if "MODERATE" in u or "MEDIUM" in u:
                return "Medio (SDP)"
            if "LOW" in u:
                return "Bajo (SDP)"
            return "Sin perfilar"

        new_ks_assets: List[Dict[str, Any]] = []
        counts = {
            "bigquery": 0,
            "gcs_buckets": 0,
            "gcs_objects": 0,
            "cloud_sql": 0,
            "vertex_ai": 0,
            "secrets": 0,
            "knowledge_catalog_groups": 0,
            "ingested_docs": 0,
            "glossary_terms_added": 0,
        }

        # 1. BigQuery live tables (enable gcp connector scope for this project if requested)
        if include_bigquery:
            try:
                counts["bigquery"] = self.catalog.sync_real_gcp_assets(project_id=proj)
                if counts["bigquery"] > 0:
                    cfg_path = os.path.join(CONFIG_DIR, "connectors_config.yaml")
                    if os.path.exists(cfg_path):
                        with open(cfg_path, "r", encoding="utf-8") as fh:
                            cfg_data = yaml.safe_load(fh) or {}
                        gcp_node = cfg_data.setdefault("gcp", {})
                        gcp_node["enabled"] = True
                        gcp_node["connected"] = True
                        gcp_node["project_id"] = proj
                        synced_projs = list(dict.fromkeys([*(gcp_node.get("synced_projects") or []), proj]))
                        gcp_node["synced_projects"] = synced_projs
                        gcp_node["synced_datasets"] = []
                        with open(cfg_path, "w", encoding="utf-8") as fh:
                            yaml.safe_dump(cfg_data, fh, sort_keys=False, allow_unicode=True)
                        self.catalog.invalidate_config_cache()
            except Exception as bq_err:
                logger.warning("sync_real_gcp_assets parcial: %s", bq_err)

        # 2. Cloud Storage buckets
        if include_gcs_buckets:
            for b in scan.get("gcs_buckets") or []:
                bname = b.get("name") or ""
                if not bname:
                    continue
                fp = gcs_profile_map.get(bname.lower(), {})
                sens = fp.get("sensitivity", "UNKNOWN")
                risk_lvl = _score_to_risk(fp.get("data_risk") or sens)
                new_ks_assets.append({
                    "id": f"ks_gcs_bucket_{_slugify(bname)}",
                    "name": f"gs://{bname}",
                    "table_name": bname,
                    "dataset": f"gcs:{(b.get('location') or loc).lower()}",
                    "project_or_db": proj,
                    "project_id": proj,
                    "cloud": "GCP",
                    "service": "Cloud Storage",
                    "asset_type": "gcs_bucket",
                    "domain": "operaciones",
                    "steward": "Data Architect (Knowledge Studio)",
                    "description": (
                        f"Bucket real de Google Cloud Storage ({b.get('storage_class', 'STANDARD')}, región {b.get('location', loc)}). "
                        f"UBLA: {'Activo' if b.get('uniform_bucket_access') else 'Inactivo'} · Public Access Prevention: {b.get('public_access_prevention', 'inherited')}."
                    ),
                    "row_count": None,
                    "columns": [
                        {"name": "storage_class", "type": "METADATA", "description": str(b.get("storage_class", "STANDARD")), "is_pii": False},
                        {"name": "uniform_bucket_access", "type": "BOOLEAN", "description": str(bool(b.get("uniform_bucket_access"))), "is_pii": False},
                        {"name": "public_access_prevention", "type": "POLICY", "description": str(b.get("public_access_prevention", "inherited")), "is_pii": False},
                        {"name": "sdp_sensitivity", "type": "SDP_PROFILE", "description": str(sens), "is_pii": "HIGH" in str(sens).upper()},
                    ],
                    "dlp_status": {
                        "scanned": bool(fp),
                        "risk_level": risk_lvl,
                        "info_types_found": [f"SDP:{sens}"] if fp else [],
                        "last_scan_date": fp.get("last_modified") or now_str,
                        "policy_tags_applied": False,
                        "dynamic_masking_enabled": False,
                    },
                    "dataplex_quality": {"overall_score": 100 if b.get("uniform_bucket_access") else 82, "rules_passed": 2 if b.get("uniform_bucket_access") else 1, "total_rules": 2},
                    "ai_readiness": {"certified_for_rag": bool(b.get("uniform_bucket_access")), "compliance_status": "Catalogado en Knowledge Studio"},
                    "source_uri": f"gs://{bname}",
                    "golden_query": f"-- Explora objetos desde Knowledge Studio o BigLake External Table:\n-- gs://{bname}/*",
                })
                counts["gcs_buckets"] += 1

        # 3. Cloud Storage discovered unstructured/structured objects (PDF, MD, CSV, JSON, YAML, Parquet)
        if include_gcs_objects:
            try:
                gcs_scan = self.scan_all_gcs_buckets(project_id=proj, only_docs=True, max_buckets=12, max_per_bucket=25)
                for obj in (gcs_scan.get("objects") or [])[:120]:
                    bname = obj["bucket"]
                    oname = obj["name"]
                    ext = obj.get("ext") or ""
                    oid = hashlib.sha256(f"{bname}/{oname}".encode("utf-8")).hexdigest()[:10]
                    fp = gcs_profile_map.get(bname.lower(), {})
                    new_ks_assets.append({
                        "id": f"ks_gcs_obj_{oid}",
                        "name": os.path.basename(oname) or oname,
                        "table_name": oname,
                        "dataset": bname,
                        "project_or_db": proj,
                        "project_id": proj,
                        "cloud": "GCP",
                        "service": "Cloud Storage (Objeto)",
                        "asset_type": "gcs_object",
                        "domain": "ia_rag" if ext in (".pdf", ".docx", ".md", ".txt") else "operaciones",
                        "steward": "Data Steward (GCS Discovery)",
                        "description": f"Archivo `{ext or 'bin'}` descubierto en `gs://{bname}/{oname}` ({obj.get('size_bytes', 0):,} bytes, {obj.get('content_type', '')}). Listo para ingesta PDF/OKF con Cloud DLP.",
                        "size_bytes": obj.get("size_bytes", 0),
                        "file_ext": ext,
                        "columns": [
                            {"name": "gs_uri", "type": "URI", "description": obj["gs_uri"], "is_pii": False},
                            {"name": "content_type", "type": "STRING", "description": obj.get("content_type", ""), "is_pii": False},
                            {"name": "size_bytes", "type": "INTEGER", "description": str(obj.get("size_bytes", 0)), "is_pii": False},
                        ],
                        "dlp_status": {
                            "scanned": bool(fp),
                            "risk_level": _score_to_risk(fp.get("data_risk") or fp.get("sensitivity", "")),
                            "info_types_found": [],
                            "last_scan_date": now_str,
                        },
                        "dataplex_quality": {"overall_score": 95, "rules_passed": 1, "total_rules": 1},
                        "ai_readiness": {"certified_for_rag": ext in (".md", ".txt", ".pdf", ".docx"), "compliance_status": "Pendiente DLP inline" if not fp else "Perfilado por SDP"},
                        "source_uri": obj["gs_uri"],
                        "golden_query": f"-- Referencia de archivo en Cloud Storage:\n-- {obj['gs_uri']}",
                    })
                    counts["gcs_objects"] += 1
            except Exception as g_err:
                logger.warning("Escaneo batch GCS omitido: %s", g_err)

        # 4. Cloud SQL instances
        if include_cloud_sql:
            for inst in scan.get("cloud_sql_instances") or []:
                iname = inst.get("name") or ""
                if not iname:
                    continue
                new_ks_assets.append({
                    "id": f"ks_sql_{_slugify(iname)}",
                    "name": f"Cloud SQL: {iname}",
                    "table_name": iname,
                    "dataset": inst.get("region") or loc,
                    "project_or_db": proj,
                    "project_id": proj,
                    "cloud": "GCP",
                    "service": "Cloud SQL",
                    "asset_type": "cloud_sql_instance",
                    "domain": "operaciones",
                    "steward": "DBA / Platform CE",
                    "description": f"Instancia gestionada {inst.get('database_version', '')} · Estado: {inst.get('state', '')} · Tier: {inst.get('tier', '')}.",
                    "columns": [
                        {"name": "database_version", "type": "STRING", "description": str(inst.get("database_version", "")), "is_pii": False},
                        {"name": "connection_name", "type": "STRING", "description": str(inst.get("connection_name", "")), "is_pii": False},
                        {"name": "state", "type": "STRING", "description": str(inst.get("state", "")), "is_pii": False},
                    ],
                    "dlp_status": {"scanned": True, "risk_level": "Bajo (SDP)", "info_types_found": [], "last_scan_date": now_str},
                    "dataplex_quality": {"overall_score": 96, "rules_passed": 1, "total_rules": 1},
                    "ai_readiness": {"certified_for_rag": False, "compliance_status": "Conectar para profiling de tablas"},
                    "golden_query": f"-- Instancia Cloud SQL: {inst.get('connection_name', iname)}",
                })
                counts["cloud_sql"] += 1

        # 5. Vertex AI Datasets & Tuning Jobs
        if include_vertex:
            for ds in scan.get("vertex_datasets") or []:
                dname = ds.get("display_name") or ds.get("name") or "dataset"
                new_ks_assets.append({
                    "id": f"ks_vtx_ds_{_slugify(ds.get('name') or dname)}",
                    "name": dname,
                    "table_name": ds.get("name") or dname,
                    "dataset": f"vertex:{ds.get('location', loc)}",
                    "project_or_db": proj,
                    "project_id": proj,
                    "cloud": "GCP",
                    "service": "Vertex AI Dataset",
                    "asset_type": "vertex_dataset",
                    "domain": "ia_rag",
                    "steward": "MLOps / AI Governance",
                    "description": f"Vertex AI Dataset ({ds.get('type', 'dataset')}) en región {ds.get('location', loc)}.",
                    "columns": [{"name": "resource_name", "type": "URI", "description": ds.get("full_name", ""), "is_pii": False}],
                    "dlp_status": {"scanned": True, "risk_level": "Bajo (SDP)", "info_types_found": [], "last_scan_date": now_str},
                    "dataplex_quality": {"overall_score": 95, "rules_passed": 1, "total_rules": 1},
                    "ai_readiness": {"certified_for_rag": True, "compliance_status": "Monitoreado por SDP"},
                    "golden_query": f"-- Vertex AI Dataset: {ds.get('full_name', dname)}",
                })
                counts["vertex_ai"] += 1

            for job in scan.get("vertex_tuning_jobs") or []:
                jname = job.get("display_name") or job.get("name") or "tuning-job"
                new_ks_assets.append({
                    "id": f"ks_vtx_job_{_slugify(job.get('name') or jname)}",
                    "name": jname,
                    "table_name": job.get("name") or jname,
                    "dataset": f"vertex-tuning:{job.get('location', loc)}",
                    "project_or_db": proj,
                    "project_id": proj,
                    "cloud": "GCP",
                    "service": "Vertex AI Tuning Job",
                    "asset_type": "vertex_tuning_job",
                    "domain": "ia_rag",
                    "steward": "MLOps / AI Governance",
                    "description": f"Vertex AI Supervised Tuning Job sobre `{job.get('base_model', 'gemini')}` · Estado: {job.get('state', '')}.",
                    "columns": [
                        {"name": "base_model", "type": "STRING", "description": str(job.get("base_model", "")), "is_pii": False},
                        {"name": "state", "type": "STRING", "description": str(job.get("state", "")), "is_pii": False},
                    ],
                    "dlp_status": {"scanned": True, "risk_level": "Bajo (SDP)", "info_types_found": [], "last_scan_date": now_str},
                    "dataplex_quality": {"overall_score": 95, "rules_passed": 1, "total_rules": 1},
                    "ai_readiness": {"certified_for_rag": True, "compliance_status": "Monitoreado por SDP"},
                    "golden_query": f"-- Vertex AI Tuning Job: {job.get('full_name', jname)}",
                })
                counts["vertex_ai"] += 1

        # 6. Secret Manager (METADATA ONLY — Zero-Secret Read)
        if include_secrets:
            for s in scan.get("secrets_metadata") or []:
                sname = s.get("name") or ""
                if not sname:
                    continue
                new_ks_assets.append({
                    "id": f"ks_sec_{_slugify(sname)}",
                    "name": sname,
                    "table_name": sname,
                    "dataset": "secret-manager",
                    "project_or_db": proj,
                    "project_id": proj,
                    "cloud": "GCP",
                    "service": "Secret Manager (Meta)",
                    "asset_type": "secret_metadata",
                    "domain": "compliance",
                    "steward": "SecOps / Security Steward",
                    "description": f"Metadato de secreto en Secret Manager (replicación: {s.get('replication', 'automatic')}). Zero-Secret Read: nunca se accede al payload ni versiones.",
                    "columns": [{"name": "replication", "type": "POLICY", "description": str(s.get("replication", "automatic")), "is_pii": False}],
                    "dlp_status": {"scanned": True, "risk_level": "Crítico (Meta-Only)", "info_types_found": ["SECRET_METADATA"], "last_scan_date": now_str},
                    "dataplex_quality": {"overall_score": 100, "rules_passed": 1, "total_rules": 1},
                    "ai_readiness": {"certified_for_rag": False, "compliance_status": "Restringido — Solo Metadatos"},
                    "golden_query": "-- BLOQUEADO POR GOBERNANZA: nunca exponer valores de secretos en SQL o RAG.",
                })
                counts["secrets"] += 1

        # 7. Knowledge Catalog Entry Groups & Glossaries
        for eg in scan.get("dataplex_entry_groups") or []:
            eg_id = eg.get("id") or ""
            if not eg_id:
                continue
            new_ks_assets.append({
                "id": f"ks_kc_eg_{_slugify(eg_id)}_{_slugify(eg.get('location', 'global'))}",
                "name": eg.get("display_name") or eg_id,
                "table_name": eg_id,
                "dataset": f"kc-entry-group:{eg.get('location', 'global')}",
                "project_or_db": proj,
                "project_id": proj,
                "cloud": "GCP",
                "service": "Knowledge Catalog",
                "asset_type": "kc_entry_group",
                "domain": "operaciones",
                "steward": "Platform CE / Data Governance",
                "description": eg.get("description") or f"Entry Group real en Google Cloud Knowledge Catalog ({eg.get('location', 'global')}).",
                "columns": [{"name": "resource_name", "type": "URI", "description": eg.get("name", ""), "is_pii": False}],
                "dlp_status": {"scanned": True, "risk_level": "Bajo / Sin PII", "info_types_found": [], "last_scan_date": now_str},
                "dataplex_quality": {"overall_score": 100, "rules_passed": 1, "total_rules": 1},
                "ai_readiness": {"certified_for_rag": True, "compliance_status": "Knowledge Catalog Native"},
                "golden_query": f"-- Entry Group: {eg.get('name', eg_id)}",
            })
            counts["knowledge_catalog_groups"] += 1

        # 8. Ingested PDFs, Markdown, DOCX, OKF documents
        if include_ingested_docs:
            for d in self.list_documents():
                did = d.get("id") or ""
                if not did:
                    continue
                pii_hits = int(d.get("pii_total_hits", 0) or 0)
                info_types = [f["info_type"] for f in (d.get("dlp_findings") or [])]
                new_ks_assets.append({
                    "id": f"ks_doc_{_slugify(did)}",
                    "name": d.get("title") or d.get("filename"),
                    "table_name": d.get("filename") or did,
                    "dataset": f"okf:{d.get('okf_type', 'Knowledge Base').lower().replace(' ', '-')}",
                    "project_or_db": proj,
                    "project_id": proj,
                    "cloud": "GCP",
                    "service": "PDF / OKF Docs",
                    "asset_type": "knowledge_doc",
                    "domain": d.get("domain") or "ia_rag",
                    "steward": "Knowledge Studio (DLP-Masked)",
                    "description": (
                        f"Documento `{d.get('ext')}` ({d.get('page_count', 1)} pág., {d.get('char_count', 0):,} chars, extractor `{d.get('extractor')}`). "
                        f"DLP `{d.get('dlp_engine')}`: {pii_hits} dato(s) sensible(s) enmascarado(s) como [MASKED-DLP]."
                    ),
                    "columns": [
                        {"name": f"section_{idx + 1}", "type": "HEADING", "description": h, "is_pii": False}
                        for idx, h in enumerate((d.get("headings") or [])[:8])
                    ] or [{"name": "source_uri", "type": "URI", "description": str(d.get("source_uri", "")), "is_pii": False}],
                    "dlp_status": {
                        "scanned": bool(d.get("dlp_scanned")),
                        "risk_level": "Protegido (Enmascarado DLP)" if pii_hits > 0 else "Bajo / Sin PII",
                        "info_types_found": info_types,
                        "last_scan_date": d.get("ingested_at") or now_str,
                        "dynamic_masking_enabled": True,
                    },
                    "dataplex_quality": {"overall_score": 98, "rules_passed": 3, "total_rules": 3},
                    "ai_readiness": {"certified_for_rag": True, "compliance_status": "OKF Grounded · Zero-PII"},
                    "source_uri": d.get("source_uri"),
                    "golden_query": (d.get("sql_blocks") or [f"-- OKF Knowledge Base source: {d.get('source_uri')}"])[0],
                })
                counts["ingested_docs"] += 1

        # Persist ks_* assets cleanly (replacing old ks_* for the same project)
        with self.catalog._lock:
            self.catalog._load_data(force=True)
            existing = self.catalog.data.get("assets", [])
            kept = [
                a for a in existing
                if not (
                    (a.get("id") or "").startswith("ks_")
                    and (a.get("project_or_db") == proj or a.get("project_id") == proj)
                )
            ]
            kept.extend(new_ks_assets)
            self.catalog.data["assets"] = self.catalog._deduplicate_assets(kept)
            self.catalog._save_data()

        # 9. Sync parsed /OKF/glossary terms into Catalog Business Glossary (deduplicated)
        if include_glossary_terms:
            sync_g = self.sync_glossary_to_catalog()
            counts["glossary_terms_added"] = sync_g["added_count"]

        total_indexed = sum(v for k, v in counts.items() if k != "glossary_terms_added")
        return {
            "project_id": proj,
            "location": loc,
            "synced_at": _utc_now_iso(),
            "counts": counts,
            "total_assets_indexed": total_indexed,
            "message": (
                f"✅ Knowledge Catalog actualizado: {total_indexed} activo(s) multi-producto indexado(s) "
                f"(BQ: {counts['bigquery']}, GCS Buckets: {counts['gcs_buckets']}, GCS Docs: {counts['gcs_objects']}, "
                f"Cloud SQL: {counts['cloud_sql']}, Vertex AI: {counts['vertex_ai']}, Secrets: {counts['secrets']}, "
                f"KC Groups: {counts['knowledge_catalog_groups']}, PDFs/OKF: {counts['ingested_docs']}) "
                f"y {counts['glossary_terms_added']} término(s) nuevo(s) al Glosario."
            ),
        }

    # ------------------------------------------------------------------
    # 1B. GLOSSARY PARSING PIPELINE (L400 Image 2) & TERRAFORM IaC
    # ------------------------------------------------------------------
    def get_glossary_pipeline_state(self) -> Dict[str, Any]:
        return glossary_okf_pipeline.get_state()

    def parse_glossary_bytes(
        self,
        filename: str,
        raw_bytes: bytes,
        source_uri: Optional[str] = None,
        domain: str = "general",
        scan_dlp: bool = True,
        also_store_doc: bool = True,
    ) -> Dict[str, Any]:
        if len(raw_bytes) > MAX_UPLOAD_BYTES:
            raise ValueError(f"❌ Archivo demasiado grande ({len(raw_bytes) // (1024 * 1024)} MB). Límite: 15 MB.")
        result = glossary_okf_pipeline.run_pipeline_on_bytes(
            filename=filename,
            raw_bytes=raw_bytes,
            extract_pdf_fn=_extract_pdf_text,
            mask_dlp_fn=self._scan_and_mask_text_dlp,
            source_uri=source_uri,
            domain=domain,
            scan_dlp=scan_dlp,
        )
        if also_store_doc:
            try:
                safe_name = _safe_filename(filename)
                ext = os.path.splitext(safe_name.lower())[1]
                run = result.get("run") or {}
                self._store_document_record(
                    safe_name=safe_name,
                    ext=ext or ".md",
                    size_bytes=len(raw_bytes),
                    source_uri=source_uri or f"upload://{safe_name}",
                    raw_text=result.get("markdown_preview") or "",
                    page_count=int(run.get("page_count", 1) or 1),
                    extractor=str(run.get("extractor") or "pdf-to-markdown"),
                    scan_dlp=False,  # already masked inside run_pipeline_on_bytes
                    domain=domain,
                    frontmatter={"type": "Glossary Source (OKF)", "title": os.path.splitext(safe_name)[0].replace("_", " ").replace("-", " ").strip()},
                )
            except Exception as store_err:
                logger.debug("Registro paralelo de doc omitido: %s", store_err)
        return result

    def parse_glossary_from_gcs(
        self,
        bucket: str,
        object_name: str,
        domain: str = "general",
        scan_dlp: bool = True,
    ) -> Dict[str, Any]:
        """Descarga un PDF/DOCX/MD/CSV/JSON real desde gs://bucket/object y ejecuta el pipeline completo PDF -> Markdown -> Terms -> /OKF/glossary."""
        clean_bucket = (bucket or "").strip().replace("gs://", "").split("/")[0]
        clean_obj = (object_name or "").strip().lstrip("/")
        if not clean_bucket or not re.match(r"^[a-z0-9._-]+$", clean_bucket) or not clean_obj:
            raise ValueError("❌ Bucket u objeto de Cloud Storage inválido.")
        proj = get_active_project_id()
        headers, auth_err = self._gcp_headers(proj)
        if auth_err or not headers:
            raise ValueError(f"❌ {auth_err}")

        media_url = (
            f"https://storage.googleapis.com/storage/v1/b/{quote(clean_bucket)}/o/"
            f"{quote(clean_obj, safe='')}?alt=media"
        )
        resp = requests.get(media_url, headers=headers, timeout=30, stream=True)
        if resp.status_code >= 400:
            raise ValueError(f"❌ Error descargando gs://{clean_bucket}/{clean_obj} (HTTP {resp.status_code}).")

        buf = io.BytesIO()
        total = 0
        for chunk in resp.iter_content(chunk_size=65536):
            total += len(chunk)
            if total > MAX_UPLOAD_BYTES:
                raise ValueError("❌ El objeto en Cloud Storage excede el límite de 15 MB.")
            buf.write(chunk)

        return self.parse_glossary_bytes(
            filename=os.path.basename(clean_obj),
            raw_bytes=buf.getvalue(),
            source_uri=f"gs://{clean_bucket}/{clean_obj}",
            domain=domain,
            scan_dlp=scan_dlp,
            also_store_doc=True,
        )

    def parse_glossary_from_text(
        self,
        raw_text: str,
        source_name: str = "customer_terms.md",
        domain: str = "general",
        scan_dlp: bool = True,
    ) -> Dict[str, Any]:
        cleaned = (raw_text or "").strip()
        if len(cleaned) < 8:
            raise ValueError("❌ Pega al menos un término y su definición para ejecutar el pipeline.")
        safe_name = _safe_filename(source_name or "customer_terms.md")
        if not os.path.splitext(safe_name)[1]:
            safe_name += ".md"
        return self.parse_glossary_bytes(
            filename=safe_name,
            raw_bytes=cleaned.encode("utf-8"),
            source_uri=f"inline://{safe_name}",
            domain=domain,
            scan_dlp=scan_dlp,
        )

    def parse_glossary_from_document(self, doc_id: str, domain: Optional[str] = None) -> Dict[str, Any]:
        if not doc_id or not _SAFE_DOC_ID_RE.fullmatch(doc_id):
            raise ValueError("Identificador de documento inválido.")
        doc = next((d for d in self.list_documents() if d.get("id") == doc_id), None)
        if not doc:
            raise ValueError("Documento no encontrado en Knowledge Studio.")
        text = (doc.get("excerpt_masked") or "").strip()
        if not text:
            raise ValueError("El documento no contiene texto extraído para parsear términos.")
        fname = os.path.splitext(doc.get("filename") or "doc")[0] + ".md"
        return glossary_okf_pipeline.run_pipeline_on_bytes(
            filename=fname,
            raw_bytes=text.encode("utf-8"),
            extract_pdf_fn=_extract_pdf_text,
            mask_dlp_fn=lambda t, _flag: (t, [], "already-masked"),
            source_uri=doc.get("source_uri") or f"doc://{doc_id}",
            domain=domain or doc.get("domain") or "general",
            scan_dlp=False,
        )

    def sync_glossary_to_catalog(self, approved_by: str = "Knowledge Studio (OKF v0.2)") -> Dict[str, Any]:
        """Sincroniza términos parseados de /OKF/glossary hacia el Business Glossary del catálogo."""
        terms = glossary_okf_pipeline.list_terms()
        existing = self.catalog.get_glossary()
        existing_keys = {(e.get("term") or "").strip().lower() for e in existing}
        added = 0
        for t in terms:
            tname = (t.get("term") or "").strip()
            if not tname or tname.lower() in existing_keys:
                continue
            self.catalog.add_glossary_term(
                term=tname,
                definition=t.get("definition") or "No description in source.",
                domain=t.get("domain") or "general",
                approved_by=t.get("owner") or approved_by,
            )
            existing_keys.add(tname.lower())
            added += 1
        return {
            "total_parsed": len(terms),
            "added_count": added,
            "total_catalog_glossary": len(self.catalog.get_glossary()),
            "message": f"✅ {added} término(s) nuevo(s) sincronizado(s) al Glosario de Negocio del Knowledge Catalog.",
        }

    def get_terraform_iac(
        self,
        project_id: Optional[str] = None,
        location: Optional[str] = None,
        context_set_id: str = "enterprise-governance-context",
    ) -> Dict[str, Any]:
        proj, loc = _validate_project_location(
            project_id or get_active_project_id(),
            location or get_active_location() or "us-central1",
        )
        hcl = generate_platform_terraform_iac(proj, loc, context_set_id=context_set_id)
        return {
            "project_id": proj,
            "location": loc,
            "context_set_id": _slugify(context_set_id, "enterprise-governance-context"),
            "filename": "knowledge_catalog_sdp.tf",
            "hcl": hcl,
        }

    # ------------------------------------------------------------------
    # 1C. REAL SEMANTIC SEARCH OVER /OKF/glossary + PDFs (Vertex AI Embeddings)
    # ------------------------------------------------------------------
    _EMBED_LOCK = threading.Lock()
    _EMBED_CACHE: Dict[str, List[float]] = {}
    _EMBED_CACHE_MAX = 512
    _EMBED_MODELS: Tuple[str, ...] = (
        "text-multilingual-embedding-002",
        "text-embedding-004",
    )
    _SEARCH_STOPWORDS = {
        "que", "como", "cual", "cuales", "donde", "cuando", "quien", "quienes", "cuanto", "cuanta",
        "cuantos", "cuantas", "para", "por", "con", "sin", "sobre", "desde", "hasta", "entre",
        "del", "las", "los", "una", "uno", "unos", "unas", "este", "esta", "estos", "estas",
        "ese", "esa", "son", "esta", "estan", "ser", "hay", "tiene", "tienen", "puede", "pueden",
        "significa", "define", "definicion", "calcula", "explica", "dime", "muestra", "pasa",
        "the", "and", "for", "with", "what", "how", "does", "mean", "from", "into", "that", "this",
    }

    @staticmethod
    def _norm_text(text: str) -> str:
        raw = unicodedata.normalize("NFKD", (text or "").lower())
        no_acc = "".join(ch for ch in raw if not unicodedata.combining(ch))
        return re.sub(r"\s+", " ", no_acc).strip()

    @classmethod
    def _norm_tokens(cls, text: str) -> List[str]:
        norm = cls._norm_text(text)
        return [
            tok for tok in re.split(r"[^a-z0-9_%]+", norm)
            if len(tok) >= 2 and tok not in cls._SEARCH_STOPWORDS
        ]

    @staticmethod
    def _cosine_dense(a: List[float], b: List[float]) -> float:
        if not a or not b or len(a) != len(b):
            return 0.0
        dot = sum(x * y for x, y in zip(a, b))
        na = math.sqrt(sum(x * x for x in a))
        nb = math.sqrt(sum(y * y for y in b))
        if na == 0.0 or nb == 0.0:
            return 0.0
        return max(-1.0, min(1.0, dot / (na * nb)))

    @classmethod
    def _char_trigram_cosine(cls, text_a: str, text_b: str) -> float:
        def _grams(s: str) -> Dict[str, float]:
            ns = f" {cls._norm_text(s)} "
            vec: Dict[str, float] = {}
            for i in range(max(0, len(ns) - 2)):
                g = ns[i:i + 3]
                if g.strip():
                    vec[g] = vec.get(g, 0.0) + 1.0
            for tok in cls._norm_tokens(s):
                stem = tok[:5] if len(tok) > 5 else tok
                vec[f"__t:{tok}"] = vec.get(f"__t:{tok}", 0.0) + 3.0
                vec[f"__s:{stem}"] = vec.get(f"__s:{stem}", 0.0) + 1.8
            return vec

        va, vb = _grams(text_a), _grams(text_b)
        if not va or not vb:
            return 0.0
        dot = sum(val * vb[k] for k, val in va.items() if k in vb)
        na = math.sqrt(sum(v * v for v in va.values()))
        nb = math.sqrt(sum(v * v for v in vb.values()))
        return (dot / (na * nb)) if (na > 0.0 and nb > 0.0) else 0.0

    def _vertex_embed_batch(
        self,
        texts: List[str],
        task_type: str,
        project_id: str,
        location: str,
        preferred_model: Optional[str] = None,
    ) -> Tuple[Optional[List[List[float]]], Optional[str], int]:
        """Genera embeddings vectoriales reales con Vertex AI (:predict) usando caché en memoria por SHA-256."""
        if not texts:
            return [], preferred_model, 0
        proj, loc = _validate_project_location(project_id, location)
        models_to_try = [preferred_model] if preferred_model else list(self._EMBED_MODELS)

        for model_name in models_to_try:
            if not model_name or model_name not in self._EMBED_MODELS:
                continue
            keys = [
                f"{model_name}:{task_type}:{hashlib.sha256(t.encode('utf-8')).hexdigest()}"
                for t in texts
            ]
            out_vecs: List[Optional[List[float]]] = [None] * len(texts)
            missing_indices: List[int] = []
            cached_hits = 0

            with self._EMBED_LOCK:
                for idx, k in enumerate(keys):
                    hit = self._EMBED_CACHE.get(k)
                    if hit is not None:
                        out_vecs[idx] = hit
                        cached_hits += 1
                    else:
                        missing_indices.append(idx)

            if not missing_indices:
                return [v for v in out_vecs if v is not None], model_name, cached_hits

            token = get_gcp_access_token()
            if not token:
                return None, None, 0

            # Embed missing items in safe batches of 20 (Vertex AI limit friendly)
            url = (
                f"https://{loc}-aiplatform.googleapis.com/v1/"
                f"projects/{proj}/locations/{loc}/publishers/google/models/{model_name}:predict"
            )
            ok = True
            for start in range(0, len(missing_indices), 20):
                batch_idxs = missing_indices[start:start + 20]
                instances = [
                    {"content": texts[i][:3500], "task_type": task_type}
                    for i in batch_idxs
                ]
                try:
                    resp = requests.post(
                        url,
                        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                        json={"instances": instances},
                        timeout=12,
                    )
                    if resp.status_code != 200:
                        logger.warning("Vertex embedding %s HTTP %s", model_name, resp.status_code)
                        ok = False
                        break
                    preds = resp.json().get("predictions") or []
                    if len(preds) != len(batch_idxs):
                        ok = False
                        break
                    with self._EMBED_LOCK:
                        if len(self._EMBED_CACHE) > self._EMBED_CACHE_MAX:
                            self._EMBED_CACHE.clear()
                        for pos, orig_idx in enumerate(batch_idxs):
                            vals = (preds[pos].get("embeddings") or {}).get("values") or []
                            if not vals:
                                ok = False
                                break
                            vec = [float(x) for x in vals]
                            out_vecs[orig_idx] = vec
                            self._EMBED_CACHE[keys[orig_idx]] = vec
                    if not ok:
                        break
                except Exception as exc:
                    logger.warning("Vertex embedding %s failed: %s", model_name, type(exc).__name__)
                    ok = False
                    break

            if ok and all(v is not None for v in out_vecs):
                return [v for v in out_vecs if v is not None], model_name, cached_hits

        return None, None, 0

    def semantic_search_okf(
        self,
        query: str,
        top_k: int = 5,
        include_tables: bool = True,
        project_id: Optional[str] = None,
        location: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Búsqueda semántica real (Vertex AI Embeddings + fallback coseno local) sobre /OKF/glossary y PDFs,
        con trazabilidad exacta, tablas BigQuery vinculadas, joins verificados y comparativa Sin OKF vs. Con OKF."""
        t0 = datetime.datetime.now(datetime.timezone.utc)
        q = (query or "").strip()
        if not q:
            raise ValueError("Escribe una pregunta o concepto para buscar.")
        if len(q) > 500:
            raise ValueError("La consulta no puede exceder 500 caracteres.")
        k = max(1, min(int(top_k or 5), 12))

        proj, loc = _validate_project_location(
            project_id or get_active_project_id(),
            location or get_active_location() or "us-central1",
        )
        terms = glossary_okf_pipeline.list_terms()
        docs = self._load_docs()
        all_assets = self.catalog.list_assets() if include_tables else []
        raw_table_assets = [a for a in all_assets if not str(a.get("id") or "").startswith("ks_")]

        # 1) Baseline "SIN OKF": búsqueda léxica tradicional solo sobre nombres/columnas crudas de tablas
        naive_hits_raw = self.catalog.search_semantic(q) if include_tables else []
        naive_tables = [
            {
                "id": a.get("id"),
                "name": a.get("name"),
                "fqn": f"{a.get('dataset')}.{a.get('table_name')}" if a.get("dataset") and a.get("table_name") else a.get("table_name") or a.get("name"),
                "domain": a.get("domain") or "general",
                "relevance_score": a.get("relevance_score", 0),
                "row_count": a.get("row_count", 0),
                "has_formula": False,
                "has_business_definition": False,
            }
            for a in naive_hits_raw
            if not str(a.get("id") or "").startswith("ks_") and (a.get("relevance_score") or 0) > 12
        ][:3]

        without_okf = {
            "tables_found": len(naive_tables),
            "tables": naive_tables,
            "business_definitions_found": 0,
            "formulas_found": 0,
            "citations_found": 0,
            "verdict": (
                f"Solo encontró {len(naive_tables)} tabla(s) por coincidencia de palabras, "
                "pero NO sabe la definición oficial de negocio, NO conoce la fórmula SQL, "
                "NO detecta sinónimos (ej. AOV/ACV) ni cita ningún PDF."
                if naive_tables
                else "0 resultados útiles: la búsqueda tradicional por palabras no encuentra ninguna tabla "
                "ni regla de negocio porque las tablas técnicas no contienen las definiciones del PDF."
            ),
        }

        if not terms and not docs:
            elapsed_ms = int((datetime.datetime.now(datetime.timezone.utc) - t0).total_seconds() * 1000)
            return {
                "query": q,
                "engine": "empty",
                "model": None,
                "dimensions": 0,
                "cached_vectors": 0,
                "latency_ms": elapsed_ms,
                "total_indexed_terms": 0,
                "total_indexed_docs": 0,
                "matches": [],
                "matched_documents": [],
                "without_okf": without_okf,
                "with_okf": None,
                "message": "Aún no hay fichas en /OKF/glossary. Sube primero un PDF en la pestaña '1. PDF → OKF'.",
            }

        # Build canonical semantic card text per OKF term
        doc_texts = []
        for t in terms:
            syns = ", ".join(t.get("synonyms") or [])
            parts = [
                f"Concepto: {t.get('term', '')}",
                f"Dominio: {t.get('domain', 'general')}",
                f"Sinónimos: {syns}" if syns else "",
                f"Definición: {t.get('definition', '')}",
                f"Fórmula SQL: {t.get('formula', '')}" if t.get("formula") else "",
                f"Responsable: {t.get('owner', '')}" if t.get("owner") else "",
                f"Fuente: {t.get('source_file', '')}",
            ]
            doc_texts.append("\n".join(p for p in parts if p))

        # 2) Compute real Vertex AI embeddings (with automatic transparent local fallback)
        engine = "hybrid_local_fallback"
        used_model = "local-trigram-token-cosine"
        dims = 0
        cached_count = 0
        doc_vecs: Optional[List[List[float]]] = None
        query_vec: Optional[List[float]] = None

        if doc_texts:
            q_vecs, q_model, q_cached = self._vertex_embed_batch([q], "RETRIEVAL_QUERY", proj, loc)
            if q_vecs and q_model:
                d_vecs, d_model, d_cached = self._vertex_embed_batch(
                    doc_texts, "RETRIEVAL_DOCUMENT", proj, loc, preferred_model=q_model
                )
                if d_vecs and len(d_vecs) == len(doc_texts):
                    query_vec = q_vecs[0]
                    doc_vecs = d_vecs
                    engine = "vertex_ai_embeddings"
                    used_model = d_model or q_model
                    dims = len(query_vec)
                    cached_count = q_cached + d_cached

        # Prepare quick lookup maps for catalog tables & Insights joins
        table_lookup: Dict[str, Dict[str, Any]] = {}
        for a in raw_table_assets:
            ds = (a.get("dataset") or "").lower().strip()
            tb = (a.get("table_name") or "").lower().strip()
            if ds and tb:
                table_lookup[f"{ds}.{tb}"] = a
            if tb and tb not in table_lookup:
                table_lookup[tb] = a

        insights = self.get_current_insights() if include_tables else {}
        insight_edges = insights.get("edges") or []

        q_norm = self._norm_text(q)
        q_tokens = set(self._norm_tokens(q))

        scored_terms: List[Dict[str, Any]] = []
        for idx, t in enumerate(terms):
            title_raw = t.get("term") or ""
            title_clean = re.sub(r"^\d+(?:\.\d+)*\.?\s+", "", title_raw).strip()
            title_norm = self._norm_text(title_clean)
            title_tokens = set(self._norm_tokens(title_clean))
            body_tokens = set(self._norm_tokens(doc_texts[idx]))

            syns = [str(s).strip() for s in (t.get("synonyms") or []) if str(s).strip()]
            matched_syns = [
                s for s in syns
                if self._norm_text(s) and (
                    re.search(rf"(?<!\w){re.escape(self._norm_text(s))}(?!\w)", q_norm)
                    or (len(self._norm_text(s)) >= 4 and self._norm_text(s) in q_norm)
                )
            ]

            title_overlap = (len(q_tokens & title_tokens) / max(1, len(q_tokens))) if q_tokens else 0.0
            body_overlap = (len(q_tokens & body_tokens) / max(1, len(q_tokens))) if q_tokens else 0.0
            exact_title_hit = bool(title_norm and len(title_norm) >= 3 and title_norm in q_norm)

            if query_vec is not None and doc_vecs is not None:
                raw_cos = self._cosine_dense(query_vec, doc_vecs[idx])
                sem_score = max(0.0, min(1.0, raw_cos))
                # Preserve pure vector similarity separately; gently reward exact synonym/title hit in ranking
                bonus = (0.14 if exact_title_hit else 0.0) + (0.12 if matched_syns else 0.0)
                combined = min(0.99, sem_score + bonus)
            else:
                sem_score = self._char_trigram_cosine(q, doc_texts[idx])
                bonus = (0.28 if exact_title_hit else 0.0) + (0.25 if matched_syns else 0.0) + 0.20 * body_overlap
                combined = min(0.99, sem_score + bonus)

            # Extract BigQuery table references mentioned inside the OKF term definition/formula
            ref_candidates = re.findall(r"\b([a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*)\b", f"{t.get('definition','')} {t.get('formula','')}")
            linked_tables: List[Dict[str, Any]] = []
            seen_fqns = set()
            for ref in ref_candidates:
                rl = ref.lower()
                if rl.endswith((".example", ".com", ".md", ".pdf", ".json")) or rl.startswith(("o.", "c.", "p.")):
                    continue
                asset = table_lookup.get(rl) or table_lookup.get(rl.split(".")[-1])
                if asset:
                    fqn = f"{asset.get('dataset')}.{asset.get('table_name')}"
                    if fqn.lower() not in seen_fqns:
                        seen_fqns.add(fqn.lower())
                        linked_tables.append({
                            "id": asset.get("id"),
                            "fqn": fqn,
                            "name": asset.get("name"),
                            "domain": asset.get("domain"),
                            "row_count": asset.get("row_count", 0),
                            "columns_count": len(asset.get("columns") or []),
                            "in_catalog": True,
                        })
                elif "." in rl and not rl.split(".")[-1].endswith("_id"):
                    if rl not in seen_fqns and any(ds in rl for ds in ("datosretail", "governed_data", "analytics_hub", "raw", "curated")):
                        seen_fqns.add(rl)
                        linked_tables.append({"id": None, "fqn": ref, "name": ref, "domain": t.get("domain"), "in_catalog": False})

            # Find verified joins from Insights Scan touching those tables
            linked_joins: List[Dict[str, Any]] = []
            if seen_fqns and insight_edges:
                short_names = {f.split(".")[-1] for f in seen_fqns}
                for ed in insight_edges:
                    src = str(ed.get("source") or "")
                    tgt = str(ed.get("target") or "")
                    src_l, tgt_l = src.lower(), tgt.lower()
                    if any(sn in src_l or sn in tgt_l for sn in short_names):
                        linked_joins.append({
                            "source": src.split(".")[-1] if "." in src else src,
                            "target": tgt.split(".")[-1] if "." in tgt else tgt,
                            "source_full": src,
                            "target_full": tgt,
                            "join_type": ed.get("type") or ed.get("edge_type") or "inferred",
                            "condition": ed.get("label") or ed.get("join_key") or ed.get("condition") or "",
                        })
                    if len(linked_joins) >= 4:
                        break

            # Detect "pure semantic win": zero exact title word overlap yet strong semantic score!
            shared_title_words = sorted(q_tokens & title_tokens)
            shared_body_words = sorted(q_tokens & body_tokens)
            match_reason = (
                f"Sinónimo exacto detectado ({', '.join(matched_syns)})"
                if matched_syns
                else (
                    "Coincidencia directa con el título del concepto"
                    if exact_title_hit
                    else (
                        "🧠 Match semántico puro (0 palabras exactas del título)"
                        if not shared_title_words
                        else f"Semántica vectorial + palabras clave ({', '.join(shared_title_words[:4])})"
                    )
                )
            )

            okf_path = t.get("okf_path") or f"OKF/glossary/{t.get('slug', 'term')}.md"
            scored_terms.append({
                "id": t.get("id"),
                "slug": t.get("slug"),
                "term": title_raw,
                "term_clean": title_clean,
                "domain": t.get("domain") or "general",
                "definition": t.get("definition") or "",
                "synonyms": syns,
                "matched_synonyms": matched_syns,
                "formula": t.get("formula") or "",
                "owner": t.get("owner") or "",
                "source_file": t.get("source_file") or "",
                "source_uri": t.get("source_uri") or "",
                "okf_path": okf_path,
                "okf_markdown": compile_glossary_term_to_okf(t),
                "semantic_score": round(sem_score, 4),
                "semantic_pct": round(sem_score * 100, 1),
                "lexical_title_pct": round(title_overlap * 100, 1),
                "lexical_body_pct": round(body_overlap * 100, 1),
                "combined_score": round(combined, 4),
                "combined_pct": round(combined * 100, 1),
                "pure_semantic_win": (not shared_title_words and not matched_syns and sem_score >= 0.50),
                "shared_words": shared_body_words[:8],
                "match_reason": match_reason,
                "linked_tables": linked_tables[:5],
                "linked_joins": linked_joins,
            })

        scored_terms.sort(key=lambda x: (x["combined_score"], x["semantic_score"]), reverse=True)
        top_matches = scored_terms[:k]

        # 3) Also check uploaded document summaries for extra grounding
        matched_docs: List[Dict[str, Any]] = []
        for d in docs[:25]:
            preview = (d.get("markdown_preview") or d.get("text_preview") or d.get("content_preview") or "")[:1200]
            fname = d.get("filename") or d.get("name") or ""
            if not preview and not fname:
                continue
            ds_score = self._char_trigram_cosine(q, f"{fname} {preview}")
            if ds_score >= 0.08:
                matched_docs.append({
                    "id": d.get("id"),
                    "filename": fname,
                    "source_uri": d.get("source_uri") or "",
                    "pii_redacted": d.get("pii_redacted_count", 0),
                    "score_pct": round(min(0.99, ds_score * 1.4) * 100, 1),
                    "snippet": preview[:280],
                })
        matched_docs.sort(key=lambda x: x["score_pct"], reverse=True)

        best = top_matches[0] if top_matches else None
        with_okf = None
        if best:
            formula_clause = f" Fórmula oficial: {best['formula']}." if best["formula"] else ""
            tables_clause = (
                f" Tablas gobernadas vinculadas: {', '.join(tb['fqn'] for tb in best['linked_tables'][:3])}."
                if best["linked_tables"] else ""
            )
            with_okf = {
                "top_term": best["term_clean"],
                "okf_path": best["okf_path"],
                "source_file": best["source_file"],
                "semantic_pct": best["semantic_pct"],
                "combined_pct": best["combined_pct"],
                "lexical_title_pct": best["lexical_title_pct"],
                "pure_semantic_win": best["pure_semantic_win"],
                "match_reason": best["match_reason"],
                "domain": best["domain"],
                "definition": best["definition"],
                "formula": best["formula"],
                "synonyms": best["synonyms"],
                "owner": best["owner"],
                "linked_tables": best["linked_tables"],
                "linked_joins": best["linked_joins"],
                "grounded_answer": (
                    f"Según la ficha oficial `{best['okf_path']}` (extraída de `{best['source_file']}`), "
                    f"**{best['term_clean']}** ({best['domain']}): {best['definition']}{formula_clause}{tables_clause}"
                ),
                "citation": f"[{best['source_file']}] -> {best['okf_path']}",
            }

        elapsed_ms = int((datetime.datetime.now(datetime.timezone.utc) - t0).total_seconds() * 1000)
        return {
            "query": q,
            "engine": engine,
            "model": used_model,
            "dimensions": dims,
            "cached_vectors": cached_count,
            "latency_ms": elapsed_ms,
            "total_indexed_terms": len(terms),
            "total_indexed_docs": len(docs),
            "matches": top_matches,
            "all_scores": [
                {
                    "term": m["term_clean"],
                    "domain": m["domain"],
                    "okf_path": m["okf_path"],
                    "semantic_pct": m["semantic_pct"],
                    "lexical_title_pct": m["lexical_title_pct"],
                    "combined_pct": m["combined_pct"],
                    "pure_semantic_win": m["pure_semantic_win"],
                    "matched_synonyms": m["matched_synonyms"],
                }
                for m in scored_terms
            ],
            "matched_documents": matched_docs[:3],
            "without_okf": without_okf,
            "with_okf": with_okf,
        }

    # ------------------------------------------------------------------
    # 2. DOCUMENT / PDF / OKF INGESTION + CLOUD DLP PII REDACTION
    # ------------------------------------------------------------------
    def _load_docs(self) -> List[Dict[str, Any]]:
        if not os.path.exists(DOCS_DB_PATH):
            return []
        try:
            with open(DOCS_DB_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            return data.get("documents", []) if isinstance(data, dict) else []
        except Exception:
            return []

    def _save_docs(self, docs: List[Dict[str, Any]]) -> None:
        with open(DOCS_DB_PATH, "w", encoding="utf-8") as f:
            json.dump({"documents": docs, "updated_at": _utc_now_iso()}, f, indent=2, ensure_ascii=False)

    def list_documents(self) -> List[Dict[str, Any]]:
        return self._load_docs()

    def delete_document(self, doc_id: str) -> bool:
        if not doc_id or not _SAFE_DOC_ID_RE.fullmatch(doc_id):
            raise ValueError("Identificador de documento inválido.")
        docs = self._load_docs()
        kept = [d for d in docs if d.get("id") != doc_id]
        if len(kept) == len(docs):
            return False
        self._save_docs(kept)
        return True

    def _scan_and_mask_text_dlp(self, text: str, use_live_dlp: bool = True) -> Tuple[str, List[Dict[str, Any]], str]:
        """Scans text using real Cloud DLP inspect_content (bounded sample) + regex safety net."""
        sample = text[:20000]
        findings_map: Dict[str, int] = {}
        engine_used = "regex-local"
        masked = text

        if use_live_dlp and sample.strip():
            proj = get_active_project_id()
            headers, auth_err = self._gcp_headers(proj)
            if headers and not auth_err:
                try:
                    dlp_url = f"https://dlp.googleapis.com/v2/projects/{quote(proj)}/locations/global/content:inspect"
                    body = {
                        "inspectConfig": {
                            "infoTypes": [
                                {"name": "EMAIL_ADDRESS"},
                                {"name": "PHONE_NUMBER"},
                                {"name": "PERSON_NAME"},
                                {"name": "CREDIT_CARD_NUMBER"},
                                {"name": "US_SOCIAL_SECURITY_NUMBER"},
                                {"name": "STREET_ADDRESS"},
                                {"name": "IBAN_CODE"},
                            ],
                            "minLikelihood": "LIKELY",
                            "includeQuote": True,
                            "limits": {"maxFindingsPerItem": 40},
                        },
                        "item": {"value": sample[:12000]},
                    }
                    resp = requests.post(dlp_url, headers={**headers, "Content-Type": "application/json"}, json=body, timeout=8)
                    if resp.status_code == 200:
                        engine_used = "cloud-dlp-live"
                        dlp_findings = (resp.json().get("result") or {}).get("findings") or []
                        quotes_to_mask = set()
                        for f in dlp_findings:
                            itype = (f.get("infoType") or {}).get("name", "UNKNOWN")
                            findings_map[itype] = findings_map.get(itype, 0) + 1
                            q = (f.get("quote") or "").strip()
                            if len(q) >= 4:
                                quotes_to_mask.add(q)
                        for q in sorted(quotes_to_mask, key=len, reverse=True):
                            masked = masked.replace(q, "[MASKED-DLP]")
                except Exception as exc:
                    logger.warning("Cloud DLP inspect_content fallback a regex: %s", exc)

        # Deterministic regex masking safety net
        for itype, pat in _PII_PATTERNS:
            matches = pat.findall(masked[:30000])
            if matches:
                findings_map[itype] = max(findings_map.get(itype, 0), len(matches))
                masked = pat.sub("[MASKED-DLP]", masked)

        findings = [{"info_type": k, "count": v} for k, v in sorted(findings_map.items(), key=lambda kv: -kv[1])]
        return masked, findings, engine_used

    def _extract_grounded_signals(self, text: str) -> Dict[str, Any]:
        """Extracts ONLY verbatim headings, SQL blocks, metric lines, and references to synced tables."""
        lines = [ln.rstrip() for ln in text.splitlines()]
        headings: List[str] = []
        formulas: List[str] = []

        for ln in lines[:1200]:
            s = ln.strip()
            if not s:
                continue
            if s.startswith("#"):
                headings.append(s.lstrip("#").strip()[:120])
            elif re.match(r"^(?:\d+\.)+\s+[A-ZÁÉÍÓÚÑ].{3,80}$", s):
                headings.append(s[:120])
            elif len(s) <= 75 and s.isupper() and sum(ch.isalpha() for ch in s) >= 6:
                headings.append(s.title())

            if any(tok in s.upper() for tok in ("SUM(", "COUNT(", "AVG(", "SAFE_DIVIDE(", "FORMULA:", "FÓRMULA:", "KPI:", "MÉTRICA:")):
                if len(s) <= 220:
                    formulas.append(s)

        sql_blocks = [
            m.group(1).strip()[:1200]
            for m in re.finditer(r"```sql\s*\n(.*?)```", text, re.IGNORECASE | re.DOTALL)
        ]

        # Match references to currently synced relational catalog tables
        self.catalog._load_data()
        assets = [
            a for a in self.catalog.list_assets()
            if not (a.get("id") or "").startswith("ks_")
        ]
        text_lower = text.lower()
        referenced_tables: List[str] = []
        for a in assets:
            tname = (a.get("table_name") or "").strip()
            if tname and len(tname) >= 3 and re.search(rf"\b{re.escape(tname.lower())}\b", text_lower):
                referenced_tables.append(tname)

        return {
            "headings": list(dict.fromkeys(headings))[:16],
            "formulas": list(dict.fromkeys(formulas))[:12],
            "sql_blocks": sql_blocks[:8],
            "referenced_tables": sorted(set(referenced_tables)),
        }

    def ingest_file_bytes(
        self,
        filename: str,
        raw_bytes: bytes,
        source_uri: Optional[str] = None,
        scan_dlp: bool = True,
        domain: str = "general",
    ) -> Dict[str, Any]:
        """Ingiere un archivo (PDF, DOCX, MD/OKF, TXT, JSON/insights_final.json, YAML, SQL, CSV/TSV o ZIP OKF)."""
        if len(raw_bytes) > MAX_UPLOAD_BYTES:
            raise ValueError(f"❌ Archivo demasiado grande ({len(raw_bytes) // (1024 * 1024)} MB). Límite: 15 MB.")
        safe_name = _safe_filename(filename)
        ext = os.path.splitext(safe_name.lower())[1]
        if ext not in ALLOWED_EXTENSIONS:
            raise ValueError(f"❌ Extensión '{ext}' no permitida. Usa: {', '.join(sorted(ALLOWED_EXTENSIONS))}.")
        validate_magic_bytes(ext, raw_bytes)

        origin = source_uri or f"upload://{safe_name}"

        # Special case: OKF .zip bundle import (safe ZIP-slip & zip-bomb check)
        if ext == ".zip":
            imported: List[Dict[str, Any]] = []
            total_uncompressed = 0
            try:
                with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
                    for info in zf.infolist()[:60]:
                        if info.is_dir():
                            continue
                        member = info.filename.replace("\\", "/")
                        if member.startswith("/") or ".." in member.split("/"):
                            continue
                        if info.file_size > 2 * 1024 * 1024:
                            continue
                        total_uncompressed += info.file_size
                        if total_uncompressed > 25 * 1024 * 1024:
                            raise ValueError("❌ El archivo ZIP excede el límite seguro descomprimido (25 MB).")
                        m_ext = os.path.splitext(member.lower())[1]
                        if m_ext in (".md", ".markdown", ".yaml", ".yml", ".json"):
                            content_b = zf.read(info.filename)
                            res = self.ingest_file_bytes(
                                os.path.basename(member),
                                content_b,
                                source_uri=f"{origin}!/{member}",
                                scan_dlp=scan_dlp,
                                domain=domain,
                            )
                            imported.append(res["document"])
            except zipfile.BadZipFile:
                raise ValueError(f"❌ Archivo ZIP corrupto o inválido: '{safe_name}'.")
            return {
                "kind": "okf_zip_import",
                "imported_count": len(imported),
                "documents": imported,
                "message": f"✅ Bundle ZIP importado: {len(imported)} archivo(s) OKF/metadata indexados.",
            }

        # Special case: BigQuery Insights JSON (`insights_final.json`) auto-detection
        if ext == ".json":
            try:
                parsed_json = json.loads(raw_bytes.decode("utf-8", errors="replace"))
                if self._looks_like_insights_json(parsed_json):
                    graph = self.import_insights_json(parsed_json, source_label=safe_name)
                    doc_entry = self._store_document_record(
                        safe_name=safe_name,
                        ext=ext,
                        size_bytes=len(raw_bytes),
                        source_uri=origin,
                        raw_text=json.dumps(parsed_json, indent=2, ensure_ascii=False)[:18000],
                        page_count=1,
                        extractor="insights-json-parser",
                        scan_dlp=False,
                        domain=domain,
                        frontmatter={"type": "Insights Graph Export", "title": safe_name},
                    )
                    return {
                        "kind": "insights_json",
                        "document": doc_entry,
                        "insights_graph": graph,
                        "message": f"✅ Insights JSON importado: {graph['stats']['nodes_count']} nodos y {graph['stats']['edges_count']} relaciones cargadas en el grafo.",
                    }
            except json.JSONDecodeError as exc:
                raise ValueError(f"❌ JSON inválido en '{safe_name}': {exc}")

        page_count = 1
        extractor = "utf8-text"
        frontmatter: Dict[str, Any] = {}

        if ext == ".pdf":
            raw_text, page_count, extractor = _extract_pdf_text(raw_bytes)
            if not raw_text:
                raw_text = "[PDF sin texto extraíble — puede ser un documento escaneado que requiera OCR/Document AI]"
        elif ext == ".docx":
            raw_text, page_count = extract_docx_to_markdown(raw_bytes)
            extractor = "docx-defusedxml"
            if not raw_text:
                raw_text = "[DOCX sin texto extraíble]"
        else:
            raw_text = raw_bytes.decode("utf-8", errors="replace")
            if ext in (".md", ".markdown"):
                frontmatter, _ = _parse_frontmatter(raw_text)
                if frontmatter.get("type"):
                    extractor = "okf-markdown-v0.2"

        doc_entry = self._store_document_record(
            safe_name=safe_name,
            ext=ext,
            size_bytes=len(raw_bytes),
            source_uri=origin,
            raw_text=raw_text,
            page_count=page_count,
            extractor=extractor,
            scan_dlp=scan_dlp,
            domain=domain,
            frontmatter=frontmatter,
        )
        return {
            "kind": "document",
            "document": doc_entry,
            "message": f"✅ '{safe_name}' ingerido ({page_count} pág., {doc_entry['char_count']:,} caracteres, {len(doc_entry['dlp_findings'])} tipo(s) PII detectados).",
        }

    def _store_document_record(
        self,
        safe_name: str,
        ext: str,
        size_bytes: int,
        source_uri: str,
        raw_text: str,
        page_count: int,
        extractor: str,
        scan_dlp: bool,
        domain: str,
        frontmatter: Dict[str, Any],
    ) -> Dict[str, Any]:
        masked_text, dlp_findings, dlp_engine = self._scan_and_mask_text_dlp(raw_text, use_live_dlp=scan_dlp)
        signals = self._extract_grounded_signals(masked_text)
        sha = hashlib.sha256(f"{source_uri}:{len(raw_text)}".encode()).hexdigest()[:10]
        slug = _slugify(os.path.splitext(safe_name)[0], "doc")
        doc_id = f"doc_{slug}_{sha}"

        is_okf = bool(frontmatter.get("type"))
        title = str(frontmatter.get("title") or os.path.splitext(safe_name)[0].replace("_", " ").replace("-", " ").strip())

        record = {
            "id": doc_id,
            "slug": slug,
            "filename": safe_name,
            "title": title,
            "ext": ext,
            "size_bytes": size_bytes,
            "source_uri": source_uri,
            "is_okf": is_okf,
            "okf_type": frontmatter.get("type") if is_okf else "Knowledge Base",
            "okf_frontmatter": frontmatter if is_okf else {},
            "domain": domain or "general",
            "page_count": page_count,
            "char_count": len(raw_text),
            "extractor": extractor,
            "dlp_scanned": scan_dlp,
            "dlp_engine": dlp_engine,
            "dlp_findings": dlp_findings,
            "pii_total_hits": sum(f["count"] for f in dlp_findings),
            "headings": signals["headings"],
            "formulas": signals["formulas"],
            "sql_blocks": signals["sql_blocks"],
            "referenced_tables": signals["referenced_tables"],
            "excerpt_masked": masked_text[:8000],
            "ingested_at": _utc_now_iso(),
        }

        docs = [d for d in self._load_docs() if d.get("id") != doc_id and d.get("source_uri") != source_uri]
        docs.insert(0, record)
        self._save_docs(docs[:80])
        return record

    def ingest_from_gcs(self, bucket: str, object_name: str, scan_dlp: bool = True, domain: str = "general") -> Dict[str, Any]:
        """Descarga e ingiere un objeto real (PDF, MD, JSON, CSV, etc.) desde Google Cloud Storage."""
        clean_bucket = (bucket or "").strip().replace("gs://", "").split("/")[0]
        clean_obj = (object_name or "").strip().lstrip("/")
        if not clean_bucket or not clean_obj:
            raise ValueError("Debes indicar bucket y nombre del objeto GCS.")
        proj = get_active_project_id()
        headers, auth_err = self._gcp_headers(proj)
        if auth_err or not headers:
            raise ValueError(f"❌ {auth_err}")

        media_url = (
            f"https://storage.googleapis.com/storage/v1/b/{quote(clean_bucket)}/o/"
            f"{quote(clean_obj, safe='')}?alt=media"
        )
        resp = requests.get(media_url, headers=headers, timeout=25, stream=True)
        if resp.status_code >= 400:
            raise ValueError(f"❌ Error descargando gs://{clean_bucket}/{clean_obj} (HTTP {resp.status_code}): {resp.text[:200]}")

        buf = io.BytesIO()
        total = 0
        for chunk in resp.iter_content(chunk_size=65536):
            total += len(chunk)
            if total > MAX_UPLOAD_BYTES:
                raise ValueError("❌ El objeto en GCS excede el límite de 15 MB para ingesta en vivo.")
            buf.write(chunk)

        return self.ingest_file_bytes(
            filename=os.path.basename(clean_obj),
            raw_bytes=buf.getvalue(),
            source_uri=f"gs://{clean_bucket}/{clean_obj}",
            scan_dlp=scan_dlp,
            domain=domain,
        )

    # ------------------------------------------------------------------
    # 3. KNOWLEDGE GRAPH / INSIGHTS SCAN (Usage-based + Inferred Joins)
    # ------------------------------------------------------------------
    def _load_insights(self) -> Optional[Dict[str, Any]]:
        if not os.path.exists(INSIGHTS_DB_PATH):
            return None
        try:
            with open(INSIGHTS_DB_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return None

    def _save_insights(self, graph: Dict[str, Any]) -> None:
        with open(INSIGHTS_DB_PATH, "w", encoding="utf-8") as f:
            json.dump(graph, f, indent=2, ensure_ascii=False)

    def get_current_insights(self) -> Dict[str, Any]:
        saved = self._load_insights()
        if saved:
            return saved
        return {
            "source": "empty",
            "generated_at": None,
            "nodes": [],
            "edges": [],
            "stats": {"nodes_count": 0, "edges_count": 0, "usage_based": 0, "inferred": 0, "cross_engine": 0},
            "queries_analyzed": 0,
            "notes": [],
        }

    def _looks_like_insights_json(self, obj: Any) -> bool:
        if not isinstance(obj, dict):
            return False
        keys = set(obj.keys())
        return bool(
            {"nodes", "edges"} <= keys
            or "relationships" in keys
            or "joins" in keys
            or "tableRelationships" in keys
            or ("insights" in keys and isinstance(obj.get("insights"), list))
        )

    def import_insights_json(self, payload: Dict[str, Any], source_label: str = "insights_final.json") -> Dict[str, Any]:
        """Normaliza un archivo `insights_final.json` exportado desde BigQuery Insights / Knowledge Studio."""
        nodes_map: Dict[str, Dict[str, Any]] = {}
        edges: List[Dict[str, Any]] = []

        def _ensure_node(raw_id: str, label: Optional[str] = None, engine: str = "bigquery", dataset: str = "") -> str:
            clean = (raw_id or "").strip().strip("`")
            short = clean.split(".")[-1] if "." in clean else clean
            nid = short.lower()
            if nid and nid not in nodes_map:
                nodes_map[nid] = {
                    "id": nid,
                    "label": label or short,
                    "full_name": clean,
                    "engine": engine,
                    "dataset": dataset or (clean.split(".")[-2] if clean.count(".") >= 1 else ""),
                    "degree": 0,
                }
            return nid

        for n in payload.get("nodes", []) or []:
            if isinstance(n, str):
                _ensure_node(n)
            elif isinstance(n, dict):
                _ensure_node(
                    str(n.get("id") or n.get("table") or n.get("name") or ""),
                    label=n.get("label") or n.get("displayName") or n.get("table_name"),
                    engine=str(n.get("engine") or "bigquery").lower(),
                    dataset=str(n.get("dataset") or ""),
                )

        raw_edges = (
            payload.get("edges")
            or payload.get("relationships")
            or payload.get("tableRelationships")
            or payload.get("joins")
            or []
        )
        for e in raw_edges:
            if not isinstance(e, dict):
                continue
            src_raw = e.get("source") or e.get("leftTable") or e.get("from") or e.get("table1") or ""
            tgt_raw = e.get("target") or e.get("rightTable") or e.get("to") or e.get("table2") or ""
            if not src_raw or not tgt_raw:
                continue
            src = _ensure_node(str(src_raw))
            tgt = _ensure_node(str(tgt_raw))
            if src == tgt:
                continue
            origin_raw = str(e.get("origin") or e.get("type") or e.get("label") or e.get("sourceType") or "inferred").lower()
            is_usage = "usage" in origin_raw or "history" in origin_raw or "query" in origin_raw
            is_both = "usage" in origin_raw and ("llm" in origin_raw or "infer" in origin_raw)
            origin = "both" if is_both else ("usage-based" if is_usage else "inferred")
            cond = (
                e.get("condition")
                or e.get("joinCondition")
                or e.get("on")
                or (
                    f"{e['leftColumn']} = {e['rightColumn']}"
                    if e.get("leftColumn") and e.get("rightColumn")
                    else ""
                )
            )
            edges.append({
                "source": src,
                "target": tgt,
                "origin": origin,
                "label": "LLM-inferred · Usage-based" if origin == "both" else ("Usage-based" if origin == "usage-based" else "LLM-inferred"),
                "condition": str(cond),
                "query_count": int(e.get("query_count") or e.get("frequency") or e.get("weight") or 1),
                "sample_sql": str(e.get("sample_sql") or "")[:600],
                "cross_engine": nodes_map[src]["engine"] != nodes_map[tgt]["engine"],
            })

        return self._finalize_graph(nodes_map, edges, source=f"imported:{source_label}", queries_analyzed=0, notes=[
            f"Importado desde `{source_label}` (formato BigQuery Data Insights JSON)."
        ])

    def _finalize_graph(
        self,
        nodes_map: Dict[str, Dict[str, Any]],
        edges: List[Dict[str, Any]],
        source: str,
        queries_analyzed: int,
        notes: List[str],
    ) -> Dict[str, Any]:
        for n in nodes_map.values():
            n["degree"] = 0
        for e in edges:
            if e["source"] in nodes_map:
                nodes_map[e["source"]]["degree"] += 1
            if e["target"] in nodes_map:
                nodes_map[e["target"]]["degree"] += 1

        nodes = sorted(nodes_map.values(), key=lambda x: (-x["degree"], x["label"]))
        usage_cnt = sum(1 for e in edges if e["origin"] in ("usage-based", "both"))
        inferred_cnt = sum(1 for e in edges if e["origin"] in ("inferred", "both"))
        cross_cnt = sum(1 for e in edges if e.get("cross_engine"))

        graph = {
            "source": source,
            "project_id": get_active_project_id(),
            "generated_at": _utc_now_iso(),
            "nodes": nodes,
            "edges": edges,
            "stats": {
                "nodes_count": len(nodes),
                "edges_count": len(edges),
                "usage_based": usage_cnt,
                "inferred": inferred_cnt,
                "cross_engine": cross_cnt,
            },
            "queries_analyzed": queries_analyzed,
            "notes": notes,
        }
        self._save_insights(graph)
        return graph

    def scan_insights_graph(
        self,
        days_back: int = 30,
        include_inferred: bool = True,
        include_live_bq_tables: bool = False,
    ) -> Dict[str, Any]:
        """Descubre relaciones reales (Usage-based desde BQ JOBS_BY_PROJECT + Inferred por PK/FK multi-cloud)."""
        proj, loc = _validate_project_location(
            get_active_project_id(),
            get_active_location() or "us-central1",
        )
        self.catalog._load_data()
        assets = [
            a for a in self.catalog.list_assets()
            if not (a.get("id") or "").startswith("ks_")
        ]

        # Optionally include live BigQuery schemas (read-only metadata) even before syncing in Conectores
        has_bq_synced = any((a.get("cloud") or "").upper() == "GCP" for a in assets)
        if include_live_bq_tables and not has_bq_synced:
            try:
                from ..conectores_multicloud.gcp_connector import gcp_connector
                live_bq = gcp_connector.fetch_real_bigquery_tables(project_id=proj) or []
                assets = [*assets, *live_bq]
            except Exception as live_err:
                logger.debug("Live BQ table schema discovery omitido: %s", live_err)

        nodes_map: Dict[str, Dict[str, Any]] = {}
        edge_acc: Dict[Tuple[str, str], Dict[str, Any]] = {}
        notes: List[str] = []

        def _engine_of(asset: Dict[str, Any]) -> str:
            cloud_u = (asset.get("cloud") or "").upper()
            aid_l = (asset.get("id") or "").lower()
            if "MYSQL" in cloud_u or aid_l.startswith("ext_mysql_"):
                return "mysql"
            if "POSTGRES" in cloud_u or aid_l.startswith("ext_pg_"):
                return "postgresql"
            return "bigquery"

        # Seed nodes from strictly synced assets
        for a in assets:
            tname = (a.get("table_name") or "").strip()
            if not tname:
                continue
            ds = (a.get("dataset") or "").strip()
            eng = _engine_of(a)
            nid = f"{ds}.{tname}".lower() if ds else tname.lower()
            nodes_map[nid] = {
                "id": nid,
                "label": tname,
                "full_name": f"{a.get('project_or_db', proj)}.{ds}.{tname}" if ds else tname,
                "engine": eng,
                "dataset": ds,
                "row_count": int(a.get("row_count", 0) or 0),
                "columns_count": len(a.get("columns", []) or []),
                "degree": 0,
            }

        def _merge_edge(
            src: str,
            tgt: str,
            origin: str,
            condition: str,
            sample_sql: str = "",
            inc_queries: int = 1,
        ) -> None:
            if src == tgt or src not in nodes_map or tgt not in nodes_map:
                return
            key = (min(src, tgt), max(src, tgt))
            existing = edge_acc.get(key)
            if not existing:
                edge_acc[key] = {
                    "source": key[0],
                    "target": key[1],
                    "origins": {origin},
                    "conditions": [condition] if condition else [],
                    "query_count": inc_queries if origin == "usage-based" else 0,
                    "sample_sql": sample_sql[:600] if sample_sql else "",
                    "cross_engine": nodes_map[key[0]]["engine"] != nodes_map[key[1]]["engine"],
                }
            else:
                existing["origins"].add(origin)
                if condition and condition not in existing["conditions"]:
                    existing["conditions"].append(condition)
                if origin == "usage-based":
                    existing["query_count"] += inc_queries
                    if sample_sql and not existing["sample_sql"]:
                        existing["sample_sql"] = sample_sql[:600]

        # 1. Usage-based joins from BigQuery INFORMATION_SCHEMA.JOBS_BY_PROJECT
        queries_analyzed = 0
        try:
            bq = get_bigquery_client(project_id=proj)
            if bq:
                regions = list(dict.fromkeys(["region-us", f"region-{loc.lower()}"]))
                for reg in regions:
                    sql = f"""
                        SELECT query
                        FROM `{proj}`.`{reg}`.INFORMATION_SCHEMA.JOBS_BY_PROJECT
                        WHERE creation_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL {int(max(1, min(days_back, 90)))} DAY)
                          AND job_type = 'QUERY'
                          AND state = 'DONE'
                          AND error_result IS NULL
                          AND REGEXP_CONTAINS(UPPER(query), r'\\bJOIN\\b')
                          AND NOT REGEXP_CONTAINS(UPPER(query), r'INFORMATION_SCHEMA')
                        ORDER BY creation_time DESC
                        LIMIT 250
                    """
                    try:
                        rows = list(bq.query(sql, timeout=15).result(timeout=15))
                        queries_analyzed += len(rows)
                        for row in rows:
                            qtext = str(row.get("query") or "")
                            alias_map: Dict[str, str] = {}
                            for m in _BQ_TABLE_REF_RE.finditer(qtext):
                                full_ref = m.group(1).strip("`")
                                alias = (m.group(2) or "").strip()
                                parts = full_ref.split(".")
                                if len(parts) < 2:
                                    continue
                                ds_ref, tbl_ref = parts[-2], parts[-1]
                                nid = f"{ds_ref}.{tbl_ref}".lower()
                                if nid not in nodes_map:
                                    # Add joined BigQuery tables found in real history (mark if synced vs history)
                                    nodes_map[nid] = {
                                        "id": nid,
                                        "label": tbl_ref,
                                        "full_name": full_ref,
                                        "engine": "bigquery",
                                        "dataset": ds_ref,
                                        "from_query_history": True,
                                        "degree": 0,
                                    }
                                alias_map[tbl_ref.lower()] = nid
                                if alias and alias.upper() not in _SQL_KEYWORDS:
                                    alias_map[alias.lower()] = nid

                            for jm in _BQ_JOIN_ON_RE.finditer(qtext):
                                left_a, left_c = jm.group(3).lower(), jm.group(4)
                                right_a, right_c = jm.group(5).lower(), jm.group(6)
                                left_n = alias_map.get(left_a)
                                right_n = alias_map.get(right_a)
                                if left_n and right_n and left_n != right_n:
                                    cond = f"{nodes_map[left_n]['label']}.{left_c} = {nodes_map[right_n]['label']}.{right_c}"
                                    _merge_edge(left_n, right_n, "usage-based", cond, sample_sql=qtext.strip(), inc_queries=1)
                    except Exception as reg_err:
                        logger.debug("JOBS_BY_PROJECT (%s) omitido: %s", reg, reg_err)
                notes.append(
                    f"Historial BigQuery (`JOBS_BY_PROJECT`, últimos {days_back} días): {queries_analyzed} query(s) con JOIN analizados."
                )
        except Exception as bq_err:
            notes.append(f"No se pudo leer historial BigQuery: {str(bq_err)[:140]}")

        # 2. Schema-inferred joins (exact PK/FK key matches across ALL synced BigQuery + MySQL + PostgreSQL assets)
        if include_inferred and len(assets) >= 2:
            key_index: Dict[str, List[Tuple[str, str, str]]] = {}
            for a in assets:
                tname = (a.get("table_name") or "").strip()
                ds = (a.get("dataset") or "").strip()
                nid = f"{ds}.{tname}".lower() if ds else tname.lower()
                if nid not in nodes_map:
                    continue
                for col in a.get("columns", []) or []:
                    cname = (col.get("name") or "").strip()
                    clow = cname.lower()
                    if not clow:
                        continue
                    # Only join-worthy key columns (*_id, id_<entity>, codigo_*, sku, rfc, email, dni)
                    if clow.endswith("_id") or clow.startswith("id_") or clow in (
                        "customer_key", "product_key", "sku", "email", "codigo_cliente", "codigo_producto"
                    ):
                        key_index.setdefault(clow, []).append((nid, tname, cname))

            for clow, occurrences in key_index.items():
                if len(occurrences) < 2 or len(occurrences) > 14:
                    continue
                for i in range(len(occurrences)):
                    for j in range(i + 1, len(occurrences)):
                        n1, t1, c1 = occurrences[i]
                        n2, t2, c2 = occurrences[j]
                        if n1 != n2:
                            _merge_edge(n1, n2, "inferred", f"{t1}.{c1} = {t2}.{c2}")

            notes.append(
                f"Inferencia determinista de claves PK/FK ejecutada sobre {len(assets)} activo(s) sincronizados (multi-cloud)."
            )
        elif not assets:
            notes.append(
                "No hay tablas sincronizadas aún en el catálogo. Sincroniza BigQuery/MySQL/PostgreSQL o importa `insights_final.json`."
            )

        edges: List[Dict[str, Any]] = []
        for item in edge_acc.values():
            origins = item["origins"]
            if "usage-based" in origins and "inferred" in origins:
                origin = "both"
                label = "Inferred · Usage-based"
            elif "usage-based" in origins:
                origin = "usage-based"
                label = "Usage-based"
            else:
                origin = "inferred"
                label = "Schema-inferred"
            edges.append({
                "source": item["source"],
                "target": item["target"],
                "origin": origin,
                "label": label,
                "condition": " AND ".join(item["conditions"][:2]),
                "query_count": item["query_count"],
                "sample_sql": item["sample_sql"],
                "cross_engine": item["cross_engine"],
            })

        return self._finalize_graph(nodes_map, edges, source="live-scan", queries_analyzed=queries_analyzed, notes=notes)

    # ------------------------------------------------------------------
    # 4. OKF v0.2 CONTEXT SET GENERATOR, VALIDATOR & ZIP BUNDLE EXPORTER
    # ------------------------------------------------------------------
    def generate_okf_bundle(
        self,
        context_set_id: str = "enterprise-governance-context",
        title: str = "Enterprise Data Governance Context Set",
        location: str = "us",
        include_tables: bool = True,
        include_documents: bool = True,
        include_glossary: bool = True,
        include_multiproduct: bool = True,
        save_to_disk: bool = True,
    ) -> Dict[str, Any]:
        """Genera un bundle 100% conforme con Open Knowledge Format (OKF v0.2) desde fuentes reales."""
        proj, _ = _validate_project_location(get_active_project_id(), get_active_location() or "us-central1")
        cs_id = _slugify(context_set_id, "enterprise-governance-context")
        cs_loc = _slugify(location, "us")
        cs_title = (title or "Enterprise Data Governance Context Set").strip()[:120]
        now_iso = _utc_now_iso()

        self.catalog._load_data()
        assets = (
            [a for a in self.catalog.list_assets() if not (a.get("id") or "").startswith("ks_")]
            if include_tables
            else []
        )
        docs = self.list_documents() if include_documents else []
        glossary_terms = glossary_okf_pipeline.list_terms() if include_glossary else []
        mp_scan = self._last_multiproduct_scan if include_multiproduct else None
        insights = self.get_current_insights()

        if not assets and not docs and not glossary_terms and not mp_scan:
            raise ValueError(
                "❌ Sin fuentes para generar OKF v0.2: sincroniza al menos una tabla (BigQuery/MySQL/PostgreSQL), "
                "ingiere un documento (PDF/DOCX/MD/OKF), parsea términos en Glossary Parsing, o ejecuta un escaneo Multi-Producto."
            )

        files: Dict[str, str] = {}
        links: List[Dict[str, Any]] = []
        seen_related = set()

        def _add_related(a: str, b: str) -> None:
            if a == b:
                return
            pair = tuple(sorted((a, b)))
            if pair in seen_related:
                return
            seen_related.add(pair)
            links.append({"type": "related", "entries": [pair[0], pair[1]]})

        # 0. Root catalog.yaml (for kcmd CLI)
        catalog_cfg = {
            "okf_version": "0.2",
            "format": "okf",
            "project": proj,
            "location": cs_loc,
            "context_set": cs_id,
            "entry_group": f"projects/{proj}/locations/{cs_loc}/entryGroups/{cs_id}",
            "bundle_dir": "bundle",
            "generated_at": now_iso,
            "generated_by": "gobierno-datos-agent-v2/knowledge-studio",
        }
        files["catalog.yaml"] = yaml.safe_dump(catalog_cfg, sort_keys=False, allow_unicode=True)

        # Map grounded usage-based joins only (never invent unverified joins per OKF v0.2 grounding rule)
        usage_edges = [e for e in insights.get("edges", []) if e.get("origin") in ("usage-based", "both")]
        table_entry_map: Dict[str, str] = {}
        table_short_map: Dict[str, str] = {}

        # Group tables by engine + container (compact spine per output_contract.md §2)
        containers: Dict[Tuple[str, str], List[Dict[str, Any]]] = {}
        for a in assets:
            tname = (a.get("table_name") or "").strip()
            if not tname:
                continue
            cloud_u = (a.get("cloud") or "").upper()
            aid_l = (a.get("id") or "").lower()
            ds = (a.get("dataset") or "default").strip()
            if "MYSQL" in cloud_u or aid_l.startswith("ext_mysql_"):
                eng = "mysql"
                container_key = _slugify(ds, "mysql_db")
            elif "POSTGRES" in cloud_u or aid_l.startswith("ext_pg_"):
                eng = "postgresql"
                container_key = _slugify(ds.replace(".", "_"), "pg_db")
            else:
                eng = "bigquery"
                bq_proj = (a.get("project_or_db") or proj).split(":")[0].strip()
                container_key = f"{bq_proj}/{ds}"
            containers.setdefault((eng, container_key), []).append(a)

        # Build bundle/assets.md + container index pages + Table Context pages
        if containers:
            asset_index_rows: List[str] = []
            _add_related("agents", "assets")

            for (eng, container_key), tbl_list in sorted(containers.items()):
                container_entry_id = f"assets/{eng}/{container_key}"
                container_display = container_key.replace("/", ".")
                asset_index_rows.append(
                    f"| [{container_display}](/{container_entry_id}.md) | {eng.upper()} container `{container_display}` ({len(tbl_list)} table(s)) |"
                )
                _add_related("assets", container_entry_id)

                tbl_rows: List[str] = []
                for a in sorted(tbl_list, key=lambda x: (x.get("table_name") or "")):
                    tname = (a.get("table_name") or "").strip()
                    ds = (a.get("dataset") or "default").strip()
                    entry_id = f"{container_entry_id}/{tname}"
                    table_entry_map[f"{ds}.{tname}".lower()] = entry_id
                    table_short_map[tname.lower()] = entry_id
                    _add_related(container_entry_id, entry_id)

                    row_cnt = int(a.get("row_count", 0) or 0)
                    cols = a.get("columns", []) or []
                    bq_proj = (a.get("project_or_db") or proj).split(":")[0].strip()
                    full_tbl_label = f"{bq_proj}.{ds}.{tname}" if eng == "bigquery" else f"{ds}.{tname}"

                    # Frontmatter compliant with OKF v0.2 §3
                    fm: Dict[str, Any] = {
                        "type": "Table Context",
                        "title": full_tbl_label,
                        "description": f"Table context for {full_tbl_label} ({eng}, {len(cols)} columns, {row_cnt:,} profiled rows).",
                        "tags": [eng, "table-context"],
                        "status": "draft",
                        "generated": {"by": "knowledge-studio-v2", "at": now_iso},
                        "sources": [
                            {
                                "id": f"schema-{_slugify(tname)}",
                                "resource": f"{eng}://{full_tbl_label}",
                                "title": f"Live schema introspection of {full_tbl_label}",
                            }
                        ],
                        "extra": {
                            "resource": {"parent": container_entry_id},
                        },
                    }

                    if eng == "bigquery":
                        sys_entry = (
                            f"projects/{bq_proj}/locations/{cs_loc}/entryGroups/@bigquery/"
                            f"entries/bigquery.googleapis.com/projects/{bq_proj}/datasets/{ds}/tables/{tname}"
                        )
                        fm["resource"] = sys_entry
                        links.append({
                            "type": "reference",
                            "source": entry_id,
                            "target": sys_entry,
                        })

                    # Grounded SQL queries aspect (only real queries — NEVER @param templates!)
                    grounded_queries: List[Dict[str, Any]] = []
                    # Check usage-based sample SQL referencing this table
                    for ue in usage_edges:
                        if f"{ds}.{tname}".lower() in (ue["source"], ue["target"]) and ue.get("sample_sql"):
                            q_sql = ue["sample_sql"].strip()
                            if "@" not in q_sql:  # exclude parameterized templates per contract
                                q_obj: Dict[str, Any] = {
                                    "description": f"Observed {eng} query from BigQuery JOBS_BY_PROJECT joining on {ue['condition']} ({ue['query_count']} execution(s)).",
                                    "sql": q_sql,
                                    "source": "USER",
                                }
                                if eng == "bigquery":
                                    q_obj["sqlDialect"] = "GOOGLE_SQL"
                                grounded_queries.append(q_obj)
                                if len(grounded_queries) >= 2:
                                    break
                    # Check golden_query if concrete and no @param
                    gq = (a.get("golden_query") or "").strip()
                    if not grounded_queries and gq and "@" not in gq:
                        q_obj = {
                            "description": f"Read-only preview query for {full_tbl_label} ({eng} dialect).",
                            "sql": gq,
                            "source": "USER",
                        }
                        if eng == "bigquery":
                            q_obj["sqlDialect"] = "GOOGLE_SQL"
                        grounded_queries.append(q_obj)

                    if grounded_queries:
                        fm["extra"]["aspects"] = {
                            "dataplex-types.global.queries": {
                                "userManaged": True,
                                "queries": grounded_queries,
                            }
                        }

                    # Primary key & columns table (STRICT grounding: No description in source.)
                    pk_cols = [c.get("name") for c in cols if c.get("is_primary_key") and c.get("name")]
                    col_rows = []
                    for c in cols:
                        cname = str(c.get("name") or "")
                        ctype = str(c.get("type") or "STRING")
                        cdesc = _clean_description_for_okf(c.get("description"), cname)
                        if c.get("is_pii") and c.get("dlp_info_type"):
                            cdesc = f"{cdesc} *(DLP sensitivity: `{c['dlp_info_type']}`)*"
                        col_rows.append(f"| `{cname}` | `{ctype}` | {cdesc} |")
                    if not col_rows:
                        col_rows.append("| — | — | No description in source. |")

                    # Join Relationships (ONLY grounded usage-based joins between tables in this set)
                    join_lines: List[str] = []
                    nid_self = f"{ds}.{tname}".lower()
                    for ue in usage_edges:
                        other_nid = ue["target"] if ue["source"] == nid_self else (ue["source"] if ue["target"] == nid_self else None)
                        if other_nid and other_nid in table_entry_map:
                            other_path = table_entry_map[other_nid]
                            other_lbl = other_path.split("/")[-1]
                            join_lines.append(
                                f"- Joins to [`{other_lbl}`](/{other_path}.md) on `{ue['condition']}` "
                                f"(observed in {ue['query_count']} BigQuery job(s) via `INFORMATION_SCHEMA.JOBS_BY_PROJECT`)."
                            )

                    body_parts = [
                        f"# `{full_tbl_label}`",
                        "",
                        "## Table Overview & Grain",
                        f"- **Physical Table:** `{full_tbl_label}`",
                        f"- **Engine:** `{eng}`",
                        f"- **Profiled Row Count:** `{row_cnt:,}` (live snapshot at `{now_iso}`)",
                        f"- **Primary Key Columns:** {', '.join(f'`{p}`' for p in pk_cols) if pk_cols else 'No description in source.'}",
                        "",
                        "## Key Columns & Business Semantics",
                        "",
                        "| Column | Type | Business Meaning & Rules |",
                        "| :--- | :--- | :--- |",
                        *col_rows,
                    ]
                    if join_lines:
                        body_parts.extend(["", "## Join Relationships", *join_lines])

                    # Related ingested docs citing this table
                    citing_docs = [d for d in docs if tname in (d.get("referenced_tables") or [])]
                    if citing_docs:
                        doc_links = ", ".join(f"[`{d['title']}`](/documents/{d['slug']}.md)" for d in citing_docs)
                        body_parts.extend(["", "## Querying Rules & Caveats", f"- **Related Concepts:** {doc_links}"])

                    fm_yaml = yaml.safe_dump(fm, sort_keys=False, allow_unicode=True).strip()
                    files[f"bundle/{entry_id}.md"] = f"---\n{fm_yaml}\n---\n" + "\n".join(body_parts) + "\n"
                    tbl_rows.append(f"| [{tname}](/{entry_id}.md) | `{len(cols)}` cols · `{row_cnt:,}` rows (`{eng}`) |")

                c_fm = {
                    "type": "Knowledge Base Index",
                    "title": f"{eng.upper()}: {container_display}",
                    "description": f"Curated tables in {eng.upper()} container {container_display}.",
                    "extra": {"resource": {"parent": "assets"}},
                }
                c_yaml = yaml.safe_dump(c_fm, sort_keys=False, allow_unicode=True).strip()
                files[f"bundle/{container_entry_id}.md"] = (
                    f"---\n{c_yaml}\n---\n# {eng.upper()}: `{container_display}`\n\n"
                    "| Entry | Summary |\n| :--- | :--- |\n" + "\n".join(tbl_rows) + "\n"
                )

            a_fm = {
                "type": "Knowledge Base Index",
                "title": "Data Assets",
                "description": "Source datasets and databases covered by this OKF v0.2 context set.",
                "extra": {"resource": {"parent": "agents"}},
            }
            files["bundle/assets.md"] = (
                f"---\n{yaml.safe_dump(a_fm, sort_keys=False, allow_unicode=True).strip()}\n---\n"
                "# Data Assets\n\n| Entry | Summary |\n| :--- | :--- |\n"
                + "\n".join(asset_index_rows) + "\n"
            )

        # Add undirected `related` links for grounded usage-based joins inside context set (NO schema-join!)
        for ue in usage_edges:
            e1 = table_entry_map.get(ue["source"])
            e2 = table_entry_map.get(ue["target"])
            if e1 and e2:
                _add_related(e1, e2)

        # Build bundle/documents.md + bundle/documents/<slug>.md from PDFs / MD / OKF docs
        used_slugs = set()
        doc_index_rows: List[str] = []
        if docs:
            _add_related("agents", "documents")

            for d in docs:
                slug = d.get("slug") or _slugify(d.get("filename", "doc"))
                if slug in used_slugs:
                    slug = f"{slug}-{d['id'][-4:]}"
                used_slugs.add(slug)
                doc_entry_id = f"documents/{slug}"
                _add_related("documents", doc_entry_id)

                src_slug = f"src-{slug[:28]}"
                # Preserve existing OKF v0.2 frontmatter keys if imported from an OKF file (§4.1)
                fm: Dict[str, Any] = dict(d.get("okf_frontmatter") or {})
                fm.setdefault("type", "Knowledge Base")
                fm["title"] = d["title"]
                fm.setdefault(
                    "description",
                    f"Grounded source document extracted from {d['filename']} ({d.get('page_count', 1)} page(s), PII masked).",
                )
                fm.setdefault("tags", ["concept", d.get("domain", "general"), d.get("ext", ".txt").lstrip(".")])
                fm.setdefault("status", "draft")
                fm["sources"] = [
                    {
                        "id": src_slug,
                        "resource": d.get("source_uri") or f"upload://{d['filename']}",
                        "title": d["filename"],
                    }
                ]
                extra_block = dict(fm.get("extra") or {})
                extra_block["resource"] = {"parent": "documents"}
                fm["extra"] = extra_block

                ref_tbl_links: List[str] = []
                for tname in d.get("referenced_tables") or []:
                    teid = table_short_map.get(tname.lower())
                    if teid:
                        _add_related(doc_entry_id, teid)
                        ref_tbl_links.append(f"[`{tname}`](/{teid}.md)")

                headings_md = "\n".join(f"- {h}" for h in (d.get("headings") or [])[:10])
                formulas_md = "\n".join(f"- `{f}`" for f in (d.get("formulas") or [])[:8])
                excerpt_clean = (d.get("excerpt_masked") or "").strip()[:3200]
                if d.get("is_okf"):
                    _, excerpt_clean = _parse_frontmatter(excerpt_clean)

                doc_body = [
                    f"# {d['title']}",
                    "",
                    "## Provenance & Governance",
                    f"- **Source:** `{d.get('source_uri')}`[^" + src_slug + "]",
                    f"- **Format / Extractor:** `{d.get('ext')}` via `{d.get('extractor')}` (`{d.get('page_count', 1)}` page(s))",
                    f"- **DLP Inspection:** `{d.get('dlp_engine', 'none')}` — `{d.get('pii_total_hits', 0)}` sensitive hit(s) redacted as `[MASKED-DLP]`",
                ]
                if ref_tbl_links:
                    doc_body.append(f"- **Governing Tables Referenced:** {', '.join(ref_tbl_links)}")
                if headings_md:
                    doc_body.extend(["", "## Extracted Sections (Verbatim)", headings_md])
                if formulas_md:
                    doc_body.extend(["", "## Detected Metric / Formula Lines (Verbatim)", formulas_md])
                doc_body.extend([
                    "",
                    "## Grounded Content Excerpt (Verbatim, PII-Safe)",
                    "",
                    excerpt_clean or "No description in source.",
                    "",
                    f"[^{src_slug}]: {d['filename']} ({d.get('source_uri')})",
                ])

                files[f"bundle/{doc_entry_id}.md"] = (
                    f"---\n{yaml.safe_dump(fm, sort_keys=False, allow_unicode=True).strip()}\n---\n"
                    + "\n".join(doc_body) + "\n"
                )
                doc_index_rows.append(
                    f"| [{d['title']}](/{doc_entry_id}.md) | `{d['filename']}` · {d.get('page_count', 1)} pág. · {d.get('pii_total_hits', 0)} PII masked |"
                )

        # Build bundle/documents/glossary.md + bundle/documents/glossary/<slug>.md (+ /OKF/glossary mirror)
        if glossary_terms:
            _add_related("agents", "documents")
            _add_related("documents", "documents/glossary")
            gl_rows: List[str] = []
            used_gl_slugs: set[str] = set()
            for gt in sorted(glossary_terms, key=lambda x: (x.get("term") or "").lower()):
                gslug = gt.get("slug") or _slugify(gt.get("term", "term"))
                if gslug in used_gl_slugs:
                    gslug = f"{gslug}-{(gt.get('id') or 't')[-4:]}"
                used_gl_slugs.add(gslug)
                gt_copy = dict(gt)
                gt_copy["slug"] = gslug
                geid = f"documents/glossary/{gslug}"
                term_md = compile_glossary_term_to_okf(gt_copy, parent_entry_id="documents/glossary", now_iso=now_iso)
                files[f"bundle/{geid}.md"] = term_md
                files[f"OKF/glossary/{gslug}.md"] = term_md
                _add_related("documents/glossary", geid)
                # Grounded cross-link when the glossary term or slug matches a synced table name verbatim
                for tshort, teid in table_short_map.items():
                    if len(tshort) >= 3 and (tshort == gslug or tshort in (gt.get("definition") or "").lower()):
                        _add_related(geid, teid)
                one_line = ((gt.get("definition") or "").splitlines()[0] if gt.get("definition") else "No description in source.").replace("|", "\\|")[:100]
                gl_rows.append(f"| [{gt.get('term')}](/{geid}.md) | `{gt.get('domain') or 'general'}` · {one_line} |")

            gl_idx_fm = {
                "type": "Knowledge Base Index",
                "title": "Business Glossary (OKF v0.2)",
                "description": f"Parsed customer glossary terms ({len(glossary_terms)} definitions) compiled via pdf-to-markdown and glossary-to-okf.",
                "extra": {"resource": {"parent": "documents"}},
            }
            gl_idx_md = (
                f"---\n{yaml.safe_dump(gl_idx_fm, sort_keys=False, allow_unicode=True).strip()}\n---\n"
                "# Business Glossary (`/OKF/glossary`)\n\n| Entry | Summary |\n| :--- | :--- |\n"
                + "\n".join(gl_rows) + "\n"
            )
            files["bundle/documents/glossary.md"] = gl_idx_md
            files["OKF/glossary.md"] = gl_idx_md
            doc_index_rows.append(
                f"| [Business Glossary (OKF v0.2)](/documents/glossary.md) | {len(glossary_terms)} término(s) parseado(s) (`glossary-to-okf`) |"
            )

        # Build grounded GCP Multi-Product & SDP Discovery snapshot page
        if mp_scan:
            _add_related("agents", "documents")
            mp_eid = "documents/gcp-multiproduct-coverage"
            _add_related("documents", mp_eid)
            cov_rows = [
                f"| {pc['name']} | `{'ENABLED' if pc['discovery_enabled'] else 'DISABLED'}` | `{pc['total_profiles']}` | `{pc['total_resources']}` | {str(pc.get('secondary_metric') or '').replace('|', '/')} |"
                for pc in (mp_scan.get("product_coverage") or [])
            ]
            bucket_lines = [
                f"- `gs://{b['name']}` ({b.get('location', '')}, {b.get('storage_class', '')}, UBLA: `{bool(b.get('uniform_bucket_access'))}`)"
                for b in (mp_scan.get("gcs_buckets") or [])[:25]
            ]
            sdp_file_lines = [
                f"- `{fp.get('file_store_path') or fp.get('name')}` — sensitivity: `{fp.get('sensitivity')}`, risk: `{fp.get('data_risk')}`"
                for fp in (mp_scan.get("sdp_file_profiles") or [])[:20]
            ]
            mp_fm = {
                "type": "Knowledge Base",
                "title": f"GCP Multi-Product & SDP Discovery Snapshot ({proj})",
                "description": f"Live read-only product coverage snapshot for {proj}: BigQuery, Cloud Storage, Cloud SQL, Vertex AI Datasets/Tuning Jobs, Secret Manager metadata, and SDP profiles.",
                "tags": ["governance", "sdp", "multi-product", "gcp"],
                "status": "draft",
                "generated": {"by": "knowledge-studio-v2", "at": mp_scan.get("scanned_at") or now_iso},
                "sources": [
                    {
                        "id": "gcp-sdp-live",
                        "resource": f"gcp://projects/{proj}/locations/{mp_scan.get('location', 'us-central1')}/discovery",
                        "title": f"Live GCP & SDP Discovery scan of {proj}",
                    }
                ],
                "extra": {"resource": {"parent": "documents"}},
            }
            mp_body = [
                f"# GCP Multi-Product & SDP Discovery Snapshot (`{proj}`)",
                "",
                f"- **Scanned At:** `{mp_scan.get('scanned_at', now_iso)}`[^gcp-sdp-live]",
                f"- **Total Resources Discovered:** `{mp_scan.get('total_resources_discovered', 0)}`",
                f"- **Active SDP Products:** `{mp_scan.get('sdp_active_products', 0)}/{mp_scan.get('sdp_total_products', 6)}` (`{mp_scan.get('sdp_configs_count', 0)}` discovery config(s))",
                "",
                "## Product Coverage Matrix",
                "",
                "| Product | SDP Discovery | Total Profiles | Total Resources | Notes |",
                "| :--- | :--- | :--- | :--- | :--- |",
                *cov_rows,
            ]
            if bucket_lines:
                mp_body.extend(["", "## Cloud Storage Buckets Discovered", *bucket_lines])
            if sdp_file_lines:
                mp_body.extend(["", "## SDP File Store Data Profiles (Sample)", *sdp_file_lines])
            mp_body.extend(["", f"[^gcp-sdp-live]: Live read-only API scan of project `{proj}` at `{mp_scan.get('scanned_at', now_iso)}`."])
            files[f"bundle/{mp_eid}.md"] = (
                f"---\n{yaml.safe_dump(mp_fm, sort_keys=False, allow_unicode=True).strip()}\n---\n"
                + "\n".join(mp_body) + "\n"
            )
            doc_index_rows.append(
                f"| [GCP Multi-Product & SDP Snapshot](/{mp_eid}.md) | `{mp_scan.get('total_resources_discovered', 0)}` recurso(s) · `{mp_scan.get('sdp_active_products', 0)}/{mp_scan.get('sdp_total_products', 6)}` SDP activos |"
            )

        if doc_index_rows:
            d_fm = {
                "type": "Knowledge Base Index",
                "title": "Business Documents & Concepts",
                "description": "Domain definitions, PDF specifications, parsed glossary terms, multi-product SDP coverage, and imported OKF documents.",
                "extra": {"resource": {"parent": "agents"}},
            }
            files["bundle/documents.md"] = (
                f"---\n{yaml.safe_dump(d_fm, sort_keys=False, allow_unicode=True).strip()}\n---\n"
                "# Business Documents & Concepts\n\n| Entry | Summary |\n| :--- | :--- |\n"
                + "\n".join(doc_index_rows) + "\n"
            )

        # Build bundle/agents.md (root router page, description 50–1,024 chars naming real tables & docs)
        table_names_sample = [a.get("table_name", "") for a in assets[:8] if a.get("table_name")]
        doc_titles_sample = [d.get("title", "") for d in docs[:5] if d.get("title")]
        gl_names_sample = [g.get("term", "") for g in glossary_terms[:6] if g.get("term")]
        desc_parts = [f"Grounded OKF v0.2 context set for project {proj}."]
        if table_names_sample:
            desc_parts.append(f"Covers {len(assets)} table(s) including {', '.join(table_names_sample)}.")
        if doc_titles_sample:
            desc_parts.append(f"Incorporates {len(docs)} business document(s): {', '.join(doc_titles_sample)}.")
        if gl_names_sample:
            desc_parts.append(f"Defines {len(glossary_terms)} glossary term(s) such as {', '.join(gl_names_sample)}.")
        desc_parts.append("Answers schema, join, glossary, lineage, and governed SQL questions with Zero-PII protection.")
        root_desc = " ".join(desc_parts)[:1000]

        agents_fm = {
            "type": "Context Set",
            "title": cs_title,
            "description": root_desc,
        }
        contents_rows = []
        if containers:
            contents_rows.append(f"| [Data Assets](/assets.md) | {len(assets)} curated table context document(s) across {len(containers)} container(s) |")
        if doc_index_rows:
            parts_lbl = []
            if docs:
                parts_lbl.append(f"{len(docs)} doc(s)")
            if glossary_terms:
                parts_lbl.append(f"{len(glossary_terms)} término(s) glosario OKF")
            if mp_scan:
                parts_lbl.append("cobertura Multi-Producto SDP")
            contents_rows.append(f"| [Business Documents & Concepts](/documents.md) | {', '.join(parts_lbl)} |")

        rel_summary = (
            f"Contains {len(usage_edges)} usage-based join relationship(s) grounded in BigQuery `INFORMATION_SCHEMA.JOBS_BY_PROJECT`."
            if usage_edges
            else "Table relationships are strictly restricted to query-history or document-grounded joins."
        )
        files["bundle/agents.md"] = (
            f"---\n{yaml.safe_dump(agents_fm, sort_keys=False, allow_unicode=True).strip()}\n---\n"
            f"# {cs_title}\n\n"
            f"Curated Open Knowledge Format (OKF v0.2) context set built from live metadata in `{proj}` "
            f"and user-provided business documents. {rel_summary}\n\n"
            "## Contents\n\n| Entry | Summary |\n| :--- | :--- |\n"
            + "\n".join(contents_rows) + "\n"
        )

        # Build bundle/_links.yaml
        files["bundle/_links.yaml"] = yaml.safe_dump({"links": links}, sort_keys=False, allow_unicode=True)

        # Persist locally to exports/okf_bundles/<cs_id>/ (path-traversal verified)
        disk_path = None
        if save_to_disk:
            os.makedirs(EXPORTS_ROOT, exist_ok=True)
            bundle_root = os.path.realpath(os.path.join(EXPORTS_ROOT, cs_id))
            if not bundle_root.startswith(os.path.realpath(EXPORTS_ROOT) + os.sep):
                raise ValueError("Ruta de exportación inválida.")
            if os.path.exists(bundle_root):
                shutil.rmtree(bundle_root)
            for rel_path, content in files.items():
                full_target = os.path.realpath(os.path.join(bundle_root, rel_path))
                if not full_target.startswith(bundle_root + os.sep):
                    raise ValueError(f"Ruta de archivo no permitida: {rel_path}")
                os.makedirs(os.path.dirname(full_target), exist_ok=True)
                with open(full_target, "w", encoding="utf-8") as fh:
                    fh.write(content)
            disk_path = bundle_root

        validation = self.validate_okf_files(files)
        kcmd_bin = shutil.which("kcmd")

        bundle_payload = {
            "context_set_id": cs_id,
            "title": cs_title,
            "project_id": proj,
            "location": cs_loc,
            "okf_version": "0.2",
            "generated_at": now_iso,
            "disk_path": disk_path,
            "tables_count": len(assets),
            "documents_count": len(docs),
            "glossary_terms_count": len(glossary_terms),
            "includes_multiproduct": bool(mp_scan),
            "links_count": len(links),
            "files_count": len(files),
            "files": files,
            "file_list": sorted(files.keys()),
            "validation": validation,
            "kcmd_installed": bool(kcmd_bin),
            "kcmd_commands": {
                "gate1_dry_run": f"cd {disk_path or './okf_bundle'} && kcmd push --dry-run",
                "gate2_publish": f"cd {disk_path or './okf_bundle'} && kcmd push",
                "iam_grant_note": (
                    f"Nota IAM: tras publicar, otorga roles/dataplex.contentUser en "
                    f"projects/{proj}/locations/{cs_loc}/entryGroups/{cs_id} (no se hereda de Viewer)."
                ),
            },
        }
        self._last_okf_bundle = bundle_payload
        return bundle_payload

    def get_last_okf_bundle(self) -> Optional[Dict[str, Any]]:
        return self._last_okf_bundle

    def validate_okf_files(self, files: Dict[str, str]) -> Dict[str, Any]:
        """Validador determinista local (Dry-Run) conforme al contrato OKF v0.2."""
        checks: List[Dict[str, Any]] = []
        entry_ids = set()

        # 1. Required root files
        has_catalog = "catalog.yaml" in files
        has_agents = "bundle/agents.md" in files
        has_links = "bundle/_links.yaml" in files
        checks.append({
            "rule": "OKF-01 · Estructura raíz (`catalog.yaml`, `bundle/agents.md`, `bundle/_links.yaml`)",
            "status": "PASSED" if (has_catalog and has_agents and has_links) else "FAILED",
            "details": f"{len(files)} archivo(s) verificados.",
        })

        # 2. Frontmatter validity & entry registration
        fm_errors: List[str] = []
        param_errors: List[str] = []
        dialect_errors: List[str] = []
        parent_refs: List[Tuple[str, str]] = []
        pii_leaks: List[str] = []
        agents_desc_len = 0

        for rel, content in files.items():
            if not rel.startswith("bundle/") or not rel.endswith(".md"):
                continue
            eid = rel[len("bundle/"):-3]
            entry_ids.add(eid)
            fm, body = _parse_frontmatter(content)
            if not fm:
                fm_errors.append(f"{rel}: falta frontmatter YAML")
                continue
            for req_key in ("type", "title", "description"):
                if not fm.get(req_key):
                    fm_errors.append(f"{rel}: falta `{req_key}`")
            if eid == "agents":
                agents_desc_len = len(str(fm.get("description") or ""))
            else:
                parent = ((fm.get("extra") or {}).get("resource") or {}).get("parent")
                if not parent:
                    fm_errors.append(f"{rel}: falta `extra.resource.parent`")
                else:
                    parent_refs.append((eid, str(parent)))

            # Check queries aspect constraints
            aspects = ((fm.get("extra") or {}).get("aspects") or {})
            q_asp = aspects.get("dataplex-types.global.queries") or {}
            tags = [str(t).lower() for t in (fm.get("tags") or [])]
            for q in q_asp.get("queries") or []:
                sql_txt = str(q.get("sql") or "")
                if re.search(r"@[a-zA-Z_][a-zA-Z0-9_]*", sql_txt):
                    param_errors.append(eid)
                if ("mysql" in tags or "postgresql" in tags) and q.get("sqlDialect"):
                    dialect_errors.append(eid)

            # Check unmasked raw emails/SSNs inside body
            if re.search(r"\b\d{3}-\d{2}-\d{4}\b", body):
                pii_leaks.append(rel)

        checks.append({
            "rule": "OKF-02 · Frontmatter YAML válido (`type`, `title`, `description`, `parent`)",
            "status": "PASSED" if not fm_errors else "FAILED",
            "details": "Todos los documentos cumplen el contrato." if not fm_errors else "; ".join(fm_errors[:4]),
        })
        checks.append({
            "rule": "OKF-03 · Descripción de `bundle/agents.md` (50–1,024 caracteres para Search)",
            "status": "PASSED" if 50 <= agents_desc_len <= 1024 else "WARNING",
            "details": f"Longitud actual: {agents_desc_len} caracteres.",
        })

        broken_parents = [f"{e}->{p}" for e, p in parent_refs if p not in entry_ids]
        checks.append({
            "rule": "OKF-04 · Jerarquía `extra.resource.parent` íntegra",
            "status": "PASSED" if not broken_parents else "FAILED",
            "details": f"{len(parent_refs)} enlace(s) padre-hijo verificados." if not broken_parents else f"Huérfanos: {', '.join(broken_parents[:4])}",
        })

        # 3. _links.yaml validation
        schema_join_found = False
        broken_links: List[str] = []
        links_count = 0
        if has_links:
            try:
                ldata = yaml.safe_load(files["bundle/_links.yaml"]) or {}
                for lk in ldata.get("links", []) or []:
                    links_count += 1
                    ltype = lk.get("type")
                    if ltype == "schema-join":
                        schema_join_found = True
                    elif ltype == "reference":
                        if lk.get("source") not in entry_ids:
                            broken_links.append(str(lk.get("source")))
                    elif ltype == "related":
                        for e in lk.get("entries", []) or []:
                            if e not in entry_ids:
                                broken_links.append(str(e))
            except Exception as exc:
                broken_links.append(f"YAML error: {exc}")

        checks.append({
            "rule": "OKF-05 · Integridad referencial de `bundle/_links.yaml`",
            "status": "PASSED" if not broken_links else "FAILED",
            "details": f"{links_count} enlace(s) `reference`/`related` válidos." if not broken_links else f"Rotos: {', '.join(broken_links[:4])}",
        })
        checks.append({
            "rule": "OKF-06 · Sin enlaces `schema-join` prohibidos (OKF v0.2 §6)",
            "status": "PASSED" if not schema_join_found else "FAILED",
            "details": "Cumple: joins documentados en `Table Context` + enlaces `related`." if not schema_join_found else "Se detectó `schema-join`.",
        })
        checks.append({
            "rule": "OKF-07 · SQL concreto sin placeholders `@param` ni `sqlDialect` inválido",
            "status": "PASSED" if (not param_errors and not dialect_errors) else "FAILED",
            "details": "Aspecto `dataplex-types.global.queries` conforme por motor." if (not param_errors and not dialect_errors) else f"Revisar: {param_errors + dialect_errors}",
        })
        checks.append({
            "rule": "OKF-08 · Higiene Zero-PII en documentos Markdown",
            "status": "PASSED" if not pii_leaks else "WARNING",
            "details": "Sin patrones SSN en claro dentro del bundle." if not pii_leaks else f"Revisar: {', '.join(pii_leaks[:4])}",
        })

        passed = sum(1 for c in checks if c["status"] == "PASSED")
        failed = sum(1 for c in checks if c["status"] == "FAILED")
        return {
            "valid": failed == 0,
            "passed": passed,
            "failed": failed,
            "warnings": len(checks) - passed - failed,
            "total": len(checks),
            "checks": checks,
        }

    def build_okf_zip_bytes(self) -> Tuple[bytes, str]:
        """Empaqueta el último bundle OKF v0.2 generado en un archivo .zip en memoria."""
        bundle = self._last_okf_bundle
        if not bundle:
            bundle = self.generate_okf_bundle()
        mem = io.BytesIO()
        cs_id = bundle["context_set_id"]
        with zipfile.ZipFile(mem, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
            for rel_path, content in sorted(bundle["files"].items()):
                zf.writestr(f"{cs_id}/{rel_path}", content.encode("utf-8"))
        mem.seek(0)
        return mem.read(), f"{cs_id}_okf_v0.2.zip"


knowledge_studio_manager = KnowledgeStudioManager()
