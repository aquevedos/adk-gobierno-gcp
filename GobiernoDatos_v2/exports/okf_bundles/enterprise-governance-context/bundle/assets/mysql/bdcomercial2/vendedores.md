---
type: Table Context
title: bdcomercial2.vendedores
description: Table context for bdcomercial2.vendedores (mysql, 3 columns, 10 profiled
  rows).
tags:
- mysql
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-vendedores
  resource: mysql://bdcomercial2.vendedores
  title: Live schema introspection of bdcomercial2.vendedores
extra:
  resource:
    parent: assets/mysql/bdcomercial2
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for bdcomercial2.vendedores (mysql dialect).
        sql: SELECT * FROM `vendedores` LIMIT 100;
        source: USER
---
# `bdcomercial2.vendedores`

## Table Overview & Grain
- **Physical Table:** `bdcomercial2.vendedores`
- **Engine:** `mysql`
- **Profiled Row Count:** `10` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `vendedor_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `vendedor_id` | `BIGINT` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |
| `nombre_vendedor` | `TEXT` | No description in source. *(DLP sensitivity: `PERSON_NAME`)* |
| `region` | `TEXT` | No description in source. *(DLP sensitivity: `LOCATION_GEO`)* |
