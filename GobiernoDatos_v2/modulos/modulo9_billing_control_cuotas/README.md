# 💳 Módulo 9: Facturación, Presupuestos y Control de Cuotas GCP (FinOps)

Este módulo implementa el perfil y tablero del **Administrador del Billing y Cuotas GCP** en el Agente de Gobierno de Datos Inteligente.

---

## 🎯 Capacidades Principales
1. **Auditoría de Facturación Multi-Servicio:**
   - Desglose detallado por servicios centrales de GCP: BigQuery, Cloud Storage, Compute Engine, Vertex AI (Gemini), Cloud DLP / Dataplex DQ y Cloud Run.
   - Comparación de gasto acumulado frente al presupuesto mensual ($USD).
   - Pronósticos de cierre de mes (Forecast) y tasa de consumo (Burn Rate).

2. **Control y Monitor de Cuotas y Límites GCP en Tiempo Real (`quota_service.py` + `quotas.js`):**
   - **Límites reales** desde **Cloud Quotas API v1** (`cloudquotas.googleapis.com/v1`) con fallback automático en vivo a **Service Usage API v1beta1** (`consumerQuotaMetrics`) si `cloudquotas.googleapis.com` aún no está habilitada.
   - **Telemetría real de consumo** desde **Cloud Monitoring API v3** (`serviceruntime.googleapis.com/quota/allocation/usage`, `rate/net_usage`, `exceeded`) y **Compute Engine API v1** (sin inventar ni estimar consumos: las cuotas sin serie publicada se muestran explícitamente como *«Sin telemetría»*).
   - Formateo UCUM limpio (`100 KB/min`, `300 MB/min`, `5 GB/min`, `Sin límite (∞)`), nombres legibles sin cortes a mitad de palabra, vista dual **Tarjetas / Tabla**, filtros por servicio/estado/tipo/ventana (`1h`/`24h`/`7d`)/proyecto y exportación CSV segura.
   - Solicitudes de ampliación reales vía `QuotaPreference` (cuando `cloudquotas.googleapis.com` y `roles/cloudquotas.admin` están activos) o bitácora FinOps auditada en Firestore con bloques **Terraform IaC** (`google_cloud_quotas_quota_preference`) y **`gcloud beta quotas`** listos para copiar (sin auto-aprobación simulada).

3. **Consola SQL de Facturación y Consultas Oficiales de Google Cloud:**
   - Conexión nativa a la tabla de exportación: `gobiernodatos.facturacion.gcp_billing_export_v1_01D79A_F04D6B_3B368E`.
   - Implementación de los ejemplos oficiales de Google Cloud ([bq-examples](https://docs.cloud.google.com/billing/docs/how-to/bq-examples#sum-costs-per-invoice)):
     - **Ejemplo 1:** Suma de todos los costos por factura deduciendo créditos (`UNNEST(credits)` y `CAST(cost AS NUMERIC)`).
     - **Ejemplo 2:** Detalle por tipo de costo (`cost_type`: regular, tax, adjustment, rounding_error).
     - **Ejemplo 3:** Costos brutos vs netos por proyecto con créditos desglosados.
     - **Ejemplo 4:** Top servicios con mayor facturación neta.
     - **Ejemplo 5:** Agrupación y clasificación por etiquetas de recursos (`UNNEST(labels)`).
     - **Ejemplo 6:** Tendencia diaria de consumo cronológico por servicio.
   - Editor interactivo SQL con validación previa (*Dry Run*), cálculo de bytes procesados y exportación a CSV.

4. **Recomendaciones FinOps de Ahorro:**
   - Detección de tablas BigQuery sin particionamiento.
   - Transición de políticas de ciclo de vida (Lifecycle Rules) en Cloud Storage a Nearline.
   - Detección y depuración de discos persistentes huérfanos.
   - Ajuste de auto-scaling a 0 en endpoints de Vertex AI.
   - Posibilidad de aplicar recomendaciones interactivamente con recálculo de forecast.

5. **Persistencia en Google Cloud Firestore:**
   - Colección `governance_profiles`: Documento `administrador_billing`.
   - Colección `governance_users`: Usuario `billing@empresa.com`.
   - Colección `governance_billing_real`: Resumen y desglose de proyectos y servicios en BigQuery.
   - Colección `governance_quotas`: Registro de cuotas rastreadas y límites.
   - Colección `governance_quotas_requests`: Bitácora de solicitudes de incremento de cuota.

