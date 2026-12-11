/* ==========================================================================
   TECHWISE 12-SLIDE BILINGUAL PRESENTATION ENGINE (ES / EN)
   Strict DOM API rendering (zero innerHTML / eval / inline handlers).
   ========================================================================== */
(function () {
  "use strict";

  var ALLOWED_LANGS = { es: true, en: true };
  var TOTAL_SLIDES = 12;
  var TOTAL_PITCH_SECONDS = 15 * 60;

  var state = {
    lang: resolveInitialLang(),
    slideIdx: resolveInitialSlide(),
    notesVisible: true,
    activeArchId: "brain",
    activeSimId: "pii",
    activeModFilter: "all",
    openQaIdx: 0,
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

  function resolveInitialSlide() {
    var params = new URLSearchParams(window.location.search);
    var raw = Number(params.get("slide") || "1");
    if (Number.isInteger(raw) && raw >= 1 && raw <= TOTAL_SLIDES) {
      return raw - 1;
    }
    return 0;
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
     BILINGUAL SLIDE DECK DATA (ESPAÑOL / ENGLISH) — 12 SLIDES
     ======================================================================== */
  var DECK = {
    es: {
      pageTitle: "Slides TechWise (ES/EN) | Agentic Data Governance Hub",
      brandKicker: "TECHWISE DECK • GOOGLE CLOUD",
      brandTitle: "Agentic Data Governance Hub",
      notesOn: "🎤 Notas: ON",
      notesOff: "🎤 Notas: OFF",
      notesTitle: "🎤 Guion del Presentador (Speaker Notes)",
      overviewLabel: "⊞ Índice",
      overviewTitle: "Mapa de Presentación TechWise (12 Slides)",
      pitchLink: "📄 Brief",
      hubLink: "🚀 Live Hub",
      kbdHint: "← / → Navegar • N Notas • O Índice • F Pantalla completa",
      prevBtn: "← Anterior",
      nextBtn: "Siguiente →",
      slides: [
        {
          id: "cover",
          tag: "PORTADA",
          time: "00:00 – 01:00",
          title: "Agentic Data Governance Hub v3.6.0",
          subtitle: "De catálogos pasivos a un agente autónomo de gobierno multi-cloud sobre Google Cloud — sin mover datos sensibles.",
          notes: "Abre con fuerza: hoy los catálogos tradicionales mueren desactualizados. Nosotros presentamos un Hub Agéntico sobre Google Cloud que ejecuta gobierno real (calidad 7D, DLP, linaje, LookML y FinOps) operando estrictamente sobre metadatos.",
          type: "cover",
          badge: "GOOGLE CLOUD • TECHWISE DEFENSE • METADATA-ONLY",
          headline: "Gobierno de Datos Autónomo, Multi-Cloud y Seguro por Diseño",
          lead: "Orquesta Knowledge Catalog, Dataplex, Cloud DLP, Data Lineage, Looker Semantic Layer y BigQuery FinOps desde un plano único en lenguaje natural.",
          chips: ["Cloud Run + FastAPI", "Firestore Native (8 cols)", "BigQuery + Dataplex", "Cloud DLP / SDP", "LookML + MCP"],
          kpis: [
            { num: "9", label: "Módulos Autónomos Integrados", tone: "tone-blue" },
            { num: "7", label: "Dimensiones de Calidad Dataplex", tone: "tone-green" },
            { num: "5", label: "Perfiles Corporativos en Firestore", tone: "tone-yellow" },
            { num: "0", label: "Filas PII Crudas Expuestas", tone: "tone-red" }
          ]
        },
        {
          id: "problem-solution",
          tag: "PROBLEMA VS SOLUCIÓN",
          time: "01:00 – 02:15",
          title: "¿Por Qué Fallan los Catálogos Tradicionales en Empresas Híbridas?",
          subtitle: "Comparamos los 5 dolores críticos del gobierno tradicional contra nuestra ejecución agéntica nativa en Google Cloud.",
          notes: "Enfatiza el salto de pasivo a agéntico: no solo documentamos tablas, sino que el agente detecta PII, aplica Policy Tags, hace drill-down de ventas (-27%) y calcula costos FinOps en vivo.",
          type: "compare",
          leftTitle: "❌ Gobierno Pasivo Tradicional",
          leftItems: [
            "Catálogos muertos: nadie actualiza descripciones ni glosarios a mano.",
            "Silos desconectados entre GCP, AWS, Azure, MySQL/PostgreSQL On-Prem y SaaS.",
            "PII expuesta sin clasificación automática ni BigQuery Policy Tags.",
            "Alertas tardías de calidad sin diagnóstico de causa raíz transaccional.",
            "Ceguera FinOps: sobrecostos y agotamiento de cuotas sin visibilidad conversacional."
          ],
          rightTitle: "✅ Agentic Data Governance Hub (GCP)",
          rightItems: [
            "Agente conversacional que actualiza metadatos, Golden Queries y LookML al instante.",
            "Conectores híbridos Metadata-Only: cero replicación masiva y $0 en egress.",
            "Cloud DLP / SDP automático convertido a Policy Tags dinámicos en 1 clic.",
            "Dataplex 7D + Reglas de Negocio con Drill-Down automático hasta el fallo real.",
            "Agente FinOps conectado en vivo a BigQuery Billing Export y Cloud Quotas API."
          ]
        },
        {
          id: "architecture",
          tag: "ARQUITECTURA GCP",
          time: "02:15 – 04:00",
          title: "Arquitectura Desacoplada y Serverless en Google Cloud",
          subtitle: "Haz clic en cada bloque para inspeccionar APIs de GCP, roles IAM y argumento técnico ante el jurado.",
          notes: "Recorre de arriba hacia abajo: (1) Experiencia para 5 roles, (2) Cloud Run + FastAPI + Brain de 6 pasos, (3) Firestore Native + motores nativos GCP, (4) Conectores Metadata-Only hacia fuentes externas.",
          type: "architecture",
          layers: [
            {
              name: "1. Perfiles y Experiencia (Pastel GCP)",
              nodes: [
                {
                  id: "personas",
                  label: "👥 5 Roles RBAC",
                  tone: "tone-purple",
                  kicker: "EXPERIENCIA POR PERSONA",
                  title: "5 Perfiles Corporativos en Firestore Native",
                  desc: "Estratega CDO, Gestor Ágil, Guardián Data Steward, Arquitecto e Ingeniero, y Admin FinOps. Cada uno recibe pestañas, matriz RACI y prompts especializados.",
                  tags: ["OAuth 2.0", "Google IAP", "Firestore Native"],
                  note: "Valor TechWise: Un único hub elimina la fricción entre negocio, seguridad, ingeniería y finanzas."
                },
                {
                  id: "spa",
                  label: "🖥️ Frontend SPA Pastel",
                  tone: "tone-blue",
                  kicker: "INTERFAZ WEB MODULAR",
                  title: "SPA Ligera con Paleta Google Cloud Pastel",
                  desc: "HTML5 + Vanilla JS modular con chat en vivo, grafos SVG de linaje, gráficos Vega-Lite/Chart.js y selector en vivo de perfiles.",
                  tags: ["Vanilla JS", "Vega-Lite", "No-Cache"],
                  note: "Valor TechWise: Cero sobrecarga pesada en el cliente; renderizado rápido y seguro con CSP estricta."
                }
              ]
            },
            {
              name: "2. Cómputo Serverless & Cerebro Agéntico",
              nodes: [
                {
                  id: "cloudrun",
                  label: "☁️ Cloud Run + Functions 2nd Gen",
                  tone: "tone-blue",
                  kicker: "COMPUTACIÓN SERVERLESS",
                  title: "Cloud Run (Docker) & Cloud Build CI/CD",
                  desc: "Contenedor FastAPI auto-escalable de 0 a N instancias (2 vCPU / 2 GiB), pipeline declarativo cloudbuild.yaml y entrypoint main.py para Functions 2nd Gen.",
                  tags: ["run.googleapis.com", "cloudbuild.yaml", "Dockerfile"],
                  note: "Valor TechWise: Escala a cero fuera de horario y responde bajo demanda en milisegundos."
                },
                {
                  id: "brain",
                  label: "🤖 Core Agent Brain (6 Pasos)",
                  tone: "tone-green",
                  kicker: "ORQUESTACIÓN MCP",
                  title: "FastAPI + Core Agent Brain & Policy-as-Code",
                  desc: "Enrutador de intenciones (core_agent/agent_brain.py) que coordina los 9 módulos y responde en 6 pasos deterministas auditables.",
                  tags: ["FastAPI", "agent_brain.py", "MCP Engine"],
                  note: "Valor TechWise: Elimina alucinaciones estructurales obligando trazabilidad por tabla, DLP, Dataplex y SQL seguro."
                }
              ]
            },
            {
              name: "3. Persistencia & Motores Nativos GCP",
              nodes: [
                {
                  id: "firestore",
                  label: "🔥 Firestore Native (8 Cols)",
                  tone: "tone-yellow",
                  kicker: "ESTADO EN TIEMPO REAL",
                  title: "8 Colecciones en Firestore Native",
                  desc: "Persiste usuarios, perfiles, conectores, catálogo, reglas de calidad, plantillas SDP, métricas de billing y solicitudes de cuotas.",
                  tags: ["firestore.googleapis.com", "roles/datastore.user"],
                  note: "Valor TechWise: Provisionado y sincronizable en un comando mediante provision_firestore.py."
                },
                {
                  id: "gcp_engines",
                  label: "🛡️ BQ • Dataplex • DLP • KC • Lineage",
                  tone: "tone-red",
                  kicker: "APIS NATIVAS DE GOBIERNO",
                  title: "Orquestación Nativa del Stack GCP",
                  desc: "Conecta BigQuery Lakehouse, Dataplex DataScans (7D), Cloud DLP/SDP, Knowledge Catalog y Data Lineage API sin motores propietarios paralelos.",
                  tags: ["dataplex.googleapis.com", "dlp.googleapis.com", "datacatalog.googleapis.com"],
                  note: "Valor TechWise: Potenciamos los servicios enterprise de Google Cloud con inteligencia agéntica."
                },
                {
                  id: "finops",
                  label: "💳 BQ Conversational Analytics",
                  tone: "tone-purple",
                  kicker: "FINOPS EN VIVO",
                  title: "Agente de Billing Export + Cloud Quotas",
                  desc: "Consulta la tabla real de billing export (27 servicios) vía geminidataanalytics_v1alpha con deduplicación streaming y alertas de cuotas en 3 niveles.",
                  tags: ["geminidataanalytics_v1alpha", "Cloud Quotas API"],
                  note: "Valor TechWise: Gobierno de datos y control presupuestario en una misma conversación."
                }
              ]
            },
            {
              name: "4. Conectores Híbridos y Multi-Cloud (Metadata-Only)",
              nodes: [
                {
                  id: "multicloud",
                  label: "🔌 MySQL • Cloud SQL • AWS • Azure • SaaS • CSV",
                  tone: "tone-green",
                  kicker: "CERO MOVIMIENTO DE DATOS",
                  title: "Connector Factory Pushdown",
                  desc: "Inspecciona esquemas y calcula nulos/PII en Cloud SQL PostgreSQL, MySQL externo, AWS Glue/Redshift/S3, Azure Synapse/Purview, SAP/Salesforce y filtros CSV.",
                  tags: ["connector_factory.py", "TCP/JDBC Pushdown", "0 Egress"],
                  note: "Valor TechWise: Cumple la Regla de Oro — solo viajan metadatos hacia Knowledge Catalog."
                }
              ]
            }
          ]
        },
        {
          id: "brain-6-steps",
          tag: "CEREBRO AGÉNTICO",
          time: "04:00 – 05:30",
          title: "Razonamiento Determinista del Agente en 6 Pasos",
          subtitle: "Cambia de escenario para demostrar cómo cada respuesta combina evidencia real, masking DLP y acción SQL segura.",
          notes: "Explica que el mayor miedo ante un agente IA es la alucinación. Nuestro Core Agent Brain fuerza 6 secciones fijas respaldadas por salidas reales de Cloud DLP, Dataplex y Knowledge Catalog.",
          type: "simulator",
          scenarios: [
            {
              id: "pii",
              label: "🔒 Auditar PII & Policy Tags",
              steps: [
                { title: "1. 📌 Resumen Ejecutivo", body: "Inspección Cloud DLP completada: 3 columnas PII protegidas con Dynamic Data Masking.", code: "status: PROTECTED • template: tmpl_pii_latam_standard" },
                { title: "2. 📍 Ubicación y Origen", body: "[GCP / BigQuery] gobiernodatos.governed_data_curated.customer (us-central1).", code: "project: gobiernodatos | dataset: governed_data_curated" },
                { title: "3. 🔒 Sensibilidad (DLP)", body: "EMAIL_ADDRESS (HIGH), PHONE_NUMBER (HIGH), NATIONAL_ID (CRITICAL). Cero filas crudas.", code: "masking: SAFE.SHA256 / DEFAULT_MASKING_VALUE" },
                { title: "4. 🩺 Salud Dataplex", body: "Score global 96.4% (Completitud 98.1%, Unicidad 99.5%, Validez 94.0%).", code: "dataplex_scan: SUCCEEDED" },
                { title: "5. 🔗 Linaje Rápido", body: "On-Prem PostgreSQL → Bronze Raw → Curated Customer → Looker Revenue.", code: "lineage_hops: 4 | downstream_assets: 3" },
                { title: "6. 💡 Golden Query Segura", body: "SQL pre-auditada con enmascaramiento activo para analítica segura.", code: "SELECT customer_id, SAFE.SHA256(email) AS email_hash FROM governed_data_curated.customer;" }
              ]
            },
            {
              id: "quality",
              label: "🩺 Calidad 7D & Drill-Down (-27%)",
              steps: [
                { title: "1. 📌 Resumen Ejecutivo", body: "Alerta crítica de negocio: caída anormal de -27% en ventas vs. baseline histórico (umbral 15%).", code: "rule: abnormal_sales_drop | delta: -27.0%" },
                { title: "2. 📍 Ubicación y Origen", body: "[MySQL Online] bdcomercial2.pedidos_ecommerce indexado en Knowledge Catalog.", code: "source: external_mysql | sync: Metadata-Only" },
                { title: "3. 🔒 Sensibilidad (DLP)", body: "email_cliente enmascarado automáticamente antes de inspeccionar la anomalía.", code: "pii_exposure: 0 rows leaked" },
                { title: "4. 🩺 Causa Raíz (7D)", body: "Frescura afectada en MX y CO. Causa raíz: Timeout en webhook de pasarela de pago.", code: "root_cause: Payment Gateway Webhook Timeout" },
                { title: "5. 🔗 Linaje Impactado", body: "MySQL pedidos_ecommerce → Staging → Datamart Ventas → Dashboard CDO.", code: "impacted_dashboards: 2" },
                { title: "6. 💡 Acción & Steward", body: "Escalamiento automático a Lucía Morales (steward@empresa.com) y remediación en 1 clic.", code: "owner: Lucía Morales | action: AUTO_REMEDIATE_READY" }
              ]
            },
            {
              id: "lookml",
              label: "📊 Capa Semántica LookML",
              steps: [
                { title: "1. 📌 Resumen Ejecutivo", body: "Vista LookML y métricas oficiales generadas automáticamente para el dominio financiero.", code: "artifact: resumen_financiero_clientes.view.lkml" },
                { title: "2. 📍 Ubicación y Origen", body: "[GCP / BigQuery] gobiernodatos.lab02_gold_governed.resumen_financiero_clientes.", code: "layer: Gold Governed" },
                { title: "3. 🔒 Sensibilidad (DLP)", body: "Columnas PII excluidas de explores; solo medidas agregadas certificadas.", code: "measures: gross_revenue, net_margin_pct, churn_rate" },
                { title: "4. 🩺 Certificación Gold", body: "Calidad Dataplex 98.7%: dataset certificado para BI ejecutivo e IA/RAG.", code: "ai_rag_certified: true" },
                { title: "5. 🔗 Linaje Certificado", body: "ecommerce.events → BigQuery Gold → Looker Studio / Semantic Layer.", code: "certified_by: Elena Rostova (CDO)" },
                { title: "6. 💡 LookML Generado", body: "Código listo para control de versiones GitOps.", code: "measure: gross_revenue { type: sum; sql: ${TABLE}.sale_price;; }" }
              ]
            },
            {
              id: "finops",
              label: "💳 FinOps & Billing Live",
              steps: [
                { title: "1. 📌 Resumen Ejecutivo", body: "Ciclo 2026-08 en vivo (27 servicios): $1,073.03 USD acumulados (71.5% de $1,500 USD).", code: "forecast_eom: $1,279.38 USD | status: HEALTHY" },
                { title: "2. 📍 Ubicación y Origen", body: "[BigQuery Billing Export] gobiernodatos.facturacion.gcp_billing_export_v1_*.", code: "api: geminidataanalytics_v1alpha" },
                { title: "3. 🔒 Acceso RBAC", body: "Restringido a FinOps Admin (billing@empresa.com) vía IAP/OAuth 2.0.", code: "rbac: administrador_billing" },
                { title: "4. 🩺 Cuotas en 3 Niveles", body: "Monitor continuo <70% Normal, 70–85% Advertencia, >85% Crítico (Cloud Quotas API).", code: "quota_alerts: proactive" },
                { title: "5. 🔗 Distribución de Costos", body: "gobiernodatos (69.3%) y agente-newyork (30.7%). Top: BigQuery, Storage, Compute.", code: "dedup_mode: streaming_export" },
                { title: "6. 💡 Ahorro Detectado", body: "$512.50 USD/mes de ahorro potencial vía particionamiento y lifecycle GCS.", code: "potential_savings: $512.50 USD/mo" }
              ]
            }
          ]
        },
        {
          id: "modules",
          tag: "9 MÓDULOS",
          time: "05:30 – 07:30",
          title: "Los 9 Módulos Autónomos de Gobierno Empresarial",
          subtitle: "Cada módulo reside desacoplado en Python/FastAPI con adaptadores nativos a Google Cloud y endpoints REST propios.",
          notes: "Usa los filtros si el jurado pregunta por un área específica. Destaca que no es un monolito: M1–M9 cubren catálogo, PII, calidad 7D, linaje, privacidad, RAG, Policy-as-Code, Looker y FinOps.",
          type: "modules",
          filters: [
            { id: "all", label: "Todos (9)" },
            { id: "catalog", label: "Catálogo y Semántica" },
            { id: "security", label: "Seguridad y PII" },
            { id: "quality", label: "Calidad y Linaje" },
            { id: "finops", label: "FinOps y MCP" }
          ],
          modules: [
            { code: "M1", cat: "catalog", tone: "tone-blue", api: "Knowledge Catalog", name: "Catálogo Activo y Context Graph", desc: "Búsqueda semántica multi-cloud, edición conversacional y Golden Queries.", proof: "/api/catalog/search" },
            { code: "M2", cat: "security", tone: "tone-red", api: "Cloud DLP / SDP", name: "Clasificación PII y Policy Tags", desc: "Escaneo automático y conversión a BigQuery Policy Tags en 1 clic.", proof: "tmpl_pii_latam_standard" },
            { code: "M3", cat: "quality", tone: "tone-green", api: "Dataplex DQ", name: "Calidad 7D y Reglas de Negocio", desc: "7 dimensiones MDM + umbrales dinámicos con drill-down de causa raíz.", proof: "Detecta caída -27%" },
            { code: "M4", cat: "quality", tone: "tone-blue", api: "Data Lineage API", name: "Linaje End-to-End e Impacto", desc: "Grafos SVG desde origen transaccional hasta Looker y análisis de impacto.", proof: "/api/lineage/graph" },
            { code: "M5", cat: "security", tone: "tone-red", api: "Privacy Guard", name: "Cumplimiento Metadata-Only", desc: "Bloquea lectura de filas sensibles; expone solo metadatos y riesgo DLP.", proof: "0 filas PII expuestas" },
            { code: "M6", cat: "catalog", tone: "tone-purple", api: "AI Readiness", name: "Data Stewards & Certificación RAG", desc: "Data Owners, glosario oficial, matriz RACI y compuerta segura LLM/RAG.", proof: "Certificación IA/RAG" },
            { code: "M7", cat: "finops", tone: "tone-yellow", api: "MCP Server", name: "Policy-as-Code & Auto-Remediación", desc: "Políticas JSON/YAML, generador IA, scorecard 0–100% y auto-remediación.", proof: "Remediación 1-clic" },
            { code: "M8", cat: "catalog", tone: "tone-purple", api: "Looker / LookML", name: "Gobernanza Semántica Looker", desc: "Métricas certificadas (Revenue, Margin, Churn) y generador .lkml.", proof: "Generador .view.lkml" },
            { code: "M9", cat: "finops", tone: "tone-green", api: "BQ Billing + Quotas", name: "Facturación Real GCP & FinOps", desc: "Billing export en vivo (27 servicios), deduplicación y cuotas 3 niveles.", proof: "geminidataanalytics_v1alpha" }
          ]
        },
        {
          id: "quality-7d",
          tag: "CALIDAD 7D + DRILL-DOWN",
          time: "07:30 – 08:45",
          title: "7 Dimensiones de Calidad Dataplex + Caso Real (-27% Ventas)",
          subtitle: "Más allá de contar nulos: reglas de negocio ejecutivas conectadas a causas técnicas operativas.",
          notes: "Conecta el mundo técnico con negocio: primero medimos las 7 dimensiones MDM en Dataplex, y además ejecutamos reglas de negocio con umbrales ajustables (ej. 15%) que señalan exactamente qué webhook falló en MX/CO.",
          type: "quality",
          dimensions: [
            { title: "1. Completitud", body: "Ausencia de nulos en campos críticos (ej. correo o cuenta).", tone: "tone-blue" },
            { title: "2. Unicidad", body: "Cero duplicados de NIT/DNI o llaves maestras.", tone: "tone-green" },
            { title: "3. Validez", body: "Cumplimiento estricto de formatos (email, DPI 13 dígitos).", tone: "tone-yellow" },
            { title: "4. Consistencia", body: "Coherencia entre sistemas SAP, CRM y BigQuery.", tone: "tone-purple" },
            { title: "5. Exactitud", body: "Valores monetarios y entidades alineados a realidad.", tone: "tone-blue" },
            { title: "6. Integridad", body: "Integridad referencial padre-hijo en todo el dominio.", tone: "tone-green" },
            { title: "7. Oportunidad / SLA", body: "Frescura dentro de ventana SLA (alerta si cae el flujo).", tone: "tone-red" }
          ],
          bannerTitle: "🚨 Caso Real en Demo: Detección de Variación Anormal (-27% en Ventas)",
          bannerBody: "Regla de negocio configurada con umbral dinámico del 15% sobre MySQL Online (bdcomercial2.pedidos_ecommerce). El agente hace Drill-Down automático en MX y CO y detecta la causa raíz: Timeout en webhook de pasarela de pago.",
          bannerTag: "Dataplex DataScan + business_quality_rules.py"
        },
        {
          id: "security-dlp",
          tag: "SEGURIDAD & PRIVACIDAD",
          time: "08:45 – 10:00",
          title: "Seguridad por Diseño: Metadata-Only, Cloud DLP e IAM",
          subtitle: "Diseñado para pasar auditorías corporativas de seguridad desde el primer día.",
          notes: "Este es un punto ganador ante arquitectos de seguridad: Privacy Guard impide extraer datos crudos, Cloud DLP convierte hallazgos en Policy Tags de BigQuery, y Google IAP + OAuth 2.0 gobiernan cada petición.",
          type: "grid4",
          cards: [
            { title: "🔒 Regla de Oro Metadata-Only", body: "Módulo 5 (Privacy Guard) prohíbe SELECT de filas crudas sensibles. El LLM solo ve esquemas, conteos, scores y tags DLP.", foot: "privacy_guard.py • 0 PII rows", tone: "tone-red" },
            { title: "🛡️ Cloud DLP → Policy Tags", body: "Escanea emails, DNI, tarjetas y teléfonos con tmpl_pii_latam_standard y aplica Dynamic Data Masking en BigQuery.", foot: "dlp_scanner.py + policy_tagger.py", tone: "tone-yellow" },
            { title: "🪪 OAuth 2.0 + Google IAP", body: "Autenticación corporativa Google Workspace y validación perimetral mediante X-Goog-Authenticated-User-Email.", foot: "setup_iap_and_custom_audiences.sh", tone: "tone-blue" },
            { title: "🗝️ IAM de Menor Privilegio", body: "Service Account dedicada con roles acotados: datastore.user, datacatalog.admin, dataplex.admin, dlp.admin y run.invoker.", foot: "CSP estricta + X-Frame-Options", tone: "tone-green" }
          ],
          bannerTitle: "✅ Política de Cero Egress Multi-Cloud",
          bannerBody: "Al gobernar MySQL externo, Cloud SQL, AWS o Azure mediante pushdown estadístico, los datos sensibles permanecen en origen y nunca cruzan hacia el plano del agente."
        },
        {
          id: "looker-rag",
          tag: "SEMÁNTICA & IA/RAG",
          time: "10:00 – 11:15",
          title: "Capa Semántica Looker (.lkml) y Certificación para IA / RAG",
          subtitle: "Dos garantías clave: una sola verdad para BI (Módulo 8) y datasets confiables para GenAI (Módulo 6).",
          notes: "Muestra cómo conectamos gobierno con resultados de negocio: eliminamos métricas duplicadas generando código LookML gobernado y bloqueamos datasets sucios o con PII sin enmascarar antes de entrar a un pipeline RAG.",
          type: "twoColumns",
          cards: [
            {
              title: "📊 Módulo 8: Gobernanza Semántica Looker",
              tone: "tone-purple",
              items: [
                "Catálogo oficial de KPIs: Gross Revenue, Margen Neto (%) y Churn Rate.",
                "Generación automática de vistas y modelos LookML (.view.lkml) desde BigQuery Gold.",
                "Trazabilidad completa: Métrica de Negocio → SQL LookML → Tabla BigQuery → Data Steward.",
                "Exclusión automática de dimensiones PII en explores abiertos."
              ],
              foot: "modulos/modulo8_looker_semantic_governance"
            },
            {
              title: "🧠 Módulo 6: Data Stewards & AI Readiness",
              tone: "tone-blue",
              items: [
                "Matriz RACI corporativa y asignación explícita de Data Owners por dominio.",
                "Glosario de negocio oficial sincronizado con Knowledge Catalog.",
                "Compuerta de certificación LLM/RAG: exige calidad Dataplex + masking DLP activo.",
                "Evita alucinaciones en agentes consumidores causadas por datos obsoletos o ambiguos."
              ],
              foot: "modulos/modulo6_data_stewards_ia"
            }
          ]
        },
        {
          id: "personas",
          tag: "5 PERFILES FIRESTORE",
          time: "11:15 – 12:30",
          title: "5 Perfiles Especializados Persistidos en Firestore Native",
          subtitle: "Un mismo dato gobernado se adapta dinámicamente al rol que inicia sesión o cambia de perfil en vivo.",
          notes: "Explica por qué no hicimos un único chat genérico: un CDO busca ROI, un Steward busca reglas 7D y DLP, un Arquitecto busca linaje y LookML, y un FinOps Admin busca facturación y cuotas.",
          type: "personas",
          personas: [
            { avatar: "👔", tone: "tone-purple", name: "El Estratega (CDO)", email: "cdo@empresa.com", mission: "ROI, monetización segura, scorecard de cumplimiento y capa semántica Looker.", raci: "Accountable: Estrategia & ROI" },
            { avatar: "📋", tone: "tone-red", name: "El Gestor Ágil", email: "governance@empresa.com", mission: "Madurez DMM, comités, matriz RACI y reglas Policy-as-Code (MCP).", raci: "Accountable: RACI & Políticas" },
            { avatar: "🛡️", tone: "tone-green", name: "El Guardián (Steward)", email: "steward@empresa.com", mission: "Calidad Dataplex 7D, escaneos DLP, Policy Tags y certificación RAG.", raci: "Responsible: Calidad & PII" },
            { avatar: "⚙️", tone: "tone-blue", name: "El Arquitecto", email: "architect@empresa.com", mission: "Conectores multi-cloud, linaje end-to-end, LookML y Golden Queries.", raci: "Accountable: Conectores & Linaje" },
            { avatar: "💳", tone: "tone-yellow", name: "Admin FinOps", email: "billing@empresa.com", mission: "Agente BigQuery Billing Export, Cloud Quotas y ahorro FinOps.", raci: "Accountable: Costos & Cuotas" }
          ],
          bannerTitle: "🔥 8 Colecciones Reales en Google Cloud Firestore Native",
          bannerBody: "Usuarios, perfiles de gobierno, conectores híbridos, metadatos de catálogo, reglas de negocio, plantillas DLP, métricas de billing y solicitudes de cuotas sincronizados en tiempo real."
        },
        {
          id: "finops",
          tag: "FINOPS EN VIVO",
          time: "12:30 – 13:30",
          title: "Módulo 9: FinOps Conversacional con BigQuery & Cloud Quotas",
          subtitle: "Gobierno de datos unido al control financiero en tiempo real sobre exportación oficial de facturación GCP.",
          notes: "Destaca los datos reales del módulo 9: conexión en vivo a gcp_billing_export_v1_* con deduplicación streaming, seguimiento de 27 servicios, forecast de fin de mes y monitor proactivo de cuotas en 3 niveles.",
          type: "grid4",
          cards: [
            { title: "📡 BigQuery Billing Live", body: "Conectado vía geminidataanalytics_v1alpha a gobiernodatos.facturacion.gcp_billing_export_v1_* con deduplicación streaming.", foot: "27 servicios monitoreados", tone: "tone-blue" },
            { title: "💵 Telemetría del Ciclo", body: "Seguimiento en vivo de $1,073.03 USD (71.5% de $1,500 USD) y forecast EOM de $1,279.38 USD entre gobiernodatos y agente-newyork.", foot: "Gráficos Vega-Lite / Chart.js", tone: "tone-green" },
            { title: "💡 Optimización & Ahorro", body: "Detección automática de $512.50 USD/mes de ahorro potencial mediante particionamiento BigQuery y políticas lifecycle en Storage.", foot: "Recomendaciones accionables", tone: "tone-yellow" },
            { title: "🚦 Monitor Cloud Quotas 3D", body: "Alertas por umbral (<70% Normal, 70–85% Advertencia, >85% Crítico) y flujo de solicitud de ampliación directamente desde el Hub.", foot: "quota_service.py", tone: "tone-purple" }
          ],
          bannerTitle: "🎯 Impacto Ejecutivo: Un CDO y un CFO hablan el mismo idioma dentro de la misma plataforma."
        },
        {
          id: "demo-deploy",
          tag: "DEMO & DESPLIEGUE",
          time: "13:30 – 14:15",
          title: "Coreografía de Demo en Vivo (2.5 min) & Despliegue Cloud Run",
          subtitle: "Secuencia exacta para demostrar ejecución real en 5 pasos y llevar el Hub a producción con 1 comando.",
          notes: "Si vas a saltar al Live Hub (/), sigue esta coreografía de 5 pasos sin improvisar: MySQL preset -> Discovery -> Drill-Down -27% -> Auto-Remediar -> FinOps Live.",
          type: "demoDeploy",
          steps: [
            { num: "1 • 30s", title: "MySQL + Filtro CSV", body: "Como Arquitecto, carga preset MySQL, prueba TCP en vivo y filtra tablas por CSV." },
            { num: "2 • 30s", title: "Discovery & Masking", body: "Perfila filas/nulos, enmascara PII e indexa activos en Knowledge Catalog." },
            { num: "3 • 40s", title: "Drill-Down -27%", body: "Como Guardián, evalúa reglas y ubica el timeout de pasarela en MX/CO." },
            { num: "4 • 25s", title: "LookML & Auto-Remediar", body: "Muestra métricas LookML y corrige violación Policy-as-Code en 1 clic." },
            { num: "5 • 25s", title: "FinOps BigQuery Live", body: "Cambia a Admin FinOps y consulta gasto por servicio con gráfico en vivo." }
          ],
          deployLabel: "Despliegue Automatizado Todo-en-Uno (Cloud Run + Cloud Build CI/CD + Cloud Run Functions 2nd Gen):",
          deployCmd: "./auto_deploy_cloud_run.sh gobierno-datos-agent TU_PROYECTO_GCP us-central1"
        },
        {
          id: "closing-qa",
          tag: "CIERRE & Q&A",
          time: "14:15 – 15:00",
          title: "Por Qué Ganamos TechWise & Banco de Preguntas del Jurado",
          subtitle: "4 diferenciadores contundentes + respuestas preparadas de 30 segundos (haz clic en cada pregunta).",
          notes: "Cierra con seguridad: recuerda los 4 pilares (Ejecución real en GCP, Economía Metadata-Only, IA/RAG confiable y FinOps integrado) e invita al jurado a probar el Live Hub.",
          type: "closing",
          winners: [
            { title: "1. Ejecución Real en GCP", body: "BigQuery, Dataplex DataScans, Cloud DLP, Knowledge Catalog, Firestore Native y Cloud Run reales.", tone: "tone-blue" },
            { title: "2. Economía Multi-Cloud", body: "Gobernanza Metadata-Only sobre AWS, Azure, MySQL y PostgreSQL con cero egress.", tone: "tone-green" },
            { title: "3. IA / RAG Confiable", body: "Compuerta de calidad 7D + Policy Tags antes de alimentar modelos generativos.", tone: "tone-yellow" },
            { title: "4. Gobierno + FinOps", body: "Único hub que une cumplimiento de datos con control real de costos y cuotas.", tone: "tone-purple" }
          ],
          qa: [
            { q: "¿Cómo evitan alucinaciones o fuga de PII en el agente?", a: "Doble barrera: Privacy Guard (M5) prohíbe consultar datos crudos y el Core Agent Brain fuerza 6 pasos auditados con Cloud DLP, Dataplex y Policy Tags." },
            { q: "¿Qué pasa con los costos de egress en AWS, Azure u On-Prem?", a: "El conector factory ejecuta pushdown estadístico en origen; solo viajan metadatos ligeros y scores, manteniendo el egress prácticamente en cero." },
            { q: "¿Es productivo hoy? ¿Cómo escala a 50,000 tablas?", a: "Backend FastAPI modular en Cloud Run auto-escalable, escaneos asíncronos en Dataplex/DLP, 8 colecciones Firestore Native y filtrado por lista/CSV." },
            { q: "¿Cómo justifican el ROI ante un CDO o CFO?", a: "Automatiza documentación, Policy Tags y LookML en segundos, mitiga multas GDPR/CCPA y detecta ahorros FinOps ($512.50 USD/mes en el ciclo evaluado)." }
          ]
        }
      ]
    },
    en: {
      pageTitle: "TechWise Slides (ES/EN) | Agentic Data Governance Hub",
      brandKicker: "TECHWISE DECK • GOOGLE CLOUD",
      brandTitle: "Agentic Data Governance Hub",
      notesOn: "🎤 Notes: ON",
      notesOff: "🎤 Notes: OFF",
      notesTitle: "🎤 Speaker Notes",
      overviewLabel: "⊞ Index",
      overviewTitle: "TechWise Presentation Map (12 Slides)",
      pitchLink: "📄 Brief",
      hubLink: "🚀 Live Hub",
      kbdHint: "← / → Navigate • N Notes • O Index • F Fullscreen",
      prevBtn: "← Previous",
      nextBtn: "Next →",
      slides: [
        {
          id: "cover",
          tag: "TITLE SLIDE",
          time: "00:00 – 01:00",
          title: "Agentic Data Governance Hub v3.6.0",
          subtitle: "From passive data catalogs to an autonomous multi-cloud governance agent on Google Cloud — with zero sensitive data movement.",
          notes: "Open strong: traditional data catalogs die stale. We built an Agentic Governance Hub on Google Cloud that executes real governance (7D quality, DLP, lineage, LookML, and FinOps) strictly on metadata.",
          type: "cover",
          badge: "GOOGLE CLOUD • TECHWISE DEFENSE • METADATA-ONLY",
          headline: "Autonomous, Multi-Cloud Data Governance — Secure by Design",
          lead: "Orchestrates Knowledge Catalog, Dataplex, Cloud DLP, Data Lineage, Looker Semantic Layer, and BigQuery FinOps through one natural-language control plane.",
          chips: ["Cloud Run + FastAPI", "Firestore Native (8 cols)", "BigQuery + Dataplex", "Cloud DLP / SDP", "LookML + MCP"],
          kpis: [
            { num: "9", label: "Integrated Autonomous Modules", tone: "tone-blue" },
            { num: "7", label: "Dataplex MDM Quality Dimensions", tone: "tone-green" },
            { num: "5", label: "Firestore Governance Personas", tone: "tone-yellow" },
            { num: "0", label: "Raw PII Rows Exposed", tone: "tone-red" }
          ]
        },
        {
          id: "problem-solution",
          tag: "PROBLEM VS SOLUTION",
          time: "01:00 – 02:15",
          title: "Why Traditional Catalogs Fail in Hybrid Enterprises",
          subtitle: "Comparing the 5 structural pain points of passive governance against our agentic execution on Google Cloud.",
          notes: "Highlight the paradigm shift from passive documentation to autonomous execution: our agent detects PII, enforces Policy Tags, drills down into -27% sales drops, and tracks live FinOps spend.",
          type: "compare",
          leftTitle: "❌ Traditional Passive Governance",
          leftItems: [
            "Stale data catalogs that turn obsolete because manual curation never scales.",
            "Disconnected silos across GCP, AWS, Azure, On-Prem MySQL/PostgreSQL, and SaaS.",
            "Exposed PII/PHI columns lacking automated BigQuery Policy Tags or masking.",
            "Silent business quality drops with zero transaction-level root-cause analysis.",
            "FinOps blind spots: BigQuery cost spikes and quota exhaustion with no visibility."
          ],
          rightTitle: "✅ Agentic Data Governance Hub (GCP)",
          rightItems: [
            "Conversational agent updating descriptions, Golden Queries, and LookML live.",
            "Metadata-Only hybrid connectors: zero data replication and $0 egress cost.",
            "Automated Cloud DLP / SDP scans converted into BigQuery Policy Tags in 1 click.",
            "Dataplex 7D + Business Rules with instant drill-down to the exact failing flow.",
            "Live FinOps Agent wired to BigQuery Billing Export & Cloud Quotas API."
          ]
        },
        {
          id: "architecture",
          tag: "GCP ARCHITECTURE",
          time: "02:15 – 04:00",
          title: "Decoupled Serverless Architecture on Google Cloud",
          subtitle: "Click any component to inspect GCP APIs, least-privilege IAM roles, and TechWise technical rationale.",
          notes: "Walk top-to-bottom: (1) 5-persona pastel experience, (2) Cloud Run + FastAPI + 6-Step Agent Brain, (3) Firestore Native + native GCP governance APIs, (4) Metadata-Only multi-cloud connectors.",
          type: "architecture",
          layers: [
            {
              name: "1. Personas & Experience Layer (Pastel GCP)",
              nodes: [
                {
                  id: "personas",
                  label: "👥 5 RBAC Personas",
                  tone: "tone-purple",
                  kicker: "ROLE-BASED EXPERIENCE",
                  title: "5 Specialized Personas in Firestore Native",
                  desc: "CDO Strategist, Agile Governance Manager, Data Steward Guardian, Lead Architect, and Billing/FinOps Admin — each with tailored tabs, RACI ownership, and prompts.",
                  tags: ["OAuth 2.0", "Google IAP", "Firestore Native"],
                  note: "TechWise Edge: One unified hub aligns business, security, engineering, and FinOps."
                },
                {
                  id: "spa",
                  label: "🖥️ Pastel Web SPA",
                  tone: "tone-blue",
                  kicker: "MODULAR WEB INTERFACE",
                  title: "Lightweight SPA with Google Cloud Pastel Tokens",
                  desc: "HTML5 + modular Vanilla JS featuring live chat, SVG lineage graphs, Vega-Lite/Chart.js visuals, and instant profile switching.",
                  tags: ["Vanilla JS", "Vega-Lite", "No-Cache"],
                  note: "TechWise Edge: Zero heavy client framework bloat; fast startup with strict CSP."
                }
              ]
            },
            {
              name: "2. Serverless Compute & Agentic Brain",
              nodes: [
                {
                  id: "cloudrun",
                  label: "☁️ Cloud Run + Functions 2nd Gen",
                  tone: "tone-blue",
                  kicker: "SERVERLESS RUNTIME",
                  title: "Cloud Run (Docker) & Cloud Build CI/CD",
                  desc: "FastAPI container auto-scaling 0-to-N (2 vCPU / 2 GiB), declarative cloudbuild.yaml pipeline, and main.py adapter for Cloud Run Functions 2nd Gen.",
                  tags: ["run.googleapis.com", "cloudbuild.yaml", "Dockerfile"],
                  note: "TechWise Edge: Scales to zero when idle and bursts smoothly on demand."
                },
                {
                  id: "brain",
                  label: "🤖 Core Agent Brain (6 Steps)",
                  tone: "tone-green",
                  kicker: "MCP ORCHESTRATION",
                  title: "FastAPI + Core Agent Brain & Policy-as-Code",
                  desc: "Intent router (core_agent/agent_brain.py) orchestrating all 9 modules and enforcing a deterministic 6-step auditable output.",
                  tags: ["FastAPI", "agent_brain.py", "MCP Engine"],
                  note: "TechWise Edge: Eliminates structural LLM drift by grounding outputs in live GCP metadata."
                }
              ]
            },
            {
              name: "3. State & Native Google Cloud Engines",
              nodes: [
                {
                  id: "firestore",
                  label: "🔥 Firestore Native (8 Cols)",
                  tone: "tone-yellow",
                  kicker: "REAL-TIME STATE",
                  title: "8 Collections in Firestore Native Mode",
                  desc: "Persists users, governance profiles, hybrid connectors, catalog assets, quality rules, SDP templates, billing metrics, and quota requests.",
                  tags: ["firestore.googleapis.com", "roles/datastore.user"],
                  note: "TechWise Edge: Reproducible seeding and sync via provision_firestore.py."
                },
                {
                  id: "gcp_engines",
                  label: "🛡️ BQ • Dataplex • DLP • KC • Lineage",
                  tone: "tone-red",
                  kicker: "NATIVE GOVERNANCE APIS",
                  title: "Full-Stack Native GCP Governance Orchestration",
                  desc: "Integrates BigQuery Lakehouse, Dataplex DataScans (7D), Cloud DLP/SDP, Knowledge Catalog, and Data Lineage API without proprietary silos.",
                  tags: ["dataplex.googleapis.com", "dlp.googleapis.com", "datacatalog.googleapis.com"],
                  note: "TechWise Edge: Amplifies enterprise Google Cloud APIs with autonomous agent workflows."
                },
                {
                  id: "finops",
                  label: "💳 BQ Conversational Analytics",
                  tone: "tone-purple",
                  kicker: "LIVE FINOPS",
                  title: "Native Billing Export Agent + Cloud Quotas",
                  desc: "Queries live BigQuery billing export (27 services) via geminidataanalytics_v1alpha with streaming deduplication and 3-tier quota alerts.",
                  tags: ["geminidataanalytics_v1alpha", "Cloud Quotas API"],
                  note: "TechWise Edge: Unifies data governance and live cloud spend control in one chat."
                }
              ]
            },
            {
              name: "4. Hybrid & Multi-Cloud Connectors (Metadata-Only)",
              nodes: [
                {
                  id: "multicloud",
                  label: "🔌 MySQL • Cloud SQL • AWS • Azure • SaaS • CSV",
                  tone: "tone-green",
                  kicker: "ZERO DATA MOVEMENT",
                  title: "Pushdown Connector Factory",
                  desc: "Inspects schemas and profiles nulls/PII across Cloud SQL PostgreSQL, external MySQL, AWS Glue/Redshift/S3, Azure Synapse/Purview, SAP/Salesforce, and CSV filters.",
                  tags: ["connector_factory.py", "TCP/JDBC Pushdown", "0 Egress"],
                  note: "TechWise Edge: Honors the Golden Rule — only metadata travels into Knowledge Catalog."
                }
              ]
            }
          ]
        },
        {
          id: "brain-6-steps",
          tag: "AGENT BRAIN",
          time: "04:00 – 05:30",
          title: "Deterministic 6-Step Agent Brain Reasoning",
          subtitle: "Switch scenarios below to show judges how every response enforces live evidence, DLP masking, and safe SQL.",
          notes: "Address the #1 enterprise fear about AI agents — hallucinations. Our Core Agent Brain enforces 6 fixed auditable blocks backed by real Cloud DLP, Dataplex, and Knowledge Catalog calls.",
          type: "simulator",
          scenarios: [
            {
              id: "pii",
              label: "🔒 Audit PII & Policy Tags",
              steps: [
                { title: "1. 📌 Executive Summary", body: "Cloud DLP scan completed: 3 PII columns protected with Dynamic Data Masking.", code: "status: PROTECTED • template: tmpl_pii_latam_standard" },
                { title: "2. 📍 Location & Origin", body: "[GCP / BigQuery] gobiernodatos.governed_data_curated.customer (us-central1).", code: "project: gobiernodatos | dataset: governed_data_curated" },
                { title: "3. 🔒 Sensitivity (DLP)", body: "EMAIL_ADDRESS (HIGH), PHONE_NUMBER (HIGH), NATIONAL_ID (CRITICAL). Zero raw rows.", code: "masking: SAFE.SHA256 / DEFAULT_MASKING_VALUE" },
                { title: "4. 🩺 Dataplex Health", body: "Overall score 96.4% (Completeness 98.1%, Uniqueness 99.5%, Validity 94.0%).", code: "dataplex_scan: SUCCEEDED" },
                { title: "5. 🔗 Quick Lineage", body: "On-Prem PostgreSQL → Bronze Raw → Curated Customer → Looker Revenue.", code: "lineage_hops: 4 | downstream_assets: 3" },
                { title: "6. 💡 Safe Golden Query", body: "Pre-audited SQL with active PII masking for safe analytics.", code: "SELECT customer_id, SAFE.SHA256(email) AS email_hash FROM governed_data_curated.customer;" }
              ]
            },
            {
              id: "quality",
              label: "🩺 7D Quality & Drill-Down (-27%)",
              steps: [
                { title: "1. 📌 Executive Summary", body: "Critical Business Quality alert: abnormal -27% sales drop vs. historical baseline (15% threshold).", code: "rule: abnormal_sales_drop | delta: -27.0%" },
                { title: "2. 📍 Location & Origin", body: "[MySQL Online] bdcomercial2.pedidos_ecommerce indexed in Knowledge Catalog.", code: "source: external_mysql | sync: Metadata-Only" },
                { title: "3. 🔒 Sensitivity (DLP)", body: "Customer email masked automatically prior to operational anomaly inspection.", code: "pii_exposure: 0 rows leaked" },
                { title: "4. 🩺 Root Cause (7D)", body: "Freshness impacted in MX & CO. Root cause: Payment gateway webhook timeout.", code: "root_cause: Payment Gateway Webhook Timeout" },
                { title: "5. 🔗 Downstream Lineage", body: "MySQL pedidos_ecommerce → Staging → Sales Datamart → CDO Executive Dashboard.", code: "impacted_dashboards: 2" },
                { title: "6. 💡 Next Step & Steward", body: "Auto-routed to Lucía Morales (steward@empresa.com) with 1-click remediation.", code: "owner: Lucía Morales | action: AUTO_REMEDIATE_READY" }
              ]
            },
            {
              id: "lookml",
              label: "📊 LookML Semantic Layer",
              steps: [
                { title: "1. 📌 Executive Summary", body: "LookML view and certified official metrics auto-generated for the customer financial domain.", code: "artifact: resumen_financiero_clientes.view.lkml" },
                { title: "2. 📍 Location & Origin", body: "[GCP / BigQuery] gobiernodatos.lab02_gold_governed.resumen_financiero_clientes.", code: "layer: Gold Governed" },
                { title: "3. 🔒 Sensitivity (DLP)", body: "PII columns excluded from public explores; only certified aggregate measures exposed.", code: "measures: gross_revenue, net_margin_pct, churn_rate" },
                { title: "4. 🩺 Gold Certification", body: "Dataplex quality 98.7%: dataset certified for enterprise BI and AI/RAG.", code: "ai_rag_certified: true" },
                { title: "5. 🔗 Certified Lineage", body: "ecommerce.events → BigQuery Gold → Looker Studio / Semantic Layer.", code: "certified_by: Elena Rostova (CDO)" },
                { title: "6. 💡 Generated LookML", body: "Governed LookML code ready for GitOps version control.", code: "measure: gross_revenue { type: sum; sql: ${TABLE}.sale_price;; }" }
              ]
            },
            {
              id: "finops",
              label: "💳 Live FinOps & Billing",
              steps: [
                { title: "1. 📌 Executive Summary", body: "Live 2026-08 cycle (27 services): $1,073.03 USD cumulative spend (71.5% of $1,500 USD budget).", code: "forecast_eom: $1,279.38 USD | status: HEALTHY" },
                { title: "2. 📍 Location & Origin", body: "[BigQuery Billing Export] gobiernodatos.facturacion.gcp_billing_export_v1_*.", code: "api: geminidataanalytics_v1alpha" },
                { title: "3. 🔒 RBAC Access", body: "Restricted to FinOps Admin (billing@empresa.com) via Google IAP / OAuth 2.0.", code: "rbac: administrador_billing" },
                { title: "4. 🩺 3-Tier Quotas", body: "Continuous monitor <70% Normal, 70–85% Warning, >85% Critical (Cloud Quotas API).", code: "quota_alerts: proactive" },
                { title: "5. 🔗 Cost Breakdown", body: "gobiernodatos (69.3%) & agente-newyork (30.7%). Top: BigQuery, Storage, Compute.", code: "dedup_mode: streaming_export" },
                { title: "6. 💡 Detected Savings", body: "$512.50 USD/mo potential savings via BigQuery partitioning and GCS lifecycle rules.", code: "potential_savings: $512.50 USD/mo" }
              ]
            }
          ]
        },
        {
          id: "modules",
          tag: "9 MODULES",
          time: "05:30 – 07:30",
          title: "The 9 Autonomous Enterprise Governance Modules",
          subtitle: "Decoupled Python/FastAPI modules — each with its own native Google Cloud adapter, REST API, and persistence.",
          notes: "Use the category filters during Q&A. Emphasize that M1–M9 form a complete lifecycle from catalog & PII protection to 7D quality, RAG readiness, LookML, and FinOps.",
          type: "modules",
          filters: [
            { id: "all", label: "All (9)" },
            { id: "catalog", label: "Catalog & Semantics" },
            { id: "security", label: "Security & PII" },
            { id: "quality", label: "Quality & Lineage" },
            { id: "finops", label: "FinOps & MCP" }
          ],
          modules: [
            { code: "M1", cat: "catalog", tone: "tone-blue", api: "Knowledge Catalog", name: "Active Catalog & Context Graph", desc: "Multi-cloud semantic search, conversational metadata edits, and Golden Queries.", proof: "/api/catalog/search" },
            { code: "M2", cat: "security", tone: "tone-red", api: "Cloud DLP / SDP", name: "PII Classification & Policy Tags", desc: "Automated PII discovery converted dynamically to BigQuery Policy Tags.", proof: "tmpl_pii_latam_standard" },
            { code: "M3", cat: "quality", tone: "tone-green", api: "Dataplex DQ", name: "7D Quality & Business Rules", desc: "7 MDM dimensions + dynamic thresholds with transaction-level drill-down.", proof: "Catches -27% sales drop" },
            { code: "M4", cat: "quality", tone: "tone-blue", api: "Data Lineage API", name: "End-to-End Lineage & Impact", desc: "Interactive SVG lineage graphs from source DBs to Looker KPIs.", proof: "/api/lineage/graph" },
            { code: "M5", cat: "security", tone: "tone-red", api: "Privacy Guard", name: "Metadata-Only Compliance", desc: "Blocks raw sensitive row extraction; surfaces only metadata and DLP risk.", proof: "0 raw PII rows exposed" },
            { code: "M6", cat: "catalog", tone: "tone-purple", api: "AI Readiness", name: "Data Stewards & RAG Gate", desc: "Data Owners, business glossary, RACI matrix, and LLM/RAG certification.", proof: "AI/RAG readiness gate" },
            { code: "M7", cat: "finops", tone: "tone-yellow", api: "MCP Server", name: "Policy-as-Code & Remediation", desc: "JSON/YAML policies, AI YAML generator, scorecard (0–100%), 1-click fix.", proof: "1-click auto-remediation" },
            { code: "M8", cat: "catalog", tone: "tone-purple", api: "Looker / LookML", name: "Looker Semantic Governance", desc: "Official KPI catalog (Revenue, Margin, Churn) and .lkml view generator.", proof: ".view.lkml generator" },
            { code: "M9", cat: "finops", tone: "tone-green", api: "BQ Billing + Quotas", name: "Live GCP Billing & FinOps", desc: "Live billing export chat (27 services), deduplication, 3-tier quota alerts.", proof: "geminidataanalytics_v1alpha" }
          ]
        },
        {
          id: "quality-7d",
          tag: "7D QUALITY + DRILL-DOWN",
          time: "07:30 – 08:45",
          title: "7 Dataplex Quality Dimensions + Live Case (-27% Sales Drop)",
          subtitle: "Beyond null counts: connecting executive business thresholds directly to technical root causes.",
          notes: "Bridge engineering and business value: we continuously evaluate all 7 MDM dimensions in Dataplex, plus dynamic business rules (15% threshold) that pinpoint exact MX/CO webhook timeouts.",
          type: "quality",
          dimensions: [
            { title: "1. Completeness", body: "Zero unexpected nulls in mandatory fields (email, account).", tone: "tone-blue" },
            { title: "2. Uniqueness", body: "No duplicate master entities or National/Tax IDs.", tone: "tone-green" },
            { title: "3. Validity", body: "Strict regex & domain format checks (email, 13-digit ID).", tone: "tone-yellow" },
            { title: "4. Consistency", body: "Cross-system agreement across SAP, CRM, and BigQuery.", tone: "tone-purple" },
            { title: "5. Accuracy", body: "Amounts and entities reflect operational business truth.", tone: "tone-blue" },
            { title: "6. Integrity", body: "Referential parent-child integrity across domains.", tone: "tone-green" },
            { title: "7. Timeliness / SLA", body: "Freshness inside SLA windows (instant drop alerts).", tone: "tone-red" }
          ],
          bannerTitle: "🚨 Live Demo Case: Abnormal Sales Volume Drop (-27%)",
          bannerBody: "Business rule configured with a dynamic 15% threshold over external MySQL (bdcomercial2.pedidos_ecommerce). The agent drills down into MX and CO transactions and pinpoints the root cause: Payment gateway webhook timeout.",
          bannerTag: "Dataplex DataScan + business_quality_rules.py"
        },
        {
          id: "security-dlp",
          tag: "SECURITY & PRIVACY",
          time: "08:45 – 10:00",
          title: "Security by Design: Metadata-Only, Cloud DLP & Least-Privilege IAM",
          subtitle: "Engineered to pass enterprise security reviews from day one.",
          notes: "A major differentiator for security architects: Privacy Guard forbids raw row extraction, Cloud DLP automates BigQuery Policy Tags, and Google IAP + OAuth 2.0 protect every API route.",
          type: "grid4",
          cards: [
            { title: "🔒 Metadata-Only Golden Rule", body: "Module 5 (Privacy Guard) blocks raw sensitive SELECTs. The agent inspects only schemas, statistical profiles, and DLP risk tags.", foot: "privacy_guard.py • 0 PII rows", tone: "tone-red" },
            { title: "🛡️ Cloud DLP → Policy Tags", body: "Scans emails, national IDs, cards, and phones via tmpl_pii_latam_standard and enforces BigQuery Dynamic Data Masking.", foot: "dlp_scanner.py + policy_tagger.py", tone: "tone-yellow" },
            { title: "🪪 OAuth 2.0 + Google IAP", body: "Corporate Google Workspace login and perimeter identity verification via X-Goog-Authenticated-User-Email.", foot: "setup_iap_and_custom_audiences.sh", tone: "tone-blue" },
            { title: "🗝️ Least-Privilege IAM", body: "Scoped Service Account roles: datastore.user, datacatalog.admin, dataplex.admin, dlp.admin, and run.invoker.", foot: "Strict CSP + X-Frame-Options", tone: "tone-green" }
          ],
          bannerTitle: "✅ Zero Multi-Cloud Egress Policy",
          bannerBody: "When governing external MySQL, Cloud SQL, AWS, or Azure via pushdown profiling, sensitive records never leave their origin boundary."
        },
        {
          id: "looker-rag",
          tag: "SEMANTICS & AI/RAG",
          time: "10:00 – 11:15",
          title: "Looker Semantic Layer (.lkml) & Trustworthy AI / RAG Gate",
          subtitle: "Two critical enterprise guarantees: a single source of KPI truth (Module 8) and LLM-safe datasets (Module 6).",
          notes: "Show how governance drives business outcomes: we eliminate conflicting KPIs by generating governed LookML code and block uncertified/unmasked tables from entering enterprise RAG pipelines.",
          type: "twoColumns",
          cards: [
            {
              title: "📊 Module 8: Looker Semantic Governance",
              tone: "tone-purple",
              items: [
                "Official KPI catalog: Gross Revenue, Net Margin %, and Churn Rate.",
                "Automated LookML (.view.lkml) view generation from BigQuery Gold tables.",
                "End-to-end trace: Business KPI → LookML SQL → BigQuery Table → Data Steward.",
                "Automatic exclusion of raw PII dimensions from public explores."
              ],
              foot: "modulos/modulo8_looker_semantic_governance"
            },
            {
              title: "🧠 Module 6: Data Stewards & AI Readiness",
              tone: "tone-blue",
              items: [
                "Enterprise RACI matrix and explicit Data Owner accountability per domain.",
                "Official business glossary synchronized with Knowledge Catalog.",
                "LLM/RAG certification gate requiring Dataplex 7D pass + active DLP masking.",
                "Prevents downstream AI hallucinations caused by stale or unverified tables."
              ],
              foot: "modulos/modulo6_data_stewards_ia"
            }
          ]
        },
        {
          id: "personas",
          tag: "5 FIRESTORE PERSONAS",
          time: "11:15 – 12:30",
          title: "5 Specialized Personas Persisted in Firestore Native",
          subtitle: "The same governed data asset adapts dynamically to whichever role logs in or switches workspace live.",
          notes: "Explain why we avoided a one-size-fits-all chat box: CDOs care about ROI, Stewards care about 7D quality and DLP, Architects care about lineage and LookML, and FinOps Admins care about spend and quotas.",
          type: "personas",
          personas: [
            { avatar: "👔", tone: "tone-purple", name: "Strategist (CDO)", email: "cdo@empresa.com", mission: "ROI, safe monetization, compliance scorecard, and Looker semantic KPIs.", raci: "Accountable: Strategy & ROI" },
            { avatar: "📋", tone: "tone-red", name: "Agile Manager", email: "governance@empresa.com", mission: "DMM maturity diagnosis, committees, RACI matrix, and Policy-as-Code.", raci: "Accountable: RACI & Policies" },
            { avatar: "🛡️", tone: "tone-green", name: "Data Guardian", email: "steward@empresa.com", mission: "Dataplex 7D quality, Cloud DLP scans, Policy Tags, and RAG certification.", raci: "Responsible: Quality & PII" },
            { avatar: "⚙️", tone: "tone-blue", name: "Lead Architect", email: "architect@empresa.com", mission: "Multi-cloud connectors, end-to-end lineage, LookML, and Golden SQL.", raci: "Accountable: Connectors & Lineage" },
            { avatar: "💳", tone: "tone-yellow", name: "FinOps Admin", email: "billing@empresa.com", mission: "Native BigQuery Billing Agent, Cloud Quotas, and spend optimization.", raci: "Accountable: Spend & Quotas" }
          ],
          bannerTitle: "🔥 8 Live Collections in Google Cloud Firestore Native",
          bannerBody: "Users, governance profiles, hybrid connectors, catalog metadata, business rules, DLP templates, billing summaries, and quota requests synchronized in real time."
        },
        {
          id: "finops",
          tag: "LIVE FINOPS",
          time: "12:30 – 13:30",
          title: "Module 9: Live Conversational FinOps (BigQuery + Cloud Quotas)",
          subtitle: "Unifying data governance with real-time financial control over official GCP BigQuery Billing Export.",
          notes: "Highlight real Module 9 telemetry: live connection to gcp_billing_export_v1_* with streaming deduplication, 27 services tracked, EOM forecast, and 3-tier proactive Cloud Quotas monitoring.",
          type: "grid4",
          cards: [
            { title: "📡 BigQuery Billing Live", body: "Connected via geminidataanalytics_v1alpha to gobiernodatos.facturacion.gcp_billing_export_v1_* with streaming deduplication.", foot: "27 GCP services tracked", tone: "tone-blue" },
            { title: "💵 Live Cycle Telemetry", body: "Tracks $1,073.03 USD (71.5% of $1,500 USD budget) and $1,279.38 USD EOM forecast across gobiernodatos & agente-newyork.", foot: "Vega-Lite / Chart.js visuals", tone: "tone-green" },
            { title: "💡 Actionable Savings", body: "Automatically surfaces $512.50 USD/mo potential savings via BigQuery table partitioning and GCS lifecycle rules.", foot: "FinOps optimization", tone: "tone-yellow" },
            { title: "🚦 3-Tier Cloud Quotas", body: "Threshold alerts (<70% Normal, 70–85% Warning, >85% Critical) with integrated quota increase request workflow.", foot: "quota_service.py", tone: "tone-purple" }
          ],
          bannerTitle: "🎯 Executive Impact: CDOs and CFOs collaborate in the exact same governed workspace."
        },
        {
          id: "demo-deploy",
          tag: "LIVE DEMO & DEPLOY",
          time: "13:30 – 14:15",
          title: "2.5-Minute Live Demo Choreography & Cloud Run Deployment",
          subtitle: "Exact 5-step click sequence for live jury proof plus 1-command automated GCP production deployment.",
          notes: "When switching to the Live Hub (/), execute this crisp 5-step sequence: MySQL preset -> Discovery -> -27% Drill-Down -> 1-Click Auto-Remediate -> Live FinOps chat.",
          type: "demoDeploy",
          steps: [
            { num: "1 • 30s", title: "MySQL + CSV Filter", body: "As Architect, load MySQL preset, run live TCP test, and filter tables via CSV." },
            { num: "2 • 30s", title: "Discovery & Masking", body: "Profile rows/nulls, mask PII, and index assets into Knowledge Catalog." },
            { num: "3 • 40s", title: "-27% Drill-Down", body: "As Guardian, run business rules and pinpoint the MX/CO webhook timeout." },
            { num: "4 • 25s", title: "LookML & Auto-Fix", body: "Inspect certified LookML KPIs and trigger 1-click ⚡ Auto-Remediate." },
            { num: "5 • 25s", title: "Live FinOps Chat", body: "Switch to FinOps Admin and query real GCP spend by service with live chart." }
          ],
          deployLabel: "All-in-One Reproducible Deployment (Cloud Run + Cloud Build CI/CD + Cloud Run Functions 2nd Gen):",
          deployCmd: "./auto_deploy_cloud_run.sh gobierno-datos-agent YOUR_GCP_PROJECT us-central1"
        },
        {
          id: "closing-qa",
          tag: "CLOSING & Q&A",
          time: "14:15 – 15:00",
          title: "Why We Win TechWise & Judge Q&A Battle Cards",
          subtitle: "4 decisive differentiators + 30-second battle-tested answers (click any card to expand).",
          notes: "Close with confidence: recap the 4 winning pillars (Real GCP execution, Metadata-Only economics, Trustworthy AI/RAG, and Unified Governance + FinOps) and invite judges to the Live Hub.",
          type: "closing",
          winners: [
            { title: "1. Real GCP Execution", body: "Live BigQuery, Dataplex DataScans, Cloud DLP, Knowledge Catalog, Firestore Native, and Cloud Run.", tone: "tone-blue" },
            { title: "2. Multi-Cloud Economics", body: "Metadata-Only governance across AWS, Azure, MySQL, and PostgreSQL with zero egress.", tone: "tone-green" },
            { title: "3. Trustworthy AI / RAG", body: "7D quality gates + Policy Tags before any dataset feeds generative AI models.", tone: "tone-yellow" },
            { title: "4. Governance + FinOps", body: "Unifies compliance with live BigQuery spend tracking and Cloud Quotas.", tone: "tone-purple" }
          ],
          qa: [
            { q: "How do you prevent LLM hallucinations or customer PII leaks?", a: "Two deterministic guardrails: Privacy Guard (M5) blocks raw row queries and Core Agent Brain enforces 6 auditable steps backed by Cloud DLP, Dataplex, and Policy Tags." },
            { q: "What about egress costs across AWS, Azure, or On-Prem?", a: "Connector Factory pushes schema profiling down to the source engine; only lightweight metadata and scores sync to GCP — keeping egress near zero." },
            { q: "Is this production-ready and scalable to 50,000 tables?", a: "Modular FastAPI on auto-scaling Cloud Run, async Dataplex/DLP scans, 8 Firestore Native collections, and selective list/CSV domain onboarding." },
            { q: "How do you prove ROI to a CDO or CFO?", a: "Automates stewardship docs, Policy Tags, and LookML in seconds, mitigates GDPR/CCPA risk, and flags FinOps savings ($512.50 USD/mo in the tracked cycle)." }
          ]
        }
      ]
    }
  };

  /* ========================================================================
     RENDERERS (SAFE DOM ONLY — NO innerHTML)
     ======================================================================== */

  function renderAll() {
    var d = DECK[state.lang];
    var slide = d.slides[state.slideIdx];

    document.documentElement.lang = state.lang;
    document.title = d.pageTitle;

    setText("ui-brand-kicker", d.brandKicker);
    setText("ui-brand-title", d.brandTitle);
    setText("ui-notes-label", state.notesVisible ? d.notesOn : d.notesOff);
    setText("ui-notes-title", d.notesTitle);
    setText("ui-overview-label", d.overviewLabel);
    setText("overview-modal-title", d.overviewTitle);
    setText("ui-pitch-link", d.pitchLink);
    setText("ui-hub-link", d.hubLink);
    setText("ui-kbd-hint", d.kbdHint);
    setText("btn-footer-prev", d.prevBtn);
    setText("btn-footer-next", d.nextBtn);

    document.getElementById("btn-lang-es").classList.toggle("active", state.lang === "es");
    document.getElementById("btn-lang-en").classList.toggle("active", state.lang === "en");

    renderDots(d);
    renderSlideHeaderAndChrome(d, slide);
    renderSlideBody(d, slide);
    renderNotes(slide);
    renderOverviewGrid(d);
    updateTimerUI();
  }

  function renderDots(d) {
    var dotsEl = document.getElementById("slide-dots");
    dotsEl.replaceChildren();
    d.slides.forEach(function (sl, idx) {
      var dot = el("button", "slide-dot" + (idx === state.slideIdx ? " active" : ""));
      dot.setAttribute("type", "button");
      dot.setAttribute("role", "tab");
      dot.setAttribute("aria-selected", String(idx === state.slideIdx));
      dot.setAttribute("aria-label", "Slide " + (idx + 1) + ": " + sl.title);
      dot.setAttribute("title", (idx + 1) + ". " + sl.title);
      dot.addEventListener("click", function () {
        goToSlide(idx);
      });
      dotsEl.appendChild(dot);
    });
  }

  function renderSlideHeaderAndChrome(d, slide) {
    var numStr = (state.slideIdx + 1 < 10 ? "0" : "") + (state.slideIdx + 1);
    setText("slide-num-pill", "SLIDE " + numStr + " / " + TOTAL_SLIDES);
    setText("slide-time-pill", slide.time);
    setText("slide-tag-pill", slide.tag);
    setText("slide-title", slide.title);
    setText("slide-subtitle", slide.subtitle);
    setText("footer-slide-label", slide.tag + " — " + slide.title);
    setText("footer-counter", (state.slideIdx + 1) + " / " + TOTAL_SLIDES);

    var pct = ((state.slideIdx + 1) / TOTAL_SLIDES) * 100;
    document.getElementById("deck-progress-fill").style.width = pct.toFixed(2) + "%";

    var atStart = state.slideIdx === 0;
    var atEnd = state.slideIdx === TOTAL_SLIDES - 1;
    document.getElementById("btn-prev").disabled = atStart;
    document.getElementById("btn-footer-prev").disabled = atStart;
    document.getElementById("btn-next").disabled = atEnd;
    document.getElementById("btn-footer-next").disabled = atEnd;

    // Retrigger subtle slide transition
    var canvas = document.getElementById("slide-canvas");
    canvas.style.animation = "none";
    void canvas.offsetWidth;
    canvas.style.animation = "";
  }

  function renderNotes(slide) {
    var drawer = document.getElementById("notes-drawer");
    drawer.classList.toggle("collapsed", !state.notesVisible);
    setText("notes-time-budget", "⏱ " + slide.time);
    setText("notes-text", slide.notes);
  }

  function renderSlideBody(d, slide) {
    var body = document.getElementById("slide-body");
    body.replaceChildren();

    if (slide.type === "cover") {
      renderCoverSlide(body, slide);
    } else if (slide.type === "compare") {
      renderCompareSlide(body, slide);
    } else if (slide.type === "architecture") {
      renderArchitectureSlide(body, slide);
    } else if (slide.type === "simulator") {
      renderSimulatorSlide(body, slide);
    } else if (slide.type === "modules") {
      renderModulesSlide(body, slide);
    } else if (slide.type === "quality") {
      renderQualitySlide(body, slide);
    } else if (slide.type === "grid4") {
      renderGrid4Slide(body, slide);
    } else if (slide.type === "twoColumns") {
      renderTwoColumnsSlide(body, slide);
    } else if (slide.type === "personas") {
      renderPersonasSlide(body, slide);
    } else if (slide.type === "demoDeploy") {
      renderDemoDeploySlide(body, slide);
    } else if (slide.type === "closing") {
      renderClosingSlide(body, slide);
    }
  }

  function renderCoverSlide(body, slide) {
    var wrap = el("div", "cover-hero");
    var left = el("div");
    left.appendChild(el("div", "cover-badge", slide.badge));
    left.appendChild(el("h2", "cover-headline", slide.headline));
    left.appendChild(el("p", "cover-lead", slide.lead));

    var chips = el("div", "cover-chips");
    slide.chips.forEach(function (ch) {
      chips.appendChild(el("span", "mono-chip", ch));
    });
    left.appendChild(chips);

    var right = el("div", "kpi-grid-2x2");
    slide.kpis.forEach(function (k) {
      var tile = el("div", "kpi-tile " + k.tone);
      tile.appendChild(el("div", "kpi-num", k.num));
      tile.appendChild(el("div", "kpi-label", k.label));
      right.appendChild(tile);
    });

    wrap.appendChild(left);
    wrap.appendChild(right);
    body.appendChild(wrap);
  }

  function renderCompareSlide(body, slide) {
    var split = el("div", "compare-split");

    var left = el("div", "split-card problem");
    left.appendChild(el("h3", "split-title", slide.leftTitle));
    var leftUl = el("ul", "clean-list");
    slide.leftItems.forEach(function (txt) {
      leftUl.appendChild(el("li", "", "• " + txt));
    });
    left.appendChild(leftUl);

    var right = el("div", "split-card solution");
    right.appendChild(el("h3", "split-title", slide.rightTitle));
    var rightUl = el("ul", "clean-list");
    slide.rightItems.forEach(function (txt) {
      rightUl.appendChild(el("li", "", "✓ " + txt));
    });
    right.appendChild(rightUl);

    split.appendChild(left);
    split.appendChild(right);
    body.appendChild(split);
  }

  function renderArchitectureSlide(body, slide) {
    var split = el("div", "arch-split");
    var stack = el("div", "arch-stack");
    var selectedNode = null;

    slide.layers.forEach(function (layer) {
      var layerBox = el("div", "arch-layer");
      layerBox.appendChild(el("div", "arch-layer-title", layer.name));
      var nodesWrap = el("div", "arch-nodes");

      layer.nodes.forEach(function (node) {
        var btn = el("button", "arch-btn " + node.tone, node.label);
        btn.setAttribute("type", "button");
        if (node.id === state.activeArchId) {
          btn.classList.add("selected");
          selectedNode = node;
        }
        btn.addEventListener("click", function () {
          state.activeArchId = node.id;
          renderSlideBody(DECK[state.lang], slide);
        });
        nodesWrap.appendChild(btn);
      });

      layerBox.appendChild(nodesWrap);
      stack.appendChild(layerBox);
    });

    if (!selectedNode) {
      selectedNode = slide.layers[0].nodes[0];
    }

    var detail = el("aside", "arch-detail-card");
    detail.appendChild(el("div", "detail-kicker", selectedNode.kicker));
    detail.appendChild(el("h3", "detail-title", selectedNode.title));
    detail.appendChild(el("p", "detail-desc", selectedNode.desc));

    var tags = el("div", "detail-tags");
    selectedNode.tags.forEach(function (tg) {
      tags.appendChild(el("span", "mono-chip", tg));
    });
    detail.appendChild(tags);
    detail.appendChild(el("div", "detail-note", selectedNode.note));

    split.appendChild(stack);
    split.appendChild(detail);
    body.appendChild(split);
  }

  function renderSimulatorSlide(body, slide) {
    var tabs = el("div", "sim-tabs");
    var activeSc = slide.scenarios[0];

    slide.scenarios.forEach(function (sc) {
      var btn = el("button", "sim-tab-btn", sc.label);
      btn.setAttribute("type", "button");
      if (sc.id === state.activeSimId) {
        btn.classList.add("active");
        activeSc = sc;
      }
      btn.addEventListener("click", function () {
        state.activeSimId = sc.id;
        renderSlideBody(DECK[state.lang], slide);
      });
      tabs.appendChild(btn);
    });

    var grid = el("div", "steps-3x2");
    activeSc.steps.forEach(function (st) {
      var card = el("div", "step-card");
      card.appendChild(el("div", "step-card-title", st.title));
      card.appendChild(el("p", "step-card-body", st.body));
      card.appendChild(el("pre", "step-card-code", st.code));
      grid.appendChild(card);
    });

    body.appendChild(tabs);
    body.appendChild(grid);
  }

  function renderModulesSlide(body, slide) {
    var filters = el("div", "filter-pills");
    slide.filters.forEach(function (f) {
      var btn = el("button", "filter-pill" + (f.id === state.activeModFilter ? " active" : ""), f.label);
      btn.setAttribute("type", "button");
      btn.addEventListener("click", function () {
        state.activeModFilter = f.id;
        renderSlideBody(DECK[state.lang], slide);
      });
      filters.appendChild(btn);
    });

    var grid = el("div", "grid-3x3");
    slide.modules.forEach(function (m) {
      if (state.activeModFilter !== "all" && m.cat !== state.activeModFilter) {
        return;
      }
      var card = el("article", "mod-tile " + m.tone);
      var top = el("div", "mod-tile-top");
      top.appendChild(el("span", "mod-code", m.code));
      top.appendChild(el("span", "mod-api", m.api));
      card.appendChild(top);
      card.appendChild(el("h3", "mod-title", m.name));
      card.appendChild(el("p", "mod-desc", m.desc));
      card.appendChild(el("div", "mod-proof", "✓ " + m.proof));
      grid.appendChild(card);
    });

    body.appendChild(filters);
    body.appendChild(grid);
  }

  function renderQualitySlide(body, slide) {
    var grid = el("div", "grid-4");
    slide.dimensions.forEach(function (dim) {
      var card = el("div", "info-card " + dim.tone);
      card.appendChild(el("div", "info-card-title", dim.title));
      card.appendChild(el("p", "info-card-body", dim.body));
      grid.appendChild(card);
    });

    var banner = el("div", "highlight-banner");
    var left = el("div");
    left.appendChild(el("div", "info-card-title", slide.bannerTitle));
    left.appendChild(el("p", "info-card-body", slide.bannerBody));
    banner.appendChild(left);
    banner.appendChild(el("span", "mono-chip", slide.bannerTag));

    body.appendChild(grid);
    body.appendChild(banner);
  }

  function renderGrid4Slide(body, slide) {
    var grid = el("div", "grid-4");
    slide.cards.forEach(function (c) {
      var card = el("article", "info-card " + c.tone);
      card.appendChild(el("h3", "info-card-title", c.title));
      card.appendChild(el("p", "info-card-body", c.body));
      card.appendChild(el("div", "info-card-foot", c.foot));
      grid.appendChild(card);
    });

    var banner = el("div", "highlight-banner blue");
    var left = el("div");
    left.appendChild(el("div", "info-card-title", slide.bannerTitle));
    left.appendChild(el("p", "info-card-body", slide.bannerBody));
    banner.appendChild(left);

    body.appendChild(grid);
    body.appendChild(banner);
  }

  function renderTwoColumnsSlide(body, slide) {
    var grid = el("div", "grid-2");
    slide.cards.forEach(function (c) {
      var card = el("article", "split-card " + c.tone);
      card.appendChild(el("h3", "split-title", c.title));
      var ul = el("ul", "clean-list");
      c.items.forEach(function (it) {
        ul.appendChild(el("li", "", "• " + it));
      });
      card.appendChild(ul);
      card.appendChild(el("div", "info-card-foot", c.foot));
      grid.appendChild(card);
    });
    body.appendChild(grid);
  }

  function renderPersonasSlide(body, slide) {
    var grid = el("div", "grid-5");
    slide.personas.forEach(function (p) {
      var card = el("article", "persona-tile " + p.tone);
      card.appendChild(el("div", "persona-avatar", p.avatar));
      card.appendChild(el("h3", "persona-name", p.name));
      card.appendChild(el("div", "persona-email", p.email));
      card.appendChild(el("p", "persona-mission", p.mission));
      card.appendChild(el("div", "persona-raci", p.raci));
      grid.appendChild(card);
    });

    var banner = el("div", "highlight-banner green");
    var left = el("div");
    left.appendChild(el("div", "info-card-title", slide.bannerTitle));
    left.appendChild(el("p", "info-card-body", slide.bannerBody));
    banner.appendChild(left);

    body.appendChild(grid);
    body.appendChild(banner);
  }

  function renderDemoDeploySlide(body, slide) {
    var grid = el("div", "grid-5");
    slide.steps.forEach(function (st) {
      var card = el("div", "info-card tone-blue");
      card.appendChild(el("div", "info-card-foot", st.num));
      card.appendChild(el("h3", "info-card-title", st.title));
      card.appendChild(el("p", "info-card-body", st.body));
      grid.appendChild(card);
    });

    var deployBox = el("div", "highlight-banner green");
    var left = el("div");
    left.appendChild(el("div", "info-card-title", slide.deployLabel));
    left.appendChild(el("pre", "code-banner", slide.deployCmd));
    deployBox.appendChild(left);

    var launch = el("a", "pill-btn pill-blue", DECK[state.lang].hubLink);
    launch.setAttribute("href", "/");
    deployBox.appendChild(launch);

    body.appendChild(grid);
    body.appendChild(deployBox);
  }

  function renderClosingSlide(body, slide) {
    var winGrid = el("div", "grid-4");
    slide.winners.forEach(function (w) {
      var card = el("div", "info-card " + w.tone);
      card.appendChild(el("h3", "info-card-title", w.title));
      card.appendChild(el("p", "info-card-body", w.body));
      winGrid.appendChild(card);
    });

    var qaGrid = el("div", "qa-grid");
    slide.qa.forEach(function (item, idx) {
      var card = el("div", "qa-card");
      var isOpen = state.openQaIdx === idx;
      var btn = el("button", "qa-q-btn");
      btn.setAttribute("type", "button");
      btn.setAttribute("aria-expanded", String(isOpen));
      btn.appendChild(el("span", "", item.q));
      btn.appendChild(el("span", "", isOpen ? "▾" : "▸"));
      btn.addEventListener("click", function () {
        state.openQaIdx = state.openQaIdx === idx ? -1 : idx;
        renderSlideBody(DECK[state.lang], slide);
      });
      card.appendChild(btn);
      if (isOpen) {
        card.appendChild(el("p", "qa-ans", item.a));
      }
      qaGrid.appendChild(card);
    });

    body.appendChild(winGrid);
    body.appendChild(qaGrid);
  }

  function renderOverviewGrid(d) {
    var grid = document.getElementById("overview-grid");
    grid.replaceChildren();
    d.slides.forEach(function (sl, idx) {
      var btn = el("button", "overview-item" + (idx === state.slideIdx ? " active" : ""));
      btn.setAttribute("type", "button");
      btn.appendChild(el("span", "ov-num", "SLIDE " + (idx + 1) + " • " + sl.tag));
      btn.appendChild(el("strong", "ov-title", sl.title));
      btn.appendChild(el("span", "ov-time", "⏱ " + sl.time));
      btn.addEventListener("click", function () {
        toggleOverview(false);
        goToSlide(idx);
      });
      grid.appendChild(btn);
    });
  }

  /* ========================================================================
     NAVIGATION, TIMER, FULLSCREEN & LANGUAGE
     ======================================================================== */

  function syncUrlState() {
    var url = new URL(window.location.href);
    url.searchParams.set("lang", state.lang);
    url.searchParams.set("slide", String(state.slideIdx + 1));
    window.history.replaceState({}, "", url.toString());
  }

  function goToSlide(idx) {
    var clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, idx));
    if (clamped === state.slideIdx) {
      return;
    }
    state.slideIdx = clamped;
    syncUrlState();
    renderAll();
  }

  function nextSlide() {
    goToSlide(state.slideIdx + 1);
  }

  function prevSlide() {
    goToSlide(state.slideIdx - 1);
  }

  function switchLanguage(nextLang) {
    if (!ALLOWED_LANGS[nextLang] || nextLang === state.lang) {
      return;
    }
    state.lang = nextLang;
    syncUrlState();
    renderAll();
  }

  function toggleNotes() {
    state.notesVisible = !state.notesVisible;
    renderAll();
  }

  function toggleOverview(forceState) {
    var modal = document.getElementById("overview-modal");
    var shouldOpen = typeof forceState === "boolean" ? forceState : modal.classList.contains("hidden");
    modal.classList.toggle("hidden", !shouldOpen);
  }

  function toggleFullscreen() {
    var shell = document.getElementById("deck-shell");
    if (!document.fullscreenElement) {
      if (shell.requestFullscreen) {
        shell.requestFullscreen().catch(function () {});
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
  }

  function formatMMSS(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function updateTimerUI() {
    setText("timer-display", formatMMSS(state.timerSeconds));
    setText("btn-timer-toggle", state.timerRunning ? "⏸" : "▶");
  }

  function toggleTimer() {
    if (state.timerRunning) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
      state.timerRunning = false;
      updateTimerUI();
      return;
    }
    state.timerRunning = true;
    state.timerInterval = setInterval(function () {
      if (state.timerSeconds > 0) {
        state.timerSeconds -= 1;
        updateTimerUI();
      } else {
        clearInterval(state.timerInterval);
        state.timerInterval = null;
        state.timerRunning = false;
        updateTimerUI();
      }
    }, 1000);
    updateTimerUI();
  }

  function resetTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    state.timerRunning = false;
    state.timerSeconds = TOTAL_PITCH_SECONDS;
    updateTimerUI();
  }

  function handleKeyDown(e) {
    var tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      return;
    }

    if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") {
      e.preventDefault();
      nextSlide();
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      e.preventDefault();
      prevSlide();
    } else if (e.key === "Home") {
      e.preventDefault();
      goToSlide(0);
    } else if (e.key === "End") {
      e.preventDefault();
      goToSlide(TOTAL_SLIDES - 1);
    } else if (e.key === "n" || e.key === "N" || e.key === "g" || e.key === "G") {
      toggleNotes();
    } else if (e.key === "o" || e.key === "O") {
      toggleOverview();
    } else if (e.key === "f" || e.key === "F") {
      toggleFullscreen();
    } else if (e.key === "l" || e.key === "L") {
      switchLanguage(state.lang === "es" ? "en" : "es");
    } else if (e.key === "Escape") {
      toggleOverview(false);
    }
  }

  function bindTouchSwipe() {
    var stage = document.getElementById("slide-canvas");
    var touchStartX = null;
    stage.addEventListener("touchstart", function (e) {
      if (e.touches && e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
      }
    }, { passive: true });
    stage.addEventListener("touchend", function (e) {
      if (touchStartX === null || !e.changedTouches || !e.changedTouches.length) {
        return;
      }
      var deltaX = e.changedTouches[0].clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(deltaX) > 48) {
        if (deltaX < 0) {
          nextSlide();
        } else {
          prevSlide();
        }
      }
    }, { passive: true });
  }

  function init() {
    document.getElementById("btn-prev").addEventListener("click", prevSlide);
    document.getElementById("btn-next").addEventListener("click", nextSlide);
    document.getElementById("btn-footer-prev").addEventListener("click", prevSlide);
    document.getElementById("btn-footer-next").addEventListener("click", nextSlide);

    document.getElementById("btn-lang-es").addEventListener("click", function () {
      switchLanguage("es");
    });
    document.getElementById("btn-lang-en").addEventListener("click", function () {
      switchLanguage("en");
    });

    document.getElementById("btn-toggle-notes").addEventListener("click", toggleNotes);
    document.getElementById("btn-overview").addEventListener("click", function () {
      toggleOverview(true);
    });
    document.getElementById("btn-close-overview").addEventListener("click", function () {
      toggleOverview(false);
    });
    document.getElementById("overview-modal").addEventListener("click", function (e) {
      if (e.target && e.target.id === "overview-modal") {
        toggleOverview(false);
      }
    });

    document.getElementById("btn-fullscreen").addEventListener("click", toggleFullscreen);
    document.getElementById("btn-timer-toggle").addEventListener("click", toggleTimer);
    document.getElementById("btn-timer-reset").addEventListener("click", resetTimer);

    document.addEventListener("keydown", handleKeyDown);
    bindTouchSwipe();
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
