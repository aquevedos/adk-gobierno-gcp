"""MÓDULO 4: Linaje de Datos y Trazabilidad End-to-End desde historial real de BigQuery."""

from collections import deque
import logging
import os
import re
import time
from typing import Any, Dict, List, Optional, Set, Tuple

from ..modulo1_catalogo_activo.catalog_manager import catalog_manager

logger = logging.getLogger("lineage_graph")

# Strict allow-list patterns to guard BigQuery region/project/dataset identifiers
_PROJECT_ID_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$")
_BQ_IDENT_RE = re.compile(r"^[a-zA-Z0-9_$-]{1,1024}$")
_REGION_RE = re.compile(r"^[a-z0-9-]{2,32}$")

# SQL comment & table reference extraction patterns for BigQuery views
_SQL_BLOCK_COMMENT_RE = re.compile(r"/\*[\s\S]*?\*/")
_SQL_LINE_COMMENT_RE = re.compile(r"(?:--|#)[^\n]*")
_SQL_CTE_RE = re.compile(
    r"(?:\bWITH\b|,)\s*(?:RECURSIVE\s+)?`?([a-zA-Z_][a-zA-Z0-9_]*)`?\s+AS\s*\(",
    re.IGNORECASE,
)
_SQL_FROM_JOIN_RE = re.compile(
    r"(?:\bFROM\b|\bJOIN\b)\s+"
    r"(?:`([a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_$-]+)?)`|"
    r"(`?[a-zA-Z0-9_-]+`?\.`?[a-zA-Z0-9_-]+`?(?:\.`?[a-zA-Z0-9_$-]+`?)?))",
    re.IGNORECASE,
)

# Legacy synthetic placeholder patterns previously injected by gcp_connector.py
_LEGACY_MOCK_GCS_RE = re.compile(r"^\[GCP / Cloud Storage\]\s+gs://[^/\s]+-raw-data/[^/\s]+/?$")
_LEGACY_MOCK_LOOKER_RE = re.compile(r"^\[BI / Looker\]\s+Dashboard Operativo\s+.+$")
_LEGACY_MOCK_VERTEX_RE = re.compile(r"^\[AI / Vertex AI\]\s+Search & RAG Vector Index\s+\(.+\)$")

DEFAULT_CACHE_TTL_SECONDS = 300
DEFAULT_API_DISABLED_TTL_SECONDS = 600
DEFAULT_LOOKBACK_DAYS = 180
MAX_LOOKBACK_DAYS = 365
MAX_MODIFIED_COLUMNS = 50
MAX_COLUMN_NAME_LEN = 128


def _strip_partition_decorator(table_id: str) -> str:
    """Removes BigQuery partition decorators like `orders$20260801`."""
    if not table_id:
        return ""
    return table_id.split("$", 1)[0].strip()


def _is_internal_or_temp_table(dataset_id: str, table_id: str) -> bool:
    """Filters out BigQuery anonymous temp tables and INFORMATION_SCHEMA artifacts."""
    ds = (dataset_id or "").strip()
    tbl = (table_id or "").strip()
    if not ds or not tbl:
        return True
    if ds.startswith("_") or ds.upper() == "INFORMATION_SCHEMA":
        return True
    if tbl.startswith("anon") or tbl.upper().startswith("INFORMATION_SCHEMA"):
        return True
    return False


def _canonical_key(project_id: str, dataset_id: str, table_id: str) -> Tuple[str, str, str]:
    return (
        (project_id or "").strip().lower(),
        (dataset_id or "").strip().lower(),
        _strip_partition_decorator(table_id).lower(),
    )


def _format_bq_label(
    project_id: str,
    dataset_id: str,
    table_id: str,
    reference_project_id: str,
) -> str:
    """Formats table as `dataset.table` inside the same project or `project.dataset.table` cross-project."""
    clean_tbl = _strip_partition_decorator(table_id)
    if project_id and reference_project_id and project_id.lower() != reference_project_id.lower():
        return f"{project_id}.{dataset_id}.{clean_tbl}"
    return f"{dataset_id}.{clean_tbl}"


def _is_legacy_mock_upstream(entry: Dict[str, Any]) -> bool:
    source = str(entry.get("source") or "").strip()
    etype = str(entry.get("type") or "").strip()
    trans = str(entry.get("transformation") or "").strip()
    return (
        bool(_LEGACY_MOCK_GCS_RE.match(source))
        and etype == "Cloud Storage Ingestion"
        and trans == "Dataflow Batch ETL Pipeline"
    )


def _is_legacy_mock_downstream(entry: Dict[str, Any]) -> bool:
    target = str(entry.get("target") or "").strip()
    etype = str(entry.get("type") or "").strip()
    if _LEGACY_MOCK_LOOKER_RE.match(target) and etype == "Looker Studio Enterprise":
        return True
    if _LEGACY_MOCK_VERTEX_RE.match(target) and etype == "Vertex AI Search":
        return True
    return False


def _extract_view_source_tables(
    view_sql: str,
    default_project: str,
    default_dataset: str,
) -> List[Tuple[str, str, str]]:
    """Extracts unique `(project, dataset, table)` references from a BigQuery view SQL query."""
    if not view_sql:
        return []

    cleaned = _SQL_BLOCK_COMMENT_RE.sub(" ", view_sql)
    cleaned = _SQL_LINE_COMMENT_RE.sub(" ", cleaned)

    cte_names: Set[str] = {m.group(1).lower() for m in _SQL_CTE_RE.finditer(cleaned)}
    results: List[Tuple[str, str, str]] = []
    seen: Set[Tuple[str, str, str]] = set()

    for match in _SQL_FROM_JOIN_RE.finditer(cleaned):
        raw_ref = (match.group(1) or match.group(2) or "").strip("` ")
        if not raw_ref or "INFORMATION_SCHEMA" in raw_ref.upper():
            continue
        parts = [p.strip("` ") for p in raw_ref.split(".") if p.strip("` ")]
        if len(parts) == 3:
            src_proj, src_ds, src_tbl = parts
        elif len(parts) == 2:
            src_proj, src_ds, src_tbl = default_project, parts[0], parts[1]
        else:
            # Single token could be a CTE or unqualified reference; skip CTEs
            continue

        if len(parts) == 2 and parts[0].lower() in cte_names:
            continue
        src_tbl = _strip_partition_decorator(src_tbl)
        if _is_internal_or_temp_table(src_ds, src_tbl):
            continue

        key = _canonical_key(src_proj, src_ds, src_tbl)
        if key not in seen:
            seen.add(key)
            results.append((src_proj, src_ds, src_tbl))

    return results


def _parse_lineage_fqn(fqn: str, reference_project_id: str) -> Dict[str, str]:
    """Converts a Data Catalog Lineage fully qualified name into display label and metadata."""
    raw = (fqn or "").strip()
    if raw.startswith("bigquery:"):
        body = raw[len("bigquery:"):]
        parts = body.split(".")
        if len(parts) >= 3:
            proj, ds, tbl = parts[0], parts[1], ".".join(parts[2:])
            return {
                "label": _format_bq_label(proj, ds, tbl, reference_project_id),
                "subtext": "GCP / BigQuery",
                "cloud": "GCP",
                "service": "BigQuery",
                "project_id": proj,
                "dataset": ds,
                "table_name": _strip_partition_decorator(tbl),
                "key": f"bq:{proj.lower()}.{ds.lower()}.{_strip_partition_decorator(tbl).lower()}",
            }
    if raw.startswith("gcs:"):
        bucket_path = raw[len("gcs:"):].lstrip("/")
        return {
            "label": f"gs://{bucket_path}",
            "subtext": "GCP / Cloud Storage",
            "cloud": "GCP",
            "service": "Cloud Storage",
            "project_id": "",
            "dataset": "",
            "table_name": "",
            "key": f"gcs:{bucket_path.lower()}",
        }
    if raw.startswith("looker:"):
        body = raw[len("looker:"):]
        return {
            "label": body,
            "subtext": "GCP / Looker",
            "cloud": "GCP",
            "service": "Looker",
            "project_id": "",
            "dataset": "",
            "table_name": "",
            "key": f"looker:{body.lower()}",
        }
    prefix = raw.split(":", 1)[0].upper() if ":" in raw else "External"
    body = raw.split(":", 1)[1] if ":" in raw else raw
    return {
        "label": body or raw,
        "subtext": prefix,
        "cloud": prefix,
        "service": prefix,
        "project_id": "",
        "dataset": "",
        "table_name": "",
        "key": f"ext:{raw.lower()}",
    }


def _format_transformation_label(raw_type: Optional[str]) -> str:
    """Translates BigQuery statement_type / job_type into a readable label."""
    if not raw_type:
        return "BigQuery Query"
    mapping = {
        "CREATE_TABLE_AS_SELECT": "CTAS (CREATE TABLE AS SELECT)",
        "CREATE_TABLE": "CREATE TABLE",
        "CREATE_VIEW": "VIEW",
        "CREATE_MATERIALIZED_VIEW": "MATERIALIZED VIEW",
        "INSERT": "INSERT INTO",
        "MERGE": "MERGE",
        "UPDATE": "UPDATE",
        "SELECT": "QUERY (Tabla destino)",
        "COPY": "COPY TABLE",
        "QUERY": "BigQuery Query",
        "VIEW": "Vista SQL de BigQuery",
        "DATACATALOG_LINEAGE": "Dataplex Data Lineage",
    }
    upper = str(raw_type).strip().upper()
    return mapping.get(upper, upper)


class BigQueryLineageResolver:
    """Queries and caches table-level lineage from real BigQuery metadata and history."""

    def __init__(self, cache_ttl: int = DEFAULT_CACHE_TTL_SECONDS):
        self.cache_ttl = cache_ttl
        self._dataset_location_cache: Dict[Tuple[str, str], Tuple[float, str]] = {}
        self._jobs_edges_cache: Dict[Tuple[str, str, int], Tuple[float, List[Dict[str, Any]], str, Optional[str]]] = {}
        self._views_edges_cache: Dict[Tuple[str, str], Tuple[float, List[Dict[str, Any]]]] = {}
        self._dcl_disabled_cache: Dict[Tuple[str, str], float] = {}
        self._dcl_links_cache: Dict[Tuple[str, str, str, str], Tuple[float, List[Dict[str, Any]], List[Dict[str, Any]]]] = {}

    def invalidate_project(self, project_id: str) -> None:
        proj = (project_id or "").strip().lower()
        self._dataset_location_cache = {
            k: v for k, v in self._dataset_location_cache.items() if k[0] != proj
        }
        self._jobs_edges_cache = {
            k: v for k, v in self._jobs_edges_cache.items() if k[0] != proj
        }
        self._views_edges_cache = {
            k: v for k, v in self._views_edges_cache.items() if k[0] != proj
        }
        self._dcl_disabled_cache = {
            k: v for k, v in self._dcl_disabled_cache.items() if k[0] != proj
        }
        self._dcl_links_cache = {
            k: v for k, v in self._dcl_links_cache.items() if k[0] != proj
        }

    def _get_bq_client(self, project_id: str):
        from backend.gcp_utils import get_bigquery_client
        return get_bigquery_client(project_id)

    def _get_dcl_client(self, project_id: str):
        from backend.gcp_utils import get_lineage_client
        return get_lineage_client(project_id)

    def _resolve_dataset_location(
        self,
        client: Any,
        project_id: str,
        dataset_id: str,
        force_refresh: bool = False,
    ) -> str:
        cache_key = (project_id.lower(), dataset_id.lower())
        now = time.monotonic()
        if not force_refresh and cache_key in self._dataset_location_cache:
            ts, loc = self._dataset_location_cache[cache_key]
            if now - ts < self.cache_ttl:
                return loc

        resolved = ""
        try:
            ds_obj = client.get_dataset(f"{project_id}.{dataset_id}", timeout=10)
            raw_loc = (getattr(ds_obj, "location", "") or "").strip().lower()
            if _REGION_RE.match(raw_loc):
                resolved = raw_loc
        except Exception as err:
            logger.debug(f"No se pudo obtener ubicación de dataset {project_id}.{dataset_id}: {err}")

        if not resolved:
            env_loc = (os.getenv("GCP_BQ_LOCATION") or os.getenv("GCP_LOCATION") or "us").strip().lower()
            resolved = env_loc if _REGION_RE.match(env_loc) else "us"

        self._dataset_location_cache[cache_key] = (now, resolved)
        return resolved

    def _fetch_job_history_edges(
        self,
        client: Any,
        project_id: str,
        region: str,
        lookback_days: int,
        force_refresh: bool = False,
    ) -> Tuple[List[Dict[str, Any]], str, Optional[str]]:
        """Fetches unique table-to-table edges from INFORMATION_SCHEMA.JOBS_BY_PROJECT (or JOBS_BY_USER fallback)."""
        from google.cloud import bigquery

        cache_key = (project_id.lower(), region.lower(), lookback_days)
        now = time.monotonic()
        if not force_refresh and cache_key in self._jobs_edges_cache:
            ts, edges, source_kind, warning = self._jobs_edges_cache[cache_key]
            if now - ts < self.cache_ttl:
                return edges, source_kind, warning

        if not _PROJECT_ID_RE.match(project_id) or not _REGION_RE.match(region):
            return [], "invalid_identifier", "Identificador de proyecto o región de BigQuery no válido."

        def _build_query(view_name: str) -> str:
            # view_name is strictly selected from hardcoded allow-list below
            return f"""
                SELECT
                  ref.project_id AS src_project,
                  ref.dataset_id AS src_dataset,
                  ref.table_id AS src_table,
                  destination_table.project_id AS dst_project,
                  destination_table.dataset_id AS dst_dataset,
                  destination_table.table_id AS dst_table,
                  ANY_VALUE(COALESCE(statement_type, job_type)) AS transformation,
                  MAX(creation_time) AS last_run,
                  COUNT(*) AS job_count
                FROM `{project_id}`.`region-{region}`.INFORMATION_SCHEMA.{view_name},
                UNNEST(referenced_tables) AS ref
                WHERE
                  creation_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @lookback_days DAY)
                  AND state = 'DONE'
                  AND error_result IS NULL
                  AND job_type IN ('QUERY', 'COPY')
                  AND destination_table IS NOT NULL
                  AND destination_table.dataset_id IS NOT NULL
                  AND destination_table.table_id IS NOT NULL
                  AND NOT STARTS_WITH(destination_table.dataset_id, '_')
                  AND NOT STARTS_WITH(destination_table.table_id, 'anon')
                  AND ref.dataset_id IS NOT NULL
                  AND ref.table_id IS NOT NULL
                  AND NOT STARTS_WITH(ref.dataset_id, '_')
                  AND NOT STARTS_WITH(ref.table_id, 'anon')
                  AND NOT (
                    LOWER(ref.project_id) = LOWER(destination_table.project_id)
                    AND LOWER(ref.dataset_id) = LOWER(destination_table.dataset_id)
                    AND LOWER(ref.table_id) = LOWER(destination_table.table_id)
                  )
                GROUP BY 1, 2, 3, 4, 5, 6
                ORDER BY last_run DESC
                LIMIT 2000
            """

        job_config = bigquery.QueryJobConfig(
            query_parameters=[
                bigquery.ScalarQueryParameter("lookback_days", "INT64", int(lookback_days))
            ]
        )

        api_location = region.upper() if region in ("us", "eu") else region
        last_err_msg: Optional[str] = None
        for view_name, source_kind in (
            ("JOBS_BY_PROJECT", "bigquery_jobs_project"),
            ("JOBS_BY_USER", "bigquery_jobs_user"),
        ):
            try:
                query_job = client.query(
                    _build_query(view_name),
                    job_config=job_config,
                    location=api_location,
                )
                rows = query_job.result(timeout=25)
                edges: List[Dict[str, Any]] = []
                for row in rows:
                    src_proj = (row["src_project"] or project_id).strip()
                    src_ds = (row["src_dataset"] or "").strip()
                    src_tbl = _strip_partition_decorator(row["src_table"] or "")
                    dst_proj = (row["dst_project"] or project_id).strip()
                    dst_ds = (row["dst_dataset"] or "").strip()
                    dst_tbl = _strip_partition_decorator(row["dst_table"] or "")

                    if _is_internal_or_temp_table(src_ds, src_tbl) or _is_internal_or_temp_table(dst_ds, dst_tbl):
                        continue
                    if _canonical_key(src_proj, src_ds, src_tbl) == _canonical_key(dst_proj, dst_ds, dst_tbl):
                        continue

                    last_run_val = row["last_run"]
                    last_run_iso = last_run_val.isoformat() if hasattr(last_run_val, "isoformat") else (str(last_run_val) if last_run_val else None)
                    edges.append({
                        "src_project": src_proj,
                        "src_dataset": src_ds,
                        "src_table": src_tbl,
                        "dst_project": dst_proj,
                        "dst_dataset": dst_ds,
                        "dst_table": dst_tbl,
                        "transformation": _format_transformation_label(row["transformation"]),
                        "raw_statement_type": str(row["transformation"] or "QUERY"),
                        "last_run": last_run_iso,
                        "job_count": int(row["job_count"] or 1),
                        "origin_engine": source_kind,
                    })

                warning = (
                    "Mostrando historial del usuario actual (JOBS_BY_USER). "
                    "Otorga roles/bigquery.resourceViewer para ver jobs de todo el proyecto."
                    if source_kind == "bigquery_jobs_user"
                    else None
                )
                self._jobs_edges_cache[cache_key] = (now, edges, source_kind, warning)
                return edges, source_kind, warning
            except Exception as err:
                err_str = str(err)
                logger.warning(f"Consulta BigQuery {view_name} falló en {project_id}/region-{region}: {err_str}")
                last_err_msg = err_str
                # Only fallback from JOBS_BY_PROJECT to JOBS_BY_USER on permission/forbidden errors
                is_perm = any(k in err_str.lower() for k in ("access denied", "permission", "forbidden", "403"))
                if not is_perm:
                    break

        warning_msg = (
            "No se pudo consultar el historial de BigQuery (INFORMATION_SCHEMA.JOBS). "
            "Verifica credenciales GCP y el permiso bigquery.jobs.listAll."
        )
        if last_err_msg and "404" in last_err_msg:
            warning_msg = (
                f"No se encontró historial de BigQuery en la región '{region}' para el proyecto '{project_id}'."
            )
        self._jobs_edges_cache[cache_key] = (now, [], "bigquery_unavailable", warning_msg)
        return [], "bigquery_unavailable", warning_msg

    def _fetch_view_edges(
        self,
        client: Any,
        project_id: str,
        region: str,
        target_dataset: str,
        target_table: str,
        force_refresh: bool = False,
    ) -> List[Dict[str, Any]]:
        """Extracts lineage edges declared by BigQuery SQL views in the region."""
        cache_key = (project_id.lower(), region.lower())
        now = time.monotonic()
        if not force_refresh and cache_key in self._views_edges_cache:
            ts, cached_edges = self._views_edges_cache[cache_key]
            if now - ts < self.cache_ttl:
                return cached_edges

        if not _PROJECT_ID_RE.match(project_id) or not _REGION_RE.match(region):
            return []

        edges: List[Dict[str, Any]] = []
        try:
            sql = f"""
                SELECT
                  table_catalog,
                  table_schema,
                  table_name,
                  view_definition
                FROM `{project_id}`.`region-{region}`.INFORMATION_SCHEMA.VIEWS
                WHERE view_definition IS NOT NULL
                LIMIT 1000
            """
            api_location = region.upper() if region in ("us", "eu") else region
            rows = client.query(sql, location=api_location).result(timeout=15)
            for row in rows:
                dst_proj = (row["table_catalog"] or project_id).strip()
                dst_ds = (row["table_schema"] or "").strip()
                dst_tbl = _strip_partition_decorator(row["table_name"] or "")
                view_sql = row["view_definition"] or ""
                for src_proj, src_ds, src_tbl in _extract_view_source_tables(view_sql, dst_proj, dst_ds):
                    if _canonical_key(src_proj, src_ds, src_tbl) == _canonical_key(dst_proj, dst_ds, dst_tbl):
                        continue
                    edges.append({
                        "src_project": src_proj,
                        "src_dataset": src_ds,
                        "src_table": src_tbl,
                        "dst_project": dst_proj,
                        "dst_dataset": dst_ds,
                        "dst_table": dst_tbl,
                        "transformation": _format_transformation_label("VIEW"),
                        "raw_statement_type": "VIEW",
                        "last_run": None,
                        "job_count": 1,
                        "origin_engine": "bigquery_views",
                    })
            self._views_edges_cache[cache_key] = (now, edges)
            return edges
        except Exception as err:
            logger.debug(f"region-{region}.INFORMATION_SCHEMA.VIEWS no disponible en {project_id}: {err}")
            # Cache negative result for the region to avoid repeating 403 queries on every click
            self._views_edges_cache[cache_key] = (now, [])

        # Lightweight fallback: check if the selected table itself is a view
        try:
            if _BQ_IDENT_RE.match(target_dataset) and _BQ_IDENT_RE.match(target_table):
                tbl_obj = client.get_table(f"{project_id}.{target_dataset}.{target_table}", timeout=10)
                view_sql = getattr(tbl_obj, "view_query", None) or getattr(tbl_obj, "mview_query", None)
                if view_sql:
                    for src_proj, src_ds, src_tbl in _extract_view_source_tables(view_sql, project_id, target_dataset):
                        if _canonical_key(src_proj, src_ds, src_tbl) == _canonical_key(project_id, target_dataset, target_table):
                            continue
                        edges.append({
                            "src_project": src_proj,
                            "src_dataset": src_ds,
                            "src_table": src_tbl,
                            "dst_project": project_id,
                            "dst_dataset": target_dataset,
                            "dst_table": target_table,
                            "transformation": _format_transformation_label("VIEW"),
                            "raw_statement_type": "VIEW",
                            "last_run": None,
                            "job_count": 1,
                            "origin_engine": "bigquery_views",
                        })
        except Exception as err:
            logger.debug(f"Fallback get_table view_query falló para {project_id}.{target_dataset}.{target_table}: {err}")

        return edges

    def _fetch_datacatalog_lineage_links(
        self,
        project_id: str,
        region: str,
        dataset_id: str,
        table_id: str,
        force_refresh: bool = False,
    ) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """Optionally enriches lineage using Google Cloud Data Lineage API (datalineage.googleapis.com)."""
        region_key = (project_id.lower(), region.lower())
        now = time.monotonic()

        if not force_refresh and region_key in self._dcl_disabled_cache:
            if now - self._dcl_disabled_cache[region_key] < DEFAULT_API_DISABLED_TTL_SECONDS:
                return [], []

        link_key = (project_id.lower(), region.lower(), dataset_id.lower(), table_id.lower())
        if not force_refresh and link_key in self._dcl_links_cache:
            ts, up_links, down_links = self._dcl_links_cache[link_key]
            if now - ts < self.cache_ttl:
                return up_links, down_links

        up_links: List[Dict[str, Any]] = []
        down_links: List[Dict[str, Any]] = []
        parent = f"projects/{project_id}/locations/{region}"
        fqn = f"bigquery:{project_id}.{dataset_id}.{table_id}"

        try:
            dcl_client = self._get_dcl_client(project_id)
            for link in dcl_client.search_links(
                request={"parent": parent, "target": {"fully_qualified_name": fqn}},
                timeout=8.0,
            ):
                src_fqn = getattr(getattr(link, "source", None), "fully_qualified_name", "") or ""
                if src_fqn and src_fqn.lower() != fqn.lower():
                    parsed = _parse_lineage_fqn(src_fqn, project_id)
                    parsed["transformation"] = _format_transformation_label("DATACATALOG_LINEAGE")
                    parsed["origin_engine"] = "datacatalog_lineage"
                    up_links.append(parsed)

            for link in dcl_client.search_links(
                request={"parent": parent, "source": {"fully_qualified_name": fqn}},
                timeout=8.0,
            ):
                dst_fqn = getattr(getattr(link, "target", None), "fully_qualified_name", "") or ""
                if dst_fqn and dst_fqn.lower() != fqn.lower():
                    parsed = _parse_lineage_fqn(dst_fqn, project_id)
                    parsed["transformation"] = _format_transformation_label("DATACATALOG_LINEAGE")
                    parsed["origin_engine"] = "datacatalog_lineage"
                    down_links.append(parsed)

            self._dcl_links_cache[link_key] = (now, up_links, down_links)
            return up_links, down_links
        except Exception as err:
            logger.debug(f"Data Lineage API no disponible en {parent}: {err}")
            self._dcl_disabled_cache[region_key] = now
            return [], []

    def resolve_table_lineage(
        self,
        project_id: str,
        dataset_id: str,
        table_id: str,
        lookback_days: int = DEFAULT_LOOKBACK_DAYS,
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        """Combines BigQuery job history, view SQL definitions, and optional Data Lineage API."""
        clean_proj = (project_id or "").strip()
        clean_ds = (dataset_id or "").strip()
        clean_tbl = _strip_partition_decorator(table_id or "")

        if (
            not _PROJECT_ID_RE.match(clean_proj)
            or not _BQ_IDENT_RE.match(clean_ds)
            or not _BQ_IDENT_RE.match(clean_tbl)
        ):
            return {
                "upstream": [],
                "downstream": [],
                "all_edges": [],
                "location": None,
                "source": "invalid_asset",
                "source_label": "Sin identificador de tabla BigQuery",
                "warning": None,
            }

        if force_refresh:
            self.invalidate_project(clean_proj)

        try:
            client = self._get_bq_client(clean_proj)
        except Exception as err:
            logger.warning(f"No se pudo inicializar cliente BigQuery para '{clean_proj}': {err}")
            return {
                "upstream": [],
                "downstream": [],
                "all_edges": [],
                "location": None,
                "source": "bigquery_unavailable",
                "source_label": "Historial de BigQuery (sin credenciales activas)",
                "warning": (
                    "No hay credenciales GCP activas para consultar el historial de BigQuery. "
                    "Configura ADC o inicia sesión con gcloud."
                ),
            }

        region = self._resolve_dataset_location(client, clean_proj, clean_ds, force_refresh=force_refresh)
        job_edges, job_source, warning = self._fetch_job_history_edges(
            client, clean_proj, region, lookback_days, force_refresh=force_refresh
        )
        view_edges = self._fetch_view_edges(
            client, clean_proj, region, clean_ds, clean_tbl, force_refresh=force_refresh
        )
        dcl_up, dcl_down = self._fetch_datacatalog_lineage_links(
            clean_proj, region, clean_ds, clean_tbl, force_refresh=force_refresh
        )

        target_key = _canonical_key(clean_proj, clean_ds, clean_tbl)
        all_edges = list(job_edges) + list(view_edges)

        upstream_map: Dict[str, Dict[str, Any]] = {}
        downstream_map: Dict[str, Dict[str, Any]] = {}

        for edge in all_edges:
            src_key = _canonical_key(edge["src_project"], edge["src_dataset"], edge["src_table"])
            dst_key = _canonical_key(edge["dst_project"], edge["dst_dataset"], edge["dst_table"])

            if dst_key == target_key:
                dedup_key = f"bq:{src_key[0]}.{src_key[1]}.{src_key[2]}"
                if dedup_key not in upstream_map:
                    upstream_map[dedup_key] = {
                        "label": _format_bq_label(
                            edge["src_project"], edge["src_dataset"], edge["src_table"], clean_proj
                        ),
                        "subtext": "GCP / BigQuery",
                        "cloud": "GCP",
                        "service": "BigQuery",
                        "project_id": edge["src_project"],
                        "dataset": edge["src_dataset"],
                        "table_name": edge["src_table"],
                        "transformation": edge["transformation"],
                        "last_run": edge["last_run"],
                        "job_count": edge["job_count"],
                        "origin_engine": edge["origin_engine"],
                    }
                else:
                    existing = upstream_map[dedup_key]
                    existing["job_count"] = int(existing.get("job_count", 0)) + int(edge.get("job_count", 0))
                    if edge.get("last_run") and (not existing.get("last_run") or edge["last_run"] > existing["last_run"]):
                        existing["last_run"] = edge["last_run"]

            if src_key == target_key:
                dedup_key = f"bq:{dst_key[0]}.{dst_key[1]}.{dst_key[2]}"
                target_type = "BigQuery View" if edge.get("raw_statement_type") == "VIEW" else "BigQuery Table"
                if dedup_key not in downstream_map:
                    downstream_map[dedup_key] = {
                        "label": _format_bq_label(
                            edge["dst_project"], edge["dst_dataset"], edge["dst_table"], clean_proj
                        ),
                        "subtext": "GCP / BigQuery",
                        "cloud": "GCP",
                        "service": "BigQuery",
                        "project_id": edge["dst_project"],
                        "dataset": edge["dst_dataset"],
                        "table_name": edge["dst_table"],
                        "target_type": target_type,
                        "transformation": edge["transformation"],
                        "last_run": edge["last_run"],
                        "job_count": edge["job_count"],
                        "origin_engine": edge["origin_engine"],
                    }
                else:
                    existing = downstream_map[dedup_key]
                    existing["job_count"] = int(existing.get("job_count", 0)) + int(edge.get("job_count", 0))
                    if edge.get("last_run") and (not existing.get("last_run") or edge["last_run"] > existing["last_run"]):
                        existing["last_run"] = edge["last_run"]

        for item in dcl_up:
            if item["key"] not in upstream_map:
                upstream_map[item["key"]] = {
                    "label": item["label"],
                    "subtext": item["subtext"],
                    "cloud": item["cloud"],
                    "service": item["service"],
                    "project_id": item["project_id"],
                    "dataset": item["dataset"],
                    "table_name": item["table_name"],
                    "transformation": item["transformation"],
                    "last_run": None,
                    "job_count": 1,
                    "origin_engine": "datacatalog_lineage",
                }

        for item in dcl_down:
            if item["key"] not in downstream_map:
                downstream_map[item["key"]] = {
                    "label": item["label"],
                    "subtext": item["subtext"],
                    "cloud": item["cloud"],
                    "service": item["service"],
                    "project_id": item["project_id"],
                    "dataset": item["dataset"],
                    "table_name": item["table_name"],
                    "target_type": item["service"],
                    "transformation": item["transformation"],
                    "last_run": None,
                    "job_count": 1,
                    "origin_engine": "datacatalog_lineage",
                }

        active_sources: List[str] = []
        if job_source in ("bigquery_jobs_project", "bigquery_jobs_user"):
            active_sources.append("bigquery_history")
        if view_edges:
            active_sources.append("views")
        if dcl_up or dcl_down:
            active_sources.append("datacatalog_lineage")

        if active_sources:
            source_code = "+".join(active_sources)
            source_label = f"Historial real de BigQuery (region-{region})"
            if job_source == "bigquery_jobs_user":
                source_label = f"Historial de usuario en BigQuery (region-{region})"
            elif "bigquery_history" not in active_sources and "views" in active_sources:
                source_label = f"Vistas SQL de BigQuery (region-{region})"
        else:
            source_code = "bigquery_unavailable"
            source_label = f"Historial de BigQuery no disponible (region-{region})"

        return {
            "upstream": list(upstream_map.values()),
            "downstream": list(downstream_map.values()),
            "all_edges": all_edges,
            "location": region,
            "source": source_code,
            "source_label": source_label,
            "warning": warning if not (view_edges or dcl_up or dcl_down) or job_source == "bigquery_jobs_user" else None,
        }


class LineageGraphBuilder:
    def __init__(self):
        self.catalog = catalog_manager
        self.bq_resolver = BigQueryLineageResolver()

    def _index_catalog_tables(self) -> Dict[Tuple[str, str, str], str]:
        """Maps `(project, dataset, table)` (and `('', dataset, table)`) to catalog asset IDs."""
        index: Dict[Tuple[str, str, str], str] = {}
        for item in self.catalog.list_assets():
            if (item.get("cloud") or "").upper() != "GCP":
                continue
            ds = (item.get("dataset") or "").strip().lower()
            tbl = _strip_partition_decorator(item.get("table_name") or "").lower()
            proj = (item.get("project_or_db") or "").strip().lower()
            aid = item.get("id")
            if ds and tbl and aid and not tbl.startswith("("):
                index[(proj, ds, tbl)] = aid
                index.setdefault(("", ds, tbl), aid)
        return index

    def _is_bigquery_table_asset(self, asset: Dict[str, Any]) -> bool:
        cloud = (asset.get("cloud") or "").strip().upper()
        service = (asset.get("service") or "").strip().lower()
        table_name = (asset.get("table_name") or "").strip()
        dataset = (asset.get("dataset") or "").strip()
        return (
            cloud == "GCP"
            and "bigquery" in service
            and bool(dataset)
            and bool(table_name)
            and not table_name.startswith("(")
        )

    def _extract_quality_and_risk(self, asset: Dict[str, Any]) -> Tuple[Optional[float], str]:
        dq = asset.get("dataplex_quality") or {}
        score = dq.get("overall_score")
        if score is not None:
            try:
                score = round(float(score), 1)
            except (TypeError, ValueError):
                score = None

        dlp = asset.get("dlp_status") or {}
        scanned = dlp.get("scanned")
        risk = (dlp.get("risk_level") or "").strip()
        if scanned is False or not risk:
            risk = "Sin inspeccionar"
        return score, risk

    def build_graph(
        self,
        asset_id: str,
        refresh: bool = False,
        lookback_days: int = DEFAULT_LOOKBACK_DAYS,
    ) -> Optional[Dict[str, Any]]:
        """Builds a normalized upstream -> selected -> downstream lineage graph."""
        asset = self.catalog.get_asset_by_id(asset_id)
        if not asset:
            return None

        safe_lookback = max(1, min(int(lookback_days or DEFAULT_LOOKBACK_DAYS), MAX_LOOKBACK_DAYS))
        cloud = asset.get("cloud") or "GCP"
        service = asset.get("service") or "BigQuery"
        table_name = asset.get("table_name") or ""
        project_id = (asset.get("project_or_db") or "").strip()
        dataset_id = (asset.get("dataset") or "").strip()
        quality_score, risk_level = self._extract_quality_and_risk(asset)

        nodes: List[Dict[str, Any]] = []
        edges: List[Dict[str, Any]] = []

        central_id = f"node_{asset['id']}"
        nodes.append({
            "id": central_id,
            "label": asset.get("name") or table_name,
            "subtext": f"[{cloud} / {service}] {table_name}",
            "type": "central",
            "cloud": cloud,
            "service": service,
            "project_id": project_id,
            "dataset": dataset_id,
            "table_name": table_name,
            "quality_score": quality_score,
            "risk_level": risk_level,
        })

        upstream_items: List[Dict[str, Any]] = []
        downstream_items: List[Dict[str, Any]] = []
        lineage_source = "catalog_metadata"
        lineage_source_label = "Metadatos del catálogo multi-cloud"
        bq_location: Optional[str] = None
        warning: Optional[str] = None
        all_bq_edges: List[Dict[str, Any]] = []

        catalog_index = self._index_catalog_tables()

        if self._is_bigquery_table_asset(asset):
            bq_res = self.bq_resolver.resolve_table_lineage(
                project_id=project_id,
                dataset_id=dataset_id,
                table_id=table_name,
                lookback_days=safe_lookback,
                force_refresh=refresh,
            )
            upstream_items = list(bq_res["upstream"])
            downstream_items = list(bq_res["downstream"])
            all_bq_edges = bq_res["all_edges"]
            bq_location = bq_res["location"]
            lineage_source = bq_res["source"]
            lineage_source_label = bq_res["source_label"]
            warning = bq_res["warning"]

            # Preserve any explicit custom non-mock lineage entries registered on the asset
            seen_up = {u["label"].lower() for u in upstream_items}
            for up in asset.get("lineage", {}).get("upstream", []):
                if _is_legacy_mock_upstream(up):
                    continue
                src_label = str(up.get("source") or "").strip()
                if src_label and src_label.lower() not in seen_up:
                    seen_up.add(src_label.lower())
                    upstream_items.append({
                        "label": src_label,
                        "subtext": up.get("type") or "GCP / BigQuery",
                        "cloud": src_label.split("/")[0].replace("[", "").strip() if "/" in src_label else "GCP",
                        "service": up.get("type") or "BigQuery",
                        "transformation": up.get("transformation", "Registro de catálogo"),
                        "last_run": None,
                        "job_count": None,
                        "origin_engine": "catalog",
                    })

            seen_down = {d["label"].lower() for d in downstream_items}
            for down in asset.get("lineage", {}).get("downstream", []):
                if _is_legacy_mock_downstream(down):
                    continue
                dst_label = str(down.get("target") or "").strip()
                if dst_label and dst_label.lower() not in seen_down:
                    seen_down.add(dst_label.lower())
                    downstream_items.append({
                        "label": dst_label,
                        "subtext": down.get("purpose") or down.get("type") or "Consumidor",
                        "cloud": dst_label.split("/")[0].replace("[", "").strip() if "/" in dst_label else "GCP",
                        "service": down.get("type") or "Consumer",
                        "target_type": down.get("type") or "Consumer",
                        "transformation": down.get("purpose", "Consumo"),
                        "last_run": None,
                        "job_count": None,
                        "origin_engine": "catalog",
                    })
        else:
            # Non-BigQuery assets (MySQL, PostgreSQL, AWS, Azure, empty dataset containers)
            for up in asset.get("lineage", {}).get("upstream", []):
                src = str(up.get("source") or "").strip()
                if not src:
                    continue
                upstream_items.append({
                    "label": src,
                    "subtext": up.get("type") or f"{cloud} / {service}",
                    "cloud": src.split("/")[0].replace("[", "").strip() if "/" in src else cloud,
                    "service": up.get("type") or service,
                    "transformation": up.get("transformation", "Direct Sync"),
                    "last_run": None,
                    "job_count": None,
                    "origin_engine": "catalog",
                })

            for down in asset.get("lineage", {}).get("downstream", []):
                dst = str(down.get("target") or "").strip()
                if not dst:
                    continue
                downstream_items.append({
                    "label": dst,
                    "subtext": down.get("purpose") or down.get("type") or "Consumidor",
                    "cloud": dst.split("/")[0].replace("[", "").strip() if "/" in dst else "Consumer",
                    "service": down.get("type") or "Consumer",
                    "target_type": down.get("type", "Consumer"),
                    "transformation": down.get("purpose", "Consumo"),
                    "last_run": None,
                    "job_count": None,
                    "origin_engine": "catalog",
                })

        # Build upstream node/edge structures
        for i, up in enumerate(upstream_items):
            up_id = f"up_{i}_{asset['id']}"
            linked_id = None
            if up.get("dataset") and up.get("table_name"):
                p_k = (up.get("project_id") or "").lower()
                d_k = (up.get("dataset") or "").lower()
                t_k = _strip_partition_decorator(up.get("table_name") or "").lower()
                linked_id = catalog_index.get((p_k, d_k, t_k)) or catalog_index.get(("", d_k, t_k))
                if linked_id == asset["id"]:
                    linked_id = None

            nodes.append({
                "id": up_id,
                "label": up["label"],
                "subtext": up.get("subtext") or "GCP / BigQuery",
                "type": "upstream",
                "cloud": up.get("cloud") or "GCP",
                "service": up.get("service") or "BigQuery",
                "transformation": up.get("transformation") or "BigQuery Query",
                "last_run": up.get("last_run"),
                "job_count": up.get("job_count"),
                "origin_engine": up.get("origin_engine") or "catalog",
                "catalog_asset_id": linked_id,
            })
            edges.append({
                "from": up_id,
                "to": central_id,
                "label": up.get("transformation") or "BigQuery Query",
                "style": "dashed",
            })

        # Build downstream node/edge structures
        for i, down in enumerate(downstream_items):
            down_id = f"down_{i}_{asset['id']}"
            linked_id = None
            if down.get("dataset") and down.get("table_name"):
                p_k = (down.get("project_id") or "").lower()
                d_k = (down.get("dataset") or "").lower()
                t_k = _strip_partition_decorator(down.get("table_name") or "").lower()
                linked_id = catalog_index.get((p_k, d_k, t_k)) or catalog_index.get(("", d_k, t_k))
                if linked_id == asset["id"]:
                    linked_id = None

            nodes.append({
                "id": down_id,
                "label": down["label"],
                "subtext": down.get("subtext") or "GCP / BigQuery",
                "type": "downstream",
                "cloud": down.get("cloud") or "GCP",
                "service": down.get("service") or "BigQuery",
                "target_type": down.get("target_type") or "BigQuery Table",
                "transformation": down.get("transformation") or "Consumo",
                "last_run": down.get("last_run"),
                "job_count": down.get("job_count"),
                "origin_engine": down.get("origin_engine") or "catalog",
                "catalog_asset_id": linked_id,
            })
            edges.append({
                "from": central_id,
                "to": down_id,
                "label": down.get("transformation") or "Consumo",
                "style": "solid",
            })

        columns = [
            {"name": c.get("name"), "type": c.get("type", "STRING")}
            for c in asset.get("columns", [])
            if c.get("name")
        ]

        return {
            "asset_id": asset_id,
            "asset_name": asset.get("name") or table_name,
            "table_name": table_name,
            "dataset": dataset_id,
            "project_id": project_id,
            "cloud": cloud,
            "service": service,
            "location": bq_location,
            "lookback_days": safe_lookback,
            "lineage_source": lineage_source,
            "lineage_source_label": lineage_source_label,
            "warning": warning,
            "nodes": nodes,
            "edges": edges,
            "columns": columns,
            "upstream_count": len(upstream_items),
            "downstream_count": len(downstream_items),
        }

    def analyze_schema_impact(
        self,
        asset_id: str,
        modified_columns: List[str],
        change_type: str = "modify",
    ) -> Dict[str, Any]:
        """Calculates direct and transitive downstream impact from real lineage."""
        clean_cols: List[str] = []
        seen_cols: Set[str] = set()
        for col in (modified_columns or [])[:MAX_MODIFIED_COLUMNS]:
            c_str = str(col or "").strip()[:MAX_COLUMN_NAME_LEN]
            if c_str and c_str.lower() not in seen_cols:
                seen_cols.add(c_str.lower())
                clean_cols.append(c_str)

        graph = self.build_graph(asset_id)
        if not graph:
            return {"status": "error", "message": "Asset no encontrado"}

        direct_downs = [n for n in graph["nodes"] if n.get("type") == "downstream"]
        impacted: List[Dict[str, Any]] = []
        visited_labels: Set[str] = set()

        col_list_text = ", ".join(clean_cols) if clean_cols else "esquema general"
        for d in direct_downs:
            target_label = d.get("label") or ""
            target_type = str(d.get("target_type") or d.get("service") or "BigQuery Table")
            transformation = str(d.get("transformation") or "Consumo")
            is_critical = any(
                k in target_type.lower() or k in transformation.lower()
                for k in ("ai", "vertex", "dashboard", "looker", "report", "view", "vista")
            )
            level = "Crítico" if is_critical else "Alto"
            visited_labels.add(target_label.lower())
            impacted.append({
                "node_id": d.get("id"),
                "target": target_label,
                "type": target_type,
                "subtext": d.get("subtext") or "GCP / BigQuery",
                "purpose": transformation,
                "hop_distance": 1,
                "dependency_kind": "Directo",
                "impact_level": level,
                "last_run": d.get("last_run"),
                "recommended_action": (
                    f"Validar queries y esquema en '{target_label}' antes de aplicar "
                    f"cambios sobre: {col_list_text}."
                ),
            })

        # Traverse transitive BigQuery hops if region job/view cache is warm
        project_id = graph.get("project_id") or ""
        dataset_id = graph.get("dataset") or ""
        table_name = graph.get("table_name") or ""
        location = graph.get("location")
        if project_id and dataset_id and table_name and location:
            adjacency: Dict[Tuple[str, str, str], List[Dict[str, Any]]] = {}
            jobs_key = (project_id.lower(), location.lower(), graph.get("lookback_days", DEFAULT_LOOKBACK_DAYS))
            views_key = (project_id.lower(), location.lower())
            cached_edges: List[Dict[str, Any]] = []
            if jobs_key in self.bq_resolver._jobs_edges_cache:
                cached_edges.extend(self.bq_resolver._jobs_edges_cache[jobs_key][1])
            if views_key in self.bq_resolver._views_edges_cache:
                cached_edges.extend(self.bq_resolver._views_edges_cache[views_key][1])

            for e in cached_edges:
                s_k = _canonical_key(e["src_project"], e["src_dataset"], e["src_table"])
                adjacency.setdefault(s_k, []).append(e)

            root_key = _canonical_key(project_id, dataset_id, table_name)
            visited_keys: Set[Tuple[str, str, str]] = {root_key}
            queue: deque[Tuple[Tuple[str, str, str], int]] = deque([(root_key, 0)])

            while queue:
                curr_key, depth = queue.popleft()
                if depth >= 5:
                    continue
                for e in adjacency.get(curr_key, []):
                    nxt_key = _canonical_key(e["dst_project"], e["dst_dataset"], e["dst_table"])
                    if nxt_key in visited_keys:
                        continue
                    visited_keys.add(nxt_key)
                    nxt_depth = depth + 1
                    queue.append((nxt_key, nxt_depth))
                    if nxt_depth >= 2:
                        lbl = _format_bq_label(e["dst_project"], e["dst_dataset"], e["dst_table"], project_id)
                        if lbl.lower() not in visited_labels:
                            visited_labels.add(lbl.lower())
                            t_type = "BigQuery View" if e.get("raw_statement_type") == "VIEW" else "BigQuery Table"
                            impacted.append({
                                "node_id": None,
                                "target": lbl,
                                "type": t_type,
                                "subtext": "GCP / BigQuery",
                                "purpose": e.get("transformation") or "BigQuery Query",
                                "hop_distance": nxt_depth,
                                "dependency_kind": f"Indirecto (nivel {nxt_depth})",
                                "impact_level": "Medio",
                                "last_run": e.get("last_run"),
                                "recommended_action": (
                                    f"Verificar propagación en cascada hacia '{lbl}' (salto {nxt_depth})."
                                ),
                            })

        total = len(impacted)
        direct_count = sum(1 for item in impacted if item["hop_distance"] == 1)
        indirect_count = total - direct_count

        if total == 0:
            summary = (
                f"Un cambio sobre [{col_list_text}] en {graph['asset_name']} no impacta "
                f"consumidores downstream registrados."
            )
        else:
            c_word = "consumidor" if total == 1 else "consumidores"
            summary = (
                f"Un cambio sobre [{col_list_text}] en {graph['asset_name']} impacta "
                f"{total} {c_word} downstream ({direct_count} directo(s), {indirect_count} indirecto(s))."
            )

        return {
            "asset_id": asset_id,
            "asset_name": graph["asset_name"],
            "change_type": str(change_type or "modify")[:32],
            "modified_columns": clean_cols,
            "total_downstream_impacted": total,
            "direct_impacted": direct_count,
            "indirect_impacted": indirect_count,
            "lineage_source": graph["lineage_source"],
            "impact_summary": summary,
            "impacted_consumers": impacted,
        }


lineage_graph_builder = LineageGraphBuilder()
