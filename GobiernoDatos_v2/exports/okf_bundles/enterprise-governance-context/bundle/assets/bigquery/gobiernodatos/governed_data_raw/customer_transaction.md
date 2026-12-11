---
type: Table Context
title: gobiernodatos.governed_data_raw.customer_transaction
description: Table context for gobiernodatos.governed_data_raw.customer_transaction
  (bigquery, 10 columns, 703 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-customer_transaction
  resource: bigquery://gobiernodatos.governed_data_raw.customer_transaction
  title: Live schema introspection of gobiernodatos.governed_data_raw.customer_transaction
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_raw
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_raw.customer_transaction
          (bigquery dialect).
        sql: "SELECT\n  `transaction_id`,\n  `customer_id`,\n  `order_date`,\n  `order_time`,\n\
          \  `transaction_type`,\n  `region`,\n  `quantity`,\n  `product`,\n  `product_category`,\n\
          \  `price`\nFROM `gobiernodatos.governed_data_raw.customer_transaction`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_raw/tables/customer_transaction
---
# `gobiernodatos.governed_data_raw.customer_transaction`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_raw.customer_transaction`
- **Engine:** `bigquery`
- **Profiled Row Count:** `703` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `customer_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `transaction_id` | `STRING` | Unique identifier for the transaction. |
| `customer_id` | `INTEGER` | The ID of the customer who made the transaction. |
| `order_date` | `DATE` | The date the order was placed. |
| `order_time` | `TIME` | The time the order was placed. |
| `transaction_type` | `STRING` | The type of transaction (e.g., purchase, return). |
| `region` | `STRING` | The region where the transaction occurred. |
| `quantity` | `INTEGER` | The quantity of the product purchased. |
| `product` | `STRING` | The name or identifier of the product purchased. |
| `product_category` | `STRING` | The category of the product purchased. |
| `price` | `FLOAT` | The price of the product. |
