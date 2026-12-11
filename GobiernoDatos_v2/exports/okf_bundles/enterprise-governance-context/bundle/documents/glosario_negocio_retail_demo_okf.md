---
type: Glossary Source (OKF)
title: Glosario Negocio Retail Demo OKF
description: Grounded source document extracted from Glosario_Negocio_Retail_Demo_OKF.pdf
  (2 page(s), PII masked).
tags:
- concept
- general
- pdf
status: draft
sources:
- id: src-glosario_negocio_retail_demo
  resource: upload://Glosario_Negocio_Retail_Demo_OKF.pdf
  title: Glosario_Negocio_Retail_Demo_OKF.pdf
extra:
  resource:
    parent: documents
---
# Glosario Negocio Retail Demo OKF

## Provenance & Governance
- **Source:** `upload://Glosario_Negocio_Retail_Demo_OKF.pdf`[^src-glosario_negocio_retail_demo]
- **Format / Extractor:** `.pdf` via `skill:pdf-to-markdown (pdftotext)` (`2` page(s))
- **DLP Inspection:** `regex-local` — `0` sensitive hit(s) redacted as `[MASKED-DLP]`
- **Governing Tables Referenced:** [`clientes`](/assets/mysql/bdcomercial2/clientes.md), [`customer`](/assets/bigquery/gobiernodatos/governed_data_sdp_scan/customer.md), [`customer_training_data`](/assets/bigquery/gobiernodatos/governed_data_curated/customer_training_data.md), [`customer_view`](/assets/bigquery/gobiernodatos/analytics_hub_publisher/customer_view.md), [`customers`](/assets/bigquery/gobiernodatos/datosretail/customers.md), [`order_detail`](/assets/bigquery/gobiernodatos/governed_data_enriched/order_detail.md), [`order_header`](/assets/bigquery/gobiernodatos/governed_data_enriched/order_header.md), [`order_items`](/assets/bigquery/gobiernodatos/datosretail/order_items.md), [`orders`](/assets/bigquery/gobiernodatos/datosretail/orders.md), [`products`](/assets/bigquery/gobiernodatos/datosretail/products.md), [`stores`](/assets/bigquery/gobiernodatos/datosretail/stores.md), [`ventas`](/assets/mysql/bdcomercial2/ventas.md)

## Extracted Sections (Verbatim)
- Glosario Negocio Retail Demo OKF
- 1. Cliente Activo
- 2. Pedido Completado
- 3. Ingreso Neto de Ventas
- 4. Ticket Promedio
- 5. Margen Bruto por Producto
- 6. Valor Anual de Contrato
- 7. Tasa de Recurrencia de Clientes

## Detected Metric / Formula Lines (Verbatim)
- `Fórmula: COUNT(DISTINCT customer_id) con status = 'COMPLETED' en los últimos 90 días`
- `Fórmula: COUNT(DISTINCT order_id) WHERE order_status = 'COMPLETED' y is_cancelled = false`
- `Fórmula: SUM((unit_price * quantity) - discount_amount - refund_amount) sin impuestos ni envío`
- `Fórmula: SAFE_DIVIDE(Ingreso Neto de Ventas, COUNT(DISTINCT order_id))`
- `Fórmula: SAFE_DIVIDE(Ingreso Neto - Costo Directo COGS, Ingreso Neto) * 100`
- `Fórmula: SUM(recurring_contract_value / contract_years) excluyendo implementation_fee`
- `Fórmula: SAFE_DIVIDE(Clientes con`

## Grounded Content Excerpt (Verbatim, PII-Safe)

# Glosario Negocio Retail Demo OKF

Cymbal Retail · Gobierno de Datos & Knowledge Studio

Glosario Oficial de Negocio Retail
Definiciones oficiales de negocio conectadas a BigQuery (datosretail, governed_data_curated y
analytics_hub_publisher). Listo para convertir a fichas Open Knowledge Format (OKF v0.2) en Knowledge
Catalog. Versión 1.0 · Contactos sintéticos para prueba de Cloud DLP.

Tip de prueba: Arrastra este PDF en Knowledge Studio -> pestaña '1. PDF -> OKF (Gráfico)'. Extraerá exactamente 8
conceptos con sinónimos, dominio, fórmula y responsable. Activa Cloud DLP para ver el enmascaramiento de PII.

## 1. Cliente Activo

Persona natural o jurídica registrada en datosretail.customers (o en la vista gobernada
analytics_hub_publisher.customer_view) que ha completado al menos una orden facturada y no cancelada
durante los últimos 90 días calendario. Los clientes suspendidos, cuentas de prueba interna o con devolución
total quedan excluidos del conteo oficial.

Sinónimos: Active Customer, Comprador Vigente, Cuenta Activa
Dominio: clientes
Fórmula: COUNT(DISTINCT customer_id) con status = 'COMPLETED' en los últimos 90 días
Responsable: [MASKED-DLP] - Data Steward de Clientes ([MASKED-DLP])

## 2. Pedido Completado

Transacción comercial registrada en datosretail.orders y consolidada en governed_data_curated.order_header
cuyo pago fue confirmado, el inventario fue descontado y la entrega fue marcada como recibida sin anulación
abierta. Solo los pedidos completados alimentan los reportes ejecutivos de ingresos.

Sinónimos: Orden Cerrada, Completed Order, Venta Efectiva
Dominio: ventas
Fórmula: COUNT(DISTINCT order_id) WHERE order_status = 'COMPLETED' y is_cancelled = false
Responsable: [MASKED-DLP] - Líder de Operaciones Comerciales

## 3. Ingreso Neto de Ventas

Monto total monetario reconocido por la compañía a partir de pedidos completados en datosretail.order_items
(y governed_data_curated.order_detail), después de restar descuentos promocionales, cupones, notas de
crédito, devoluciones e impuestos indirectos (IVA/IGV). Nunca debe sumarse el campo bruto sin excluir cargos
de envío ni órdenes canceladas.

Sinónimos: Net Revenue, Venta Neta, Facturación Neta
Dominio: finanzas
Fórmula: SUM((unit_price * quantity) - discount_amount - refund_amount) sin impuestos ni envío
Responsable: [MASKED-DLP] - Controller de Finanzas ([MASKED-DLP])

## 4. Ticket Promedio

Valor promedio en dinero que gasta un cliente por cada pedido completado en un canal o tienda específica
(datosretail.stores). Permite comparar el desempeño entre tiendas físicas y canal digital, así como evaluar
campañas de venta cruzada y combos promocionales.

Sinónimos: AOV, Average Order Value, Compra Media
Dominio: ventas
Fórmula: SAFE_DIVIDE(Ingreso Neto de Ventas, COUNT(DISTINCT order_id))
Responsable: [MASKED-DLP] - Líder de Operaciones Comerciales

Ejemplo sintético de demostración · Paleta Google Cloud · Página 1/2


---


Glosario Oficial de Negocio Retail · Documento fuente para Knowledge Catalog (OKF v0.2)

## 5. Margen Bruto por Producto

Porcentaje de ganancia directa obtenido al vender un SKU catalogado en datosretail.products después de
descontar el costo directo de a

[^src-glosario_negocio_retail_demo]: Glosario_Negocio_Retail_Demo_OKF.pdf (upload://Glosario_Negocio_Retail_Demo_OKF.pdf)
