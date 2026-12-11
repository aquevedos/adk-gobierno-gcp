---
type: Table Context
title: gobiernodatos.governed_data_curated.customer_policy_demo
description: Table context for gobiernodatos.governed_data_curated.customer_policy_demo
  (bigquery, 14 columns, 1,000 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-customer_policy_demo
  resource: bigquery://gobiernodatos.governed_data_curated.customer_policy_demo
  title: Live schema introspection of gobiernodatos.governed_data_curated.customer_policy_demo
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_curated
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_curated.customer_policy_demo
          (bigquery dialect).
        sql: "SELECT\n  `customer_id`,\n  TO_HEX(SHA256(CAST(`first_name` AS STRING)))\
          \ AS `first_name_masked`,\n  TO_HEX(SHA256(CAST(`last_name` AS STRING)))\
          \ AS `last_name_masked`,\n  TO_HEX(SHA256(CAST(`email` AS STRING))) AS `email_masked`,\n\
          \  TO_HEX(SHA256(CAST(`phone` AS STRING))) AS `phone_masked`,\n  `gender`,\n\
          \  TO_HEX(SHA256(CAST(`ip_address` AS STRING))) AS `ip_address_masked`,\n\
          \  TO_HEX(SHA256(CAST(`ssn` AS STRING))) AS `ssn_masked`,\n  TO_HEX(SHA256(CAST(`address`\
          \ AS STRING))) AS `address_masked`,\n  `city`,\n  `state`,\n  `zip`\nFROM\
          \ `gobiernodatos.governed_data_curated.customer_policy_demo`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_curated/tables/customer_policy_demo
---
# `gobiernodatos.governed_data_curated.customer_policy_demo`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_curated.customer_policy_demo`
- **Engine:** `bigquery`
- **Profiled Row Count:** `1,000` (live snapshot at `2026-12-03T04:12:05Z`)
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
| `predicted_credit_amount` | `FLOAT` | Campo real de BigQuery (FLOAT) *(DLP sensitivity: `POLICY_TAG_PROTECTED`)* |
