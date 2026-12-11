---
type: Table Context
title: gobiernodatos.facturacion.gcp_billing_export_resource_v1_01D79A_F04D6B_3B368E
description: Table context for gobiernodatos.facturacion.gcp_billing_export_resource_v1_01D79A_F04D6B_3B368E
  (bigquery, 28 columns, 1,167,922 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-gcp_billing_export_resource_v1_01d79a_f04d6b_3b368e
  resource: bigquery://gobiernodatos.facturacion.gcp_billing_export_resource_v1_01D79A_F04D6B_3B368E
  title: Live schema introspection of gobiernodatos.facturacion.gcp_billing_export_resource_v1_01D79A_F04D6B_3B368E
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/facturacion
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.facturacion.gcp_billing_export_resource_v1_01D79A_F04D6B_3B368E
          (bigquery dialect).
        sql: "SELECT\n  `billing_account_id`,\n  `service`,\n  `sku`,\n  `usage_start_time`,\n\
          \  `usage_end_time`,\n  `project`,\n  `labels`,\n  `system_labels`,\n  `location`,\n\
          \  `resource`,\n  `tags`,\n  `price`\nFROM `gobiernodatos.facturacion.gcp_billing_export_resource_v1_01D79A_F04D6B_3B368E`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/facturacion/tables/gcp_billing_export_resource_v1_01D79A_F04D6B_3B368E
---
# `gobiernodatos.facturacion.gcp_billing_export_resource_v1_01D79A_F04D6B_3B368E`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.facturacion.gcp_billing_export_resource_v1_01D79A_F04D6B_3B368E`
- **Engine:** `bigquery`
- **Profiled Row Count:** `1,167,922` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `billing_account_id` | `STRING` | Campo real de BigQuery (STRING) |
| `service` | `RECORD` | Campo real de BigQuery (RECORD) |
| `sku` | `RECORD` | Campo real de BigQuery (RECORD) |
| `usage_start_time` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
| `usage_end_time` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
| `project` | `RECORD` | Campo real de BigQuery (RECORD) |
| `labels` | `RECORD` | Campo real de BigQuery (RECORD) |
| `system_labels` | `RECORD` | Campo real de BigQuery (RECORD) |
| `location` | `RECORD` | Campo real de BigQuery (RECORD) |
| `resource` | `RECORD` | Campo real de BigQuery (RECORD) |
| `tags` | `RECORD` | Campo real de BigQuery (RECORD) |
| `price` | `RECORD` | Campo real de BigQuery (RECORD) |
| `subscription` | `RECORD` | Campo real de BigQuery (RECORD) |
| `transaction_type` | `STRING` | Campo real de BigQuery (STRING) |
| `seller_name` | `STRING` | Campo real de BigQuery (STRING) |
| `export_time` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
| `cost` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `currency` | `STRING` | Campo real de BigQuery (STRING) |
| `currency_conversion_rate` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `usage` | `RECORD` | Campo real de BigQuery (RECORD) |
| `credits` | `RECORD` | Campo real de BigQuery (RECORD) |
| `invoice` | `RECORD` | Campo real de BigQuery (RECORD) |
| `cost_type` | `STRING` | Campo real de BigQuery (STRING) |
| `adjustment_info` | `RECORD` | Campo real de BigQuery (RECORD) |
| `cost_at_list` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `cost_at_effective_price_default` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `cost_at_list_consumption_model` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `consumption_model` | `RECORD` | Campo real de BigQuery (RECORD) |
