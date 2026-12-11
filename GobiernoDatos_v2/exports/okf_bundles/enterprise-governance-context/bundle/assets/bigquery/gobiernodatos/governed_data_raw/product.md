---
type: Table Context
title: gobiernodatos.governed_data_raw.product
description: Table context for gobiernodatos.governed_data_raw.product (bigquery,
  2 columns, 12 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-product
  resource: bigquery://gobiernodatos.governed_data_raw.product
  title: Live schema introspection of gobiernodatos.governed_data_raw.product
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_raw
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_raw.product
          (bigquery dialect).
        sql: "SELECT\n  `description`,\n  `product`\nFROM `gobiernodatos.governed_data_raw.product`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_raw/tables/product
---
# `gobiernodatos.governed_data_raw.product`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_raw.product`
- **Engine:** `bigquery`
- **Profiled Row Count:** `12` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `description` | `STRING` | Description of the product. |
| `product` | `STRING` | The name or identifier of the product. |
