---
type: Table Context
title: bdcomercial2.clientes
description: Table context for bdcomercial2.clientes (mysql, 4 columns, 50 profiled
  rows).
tags:
- mysql
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-clientes
  resource: mysql://bdcomercial2.clientes
  title: Live schema introspection of bdcomercial2.clientes
extra:
  resource:
    parent: assets/mysql/bdcomercial2
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for bdcomercial2.clientes (mysql dialect).
        sql: SELECT * FROM `clientes` LIMIT 100;
        source: USER
---
# `bdcomercial2.clientes`

## Table Overview & Grain
- **Physical Table:** `bdcomercial2.clientes`
- **Engine:** `mysql`
- **Profiled Row Count:** `50` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `cliente_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `cliente_id` | `BIGINT` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |
| `nombre_cliente` | `TEXT` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |
| `ciudad` | `TEXT` | No description in source. *(DLP sensitivity: `LOCATION_GEO`)* |
| `segmento` | `TEXT` | No description in source. |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md), [`glosario corporativo ejemplo`](/documents/glosario_corporativo_ejemplo.md), [`05 GUIA DE PRESENTACION`](/documents/05_guia_de_presentacion.md)
