---
type: Table Context
title: gobiernodatos.lab02_bronze_raw.clientes_raw
description: Table context for gobiernodatos.lab02_bronze_raw.clientes_raw (bigquery,
  12 columns, 14 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-clientes_raw
  resource: bigquery://gobiernodatos.lab02_bronze_raw.clientes_raw
  title: Live schema introspection of gobiernodatos.lab02_bronze_raw.clientes_raw
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/lab02_bronze_raw
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.lab02_bronze_raw.clientes_raw
          (bigquery dialect).
        sql: "SELECT\n  `cliente_id`,\n  TO_HEX(SHA256(CAST(`dni` AS STRING))) AS\
          \ `dni_masked`,\n  TO_HEX(SHA256(CAST(`nombre_completo` AS STRING))) AS\
          \ `nombre_completo_masked`,\n  TO_HEX(SHA256(CAST(`email` AS STRING))) AS\
          \ `email_masked`,\n  TO_HEX(SHA256(CAST(`telefono` AS STRING))) AS `telefono_masked`,\n\
          \  TO_HEX(SHA256(CAST(`tarjeta_credito` AS STRING))) AS `tarjeta_credito_masked`,\n\
          \  `edad`,\n  `ingreso_mensual_pen`,\n  `region`,\n  `segmento`,\n  `fecha_registro`,\n\
          \  `ts_ingesta`\nFROM `gobiernodatos.lab02_bronze_raw.clientes_raw`\nLIMIT\
          \ 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/lab02_bronze_raw/tables/clientes_raw
---
# `gobiernodatos.lab02_bronze_raw.clientes_raw`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.lab02_bronze_raw.clientes_raw`
- **Engine:** `bigquery`
- **Profiled Row Count:** `14` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `cliente_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `cliente_id` | `STRING` | Campo real de BigQuery (STRING) |
| `dni` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `nombre_completo` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `PERSON_NAME`)* |
| `email` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `EMAIL_ADDRESS`)* |
| `telefono` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `PHONE_NUMBER`)* |
| `tarjeta_credito` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `CREDIT_CARD_NUMBER`)* |
| `edad` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `ingreso_mensual_pen` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `region` | `STRING` | Campo real de BigQuery (STRING) |
| `segmento` | `STRING` | Campo real de BigQuery (STRING) |
| `fecha_registro` | `DATE` | Campo real de BigQuery (DATE) |
| `ts_ingesta` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
