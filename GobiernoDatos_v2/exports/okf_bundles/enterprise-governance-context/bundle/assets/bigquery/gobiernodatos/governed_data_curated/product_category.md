---
type: Table Context
title: gobiernodatos.governed_data_curated.product_category
description: Table context for gobiernodatos.governed_data_curated.product_category
  (bigquery, 3 columns, 5 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-product_category
  resource: bigquery://gobiernodatos.governed_data_curated.product_category
  title: Live schema introspection of gobiernodatos.governed_data_curated.product_category
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_curated
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_curated.product_category
          (bigquery dialect).
        sql: "SELECT\n  `product_category_id`,\n  `product_category_name`,\n  `product_category_description`\n\
          FROM `gobiernodatos.governed_data_curated.product_category`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_curated/tables/product_category
---
# `gobiernodatos.governed_data_curated.product_category`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_curated.product_category`
- **Engine:** `bigquery`
- **Profiled Row Count:** `5` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `product_category_id` | `INTEGER` | Unique identifier for the product category (Primary Key). |
| `product_category_name` | `STRING` | The name of the product category. |
| `product_category_description` | `STRING` | Description of the product category. |
