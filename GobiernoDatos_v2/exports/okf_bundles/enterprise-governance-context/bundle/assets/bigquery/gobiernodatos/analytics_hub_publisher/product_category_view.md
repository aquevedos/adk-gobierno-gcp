---
type: Table Context
title: gobiernodatos.analytics_hub_publisher.product_category_view
description: Table context for gobiernodatos.analytics_hub_publisher.product_category_view
  (bigquery, 3 columns, 0 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-product_category_view
  resource: bigquery://gobiernodatos.analytics_hub_publisher.product_category_view
  title: Live schema introspection of gobiernodatos.analytics_hub_publisher.product_category_view
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/analytics_hub_publisher
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.analytics_hub_publisher.product_category_view
          (bigquery dialect).
        sql: "SELECT\n  `product_category_id`,\n  `product_category_name`,\n  `product_category_description`\n\
          FROM `gobiernodatos.analytics_hub_publisher.product_category_view`\nLIMIT\
          \ 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/analytics_hub_publisher/tables/product_category_view
---
# `gobiernodatos.analytics_hub_publisher.product_category_view`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.analytics_hub_publisher.product_category_view`
- **Engine:** `bigquery`
- **Profiled Row Count:** `0` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `product_category_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `product_category_name` | `STRING` | Campo real de BigQuery (STRING) |
| `product_category_description` | `STRING` | Campo real de BigQuery (STRING) |
