---
type: Table Context
title: gobiernodatos.datosretail.stores
description: Table context for gobiernodatos.datosretail.stores (bigquery, 4 columns,
  1,000 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-stores
  resource: bigquery://gobiernodatos.datosretail.stores
  title: Live schema introspection of gobiernodatos.datosretail.stores
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/datosretail
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.datosretail.stores
          (bigquery dialect).
        sql: "SELECT\n  `store_id`,\n  `store_name`,\n  `city`,\n  `store_size_m2`\n\
          FROM `gobiernodatos.datosretail.stores`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/datosretail/tables/stores
---
# `gobiernodatos.datosretail.stores`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.datosretail.stores`
- **Engine:** `bigquery`
- **Profiled Row Count:** `1,000` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `store_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `store_name` | `STRING` | Campo real de BigQuery (STRING) |
| `city` | `STRING` | Campo real de BigQuery (STRING) |
| `store_size_m2` | `FLOAT` | Campo real de BigQuery (FLOAT) |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md)
