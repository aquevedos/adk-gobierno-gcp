"""MÓDULO 8: Gobernanza Semántica de Looker & Generación Dinámica de Modelos LookML desde BigQuery / Multi-Cloud.

Genera vistas LookML (.view.lkml) y modelos/explores (.model.lkml) directamente desde los esquemas reales
escaneados en Knowledge Catalog (BigQuery, MySQL, PostgreSQL), aplicando etiquetas PII y access_grants.
"""

from __future__ import annotations

import datetime
import logging
import re
from typing import Any, Dict, List, Optional

from backend.gcp_utils import get_active_project_id
from ..modulo1_catalogo_activo.catalog_manager import catalog_manager

logger = logging.getLogger("looker_governance")


def _safe_lookml_ident(raw: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9_]", "_", (raw or "field").strip().lower())
    if not clean or clean[0].isdigit():
        clean = f"f_{clean}"
    return clean


class LookerGovernanceManager:
    def __init__(self):
        self.catalog = catalog_manager

    def list_governed_metrics(self) -> List[Dict[str, Any]]:
        """Retorna catálogo dinámico de métricas semánticas certificadas basadas estrictamente en activos sincronizados."""
        now_str = datetime.datetime.utcnow().strftime("%Y-%m-%d UTC")
        assets = self.catalog.list_assets()
        if not assets:
            return []

        dynamic_metrics: List[Dict[str, Any]] = []
        seen_ids = set()

        for a in assets:
            tbl = (a.get("table_name") or "").strip()
            ds = (a.get("dataset") or "").strip()
            proj = (a.get("project_or_db") or a.get("project_id") or get_active_project_id()).strip()
            if not tbl or tbl.startswith("("):
                continue
            cols = a.get("columns", [])
            if not cols:
                continue

            num_col = next(
                (
                    c for c in cols
                    if any(t in (c.get("type") or "").upper() for t in ("INT", "FLOAT", "NUMERIC", "DECIMAL", "DOUBLE"))
                    and not c.get("is_primary_key")
                    and any(k in (c.get("name") or "").lower() for k in ("total", "amount", "monto", "price", "precio", "cost", "fare", "revenue", "qty", "quantity", "balance", "credit", "venta", "ingreso", "gasto"))
                ),
                None,
            )
            pk_col = next((c for c in cols if c.get("is_primary_key")), cols[0])
            has_pii = any(c.get("is_pii") for c in cols)
            view_name = _safe_lookml_ident(tbl)
            model_name = _safe_lookml_ident(f"{ds}_semantic_model")

            m_id = f"metric_{view_name}_{_safe_lookml_ident(num_col['name'] if num_col else 'count')}"
            if m_id in seen_ids:
                continue
            seen_ids.add(m_id)

            cloud_label = a.get("cloud") or "GCP"
            if num_col:
                col_n = num_col["name"]
                sql_expr = f"SUM(${{TABLE}}.{col_n})"
                m_name = f"Total {col_n.replace('_', ' ').title()} — {tbl} ({ds})"
                definition = (
                    f"Métrica semántica certificada sobre `{proj}.{ds}.{tbl}` ({cloud_label}) agregando `{col_n}` "
                    f"({int(a.get('row_count') or 0):,} registros gobernados)."
                )
            else:
                pk_n = pk_col["name"]
                sql_expr = f"COUNT(DISTINCT ${{TABLE}}.{pk_n})"
                m_name = f"Conteo Único de {tbl.replace('_', ' ').title()} ({ds})"
                definition = (
                    f"Conteo gobernado de entidades únicas por `{pk_n}` en `{proj}.{ds}.{tbl}` ({cloud_label}) "
                    f"({int(a.get('row_count') or 0):,} registros)."
                )

            dynamic_metrics.append({
                "id": m_id,
                "asset_id": a.get("id"),
                "name": m_name,
                "domain": a.get("domain") or "operaciones",
                "definition": definition,
                "lookml_model": model_name,
                "lookml_view": view_name,
                "lookml_sql": sql_expr,
                "source_table": f"{proj}.{ds}.{tbl}",
                "owner_steward": a.get("steward") or "Anita Quevedo (Lead Data Architect)",
                "governance_status": "CERTIFICADA_OFICIAL",
                "last_updated": now_str,
                "pii_classification": "Dynamic Data Masking Activo (Policy Tags)" if has_pii else "Sin PII Directa (Métrica Agregada)",
                "dashboard_consumers": ["Looker Enterprise BI", "Conversational Analytics / Agente IA"],
            })
            if len(dynamic_metrics) >= 10:
                break

        return dynamic_metrics

    def get_metric_by_id(self, metric_id: str) -> Optional[Dict[str, Any]]:
        return next((m for m in self.list_governed_metrics() if m.get("id") == metric_id), None)

    def generate_lookml_view(self, asset: Dict[str, Any]) -> str:
        """Genera una vista LookML (.view.lkml) gobernada con dimensiones, métricas y etiquetas PII."""
        proj = asset.get("project_or_db") or get_active_project_id()
        ds = asset.get("dataset") or "dataset"
        tbl = asset.get("table_name") or "table"
        view_name = _safe_lookml_ident(tbl)
        is_bq = (asset.get("cloud") or "").upper() == "GCP"
        sql_table_ref = f"`{proj}.{ds}.{tbl}`" if is_bq else f"{ds}.{tbl}"

        dimensions_code: List[str] = []
        measures_code: List[str] = [
            "  measure: count {\n"
            "    label: \"Total Registros\"\n"
            "    type: count\n"
            "    drill_fields: [detail*]\n"
            "  }"
        ]

        cols = asset.get("columns", [])
        detail_fields: List[str] = []
        pii_count = 0

        for col in cols:
            raw_name = col.get("name") or "col"
            c_name = _safe_lookml_ident(raw_name)
            c_type = (col.get("type") or "STRING").upper()
            is_pii = bool(col.get("is_pii", False))
            is_pk = bool(col.get("is_primary_key", False))
            desc = (col.get("description") or f"Campo {raw_name}").replace('"', "'")

            if is_pii:
                pii_count += 1
            elif len(detail_fields) < 5:
                detail_fields.append(c_name)

            if any(k in c_type for k in ("INT", "FLOAT", "NUMERIC", "DECIMAL", "DOUBLE")):
                lookml_type = "number"
            elif any(k in c_type for k in ("TIME", "DATE")):
                lookml_type = "time"
            elif "BOOL" in c_type:
                lookml_type = "yesno"
            else:
                lookml_type = "string"

            pii_lines = ""
            if is_pii:
                info_t = col.get("dlp_info_type") or "PII"
                pii_lines = (
                    f"\n    tags: [\"pii\", \"{info_t.lower()}\", \"governed\"]\n"
                    f"    required_access_grants: [can_view_pii_data]"
                )
            pk_line = "\n    primary_key: yes" if is_pk else ""

            if lookml_type == "time":
                dimensions_code.append(
                    f"  dimension_group: {c_name} {{\n"
                    f"    description: \"{desc}\"\n"
                    f"    type: time\n"
                    f"    timeframes: [raw, time, date, week, month, quarter, year]\n"
                    f"    sql: ${{TABLE}}.`{raw_name}` ;;{pii_lines}\n"
                    f"  }}"
                )
            else:
                dimensions_code.append(
                    f"  dimension: {c_name} {{\n"
                    f"    description: \"{desc}\"{pk_line}\n"
                    f"    type: {lookml_type}\n"
                    f"    sql: ${{TABLE}}.`{raw_name}` ;;{pii_lines}\n"
                    f"  }}"
                )

            if lookml_type == "number" and not is_pk and not is_pii:
                measures_code.append(
                    f"  measure: total_{c_name} {{\n"
                    f"    label: \"Suma de {raw_name.replace('_', ' ').title()}\"\n"
                    f"    type: sum\n"
                    f"    sql: ${{TABLE}}.`{raw_name}` ;;\n"
                    f"    value_format_name: decimal_2\n"
                    f"  }}"
                )
                measures_code.append(
                    f"  measure: avg_{c_name} {{\n"
                    f"    label: \"Promedio de {raw_name.replace('_', ' ').title()}\"\n"
                    f"    type: average\n"
                    f"    sql: ${{TABLE}}.`{raw_name}` ;;\n"
                    f"    value_format_name: decimal_2\n"
                    f"  }}"
                )

        if not detail_fields and cols:
            detail_fields = [_safe_lookml_ident(c["name"]) for c in cols[:4]]

        dims_joined = "\n\n".join(dimensions_code) or "  # Sin columnas estructuradas detectadas"
        meas_joined = "\n\n".join(measures_code[:9])

        return (
            f"# ============================================================================\n"
            f"# Vista LookML Gobernada — Generada por Agentic Data Governance Hub\n"
            f"# Tabla Origen: {proj}.{ds}.{tbl} ({asset.get('cloud')} / {asset.get('service')})\n"
            f"# Dominio: {asset.get('domain', 'operaciones')} | Steward: {asset.get('steward', 'Data Architect')}\n"
            f"# Columnas PII protegidas con access_grants: {pii_count}\n"
            f"# ============================================================================\n\n"
            f"view: {view_name} {{\n"
            f"  sql_table_name: {sql_table_ref} ;;\n\n"
            f"  # --- DIMENSIONES GOBERNADAS ---\n"
            f"{dims_joined}\n\n"
            f"  # --- MÉTRICAS DE NEGOCIO CERTIFICADAS ---\n"
            f"{meas_joined}\n\n"
            f"  set: detail {{\n"
            f"    fields: [{', '.join(detail_fields)}]\n"
            f"  }}\n"
            f"}}\n"
        )

    def generate_lookml_model(self, asset: Dict[str, Any]) -> str:
        """Genera el archivo .model.lkml complementario con access_grant PII y explore gobernado."""
        proj = asset.get("project_or_db") or get_active_project_id()
        ds = asset.get("dataset") or "dataset"
        tbl = asset.get("table_name") or "table"
        view_name = _safe_lookml_ident(tbl)
        conn_name = _safe_lookml_ident(f"bq_{proj}")

        return (
            f"# Modelo Semántico LookML (.model.lkml) — Gobernanza de Datos\n"
            f"connection: \"{conn_name}\"\n\n"
            f"include: \"/views/{view_name}.view.lkml\"\n\n"
            f"access_grant: can_view_pii_data {{\n"
            f"  user_attribute: data_governance_clearance\n"
            f"  allowed_values: [\"dpo_approved\", \"pii_reader\", \"admin\"]\n"
            f"}}\n\n"
            f"datagroup: {view_name}_default_datagroup {{\n"
            f"  max_cache_age: \"4 hours\"\n"
            f"  label: \"SLA Dataplex ({ds}.{tbl})\"\n"
            f"}}\n\n"
            f"explore: {view_name} {{\n"
            f"  label: \"{asset.get('name') or tbl}\"\n"
            f"  description: \"Explore certificado por Data Governance Hub ({proj}.{ds}.{tbl})\"\n"
            f"  persist_with: {view_name}_default_datagroup\n"
            f"}}\n"
        )


looker_governance_manager = LookerGovernanceManager()
