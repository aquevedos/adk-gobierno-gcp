---
type: Table Context
title: gobiernodatos.lab02_gold_governed.clientes_desidentificados_sdp
description: Table context for gobiernodatos.lab02_gold_governed.clientes_desidentificados_sdp
  (bigquery, 9 columns, 12 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-clientes_desidentificados_sdp
  resource: bigquery://gobiernodatos.lab02_gold_governed.clientes_desidentificados_sdp
  title: Live schema introspection of gobiernodatos.lab02_gold_governed.clientes_desidentificados_sdp
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/lab02_gold_governed
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.lab02_gold_governed.clientes_desidentificados_sdp
          (bigquery dialect).
        sql: "SELECT\n  `token_cliente_sdp`,\n  TO_HEX(SHA256(CAST(`token_dni_sdp`\
          \ AS STRING))) AS `token_dni_sdp_masked`,\n  TO_HEX(SHA256(CAST(`nombre_anonimizado`\
          \ AS STRING))) AS `nombre_anonimizado_masked`,\n  TO_HEX(SHA256(CAST(`dominio_correo_sdp`\
          \ AS STRING))) AS `dominio_correo_sdp_masked`,\n  TO_HEX(SHA256(CAST(`telefono_redactado_sdp`\
          \ AS STRING))) AS `telefono_redactado_sdp_masked`,\n  `rango_edad_bucket`,\n\
          \  `rango_ingreso_bucket`,\n  `region`,\n  `segmento`\nFROM `gobiernodatos.lab02_gold_governed.clientes_desidentificados_sdp`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/lab02_gold_governed/tables/clientes_desidentificados_sdp
---
# `gobiernodatos.lab02_gold_governed.clientes_desidentificados_sdp`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.lab02_gold_governed.clientes_desidentificados_sdp`
- **Engine:** `bigquery`
- **Profiled Row Count:** `12` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `token_cliente_sdp` | `STRING` | Campo real de BigQuery (STRING) |
| `token_dni_sdp` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `nombre_anonimizado` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `PERSON_NAME`)* |
| `dominio_correo_sdp` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `EMAIL_ADDRESS`)* |
| `telefono_redactado_sdp` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `PHONE_NUMBER`)* |
| `rango_edad_bucket` | `STRING` | Campo real de BigQuery (STRING) |
| `rango_ingreso_bucket` | `STRING` | Campo real de BigQuery (STRING) |
| `region` | `STRING` | Campo real de BigQuery (STRING) |
| `segmento` | `STRING` | Campo real de BigQuery (STRING) |
