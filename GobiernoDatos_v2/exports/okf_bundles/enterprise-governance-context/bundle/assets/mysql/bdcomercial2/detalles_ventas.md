---
type: Table Context
title: bdcomercial2.detalles_ventas
description: Table context for bdcomercial2.detalles_ventas (mysql, 4 columns, 232
  profiled rows).
tags:
- mysql
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-detalles_ventas
  resource: mysql://bdcomercial2.detalles_ventas
  title: Live schema introspection of bdcomercial2.detalles_ventas
extra:
  resource:
    parent: assets/mysql/bdcomercial2
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for bdcomercial2.detalles_ventas (mysql
          dialect).
        sql: SELECT * FROM `detalles_ventas` LIMIT 100;
        source: USER
---
# `bdcomercial2.detalles_ventas`

## Table Overview & Grain
- **Physical Table:** `bdcomercial2.detalles_ventas`
- **Engine:** `mysql`
- **Profiled Row Count:** `232` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `detalle_id`, `venta_id`, `producto_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `detalle_id` | `BIGINT` | No description in source. |
| `venta_id` | `BIGINT` | No description in source. |
| `producto_id` | `BIGINT` | No description in source. |
| `cantidad` | `BIGINT` | No description in source. |
