"""FastAPI Backend and Web Server for Agentic Data Governance Platform."""

import asyncio
import logging
import os
from pathlib import Path
from typing import Any, Dict, List, Optional
import yaml

import dotenv
dotenv.load_dotenv()

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import uvicorn

# Importaciones directas desde la estructura modular
from modulos.modulo1_catalogo_activo import catalog_manager
from modulos.modulo2_dlp_seguridad_pii import dlp_scanner, policy_tagger, sdp_manager
from modulos.modulo3_calidad_dataplex import quality_engine
from modulos.modulo4_linaje_trazabilidad import lineage_graph_builder
from modulos.modulo5_seguridad_cumplimiento import privacy_guard
from modulos.modulo6_data_stewards_ia import stewards_manager
from modulos.modulo7_policy_as_code_mcp import policy_engine
from modulos.modulo8_looker_semantic_governance import looker_governance_manager
from modulos.modulo3_calidad_dataplex.business_quality_rules import business_quality_engine
from modulos.conectores_multicloud import connector_factory, gcp_connector
from modulos.conectores_multicloud.external_db_connector import external_db_connector
from modulos.perfiles_gobierno import firestore_profile_service
from modulos.modulo9_billing_control_cuotas import billing_manager, bigquery_agent_service
from modulos.modulo10_knowledge_studio import knowledge_studio_manager
from core_agent import agent_brain

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("governance_api")

app = FastAPI(
    title="Agentic Data Governance Hub API",
    description="Backend Modular para el Agente Inteligente de Gobierno de Datos Multi-Cloud con 5 Perfiles de Gobierno y Gestión FinOps",
    version="3.6.0",
)

_extra_origins = [
    o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()
]
_allowed_origins = [
    "http://localhost:8085",
    "http://127.0.0.1:8085",
    "http://localhost:8001",
    "http://127.0.0.1:8001",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    *_extra_origins,
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_origin_regex=r"^https://[a-zA-Z0-9-]+\.(run\.app|cloudfunctions\.net|web\.app|firebaseapp\.com)$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

@app.middleware("http")
async def add_no_cache_header(request, call_next):
    # Capturar identidad de Google IAP (Identity-Aware Proxy) si está presente
    iap_email = request.headers.get("X-Goog-Authenticated-User-Email", "")
    if iap_email:
        clean_email = iap_email.replace("accounts.google.com:", "").strip().lower()
        if clean_email:
            try:
                from modulos.autenticacion_firestore import firestore_auth_manager
                user_info = {
                    "email": clean_email,
                    "name": clean_email.split("@")[0].replace(".", " ").title(),
                    "domain": clean_email.split("@")[-1]
                }
                user_doc = firestore_auth_manager.register_or_update_user(user_info, "Lead Data Architect")
                request.state.user = user_doc
            except Exception as e:
                logger.warning(f"Error procesando usuario IAP '{clean_email}': {e}")

    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if request.url.path.endswith(".js") or request.url.path.endswith(".css") or request.url.path in ("/", "/pitch", "/sustentacion", "/slides", "/techwise", "/presentacion", "/prestacion"):
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    if request.url.path in ("/pitch", "/sustentacion", "/slides", "/techwise", "/presentacion", "/prestacion"):
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "img-src 'self' data:; "
            "object-src 'none'; "
            "base-uri 'self'; "
            "frame-ancestors 'self';"
        )
    return response

FRONTEND_DIR = Path(__file__).parent.parent / "frontend"


# --- Modelos de Petición ---
class ChatRequest(BaseModel):
    message: str
    conversation_history: Optional[List[Dict[str, str]]] = None
    profile_id: Optional[str] = None


class BigQueryAgentChatRequest(BaseModel):
    message: str
    conversation_history: Optional[List[Dict[str, str]]] = None


class ProfileSwitchRequest(BaseModel):
    profile_id: str


class MaturityDiagnosisRequest(BaseModel):
    answers: Optional[Dict[str, int]] = None


class MetadataUpdateRequest(BaseModel):
    description: Optional[str] = None
    steward: Optional[str] = None
    golden_query: Optional[str] = None
    column_updates: Optional[List[Dict[str, Any]]] = None


class PolicyTagRequest(BaseModel):
    auto_mask: Optional[bool] = True


class GlossaryTermRequest(BaseModel):
    term: str
    definition: str
    domain: str
    approved_by: str


class TagUpdateRequest(BaseModel):
    template_id: str
    fields: Dict[str, Any]
    column_tags: Optional[List[Dict[str, Any]]] = None


class AICertificationRequest(BaseModel):
    certified: bool
    notes: Optional[str] = "Certificado por Data Steward"


class LoginRequest(BaseModel):
    email: str
    password: str


class PolicyGenerateRequest(BaseModel):
    prompt: str


class ExternalDBTestRequest(BaseModel):
    engine: str = "mysql"
    host: str
    port: Optional[int] = None
    database: str
    schema: Optional[str] = "public, sistemas"
    user: str
    password: str
    ssl_enabled: bool = False


class ExternalDBDiscoverRequest(BaseModel):
    engine: str = "mysql"
    host: str
    port: Optional[int] = None
    database: str
    schema: Optional[str] = "public, sistemas"
    user: str
    password: str
    selected_tables: Optional[List[str]] = None
    csv_content: Optional[str] = None


class ThresholdUpdateRequest(BaseModel):
    rule_id: str
    new_threshold: float


class ImpactAnalysisRequest(BaseModel):
    modified_columns: List[str] = []
    change_type: Optional[str] = "modify"


class QualityDimensionAddRequest(BaseModel):
    nombre: str
    definicion: str
    ejemplo_regla_mdm: str
    added_by: Optional[str] = "Data Steward"


class SQLDryRunRequest(BaseModel):
    sql: str
    project_id: Optional[str] = None
    execute_preview: bool = False
    max_rows: int = 10


class QuotaIncreaseRequest(BaseModel):
    quota_id: str
    requested_limit: float
    justification: str
    contact_email: Optional[str] = "billing@empresa.com"
    project_id: Optional[str] = None
    region: Optional[str] = None
    api_service: Optional[str] = None
    dimensions: Optional[Dict[str, str]] = None
    submit_to_gcp: bool = True
    allow_below_usage: bool = False


class QuotaOverrideResetRequest(BaseModel):
    quota_id: str
    project_id: Optional[str] = None
    region: Optional[str] = None


class QuotaEnableApiRequest(BaseModel):
    project_id: Optional[str] = None
    api_name: str = "cloudquotas.googleapis.com"


class RecommendationApplyRequest(BaseModel):
    recommendation_id: str


class BudgetUpdateRequest(BaseModel):
    monthly_budget: float
    alert_thresholds: Optional[List[int]] = None


class BillingQueryRequest(BaseModel):
    sql: str
    dry_run: bool = False
    max_rows: Optional[int] = 200


# --- Modelos de Petición para Sensitive Data Protection (SDP) ---
class DiscoveryScanRequest(BaseModel):
    asset_id: Optional[str] = None
    source_type: Optional[str] = None
    cloud: Optional[str] = None


class CustomInfoTypeCreateRequest(BaseModel):
    name: str
    display_name: str
    type: str = "REGEX"
    regex_pattern: Optional[str] = None
    dictionary_words: Optional[List[str]] = None
    likelihood: str = "VERY_LIKELY"
    hotwords: Optional[List[str]] = None
    description: Optional[str] = ""
    created_by: Optional[str] = "Data Steward"


class CustomInfoTypeTestRequest(BaseModel):
    type: str = "REGEX"
    regex_pattern: Optional[str] = None
    dictionary_words: Optional[List[str]] = None
    sample_text: str
    hotwords: Optional[List[str]] = None


class InspectJobCreateRequest(BaseModel):
    name: str
    target_asset_id: str
    infotypes_selected: List[str]
    min_likelihood: str = "LIKELY"
    sampling_pct: int = 100
    auto_apply_tags: bool = True
    created_by: Optional[str] = "Data Steward"


class JobTriggerCreateRequest(BaseModel):
    name: str
    description: str
    schedule: str
    target_asset_id: str
    template_id: str = "tmpl_pii_latam_standard"
    created_by: Optional[str] = "Data Steward"


class RiskAnalysisRequest(BaseModel):
    quasi_identifiers: Optional[List[str]] = None
    sensitive_attributes: Optional[List[str]] = None


class InspectTemplateCreateRequest(BaseModel):
    name: str
    description: str
    infotypes: List[str]
    min_likelihood: str = "LIKELY"
    max_findings: int = 1000
    created_by: Optional[str] = "Data Steward"


class DeidentifyTemplateCreateRequest(BaseModel):
    name: str
    transformation_type: str
    description: str
    parameters: Dict[str, Any]
    sample_input: str
    sample_output: str
    created_by: Optional[str] = "Data Steward"


# --- Autenticación Google OAuth 2.0, Admin LDAP & Login por Rol ---
from modulos.autenticacion_firestore import firestore_auth_manager, is_admin_identity


class GoogleOAuthRequest(BaseModel):
    credential: str
    selected_role: Optional[str] = "Data Architect / Engineer / Custodian"
    profile_id: Optional[str] = "arquitecto_ingeniero"


class AdminLdapLoginRequest(BaseModel):
    ldap_or_email: str
    profile_id: Optional[str] = "arquitecto_ingeniero"


def _merge_user_with_profile(identity: Dict[str, Any], profile: Dict[str, Any]) -> Dict[str, Any]:
    """Combina la identidad real autenticada (Admin LDAP / OAuth) con los metadatos completos del perfil activo."""
    merged = dict(profile)
    auth_email = identity.get("authenticated_email") or identity.get("email") or profile.get("email", "")
    is_admin = bool(identity.get("is_admin") or is_admin_identity(auth_email))
    merged["authenticated_email"] = auth_email
    merged["authenticated_name"] = identity.get("name") or profile.get("user_name") or auth_email.split("@")[0]
    merged["email"] = auth_email
    merged["picture"] = identity.get("picture", "")
    merged["auth_provider"] = identity.get("auth_provider", "Role Portal")
    merged["is_admin"] = is_admin
    merged["can_switch_profiles"] = is_admin or bool(identity.get("can_switch_profiles", False))
    merged["active_profile_id"] = profile.get("id", "arquitecto_ingeniero")
    return merged


def _set_session_cookie(response: JSONResponse, request: Request, session_id: str) -> None:
    is_https = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    # TODO(security): En producción (Cloud Run) siempre se fuerza HTTPS; en localhost HTTP se permite cookie local para demo TECHWISE.
    response.set_cookie(
        key="governance_session",
        value=session_id,
        httponly=True,
        samesite="lax",
        secure=is_https,
        max_age=24 * 3600,
    )


@app.post("/api/auth/ldap_login")
async def admin_ldap_login(req: AdminLdapLoginRequest, request: Request):
    """Inicio de sesión rápido y seguro con cuenta Admin LDAP para demostraciones TECHWISE."""
    try:
        user_info = firestore_auth_manager.authenticate_admin_ldap(req.ldap_or_email)
        target_profile_id = req.profile_id or "arquitecto_ingeniero"
        switch_res = firestore_profile_service.set_active_profile(target_profile_id)
        if switch_res.get("status") == "error":
            switch_res = firestore_profile_service.set_active_profile("arquitecto_ingeniero")
        profile = switch_res.get("active_profile") or firestore_profile_service.get_active_profile()

        user_doc = firestore_auth_manager.register_or_update_user(
            user_info,
            selected_role=profile.get("role", "Data Architect / Engineer / Custodian"),
            active_profile_id=profile.get("id", "arquitecto_ingeniero"),
        )
        session_id = firestore_auth_manager.create_session(
            email=user_doc["email"],
            role=user_doc["role"],
            is_admin=True,
            active_profile_id=profile.get("id", "arquitecto_ingeniero"),
        )
        merged_user = _merge_user_with_profile(user_doc, profile)

        response = JSONResponse(
            content={
                "status": "success",
                "message": f"¡Bienvenido {merged_user['authenticated_name']}! Sesión Admin LDAP activa.",
                "user": merged_user,
                "data": {"user": merged_user},
            },
            headers={"Cache-Control": "no-store"},
        )
        _set_session_cookie(response, request, session_id)
        return response
    except ValueError as ve:
        raise HTTPException(status_code=401, detail=str(ve))
    except Exception as e:
        logger.error(f"Error en inicio de sesión Admin LDAP: {e}")
        raise HTTPException(status_code=500, detail="Error interno al autenticar con Admin LDAP.")


@app.post("/api/auth/google_login")
async def google_login(req: GoogleOAuthRequest, request: Request):
    """Autentica mediante Google OAuth 2.0 y fusiona la identidad con el perfil de gobierno activo."""
    try:
        user_info = await asyncio.to_thread(firestore_auth_manager.verify_google_oauth_token, req.credential)
        target_profile_id = req.profile_id or "arquitecto_ingeniero"
        switch_res = firestore_profile_service.set_active_profile(target_profile_id)
        profile = switch_res.get("active_profile") or firestore_profile_service.get_active_profile()

        user_doc = firestore_auth_manager.register_or_update_user(
            user_info,
            selected_role=profile.get("role", req.selected_role or "Data Architect / Engineer / Custodian"),
            active_profile_id=profile.get("id", "arquitecto_ingeniero"),
        )
        is_admin = bool(user_doc.get("is_admin"))
        session_id = firestore_auth_manager.create_session(
            email=user_doc["email"],
            role=user_doc["role"],
            is_admin=is_admin,
            active_profile_id=profile.get("id", "arquitecto_ingeniero"),
        )
        merged_user = _merge_user_with_profile(user_doc, profile)

        response = JSONResponse(
            content={
                "status": "success",
                "message": f"¡Bienvenido {merged_user['authenticated_name']}! Autenticado con Google OAuth 2.0.",
                "data": {"user": merged_user},
            },
            headers={"Cache-Control": "no-store"},
        )
        _set_session_cookie(response, request, session_id)
        return response
    except ValueError as ve:
        raise HTTPException(status_code=401, detail=str(ve))
    except Exception as e:
        logger.error(f"Error en inicio de sesión Google OAuth: {e}")
        raise HTTPException(status_code=401, detail="No se pudo validar el token de Google OAuth.")


@app.get("/api/auth/firestore_status")
async def get_firestore_auth_status():
    """Retorna el estado de la base de datos Firestore y usuarios registrados."""
    status = await asyncio.to_thread(firestore_auth_manager.get_firestore_status)
    return JSONResponse(content={"status": "success", "data": status})


@app.post("/api/auth/login")
async def login_user(req: LoginRequest, request: Request):
    user_profile = firestore_profile_service.authenticate_user(req.email, req.password)
    if not user_profile:
        raise HTTPException(status_code=401, detail="Credenciales incorrectas. Verifica tu correo y contraseña.")

    is_admin = is_admin_identity(req.email)
    identity = {
        "email": req.email.strip().lower(),
        "name": user_profile.get("user_name") or user_profile.get("name"),
        "is_admin": is_admin,
        "can_switch_profiles": is_admin,
        "auth_provider": "Demo Role Portal",
    }
    session_id = firestore_auth_manager.create_session(
        email=identity["email"],
        role=user_profile.get("role", ""),
        is_admin=is_admin,
        active_profile_id=user_profile.get("id", "arquitecto_ingeniero"),
    )
    merged = _merge_user_with_profile(identity, user_profile)

    response = JSONResponse(
        content={
            "status": "success",
            "message": f"Bienvenido, {merged.get('authenticated_name')}",
            "user": merged,
        },
        headers={"Cache-Control": "no-store"},
    )
    _set_session_cookie(response, request, session_id)
    return response


@app.post("/api/auth/logout")
async def logout_user(request: Request):
    """Invalida la sesión activa en el servidor y elimina la cookie HttpOnly."""
    session_id = request.cookies.get("governance_session")
    firestore_auth_manager.invalidate_session(session_id)
    response = JSONResponse(
        content={"status": "success", "message": "Sesión cerrada correctamente."},
        headers={"Cache-Control": "no-store"},
    )
    response.delete_cookie("governance_session")
    return response


@app.get("/api/auth/current_user")
async def get_current_user(request: Request):
    session_id = request.cookies.get("governance_session")
    sess = firestore_auth_manager.get_session(session_id)
    active = firestore_profile_service.get_active_profile()
    if sess:
        profile = firestore_profile_service.get_profile(sess.get("active_profile_id", "")) or active
        identity = {
            "email": sess.get("email"),
            "name": "Anita Quevedo (Admin)" if "anitaquevedo" in (sess.get("email") or "") else (sess.get("email") or "").split("@")[0].title(),
            "is_admin": bool(sess.get("is_admin")),
            "can_switch_profiles": bool(sess.get("is_admin")),
            "auth_provider": "Session Cookie",
        }
        return JSONResponse(
            content={"status": "success", "authenticated": True, "user": _merge_user_with_profile(identity, profile)},
            headers={"Cache-Control": "no-store"},
        )
    return JSONResponse(content={"status": "success", "authenticated": False, "user": active})


# --- Endpoints de Chat & Agente ---
@app.post("/api/chat")
async def chat_with_agent(req: ChatRequest):
    try:
        response = await agent_brain.chat(req.message, req.conversation_history, profile_id=req.profile_id)
        return JSONResponse(content={"status": "success", "data": response})
    except Exception as e:
        logger.error(f"Error en chat: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error procesando la consulta en el Agente de Gobierno.")


# --- MÓDULO PERFILES DE GOBIERNO & FIRESTORE ---
@app.get("/api/profiles")
async def list_profiles():
    """Retorna los 5 perfiles de gobierno persistidos."""
    profiles = firestore_profile_service.get_all_profiles()
    active_profile = firestore_profile_service.get_active_profile()
    return JSONResponse(content={
        "status": "success",
        "active_profile_id": active_profile.get("id"),
        "total": len(profiles),
        "data": profiles,
    })


@app.get("/api/profiles/active")
async def get_active_profile():
    active = firestore_profile_service.get_active_profile()
    return JSONResponse(content={"status": "success", "data": active})


@app.post("/api/profiles/switch")
async def switch_profile(req: ProfileSwitchRequest, request: Request):
    """Cambia el perfil activo del agente (combobox Admin) y preserva la identidad autenticada."""
    session_id = request.cookies.get("governance_session")
    sess = firestore_auth_manager.get_session(session_id)

    res = firestore_profile_service.set_active_profile(req.profile_id)
    if res.get("status") == "error":
        raise HTTPException(status_code=404, detail=res.get("message"))

    profile = res.get("active_profile", {})
    if sess:
        firestore_auth_manager.update_session_profile(session_id, req.profile_id)
        identity = {
            "email": sess.get("email"),
            "name": "Anita Quevedo (Admin)" if "anitaquevedo" in (sess.get("email") or "") else (sess.get("email") or "").split("@")[0].title(),
            "is_admin": bool(sess.get("is_admin")),
            "can_switch_profiles": bool(sess.get("is_admin")),
            "auth_provider": "Admin LDAP / Google OAuth",
        }
        res["active_profile"] = _merge_user_with_profile(identity, profile)

    return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})


@app.post("/api/profiles/maturity_diagnosis")
async def calculate_maturity(req: MaturityDiagnosisRequest):
    """Calcula el diagnóstico de madurez de gobierno para el Perfil 2."""
    res = firestore_profile_service.calculate_maturity_diagnosis(req.answers or {})
    return JSONResponse(content={"status": "success", "data": res})


@app.post("/api/profiles/sync_firestore")
async def sync_profiles_to_firestore():
    """Sincroniza todos los perfiles de gobierno hacia Cloud Firestore."""
    res = await asyncio.to_thread(firestore_profile_service.sync_all_profiles_to_firestore)
    return JSONResponse(content={"status": "success", "data": res})


# --- MÓDULO 1: Knowledge Catalog & Metadatos ---
@app.get("/api/catalog/assets")
async def list_assets(
    cloud: Optional[str] = Query(None),
    domain: Optional[str] = Query(None),
    project_id: Optional[str] = Query(None),
):
    assets = catalog_manager.list_assets(cloud=cloud, domain=domain, project_id=project_id)
    return JSONResponse(content={"status": "success", "total": len(assets), "data": assets})


@app.get("/api/catalog/assets/{asset_id}")
async def get_asset(asset_id: str):
    asset = catalog_manager.get_asset_by_id(asset_id)
    if not asset:
        raise HTTPException(status_code=404, detail="Asset no encontrado")
    return JSONResponse(content={"status": "success", "data": asset})


@app.get("/api/catalog/search")
async def search_catalog(q: str = Query(..., description="Query de búsqueda"), cloud: Optional[str] = Query(None)):
    results = catalog_manager.search_semantic(query=q, cloud=cloud)
    return JSONResponse(content={"status": "success", "query": q, "total": len(results), "data": results})


@app.post("/api/catalog/assets/{asset_id}/update")
async def update_asset_metadata(asset_id: str, req: MetadataUpdateRequest):
    updated = catalog_manager.update_metadata(
        asset_id=asset_id,
        description=req.description,
        steward=req.steward,
        golden_query=req.golden_query,
        column_updates=req.column_updates
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Error al actualizar metadatos")
    return JSONResponse(content={"status": "success", "message": "Metadatos actualizados", "data": updated})


@app.get("/api/catalog/glossary")
async def get_glossary():
    glossary = catalog_manager.get_glossary()
    return JSONResponse(content={"status": "success", "total": len(glossary), "data": glossary})


@app.post("/api/catalog/glossary")
async def add_glossary_term(req: GlossaryTermRequest):
    new_term = catalog_manager.add_glossary_term(
        term=req.term,
        definition=req.definition,
        domain=req.domain,
        approved_by=req.approved_by
    )
    return JSONResponse(content={"status": "success", "data": new_term})


# --- MÓDULO 1.1: Gobernanza y Gestión de Metadatos (Tagging & Tag Templates) ---
@app.get("/api/tags/templates")
async def get_tag_templates():
    templates = await asyncio.to_thread(catalog_manager.get_tag_templates)
    return JSONResponse(content={"status": "success", "total": len(templates), "data": templates})


@app.get("/api/tags/asset/{asset_id}")
async def get_asset_tags(asset_id: str):
    tags_info = catalog_manager.get_asset_tags(asset_id)
    if not tags_info:
        raise HTTPException(status_code=404, detail="Asset no encontrado")
    return JSONResponse(content={"status": "success", "data": tags_info})


@app.post("/api/tags/asset/{asset_id}")
async def update_asset_tags(asset_id: str, req: TagUpdateRequest):
    updated = catalog_manager.update_asset_tags(
        asset_id=asset_id,
        template_id=req.template_id,
        fields=req.fields,
        column_tags=req.column_tags
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Error al actualizar etiquetas")
    return JSONResponse(content={"status": "success", "message": "Etiquetas de gobierno actualizadas", "data": updated})


@app.post("/api/tags/auto_tag_sdp/{asset_id}")
async def auto_tag_with_sdp(asset_id: str):
    tagged = catalog_manager.auto_tag_with_sdp(asset_id)
    if not tagged:
        raise HTTPException(status_code=404, detail="Error al ejecutar Auto-Tagging con SDP")
    return JSONResponse(content={"status": "success", "message": "Auto-Tagging ejecutado con éxito", "data": tagged})


# --- MÓDULO 2: SENSITIVE DATA PROTECTION (CLOUD DLP / SDP INTEGRAL) ---

# 2.0 Dashboard Ejecutivo (Looker Studio SDP Template)
@app.get("/api/sdp/dashboard/overview")
async def get_sdp_dashboard_overview(
    project: Optional[str] = Query("-"),
    asset_type: Optional[str] = Query("-"),
    data_risk: Optional[str] = Query("-"),
    encryption: Optional[str] = Query("-"),
    data_asset: Optional[str] = Query("-"),
    infotype: Optional[str] = Query("-"),
    data_sensitivity: Optional[str] = Query("-"),
    is_public: Optional[str] = Query("-"),
    data_location: Optional[str] = Query("-"),
    date_range: Optional[str] = Query("-"),
    date_from: Optional[str] = Query(""),
    date_to: Optional[str] = Query("")
):
    filters = {
        "project": project,
        "asset_type": asset_type,
        "data_risk": data_risk,
        "encryption": encryption,
        "data_asset": data_asset,
        "infotype": infotype,
        "data_sensitivity": data_sensitivity,
        "is_public": is_public,
        "data_location": data_location,
        "date_range": date_range,
        "date_from": date_from,
        "date_to": date_to
    }
    data = sdp_manager.get_dashboard_overview(filters=filters)
    return JSONResponse(content=data)


@app.post("/api/sdp/dashboard/remediate/{issue_id}")
async def remediate_sdp_dashboard_issue(issue_id: str):
    res = sdp_manager.remediate_dashboard_issue(issue_id)
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
    return JSONResponse(content=res)


# 2.1 Discovery (Descubrimiento Continuo & Data Profiles)
@app.get("/api/sdp/discovery/profiles")
async def get_sdp_discovery_profiles(cloud: Optional[str] = Query(None), risk_level: Optional[str] = Query(None)):
    profiles = sdp_manager.get_discovery_profiles(cloud=cloud, risk_level=risk_level)
    return JSONResponse(content={"status": "success", "total": len(profiles), "data": profiles})


@app.get("/api/sdp/discovery/summary")
async def get_sdp_discovery_summary():
    summary = sdp_manager.get_discovery_summary()
    return JSONResponse(content={"status": "success", "data": summary})


@app.post("/api/sdp/discovery/scan")
async def run_sdp_discovery_scan(req: Optional[DiscoveryScanRequest] = None):
    asset_id = req.asset_id if req else None
    source_type = req.source_type if req else None
    cloud = req.cloud if req else None
    result = sdp_manager.run_discovery_profile_scan(asset_id=asset_id, source_type=source_type, cloud=cloud)
    return JSONResponse(content=result)


# 2.2 Inspection & InfoTypes (Built-in & Custom InfoTypes)
@app.get("/api/sdp/infotypes/builtin")
async def get_builtin_infotypes(category: Optional[str] = Query(None), q: Optional[str] = Query(None)):
    items = sdp_manager.get_builtin_infotypes(category=category, query=q)
    return JSONResponse(content={"status": "success", "total": len(items), "data": items})


@app.get("/api/sdp/infotypes/custom")
async def get_custom_infotypes():
    custom_list = sdp_manager.get_custom_infotypes()
    return JSONResponse(content={"status": "success", "total": len(custom_list), "data": custom_list})


@app.post("/api/sdp/infotypes/custom/create")
async def create_custom_infotype(req: CustomInfoTypeCreateRequest):
    try:
        created = sdp_manager.create_custom_infotype(
            name=req.name,
            display_name=req.display_name,
            infotype_type=req.type,
            regex_pattern=req.regex_pattern,
            dictionary_words=req.dictionary_words,
            likelihood=req.likelihood,
            hotwords=req.hotwords,
            description=req.description or "",
            created_by=req.created_by or "Data Steward"
        )
        return JSONResponse(content={"status": "success", "message": f"InfoType '{created['name']}' creado exitosamente", "data": created})
    except Exception as e:
        logger.error(f"Error creando custom infotype: {e}")
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/sdp/infotypes/custom/test")
async def test_custom_infotype(req: CustomInfoTypeTestRequest):
    test_result = await asyncio.to_thread(
        sdp_manager.test_custom_infotype,
        infotype_type=req.type,
        regex_pattern=req.regex_pattern,
        dictionary_words=req.dictionary_words,
        sample_text=req.sample_text,
        hotwords=req.hotwords,
    )
    return JSONResponse(content=test_result)


class CustomInfoTypeUpdateRequest(BaseModel):
    display_name: Optional[str] = None
    category: Optional[str] = None
    sensitivity_level: Optional[str] = None
    protection_action: Optional[str] = None
    regex_pattern: Optional[str] = None
    dictionary_words: Optional[List[str]] = None
    likelihood: Optional[str] = None
    hotwords: Optional[List[str]] = None
    description: Optional[str] = None


@app.put("/api/sdp/infotypes/custom/{infotype_id}")
async def update_custom_infotype(infotype_id: str, req: CustomInfoTypeUpdateRequest):
    try:
        updated = sdp_manager.update_custom_infotype(
            infotype_id=infotype_id,
            display_name=req.display_name,
            category=req.category,
            sensitivity_level=req.sensitivity_level,
            protection_action=req.protection_action,
            regex_pattern=req.regex_pattern,
            dictionary_words=req.dictionary_words,
            likelihood=req.likelihood,
            hotwords=req.hotwords,
            description=req.description
        )
        return JSONResponse(content={"status": "success", "message": f"InfoType '{updated['display_name']}' actualizado correctamente", "data": updated})
    except Exception as e:
        logger.error(f"Error actualizando custom infotype: {e}")
        raise HTTPException(status_code=400, detail=str(e))


@app.delete("/api/sdp/infotypes/custom/{infotype_id}")
async def delete_custom_infotype(infotype_id: str):
    deleted = sdp_manager.delete_custom_infotype(infotype_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="InfoType no encontrado")
    return JSONResponse(content={"status": "success", "message": "InfoType personalizado eliminado correctamente"})


# 2.3 Inspect Jobs (Trabajos de Inspección On-Demand)
@app.get("/api/sdp/inspect/jobs")
async def list_inspect_jobs():
    jobs = sdp_manager.list_inspect_jobs()
    return JSONResponse(content={"status": "success", "total": len(jobs), "data": jobs})


@app.post("/api/sdp/inspect/jobs/create_and_run")
async def create_and_run_inspect_job(req: InspectJobCreateRequest):
    try:
        job = sdp_manager.create_and_run_inspect_job(
            name=req.name,
            target_asset_id=req.target_asset_id,
            infotypes_selected=req.infotypes_selected,
            min_likelihood=req.min_likelihood,
            sampling_pct=req.sampling_pct,
            auto_apply_tags=req.auto_apply_tags,
            created_by=req.created_by or "Data Steward"
        )
        return JSONResponse(content={"status": "success", "message": f"Trabajo de inspección '{job['name']}' completado", "data": job})
    except Exception as e:
        logger.error(f"Error en inspect job: {e}")
        raise HTTPException(status_code=400, detail=str(e))


# 2.4 Job Triggers (Disparadores Programados)
@app.get("/api/sdp/inspect/triggers")
async def list_job_triggers():
    triggers = sdp_manager.list_job_triggers()
    return JSONResponse(content={"status": "success", "total": len(triggers), "data": triggers})


@app.post("/api/sdp/inspect/triggers/create")
async def create_job_trigger(req: JobTriggerCreateRequest):
    try:
        trigger = sdp_manager.create_job_trigger(
            name=req.name,
            description=req.description,
            schedule=req.schedule,
            target_asset_id=req.target_asset_id,
            template_id=req.template_id,
            created_by=req.created_by or "Data Steward"
        )
        return JSONResponse(content={"status": "success", "message": f"Disparador '{trigger['name']}' configurado exitosamente", "data": trigger})
    except Exception as e:
        logger.error(f"Error creando trigger: {e}")
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/sdp/inspect/triggers/{trigger_id}/toggle")
async def toggle_job_trigger(trigger_id: str):
    try:
        res = sdp_manager.toggle_job_trigger(trigger_id)
        return JSONResponse(content=res)
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.post("/api/sdp/inspect/triggers/{trigger_id}/run_now")
async def run_job_trigger_now(trigger_id: str):
    try:
        res = sdp_manager.run_job_trigger_now(trigger_id)
        return JSONResponse(content=res)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.delete("/api/sdp/inspect/triggers/{trigger_id}")
async def delete_job_trigger(trigger_id: str):
    deleted = sdp_manager.delete_job_trigger(trigger_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Disparador no encontrado")
    return JSONResponse(content={"status": "success", "message": "Disparador de inspección eliminado"})


# 2.5 Risk Analysis (k-anonymity, l-diversity, delta-presence) - EXCLUSIVO PARA BIGQUERY
@app.post("/api/sdp/risk_analysis/evaluate/{asset_id}")
async def evaluate_risk_analysis(asset_id: str, req: Optional[RiskAnalysisRequest] = None):
    try:
        q_ids = req.quasi_identifiers if req else None
        s_attrs = req.sensitive_attributes if req else None
        report = await asyncio.to_thread(
            sdp_manager.evaluate_bigquery_risk_analysis,
            asset_id=asset_id,
            quasi_identifiers=q_ids,
            sensitive_attributes=s_attrs,
        )
        return JSONResponse(content={"status": "success", "data": report})
    except ValueError as ve:
        # Error específico si el asset no es BigQuery o no existe
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error en Risk Analysis: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/sdp/risk_analysis/asset/{asset_id}")
async def get_risk_analysis_for_asset(asset_id: str):
    try:
        report = await asyncio.to_thread(sdp_manager.evaluate_bigquery_risk_analysis, asset_id=asset_id)
        return JSONResponse(content={"status": "success", "data": report})
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


# 2.6 Plantillas (Templates: Inspect & Deidentify)
@app.get("/api/sdp/templates/inspect")
async def list_inspect_templates():
    templates = sdp_manager.list_inspect_templates()
    return JSONResponse(content={"status": "success", "total": len(templates), "data": templates})


@app.post("/api/sdp/templates/inspect/create")
async def create_inspect_template(req: InspectTemplateCreateRequest):
    new_tmpl = sdp_manager.create_inspect_template(
        name=req.name,
        description=req.description,
        infotypes=req.infotypes,
        min_likelihood=req.min_likelihood,
        max_findings=req.max_findings,
        created_by=req.created_by or "Data Steward"
    )
    return JSONResponse(content={"status": "success", "message": "Plantilla de inspección creada", "data": new_tmpl})


@app.get("/api/sdp/templates/deidentify")
async def list_deidentify_templates():
    templates = sdp_manager.list_deidentify_templates()
    return JSONResponse(content={"status": "success", "total": len(templates), "data": templates})


@app.post("/api/sdp/templates/deidentify/create")
async def create_deidentify_template(req: DeidentifyTemplateCreateRequest):
    new_tmpl = sdp_manager.create_deidentify_template(
        name=req.name,
        transformation_type=req.transformation_type,
        description=req.description,
        parameters=req.parameters,
        sample_input=req.sample_input,
        sample_output=req.sample_output,
        created_by=req.created_by or "Data Steward"
    )
    return JSONResponse(content={"status": "success", "message": "Plantilla de desidentificación creada", "data": new_tmpl})


# 2.7 Content Policies de Gobernanza Continua
@app.get("/api/sdp/policies")
async def list_sdp_content_policies():
    policies = sdp_manager.list_content_policies()
    return JSONResponse(content={"status": "success", "total": len(policies), "data": policies})


@app.post("/api/sdp/policies/{policy_id}/toggle")
async def toggle_sdp_content_policy(policy_id: str):
    try:
        res = sdp_manager.toggle_content_policy(policy_id)
        return JSONResponse(content=res)
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.post("/api/sdp/policies/evaluate")
async def evaluate_sdp_content_policies():
    res = sdp_manager.evaluate_content_policies()
    return JSONResponse(content=res)


# 2.8 Resumen y Acciones por Perfil Responsable
@app.get("/api/sdp/overview/{profile_id}")
async def get_sdp_persona_overview(profile_id: str):
    overview = sdp_manager.get_persona_overview(profile_id)
    return JSONResponse(content={"status": "success", "data": overview})


# Endpoints heredados / retrocompatibles
@app.api_route("/api/dlp/scan/{asset_id}", methods=["GET", "POST"])
async def run_dlp_scan(asset_id: str):
    scan_result = dlp_scanner.inspect_asset(asset_id)
    if not scan_result:
        raise HTTPException(status_code=404, detail="Asset no encontrado")
    return JSONResponse(content={"status": "success", "data": scan_result})


@app.post("/api/dlp/apply_policy_tags/{asset_id}")
async def apply_policy_tags(asset_id: str, req: PolicyTagRequest):
    res = policy_tagger.apply_tags_and_masking(asset_id, auto_mask=req.auto_mask)
    if res.get("status") == "error":
        raise HTTPException(status_code=404, detail=res.get("message"))
    return JSONResponse(content={"status": "success", "data": res})


# --- MÓDULO 3: Dataplex Data Quality ---
@app.api_route("/api/quality/scan/{asset_id}", methods=["GET", "POST"])
async def run_quality_scan(asset_id: str):
    quality_result = await asyncio.to_thread(quality_engine.evaluate_asset, asset_id)
    if not quality_result:
        raise HTTPException(status_code=404, detail="Asset no encontrado")
    return JSONResponse(content={"status": "success", "data": quality_result})


@app.get("/api/quality/health")
async def get_global_health():
    health = quality_engine.get_global_health()
    return JSONResponse(content={"status": "success", "data": health})


@app.get("/api/quality/dimensions")
async def get_quality_dimensions():
    dims = quality_engine.get_quality_dimensions_framework()
    return JSONResponse(content={"status": "success", "total": len(dims), "data": dims})


@app.post("/api/quality/dimensions/add")
async def add_quality_dimension(req: QualityDimensionAddRequest):
    res = quality_engine.add_quality_dimension(
        nombre=req.nombre,
        definicion=req.definicion,
        ejemplo_regla_mdm=req.ejemplo_regla_mdm,
        added_by=req.added_by or "Data Steward"
    )
    return JSONResponse(content=res)


@app.get("/api/quality/real_dataplex_scans")
async def get_real_dataplex_scans(
    project_id: Optional[str] = Query(None),
    refresh: bool = Query(False),
):
    cfg = connector_factory.load_config()
    gcp_cfg = cfg.get("gcp", {})
    gcp_connected = bool(gcp_cfg.get("connected", False))
    synced_projects = [p.strip() for p in (gcp_cfg.get("synced_projects") or []) if p and p.strip()]
    synced_datasets = [d.strip().lower() for d in (gcp_cfg.get("synced_datasets") or []) if d and d.strip()]

    if not gcp_connected or not synced_projects:
        return JSONResponse(content={
            "status": "success",
            "connected": False,
            "project_id": project_id or quality_engine.project_id,
            "location": quality_engine.location,
            "total": 0,
            "data": [],
            "message": "Google Cloud Platform está desconectado. Conecta y sincroniza un proyecto en 🔌 Conectores & Discovery para ver sus DataScans de Dataplex.",
        })

    target_projects = [project_id] if (project_id and project_id in synced_projects) else synced_projects
    all_scans: List[Dict[str, Any]] = []
    for proj in target_projects:
        proj_scans = await asyncio.to_thread(
            quality_engine.fetch_real_dataplex_scans,
            project_id=proj,
            force_refresh=refresh,
        )
        all_scans.extend(proj_scans)

    # Filtrar estrictamente contra los activos / datasets actualmente sincronizados
    synced_assets = catalog_manager.list_assets(cloud="GCP")
    synced_fqns = {
        f"{(a.get('project_or_db') or a.get('project_id') or '').lower()}.{(a.get('dataset') or '').lower()}.{(a.get('table_name') or '').lower()}"
        for a in synced_assets
        if a.get("dataset") and a.get("table_name")
    }
    synced_ds_set = set(synced_datasets) | {
        (a.get("dataset") or "").lower() for a in synced_assets if a.get("dataset")
    }

    filtered_scans = []
    for s in all_scans:
        res_l = (s.get("resource") or "").lower()
        parts = res_l.split(".")
        ds_part = parts[1] if len(parts) >= 2 else ""
        if synced_datasets:
            if ds_part in synced_datasets or res_l in synced_fqns:
                filtered_scans.append(s)
        elif synced_fqns:
            if res_l in synced_fqns or (ds_part and ds_part in synced_ds_set):
                filtered_scans.append(s)
        else:
            filtered_scans.append(s)

    return JSONResponse(content={
        "status": "success",
        "connected": True,
        "project_id": ", ".join(target_projects),
        "synced_projects": synced_projects,
        "synced_datasets": synced_datasets,
        "location": quality_engine.location,
        "total": len(filtered_scans),
        "data": filtered_scans,
    })


@app.post("/api/quality/create_dataplex_scan/{asset_id}")
async def create_real_dataplex_scan(asset_id: str):
    """Crea un Data Quality Scan real en Google Cloud Dataplex para el asset BigQuery seleccionado."""
    asset = catalog_manager.get_asset_by_id(asset_id)
    if not asset:
        raise HTTPException(status_code=404, detail="Asset no encontrado")
    if asset.get("cloud") != "GCP":
        raise HTTPException(status_code=400, detail="Dataplex DataScan nativo requiere un asset en BigQuery (GCP).")
    dataset = asset.get("dataset")
    table = asset.get("table_name")
    proj = asset.get("project_or_db") or asset.get("project_id") or quality_engine.project_id
    res = await asyncio.to_thread(
        quality_engine.create_real_quality_scan_on_gcp,
        dataset=dataset,
        table=table,
        project_id=proj,
    )
    return JSONResponse(content=res)


# --- MÓDULO 4: Linaje de Datos & Impacto ---
@app.get("/api/lineage/{asset_id}")
async def get_lineage_graph(
    asset_id: str,
    refresh: bool = Query(False, description="Forzar reconsulta al historial de BigQuery"),
    lookback_days: int = Query(180, ge=1, le=365, description="Ventana de días en INFORMATION_SCHEMA.JOBS"),
):
    graph = await asyncio.to_thread(
        lineage_graph_builder.build_graph,
        asset_id,
        refresh=refresh,
        lookback_days=lookback_days,
    )
    if not graph:
        raise HTTPException(status_code=404, detail="Asset no encontrado")
    return JSONResponse(content={"status": "success", "data": graph})


@app.post("/api/lineage/impact_analysis/{asset_id}")
async def analyze_impact(asset_id: str, req: ImpactAnalysisRequest):
    impact = await asyncio.to_thread(
        lineage_graph_builder.analyze_schema_impact,
        asset_id,
        req.modified_columns,
        change_type=req.change_type or "modify",
    )
    if impact.get("status") == "error":
        raise HTTPException(status_code=404, detail="Asset no encontrado")
    return JSONResponse(content={"status": "success", "data": impact})


# --- MÓDULO 6: Data Stewards & Certificación IA ---
@app.get("/api/stewards/domains")
async def get_domains():
    domains = stewards_manager.get_domains_summary()
    return JSONResponse(content={"status": "success", "data": domains})


@app.get("/api/stewards/ai_readiness")
async def get_ai_readiness():
    readiness = stewards_manager.get_ai_readiness_list()
    return JSONResponse(content={"status": "success", "data": readiness})


@app.post("/api/stewards/certify_ai/{asset_id}")
async def certify_ai_dataset(asset_id: str, req: AICertificationRequest):
    res = stewards_manager.certify_dataset(asset_id, req.certified, req.notes or "")
    if res.get("status") == "error":
        raise HTTPException(status_code=404, detail=res.get("message"))
    return JSONResponse(content={"status": "success", "data": res})


# --- MÓDULO 7: Policy as Code & Knowledge Catalog MCP Server ---
@app.get("/api/policies")
async def list_policies():
    policies = policy_engine.get_all_policies()
    return JSONResponse(content={"status": "success", "total": len(policies), "data": policies})


@app.post("/api/policies/generate")
async def generate_policy(req: PolicyGenerateRequest):
    new_policy = policy_engine.generate_policy_from_natural_language(req.prompt)
    return JSONResponse(content={"status": "success", "data": new_policy, "message": "Política generada como código exitosamente"})


@app.post("/api/policies/execute")
async def execute_policies():
    exec_result = policy_engine.execute_all_policies()
    return JSONResponse(content={"status": "success", "data": exec_result})


@app.get("/api/policies/violations")
async def get_policy_violations():
    policy_engine._load_policies()
    violations = policy_engine.data.get("violations", [])
    return JSONResponse(content={"status": "success", "total": len(violations), "data": violations})


@app.post("/api/policies/remediate/{violation_id}")
async def remediate_policy_violation(violation_id: str):
    res = policy_engine.remediate_violation(violation_id)
    if res.get("status") == "error":
        raise HTTPException(status_code=404, detail=res.get("message"))
    return JSONResponse(content={"status": "success", "data": res})


@app.get("/api/policies/scorecard")
async def get_compliance_scorecard():
    scorecard = policy_engine.get_compliance_scorecard()
    return JSONResponse(content={"status": "success", "data": scorecard})


@app.get("/api/policies/export_csv")
async def export_violations_csv():
    csv_content = policy_engine.export_violations_report_csv()
    return HTMLResponse(content=csv_content, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=compliance_violations_report.csv"})


# --- CONFIGURACIÓN DE DESPLIEGUE GCP (Project ID, Region, Templates) ---
class GCPConfigRequest(BaseModel):
    project_id: str
    location: Optional[str] = "us-central1"
    credentials_type: Optional[str] = "APPLICATION_DEFAULT_CREDENTIALS"
    dataplex_lake: Optional[str] = "enterprise-data-lake"
    dlp_inspection_template: Optional[str] = None


@app.get("/api/config/gcp")
async def get_gcp_config():
    from backend.gcp_utils import get_active_location, get_active_project_id

    config_path = os.path.join(os.path.dirname(__file__), "..", "config", "connectors_config.yaml")
    cfg = {}
    if os.path.exists(config_path):
        try:
            with open(config_path, "r", encoding="utf-8") as f:
                cfg = yaml.safe_load(f) or {}
        except Exception as e:
            logger.error(f"Error cargando connectors_config.yaml: {e}")

    gcp_cfg = cfg.get("gcp", {})
    active_proj = get_active_project_id()
    active_loc = get_active_location()
    governed_env = os.getenv("GCP_GOVERNED_PROJECTS", active_proj)
    governed_projects = [p.strip() for p in governed_env.split(",") if p.strip()]
    if active_proj not in governed_projects:
        governed_projects.insert(0, active_proj)

    admin_default_email = (
        os.getenv("GCP_GCLOUD_ACCOUNT")
        or (os.getenv("ADMIN_LDAP_EMAILS", "admin@anitaquevedo.altostrat.com").split(",")[0].strip())
    )

    return JSONResponse(content={
        "status": "success",
        "data": {
            "project_id": active_proj,
            "location": active_loc,
            "credentials_type": gcp_cfg.get("credentials_type", "APPLICATION_DEFAULT_CREDENTIALS"),
            "dataplex_lake": gcp_cfg.get("dataplex_lake", "enterprise-data-lake"),
            "dlp_inspection_template": gcp_cfg.get(
                "dlp_inspection_template",
                f"projects/{active_proj}/locations/global/inspectTemplates/default-pii-template",
            ),
            "google_client_id": os.getenv("GOOGLE_CLIENT_ID", ""),
            "admin_default_email": admin_default_email,
            "gcp_gcloud_account": os.getenv("GCP_GCLOUD_ACCOUNT", admin_default_email),
            "governed_projects": governed_projects,
        }
    })


@app.post("/api/config/gcp")
async def save_gcp_config(req: GCPConfigRequest):
    from backend.gcp_utils import invalidate_gcp_cache

    config_path = os.path.join(os.path.dirname(__file__), "..", "config", "connectors_config.yaml")
    cfg = {}
    if os.path.exists(config_path):
        try:
            with open(config_path, "r", encoding="utf-8") as f:
                cfg = yaml.safe_load(f) or {}
        except Exception:
            cfg = {}

    new_proj = req.project_id.strip()
    new_loc = (req.location or "us-central1").strip()
    gcp_cfg = cfg.setdefault("gcp", {})
    gcp_cfg["project_id"] = new_proj
    gcp_cfg["location"] = new_loc
    if req.credentials_type:
        gcp_cfg["credentials_type"] = req.credentials_type.strip()
    if req.dataplex_lake:
        gcp_cfg["dataplex_lake"] = req.dataplex_lake.strip()
    if req.dlp_inspection_template:
        gcp_cfg["dlp_inspection_template"] = req.dlp_inspection_template.strip()

    try:
        with open(config_path, "w", encoding="utf-8") as f:
            yaml.safe_dump(cfg, f, default_flow_style=False)

        os.environ["GCP_HOST_PROJECT_ID"] = new_proj
        os.environ["GCP_PROJECT_ID"] = new_proj
        os.environ["GCP_LOCATION"] = new_loc
        invalidate_gcp_cache()

        if hasattr(gcp_connector, "project_id"):
            gcp_connector.project_id = new_proj
        lineage_graph_builder.bq_resolver.invalidate_project(new_proj)

        return JSONResponse(content={
            "status": "success",
            "message": f"¡Proyecto GCP actualizado exitosamente a '{new_proj}' ({new_loc})!",
            "data": gcp_cfg
        })
    except Exception as e:
        logger.error(f"Error guardando configuración GCP: {e}")
        raise HTTPException(status_code=500, detail=str(e))


class GCPDeployRequest(BaseModel):
    project_id: str
    region: Optional[str] = "us-central1"
    deploy_target: Optional[str] = "cloud_function"


@app.post("/api/deploy/gcp")
async def trigger_gcp_deployment(req: GCPDeployRequest):
    """
    Ejecuta automáticamente el script de despliegue en Google Cloud (Cloud Run Functions o Cloud Run)
    para el proyecto de GCP configurado dinámicamente por el usuario.
    """
    target_project = req.project_id.strip()
    region = req.region.strip() if req.region else "us-central1"
    deploy_type = req.deploy_target.strip() if req.deploy_target else "cloud_function"

    if not target_project:
        raise HTTPException(status_code=400, detail="ID de proyecto GCP objetivo es requerido.")

    # 1. Actualizar .env con el nuevo proyecto objetivo de despliegue
    env_path = os.path.join(os.path.dirname(__file__), "..", ".env")
    if os.path.exists(env_path):
        lines = []
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                if line.startswith("GCP_HOST_PROJECT_ID="):
                    lines.append(f'GCP_HOST_PROJECT_ID="{target_project}"\n')
                elif line.startswith("GCP_LOCATION="):
                    lines.append(f'GCP_LOCATION="{region}"\n')
                else:
                    lines.append(line)
        with open(env_path, "w", encoding="utf-8") as f:
            f.writelines(lines)
        dotenv.load_dotenv(override=True)

    # 2. Seleccionar ejecutable de despliegue
    script = "deploy_cloud_function.sh" if deploy_type == "cloud_function" else "deploy_cloud_run.sh"
    script_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", script))
    
    if not os.path.exists(script_path):
        raise HTTPException(status_code=404, detail=f"Script de despliegue '{script}' no encontrado.")

    try:
        cmd = [script_path, "gobierno-datos-function" if deploy_type == "cloud_function" else "gobierno-datos-app", target_project, region]
        logger.info(f"🚀 Iniciando proceso de despliegue en GCP: {' '.join(cmd)}")
        
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            cwd=os.path.dirname(script_path),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        stdout, stderr = await proc.communicate()
        out_str = stdout.decode("utf-8", errors="ignore")
        err_str = stderr.decode("utf-8", errors="ignore")

        if proc.returncode == 0:
            url = f"https://us-central1-{target_project}.cloudfunctions.net/gobierno-datos-function" if deploy_type == "cloud_function" else f"https://gobierno-datos-app-623690130665.{region}.run.app"
            return JSONResponse(content={
                "status": "success",
                "message": f"¡Despliegue exitoso en Google Cloud ({deploy_type}) para el proyecto '{target_project}'!",
                "deployment_url": url,
                "logs": out_str[-1000:]
            })
        else:
            logger.error(f"Error en despliegue: {err_str}")
            return JSONResponse(status_code=500, content={
                "status": "error",
                "message": f"Fallo en despliegue de GCP: {err_str[-500:] or out_str[-500:]}",
                "logs": out_str[-1000:]
            })
    except Exception as e:
        logger.error(f"Excepción ejecutando despliegue GCP: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# --- CONECTORES MULTI-CLOUD ---
@app.get("/api/connectors/status")
async def get_connectors():
    status = connector_factory.get_all_connectors_status()
    return JSONResponse(content={"status": "success", "data": status})


_gcp_projects_cache: Dict[str, Any] = {"ts": 0.0, "data": None}


def _fetch_real_gcp_projects_sync(force_refresh: bool = False) -> List[Dict[str, Any]]:
    import time
    import requests
    from backend.gcp_utils import get_active_project_id, get_gcp_access_token

    now = time.monotonic()
    if not force_refresh and _gcp_projects_cache["data"] is not None and (now - _gcp_projects_cache["ts"]) < 300:
        return _gcp_projects_cache["data"]

    host_p = get_active_project_id()
    governed_env_str = os.getenv("GCP_GOVERNED_PROJECTS", "")
    default_governed_set = (
        {p.strip() for p in governed_env_str.split(",") if p.strip()}
        if governed_env_str
        else {host_p}
    )
    default_governed_set.add(host_p)

    token = get_gcp_access_token(host_p)
    real_projects: List[Dict[str, Any]] = []
    if token:
        try:
            resp = requests.get(
                "https://cloudresourcemanager.googleapis.com/v1/projects",
                headers={"Authorization": f"Bearer {token}"},
                params={"filter": "lifecycleState:ACTIVE", "pageSize": 100},
                timeout=8,
            )
            if resp.status_code == 200:
                projects = resp.json().get("projects", [])
                found_host = False
                for p in projects:
                    if p.get("lifecycleState") != "ACTIVE":
                        continue
                    proj_id = p.get("projectId")
                    if not proj_id:
                        continue
                    proj_name = p.get("name") or proj_id
                    parent_type = (
                        p.get("parent", {}).get("type", "organization")
                        if isinstance(p.get("parent"), dict)
                        else "organization"
                    )
                    if proj_id == host_p:
                        found_host = True
                    entry = {
                        "id": proj_id,
                        "name": proj_name,
                        "desc": f"Proyecto GCP ({parent_type.capitalize()})",
                        "checked": proj_id in default_governed_set,
                    }
                    if proj_id == host_p:
                        real_projects.insert(0, entry)
                    else:
                        real_projects.append(entry)
                if not found_host:
                    real_projects.insert(0, {
                        "id": host_p,
                        "name": host_p,
                        "desc": "Proyecto GCP Host Principal (.env)",
                        "checked": True,
                    })
                _gcp_projects_cache["ts"] = now
                _gcp_projects_cache["data"] = real_projects
                return real_projects
        except Exception as e:
            logger.warning(f"Cloud Resource Manager API fallback: {e}")

    fallback = [
        {"id": host_p, "name": host_p, "desc": "Proyecto GCP Host Principal (.env)", "checked": True},
        {"id": "agente-newyork", "name": "agente-newyork", "desc": "Proyecto GCP Analytics", "checked": "agente-newyork" in default_governed_set},
        {"id": "project-data-anita", "name": "project-data-anita", "desc": "Proyecto GCP Data Lake", "checked": "project-data-anita" in default_governed_set},
    ]
    return fallback


@app.get("/api/connectors/gcp_real_projects")
async def get_real_gcp_projects(refresh: bool = Query(False)):
    """Obtiene la lista real de proyectos GCP activos vía Cloud Resource Manager API (cacheado)."""
    projects = await asyncio.to_thread(_fetch_real_gcp_projects_sync, refresh)
    return JSONResponse(content={"status": "success", "total": len(projects), "data": projects})


class GCPSyncRequest(BaseModel):
    project_id: Optional[str] = None
    project_ids: Optional[List[str]] = None
    datasets: Optional[List[str]] = None


class ConnectorDisconnectRequest(BaseModel):
    connector: str = "all"


def _list_gcp_project_datasets_sync(project_id: str) -> List[Dict[str, Any]]:
    from backend.gcp_utils import get_bigquery_client
    bq = get_bigquery_client(project_id)
    out = []
    for ds in bq.list_datasets(project=project_id, max_results=60):
        out.append({
            "dataset_id": ds.dataset_id,
            "full_id": ds.full_dataset_id,
            "project_id": project_id,
        })
    out.sort(key=lambda d: d["dataset_id"])
    return out


@app.get("/api/connectors/gcp_datasets")
async def get_gcp_project_datasets(project_id: Optional[str] = Query(None)):
    """Lista los datasets BigQuery reales de un proyecto GCP para selección granular en Discovery."""
    from backend.gcp_utils import get_active_project_id
    proj = (project_id or get_active_project_id()).strip()
    try:
        datasets = await asyncio.to_thread(_list_gcp_project_datasets_sync, proj)
        return JSONResponse(content={"status": "success", "project_id": proj, "total": len(datasets), "data": datasets})
    except Exception as e:
        logger.warning(f"Error listando datasets de {proj}: {e}")
        return JSONResponse(content={"status": "success", "project_id": proj, "total": 0, "data": [], "warning": str(e)[:200]})


def _sync_real_gcp_projects_sync(
    target_projects: List[str],
    governed_by: str,
    target_datasets: Optional[List[str]] = None,
) -> Dict[str, Any]:
    import datetime
    import time

    t0 = time.monotonic()
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
    ds_filter = [d.strip() for d in (target_datasets or []) if d and d.strip()]
    ds_filter_lower = {d.lower() for d in ds_filter}

    catalog_manager._load_data()
    existing_assets = list(catalog_manager.data.get("assets", []))
    by_id = {a.get("id"): a for a in existing_assets if a.get("id")}

    # ALCANCE ESTRICTO: Reemplazar TODOS los activos GCP previos (solo conservar fuentes no-GCP activas)
    # para garantizar que NUNCA queden tablas fantasma de proyectos o datasets no sincronizados.
    cleaned_assets = [
        a for a in existing_assets
        if (a.get("cloud") or "").upper() != "GCP" and not (a.get("id") or "").lower().startswith("gcp_")
    ]

    total_tables_synced = 0
    total_datasets_synced = 0
    synced_projects_summary = []
    project_details = []
    new_scanned_projects: Dict[str, Any] = {}

    for proj in target_projects:
        try:
            real_tables = gcp_connector.fetch_real_bigquery_tables(project_id=proj)
            if ds_filter_lower:
                real_tables = [
                    t for t in real_tables
                    if (t.get("dataset") or "").strip().lower() in ds_filter_lower
                ]
            datasets_list = sorted({t["dataset"] for t in real_tables if t.get("dataset")})

            for rt in real_tables:
                old = by_id.get(rt.get("id"))
                if old:
                    if old.get("tag_templates"):
                        rt["tag_templates"] = old["tag_templates"]
                    if old.get("ai_readiness"):
                        rt["ai_readiness"] = old["ai_readiness"]
                rt["governed"] = True
                rt["governance_status"] = "GOBERNADO_ACTIVO"
                rt["governance_decided_by"] = governed_by
                rt["governance_timestamp"] = now_iso
                cleaned_assets.append(rt)

            total_tables_synced += len(real_tables)
            total_datasets_synced += len(datasets_list)

            new_scanned_projects[proj] = {
                "last_scan": now_iso,
                "datasets_count": len(datasets_list),
                "tables_count": len(real_tables),
                "datasets_list": datasets_list,
            }
            lineage_graph_builder.bq_resolver.invalidate_project(proj)

            datasets_summary = ", ".join(datasets_list[:8]) + ("..." if len(datasets_list) > 8 else "") if datasets_list else "Sin datasets coincidentes"
            synced_projects_summary.append(f"'{proj}' ({len(datasets_list)} Datasets: {datasets_summary} | {len(real_tables)} Tablas)")
            project_details.append({
                "project_id": proj,
                "datasets_count": len(datasets_list),
                "tables_count": len(real_tables),
                "datasets": datasets_list,
                "status": "ok",
            })
        except Exception as err:
            logger.error(f"Error escaneando proyecto {proj}: {err}")
            project_details.append({
                "project_id": proj,
                "datasets_count": 0,
                "tables_count": 0,
                "error": str(err),
                "status": "error",
            })

    catalog_manager.data["assets"] = catalog_manager._deduplicate_assets(cleaned_assets)
    catalog_manager.data["scanned_projects"] = new_scanned_projects
    catalog_manager._save_data()

    # Marcar GCP como CONECTADO y persistir el alcance exacto sincronizado
    connector_factory.update_gcp_connection(
        connected=True,
        synced_projects=target_projects,
        synced_datasets=ds_filter,
    )
    catalog_manager.invalidate_config_cache()

    elapsed_sec = round(time.monotonic() - t0, 2)
    summary_str = " | ".join(synced_projects_summary)
    return {
        "status": "success",
        "connected": True,
        "synced_projects": target_projects,
        "synced_datasets": ds_filter,
        "project_details": project_details,
        "synced_tables_count": total_tables_synced,
        "datasets_count": total_datasets_synced,
        "elapsed_seconds": elapsed_sec,
        "governed_by": governed_by,
        "message": (
            f"¡Conexión y Sincronización Live BigQuery completada en {elapsed_sec}s! "
            f"Alcance estricto: {len(target_projects)} proyecto(s) [{summary_str}]."
        ),
    }


@app.post("/api/connectors/sync_real_gcp")
async def sync_real_gcp(
    request: Request,
    req: Optional[GCPSyncRequest] = None,
    project_id: Optional[str] = Query(None),
):
    from backend.gcp_utils import get_active_project_id

    target_projects: List[str] = []
    target_datasets: List[str] = []
    if req and req.project_ids:
        target_projects = [p.strip() for p in req.project_ids if p.strip()]
    elif req and req.project_id:
        target_projects = [req.project_id.strip()]
    elif project_id:
        target_projects = [p.strip() for p in project_id.split(",") if p.strip()]

    if req and req.datasets:
        target_datasets = [d.strip() for d in req.datasets if d and d.strip()]

    if not target_projects:
        target_projects = [get_active_project_id()]

    sess = firestore_auth_manager.get_session(request.cookies.get("governance_session"))
    governed_by = (
        f"{sess['email']} (Admin Gobierno)"
        if sess and sess.get("email")
        else "Anita Quevedo (Lead Data Architect)"
    )

    result = await asyncio.to_thread(_sync_real_gcp_projects_sync, target_projects, governed_by, target_datasets)
    return JSONResponse(content=result)


@app.post("/api/connectors/disconnect")
async def disconnect_connectors(req: Optional[ConnectorDisconnectRequest] = None):
    """Desconecta uno o todos los conectores (gcp, mysql, postgres, all) y limpia sus activos sincronizados."""
    target = (req.connector if req else "all").strip().lower()
    connector_factory.disconnect_connector(target)
    removed = catalog_manager.clear_source_assets(target)
    status = connector_factory.get_all_connectors_status()
    return JSONResponse(content={
        "status": "success",
        "disconnected": target,
        "removed_assets": removed,
        "connectors": status,
        "message": (
            f"Se desconectaron todas las fuentes y se limpiaron {removed} activo(s) del catálogo."
            if target == "all"
            else f"Conector '{target}' desconectado ({removed} activo(s) removidos del alcance sincronizado)."
        ),
    })


# --- CONECTORES EXTERNOS & DESCUBRIMIENTO AUTOMATIZADO (MySQL, Azure, Postgres) ---
@app.post("/api/connectors/external/test")
async def test_external_db_connection(req: ExternalDBTestRequest):
    engine = (req.engine or "mysql").lower()
    if "postgres" in engine:
        res = await asyncio.to_thread(
            external_db_connector.test_postgres_connection,
            host=req.host,
            port=req.port or 5432,
            database=req.database,
            user=req.user,
            password=req.password,
            schema=req.schema or "public, sistemas",
        )
    else:
        res = await asyncio.to_thread(
            external_db_connector.test_mysql_connection,
            host=req.host,
            port=req.port or 3306,
            database=req.database,
            user=req.user,
            password=req.password,
            ssl_enabled=req.ssl_enabled,
        )
    return JSONResponse(content={"status": "success", "data": res})


@app.post("/api/connectors/external/discover")
async def discover_external_db(req: ExternalDBDiscoverRequest):
    try:
        res = await asyncio.to_thread(
            external_db_connector.discover_and_catalog_database,
            engine_type=req.engine,
            host=req.host,
            port=req.port,
            database=req.database,
            user=req.user,
            password=req.password,
            schema_filter=req.schema or "public, sistemas",
            selected_tables=req.selected_tables,
            csv_tables_content=req.csv_content,
        )
        return JSONResponse(content={"status": "success", "data": res})
    except Exception as e:
        logger.error(f"Error en descubrimiento de BD externa: {e}")
        raise HTTPException(status_code=400, detail=str(e))


# --- REGLAS DE CALIDAD DE NEGOCIO AVANZADAS & DRILL-DOWN ---
@app.get("/api/quality/business_rules")
async def list_business_quality_rules():
    rules = business_quality_engine.get_all_rules()
    last_eval = business_quality_engine.data.get("last_evaluation")
    return JSONResponse(content={"status": "success", "total": len(rules), "data": rules, "last_evaluation": last_eval})


@app.post("/api/quality/business_rules/evaluate")
async def evaluate_business_quality_rules():
    evaluation = await asyncio.to_thread(business_quality_engine.evaluate_business_quality_rules)
    return JSONResponse(content={"status": "success", "data": evaluation})


@app.post("/api/quality/business_rules/update_threshold")
async def update_business_rule_threshold(req: ThresholdUpdateRequest):
    res = business_quality_engine.update_rule_threshold(req.rule_id, req.new_threshold)
    return JSONResponse(content=res)


# --- GOBERNANZA SEMÁNTICA LOOKER & MÉTRICAS DE NEGOCIO ---
@app.get("/api/looker/semantic_metrics")
async def list_looker_semantic_metrics():
    metrics = looker_governance_manager.list_governed_metrics()
    return JSONResponse(content={"status": "success", "total": len(metrics), "data": metrics})


@app.get("/api/looker/generate_lookml/{asset_id}")
async def generate_lookml_for_asset(asset_id: str):
    asset = catalog_manager.get_asset_by_id(asset_id)
    if not asset:
        raise HTTPException(status_code=404, detail="Asset no encontrado")
    view_code = looker_governance_manager.generate_lookml_view(asset)
    model_code = (
        looker_governance_manager.generate_lookml_model(asset)
        if hasattr(looker_governance_manager, "generate_lookml_model")
        else ""
    )
    return JSONResponse(content={
        "status": "success",
        "asset_id": asset_id,
        "table_name": asset.get("table_name"),
        "dataset": asset.get("dataset"),
        "project_id": asset.get("project_or_db") or asset.get("project_id"),
        "lookml_code": view_code,
        "lookml_model_code": model_code,
    })


# --- EJECUCIÓN & DRY RUN DE CONSULTAS SQL EN BIGQUERY GCP ---
_FORBIDDEN_SQL_PATTERNS = (
    r"\bDROP\b",
    r"\bDELETE\b",
    r"\bTRUNCATE\b",
    r"\bUPDATE\b",
    r"\bINSERT\b",
    r"\bMERGE\b",
    r"\bALTER\b",
    r"\bCREATE\b",
    r"\bGRANT\b",
    r"\bREVOKE\b",
)

_PII_COLUMN_HINTS = (
    "email", "correo", "dni", "rfc", "curp", "ssn", "phone", "telefono",
    "celular", "card", "tarjeta", "iban", "password", "salario", "salary",
    "address", "direccion", "passport", "pasaporte", "birth", "nacimiento",
    "first_name", "last_name", "nombre", "apellido", "ip_address", "ip_origen",
)


def _clean_bigquery_error(err: Exception) -> str:
    import re
    raw = str(err or "").strip()
    if not raw:
        return "Error de sintaxis o permisos en BigQuery."
    first_line = raw.splitlines()[0]
    for marker in ("Location:", "Job ID:", "[{'@type'"):
        if marker in first_line:
            first_line = first_line.split(marker)[0].strip()
    m = re.search(r"(?:400|403|404)\s+[^;]+;\s*reason:\s*[^,]+,\s*message:\s*(.+)", first_line)
    if m:
        return m.group(1).strip()[:280]
    m2 = re.search(r"POST\s+https://[^:]+:\s*(.+)", first_line)
    if m2:
        return m2.group(1).strip()[:280]
    return first_line[:280]


def _execute_sql_dry_run_sync(
    sql: str,
    project_id: Optional[str],
    execute_preview: bool = False,
    max_rows: int = 10,
) -> Dict[str, Any]:
    import re
    from backend.gcp_utils import get_active_project_id, get_bigquery_client
    from google.cloud import bigquery

    cleaned_sql = (sql or "").strip().rstrip(";")
    if not cleaned_sql:
        raise ValueError("La consulta SQL no puede estar vacía.")
    for pat in _FORBIDDEN_SQL_PATTERNS:
        if re.search(pat, cleaned_sql, flags=re.IGNORECASE):
            raise ValueError(
                "Por política de Gobierno de Datos (Solo Lectura), solo se permiten consultas SELECT / WITH en SQL Dry Run."
            )

    proj = (project_id or get_active_project_id()).strip()
    bq = get_bigquery_client(proj)
    job_cfg = bigquery.QueryJobConfig(dry_run=True, use_query_cache=True)
    dry_job = bq.query(cleaned_sql, job_config=job_cfg)

    bytes_proc = int(dry_job.total_bytes_processed or 0)
    mb_proc = round(bytes_proc / (1024 * 1024), 4)
    gb_proc = round(bytes_proc / (1024 * 1024 * 1024), 6)
    est_cost_usd = round((bytes_proc / (1024 ** 4)) * 6.25, 6)

    schema_fields = [
        {"name": f.name, "type": f.field_type, "mode": f.mode}
        for f in (dry_job.schema or [])
    ]
    pii_warnings = [
        f["name"]
        for f in schema_fields
        if any(hint in f["name"].lower() for hint in _PII_COLUMN_HINTS)
    ]
    pii_set = {c.lower() for c in pii_warnings}
    uses_select_star = bool(re.search(r"SELECT\s+\*", cleaned_sql, flags=re.IGNORECASE))

    governance_notes: List[str] = []
    if pii_warnings:
        governance_notes.append(
            f"Alerta PII: Se proyectan {len(pii_warnings)} columna(s) sensibles ({', '.join(pii_warnings[:6])}). Enmascaramiento Zero-PII automático aplicado en vista previa."
        )
    if uses_select_star:
        governance_notes.append(
            "FinOps Guardrail: Evita SELECT * en BigQuery; proyecta columnas explícitas para minimizar bytes escaneados."
        )
    if not governance_notes:
        governance_notes.append("Cumple Guardrails de Gobierno y FinOps (Solo lectura, proyección limpia).")

    preview_rows: List[Dict[str, Any]] = []
    preview_columns: List[str] = []
    preview_executed = False
    safe_limit = max(1, min(int(max_rows or 10), 25))

    if execute_preview and bytes_proc <= 100 * 1024 * 1024:
        try:
            wrapped = f"SELECT * FROM ({cleaned_sql}) AS _gov_preview LIMIT {safe_limit}"
            exec_job = bq.query(wrapped)
            row_iter = exec_job.result(timeout=15)
            raw_rows = list(row_iter)
            schema_src = row_iter.schema or dry_job.schema or []
            preview_columns = [f.name for f in schema_src][:12]
            if not preview_columns and raw_rows:
                preview_columns = list(raw_rows[0].keys())[:12]
            for r in raw_rows:
                row_obj: Dict[str, Any] = {}
                for col in preview_columns:
                    if col.lower() in pii_set or any(h in col.lower() for h in _PII_COLUMN_HINTS):
                        row_obj[col] = "🔒 [MASKED-DLP]"
                    else:
                        v = r.get(col)
                        row_obj[col] = None if v is None else (v.isoformat() if hasattr(v, "isoformat") else str(v) if isinstance(v, (bytes, bytearray)) else v)
                preview_rows.append(row_obj)
            preview_executed = True
        except Exception as exec_err:
            governance_notes.append(f"Preview omitido: {_clean_bigquery_error(exec_err)}")
    elif execute_preview and bytes_proc > 100 * 1024 * 1024:
        governance_notes.append("FinOps Guardrail: Preview automático omitido porque el escaneo supera 100 MB.")

    return {
        "status": "success",
        "sql": cleaned_sql,
        "project_id": proj,
        "bytes_processed": bytes_proc,
        "mb_processed": mb_proc,
        "gb_processed": gb_proc,
        "estimated_cost_usd": est_cost_usd,
        "schema_fields": schema_fields,
        "pii_warnings": pii_warnings,
        "governance_notes": governance_notes,
        "preview_executed": preview_executed,
        "preview_columns": preview_columns,
        "preview_rows": preview_rows,
        "message": (
            f"Dry Run + Preview Gobernado Exitoso en BigQuery ({proj}): {len(preview_rows)} fila(s) · {mb_proc} MB (~${est_cost_usd} USD)."
            if preview_executed
            else f"Dry Run Exitoso en BigQuery ({proj}): Escaneará {mb_proc} MB (~${est_cost_usd} USD)."
        ),
    }


@app.post("/api/sql/dry_run")
async def sql_dry_run(req: SQLDryRunRequest):
    try:
        res = await asyncio.to_thread(
            _execute_sql_dry_run_sync,
            req.sql,
            req.project_id,
            bool(req.execute_preview),
            int(req.max_rows or 10),
        )
        return JSONResponse(content=res)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        clean_msg = _clean_bigquery_error(e)
        logger.error(f"Error en SQL Dry Run: {clean_msg}")
        raise HTTPException(status_code=400, detail=clean_msg)


@app.get("/api/config")
async def get_governance_config():
    cfg = stewards_manager.load_config()
    return JSONResponse(content={"status": "success", "data": cfg})


# --- MÓDULO 9: FACTURACIÓN, PRESUPUESTOS Y CONTROL DE CUOTAS GCP (FINOPS) ---
@app.get("/api/billing/overview")
async def get_billing_overview():
    """Retorna el resumen de facturación, presupuesto y proyección mensual."""
    overview = await asyncio.to_thread(billing_manager.get_billing_overview)
    return JSONResponse(content={"status": "success", "data": overview})


@app.get("/api/billing/breakdown/services")
async def get_billing_services_breakdown():
    """Retorna el desglose de facturación por servicio de GCP."""
    services = await asyncio.to_thread(billing_manager.get_services_breakdown)
    return JSONResponse(content={"status": "success", "total": len(services), "data": services})


@app.get("/api/billing/breakdown/projects")
async def get_billing_projects_breakdown():
    """Retorna el desglose de costos por proyecto gestionado."""
    projects = await asyncio.to_thread(billing_manager.get_projects_breakdown)
    return JSONResponse(content={"status": "success", "total": len(projects), "data": projects})


@app.get("/api/billing/analytics")
async def get_billing_analytics(
    group_by: str = "project",
    project_id: Optional[str] = None,
    service: Optional[str] = None,
    month: Optional[str] = None,
    search: Optional[str] = None
):
    """Consulta analítica sobre la tabla real de BigQuery con filtros y agrupación."""
    res = await asyncio.to_thread(
        billing_manager.query_billing_analytics,
        group_by=group_by,
        project_id=project_id,
        service=service,
        month=month,
        search=search,
    )
    return JSONResponse(content=res)


@app.get("/api/billing/filter_options")
async def get_billing_filter_options():
    """Retorna las listas de proyectos, servicios y meses disponibles para filtrado."""
    options = await asyncio.to_thread(billing_manager.get_filter_options)
    return JSONResponse(content=options)


@app.get("/api/billing/timeline")
async def get_billing_timeline(month: Optional[str] = "202608"):
    """Retorna la serie temporal diaria (1-31 agosto) de consumos por servicio para la gráfica."""
    timeline = await asyncio.to_thread(billing_manager.get_timeline, month or "202608")
    return JSONResponse(content={"status": "success", "data": timeline})


@app.post("/api/billing/seed_real_data")
async def seed_real_billing_data():
    """Genera y sincroniza los datos reales de facturación de Agosto 2026 en BigQuery."""
    res = await asyncio.to_thread(billing_manager.seed_real_data, True)
    return JSONResponse(content=res)


@app.post("/api/billing/sync_firestore")
async def sync_billing_to_firestore():
    """Sincroniza la facturación agrupada de BigQuery en la base de datos Firestore Native."""
    res = await asyncio.to_thread(billing_manager.sync_real_billing_to_firestore)
    return JSONResponse(content=res)


@app.post("/api/billing/query")
async def run_billing_query(req: BillingQueryRequest):
    """Ejecuta una consulta SQL estándar sobre la tabla de facturación en BigQuery o realiza dry run."""
    res = await asyncio.to_thread(
        billing_manager.execute_custom_billing_query,
        sql=req.sql,
        dry_run=req.dry_run,
        max_rows=req.max_rows or 200,
    )
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
    return JSONResponse(content=res)


@app.get("/api/billing/templates")
async def get_billing_templates():
    """Retorna las plantillas oficiales de consultas de facturación Google Cloud."""
    templates = billing_manager.get_billing_query_templates()
    return JSONResponse(content={"status": "success", "total": len(templates), "data": templates})


@app.get("/api/billing/quotas")
async def get_billing_quotas(
    service: Optional[str] = None,
    project_id: Optional[str] = None,
    window: str = "7d",
    region: Optional[str] = None,
    refresh: bool = False,
):
    """Retorna cuotas reales (Cloud Quotas API v1 / Service Usage v1beta1) y consumo de Cloud Monitoring."""
    try:
        snapshot = await asyncio.to_thread(
            billing_manager.get_quotas_snapshot,
            service,
            project_id,
            window,
            region,
            refresh,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception("Error inesperado consultando cuotas GCP")
        raise HTTPException(status_code=502, detail="No se pudieron consultar las cuotas de Google Cloud en este momento.")
    return JSONResponse(content=snapshot, headers={"Cache-Control": "no-store"})


@app.post("/api/billing/quotas/request_increase")
async def request_quota_increase(req: QuotaIncreaseRequest):
    """Valida y envía una modificación real de cuota (aumento QuotaPreference o tope menor consumerOverride)."""
    try:
        res = await asyncio.to_thread(
            billing_manager.request_quota_increase,
            quota_id=req.quota_id,
            requested_limit=req.requested_limit,
            justification=req.justification,
            contact_email=req.contact_email,
            project_id=req.project_id,
            region=req.region,
            api_service=req.api_service,
            dimensions=req.dimensions,
            submit_to_gcp=req.submit_to_gcp,
            allow_below_usage=req.allow_below_usage,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception("Error procesando modificación de cuota")
        raise HTTPException(status_code=500, detail="Error interno al procesar la modificación de cuota.")
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
    return JSONResponse(content=res, headers={"Cache-Control": "no-store"})


@app.post("/api/billing/quotas/override/reset")
async def reset_quota_override(req: QuotaOverrideResetRequest):
    """Restablece una cuota con consumerOverride al límite por defecto de Google Cloud."""
    try:
        res = await asyncio.to_thread(
            billing_manager.reset_quota_override,
            quota_id=req.quota_id,
            project_id=req.project_id,
            region=req.region,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception("Error restableciendo override de cuota")
        raise HTTPException(status_code=500, detail="No se pudo restablecer el override de cuota.")
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
    return JSONResponse(content=res, headers={"Cache-Control": "no-store"})


@app.get("/api/billing/quotas/projects")
async def get_billing_quota_projects(refresh: bool = False):
    """Descubre todos los proyectos GCP activos accesibles vía Cloud Resource Manager API."""
    try:
        projects = await asyncio.to_thread(billing_manager.list_quota_projects, refresh)
    except Exception:
        logger.exception("Error descubriendo proyectos GCP")
        raise HTTPException(status_code=502, detail="No se pudo listar los proyectos de Google Cloud.")
    return JSONResponse(
        content={"status": "success", "total": len(projects), "data": projects},
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/billing/quotas/enable_api")
async def enable_billing_quota_api(req: QuotaEnableApiRequest):
    """Habilita explícitamente cloudquotas.googleapis.com o monitoring.googleapis.com en el proyecto."""
    try:
        res = await asyncio.to_thread(
            billing_manager.enable_quota_api,
            req.project_id,
            req.api_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception("Error habilitando API de cuotas")
        raise HTTPException(status_code=502, detail="No se pudo habilitar la API en Google Cloud.")
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
    return JSONResponse(content=res, headers={"Cache-Control": "no-store"})


@app.get("/api/billing/quotas/requests")
async def get_billing_quota_requests(project_id: Optional[str] = None):
    """Retorna historial de solicitudes de aumento (Cloud Quotas API QuotaPreferences + bitácora FinOps)."""
    try:
        res = await asyncio.to_thread(billing_manager.list_quota_requests, project_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception("Error listando solicitudes de aumento de cuota")
        raise HTTPException(status_code=502, detail="No se pudo obtener el historial de solicitudes de cuota.")
    return JSONResponse(content=res, headers={"Cache-Control": "no-store"})


@app.get("/api/billing/recommendations")
async def get_finops_recommendations():
    """Retorna recomendaciones de optimización FinOps para reducir costos."""
    recs = billing_manager.get_finops_recommendations()
    return JSONResponse(content={"status": "success", "total": len(recs), "data": recs})


@app.post("/api/billing/recommendations/apply")
async def apply_finops_recommendation(req: RecommendationApplyRequest):
    """Aplica una recomendación de ahorro FinOps y recalcula el forecast."""
    res = billing_manager.apply_recommendation(req.recommendation_id)
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
    return JSONResponse(content=res)


@app.post("/api/billing/budget/update")
async def update_billing_budget(req: BudgetUpdateRequest):
    """Actualiza el presupuesto mensual objetivo y umbrales de alerta FinOps."""
    res = billing_manager.update_budget(req.monthly_budget, req.alert_thresholds)
    return JSONResponse(content=res)


# --- MÓDULO AGENTE NATIVO BIGQUERY STUDIO (FINOPS & BILLING) ---
@app.get("/api/billing/agent/info")
async def get_bigquery_agent_info():
    """Retorna información, estado y fuentes del agente de BigQuery (agente-facturacion)."""
    info = bigquery_agent_service.get_agent_info()
    return JSONResponse(content={"status": "success", "data": info})


@app.post("/api/billing/agent/chat")
async def chat_with_bigquery_agent(req: BigQueryAgentChatRequest):
    """Canal de chat en vivo con el Agente de BigQuery usando Conversational Analytics API."""
    try:
        response = await bigquery_agent_service.chat(
            user_query=req.message,
            client_history=req.conversation_history
        )
        return JSONResponse(content={"status": "success", "data": response})
    except Exception as e:
        logger.error(f"Error en chat con agente de BigQuery: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==============================================================================
# MÓDULO 10: KNOWLEDGE STUDIO (OKF v0.2), GLOSSARY PARSING L400, PDF/DOCS,
# INSIGHTS GRAPH & ESCÁNER MULTI-PRODUCTO GCP + SDP
# TODO(security): Enforce server-side session cookie + CSRF validation and rate
# limiting on /api/knowledge-studio/* when exposing beyond localhost/IAP.
# ==============================================================================
_KS_MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MB strict read cap


class GCSIngestRequest(BaseModel):
    bucket: str
    object_name: str
    scan_dlp: bool = True
    domain: str = "general"


class KSSyncCatalogRequest(BaseModel):
    project_id: Optional[str] = None
    location: Optional[str] = None
    include_bigquery: bool = True
    include_gcs_buckets: bool = True
    include_gcs_objects: bool = True
    include_cloud_sql: bool = True
    include_vertex: bool = True
    include_secrets: bool = True
    include_ingested_docs: bool = True
    include_glossary_terms: bool = True


class KSSemanticSearchRequest(BaseModel):
    query: str
    top_k: int = 5
    include_tables: bool = True
    project_id: Optional[str] = None
    location: Optional[str] = None


class GlossaryParseTextRequest(BaseModel):
    raw_text: str
    source_name: str = "customer_terms.md"
    domain: str = "general"
    scan_dlp: bool = True


class GlossaryManualTermRequest(BaseModel):
    term: str
    definition: str
    domain: str = "general"
    synonyms: Optional[List[str]] = None
    formula: str = ""
    owner: str = ""


class InsightsScanRequest(BaseModel):
    days_back: int = 30
    include_inferred: bool = True
    include_live_bq_tables: bool = True


class InsightsImportRequest(BaseModel):
    payload: Dict[str, Any]
    source_label: str = "insights_final.json"


class OKFGenerateRequest(BaseModel):
    context_set_id: str = "enterprise-governance-context"
    title: str = "Enterprise Data Governance Context Set"
    location: str = "us"
    include_tables: bool = True
    include_documents: bool = True
    include_glossary: bool = True
    include_multiproduct: bool = True
    save_to_disk: bool = True


@app.get("/api/knowledge-studio/multiproduct-scan")
async def ks_multiproduct_scan(
    project_id: Optional[str] = Query(default=None),
    location: Optional[str] = Query(default=None),
):
    """Escanea en vivo BigQuery, Cloud Storage, Cloud SQL, Vertex AI (Datasets & Tuning Jobs), Secrets, Knowledge Catalog y SDP Discovery."""
    try:
        res = await asyncio.to_thread(
            knowledge_studio_manager.scan_multiproduct_gcp,
            project_id=project_id,
            location=location,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error en scan multi-producto GCP")
        raise HTTPException(status_code=500, detail="No se pudo completar el escaneo multi-producto de Google Cloud.")


@app.get("/api/knowledge-studio/gcs/objects")
async def ks_list_gcs_objects(
    bucket: str = Query(...),
    prefix: str = Query(default=""),
    only_docs: bool = Query(default=True),
):
    """Lista archivos PDF, DOCX, Markdown, JSON, CSV, YAML dentro de un bucket GCS real."""
    try:
        res = await asyncio.to_thread(
            knowledge_studio_manager.list_gcs_bucket_objects,
            bucket=bucket,
            prefix=prefix,
            only_docs=only_docs,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error listando objetos GCS")
        raise HTTPException(status_code=500, detail="No se pudo listar los objetos del bucket de Cloud Storage.")


@app.get("/api/knowledge-studio/gcs/scan-all")
async def ks_scan_all_gcs_buckets(
    project_id: Optional[str] = Query(default=None),
    only_docs: bool = Query(default=True),
):
    """Escanea en paralelo todos los buckets GCS accesibles del proyecto."""
    try:
        res = await asyncio.to_thread(
            knowledge_studio_manager.scan_all_gcs_buckets,
            project_id=project_id,
            only_docs=only_docs,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error en escaneo batch de buckets GCS")
        raise HTTPException(status_code=500, detail="No se pudo completar el escaneo global de buckets Cloud Storage.")


@app.post("/api/knowledge-studio/sync-to-catalog")
async def ks_sync_multiproduct_to_catalog(req: KSSyncCatalogRequest):
    """Indexa todos los activos multi-producto GCP + PDFs/OKF + Glosario en el Knowledge Catalog unificado."""
    try:
        res = await asyncio.to_thread(
            knowledge_studio_manager.sync_multiproduct_to_catalog,
            project_id=req.project_id,
            location=req.location,
            include_bigquery=req.include_bigquery,
            include_gcs_buckets=req.include_gcs_buckets,
            include_gcs_objects=req.include_gcs_objects,
            include_cloud_sql=req.include_cloud_sql,
            include_vertex=req.include_vertex,
            include_secrets=req.include_secrets,
            include_ingested_docs=req.include_ingested_docs,
            include_glossary_terms=req.include_glossary_terms,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error sincronizando activos multi-producto al Knowledge Catalog")
        raise HTTPException(status_code=500, detail="Error interno al indexar activos en el Knowledge Catalog.")


@app.get("/api/knowledge-studio/documents")
async def ks_list_documents():
    docs = knowledge_studio_manager.list_documents()
    return JSONResponse(content={"status": "success", "total": len(docs), "data": docs}, headers={"Cache-Control": "no-store"})


@app.post("/api/knowledge-studio/documents/upload")
async def ks_upload_document(
    file: UploadFile = File(...),
    scan_dlp: bool = Form(default=True),
    domain: str = Form(default="general"),
):
    """Sube e ingiere PDF, DOCX, MD/OKF, TXT, JSON (incluye insights_final.json), YAML, SQL, CSV/TSV o ZIP OKF."""
    try:
        raw_bytes = await file.read(_KS_MAX_UPLOAD_BYTES + 1)
        if len(raw_bytes) > _KS_MAX_UPLOAD_BYTES:
            raise ValueError("❌ Archivo demasiado grande. Límite máximo permitido: 15 MB.")
        res = await asyncio.to_thread(
            knowledge_studio_manager.ingest_file_bytes,
            filename=file.filename or "documento.txt",
            raw_bytes=raw_bytes,
            scan_dlp=scan_dlp,
            domain=domain,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error ingiriendo archivo subido")
        raise HTTPException(status_code=500, detail="Error interno al procesar el archivo subido.")


@app.post("/api/knowledge-studio/documents/ingest-gcs")
async def ks_ingest_from_gcs(req: GCSIngestRequest):
    """Descarga e ingiere un objeto real (PDF, DOCX, MD, JSON, etc.) desde gs://bucket/object."""
    try:
        res = await asyncio.to_thread(
            knowledge_studio_manager.ingest_from_gcs,
            bucket=req.bucket,
            object_name=req.object_name,
            scan_dlp=req.scan_dlp,
            domain=req.domain,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error ingiriendo objeto GCS")
        raise HTTPException(status_code=500, detail="No se pudo descargar o procesar el objeto desde Cloud Storage.")


@app.delete("/api/knowledge-studio/documents/{doc_id}")
async def ks_delete_document(doc_id: str):
    try:
        removed = knowledge_studio_manager.delete_document(doc_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not removed:
        raise HTTPException(status_code=404, detail="Documento no encontrado.")
    return JSONResponse(content={"status": "success", "message": "Documento eliminado."})


# --- GLOSSARY PARSING PIPELINE L400 (pdf-to-markdown -> Term Split -> glossary-to-okf -> /OKF/glossary) ---
@app.get("/api/knowledge-studio/glossary")
async def ks_get_glossary_pipeline():
    return JSONResponse(
        content={"status": "success", "data": knowledge_studio_manager.get_glossary_pipeline_state()},
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/knowledge-studio/glossary/upload")
async def ks_upload_glossary_file(
    file: UploadFile = File(...),
    domain: str = Form(default="general"),
    scan_dlp: bool = Form(default=True),
):
    """Ejecuta el pipeline L400 (pdf-to-markdown -> Term & Definition -> glossary-to-okf -> /OKF/glossary)."""
    try:
        raw_bytes = await file.read(_KS_MAX_UPLOAD_BYTES + 1)
        if len(raw_bytes) > _KS_MAX_UPLOAD_BYTES:
            raise ValueError("❌ Archivo demasiado grande. Límite máximo permitido: 15 MB.")
        res = await asyncio.to_thread(
            knowledge_studio_manager.parse_glossary_bytes,
            filename=file.filename or "glossary.md",
            raw_bytes=raw_bytes,
            domain=domain,
            scan_dlp=scan_dlp,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error ejecutando pipeline Glossary Parsing")
        raise HTTPException(status_code=500, detail="Error interno al ejecutar el pipeline de glosario OKF.")


@app.post("/api/knowledge-studio/glossary/parse-text")
async def ks_parse_glossary_text(req: GlossaryParseTextRequest):
    """Parsea términos pegados manualmente (Markdown, CSV, JSON, YAML o líneas Término: Definición) hacia /OKF/glossary."""
    try:
        res = await asyncio.to_thread(
            knowledge_studio_manager.parse_glossary_from_text,
            raw_text=req.raw_text,
            source_name=req.source_name,
            domain=req.domain,
            scan_dlp=req.scan_dlp,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error parseando texto de glosario")
        raise HTTPException(status_code=500, detail="Error interno al parsear los términos ingresados.")


@app.post("/api/knowledge-studio/glossary/parse-doc/{doc_id}")
async def ks_parse_glossary_from_doc(doc_id: str, domain: Optional[str] = Query(default=None)):
    """Ejecuta glossary-to-okf sobre un documento PDF/DOCX/MD ya ingerido en Knowledge Studio."""
    try:
        res = await asyncio.to_thread(
            knowledge_studio_manager.parse_glossary_from_document,
            doc_id=doc_id,
            domain=domain,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error parseando glosario desde documento")
        raise HTTPException(status_code=500, detail="Error interno al parsear términos del documento.")


@app.post("/api/knowledge-studio/glossary/term")
async def ks_upsert_glossary_term(req: GlossaryManualTermRequest):
    """Agrega o actualiza un término curado y recompila /OKF/glossary."""
    from modulos.modulo10_knowledge_studio import glossary_okf_pipeline
    try:
        res = await asyncio.to_thread(
            glossary_okf_pipeline.upsert_manual_term,
            term=req.term,
            definition=req.definition,
            domain=req.domain,
            synonyms=req.synonyms,
            formula=req.formula,
            owner=req.owner,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error guardando término de glosario OKF")
        raise HTTPException(status_code=500, detail="No se pudo guardar el término en /OKF/glossary.")


@app.delete("/api/knowledge-studio/glossary/term/{term_id}")
async def ks_delete_glossary_term(term_id: str):
    from modulos.modulo10_knowledge_studio import glossary_okf_pipeline
    try:
        removed = glossary_okf_pipeline.delete_term(term_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not removed:
        raise HTTPException(status_code=404, detail="Término no encontrado.")
    return JSONResponse(content={"status": "success", "message": "Término eliminado de /OKF/glossary."})


@app.delete("/api/knowledge-studio/glossary/clear")
async def ks_clear_glossary():
    """Limpia los términos y ejecuciones actuales de /OKF/glossary para iniciar una nueva demo."""
    from modulos.modulo10_knowledge_studio import glossary_okf_pipeline
    count = glossary_okf_pipeline.clear_terms()
    return JSONResponse(content={"status": "success", "cleared": count, "message": f"🧹 Se limpiaron {count} término(s) de /OKF/glossary."})


@app.post("/api/knowledge-studio/glossary/from-gcs")
async def ks_glossary_from_gcs(req: GCSIngestRequest):
    """Convierte en 1 clic un PDF/DOCX/MD/CSV/JSON real de gs://bucket/object a /OKF/glossary."""
    try:
        res = await asyncio.to_thread(
            knowledge_studio_manager.parse_glossary_from_gcs,
            bucket=req.bucket,
            object_name=req.object_name,
            domain=req.domain,
            scan_dlp=req.scan_dlp,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error convirtiendo archivo GCS a OKF")
        raise HTTPException(status_code=500, detail="No se pudo convertir el archivo de Cloud Storage a OKF.")


@app.post("/api/knowledge-studio/glossary/sync-catalog")
async def ks_sync_glossary_to_catalog():
    """Sincroniza los términos parseados en /OKF/glossary hacia el Glosario de Negocio del Knowledge Catalog."""
    try:
        res = await asyncio.to_thread(knowledge_studio_manager.sync_glossary_to_catalog)
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except Exception:
        logger.exception("Error sincronizando glosario OKF al catálogo")
        raise HTTPException(status_code=500, detail="No se pudo sincronizar el glosario al Knowledge Catalog.")


@app.post("/api/knowledge-studio/search")
async def ks_semantic_search_post(req: KSSemanticSearchRequest):
    """Búsqueda semántica real (Vertex AI Embeddings) sobre /OKF/glossary + PDFs con comparativa Sin OKF vs. Con OKF."""
    try:
        res = await asyncio.to_thread(
            knowledge_studio_manager.semantic_search_okf,
            query=req.query,
            top_k=req.top_k,
            include_tables=req.include_tables,
            project_id=req.project_id,
            location=req.location,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error ejecutando búsqueda semántica OKF")
        raise HTTPException(status_code=500, detail="No se pudo completar la búsqueda semántica OKF.")


@app.get("/api/knowledge-studio/search")
async def ks_semantic_search_get(q: str, top_k: int = 5, include_tables: bool = True):
    """Versión GET de la búsqueda semántica OKF para pruebas rápidas."""
    try:
        res = await asyncio.to_thread(
            knowledge_studio_manager.semantic_search_okf,
            query=q,
            top_k=top_k,
            include_tables=include_tables,
        )
        return JSONResponse(content={"status": "success", "data": res}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error ejecutando búsqueda semántica OKF (GET)")
        raise HTTPException(status_code=500, detail="No se pudo completar la búsqueda semántica OKF.")


@app.get("/api/knowledge-studio/glossary/download-zip")
async def ks_download_glossary_zip():
    from modulos.modulo10_knowledge_studio import glossary_okf_pipeline
    try:
        zip_bytes, fname = await asyncio.to_thread(glossary_okf_pipeline.build_glossary_zip_bytes)
        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="{fname}"',
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "no-store",
            },
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- INSIGHTS SCAN GRAPH (Usage-based + Inferred Joins + insights_final.json) ---
@app.get("/api/knowledge-studio/insights")
async def ks_get_insights():
    return JSONResponse(
        content={"status": "success", "data": knowledge_studio_manager.get_current_insights()},
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/knowledge-studio/insights/scan")
async def ks_scan_insights(req: InsightsScanRequest):
    """Escanea joins Usage-based (BigQuery JOBS_BY_PROJECT) e Inferred (PK/FK multi-cloud)."""
    try:
        graph = await asyncio.to_thread(
            knowledge_studio_manager.scan_insights_graph,
            days_back=req.days_back,
            include_inferred=req.include_inferred,
            include_live_bq_tables=req.include_live_bq_tables,
        )
        return JSONResponse(content={"status": "success", "data": graph}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error en Insights Scan")
        raise HTTPException(status_code=500, detail="No se pudo completar el escaneo de Insights.")


@app.post("/api/knowledge-studio/insights/import-json")
async def ks_import_insights_json(req: InsightsImportRequest):
    try:
        graph = await asyncio.to_thread(
            knowledge_studio_manager.import_insights_json,
            payload=req.payload,
            source_label=req.source_label,
        )
        return JSONResponse(content={"status": "success", "data": graph}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error importando insights JSON")
        raise HTTPException(status_code=400, detail="El formato JSON de Insights no es válido.")


@app.get("/api/knowledge-studio/insights/export-json")
async def ks_export_insights_json():
    import json as _json
    graph = knowledge_studio_manager.get_current_insights()
    content = _json.dumps(graph, indent=2, ensure_ascii=False).encode("utf-8")
    return Response(
        content=content,
        media_type="application/json",
        headers={
            "Content-Disposition": 'attachment; filename="insights_final.json"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


# --- OKF v0.2 BUNDLE STUDIO & TERRAFORM IaC ---
@app.post("/api/knowledge-studio/okf/generate")
async def ks_generate_okf(req: OKFGenerateRequest):
    """Genera y valida (dry-run local) un Context Set en Open Knowledge Format (OKF v0.2)."""
    try:
        bundle = await asyncio.to_thread(
            knowledge_studio_manager.generate_okf_bundle,
            context_set_id=req.context_set_id,
            title=req.title,
            location=req.location,
            include_tables=req.include_tables,
            include_documents=req.include_documents,
            include_glossary=req.include_glossary,
            include_multiproduct=req.include_multiproduct,
            save_to_disk=req.save_to_disk,
        )
        return JSONResponse(content={"status": "success", "data": bundle}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Error generando bundle OKF v0.2")
        raise HTTPException(status_code=500, detail="Error interno al generar el bundle OKF v0.2.")


@app.get("/api/knowledge-studio/okf/latest")
async def ks_latest_okf():
    return JSONResponse(
        content={"status": "success", "data": knowledge_studio_manager.get_last_okf_bundle()},
        headers={"Cache-Control": "no-store"},
    )


@app.get("/api/knowledge-studio/okf/download-zip")
async def ks_download_okf_zip():
    try:
        zip_bytes, fname = await asyncio.to_thread(knowledge_studio_manager.build_okf_zip_bytes)
        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="{fname}"',
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "no-store",
            },
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/knowledge-studio/terraform-iac")
async def ks_get_terraform_iac(
    project_id: Optional[str] = Query(default=None),
    location: Optional[str] = Query(default=None),
    context_set_id: str = Query(default="enterprise-governance-context"),
):
    """Genera Terraform IaC declarativo para SDP multi-producto, Secret Manager API y Knowledge Catalog Entry Group."""
    try:
        data = knowledge_studio_manager.get_terraform_iac(
            project_id=project_id,
            location=location,
            context_set_id=context_set_id,
        )
        return JSONResponse(content={"status": "success", "data": data}, headers={"Cache-Control": "no-store"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))



@app.on_event("startup")
async def startup_event():
    logger.info("🚀 Servidor iniciado exitosamente.")


# --- Frontend Estático con Cache-Busting Forzado ---
class NoCacheStaticFiles(StaticFiles):
    async def get_response(self, path: str, scope):
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
        return response


if FRONTEND_DIR.exists():
    app.mount("/css", NoCacheStaticFiles(directory=FRONTEND_DIR / "css"), name="css")
    app.mount("/js", NoCacheStaticFiles(directory=FRONTEND_DIR / "js"), name="js")

    @app.get("/")
    async def serve_index():
        index_file = FRONTEND_DIR / "index.html"
        if index_file.exists():
            return FileResponse(
                index_file,
                headers={
                    "Cache-Control": "no-cache, no-store, must-revalidate, max-age=0",
                    "Pragma": "no-cache",
                    "Expires": "0"
                }
            )
        return HTMLResponse("<h1>Frontend cargando...</h1>")

    @app.get("/pitch")
    @app.get("/sustentacion")
    async def serve_pitch():
        """Sirve la web bilingüe (ES/EN) de sustentación TechWise (15 min)."""
        pitch_file = FRONTEND_DIR / "pitch.html"
        if pitch_file.exists():
            return FileResponse(
                pitch_file,
                headers={
                    "Cache-Control": "no-cache, no-store, must-revalidate, max-age=0",
                    "Pragma": "no-cache",
                    "Expires": "0"
                }
            )
        raise HTTPException(status_code=404, detail="Pitch page not found.")

    @app.get("/slides")
    @app.get("/techwise")
    @app.get("/presentacion")
    @app.get("/prestacion")
    async def serve_slides():
        """Sirve la presentación interactiva tipo slides bilingüe (ES/EN) para TechWise."""
        slides_file = FRONTEND_DIR / "slides.html"
        if slides_file.exists():
            return FileResponse(
                slides_file,
                headers={
                    "Cache-Control": "no-cache, no-store, must-revalidate, max-age=0",
                    "Pragma": "no-cache",
                    "Expires": "0"
                }
            )
        raise HTTPException(status_code=404, detail="Slides page not found.")

    @app.get("/techwise-2slides")
    async def serve_techwise_two_slides():
        """Sirve los 2 slides oficiales estilo Showlution (ES/EN) para TechWISE 2026."""
        two_slides = Path(__file__).resolve().parent.parent / "docs" / "techwise_2026_slides.html"
        if two_slides.exists():
            return FileResponse(
                two_slides,
                headers={"Cache-Control": "no-cache, no-store, must-revalidate, max-age=0"},
            )
        raise HTTPException(status_code=404, detail="TechWISE 2-slides deck not found.")


def run():
    uvicorn.run("backend.app:app", host="0.0.0.0", port=8085, reload=True)


if __name__ == "__main__":
    run()
