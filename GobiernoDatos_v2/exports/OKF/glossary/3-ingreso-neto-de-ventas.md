---
type: Concept
title: 3. Ingreso Neto de Ventas
description: Monto total monetario reconocido por la compañía a partir de pedidos
  completados en datosretail.order_items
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
    slug: 3-ingreso-neto-de-ventas
    domain: finanzas
    synonyms:
    - Net Revenue
    - Venta Neta
    - Facturación Neta
    owner: '[MASKED-DLP] - Controller de Finanzas ([MASKED-DLP])'
    extraction_pattern: markdown-heading
---
# 3. Ingreso Neto de Ventas

## Definition
Monto total monetario reconocido por la compañía a partir de pedidos completados en datosretail.order_items
(y governed_data_curated.order_detail), después de restar descuentos promocionales, cupones, notas de
crédito, devoluciones e impuestos indirectos (IVA/IGV). Nunca debe sumarse el campo bruto sin excluir cargos
de envío ni órdenes canceladas.[^glossary-src-glosario_negocio_retail_demo]

## Calculation / Rule (Verbatim)
- **Formula:** `SUM((unit_price * quantity) - discount_amount - refund_amount) sin impuestos ni envío`

## Governance Metadata
- **Domain:** `finanzas`
- **Synonyms / Aliases:** `Net Revenue`, `Venta Neta`, `Facturación Neta`
- **Steward / Owner:** [MASKED-DLP] - Controller de Finanzas ([MASKED-DLP])
- **Source Document:** `Glosario_Negocio_Retail_Demo_OKF.pdf` (`upload://Glosario_Negocio_Retail_Demo_OKF.pdf`)

[^glossary-src-glosario_negocio_retail_demo]: Glosario_Negocio_Retail_Demo_OKF.pdf (upload://Glosario_Negocio_Retail_Demo_OKF.pdf)
