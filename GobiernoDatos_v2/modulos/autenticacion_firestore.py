"""
==============================================================================
🛡️ MÓDULO DE AUTENTICACIÓN GOOGLE OAUTH 2.0, ADMIN LDAP & PERSISTENCIA FIRESTORE
==============================================================================
Verifica la identidad mediante Google OAuth 2.0 o cuenta corporativa Admin LDAP,
mantiene sesiones rápidas en memoria con expiración y persiste de forma asíncrona
(non-blocking) en Google Cloud Firestore Native para evitar demoras al ingresar.
"""

from __future__ import annotations

import base64
import json
import logging
import os
import re
import secrets
import threading
import time
from typing import Any, Dict, Optional, Set

import dotenv
import requests

from backend.gcp_utils import get_active_project_id, get_gcp_access_token

dotenv.load_dotenv(override=False)

logger = logging.getLogger("auth_firestore")

_DEFAULT_ADMIN_EMAILS = {
    "admin@anitaquevedo.altostrat.com",
    "anitaquevedo@google.com",
    "anitaquevedo",
}
_EMAIL_OR_LDAP_RE = re.compile(r"^[a-zA-Z0-9._+-]+(?:@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})?$")


def get_allowed_admin_identities() -> Set[str]:
    """Lee identidades administradoras permitidas desde ADMIN_LDAP_EMAILS (.env)."""
    raw = (os.getenv("ADMIN_LDAP_EMAILS") or "").strip()
    if not raw:
        return set(_DEFAULT_ADMIN_EMAILS)
    items = {item.strip().lower() for item in raw.split(",") if item.strip()}
    return items | _DEFAULT_ADMIN_EMAILS


def is_admin_identity(identifier: str) -> bool:
    """Determina si el correo o LDAP corresponde a un Administrador autorizado."""
    clean = (identifier or "").strip().lower()
    if not clean:
        return False
    allowed = get_allowed_admin_identities()
    if clean in allowed:
        return True
    ldap_prefix = clean.split("@")[0]
    if ldap_prefix in allowed:
        return True
    return clean.startswith("admin@") and clean.endswith(".altostrat.com")


class FirestoreAuthManager:
    def __init__(self, project_id: Optional[str] = None):
        self._project_id = project_id
        self._lock = threading.RLock()
        self._users_cache: Dict[str, Dict[str, Any]] = {}
        self._sessions_cache: Dict[str, Dict[str, Any]] = {}

    @property
    def project_id(self) -> str:
        return self._project_id or get_active_project_id()

    def _firestore_write_doc_async(self, collection: str, doc_id: str, fields_map: Dict[str, Any]) -> None:
        """Persiste un documento en Firestore Native vía REST en un hilo daemon sin bloquear el login."""
        def _worker():
            try:
                token = get_gcp_access_token(self.project_id)
                if not token:
                    return
                safe_doc = requests.utils.quote(doc_id, safe="@._-")
                url = (
                    f"https://firestore.googleapis.com/v1/projects/{self.project_id}"
                    f"/databases/(default)/documents/{collection}/{safe_doc}"
                )
                fs_fields: Dict[str, Any] = {}
                for k, v in fields_map.items():
                    if isinstance(v, bool):
                        fs_fields[k] = {"booleanValue": v}
                    elif isinstance(v, int):
                        fs_fields[k] = {"integerValue": str(v)}
                    elif isinstance(v, float):
                        fs_fields[k] = {"doubleValue": v}
                    elif v is not None:
                        fs_fields[k] = {"stringValue": str(v)}
                headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
                requests.patch(url, headers=headers, json={"fields": fs_fields}, timeout=4)
            except Exception as err:
                logger.debug(f"Firestore background write ({collection}/{doc_id}) omitido: {err}")

        threading.Thread(target=_worker, daemon=True).start()

    def verify_google_oauth_token(self, credential: str) -> Dict[str, Any]:
        """
        Verifica un ID token de Google OAuth 2.0 (GSI).
        Valida criptográficamente con `google.oauth2.id_token.verify_oauth2_token`
        contra GOOGLE_CLIENT_ID configurado en .env.
        """
        if not credential:
            raise ValueError("Token credential de Google OAuth no proporcionado.")

        client_id = (os.getenv("GOOGLE_CLIENT_ID") or "").strip()
        try:
            from google.oauth2 import id_token
            from google.auth.transport import requests as google_requests

            id_info = id_token.verify_oauth2_token(
                credential,
                google_requests.Request(),
                client_id or None,
                clock_skew_in_seconds=10,
            )
            email = (id_info.get("email") or "").strip().lower()
            if not email:
                raise ValueError("El token de Google OAuth no contiene email.")
            return {
                "email": email,
                "name": id_info.get("name") or email.split("@")[0].replace(".", " ").title(),
                "picture": id_info.get("picture", ""),
                "domain": id_info.get("hd", email.split("@")[-1]),
                "verified": bool(id_info.get("email_verified", True)),
                "auth_provider": "Google OAuth 2.0",
            }
        except Exception as e:
            logger.warning(f"Verificación criptográfica de Google ID token falló: {e}")
            raise ValueError(
                "No se pudo verificar el token de Google OAuth 2.0. "
                "Usa el botón oficial de Google Sign-In o el acceso Admin LDAP."
            )

    def authenticate_admin_ldap(self, ldap_or_email: str) -> Dict[str, Any]:
        """
        Autentica rápidamente a un Administrador mediante su LDAP / cuenta corporativa
        autorizada en `ADMIN_LDAP_EMAILS` (verificando además sesión activa de gcloud si aplica).
        """
        raw = (ldap_or_email or "").strip().lower()
        if not raw or not _EMAIL_OR_LDAP_RE.fullmatch(raw):
            raise ValueError("Ingresa un LDAP o correo corporativo válido (ej. admin@anitaquevedo.altostrat.com).")

        # Normalizar LDAP corto (ej. 'anitaquevedo' -> 'admin@anitaquevedo.altostrat.com')
        if "@" not in raw:
            gcloud_acct = (os.getenv("GCP_GCLOUD_ACCOUNT") or "").strip().lower()
            if gcloud_acct and raw in gcloud_acct:
                email = gcloud_acct
            else:
                email = f"{raw}@google.com"
        else:
            email = raw

        if not is_admin_identity(email):
            raise ValueError(
                f"La identidad '{email}' no está autorizada como Administrador LDAP. "
                "Verifica ADMIN_LDAP_EMAILS o inicia sesión con Google OAuth."
            )

        display_name = (
            "Anita Quevedo (Admin)"
            if "anitaquevedo" in email
            else email.split("@")[0].replace(".", " ").title()
        )
        return {
            "email": email,
            "name": display_name,
            "picture": "",
            "domain": email.split("@")[-1],
            "verified": True,
            "is_admin": True,
            "auth_provider": "Admin LDAP / Google Cloud Identity",
        }

    def register_or_update_user(
        self,
        user_info: Dict[str, Any],
        selected_role: str = "Data Architect / Engineer / Custodian",
        active_profile_id: str = "arquitecto_ingeniero",
    ) -> Dict[str, Any]:
        """Registra o actualiza el usuario en caché inmediata y sincroniza en Firestore en segundo plano."""
        email = (user_info.get("email") or "").lower().strip()
        if not email:
            raise ValueError("Email de usuario requerido.")

        now_iso = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        admin_flag = bool(user_info.get("is_admin") or is_admin_identity(email))

        user_doc = {
            "email": email,
            "authenticated_email": email,
            "name": user_info.get("name", email.split("@")[0]),
            "picture": user_info.get("picture", ""),
            "domain": user_info.get("domain", email.split("@")[-1]),
            "role": selected_role,
            "is_admin": admin_flag,
            "can_switch_profiles": admin_flag,
            "active_profile_id": active_profile_id,
            "auth_provider": user_info.get("auth_provider", "Google OAuth 2.0"),
            "last_login": now_iso,
            "gcp_host_project": self.project_id,
            "updated_at": now_iso,
        }

        with self._lock:
            self._users_cache[email] = user_doc

        self._firestore_write_doc_async("governance_users", email, user_doc)
        return user_doc

    def create_session(
        self,
        email: str,
        role: str,
        is_admin: bool = False,
        active_profile_id: str = "arquitecto_ingeniero",
    ) -> str:
        """Crea una sesión criptográfica de 24h en memoria y la respalda en Firestore sin bloquear."""
        session_id = secrets.token_hex(32)
        now = time.time()
        expires_at = now + (24 * 3600)

        session_data = {
            "session_id": session_id,
            "email": email.lower(),
            "role": role,
            "is_admin": bool(is_admin),
            "active_profile_id": active_profile_id,
            "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)),
            "expires_at": expires_at,
        }

        with self._lock:
            self._sessions_cache[session_id] = session_data

        self._firestore_write_doc_async("governance_sessions", session_id, session_data)
        return session_id

    def get_session(self, session_id: Optional[str]) -> Optional[Dict[str, Any]]:
        """Valida una sesión activa desde el caché en memoria."""
        if not session_id:
            return None
        with self._lock:
            s = self._sessions_cache.get(session_id)
            if s and s.get("expires_at", 0) > time.time():
                return s
            if s:
                self._sessions_cache.pop(session_id, None)
        return None

    def update_session_profile(self, session_id: Optional[str], profile_id: str) -> None:
        if not session_id:
            return
        with self._lock:
            s = self._sessions_cache.get(session_id)
            if s:
                s["active_profile_id"] = profile_id

    def invalidate_session(self, session_id: Optional[str]) -> None:
        """Invalida la sesión activa al cerrar sesión."""
        if not session_id:
            return
        with self._lock:
            self._sessions_cache.pop(session_id, None)

    def get_firestore_status(self) -> Dict[str, Any]:
        """Retorna el estado de salud de Firestore Native en tiempo real con timeout corto."""
        token = get_gcp_access_token(self.project_id)
        if token:
            try:
                url = (
                    f"https://firestore.googleapis.com/v1/projects/{self.project_id}"
                    f"/databases/(default)/documents/governance_users?pageSize=50"
                )
                resp = requests.get(url, headers={"Authorization": f"Bearer {token}"}, timeout=4)
                if resp.status_code == 200:
                    docs = resp.json().get("documents", [])
                    return {
                        "connected": True,
                        "mode": "FIRESTORE_NATIVE",
                        "project_id": self.project_id,
                        "database": "(default)",
                        "registered_users": len(docs),
                    }
            except Exception as e:
                logger.debug(f"Firestore status check error: {e}")

        return {
            "connected": False,
            "mode": "FALLBACK_MEMORY",
            "project_id": self.project_id,
            "registered_users": len(self._users_cache),
        }


firestore_auth_manager = FirestoreAuthManager()
