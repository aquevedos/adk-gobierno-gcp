---
type: Table Context
title: gobiernodatos.gcp_billing_immutable_01D79A_F04D6B_3B368E_us.gcp_billing_export_focus_01D79A_F04D6B_3B368E
description: Table context for gobiernodatos.gcp_billing_immutable_01D79A_F04D6B_3B368E_us.gcp_billing_export_focus_01D79A_F04D6B_3B368E
  (bigquery, 55 columns, 1,952,734 profiled rows).
tags:
- bigquery
- table-context
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:12:05Z'
sources:
- id: schema-gcp_billing_export_focus_01d79a_f04d6b_3b368e
  resource: bigquery://gobiernodatos.gcp_billing_immutable_01D79A_F04D6B_3B368E_us.gcp_billing_export_focus_01D79A_F04D6B_3B368E
  title: Live schema introspection of gobiernodatos.gcp_billing_immutable_01D79A_F04D6B_3B368E_us.gcp_billing_export_focus_01D79A_F04D6B_3B368E
extra:
  resource:
    parent: assets/bigquery/gobiernodatos/gcp_billing_immutable_01D79A_F04D6B_3B368E_us
  aspects:
    dataplex-types.global.queries:
      userManaged: true
      queries:
      - description: Read-only preview query for gobiernodatos.gcp_billing_immutable_01D79A_F04D6B_3B368E_us.gcp_billing_export_focus_01D79A_F04D6B_3B368E
          (bigquery dialect).
        sql: "SELECT\n  `AvailabilityZone`,\n  `BilledCost`,\n  `BillingAccountId`,\n\
          \  `BillingCurrency`,\n  `BillingPeriodStart`,\n  `BillingPeriodEnd`,\n\
          \  `ChargeCategory`,\n  `ChargeClass`,\n  `ChargeDescription`,\n  `ChargePeriodStart`,\n\
          \  `ChargePeriodEnd`,\n  `ConsumedQuantity`\nFROM `gobiernodatos.gcp_billing_immutable_01D79A_F04D6B_3B368E_us.gcp_billing_export_focus_01D79A_F04D6B_3B368E`\n\
          LIMIT 100;"
        source: USER
        sqlDialect: GOOGLE_SQL
resource: projects/gobiernodatos/locations/global/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/gobiernodatos/datasets/gcp_billing_immutable_01D79A_F04D6B_3B368E_us/tables/gcp_billing_export_focus_01D79A_F04D6B_3B368E
---
# `gobiernodatos.gcp_billing_immutable_01D79A_F04D6B_3B368E_us.gcp_billing_export_focus_01D79A_F04D6B_3B368E`

## Table Overview & Grain
- **Physical Table:** `gobiernodatos.gcp_billing_immutable_01D79A_F04D6B_3B368E_us.gcp_billing_export_focus_01D79A_F04D6B_3B368E`
- **Engine:** `bigquery`
- **Profiled Row Count:** `1,952,734` (live snapshot at `2026-12-03T04:12:05Z`)
- **Primary Key Columns:** No description in source.

## Key Columns & Business Semantics

| Column | Type | Business Meaning & Rules |
| :--- | :--- | :--- |
| `AvailabilityZone` | `STRING` | Campo real de BigQuery (STRING) |
| `BilledCost` | `NUMERIC` | Campo real de BigQuery (NUMERIC) |
| `BillingAccountId` | `STRING` | Campo real de BigQuery (STRING) |
| `BillingCurrency` | `STRING` | Campo real de BigQuery (STRING) |
| `BillingPeriodStart` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
| `BillingPeriodEnd` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
| `ChargeCategory` | `STRING` | Campo real de BigQuery (STRING) |
| `ChargeClass` | `STRING` | Campo real de BigQuery (STRING) |
| `ChargeDescription` | `STRING` | Campo real de BigQuery (STRING) |
| `ChargePeriodStart` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
| `ChargePeriodEnd` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
| `ConsumedQuantity` | `NUMERIC` | Campo real de BigQuery (NUMERIC) |
| `ConsumedUnit` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `ContractedCost` | `NUMERIC` | Campo real de BigQuery (NUMERIC) |
| `ContractedUnitPrice` | `NUMERIC` | Campo real de BigQuery (NUMERIC) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `ListCost` | `NUMERIC` | Campo real de BigQuery (NUMERIC) |
| `ListUnitPrice` | `NUMERIC` | Campo real de BigQuery (NUMERIC) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `PricingCategory` | `STRING` | Campo real de BigQuery (STRING) |
| `PricingQuantity` | `NUMERIC` | Campo real de BigQuery (NUMERIC) |
| `PricingUnit` | `STRING` | Campo real de BigQuery (STRING) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `ProviderName` | `STRING` | Campo real de BigQuery (STRING) |
| `PublisherName` | `STRING` | Campo real de BigQuery (STRING) |
| `RegionId` | `STRING` | Campo real de BigQuery (STRING) |
| `RegionName` | `STRING` | Campo real de BigQuery (STRING) |
| `ResourceId` | `STRING` | Campo real de BigQuery (STRING) |
| `ResourceName` | `STRING` | Campo real de BigQuery (STRING) |
| `ServiceName` | `STRING` | Campo real de BigQuery (STRING) |
| `SkuId` | `STRING` | Campo real de BigQuery (STRING) |
| `SkuPriceId` | `STRING` | Campo real de BigQuery (STRING) |
| `SubAccountId` | `STRING` | Campo real de BigQuery (STRING) |
| `SubAccountName` | `STRING` | Campo real de BigQuery (STRING) |
| `x_Credits` | `RECORD` | Campo real de BigQuery (RECORD) |
| `x_CostType` | `STRING` | Campo real de BigQuery (STRING) |
| `x_CurrencyConversionRate` | `FLOAT` | Campo real de BigQuery (FLOAT) |
| `x_ExportTime` | `TIMESTAMP` | Campo real de BigQuery (TIMESTAMP) |
| `x_Location` | `STRING` | Campo real de BigQuery (STRING) |
| `x_Project` | `RECORD` | Campo real de BigQuery (RECORD) |
| `x_ServiceId` | `STRING` | Campo real de BigQuery (STRING) |
| `x_SystemLabels` | `RECORD` | Campo real de BigQuery (RECORD) |
| `x_Labels` | `RECORD` | Campo real de BigQuery (RECORD) |
| `x_ProjectLabels` | `RECORD` | Campo real de BigQuery (RECORD) |
| `x_Tags` | `RECORD` | Campo real de BigQuery (RECORD) |
| `EffectiveCost` | `NUMERIC` | Campo real de BigQuery (NUMERIC) |
| `PricingCurrency` | `STRING` | Campo real de BigQuery (STRING) |
| `PricingCurrencyContractedUnitPrice` | `NUMERIC` | Campo real de BigQuery (NUMERIC) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `PricingCurrencyEffectiveCost` | `NUMERIC` | Campo real de BigQuery (NUMERIC) |
| `PricingCurrencyListUnitPrice` | `NUMERIC` | Campo real de BigQuery (NUMERIC) *(DLP sensitivity: `TAX_ID_RFC_SSN`)* |
| `BillingAccountType` | `STRING` | Campo real de BigQuery (STRING) |
| `x_SubscriptionInstanceId` | `STRING` | Campo real de BigQuery (STRING) |
| `x_PriceEffectivePriceDefault` | `NUMERIC` | Campo real de BigQuery (NUMERIC) |
| `x_PriceListPriceConsumptionModel` | `NUMERIC` | Campo real de BigQuery (NUMERIC) |
| `x_CostAtEffectivePriceDefault` | `NUMERIC` | Campo real de BigQuery (NUMERIC) |
| `x_CostAtListConsumptionModel` | `NUMERIC` | Campo real de BigQuery (NUMERIC) |
| `x_ConsumptionModelId` | `STRING` | Campo real de BigQuery (STRING) |
| `x_ConsumptionModelDescription` | `STRING` | Campo real de BigQuery (STRING) |
