"""Real-Time Google Cloud Quotas & Consumption Telemetry Service (Módulo 9 - FinOps).

Integrates strictly with real Google Cloud APIs (never fabricates consumption):
1. Primary limits source: Cloud Quotas API v1 (`cloudquotas.googleapis.com/v1`)
   - Returns authoritative `QuotaInfo` limits, `isFixed`, `quotaIncreaseEligibility`,
     `refreshInterval`, multi-region `dimensionsInfos`, and live `quotaPreferences`.
2. Automatic live fallback limits source: Service Usage API v1beta1
   (`serviceusage.googleapis.com/v1beta1/.../consumerQuotaMetrics`) when
   `cloudquotas.googleapis.com` is not yet enabled on the target project.
3. Consumption telemetry sources:
   - Cloud Monitoring API v3 (`serviceruntime.googleapis.com/quota/allocation/usage`,
     `serviceruntime.googleapis.com/quota/rate/net_usage`,
     `serviceruntime.googleapis.com/quota/exceeded`).
   - Compute Engine API v1 (`compute/v1/projects/{project}` & `/regions/{region}`)
     for exact authoritative allocation usage on Compute quotas.
4. Quota increase requests:
   - Submits real `QuotaPreference` resources via Cloud Quotas API v1 when enabled.
   - Records verifiable governance audit tickets in Firestore / local audit store
     (never simulates auto-approval) along with ready-to-run Terraform HCL
     (`google_cloud_quotas_quota_preference`) and `gcloud beta quotas` commands.
"""

from __future__ import annotations

import datetime
import json
import logging
import os
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote, urlparse

import requests

from backend.gcp_utils import get_active_project_id, get_gcp_credentials

logger = logging.getLogger("quota_service")

DB_FILE = Path(__file__).parent.parent.parent / "config" / "billing_governance_db.json"

# Strict validation patterns (SSRF / path injection prevention)
PROJECT_ID_RE = re.compile(r"^[a-z][a-z0-9-]{4,28}[a-z0-9]$")
REGION_RE = re.compile(r"^(global|us|eu|[a-z]{2,16}-[a-z0-9]{2,16}[0-9](?:-[a-z])?)$")
EMAIL_RE = re.compile(r"^[^@\s<>\"']+@[^@\s<>\"']+\.[^@\s<>\"']+$")
ALLOWED_CONSOLE_HOSTS = {
    "console.cloud.google.com",
    "cloud.google.com",
    "support.google.com",
    "docs.cloud.google.com",
}

CACHE_TTL_SECONDS = 300  # 5 minutes
MAX_PAGES_PER_SERVICE = 8
MAX_QUOTAS_PER_SERVICE = 500
MONITORING_MAX_PAGES = 5

WINDOW_SECONDS: Dict[str, int] = {
    "1h": 3600,
    "24h": 86400,
    "7d": 7 * 86400,
}

# Allow-listed Google Cloud services tracked in the Data Governance Hub
TRACKED_SERVICES: List[Dict[str, str]] = [
    {
        "key": "bigquery",
        "api_service": "bigquery.googleapis.com",
        "label": "BigQuery",
        "short_label": "bigquery",
        "accent": "blue",
    },
    {
        "key": "run",
        "api_service": "run.googleapis.com",
        "label": "Cloud Run",
        "short_label": "run",
        "accent": "sky",
    },
    {
        "key": "compute",
        "api_service": "compute.googleapis.com",
        "label": "Compute Engine",
        "short_label": "compute",
        "accent": "green",
    },
    {
        "key": "dlp",
        "api_service": "dlp.googleapis.com",
        "label": "Cloud DLP (SDP)",
        "short_label": "dlp",
        "accent": "red",
    },
    {
        "key": "dataplex",
        "api_service": "dataplex.googleapis.com",
        "label": "Dataplex",
        "short_label": "dataplex",
        "accent": "purple",
    },
    {
        "key": "aiplatform",
        "api_service": "aiplatform.googleapis.com",
        "label": "Vertex AI",
        "short_label": "vertex-ai",
        "accent": "amber",
    },
    {
        "key": "firestore",
        "api_service": "firestore.googleapis.com",
        "label": "Firestore",
        "short_label": "firestore",
        "accent": "peach",
    },
    {
        "key": "storage",
        "api_service": "storage.googleapis.com",
        "label": "Cloud Storage",
        "short_label": "storage",
        "accent": "teal",
    },
]

SERVICE_BY_API = {s["api_service"]: s for s in TRACKED_SERVICES}
SERVICE_BY_KEY = {s["key"]: s for s in TRACKED_SERVICES}

# Map Compute Engine API v1 uppercase quota names -> Service Usage / Cloud Quotas metric suffixes
COMPUTE_METRIC_ALIASES: Dict[str, str] = {
    "SSD_TOTAL_GB": "ssd_total_storage",
    "DISKS_TOTAL_GB": "disks_total_storage",
    "LOCAL_SSD_TOTAL_GB": "local_ssd_total_storage",
    "IN_USE_ADDRESSES": "in_use_addresses",
    "STATIC_ADDRESSES": "static_addresses",
    "STATIC_BYOIP_ADDRESSES": "static_byoip_addresses",
    "GLOBAL_INTERNAL_ADDRESSES": "global_internal_addresses",
    "INTERNAL_ADDRESSES": "internal_addresses",
    "CPUS": "cpus",
    "CPUS_ALL_REGIONS": "cpus_all_regions",
    "PREEMPTIBLE_CPUS": "preemptible_cpus",
    "NETWORKS": "networks",
    "SUBNETWORKS": "subnetworks",
    "FIREWALLS": "firewalls",
    "ROUTES": "routes",
    "ROUTERS": "routers",
    "IMAGES": "images",
    "SNAPSHOTS": "snapshots",
    "INSTANCES": "instances",
    "INSTANCE_GROUPS": "instance_groups",
    "INSTANCE_GROUP_MANAGERS": "instance_group_managers",
    "INSTANCE_TEMPLATES": "instance_templates",
    "FORWARDING_RULES": "forwarding_rules",
    "INTERNAL_FORWARDING_RULES": "internal_forwarding_rules",
    "TARGET_POOLS": "target_pools",
    "TARGET_INSTANCES": "target_instances",
    "TARGET_HTTP_PROXIES": "target_http_proxies",
    "TARGET_HTTPS_PROXIES": "target_https_proxies",
    "URL_MAPS": "url_maps",
    "BACKEND_SERVICES": "backend_services",
    "HEALTH_CHECKS": "health_checks",
    "SECURITY_POLICIES": "security_policies",
    "SSL_CERTIFICATES": "ssl_certificates",
    "VPN_TUNNELS": "vpn_tunnels",
    "VPN_GATEWAYS": "vpn_gateways",
    "EXTERNAL_VPN_GATEWAYS": "external_vpn_gateways",
    "INTERCONNECTS": "interconnects",
    "REGIONAL_AUTOSCALERS": "regional_autoscalers",
    "AUTOSCALERS": "autoscalers",
    "COMMITMENTS": "commitments",
    "RESERVATIONS": "reservations",
    "N2_CPUS": "n2_cpus",
    "N2D_CPUS": "n2d_cpus",
    "C2_CPUS": "c2_cpus",
    "C2D_CPUS": "c2d_cpus",
    "C3_CPUS": "c3_cpus",
    "E2_CPUS": "e2_cpus",
    "T2D_CPUS": "t2d_cpus",
    "M1_CPUS": "m1_cpus",
    "M2_CPUS": "m2_cpus",
    "A2_CPUS": "a2_cpus",
    "G2_CPUS": "g2_cpus",
}

INELIGIBILITY_REASON_ES: Dict[str, str] = {
    "NO_VALID_BILLING_ACCOUNT": "El proyecto requiere una cuenta de facturación activa y válida.",
    "NOT_SUPPORTED": "Cuota fija o del sistema no elegible para aumento vía API.",
    "NOT_ENOUGH_USAGE_HISTORY": "Historial de consumo insuficiente para solicitar ampliación automática.",
    "OTHER": "No elegible actualmente; revisar detalles en la consola de Google Cloud.",
    "INELIGIBILITY_REASON_UNSPECIFIED": "No elegible para ampliación automática.",
}

ACRONYM_TOKENS = {
    "api": "API",
    "apis": "APIs",
    "bq": "BigQuery",
    "byoip": "BYOIP",
    "cpu": "CPU",
    "cpus": "CPUs",
    "vcpu": "vCPU",
    "vcpus": "vCPUs",
    "db": "DB",
    "deid": "De-identification",
    "dlp": "DLP",
    "dns": "DNS",
    "gb": "GB",
    "gcs": "GCS",
    "gpu": "GPU",
    "gpus": "GPUs",
    "grpc": "gRPC",
    "http": "HTTP",
    "https": "HTTPS",
    "iam": "IAM",
    "id": "ID",
    "ids": "IDs",
    "ip": "IP",
    "ips": "IPs",
    "ipv4": "IPv4",
    "ipv6": "IPv6",
    "kms": "KMS",
    "llm": "LLM",
    "mb": "MB",
    "ml": "ML",
    "nat": "NAT",
    "nvme": "NVMe",
    "pii": "PII",
    "psc": "PSC",
    "qps": "QPS",
    "ram": "RAM",
    "rep": "REP",
    "rpc": "RPC",
    "sdp": "SDP",
    "sql": "SQL",
    "ssd": "SSD",
    "ssl": "SSL",
    "tb": "TB",
    "tcp": "TCP",
    "tls": "TLS",
    "tpu": "TPU",
    "tpus": "TPUs",
    "ttl": "TTL",
    "udp": "UDP",
    "uri": "URI",
    "url": "URL",
    "vm": "VM",
    "vms": "VMs",
    "vpc": "VPC",
    "vpn": "VPN",
    "infotype": "InfoType",
    "infotypes": "InfoTypes",
    "bigquery": "BigQuery",
    "dataplex": "Dataplex",
    "firestore": "Firestore",
}

INT64_UNLIMITED_THRESHOLD = 9_000_000_000_000_000_000


def _utcnow_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _safe_int_or_float(value: Any) -> Optional[float]:
    if value is None or value == "":
        return None
    try:
        num = float(value)
        if num.is_integer():
            return int(num)
        return num
    except (TypeError, ValueError):
        return None


def _is_unlimited_value(value: Optional[float]) -> bool:
    if value is None:
        return False
    return value < 0 or value >= INT64_UNLIMITED_THRESHOLD


def _sanitize_external_url(url: Optional[str], fallback: str) -> str:
    if not url or not isinstance(url, str):
        return fallback
    candidate = url.strip()
    try:
        parsed = urlparse(candidate)
        if parsed.scheme == "https" and parsed.hostname in ALLOWED_CONSOLE_HOSTS:
            return candidate
    except Exception:
        pass
    return fallback


def _escape_hcl_string(value: str) -> str:
    cleaned = (value or "").replace("\r", " ").replace("\n", " ").strip()
    cleaned = cleaned.replace("\\", "\\\\").replace('"', '\\"').replace("${", "$${").replace("%{", "%%{")
    return cleaned


def _escape_shell_single(value: str) -> str:
    cleaned = (value or "").replace("\r", " ").replace("\n", " ").strip()
    return "'" + cleaned.replace("'", "'\"'\"'") + "'"


def _format_number(val: float, max_decimals: int = 2) -> str:
    if abs(val - round(val)) < 1e-9:
        return f"{int(round(val)):,}"
    if abs(val) >= 100:
        formatted = f"{val:,.1f}"
    else:
        formatted = f"{val:,.{max_decimals}f}"
    if "." in formatted:
        formatted = formatted.rstrip("0").rstrip(".")
    return formatted


def parse_refresh_interval(
    refresh_interval: Optional[str] = None,
    limit_unit: Optional[str] = None,
    metric_name: str = "",
) -> Tuple[Optional[str], str]:
    """Return normalized `(interval_key, short_suffix)` e.g. `('minute', '/min')`."""
    ri = (refresh_interval or "").strip().lower()
    lu = (limit_unit or "").strip().lower()

    if ri in {"minute", "1m", "60s", "min"} or "/min" in lu:
        return "minute", "/min"
    if ri in {"day", "1d", "86400s", "d"} or "/d/" in lu or lu.endswith("/d") or "/day" in lu:
        return "day", "/día"
    if ri in {"hour", "1h", "3600s", "h"} or "/h/" in lu or lu.endswith("/h") or "/hour" in lu:
        return "hour", "/h"
    if ri in {"100 seconds", "100s"} or "/100s" in lu:
        return "100s", "/100s"
    if ri in {"10 seconds", "10s"} or "/10s" in lu:
        return "10s", "/10s"
    if ri in {"second", "1s", "s"} or "/s/" in lu or lu.endswith("/s"):
        return "second", "/s"
    if ri in {"month", "30d"} or "/mo" in lu:
        return "month", "/mes"
    if ri:
        return ri, f"/{ri}"

    # Fallback check in limit_unit like "1/600s/{project}"
    m = re.search(r"/(\d+s)(?:/|$)", lu)
    if m:
        return m.group(1), f"/{m.group(1)}"

    low_m = metric_name.lower()
    if low_m.endswith("_per_minute"):
        return "minute", "/min"
    if low_m.endswith("_per_day"):
        return "day", "/día"
    return None, ""


def parse_scope_label(limit_unit: Optional[str], dimensions: Optional[List[str]] = None) -> str:
    """Return a crisp Spanish scope label for a quota's enforcement boundary."""
    lu = (limit_unit or "").lower()
    dims = [d.lower() for d in (dimensions or [])]
    if "{user}" in lu or "user" in dims:
        if "{region}" in lu or "region" in dims:
            return "Región / Usuario"
        return "Proyecto / Usuario"
    if "{zone}" in lu or "zone" in dims:
        return "Zonal"
    if "{region}" in lu or "region" in dims:
        return "Regional"
    if "{location}" in lu or "location" in dims:
        return "Ubicación"
    if "model" in dims or "base_model" in dims:
        return "Por modelo"
    return "Global · Proyecto"


def _infer_count_unit_noun(metric_name: str, display_name: str, quota_type: str) -> str:
    text = f"{metric_name} {display_name}".lower()
    if "vcpu" in text:
        return "vCPUs"
    if re.search(r"\bcpus?\b|_cpus", text):
        return "vCPUs"
    if re.search(r"\bgpus?\b|_gpus|nvidia", text):
        return "GPUs"
    if re.search(r"\btpus?\b|_tpus", text):
        return "TPUs"
    if "token" in text:
        return "tokens"
    if "request" in text or "solicitud" in text or quota_type == "RATE" and "byte" not in text and "second" not in text:
        if "quer" in text:
            return "queries"
        if "job" in text:
            return "jobs"
        if "write" in text and "row" in text:
            return "filas"
        if "operation" in text:
            return "ops"
        if "request" in text or "call" in text or "read" in text or "list" in text or "get" in text:
            return "req"
    if "concurrent" in text and "quer" in text:
        return "queries"
    if "instance" in text:
        return "instancias"
    if "bucket" in text:
        return "buckets"
    if "firewall" in text:
        return "reglas"
    if "subnetwork" in text:
        return "subredes"
    if "network" in text:
        return "redes"
    if "router" in text:
        return "routers"
    if "disk" in text and "count" in text:
        return "discos"
    if "snapshot" in text:
        return "snapshots"
    if "address" in text or "_ip" in text:
        return "IPs"
    if "slot" in text:
        return "slots"
    if "connection" in text:
        return "conexiones"
    if "dataset" in text:
        return "datasets"
    if "table" in text:
        return "tablas"
    if "service" in text:
        return "servicios"
    if "database" in text:
        return "bases"
    if "job" in text:
        return "jobs"
    return "unidades"


def format_quota_value(
    value: Optional[float],
    raw_metric_unit: Optional[str] = None,
    raw_limit_unit: Optional[str] = None,
    refresh_suffix: str = "",
    metric_name: str = "",
    display_name: str = "",
    quota_type: str = "ALLOCATION",
) -> Tuple[str, str, str]:
    """Format a raw UCUM quota number into crisp, human-readable text.

    Avoids ugly artifacts such as `100.000 By`, `5 G By`, or `300 M By`.

    Returns:
        `(short_value, unit_label, full_formatted)` e.g.:
        - `5000000000`, `By`, `/min` -> `("5 GB", "GB/min", "5 GB/min")`
        - `100000`, `By`, `/min`     -> `("100 KB", "KB/min", "100 KB/min")`
        - `600`, `1`, `/min`         -> `("600", "req/min", "600 req/min")`
        - `-1`, `1`, ``              -> `("Sin límite", "∞", "Sin límite")`
    """
    if value is None:
        return "—", "", "—"
    if _is_unlimited_value(value):
        return "Sin límite", "∞", "Sin límite"

    mu = (raw_metric_unit or "").strip()
    lu = (raw_limit_unit or "").strip()
    base_token = mu.split("/", 1)[0].strip() if mu else ""
    if not base_token and lu:
        first_lu = lu.split("/", 1)[0].strip()
        if first_lu not in {"1", ""}:
            base_token = first_lu

    # Clean UCUM annotations like "1{requests}" or "By{bytes}"
    base_clean = re.sub(r"\{[^}]*\}", "", base_token).strip()

    # Handle byte units cleanly (SI base-1000 for By/KBy/MBy/GBy/TBy, binary 1024 for KiBy/MiBy/GiBy/TiBy)
    si_byte_scales = {
        "By": 1,
        "B": 1,
        "byte": 1,
        "bytes": 1,
        "kBy": 1_000,
        "KBy": 1_000,
        "KB": 1_000,
        "MBy": 1_000_000,
        "MByte": 1_000_000,
        "MB": 1_000_000,
        "GBy": 1_000_000_000,
        "GByte": 1_000_000_000,
        "GB": 1_000_000_000,
        "TBy": 1_000_000_000_000,
        "TByte": 1_000_000_000_000,
        "TB": 1_000_000_000_000,
        "PBy": 1_000_000_000_000_000,
        "PB": 1_000_000_000_000_000,
    }
    iec_byte_scales = {
        "KiBy": 1024,
        "KiB": 1024,
        "MiBy": 1024**2,
        "MiB": 1024**2,
        "GiBy": 1024**3,
        "GiB": 1024**3,
        "TiBy": 1024**4,
        "TiB": 1024**4,
        "PiBy": 1024**5,
        "PiB": 1024**5,
    }

    if base_clean in si_byte_scales or (
        base_clean in {"", "1"} and ("_bytes" in metric_name.lower() or metric_name.lower().endswith("bytes"))
    ):
        scale = si_byte_scales.get(base_clean, 1)
        total_bytes = float(value) * scale
        if total_bytes == 0:
            unit = f"B{refresh_suffix}"
            return "0 B", unit, f"0 {unit}"
        units = [("PB", 1e15), ("TB", 1e12), ("GB", 1e9), ("MB", 1e6), ("KB", 1e3), ("B", 1.0)]
        for sym, factor in units:
            if abs(total_bytes) >= factor:
                scaled = total_bytes / factor
                num_str = _format_number(scaled)
                unit = f"{sym}{refresh_suffix}"
                return f"{num_str} {sym}", unit, f"{num_str} {unit}"

    if base_clean in iec_byte_scales:
        scale = iec_byte_scales[base_clean]
        total_bytes = float(value) * scale
        if total_bytes == 0:
            unit = f"B{refresh_suffix}"
            return "0 B", unit, f"0 {unit}"
        units = [
            ("PiB", 1024.0**5),
            ("TiB", 1024.0**4),
            ("GiB", 1024.0**3),
            ("MiB", 1024.0**2),
            ("KiB", 1024.0),
            ("B", 1.0),
        ]
        for sym, factor in units:
            if abs(total_bytes) >= factor:
                scaled = total_bytes / factor
                num_str = _format_number(scaled)
                unit = f"{sym}{refresh_suffix}"
                return f"{num_str} {sym}", unit, f"{num_str} {unit}"

    # Handle Compute storage metrics expressed as GB without explicit UCUM byte unit
    if base_clean in {"", "1"} and any(
        k in metric_name.lower() for k in ("_total_storage", "_storage_gb", "_disk_gb")
    ):
        gb_val = float(value)
        if gb_val >= 1000 and gb_val % 1000 == 0:
            num_str = _format_number(gb_val / 1000.0)
            unit = f"TB{refresh_suffix}"
            return f"{num_str} TB", unit, f"{num_str} {unit}"
        num_str = _format_number(gb_val)
        unit = f"GB{refresh_suffix}"
        return f"{num_str} GB", unit, f"{num_str} {unit}"

    # Time units
    if base_clean in {"s", "sec", "second", "seconds"}:
        num_str = _format_number(float(value))
        unit = f"s{refresh_suffix}"
        return f"{num_str} s", unit, f"{num_str} {unit}"
    if base_clean in {"ms", "millisecond", "milliseconds"}:
        num_str = _format_number(float(value))
        unit = f"ms{refresh_suffix}"
        return f"{num_str} ms", unit, f"{num_str} {unit}"
    if base_clean in {"m", "min", "minute", "minutes"}:
        num_str = _format_number(float(value))
        unit = f"min{refresh_suffix}"
        return f"{num_str} min", unit, f"{num_str} {unit}"

    # Compact huge counts (e.g. 10,000,000,000 tokens/min)
    num_f = float(value)
    noun = _infer_count_unit_noun(metric_name, display_name, quota_type)
    unit_label = f"{noun}{refresh_suffix}" if refresh_suffix else noun

    if abs(num_f) >= 1_000_000_000:
        short = f"{_format_number(num_f / 1_000_000_000)}B"
    elif abs(num_f) >= 1_000_000:
        short = f"{_format_number(num_f / 1_000_000)}M"
    else:
        short = _format_number(num_f)

    return short, unit_label, f"{short} {unit_label}".strip()


def beautify_quota_name(
    quota_display_name: Optional[str],
    metric_display_name: Optional[str],
    quota_id: str,
    metric_name: str,
) -> str:
    """Produce a clean, human-readable quota title that never forces mid-word breaks."""
    for candidate in (quota_display_name, metric_display_name):
        c = (candidate or "").strip()
        if c and " " in c and not c.startswith("projects/"):
            # Clean redundant leading "Number of " for snappier cards while preserving clarity
            cleaned = re.sub(r"\s+", " ", c)
            return cleaned[0].upper() + cleaned[1:]

    raw = (quota_display_name or metric_display_name or quota_id or metric_name.split("/")[-1] or "Cuota GCP").strip()
    if "/" in raw:
        raw = raw.split("/")[-1]

    # Split snake_case, kebab-case, and CamelCase boundaries while keeping acronyms intact
    spaced = raw.replace("_", " ").replace("-", " ")
    spaced = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", spaced)
    spaced = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", spaced)
    spaced = re.sub(r"\s+", " ", spaced).strip()

    words = spaced.split(" ")
    formatted_words: List[str] = []
    lowercase_connectors = {"per", "of", "in", "for", "to", "and", "or", "by", "on", "the", "a", "an", "with", "without"}
    for idx, word in enumerate(words):
        low = word.lower()
        if low in ACRONYM_TOKENS:
            formatted_words.append(ACRONYM_TOKENS[low])
        elif idx > 0 and low in lowercase_connectors:
            formatted_words.append(low)
        else:
            formatted_words.append(word[:1].upper() + word[1:].lower() if word.islower() or word.isupper() else word)

    return " ".join(formatted_words) or raw


def build_quota_id_from_service_usage(metric: str, limit_name: str) -> str:
    """Derive a clean identifier similar to Cloud Quotas `quotaId` for Service Usage limits."""
    suffix = metric.split("/")[-1] if "/" in metric else metric
    parts = [p for p in re.split(r"[^a-zA-Z0-9]+", suffix) if p]
    camel = "".join(p[:1].upper() + p[1:] for p in parts)
    limit_clean = limit_name.strip("/").replace("{", "").replace("}", "")
    limit_parts = [p for p in re.split(r"[^a-zA-Z0-9]+", limit_clean) if p]
    if limit_parts:
        limit_map = {"min": "PerMinute", "d": "PerDay", "h": "PerHour", "s": "PerSecond", "100s": "Per100s"}
        tail = "".join(limit_map.get(p.lower(), p[:1].upper() + p[1:]) for p in limit_parts if p.lower() != "project")
        if tail and tail.lower() not in camel.lower():
            return f"{camel}{tail}"
    return camel or suffix


def generate_terraform_snippet(
    project_id: str,
    api_service: str,
    quota_id: str,
    preferred_value: int,
    dimensions: Optional[Dict[str, str]] = None,
    contact_email: str = "finops@empresa.com",
    justification: str = "Ampliación de capacidad operativa gobernada vía FinOps Hub",
) -> str:
    """Generate a copyable, HCL-safe `google_cloud_quotas_quota_preference` resource block."""
    safe_res_name = re.sub(r"[^a-z0-9_]", "_", f"{api_service.split('.')[0]}_{quota_id}".lower())
    safe_res_name = re.sub(r"_+", "_", safe_res_name).strip("_")[:48] or "quota_pref"
    if not safe_res_name[0].isalpha():
        safe_res_name = f"q_{safe_res_name}"

    pref_id = re.sub(r"[^a-z0-9-]", "-", f"{api_service.split('.')[0]}-{quota_id}".lower())
    pref_id = re.sub(r"-+", "-", pref_id).strip("-")[:55] or "quota-pref"

    dims_block = ""
    if dimensions:
        dim_lines = [
            f'    "{_escape_hcl_string(str(k))}" = "{_escape_hcl_string(str(v))}"'
            for k, v in sorted(dimensions.items())
            if v and str(v).lower() != "global"
        ]
        if dim_lines:
            dims_block = "  dimensions = {\n" + "\n".join(dim_lines) + "\n  }\n"

    return (
        f'resource "google_cloud_quotas_quota_preference" "{safe_res_name}" {{\n'
        f'  parent              = "projects/{_escape_hcl_string(project_id)}/locations/global"\n'
        f'  name                = "{_escape_hcl_string(pref_id)}"\n'
        f'  service             = "{_escape_hcl_string(api_service)}"\n'
        f'  quota_id            = "{_escape_hcl_string(quota_id)}"\n'
        f"{dims_block}"
        f'  contact_email       = "{_escape_hcl_string(contact_email)}"\n'
        f'  justification       = "{_escape_hcl_string(justification)}"\n'
        f"\n"
        f"  quota_config {{\n"
        f"    preferred_value = {int(preferred_value)}\n"
        f"  }}\n"
        f"}}\n"
    )


def generate_gcloud_command(
    project_id: str,
    api_service: str,
    quota_id: str,
    preferred_value: int,
    dimensions: Optional[Dict[str, str]] = None,
    contact_email: str = "finops@empresa.com",
    justification: str = "Ampliación de capacidad operativa",
) -> str:
    """Generate a shell-safe `gcloud beta quotas preferences create` command."""
    parts = [
        "gcloud beta quotas preferences create",
        f"--project={_escape_shell_single(project_id)}",
        f"--service={_escape_shell_single(api_service)}",
        f"--quota-id={_escape_shell_single(quota_id)}",
        f"--preferred-value={int(preferred_value)}",
        f"--email={_escape_shell_single(contact_email)}",
        f"--justification={_escape_shell_single(justification)}",
    ]
    if dimensions:
        dim_pairs = [
            f"{k}={v}"
            for k, v in sorted(dimensions.items())
            if v and str(v).lower() != "global"
        ]
        if dim_pairs:
            parts.append(f"--dimensions={_escape_shell_single(','.join(dim_pairs))}")
    return " \\\n  ".join(parts)


class GCPQuotaService:
    """Real-time GCP quota & consumption monitor using official Google Cloud REST APIs."""

    def __init__(self, db_file: Optional[Path] = None):
        self.db_file = db_file or DB_FILE
        self._cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}
        self._projects_cache: Optional[Tuple[float, List[Dict[str, Any]]]] = None
        self._cache_lock = threading.Lock()
        self._db_lock = threading.Lock()

    def invalidate_project_cache(self, project_id: str) -> None:
        prefix = f"{project_id.strip().lower()}|"
        with self._cache_lock:
            stale = [k for k in self._cache if k.startswith(prefix)]
            for k in stale:
                self._cache.pop(k, None)

    # ------------------------------------------------------------------
    # Validation & Project Helpers (Dynamic Multi-Project GCP Discovery)
    # ------------------------------------------------------------------
    def get_available_projects_detailed(self, refresh: bool = False) -> List[Dict[str, Any]]:
        """Discover all active accessible GCP projects via Cloud Resource Manager API."""
        active = (get_active_project_id() or "gobiernodatos").strip().lower()
        env_list = os.getenv("GCP_GOVERNED_PROJECTS", "")
        pinned_ids: List[str] = []
        for candidate in [active, *env_list.split(",")]:
            clean = candidate.strip().lower()
            if clean and PROJECT_ID_RE.match(clean) and clean not in pinned_ids:
                pinned_ids.append(clean)

        if not refresh:
            with self._cache_lock:
                if self._projects_cache and (time.time() - self._projects_cache[0]) < 600:
                    return list(self._projects_cache[1])

        discovered: Dict[str, Dict[str, Any]] = {}
        try:
            creds = get_gcp_credentials(active)
            token = getattr(creds, "token", None) if creds is not None else None
            if creds is not None and not token:
                import google.auth.transport.requests

                creds.refresh(google.auth.transport.requests.Request())
                token = creds.token
            if token:
                resp = requests.get(
                    "https://cloudresourcemanager.googleapis.com/v1/projects",
                    headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
                    params={"filter": "lifecycleState:ACTIVE", "pageSize": 100},
                    timeout=10,
                )
                if resp.status_code == 200:
                    for p in resp.json().get("projects", []):
                        pid = (p.get("projectId") or "").strip().lower()
                        if pid and PROJECT_ID_RE.match(pid):
                            discovered[pid] = {
                                "project_id": pid,
                                "name": (p.get("name") or pid).strip(),
                                "project_number": str(p.get("projectNumber") or ""),
                                "group": "governed" if pid in pinned_ids else "discovered",
                                "is_host": pid == active,
                            }
        except Exception as exc:
            logger.debug("Descubrimiento de proyectos vía Cloud Resource Manager omitido: %s", exc)

        result: List[Dict[str, Any]] = []
        seen = set()
        # 1. Host & governed projects first
        for pid in pinned_ids:
            seen.add(pid)
            info = discovered.get(pid) or {
                "project_id": pid,
                "name": pid,
                "project_number": "",
                "group": "governed",
                "is_host": pid == active,
            }
            info["group"] = "governed"
            info["is_host"] = pid == active
            result.append(info)

        # 2. All other active GCP projects sorted alphabetically
        others = [v for k, v in discovered.items() if k not in seen]
        others.sort(key=lambda x: x["project_id"])
        result.extend(others)

        if discovered:
            with self._cache_lock:
                self._projects_cache = (time.time(), list(result))
        return result or [{"project_id": active, "name": active, "project_number": "", "group": "governed", "is_host": True}]

    def get_available_projects(self, refresh: bool = False) -> List[str]:
        return [p["project_id"] for p in self.get_available_projects_detailed(refresh=refresh)]

    def enable_quota_api(self, project_id: str, api_name: str = "cloudquotas.googleapis.com") -> Dict[str, Any]:
        """Explicitly enable an allow-listed quota/telemetry API on a GCP project."""
        allowed_apis = {"cloudquotas.googleapis.com", "monitoring.googleapis.com"}
        proj = self.validate_project_id(project_id)
        clean_api = (api_name or "").strip().lower()
        if clean_api not in allowed_apis:
            return {"status": "error", "message": "API no permitida. Solo se admite cloudquotas.googleapis.com o monitoring.googleapis.com."}

        try:
            headers = self._get_auth_headers(proj)
            headers["Content-Type"] = "application/json"
            url = (
                f"https://serviceusage.googleapis.com/v1/projects/{quote(proj, safe='')}"
                f"/services/{quote(clean_api, safe='')}:enable"
            )
            resp = requests.post(url, headers=headers, json={}, timeout=25)
            if resp.status_code in {200, 201}:
                op = resp.json()
                op_name = op.get("name")
                done = bool(op.get("done"))
                # Poll briefly up to 12 seconds for fast propagation
                if op_name and not done and op_name.startswith("operations/"):
                    for _ in range(6):
                        time.sleep(2.0)
                        poll = requests.get(
                            f"https://serviceusage.googleapis.com/v1/{op_name}",
                            headers=headers,
                            timeout=10,
                        )
                        if poll.status_code == 200 and poll.json().get("done"):
                            done = True
                            break
                self.invalidate_project_cache(proj)
                return {
                    "status": "success",
                    "project_id": proj,
                    "api": clean_api,
                    "done": done,
                    "message": (
                        f"API `{clean_api}` habilitada correctamente en `{proj}`. Actualizando cuotas..."
                        if done
                        else f"Habilitación de `{clean_api}` iniciada en `{proj}`. Puede tardar unos segundos en propagarse."
                    ),
                }
            if resp.status_code == 403:
                return {
                    "status": "error",
                    "message": (
                        f"Sin permiso IAM (`roles/serviceusage.serviceUsageAdmin`) para habilitar `{clean_api}` en `{proj}`. "
                        f"Ejecuta: gcloud services enable {clean_api} --project={proj}"
                    ),
                }
            return {
                "status": "error",
                "message": f"Service Usage API retornó HTTP {resp.status_code} al habilitar `{clean_api}` en `{proj}`.",
            }
        except Exception as exc:
            logger.warning("Error habilitando %s en %s: %s", clean_api, proj, exc)
            return {"status": "error", "message": "No se pudo contactar a Service Usage API para habilitar la API."}

    def validate_project_id(self, project_id: Optional[str]) -> str:
        if not project_id or not project_id.strip():
            return get_active_project_id() or "gobiernodatos"
        clean = project_id.strip().lower()
        if not PROJECT_ID_RE.match(clean):
            raise ValueError("Identificador de proyecto GCP inválido.")
        return clean

    def validate_region(self, region: Optional[str]) -> str:
        default_region = os.getenv("GCP_LOCATION", "us-central1").strip().lower()
        if not region or not region.strip():
            return default_region if REGION_RE.match(default_region) else "us-central1"
        clean = region.strip().lower()
        if not REGION_RE.match(clean):
            raise ValueError("Región GCP inválida.")
        return clean

    def validate_window(self, window: Optional[str]) -> str:
        clean = (window or "7d").strip().lower()
        if clean not in WINDOW_SECONDS:
            return "7d"
        return clean

    def resolve_service_filter(self, service_filter: Optional[str]) -> Optional[str]:
        """Map UI filter labels/keys to an allow-listed `service.key`, or `None` for all."""
        if not service_filter:
            return None
        filt = service_filter.strip().lower()
        if filt in {"all", "todos", "todos los servicios", ""}:
            return None
        if filt in SERVICE_BY_KEY:
            return filt
        if filt in SERVICE_BY_API:
            return SERVICE_BY_API[filt]["key"]
        for svc in TRACKED_SERVICES:
            if filt in svc["label"].lower() or filt in svc["short_label"].lower() or filt in svc["api_service"].lower():
                return svc["key"]
        # Friendly aliases
        alias_map = {
            "vertex": "aiplatform",
            "vertex ai": "aiplatform",
            "cloud run": "run",
            "cloud dlp": "dlp",
            "sdp": "dlp",
            "cloud storage": "storage",
            "gcs": "storage",
            "compute engine": "compute",
            "gce": "compute",
            "bq": "bigquery",
        }
        return alias_map.get(filt, "__no_match__")

    def _get_auth_headers(self, project_id: str) -> Dict[str, str]:
        creds = get_gcp_credentials(project_id)
        token = getattr(creds, "token", None) if creds is not None else None
        if creds is not None and not token:
            import google.auth.transport.requests

            creds.refresh(google.auth.transport.requests.Request())
            token = creds.token
        if not token:
            raise RuntimeError("No se obtuvo un token OAuth 2.0 válido para Google Cloud.")
        return {
            "Authorization": f"Bearer {token}",
            "x-goog-user-project": project_id,
            "Accept": "application/json",
        }

    # ------------------------------------------------------------------
    # Public Main API
    # ------------------------------------------------------------------
    def get_quotas_snapshot(
        self,
        project_id: Optional[str] = None,
        service_filter: Optional[str] = None,
        window: str = "7d",
        preferred_region: Optional[str] = None,
        refresh: bool = False,
    ) -> Dict[str, Any]:
        """Fetch real quota limits and live consumption telemetry for a GCP project."""
        proj = self.validate_project_id(project_id)
        region = self.validate_region(preferred_region)
        win = self.validate_window(window)
        resolved_service = self.resolve_service_filter(service_filter)
        cache_key = f"{proj}|{region}|{win}"

        snapshot: Optional[Dict[str, Any]] = None
        from_cache = False

        if not refresh:
            with self._cache_lock:
                entry = self._cache.get(cache_key)
                if entry and (time.time() - entry[0]) < CACHE_TTL_SECONDS:
                    snapshot = entry[1]
                    from_cache = True

        if snapshot is None:
            snapshot = self._fetch_full_project_snapshot(proj, region, win)
            # Only cache successful live fetches (never cache transient auth failures for 5 min)
            if snapshot.get("meta", {}).get("source") != "unavailable":
                with self._cache_lock:
                    self._cache[cache_key] = (time.time(), snapshot)

        all_quotas: List[Dict[str, Any]] = snapshot.get("all_quotas", [])
        if resolved_service == "__no_match__":
            filtered_quotas: List[Dict[str, Any]] = []
        elif resolved_service:
            filtered_quotas = [q for q in all_quotas if q.get("service_key") == resolved_service]
        else:
            filtered_quotas = list(all_quotas)

        summary = self._compute_summary(filtered_quotas)
        global_summary = self._compute_summary(all_quotas)

        meta = dict(snapshot.get("meta", {}))
        meta["cached"] = from_cache
        meta["cache_ttl_seconds"] = CACHE_TTL_SECONDS
        projects_info = self.get_available_projects_detailed(refresh=refresh)

        return {
            "status": "success",
            "total": len(filtered_quotas),
            "project_id": proj,
            "default_region": region,
            "window": win,
            "active_service": resolved_service or "all",
            "available_projects": [p["project_id"] for p in projects_info],
            "available_projects_info": projects_info,
            "services": snapshot.get("services", []),
            "summary": summary,
            "global_summary": global_summary,
            "meta": meta,
            "data": filtered_quotas,
        }

    def _fetch_full_project_snapshot(
        self,
        project_id: str,
        preferred_region: str,
        window: str,
    ) -> Dict[str, Any]:
        fetched_at = _utcnow_iso()
        console_url = f"https://console.cloud.google.com/iam-admin/quotas?project={quote(project_id, safe='')}"
        warnings: List[str] = []

        try:
            headers = self._get_auth_headers(project_id)
        except Exception as exc:
            logger.warning("No se pudieron obtener credenciales GCP para cuotas (%s): %s", project_id, exc)
            return self._unavailable_snapshot(
                project_id=project_id,
                preferred_region=preferred_region,
                window=window,
                fetched_at=fetched_at,
                console_url=console_url,
                warning=(
                    "Credenciales de Google Cloud no disponibles o expiradas. "
                    "Ejecuta `gcloud auth application-default login` o asigna una Service Account en Cloud Run."
                ),
            )

        # Fetch all telemetry + per-service quota limits concurrently
        monitoring_data: Dict[str, Any] = {
            "allocation": {},
            "rate": {},
            "exceeded": {},
            "enabled": False,
            "error": None,
        }
        compute_usage_map: Dict[Tuple[str, str], Dict[str, Any]] = {}
        compute_api_ok = False
        service_results: Dict[str, Dict[str, Any]] = {}

        with ThreadPoolExecutor(max_workers=10) as pool:
            mon_future = pool.submit(self._fetch_monitoring_usage, project_id, window, headers)
            comp_future = pool.submit(self._fetch_compute_api_usage, project_id, preferred_region, headers)
            svc_futures = {
                pool.submit(self._fetch_service_quotas, project_id, svc, preferred_region, headers): svc["key"]
                for svc in TRACKED_SERVICES
            }

            try:
                monitoring_data = mon_future.result()
            except Exception as exc:
                logger.warning("Error consultando Cloud Monitoring API v3: %s", exc)
                monitoring_data["error"] = "No se pudo consultar Cloud Monitoring API v3."

            try:
                compute_usage_map, compute_api_ok = comp_future.result()
            except Exception as exc:
                logger.debug("Enriquecimiento Compute Engine API omitido: %s", exc)

            for fut in as_completed(svc_futures):
                s_key = svc_futures[fut]
                try:
                    service_results[s_key] = fut.result()
                except Exception as exc:
                    logger.warning("Error consultando cuotas para servicio %s: %s", s_key, exc)
                    service_results[s_key] = {
                        "quotas": [],
                        "source": "error",
                        "cloudquotas_disabled": False,
                        "auth_error": False,
                        "error": "No se pudieron obtener cuotas de este servicio.",
                    }

        # Check if every single service hit an auth error (401)
        if all(r.get("auth_error") for r in service_results.values() if r):
            return self._unavailable_snapshot(
                project_id=project_id,
                preferred_region=preferred_region,
                window=window,
                fetched_at=fetched_at,
                console_url=console_url,
                warning=(
                    f"El token OAuth 2.0 actual fue rechazado (401) al consultar `{project_id}`. "
                    "Reautentica con `gcloud auth application-default login` usando la cuenta con permisos sobre el proyecto."
                ),
            )

        cloudquotas_used = 0
        serviceusage_used = 0
        cloudquotas_disabled_any = False
        all_quotas: List[Dict[str, Any]] = []
        services_summary: List[Dict[str, Any]] = []

        for svc in TRACKED_SERVICES:
            s_key = svc["key"]
            res = service_results.get(s_key, {})
            quotas = res.get("quotas", [])
            src = res.get("source", "error")
            if src == "cloudquotas_v1":
                cloudquotas_used += 1
            elif src == "serviceusage_v1beta1":
                serviceusage_used += 1
            if res.get("cloudquotas_disabled"):
                cloudquotas_disabled_any = True

            # Enrich each quota with real Monitoring + Compute usage
            enriched: List[Dict[str, Any]] = []
            for q in quotas:
                self._attach_real_usage(
                    quota=q,
                    monitoring_data=monitoring_data,
                    compute_usage_map=compute_usage_map,
                    preferred_region=preferred_region,
                    window=window,
                )
                enriched.append(q)

            all_quotas.extend(enriched)
            svc_stats = self._compute_summary(enriched)
            services_summary.append(
                {
                    "key": s_key,
                    "api_service": svc["api_service"],
                    "label": svc["label"],
                    "short_label": svc["short_label"],
                    "accent": svc["accent"],
                    "count": len(enriched),
                    "with_usage": svc_stats["with_usage"],
                    "active_nonzero": svc_stats["active_nonzero"],
                    "warnings": svc_stats["warning"],
                    "criticals": svc_stats["critical"],
                    "no_data": svc_stats["no_data"],
                    "source": src,
                    "error": res.get("error"),
                }
            )

        # Smart priority sorting: CRITICAL -> WARNING -> active usage > 0 -> verified 0 -> NO_DATA (adjustable first)
        all_quotas.sort(key=self._quota_sort_key)

        if cloudquotas_used > 0 and serviceusage_used == 0:
            overall_source = "cloudquotas_v1"
            source_label = "Cloud Quotas API v1"
        elif serviceusage_used > 0 and cloudquotas_used == 0:
            overall_source = "serviceusage_v1beta1"
            source_label = "Service Usage API v1beta1"
        elif cloudquotas_used > 0 and serviceusage_used > 0:
            overall_source = "mixed"
            source_label = "Cloud Quotas API v1 + Service Usage API"
        else:
            overall_source = "unavailable"
            source_label = "Sin conexión a APIs de cuotas"

        if monitoring_data.get("enabled"):
            source_label += " + Cloud Monitoring v3"
        if compute_api_ok:
            source_label += " + Compute API v1"

        if cloudquotas_disabled_any:
            warnings.append(
                f"La API `cloudquotas.googleapis.com` no está habilitada en `{project_id}`. "
                "Se están leyendo límites reales vía Service Usage API v1beta1. "
                f"Ejecuta `gcloud services enable cloudquotas.googleapis.com --project={project_id}` "
                "para obtener elegibilidad exacta (`fija`/`ampliable`) y enviar solicitudes directas vía QuotaPreference."
            )
        if monitoring_data.get("error"):
            warnings.append(monitoring_data["error"])

        return {
            "all_quotas": all_quotas,
            "services": services_summary,
            "meta": {
                "source": overall_source,
                "source_label": source_label,
                "cloudquotas_api_enabled": cloudquotas_used > 0 and not cloudquotas_disabled_any,
                "monitoring_api_enabled": bool(monitoring_data.get("enabled")),
                "compute_api_enriched": compute_api_ok,
                "fetched_at": fetched_at,
                "window": window,
                "preferred_region": preferred_region,
                "warnings": warnings,
                "console_url": console_url,
            },
        }

    def _unavailable_snapshot(
        self,
        project_id: str,
        preferred_region: str,
        window: str,
        fetched_at: str,
        console_url: str,
        warning: str,
    ) -> Dict[str, Any]:
        return {
            "all_quotas": [],
            "services": [
                {
                    "key": svc["key"],
                    "api_service": svc["api_service"],
                    "label": svc["label"],
                    "short_label": svc["short_label"],
                    "accent": svc["accent"],
                    "count": 0,
                    "with_usage": 0,
                    "active_nonzero": 0,
                    "warnings": 0,
                    "criticals": 0,
                    "no_data": 0,
                    "source": "unavailable",
                    "error": None,
                }
                for svc in TRACKED_SERVICES
            ],
            "meta": {
                "source": "unavailable",
                "source_label": "Sin acceso en vivo a GCP",
                "cloudquotas_api_enabled": False,
                "monitoring_api_enabled": False,
                "compute_api_enriched": False,
                "fetched_at": fetched_at,
                "window": window,
                "preferred_region": preferred_region,
                "warnings": [warning],
                "console_url": console_url,
            },
        }

    # ------------------------------------------------------------------
    # Limits Fetchers: Cloud Quotas API v1 (Primary) & Service Usage v1beta1 (Fallback)
    # ------------------------------------------------------------------
    def _fetch_service_quotas(
        self,
        project_id: str,
        svc: Dict[str, str],
        preferred_region: str,
        headers: Dict[str, str],
    ) -> Dict[str, Any]:
        api_service = svc["api_service"]
        # 1. Try Cloud Quotas API v1 first
        cq_url = (
            f"https://cloudquotas.googleapis.com/v1/projects/{quote(project_id, safe='')}"
            f"/locations/global/services/{quote(api_service, safe='')}/quotaInfos"
        )
        session = requests.Session()
        infos: List[Dict[str, Any]] = []
        page_token: Optional[str] = None
        cloudquotas_disabled = False

        for _ in range(MAX_PAGES_PER_SERVICE):
            params: Dict[str, Any] = {"pageSize": 100}
            if page_token:
                params["pageToken"] = page_token
            resp = session.get(cq_url, headers=headers, params=params, timeout=15)
            if resp.status_code == 200:
                body = resp.json()
                infos.extend(body.get("quotaInfos", []))
                page_token = body.get("nextPageToken")
                if not page_token or len(infos) >= MAX_QUOTAS_PER_SERVICE:
                    break
            elif resp.status_code == 401:
                return {
                    "quotas": [],
                    "source": "unavailable",
                    "cloudquotas_disabled": False,
                    "auth_error": True,
                    "error": "Autenticación GCP expirada (401).",
                }
            elif resp.status_code in {403, 404}:
                err_txt = resp.text.lower()
                if "cloudquotas.googleapis.com" in err_txt and (
                    "disabled" in err_txt or "has not been used" in err_txt or "service_disabled" in err_txt
                ):
                    cloudquotas_disabled = True
                # Fallback seamlessly to Service Usage API v1beta1
                return self._fetch_service_usage_quotas(
                    session=session,
                    project_id=project_id,
                    svc=svc,
                    preferred_region=preferred_region,
                    headers=headers,
                    cloudquotas_disabled=cloudquotas_disabled,
                )
            else:
                logger.warning("Cloud Quotas v1 HTTP %s para %s", resp.status_code, api_service)
                return self._fetch_service_usage_quotas(
                    session=session,
                    project_id=project_id,
                    svc=svc,
                    preferred_region=preferred_region,
                    headers=headers,
                    cloudquotas_disabled=False,
                )

        parsed = [
            self._normalize_cloud_quota_info(info, project_id, svc, preferred_region)
            for info in infos[:MAX_QUOTAS_PER_SERVICE]
        ]
        parsed = [q for q in parsed if q is not None]
        return {
            "quotas": parsed,
            "source": "cloudquotas_v1",
            "cloudquotas_disabled": False,
            "auth_error": False,
            "error": None,
        }

    def _fetch_service_usage_quotas(
        self,
        session: requests.Session,
        project_id: str,
        svc: Dict[str, str],
        preferred_region: str,
        headers: Dict[str, str],
        cloudquotas_disabled: bool = False,
    ) -> Dict[str, Any]:
        api_service = svc["api_service"]
        su_url = (
            f"https://serviceusage.googleapis.com/v1beta1/projects/{quote(project_id, safe='')}"
            f"/services/{quote(api_service, safe='')}/consumerQuotaMetrics"
        )
        metrics: List[Dict[str, Any]] = []
        page_token: Optional[str] = None

        for _ in range(MAX_PAGES_PER_SERVICE):
            params: Dict[str, Any] = {"pageSize": 200}
            if page_token:
                params["pageToken"] = page_token
            resp = session.get(su_url, headers=headers, params=params, timeout=15)
            if resp.status_code == 200:
                body = resp.json()
                metrics.extend(body.get("metrics", []))
                page_token = body.get("nextPageToken")
                if not page_token or len(metrics) >= MAX_QUOTAS_PER_SERVICE:
                    break
            elif resp.status_code == 401:
                return {
                    "quotas": [],
                    "source": "unavailable",
                    "cloudquotas_disabled": cloudquotas_disabled,
                    "auth_error": True,
                    "error": "Autenticación GCP expirada (401).",
                }
            elif resp.status_code == 403:
                return {
                    "quotas": [],
                    "source": "error",
                    "cloudquotas_disabled": cloudquotas_disabled,
                    "auth_error": False,
                    "error": f"Sin permisos IAM o servicio `{api_service}` no habilitado.",
                }
            elif resp.status_code == 404:
                return {
                    "quotas": [],
                    "source": "serviceusage_v1beta1",
                    "cloudquotas_disabled": cloudquotas_disabled,
                    "auth_error": False,
                    "error": f"Servicio `{api_service}` no habilitado en `{project_id}`.",
                }
            else:
                return {
                    "quotas": [],
                    "source": "error",
                    "cloudquotas_disabled": cloudquotas_disabled,
                    "auth_error": False,
                    "error": f"Error HTTP {resp.status_code} leyendo cuotas de `{api_service}`.",
                }

        parsed: List[Dict[str, Any]] = []
        for m in metrics:
            for limit_obj in m.get("consumerQuotaLimits", []):
                norm = self._normalize_service_usage_limit(m, limit_obj, project_id, svc, preferred_region)
                if norm is not None:
                    parsed.append(norm)
                if len(parsed) >= MAX_QUOTAS_PER_SERVICE:
                    break
            if len(parsed) >= MAX_QUOTAS_PER_SERVICE:
                break

        return {
            "quotas": parsed,
            "source": "serviceusage_v1beta1",
            "cloudquotas_disabled": cloudquotas_disabled,
            "auth_error": False,
            "error": None,
        }

    # ------------------------------------------------------------------
    # Normalizers
    # ------------------------------------------------------------------
    def _normalize_cloud_quota_info(
        self,
        info: Dict[str, Any],
        project_id: str,
        svc: Dict[str, str],
        preferred_region: str,
    ) -> Optional[Dict[str, Any]]:
        quota_id = (info.get("quotaId") or "").strip()
        metric = (info.get("metric") or "").strip()
        if not quota_id and not metric:
            return None

        api_service = info.get("service") or svc["api_service"]
        raw_metric_unit = info.get("metricUnit") or "1"
        refresh_interval = info.get("refreshInterval")
        is_concurrent = bool(info.get("isConcurrent"))
        is_fixed = bool(info.get("isFixed"))
        is_precise = bool(info.get("isPrecise", True))
        dim_keys = list(info.get("dimensions") or [])

        interval_key, refresh_suffix = parse_refresh_interval(refresh_interval, raw_metric_unit, metric)
        if is_concurrent:
            quota_type, quota_type_label = "CONCURRENT", "Concurrencia"
        elif interval_key:
            quota_type, quota_type_label = "RATE", "Tasa"
        else:
            quota_type, quota_type_label = "ALLOCATION", "Asignación"

        scope = parse_scope_label(raw_metric_unit, dim_keys)
        display_name = beautify_quota_name(
            info.get("quotaDisplayName"),
            info.get("metricDisplayName"),
            quota_id,
            metric,
        )
        raw_desc = (info.get("quotaDisplayName") or info.get("metricDisplayName") or display_name).strip()

        dims_infos = info.get("dimensionsInfos") or []
        breakdown: List[Dict[str, Any]] = []
        ongoing_rollout = False
        for d in dims_infos:
            d_map = dict(d.get("dimensions") or {})
            details = d.get("details") or {}
            raw_val = details.get("value") if "value" in details else details.get("quotaValue")
            val = _safe_int_or_float(raw_val)
            if val is None:
                continue
            rollout = details.get("rolloutInfo") or {}
            if rollout.get("ongoingRollout"):
                ongoing_rollout = True
            applicable = list(d.get("applicableLocations") or [])
            location = (
                d_map.get("region")
                or d_map.get("zone")
                or d_map.get("location")
                or (preferred_region if preferred_region in applicable else None)
                or (applicable[0] if len(applicable) == 1 else "global" if not d_map else ", ".join(f"{k}:{v}" for k, v in sorted(d_map.items())))
            )
            short_v, unit_lbl, full_v = format_quota_value(
                val, raw_metric_unit, raw_metric_unit, refresh_suffix, metric, display_name, quota_type
            )
            breakdown.append(
                {
                    "location": location,
                    "dimensions": d_map,
                    "applicable_locations_count": len(applicable),
                    "applicable_locations_sample": applicable[:12],
                    "limit": val,
                    "default_limit": val,
                    "limit_short": short_v,
                    "limit_formatted": full_v,
                    "unit": unit_lbl,
                    "is_unlimited": _is_unlimited_value(val),
                    "current_usage": None,
                    "usage_formatted": None,
                    "usage_pct": None,
                    "has_override": False,
                }
            )

        if not breakdown:
            return None

        primary = self._select_primary_dimension(breakdown, preferred_region)

        elig = info.get("quotaIncreaseEligibility") or {}
        if is_fixed:
            is_eligible = False
            inelig_reason = INELIGIBILITY_REASON_ES["NOT_SUPPORTED"]
        else:
            is_eligible = bool(elig.get("isEligible", True))
            reason_code = elig.get("ineligibilityReason")
            inelig_reason = (
                None if is_eligible else INELIGIBILITY_REASON_ES.get(reason_code or "", INELIGIBILITY_REASON_ES["OTHER"])
            )

        default_console = f"https://console.cloud.google.com/iam-admin/quotas?project={quote(project_id, safe='')}"
        req_uri = _sanitize_external_url(info.get("serviceRequestQuotaUri"), default_console)
        safe_id = re.sub(r"[^a-zA-Z0-9_.-]+", "_", f"{svc['key']}__{quota_id or metric}")

        suggested_val = int(max(1, round(primary["limit"] * 1.5))) if not primary["is_unlimited"] and primary["limit"] > 0 else 100
        return {
            "id": safe_id,
            "quota_id": quota_id or metric.split("/")[-1],
            "name": display_name,
            "display_name": display_name,
            "raw_display_name": raw_desc,
            "service": svc["label"],
            "service_key": svc["key"],
            "service_short": svc["short_label"],
            "service_accent": svc["accent"],
            "api_service": api_service,
            "metric": metric,
            "limit_name": quota_id,
            "container_type": info.get("containerType", "PROJECT"),
            "description": self._build_description(display_name, quota_type_label, scope, refresh_suffix),
            "quota_type": quota_type,
            "quota_type_label": quota_type_label,
            "refresh_interval": interval_key,
            "refresh_label": refresh_suffix,
            "scope": scope,
            "region": primary["location"],
            "dimensions": primary["dimensions"],
            "dimension_keys": dim_keys,
            "dimensions_count": len(breakdown),
            "dimensions_breakdown": breakdown[:40],
            "limit": primary["limit"],
            "default_limit": primary["default_limit"],
            "limit_short": primary["limit_short"],
            "limit_formatted": primary["limit_formatted"],
            "unit": primary["unit"],
            "raw_metric_unit": raw_metric_unit,
            "raw_limit_unit": raw_metric_unit,
            "is_unlimited": primary["is_unlimited"],
            "current_usage": None,
            "latest_usage": None,
            "peak_usage": None,
            "usage_short": None,
            "usage_formatted": None,
            "usage_pct": None,
            "exceeded_count": 0,
            "usage_source": None,
            "usage_source_label": "Cloud Monitoring no publica consumo para esta cuota",
            "last_sample_time": None,
            "status": "UNLIMITED" if primary["is_unlimited"] else "NO_DATA",
            "is_fixed": is_fixed,
            "is_eligible_for_increase": is_eligible and not primary["is_unlimited"],
            "ineligibility_reason": inelig_reason,
            "adjustability_known": True,
            "is_precise": is_precise,
            "is_concurrent": is_concurrent,
            "ongoing_rollout": ongoing_rollout,
            "has_override": False,
            "source": "cloudquotas_v1",
            "console_url": default_console,
            "service_request_uri": req_uri,
            "terraform_snippet": generate_terraform_snippet(
                project_id=project_id,
                api_service=api_service,
                quota_id=quota_id or metric.split("/")[-1],
                preferred_value=suggested_val,
                dimensions=primary["dimensions"],
            ),
            "gcloud_command": generate_gcloud_command(
                project_id=project_id,
                api_service=api_service,
                quota_id=quota_id or metric.split("/")[-1],
                preferred_value=suggested_val,
                dimensions=primary["dimensions"],
            ),
        }

    def _normalize_service_usage_limit(
        self,
        metric_obj: Dict[str, Any],
        limit_obj: Dict[str, Any],
        project_id: str,
        svc: Dict[str, str],
        preferred_region: str,
    ) -> Optional[Dict[str, Any]]:
        metric = (limit_obj.get("metric") or metric_obj.get("metric") or "").strip()
        if not metric:
            return None

        limit_resource = limit_obj.get("name") or ""
        limit_tail = limit_resource.split("/limits/")[-1] if "/limits/" in limit_resource else ""
        limit_tail_decoded = requests.utils.unquote(limit_tail) if limit_tail else (limit_obj.get("unit") or "")

        raw_metric_unit = (metric_obj.get("unit") or "1").strip()
        raw_limit_unit = (limit_obj.get("unit") or "1").strip()
        is_precise = bool(limit_obj.get("isPrecise", True))
        supported_locations = list(limit_obj.get("supportedLocations") or [])

        interval_key, refresh_suffix = parse_refresh_interval(None, raw_limit_unit, metric)
        is_concurrent = "concurrent" in metric.lower() or "concurrent" in (metric_obj.get("displayName") or "").lower()
        if is_concurrent:
            quota_type, quota_type_label = "CONCURRENT", "Concurrencia"
        elif interval_key:
            quota_type, quota_type_label = "RATE", "Tasa"
        else:
            quota_type, quota_type_label = "ALLOCATION", "Asignación"

        dim_keys: List[str] = []
        if "{region}" in raw_limit_unit:
            dim_keys.append("region")
        if "{zone}" in raw_limit_unit:
            dim_keys.append("zone")
        if "{user}" in raw_limit_unit:
            dim_keys.append("user")

        scope = parse_scope_label(raw_limit_unit, dim_keys)
        quota_id = build_quota_id_from_service_usage(metric, limit_tail_decoded or raw_limit_unit)
        display_name = beautify_quota_name(
            metric_obj.get("displayName"),
            None,
            quota_id,
            metric,
        )

        buckets = limit_obj.get("quotaBuckets") or []
        breakdown: List[Dict[str, Any]] = []
        any_override = False
        for b in buckets:
            d_map = dict(b.get("dimensions") or {})
            eff = _safe_int_or_float(b.get("effectiveLimit"))
            default_lim = _safe_int_or_float(b.get("defaultLimit"))
            if eff is None:
                eff = default_lim
            if eff is None:
                continue
            consumer_ov = b.get("consumerOverride") or {}
            has_ov = bool(consumer_ov or b.get("producerOverride") or b.get("adminOverride"))
            if has_ov:
                any_override = True
            location = (
                d_map.get("region")
                or d_map.get("zone")
                or d_map.get("location")
                or (preferred_region if "{region}" in raw_limit_unit and preferred_region in supported_locations else None)
                or (f"{preferred_region}-a" if "{zone}" in raw_limit_unit and f"{preferred_region}-a" in supported_locations else None)
                or ("global" if not d_map else ", ".join(f"{k}:{v}" for k, v in sorted(d_map.items())))
            )
            short_v, unit_lbl, full_v = format_quota_value(
                eff, raw_metric_unit, raw_limit_unit, refresh_suffix, metric, display_name, quota_type
            )
            breakdown.append(
                {
                    "location": location,
                    "dimensions": d_map or ({"region": location} if "{region}" in raw_limit_unit and location != "global" else {}),
                    "applicable_locations_count": len(supported_locations) if not d_map else 1,
                    "applicable_locations_sample": supported_locations[:12] if not d_map else [location],
                    "limit": eff,
                    "default_limit": default_lim if default_lim is not None else eff,
                    "limit_short": short_v,
                    "limit_formatted": full_v,
                    "unit": unit_lbl,
                    "is_unlimited": _is_unlimited_value(eff),
                    "current_usage": None,
                    "usage_formatted": None,
                    "usage_pct": None,
                    "has_override": has_ov,
                    "consumer_override_name": consumer_ov.get("name") or None,
                }
            )

        if not breakdown:
            return None

        primary = self._select_primary_dimension(breakdown, preferred_region)
        # Note: Service Usage v1beta1 does not expose explicit `isFixed` flag reliably.
        # Mark `adjustability_known=False` so UI shows transparency and defers hard check to Cloud Quotas API.
        is_fixed = False
        is_eligible = not primary["is_unlimited"]
        console_url = f"https://console.cloud.google.com/iam-admin/quotas?project={quote(project_id, safe='')}"
        safe_id = re.sub(r"[^a-zA-Z0-9_.-]+", "_", f"{svc['key']}__{metric}__{limit_tail_decoded or raw_limit_unit}")
        suggested_val = int(max(1, round(primary["limit"] * 1.5))) if not primary["is_unlimited"] and primary["limit"] > 0 else 100

        return {
            "id": safe_id,
            "quota_id": quota_id,
            "name": display_name,
            "display_name": display_name,
            "raw_display_name": (metric_obj.get("displayName") or display_name).strip(),
            "service": svc["label"],
            "service_key": svc["key"],
            "service_short": svc["short_label"],
            "service_accent": svc["accent"],
            "api_service": svc["api_service"],
            "metric": metric,
            "limit_name": limit_tail_decoded or raw_limit_unit,
            "limit_resource_name": limit_resource or None,
            "consumer_override_name": primary.get("consumer_override_name"),
            "container_type": "PROJECT",
            "description": self._build_description(display_name, quota_type_label, scope, refresh_suffix),
            "quota_type": quota_type,
            "quota_type_label": quota_type_label,
            "refresh_interval": interval_key,
            "refresh_label": refresh_suffix,
            "scope": scope,
            "region": primary["location"],
            "dimensions": primary["dimensions"],
            "dimension_keys": dim_keys,
            "dimensions_count": max(len(breakdown), len(supported_locations) if len(breakdown) == 1 and supported_locations else len(breakdown)),
            "dimensions_breakdown": breakdown[:40],
            "limit": primary["limit"],
            "default_limit": primary["default_limit"],
            "limit_short": primary["limit_short"],
            "limit_formatted": primary["limit_formatted"],
            "unit": primary["unit"],
            "raw_metric_unit": raw_metric_unit,
            "raw_limit_unit": raw_limit_unit,
            "is_unlimited": primary["is_unlimited"],
            "current_usage": None,
            "latest_usage": None,
            "peak_usage": None,
            "usage_short": None,
            "usage_formatted": None,
            "usage_pct": None,
            "exceeded_count": 0,
            "usage_source": None,
            "usage_source_label": "Cloud Monitoring no publica consumo para esta cuota",
            "last_sample_time": None,
            "status": "UNLIMITED" if primary["is_unlimited"] else "NO_DATA",
            "is_fixed": is_fixed,
            "is_eligible_for_increase": is_eligible,
            "ineligibility_reason": None if is_eligible else "Cuota sin límite fijo.",
            "adjustability_known": False,
            "is_precise": is_precise,
            "is_concurrent": is_concurrent,
            "ongoing_rollout": False,
            "has_override": any_override,
            "source": "serviceusage_v1beta1",
            "console_url": console_url,
            "service_request_uri": console_url,
            "terraform_snippet": generate_terraform_snippet(
                project_id=project_id,
                api_service=svc["api_service"],
                quota_id=quota_id,
                preferred_value=suggested_val,
                dimensions=primary["dimensions"],
            ),
            "gcloud_command": generate_gcloud_command(
                project_id=project_id,
                api_service=svc["api_service"],
                quota_id=quota_id,
                preferred_value=suggested_val,
                dimensions=primary["dimensions"],
            ),
        }

    def _build_description(self, display_name: str, quota_type_label: str, scope: str, refresh_suffix: str) -> str:
        if refresh_suffix:
            return f"Cuota de {quota_type_label.lower()} ({refresh_suffix}) aplicada a nivel {scope.lower()}."
        return f"Cuota de {quota_type_label.lower()} aplicada a nivel {scope.lower()}."

    def _select_primary_dimension(
        self, breakdown: List[Dict[str, Any]], preferred_region: str
    ) -> Dict[str, Any]:
        # Prefer explicit preferred_region, then preferred_region zone, then global/empty dimensions, then first
        for item in breakdown:
            if item["location"] == preferred_region:
                return item
        for item in breakdown:
            if item["location"].startswith(f"{preferred_region}-"):
                return item
        for item in breakdown:
            if item["location"] == "global" or not item["dimensions"]:
                return item
        return breakdown[0]

    # ------------------------------------------------------------------
    # Real Telemetry: Cloud Monitoring API v3 & Compute Engine API v1
    # ------------------------------------------------------------------
    def _extract_point_value(self, point: Dict[str, Any]) -> Optional[float]:
        val_obj = point.get("value") or {}
        if "int64Value" in val_obj:
            return _safe_int_or_float(val_obj["int64Value"])
        if "doubleValue" in val_obj:
            return _safe_int_or_float(val_obj["doubleValue"])
        return None

    def _list_time_series(
        self,
        session: requests.Session,
        project_id: str,
        metric_type: str,
        start_iso: str,
        end_iso: str,
        headers: Dict[str, str],
    ) -> Tuple[List[Dict[str, Any]], bool, Optional[str]]:
        url = f"https://monitoring.googleapis.com/v3/projects/{quote(project_id, safe='')}/timeSeries"
        series: List[Dict[str, Any]] = []
        page_token: Optional[str] = None
        for _ in range(MONITORING_MAX_PAGES):
            params: Dict[str, Any] = {
                "filter": f'metric.type="{metric_type}"',
                "interval.startTime": start_iso,
                "interval.endTime": end_iso,
                "pageSize": 500,
            }
            if page_token:
                params["pageToken"] = page_token
            resp = session.get(url, headers=headers, params=params, timeout=18)
            if resp.status_code == 200:
                body = resp.json()
                series.extend(body.get("timeSeries", []))
                page_token = body.get("nextPageToken")
                if not page_token:
                    break
            elif resp.status_code in {401, 403}:
                return [], False, "Cloud Monitoring API no habilitada o sin rol `roles/monitoring.viewer`."
            else:
                logger.debug("Monitoring HTTP %s para %s", resp.status_code, metric_type)
                return series, False, None
        return series, True, None

    def _fetch_monitoring_usage(
        self,
        project_id: str,
        window: str,
        headers: Dict[str, str],
    ) -> Dict[str, Any]:
        now = datetime.datetime.now(datetime.timezone.utc)
        delta_sec = WINDOW_SECONDS.get(window, 7 * 86400)
        start_iso = (now - datetime.timedelta(seconds=delta_sec)).strftime("%Y-%m-%dT%H:%M:%SZ")
        end_iso = now.strftime("%Y-%m-%dT%H:%M:%SZ")

        with ThreadPoolExecutor(max_workers=3) as mon_pool:
            f_alloc = mon_pool.submit(
                self._list_time_series,
                requests.Session(),
                project_id,
                "serviceruntime.googleapis.com/quota/allocation/usage",
                start_iso,
                end_iso,
                headers,
            )
            f_rate = mon_pool.submit(
                self._list_time_series,
                requests.Session(),
                project_id,
                "serviceruntime.googleapis.com/quota/rate/net_usage",
                start_iso,
                end_iso,
                headers,
            )
            f_exc = mon_pool.submit(
                self._list_time_series,
                requests.Session(),
                project_id,
                "serviceruntime.googleapis.com/quota/exceeded",
                start_iso,
                end_iso,
                headers,
            )
            alloc_series, alloc_ok, alloc_err = f_alloc.result()
            rate_series, rate_ok, rate_err = f_rate.result()
            exc_series, exc_ok, _ = f_exc.result()

        # Index allocation usage by (quota_metric, location) -> latest & peak
        allocation_idx: Dict[Tuple[str, str], Dict[str, Any]] = {}
        for ts in alloc_series:
            r_lbl = ts.get("resource", {}).get("labels", {})
            m_lbl = ts.get("metric", {}).get("labels", {})
            qm = (m_lbl.get("quota_metric") or "").strip()
            loc = (r_lbl.get("location") or "global").strip().lower()
            if not qm:
                continue
            pts = ts.get("points") or []
            if not pts:
                continue
            vals_with_ts: List[Tuple[str, float]] = []
            for p in pts:
                v = self._extract_point_value(p)
                if v is not None:
                    t_str = p.get("interval", {}).get("endTime", "")
                    vals_with_ts.append((t_str, float(v)))
            if not vals_with_ts:
                continue
            vals_with_ts.sort(key=lambda x: x[0], reverse=True)
            latest_ts, latest_val = vals_with_ts[0]
            peak_val = max(v for _, v in vals_with_ts)
            key = (qm, loc)
            existing = allocation_idx.get(key)
            if existing is None or latest_ts > existing["last_sample_time"]:
                allocation_idx[key] = {
                    "latest": int(latest_val) if latest_val.is_integer() else round(latest_val, 3),
                    "peak": int(peak_val) if peak_val.is_integer() else round(peak_val, 3),
                    "last_sample_time": latest_ts,
                    "location": loc,
                }

        # Aggregate rate delta points across `method` labels per bucket (minute / hour / day)
        rate_buckets: Dict[Tuple[str, str], Dict[str, Dict[str, float]]] = {}
        rate_latest_ts: Dict[Tuple[str, str], str] = {}
        for ts in rate_series:
            r_lbl = ts.get("resource", {}).get("labels", {})
            m_lbl = ts.get("metric", {}).get("labels", {})
            qm = (m_lbl.get("quota_metric") or "").strip()
            loc = (r_lbl.get("location") or "global").strip().lower()
            if not qm:
                continue
            key = (qm, loc)
            b_entry = rate_buckets.setdefault(key, {"minute": {}, "hour": {}, "day": {}})
            for p in ts.get("points") or []:
                v = self._extract_point_value(p)
                if v is None:
                    continue
                t_str = p.get("interval", {}).get("endTime", "")
                if len(t_str) >= 16:
                    min_key = t_str[:16]   # YYYY-MM-DDTHH:MM
                    hr_key = t_str[:13]    # YYYY-MM-DDTHH
                    day_key = t_str[:10]   # YYYY-MM-DD
                    b_entry["minute"][min_key] = b_entry["minute"].get(min_key, 0.0) + float(v)
                    b_entry["hour"][hr_key] = b_entry["hour"].get(hr_key, 0.0) + float(v)
                    b_entry["day"][day_key] = b_entry["day"].get(day_key, 0.0) + float(v)
                    if t_str > rate_latest_ts.get(key, ""):
                        rate_latest_ts[key] = t_str

        rate_idx: Dict[Tuple[str, str], Dict[str, Any]] = {}
        for key, gran in rate_buckets.items():
            summary_by_gran: Dict[str, Dict[str, Any]] = {}
            for g_name, bucket_map in gran.items():
                if not bucket_map:
                    continue
                latest_bk = max(bucket_map.keys())
                latest_v = bucket_map[latest_bk]
                peak_v = max(bucket_map.values())
                summary_by_gran[g_name] = {
                    "latest": int(latest_v) if latest_v.is_integer() else round(latest_v, 3),
                    "peak": int(peak_v) if peak_v.is_integer() else round(peak_v, 3),
                }
            if summary_by_gran:
                rate_idx[key] = {
                    "granularities": summary_by_gran,
                    "last_sample_time": rate_latest_ts.get(key),
                    "location": key[1],
                }

        # Exceeded count events
        exceeded_idx: Dict[Tuple[str, str], int] = {}
        for ts in exc_series:
            r_lbl = ts.get("resource", {}).get("labels", {})
            m_lbl = ts.get("metric", {}).get("labels", {})
            qm = (m_lbl.get("quota_metric") or "").strip()
            loc = (r_lbl.get("location") or "global").strip().lower()
            if not qm:
                continue
            total_exc = 0
            for p in ts.get("points") or []:
                v = self._extract_point_value(p)
                if v:
                    total_exc += int(round(v))
            if total_exc > 0:
                exceeded_idx[(qm, loc)] = exceeded_idx.get((qm, loc), 0) + total_exc

        return {
            "allocation": allocation_idx,
            "rate": rate_idx,
            "exceeded": exceeded_idx,
            "enabled": alloc_ok or rate_ok or exc_ok,
            "error": alloc_err or rate_err if not (alloc_ok or rate_ok) else None,
        }

    def _fetch_compute_api_usage(
        self,
        project_id: str,
        preferred_region: str,
        headers: Dict[str, str],
    ) -> Tuple[Dict[Tuple[str, str], Dict[str, Any]], bool]:
        """Query Compute Engine v1 authoritative allocation usage (global + preferred region)."""
        usage_map: Dict[Tuple[str, str], Dict[str, Any]] = {}
        session = requests.Session()
        ok = False

        endpoints = [
            (
                f"https://compute.googleapis.com/compute/v1/projects/{quote(project_id, safe='')}",
                "global",
            ),
            (
                f"https://compute.googleapis.com/compute/v1/projects/{quote(project_id, safe='')}/regions/{quote(preferred_region, safe='')}",
                preferred_region,
            ),
        ]
        now_iso = _utcnow_iso()
        for url, loc in endpoints:
            resp = session.get(url, headers=headers, params={"fields": "quotas"}, timeout=12)
            if resp.status_code != 200:
                continue
            ok = True
            for item in resp.json().get("quotas", []):
                raw_name = (item.get("metric") or "").strip().upper()
                if not raw_name:
                    continue
                suffix = COMPUTE_METRIC_ALIASES.get(raw_name, raw_name.lower())
                full_metric = f"compute.googleapis.com/{suffix}"
                u_val = _safe_int_or_float(item.get("usage"))
                l_val = _safe_int_or_float(item.get("limit"))
                if u_val is not None:
                    usage_map[(full_metric, loc)] = {
                        "usage": u_val,
                        "limit": l_val,
                        "location": loc,
                        "last_sample_time": now_iso,
                    }
        return usage_map, ok

    def _attach_real_usage(
        self,
        quota: Dict[str, Any],
        monitoring_data: Dict[str, Any],
        compute_usage_map: Dict[Tuple[str, str], Dict[str, Any]],
        preferred_region: str,
        window: str,
    ) -> None:
        metric = quota.get("metric", "")
        quota_type = quota.get("quota_type", "ALLOCATION")
        interval_key = quota.get("refresh_interval")
        raw_mu = quota.get("raw_metric_unit")
        raw_lu = quota.get("raw_limit_unit")
        refresh_suffix = quota.get("refresh_label", "")
        display_name = quota.get("display_name", "")

        alloc_idx = monitoring_data.get("allocation", {})
        rate_idx = monitoring_data.get("rate", {})
        exc_idx = monitoring_data.get("exceeded", {})

        # Collect all matching locations for this metric
        matched_locations: List[Dict[str, Any]] = []
        exceeded_total = 0

        for (qm, loc), cnt in exc_idx.items():
            if qm == metric:
                exceeded_total += cnt

        if quota_type == "RATE":
            gran_key = "day" if interval_key == "day" else "hour" if interval_key == "hour" else "minute"
            for (qm, loc), rec in rate_idx.items():
                if qm == metric:
                    g = rec["granularities"].get(gran_key) or rec["granularities"].get("minute")
                    if g:
                        matched_locations.append(
                            {
                                "location": loc,
                                "current": g["peak"],
                                "peak": g["peak"],
                                "latest": g["latest"],
                                "source": "monitoring_rate",
                                "source_label": f"Pico ({window}) · Cloud Monitoring",
                                "last_sample_time": rec.get("last_sample_time"),
                            }
                        )
        else:
            for (qm, loc), rec in alloc_idx.items():
                if qm == metric:
                    matched_locations.append(
                        {
                            "location": loc,
                            "current": rec["latest"],
                            "peak": rec["peak"],
                            "latest": rec["latest"],
                            "source": "monitoring_allocation",
                            "source_label": "Consumo en vivo · Cloud Monitoring",
                            "last_sample_time": rec.get("last_sample_time"),
                        }
                    )

        # Overlay authoritative Compute Engine v1 quota usage (fills verified 0 & active allocations)
        if quota.get("api_service") == "compute.googleapis.com" and quota_type != "RATE":
            seen_locs = {m["location"] for m in matched_locations}
            for loc_candidate in ("global", preferred_region):
                comp_rec = compute_usage_map.get((metric, loc_candidate))
                if comp_rec and loc_candidate not in seen_locs:
                    # Only match global to global quotas and regional to regional quotas
                    is_regional_quota = "region" in (quota.get("dimension_keys") or [])
                    is_zonal_quota = "zone" in (quota.get("dimension_keys") or [])
                    if is_zonal_quota:
                        continue
                    if (is_regional_quota and loc_candidate == preferred_region) or (
                        not is_regional_quota and loc_candidate == "global"
                    ):
                        matched_locations.append(
                            {
                                "location": loc_candidate,
                                "current": comp_rec["usage"],
                                "peak": comp_rec["usage"],
                                "latest": comp_rec["usage"],
                                "source": "compute_api",
                                "source_label": "Consumo exacto · Compute Engine API",
                                "last_sample_time": comp_rec.get("last_sample_time"),
                            }
                        )

        quota["exceeded_count"] = exceeded_total

        if not matched_locations:
            if exceeded_total > 0 and not quota["is_unlimited"]:
                quota["status"] = "CRITICAL"
                quota["usage_source_label"] = f"{exceeded_total} rechazos por cuota ({window}) · Monitoring"
            return

        # Attach per-dimension usage to breakdown rows when locations align
        breakdown = quota.get("dimensions_breakdown") or []
        by_loc = {m["location"]: m for m in matched_locations}
        for b in breakdown:
            m = by_loc.get(b["location"])
            if m:
                u_short, _, u_full = format_quota_value(
                    m["current"], raw_mu, raw_lu, refresh_suffix, metric, display_name, quota_type
                )
                b["current_usage"] = m["current"]
                b["usage_formatted"] = u_full
                if not b["is_unlimited"] and b["limit"] and b["limit"] > 0:
                    b["usage_pct"] = round((float(m["current"]) / float(b["limit"])) * 100.0, 2)

        # Pick the highest-usage dimension as headline for immediate FinOps visibility
        matched_locations.sort(
            key=lambda m: (
                float(m["current"]),
                1 if m["location"] == preferred_region else 0,
                1 if m["location"] == "global" else 0,
            ),
            reverse=True,
        )
        chosen = matched_locations[0]

        # If chosen location has a specific limit in breakdown, switch primary card context to it
        for b in breakdown:
            if b["location"] == chosen["location"]:
                quota["region"] = b["location"]
                quota["dimensions"] = b["dimensions"]
                quota["limit"] = b["limit"]
                quota["default_limit"] = b["default_limit"]
                quota["limit_short"] = b["limit_short"]
                quota["limit_formatted"] = b["limit_formatted"]
                quota["unit"] = b["unit"]
                quota["is_unlimited"] = b["is_unlimited"]
                break
        else:
            if chosen["location"] and chosen["location"] != quota["region"] and quota["region"] == "global" and (
                quota.get("dimension_keys")
            ):
                quota["region"] = chosen["location"]
                # Add observed telemetry row to breakdown so user sees exact region
                u_short_row, _, u_full_row = format_quota_value(
                    chosen["current"], raw_mu, raw_lu, refresh_suffix, metric, display_name, quota_type
                )
                pct_row = (
                    round((float(chosen["current"]) / float(quota["limit"])) * 100.0, 2)
                    if not quota["is_unlimited"] and quota["limit"] and quota["limit"] > 0
                    else None
                )
                breakdown.insert(
                    0,
                    {
                        "location": chosen["location"],
                        "dimensions": {"region": chosen["location"]},
                        "applicable_locations_count": 1,
                        "applicable_locations_sample": [chosen["location"]],
                        "limit": quota["limit"],
                        "default_limit": quota["default_limit"],
                        "limit_short": quota["limit_short"],
                        "limit_formatted": quota["limit_formatted"],
                        "unit": quota["unit"],
                        "is_unlimited": quota["is_unlimited"],
                        "current_usage": chosen["current"],
                        "usage_formatted": u_full_row,
                        "usage_pct": pct_row,
                        "has_override": False,
                    },
                )
                quota["dimensions_breakdown"] = breakdown[:40]

        u_short, _, u_full = format_quota_value(
            chosen["current"], raw_mu, raw_lu, refresh_suffix, metric, display_name, quota_type
        )
        quota["current_usage"] = chosen["current"]
        quota["latest_usage"] = chosen["latest"]
        quota["peak_usage"] = chosen["peak"]
        quota["usage_short"] = u_short
        quota["usage_formatted"] = u_full
        quota["usage_source"] = chosen["source"]
        quota["usage_source_label"] = chosen["source_label"]
        quota["last_sample_time"] = chosen["last_sample_time"]

        if quota["is_unlimited"]:
            quota["usage_pct"] = None
            quota["status"] = "UNLIMITED"
            return

        limit_val = quota.get("limit") or 0
        if limit_val > 0:
            pct = round((float(chosen["current"]) / float(limit_val)) * 100.0, 2)
        elif chosen["current"] > 0:
            pct = 100.0
        else:
            pct = 0.0
        quota["usage_pct"] = pct

        if exceeded_total > 0 or pct >= 85.0:
            quota["status"] = "CRITICAL"
        elif pct >= 70.0:
            quota["status"] = "WARNING"
        else:
            quota["status"] = "NORMAL"

    # ------------------------------------------------------------------
    # Summary & Sorting
    # ------------------------------------------------------------------
    def _quota_sort_key(self, q: Dict[str, Any]) -> Tuple[Any, ...]:
        status = q.get("status", "NO_DATA")
        exceeded = q.get("exceeded_count") or 0
        usage = q.get("current_usage")
        pct = q.get("usage_pct")

        if exceeded > 0 or status == "CRITICAL":
            tier = 0
        elif status == "WARNING":
            tier = 1
        elif usage is not None and float(usage) > 0:
            tier = 2
        elif usage is not None:
            tier = 3
        elif status == "NO_DATA":
            tier = 4
        else:  # UNLIMITED without usage
            tier = 5

        return (
            tier,
            -exceeded,
            -(float(pct) if pct is not None else -1.0),
            -(float(usage) if usage is not None else -1.0),
            1 if q.get("is_fixed") else 0,
            (q.get("service") or "").lower(),
            (q.get("name") or "").lower(),
        )

    def _compute_summary(self, quotas: List[Dict[str, Any]]) -> Dict[str, int]:
        total = len(quotas)
        with_usage = sum(1 for q in quotas if q.get("current_usage") is not None)
        active_nonzero = sum(1 for q in quotas if q.get("current_usage") is not None and float(q["current_usage"]) > 0)
        no_data = sum(1 for q in quotas if q.get("status") == "NO_DATA")
        normal = sum(1 for q in quotas if q.get("status") == "NORMAL")
        warning = sum(1 for q in quotas if q.get("status") == "WARNING")
        critical = sum(1 for q in quotas if q.get("status") == "CRITICAL")
        exceeded = sum(1 for q in quotas if (q.get("exceeded_count") or 0) > 0)
        unlimited = sum(1 for q in quotas if q.get("is_unlimited"))
        fixed = sum(1 for q in quotas if q.get("is_fixed"))
        adjustable = sum(1 for q in quotas if not q.get("is_fixed") and not q.get("is_unlimited"))

        return {
            "total_quotas": total,
            "with_usage": with_usage,
            "active_nonzero": active_nonzero,
            "no_data": no_data,
            "normal": normal,
            "warning": warning,
            "critical": critical,
            "exceeded": exceeded,
            "unlimited": unlimited,
            "fixed": fixed,
            "adjustable": adjustable,
        }

    # ------------------------------------------------------------------
    # Quota Increase Requests (Real Cloud Quotas QuotaPreference + Audit Log)
    # ------------------------------------------------------------------
    def _read_local_requests(self) -> List[Dict[str, Any]]:
        with self._db_lock:
            if not self.db_file.exists():
                return []
            try:
                with open(self.db_file, "r", encoding="utf-8") as fh:
                    data = json.load(fh)
                return list(data.get("quota_requests") or [])
            except Exception as exc:
                logger.warning("Error leyendo historial local de solicitudes: %s", exc)
                return []

    def _append_local_request(self, record: Dict[str, Any]) -> None:
        with self._db_lock:
            data: Dict[str, Any] = {}
            if self.db_file.exists():
                try:
                    with open(self.db_file, "r", encoding="utf-8") as fh:
                        data = json.load(fh)
                except Exception:
                    data = {}
            reqs = list(data.get("quota_requests") or [])
            reqs.insert(0, record)
            data["quota_requests"] = reqs[:200]
            try:
                self.db_file.parent.mkdir(parents=True, exist_ok=True)
                with open(self.db_file, "w", encoding="utf-8") as fh:
                    json.dump(data, fh, indent=2, ensure_ascii=False)
            except Exception as exc:
                logger.warning("Error guardando solicitud de cuota localmente: %s", exc)

    def _persist_request_firestore(self, project_id: str, record: Dict[str, Any]) -> bool:
        try:
            from google.cloud import firestore

            db = firestore.Client(project=project_id)
            db.collection("governance_quotas_requests").document(record["request_id"]).set(record, merge=True)
            return True
        except Exception as exc:
            logger.debug("Persistencia en Firestore de solicitud omitida: %s", exc)
            return False

    def request_quota_increase(
        self,
        quota_id: str,
        requested_limit: float,
        justification: str,
        contact_email: str,
        project_id: Optional[str] = None,
        region: Optional[str] = None,
        api_service: Optional[str] = None,
        dimensions: Optional[Dict[str, str]] = None,
        submit_to_gcp: bool = True,
        allow_below_usage: bool = False,
    ) -> Dict[str, Any]:
        """Validate and submit a real GCP quota modification (increase OR lower FinOps cap).

        - Increases (`requested_limit > current_limit`): Cloud Quotas API v1 `QuotaPreference` (POST/PATCH).
        - Decreases (`0 <= requested_limit < current_limit`): Cloud Quotas API v1 `QuotaPreference` or
          Service Usage API v1beta1 `consumerOverrides` (takes effect directly on the project!).
        - Never fabricates auto-approval or mutates real quota limits locally.
        """
        try:
            proj = self.validate_project_id(project_id)
        except ValueError as exc:
            return {"status": "error", "message": str(exc)}

        clean_qid = (quota_id or "").strip()
        if not clean_qid or len(clean_qid) > 220:
            return {"status": "error", "message": "Identificador de cuota inválido."}

        clean_email = (contact_email or "").strip()
        if not clean_email or len(clean_email) > 254 or not EMAIL_RE.match(clean_email):
            return {"status": "error", "message": "Ingresa un correo de contacto corporativo válido."}

        clean_just = (justification or "").strip()
        if len(clean_just) < 10:
            return {
                "status": "error",
                "message": "La justificación operativa debe contener al menos 10 caracteres.",
            }
        if len(clean_just) > 1000:
            clean_just = clean_just[:1000]

        if requested_limit is None or requested_limit < 0 or requested_limit >= INT64_UNLIMITED_THRESHOLD:
            return {"status": "error", "message": "El nuevo límite debe ser un número entero mayor o igual a 0."}

        req_int = int(round(float(requested_limit)))

        # Locate the target quota in live snapshot (uses warm cache to be fast)
        snapshot = self.get_quotas_snapshot(project_id=proj, preferred_region=region or None, refresh=False)
        target: Optional[Dict[str, Any]] = None
        for q in snapshot.get("data", []):
            if q.get("id") == clean_qid or q.get("quota_id") == clean_qid:
                if api_service and q.get("api_service") != api_service:
                    continue
                target = q
                break

        if not target:
            return {
                "status": "error",
                "message": f"No se encontró la cuota '{clean_qid}' en el proyecto '{proj}'. Refresca las cuotas e intenta nuevamente.",
            }

        if target.get("is_fixed"):
            return {
                "status": "error",
                "message": f"La cuota '{target['name']}' es fija del sistema y no admite modificaciones.",
            }

        if target.get("is_unlimited"):
            return {
                "status": "error",
                "message": f"La cuota '{target['name']}' es ilimitada en el proyecto '{proj}'.",
            }

        # Resolve target region/dimensions, exact current limit, default limit, and override name
        chosen_region = (region or target.get("region") or "global").strip().lower()
        if not REGION_RE.match(chosen_region):
            return {"status": "error", "message": "La región especificada no tiene un formato GCP válido."}

        effective_dims: Dict[str, str] = {}
        current_limit = target.get("limit", 0)
        default_limit = target.get("default_limit", current_limit)
        current_usage_dim = target.get("current_usage")
        existing_override_name = target.get("consumer_override_name")

        for b in target.get("dimensions_breakdown") or []:
            if b.get("location") == chosen_region:
                current_limit = b.get("limit", current_limit)
                default_limit = b.get("default_limit", current_limit)
                if b.get("current_usage") is not None:
                    current_usage_dim = b.get("current_usage")
                effective_dims = dict(b.get("dimensions") or {})
                existing_override_name = b.get("consumer_override_name") or existing_override_name
                break

        if dimensions:
            for k, v in dimensions.items():
                if k in {"region", "zone", "location"} and isinstance(v, str) and REGION_RE.match(v.strip().lower()):
                    effective_dims[k] = v.strip().lower()
        elif not effective_dims and chosen_region != "global":
            if "zone" in (target.get("dimension_keys") or []):
                effective_dims = {"zone": chosen_region}
            elif "region" in (target.get("dimension_keys") or []):
                effective_dims = {"region": chosen_region}

        if float(req_int) == float(current_limit):
            return {
                "status": "error",
                "message": f"El nuevo límite ({req_int:,}) es igual al límite efectivo actual ({int(current_limit):,}).",
            }

        is_decrease = float(req_int) < float(current_limit)
        change_direction = "DECREASE" if is_decrease else "INCREASE"

        if not is_decrease and target.get("adjustability_known") and not target.get("is_eligible_for_increase"):
            reason = target.get("ineligibility_reason") or "No elegible para ampliación."
            return {"status": "error", "message": f"Cuota no elegible para aumento: {reason}"}

        if is_decrease and current_usage_dim is not None and float(req_int) < float(current_usage_dim) and not allow_below_usage:
            return {
                "status": "error",
                "message": (
                    f"El límite propuesto ({req_int:,}) es inferior al consumo actual ({current_usage_dim:,}). "
                    "Marca la casilla de confirmación explícita si realmente deseas aplicar un tope menor al consumo."
                ),
            }

        target_api_service = target["api_service"]
        target_quota_id = target["quota_id"]
        tf_hcl = generate_terraform_snippet(
            project_id=proj,
            api_service=target_api_service,
            quota_id=target_quota_id,
            preferred_value=req_int,
            dimensions=effective_dims,
            contact_email=clean_email,
            justification=clean_just,
        )
        gcloud_cmd = generate_gcloud_command(
            project_id=proj,
            api_service=target_api_service,
            quota_id=target_quota_id,
            preferred_value=req_int,
            dimensions=effective_dims,
            contact_email=clean_email,
            justification=clean_just,
        )

        now_iso = _utcnow_iso()
        slug = re.sub(r"[^a-z0-9-]", "-", f"{target['service_key']}-{target_quota_id}-{int(time.time())}".lower())
        slug = re.sub(r"-+", "-", slug).strip("-")[:60]
        request_id = f"qreq-{slug}"

        gcp_status = "RECORDED_GOVERNANCE_TICKET"
        gcp_message = "Solicitud registrada en bitácora FinOps (modo ticket de gobernanza)."
        gcp_preference_name: Optional[str] = None
        gcp_reconciling = False
        gcp_granted_value: Optional[int] = None
        gcp_note: Optional[str] = None
        live_mutated = False

        limit_res_re = re.compile(r"^projects/[a-z0-9-]+/services/[a-z0-9.-]+/consumerQuotaMetrics/[^/\s]+/limits/[^/\s]+$")
        ov_res_re = re.compile(r"^projects/[a-z0-9-]+/services/[a-z0-9.-]+/consumerQuotaMetrics/[^/\s]+/limits/[^/\s]+/consumerOverrides/[^/\s]+$")

        if submit_to_gcp and target.get("source") == "cloudquotas_v1":
            try:
                headers = self._get_auth_headers(proj)
                headers["Content-Type"] = "application/json"
                pref_url = (
                    f"https://cloudquotas.googleapis.com/v1/projects/{quote(proj, safe='')}"
                    f"/locations/global/quotaPreferences"
                )
                payload: Dict[str, Any] = {
                    "service": target_api_service,
                    "quotaId": target_quota_id,
                    "quotaConfig": {"preferredValue": str(req_int)},
                    "contactEmail": clean_email,
                    "justification": clean_just,
                }
                if effective_dims:
                    payload["dimensions"] = effective_dims
                params_cq: Dict[str, Any] = {"quotaPreferenceId": slug}
                if is_decrease and allow_below_usage:
                    params_cq["ignoreSafetyChecks"] = "QUOTA_DECREASE_BELOW_USAGE"

                resp = requests.post(pref_url, headers=headers, params=params_cq, json=payload, timeout=20)
                if resp.status_code == 409:
                    # Update existing preference cleanly via PATCH
                    patch_params = {"updateMask": "quotaConfig.preferredValue,contactEmail,justification"}
                    if is_decrease and allow_below_usage:
                        patch_params["ignoreSafetyChecks"] = "QUOTA_DECREASE_BELOW_USAGE"
                    resp = requests.patch(f"{pref_url}/{slug}", headers=headers, params=patch_params, json=payload, timeout=20)

                if resp.status_code in {200, 201}:
                    body = resp.json()
                    q_cfg = body.get("quotaConfig") or {}
                    gcp_preference_name = body.get("name")
                    gcp_reconciling = bool(body.get("reconciling"))
                    gv = _safe_int_or_float(q_cfg.get("grantedValue"))
                    gcp_granted_value = int(gv) if gv is not None else None
                    gcp_status = "SUBMITTED_TO_GCP"
                    live_mutated = True
                    verb = "Reducción / tope" if is_decrease else "Solicitud de aumento"
                    gcp_message = (
                        f"{verb} enviada a Google Cloud Quotas API (`{slug}`). "
                        + ("En reconciliación por Google Cloud." if gcp_reconciling else "Preferencia aplicada.")
                    )
                elif resp.status_code == 403:
                    gcp_status = "PENDING_IAM_OR_MANUAL"
                    gcp_note = (
                        "Sin permiso `roles/cloudquotas.admin`. "
                        "Se registró el ticket de auditoría con Terraform HCL y comando gcloud listos para aplicar."
                    )
                    gcp_message = "Ticket registrado (requiere `roles/cloudquotas.admin` o ejecución GitOps/gcloud)."
                else:
                    logger.warning("Cloud Quotas QuotaPreference HTTP %s: %s", resp.status_code, resp.text[:300])
                    gcp_status = "PENDING_MANUAL_REVIEW"
                    gcp_note = (
                        f"Cloud Quotas API retornó HTTP {resp.status_code}. "
                        "Aplica el cambio vía Terraform IaC, gcloud CLI o Google Cloud Console."
                    )
                    gcp_message = "Ticket registrado en auditoría; requiere revisión en GCP Console o Terraform."
            except Exception as exc:
                logger.warning("Excepción enviando QuotaPreference a GCP: %s", exc)
                gcp_status = "PENDING_MANUAL_REVIEW"
                gcp_note = "No se pudo contactar a Cloud Quotas API en este momento. Usa el snippet Terraform/gcloud."
                gcp_message = "Ticket guardado en auditoría FinOps; envío directo a GCP pendiente."

        elif submit_to_gcp and target.get("source") == "serviceusage_v1beta1" and (
            is_decrease or (default_limit is not None and float(req_int) <= float(default_limit))
        ):
            # Service Usage API v1beta1 allows REAL immediate consumer overrides at or below defaultLimit!
            lim_res = (target.get("limit_resource_name") or "").strip()
            if lim_res and limit_res_re.match(lim_res):
                try:
                    headers = self._get_auth_headers(proj)
                    headers["Content-Type"] = "application/json"
                    ov_body: Dict[str, Any] = {"overrideValue": str(req_int)}
                    if effective_dims:
                        ov_body["dimensions"] = effective_dims
                    ov_params: Dict[str, Any] = {"force": "true"} if allow_below_usage else {}

                    if existing_override_name and ov_res_re.match(existing_override_name):
                        ov_url = f"https://serviceusage.googleapis.com/v1beta1/{existing_override_name}"
                        ov_params["updateMask"] = "overrideValue"
                        resp = requests.patch(ov_url, headers=headers, params=ov_params, json=ov_body, timeout=20)
                    else:
                        ov_url = f"https://serviceusage.googleapis.com/v1beta1/{lim_res}/consumerOverrides"
                        resp = requests.post(ov_url, headers=headers, params=ov_params, json=ov_body, timeout=20)

                    if resp.status_code in {200, 201}:
                        op_body = resp.json()
                        gcp_preference_name = op_body.get("name")
                        gcp_status = "OVERRIDE_APPLIED_IN_GCP"
                        gcp_granted_value = req_int
                        live_mutated = True
                        gcp_message = (
                            f"¡Límite modificado en vivo en Google Cloud (`{proj}`) a {req_int:,} mediante Consumer Override!"
                        )
                    elif resp.status_code == 403:
                        gcp_status = "PENDING_IAM_OR_MANUAL"
                        gcp_note = (
                            "Sin permiso `roles/serviceusage.serviceUsageAdmin` / `roles/servicemanagement.quotaAdmin` "
                            "para aplicar Consumer Override directo. Ticket guardado con Terraform/gcloud."
                        )
                        gcp_message = "Ticket registrado (requiere rol IAM de administración de cuotas)."
                    else:
                        logger.warning("Service Usage consumerOverride HTTP %s: %s", resp.status_code, resp.text[:300])
                        gcp_status = "PENDING_MANUAL_REVIEW"
                        gcp_note = (
                            f"Service Usage API retornó HTTP {resp.status_code} para este override. "
                            "Habilita `cloudquotas.googleapis.com` o aplica el bloque Terraform/gcloud."
                        )
                        gcp_message = "Ticket registrado en auditoría; la API no admitió el override directo."
                except Exception as exc:
                    logger.warning("Excepción aplicando consumerOverride en GCP: %s", exc)
                    gcp_status = "PENDING_MANUAL_REVIEW"
                    gcp_note = "No se pudo contactar a Service Usage API en este momento."
                    gcp_message = "Ticket guardado en auditoría FinOps."
            else:
                gcp_status = "PENDING_API_ENABLEMENT"
                gcp_note = f"Habilita `cloudquotas.googleapis.com` en `{proj}` para modificar esta cuota vía API."
                gcp_message = "Ticket FinOps registrado (`cloudquotas.googleapis.com` pendiente de habilitar)."

        elif submit_to_gcp and target.get("source") != "cloudquotas_v1":
            gcp_status = "PENDING_API_ENABLEMENT"
            gcp_note = (
                f"Los aumentos por encima del límite por defecto ({int(default_limit):,}) requieren habilitar "
                f"`cloudquotas.googleapis.com` en `{proj}` (puedes usar el botón 'Habilitar Cloud Quotas API' arriba). "
                "Mientras tanto, el ticket quedó auditado con Terraform HCL y comando gcloud listos."
            )
            gcp_message = "Ticket FinOps registrado (habilita `cloudquotas.googleapis.com` para aumentos directos vía API)."

        if live_mutated:
            self.invalidate_project_cache(proj)

        _, _, req_full_fmt = format_quota_value(
            req_int,
            target.get("raw_metric_unit"),
            target.get("raw_limit_unit"),
            target.get("refresh_label", ""),
            target.get("metric", ""),
            target.get("display_name", ""),
            target.get("quota_type", "ALLOCATION"),
        )
        _, _, prev_full_fmt = format_quota_value(
            current_limit,
            target.get("raw_metric_unit"),
            target.get("raw_limit_unit"),
            target.get("refresh_label", ""),
            target.get("metric", ""),
            target.get("display_name", ""),
            target.get("quota_type", "ALLOCATION"),
        )

        record: Dict[str, Any] = {
            "request_id": request_id,
            "project_id": proj,
            "quota_record_id": target["id"],
            "quota_id": target_quota_id,
            "quota_name": target["name"],
            "metric": target["metric"],
            "service": target["service"],
            "api_service": target_api_service,
            "region": chosen_region,
            "dimensions": effective_dims,
            "change_direction": change_direction,
            "previous_limit": current_limit,
            "previous_limit_formatted": prev_full_fmt,
            "default_limit": default_limit,
            "requested_limit": req_int,
            "requested_limit_formatted": req_full_fmt,
            "granted_value": gcp_granted_value,
            "unit": target.get("unit", ""),
            "justification": clean_just,
            "contact_email": clean_email,
            "status": gcp_status,
            "reconciling": gcp_reconciling,
            "live_mutated": live_mutated,
            "gcp_preference_name": gcp_preference_name,
            "note": gcp_note,
            "message": gcp_message,
            "requested_at": now_iso,
            "source": target.get("source") if live_mutated else "governance_audit",
            "console_url": target.get("service_request_uri") or target.get("console_url"),
            "terraform_snippet": tf_hcl,
            "gcloud_command": gcloud_cmd,
        }

        self._append_local_request(record)
        firestore_saved = self._persist_request_firestore(proj, record)
        record["persisted_firestore"] = firestore_saved

        return {
            "status": "success",
            "live_mutated": live_mutated,
            "message": gcp_message,
            "request_record": record,
        }

    def reset_quota_override(
        self,
        quota_id: str,
        project_id: Optional[str] = None,
        region: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Delete an active Service Usage v1beta1 consumerOverride to restore Google Cloud's default limit."""
        proj = self.validate_project_id(project_id)
        clean_qid = (quota_id or "").strip()
        if not clean_qid:
            return {"status": "error", "message": "Identificador de cuota inválido."}

        snapshot = self.get_quotas_snapshot(project_id=proj, preferred_region=region or None, refresh=False)
        target = next((q for q in snapshot.get("data", []) if q.get("id") == clean_qid or q.get("quota_id") == clean_qid), None)
        if not target:
            return {"status": "error", "message": "Cuota no encontrada en el proyecto."}

        chosen_region = (region or target.get("region") or "global").strip().lower()
        ov_name = target.get("consumer_override_name")
        for b in target.get("dimensions_breakdown") or []:
            if b.get("location") == chosen_region and b.get("consumer_override_name"):
                ov_name = b["consumer_override_name"]
                break

        ov_res_re = re.compile(r"^projects/[a-z0-9-]+/services/[a-z0-9.-]+/consumerQuotaMetrics/[^/\s]+/limits/[^/\s]+/consumerOverrides/[^/\s]+$")
        if not ov_name or not ov_res_re.match(ov_name):
            return {"status": "error", "message": "Esta cuota no tiene un Consumer Override activo para restablecer."}

        try:
            headers = self._get_auth_headers(proj)
            url = f"https://serviceusage.googleapis.com/v1beta1/{ov_name}"
            resp = requests.delete(url, headers=headers, timeout=20)
            if resp.status_code in {200, 201, 204}:
                self.invalidate_project_cache(proj)
                return {
                    "status": "success",
                    "message": f"Override eliminado en `{proj}`. La cuota volverá a su valor por defecto de Google Cloud.",
                }
            if resp.status_code == 403:
                return {"status": "error", "message": "Sin permisos IAM para eliminar el Consumer Override."}
            return {"status": "error", "message": f"Service Usage API retornó HTTP {resp.status_code} al restablecer."}
        except Exception as exc:
            logger.warning("Error eliminando override %s: %s", ov_name, exc)
            return {"status": "error", "message": "No se pudo contactar a Service Usage API."}

    def list_quota_requests(self, project_id: Optional[str] = None) -> Dict[str, Any]:
        """Merge live Cloud Quotas `QuotaPreference` objects with persisted governance tickets."""
        proj = self.validate_project_id(project_id)
        items: List[Dict[str, Any]] = []
        seen_pref_names = set()
        live_prefs_ok = False

        # 1. Try live Cloud Quotas API v1 quotaPreferences
        try:
            headers = self._get_auth_headers(proj)
            url = (
                f"https://cloudquotas.googleapis.com/v1/projects/{quote(proj, safe='')}"
                f"/locations/global/quotaPreferences"
            )
            resp = requests.get(url, headers=headers, params={"pageSize": 50}, timeout=12)
            if resp.status_code == 200:
                live_prefs_ok = True
                for pref in resp.json().get("quotaPreferences", []):
                    p_name = pref.get("name", "")
                    seen_pref_names.add(p_name)
                    q_cfg = pref.get("quotaConfig") or {}
                    dims = pref.get("dimensions") or {}
                    loc = dims.get("region") or dims.get("zone") or "global"
                    api_svc = pref.get("service", "")
                    svc_meta = SERVICE_BY_API.get(api_svc)
                    pref_val = _safe_int_or_float(q_cfg.get("preferredValue"))
                    granted_val = _safe_int_or_float(q_cfg.get("grantedValue"))
                    reconciling = bool(pref.get("reconciling"))
                    state_detail = q_cfg.get("stateDetail") or ""
                    items.append(
                        {
                            "request_id": p_name.split("/")[-1] if p_name else f"gcp-{len(items)}",
                            "project_id": proj,
                            "quota_id": pref.get("quotaId", ""),
                            "quota_name": beautify_quota_name(None, None, pref.get("quotaId", ""), ""),
                            "service": svc_meta["label"] if svc_meta else api_svc,
                            "api_service": api_svc,
                            "region": loc,
                            "dimensions": dims,
                            "previous_limit": None,
                            "previous_limit_formatted": "—",
                            "requested_limit": pref_val,
                            "requested_limit_formatted": _format_number(float(pref_val)) if pref_val is not None else "—",
                            "granted_value": granted_val,
                            "justification": pref.get("justification", ""),
                            "contact_email": pref.get("contactEmail", ""),
                            "status": "RECONCILING_IN_GCP" if reconciling else "GRANTED_IN_GCP" if granted_val == pref_val and pref_val is not None else "SUBMITTED_TO_GCP",
                            "reconciling": reconciling,
                            "gcp_preference_name": p_name,
                            "note": state_detail or None,
                            "requested_at": pref.get("updateTime") or pref.get("createTime") or "",
                            "source": "cloudquotas_v1",
                            "console_url": f"https://console.cloud.google.com/iam-admin/quotas?project={quote(proj, safe='')}",
                        }
                    )
        except Exception as exc:
            logger.debug("Listado live de quotaPreferences omitido: %s", exc)

        # 2. Merge local audit records (filtering by project when tagged)
        for rec in self._read_local_requests():
            rec_proj = (rec.get("project_id") or "").strip().lower()
            if rec_proj and rec_proj != proj:
                continue
            p_name = rec.get("gcp_preference_name")
            if p_name and p_name in seen_pref_names:
                continue
            items.append(rec)

        items.sort(key=lambda r: r.get("requested_at") or "", reverse=True)
        return {
            "status": "success",
            "project_id": proj,
            "live_preferences_enabled": live_prefs_ok,
            "total": len(items),
            "data": items,
        }


quota_service = GCPQuotaService()
