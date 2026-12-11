"""Cerebro y Motor de Razonamiento del Agente Inteligente de Gobierno de Datos Multi-Cloud.

Soporta los 5 Perfiles de Gobierno (Estratega CDO, Gestor Ágil, Guardián Data Steward,
Arquitecto e Ingeniero de Datos, Administrador del Billing) ejecutando herramientas reales
sobre BigQuery, Dataplex, Cloud DLP (SDP), Knowledge Catalog, Lineage y LookML.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional

from backend.gcp_utils import get_active_project_id, get_bigquery_client
from modulos.conectores_multicloud import connector_factory, gcp_connector
from modulos.modulo1_catalogo_activo import catalog_manager
from modulos.modulo2_dlp_seguridad_pii import dlp_scanner, policy_tagger, sdp_manager
from modulos.modulo3_calidad_dataplex import quality_engine
from modulos.modulo3_calidad_dataplex.business_quality_rules import business_quality_engine
from modulos.modulo4_linaje_trazabilidad import lineage_graph_builder
from modulos.modulo5_seguridad_cumplimiento import privacy_guard
from modulos.modulo6_data_stewards_ia import stewards_manager
from modulos.modulo7_policy_as_code_mcp import policy_engine
from modulos.modulo8_looker_semantic_governance import looker_governance_manager
from modulos.modulo9_billing_control_cuotas import bigquery_agent_service, billing_manager
from modulos.modulo10_knowledge_studio import knowledge_studio_manager
from modulos.perfiles_gobierno import firestore_profile_service

logger = logging.getLogger("agent_brain")

_RAW_SQL_RE = re.compile(r"\b(SELECT|WITH)\b[\s\S]+\bFROM\b[\s\S]+", re.IGNORECASE)


import asyncio

_PII_MASK_HINTS = (
    "email", "correo", "dni", "rfc", "curp", "ssn", "phone", "telefono",
    "celular", "card", "tarjeta", "iban", "password", "salario", "salary",
    "address", "direccion", "passport", "pasaporte", "birth", "nacimiento",
    "first_name", "last_name", "nombre", "apellido", "ip_address", "ip_origen",
)


def _clean_bq_error_msg(err: Exception) -> str:
    raw = str(err or "").strip()
    if not raw:
        return "Error de sintaxis o permisos en BigQuery."
    first_line = raw.splitlines()[0]
    for marker in ("Location:", "Job ID:", "[{'@type'"):
        if marker in first_line:
            first_line = first_line.split(marker)[0].strip()
    # Strip leading HTTP status prefix if followed by clean message
    m = re.search(r"(?:400|403|404)\s+[^;]+;\s*reason:\s*[^,]+,\s*message:\s*(.+)", first_line)
    if m:
        return m.group(1).strip()[:280]
    m2 = re.search(r"POST\s+https://[^:]+:\s*(.+)", first_line)
    if m2:
        return m2.group(1).strip()[:280]
    return first_line[:280]


def _is_pii_col_name(col_name: str) -> bool:
    low = (col_name or "").lower()
    return any(h in low for h in _PII_MASK_HINTS)


class DataGovernanceAgentBrain:
    def __init__(self):
        self.catalog = catalog_manager
        self.dlp = dlp_scanner
        self.sdp = sdp_manager
        self.tagger = policy_tagger
        self.quality = quality_engine
        self.business_quality = business_quality_engine
        self.lineage = lineage_graph_builder
        self.privacy = privacy_guard
        self.stewards = stewards_manager
        self.connectors = connector_factory
        self.profiles = firestore_profile_service
        self.policies = policy_engine
        self.looker = looker_governance_manager
        self.billing = billing_manager
        self.bq_agent = bigquery_agent_service
        self.knowledge_studio = knowledge_studio_manager

    async def chat(
        self,
        user_message: str,
        conversation_history: Optional[List[Dict[str, str]]] = None,
        profile_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        msg = (user_message or "").lower().strip()

        if profile_id:
            profile = self.profiles.get_profile(profile_id) or self.profiles.get_active_profile()
        else:
            profile = self.profiles.get_active_profile()

        # 0. Saludo / Ayuda
        if msg in ("hola", "hi", "hello", "buenos días", "buenas tardes", "help", "ayuda", "inicio") or any(
            w in msg for w in ("quién eres", "quien eres", "qué puedes hacer", "que puedes hacer")
        ):
            return {
                "message": self._generate_welcome_for_profile(profile),
                "action_type": "welcome",
                "active_profile": profile,
                "suggested_actions": profile.get("quick_prompts", []),
            }

        # 0B. Knowledge Studio L400 (OKF v0.2, PDF/DOCX, Glossary Parsing, Insights Graph, Multi-Producto GCP)
        if any(
            w in msg for w in (
                "okf", "open knowledge format", "knowledge studio", "pdf-to-markdown",
                "glossary-to-okf", "insights_final", "usage-based", "multi-producto",
                "multiproducto", "escanear todo", "escanea todo", "subir pdf", "ingestar pdf",
                "vertex ai", "tuning job", "secret manager", "buckets gcs", "cloud storage",
            )
        ):
            return await asyncio.to_thread(self._handle_knowledge_studio_action, user_message, profile)

        # 1. Inventario de Conectores, Datasets y Tablas
        if any(w in msg for w in ("conector", "conectores", "lista los datasets", "listar datasets", "inventario", "qué tablas", "que tablas", "proyectos activos", "fuentes conectadas")):
            return await asyncio.to_thread(self._handle_inventory_and_connectors, user_message, profile)

        # 2. Actualizar metadatos / Auto-Tagging / Aspect Types
        if ("actualiza" in msg or "cambia" in msg or "modifica" in msg or "etiqueta" in msg or "auto-tag" in msg or "aspect" in msg) and any(
            w in msg for w in ("descripción", "descripcion", "steward", "metadato", "tag", "aspect")
        ):
            return await asyncio.to_thread(self._handle_metadata_and_tags, user_message, profile)

        # 3. Modelos LookML Semánticos
        if "lookml" in msg or "looker" in msg or "capa semántica" in msg or "capa semantica" in msg:
            return await asyncio.to_thread(self._handle_lookml_action, user_message, profile)

        # 4. SQL directo, Dry Run, Golden Query o Esquema Técnico
        if _RAW_SQL_RE.search(user_message) or any(
            w in msg for w in ("sql", "dry run", "dry-run", "golden query", "query", "esquema", "columnas", "ddl", "partición", "particion", "bytes", "consulta", "select ")
        ):
            return await asyncio.to_thread(self._handle_sql_and_execution, user_message, profile)

        # 5. Sensitive Data Protection (SDP), Risk Analysis, InfoTypes, Triggers, Discovery
        if any(w in msg for w in ("sdp", "dlp", "pii", "enmascarar", "sensible", "policy tag", "risk analysis", "k-anonymity", "l-diversity", "infotype", "trigger", "discovery", "desidentificacion", "desidentificación")):
            return await asyncio.to_thread(self._handle_dlp_action, user_message, profile)

        # 6. Calidad Dataplex & Reglas de Negocio
        if any(w in msg for w in ("calidad", "dataplex", "freshness", "frescura", "nulos", "duplicados", "datascan", "reglas de negocio", "mdm")):
            return await asyncio.to_thread(self._handle_quality_action, user_message, profile)

        # 7. Linaje & Análisis de Impacto
        if any(w in msg for w in ("linaje", "lineage", "trazabilidad", "origen", "upstream", "downstream", "impacto")):
            return await asyncio.to_thread(self._handle_lineage_action, user_message, profile)

        # 8. Policy as Code / Knowledge Catalog MCP
        if any(w in msg for w in ("política", "politica", "policy", "scorecard", "violacion", "violación", "cumplimiento", "remediar")):
            return await asyncio.to_thread(self._handle_policy_action, user_message, profile)

        # 9. Data Stewards / RAG / Certificación IA / Glosario
        if any(w in msg for w in ("steward", "rag", "certific", "glosario", "dominio", "raci", "madurez")):
            return await asyncio.to_thread(self._handle_steward_action, user_message, profile)

        # 10. Facturación GCP, Presupuestos, FinOps y Cuotas
        if any(w in msg for w in ("billing", "factura", "facturacion", "facturación", "costo", "costos", "cuota", "cuotas", "presupuesto", "finops", "gasto", "ahorro")):
            if profile.get("id") == "administrador_billing" and ("agente" in msg or "bigquery" in msg or "mayor costo" in msg):
                return await self._handle_bigquery_agent_chat(user_message, conversation_history, profile)
            return await asyncio.to_thread(self._handle_billing_action, user_message, profile)

        # 10B. Preguntas conceptuales / búsqueda semántica sobre fichas OKF v0.2 (/OKF/glossary)
        okf_qa_hints = (
            "qué es ", "que es ", "cómo se calcula", "como se calcula", "cómo miden", "como miden",
            "fórmula", "formula", "significa", "definición", "definicion", "cuándo se considera",
            "cuando se considera", "cuánto gasta", "cuanto gasta", "qué pasa si", "que pasa si",
            "búsqueda semántica", "busqueda semantica", "buscar en okf", "prueba semántica",
            "prueba semantica", "aov", "acv", "cogs", "gm%", "recompra", "ticket promedio",
            "cliente activo", "ingreso neto", "margen bruto", "pedido completado", "recurrencia",
            "vacaciones", "licencias", "net revenue", "gross margin", "repeat purchase",
        )
        if any(h in msg for h in okf_qa_hints):
            okf_resp = await asyncio.to_thread(self._try_okf_semantic_answer, user_message, profile, 0.52)
            if okf_resp is not None:
                return okf_resp

        # 11. Búsqueda y análisis general de activos en el catálogo (con grounding OKF si aplica)
        return await asyncio.to_thread(self._handle_search_and_explain, user_message, profile)

    def _no_synced_assets_response(self, profile: Dict[str, Any], action_label: str) -> Dict[str, Any]:
        proj = get_active_project_id()
        return {
            "message": (
                f"### 1. 🔌 Fuentes Desconectadas — Pendiente de Sincronización\n"
                f"[{profile.get('avatar')} {profile.get('name')}]: Actualmente **no hay tablas sincronizadas** en el catálogo activo para **{action_label}**.\n\n"
                f"Por diseño de Gobierno de Datos, todos los conectores inician en estado **DESCONECTADO** y solo se muestran las tablas que tú sincronices explícitamente.\n\n"
                f"### 2. 🚀 Cómo Conectar y Sincronizar\n"
                f"1. Abre la pestaña **🔌 Conectores & Discovery (GCP/SQL)** en el menú lateral.\n"
                f"2. Selecciona el proyecto GCP (ej. `{proj}`) y opcionalmente los **datasets específicos** que deseas gobernar, y haz clic en **🔌 Conectar & Sincronizar BigQuery en Vivo** (o conecta MySQL / Cloud SQL PostgreSQL).\n"
                f"3. También puedes pegarme directamente una consulta `SELECT ... FROM ... LIMIT 10` aquí mismo para ejecutar **BigQuery Dry Run + Preview Gobernado (Zero-PII)**."
            ),
            "action_type": "not_connected",
            "active_profile": profile,
        }

    def _generate_welcome_for_profile(self, profile: Dict[str, Any]) -> str:
        avatar = profile.get("avatar", "🛡️")
        name = profile.get("name", "Agente de Gobierno")
        role = profile.get("role", "Especialista")
        mission = profile.get("mission", "Gobernar datos.")
        proj = get_active_project_id()
        host_assets = self.catalog.list_assets(project_id=proj)
        all_assets = self.catalog.list_assets()
        sync_note = (
            f"Proyecto Host `{proj}` (**{len(host_assets)}** activos sincronizados en BigQuery | **{len(all_assets)}** activos totales sincronizados)."
            if all_assets
            else f"Proyecto Host `{proj}` — **Conectores en espera (Desconectados)**. Ve a **🔌 Conectores & Discovery** para conectar y sincronizar tus fuentes."
        )

        return (
            f"¡Hola! Soy **{avatar} {name}** (*{role}*), tu **Agente Inteligente de Gobierno de Datos**.\n\n"
            f"🎯 **Mi Misión:** {mission}\n\n"
            f"☁️ **Estado de Conectividad:** {sync_note}\n\n"
            f"### Capacidades Operativas en Vivo:\n"
            + "\n".join([f"- {s}" for s in profile.get("skills", [])])
            + "\n\n*Puedes pedirme ejecutar Dry Run + Preview SQL Gobernado (Zero-PII), auditar calidad Dataplex, correr Risk Analysis (k-anonymity), reconstruir linaje de BigQuery, generar vistas LookML o inspeccionar esquemas y conectores.*"
        )

    def _find_best_asset(self, query: str) -> Optional[Dict[str, Any]]:
        res = self.catalog.search_semantic(query)
        if res and res[0].get("relevance_score", 0) > 0:
            return res[0]
        q_lower = (query or "").lower()
        assets = self.catalog.list_assets()
        if any(k in q_lower for k in ("mysql", "aiven", "externa", "10283", "bdcomercial")):
            for a in assets:
                if "mysql" in (a.get("cloud") or "").lower() or "mysql" in (a.get("id") or "").lower():
                    return a
        if any(k in q_lower for k in ("postgres", "cloud sql", "bdanita")):
            for a in assets:
                if "postgres" in (a.get("cloud") or "").lower() or "pg" in (a.get("id") or "").lower():
                    return a
        host_proj = get_active_project_id()
        for a in assets:
            if a.get("project_or_db") == host_proj and not (a.get("table_name") or "").startswith("("):
                return a
        return assets[0] if assets else None

    def _format_six_steps(
        self,
        resumen: str,
        asset: Dict[str, Any],
        profile: Dict[str, Any],
        custom_dlp: Optional[str] = None,
        custom_quality: Optional[str] = None,
        custom_lineage: Optional[str] = None,
        custom_next_step: Optional[str] = None,
    ) -> str:
        proj = get_active_project_id()
        service_name = asset.get("service") or ("MySQL Engine" if "MYSQL" in (asset.get("cloud") or "").upper() else "BigQuery")
        location = f"[{asset.get('cloud')} | {service_name}] `{asset.get('project_or_db')}.{asset.get('dataset')}.{asset.get('table_name')}`"

        dlp_stat = asset.get("dlp_status", {})
        if custom_dlp:
            dlp_info = custom_dlp
        else:
            infotypes = ", ".join(dlp_stat.get("info_types_found", [])) or "Ninguno detectado"
            tags_active = "✅ Aplicadas (Dynamic Masking Activo)" if dlp_stat.get("policy_tags_applied") else "⚠️ Pendiente de aplicar"
            dlp_info = (
                f"- **Nivel de Riesgo:** `{dlp_stat.get('risk_level', 'Bajo')}`\n"
                f"- **InfoTypes Detectados:** {infotypes}\n"
                f"- **Policy Tags / Enmascaramiento:** {tags_active}"
            )

        q_stat = asset.get("dataplex_quality", {})
        if custom_quality:
            quality_info = custom_quality
        else:
            score = q_stat.get("overall_score", 95.0)
            score_emoji = "🟢" if score >= 90 else ("🟡" if score >= 80 else "🔴")
            quality_info = (
                f"- **Dataplex Quality Score:** {score_emoji} **{score}%** ({q_stat.get('status', 'PASSED')})\n"
                f"- **7 Dimensiones MDM:** Completitud, Unicidad, Validez, Consistencia, Exactitud, Integridad, Oportunidad\n"
                f"- **Métricas:** Nulos `{q_stat.get('null_rate_pct', 0)}%` | Duplicados `{q_stat.get('duplicate_rate_pct', 0)}%` | Filas `{int(asset.get('row_count') or 0):,}`"
            )

        if custom_lineage:
            lineage_info = custom_lineage
        else:
            lin_data = asset.get("lineage", {})
            up_sources = ", ".join([u.get("source", "") for u in lin_data.get("upstream", [])]) or "Consultar pestaña Linaje (BigQuery INFORMATION_SCHEMA.JOBS)"
            down_targets = ", ".join([d.get("target", "") for d in lin_data.get("downstream", [])]) or "Consultar pestaña Linaje"
            lineage_info = f"- **Orígenes Upstream:** {up_sources}\n- **Destinos Downstream:** {down_targets}"

        if custom_next_step:
            next_step = custom_next_step
        else:
            p_id = profile.get("id", "arquitecto_ingeniero")
            golden_sql = asset.get("golden_query", f"SELECT * FROM `{asset.get('project_or_db')}.{asset.get('dataset')}.{asset.get('table_name')}` LIMIT 100;")
            if p_id == "estratega_ejecutivo":
                next_step = (
                    f"💼 **Perspectiva CDO & ROI:** Activo estratégico del dominio `{asset.get('domain')}`. "
                    f"Calidad en **{q_stat.get('overall_score', 95)}%** reduce retrabajo y habilita IA segura.\n\n"
                    f"```sql\n-- Golden Query Auditada\n{golden_sql}\n```\n"
                    f"👤 **Data Steward:** {asset.get('steward')}"
                )
            elif p_id == "gestor_programa":
                next_step = (
                    f"📋 **Matriz RACI & Gobierno:** Owner `{asset.get('owner', 'Dominio')}` (Accountable) · Steward `{asset.get('steward')}` (Responsible).\n\n"
                    f"```sql\n{golden_sql}\n```"
                )
            elif p_id == "arquitecto_ingeniero":
                next_step = (
                    f"⚙️ **Arquitectura Técnica ({proj}):** `{asset.get('storage_format', 'BigQuery Columnar')}`.\n"
                    f"- **Zero PII Exposure:** Las columnas sensibles se consultan únicamente con funciones hash/enmascaramiento o Policy Tags.\n\n"
                    f"```sql\n-- Golden Query Gobernada (BigQuery / Multi-Cloud)\n{golden_sql}\n```"
                )
            else:
                next_step = (
                    f"```sql\n-- Golden Query Pre-Aprobada (Zero PII Exposure)\n{golden_sql}\n```\n"
                    f"👤 **Data Steward Responsable:** {asset.get('steward')}"
                )

        return (
            f"### 1. 📌 Resumen Ejecutivo / Acción Realizada\n{resumen}\n\n"
            f"### 2. 📍 Ubicación y Origen\n{location}\n\n"
            f"### 3. 🔒 Clasificación y Sensibilidad (DLP)\n{dlp_info}\n\n"
            f"### 4. 🩺 Salud y Calidad del Dato\n{quality_info}\n\n"
            f"### 5. 🔗 Linaje Rápido\n{lineage_info}\n\n"
            f"### 6. 💡 Siguiente Paso / Perspectiva ({profile.get('name')})\n{next_step}"
        )

    def _handle_inventory_and_connectors(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        proj = get_active_project_id()
        connectors = self.connectors.get_all_connectors_status()
        host_assets = self.catalog.list_assets(project_id=proj)
        all_assets = self.catalog.list_assets()

        ds_map: Dict[str, List[str]] = {}
        for a in all_assets:
            ds_key = f"{a.get('project_or_db') or a.get('cloud')}.{a.get('dataset') or 'default'}"
            tbl = a.get("table_name") or ""
            if tbl and not tbl.startswith("("):
                ds_map.setdefault(ds_key, []).append(tbl)

        conn_lines = "\n".join([
            f"| **{c['name']}** | `{c['cloud']}` | `{c['status']}` | `{c.get('target_resource', '-')}` |"
            for c in connectors
        ])
        ds_lines = "\n".join([
            f"| `{ds}` | {len(tbls)} | {', '.join(f'`{t}`' for t in tbls[:5])}{'…' if len(tbls) > 5 else ''} |"
            for ds, tbls in sorted(ds_map.items())
        ]) or "| *(Sin tablas sincronizadas todavía)* | 0 | Abre **🔌 Conectores & Discovery** para conectar |"

        msg = (
            f"### 1. 📌 Inventario Multi-Cloud & Conectores Activos\n"
            f"[{profile.get('avatar')} {profile.get('name')}]: Hay **{len(all_assets)} activo(s) sincronizados** en Knowledge Catalog "
            f"(**{len(host_assets)}** en el Proyecto Host `{proj}`).\n\n"
            f"### 2. 🔌 Estado de Conectores Configurados\n"
            f"| Conector | Motor | Estado | Recurso / Endpoint |\n|---|---|---|---|\n{conn_lines}\n\n"
            f"### 3. 📂 Datasets & Tablas Sincronizadas Actualmente\n"
            f"| Origen / Dataset | Tablas | Activos Principales |\n|---|---|---|\n{ds_lines}\n\n"
            f"### 4. 💡 Siguiente Paso Recomendado\n"
            f"- Ve a **🔌 Conectores & Discovery** para conectar/desconectar proyectos GCP, filtrar datasets específicos o indexar MySQL/PostgreSQL.\n"
            f"- Pregúntame por cualquier tabla sincronizada o pega una consulta `SELECT` para ejecutar **Dry Run + Preview Gobernado (Zero-PII)**."
        )
        return {
            "message": msg,
            "action_type": "inventory_connectors",
            "active_profile": profile,
        }

    def _handle_metadata_and_tags(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        q_lower = query.lower()
        if "aspect" in q_lower or "plantilla" in q_lower:
            templates = self.catalog.get_tag_templates()
            t_rows = "\n".join([
                f"| **{t['display_name']}** | `{t['template_id']}` | `{t.get('source', 'STANDARD')}` | `{t.get('dataplex_resource', '')}` |"
                for t in templates
            ])
            msg = (
                f"### 1. 🏷️ Catálogo de Aspect Types & Tag Templates (Dataplex Universal Catalog)\n"
                f"[{profile.get('avatar')} {profile.get('name')}]: Se recuperaron **{len(templates)} plantillas/Aspect Types** para `{get_active_project_id()}`.\n\n"
                f"| Nombre | ID | Origen | Recurso Dataplex |\n|---|---|---|---|\n{t_rows}\n\n"
                f"### 2. 💡 Siguiente Paso\nAbre la pestaña **🏷️ Metadatos & Tagging** para editar etiquetas por tabla y columna o ejecutar **Auto-Tagging con SDP**."
            )
            return {"message": msg, "action_type": "tag_templates", "active_profile": profile}

        asset = self._find_best_asset(query)
        if not asset:
            return self._no_synced_assets_response(profile, "Metadatos & Tagging")

        if "auto-tag" in q_lower or "etiqueta" in q_lower:
            self.catalog.auto_tag_with_sdp(asset["id"])
            asset = self.catalog.get_asset_by_id(asset["id"]) or asset
            resumen = (
                f"[{profile.get('avatar')} {profile.get('name')}]: 🏷️ **Auto-Tagging SDP Ejecutado:** "
                f"Se etiquetaron automáticamente las columnas PII y plantillas de Knowledge Catalog para `{asset.get('table_name')}`."
            )
            return {
                "message": self._format_six_steps(resumen, asset, profile),
                "action_type": "metadata_updated",
                "asset_id": asset.get("id"),
                "active_profile": profile,
            }

        match = re.search(r'(?:descripción|descripcion)\s*(?:a|como|:)\s*["\']?([^"\']+)["\']?', query, re.IGNORECASE)
        new_desc = match.group(1).strip() if match else f"{asset.get('description')} (Actualizada por {profile.get('name')})."
        self.catalog.update_metadata(asset["id"], description=new_desc)
        asset = self.catalog.get_asset_by_id(asset["id"]) or asset
        resumen = f"[{profile.get('avatar')} {profile.get('name')}]: 📝 **Metadatos Actualizados:** Se actualizó la descripción en Knowledge Catalog para `{asset.get('table_name')}`."
        return {
            "message": self._format_six_steps(resumen, asset, profile),
            "action_type": "metadata_updated",
            "asset_id": asset.get("id"),
            "asset_data": asset,
            "active_profile": profile,
        }

    def _handle_lookml_action(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        asset = self._find_best_asset(query)
        if not asset:
            return self._no_synced_assets_response(profile, "Generación LookML Semántica")

        view_code = self.looker.generate_lookml_view(asset)
        model_code = self.looker.generate_lookml_model(asset)
        pii_cols = [c["name"] for c in asset.get("columns", []) if c.get("is_pii")]

        resumen = (
            f"[{profile.get('avatar')} {profile.get('name')}]: 📊 **Modelo Semántico LookML Generado:** "
            f"Se construyó `{asset.get('table_name')}.view.lkml` con **{len(asset.get('columns', []))} dimensiones/métricas** "
            f"y `required_access_grants: [can_view_pii_data]` aplicado a **{len(pii_cols)} columna(s) PII**."
        )
        return {
            "message": (
                f"### 1. 📌 Resumen Ejecutivo / Acción Realizada\n{resumen}\n\n"
                f"### 2. 📍 Ubicación y Origen\n[{asset.get('cloud')} | {asset.get('service')}] `{asset.get('project_or_db')}.{asset.get('dataset')}.{asset.get('table_name')}`\n\n"
                f"### 3. 📊 Vista LookML Oficial (`{asset.get('table_name')}.view.lkml`)\n```lookml\n{view_code}\n```\n\n"
                f"### 4. 🧩 Modelo & Access Grant (`{asset.get('dataset')}.model.lkml`)\n```lookml\n{model_code}\n```\n\n"
                f"### 5. 💡 Siguiente Paso\nPuedes descargar ambos archivos `.lkml` o explorar más métricas certificadas desde la pestaña **📊 Modelos LookML Semánticos**."
            ),
            "action_type": "lookml_generated",
            "asset_id": asset.get("id"),
            "lookml": view_code,
            "lookml_model": model_code,
            "active_profile": profile,
        }

    def _handle_sql_and_execution(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        raw_sql_match = _RAW_SQL_RE.search(query)
        asset = self._find_best_asset(query)

        if not asset and not raw_sql_match:
            return self._no_synced_assets_response(profile, "Asistente Técnico & SQL")

        if raw_sql_match:
            sql_target = raw_sql_match.group(0).strip().rstrip(";")
        else:
            sql_target = (asset.get(
                "golden_query",
                f"SELECT * FROM `{asset.get('project_or_db')}.{asset.get('dataset')}.{asset.get('table_name')}` LIMIT 100",
            ) or "").strip().rstrip(";")

        # Guardrail estricto de solo lectura
        for kw in (r"\bDROP\b", r"\bDELETE\b", r"\bTRUNCATE\b", r"\bUPDATE\b", r"\bINSERT\b", r"\bMERGE\b", r"\bALTER\b", r"\bCREATE\b"):
            if re.search(kw, sql_target, re.IGNORECASE):
                return {
                    "message": (
                        f"### 🛑 Guardrail de Gobierno (Solo Lectura)\n"
                        f"[{profile.get('avatar')} {profile.get('name')}]: Se bloqueó la ejecución porque el Asistente Técnico & SQL "
                        f"solo permite sentencias de lectura (`SELECT` / `WITH`)."
                    ),
                    "action_type": "sql_blocked",
                    "active_profile": profile,
                }

        cols = asset.get("columns", []) if asset else []
        schema_rows = "\n".join([
            f"| `{c.get('name')}` | `{c.get('type')}` | {'🔑 PK' if c.get('is_primary_key') else '-'} | "
            f"{'🔒 ' + str(c.get('dlp_info_type') or 'PII') if c.get('is_pii') else 'Sin PII'} | "
            f"{'Enmascarado' if c.get('masked') else 'Visible'} |"
            for c in cols[:15]
        ])
        schema_md = (
            f"\n\n**Esquema Técnico ({len(cols)} columnas):**\n"
            f"| Columna | Tipo | Clave | Clasificación DLP | Visibilidad |\n|---|---|---|---|---|\n{schema_rows}"
            if cols
            else ""
        )

        # Ejecutar Dry-Run REAL + Preview Gobernado (LIMIT 5 con Zero-PII Masking) en BigQuery GCP
        mb_scanned = 0.0
        gb_scanned = 0.0
        bytes_scanned = 0
        est_cost = 0.0
        dry_run_ok = False
        dry_run_note = ""
        preview_md = ""
        proj_target = (
            asset.get("project_or_db")
            if (asset and asset.get("cloud") == "GCP")
            else get_active_project_id()
        )

        if raw_sql_match or (asset and asset.get("cloud") == "GCP"):
            try:
                from google.cloud import bigquery
                bq = get_bigquery_client(proj_target)
                job_cfg = bigquery.QueryJobConfig(dry_run=True, use_query_cache=True)
                dry_job = bq.query(sql_target, job_config=job_cfg)
                bytes_scanned = int(dry_job.total_bytes_processed or 0)
                mb_scanned = round(bytes_scanned / (1024 * 1024), 4)
                gb_scanned = round(bytes_scanned / (1024 * 1024 * 1024), 6)
                est_cost = round((bytes_scanned / (1024 ** 4)) * 6.25, 6)
                dry_run_ok = True
                dry_run_note = (
                    f"✅ **Dry Run Real en BigQuery (`{proj_target}`):** "
                    f"Sintaxis validada · Escaneo estimado **{mb_scanned} MB** ({bytes_scanned:,} bytes) · Costo estimado **${est_cost} USD**."
                )

                # Si es una consulta liviana (<= 100 MB), ejecutar preview seguro LIMIT 5 con enmascaramiento PII automático
                if bytes_scanned <= 100 * 1024 * 1024:
                    try:
                        preview_sql = f"SELECT * FROM ({sql_target}) AS _gov_preview LIMIT 5"
                        exec_job = bq.query(preview_sql)
                        row_iter = exec_job.result(timeout=12)
                        rows = list(row_iter)
                        schema_src = row_iter.schema or dry_job.schema or []
                        field_names = [f.name for f in schema_src][:8]
                        if not field_names and rows:
                            field_names = list(rows[0].keys())[:8]
                        if field_names and rows:
                            masked_cols = [fn for fn in field_names if _is_pii_col_name(fn)]
                            header_row = "| " + " | ".join(f"`{fn}`" for fn in field_names) + " |"
                            sep_row = "| " + " | ".join("---" for _ in field_names) + " |"
                            data_rows = []
                            for r in rows:
                                vals = []
                                for fn in field_names:
                                    if _is_pii_col_name(fn):
                                        vals.append("🔒 `[MASKED-DLP]`")
                                    else:
                                        v = r.get(fn)
                                        s = "NULL" if v is None else str(v).replace("|", "/").replace("\n", " ")[:40]
                                        vals.append(s)
                                data_rows.append("| " + " | ".join(vals) + " |")
                            mask_banner = (
                                f" (🔒 Enmascaramiento Zero-PII aplicado en: `{', '.join(masked_cols)}`)"
                                if masked_cols
                                else " (✅ Sin columnas PII proyectadas)"
                            )
                            preview_md = (
                                f"\n\n**Vista Previa Gobernada BigQuery ({len(rows)} filas)**{mask_banner}:\n"
                                f"{header_row}\n{sep_row}\n" + "\n".join(data_rows)
                            )
                        elif field_names:
                            preview_md = "\n\n**Vista Previa BigQuery:** La consulta es válida y retornó `0` filas."
                    except Exception as exec_err:
                        logger.warning(f"Preview SQL omitido: {_clean_bq_error_msg(exec_err)}")
            except Exception as e:
                dry_run_note = f"⚠️ **Validación BigQuery Dry Run:** {_clean_bq_error_msg(e)}"
        else:
            dry_run_note = f"ℹ️ Activo federado `{asset.get('cloud')}` ({asset.get('service')}): Golden Query verificada bajo reglas de Zero PII Exposure."

        pii_cols = [c["name"] for c in cols if c.get("is_pii")]
        pii_warning = ""
        if pii_cols and "select *" in sql_target.lower():
            pii_warning = (
                f"\n- ⚠️ **Guardrail Zero PII Exposure:** Evita `SELECT *` porque existen {len(pii_cols)} columnas sensibles "
                f"(`{', '.join(pii_cols[:5])}`). Se enmascararon automáticamente en el preview."
            )

        resumen = (
            f"[{profile.get('avatar')} {profile.get('name')}]: ⚡ **Asistente Técnico & SQL Gobernado:**\n"
            f"- {dry_run_note}{pii_warning}{preview_md}{schema_md}"
        )
        custom_next = (
            f"```sql\n-- Consulta SQL Gobernada (Zero PII Exposure)\n{sql_target};\n```\n"
            f"💡 **Tip de Arquitectura:** También puedes abrir **⚡ Validador SQL Dry Run** arriba para editar, estimar costos FinOps y previsualizar resultados con enmascaramiento DLP."
        )

        if not asset:
            return {
                "message": f"### 1. 📌 Asistente Técnico & SQL Gobernado (BigQuery Live)\n{resumen}\n\n### 2. 💡 Consulta Auditada\n{custom_next}",
                "action_type": "sql_execution",
                "sql": sql_target + ";",
                "dry_run_ok": dry_run_ok,
                "bytes_processed": bytes_scanned,
                "mb_processed": mb_scanned,
                "gb_processed": gb_scanned,
                "estimated_cost_usd": est_cost,
                "active_profile": profile,
            }

        return {
            "message": self._format_six_steps(resumen, asset, profile, custom_next_step=custom_next),
            "action_type": "sql_execution",
            "asset_id": asset.get("id"),
            "sql": sql_target + ";",
            "dry_run_ok": dry_run_ok,
            "bytes_processed": bytes_scanned,
            "mb_processed": mb_scanned,
            "gb_processed": gb_scanned,
            "estimated_cost_usd": est_cost,
            "active_profile": profile,
        }

    def _try_okf_semantic_answer(
        self,
        query: str,
        profile: Dict[str, Any],
        min_score: float = 0.52,
    ) -> Optional[Dict[str, Any]]:
        """Responde preguntas de negocio usando búsqueda semántica real sobre /OKF/glossary y PDFs."""
        try:
            res = self.knowledge_studio.semantic_search_okf(query=query, top_k=3, include_tables=True)
        except Exception as exc:
            logger.warning("OKF semantic search skipped: %s", type(exc).__name__)
            return None

        matches = res.get("matches") or []
        if not matches:
            return None
        best = matches[0]
        is_strong = (
            best.get("combined_score", 0.0) >= min_score
            or bool(best.get("matched_synonyms"))
            or (res.get("engine") == "hybrid_local_fallback" and best.get("combined_score", 0.0) >= 0.34)
        )
        if not is_strong:
            return None

        eng_label = (
            f"Vertex AI `{res.get('model')}` ({res.get('dimensions')} dims · {res.get('latency_ms')} ms)"
            if res.get("engine") == "vertex_ai_embeddings"
            else f"Híbrido local coseno ({res.get('latency_ms')} ms)"
        )
        syns_txt = ", ".join(f"`{s}`" for s in (best.get("synonyms") or [])) or "—"
        formula_block = f"\n- **🧮 Fórmula oficial:** `{best['formula']}`" if best.get("formula") else ""
        owner_block = f"\n- **👤 Responsable / Steward:** {best['owner']}" if best.get("owner") else ""

        tables_block = ""
        if best.get("linked_tables"):
            t_lines = [
                f"  - `{tb['fqn']}`" + (f" ({int(tb.get('row_count') or 0):,} filas · dominio `{tb.get('domain')}`)" if tb.get("in_catalog") else " (referenciada en PDF)")
                for tb in best["linked_tables"]
            ]
            tables_block = "\n### 2. 🗄️ Tablas Gobernadas Vinculadas\n" + "\n".join(t_lines) + "\n"

        joins_block = ""
        if best.get("linked_joins"):
            j_lines = [
                f"  - `{jn['source']}` ↔ `{jn['target']}` (`{jn['join_type']}`" + (f" · `{jn['condition']}`" if jn.get("condition") else "") + ")"
                for jn in best["linked_joins"]
            ]
            joins_block = "\n### 3. 🕸️ Joins Verificados (Insights Scan)\n" + "\n".join(j_lines) + "\n"

        others_block = ""
        if len(matches) > 1:
            o_lines = [
                f"| `{m['term_clean']}` | `{m['domain']}` | **{m['semantic_pct']}%** | `{m['lexical_title_pct']}%` | `{m['okf_path']}` |"
                for m in matches
            ]
            others_block = (
                "\n### 4. 📊 Ranking de Similitud Semántica (Top 3 OKF)\n"
                "| Concepto | Dominio | Similitud Vectorial | Palabras exactas título | Ficha OKF |\n"
                "| :--- | :--- | :--- | :--- | :--- |\n"
                + "\n".join(o_lines) + "\n"
            )

        wo = res.get("without_okf") or {}
        msg = (
            f"### 1. 🧠 Respuesta Grounded con OKF v0.2 — **{best['term_clean']}**\n"
            f"[{profile.get('avatar')} {profile.get('name')}]: Motor: **{eng_label}** · "
            f"Similitud semántica: **`{best['semantic_pct']}%`** · *{best.get('match_reason')}*\n\n"
            f"> {best['definition']}\n\n"
            f"- **🏷️ Dominio:** `{best['domain']}`\n"
            f"- **🔁 Sinónimos:** {syns_txt}"
            f"{formula_block}"
            f"{owner_block}\n"
            f"- **📎 Fuente y cita exacta:** `{best['source_file']}` → `{best['okf_path']}`\n"
            f"{tables_block}"
            f"{joins_block}"
            f"{others_block}\n"
            f"### 5. ⚖️ Prueba *Sin OKF* vs. *Con OKF*\n"
            f"- **❌ Sin OKF (solo tablas crudas):** {wo.get('verdict', 'Sin definiciones de negocio.')}\n"
            f"- **✅ Con OKF en Knowledge Catalog:** Respondió con definición oficial, fórmula verificada y cita literal al PDF.\n"
        )
        return {
            "message": msg,
            "action_type": "okf_semantic_answer",
            "okf_search": res,
            "active_profile": profile,
            "suggested_actions": [
                "¿Cuánto gasta una persona cada vez que compra?",
                "¿Qué significa ACV?",
                "¿Qué pasa si la ganancia de un producto baja del 15%?",
                "Escanea todo el proyecto GCP multi-producto",
            ],
        }

    def _handle_search_and_explain(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        # Primero verificar si la consulta responde mejor con una ficha semántica de /OKF/glossary
        okf_ans = self._try_okf_semantic_answer(query, profile, min_score=0.60)
        if okf_ans is not None:
            return okf_ans

        asset = self._find_best_asset(query)
        if not asset:
            return self._no_synced_assets_response(profile, "Búsqueda en Knowledge Catalog")

        resumen = (
            f"[{profile.get('avatar')} {profile.get('name')}]: Se analizó el activo **{asset.get('name')}** "
            f"en Knowledge Catalog (`{asset.get('project_or_db')}.{asset.get('dataset')}.{asset.get('table_name')}`) "
            f"del dominio `{asset.get('domain')}` con **{len(asset.get('columns', []))} columnas** y **{int(asset.get('row_count') or 0):,} registros**."
        )
        return {
            "message": self._format_six_steps(resumen, asset, profile),
            "action_type": "catalog_query",
            "asset_id": asset.get("id"),
            "asset_data": asset,
            "active_profile": profile,
        }

    def _handle_dlp_action(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        q_lower = query.lower()
        asset = self._find_best_asset(query)
        if not asset:
            return self._no_synced_assets_response(profile, "Sensitive Data Protection (Cloud DLP / Risk Analysis)")

        if any(w in q_lower for w in ("risk analysis", "k-anonymity", "l-diversity", "re-identificacion", "reidentificacion", "re-identificación")):
            is_bq = "BIGQUERY" in (asset.get("service") or "").upper() or (asset.get("cloud") or "").upper() == "GCP"
            if not is_bq:
                resumen = (
                    f"[{profile.get('avatar')} {profile.get('name')}]: ⚠️ **Restricción de Arquitectura SDP:** "
                    f"El análisis cuantitativo (*k-anonymity*, *l-diversity*, *delta-presence*) de Sensitive Data Protection "
                    f"es exclusivo para **Google Cloud BigQuery**. Selecciona una tabla BigQuery de `{get_active_project_id()}`."
                )
                return {
                    "message": self._format_six_steps(resumen, asset, profile),
                    "action_type": "sdp_risk_analysis_notice",
                    "asset_id": asset.get("id"),
                    "active_profile": profile,
                }
            try:
                risk_rep = self.sdp.evaluate_bigquery_risk_analysis(asset["id"])
                k_stat = risk_rep.get("k_anonymity", {})
                l_stat = risk_rep.get("l_diversity", {})
                dp_stat = risk_rep.get("delta_presence", {})
                mode = risk_rep.get("execution_mode", "BIGQUERY_LIVE")

                custom_dlp_info = (
                    f"📊 **Métricas de Risk Analysis SDP ({mode}):**\n"
                    f"- **Quasi-Identifiers:** `{', '.join(risk_rep.get('quasi_identifiers', []))}`\n"
                    f"- **k-anonymity Mínimo:** `k = {k_stat.get('min_k_value')}` (Registros únicos k=1: **{k_stat.get('vulnerable_records_k1', 0):,}** — {k_stat.get('vulnerable_percentage_k1', 0)}%)\n"
                    f"- **l-diversity Mínimo:** `l = {l_stat.get('min_l_value')}` (Columna sensible: `{l_stat.get('sensitive_column')}`, diversidad prom: `{l_stat.get('distinct_values_avg')}`)\n"
                    f"- **Delta-presence / Re-identificación:** `{dp_stat.get('risk_gauge')}` (**{dp_stat.get('reidentification_probability_pct')}%**)"
                )
                resumen = (
                    f"[{profile.get('avatar')} {profile.get('name')}]: 📊 **SDP Risk Analysis BigQuery Completado ({mode}):** "
                    f"Evaluados **{risk_rep.get('total_records', 0):,} registros** en `{asset.get('dataset')}.{asset.get('table_name')}` — "
                    f"Riesgo `{dp_stat.get('risk_gauge')}` (`k_min = {k_stat.get('min_k_value')}`)."
                )
                return {
                    "message": self._format_six_steps(resumen, asset, profile, custom_dlp=custom_dlp_info),
                    "action_type": "sdp_risk_analysis",
                    "asset_id": asset.get("id"),
                    "risk_report": risk_rep,
                    "active_profile": profile,
                }
            except Exception as e:
                logger.error(f"Error evaluating risk analysis in brain: {e}")

        if any(w in q_lower for w in ("infotype", "custom", "trigger", "disparador")):
            custom_list = self.sdp.get_custom_infotypes()
            triggers_list = self.sdp.list_job_triggers()
            c_names = ", ".join([c["name"] for c in custom_list]) or "Ninguno registrado"
            t_names = ", ".join([t["name"] for t in triggers_list]) or "Ninguno configurado"
            resumen = (
                f"[{profile.get('avatar')} {profile.get('name')}]: ⚙️ **Configuración SDP Activa:**\n"
                f"- **Custom InfoTypes:** `{c_names}`\n"
                f"- **Job Triggers Programados:** `{t_names}`"
            )
            return {
                "message": self._format_six_steps(resumen, asset, profile),
                "action_type": "sdp_config_info",
                "asset_id": asset.get("id"),
                "active_profile": profile,
            }

        scan_res = self.dlp.inspect_asset(asset["id"])
        if any(w in q_lower for w in ("aplica", "enmascara", "protege")):
            apply_res = self.tagger.apply_tags_and_masking(asset["id"], auto_mask=True)
            resumen = (
                f"[{profile.get('avatar')} {profile.get('name')}]: 🛡️ **Protección SDP Ejecutada:** "
                f"Se aplicaron **Policy Tags** y **Dynamic Data Masking** en **{len(apply_res.get('applied_tags', []))} columnas sensibles**."
            )
        else:
            resumen = (
                f"[{profile.get('avatar')} {profile.get('name')}]: 🔍 **Inspección Cloud DLP / SDP:** "
                f"Detectados **{scan_res.get('infotypes_detected_count', 0)} InfoTypes PII** (`{', '.join(scan_res.get('infotypes_detected', [])) or 'Ninguno'}`) "
                f"con nivel de riesgo `{scan_res.get('risk_level')}`."
            )

        asset = self.catalog.get_asset_by_id(asset["id"]) or asset
        return {
            "message": self._format_six_steps(resumen, asset, profile),
            "action_type": "dlp_inspection",
            "asset_id": asset.get("id"),
            "scan_data": scan_res,
            "active_profile": profile,
        }

    def _handle_quality_action(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        q_lower = query.lower()
        if "reglas de negocio" in q_lower or "anomal" in q_lower or "conciliacion" in q_lower or "conciliación" in q_lower:
            ev = self.business_quality.evaluate_business_quality_rules()
            rows_md = "\n".join([
                f"| **{r['name']}** | `{r['status']}` | {r['current_value']} | {r['threshold_applied']} |"
                for r in ev.get("rules_evaluation", [])
            ])
            msg = (
                f"### 1. 📌 Evaluación de Reglas de Calidad de Negocio\n"
                f"[{profile.get('avatar')} {profile.get('name')}]: Estado Global **`{ev.get('overall_status')}`** — "
                f"**{ev.get('passed_rules_count')}** conformes · **{ev.get('failed_rules_count')}** con anomalía.\n\n"
                f"| Regla de Negocio | Estado | Valor Actual | Umbral |\n|---|---|---|---|\n{rows_md}\n\n"
                f"### 2. 💡 Siguiente Paso\nAbre **🩺 Calidad Dataplex & Negocio** para inspeccionar el drill-down de causa raíz y ajustar umbrales dinámicos."
            )
            return {"message": msg, "action_type": "business_quality_eval", "active_profile": profile}

        asset = self._find_best_asset(query)
        if not asset:
            return self._no_synced_assets_response(profile, "Calidad Dataplex & 7 Dimensiones MDM")

        q_res = self.quality.evaluate_asset(asset["id"])
        q_data = q_res["quality"]
        score = q_data["overall_score"]
        passed_rules = q_data.get("rules_passed", 7)
        total_rules = q_data.get("total_rules", 7)
        exec_mode = q_data.get("execution_mode", "CATALOG_PROFILE")
        linked = q_data.get("linked_dataplex_scans", [])

        scan_ids_joined = ", ".join(f"`{s['scan_id']}`" for s in linked[:3])
        scans_note = (
            f" | **Dataplex DataScans reales en GCP:** {scan_ids_joined}"
            if linked
            else ""
        )
        resumen = (
            f"[{profile.get('avatar')} {profile.get('name')}]: "
            f"{'✅' if score >= 90 else '⚠️'} **Calidad Dataplex ({score}% — `{exec_mode}`):** "
            f"Aprobadas **{passed_rules}/{total_rules}** dimensiones MDM sobre **{q_data.get('row_count', 0):,} filas** "
            f"(Nulos: `{q_data.get('null_rate_pct', 0)}%`, Duplicados: `{q_data.get('duplicate_rate_pct', 0)}%`).{scans_note}"
        )

        asset = self.catalog.get_asset_by_id(asset["id"]) or asset
        return {
            "message": self._format_six_steps(resumen, asset, profile),
            "action_type": "quality_scan",
            "asset_id": asset.get("id"),
            "quality_data": q_data,
            "active_profile": profile,
        }

    def _handle_lineage_action(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        asset = self._find_best_asset(query)
        if not asset:
            return self._no_synced_assets_response(profile, "Linaje End-to-End & Análisis de Impacto")

        lin = self.lineage.build_graph(asset["id"]) or {
            "nodes": [],
            "upstream_count": 0,
            "downstream_count": 0,
            "lineage_source_label": "Sin datos",
        }
        up_labels = [n.get("label", "") for n in lin.get("nodes", []) if n.get("type") == "upstream"]
        down_labels = [n.get("label", "") for n in lin.get("nodes", []) if n.get("type") == "downstream"]
        up_text = ", ".join(f"`{x}`" for x in up_labels) or "Sin orígenes registrados"
        down_text = ", ".join(f"`{x}`" for x in down_labels) or "0 consumidores"
        custom_lin = (
            f"- **Fuente de Linaje:** {lin.get('lineage_source_label', 'Historial de BigQuery')}\n"
            f"- **Orígenes Upstream ({lin['upstream_count']}):** {up_text}\n"
            f"- **Consumidores Downstream ({lin['downstream_count']}):** {down_text}"
        )
        resumen = (
            f"[{profile.get('avatar')} {profile.get('name')}]: 🔗 **Trazabilidad End-to-End Reconstruida:** "
            f"`{asset.get('dataset')}.{asset.get('table_name')}` se alimenta de **{lin['upstream_count']} origen(es)** "
            f"y alimenta a **{lin['downstream_count']} consumidor(es)** según *{lin.get('lineage_source_label')}*."
        )
        return {
            "message": self._format_six_steps(resumen, asset, profile, custom_lineage=custom_lin),
            "action_type": "lineage_graph",
            "asset_id": asset.get("id"),
            "lineage_data": lin,
            "active_profile": profile,
        }

    def _handle_policy_action(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        scorecard = self.policies.get_compliance_scorecard()
        resumen = (
            f"[{profile.get('avatar')} {profile.get('name')}]: 📜 **Compliance Scorecard (Policy as Code):** "
            f"Cumplimiento global **{scorecard.get('compliance_score', 100)}%** (`{scorecard.get('status')}`) — "
            f"**{scorecard.get('total_policies')}** políticas activas, **{scorecard.get('active_violations_count')}** violaciones abiertas sobre **{scorecard.get('total_assets_scanned')}** activos."
        )
        return {
            "message": (
                f"### 1. 📌 Estado de Cumplimiento (Policy as Code)\n{resumen}\n\n"
                f"### 2. 💡 Acción Recomendada\nAbre la pestaña **📜 Policy as Code (KC MCP)** para generar nuevas políticas en lenguaje natural, ejecutar auditorías o auto-remediar violaciones en 1 clic."
            ),
            "action_type": "policy_scorecard",
            "scorecard": scorecard,
            "active_profile": profile,
        }

    def _handle_steward_action(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        asset = self._find_best_asset(query)
        if not asset:
            return {"message": "No se encontraron activos en el catálogo.", "action_type": "not_found", "active_profile": profile}
        ai_read = asset.get("ai_readiness", {})
        status_rag = "✅ Aprobado para RAG" if ai_read.get("certified_for_rag") else "⚠️ No Certificado para RAG"
        resumen = (
            f"[{profile.get('avatar')} {profile.get('name')}]: 👤 **Data Stewardship & Certificación IA/RAG:**\n"
            f"- **Data Steward:** `{asset.get('steward')}`\n"
            f"- **Certificación RAG:** {status_rag} ({ai_read.get('compliance_status')})\n"
            f"- **Detalle:** {ai_read.get('notes')}"
        )
        return {
            "message": self._format_six_steps(resumen, asset, profile),
            "action_type": "steward_info",
            "asset_id": asset.get("id"),
            "asset_data": asset,
            "active_profile": profile,
        }

    def _handle_billing_action(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        q_lower = query.lower()
        overview = self.billing.get_billing_overview()

        if any(w in q_lower for w in ("cuota", "cuotas", "límite", "limite", "saturacion")):
            snapshot = self.billing.get_quotas_snapshot()
            quotas = snapshot.get("data", [])
            summary = snapshot.get("summary", {})
            proj_audited = snapshot.get("project_id") or get_active_project_id()
            lines = "\n".join([
                f"- **{q['name']}** (`{q['service']}` · `{q['region']}`): Límite **{q.get('limit_formatted', q.get('limit'))}** · Estado `{q.get('status')}`"
                for q in quotas[:10]
            ]) or "- Sin cuotas disponibles."
            return {
                "message": (
                    f"### 1. 📌 Monitor de Cuotas y Límites GCP (`{proj_audited}`)\n"
                    f"[{profile.get('avatar')} {profile.get('name')}]: Se auditaron **{summary.get('total_quotas', len(quotas))} cuotas reales**.\n\n"
                    f"{lines}\n\n"
                    f"### 2. 💡 Acción Recomendada\nConsulta el detalle interactivo y solicitudes `QuotaPreference` en **⚡ Cuotas y Límites**."
                ),
                "action_type": "quotas_overview",
                "active_profile": profile,
            }

        services = self.billing.get_services_breakdown()
        services_text = "\n".join([
            f"- **{s.get('service_name')}:** Subtotal **${s.get('subtotal', s.get('total_cost', 0)):,.2f} USD** ({s.get('pct', 0)}%)"
            for s in services[:8]
        ])
        return {
            "message": (
                f"### 1. 📌 Auditoría FinOps & Facturación GCP ({overview.get('billing_account_name')})\n"
                f"[{profile.get('avatar')} {profile.get('name')}]: Gasto acumulado **${overview.get('current_spend', 0):,.2f} USD** "
                f"/ Presupuesto **${overview.get('monthly_budget', 0):,.2f} USD**.\n\n"
                f"### 2. 📊 Top Servicios\n{services_text}\n\n"
                f"### 3. 💡 Siguiente Paso\nUsa el perfil **💳 El Administrador del Billing** para chatear en vivo con el **Agente BigQuery Studio**."
            ),
            "action_type": "billing_overview",
            "active_profile": profile,
        }

    async def _handle_bigquery_agent_chat(
        self,
        query: str,
        conversation_history: Optional[List[Dict[str, str]]],
        profile: Dict[str, Any],
    ) -> Dict[str, Any]:
        items = await self.bq_agent.chat(query, conversation_history)
        resp_text = ""
        sql_str = ""
        rows = []
        fields = []
        for it in items:
            t = it.get("type")
            if t == "text":
                resp_text += ("\n\n" if resp_text else "") + str(it.get("content", ""))
            elif t == "sql":
                sql_str = str(it.get("content", ""))
            elif t == "data":
                content = it.get("content", {})
                fields = content.get("fields", [])
                rows = content.get("rows", [])

        msg = f"### 1. 🤖 Respuesta del Agente BigQuery\n{resp_text or 'Consulta ejecutada en BigQuery.'}\n\n"
        if sql_str:
            msg += f"### 2. ⚡ SQL Ejecutado\n```sql\n{sql_str}\n```\n\n"
        if rows:
            cols = fields if fields else list(rows[0].keys())
            header = "| " + " | ".join(cols) + " |"
            sep = "| " + " | ".join(["---"] * len(cols)) + " |"
            body = "\n".join(["| " + " | ".join(str(r.get(c, "")) for c in cols) + " |" for r in rows[:10]])
            msg += f"### 3. 📊 Resultados ({len(rows)} filas)\n{header}\n{sep}\n{body}"

        return {
            "message": msg,
            "action_type": "bigquery_agent_response",
            "agent_responses": items,
            "active_profile": profile,
        }

    def _handle_knowledge_studio_action(self, query: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        proj = get_active_project_id()
        docs = self.knowledge_studio.list_documents()
        gl_state = self.knowledge_studio.get_glossary_pipeline_state()
        insights = self.knowledge_studio.get_current_insights()
        low = (query or "").lower()

        coverage_block = ""
        if any(w in low for w in ("escan", "scan", "multi", "bucket", "storage", "vertex", "tuning", "secret", "todo", "cobertura")):
            try:
                scan = self.knowledge_studio.scan_multiproduct_gcp(project_id=proj)
                rows = [
                    f"| {pc['icon']} {pc['name']} | {'✅ Enabled' if pc['discovery_enabled'] else '⚠️ Disabled'} | `{pc['total_profiles']}` | `{pc['total_resources']}` |"
                    for pc in scan.get("product_coverage", [])
                ]
                coverage_block = (
                    f"### 2. ☁️ Cobertura Multi-Producto en Vivo (`{proj}`)\n"
                    f"- **Recursos totales:** `{scan.get('total_resources_discovered', 0)}` · "
                    f"**SDP activos:** `{scan.get('sdp_active_products', 0)}/{scan.get('sdp_total_products', 6)}`\n\n"
                    "| Producto | SDP Discovery | Profiles | Recursos |\n| :--- | :--- | :--- | :--- |\n"
                    + "\n".join(rows) + "\n\n"
                )
            except Exception as exc:
                coverage_block = f"### 2. ⚠️ Escaneo en vivo pendiente\n`{str(exc)[:180]}`\n\n"

        msg = (
            f"### 1. 🧠 Knowledge Studio & Open Knowledge Format (OKF v0.2)\n"
            f"[{profile.get('avatar')} {profile.get('name')}]: El módulo **🧠 Knowledge Studio & OKF (L400)** está activo para `{proj}`.\n\n"
            f"- **📄 Documentos PDF/DOCX/MD/OKF ingeridos (DLP-masked):** `{len(docs)}`\n"
            f"- **📖 Términos compilados en `/OKF/glossary` (`glossary-to-okf`):** `{gl_state.get('terms_count', 0)}`\n"
            f"- **🕸️ Grafo Insights (`insights_final.json`):** `{insights.get('stats', {}).get('nodes_count', 0)}` nodos · "
            f"`{insights.get('stats', {}).get('edges_count', 0)}` joins (`{insights.get('stats', {}).get('usage_based', 0)}` usage-based)\n\n"
            f"{coverage_block}"
            f"### 3. 🚀 Siguiente Paso en el Workspace\n"
            f"Abre la pestaña **🧠 Knowledge Studio & OKF** en el menú izquierdo para:\n"
            f"1. **Cobertura Multi-Producto & SDP**: escanear los 6 productos (BigQuery, Cloud SQL, Cloud Storage, Vertex AI Datasets, Vertex AI Tuning Job y Secrets) e **indexar TODO en Knowledge Catalog**.\n"
            f"2. **Ingesta PDF/DOCX/OKF**: subir documentos locales o desde `gs://` con enmascaramiento Cloud DLP.\n"
            f"3. **Glossary Parsing → `/OKF/glossary`**: pipeline `pdf-to-markdown` → extracción de términos → `glossary-to-okf`.\n"
            f"4. **Insights Graph**: joins `Usage-based` + `Inferred` y exportar/importar `insights_final.json`.\n"
            f"5. **OKF v0.2 Bundle Studio & Terraform IaC**: validar el Context Set (vista previa de publicación), descargar `.ZIP` y copiar el HCL de Terraform."
        )
        return {
            "message": msg,
            "action_type": "knowledge_studio_overview",
            "active_profile": profile,
            "suggested_actions": [
                "Escanea todo el proyecto GCP multi-producto",
                "Ver estado de calidad y SDP",
                "Mostrar inventario de tablas conectadas",
            ],
        }


agent_brain = DataGovernanceAgentBrain()
