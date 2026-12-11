---
type: Concept
title: 4. Ticket Promedio
description: Valor promedio en dinero que gasta un cliente por cada pedido completado
  en un canal o tienda específica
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
    slug: 4-ticket-promedio
    domain: ventas
    synonyms:
    - AOV
    - Average Order Value
    - Compra Media
    owner: '[MASKED-DLP] - Líder de Operaciones Comerciales'
    extraction_pattern: markdown-heading
---
# 4. Ticket Promedio

## Definition
Valor promedio en dinero que gasta un cliente por cada pedido completado en un canal o tienda específica
(datosretail.stores). Permite comparar el desempeño entre tiendas físicas y canal digital, así como evaluar
campañas de venta cruzada y combos promocionales.


Ejemplo sintético de demostración · Paleta Google Cloud · Página 1/2[^glossary-src-glosario_negocio_retail_demo]

## Calculation / Rule (Verbatim)
- **Formula:** `SAFE_DIVIDE(Ingreso Neto de Ventas, COUNT(DISTINCT order_id))`

## Governance Metadata
- **Domain:** `ventas`
- **Synonyms / Aliases:** `AOV`, `Average Order Value`, `Compra Media`
- **Steward / Owner:** [MASKED-DLP] - Líder de Operaciones Comerciales
- **Source Document:** `Glosario_Negocio_Retail_Demo_OKF.pdf` (`upload://Glosario_Negocio_Retail_Demo_OKF.pdf`)

[^glossary-src-glosario_negocio_retail_demo]: Glosario_Negocio_Retail_Demo_OKF.pdf (upload://Glosario_Negocio_Retail_Demo_OKF.pdf)
