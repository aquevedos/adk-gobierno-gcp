---
type: Table Context
title: gobiernodatos.sensitive_data_protection_discovery.discovery_profiles
description: Table context for gobiernodatos.sensitive_data_protection_discovery.discovery_profiles
  (bigquery, 3 columns, 537 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-discovery_profiles
  resource: bigquery://gobiernodatos.sensitive_data_protection_discovery.discovery_profiles
  title: Live schema introspection of gobiernodatos.sensitive_data_protection_discovery.discovery_profiles
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/sensitive_data_protection_discovery
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.sensitive_data_protection_discovery.discovery_profiles
          (bigquery dialect).
        sql: "SELECT\n  `table_profile`,\n  `column_profile`,\n  `file_store_profile`\n\
          FROM `gobiernodatos.sensitive_data_protection_discovery.discovery_profiles`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/sensitive_data_protection_discovery/tables/discovery_profiles
---
# `gobiernodatos.sensitive_data_protection_discovery.discovery_profiles`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.sensitive_data_protection_discovery.discovery_profiles`
- **Engine:** `bigquery`
- **Profiled Row Count:** `537` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `table_profile` | `RECORD` | Campo real de BigQuery (RECORD) |
| `column_profile` | `RECORD` | Campo real de BigQuery (RECORD) |
| `file_store_profile` | `RECORD` | Campo real de BigQuery (RECORD) |
