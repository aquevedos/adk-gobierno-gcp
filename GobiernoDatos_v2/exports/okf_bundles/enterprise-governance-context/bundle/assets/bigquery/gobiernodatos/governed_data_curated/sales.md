---
type: Table Context
title: gobiernodatos.governed_data_curated.sales
description: Table context for gobiernodatos.governed_data_curated.sales (bigquery,
  21 columns, 642 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-sales
  resource: bigquery://gobiernodatos.governed_data_curated.sales
  title: Live schema introspection of gobiernodatos.governed_data_curated.sales
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_curated
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_curated.sales
          (bigquery dialect).
        sql: "SELECT\n  `product_name`,\n  `product_description`,\n  `product_category_name`,\n\
          \  `product_category_description`,\n  `region`,\n  `order_datetime`,\n \
          \ `price`,\n  `quantity`,\n  `customer_id`,\n  TO_HEX(SHA256(CAST(`first_name`\
          \ AS STRING))) AS `first_name_masked`,\n  TO_HEX(SHA256(CAST(`last_name`\
          \ AS STRING))) AS `last_name_masked`,\n  TO_HEX(SHA256(CAST(`email` AS STRING)))\
          \ AS `email_masked`\nFROM `gobiernodatos.governed_data_curated.sales`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_curated/tables/sales
---
# `gobiernodatos.governed_data_curated.sales`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_curated.sales`
- **Engine:** `bigquery`
- **Profiled Row Count:** `642` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `customer_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `product_name` | `STRING` | Campo real de BigQuery (STRING) |
| `product_description` | `STRING` | Campo real de BigQuery (STRING) |
| `product_category_name` | `STRING` | Campo real de BigQuery (STRING) |
| `product_category_description` | `STRING` | Campo real de BigQuery (STRING) |
| `region` | `STRING` | Campo real de BigQuery (STRING) |
| `order_datetime` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
| `price` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `quantity` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `customer_id` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `first_name` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `PERSON_NAME`)* |
| `last_name` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `PERSON_NAME`)* |
| `email` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `EMAIL_ADDRESS`)* |
| `phone` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `PHONE_NUMBER`)* |
| `gender` | `STRING` | Campo real de BigQuery (STRING) |
| `ip_address` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `IP_ADDRESS`)* |
| `ssn` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `address` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `LOCATION_GEO`)* |
| `city` | `STRING` | Campo real de BigQuery (STRING) |
| `state` | `STRING` | Campo real de BigQuery (STRING) |
| `zip` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `credit_card_number` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `CREDIT_CARD_NUMBER`)* |
