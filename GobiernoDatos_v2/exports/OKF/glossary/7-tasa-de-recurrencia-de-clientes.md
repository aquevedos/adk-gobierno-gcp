---
type: Concept
title: 7. Tasa de Recurrencia de Clientes
description: Proporción de clientes activos que realizaron dos o más pedidos completados
  durante el periodo evaluado
tags:
- glossary
- concept
- clientes
status: draft
generated:
  by: knowledge-studio/glossary-to-okf
  at: '2026-12-03T04:32:29Z'
sources:
- id: glossary-src-glosario_negocio_retail_demo
  resource: upload://Glosario_Negocio_Retail_Demo_OKF.pdf
  title: Glosario_Negocio_Retail_Demo_OKF.pdf
extra:
  resource:
    parent: documents/glossary
  glossary_term:
    slug: 7-tasa-de-recurrencia-de-clientes
    domain: clientes
    synonyms:
    - Repeat Purchase Rate
    - Recompra
    - Tasa de Retención
    owner: '[MASKED-DLP] - Data Steward de Clientes'
    extraction_pattern: markdown-heading
---
# 7. Tasa de Recurrencia de Clientes

## Definition
Proporción de clientes activos que realizaron dos o más pedidos completados durante el periodo evaluado
(trimestre o año). Mide la fidelidad real de la cartera y alimenta los modelos predictivos entrenados con
governed_data_curated.customer_training_data.[^glossary-src-glosario_negocio_retail_demo]

## Calculation / Rule (Verbatim)
- **Formula:** `SAFE_DIVIDE(Clientes con >= 2 órdenes completadas, Total Clientes Activos) * 100`

## Governance Metadata
- **Domain:** `clientes`
- **Synonyms / Aliases:** `Repeat Purchase Rate`, `Recompra`, `Tasa de Retención`
- **Steward / Owner:** [MASKED-DLP] - Data Steward de Clientes
- **Source Document:** `Glosario_Negocio_Retail_Demo_OKF.pdf` (`upload://Glosario_Negocio_Retail_Demo_OKF.pdf`)

[^glossary-src-glosario_negocio_retail_demo]: Glosario_Negocio_Retail_Demo_OKF.pdf (upload://Glosario_Negocio_Retail_Demo_OKF.pdf)
