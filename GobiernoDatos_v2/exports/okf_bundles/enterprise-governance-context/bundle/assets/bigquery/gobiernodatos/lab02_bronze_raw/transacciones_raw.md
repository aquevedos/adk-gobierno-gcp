---
type: Table Context
title: gobiernodatos.lab02_bronze_raw.transacciones_raw
description: Table context for gobiernodatos.lab02_bronze_raw.transacciones_raw (bigquery,
  7 columns, 14 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-transacciones_raw
  resource: bigquery://gobiernodatos.lab02_bronze_raw.transacciones_raw
  title: Live schema introspection of gobiernodatos.lab02_bronze_raw.transacciones_raw
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/lab02_bronze_raw
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.lab02_bronze_raw.transacciones_raw
          (bigquery dialect).
        sql: "SELECT\n  `tx_id`,\n  `cliente_id`,\n  `categoria_comercio`,\n  `monto_pen`,\n\
          \  `estado_tx`,\n  `canal`,\n  `fecha_tx`\nFROM `gobiernodatos.lab02_bronze_raw.transacciones_raw`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/lab02_bronze_raw/tables/transacciones_raw
---
# `gobiernodatos.lab02_bronze_raw.transacciones_raw`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.lab02_bronze_raw.transacciones_raw`
- **Engine:** `bigquery`
- **Profiled Row Count:** `14` (live snapshot at `2026-12-03T04:12:05Z`)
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
