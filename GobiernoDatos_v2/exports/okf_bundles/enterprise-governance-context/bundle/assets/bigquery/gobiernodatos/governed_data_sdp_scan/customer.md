---
type: Table Context
title: gobiernodatos.governed_data_sdp_scan.customer
description: Table context for gobiernodatos.governed_data_sdp_scan.customer (bigquery,
  10 columns, 3,477 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-customer
  resource: bigquery://gobiernodatos.governed_data_sdp_scan.customer
  title: Live schema introspection of gobiernodatos.governed_data_sdp_scan.customer
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_sdp_scan
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_sdp_scan.customer
          (bigquery dialect).
        sql: "SELECT\n  `quote`,\n  `info_type`,\n  `likelihood`,\n  `create_time`,\n\
          \  `resource_name`,\n  `trigger_name`,\n  `labels`,\n  `job_create_time`,\n\
          \  `job_name`,\n  `finding_id`\nFROM `gobiernodatos.governed_data_sdp_scan.customer`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_sdp_scan/tables/customer
---
# `gobiernodatos.governed_data_sdp_scan.customer`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_sdp_scan.customer`
- **Engine:** `bigquery`
- **Profiled Row Count:** `3,477` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `quote` | `STRING` | Campo real de BigQuery (STRING) |
| `info_type` | `RECORD` | Campo real de BigQuery (RECORD) |
| `likelihood` | `STRING` | Campo real de BigQuery (STRING) |
| `create_time` | `RECORD` | Campo real de BigQuery (RECORD) |
| `resource_name` | `STRING` | Campo real de BigQuery (STRING) |
| `trigger_name` | `STRING` | Campo real de BigQuery (STRING) |
| `labels` | `RECORD` | Campo real de BigQuery (RECORD) |
| `job_create_time` | `RECORD` | Campo real de BigQuery (RECORD) |
| `job_name` | `STRING` | Campo real de BigQuery (STRING) |
| `finding_id` | `STRING` | Campo real de BigQuery (STRING) |

## Querying Rules & Caveats
- **Related Concepts:** [`Glosario Negocio Retail Demo OKF`](/documents/glosario_negocio_retail_demo_okf.md)
