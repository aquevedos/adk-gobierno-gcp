"""GCP Client Utility Helper for Real Data Governance Executions on Google Cloud Platform.

Implements thread-safe credential and SDK client caching so every BigQuery,
Dataplex, Cloud DLP, Lineage, and Firestore call executes in milliseconds
without spawning `gcloud` repeatedly or failing with RefreshError.
"""

from __future__ import annotations

import datetime
import logging
import os
import re
import subprocess
import threading
import time
from typing import Dict, Optional, Tuple

import dotenv
import google.auth
import google.auth.transport.requests
from google.cloud import bigquery, datacatalog_v1, dataplex_v1, dlp_v2
from google.cloud.datacatalog_lineage_v1 import LineageClient
from google.oauth2.credentials import Credentials

dotenv.load_dotenv(override=False)

logger = logging.getLogger("gcp_utils")

DEFAULT_PROJECT_ID = os.getenv("GCP_HOST_PROJECT_ID") or os.getenv("GCP_PROJECT_ID") or "gobiernodatos"
DEFAULT_LOCATION = os.getenv("GCP_LOCATION", "us-central1")

_EMAIL_RE = re.compile(r"^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
_TOKEN_TTL_SECONDS = 40 * 60  # Refresh cached gcloud access tokens every 40 minutes

_cred_lock = threading.Lock()
_cached_creds: Optional[Credentials] = None
_cached_creds_expiry: float = 0.0
_cached_creds_account: str = ""
_cached_active_project: Optional[str] = None

_client_lock = threading.Lock()
_bq_clients: Dict[str, bigquery.Client] = {}
_dlp_clients: Dict[str, dlp_v2.DlpServiceClient] = {}
_dc_clients: Dict[str, datacatalog_v1.DataCatalogClient] = {}
_lineage_clients: Dict[str, LineageClient] = {}
_dataplex_clients: Dict[str, dataplex_v1.DataplexServiceClient] = {}


def _build_gcloud_env() -> Dict[str, str]:
    env = dict(os.environ)
    existing = env.get("CLOUDSDK_METRICS_ENVIRONMENT", "").strip()
    if "datacloud." not in existing:
        env["CLOUDSDK_METRICS_ENVIRONMENT"] = f"{existing} datacloud.antigravity".strip()
    return env


def _fetch_gcloud_access_token(account: Optional[str] = None) -> Optional[str]:
    """Fetches a fresh OAuth2 access token using gcloud CLI for a validated account."""
    cmd = ["gcloud", "auth", "print-access-token"]
    clean_acct = (account or "").strip()
    if clean_acct:
        if not _EMAIL_RE.fullmatch(clean_acct):
            logger.warning("Cuenta GCP_GCLOUD_ACCOUNT con formato inválido omitida.")
            return None
        cmd.append(f"--account={clean_acct}")

    try:
        token = subprocess.check_output(
            cmd,
            text=True,
            stderr=subprocess.DEVNULL,
            timeout=10,
            env=_build_gcloud_env(),
        ).strip()
        if token and len(token) > 20:
            return token
    except Exception as err:
        logger.debug(f"gcloud print-access-token ({clean_acct or 'default'}) falló: {err}")
    return None


class GcloudRefreshableCredentials(Credentials):
    """OAuth2 Credentials backed by `gcloud auth print-access-token` with auto-refresh.

    Prevents `google.auth.exceptions.RefreshError` when SDK clients inspect
    `expiry`, clone credentials via `with_quota_project()`, or trigger `refresh()`.
    """

    def __init__(
        self,
        token: Optional[str] = None,
        account: Optional[str] = None,
        quota_project_id: Optional[str] = None,
        **kwargs,
    ):
        super().__init__(token=token, quota_project_id=quota_project_id, **kwargs)
        self._gcloud_account = (account or "").strip()
        self.expiry = datetime.datetime.utcnow() + datetime.timedelta(seconds=_TOKEN_TTL_SECONDS)

    def with_quota_project(self, quota_project_id: Optional[str]) -> "GcloudRefreshableCredentials":
        creds = GcloudRefreshableCredentials(
            token=self.token,
            account=self._gcloud_account,
            quota_project_id=quota_project_id,
        )
        creds.expiry = self.expiry
        return creds

    def refresh(self, request):  # noqa: ARG002 - signature required by google-auth
        new_token = _fetch_gcloud_access_token(self._gcloud_account)
        if not new_token:
            raise RuntimeError(
                f"No se pudo renovar el token de GCP para la cuenta '{self._gcloud_account or 'default'}'."
            )
        self.token = new_token
        self.expiry = datetime.datetime.utcnow() + datetime.timedelta(seconds=_TOKEN_TTL_SECONDS)


def invalidate_gcp_cache() -> None:
    """Clears cached credentials and clients (e.g., when active project changes)."""
    global _cached_creds, _cached_creds_expiry, _cached_active_project
    with _cred_lock:
        _cached_creds = None
        _cached_creds_expiry = 0.0
        _cached_active_project = None
    with _client_lock:
        _bq_clients.clear()
        _dlp_clients.clear()
        _dc_clients.clear()
        _lineage_clients.clear()
        _dataplex_clients.clear()


def get_active_project_id() -> str:
    """Obtiene el ID del proyecto GCP configurado o activo en .env / config."""
    global _cached_active_project
    project_id = (os.getenv("GCP_HOST_PROJECT_ID") or os.getenv("GCP_PROJECT_ID") or "").strip()
    if project_id:
        _cached_active_project = project_id
        return project_id

    if _cached_active_project:
        return _cached_active_project

    try:
        res = subprocess.check_output(
            ["gcloud", "config", "get-value", "project"],
            text=True,
            stderr=subprocess.DEVNULL,
            timeout=5,
            env=_build_gcloud_env(),
        ).strip()
        if res and "(" not in res:
            _cached_active_project = res
            return res
    except Exception:
        pass
    return DEFAULT_PROJECT_ID


def get_active_location() -> str:
    """Obtiene la región GCP activa configurada en .env."""
    return (os.getenv("GCP_LOCATION") or DEFAULT_LOCATION or "us-central1").strip()


def get_gcp_credentials(project_id: Optional[str] = None, force_refresh: bool = False) -> Optional[Credentials]:
    """Obtiene credenciales válidas y cacheadas de GCP (Cloud Run ADC o cuenta gcloud admin)."""
    global _cached_creds, _cached_creds_expiry, _cached_creds_account

    acct = (os.getenv("GCP_GCLOUD_ACCOUNT") or "").strip()
    now = time.monotonic()

    with _cred_lock:
        if (
            not force_refresh
            and _cached_creds is not None
            and now < _cached_creds_expiry
            and _cached_creds_account == acct
        ):
            return _cached_creds

        # 1. Entorno Cloud Run / GCE / GKE: ADC nativo de la cuenta de servicio
        if os.getenv("K_SERVICE"):
            try:
                creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
                _cached_creds = creds
                _cached_creds_expiry = now + _TOKEN_TTL_SECONDS
                _cached_creds_account = acct
                return creds
            except Exception as e:
                logger.warning(f"ADC en Cloud Run falló: {e}")
                return None

        # 2. Si se definió explícitamente GCP_GCLOUD_ACCOUNT (ej. admin@anitaquevedo.altostrat.com),
        #    usarla primero para evitar fallos 401 con ADC expirado o cuenta corporativa sin permisos Argolis.
        if acct:
            token = _fetch_gcloud_access_token(acct)
            if token:
                creds = GcloudRefreshableCredentials(
                    token=token,
                    account=acct,
                    quota_project_id=project_id or get_active_project_id(),
                )
                _cached_creds = creds
                _cached_creds_expiry = now + _TOKEN_TTL_SECONDS
                _cached_creds_account = acct
                logger.info(f"🔑 Credenciales GCP cacheadas activas para '{acct}'.")
                return creds

        # 3. Intentar ADC nativo local
        try:
            creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
            if creds:
                auth_req = google.auth.transport.requests.Request()
                creds.refresh(auth_req)
                _cached_creds = creds
                _cached_creds_expiry = now + _TOKEN_TTL_SECONDS
                _cached_creds_account = acct
                return creds
        except Exception as e:
            logger.debug(f"google.auth.default local no disponible: {e}")

        # 4. Fallback CLI gcloud cuenta activa por defecto
        token = _fetch_gcloud_access_token(None)
        if token:
            creds = GcloudRefreshableCredentials(
                token=token,
                account=None,
                quota_project_id=project_id or get_active_project_id(),
            )
            _cached_creds = creds
            _cached_creds_expiry = now + _TOKEN_TTL_SECONDS
            _cached_creds_account = acct
            return creds

    raise RuntimeError(
        "No se pudieron obtener credenciales válidas de GCP. "
        "Ejecuta 'gcloud auth login' o configura GCP_GCLOUD_ACCOUNT en .env."
    )


def get_gcp_access_token(project_id: Optional[str] = None, force_refresh: bool = False) -> Optional[str]:
    """Retorna un Bearer Access Token válido desde el caché de credenciales GCP."""
    try:
        creds = get_gcp_credentials(project_id=project_id, force_refresh=force_refresh)
        if not creds:
            return None
        if not getattr(creds, "token", None) or getattr(creds, "expired", False):
            auth_req = google.auth.transport.requests.Request()
            creds.refresh(auth_req)
        return creds.token
    except Exception as err:
        logger.warning(f"No se pudo obtener access token GCP: {err}")
        return None


def get_bigquery_client(project_id: Optional[str] = None) -> bigquery.Client:
    """Retorna un cliente cacheado de Google Cloud BigQuery."""
    proj = (project_id or get_active_project_id()).strip()
    creds = get_gcp_credentials(proj)
    with _client_lock:
        cached = _bq_clients.get(proj)
        if cached is not None and getattr(cached, "_credentials", None) is creds:
            return cached
        client = bigquery.Client(credentials=creds, project=proj)
        _bq_clients[proj] = client
        return client


def get_dlp_client(project_id: Optional[str] = None) -> dlp_v2.DlpServiceClient:
    """Retorna un cliente cacheado de Google Cloud Sensitive Data Protection (Cloud DLP)."""
    proj = (project_id or get_active_project_id()).strip()
    creds = get_gcp_credentials(proj)
    with _client_lock:
        cached = _dlp_clients.get(proj)
        if cached is not None:
            return cached
        client = dlp_v2.DlpServiceClient(credentials=creds, client_options={"quota_project_id": proj})
        _dlp_clients[proj] = client
        return client


def get_datacatalog_client(project_id: Optional[str] = None) -> datacatalog_v1.DataCatalogClient:
    """Retorna un cliente cacheado de Google Cloud Data Catalog."""
    proj = (project_id or get_active_project_id()).strip()
    creds = get_gcp_credentials(proj)
    with _client_lock:
        cached = _dc_clients.get(proj)
        if cached is not None:
            return cached
        client = datacatalog_v1.DataCatalogClient(credentials=creds, client_options={"quota_project_id": proj})
        _dc_clients[proj] = client
        return client


def get_lineage_client(project_id: Optional[str] = None) -> LineageClient:
    """Retorna un cliente cacheado de Data Catalog Lineage API."""
    proj = (project_id or get_active_project_id()).strip()
    creds = get_gcp_credentials(proj)
    with _client_lock:
        cached = _lineage_clients.get(proj)
        if cached is not None:
            return cached
        client = LineageClient(credentials=creds, client_options={"quota_project_id": proj})
        _lineage_clients[proj] = client
        return client


def get_dataplex_client(project_id: Optional[str] = None) -> dataplex_v1.DataplexServiceClient:
    """Retorna un cliente cacheado de Google Cloud Dataplex."""
    proj = (project_id or get_active_project_id()).strip()
    creds = get_gcp_credentials(proj)
    with _client_lock:
        cached = _dataplex_clients.get(proj)
        if cached is not None:
            return cached
        client = dataplex_v1.DataplexServiceClient(credentials=creds, client_options={"quota_project_id": proj})
        _dataplex_clients[proj] = client
        return client
