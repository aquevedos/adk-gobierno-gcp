---
type: Table Context
title: gobiernodatos.governed_data_curated.product
description: Table context for gobiernodatos.governed_data_curated.product (bigquery,
  4 columns, 12 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-product
  resource: bigquery://gobiernodatos.governed_data_curated.product
  title: Live schema introspection of gobiernodatos.governed_data_curated.product
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_curated
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_curated.product
          (bigquery dialect).
        sql: "SELECT\n  `product_id`,\n  `product_name`,\n  `product_description`,\n\
          \  `product_category_id`\nFROM `gobiernodatos.governed_data_curated.product`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_curated/tables/product
---
# `gobiernodatos.governed_data_curated.product`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_curated.product`
- **Engine:** `bigquery`
- **Profiled Row Count:** `12` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `product_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `product_id` | `INTEGER` | Unique identifier for the product (Primary Key). |
| `product_name` | `STRING` | The name of the product. |
| `product_description` | `STRING` | Description of the product. |
| `product_category_id` | `INTEGER` | Identifier for the category the product belongs to. |
