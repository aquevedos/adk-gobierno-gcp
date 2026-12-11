"""MÓDULO 1: Descubrimiento, Catálogo Activo y Gestión de Metadatos / Tagging (Knowledge Catalog & Context Graph)."""

from __future__ import annotations

import datetime
import json
import logging
import os
import re
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional

import yaml

from backend.gcp_utils import get_active_location, get_active_project_id

logger = logging.getLogger("modulo1_catalogo_activo")
DB_PATH = Path(__file__).parent.parent.parent / "config" / "mock_catalog_db.json"
CONNECTORS_CONFIG_PATH = Path(__file__).parent.parent.parent / "config" / "connectors_config.yaml"


def _build_core_tag_templates(project_id: str, location: str) -> List[Dict[str, Any]]:
    return [
        {
            "template_id": "data_governance_core",
            "display_name": "Plantilla de Gobernanza de Datos (Core)",
            "dataplex_resource": f"projects/{project_id}/locations/{location}/aspectTypes/data-governance-aspect-type",
            "description": "Metadatos obligatorios de propiedad, dominio, clasificación y retención para activos corporativos.",
            "source": "KNOWLEDGE_CATALOG_STANDARD",
            "fields": [
                {"field_id": "data_steward", "display_name": "Data Steward Responsable", "type": "STRING", "required": True},
                {"field_id": "data_domain", "display_name": "Dominio de Negocio", "type": "ENUM", "options": ["clientes", "ventas", "finanzas", "operaciones", "ia_rag"], "required": True},
                {"field_id": "confidentiality_level", "display_name": "Nivel de Confidencialidad", "type": "ENUM", "options": ["Pública", "Uso Interno", "Confidencial PII", "Altamente Restringida"], "required": True},
                {"field_id": "retention_policy_months", "display_name": "Retención (Meses)", "type": "INTEGER", "required": False},
                {"field_id": "golden_source", "display_name": "Fuente Dorada / Origen Primario", "type": "STRING", "required": False},
                {"field_id": "ai_certified", "display_name": "Aprobado para IA / RAG", "type": "BOOLEAN", "required": True},
            ],
        },
        {
            "template_id": "sdp_security_classification",
            "display_name": "Plantilla de Seguridad & SDP (Sensitive Data Protection)",
            "dataplex_resource": f"projects/{project_id}/locations/{location}/aspectTypes/data-sensitivity-aspect-type",
            "description": "Etiquetas de seguridad derivadas de Cloud DLP, taxonomías y Dynamic Data Masking.",
            "source": "KNOWLEDGE_CATALOG_STANDARD",
            "fields": [
                {"field_id": "infotypes_detected", "display_name": "InfoTypes Detectados", "type": "STRING", "required": True},
                {"field_id": "dlp_risk_level", "display_name": "Nivel de Riesgo DLP", "type": "ENUM", "options": ["Bajo / Sin PII", "Medio", "Alto", "Crítico"], "required": True},
                {"field_id": "dynamic_masking_enabled", "display_name": "Dynamic Data Masking Activo", "type": "BOOLEAN", "required": True},
                {"field_id": "policy_tag_taxonomy", "display_name": "Taxonomía de Policy Tag", "type": "STRING", "required": False},
                {"field_id": "last_scan_date", "display_name": "Fecha Último Escaneo DLP", "type": "TIMESTAMP", "required": False},
            ],
        },
        {
            "template_id": "dataplex_quality_slas",
            "display_name": "Plantilla de Calidad Dataplex & SLAs",
            "dataplex_resource": f"projects/{project_id}/locations/{location}/aspectTypes/data-retention-aspect-type",
            "description": "Métricas operacionales de calidad, frescura y estado de cumplimiento de reglas de negocio.",
            "source": "KNOWLEDGE_CATALOG_STANDARD",
            "fields": [
                {"field_id": "quality_score", "display_name": "Dataplex Quality Score (%)", "type": "DOUBLE", "required": True},
                {"field_id": "freshness_hours", "display_name": "SLA de Frescura (Horas)", "type": "DOUBLE", "required": True},
                {"field_id": "rules_status", "display_name": "Cumplimiento de Reglas", "type": "STRING", "required": True},
            ],
        },
    ]


class CatalogManager:
    def __init__(self, db_path: Optional[Path] = None):
        self.db_path = db_path or DB_PATH
        self._lock = threading.RLock()
        self._db_mtime: float = -1.0
        self._cfg_mtime: float = -1.0
        self._cfg_cache: Dict[str, Any] = {}
        self.data: Dict[str, Any] = {"assets": [], "glossary": []}
        self._load_data()

    def _deduplicate_assets(self, assets: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Asegura IDs únicos preservando la versión más reciente y priorizando el proyecto host."""
        seen_ids: Dict[str, Dict[str, Any]] = {}
        host_proj = get_active_project_id()

        for asset in assets:
            aid = asset.get("id")
            if not aid:
                continue
            if aid in seen_ids:
                prev = seen_ids[aid]
                # Si hay colisión entre distintos proyectos, desambiguar el que no sea del proyecto host
                prev_proj = prev.get("project_or_db") or prev.get("project_id") or ""
                curr_proj = asset.get("project_or_db") or asset.get("project_id") or ""
                if prev_proj and curr_proj and prev_proj != curr_proj:
                    if curr_proj == host_proj:
                        # Mover el anterior a ID con proyecto y dejar el actual con ID base
                        new_prev_id = f"{aid}_{prev_proj}"
                        prev["id"] = new_prev_id
                        seen_ids[new_prev_id] = prev
                        seen_ids[aid] = asset
                    else:
                        new_curr_id = f"{aid}_{curr_proj}"
                        asset["id"] = new_curr_id
                        seen_ids[new_curr_id] = asset
                else:
                    # Mismo proyecto: conservar el que tenga más columnas o más reciente
                    if len(asset.get("columns", [])) >= len(prev.get("columns", [])):
                        seen_ids[aid] = asset
            else:
                seen_ids[aid] = asset
        return list(seen_ids.values())

    def _load_data(self, force: bool = False) -> Dict[str, Any]:
        """Carga el catálogo desde disco con caché por mtime (sin bloquear con llamadas de red)."""
        with self._lock:
            if not self.db_path.exists():
                self.data = {"assets": [], "glossary": []}
                return self.data

            try:
                mtime = self.db_path.stat().st_mtime
            except OSError:
                mtime = -1.0

            if not force and mtime == self._db_mtime and self.data.get("assets") is not None:
                return self.data

            try:
                with open(self.db_path, "r", encoding="utf-8") as f:
                    loaded = json.load(f)
                if isinstance(loaded, dict):
                    loaded["assets"] = self._deduplicate_assets(loaded.get("assets", []))
                    loaded.setdefault("glossary", [])
                    self.data = loaded
                    self._db_mtime = mtime
            except Exception as e:
                logger.error(f"Error loading catalog database: {e}")
                if not self.data:
                    self.data = {"assets": [], "glossary": []}
            return self.data

    def sync_real_gcp_assets(self, project_id: Optional[str] = None) -> int:
        """Sincroniza explícitamente tablas reales del proyecto GCP en el catálogo y disco."""
        from modulos.conectores_multicloud.gcp_connector import gcp_connector

        target_pid = (project_id or get_active_project_id()).strip()
        real_tables = gcp_connector.fetch_real_bigquery_tables(project_id=target_pid)
        if not real_tables:
            return 0

        with self._lock:
            self._load_data()
            existing_assets = self.data.get("assets", [])
            # Preservar customizaciones (steward, tag_templates, description custom) si existían
            by_id = {a.get("id"): a for a in existing_assets if a.get("id")}
            # Reemplazar activos BigQuery obsoletos del proyecto escaneado (preservando ks_* de Knowledge Studio)
            kept = [
                a for a in existing_assets
                if (a.get("id") or "").startswith("ks_")
                or (a.get("project_or_db") != target_pid and a.get("project_id") != target_pid)
            ]
            for rt in real_tables:
                old = by_id.get(rt["id"])
                if old:
                    if old.get("tag_templates"):
                        rt["tag_templates"] = old["tag_templates"]
                    if old.get("ai_readiness"):
                        rt["ai_readiness"] = old["ai_readiness"]
                kept.append(rt)

            self.data["assets"] = self._deduplicate_assets(kept)
            self._save_data()
            return len(real_tables)

    def _save_data(self) -> bool:
        with self._lock:
            try:
                with open(self.db_path, "w", encoding="utf-8") as f:
                    json.dump(self.data, f, indent=2, ensure_ascii=False)
                self._db_mtime = self.db_path.stat().st_mtime
                return True
            except Exception as e:
                logger.error(f"Error saving catalog database: {e}")
                return False

    def invalidate_config_cache(self) -> None:
        with self._lock:
            self._cfg_mtime = -1.0
            self._cfg_cache = {}

    def clear_source_assets(self, source: str = "all") -> int:
        """Elimina del catálogo persistido los activos de una fuente desconectada ('gcp', 'mysql', 'postgres', 'all')."""
        target = (source or "all").strip().lower()
        with self._lock:
            self._load_data()
            before = len(self.data.get("assets", []))
            if target == "all":
                self.data["assets"] = []
                self.data["scanned_projects"] = {}
            else:
                kept = []
                for a in self.data.get("assets", []):
                    cloud = (a.get("cloud") or "").upper()
                    aid = (a.get("id") or "").lower()
                    is_gcp = cloud == "GCP" or aid.startswith("gcp_") or aid.startswith("ks_")
                    is_mysql = "MYSQL" in cloud or aid.startswith("ext_mysql_")
                    is_pg = "POSTGRES" in cloud or aid.startswith("ext_pg_") or aid.startswith("onprem_pg_")
                    if target == "gcp" and is_gcp:
                        continue
                    if target == "mysql" and is_mysql:
                        continue
                    if target in ("postgres", "postgresql", "cloud_sql_postgres") and is_pg:
                        continue
                    kept.append(a)
                self.data["assets"] = kept
                if target == "gcp":
                    self.data["scanned_projects"] = {}
            self._save_data()
            self.invalidate_config_cache()
            return max(0, before - len(self.data.get("assets", [])))

    def _load_connectors_config(self) -> Dict[str, Any]:
        with self._lock:
            if not CONNECTORS_CONFIG_PATH.exists():
                return {}
            try:
                mtime = CONNECTORS_CONFIG_PATH.stat().st_mtime
            except OSError:
                mtime = -1.0
            if mtime == self._cfg_mtime and self._cfg_cache:
                return self._cfg_cache
            try:
                with open(CONNECTORS_CONFIG_PATH, "r", encoding="utf-8") as f:
                    self._cfg_cache = yaml.safe_load(f) or {}
                    self._cfg_mtime = mtime
            except Exception as e:
                logger.error(f"Error cargando connectors_config.yaml: {e}")
                self._cfg_cache = {}
            return self._cfg_cache

    def _is_asset_connector_active(self, asset: Dict[str, Any], cfg: Optional[Dict[str, Any]] = None) -> bool:
        if cfg is None:
            cfg = self._load_connectors_config()

        cloud = (asset.get("cloud") or "").upper()
        asset_id = (asset.get("id") or "").lower()

        # Multi-product assets explicitly indexed by the user in Knowledge Studio (GCS, Vertex AI, Cloud SQL, Secrets, PDFs/OKF)
        if asset_id.startswith("ks_"):
            return True

        if cloud == "GCP" or asset_id.startswith("gcp_"):
            gcp_cfg = cfg.get("gcp", {})
            if not bool(gcp_cfg.get("enabled", True)) or not bool(gcp_cfg.get("connected", False)):
                return False
            synced_projects = [p.strip().lower() for p in (gcp_cfg.get("synced_projects") or []) if p and p.strip()]
            if not synced_projects:
                return False
            proj = (asset.get("project_or_db") or asset.get("project_id") or "").strip().lower()
            if proj not in synced_projects:
                return False
            synced_datasets = [d.strip().lower() for d in (gcp_cfg.get("synced_datasets") or []) if d and d.strip()]
            if synced_datasets:
                ds = (asset.get("dataset") or "").strip().lower()
                if ds not in synced_datasets:
                    return False
            return True

        if "MYSQL" in cloud or asset_id.startswith("ext_mysql_"):
            mysql_cfg = cfg.get("onprem", {}).get("mysql", {})
            if not (bool(mysql_cfg.get("connected", False)) and bool((mysql_cfg.get("host") or "").strip())):
                return False
            synced_tables = [t.strip().lower() for t in (mysql_cfg.get("synced_tables") or []) if t and t.strip()]
            if synced_tables:
                tname = (asset.get("table_name") or "").strip().lower()
                if tname not in synced_tables and tname.split(".")[-1] not in synced_tables:
                    return False
            return True

        if "POSTGRES" in cloud or asset_id.startswith("ext_pg_") or asset_id.startswith("onprem_pg_"):
            pg_cfg = cfg.get("onprem", {}).get("postgresql", {})
            if not (bool(pg_cfg.get("connected", False)) and bool((pg_cfg.get("host") or "").strip())):
                return False
            synced_tables = [t.strip().lower() for t in (pg_cfg.get("synced_tables") or []) if t and t.strip()]
            if synced_tables:
                tname = (asset.get("table_name") or "").strip().lower()
                if tname not in synced_tables and tname.split(".")[-1] not in synced_tables:
                    return False
            return True

        if cloud == "AWS" or asset_id.startswith("aws_"):
            return bool(cfg.get("aws", {}).get("enabled", False))

        if cloud == "AZURE" or asset_id.startswith("azure_"):
            return bool(cfg.get("azure", {}).get("enabled", False))

        if "ON-PREMISES" in cloud or asset_id.startswith("onprem_"):
            return False

        return False

    def _sort_priority_key(self, asset: Dict[str, Any], host_project: str) -> tuple:
        """Prioriza el proyecto Host activo (gobiernodatos) y activos con datos reales primero."""
        proj = (asset.get("project_or_db") or asset.get("project_id") or "").lower()
        cloud = (asset.get("cloud") or "").upper()
        ds = (asset.get("dataset") or "").lower()
        tbl = (asset.get("table_name") or "").lower()

        if proj == host_project.lower():
            # Priorizar tablas de gobierno (governed_data_*, lab02_*, lab01_*, datosretail)
            if ds.startswith(("governed_data_", "lab02_", "lab01_", "datosretail", "analytics_hub")):
                group_rank = 0
            else:
                group_rank = 1
        elif "MYSQL" in cloud or "POSTGRES" in cloud:
            group_rank = 2
        elif cloud == "GCP":
            group_rank = 3
        else:
            group_rank = 4

        is_empty_container = 1 if tbl.startswith("(") else 0
        return (group_rank, is_empty_container, proj, ds, tbl)

    def list_assets(
        self,
        cloud: Optional[str] = None,
        domain: Optional[str] = None,
        project_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        self._load_data()
        cfg = self._load_connectors_config()
        host_project = get_active_project_id()

        assets = [a for a in self.data.get("assets", []) if self._is_asset_connector_active(a, cfg)]

        if cloud and cloud.lower() != "all":
            c_filter = cloud.lower().strip()
            if c_filter in ("on-premises", "onprem", "on_premises"):
                assets = [
                    a for a in assets
                    if any(k in (a.get("cloud") or "").lower() for k in ("mysql", "postgres", "on-premises", "onprem"))
                    or (a.get("id") or "").startswith(("ext_mysql_", "ext_pg_", "onprem_"))
                ]
            elif c_filter == "gcp":
                assets = [a for a in assets if (a.get("cloud") or "").upper() == "GCP"]
            else:
                assets = [a for a in assets if c_filter in (a.get("cloud") or "").lower()]

        if domain and domain.lower() != "all":
            d_filter = domain.lower().strip()
            assets = [a for a in assets if d_filter in (a.get("domain") or "").lower()]

        if project_id and project_id.lower() != "all":
            p_filter = project_id.lower().strip()
            assets = [
                a for a in assets
                if (a.get("project_or_db") or "").lower() == p_filter
                or (a.get("project_id") or "").lower() == p_filter
            ]

        assets.sort(key=lambda a: self._sort_priority_key(a, host_project))
        return assets

    def get_asset_by_id(self, asset_id: str) -> Optional[Dict[str, Any]]:
        self._load_data()
        cfg = self._load_connectors_config()
        for asset in self.data.get("assets", []):
            if asset.get("id") == asset_id:
                if self._is_asset_connector_active(asset, cfg):
                    return asset
                return None
        return None

    def search_semantic(self, query: str, cloud: Optional[str] = None, project_id: Optional[str] = None) -> List[Dict[str, Any]]:
        assets = self.list_assets(cloud=cloud, project_id=project_id)
        query_lower = (query or "").lower().strip()
        stop_words = {
            "analiza", "tabla", "dataset", "muestra", "ver", "consulta", "dame", "sobre",
            "con", "las", "los", "del", "para", "informacion", "información", "quiero",
            "dime", "cual", "cuál", "como", "cómo", "esta", "está", "tiene", "tienen",
            "genera", "ejecuta", "calidad", "linaje", "esquema", "lookml", "sql", "query",
        }
        tokens = [w for w in re.split(r"[\s,._\-:;`'\"]+", query_lower) if len(w) > 2 and w not in stop_words]
        host_project = get_active_project_id().lower()

        results = []
        for asset in assets:
            score = 0
            t_name = (asset.get("table_name") or "").lower()
            a_name = (asset.get("name") or "").lower()
            d_name = (asset.get("dataset") or "").lower()
            c_name = (asset.get("cloud") or "").lower()
            s_name = (asset.get("service") or "").lower()
            p_name = (asset.get("project_or_db") or "").lower()
            a_id = (asset.get("id") or "").lower()
            full_ref = f"{d_name}.{t_name}"

            if full_ref and full_ref in query_lower:
                score += 120
            if t_name and (query_lower == t_name or (len(t_name) > 3 and t_name in query_lower)):
                score += 80
            if a_name and (query_lower in a_name or (len(a_name) > 3 and a_name in query_lower)):
                score += 50
            if d_name and len(d_name) > 3 and d_name in query_lower:
                score += 45
            if p_name == host_project:
                score += 12  # Prefer host project tables when ambiguous

            if "mysql" in query_lower and ("mysql" in c_name or "mysql" in a_id):
                score += 55
            if "postgres" in query_lower and ("postgres" in c_name or "pg" in a_id):
                score += 55

            for tok in tokens:
                if tok == t_name:
                    score += 65
                elif tok in t_name:
                    score += 28
                if tok == d_name:
                    score += 35
                elif tok in d_name:
                    score += 18
                if tok in a_name:
                    score += 18
                if tok in c_name or tok in s_name or tok in p_name:
                    score += 14
                if tok in (asset.get("description") or "").lower():
                    score += 8
                for col in asset.get("columns", []):
                    col_name = (col.get("name") or "").lower()
                    if tok == col_name:
                        score += 20
                    elif tok in col_name:
                        score += 8

            if score > 0 or not tokens:
                c = dict(asset)
                c["relevance_score"] = score
                results.append(c)

        results.sort(key=lambda x: x.get("relevance_score", 0), reverse=True)
        return results

    def update_metadata(
        self,
        asset_id: str,
        description: Optional[str] = None,
        steward: Optional[str] = None,
        golden_query: Optional[str] = None,
        column_updates: Optional[List[Dict[str, Any]]] = None,
    ) -> Optional[Dict[str, Any]]:
        with self._lock:
            self._load_data()
            for asset in self.data.get("assets", []):
                if asset.get("id") == asset_id:
                    if description is not None:
                        asset["description"] = description
                    if steward is not None:
                        asset["steward"] = steward
                    if golden_query is not None:
                        asset["golden_query"] = golden_query
                    if column_updates:
                        for cu in column_updates:
                            for col in asset.get("columns", []):
                                if col.get("name") == cu.get("name"):
                                    for field in ("description", "is_pii", "policy_tag", "masked"):
                                        if field in cu:
                                            col[field] = cu[field]
                    self._save_data()
                    return asset
        return None

    def get_glossary(self) -> List[Dict[str, Any]]:
        self._load_data()
        return self.data.get("glossary", [])

    def add_glossary_term(self, term: str, definition: str, domain: str, approved_by: str) -> Dict[str, Any]:
        with self._lock:
            self._load_data()
            entry = {
                "term": term.strip(),
                "definition": definition.strip(),
                "domain": domain.strip(),
                "approved_by": approved_by.strip(),
                "created_at": datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC"),
            }
            self.data.setdefault("glossary", []).append(entry)
            self._save_data()
            return entry

    # =========================================================================
    # GOBERNANZA & GESTIÓN DE METADATOS (TAG TEMPLATES & DATAPLEX ASPECT TYPES)
    # =========================================================================
    def get_tag_templates(self) -> List[Dict[str, Any]]:
        """Retorna las plantillas oficiales + Aspect Types reales de Dataplex Universal Catalog en GCP."""
        proj = get_active_project_id()
        loc = get_active_location()
        templates = list(_build_core_tag_templates(proj, loc))
        try:
            from modulos.conectores_multicloud.gcp_connector import gcp_connector
            live_aspects = gcp_connector.fetch_real_dataplex_aspect_types(proj)
            existing_ids = {t["template_id"] for t in templates}
            for asp in live_aspects:
                if asp["template_id"] not in existing_ids:
                    templates.append(asp)
        except Exception as err:
            logger.debug(f"Live Dataplex AspectTypes omitidos: {err}")
        return templates

    def get_asset_tags(self, asset_id: str) -> Optional[Dict[str, Any]]:
        """Retorna los metadatos y etiquetas aplicadas a un activo (tabla y columnas)."""
        asset = self.get_asset_by_id(asset_id)
        if not asset:
            return None

        tags = asset.get("tag_templates")
        if not tags:
            tags = self._generate_default_tags_for_asset(asset)
            asset["tag_templates"] = tags
            self._save_data()

        return {
            "asset_id": asset.get("id"),
            "asset_name": asset.get("name"),
            "cloud": asset.get("cloud"),
            "service": asset.get("service"),
            "location": f"{asset.get('project_or_db')}.{asset.get('dataset')}.{asset.get('table_name')}",
            "domain": asset.get("domain"),
            "steward": asset.get("steward"),
            "available_templates": _build_core_tag_templates(get_active_project_id(), get_active_location()),
            "applied_tags": tags,
            "columns": asset.get("columns", []),
        }

    def _generate_default_tags_for_asset(self, asset: Dict[str, Any]) -> Dict[str, Any]:
        """Genera valores predeterminados para las 3 plantillas de Knowledge Catalog."""
        domain = asset.get("domain", "operaciones")
        steward = asset.get("steward", "Anita Quevedo (Data Architect)")
        is_pii = any(c.get("is_pii") for c in asset.get("columns", []))
        infotypes = sorted({c.get("dlp_info_type") for c in asset.get("columns", []) if c.get("dlp_info_type")})
        infotypes_str = ", ".join(infotypes) if infotypes else "Ninguno detectado"
        dq = asset.get("dataplex_quality", {})
        quality_score = dq.get("overall_score", 98.5)
        passed_r = dq.get("rules_passed", 7)
        total_r = dq.get("total_rules", 7)

        cloud_up = (asset.get("cloud") or "").upper()
        if "MYSQL" in cloud_up:
            golden_src = f"MySQL ({asset.get('project_or_db')})"
        elif "POSTGRES" in cloud_up:
            golden_src = f"Cloud SQL PostgreSQL ({asset.get('project_or_db')})"
        else:
            golden_src = f"BigQuery ({asset.get('project_or_db')})"

        now_str = datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")
        return {
            "data_governance_core": {
                "template_id": "data_governance_core",
                "template_name": "Plantilla de Gobernanza de Datos (Core)",
                "fields": {
                    "data_steward": steward,
                    "data_domain": domain,
                    "confidentiality_level": "Confidencial PII" if is_pii else "Uso Interno",
                    "retention_policy_months": 24,
                    "golden_source": golden_src,
                    "ai_certified": asset.get("ai_readiness", {}).get("certified_for_rag", True),
                },
                "last_updated": now_str,
            },
            "sdp_security_classification": {
                "template_id": "sdp_security_classification",
                "template_name": "Plantilla de Seguridad & SDP (Sensitive Data Protection)",
                "fields": {
                    "infotypes_detected": infotypes_str,
                    "dlp_risk_level": asset.get("dlp_status", {}).get("risk_level", "Medio" if is_pii else "Bajo / Sin PII"),
                    "dynamic_masking_enabled": asset.get("dlp_status", {}).get("dynamic_masking_enabled", is_pii),
                    "policy_tag_taxonomy": "Taxonomy_PII_Confidential" if is_pii else "Taxonomy_General_Internal",
                    "last_scan_date": asset.get("dlp_status", {}).get("last_scan_date", now_str),
                },
                "last_updated": now_str,
            },
            "dataplex_quality_slas": {
                "template_id": "dataplex_quality_slas",
                "template_name": "Plantilla de Calidad Dataplex & SLAs",
                "fields": {
                    "quality_score": quality_score,
                    "freshness_hours": dq.get("freshness_hours", 1.0),
                    "rules_status": f"{passed_r} de {total_r} reglas aprobadas",
                },
                "last_updated": now_str,
            },
        }

    def update_asset_tags(
        self,
        asset_id: str,
        template_id: str,
        fields: Dict[str, Any],
        column_tags: Optional[List[Dict[str, Any]]] = None,
    ) -> Optional[Dict[str, Any]]:
        """Actualiza las etiquetas de una plantilla en Knowledge Catalog y las columnas asociadas."""
        with self._lock:
            self._load_data()
            for asset in self.data.get("assets", []):
                if asset.get("id") == asset_id:
                    if "tag_templates" not in asset:
                        asset["tag_templates"] = self._generate_default_tags_for_asset(asset)

                    now_str = datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")
                    if template_id in asset["tag_templates"]:
                        asset["tag_templates"][template_id]["fields"].update(fields)
                        asset["tag_templates"][template_id]["last_updated"] = now_str
                    else:
                        asset["tag_templates"][template_id] = {
                            "template_id": template_id,
                            "template_name": template_id,
                            "fields": fields,
                            "last_updated": now_str,
                        }

                    if "data_steward" in fields:
                        asset["steward"] = fields["data_steward"]
                    if "data_domain" in fields:
                        asset["domain"] = fields["data_domain"]
                    if "ai_certified" in fields:
                        asset.setdefault("ai_readiness", {})["certified_for_rag"] = bool(fields["ai_certified"])

                    if column_tags:
                        for ct in column_tags:
                            c_name = ct.get("name")
                            for col in asset.get("columns", []):
                                if col.get("name") == c_name:
                                    if "is_pii" in ct:
                                        col["is_pii"] = bool(ct["is_pii"])
                                    if "dlp_info_type" in ct:
                                        col["dlp_info_type"] = ct["dlp_info_type"] or None
                                    if "policy_tag" in ct:
                                        col["policy_tag"] = ct["policy_tag"] or None
                                    if "masked" in ct:
                                        col["masked"] = bool(ct["masked"])
                                    if "business_tag" in ct:
                                        col["business_tag"] = ct["business_tag"]

                    self._save_data()
                    return self.get_asset_tags(asset_id)
        return None

    def auto_tag_with_sdp(self, asset_id: str) -> Optional[Dict[str, Any]]:
        """Ejecuta el pipeline de Auto-Tagging automatizado con Sensitive Data Protection (SDP)."""
        from modulos.conectores_multicloud.gcp_connector import _detect_column_pii

        with self._lock:
            asset = self.get_asset_by_id(asset_id)
            if not asset:
                return None

            detected_infotypes: List[str] = []
            for col in asset.get("columns", []):
                c_name = col.get("name", "")
                is_pii, info_type = _detect_column_pii(c_name)
                if is_pii and info_type:
                    col["is_pii"] = True
                    col["dlp_info_type"] = info_type
                    col["masked"] = True
                    if info_type in ("EMAIL_ADDRESS", "TAX_ID_RFC_SSN"):
                        col["policy_tag"] = "Taxonomy_PII_HighRestricted"
                        col["business_tag"] = f"PII Restringido ({info_type})"
                    elif info_type in ("CREDIT_CARD_NUMBER", "IBAN_BANK_ACCOUNT"):
                        col["policy_tag"] = "Taxonomy_PCI_Restricted"
                        col["business_tag"] = f"PCI Financiero ({info_type})"
                    elif info_type == "LOCATION_GEO":
                        col["policy_tag"] = "Taxonomy_Location_Restricted"
                        col["business_tag"] = "Ubicación Geográfica"
                    else:
                        col["policy_tag"] = "Taxonomy_PII_Confidential"
                        col["business_tag"] = f"PII Confidencial ({info_type})"
                    detected_infotypes.append(info_type)
                elif any(k in c_name.lower() for k in ("total", "monto", "precio", "subtotal", "comision", "amount", "cost", "fare")):
                    col["business_tag"] = "Métrica Financiera"
                elif col.get("is_primary_key"):
                    col["business_tag"] = "Clave Primaria / Identificador"

            unique_it = sorted(set(detected_infotypes))
            dlp_status = asset.setdefault("dlp_status", {})
            dlp_status["scanned"] = True
            dlp_status["info_types_found"] = unique_it
            dlp_status["policy_tags_applied"] = bool(unique_it)
            dlp_status["dynamic_masking_enabled"] = bool(unique_it)
            dlp_status["risk_level"] = "Protegido (Policy Tags Activas)" if unique_it else "Bajo / Sin PII"
            dlp_status["last_scan_date"] = datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")

            asset["tag_templates"] = self._generate_default_tags_for_asset(asset)
            self._save_data()
            return self.get_asset_tags(asset_id)


catalog_manager = CatalogManager()
