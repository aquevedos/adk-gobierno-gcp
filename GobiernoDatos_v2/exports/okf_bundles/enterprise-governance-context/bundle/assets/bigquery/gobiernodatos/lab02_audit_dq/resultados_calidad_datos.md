---
type: Table Context
title: gobiernodatos.lab02_audit_dq.resultados_calidad_datos
description: Table context for gobiernodatos.lab02_audit_dq.resultados_calidad_datos
  (bigquery, 5 columns, 6 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-resultados_calidad_datos
  resource: bigquery://gobiernodatos.lab02_audit_dq.resultados_calidad_datos
  title: Live schema introspection of gobiernodatos.lab02_audit_dq.resultados_calidad_datos
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/lab02_audit_dq
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.lab02_audit_dq.resultados_calidad_datos
          (bigquery dialect).
        sql: "SELECT\n  `regla_dq`,\n  `dimension`,\n  `score_bronze_pct`,\n  `score_silver_pct`,\n\
          \  `umbral_sla_pct`\nFROM `gobiernodatos.lab02_audit_dq.resultados_calidad_datos`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/lab02_audit_dq/tables/resultados_calidad_datos
---
# `gobiernodatos.lab02_audit_dq.resultados_calidad_datos`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.lab02_audit_dq.resultados_calidad_datos`
- **Engine:** `bigquery`
- **Profiled Row Count:** `6` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `regla_dq` | `STRING` | Campo real de BigQuery (STRING) |
| `dimension` | `STRING` | Campo real de BigQuery (STRING) |
| `score_bronze_pct` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `score_silver_pct` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `umbral_sla_pct` | `FLOAT` | Campo real de BigQuery (FLOAT) |
