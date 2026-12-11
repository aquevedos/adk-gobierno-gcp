---
type: Table Context
title: gobiernodatos.datosretail.order_items
description: Table context for gobiernodatos.datosretail.order_items (bigquery, 5
  columns, 6,000 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-order_items
  resource: bigquery://gobiernodatos.datosretail.order_items
  title: Live schema introspection of gobiernodatos.datosretail.order_items
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/datosretail
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.datosretail.order_items
          (bigquery dialect).
        sql: "SELECT\n  `order_item_id`,\n  `order_id`,\n  `product_id`,\n  `quantity`,\n\
          \  TO_HEX(SHA256(CAST(`unit_price` AS STRING))) AS `unit_price_masked`\n\
          FROM `gobiernodatos.datosretail.order_items`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/datosretail/tables/order_items
---
# `gobiernodatos.datosretail.order_items`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.datosretail.order_items`
- **Engine:** `bigquery`
- **Profiled Row Count:** `6,000` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `order_id`, `product_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `order_item_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `order_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `product_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `quantity` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `unit_price` | `FLOAT` | Campo real de BigQuery (FLOAT) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md)
