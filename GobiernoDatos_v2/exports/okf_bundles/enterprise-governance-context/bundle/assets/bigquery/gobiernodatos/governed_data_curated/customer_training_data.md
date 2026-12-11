---
type: Table Context
title: gobiernodatos.governed_data_curated.customer_training_data
description: Table context for gobiernodatos.governed_data_curated.customer_training_data
  (bigquery, 2 columns, 230 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-customer_training_data
  resource: bigquery://gobiernodatos.governed_data_curated.customer_training_data
  title: Live schema introspection of gobiernodatos.governed_data_curated.customer_training_data
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_curated
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_curated.customer_training_data
          (bigquery dialect).
        sql: "SELECT\n  `customer_id`,\n  `total_spent`\nFROM `gobiernodatos.governed_data_curated.customer_training_data`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_curated/tables/customer_training_data
---
# `gobiernodatos.governed_data_curated.customer_training_data`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_curated.customer_training_data`
- **Engine:** `bigquery`
- **Profiled Row Count:** `230` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `customer_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `customer_id` | `INTEGER` | Unique identifier for the customer. |
| `total_spent` | `FLOAT` | The total amount spent by the customer. |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md)
