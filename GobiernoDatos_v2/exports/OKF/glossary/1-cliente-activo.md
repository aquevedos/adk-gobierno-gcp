---
type: Concept
title: 1. Cliente Activo
description: Persona natural o jurídica registrada en datosretail.customers (o en
  la vista gobernada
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
    slug: 1-cliente-activo
    domain: clientes
    synonyms:
    - Active Customer
    - Comprador Vigente
    - Cuenta Activa
    owner: '[MASKED-DLP] - Data Steward de Clientes ([MASKED-DLP])'
    extraction_pattern: markdown-heading
---
# 1. Cliente Activo

## Definition
Persona natural o jurídica registrada en datosretail.customers (o en la vista gobernada
analytics_hub_publisher.customer_view) que ha completado al menos una orden facturada y no cancelada
durante los últimos 90 días calendario. Los clientes suspendidos, cuentas de prueba interna o con devolución
total quedan excluidos del conteo oficial.[^glossary-src-glosario_negocio_retail_demo]

## Calculation / Rule (Verbatim)
- **Formula:** `COUNT(DISTINCT customer_id) con status = 'COMPLETED' en los últimos 90 días`

## Governance Metadata
- **Domain:** `clientes`
- **Synonyms / Aliases:** `Active Customer`, `Comprador Vigente`, `Cuenta Activa`
- **Steward / Owner:** [MASKED-DLP] - Data Steward de Clientes ([MASKED-DLP])
- **Source Document:** `Glosario_Negocio_Retail_Demo_OKF.pdf` (`upload://Glosario_Negocio_Retail_Demo_OKF.pdf`)

[^glossary-src-glosario_negocio_retail_demo]: Glosario_Negocio_Retail_Demo_OKF.pdf (upload://Glosario_Negocio_Retail_Demo_OKF.pdf)
