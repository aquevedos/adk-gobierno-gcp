---
type: Table Context
title: gobiernodatos.lab01_ventas_realtime.ventas_deadletter
description: Table context for gobiernodatos.lab01_ventas_realtime.ventas_deadletter
  (bigquery, 4 columns, 1 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-ventas_deadletter
  resource: bigquery://gobiernodatos.lab01_ventas_realtime.ventas_deadletter
  title: Live schema introspection of gobiernodatos.lab01_ventas_realtime.ventas_deadletter
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/lab01_ventas_realtime
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.lab01_ventas_realtime.ventas_deadletter
          (bigquery dialect).
        sql: "SELECT\n  `payload_crudo`,\n  `motivo_error`,\n  `origen_etapa`,\n \
          \ `ts_error`\nFROM `gobiernodatos.lab01_ventas_realtime.ventas_deadletter`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/lab01_ventas_realtime/tables/ventas_deadletter
---
# `gobiernodatos.lab01_ventas_realtime.ventas_deadletter`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.lab01_ventas_realtime.ventas_deadletter`
- **Engine:** `bigquery`
- **Profiled Row Count:** `1` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `payload_crudo` | `STRING` | Campo real de BigQuery (STRING) |
| `motivo_error` | `STRING` | Campo real de BigQuery (STRING) |
| `origen_etapa` | `STRING` | Campo real de BigQuery (STRING) |
| `ts_error` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
