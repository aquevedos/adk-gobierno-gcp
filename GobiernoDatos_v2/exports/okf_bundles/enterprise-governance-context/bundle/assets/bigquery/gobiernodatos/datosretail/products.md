---
type: Table Context
title: gobiernodatos.datosretail.products
description: Table context for gobiernodatos.datosretail.products (bigquery, 5 columns,
  1,200 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-products
  resource: bigquery://gobiernodatos.datosretail.products
  title: Live schema introspection of gobiernodatos.datosretail.products
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/datosretail
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.datosretail.products
          (bigquery dialect).
        sql: "SELECT\n  `product_id`,\n  `product_name`,\n  `category`,\n  `price`,\n\
          \  `cost`\nFROM `gobiernodatos.datosretail.products`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/datosretail/tables/products
---
# `gobiernodatos.datosretail.products`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.datosretail.products`
- **Engine:** `bigquery`
- **Profiled Row Count:** `1,200` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `product_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `product_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `product_name` | `STRING` | Campo real de BigQuery (STRING) |
| `category` | `STRING` | Campo real de BigQuery (STRING) |
| `price` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `cost` | `FLOAT` | Campo real de BigQuery (FLOAT) |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md)
