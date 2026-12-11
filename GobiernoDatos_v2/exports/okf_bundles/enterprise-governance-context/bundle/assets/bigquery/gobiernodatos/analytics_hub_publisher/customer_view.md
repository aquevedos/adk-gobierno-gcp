---
type: Table Context
title: gobiernodatos.analytics_hub_publisher.customer_view
description: Table context for gobiernodatos.analytics_hub_publisher.customer_view
  (bigquery, 14 columns, 0 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-customer_view
  resource: bigquery://gobiernodatos.analytics_hub_publisher.customer_view
  title: Live schema introspection of gobiernodatos.analytics_hub_publisher.customer_view
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/analytics_hub_publisher
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.analytics_hub_publisher.customer_view
          (bigquery dialect).
        sql: "SELECT\n  `customer_id`,\n  TO_HEX(SHA256(CAST(`first_name` AS STRING)))\
          \ AS `first_name_masked`,\n  TO_HEX(SHA256(CAST(`last_name` AS STRING)))\
          \ AS `last_name_masked`,\n  TO_HEX(SHA256(CAST(`email` AS STRING))) AS `email_masked`,\n\
          \  TO_HEX(SHA256(CAST(`phone` AS STRING))) AS `phone_masked`,\n  `gender`,\n\
          \  TO_HEX(SHA256(CAST(`ip_address` AS STRING))) AS `ip_address_masked`,\n\
          \  TO_HEX(SHA256(CAST(`ssn` AS STRING))) AS `ssn_masked`,\n  TO_HEX(SHA256(CAST(`address`\
          \ AS STRING))) AS `address_masked`,\n  `city`,\n  `state`,\n  `zip`\nFROM\
          \ `gobiernodatos.analytics_hub_publisher.customer_view`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/analytics_hub_publisher/tables/customer_view
---
# `gobiernodatos.analytics_hub_publisher.customer_view`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.analytics_hub_publisher.customer_view`
- **Engine:** `bigquery`
- **Profiled Row Count:** `0` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `customer_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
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
| `predicted_credit_amount` | `FLOAT` | Campo real de BigQuery (FLOAT) |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md)
