---
type: Concept
title: 2. Pedido Completado
description: Transacción comercial registrada en datosretail.orders y consolidada
  en governed_data_curated.order_header
tags:
- glossary
- concept
- ventas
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
    slug: 2-pedido-completado
    domain: ventas
    synonyms:
    - Orden Cerrada
    - Completed Order
    - Venta Efectiva
    owner: '[MASKED-DLP] - Líder de Operaciones Comerciales'
    extraction_pattern: markdown-heading
---
# 2. Pedido Completado

## Definition
Transacción comercial registrada en datosretail.orders y consolidada en governed_data_curated.order_header
cuyo pago fue confirmado, el inventario fue descontado y la entrega fue marcada como recibida sin anulación
abierta. Solo los pedidos completados alimentan los reportes ejecutivos de ingresos.[^glossary-src-glosario_negocio_retail_demo]

## Calculation / Rule (Verbatim)
- **Formula:** `COUNT(DISTINCT order_id) WHERE order_status = 'COMPLETED' y is_cancelled = false`

## Governance Metadata
- **Domain:** `ventas`
- **Synonyms / Aliases:** `Orden Cerrada`, `Completed Order`, `Venta Efectiva`
- **Steward / Owner:** [MASKED-DLP] - Líder de Operaciones Comerciales
- **Source Document:** `Glosario_Negocio_Retail_Demo_OKF.pdf` (`upload://Glosario_Negocio_Retail_Demo_OKF.pdf`)

[^glossary-src-glosario_negocio_retail_demo]: Glosario_Negocio_Retail_Demo_OKF.pdf (upload://Glosario_Negocio_Retail_Demo_OKF.pdf)
