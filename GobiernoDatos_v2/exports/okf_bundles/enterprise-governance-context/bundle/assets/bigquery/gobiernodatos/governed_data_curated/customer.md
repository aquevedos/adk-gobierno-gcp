---
type: Table Context
title: gobiernodatos.governed_data_curated.customer
description: Table context for gobiernodatos.governed_data_curated.customer (bigquery,
  14 columns, 1,000 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-customer
  resource: bigquery://gobiernodatos.governed_data_curated.customer
  title: Live schema introspection of gobiernodatos.governed_data_curated.customer
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_curated
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_curated.customer
          (bigquery dialect).
        sql: "SELECT\n  `customer_id`,\n  TO_HEX(SHA256(CAST(`first_name` AS STRING)))\
          \ AS `first_name_masked`,\n  TO_HEX(SHA256(CAST(`last_name` AS STRING)))\
          \ AS `last_name_masked`,\n  TO_HEX(SHA256(CAST(`email` AS STRING))) AS `email_masked`,\n\
          \  TO_HEX(SHA256(CAST(`phone` AS STRING))) AS `phone_masked`,\n  `gender`,\n\
          \  TO_HEX(SHA256(CAST(`ip_address` AS STRING))) AS `ip_address_masked`,\n\
          \  TO_HEX(SHA256(CAST(`ssn` AS STRING))) AS `ssn_masked`,\n  TO_HEX(SHA256(CAST(`address`\
          \ AS STRING))) AS `address_masked`,\n  `city`,\n  `state`,\n  `zip`\nFROM\
          \ `gobiernodatos.governed_data_curated.customer`\nLIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_curated/tables/customer
---
# `gobiernodatos.governed_data_curated.customer`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_curated.customer`
- **Engine:** `bigquery`
- **Profiled Row Count:** `1,000` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `customer_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `customer_id` | `INTEGER` | Unique identifier for the customer. |
| `first_name` | `STRING` | The first name of the customer. *(DLP sensitivity: `PERSON_NAME`)* |
| `last_name` | `STRING` | The last name of the customer. *(DLP sensitivity: `PERSON_NAME`)* |
| `email` | `STRING` | The email address of the customer. *(DLP sensitivity: `EMAIL_ADDRESS`)* |
| `phone` | `STRING` | The phone number of the customer. *(DLP sensitivity: `PHONE_NUMBER`)* |
| `gender` | `STRING` | The gender of the customer. |
| `ip_address` | `STRING` | The IP address of the customer. *(DLP sensitivity: `IP_ADDRESS`)* |
| `ssn` | `STRING` | The Social Security Number of the customer. *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `address` | `STRING` | The street address of the customer. *(DLP sensitivity: `LOCATION_GEO`)* |
| `city` | `STRING` | The city of the customer. |
| `state` | `STRING` | The state of the customer. |
| `zip` | `INTEGER` | The zip code of the customer. |
| `credit_card_number` | `STRING` | The credit card number of the customer. *(DLP sensitivity: `CREDIT_CARD_NUMBER`)* |
| `predicted_credit_amount` | `FLOAT` | The predicted credit amount for the customer. |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md)
