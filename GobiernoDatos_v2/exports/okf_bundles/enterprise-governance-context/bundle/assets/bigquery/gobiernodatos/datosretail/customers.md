---
type: Table Context
title: gobiernodatos.datosretail.customers
description: Table context for gobiernodatos.datosretail.customers (bigquery, 5 columns,
  1,500 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-customers
  resource: bigquery://gobiernodatos.datosretail.customers
  title: Live schema introspection of gobiernodatos.datosretail.customers
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/datosretail
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.datosretail.customers
          (bigquery dialect).
        sql: "SELECT\n  `customer_id`,\n  `name`,\n  TO_HEX(SHA256(CAST(`email` AS\
          \ STRING))) AS `email_masked`,\n  `country`,\n  `signup_date`\nFROM `gobiernodatos.datosretail.customers`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/datosretail/tables/customers
---
# `gobiernodatos.datosretail.customers`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.datosretail.customers`
- **Engine:** `bigquery`
- **Profiled Row Count:** `1,500` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `customer_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `customer_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `name` | `STRING` | Campo real de BigQuery (STRING) |
| `email` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `EMAIL_ADDRESS`)* |
| `country` | `STRING` | Campo real de BigQuery (STRING) |
| `signup_date` | `DATE` | Campo real de BigQuery (DATE) |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md)
