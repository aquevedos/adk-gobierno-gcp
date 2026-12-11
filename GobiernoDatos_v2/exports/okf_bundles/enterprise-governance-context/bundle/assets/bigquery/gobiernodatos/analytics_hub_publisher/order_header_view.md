---
type: Table Context
title: gobiernodatos.analytics_hub_publisher.order_header_view
description: Table context for gobiernodatos.analytics_hub_publisher.order_header_view
  (bigquery, 4 columns, 0 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-order_header_view
  resource: bigquery://gobiernodatos.analytics_hub_publisher.order_header_view
  title: Live schema introspection of gobiernodatos.analytics_hub_publisher.order_header_view
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/analytics_hub_publisher
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.analytics_hub_publisher.order_header_view
          (bigquery dialect).
        sql: "SELECT\n  `customer_id`,\n  `order_id`,\n  `region`,\n  `order_datetime`\n\
          FROM `gobiernodatos.analytics_hub_publisher.order_header_view`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/analytics_hub_publisher/tables/order_header_view
---
# `gobiernodatos.analytics_hub_publisher.order_header_view`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.analytics_hub_publisher.order_header_view`
- **Engine:** `bigquery`
- **Profiled Row Count:** `0` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `customer_id`, `order_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `customer_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `order_id` | `STRING` | Campo real de BigQuery (STRING) |
| `region` | `STRING` | Campo real de BigQuery (STRING) |
| `order_datetime` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
