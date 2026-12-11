---
type: Table Context
title: gobiernodatos.lab02_silver_clean.transacciones_clean
description: Table context for gobiernodatos.lab02_silver_clean.transacciones_clean
  (bigquery, 8 columns, 13 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-transacciones_clean
  resource: bigquery://gobiernodatos.lab02_silver_clean.transacciones_clean
  title: Live schema introspection of gobiernodatos.lab02_silver_clean.transacciones_clean
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/lab02_silver_clean
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.lab02_silver_clean.transacciones_clean
          (bigquery dialect).
        sql: "SELECT\n  `tx_id`,\n  `cliente_id`,\n  `categoria_comercio`,\n  `monto_pen`,\n\
          \  `estado_tx`,\n  `canal`,\n  `fecha_tx`,\n  `ts_procesamiento_silver`\n\
          FROM `gobiernodatos.lab02_silver_clean.transacciones_clean`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/lab02_silver_clean/tables/transacciones_clean
---
# `gobiernodatos.lab02_silver_clean.transacciones_clean`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.lab02_silver_clean.transacciones_clean`
- **Engine:** `bigquery`
- **Profiled Row Count:** `13` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `cliente_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `tx_id` | `STRING` | Campo real de BigQuery (STRING) |
| `cliente_id` | `STRING` | Campo real de BigQuery (STRING) |
| `categoria_comercio` | `STRING` | Campo real de BigQuery (STRING) |
| `monto_pen` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `estado_tx` | `STRING` | Campo real de BigQuery (STRING) |
| `canal` | `STRING` | Campo real de BigQuery (STRING) |
| `fecha_tx` | `DATE` | Campo real de BigQuery (DATE) |
| `ts_procesamiento_silver` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
