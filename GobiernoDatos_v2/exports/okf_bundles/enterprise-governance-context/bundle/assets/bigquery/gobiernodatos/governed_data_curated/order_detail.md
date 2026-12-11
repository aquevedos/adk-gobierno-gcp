---
type: Table Context
title: gobiernodatos.governed_data_curated.order_detail
description: Table context for gobiernodatos.governed_data_curated.order_detail (bigquery,
  4 columns, 703 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-order_detail
  resource: bigquery://gobiernodatos.governed_data_curated.order_detail
  title: Live schema introspection of gobiernodatos.governed_data_curated.order_detail
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_curated
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_curated.order_detail
          (bigquery dialect).
        sql: "SELECT\n  `order_id`,\n  `product_id`,\n  `quantity`,\n  `price`\nFROM\
          \ `gobiernodatos.governed_data_curated.order_detail`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_curated/tables/order_detail
---
# `gobiernodatos.governed_data_curated.order_detail`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_curated.order_detail`
- **Engine:** `bigquery`
- **Profiled Row Count:** `703` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `order_id`, `product_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `order_id` | `STRING` | Unique identifier for the order this item belongs to (Primary Key, Foreign Key). |
| `product_id` | `INTEGER` | Unique identifier for the product in this order item (Primary Key, Foreign Key). |
| `quantity` | `INTEGER` | The quantity of the product in this order item. |
| `price` | `FLOAT` | The price of the product in this order item. |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md)
