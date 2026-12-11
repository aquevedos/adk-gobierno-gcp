---
type: Table Context
title: gobiernodatos.governed_data_scan_quality_results.data_quality_metrics
description: Table context for gobiernodatos.governed_data_scan_quality_results.data_quality_metrics
  (bigquery, 31 columns, 268 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-data_quality_metrics
  resource: bigquery://gobiernodatos.governed_data_scan_quality_results.data_quality_metrics
  title: Live schema introspection of gobiernodatos.governed_data_scan_quality_results.data_quality_metrics
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/governed_data_scan_quality_results
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.governed_data_scan_quality_results.data_quality_metrics
          (bigquery dialect).
        sql: "SELECT\n  `data_quality_scan`,\n  `data_source`,\n  `data_quality_job_id`,\n\
          \  `data_quality_job_configuration`,\n  `job_labels`,\n  `job_start_time`,\n\
          \  `job_end_time`,\n  `job_quality_result`,\n  `job_dimension_result`,\n\
          \  `job_rows_scanned`,\n  `rule_name`,\n  `rule_description`\nFROM `gobiernodatos.governed_data_scan_quality_results.data_quality_metrics`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/governed_data_scan_quality_results/tables/data_quality_metrics
---
# `gobiernodatos.governed_data_scan_quality_results.data_quality_metrics`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.governed_data_scan_quality_results.data_quality_metrics`
- **Engine:** `bigquery`
- **Profiled Row Count:** `268` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `data_quality_scan` | `RECORD` | Data quality scan information. |
| `data_source` | `RECORD` | The data source of the data scan. |
| `data_quality_job_id` | `STRING` | Data quality scan job id. |
| `data_quality_job_configuration` | `JSON` | Data quality job configuration. |
| `job_labels` | `JSON` | The data scan job labels. |
| `job_start_time` | `TIMESTAMP` | The start time of the data scan job. |
| `job_end_time` | `TIMESTAMP` | The end time of the data scan job. |
| `job_quality_result` | `RECORD` | The overall result of the data quality job. |
| `job_dimension_result` | `JSON` | The dimension result of the data quality job. |
| `job_rows_scanned` | `INTEGER` | The number of rows that have been scanned during this data scan job. |
| `rule_name` | `STRING` | Data quality rule name. |
| `rule_description` | `STRING` | Data quality rule description. |
| `rule_type` | `STRING` | Data quality rule type. |
| `rule_evaluation_type` | `STRING` | Data quality rule evaluation type. |
| `rule_column` | `STRING` | The column name in the source table of the rule runs against. |
| `rule_dimension` | `STRING` | Data quality rule dimension. |
| `rule_threshold_percent` | `FLOAT` | The minimum percent of passed rows required to pass this rule. |
| `rule_parameters` | `JSON` | Data quality rule parameters. |
| `rule_passed` | `BOOLEAN` | The result of whether this rule has passed. |
| `rule_rows_evaluated` | `INTEGER` | The number of rows that have been evaluated for this rule. |
| `rule_rows_passed` | `INTEGER` | The number of rows that have passed for this rule. |
| `rule_rows_passed_percent` | `FLOAT` | The percentage of rows that have passed for this rule. |
| `rule_rows_null` | `INTEGER` | The number of rows with null values for this rule. |
| `rule_failed_records_query` | `STRING` | The failed records query of this rule. |
| `created_on` | `TIMESTAMP` | The creation time of the data scan. |
| `last_updated` | `TIMESTAMP` | The last updated time of the data scan. |
| `rule_assertion_row_count` | `INTEGER` | The number of rows failing this rule. |
| `debug_queries` | `RECORD` | The debug queries for this rule. |
| `rule_attributes` | `JSON` | Data quality rule attributes. |
| `rule_source` | `RECORD` | The rule source information. |
| `rule_suspended` | `BOOLEAN` | The indicator of whether this rule is suspended. |
