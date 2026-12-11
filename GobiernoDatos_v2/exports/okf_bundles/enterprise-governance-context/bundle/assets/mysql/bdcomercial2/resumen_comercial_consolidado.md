---
type: Table Context
title: bdcomercial2.resumen_comercial_consolidado
description: Table context for bdcomercial2.resumen_comercial_consolidado (mysql,
  16 columns, 232 profiled rows).
tags:
- mysql
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-resumen_comercial_consolidado
  resource: mysql://bdcomercial2.resumen_comercial_consolidado
  title: Live schema introspection of bdcomercial2.resumen_comercial_consolidado
extra:
  resource:
    parent: assets/mysql/bdcomercial2
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for bdcomercial2.resumen_comercial_consolidado
          (mysql dialect).
        sql: SELECT * FROM `resumen_comercial_consolidado` LIMIT 100;
        source: USER
---
# `bdcomercial2.resumen_comercial_consolidado`

## Table Overview & Grain
- **Physical Table:** `bdcomercial2.resumen_comercial_consolidado`
- **Engine:** `mysql`
- **Profiled Row Count:** `232` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `venta_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `venta_id` | `BIGINT` | No description in source. |
| `fecha` | `DATETIME` | No description in source. |
| `año_mes` | `TEXT` | No description in source. |
| `nombre_cliente` | `TEXT` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |
| `ciudad` | `TEXT` | No description in source. *(DLP sensitivity: `LOCATION_GEO`)* |
| `segmento` | `TEXT` | No description in source. |
| `nombre_producto` | `TEXT` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |
| `categoria` | `TEXT` | No description in source. |
| `precio_unitario` | `DOUBLE` | No description in source. |
| `cantidad` | `BIGINT` | No description in source. |
| `subtotal` | `DOUBLE` | No description in source. |
| `impuesto` | `DOUBLE` | No description in source. |
| `total_venta` | `DOUBLE` | No description in source. |
| `nombre_vendedor` | `TEXT` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |
| `region` | `TEXT` | No description in source. *(DLP sensitivity: `LOCATION_GEO`)* |
| `comision_vendedor` | `DOUBLE` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |
