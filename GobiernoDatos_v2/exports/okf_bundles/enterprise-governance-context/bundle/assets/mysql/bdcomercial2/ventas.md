---
type: Table Context
title: bdcomercial2.ventas
description: Table context for bdcomercial2.ventas (mysql, 4 columns, 100 profiled
  rows).
tags:
- mysql
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-ventas
  resource: mysql://bdcomercial2.ventas
  title: Live schema introspection of bdcomercial2.ventas
extra:
  resource:
    parent: assets/mysql/bdcomercial2
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for bdcomercial2.ventas (mysql dialect).
        sql: SELECT * FROM `ventas` LIMIT 100;
        source: USER
---
# `bdcomercial2.ventas`

## Table Overview & Grain
- **Physical Table:** `bdcomercial2.ventas`
- **Engine:** `mysql`
- **Profiled Row Count:** `100` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `venta_id`, `cliente_id`, `vendedor_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `venta_id` | `BIGINT` | No description in source. |
| `fecha` | `DATETIME` | No description in source. |
| `cliente_id` | `BIGINT` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |
| `vendedor_id` | `BIGINT` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md), [`glosario corporativo ejemplo`](/documents/glosario_corporativo_ejemplo.md)
