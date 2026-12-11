---
type: Table Context
title: gobiernodatos.lab02_gold_governed.resumen_financiero_clientes
description: Table context for gobiernodatos.lab02_gold_governed.resumen_financiero_clientes
  (bigquery, 10 columns, 12 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-resumen_financiero_clientes
  resource: bigquery://gobiernodatos.lab02_gold_governed.resumen_financiero_clientes
  title: Live schema introspection of gobiernodatos.lab02_gold_governed.resumen_financiero_clientes
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/lab02_gold_governed
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.lab02_gold_governed.resumen_financiero_clientes
          (bigquery dialect).
        sql: "SELECT\n  `cliente_id`,\n  TO_HEX(SHA256(CAST(`nombre_completo` AS STRING)))\
          \ AS `nombre_completo_masked`,\n  `region`,\n  `segmento`,\n  `ingreso_mensual_pen`,\n\
          \  `total_transacciones`,\n  `gasto_aprobado_pen`,\n  `ratio_consumo_ingreso_pct`,\n\
          \  `categoria_fidelidad`,\n  `fecha_actualizacion_gold`\nFROM `gobiernodatos.lab02_gold_governed.resumen_financiero_clientes`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/lab02_gold_governed/tables/resumen_financiero_clientes
---
# `gobiernodatos.lab02_gold_governed.resumen_financiero_clientes`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.lab02_gold_governed.resumen_financiero_clientes`
- **Engine:** `bigquery`
- **Profiled Row Count:** `12` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `cliente_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `cliente_id` | `STRING` | Campo real de BigQuery (STRING) |
| `nombre_completo` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `PERSON_NAME`)* |
| `region` | `STRING` | Campo real de BigQuery (STRING) |
| `segmento` | `STRING` | Campo real de BigQuery (STRING) |
| `ingreso_mensual_pen` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `total_transacciones` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `gasto_aprobado_pen` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `ratio_consumo_ingreso_pct` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `categoria_fidelidad` | `STRING` | Campo real de BigQuery (STRING) |
| `fecha_actualizacion_gold` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
