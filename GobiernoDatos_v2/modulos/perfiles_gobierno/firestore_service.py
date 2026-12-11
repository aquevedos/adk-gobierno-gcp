"""Servicio de Perfiles de Gobierno de Datos & Persistencia Firestore (Non-Blocking)."""

from __future__ import annotations

import copy
import json
import logging
import os
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests

from backend.gcp_utils import get_active_project_id, get_gcp_access_token

logger = logging.getLogger("firestore_service")
DB_FILE = Path(__file__).parent.parent.parent / "config" / "firestore_profiles_db.json"


class FirestoreProfileService:
    def __init__(self, project_id: Optional[str] = None, collection_name: str = "governance_profiles"):
        self.project_id = project_id or get_active_project_id()
        self.collection_name = collection_name
        self.db_file = DB_FILE
        self._lock = threading.RLock()
        self._mtime: float = -1.0
        self.data: Dict[str, Any] = {"profiles": [], "active_profile_id": "arquitecto_ingeniero"}
        self._load_local_data()

    def _load_local_data(self) -> Dict[str, Any]:
        with self._lock:
            if not self.db_file.exists():
                self.data = {"profiles": [], "active_profile_id": "arquitecto_ingeniero"}
                return self.data
            try:
                mtime = self.db_file.stat().st_mtime
            except OSError:
                mtime = -1.0
            if mtime == self._mtime and self.data.get("profiles"):
                return self.data
            try:
                with open(self.db_file, "r", encoding="utf-8") as f:
                    self.data = json.load(f)
                self._mtime = mtime
            except Exception as e:
                logger.error(f"Error loading local profiles db: {e}")
                self.data = {"profiles": [], "active_profile_id": "arquitecto_ingeniero"}
            return self.data

    def _save_local_data(self) -> bool:
        with self._lock:
            try:
                with open(self.db_file, "w", encoding="utf-8") as f:
                    json.dump(self.data, f, indent=2, ensure_ascii=False)
                self._mtime = self.db_file.stat().st_mtime
                return True
            except Exception as e:
                logger.error(f"Error saving local profiles db: {e}")
                return False

    def _sanitize_profile(self, profile: Dict[str, Any]) -> Dict[str, Any]:
        """Retorna una copia segura del perfil sin exponer contraseñas demo."""
        clean = copy.deepcopy(profile)
        clean.pop("password", None)
        return clean

    def get_all_profiles(self) -> List[Dict[str, Any]]:
        self._load_local_data()
        return [self._sanitize_profile(p) for p in self.data.get("profiles", [])]

    def authenticate_user(self, email: str, password: str) -> Optional[Dict[str, Any]]:
        self._load_local_data()
        email_clean = (email or "").strip().lower()
        pass_clean = (password or "").strip()

        for p in self.data.get("profiles", []):
            if p.get("email", "").lower() == email_clean and p.get("password") == pass_clean:
                self.set_active_profile(p.get("id"))
                return self._sanitize_profile(p)

        return None

    def get_profile(self, profile_id: str) -> Optional[Dict[str, Any]]:
        self._load_local_data()
        for p in self.data.get("profiles", []):
            if p.get("id") == profile_id:
                return self._sanitize_profile(p)
        return None

    def get_active_profile(self) -> Dict[str, Any]:
        self._load_local_data()
        active_id = self.data.get("active_profile_id", "arquitecto_ingeniero")
        p = self.get_profile(active_id)
        if p:
            return p
        profiles = self.get_all_profiles()
        return profiles[0] if profiles else {}

    def set_active_profile(self, profile_id: str, sync_async: bool = True) -> Dict[str, Any]:
        self._load_local_data()
        p = self.get_profile(profile_id)
        if not p:
            return {"status": "error", "message": f"Perfil '{profile_id}' no encontrado"}

        with self._lock:
            self.data["active_profile_id"] = profile_id
            self._save_local_data()

        # Sincronizar con Firestore en segundo plano para respuesta instantánea (<20ms)
        if sync_async:
            threading.Thread(
                target=self._sync_to_gcp_firestore,
                args=(profile_id, p),
                daemon=True,
            ).start()
        else:
            self._sync_to_gcp_firestore(profile_id, p)

        return {
            "status": "success",
            "active_profile": p,
            "message": f"Perfil activo cambiado a: {p.get('name')} ({p.get('role')})",
        }

    def calculate_maturity_diagnosis(self, answers: Dict[str, int]) -> Dict[str, Any]:
        """Calcula el diagnóstico de madurez de gobierno de datos (DMM) y Roadmap en Sprints."""
        q1 = max(1, min(5, int(answers.get("q1", 3))))
        q2 = max(1, min(5, int(answers.get("q2", 3))))
        q3 = max(1, min(5, int(answers.get("q3", 2))))
        q4 = max(1, min(5, int(answers.get("q4", 3))))
        score = q1 + q2 + q3 + q4
        max_score = 20

        if score >= 17:
            level = "Nivel 5 — Optimizado & Agéntico (Data Mesh)"
            rec = "Madurez sobresaliente. Enfocar esfuerzos en automatización de Policy as Code, soberanía de modelos RAG y Data Clean Rooms."
        elif score >= 13:
            level = "Nivel 4 — Gestionado & Medido (Gobierno Activo)"
            rec = "Base sólida en Knowledge Catalog y Dataplex. Siguiente paso: expandir Dynamic Data Masking y linaje cross-cloud."
        elif score >= 9:
            level = "Nivel 3 — Definido (Estandarización en Curso)"
            rec = "Existen controles clave, pero requieren automatización continua de Cloud DLP, calidad Dataplex y certificación formal para IA."
        else:
            level = "Nivel 2 — Repetible / Inicial"
            rec = "Priorizar inventario automatizado en Knowledge Catalog, definición de Data Stewards (RACI) y escaneo inicial de PII con SDP."

        roadmap_sprints = [
            {
                "sprint": "Sprint 1 (Semanas 1-2): Descubrimiento & Catálogo",
                "foco": f"Conectar proyectos GCP ({self.project_id}) y BD externas en Knowledge Catalog; asignar Aspect Types y Stewards por dominio.",
            },
            {
                "sprint": "Sprint 2 (Semanas 3-4): Calidad Dataplex & SDP",
                "foco": "Activar Data Quality & Profile Scans en Dataplex (>90% SLA) y Dynamic Data Masking con Policy Tags sobre columnas PII.",
            },
            {
                "sprint": "Sprint 3 (Semanas 5-6): Linaje, LookML & Certificación RAG",
                "foco": "Consolidar linaje end-to-end, publicar vistas LookML gobernadas y habilitar datasets certificados para agentes de IA.",
            },
        ]

        return {
            "score": score,
            "max_score": max_score,
            "percentage": round((score / max_score) * 100, 1),
            "maturity_level": level,
            "recommendation": rec,
            "dimensions": {
                "catalogo": q1,
                "calidad_dataplex": q2,
                "proteccion_pii_dlp": q3,
                "adopcion_ia_rag": q4,
            },
            "roadmap_sprints": roadmap_sprints,
        }

    def sync_all_profiles_to_firestore(self) -> Dict[str, Any]:
        """Sincroniza todos los perfiles gobernados hacia Cloud Firestore usando credenciales cacheadas."""
        self._load_local_data()
        profiles = self.get_all_profiles()
        synced_count = 0
        errors: List[str] = []

        for p in profiles:
            doc_id = p.get("id")
            if doc_id:
                ok = self._sync_to_gcp_firestore(doc_id, p)
                if ok:
                    synced_count += 1
                else:
                    errors.append(f"No se pudo sincronizar '{doc_id}'")

        return {
            "status": "success" if synced_count == len(profiles) else ("partial" if synced_count > 0 else "fallback_local"),
            "mode": "FIRESTORE_REST_API",
            "synced_count": synced_count,
            "total_profiles": len(profiles),
            "errors": errors,
        }

    def _sync_to_gcp_firestore(self, doc_id: str, payload: Dict[str, Any]) -> bool:
        try:
            token = get_gcp_access_token(self.project_id)
            if not token:
                return False

            url = (
                f"https://firestore.googleapis.com/v1/projects/{self.project_id}"
                f"/databases/(default)/documents/{self.collection_name}/{doc_id}"
            )
            headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
            fields = {
                "id": {"stringValue": str(payload.get("id", ""))},
                "name": {"stringValue": str(payload.get("name", ""))},
                "user_name": {"stringValue": str(payload.get("user_name", ""))},
                "email": {"stringValue": str(payload.get("email", ""))},
                "role": {"stringValue": str(payload.get("role", ""))},
                "mission": {"stringValue": str(payload.get("mission", ""))},
                "avatar": {"stringValue": str(payload.get("avatar", "⚙️"))},
            }
            res = requests.patch(url, headers=headers, json={"fields": fields}, timeout=4)
            return res.status_code in (200, 201)
        except Exception as e:
            logger.debug(f"Sync a Firestore omitido (se usa caché local). Detalle: {e}")
            return False


firestore_profile_service = FirestoreProfileService()
