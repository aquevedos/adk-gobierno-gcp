/* ==========================================================================
   TECHWISE 15-MIN BILINGUAL DEFENSE ENGINE (ES / EN)
   Strict DOM API rendering (no innerHTML / eval / inline handlers).
   ========================================================================== */
(function () {
  "use strict";

  var ALLOWED_LANGS = { es: true, en: true };
  var TOTAL_PITCH_SECONDS = 15 * 60;

  var state = {
    lang: resolveInitialLang(),
    cuesVisible: true,
    activeArchId: "brain",
    activeSimId: "pii",
    activeModFilter: "all",
    timerSeconds: TOTAL_PITCH_SECONDS,
    timerRunning: false,
    timerInterval: null
  };

  function resolveInitialLang() {
    var params = new URLSearchParams(window.location.search);
    var requested = (params.get("lang") || "").toLowerCase().trim();
    if (ALLOWED_LANGS[requested]) {
      return requested;
    }
    var browserLang = (navigator.language || "es").toLowerCase();
    return browserLang.indexOf("en") === 0 ? "en" : "es";
  }

  function el(tag, className, textValue) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (textValue !== undefined && textValue !== null) {
      node.textContent = String(textValue);
    }
    return node;
  }

  function setText(id, value) {
    var target = document.getElementById(id);
    if (target) {
      target.textContent = String(value);
    }
  }

  /* ========================================================================
     BILINGUAL CONTENT DICTIONARY (ESPAÑOL / ENGLISH)
     ======================================================================== */
  var I18N = {
    es: {
      pageTitle: "Sustentación TechWise (15 min) | Agentic Data Governance Hub",
      brandKicker: "SUSTENTACIÓN TECHWISE • 15 MIN",
      brandTitle: "Agentic Data Governance Hub",
      cuesOn: "🎤 Guion: ON",
      cuesOff: "🎤 Guion: OFF",
      liveHubBtn: "🚀 Abrir Hub en Vivo",
      chapters: [
        { id: "sec-hook", label: "1. Problema (2m)", startMin: 0 },
        { id: "sec-arch", label: "2. Arquitectura (3m)", startMin: 2 },
        { id: "sec-modules", label: "3. 9 Módulos (4m)", startMin: 5 },
        { id: "sec-demo", label: "4. Demo & Roles (2.5m)", startMin: 9 },
        { id: "sec-security", label: "5. Seguridad (2m)", startMin: 11.5 },
        { id: "sec-impact", label: "6. FinOps & Q&A (1.5m)", startMin: 13.5 }
      ],
      cues: {
        ch1: "🎤 Di esto (0:00–2:00): 'Los catálogos pasivos murieron. Presentamos Gobierno Agéntico de Datos sobre Google Cloud que actúa en tiempo real sin mover un solo byte de PII.'",
        ch2: "🎤 Di esto (2:00–5:00): 'Nuestra arquitectura opera 100% en serverless sobre Cloud Run y razona en 6 pasos deterministas conectados a BigQuery, Dataplex, Cloud DLP y Knowledge Catalog.'",
        ch3: "🎤 Di esto (5:00–9:00): 'Cubrimos el ciclo completo en 9 módulos: desde descubrimiento multi-cloud y 7 dimensiones MDM de calidad hasta LookML semántico y FinOps en vivo.'",
        ch4: "🎤 Di esto (9:00–11:30): 'Adaptamos la experiencia a 5 perfiles persistidos en Firestore y ejecutamos en vivo descubrimiento MySQL, drill-down de ventas (-27%) y auto-remediación.'",
        ch5: "🎤 Di esto (11:30–13:30): 'Seguridad por diseño: Regla de Oro Metadata-Only, OAuth 2.0 + IAP, IAM de menor privilegio y despliegue automatizado en Cloud Run.'",
        ch6: "🎤 Di esto (13:30–15:00): 'Cerramos con control de presupuesto real vía BigQuery Conversational Analytics API y respondemos con evidencia de producción.'"
      },
      heroEyebrow: "GOOGLE CLOUD • GOBIERNO AGÉNTICO DE DATOS v3.6.0",
      heroTitle: "De Catálogos Pasivos a un Agente Autónomo de Gobierno Multi-Cloud",
      heroSubtitle:
        "Agentic Data Governance Hub orquesta descubrimiento, calidad en 7 dimensiones, clasificación PII/SDP, linaje end-to-end, capa semántica Looker y control FinOps en vivo — operando estrictamente sobre metadatos para eliminar costos de egress y fuga de datos sensibles.",
      heroCtaArch: "🏛️ Explorar Arquitectura Interactiva",
      heroCtaDemo: "⚡ Ir al Demo Funcional (/)",
      kpis: [
        { num: "9", label: "Módulos Autónomos Integrados", tone: "kpi-blue" },
        { num: "7", label: "Dimensiones de Calidad Dataplex", tone: "kpi-green" },
        { num: "5", label: "Perfiles Corporativos en Firestore", tone: "kpi-yellow" },
        { num: "0", label: "Filas PII Crudas Expuestas (Metadata-Only)", tone: "kpi-red" }
      ],
      compare: {
        problemTitle: "❌ El Problema en Empresas Híbridas",
        problemItems: [
          "Catálogos pasivos desactualizados que nadie mantiene manualmente.",
          "Silos entre GCP, AWS, Azure, MySQL/PostgreSQL On-Premises y SaaS.",
          "Datos PII expuestos sin Policy Tags ni enmascaramiento dinámico.",
          "Caídas silenciosas de calidad de negocio sin diagnóstico de causa raíz.",
          "Sobrecostos en BigQuery y cuotas agotadas sin visibilidad FinOps conversacional."
        ],
        solutionTitle: "✅ Nuestra Solución Agéntica en Google Cloud",
        solutionItems: [
          "Agente conversacional que actualiza metadatos, tags y LookML en lenguaje natural.",
          "Conectores híbridos Metadata-Only: cero replicación de datos ni egress costs.",
          "Cloud DLP / SDP automático convertido a BigQuery Policy Tags en 1 clic.",
          "Dataplex + Reglas de Negocio con Drill-Down inmediato hasta la transacción fallida.",
          "Agente FinOps conectado en vivo a BigQuery Billing Export y Cloud Quotas API."
        ]
      },
      archTitle: "Arquitectura de Referencia Desacoplada en Google Cloud",
      archDesc: "Haz clic en cualquier componente para sustentar las APIs de GCP, roles IAM y justificación técnica ante el jurado.",
      archLayers: [
        {
          layer: "1. Perfiles y Experiencia (Glassmorphism Pastel)",
          nodes: [
            {
              id: "personas",
              label: "👥 5 Roles de Gobierno",
              tone: "tone-purple",
              kicker: "CAPA DE USUARIOS Y RBAC",
              title: "5 Perfiles Especializados en Firestore Native",
              desc: "Cada perfil (Estratega CDO, Gestor Ágil, Guardián Data Steward, Arquitecto e Ingeniero, Administrador FinOps) recibe vistas, permisos RACI y prompts adaptados a su rol.",
              tags: ["OAuth 2.0", "Google IAP", "Firestore RBAC"],
              note: "Defensa TechWise: Un solo hub unifica a negocio, seguridad, ingeniería y FinOps sin fricción de múltiples consolas."
            },
            {
              id: "spa",
              label: "🖥️ Frontend SPA Pastel GCP",
              tone: "tone-blue",
              kicker: "INTERFAZ WEB REACTIVA",
              title: "SPA Modular Sin Fatiga Visual (Paleta Google Cloud Pastel)",
              desc: "Construida con HTML5, Vanilla JS modular y sistema de diseño pastel Google Cloud. Incluye chat en vivo, grafos SVG de linaje, gráficos Vega-Lite/Chart.js y selector en vivo de perfiles.",
              tags: ["Vanilla JS", "Vega-Lite", "Chart.js", "No-Cache Headers"],
              note: "Defensa TechWise: Cero sobrecarga de build pesado en el cliente; renderizado rápido y seguro listo para Cloud Run."
            }
          ]
        },
        {
          layer: "2. Cómputo Serverless & Cerebro Agéntico",
          nodes: [
            {
              id: "cloudrun",
              label: "☁️ Cloud Run + Functions 2nd Gen",
              tone: "tone-blue",
              kicker: "EJECUCIÓN SERVERLESS ESCALABLE",
              title: "Cloud Run (Docker) & Cloud Run Functions 2nd Gen",
              desc: "Despliegue unificado con auto-escalado de 0 a N instancias, Cloud Build CI/CD declarativo (cloudbuild.yaml) y adaptador WSGI/ASGI (main.py) para invocación serverless.",
              tags: ["run.googleapis.com", "cloudfunctions.googleapis.com", "cloudbuild.yaml"],
              note: "Defensa TechWise: Escalado a cero para controlar costos cuando no hay sesiones activas, y 2 vCPU / 2 GiB bajo demanda."
            },
            {
              id: "brain",
              label: "🤖 FastAPI + Core Agent Brain (6 Pasos)",
              tone: "tone-green",
              kicker: "ORQUESTACIÓN AGÉNTICA Y MCP",
              title: "Core Agent Brain & Policy-as-Code MCP Engine",
              desc: "Enrutador de intenciones que orquesta los 9 módulos mediante protocolo desacoplado MCP y responde siempre con una estructura auditada en 6 pasos (Resumen, Origen, DLP, Calidad, Linaje, Golden Query).",
              tags: ["FastAPI", "core_agent/agent_brain.py", "MCP Engine"],
              note: "Defensa TechWise: Elimina alucinaciones estructurales forzando respuestas verificables con tabla origen, score Dataplex y SQL seguro."
            }
          ]
        },
        {
          layer: "3. Estado & Motores Nativos de Gobierno GCP",
          nodes: [
            {
              id: "firestore",
              label: "🔥 Firestore Native (8 Colecciones)",
              tone: "tone-yellow",
              kicker: "PERSISTENCIA DOCUMENTAL",
              title: "Google Cloud Firestore en Modo Native",
              desc: "Almacena usuarios, perfiles, conectores, metadatos del catálogo, reglas de calidad, plantillas DLP, métricas de facturación y solicitudes de cuotas en tiempo real.",
              tags: ["firestore.googleapis.com", "roles/datastore.user", "8 colecciones"],
              note: "Defensa TechWise: Persistencia de baja latencia y sincronización bidireccional demostrada con provision_firestore.py."
            },
            {
              id: "gcp_engines",
              label: "🛡️ BigQuery • Dataplex • DLP • KC • Lineage",
              tone: "tone-red",
              kicker: "MOTORES NATIVOS DE GOOGLE CLOUD",
              title: "Stack Completo de Gobierno Nativo en GCP",
              desc: "Integración directa con BigQuery (Lakehouse & Billing Export), Dataplex (DataScan 7D), Knowledge Catalog (Context Graph & Tag Templates), Cloud DLP/SDP (Policy Tags) y Data Lineage API.",
              tags: ["bigquery.googleapis.com", "dataplex.googleapis.com", "dlp.googleapis.com", "datacatalog.googleapis.com", "datalineage.googleapis.com"],
              note: "Defensa TechWise: No reinventamos motores; orquestamos de forma autónoma las APIs empresariales nativas de Google Cloud."
            },
            {
              id: "bq_finops",
              label: "💳 BigQuery Conversational Analytics",
              tone: "tone-purple",
              kicker: "FINOPS CONVERSACIONAL EN VIVO",
              title: "Agente Nativo de Facturación & Cloud Quotas API",
              desc: "Conexión mediante geminidataanalytics_v1alpha a la tabla real de billing export (27 servicios monitoreados) con deduplicación streaming, timeline diario y monitor de cuotas en 3 niveles.",
              tags: ["geminidataanalytics_v1alpha", "gcp_billing_export_v1_*", "Cloud Quotas API"],
              note: "Defensa TechWise: El CFO/FinOps Admin pregunta en español o inglés por consumo por servicio/proyecto y recibe gráficos Vega-Lite al instante."
            }
          ]
        },
        {
          layer: "4. Conectividad Híbrida y Multi-Cloud (Metadata-Only)",
          nodes: [
            {
              id: "multicloud",
              label: "🔌 Cloud SQL • MySQL • AWS • Azure • SaaS • CSV",
              tone: "tone-green",
              kicker: "CONECTORES MULTI-CLOUD E HÍBRIDOS",
              title: "Fábrica de Conectores Sin Movimiento Masivo de Datos",
              desc: "Inspecciona esquemas, perfila nulos y clasifica PII en Cloud SQL PostgreSQL, MySQL remoto, AWS Redshift/Glue/S3, Azure Purview/Synapse, SAP/Salesforce y carga selectiva por lista o CSV.",
              tags: ["connector_factory.py", "TCP/JDBC Pushdown", "0 Egress Cost"],
              note: "Defensa TechWise: Cumple la Regla de Oro — solo viajan metadatos y métricas estadísticas hacia Knowledge Catalog."
            }
          ]
        }
      ],
      simTitle: "Simulador Interactivo: Razonamiento del Agente en 6 Pasos",
      simSub: "Selecciona un escenario real del proyecto para mostrar al jurado cómo el agente garantiza respuestas estructuradas, auditables y sin fuga de PII.",
      simScenarios: [
        {
          id: "pii",
          label: "🔒 Auditar PII y Policy Tags",
          steps: [
            { title: "1. 📌 Resumen Ejecutivo", body: "Inspección Cloud DLP completada sobre tabla de clientes. 3 columnas PII detectadas y protegidas con Dynamic Data Masking.", code: "status: PROTECTED • template: tmpl_pii_latam_standard" },
            { title: "2. 📍 Ubicación y Origen", body: "[GCP / BigQuery] gobiernodatos.governed_data_curated.customer (región us-central1).", code: "project: gobiernodatos | dataset: governed_data_curated" },
            { title: "3. 🔒 Sensibilidad (DLP)", body: "EMAIL_ADDRESS (HIGH), PHONE_NUMBER (HIGH), NATIONAL_ID (CRITICAL). Policy Tags aplicados sin exponer valores reales.", code: "masking: SHA256 / DEFAULT_MASKING_VALUE" },
            { title: "4. 🩺 Salud Dataplex", body: "Score global 96.4% (Completitud 98.1%, Unicidad 99.5%, Validez 94.0%, Frescura < 2h).", code: "dataplex_scan: SUCCEEDED" },
            { title: "5. 🔗 Linaje Rápido", body: "On-Prem PostgreSQL -> Bronze Raw -> Curated Customer -> Looker Revenue Model.", code: "lineage_hops: 4 | impact_assets: 3" },
            { title: "6. 💡 Golden Query Segura", body: "Consulta pre-aprobada con enmascaramiento activo para consumo analítico.", code: "SELECT customer_id, SAFE.SHA256(email) AS email_hash, segment FROM governed_data_curated.customer;" }
          ]
        },
        {
          id: "quality",
          label: "🩺 Calidad 7D & Drill-Down (-27%)",
          steps: [
            { title: "1. 📌 Resumen Ejecutivo", body: "Alerta crítica en Regla de Negocio: caída anormal de -27% en volumen de ventas vs. baseline histórico (umbral configurado: 15%).", code: "rule: abnormal_sales_drop | delta: -27.0%" },
            { title: "2. 📍 Ubicación y Origen", body: "[MySQL Online / Multi-Cloud] bdcomercial2.pedidos_ecommerce indexado en Knowledge Catalog.", code: "source: external_mysql | sync: Metadata-Only" },
            { title: "3. 🔒 Sensibilidad (DLP)", body: "Columna email_cliente clasificada como PII y enmascarada antes del drill-down operativo.", code: "pii_exposure: 0 rows leaked" },
            { title: "4. 🩺 Salud Dataplex (7D)", body: "Oportunidad/Frescura afectada en MX y CO. Causa raíz identificada: Timeout en webhook de pasarela de pago.", code: "root_cause: Payment Gateway Webhook Timeout" },
            { title: "5. 🔗 Linaje Rápido", body: "MySQL pedidos_ecommerce -> Staging -> Datamart Ventas -> Dashboard CDO.", code: "downstream_impact: 2 executive dashboards" },
            { title: "6. 💡 Siguiente Paso / Steward", body: "Escalamiento automático a Lucía Morales (steward@empresa.com) y reintento controlado del webhook.", code: "owner: Lucía Morales | action: AUTO_REMEDIATE_READY" }
          ]
        },
        {
          id: "lookml",
          label: "📊 Capa Semántica LookML",
          steps: [
            { title: "1. 📌 Resumen Ejecutivo", body: "Vista y métricas oficiales LookML generadas automáticamente para el dominio financiero de clientes.", code: "artifact: resumen_financiero_clientes.view.lkml" },
            { title: "2. 📍 Ubicación y Origen", body: "[GCP / BigQuery] gobiernodatos.lab02_gold_governed.resumen_financiero_clientes.", code: "layer: Gold Governed" },
            { title: "3. 🔒 Sensibilidad (DLP)", body: "Dimensiones PII excluidas de explores públicos; solo medidas agregadas certificadas.", code: "measures: gross_revenue, net_margin_pct, churn_rate" },
            { title: "4. 🩺 Salud Dataplex", body: "Dataset certificado Gold (98.7% calidad) apto para BI corporativo e IA/RAG.", code: "ai_rag_certified: true" },
            { title: "5. 🔗 Linaje Rápido", body: "ecommerce.events -> BigQuery Gold -> Looker Studio / Semantic Layer.", code: "certified_by: Elena Rostova (CDO)" },
            { title: "6. 💡 Código LookML Generado", body: "Definición gobernada lista para versionar en Git.", code: "measure: gross_revenue { type: sum; sql: ${TABLE}.sale_price;; value_format_name: usd }" }
          ]
        },
        {
          id: "finops",
          label: "💳 FinOps & Billing Live",
          steps: [
            { title: "1. 📌 Resumen Ejecutivo", body: "Análisis en vivo del ciclo 2026-08 sobre 27 servicios GCP: gasto acumulado $1,073.03 USD (71.5% del presupuesto de $1,500 USD).", code: "forecast_eom: $1,279.38 USD | status: HEALTHY" },
            { title: "2. 📍 Ubicación y Origen", body: "[GCP / BigQuery Billing Export] gobiernodatos.facturacion.gcp_billing_export_v1_01D79A_F04D6B_3B368E.", code: "api: geminidataanalytics_v1alpha" },
            { title: "3. 🔒 Sensibilidad (DLP)", body: "Acceso restringido al rol FinOps Lead (billing@empresa.com) bajo autenticación IAP/OAuth.", code: "rbac: administrador_billing" },
            { title: "4. 🩺 Salud de Cuotas", body: "Monitor en 3 niveles (<70% Normal, 70-85% Advertencia, >85% Crítico) conectado a Cloud Quotas API.", code: "quota_alerts: proactive_monitoring" },
            { title: "5. 🔗 Linaje de Costos", body: "Proyectos gobernados: gobiernodatos (69.3%) y agente-newyork (30.7%).", code: "top_services: BigQuery, Storage, Compute, Vertex AI" },
            { title: "6. 💡 Recomendación FinOps", body: "Ahorro potencial detectado de $512.50 USD aplicando particionamiento y lifecycle policies.", code: "potential_savings: $512.50 USD/mo" }
          ]
        }
      ],
      modTitle: "Los 9 Módulos de Gobierno & 7 Dimensiones de Calidad",
      modDesc: "Arquitectura modular desacoplada en Python/FastAPI donde cada capacidad tiene su propio servicio, API REST y persistencia.",
      modFilters: [
        { id: "all", label: "Todos (9)" },
        { id: "catalog", label: "Descubrimiento y Semántica" },
        { id: "security", label: "Privacidad y Cumplimiento" },
        { id: "quality", label: "Calidad y Linaje" },
        { id: "finops", label: "FinOps y Policy-as-Code" }
      ],
      modules: [
        { code: "M1", cat: "catalog", tone: "tone-blue", api: "Knowledge Catalog", name: "Catálogo Activo y Context Graph", desc: "Búsqueda semántica multi-cloud, actualización de descripciones en lenguaje natural y Golden Queries auditadas.", proof: "✓ Endpoint /api/catalog/search & update_description" },
        { code: "M2", cat: "security", tone: "tone-red", api: "Cloud DLP / SDP", name: "Clasificación PII y Policy Tags", desc: "Escaneo automático de emails, DNI, tarjetas y teléfonos; conversión dinámica a BigQuery Policy Tags y enmascaramiento.", proof: "✓ Plantilla tmpl_pii_latam_standard" },
        { code: "M3", cat: "quality", tone: "tone-green", api: "Dataplex DQ", name: "Calidad 7D y Reglas de Negocio", desc: "Evalúa 7 dimensiones MDM más reglas de negocio con umbrales dinámicos y drill-down de causa raíz.", proof: "✓ Detecta variación -27% en ventas y causa raíz" },
        { code: "M4", cat: "quality", tone: "tone-blue", api: "Data Lineage API", name: "Linaje End-to-End e Impacto", desc: "Trazabilidad completa desde origen transaccional hasta Datamarts y reportes Looker mediante grafos SVG interactivos.", proof: "✓ Endpoint /api/lineage/graph/{asset_id}" },
        { code: "M5", cat: "security", tone: "tone-red", api: "Privacy Guard", name: "Cumplimiento Metadata-Only", desc: "Regla de Oro: bloquea extracción de datos reales sensibles; expone solo metadatos, riesgo DLP y estado de masking.", proof: "✓ Cero fuga de PII en respuestas del agente" },
        { code: "M6", cat: "catalog", tone: "tone-purple", api: "AI Readiness", name: "Data Stewards & Certificación RAG", desc: "Asignación de Data Owners, glosario oficial, matriz RACI y certificación de datasets seguros para LLMs/RAG.", proof: "✓ Validación de aptitud para IA Generativa" },
        { code: "M7", cat: "finops", tone: "tone-yellow", api: "MCP Server", name: "Policy-as-Code & Auto-Remediación", desc: "Políticas declarativas JSON/YAML, generador YAML con IA, Compliance Scorecard (0-100%) y remediación en 1 clic.", proof: "✓ Auto-remediación asistida en vivo" },
        { code: "M8", cat: "catalog", tone: "tone-purple", api: "Looker / LookML", name: "Gobernanza Semántica Looker", desc: "Catálogo de métricas oficiales (Gross Revenue, Net Margin, Churn) y generación automática de modelos .lkml.", proof: "✓ Trazabilidad métrica -> tabla BigQuery -> Steward" },
        { code: "M9", cat: "finops", tone: "tone-green", api: "BQ Billing + Quotas", name: "Facturación Real GCP & FinOps", desc: "Chat en vivo sobre tabla real de billing export (27 servicios), deduplicación streaming, gráficos y alertas de cuotas.", proof: "✓ SDK geminidataanalytics_v1alpha + Cloud Quotas" }
      ],
      qualTitle: "Las 7 Dimensiones Empresariales de Calidad (Dataplex + MDM)",
      qualSub: "Cada dataset conectado (GCP, AWS, Azure, MySQL, PostgreSQL) se audita continuamente bajo estas 7 dimensiones:",
      dimensions: [
        { title: "1. Completitud", ex: "Ausencia de nulos en campos clave (ej. proveedor sin cuenta o correo)." },
        { title: "2. Unicidad", ex: "Cero registros duplicados (ej. NIT/DNI duplicado en el mismo mandante)." },
        { title: "3. Validez", ex: "Cumplimiento de formato/dominio (ej. email válido o DPI de 13 dígitos)." },
        { title: "4. Consistencia", ex: "Coherencia entre sistemas (ej. centros de costo SAP vs EBX)." },
        { title: "5. Exactitud", ex: "El dato refleja la realidad operativa (ej. nombres y montos válidos)." },
        { title: "6. Integridad", ex: "Integridad referencial entre tablas padre/hijo y dominios." },
        { title: "7. Oportunidad / Frescura", ex: "Disponibilidad dentro del SLA definido (ej. detección de caídas -27%)." }
      ],
      demoTitle: "5 Perfiles Corporativos & Coreografía de Demo en Vivo (2.5 min)",
      demoDesc: "En los minutos 09:00–11:30 demostramos cómo un mismo dato se gobierna desde 5 roles distintos persistidos en Firestore Native.",
      personas: [
        { avatar: "👔", tone: "tone-purple", name: "El Estratega (CDO)", role: "Elena Rostova • cdo@empresa.com", mission: "ROI, monetización segura, scorecard de cumplimiento y capa semántica Looker.", raci: "Accountable: Estrategia & Presupuesto" },
        { avatar: "📋", tone: "tone-red", name: "El Gestor Ágil", role: "Mateo Valdivia • governance@empresa.com", mission: "Madurez DMM, comités de gobierno, matriz RACI y Policy-as-Code (MCP).", raci: "Accountable: Matriz RACI & Políticas" },
        { avatar: "🛡️", tone: "tone-green", name: "El Guardián (Steward)", role: "Lucía Morales • steward@empresa.com", mission: "Calidad Dataplex 7D, escaneos Cloud DLP/PII, Policy Tags y certificación RAG.", raci: "Responsible: Calidad & Masking PII" },
        { avatar: "⚙️", tone: "tone-blue", name: "El Arquitecto", role: "Javier Mendoza • architect@empresa.com", mission: "Conectores multi-cloud, linaje end-to-end, LookML y Golden Queries SQL.", raci: "Accountable: Conectores & Linaje" },
        { avatar: "💳", tone: "tone-yellow", name: "Admin FinOps", role: "Carlos Benítez • billing@empresa.com", mission: "Agente nativo de BigQuery Billing, cuotas Cloud Quotas y ahorro FinOps.", raci: "Accountable: Presupuesto & Cuotas" }
      ],
      playbookTitle: "Ruta Exacta de Clics para la Demo en Vivo",
      playbookLaunch: "⚡ Lanzar Demo en /",
      playbookSteps: [
        { num: "PASO 1 • 30s", name: "Conector MySQL + Filtro CSV", detail: "Como Arquitecto, carga preset MySQL, prueba conexión TCP en vivo y filtra tablas por lista o CSV." },
        { num: "PASO 2 • 30s", name: "Discovery & Masking", detail: "Ejecuta descubrimiento automatizado: calcula filas/nulos, enmascara PII e indexa en Knowledge Catalog." },
        { num: "PASO 3 • 40s", name: "Drill-Down -27% Ventas", detail: "Como Guardián, evalúa reglas de negocio y haz drill-down hasta detectar el timeout del webhook en MX/CO." },
        { num: "PASO 4 • 25s", name: "LookML & Policy-as-Code", detail: "Muestra métricas certificadas LookML y ejecuta ⚡ Auto-Remediar en 1 clic sobre una violación." },
        { num: "PASO 5 • 25s", name: "FinOps BigQuery Live", detail: "Cambia al perfil Admin FinOps y consulta el gasto real por servicio con gráfico generado en vivo." }
      ],
      secTitle: "Seguridad por Diseño, IAM de Menor Privilegio y Producción",
      secDesc: "Cumplimiento empresarial real listo para auditoría corporativa y despliegue automatizado en Google Cloud.",
      securityCards: [
        { title: "🔒 Metadata-Only Golden Rule", body: "El agente nunca extrae ni expone filas con PII cruda. Solo viajan metadatos, perfiles estadísticos y niveles DLP." },
        { title: "🪪 OAuth 2.0 + Google IAP", body: "Autenticación corporativa Google Workspace y validación de identidad perimetral mediante cabecera X-Goog-Authenticated-User-Email." },
        { title: "🗝️ IAM de Menor Privilegio", body: "Service Account dedicada con roles acotados: datastore.user, datacatalog.admin, dataplex.admin, dlp.admin y run.invoker." },
        { title: "🛡️ Hardening Web & Headers", body: "Validación estricta, queries parametrizadas, X-Content-Type-Options: nosniff, X-Frame-Options y CORS restringido." }
      ],
      deployText: "Despliegue reproducible en 1 comando (Cloud Run + Cloud Build + Cloud Run Functions 2nd Gen):",
      deployCmd: "./auto_deploy_cloud_run.sh gobierno-datos-agent TU_PROYECTO us-central1",
      impTitle: "Por Qué Ganamos TechWise: Diferenciadores & Defensa ante Jurado",
      impDesc: "Resumen ejecutivo final (13:30–15:00) y respuestas preparadas de 30 segundos para preguntas difíciles del jurado.",
      winningCards: [
        { tone: "tone-blue", title: "1. Ejecución Real en GCP", body: "No es un mockup: integra BigQuery, Dataplex DataScans, Cloud DLP, Knowledge Catalog, Firestore Native y Cloud Run." },
        { tone: "tone-green", title: "2. Economía Multi-Cloud", body: "Gobernanza Metadata-Only sobre AWS, Azure, MySQL y PostgreSQL evitando costos de egress y duplicación de datos." },
        { tone: "tone-yellow", title: "3. IA / RAG Confiable", body: "Certifica datasets antes de alimentar modelos LLM mediante calidad 7D, Policy Tags y Data Stewards asignados." },
        { tone: "tone-purple", title: "4. FinOps Integrado al Gobierno", body: "Une gobierno de datos con control real de costos vía BigQuery Conversational Analytics y Cloud Quotas API." }
      ],
      qaTitle: "Banco de Preguntas Difíciles del Jurado (Haz clic para ver la respuesta)",
      qaSub: "Preparado para defender arquitectura, seguridad, costos y escalabilidad en la ronda de Q&A.",
      qaItems: [
        {
          q: "¿Cómo evitan que el agente IA alucine o filtre datos PII de los clientes?",
          a: "Aplicamos dos barreras deterministas: primero, Privacy Guard (Módulo 5) prohíbe consultas de datos crudos y opera solo sobre metadatos; segundo, el Core Agent Brain fuerza una estructura auditable de 6 pasos respaldada por APIs reales de Cloud DLP, Dataplex y Policy Tags con Dynamic Data Masking."
        },
        {
          q: "¿Qué pasa con los costos de egress al gobernar AWS, Azure o bases On-Premises?",
          a: "Los conectores multi-cloud (connector_factory.py) ejecutan pushdown de inspección de esquemas y profiling estadístico en origen. Solo se indexan metadatos ligeros en Knowledge Catalog y Firestore, manteniendo el costo de transferencia de datos prácticamente en cero."
        },
        {
          q: "¿Qué tan productivo es hoy? ¿Tiene persistencia y despliegue real?",
          a: "Sí. Cuenta con backend FastAPI modular (9 módulos), Dockerfile y pipeline cloudbuild.yaml, script todo-en-uno para Cloud Run, soporte Cloud Run Functions 2nd Gen, 8 colecciones reales en Firestore Native y tablas reales sincronizadas en BigQuery y Dataplex."
        },
        {
          q: "¿Cómo justifican el ROI ante un CDO o CFO en una empresa mediana o grande?",
          a: "En tres frentes medibles: (1) reduce horas manuales de Data Stewardship automatizando documentación, Policy Tags y LookML en segundos; (2) previene multas GDPR/CCPA mediante DLP automático; y (3) el Módulo 9 detecta desperdicios FinOps (ej. $512.50 USD/mes en el ciclo analizado) y previene interrupciones por cuotas."
        },
        {
          q: "¿Por qué usar 5 perfiles en lugar de un único chat genérico?",
          a: "Porque un CDO necesita ROI y Looker, un FinOps Admin necesita billing y cuotas, y un Data Steward necesita reglas Dataplex y DLP. Segmentar la interfaz y la matriz RACI en Firestore acelera la adopción organizacional y refuerza el principio de menor privilegio."
        },
        {
          q: "¿Cómo escala si la empresa crece de 50 tablas a 50,000 activos?",
          a: "El plano de cómputo corre en Cloud Run con auto-escalado horizontal, los escaneos pesados delegan ejecución asíncrona a Dataplex DataScan y Cloud DLP de Google Cloud, y el filtrado por lista/CSV permite gobernar por prioridad de dominio sin saturar el catálogo."
        }
      ],
      footerCopy: "Agentic Data Governance Hub v3.6.0 • Paleta Google Cloud Pastel • Sustentación TechWise (15 min)",
      footerHubLink: "Ir al Dashboard Funcional →"
    },
    en: {
      pageTitle: "TechWise Defense (15 min) | Agentic Data Governance Hub",
      brandKicker: "TECHWISE DEFENSE • 15 MIN",
      brandTitle: "Agentic Data Governance Hub",
      cuesOn: "🎤 Script: ON",
      cuesOff: "🎤 Script: OFF",
      liveHubBtn: "🚀 Open Live Hub",
      chapters: [
        { id: "sec-hook", label: "1. Problem (2m)", startMin: 0 },
        { id: "sec-arch", label: "2. Architecture (3m)", startMin: 2 },
        { id: "sec-modules", label: "3. 9 Modules (4m)", startMin: 5 },
        { id: "sec-demo", label: "4. Demo & Roles (2.5m)", startMin: 9 },
        { id: "sec-security", label: "5. Security (2m)", startMin: 11.5 },
        { id: "sec-impact", label: "6. FinOps & Q&A (1.5m)", startMin: 13.5 }
      ],
      cues: {
        ch1: "🎤 Say this (0:00–2:00): 'Passive data catalogs are dead. We built an Agentic Data Governance Hub on Google Cloud that acts autonomously in real time without moving a single byte of PII.'",
        ch2: "🎤 Say this (2:00–5:00): 'Our decoupled serverless architecture runs on Cloud Run and reasons in 6 deterministic steps backed by BigQuery, Dataplex, Cloud DLP, and Knowledge Catalog.'",
        ch3: "🎤 Say this (5:00–9:00): 'We cover the full lifecycle across 9 modules: from multi-cloud discovery and 7 MDM quality dimensions to LookML semantic governance and live FinOps.'",
        ch4: "🎤 Say this (9:00–11:30): 'We tailor the workspace to 5 Firestore-persisted personas and run live external MySQL discovery, a -27% sales drop root-cause drill-down, and 1-click auto-remediation.'",
        ch5: "🎤 Say this (11:30–13:30): 'Security by design: Metadata-Only Golden Rule, OAuth 2.0 + Google IAP, Least-Privilege IAM, and automated Cloud Run / Cloud Build deployment.'",
        ch6: "🎤 Say this (13:30–15:00): 'We close with real-time BigQuery Conversational Analytics FinOps governance and battle-tested answers backed by production GCP execution.'"
      },
      heroEyebrow: "GOOGLE CLOUD • AGENTIC DATA GOVERNANCE v3.6.0",
      heroTitle: "From Passive Catalogs to an Autonomous Multi-Cloud Governance Agent",
      heroSubtitle:
        "Agentic Data Governance Hub orchestrates discovery, 7-dimension data quality, PII/SDP classification, end-to-end lineage, Looker semantic governance, and live FinOps control — operating strictly on metadata to eliminate egress costs and sensitive data exposure.",
      heroCtaArch: "🏛️ Explore Interactive Architecture",
      heroCtaDemo: "⚡ Launch Live Hub (/)",
      kpis: [
        { num: "9", label: "Integrated Autonomous Modules", tone: "kpi-blue" },
        { num: "7", label: "Dataplex MDM Quality Dimensions", tone: "kpi-green" },
        { num: "5", label: "Firestore Governance Personas", tone: "kpi-yellow" },
        { num: "0", label: "Raw PII Rows Exposed (Metadata-Only)", tone: "kpi-red" }
      ],
      compare: {
        problemTitle: "❌ The Enterprise Multi-Cloud Problem",
        problemItems: [
          "Passive data catalogs that turn stale because nobody updates metadata manually.",
          "Fragmented silos across GCP, AWS, Azure, On-Prem MySQL/PostgreSQL, and SaaS.",
          "Exposed PII/PHI columns lacking BigQuery Policy Tags or dynamic masking.",
          "Silent business quality drops with no automated root-cause drill-down.",
          "BigQuery cost spikes and quota exhaustion with zero conversational FinOps visibility."
        ],
        solutionTitle: "✅ Our Agentic Solution on Google Cloud",
        solutionItems: [
          "Conversational agent updating descriptions, tags, and LookML in natural language.",
          "Metadata-Only hybrid connectors: zero data replication and zero egress fees.",
          "Automated Cloud DLP / SDP scans converted into BigQuery Policy Tags in 1 click.",
          "Dataplex + Business Rules with instant drill-down to the exact failing transaction.",
          "Live FinOps Agent connected to BigQuery Billing Export & Cloud Quotas API."
        ]
      },
      archTitle: "Decoupled Reference Architecture on Google Cloud",
      archDesc: "Click any component below to inspect exact GCP APIs, least-privilege IAM roles, and TechWise technical talking points.",
      archLayers: [
        {
          layer: "1. Personas & Experience Layer (Pastel Glassmorphism)",
          nodes: [
            {
              id: "personas",
              label: "👥 5 Governance Personas",
              tone: "tone-purple",
              kicker: "USER & RBAC LAYER",
              title: "5 Specialized Roles Persisted in Firestore Native",
              desc: "Each role (CDO Strategist, Agile Governance Manager, Data Steward Guardian, Lead Architect, Billing & FinOps Admin) receives tailored tabs, RACI ownership, and domain prompts.",
              tags: ["OAuth 2.0", "Google IAP", "Firestore RBAC"],
              note: "TechWise Edge: One unified hub aligns business, security, engineering, and FinOps without forcing teams into complex raw consoles."
            },
            {
              id: "spa",
              label: "🖥️ Pastel GCP Web SPA",
              tone: "tone-blue",
              kicker: "REACTIVE WEB INTERFACE",
              title: "Eye-Friendly Modular SPA (Google Cloud Pastel Palette)",
              desc: "Built with semantic HTML5, modular Vanilla JS, and Google Cloud pastel tokens. Features live agent chat, SVG lineage graphs, Vega-Lite/Chart.js charts, and live role switching.",
              tags: ["Vanilla JS", "Vega-Lite", "Chart.js", "No-Cache Headers"],
              note: "TechWise Edge: Lightweight client bundle with zero heavy framework overhead, fast startup, and strict no-store cache hygiene."
            }
          ]
        },
        {
          layer: "2. Serverless Compute & Agentic Brain",
          nodes: [
            {
              id: "cloudrun",
              label: "☁️ Cloud Run + Functions 2nd Gen",
              tone: "tone-blue",
              kicker: "SCALABLE SERVERLESS COMPUTE",
              title: "Cloud Run (Docker) & Cloud Run Functions 2nd Gen",
              desc: "Unified container deployment scaling 0-to-N, declarative Cloud Build CI/CD (cloudbuild.yaml), plus WSGI/ASGI serverless entrypoint (main.py).",
              tags: ["run.googleapis.com", "cloudfunctions.googleapis.com", "cloudbuild.yaml"],
              note: "TechWise Edge: Scales to zero when idle to optimize compute spend, scaling smoothly to 2 vCPU / 2 GiB under load."
            },
            {
              id: "brain",
              label: "🤖 FastAPI + 6-Step Agent Brain",
              tone: "tone-green",
              kicker: "AGENTIC ORCHESTRATION & MCP",
              title: "Core Agent Brain & Policy-as-Code MCP Engine",
              desc: "Intent router orchestrating all 9 modules via decoupled MCP tools and enforcing a deterministic 6-step response structure (Summary, Origin, DLP, Quality, Lineage, Golden Query).",
              tags: ["FastAPI", "core_agent/agent_brain.py", "MCP Engine"],
              note: "TechWise Edge: Prevents structural LLM drift by grounding every answer in live GCP metadata, Dataplex scores, and masked SQL."
            }
          ]
        },
        {
          layer: "3. State & Native Google Cloud Governance Engines",
          nodes: [
            {
              id: "firestore",
              label: "🔥 Firestore Native (8 Collections)",
              tone: "tone-yellow",
              kicker: "DOCUMENT PERSISTENCE",
              title: "Google Cloud Firestore in Native Mode",
              desc: "Persists users, governance profiles, hybrid connectors, catalog metadata, quality rules, DLP templates, billing summaries, and quota requests in real time.",
              tags: ["firestore.googleapis.com", "roles/datastore.user", "8 collections"],
              note: "TechWise Edge: Low-latency NoSQL state with automated seeding and bidirectional sync via provision_firestore.py."
            },
            {
              id: "gcp_engines",
              label: "🛡️ BigQuery • Dataplex • DLP • KC • Lineage",
              tone: "tone-red",
              kicker: "NATIVE GOOGLE CLOUD ENGINES",
              title: "Full-Stack Native GCP Governance Engines",
              desc: "Direct integration with BigQuery (Lakehouse & Billing Export), Dataplex (7D DataScans), Knowledge Catalog (Context Graph & Tag Templates), Cloud DLP/SDP (Policy Tags), and Data Lineage API.",
              tags: ["bigquery.googleapis.com", "dataplex.googleapis.com", "dlp.googleapis.com", "datacatalog.googleapis.com", "datalineage.googleapis.com"],
              note: "TechWise Edge: Rather than reinventing governance silos, our agent autonomously orchestrates native Google Cloud enterprise APIs."
            },
            {
              id: "bq_finops",
              label: "💳 BigQuery Conversational Analytics",
              tone: "tone-purple",
              kicker: "LIVE CONVERSATIONAL FINOPS",
              title: "Native Billing Agent & Cloud Quotas API",
              desc: "Connects via geminidataanalytics_v1alpha to the live BigQuery billing export table (27 services tracked) with streaming deduplication, daily timeline, and 3-tier quota alerts.",
              tags: ["geminidataanalytics_v1alpha", "gcp_billing_export_v1_*", "Cloud Quotas API"],
              note: "TechWise Edge: Finance & FinOps leads query live GCP spend in natural language and get instant Vega-Lite charts and savings actions."
            }
          ]
        },
        {
          layer: "4. Hybrid & Multi-Cloud Connectivity (Metadata-Only)",
          nodes: [
            {
              id: "multicloud",
              label: "🔌 Cloud SQL • MySQL • AWS • Azure • SaaS • CSV",
              tone: "tone-green",
              kicker: "HYBRID & MULTI-CLOUD CONNECTORS",
              title: "Zero-Egress Metadata Connector Factory",
              desc: "Inspects schemas, profiles null rates, and classifies PII across Cloud SQL PostgreSQL, external MySQL, AWS Redshift/Glue/S3, Azure Purview/Synapse, SAP/Salesforce, and CSV table filters.",
              tags: ["connector_factory.py", "TCP/JDBC Pushdown", "0 Egress Cost"],
              note: "TechWise Edge: Strictly honors the Golden Rule — only metadata and statistical profiles travel into Knowledge Catalog."
            }
          ]
        }
      ],
      simTitle: "Interactive Simulator: 6-Step Agent Brain Reasoning",
      simSub: "Select a real project scenario to show judges how every response is structured, auditable, and PII-safe.",
      simScenarios: [
        {
          id: "pii",
          label: "🔒 Audit PII & Policy Tags",
          steps: [
            { title: "1. 📌 Executive Summary", body: "Cloud DLP inspection completed on customer table. 3 PII columns detected and enforced with Dynamic Data Masking.", code: "status: PROTECTED • template: tmpl_pii_latam_standard" },
            { title: "2. 📍 Location & Origin", body: "[GCP / BigQuery] gobiernodatos.governed_data_curated.customer (region us-central1).", code: "project: gobiernodatos | dataset: governed_data_curated" },
            { title: "3. 🔒 Sensitivity (DLP)", body: "EMAIL_ADDRESS (HIGH), PHONE_NUMBER (HIGH), NATIONAL_ID (CRITICAL). Policy Tags enforced with zero raw value leakage.", code: "masking: SHA256 / DEFAULT_MASKING_VALUE" },
            { title: "4. 🩺 Dataplex Health", body: "Overall score 96.4% (Completeness 98.1%, Uniqueness 99.5%, Validity 94.0%, Freshness < 2h).", code: "dataplex_scan: SUCCEEDED" },
            { title: "5. 🔗 Quick Lineage", body: "On-Prem PostgreSQL -> Bronze Raw -> Curated Customer -> Looker Revenue Model.", code: "lineage_hops: 4 | impact_assets: 3" },
            { title: "6. 💡 Safe Golden Query", body: "Pre-audited SQL query with active PII masking for safe analytics.", code: "SELECT customer_id, SAFE.SHA256(email) AS email_hash, segment FROM governed_data_curated.customer;" }
          ]
        },
        {
          id: "quality",
          label: "🩺 7D Quality & Drill-Down (-27%)",
          steps: [
            { title: "1. 📌 Executive Summary", body: "Critical Business Quality alert: abnormal -27% sales volume drop vs. historical baseline (configured threshold: 15%).", code: "rule: abnormal_sales_drop | delta: -27.0%" },
            { title: "2. 📍 Location & Origin", body: "[MySQL Online / Multi-Cloud] bdcomercial2.pedidos_ecommerce indexed in Knowledge Catalog.", code: "source: external_mysql | sync: Metadata-Only" },
            { title: "3. 🔒 Sensitivity (DLP)", body: "Customer email column classified as PII and masked prior to operational drill-down.", code: "pii_exposure: 0 rows leaked" },
            { title: "4. 🩺 Dataplex Health (7D)", body: "Timeliness/Freshness impacted in MX & CO orders. Root cause identified: Payment gateway webhook timeout.", code: "root_cause: Payment Gateway Webhook Timeout" },
            { title: "5. 🔗 Quick Lineage", body: "MySQL pedidos_ecommerce -> Staging -> Sales Datamart -> CDO Executive Dashboard.", code: "downstream_impact: 2 executive dashboards" },
            { title: "6. 💡 Next Step / Steward", body: "Auto-routed to Lucía Morales (steward@empresa.com) with controlled webhook replay.", code: "owner: Lucía Morales | action: AUTO_REMEDIATE_READY" }
          ]
        },
        {
          id: "lookml",
          label: "📊 LookML Semantic Layer",
          steps: [
            { title: "1. 📌 Executive Summary", body: "Certified LookML view and official business metrics auto-generated for the customer financial domain.", code: "artifact: resumen_financiero_clientes.view.lkml" },
            { title: "2. 📍 Location & Origin", body: "[GCP / BigQuery] gobiernodatos.lab02_gold_governed.resumen_financiero_clientes.", code: "layer: Gold Governed" },
            { title: "3. 🔒 Sensitivity (DLP)", body: "PII dimensions excluded from public explores; only certified aggregate measures exposed.", code: "measures: gross_revenue, net_margin_pct, churn_rate" },
            { title: "4. 🩺 Dataplex Health", body: "Gold certified dataset (98.7% quality score) approved for enterprise BI and AI/RAG.", code: "ai_rag_certified: true" },
            { title: "5. 🔗 Quick Lineage", body: "ecommerce.events -> BigQuery Gold -> Looker Studio / Semantic Layer.", code: "certified_by: Elena Rostova (CDO)" },
            { title: "6. 💡 Generated LookML", body: "Governed LookML definition ready for GitOps versioning.", code: "measure: gross_revenue { type: sum; sql: ${TABLE}.sale_price;; value_format_name: usd }" }
          ]
        },
        {
          id: "finops",
          label: "💳 Live FinOps & Billing",
          steps: [
            { title: "1. 📌 Executive Summary", body: "Live 2026-08 billing cycle analysis across 27 GCP services: $1,073.03 USD spend (71.5% of $1,500 USD budget).", code: "forecast_eom: $1,279.38 USD | status: HEALTHY" },
            { title: "2. 📍 Location & Origin", body: "[GCP / BigQuery Billing Export] gobiernodatos.facturacion.gcp_billing_export_v1_01D79A_F04D6B_3B368E.", code: "api: geminidataanalytics_v1alpha" },
            { title: "3. 🔒 Sensitivity (DLP)", body: "Restricted to FinOps Lead persona (billing@empresa.com) behind IAP/OAuth identity checks.", code: "rbac: administrador_billing" },
            { title: "4. 🩺 Quota Health", body: "3-tier quota monitor (<70% Normal, 70-85% Warning, >85% Critical) wired to Cloud Quotas API.", code: "quota_alerts: proactive_monitoring" },
            { title: "5. 🔗 Cost Lineage", body: "Governed projects: gobiernodatos (69.3%) and agente-newyork (30.7%).", code: "top_services: BigQuery, Storage, Compute, Vertex AI" },
            { title: "6. 💡 FinOps Action", body: "$512.50 USD/mo potential savings identified via table partitioning and GCS lifecycle rules.", code: "potential_savings: $512.50 USD/mo" }
          ]
        }
      ],
      modTitle: "The 9 Governance Modules & 7 Quality Dimensions",
      modDesc: "Modular, decoupled Python/FastAPI architecture where every capability exposes its own service adapter, REST endpoint, and Firestore state.",
      modFilters: [
        { id: "all", label: "All (9)" },
        { id: "catalog", label: "Discovery & Semantics" },
        { id: "security", label: "Privacy & Compliance" },
        { id: "quality", label: "Quality & Lineage" },
        { id: "finops", label: "FinOps & Policy-as-Code" }
      ],
      modules: [
        { code: "M1", cat: "catalog", tone: "tone-blue", api: "Knowledge Catalog", name: "Active Catalog & Context Graph", desc: "Multi-cloud semantic search, natural-language description updates, and pre-audited Golden Queries.", proof: "✓ /api/catalog/search & update_description" },
        { code: "M2", cat: "security", tone: "tone-red", api: "Cloud DLP / SDP", name: "PII Classification & Policy Tags", desc: "Automated PII scans (email, national ID, credit cards, phones) converted dynamically into BigQuery Policy Tags.", proof: "✓ tmpl_pii_latam_standard inspection profile" },
        { code: "M3", cat: "quality", tone: "tone-green", api: "Dataplex DQ", name: "7D Quality & Business Rules", desc: "Evaluates 7 MDM dimensions plus dynamic business thresholds with transaction-level root-cause drill-down.", proof: "✓ Detects -27% sales anomaly & webhook root cause" },
        { code: "M4", cat: "quality", tone: "tone-blue", api: "Data Lineage API", name: "End-to-End Lineage & Impact", desc: "Full traceability from transactional sources to Datamarts and Looker reports via interactive SVG lineage graphs.", proof: "✓ /api/lineage/graph/{asset_id}" },
        { code: "M5", cat: "security", tone: "tone-red", api: "Privacy Guard", name: "Metadata-Only Compliance", desc: "Golden Rule enforcement: blocks raw sensitive data extraction, exposing only metadata, DLP risk, and masking state.", proof: "✓ Zero raw PII leakage across agent outputs" },
        { code: "M6", cat: "catalog", tone: "tone-purple", api: "AI Readiness", name: "Data Stewards & RAG Certification", desc: "Data Owner assignment, official business glossary, RACI matrix, and dataset certification for safe LLM/RAG ingestion.", proof: "✓ AI & RAG readiness gatekeeping" },
        { code: "M7", cat: "finops", tone: "tone-yellow", api: "MCP Server", name: "Policy-as-Code & Auto-Remediation", desc: "Declarative JSON/YAML rules, AI YAML generator, real-time Compliance Scorecard (0-100%), and 1-click remediation.", proof: "✓ Live 1-click policy auto-remediation" },
        { code: "M8", cat: "catalog", tone: "tone-purple", api: "Looker / LookML", name: "Looker Semantic Governance", desc: "Official KPI catalog (Gross Revenue, Net Margin %, Churn Rate) and automated LookML (.lkml) view generation.", proof: "✓ Full trace: KPI -> BigQuery table -> Steward" },
        { code: "M9", cat: "finops", tone: "tone-green", api: "BQ Billing + Quotas", name: "Live GCP Billing & FinOps Control", desc: "Live BigQuery Billing Export chat (27 services), streaming deduplication, charts, and 3-tier Cloud Quotas alerts.", proof: "✓ geminidataanalytics_v1alpha + Cloud Quotas" }
      ],
      qualTitle: "The 7 Enterprise Data Quality Dimensions (Dataplex + MDM)",
      qualSub: "Every connected dataset (GCP, AWS, Azure, MySQL, PostgreSQL) is continuously audited across these 7 dimensions:",
      dimensions: [
        { title: "1. Completeness", ex: "No unexpected nulls in mandatory fields (e.g., vendor missing bank account or email)." },
        { title: "2. Uniqueness", ex: "Zero duplicate master records (e.g., duplicate Tax ID / National ID)." },
        { title: "3. Validity", ex: "Conforms to format/domain rules (e.g., valid email regex, 13-digit ID)." },
        { title: "4. Consistency", ex: "Cross-system agreement (e.g., SAP vs. EBX cost centers)." },
        { title: "5. Accuracy", ex: "Data reflects real-world business truth (valid customer names and amounts)." },
        { title: "6. Integrity", ex: "Referential integrity across parent/child tables and domains." },
        { title: "7. Timeliness / Freshness", ex: "Data arrives within SLA windows (e.g., detecting -27% volume drops)." }
      ],
      demoTitle: "5 Governance Personas & 2.5-Minute Live Demo Playbook",
      demoDesc: "During minutes 09:00–11:30 we demonstrate how the same governed asset serves 5 distinct enterprise roles persisted in Firestore Native.",
      personas: [
        { avatar: "👔", tone: "tone-purple", name: "Strategist (CDO)", role: "Elena Rostova • cdo@empresa.com", mission: "ROI, safe data monetization, compliance scorecard, and Looker semantic layer.", raci: "Accountable: Strategy & Budget" },
        { avatar: "📋", tone: "tone-red", name: "Agile Manager", role: "Mateo Valdivia • governance@empresa.com", mission: "DMM maturity diagnosis, governance committees, RACI matrix, and Policy-as-Code.", raci: "Accountable: RACI & Policies" },
        { avatar: "🛡️", tone: "tone-green", name: "Data Guardian", role: "Lucía Morales • steward@empresa.com", mission: "Dataplex 7D quality, Cloud DLP/PII scans, Policy Tags, and RAG certification.", raci: "Responsible: Quality & PII Masking" },
        { avatar: "⚙️", tone: "tone-blue", name: "Lead Architect", role: "Javier Mendoza • architect@empresa.com", mission: "Multi-cloud connectors, end-to-end lineage, LookML generation, and Golden SQL.", raci: "Accountable: Connectors & Lineage" },
        { avatar: "💳", tone: "tone-yellow", name: "FinOps Admin", role: "Carlos Benítez • billing@empresa.com", mission: "Native BigQuery Billing Agent, Cloud Quotas alerts, and cost optimization.", raci: "Accountable: Budget & Quotas" }
      ],
      playbookTitle: "Exact Live Demo Click Sequence",
      playbookLaunch: "⚡ Launch Live Demo at /",
      playbookSteps: [
        { num: "STEP 1 • 30s", name: "MySQL Connector + CSV Filter", detail: "As Architect, load MySQL preset, run live TCP test, and filter target tables by list or CSV upload." },
        { num: "STEP 2 • 30s", name: "Discovery & Masking", detail: "Trigger automated discovery: profiles rows/nulls, masks PII, and indexes assets into Knowledge Catalog." },
        { num: "STEP 3 • 40s", name: "-27% Sales Drill-Down", detail: "As Guardian, run business rules and drill down to pinpoint the payment webhook timeout in MX/CO." },
        { num: "STEP 4 • 25s", name: "LookML & Policy-as-Code", detail: "Inspect certified LookML KPIs and trigger 1-click ⚡ Auto-Remediate on a policy violation." },
        { num: "STEP 5 • 25s", name: "Live FinOps BigQuery", detail: "Switch to FinOps Admin and query real GCP billing spend by service with live chart output." }
      ],
      secTitle: "Security by Design, Least-Privilege IAM & Production Readiness",
      secDesc: "Enterprise-grade controls ready for security review and automated deployment on Google Cloud.",
      securityCards: [
        { title: "🔒 Metadata-Only Golden Rule", body: "The agent never extracts or surfaces raw PII rows. Only schemas, statistical profiles, and DLP tags cross boundaries." },
        { title: "🪪 OAuth 2.0 + Google IAP", body: "Corporate Google Workspace sign-in and perimeter identity validation via X-Goog-Authenticated-User-Email." },
        { title: "🗝️ Least-Privilege IAM", body: "Scoped Service Account roles: datastore.user, datacatalog.admin, dataplex.admin, dlp.admin, and run.invoker." },
        { title: "🛡️ Web Hardening & Headers", body: "Strict input validation, parameterized queries, X-Content-Type-Options: nosniff, X-Frame-Options, and locked CORS." }
      ],
      deployText: "One-command reproducible deployment (Cloud Run + Cloud Build + Cloud Run Functions 2nd Gen):",
      deployCmd: "./auto_deploy_cloud_run.sh gobierno-datos-agent YOUR_PROJECT us-central1",
      impTitle: "Why We Win TechWise: Differentiators & Judge Q&A",
      impDesc: "Final executive close (13:30–15:00) plus 30-second battle-tested answers for tough judge questions.",
      winningCards: [
        { tone: "tone-blue", title: "1. Real GCP Execution", body: "Not a slide deck: integrates live BigQuery, Dataplex DataScans, Cloud DLP, Knowledge Catalog, Firestore Native, and Cloud Run." },
        { tone: "tone-green", title: "2. Multi-Cloud Economics", body: "Metadata-Only governance across AWS, Azure, MySQL, and PostgreSQL avoids egress charges and duplicate lakes." },
        { tone: "tone-yellow", title: "3. Trustworthy AI / RAG", body: "Certifies datasets before feeding LLMs using 7D quality gates, Policy Tags, and accountable Data Stewards." },
        { tone: "tone-purple", title: "4. Governance + FinOps Unified", body: "Bridges data governance with real cloud cost control via BigQuery Conversational Analytics and Cloud Quotas API." }
      ],
      qaTitle: "Anticipated Judge Q&A Battle Cards (Click to expand)",
      qaSub: "Concise 30-second defense answers covering AI safety, egress cost, production readiness, and ROI.",
      qaItems: [
        {
          q: "How do you prevent LLM hallucinations or leaking customer PII?",
          a: "We enforce two deterministic guardrails: first, Privacy Guard (Module 5) blocks raw row extraction so the agent operates strictly on metadata; second, Core Agent Brain enforces a verifiable 6-step output backed by real Cloud DLP, Dataplex, and BigQuery Policy Tag APIs."
        },
        {
          q: "What about multi-cloud egress costs when governing AWS, Azure, or On-Prem?",
          a: "Our connector factory pushes schema inspection and statistical profiling down to the source engine. Only lightweight metadata and quality scores are synced to Knowledge Catalog and Firestore — keeping cross-cloud egress effectively at zero."
        },
        {
          q: "Is this production-ready or just a local prototype?",
          a: "It ships with a modular FastAPI backend (9 modules), Dockerfile, declarative cloudbuild.yaml, an all-in-one Cloud Run deploy script, Cloud Run Functions 2nd Gen support, 8 Firestore Native collections, and live BigQuery & Dataplex integrations."
        },
        {
          q: "How do you prove ROI to a CDO or CFO?",
          a: "Three measurable levers: (1) slashes manual Data Stewardship hours by automating descriptions, Policy Tags, and LookML; (2) mitigates GDPR/CCPA fines via continuous DLP masking; and (3) Module 9 surfaces real FinOps savings ($512.50 USD/mo identified in the sample cycle) and prevents quota outages."
        },
        {
          q: "Why build 5 personas instead of a single generic chat box?",
          a: "A CDO cares about ROI and Looker KPIs, a FinOps Admin cares about billing and quotas, and a Data Steward cares about Dataplex and DLP. Role-tailored workspaces and RACI ownership in Firestore drive organizational adoption and enforce least privilege."
        },
        {
          q: "How does it scale from 50 tables to 50,000 enterprise assets?",
          a: "Compute runs on horizontally auto-scaling Cloud Run, heavy profiling and PII scans execute asynchronously via managed Dataplex DataScan and Cloud DLP, and selective list/CSV filtering lets teams onboard domains incrementally by business priority."
        }
      ],
      footerCopy: "Agentic Data Governance Hub v3.6.0 • Google Cloud Pastel Design • TechWise 15-Minute Defense",
      footerHubLink: "Open Functional Dashboard →"
    }
  };

  /* ========================================================================
     RENDER FUNCTIONS (100% safe DOM methods, zero innerHTML)
     ======================================================================== */

  function renderAll() {
    var t = I18N[state.lang];
    document.documentElement.lang = state.lang;
    document.title = t.pageTitle;

    setText("ui-brand-kicker", t.brandKicker);
    setText("ui-brand-title", t.brandTitle);
    setText("ui-cues-label", state.cuesVisible ? t.cuesOn : t.cuesOff);
    setText("ui-live-hub-btn", t.liveHubBtn);

    document.getElementById("btn-lang-es").classList.toggle("active", state.lang === "es");
    document.getElementById("btn-lang-en").classList.toggle("active", state.lang === "en");

    renderChapterNav(t);
    renderCues(t);
    renderHero(t);
    renderArchitecture(t);
    renderSimulator(t);
    renderModules(t);
    renderDimensions(t);
    renderPersonasAndPlaybook(t);
    renderSecurity(t);
    renderImpactAndQA(t);

    setText("footer-copy", t.footerCopy);
    setText("footer-hub-link", t.footerHubLink);
    updatePacerUI();
  }

  function renderChapterNav(t) {
    var nav = document.getElementById("chapter-nav");
    nav.replaceChildren();
    t.chapters.forEach(function (ch, idx) {
      var link = el("a", "chapter-link", ch.label);
      link.setAttribute("href", "#" + ch.id);
      link.dataset.chapterIdx = String(idx);
      nav.appendChild(link);
    });
  }

  function renderCues(t) {
    setText("ch1-cue", t.cues.ch1);
    setText("ch2-cue", t.cues.ch2);
    setText("ch3-cue", t.cues.ch3);
    setText("ch4-cue", t.cues.ch4);
    setText("ch5-cue", t.cues.ch5);
    setText("ch6-cue", t.cues.ch6);
    document.body.classList.toggle("cues-hidden", !state.cuesVisible);
  }

  function renderHero(t) {
    setText("hero-eyebrow", t.heroEyebrow);
    setText("hero-title", t.heroTitle);
    setText("hero-subtitle", t.heroSubtitle);
    setText("hero-cta-arch", t.heroCtaArch);
    setText("hero-cta-demo", t.heroCtaDemo);

    var kpiPanel = document.getElementById("hero-kpi-panel");
    kpiPanel.replaceChildren();
    t.kpis.forEach(function (k) {
      var box = el("div", "kpi-box " + k.tone);
      box.appendChild(el("div", "kpi-num", k.num));
      box.appendChild(el("div", "kpi-label", k.label));
      kpiPanel.appendChild(box);
    });

    var compareGrid = document.getElementById("compare-grid");
    compareGrid.replaceChildren();

    var probCard = el("div", "compare-card problem");
    probCard.appendChild(el("h3", "compare-title", t.compare.problemTitle));
    var probUl = el("ul", "compare-list");
    t.compare.problemItems.forEach(function (item) {
      probUl.appendChild(el("li", "", "• " + item));
    });
    probCard.appendChild(probUl);

    var solCard = el("div", "compare-card solution");
    solCard.appendChild(el("h3", "compare-title", t.compare.solutionTitle));
    var solUl = el("ul", "compare-list");
    t.compare.solutionItems.forEach(function (item) {
      solUl.appendChild(el("li", "", "• " + item));
    });
    solCard.appendChild(solUl);

    compareGrid.appendChild(probCard);
    compareGrid.appendChild(solCard);
  }

  function renderArchitecture(t) {
    setText("arch-title", t.archTitle);
    setText("arch-desc", t.archDesc);

    var layersEl = document.getElementById("arch-layers");
    layersEl.replaceChildren();
    var selectedNode = null;

    t.archLayers.forEach(function (layer) {
      var row = el("div", "arch-layer-row");
      row.appendChild(el("div", "arch-layer-label", layer.layer));
      var nodesRow = el("div", "arch-nodes-row");

      layer.nodes.forEach(function (node) {
        var btn = el("button", "arch-node-btn " + node.tone, node.label);
        btn.setAttribute("type", "button");
        if (node.id === state.activeArchId) {
          btn.classList.add("selected");
          selectedNode = node;
        }
        btn.addEventListener("click", function () {
          state.activeArchId = node.id;
          renderArchitecture(I18N[state.lang]);
        });
        nodesRow.appendChild(btn);
      });

      row.appendChild(nodesRow);
      layersEl.appendChild(row);
    });

    if (!selectedNode) {
      selectedNode = t.archLayers[0].nodes[0];
    }

    var inspector = document.getElementById("arch-inspector");
    inspector.replaceChildren();
    inspector.appendChild(el("div", "inspector-kicker", selectedNode.kicker));
    inspector.appendChild(el("h3", "inspector-title", selectedNode.title));
    inspector.appendChild(el("p", "inspector-desc", selectedNode.desc));

    var tagsWrap = el("div", "inspector-tags");
    selectedNode.tags.forEach(function (tag) {
      tagsWrap.appendChild(el("span", "mono-tag", tag));
    });
    inspector.appendChild(tagsWrap);
    inspector.appendChild(el("div", "inspector-note", selectedNode.note));
  }

  function renderSimulator(t) {
    setText("sim-title", t.simTitle);
    setText("sim-sub", t.simSub);

    var promptsEl = document.getElementById("sim-prompts");
    promptsEl.replaceChildren();
    var activeScenario = t.simScenarios[0];

    t.simScenarios.forEach(function (sc) {
      var btn = el("button", "sim-prompt-btn", sc.label);
      btn.setAttribute("type", "button");
      if (sc.id === state.activeSimId) {
        btn.classList.add("active");
        activeScenario = sc;
      }
      btn.addEventListener("click", function () {
        state.activeSimId = sc.id;
        renderSimulator(I18N[state.lang]);
      });
      promptsEl.appendChild(btn);
    });

    var outputEl = document.getElementById("sim-output");
    outputEl.replaceChildren();
    activeScenario.steps.forEach(function (st) {
      var box = el("div", "step-box");
      box.appendChild(el("div", "step-head", st.title));
      box.appendChild(el("div", "step-body", st.body));
      box.appendChild(el("pre", "step-code", st.code));
      outputEl.appendChild(box);
    });
  }

  function renderModules(t) {
    setText("mod-title", t.modTitle);
    setText("mod-desc", t.modDesc);

    var filtersEl = document.getElementById("mod-filters");
    filtersEl.replaceChildren();
    t.modFilters.forEach(function (f) {
      var btn = el("button", "filter-btn", f.label);
      btn.setAttribute("type", "button");
      if (f.id === state.activeModFilter) {
        btn.classList.add("active");
      }
      btn.addEventListener("click", function () {
        state.activeModFilter = f.id;
        renderModules(I18N[state.lang]);
      });
      filtersEl.appendChild(btn);
    });

    var grid = document.getElementById("modules-grid");
    grid.replaceChildren();
    t.modules.forEach(function (m) {
      if (state.activeModFilter !== "all" && m.cat !== state.activeModFilter) {
        return;
      }
      var card = el("article", "module-card " + m.tone);
      var top = el("div", "module-top");
      top.appendChild(el("span", "module-code", m.code));
      top.appendChild(el("span", "module-api", m.api));
      card.appendChild(top);
      card.appendChild(el("h3", "module-name", m.name));
      card.appendChild(el("p", "module-desc", m.desc));
      card.appendChild(el("div", "module-proof", m.proof));
      grid.appendChild(card);
    });
  }

  function renderDimensions(t) {
    setText("qual-title", t.qualTitle);
    setText("qual-sub", t.qualSub);

    var grid = document.getElementById("dimensions-grid");
    grid.replaceChildren();
    t.dimensions.forEach(function (d) {
      var card = el("div", "dim-card");
      card.appendChild(el("div", "dim-title", d.title));
      card.appendChild(el("div", "dim-ex", d.ex));
      grid.appendChild(card);
    });
  }

  function renderPersonasAndPlaybook(t) {
    setText("demo-title", t.demoTitle);
    setText("demo-desc", t.demoDesc);

    var pGrid = document.getElementById("personas-grid");
    pGrid.replaceChildren();
    t.personas.forEach(function (p) {
      var card = el("article", "persona-card " + p.tone);
      card.appendChild(el("div", "persona-avatar", p.avatar));
      card.appendChild(el("h3", "persona-name", p.name));
      card.appendChild(el("div", "persona-role", p.role));
      card.appendChild(el("p", "persona-mission", p.mission));
      card.appendChild(el("div", "persona-raci", p.raci));
      pGrid.appendChild(card);
    });

    setText("playbook-title", t.playbookTitle);
    setText("playbook-launch-btn", t.playbookLaunch);

    var stepsEl = document.getElementById("playbook-steps");
    stepsEl.replaceChildren();
    t.playbookSteps.forEach(function (st) {
      var card = el("div", "play-step");
      card.appendChild(el("div", "play-num", st.num));
      card.appendChild(el("div", "play-name", st.name));
      card.appendChild(el("p", "play-detail", st.detail));
      stepsEl.appendChild(card);
    });
  }

  function renderSecurity(t) {
    setText("sec-title", t.secTitle);
    setText("sec-desc", t.secDesc);

    var sGrid = document.getElementById("security-grid");
    sGrid.replaceChildren();
    t.securityCards.forEach(function (sc) {
      var card = el("article", "sec-card");
      card.appendChild(el("h3", "sec-card-title", sc.title));
      card.appendChild(el("p", "sec-card-body", sc.body));
      sGrid.appendChild(card);
    });

    var strip = document.getElementById("deploy-strip");
    strip.replaceChildren();
    strip.appendChild(el("strong", "", t.deployText));
    strip.appendChild(el("code", "deploy-cmd", t.deployCmd));
  }

  function renderImpactAndQA(t) {
    setText("imp-title", t.impTitle);
    setText("imp-desc", t.impDesc);

    var wGrid = document.getElementById("winning-grid");
    wGrid.replaceChildren();
    t.winningCards.forEach(function (wc) {
      var card = el("article", "win-card " + wc.tone);
      card.appendChild(el("h3", "win-title", wc.title));
      card.appendChild(el("p", "win-body", wc.body));
      wGrid.appendChild(card);
    });

    setText("qa-title", t.qaTitle);
    setText("qa-sub", t.qaSub);

    var qaList = document.getElementById("qa-list");
    qaList.replaceChildren();
    t.qaItems.forEach(function (qa, idx) {
      var item = el("div", "qa-item");
      var qBtn = el("button", "qa-question-btn");
      qBtn.setAttribute("type", "button");
      qBtn.setAttribute("aria-expanded", idx < 2 ? "true" : "false");

      var qText = el("span", "", qa.q);
      var chevron = el("span", "", idx < 2 ? "▾" : "▸");
      qBtn.appendChild(qText);
      qBtn.appendChild(chevron);

      var ans = el("p", idx < 2 ? "qa-answer" : "qa-answer collapsed", qa.a);

      qBtn.addEventListener("click", function () {
        var isCollapsed = ans.classList.toggle("collapsed");
        qBtn.setAttribute("aria-expanded", String(!isCollapsed));
        chevron.textContent = isCollapsed ? "▸" : "▾";
      });

      item.appendChild(qBtn);
      item.appendChild(ans);
      qaList.appendChild(item);
    });
  }

  /* ========================================================================
     15-MINUTE PITCH TIMER & CHAPTER PACER
     ======================================================================== */

  function formatMMSS(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function updatePacerUI() {
    setText("timer-display", formatMMSS(state.timerSeconds));
    var elapsedSec = TOTAL_PITCH_SECONDS - state.timerSeconds;
    var pct = Math.min(100, Math.max(0, (elapsedSec / TOTAL_PITCH_SECONDS) * 100));
    var bar = document.getElementById("pacer-progress");
    if (bar) {
      bar.style.width = pct.toFixed(1) + "%";
    }

    var elapsedMin = elapsedSec / 60;
    var chapters = I18N[state.lang].chapters;
    var activeChapterIdx = 0;
    for (var i = 0; i < chapters.length; i++) {
      if (elapsedMin >= chapters[i].startMin) {
        activeChapterIdx = i;
      }
    }

    var links = document.querySelectorAll(".chapter-link");
    links.forEach(function (lnk) {
      var idx = Number(lnk.dataset.chapterIdx);
      lnk.classList.toggle("active", idx === activeChapterIdx);
    });

    setText("btn-timer-toggle", state.timerRunning ? "⏸" : "▶");
  }

  function toggleTimer() {
    if (state.timerRunning) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
      state.timerRunning = false;
      updatePacerUI();
      return;
    }

    state.timerRunning = true;
    state.timerInterval = setInterval(function () {
      if (state.timerSeconds > 0) {
        state.timerSeconds -= 1;
        updatePacerUI();
      } else {
        clearInterval(state.timerInterval);
        state.timerInterval = null;
        state.timerRunning = false;
        updatePacerUI();
      }
    }, 1000);
    updatePacerUI();
  }

  function resetTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    state.timerRunning = false;
    state.timerSeconds = TOTAL_PITCH_SECONDS;
    updatePacerUI();
  }

  function switchLanguage(nextLang) {
    if (!ALLOWED_LANGS[nextLang] || nextLang === state.lang) {
      return;
    }
    state.lang = nextLang;
    var url = new URL(window.location.href);
    url.searchParams.set("lang", nextLang);
    window.history.replaceState({}, "", url.toString());
    renderAll();
  }

  function init() {
    document.getElementById("btn-lang-es").addEventListener("click", function () {
      switchLanguage("es");
    });
    document.getElementById("btn-lang-en").addEventListener("click", function () {
      switchLanguage("en");
    });
    document.getElementById("btn-toggle-cues").addEventListener("click", function () {
      state.cuesVisible = !state.cuesVisible;
      var t = I18N[state.lang];
      setText("ui-cues-label", state.cuesVisible ? t.cuesOn : t.cuesOff);
      document.body.classList.toggle("cues-hidden", !state.cuesVisible);
    });
    document.getElementById("btn-timer-toggle").addEventListener("click", toggleTimer);
    document.getElementById("btn-timer-reset").addEventListener("click", resetTimer);

    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
