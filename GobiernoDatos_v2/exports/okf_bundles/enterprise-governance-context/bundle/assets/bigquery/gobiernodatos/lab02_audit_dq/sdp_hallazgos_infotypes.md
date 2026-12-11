---
type: Table Context
title: gobiernodatos.lab02_audit_dq.sdp_hallazgos_infotypes
description: Table context for gobiernodatos.lab02_audit_dq.sdp_hallazgos_infotypes
  (bigquery, 6 columns, 5 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-sdp_hallazgos_infotypes
  resource: bigquery://gobiernodatos.lab02_audit_dq.sdp_hallazgos_infotypes
  title: Live schema introspection of gobiernodatos.lab02_audit_dq.sdp_hallazgos_infotypes
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/lab02_audit_dq
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.lab02_audit_dq.sdp_hallazgos_infotypes
          (bigquery dialect).
        sql: "SELECT\n  `infotype_sdp`,\n  `columna_origen`,\n  `probabilidad_riesgo`,\n\
          \  `hallazgos_detectados`,\n  `total_filas_escaneadas`,\n  `accion_recomendada_sdp`\n\
          FROM `gobiernodatos.lab02_audit_dq.sdp_hallazgos_infotypes`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/lab02_audit_dq/tables/sdp_hallazgos_infotypes
---
# `gobiernodatos.lab02_audit_dq.sdp_hallazgos_infotypes`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.lab02_audit_dq.sdp_hallazgos_infotypes`
- **Engine:** `bigquery`
- **Profiled Row Count:** `5` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `infotype_sdp` | `STRING` | Campo real de BigQuery (STRING) |
| `columna_origen` | `STRING` | Campo real de BigQuery (STRING) |
| `probabilidad_riesgo` | `STRING` | Campo real de BigQuery (STRING) |
| `hallazgos_detectados` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `total_filas_escaneadas` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `accion_recomendada_sdp` | `STRING` | Campo real de BigQuery (STRING) |
