---
type: Glossary Source (OKF)
title: 05 GUIA DE PRESENTACION
description: Grounded source document extracted from 05_GUIA_DE_PRESENTACION.md (1
  page(s), PII masked).
tags:
- concept
- general
- md
status: draft
sources:
- id: src-05_guia_de_presentacion
  resource: gs://gobiernodatos-code/05_GUIA_DE_PRESENTACION.md
  title: 05_GUIA_DE_PRESENTACION.md
extra:
  resource:
    parent: documents
---
# 05 GUIA DE PRESENTACION

## Provenance & Governance
- **Source:** `gs://gobiernodatos-code/05_GUIA_DE_PRESENTACION.md`[^src-05_guia_de_presentacion]
- **Format / Extractor:** `.md` via `skill:pdf-to-markdown (md)` (`1` page(s))
- **DLP Inspection:** `regex-local` — `0` sensitive hit(s) redacted as `[MASKED-DLP]`
- **Governing Tables Referenced:** [`clientes`](/assets/mysql/bdcomercial2/clientes.md)

## Extracted Sections (Verbatim)
- Guía de presentación — Data Governance Hub (CMI · Ecuador)
- 2. Guion sugerido de 20 minutos.

## Grounded Content Excerpt (Verbatim, PII-Safe)

# Guía de presentación — Data Governance Hub (CMI · Ecuador)

La guía completa está en **`05_GUIA_DE_PRESENTACION.pdf`** (A4, para leer mientras se expone) y su fuente en `05_GUIA_DE_PRESENTACION.html`. Actualizada el 17-sep-2026.

Contenido:

1. Cómo está construido: arquitectura, qué es real y de dónde sale, seguridad y cómo se probó.
2. Guion sugerido de 20 minutos.
3. Módulo por módulo, cada uno con qué es, qué hay detrás, pasos para probarlo con el resultado real esperado, qué decir y sus límites.
4. Lo que todavía no está conectado, preguntas difíciles y qué hacer si algo falla en directo.

Archivo de prueba para la carga con enmascaramiento: `docs/datos_prueba_clientes.csv` (tres clientes ficticios).

[^src-05_guia_de_presentacion]: 05_GUIA_DE_PRESENTACION.md (gs://gobiernodatos-code/05_GUIA_DE_PRESENTACION.md)
