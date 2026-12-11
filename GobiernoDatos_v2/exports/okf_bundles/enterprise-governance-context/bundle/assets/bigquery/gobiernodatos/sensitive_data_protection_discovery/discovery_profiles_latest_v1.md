---
type: Table Context
title: gobiernodatos.sensitive_data_protection_discovery.discovery_profiles_latest_v1
description: Table context for gobiernodatos.sensitive_data_protection_discovery.discovery_profiles_latest_v1
  (bigquery, 3 columns, 0 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-discovery_profiles_latest_v1
  resource: bigquery://gobiernodatos.sensitive_data_protection_discovery.discovery_profiles_latest_v1
  title: Live schema introspection of gobiernodatos.sensitive_data_protection_discovery.discovery_profiles_latest_v1
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/sensitive_data_protection_discovery
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.sensitive_data_protection_discovery.discovery_profiles_latest_v1
          (bigquery dialect).
        sql: "SELECT\n  `table_profile`,\n  `column_profile`,\n  `file_store_profile`\n\
          FROM `gobiernodatos.sensitive_data_protection_discovery.discovery_profiles_latest_v1`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/sensitive_data_protection_discovery/tables/discovery_profiles_latest_v1
---
# `gobiernodatos.sensitive_data_protection_discovery.discovery_profiles_latest_v1`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.sensitive_data_protection_discovery.discovery_profiles_latest_v1`
- **Engine:** `bigquery`
- **Profiled Row Count:** `0` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `table_profile` | `RECORD` | Campo real de BigQuery (RECORD) |
| `column_profile` | `RECORD` | Campo real de BigQuery (RECORD) |
| `file_store_profile` | `RECORD` | Campo real de BigQuery (RECORD) |
