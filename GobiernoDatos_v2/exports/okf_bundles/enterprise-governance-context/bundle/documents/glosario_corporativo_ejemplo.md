---
type: Glossary Source (OKF)
title: glosario corporativo ejemplo
description: Grounded source document extracted from glosario_corporativo_ejemplo.md
  (1 page(s), PII masked).
tags:
- concept
- finanzas
- md
status: draft
sources:
- id: src-glosario_corporativo_ejemplo
  resource: inline://glosario_corporativo_ejemplo.md
  title: glosario_corporativo_ejemplo.md
extra:
  resource:
    parent: documents
---
# glosario corporativo ejemplo

## Provenance & Governance
- **Source:** `inline://glosario_corporativo_ejemplo.md`[^src-glosario_corporativo_ejemplo]
- **Format / Extractor:** `.md` via `skill:pdf-to-markdown (md)` (`1` page(s))
- **DLP Inspection:** `regex-local` — `0` sensitive hit(s) redacted as `[MASKED-DLP]`
- **Governing Tables Referenced:** [`clientes`](/assets/mysql/bdcomercial2/clientes.md), [`ventas`](/assets/mysql/bdcomercial2/ventas.md)

## Extracted Sections (Verbatim)
- ACV (Annual Contract Value)
- Margen Bruto (Gross Margin)
- Cliente Activo
- Tasa de Churn Mensual

## Detected Metric / Formula Lines (Verbatim)
- `- **Formula:** SAFE_DIVIDE(total_contract_value, contract_months) * 12`
- `- **Formula:** SAFE_DIVIDE(net_revenue - cogs, net_revenue) * 100`
- `- **Formula:** SAFE_DIVIDE(churned_customers, active_start_customers) * 100`

## Grounded Content Excerpt (Verbatim, PII-Safe)

## ACV (Annual Contract Value)
Valor anualizado recurrente de un contrato comercial activo, excluyendo servicios profesionales de una sola vez.
- **Domain:** finanzas
- **Synonyms:** ARR Contrato, Valor Anual
- **Formula:** SAFE_DIVIDE(total_contract_value, contract_months) * 12

## Margen Bruto (Gross Margin)
Porcentaje de utilidad bruta sobre ingresos netos después de deducir el costo de bienes vendidos (COGS).
- **Domain:** finanzas
- **Formula:** SAFE_DIVIDE(net_revenue - cogs, net_revenue) * 100

## Cliente Activo
Cuenta registrada que presenta al menos una transacción facturada y sin devolución en los últimos 90 días calendario.
- **Domain:** clientes
- **Synonyms:** Active Account

## Tasa de Churn Mensual
Proporción de clientes activos al inicio del mes que cancelan o no renuevan su suscripción antes del cierre.
- **Domain:** ventas
- **Formula:** SAFE_DIVIDE(churned_customers, active_start_customers) * 100

[^src-glosario_corporativo_ejemplo]: glosario_corporativo_ejemplo.md (inline://glosario_corporativo_ejemplo.md)
