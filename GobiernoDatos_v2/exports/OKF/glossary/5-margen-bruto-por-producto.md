---
type: Concept
title: 5. Margen Bruto por Producto
description: Porcentaje de ganancia directa obtenido al vender un SKU catalogado en
  datosretail.products después de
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
    slug: 5-margen-bruto-por-producto
    domain: finanzas
    synonyms:
    - Gross Margin
    - Rentabilidad Directa
    - GM%
    owner: '[MASKED-DLP] - Controller de Finanzas'
    extraction_pattern: markdown-heading
---
# 5. Margen Bruto por Producto

## Definition
Porcentaje de ganancia directa obtenido al vender un SKU catalogado en datosretail.products después de
descontar el costo directo de adquisición o manufactura (COGS). Se cruza entre order_items.product_id y
products.product_id. Márgenes menores al 15% requieren comité de precios.[^glossary-src-glosario_negocio_retail_demo]

## Calculation / Rule (Verbatim)
- **Formula:** `SAFE_DIVIDE(Ingreso Neto - Costo Directo COGS, Ingreso Neto) * 100`

## Governance Metadata
- **Domain:** `finanzas`
- **Synonyms / Aliases:** `Gross Margin`, `Rentabilidad Directa`, `GM%`
- **Steward / Owner:** [MASKED-DLP] - Controller de Finanzas
- **Source Document:** `Glosario_Negocio_Retail_Demo_OKF.pdf` (`upload://Glosario_Negocio_Retail_Demo_OKF.pdf`)

[^glossary-src-glosario_negocio_retail_demo]: Glosario_Negocio_Retail_Demo_OKF.pdf (upload://Glosario_Negocio_Retail_Demo_OKF.pdf)
