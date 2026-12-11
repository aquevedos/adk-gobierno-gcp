---
type: Table Context
title: bdcomercial2.promociones
description: Table context for bdcomercial2.promociones (mysql, 5 columns, 5 profiled
  rows).
tags:
- mysql
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-promociones
  resource: mysql://bdcomercial2.promociones
  title: Live schema introspection of bdcomercial2.promociones
extra:
  resource:
    parent: assets/mysql/bdcomercial2
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for bdcomercial2.promociones (mysql dialect).
        sql: SELECT * FROM `promociones` LIMIT 100;
        source: USER
---
# `bdcomercial2.promociones`

## Table Overview & Grain
- **Physical Table:** `bdcomercial2.promociones`
- **Engine:** `mysql`
- **Profiled Row Count:** `5` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `promocion_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `promocion_id` | `BIGINT` | No description in source. |
| `nombre_promocion` | `TEXT` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |
| `descuento_porcentaje` | `DOUBLE` | No description in source. |
| `fecha_inicio` | `DATETIME` | No description in source. |
| `fecha_fin` | `DATETIME` | No description in source. |
