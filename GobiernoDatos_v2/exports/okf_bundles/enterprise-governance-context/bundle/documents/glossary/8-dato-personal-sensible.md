---
type: Concept
title: 8. Dato Personal Sensible
description: Todo atributo que identifique o permita reidentificar a una persona física
  dentro de BigQuery, Cloud Storage o
tags:
- glossary
- concept
- seguridad
status: draft
generated:
  by: knowledge-studio/glossary-to-okf
  at: '2026-12-03T04:12:05Z'
sources:
- id: glossary-src-glosario_negocio_retail_demo
  resource: upload://Glosario_Negocio_Retail_Demo_OKF.pdf
  title: Glosario_Negocio_Retail_Demo_OKF.pdf
extra:
  resource:
    parent: documents/glossary
  glossary_term:
    slug: 8-dato-personal-sensible
    domain: seguridad
    synonyms:
    - PII
    - Personally Identifiable Information
    - Dato Confidencial
    owner: '[MASKED-DLP] - DPO ([MASKED-DLP], Tel: [MASKED-DLP])'
    extraction_pattern: markdown-heading
---
# 8. Dato Personal Sensible

## Definition
Todo atributo que identifique o permita reidentificar a una persona física dentro de BigQuery, Cloud Storage o
Vertex AI: correo electrónico, documento de identidad, teléfono, dirección exacta o datos financieros. Debe
detectarse con Sensitive Data Protection (Cloud DLP) y enmascararse.


Ejemplo sintético de demostración · Paleta Google Cloud · Página 2/2[^glossary-src-glosario_negocio_retail_demo]

## Calculation / Rule (Verbatim)
- **Formula:** `Clasificación Cloud DLP con likelihood >= LIKELY -> enmascaramiento obligatorio`

## Governance Metadata
- **Domain:** `seguridad`
- **Synonyms / Aliases:** `PII`, `Personally Identifiable Information`, `Dato Confidencial`
- **Steward / Owner:** [MASKED-DLP] - DPO ([MASKED-DLP], Tel: [MASKED-DLP])
- **Source Document:** `Glosario_Negocio_Retail_Demo_OKF.pdf` (`upload://Glosario_Negocio_Retail_Demo_OKF.pdf`)

[^glossary-src-glosario_negocio_retail_demo]: Glosario_Negocio_Retail_Demo_OKF.pdf (upload://Glosario_Negocio_Retail_Demo_OKF.pdf)
