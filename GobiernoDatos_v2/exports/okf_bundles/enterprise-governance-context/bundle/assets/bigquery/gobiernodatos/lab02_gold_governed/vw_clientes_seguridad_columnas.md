---
type: Table Context
title: gobiernodatos.lab02_gold_governed.vw_clientes_seguridad_columnas
description: Table context for gobiernodatos.lab02_gold_governed.vw_clientes_seguridad_columnas
  (bigquery, 10 columns, 0 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-vw_clientes_seguridad_columnas
  resource: bigquery://gobiernodatos.lab02_gold_governed.vw_clientes_seguridad_columnas
  title: Live schema introspection of gobiernodatos.lab02_gold_governed.vw_clientes_seguridad_columnas
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/lab02_gold_governed
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.lab02_gold_governed.vw_clientes_seguridad_columnas
          (bigquery dialect).
        sql: "SELECT\n  `cliente_id`,\n  `usuario_conectado`,\n  TO_HEX(SHA256(CAST(`dni_protegido_cls`\
          \ AS STRING))) AS `dni_protegido_cls_masked`,\n  TO_HEX(SHA256(CAST(`dni_token_sha256`\
          \ AS STRING))) AS `dni_token_sha256_masked`,\n  TO_HEX(SHA256(CAST(`nombre_completo`\
          \ AS STRING))) AS `nombre_completo_masked`,\n  TO_HEX(SHA256(CAST(`email_protegido_cls`\
          \ AS STRING))) AS `email_protegido_cls_masked`,\n  TO_HEX(SHA256(CAST(`tarjeta_protegida_cls`\
          \ AS STRING))) AS `tarjeta_protegida_cls_masked`,\n  `banda_ingreso_cls`,\n\
          \  `region`,\n  `segmento`\nFROM `gobiernodatos.lab02_gold_governed.vw_clientes_seguridad_columnas`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/lab02_gold_governed/tables/vw_clientes_seguridad_columnas
---
# `gobiernodatos.lab02_gold_governed.vw_clientes_seguridad_columnas`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.lab02_gold_governed.vw_clientes_seguridad_columnas`
- **Engine:** `bigquery`
- **Profiled Row Count:** `0` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `cliente_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `cliente_id` | `STRING` | Campo real de BigQuery (STRING) |
| `usuario_conectado` | `STRING` | Campo real de BigQuery (STRING) |
| `dni_protegido_cls` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `dni_token_sha256` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `nombre_completo` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `PERSON_NAME`)* |
| `email_protegido_cls` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `EMAIL_ADDRESS`)* |
| `tarjeta_protegida_cls` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `CREDIT_CARD_NUMBER`)* |
| `banda_ingreso_cls` | `STRING` | Campo real de BigQuery (STRING) |
| `region` | `STRING` | Campo real de BigQuery (STRING) |
| `segmento` | `STRING` | Campo real de BigQuery (STRING) |
