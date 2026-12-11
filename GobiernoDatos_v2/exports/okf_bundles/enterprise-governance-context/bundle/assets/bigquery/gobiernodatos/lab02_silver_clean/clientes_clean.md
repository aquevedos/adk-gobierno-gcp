---
type: Table Context
title: gobiernodatos.lab02_silver_clean.clientes_clean
description: Table context for gobiernodatos.lab02_silver_clean.clientes_clean (bigquery,
  13 columns, 12 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-clientes_clean
  resource: bigquery://gobiernodatos.lab02_silver_clean.clientes_clean
  title: Live schema introspection of gobiernodatos.lab02_silver_clean.clientes_clean
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/lab02_silver_clean
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.lab02_silver_clean.clientes_clean
          (bigquery dialect).
        sql: "SELECT\n  `cliente_id`,\n  TO_HEX(SHA256(CAST(`dni` AS STRING))) AS\
          \ `dni_masked`,\n  TO_HEX(SHA256(CAST(`nombre_completo` AS STRING))) AS\
          \ `nombre_completo_masked`,\n  TO_HEX(SHA256(CAST(`email` AS STRING))) AS\
          \ `email_masked`,\n  TO_HEX(SHA256(CAST(`telefono` AS STRING))) AS `telefono_masked`,\n\
          \  TO_HEX(SHA256(CAST(`tarjeta_credito` AS STRING))) AS `tarjeta_credito_masked`,\n\
          \  `edad`,\n  `ingreso_mensual_pen`,\n  `region`,\n  `segmento`,\n  `fecha_registro`,\n\
          \  `ts_ingesta`\nFROM `gobiernodatos.lab02_silver_clean.clientes_clean`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/lab02_silver_clean/tables/clientes_clean
---
# `gobiernodatos.lab02_silver_clean.clientes_clean`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.lab02_silver_clean.clientes_clean`
- **Engine:** `bigquery`
- **Profiled Row Count:** `12` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `cliente_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `cliente_id` | `STRING` | [PK] Identificador único corporativo del cliente |
| `dni` | `STRING` | [PII-ALTO] Documento Nacional de Identidad de 8 dígitos - Sujeto a Policy Tag *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `nombre_completo` | `STRING` | [PII-MEDIO] Nombre y apellidos completos del titular *(DLP sensitivity: `PERSON_NAME`)* |
| `email` | `STRING` | [PII-MEDIO] Correo electrónico validado para comunicaciones oficiales *(DLP sensitivity: `EMAIL_ADDRESS`)* |
| `telefono` | `STRING` | [PII-MEDIO] Número telefónico móvil con código de país (+51) *(DLP sensitivity: `PHONE_NUMBER`)* |
| `tarjeta_credito` | `STRING` | [PII-CRITICO / PCI-DSS] Número PAN de tarjeta bancaria - Enmascaramiento obligatorio *(DLP sensitivity: `CREDIT_CARD_NUMBER`)* |
| `edad` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `ingreso_mensual_pen` | `FLOAT` | [CONFIDENCIAL-FINANCIERO] Ingreso mensual declarado en Soles (PEN) |
| `region` | `STRING` | [DIMENSION-RLS] Región geográfica utilizada para el filtrado Row-Level Security |
| `segmento` | `STRING` | Campo real de BigQuery (STRING) |
| `fecha_registro` | `DATE` | Campo real de BigQuery (DATE) |
| `ts_ingesta` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
| `ts_procesamiento_silver` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
