---
type: Concept
title: 6. Valor Anual de Contrato
description: Valor anualizado recurrente de un acuerdo comercial B2B o suscripción
  corporativa firmada, excluyendo tarifas
tags:
- glossary
- concept
- finanzas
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
    slug: 6-valor-anual-de-contrato
    domain: finanzas
    synonyms:
    - ACV
    - Annual Contract Value
    - Ingreso Recurrente Anualizado
    owner: '[MASKED-DLP] - Director de Revenue Operations'
    extraction_pattern: markdown-heading
---
# 6. Valor Anual de Contrato

## Definition
Valor anualizado recurrente de un acuerdo comercial B2B o suscripción corporativa firmada, excluyendo tarifas
únicas de implementación, migración o capacitación inicial (one-time fees). En contratos multianuales (por
ejemplo 36 meses) se divide para reflejar exactamente 12 meses.[^glossary-src-glosario_negocio_retail_demo]

## Calculation / Rule (Verbatim)
- **Formula:** `SUM(recurring_contract_value / contract_years) excluyendo implementation_fee`

## Governance Metadata
- **Domain:** `finanzas`
- **Synonyms / Aliases:** `ACV`, `Annual Contract Value`, `Ingreso Recurrente Anualizado`
- **Steward / Owner:** [MASKED-DLP] - Director de Revenue Operations
- **Source Document:** `Glosario_Negocio_Retail_Demo_OKF.pdf` (`upload://Glosario_Negocio_Retail_Demo_OKF.pdf`)

[^glossary-src-glosario_negocio_retail_demo]: Glosario_Negocio_Retail_Demo_OKF.pdf (upload://Glosario_Negocio_Retail_Demo_OKF.pdf)
