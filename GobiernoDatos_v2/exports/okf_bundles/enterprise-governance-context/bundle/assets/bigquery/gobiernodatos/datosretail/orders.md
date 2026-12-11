---
type: Table Context
title: gobiernodatos.datosretail.orders
description: Table context for gobiernodatos.datosretail.orders (bigquery, 5 columns,
  3,000 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-orders
  resource: bigquery://gobiernodatos.datosretail.orders
  title: Live schema introspection of gobiernodatos.datosretail.orders
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/datosretail
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.datosretail.orders
          (bigquery dialect).
        sql: "SELECT\n  `order_id`,\n  `customer_id`,\n  `store_id`,\n  `order_date`,\n\
          \  `status`\nFROM `gobiernodatos.datosretail.orders`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/datosretail/tables/orders
---
# `gobiernodatos.datosretail.orders`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.datosretail.orders`
- **Engine:** `bigquery`
- **Profiled Row Count:** `3,000` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `order_id`, `customer_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `order_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `customer_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `store_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `order_date` | `DATE` | Campo real de BigQuery (DATE) |
| `status` | `STRING` | Campo real de BigQuery (STRING) |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md)
