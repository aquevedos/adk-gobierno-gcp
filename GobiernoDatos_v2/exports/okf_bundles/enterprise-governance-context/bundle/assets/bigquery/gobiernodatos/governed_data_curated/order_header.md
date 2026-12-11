---
type: Table Context
title: gobiernodatos.governed_data_curated.order_header
description: Table context for gobiernodatos.governed_data_curated.order_header (bigquery,
  4 columns, 299 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-order_header
  resource: bigquery://gobiernodatos.governed_data_curated.order_header
  title: Live schema introspection of gobiernodatos.governed_data_curated.order_header
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_curated
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_curated.order_header
          (bigquery dialect).
        sql: "SELECT\n  `customer_id`,\n  `order_id`,\n  `region`,\n  `order_datetime`\n\
          FROM `gobiernodatos.governed_data_curated.order_header`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_curated/tables/order_header
---
# `gobiernodatos.governed_data_curated.order_header`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_curated.order_header`
- **Engine:** `bigquery`
- **Profiled Row Count:** `299` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `customer_id`, `order_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `customer_id` | `INTEGER` | Unique identifier for the customer who placed the order (Foreign Key). |
| `order_id` | `STRING` | Unique identifier for the order (Primary Key). |
| `region` | `STRING` | The region where the order was placed. |
| `order_datetime` | `TIMESTAMP` | The date and time when the order was placed. |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md)
