---
type: Glossary Source (OKF)
title: 06 RESUMEN UNA PAGINA
description: Grounded source document extracted from 06_RESUMEN_UNA_PAGINA.pdf (1
  page(s), PII masked).
tags:
- concept
- general
- pdf
status: draft
sources:
- id: src-06_resumen_una_pagina
  resource: gs://gobiernodatos-code/06_RESUMEN_UNA_PAGINA.pdf
  title: 06_RESUMEN_UNA_PAGINA.pdf
extra:
  resource:
    parent: documents
---
# 06 RESUMEN UNA PAGINA

## Provenance & Governance
- **Source:** `gs://gobiernodatos-code/06_RESUMEN_UNA_PAGINA.pdf`[^src-06_resumen_una_pagina]
- **Format / Extractor:** `.pdf` via `skill:pdf-to-markdown (pdftotext)` (`1` page(s))
- **DLP Inspection:** `regex-local` — `0` sensitive hit(s) redacted as `[MASKED-DLP]`

## Extracted Sections (Verbatim)
- 06 RESUMEN UNA PAGINA
- C M I · E C Ua D O R · G O O G L E C Lo U D
- Perfil  Para Qué Entra  Módulos Que Ve
- Módulo  Qué Hace Y De Dónde Salen Sus Datos  Quién Lo Ve

## Grounded Content Excerpt (Verbatim, PII-Safe)

# 06 RESUMEN UNA PAGINA

## C M I · E C Ua D O R · G O O G L E C Lo U D

Data Governance Hub  gobierno-datos-agent-962401853287.us-central1.run.app
Gobierna los datos que ya están en BigQuery: los cataloga, mide su calidad, detecta datos  Proyecto serviecuador-preventa-dev
personales con Cloud DLP, traza su origen y comprueba las reglas de gobierno. Cada perfil entra  35 tablas reales · 1,88 millones de filas
con su usuario y ve solo sus módulos.  ELJURI (4) · Ecuaimco_curado (12) · Ecuaimco_raw (19)

Qué ve cada usuario
## Perfil  Para Qué Entra  Módulos Que Ve

Estratega ejecutivo  Ver cuánto del dato está gobernado y qué  Asistente · Valor y ROI · Calidad de datos · Protección de datos · Metadatos
CDO, dirección  reglas se incumplen.  y etiquetas · Modelos semánticos · Policy as code · Esquemas y consultas

Gestor del programa  Organizar el programa: nivel de madurez,  Asistente · Calidad de datos · Madurez y sprints · Protección de datos ·
Líder de gobierno  sprints y responsables.  Metadatos y etiquetas · RACI y comités · Modelos semánticos · Policy as
code · Esquemas y consultas

Guardián del dato  Medir calidad, encontrar datos personales y  Asistente · Calidad de datos · Protección de datos · Metadatos y etiquetas ·
Steward, calidad, DPO  certificar tablas.  Policy as code · Glosario y certificación · Esquemas y consultas

Arquitecto e ingeniero  Conectar fuentes, revisar esquemas, linaje e  Asistente · Conectores · Calidad de datos · Protección de datos · Metadatos
Equipo técnico  impacto de cambios.  y etiquetas · Linaje e impacto · Modelos semánticos · Esquemas y consultas

Administrador de billing  Vigilar cuotas y costos del proyecto.  Agente de facturación · Cuotas y límites
FinOps

Qué hace cada módulo
## Módulo  Qué Hace Y De Dónde Salen Sus Datos  Quién Lo Ve

Asistente  Responde preguntas sobre tablas, calidad, datos personales, linaje, políticas y  Todos menos billing
cobertura, con el estado real del catálogo. Motor de reglas propio, sin modelo de
lenguaje.

Esquemas y consultas  El catálogo: 35 tablas de BigQuery con columnas, filas, tamaño, dominio, responsable Todos menos billing
y estado. Permite ver el esquema, validar la consulta de referencia sin ejecutarla,
generar LookML y editar metadatos.

Metadatos y etiquetas  Etiquetas de gobierno, seguridad y calidad por tabla y por columna. Se guardan en la  Todos menos billing
plataforma; todavía no se escriben en Dataplex.

Calidad de datos  Mide en BigQuery nulos, filas duplicadas, correos con formato inválido, nombres  Todos menos billing
vacíos y antigüedad de la tabla. Incluye tres reglas de negocio sobre facturas:
variación diaria, cuadre de cabecera contra líneas y frescura.

Protección de datos  Cloud DLP sobre filas reales y sobre archivos subidos: qué columnas tienen datos  Todos menos billing
personales, riesgo de reidentificación y enmascaramiento distinto según el perfil de
quien mira. Comprueba cifrado, accesos públicos y etiquetas de columna en
BigQuery.

Linaje e impacto  De qué tablas se alimenta cada tabla y quién la consume, leído del historial de  Arquitecto
trabajos de BigQuery. Simula qué se rompe al cambiar un esquema y exporta el grafo.

Conectores 

[^src-06_resumen_una_pagina]: 06_RESUMEN_UNA_PAGINA.pdf (gs://gobiernodatos-code/06_RESUMEN_UNA_PAGINA.pdf)
