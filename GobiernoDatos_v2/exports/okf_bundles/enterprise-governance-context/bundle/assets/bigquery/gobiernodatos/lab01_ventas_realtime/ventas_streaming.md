---
type: Table Context
title: gobiernodatos.lab01_ventas_realtime.ventas_streaming
description: Table context for gobiernodatos.lab01_ventas_realtime.ventas_streaming
  (bigquery, 19 columns, 9 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-ventas_streaming
  resource: bigquery://gobiernodatos.lab01_ventas_realtime.ventas_streaming
  title: Live schema introspection of gobiernodatos.lab01_ventas_realtime.ventas_streaming
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/lab01_ventas_realtime
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.lab01_ventas_realtime.ventas_streaming
          (bigquery dialect).
        sql: "SELECT\n  `venta_id`,\n  `timestamp_evento`,\n  `cliente_id`,\n  `sede_tienda`,\n\
          \  `canal_venta`,\n  `categoria`,\n  `producto`,\n  `cantidad`,\n  TO_HEX(SHA256(CAST(`precio_unitario_pen`\
          \ AS STRING))) AS `precio_unitario_pen_masked`,\n  `descuento_pct`,\n  `subtotal_pen`,\n\
          \  `monto_descuento_pen`\nFROM `gobiernodatos.lab01_ventas_realtime.ventas_streaming`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/lab01_ventas_realtime/tables/ventas_streaming
---
# `gobiernodatos.lab01_ventas_realtime.ventas_streaming`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.lab01_ventas_realtime.ventas_streaming`
- **Engine:** `bigquery`
- **Profiled Row Count:** `9` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** `cliente_id`

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `venta_id` | `STRING` | Campo real de BigQuery (STRING) |
| `timestamp_evento` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
| `cliente_id` | `STRING` | Campo real de BigQuery (STRING) |
| `sede_tienda` | `STRING` | Campo real de BigQuery (STRING) |
| `canal_venta` | `STRING` | Campo real de BigQuery (STRING) |
| `categoria` | `STRING` | Campo real de BigQuery (STRING) |
| `producto` | `STRING` | Campo real de BigQuery (STRING) |
| `cantidad` | `INTEGER` | Campo real de BigQuery (INTEGER) |
| `precio_unitario_pen` | `FLOAT` | Campo real de BigQuery (FLOAT) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `descuento_pct` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `subtotal_pen` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `monto_descuento_pen` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `base_imponible_pen` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `igv_pen` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `total_venta_pen` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `metodo_pago` | `STRING` | Campo real de BigQuery (STRING) |
| `segmento_ticket` | `STRING` | Campo real de BigQuery (STRING) |
| `moneda` | `STRING` | Campo real de BigQuery (STRING) |
| `ts_ingesta_bigquery` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
