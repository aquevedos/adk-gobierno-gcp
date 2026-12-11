---
type: Table Context
title: bdcomercial2.productos
description: Table context for bdcomercial2.productos (mysql, 4 columns, 20 profiled
  rows).
tags:
- mysql
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-productos
  resource: mysql://bdcomercial2.productos
  title: Live schema introspection of bdcomercial2.productos
extra:
  resource:
    parent: assets/mysql/bdcomercial2
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for bdcomercial2.productos (mysql dialect).
        sql: SELECT * FROM `productos` LIMIT 100;
        source: USER
---
# `bdcomercial2.productos`

## Table Overview & Grain
- **Physical Table:** `bdcomercial2.productos`
- **Engine:** `mysql`
- **Profiled Row Count:** `20` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `producto_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `producto_id` | `BIGINT` | No description in source. |
| `nombre_producto` | `TEXT` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |
| `categoria` | `TEXT` | No description in source. |
| `precio_unitario` | `DOUBLE` | No description in source. |
