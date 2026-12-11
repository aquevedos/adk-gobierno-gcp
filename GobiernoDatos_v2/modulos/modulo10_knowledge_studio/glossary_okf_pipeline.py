"""L400 Glossary Parsing Pipeline (pdf-to-markdown -> Term & Definition -> glossary-to-okf -> /OKF/glossary)
and Platform CE Terraform IaC Generator for Knowledge Catalog & Sensitive Data Protection (SDP).

Security notes:
- Validates magic bytes for PDF (%PDF-) and ZIP/DOCX (PK..) before parsing.
- Uses defusedxml for DOCX XML extraction and explicitly rejects DTD/ENTITY declarations (XXE defense).
- Enforces path-traversal checks and ZIP entry size/count limits (Zip Slip & Zip Bomb defense).
- TODO(security): Integrate antivirus / CDR macro-stripping pipeline before accepting untrusted external files in multi-tenant production deployments.
"""

from __future__ import annotations

import csv
import datetime
import hashlib
import io
import json
import logging
import os
import re
import shutil
import zipfile
from typing import Any, Callable, Dict, List, Optional, Tuple

import defusedxml.ElementTree as DefusedET
import yaml

logger = logging.getLogger("knowledge_studio.glossary_pipeline")

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CONFIG_DIR = os.path.join(BASE_DIR, "config")
GLOSSARY_DB_PATH = os.path.join(CONFIG_DIR, "knowledge_studio_glossary.json")
OKF_GLOSSARY_EXPORT_ROOT = os.path.join(BASE_DIR, "exports", "OKF", "glossary")

MAX_DOCX_XML_BYTES = 8 * 1024 * 1024
MAX_TERMS_PER_FILE = 250
GLOSSARY_ALLOWED_EXTS = {
    ".pdf", ".docx", ".md", ".markdown", ".txt", ".csv", ".tsv", ".json", ".yaml", ".yml",
}

_SAFE_ID_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$")
_SAFE_GCP_PROJECT_RE = re.compile(r"^[a-z][a-z0-9-]{4,30}$")
_SAFE_GCP_LOC_RE = re.compile(r"^[a-z0-9-]{2,32}$")


def _utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _slugify(value: str, default: str = "term") -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "-", (value or "").strip().lower()).strip("-_")
    cleaned = re.sub(r"-{2,}", "-", cleaned)
    return cleaned[:72] or default


def validate_magic_bytes(ext: str, raw_bytes: bytes) -> None:
    """Validates binary container magic bytes for PDF, ZIP, and DOCX uploads."""
    low = (ext or "").lower()
    if low == ".pdf":
        # Some PDFs include a small leading whitespace/BOM before %PDF-
        head = raw_bytes[:1024]
        if b"%PDF-" not in head:
            raise ValueError("❌ El archivo no tiene cabecera binaria PDF válida (%PDF-).")
    elif low in (".zip", ".docx"):
        if len(raw_bytes) < 4 or raw_bytes[:4] not in (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08"):
            raise ValueError(f"❌ El archivo '{low}' no tiene firma binaria ZIP/OOXML válida.")


def extract_docx_to_markdown(docx_bytes: bytes) -> Tuple[str, int]:
    """Hardened OOXML (.docx) -> Markdown extractor using defusedxml with zero DTD/XXE."""
    validate_magic_bytes(".docx", docx_bytes)
    paragraphs: List[str] = []
    table_lines: List[str] = []

    try:
        with zipfile.ZipFile(io.BytesIO(docx_bytes)) as zf:
            names = zf.namelist()
            if len(names) > 400:
                raise ValueError("❌ Archivo DOCX excede el límite seguro de entradas internas.")
            for m in names:
                norm = m.replace("\\", "/")
                if norm.startswith("/") or ".." in norm.split("/"):
                    raise ValueError("❌ Archivo DOCX contiene rutas internas inválidas (path traversal).")
            if "word/document.xml" not in names:
                raise ValueError("❌ El archivo .docx no contiene word/document.xml.")
            info = zf.getinfo("word/document.xml")
            if info.file_size > MAX_DOCX_XML_BYTES:
                raise ValueError("❌ Contenido XML del DOCX excede el límite seguro de 8 MB.")
            xml_bytes = zf.read("word/document.xml")
    except zipfile.BadZipFile:
        raise ValueError("❌ Archivo .docx corrupto o inválido.")

    # Extra defense-in-depth before defusedxml parsing
    if b"<!DOCTYPE" in xml_bytes[:4096].upper() or b"<!ENTITY" in xml_bytes[:4096].upper():
        raise ValueError("❌ Declaraciones DTD/ENTITY bloqueadas por seguridad XML (XXE).")

    root = DefusedET.fromstring(xml_bytes)
    w_ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

    body = root.find(f"{w_ns}body")
    if body is None:
        return "", 1

    for child in body:
        if child.tag == f"{w_ns}p":
            style_el = child.find(f"{w_ns}pPr/{w_ns}pStyle")
            style_val = (style_el.attrib.get(f"{w_ns}val", "") if style_el is not None else "").lower()
            texts = [t.text for t in child.iter(f"{w_ns}t") if t.text]
            line = "".join(texts).strip()
            if not line:
                continue
            if "heading1" in style_val or "titulo1" in style_val or style_val == "title":
                paragraphs.append(f"# {line}")
            elif "heading2" in style_val or "titulo2" in style_val:
                paragraphs.append(f"## {line}")
            elif "heading3" in style_val or "titulo3" in style_val:
                paragraphs.append(f"### {line}")
            else:
                paragraphs.append(line)
        elif child.tag == f"{w_ns}tbl":
            rows_txt: List[List[str]] = []
            for tr in child.findall(f"{w_ns}tr")[:300]:
                cells: List[str] = []
                for tc in tr.findall(f"{w_ns}tc")[:12]:
                    c_txt = " ".join(
                        "".join(t.text for t in p.iter(f"{w_ns}t") if t.text).strip()
                        for p in tc.findall(f"{w_ns}p")
                    ).strip()
                    cells.append(c_txt.replace("|", "\\|"))
                if any(cells):
                    rows_txt.append(cells)
            if rows_txt:
                ncols = max(len(r) for r in rows_txt)
                padded = [r + [""] * (ncols - len(r)) for r in rows_txt]
                table_lines.append("| " + " | ".join(padded[0]) + " |")
                table_lines.append("| " + " | ".join(["---"] * ncols) + " |")
                for r in padded[1:]:
                    table_lines.append("| " + " | ".join(r) + " |")
                paragraphs.extend(["", *table_lines, ""])
                table_lines = []

    md = "\n\n".join(paragraphs).strip()
    approx_pages = max(1, len(md) // 2600 + 1) if md else 1
    return md, approx_pages


def convert_raw_text_to_markdown(raw_text: str, ext: str, title: str) -> str:
    """Agent Skill: `pdf-to-markdown` (and multi-format -> normalized Markdown)."""
    low = (ext or ".txt").lower()
    text = (raw_text or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        return f"# {title}\n\nNo description in source.\n"

    if low in (".md", ".markdown"):
        return text

    if low in (".csv", ".tsv"):
        delim = "\t" if low == ".tsv" else ","
        try:
            sample = text[:2048]
            if low == ".csv" and sample.count(";") > sample.count(","):
                delim = ";"
            reader = list(csv.reader(io.StringIO(text), delimiter=delim))
            if len(reader) >= 2:
                headers = [h.strip().replace("|", "\\|") for h in reader[0]]
                ncols = len(headers)
                lines = [
                    f"# {title}",
                    "",
                    "| " + " | ".join(headers) + " |",
                    "| " + " | ".join(["---"] * ncols) + " |",
                ]
                for row in reader[1 : MAX_TERMS_PER_FILE + 1]:
                    if not any(c.strip() for c in row):
                        continue
                    padded = [c.strip().replace("|", "\\|").replace("\n", " ") for c in row[:ncols]]
                    padded += [""] * (ncols - len(padded))
                    lines.append("| " + " | ".join(padded) + " |")
                return "\n".join(lines) + "\n"
        except Exception as err:
            logger.debug("CSV markdown formatting fallback: %s", err)

    if low in (".json", ".yaml", ".yml"):
        try:
            parsed = json.loads(text) if low == ".json" else yaml.safe_load(text)
            rows = _extract_items_from_structured(parsed)
            if rows:
                md_parts = [f"# {title}", ""]
                for item in rows[:MAX_TERMS_PER_FILE]:
                    md_parts.append(f"## {item['term']}")
                    md_parts.append(item["definition"] or "No description in source.")
                    if item.get("domain"):
                        md_parts.append(f"- **Domain:** {item['domain']}")
                    if item.get("synonyms"):
                        md_parts.append(f"- **Synonyms:** {', '.join(item['synonyms'])}")
                    if item.get("formula"):
                        md_parts.append(f"- **Formula:** `{item['formula']}`")
                    md_parts.append("")
                return "\n".join(md_parts).strip() + "\n"
        except Exception as err:
            logger.debug("Structured markdown formatting fallback: %s", err)

    # PDF / TXT normalization into clean Markdown headings, bullets, and paragraphs
    out_lines: List[str] = [f"# {title}", ""]
    blank_streak = 0
    for raw_ln in text.splitlines()[:4000]:
        ln = re.sub(r"[ \t]{3,}", "  ", raw_ln.rstrip())
        stripped = ln.strip()
        if not stripped:
            blank_streak += 1
            if blank_streak <= 1:
                out_lines.append("")
            continue
        blank_streak = 0
        if stripped == "---":
            out_lines.append("\n---\n")
            continue
        # Detect numbered or all-caps section headings
        if re.match(r"^(?:\d+\.)+\s+[A-ZÁÉÍÓÚÑ0-9].{2,80}$", stripped) and not stripped.endswith("."):
            out_lines.append(f"## {stripped}")
        elif (
            4 <= len(stripped) <= 68
            and stripped.isupper()
            and sum(ch.isalpha() for ch in stripped) >= 3
            and ":" not in stripped
        ):
            out_lines.append(f"## {stripped.title()}")
        elif re.match(r"^[•▪◦●■–—-]\s+", stripped):
            out_lines.append("- " + re.sub(r"^[•▪◦●■–—-]\s+", "", stripped))
        else:
            out_lines.append(stripped)
    return "\n".join(out_lines).strip() + "\n"


def _extract_items_from_structured(obj: Any) -> List[Dict[str, Any]]:
    """Extracts glossary term entries from JSON/YAML dicts or lists."""
    raw_list: List[Any] = []
    if isinstance(obj, list):
        raw_list = obj
    elif isinstance(obj, dict):
        for key in ("terms", "glossary", "definitions", "items", "entries"):
            if isinstance(obj.get(key), list):
                raw_list = obj[key]
                break
        if not raw_list:
            # Handle simple { "Term": "Definition" } mapping
            out_map: List[Dict[str, Any]] = []
            for k, v in obj.items():
                if isinstance(k, str) and isinstance(v, str) and len(k.strip()) >= 2 and len(v.strip()) >= 4:
                    out_map.append({"term": k.strip(), "definition": v.strip()})
            return out_map

    results: List[Dict[str, Any]] = []
    for entry in raw_list:
        if not isinstance(entry, dict):
            continue
        term = (
            entry.get("term")
            or entry.get("name")
            or entry.get("termino")
            or entry.get("término")
            or entry.get("title")
            or entry.get("display_name")
            or entry.get("metric")
            or entry.get("kpi")
            or ""
        )
        definition = (
            entry.get("definition")
            or entry.get("definicion")
            or entry.get("definición")
            or entry.get("description")
            or entry.get("descripcion")
            or entry.get("meaning")
            or ""
        )
        term_s = str(term).strip()
        def_s = str(definition).strip()
        if not term_s:
            continue
        syn_raw = entry.get("synonyms") or entry.get("sinonimos") or entry.get("aliases") or []
        if isinstance(syn_raw, str):
            syns = [s.strip() for s in re.split(r"[;,|]", syn_raw) if s.strip()]
        elif isinstance(syn_raw, list):
            syns = [str(s).strip() for s in syn_raw if str(s).strip()]
        else:
            syns = []
        results.append({
            "term": term_s[:140],
            "definition": def_s[:2400],
            "domain": str(entry.get("domain") or entry.get("dominio") or entry.get("category") or "").strip()[:60],
            "synonyms": syns[:10],
            "formula": str(entry.get("formula") or entry.get("fórmula") or entry.get("calculation") or "").strip()[:400],
            "owner": str(entry.get("owner") or entry.get("steward") or entry.get("approved_by") or "").strip()[:100],
        })
    return results


def split_markdown_into_terms(
    markdown_text: str,
    source_file: str,
    source_uri: str,
    default_domain: str = "general",
    raw_ext: str = ".md",
    raw_text_for_structured: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Deterministic grounded splitter: extracts verbatim Term & Definition pairs without hallucination."""
    extracted: List[Dict[str, Any]] = []
    seen_slugs: set[str] = set()

    def _push(
        term: str,
        definition: str,
        domain: str = "",
        synonyms: Optional[List[str]] = None,
        formula: str = "",
        owner: str = "",
        pattern_kind: str = "markdown",
    ) -> None:
        t_clean = re.sub(r"^\*\*|\*\*$", "", (term or "").strip()).strip("`#:—–- ")
        d_clean = (definition or "").strip()
        if len(t_clean) < 2 or len(t_clean) > 120:
            return
        low_t = t_clean.lower()
        if low_t in {
            "term", "término", "termino", "definition", "definición", "definicion",
            "table of contents", "contenido", "índice", "indice", "glosario", "glossary",
            "introduction", "introducción", "overview", "resumen", "references", "referencias",
            "provenance & governance", "contents", "entry", "summary", "column",
        }:
            return
        if len(d_clean) < 6:
            return
        # Clean metadata sub-lines from definition if embedded
        syn_list = list(synonyms or [])
        dom_val = (domain or "").strip()
        form_val = (formula or "").strip()
        own_val = (owner or "").strip()

        def_lines: List[str] = []
        for ln in d_clean.splitlines():
            s = ln.strip()
            m_syn = re.match(r"^(?:-\s*)?(?:\*\*)?(?:synonyms?|sin[oó]nimos?|aliases?)(?:\*\*)?\s*:\s*(.+)$", s, re.I)
            m_dom = re.match(r"^(?:-\s*)?(?:\*\*)?(?:domain|dominio|categor[yía]+)(?:\*\*)?\s*:\s*(.+)$", s, re.I)
            m_frm = re.match(r"^(?:-\s*)?(?:\*\*)?(?:f[oó]rmula|calculation|c[aá]lculo|sql)(?:\*\*)?\s*:\s*(.+)$", s, re.I)
            m_own = re.match(r"^(?:-\s*)?(?:\*\*)?(?:owner|steward|responsable|propietario)(?:\*\*)?\s*:\s*(.+)$", s, re.I)
            if m_syn and not syn_list:
                syn_list = [x.strip() for x in re.split(r"[;,|]", m_syn.group(1)) if x.strip()][:10]
            elif m_dom and not dom_val:
                dom_val = m_dom.group(1).strip()[:60]
            elif m_frm and not form_val:
                form_val = m_frm.group(1).strip().strip("`")[:400]
            elif m_own and not own_val:
                own_val = m_own.group(1).strip()[:100]
            else:
                def_lines.append(ln)
        final_def = "\n".join(def_lines).strip() or d_clean

        slug = _slugify(t_clean, "term")
        if slug in seen_slugs:
            return
        seen_slugs.add(slug)
        sha = hashlib.sha256(f"{source_uri}:{slug}".encode("utf-8")).hexdigest()[:8]
        extracted.append({
            "id": f"term_{slug[:40]}_{sha}",
            "slug": slug,
            "term": t_clean,
            "definition": final_def[:2400],
            "domain": (dom_val or default_domain or "general").strip().lower()[:60],
            "synonyms": syn_list,
            "formula": form_val,
            "owner": own_val,
            "source_file": source_file,
            "source_uri": source_uri,
            "pattern": pattern_kind,
            "okf_path": f"OKF/glossary/{slug}.md",
            "bundle_path": f"bundle/documents/glossary/{slug}.md",
            "created_at": _utc_now_iso(),
        })

    # Strategy 0: Structured JSON / YAML direct parse (highest fidelity)
    if raw_ext in (".json", ".yaml", ".yml") and raw_text_for_structured:
        try:
            parsed = json.loads(raw_text_for_structured) if raw_ext == ".json" else yaml.safe_load(raw_text_for_structured)
            for item in _extract_items_from_structured(parsed)[:MAX_TERMS_PER_FILE]:
                _push(
                    item["term"],
                    item["definition"],
                    domain=item.get("domain", ""),
                    synonyms=item.get("synonyms"),
                    formula=item.get("formula", ""),
                    owner=item.get("owner", ""),
                    pattern_kind=f"structured-{raw_ext.lstrip('.')}",
                )
            if extracted:
                return extracted
        except Exception:
            pass

    lines = (markdown_text or "").splitlines()

    # Strategy 1: Markdown tables (| Term | Definition | ... |)
    i = 0
    while i < len(lines) - 1 and len(extracted) < MAX_TERMS_PER_FILE:
        ln = lines[i].strip()
        nxt = lines[i + 1].strip()
        if ln.startswith("|") and "|" in ln[1:] and re.match(r"^\|[\s:|\-]+\|$", nxt):
            headers = [h.strip().lower() for h in ln.strip("|").split("|")]
            t_idx = next((k for k, h in enumerate(headers) if any(w in h for w in ("term", "término", "termino", "concept", "metric", "métrica", "kpi", "name", "nombre", "glosario"))), 0)
            d_idx = next((k for k, h in enumerate(headers) if any(w in h for w in ("defini", "descrip", "meaning", "significado", "detail", "detalle", "summary"))), 1 if len(headers) > 1 else -1)
            dom_idx = next((k for k, h in enumerate(headers) if any(w in h for w in ("domain", "dominio", "categor", "area", "área"))), -1)
            syn_idx = next((k for k, h in enumerate(headers) if any(w in h for w in ("synon", "sinón", "sinon", "alias", "acrón", "acron"))), -1)
            frm_idx = next((k for k, h in enumerate(headers) if any(w in h for w in ("formul", "fórmul", "calc", "sql", "regla"))), -1)
            own_idx = next((k for k, h in enumerate(headers) if any(w in h for w in ("owner", "steward", "respons", "propiet", "approv"))), -1)
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|") and len(extracted) < MAX_TERMS_PER_FILE:
                cells = [c.strip().replace("\\|", "|") for c in lines[i].strip().strip("|").split("|")]
                if d_idx >= 0 and len(cells) > max(t_idx, d_idx):
                    syns = [s.strip() for s in re.split(r"[;,]", cells[syn_idx]) if s.strip()] if (syn_idx >= 0 and len(cells) > syn_idx) else []
                    _push(
                        cells[t_idx],
                        cells[d_idx],
                        domain=cells[dom_idx] if (dom_idx >= 0 and len(cells) > dom_idx) else "",
                        synonyms=syns,
                        formula=cells[frm_idx] if (frm_idx >= 0 and len(cells) > frm_idx) else "",
                        owner=cells[own_idx] if (own_idx >= 0 and len(cells) > own_idx) else "",
                        pattern_kind="markdown-table",
                    )
                i += 1
            continue
        i += 1

    # Strategy 2: Markdown headings (## Term / ### Term -> following paragraph(s))
    cur_heading: Optional[str] = None
    cur_buf: List[str] = []
    for ln in lines:
        m_h = re.match(r"^(#{2,4})\s+(.+?)\s*$", ln.strip())
        if m_h:
            if cur_heading and cur_buf and len(extracted) < MAX_TERMS_PER_FILE:
                body_txt = "\n".join(cur_buf).strip()
                # Avoid swallowing large prose sections that actually contain bold bullet lists
                bullet_terms = sum(
                    1 for b in cur_buf if re.match(r"^\s*(?:[-*]\s+)?\*\*[^*]{2,80}\*\*\s*[:—–-]\s*.{6,}", b)
                )
                if bullet_terms < 2 and not body_txt.startswith("|"):
                    _push(cur_heading, body_txt, pattern_kind="markdown-heading")
            cur_heading = m_h.group(2).strip()
            cur_buf = []
        elif cur_heading is not None:
            if ln.strip() == "---":
                if cur_buf and len(extracted) < MAX_TERMS_PER_FILE:
                    body_txt = "\n".join(cur_buf).strip()
                    if not body_txt.startswith("|"):
                        _push(cur_heading, body_txt, pattern_kind="markdown-heading")
                cur_heading = None
                cur_buf = []
            else:
                cur_buf.append(ln)
    if cur_heading and cur_buf and len(extracted) < MAX_TERMS_PER_FILE:
        body_txt = "\n".join(cur_buf).strip()
        bullet_terms = sum(
            1 for b in cur_buf if re.match(r"^\s*(?:[-*]\s+)?\*\*[^*]{2,80}\*\*\s*[:—–-]\s*.{6,}", b)
        )
        if bullet_terms < 2 and not body_txt.startswith("|"):
            _push(cur_heading, body_txt, pattern_kind="markdown-heading")

    # Strategy 3: Bold bullets / bold inline definitions (`- **ACV**: Annual Contract Value...`)
    for ln in lines:
        if len(extracted) >= MAX_TERMS_PER_FILE:
            break
        m_b = re.match(r"^\s*(?:[-*•]\s+)?\*\*([^*]{2,90})\*\*\s*(?::|—|–|-)\s*(.{8,})$", ln)
        if m_b:
            _push(m_b.group(1), m_b.group(2), pattern_kind="bold-definition")

    # Strategy 4: Plain `Term: Definition` lines (common in PDFs exported to text)
    if len(extracted) < 2:
        for ln in lines:
            if len(extracted) >= MAX_TERMS_PER_FILE:
                break
            s = ln.strip()
            if s.startswith("#") or s.startswith("|") or s.startswith("http"):
                continue
            m_c = re.match(r"^(?:[-*•]\s+)?([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ0-9 ()/_&-]{1,65})\s*:\s+(.{12,})$", s)
            if m_c:
                cand_term = m_c.group(1).strip()
                if cand_term.lower() not in {"note", "nota", "source", "fuente", "example", "ejemplo", "warning", "formula", "fórmula", "domain", "dominio", "synonyms", "sinónimos", "owner", "steward", "http", "https"}:
                    _push(cand_term, m_c.group(2), pattern_kind="colon-line")

    # Strategy 5: Grounded verbatim section/paragraph fallback for general PDFs/SOPs
    # Never invents definitions — chunks real headings/paragraphs from the document into OKF concepts.
    if not extracted:
        blocks = [b.strip() for b in re.split(r"\n{2,}|\n---\n", markdown_text or "") if b.strip()]
        sec_idx = 0
        for blk in blocks:
            if len(extracted) >= 18:
                break
            b_lines = [l.strip() for l in blk.splitlines() if l.strip() and l.strip() != "---"]
            if not b_lines:
                continue
            first = b_lines[0].lstrip("#").strip()
            if len(first) < 4 or first.isdigit():
                continue
            if len(b_lines) >= 2 and len(first) <= 85:
                body = "\n".join(b_lines[1:]).strip()
                if len(body) >= 20:
                    sec_idx += 1
                    _push(first, body[:1800], pattern_kind="pdf-section")
                    continue
            joined = " ".join(b_lines).strip()
            if len(joined) >= 60:
                sec_idx += 1
                base_lbl = os.path.splitext(source_file)[0].replace("_", " ").replace("-", " ").strip()[:40] or "Documento"
                _push(f"{base_lbl} — Sección {sec_idx}", joined[:1800], pattern_kind="pdf-section")

    return extracted


def compile_glossary_term_to_okf(
    term: Dict[str, Any],
    parent_entry_id: str = "documents/glossary",
    now_iso: Optional[str] = None,
) -> str:
    """Agent Skill: `glossary-to-okf` — compiles a single Term & Definition into OKF v0.2 Markdown."""
    ts = now_iso or _utc_now_iso()
    slug = term.get("slug") or _slugify(term.get("term", "term"))
    src_id = f"glossary-src-{_slugify(term.get('source_file', 'source'))[:28]}"
    first_sentence = (term.get("definition") or "No description in source.").splitlines()[0].strip()
    short_desc = first_sentence[:240] if first_sentence else f"Business glossary definition for {term.get('term')}."

    tags = ["glossary", "concept"]
    dom = (term.get("domain") or "").strip().lower()
    if dom and dom not in tags:
        tags.append(_slugify(dom, "general"))

    fm: Dict[str, Any] = {
        "type": "Concept",
        "title": term.get("term") or slug,
        "description": short_desc,
        "tags": tags,
        "status": "draft",
        "generated": {"by": "knowledge-studio/glossary-to-okf", "at": ts},
        "sources": [
            {
                "id": src_id,
                "resource": term.get("source_uri") or f"upload://{term.get('source_file', 'glossary')}",
                "title": term.get("source_file") or "Customer-provided Glossary",
            }
        ],
        "extra": {
            "resource": {"parent": parent_entry_id},
            "glossary_term": {
                "slug": slug,
                "domain": dom or "general",
                "synonyms": term.get("synonyms") or [],
                "owner": term.get("owner") or "",
                "extraction_pattern": term.get("pattern") or "manual",
            },
        },
    }

    body: List[str] = [
        f"# {term.get('term') or slug}",
        "",
        "## Definition",
        f"{(term.get('definition') or 'No description in source.').strip()}[^{src_id}]",
    ]
    if term.get("formula"):
        body.extend([
            "",
            "## Calculation / Rule (Verbatim)",
            f"- **Formula:** `{term['formula']}`",
        ])
    meta_rows: List[str] = [
        f"- **Domain:** `{dom or 'general'}`",
    ]
    if term.get("synonyms"):
        meta_rows.append(f"- **Synonyms / Aliases:** {', '.join(f'`{s}`' for s in term['synonyms'])}")
    if term.get("owner"):
        meta_rows.append(f"- **Steward / Owner:** {term['owner']}")
    meta_rows.append(f"- **Source Document:** `{term.get('source_file', 'manual')}` (`{term.get('source_uri', 'manual')}`)")
    body.extend(["", "## Governance Metadata", *meta_rows, "", f"[^{src_id}]: {term.get('source_file', 'Customer-provided terms')} ({term.get('source_uri', 'manual')})"])

    fm_yaml = yaml.safe_dump(fm, sort_keys=False, allow_unicode=True).strip()
    return f"---\n{fm_yaml}\n---\n" + "\n".join(body) + "\n"


def compile_glossary_folder_okf(terms: List[Dict[str, Any]], save_to_disk: bool = True) -> Dict[str, Any]:
    """Generates the full `/OKF/glossary` folder tree and persists it safely under exports/OKF/glossary."""
    ts = _utc_now_iso()
    files: Dict[str, str] = {}
    index_rows: List[str] = []
    used_slugs: set[str] = set()

    for t in sorted(terms, key=lambda x: (x.get("term") or "").lower()):
        slug = t.get("slug") or _slugify(t.get("term", "term"))
        if slug in used_slugs:
            slug = f"{slug}-{(t.get('id') or 'x')[-4:]}"
        used_slugs.add(slug)
        t_copy = dict(t)
        t_copy["slug"] = slug
        files[f"OKF/glossary/{slug}.md"] = compile_glossary_term_to_okf(
            t_copy, parent_entry_id="documents/glossary", now_iso=ts
        )
        one_line = ((t.get("definition") or "").splitlines()[0] if t.get("definition") else "No description in source.").replace("|", "\\|")[:110]
        index_rows.append(
            f"| [{t.get('term')}](/documents/glossary/{slug}.md) | `{t.get('domain') or 'general'}` | {one_line} |"
        )

    idx_fm = {
        "type": "Knowledge Base Index",
        "title": "Business Glossary Terms (OKF v0.2)",
        "description": f"Parsed customer glossary containing {len(terms)} grounded business term definition(s) generated by pdf-to-markdown + glossary-to-okf.",
        "generated": {"by": "knowledge-studio/glossary-to-okf", "at": ts},
        "extra": {"resource": {"parent": "documents"}},
    }
    files["OKF/glossary.md"] = (
        f"---\n{yaml.safe_dump(idx_fm, sort_keys=False, allow_unicode=True).strip()}\n---\n"
        "# Business Glossary Terms (`/OKF/glossary`)\n\n"
        "| Term | Domain | Definition Summary |\n| :--- | :--- | :--- |\n"
        + ("\n".join(index_rows) if index_rows else "| — | — | No terms parsed yet. |")
        + "\n"
    )

    disk_path: Optional[str] = None
    if save_to_disk and terms:
        export_base = os.path.realpath(os.path.join(BASE_DIR, "exports"))
        target_root = os.path.realpath(os.path.join(export_base, "OKF"))
        if not target_root.startswith(export_base + os.sep):
            raise ValueError("Ruta de exportación OKF inválida.")
        glossary_dir = os.path.join(target_root, "glossary")
        if os.path.exists(glossary_dir):
            shutil.rmtree(glossary_dir)
        os.makedirs(glossary_dir, exist_ok=True)
        for rel_path, content in files.items():
            full_target = os.path.realpath(os.path.join(export_base, rel_path))
            if not full_target.startswith(target_root + os.sep):
                raise ValueError(f"Ruta no permitida: {rel_path}")
            os.makedirs(os.path.dirname(full_target), exist_ok=True)
            with open(full_target, "w", encoding="utf-8") as fh:
                fh.write(content)
        disk_path = glossary_dir

    return {
        "okf_version": "0.2",
        "generated_at": ts,
        "terms_count": len(terms),
        "files_count": len(files),
        "disk_path": disk_path,
        "file_list": sorted(files.keys()),
        "files": files,
    }


class GlossaryOKFPipeline:
    """Manages persistent L400 Glossary Parsing runs & `/OKF/glossary` compilation."""

    def __init__(self) -> None:
        os.makedirs(CONFIG_DIR, exist_ok=True)

    def _load(self) -> Dict[str, Any]:
        if not os.path.exists(GLOSSARY_DB_PATH):
            return {"terms": [], "runs": [], "updated_at": None}
        try:
            with open(GLOSSARY_DB_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                data.setdefault("terms", [])
                data.setdefault("runs", [])
                return data
        except Exception as err:
            logger.warning("No se pudo leer knowledge_studio_glossary.json: %s", err)
        return {"terms": [], "runs": [], "updated_at": None}

    def _save(self, data: Dict[str, Any]) -> None:
        data["updated_at"] = _utc_now_iso()
        with open(GLOSSARY_DB_PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)

    def get_state(self) -> Dict[str, Any]:
        data = self._load()
        terms = data.get("terms", [])
        compiled = compile_glossary_folder_okf(terms, save_to_disk=False) if terms else {
            "okf_version": "0.2",
            "generated_at": None,
            "terms_count": 0,
            "files_count": 0,
            "disk_path": None,
            "file_list": [],
            "files": {},
        }
        return {
            "terms": terms,
            "terms_count": len(terms),
            "runs": (data.get("runs") or [])[:15],
            "updated_at": data.get("updated_at"),
            "okf_glossary": compiled,
        }

    def list_terms(self) -> List[Dict[str, Any]]:
        return self._load().get("terms", [])

    def run_pipeline_on_bytes(
        self,
        filename: str,
        raw_bytes: bytes,
        extract_pdf_fn: Callable[[bytes], Tuple[str, int, str]],
        mask_dlp_fn: Callable[[str, bool], Tuple[str, List[Dict[str, Any]], str]],
        source_uri: Optional[str] = None,
        domain: str = "general",
        scan_dlp: bool = True,
        replace_existing_from_source: bool = True,
    ) -> Dict[str, Any]:
        """Executes end-to-end: Customer Terms -> pdf-to-markdown -> Term Split -> glossary-to-okf."""
        safe_name = os.path.basename((filename or "glossary.md").replace("\\", "/")).strip()
        safe_name = re.sub(r"[^\w.\- ()]", "_", safe_name)[:140] or "glossary.md"
        ext = os.path.splitext(safe_name.lower())[1]
        if ext not in GLOSSARY_ALLOWED_EXTS:
            raise ValueError(
                f"❌ Formato '{ext}' no soportado para Glossary Parsing. Usa: {', '.join(sorted(GLOSSARY_ALLOWED_EXTS))}."
            )
        validate_magic_bytes(ext, raw_bytes)
        origin = source_uri or f"upload://{safe_name}"
        base_title = os.path.splitext(safe_name)[0].replace("_", " ").replace("-", " ").strip() or "Customer Glossary"

        # Stage 1: pdf-to-markdown / multi-format extraction
        page_count = 1
        extractor = f"skill:pdf-to-markdown ({ext.lstrip('.')})"
        if ext == ".pdf":
            raw_text, page_count, pdf_eng = extract_pdf_fn(raw_bytes)
            extractor = f"skill:pdf-to-markdown ({pdf_eng})"
            markdown_raw = convert_raw_text_to_markdown(raw_text, ext, base_title)
        elif ext == ".docx":
            markdown_raw, page_count = extract_docx_to_markdown(raw_bytes)
            raw_text = markdown_raw
            extractor = "skill:pdf-to-markdown (docx-defusedxml)"
        else:
            raw_text = raw_bytes.decode("utf-8", errors="replace")
            markdown_raw = convert_raw_text_to_markdown(raw_text, ext, base_title)

        # Stage 1b: Cloud DLP + regex PII masking (Zero-PII before OKF generation)
        markdown_safe, dlp_findings, dlp_engine = mask_dlp_fn(markdown_raw, scan_dlp)
        raw_for_struct = raw_text
        if ext in (".json", ".yaml", ".yml") and dlp_findings:
            raw_for_struct, _, _ = mask_dlp_fn(raw_text, scan_dlp)

        # Stage 2: Split into individual Term & Definition items
        parsed_terms = split_markdown_into_terms(
            markdown_text=markdown_safe,
            source_file=safe_name,
            source_uri=origin,
            default_domain=domain,
            raw_ext=ext,
            raw_text_for_structured=raw_for_struct if ext in (".json", ".yaml", ".yml") else None,
        )

        # Persist merged terms (deduplicated by slug)
        db = self._load()
        existing = db.get("terms", [])
        if replace_existing_from_source:
            existing = [t for t in existing if t.get("source_uri") != origin]
        new_slugs = {t["slug"] for t in parsed_terms}
        merged = [t for t in existing if t.get("slug") not in new_slugs]
        merged = parsed_terms + merged
        db["terms"] = merged[:400]

        run_record = {
            "run_id": f"run_{hashlib.sha256(f'{origin}:{_utc_now_iso()}'.encode()).hexdigest()[:8]}",
            "filename": safe_name,
            "source_uri": origin,
            "ext": ext,
            "page_count": page_count,
            "extractor": extractor,
            "dlp_engine": dlp_engine,
            "pii_hits": sum(f.get("count", 0) for f in dlp_findings),
            "markdown_chars": len(markdown_safe),
            "markdown_preview": markdown_safe[:4500],
            "terms_extracted": len(parsed_terms),
            "executed_at": _utc_now_iso(),
        }
        db["runs"] = [run_record] + (db.get("runs") or [])[:14]
        self._save(db)

        # Stage 3: glossary-to-okf (/OKF/glossary/*.md)
        compiled = compile_glossary_folder_okf(db["terms"], save_to_disk=True)

        return {
            "run": run_record,
            "markdown_preview": markdown_safe[:4500],
            "extracted_terms": parsed_terms,
            "extracted_count": len(parsed_terms),
            "total_terms": len(db["terms"]),
            "okf_glossary": compiled,
            "message": (
                f"✅ Pipeline L400 completado para '{safe_name}': "
                f"{len(parsed_terms)} término(s) extraído(s) y compilado(s) en /OKF/glossary "
                f"({run_record['pii_hits']} PII enmascarado(s))."
                if parsed_terms
                else f"⚠️ '{safe_name}' se convirtió a Markdown ({len(markdown_safe):,} chars), pero no se detectaron pares 'Término: Definición' ni tablas/headings de glosario. Puedes ajustar el formato o agregar términos manualmente."
            ),
        }

    def upsert_manual_term(
        self,
        term: str,
        definition: str,
        domain: str = "general",
        synonyms: Optional[List[str]] = None,
        formula: str = "",
        owner: str = "",
        source_file: str = "manual-steward-input",
    ) -> Dict[str, Any]:
        t_clean = (term or "").strip()[:140]
        d_clean = (definition or "").strip()[:2400]
        if len(t_clean) < 2 or len(d_clean) < 4:
            raise ValueError("❌ Ingresa un término (mín. 2 chars) y una definición grounded (mín. 4 chars).")
        slug = _slugify(t_clean, "term")
        sha = hashlib.sha256(f"manual:{slug}".encode("utf-8")).hexdigest()[:8]
        record = {
            "id": f"term_{slug[:40]}_{sha}",
            "slug": slug,
            "term": t_clean,
            "definition": d_clean,
            "domain": (domain or "general").strip().lower()[:60],
            "synonyms": [s.strip() for s in (synonyms or []) if s and s.strip()][:10],
            "formula": (formula or "").strip()[:400],
            "owner": (owner or "").strip()[:100],
            "source_file": source_file[:120],
            "source_uri": f"steward://{slug}",
            "pattern": "steward-curated",
            "okf_path": f"OKF/glossary/{slug}.md",
            "bundle_path": f"bundle/documents/glossary/{slug}.md",
            "created_at": _utc_now_iso(),
        }
        db = self._load()
        db["terms"] = [record] + [t for t in db.get("terms", []) if t.get("slug") != slug]
        self._save(db)
        compiled = compile_glossary_folder_okf(db["terms"], save_to_disk=True)
        return {"term": record, "total_terms": len(db["terms"]), "okf_glossary": compiled}

    def delete_term(self, term_id: str) -> bool:
        if not term_id or not _SAFE_ID_RE.fullmatch(term_id):
            raise ValueError("Identificador de término inválido.")
        db = self._load()
        before = len(db.get("terms", []))
        db["terms"] = [t for t in db.get("terms", []) if t.get("id") != term_id]
        if len(db["terms"]) == before:
            return False
        self._save(db)
        if db["terms"]:
            compile_glossary_folder_okf(db["terms"], save_to_disk=True)
        return True

    def clear_terms(self) -> int:
        db = self._load()
        count = len(db.get("terms", []))
        self._save({"terms": [], "runs": []})
        if os.path.exists(OKF_GLOSSARY_EXPORT_ROOT):
            shutil.rmtree(OKF_GLOSSARY_EXPORT_ROOT, ignore_errors=True)
        return count

    def build_glossary_zip_bytes(self) -> Tuple[bytes, str]:
        terms = self.list_terms()
        if not terms:
            raise ValueError("❌ No hay términos parseados en /OKF/glossary para exportar.")
        compiled = compile_glossary_folder_okf(terms, save_to_disk=False)
        mem = io.BytesIO()
        with zipfile.ZipFile(mem, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
            for rel_path, content in sorted(compiled["files"].items()):
                zf.writestr(rel_path, content.encode("utf-8"))
        mem.seek(0)
        return mem.read(), "OKF_glossary_v0.2.zip"


def generate_platform_terraform_iac(
    project_id: str,
    location: str = "us-central1",
    context_set_id: str = "enterprise-governance-context",
    sdp_location: str = "us",
) -> str:
    """Generates declarative Terraform IaC (Platform CE standard) for full SDP multi-product
    discovery (including Secret Manager API) + Knowledge Catalog Entry Group + IAM guardrail."""
    proj = project_id.strip() if _SAFE_GCP_PROJECT_RE.fullmatch((project_id or "").strip()) else "gobiernodatos"
    loc = location.strip() if _SAFE_GCP_LOC_RE.fullmatch((location or "").strip()) else "us-central1"
    sdp_loc = sdp_location.strip() if _SAFE_GCP_LOC_RE.fullmatch((sdp_location or "").strip()) else "us"
    cs_id = _slugify(context_set_id, "enterprise-governance-context")

    return f'''# =============================================================================
# Terraform IaC — Knowledge Catalog & Multi-Product SDP Discovery (GitOps)
# Proyecto: {proj} | Región: {loc} | Context Set: {cs_id}
# Cumple gobernanza Platform CE: least-privilege IAM + Zero-Secret Read.
# =============================================================================

terraform {{
  required_version = ">= 1.6.0"
  required_providers {{
    google = {{
      source  = "hashicorp/google"
      version = ">= 6.10.0"
    }}
  }}
}}

variable "project_id" {{
  type    = string
  default = "{proj}"
}}

variable "region" {{
  type    = string
  default = "{loc}"
}}

variable "knowledge_catalog_readers" {{
  description = "Principals (e.g. group:data-stewards@example.com) con lectura sobre el Context Set."
  type        = list(string)
  default     = []
}}

# 1. Habilitación declarativa de APIs requeridas (incluye Secret Manager para corregir alerta en SDP)
locals {{
  governance_apis = toset([
    "bigquery.googleapis.com",
    "dataplex.googleapis.com",
    "dlp.googleapis.com",
    "storage.googleapis.com",
    "sqladmin.googleapis.com",
    "aiplatform.googleapis.com",
    "secretmanager.googleapis.com",
  ])
}}

resource "google_project_service" "governance_apis" {{
  for_each           = local.governance_apis
  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}}

# 2. Entry Group de Knowledge Catalog para activos multi-producto y Context Set OKF v0.2
resource "google_dataplex_entry_group" "knowledge_context_set" {{
  project        = var.project_id
  location       = "{sdp_loc}"
  entry_group_id = "{cs_id}"
  display_name   = "Enterprise Data Governance Context Set (OKF v0.2)"
  description    = "Context Set curado con metadatos grounded de BigQuery, Cloud Storage, Cloud SQL, Vertex AI y glosario OKF."

  labels = {{
    managed_by  = "terraform"
    okf_version = "0-2"
    governance  = "knowledge-studio"
  }}

  depends_on = [google_project_service.governance_apis]
}}

# 3. IAM explícito (los Context Sets NO heredan lectura desde roles/viewer)
resource "google_dataplex_entry_group_iam_member" "context_readers" {{
  for_each       = toset(var.knowledge_catalog_readers)
  project        = var.project_id
  location       = google_dataplex_entry_group.knowledge_context_set.location
  entry_group_id = google_dataplex_entry_group.knowledge_context_set.entry_group_id
  role           = "roles/dataplex.contentUser"
  member         = each.value
}}

# 4. SDP Discovery Config — Cloud Storage (PDFs, CSV, JSON, Markdown, Parquet)
resource "google_data_loss_prevention_discovery_config" "gcs_discovery" {{
  parent       = "projects/${{var.project_id}}/locations/{sdp_loc}"
  location     = "{sdp_loc}"
  display_name = "SDP Discovery - Cloud Storage (All Buckets)"
  status       = "RUNNING"

  targets {{
    cloud_storage_target {{
      filter {{
        others {{}}
      }}
      generation_cadence {{
        refresh_frequency = "UPDATE_FREQUENCY_DAILY"
      }}
    }}
  }}

  actions {{
    pub_sub_notification {{
      topic = "projects/${{var.project_id}}/topics/sdp-discovery-events"
      event = "NEW_PROFILE"
    }}
  }}

  depends_on = [google_project_service.governance_apis]
}}

# 5. SDP Discovery Config — Secret Manager (habilitar tras activar secretmanager.googleapis.com)
resource "google_data_loss_prevention_discovery_config" "secrets_discovery" {{
  parent       = "projects/${{var.project_id}}/locations/{sdp_loc}"
  location     = "{sdp_loc}"
  display_name = "SDP Discovery - Secrets & Credentials"
  status       = "RUNNING"

  targets {{
    secrets_target {{}}
  }}

  depends_on = [google_project_service.governance_apis]
}}

output "entry_group_resource" {{
  value = google_dataplex_entry_group.knowledge_context_set.name
}}
'''


glossary_okf_pipeline = GlossaryOKFPipeline()
