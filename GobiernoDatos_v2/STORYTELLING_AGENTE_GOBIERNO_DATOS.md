# 🎭 Storytelling & Guion Maestro de Presentación
## Agentic Data Governance Hub (`GobiernoDatos_v2` · v3.6.0)

> **Propósito de este documento:** Darte una **historia clara, humana y conectada de principio a fin** para explicar el agente y sus **5 perfiles de gobierno** (+ acceso **Admin LDAP / Google OAuth**), logrando que **tanto ejecutivos de negocio como arquitectos técnicos entiendan en minutos qué problema resuelve, cómo funciona y por qué es diferente**.

---

## 🌐 Accesos Rápidos para la Demo

| Recurso | Cloud Run (Producción Demo) | Localhost |
| :--- | :--- | :--- |
| **Aplicación Principal (Hub)** | `https://gobierno-datos-agent-version2-6qwmj7xhpa-uc.a.run.app/` | `http://localhost:8085/` |
| **Modo Pitch Guiado (15 min + cronómetro)** | `https://gobierno-datos-agent-version2-6qwmj7xhpa-uc.a.run.app/pitch` | `http://localhost:8085/pitch` |
| **Presentación en Slides** | `https://gobierno-datos-agent-version2-6qwmj7xhpa-uc.a.run.app/slides` | `http://localhost:8085/slides` |
| **Documentación API (Swagger)** | `https://gobierno-datos-agent-version2-6qwmj7xhpa-uc.a.run.app/docs` | `http://localhost:8085/docs` |

> **Identidad visual:** La interfaz usa colores oficiales de **Google Cloud en tonos pasteles** para reducir fatiga visual y diferenciar instantáneamente en qué perfil de gobierno estás parado.

---

## 🎯 La Idea en Una Sola Frase (El "Anchor Message")

> *"Las empresas no fracasan en Inteligencia Artificial por falta de modelos; fracasan porque sus datos están rotos, sin dueño, con datos personales expuestos y nadie entiende qué significa cada métrica. Nuestro agente convierte el **Gobierno de Datos** de un **catálogo pasivo que nadie llena** en un **equipo agéntico activo** que se adapta al rol de cada persona —desde el CDO hasta el equipo de FinOps— sin exponer jamás datos sensibles."*

---

## 🖼️ Cómo Conectar tus 2 Slides TechWISE 2026 (Formato "Sándwich")

> **Regla de oro:** **NO muestres los 2 slides seguidos.** Tus slides fueron diseñados para el formato **Sándwich de *The Showlution***: **Slide `01 / 02` (Promesa) → Demo en Vivo (Prueba) → Slide `02 / 02` (Cierre + Reutilización CEs)**.

```mermaid
flowchart LR
    S1["🖼️ SLIDE 01 / 02<br/>Apertura • La Promesa<br/>(60–90 seg)<br/>&lt;6 seg · 01 · 02 · 03"]
    DEMO["🚀 LIVE DEMO EN CLOUD RUN<br/>La Prueba Real (5–12 min)<br/>gobierno-datos-agent-version2<br/>Comprobar 01 → 02 → 03 (5 perfiles)"]
    S2["🖼️ SLIDE 02 / 02<br/>Cierre • Tracción & CTA<br/>(60 seg)<br/>LATAM · ./scripts/deploy.sh · URL"]

    S1 -- "No me crean en un slide,<br/>probémoslo en vivo →" --> DEMO
    DEMO -- "¿Cómo lo usas mañana<br/>con tu cliente? →" --> S2
```

### 1️⃣ SLIDE `01 / 02` — Apertura / La Promesa (`60–90 seg`)
**Título:** *"Data Governance Agent: active governance and Zero-PII live."* (`SLOT #4 • LIVE DEMO`)

Recorre la diapositiva **de izquierda a derecha, y de arriba hacia abajo** señalando estas 5 zonas:

| Orden | Qué señalas en el Slide `01 / 02` | Qué dices en voz alta (natural y directo) |
| :---: | :--- | :--- |
| **A** | **Tarjeta izquierda: `< 6 seg` + barras Excel vs. Agente** | *"Cuando vendemos Data o Agentes de IA en LATAM, ¿qué frena el deal? El CISO preguntando por PII, privacidad y auditorías eternas en Excel. Con este agente hacemos **discovery zero-copy en menos de 6 segundos** sobre BigQuery, MySQL y PostgreSQL."* |
| **B** | **Pills: `CMI` · `Cashea` · `Grupo Ramos` · `Cuentas Ecuador`** | *"Esto no es teoría: ya está validado en campo con cuentas reales de alimentos/energía, fintech y retail en LATAM."* |
| **C** | **Caja `01` — Discovery Zero-Trust Multi-Cloud** | *"Tiene **3 promesas**. Primera: **Zero-Trust desde cero** — arranca desconectado con 0 tablas y solo sincroniza el dataset o base que tú elijas (GCP, MySQL TLS o PostgreSQL)."* |
| **D** | **Caja `02` — SQL Engine & Deterministic Zero-PII** | *"Segunda: **SQL seguro y Zero-PII determinista** — corre Dry Run real de costos en BigQuery, bloquea DDL/DML y enmascara automáticamente cualquier PII como `[MASKED-DLP]`."* |
| **E** | **Caja `03` — 5 Profiles, 1 Single Platform** | *"Tercera: **5 perfiles en una sola plataforma** — cambias en vivo desde un combobox entre Arquitecto, Data Steward, Agile Lead, CDO y FinOps **sin cerrar sesión**."* |

> 🎤 **Frase puente exacta (Slide `01` → Live Demo):**
> - **ES:** *"No me crean en un slide — vamos a comprobar estas **3 promesas en vivo** en la app desplegada en Cloud Run."*
> - **EN:** *"Don't take a slide's word for it — let's prove all **3 promises live** on Cloud Run right now."*

*(Cambias de pestaña del navegador a `https://gobierno-datos-agent-version2-6qwmj7xhpa-uc.a.run.app/`)*

---

### 2️⃣ LIVE DEMO — Mapa Exacto: Promesa del Slide → Prueba en Pantalla

| Promesa del Slide `01` | Dónde entras en el Hub | Acción exacta en vivo | Qué confirma la audiencia |
| :--- | :--- | :--- | :--- |
| **Acceso seguro** | Modal Login | Clic en **`⚡ Ingresar con Admin LDAP`** (`admin@anitaquevedo.altostrat.com`) | Identidad real + desbloquea el combobox de los 5 perfiles. |
| **Caja `01` · Discovery Zero-Trust (`< 6 seg`)** | **⚙️ Arquitecto** → `🔌 Conectores & Discovery (GCP/SQL)` | Mostrar proyecto **`gobiernodatos`** (BigQuery) + **MySQL externo (`bdcomercial2`)** y mencionar el botón **`⏏️ Desconectar Todo / Reiniciar Demo`** (0 tablas). | Híbrido real, *zero-copy*, sin datos hardcodeados. |
| **Caja `02` · SQL Engine & Zero-PII** | **⚙️ Arquitecto** → `💬 Asistente Técnico & SQL` | Ejecutar: *"Ejecuta un Dry Run SQL con enmascaramiento PII sobre `governed_data_curated.customer`"* | Muestra costo Dry Run, bloqueo DDL/DML, enmascaramiento PII y **formato en 6 pasos**. |
| **Bonus Arquitecto** *(si hay tiempo)* | `🔗 Linaje End-to-End` + `📊 Modelos LookML` | Mostrar grafo de impacto + vista `.view.lkml` + `🕸️ 3. Grafo Insights (Joins)` (57 nodos / 199 aristas). | Confirma las APIs reales listadas en el footer del slide. |
| **Caja `03` · Combobox → 🛡️ Guardián** | Cambiar en combobox a **🛡️ El Guardián del Dato** *(Menta)* | Abrir **`🧠 Knowledge Studio & OKF [L400]`** (`📄 1. PDF → OKF`, 8 términos desde `Glosario_Negocio_Retail_Demo_OKF.pdf`) + **`🩺 Calidad Dataplex`** (7D + drill-down) + **`🛡️ SDP`**. | **Efecto *"y una cosa más"* (`v2`)**: convierte PDFs de glosario en OKF listo para IA + calidad y DLP reales. |
| **Caja `03` · Combobox → 📋 Gestor** | Cambiar en combobox a **📋 El Gestor del Programa** *(Rosa)* | Mostrar **`📋 Madurez & Sprints`**, **`👥 Matriz RACI`** y **`📜 Policy as Code (KC MCP)`** (YAML + auto-remediación 1-clic). | Aterriza el gobierno en sprints y políticas ejecutables. |
| **Caja `03` · Combobox → 👔 CDO** | Cambiar en combobox a **👔 El Estratega Ejecutivo** *(Lavanda)* | Mostrar **`💼 Tablero de Valor & ROI`**, **`📊 Looker & Capa Semántica`** y **`📜 Compliance Scorecard`**. | Mismo agente, ahora hablando en dinero, ROI y riesgo. |
| **Caja `03` · Combobox → 💳 FinOps** | Cambiar en combobox a **💳 El Administrador del Billing** *(Ámbar)* | **¡Pausa dramática!** Señalar que **solo quedan 2 pestañas** (RBAC estricto): **`🤖 Agente FinOps BigQuery`** + **`⚡ Cuotas y Límites GCP`**. | Separación de funciones + facturación real y control de cuotas. |
| **Puente al Slide `02`** | *(Solo mencionar o clic final)* | Mencionar **`⏏️ Desconectar Todo / Reiniciar Demo`** para volver a `0 tablas` antes del próximo cliente. | Conecta directo con *"1-click Disconnect All"* del Slide `02`. |

> **🔀 ¿Qué orden de perfiles usar?**
> - **En TechWISE / *The Showlution* (audiencia CEs / técnica — pega perfecto con tus 2 slides):** **`⚙️ Arquitecto → 🛡️ Guardián → 📋 Gestor → 👔 CDO → 💳 FinOps`** *(porque respeta exactamente el orden `01 → 02 → 03` de tu Slide 1).*
> - **Con un cliente ejecutivo / C-Level (de negocio a técnica):** **`👔 CDO → 📋 Gestor → 🛡️ Guardián → ⚙️ Arquitecto → 💳 FinOps`** *(detallado en los Actos 1 al 5 más abajo).*

> 🎤 **Frase puente exacta (Live Demo → Slide `02`):**
> - **ES:** *"Acaban de ver las 3 promesas corriendo en vivo con APIs reales de Google Cloud — además de Knowledge Studio PDF→OKF y el agente FinOps. Ahora la pregunta clave para ustedes: **¿cómo lo llevo mañana a mi próxima cuenta?**"*
> - **EN:** *"You just saw all 3 promises running live on real Google Cloud APIs — plus Knowledge Studio PDF→OKF and the FinOps agent. Now the big question: **how can you reuse this tomorrow with your next customer?**"*

*(Vuelves al Slide `02 / 02`)*

---

### 3️⃣ SLIDE `02 / 02` — Cierre / Tracción, Valor Incremental & Call to Action (`60–75 seg`)
**Título:** *"Ready for your next account — deploy in 1 command."* (`AVAILABLE TODAY ON CLOUD RUN`)

| Orden | Qué señalas en el Slide `02 / 02` | Qué dices en voz alta |
| :---: | :--- | :--- |
| **A** | **Columna izquierda: `FIELD-TESTED · Real Traction in LATAM`** | *"Esto ya está probado en campo en **4 verticales**: **CMI** (alimentos/energía), **Cashea** (fintech), **Grupo Ramos** (retail) y cuentas en **Ecuador**. Su súper poder comercial: **destraba deals de Data & AI Agents** frenados por el CISO."* |
| **B** | **4to bullet izq.: `Real hybrid` + Banner `Multi-Cloud / On-Prem Hub`** *(⭐ El golpe de valor incremental)* | *"Y aquí está el **mayor valor incremental de negocio**: el cliente **NO tiene que esperar a migrar todo a BigQuery** para empezar. Desde hoy usamos Google Cloud como **plano de control único** para descubrir, gobernar y proteger **bases de datos fuera de GCP** —MySQL, PostgreSQL, Azure, AWS y on-prem— sin copiar ni mover el dato. Eso genera valor desde el día 1 y abre expansión natural en cuentas híbridas (*Land & Expand*)."* |
| **C** | **Columna derecha: `REUSABLE FOR CES · Self-Service Deployment Kit`** | *"Lo empaquetamos para que cualquier CE lo despliegue en **1 solo comando** (`./scripts/deploy.sh`) en Cloud Run, sin datos hardcodeados. Lo adaptas en vivo al proyecto GCP o a la base SQL externa de tu cliente y, al terminar la reunión, un clic en **Disconnect All** lo deja limpio en 0 tablas."* |
| **D** | **Banner inferior: `Live Demo v2` URL + Footer (CTA)** | *"Ya está vivo hoy en **`gobierno-datos-agent-version2-6qwmj7xhpa-uc.a.run.app`**. Si tienen una cuenta híbrida con datos fuera de GCP o un deal bloqueado por PII, **escríbanme a `anitaquevedo@google.com` y lo conectamos juntos**. ¡Muchas gracias!"* |

#### 🎤 Cierre "Mic-Drop" listo para decir en voz alta (elige tu versión)

- **⚡ Versión corta (20 seg — ideal si te queda poco tiempo):**
  > *"Y lo más poderoso para el negocio: **genera valor incremental sin esperar una migración**. Hoy podemos gobernar desde Google Cloud **bases de datos que viven fuera de GCP** —MySQL, PostgreSQL, on-prem u otras nubes— en modo zero-copy. Entramos ordenando su realidad híbrida hoy, y eso posiciona a Google Cloud como el cerebro de gobierno para todas sus futuras cargas de datos e IA."*

- **🏆 Versión completa TechWISE / CEs (40 seg — enfoque *Land & Expand*):**
  > *"Para cerrar, quiero dejarles la idea de mayor **valor de negocio incremental**: casi ningún cliente tiene el 100% de sus datos en GCP el día 1. Con esta plataforma **no tenemos que esperar 12 meses de migración** para abrir conversación. Convertimos a Google Cloud en su **plano de control unificado de gobierno** para ver, perfilar y proteger **bases de datos fuera de GCP** (on-prem, MySQL, PostgreSQL, AWS/Azure) sin mover datos. El cliente gana visibilidad, cumplimiento y velocidad para IA **desde la primera semana**, y para nosotros es una puerta directa de **crecimiento incremental** hacia BigQuery, Dataplex, Cloud DLP, Looker y Vertex AI."*

- **🌎 Versión en Inglés (25 seg — alineada al idioma del slide):**
  > *"And here's the biggest **incremental business value**: customers don't have to migrate everything to start governing. We turn Google Cloud into their **single control plane** to discover, assess quality, and mask PII across **databases outside GCP** — zero-copy, zero migration blocker. That delivers Day-1 value on hybrid estates and unlocks natural expansion into BigQuery, Dataplex, DLP, and AI Agents."*

- **✍️ Texto opcional por si lo agregas como bullet/badge en el Slide `02 / 02`:**
  - **EN:** `• Incremental business value: govern databases outside GCP today (zero migration blocker → Land & Expand).`
  - **ES:** `• Valor de negocio incremental: gobierna BDs fuera de GCP hoy (sin esperar migración → Land & Expand).`

---

### ⏱️ Cronómetro Exacto para *The Showlution* (con tus 2 Slides)

| Duración total del slot | Slide `01 / 02` | `01` Discovery + `02` SQL/Zero-PII (`⚙️`) | `03` Tour Combobox (`🛡️ → 📋 → 👔 → 💳`) | Slide `02 / 02` (CTA) |
| :---: | :---: | :---: | :---: | :---: |
| **5 min** *(ultra-ágil)* | `0:45` | `1:30` | `2:00` *(30s por rol)* | `0:45` |
| **7 min** *(Showlution típico)* | `1:00` | `2:00` | `3:00` *(1m 🛡️ · 35s 📋 · 35s 👔 · 50s 💳)* | `1:00` |
| **10 min** *(recomendado)* | `1:15` | `2:45` | `4:45` *(1:45 🛡️ · 1m 📋 · 1m 👔 · 1m 💳)* | `1:15` |
| **15 min** *(defensa completa)* | `1:30` | `3:30` | `8:30` *(Guion completo + Q&A)* | `1:30` |

---

### 🔍 Mini-Revisión Visual de tus 2 Slides (Antes de Subir al Escenario)

Los dos slides están **súper limpios, legibles y con paleta pastel Google Cloud impecable**, pero vale la pena corregir **3 micro-detalles**:

1. **⚠️ Slide `01 / 02` — Caja `02` (prioridad alta):** El badge azul dice **`[ MA SKSKED-DLP ]`** (typo) → cambiar a **`[MASKED-DLP]`**.
2. **🔤 Slide `01 / 02` — Consistencia de idioma:** Todo el slide está en inglés excepto **`< 6 seg`** *(cambiar a `< 6 sec`)* y **`Cuentas Ecuador`** *(cambiar a `Ecuador Accounts`)* — si presentas en español, puedes usar `docs/slides/slide_1_opening_es.png`.
3. **🔤 Slide `02 / 02` — Pill inferior izquierda:** Dice **`Ecuador • Multi-Industria`** → cambiar a **`Ecuador • Multi-Industry`** si el deck va en inglés.
4. **✨ Tip pro de escenario:** Los slides NO mencionan explícitamente el nuevo **Módulo 10 (`Knowledge Studio: PDF → OKF`)** — úsalo como tu **momento sorpresa (*"and one more thing"*)** cuando entres al perfil **🛡️ Guardián**.

---

## 💡 Analogías Simples (Para que CUALQUIERA lo entienda)

Si en la sala hay personas de negocio o no técnicas, usa estas metáforas:

| Concepto Técnico | Analogía en 10 segundos |
| :--- | :--- |
| **Catálogo Pasivo vs. Agente Activo** | Un catálogo tradicional es una *biblioteca con fichas en papel que nadie actualiza*. Nuestro agente es un *bibliotecario experto que ordena, verifica, protege y responde preguntas en vivo*. |
| **Principio Zero-PII (Solo Metadatos)** | Es como el *auditor de un banco* que revisa los sellos de seguridad y los conteos de las bóvedas **sin abrir las cajas ni ver los billetes ni los nombres de los clientes**. |
| **Dataplex Data Quality (7 Dimensiones)** | Es el *chequeo médico completo* de una tabla antes de dejarla entrar a un reporte o a una IA (nulos, duplicados, frescura, validez, consistencia, exactitud e integridad). |
| **Sensitive Data Protection (DLP/SDP)** | Es el *detector de metales* en el aeropuerto que identifica correos, DNI o tarjetas y les pone enmascaramiento automático antes de que salgan. |
| **Linaje End-to-End** | Es el *árbol genealógico / Google Maps* del dato: si cambias una columna en MySQL o BigQuery, sabes exactamente qué reporte de Looker se rompe antes de tocarlo. |
| **Knowledge Studio & OKF (PDF → OKF)** | Es *traducir el PDF del reglamento interno de la empresa* (glosario de negocio) a un idioma estructurado que los agentes de IA y BigQuery pueden leer sin inventar definiciones. |
| **FinOps & Cuotas GCP** | Es el *tablero de gasolina y peajes* de la nube: sabes exactamente cuánto estás gastando hoy, cuánto vas a cerrar al mes y si estás por chocar con un límite operativo. |

---

## 🔥 Prólogo: El Hilo Conductor de la Historia

### El Escenario (Cuenta esto en 60 segundos al iniciar)

> *"Imaginen que hoy es **lunes por la mañana** en una empresa de retail que quiere lanzar un **asistente de IA Generativa comercial** y, al mismo tiempo, está cerrando el reporte del mes.*
>
> *Pasan **5 problemas a la vez**:*
> 1. *El **CDO** entra a reunión de Directorio y le preguntan: ¿cuál es el ROI de gobernar datos y es seguro usar IA?*
> 2. *El **Líder de Gobernanza** no tiene claro quién responde por cada tabla ni qué tan madura está la empresa.*
> 3. *La **Data Steward / DPO** recibe una alerta de caída anormal en ventas, encuentra un PDF de glosario desactualizado y sospecha que hay PII expuesta.*
> 4. *El **Arquitecto de Datos** necesita conectar una base MySQL comercial con BigQuery, medir el impacto de un cambio y probar SQL sin quemar presupuesto ni ver datos privados.*
> 5. *El **Administrador de FinOps** necesita saber cuánto costó la nube este mes y si alguna cuota crítica está cerca del límite.*
>
> *Hoy les voy a mostrar cómo **estas 5 personas resuelven todo en una sola plataforma**, porque el agente **cambia su lenguaje, sus permisos y sus pantallas según el perfil que inicia sesión**."*

### Contraste Visual: Antes vs. Ahora

| ❌ Gobierno Tradicional (Pasivo) | ✅ Agentic Data Governance Hub (Activo) |
| :--- | :--- |
| 6 a 8 consolas distintas en GCP y otras nubes | **1 solo hub unificado** híbrido y multi-cloud |
| Todos ven la misma pantalla llena de ruido técnico | **5 perfiles con RBAC** y paleta pastel por rol |
| Glosarios encerrados en PDFs y Excel estáticos | **Pipeline PDF → OKF** listo para Knowledge Catalog e IA |
| Respuestas sueltas del LLM sin trazabilidad | **Cerebro determinista en 6 pasos** + Zero-PII |
| Riesgo de consultas SQL carísimas o exposición de datos | **Dry Run obligatorio**, límite de bytes y enmascaramiento |

---

## 👥 El Elenco: Mapa de los 5 Perfiles (+ Admin LDAP)

Todos los perfiles están persistidos en **Google Cloud Firestore Native** (`gobierno-datos`). El acceso **Admin LDAP Corporativo** (`admin@anitaquevedo.altostrat.com` o `anitaquevedo`) permite **cambiar de perfil en vivo desde el selector interno sin cerrar sesión** (ideal para la demo).

| Acto | Avatar & Perfil | Personaje | Correo Demo *(pass: `123`)* | Color Pastel GCP | Módulos Visibles | Pregunta que Responde |
| :---: | :--- | :--- | :--- | :--- | :---: | :--- |
| **1** | 👔 **El Estratega Ejecutivo** | Elena Rostova *(CDO)* | `cdo@empresa.com` | Lavanda (`#f5f3ff` / `#8b5cf6`) | **9** | *¿Dónde está el ROI, el valor de negocio y el riesgo?* |
| **2** | 📋 **El Gestor del Programa** | Mateo Valdivia *(Agile Lead)* | `governance@empresa.com` | Rosa Pastel (`#fdf2f8` / `#ec4899`) | **10** | *¿Quién es dueño de qué y cómo lo ejecutamos por Sprints?* |
| **3** | 🛡️ **El Guardián del Dato** | Lucía Morales *(Data Steward / DPO)* | `steward@empresa.com` | Menta GCP (`#ecfdf5` / `#10b981`) | **8** | *¿El dato es confiable, privado y certificable para IA?* |
| **4** | ⚙️ **El Arquitecto e Ingeniero** | Javier Mendoza *(Lead Data Architect)* | `architect@empresa.com` | Azul Cielo GCP (`#f0f9ff` / `#0ea5e9`) | **9** | *¿Cómo conecto, trazo el linaje, optimizo SQL y genero IaC?* |
| **5** | 💳 **El Administrador del Billing** | Carlos Benítez *(FinOps Lead)* | `billing@empresa.com` | Ámbar Pastel GCP (`#fef7e0` / `#f59e0b`) | **2** | *¿Cuánto estamos gastando y qué cuotas están en riesgo?* |

```mermaid
flowchart LR
    LOGIN["🔑 Login: Admin LDAP / Google OAuth / Tarjeta Demo"] --> P1
    P1["👔 1. CDO<br/>¿Por qué? (ROI & Riesgo)"] --> P2["📋 2. Gestor<br/>¿Quién y Cuándo? (DMM & RACI)"]
    P2 --> P3["🛡️ 3. Guardián<br/>¿Es Confiable? (Calidad, DLP, PDF→OKF)"]
    P3 --> P4["⚙️ 4. Arquitecto<br/>¿Cómo Técnico? (Conectores, Linaje, SQL, IaC)"]
    P4 --> P5["💳 5. FinOps<br/>¿Cuánto Cuesta? (BQ Billing Agent & Cuotas)"]
```

---

## 🧠 Antes de los Actos: Cómo Piensa el Agente (Formato en 6 Pasos)

Cuando expliques el chat del agente (`core_agent/agent_brain.py`), destaca que **no improvisa respuestas genéricas**. Cada respuesta relevante se estructura siempre en **6 pasos auditables**:

1. **📌 Resumen Ejecutivo / Acción Realizada** — Qué encontró o ejecutó el agente.
2. **📍 Ubicación y Origen** — Proyecto, dataset, tabla o motor externo (BigQuery, MySQL, GCS).
3. **🔒 Clasificación y Sensibilidad (DLP)** — Nivel de riesgo PII, InfoTypes y Policy Tags.
4. **🩺 Salud y Calidad del Dato** — Puntaje en las 7 dimensiones y estado de frescura/nulos.
5. **🔗 Linaje Rápido** — De dónde viene el dato y qué reportes o tablas impacta.
6. **💡 Siguiente Paso / Perspectiva del Rol** — *La recomendación cambia automáticamente según el perfil activo* (el CDO recibe impacto financiero; el Arquitecto recibe SQL/Dry Run; el Guardián recibe reglas de enmascaramiento).

> **Regla de Oro de Seguridad:** El **Módulo 5 (Privacy Guard)** impone gobernanza *Metadata-Only* (cero exposición de PII cruda) y las consultas BigQuery aplican `BQ_REQUIRE_WHERE=true`, `BQ_MAX_BYTES_BILLED=20 GB` y timeout de `60s`.

---

## 🎬 Guion Acto por Acto (Historia Completa de 15 Minutos)

---

### 🚪 ACTO 0 · Apertura y Acceso Seguro (`00:00 – 01:30`)

**Objetivo:** Mostrar seriedad empresarial desde el primer segundo (identidad + RBAC + experiencia limpia).

**Qué haces en pantalla:**
1. Abre la URL de Cloud Run (`https://gobierno-datos-agent-version2-6qwmj7xhpa-uc.a.run.app/`) o `http://localhost:8085/`.
2. Muestra el modal de inicio de sesión con las **3 vías de acceso**:
   - **Admin LDAP Corporativo** (`admin@anitaquevedo.altostrat.com` o `anitaquevedo`) — *la que usarás en la demo para cambiar entre los 5 perfiles con un clic*.
   - **Google OAuth 2.0** (compatible con cuentas Google Workspace e **IAP**).
   - **Acceso rápido por rol** (las 5 tarjetas en colores pasteles).
3. Haz clic en **⚡ Ingresar con Admin LDAP** y selecciona inicialmente **👔 El Estratega Ejecutivo**.

**Qué dices (Guion hablado):**
> *"Lo primero que ven es que el gobierno empieza por la identidad. Podemos entrar con Google OAuth / IAP o, para esta demo, con Admin LDAP corporativo, lo que nos permite movernos en vivo por los 5 perfiles reales de una organización y ver cómo el agente adapta sus menús, permisos y tono de respuesta."*

---

### 👔 ACTO 1 · El Estratega Ejecutivo — Elena Rostova, CDO (`01:30 – 03:30`)

- **Perfil:** `estratega_ejecutivo` · **Usuario:** `cdo@empresa.com` / `123` · **Tema:** Lavanda Pastel
- **Misión:** Alinear los datos con el dinero, el ROI y los objetivos estratégicos del Directorio.
- **Responsabilidad RACI:** *Accountable (A)* de Estrategia de Datos y Presupuesto; *Responsible (R)* del Comité Ejecutivo.
- **Pestañas exactas que ve (9 módulos):**
  1. `💬 Asistente Estratégico (CDO)`
  2. `💼 Tablero de Valor & ROI` *(exclusiva de visión ejecutiva)*
  3. `🧠 Knowledge Studio & OKF` `[L400]`
  4. `🩺 Calidad Dataplex & Negocio`
  5. `🛡️ SDP: Sensibilidad & Riesgo PII`
  6. `🏷️ Metadatos & Tagging`
  7. `📊 Looker & Capa Semántica`
  8. `📜 Compliance Scorecard (KC MCP)`
  9. `⚡ Esquemas Técnicos & Queries`

**El Dolor que Resuelve:**
Elena no quiere escribir SQL ni entrar a consolas de IAM. En 10 minutos entra con el CFO y el CEO y necesita saber **cuánto dinero ahorra y protege el gobierno de datos**, si las métricas oficiales están certificadas y cuál es el nivel de cumplimiento global.

**Paso a paso en vivo:**
1. Abre **`💼 Tablero de Valor & ROI`** — señala los KPIs de negocio y monetización/riesgo mitigado.
2. Abre **`📊 Looker & Capa Semántica`** — muestra que las métricas ejecutivas (*Ingresos Brutos*, *Margen*, *Churn*) tienen definición única, dueño y respaldo en BigQuery.
3. Abre **`📜 Compliance Scorecard (KC MCP)`** — enseña el porcentaje de cumplimiento en tiempo real.
4. En **`💬 Asistente Estratégico (CDO)`**, lanza un prompt rápido.

**Prompts listos para copiar y pegar:**
- `Presenta una propuesta ejecutiva de gobierno de datos para el Directorio`
- `¿Cuál es el impacto financiero y ROI de gobernar dim_clientes_360?`
- `¿Cómo reduce costos operativos mejorar la calidad con Dataplex a >95%?`
- `Estrategia de adopción de IA generativa segura para el CDO`

**Qué dices (Guion hablado):**
> *"Empezamos en la silla de Elena, nuestra CDO. Noten que la plataforma se tiñe de lavanda suave y le habla en idioma de negocio: ROI, mitigación de riesgo, métricas certificadas en Looker y un scorecard de cumplimiento. Ella no ve scripts ni configuraciones de red; ve si la empresa está lista para aprobar el presupuesto de IA generativa con tranquilidad."*

**Frase puente al Acto 2:**
> *"Elena ya aprobó la iniciativa en el Directorio. Ahora baja la orden a Mateo, el Gestor del Programa, para responder: ¿qué tan maduros estamos hoy y quién es responsable de cada activo?"*

---

### 📋 ACTO 2 · El Gestor del Programa — Mateo Valdivia, Agile Governance Lead (`03:30 – 05:30`)

- **Perfil:** `gestor_programa` · **Usuario:** `governance@empresa.com` / `123` · **Tema:** Rosa Pastel
- **Misión:** Diseñar la estructura organizacional, comités, políticas declarativas y matrices RACI bajo metodologías ágiles (DMBOK / DMM).
- **Responsabilidad RACI:** *Accountable (A)* de la Matriz RACI; *Responsible (R)* del Diseño de Políticas y Comités de Dominio.
- **Pestañas exactas que ve (10 módulos):**
  1. `💬 Asistente de Gobernanza Ágil`
  2. `🧠 Knowledge Studio & OKF` `[L400]`
  3. `🩺 Calidad Dataplex & Negocio`
  4. `📋 Diagnóstico de Madurez & Sprints` *(exclusiva)*
  5. `🛡️ SDP: Discovery & Content Policies`
  6. `🏷️ Metadatos & Tagging`
  7. `👥 Matriz RACI & Comités` *(exclusiva)*
  8. `📊 Métricas Semánticas Looker`
  9. `📜 Policy as Code (KC MCP)`
  10. `⚡ Esquemas Técnicos & Queries`

**El Dolor que Resuelve:**
Muchos proyectos de gobierno mueren en un PowerPoint porque nadie define responsabilidades ni un plan incremental. Mateo convierte la estrategia en **madurez medible, una Matriz RACI viva, Sprints y Policy-as-Code**.

**Paso a paso en vivo:**
1. Cambia al perfil **📋 El Gestor del Programa** desde el selector superior.
2. Abre **`📋 Diagnóstico de Madurez & Sprints`** — muestra el nivel de madurez DMM y el roadmap por sprints.
3. Abre **`👥 Matriz RACI & Comités`** — muestra quién es **R, A, C, I** por dominio y proceso.
4. Abre **`📜 Policy as Code (KC MCP)`** — explica que las políticas ya no viven en un Word olvidado: se generan como **código YAML/JSON** y tienen botón de **⚡ Auto-Remediar**.
5. En **`💬 Asistente de Gobernanza Ágil`**, prueba un prompt.

**Prompts listos para copiar y pegar:**
- `Genera una matriz RACI para la administración de clientes en BigQuery`
- `Realiza un diagnóstico de madurez de gobierno para nuestra empresa`
- `Planifica un Roadmap de 3 Sprints para implementar Dataplex y DLP`

**Qué dices (Guion hablado):**
> *"Cambiamos sin cerrar sesión al sombrero de Mateo, líder del programa de gobierno. Ahora aparecen sus dos herramientas clave: el **Diagnóstico de Madurez por Sprints** y la **Matriz RACI**. Y algo fundamental: en **Policy as Code**, nuestras políticas dejan de ser un documento que nadie lee para convertirse en reglas ejecutables y auto-remediables."*

**Frase puente al Acto 3:**
> *"Ya tenemos estrategia y responsables. Pero justo llega la alerta del día: hay que certificar si los datos son confiables, no filtran PII y si nuestro glosario de retail está listo para la IA. Entra Lucía, la Guardiana del Dato."*

---

### 🛡️ ACTO 3 · El Guardián del Dato — Lucía Morales, Senior Data Steward / DPO (`05:30 – 09:00`) ⭐ *Momento WOW*

- **Perfil:** `guardian_dato` · **Usuario:** `steward@empresa.com` / `123` · **Tema:** Verde Menta GCP
- **Misión:** Definir y auditar calidad, glosarios oficiales, metadatos, privacidad legal (DPO/PII) y certificar datasets para IA / RAG.
- **Responsabilidad RACI:** *Accountable (A)* de Aprobación de Términos en Glosario; *Responsible (R)* de Calidad y Enmascaramiento PII.
- **Pestañas exactas que ve (8 módulos):**
  1. `💬 Asistente de Calidad & DLP`
  2. `🧠 Knowledge Studio & OKF` `[L400]` ⭐
  3. `🩺 Calidad Dataplex & Negocio`
  4. `🛡️ Sensitive Data Protection (SDP)`
  5. `🏷️ Metadatos & Tagging (KC)`
  6. `📜 Policy as Code (KC MCP)`
  7. `📖 Glosario & Certificación RAG` *(exclusiva)*
  8. `⚡ Esquemas Técnicos & Queries`

**El Dolor que Resuelve:**
Lucía es quien cuida la verdad y la privacidad todos los días. En lugar de auditar tablas a mano y copiar términos de un PDF, automatiza tres frentes críticos: **PDF → Glosario OKF**, **Calidad en 7 Dimensiones + Reglas de Negocio**, y **Protección de PII con Cloud DLP / SDP**.

**Paso a paso en vivo:**
1. Cambia al perfil **🛡️ El Guardián del Dato**.
2. **⭐ Joya de la v2 — Abre `🧠 Knowledge Studio & OKF` `[L400]`**:
   - En la sub-pestaña **`📄 1. PDF → OKF (Gráfico)`**, muestra el pipeline real con el PDF `docs/Glosario_Negocio_Retail_Demo_OKF.pdf` (4 documentos cargados y **8 términos oficiales extraídos**):
     - *1. Cliente Activo* · *2. Pedido Completado* · *3. Ingreso Neto de Ventas* · *4. Ticket Promedio* · *5. Margen Bruto por Producto* · *6. Valor Anual de Contrato* · *7. Tasa de Recurrencia de Clientes* · *8. Dato Personal Sensible*.
   - Muestra brevemente la sub-pestaña **`🔎 5. Probar Semántica (Vertex AI)`** para demostrar que los términos ya sirven para búsqueda semántica y grounding de agentes de IA (Open Knowledge Format).
   - *(Opcional)* Menciona **`☁️ 2. Escanear TODO GCP & SDP`** para descubrir cobertura real de activos estructurados y no estructurados (BigQuery + GCS).
3. Abre **`🩺 Calidad Dataplex & Negocio`**:
   - Señala las **7 dimensiones de calidad** (*Completitud, Unicidad, Validez, Consistencia, Exactitud, Integridad y Frescura*).
   - Muestra las **reglas de negocio activas** sobre MySQL:
     - *Detección de Variación Anormal en Volumen de Ventas (MySQL)*
     - *Conciliación Financiera de Totales y Subtotales (MySQL)*
     - *SLA de Frescura de Replicación MySQL Aiven*
   - Ejecuta la evaluación y muestra el **Drill-Down de causa raíz** (por qué cayó la métrica, no solo un semáforo en rojo).
4. Abre **`🛡️ Sensitive Data Protection (SDP)`**:
   - Muestra el dashboard de sensibilidad PII, InfoTypes (built-in y custom) y cómo los hallazgos se convierten en **BigQuery Policy Tags** / enmascaramiento dinámico.
5. Abre **`📖 Glosario & Certificación RAG`**:
   - Explica el sello **AI-Ready / Certificado para RAG**: ninguna tabla con PII expuesta o baja calidad debería alimentar un LLM.

**Prompts listos para copiar y pegar:**
- `Audita la calidad y nulos de la tabla dim_clientes_360 con Dataplex`
- `Identifica campos PII expuestos y sugiere reglas de Dynamic Data Masking`
- `Verifica si el dataset cumple con las reglas para ser certificado para RAG`

**Qué dices (Guion hablado):**
> *"Este es el corazón de la confianza para la IA. Con Lucía ocurren tres cosas que normalmente toman semanas:*
> *Primero, en **Knowledge Studio (Módulo 10)**, subimos el PDF oficial del glosario de retail y el agente lo convierte en un **glosario estructurado en formato OKF** con 8 términos validados —así la IA nunca más inventa qué significa 'Cliente Activo' o 'Ingreso Neto'.*
> *Segundo, en **Calidad Dataplex**, no solo medimos nulos: evaluamos las 7 dimensiones y reglas reales de negocio con **drill-down** hasta la causa raíz.*
> *Tercero, con **Sensitive Data Protection (Cloud DLP)**, detectamos datos personales y aplicamos **Policy Tags** antes de certificar cualquier tabla para RAG."*

**Frase puente al Acto 4:**
> *"Ahora pasemos a la audiencia técnica. ¿Cómo se conecta todo esto por debajo a bases de datos reales, cómo vemos el linaje antes de un despliegue y cómo generamos LookML y Terraform?"*

---

### ⚙️ ACTO 4 · El Arquitecto e Ingeniero — Javier Mendoza, Lead Data Architect (`09:00 – 12:00`)

- **Perfil:** `arquitecto_ingeniero` · **Usuario:** `architect@empresa.com` / `123` · **Tema:** Azul Cielo GCP
- **Misión:** Diseñar conectividad híbrida/multi-cloud, trazabilidad y linaje end-to-end, riesgo técnico en BigQuery, modelos LookML, Dry Run SQL e infraestructura como código.
- **Responsabilidad RACI:** *Accountable (A)* de Conectores Multi-Cloud; *Responsible (R)* de Infraestructura, Pipelines y Linaje.
- **Pestañas exactas que ve (9 módulos):**
  1. `💬 Asistente Técnico & SQL`
  2. `🔌 Conectores & Discovery (GCP/SQL)` *(exclusiva)*
  3. `🧠 Knowledge Studio & OKF` `[L400]`
  4. `🩺 Calidad Dataplex & Negocio`
  5. `🛡️ SDP: Pipelines & BigQuery Risk`
  6. `🏷️ Metadatos & Tagging`
  7. `🔗 Linaje End-to-End & Impacto` *(exclusiva)*
  8. `📊 Modelos LookML Semánticos`
  9. `⚡ Esquemas Técnicos & Queries`

**El Dolor que Resuelve:**
Los clientes nunca viven en una sola base de datos: tienen BigQuery, GCS, MySQL/PostgreSQL externos, y escenarios AWS/Azure. Javier necesita **conectar sin fricción**, **ver dependencias antes de modificar un esquema**, **evitar queries costosos** y **exportar artefactos versionables (LookML, OKF ZIP, Terraform)**.

**Paso a paso en vivo:**
1. Cambia al perfil **⚙️ El Arquitecto e Ingeniero**.
2. Abre **`🔌 Conectores & Discovery (GCP/SQL)`**:
   - Muestra el proyecto GCP activo (**`gobiernodatos`**, **97 activos** catalogados en datasets como `governed_data_raw`, `governed_data_curated`, `governed_data_enriched`, `datosretail`, `facturacion`, buckets GCS).
   - Muestra el conector **MySQL externo en vivo (`bdcomercial2`)** con las 5 tablas sincronizadas: `clientes`, `detalles_ventas`, `productos`, `promociones`, `resumen_comercial_consolidado` — y destaca que se pueden filtrar tablas específicas por lista o CSV, y que los conectores AWS/Azure quedan listos para activar.
3. Abre **`🧠 Knowledge Studio & OKF` `[L400]`** (enfoque técnico):
   - **`🕸️ 3. Grafo Insights (Joins)`**: muestra el grafo generado con escaneo real en `gobiernodatos` (**57 nodos, 199 aristas y 18 queries analizadas**) que descubre joins y relaciones reales.
   - **`📦 4. Bundle OKF & Terraform`**: muestra la exportación del **bundle OKF descargable en ZIP** y el código **Terraform IaC** declarativo para GitOps.
4. Abre **`🔗 Linaje End-to-End & Impacto`**:
   - Visualiza el grafo de trazabilidad (*origen transaccional → raw → curated → enriched → reporte*).
5. Abre **`📊 Modelos LookML Semánticos`**:
   - Genera una vista `.view.lkml` lista para copiar/descargar desde BigQuery.
6. En **`💬 Asistente Técnico & SQL`**, ejecuta un prompt de **Dry Run + respuesta en 6 pasos**.

**Prompts listos para copiar y pegar:**
- `Lista los datasets, esquemas y conectores activos en gobiernodatos`
- `Ejecuta un Dry Run SQL con enmascaramiento PII sobre governed_data_curated.customer`
- `Muestra el linaje end-to-end y análisis de impacto de governed_data_enriched.customer`
- `Ejecuta SDP Risk Analysis (k-anonymity) sobre governed_data_curated.customer`
- `Genera el modelo LookML (.view.lkml) para lab02_gold_governed.resumen_financiero_clientes`

**Qué dices (Guion hablado):**
> *"Para nuestros equipos de arquitectura e ingeniería, Javier tiene control técnico real sin abandonar el gobierno. Desde aquí conectamos BigQuery en `gobiernodatos` y una base **MySQL externa (`bdcomercial2`)** en vivo, filtrando exactamente qué tablas gobernar. En **Knowledge Studio** vemos el **grafo real de joins** (57 nodos y 199 aristas inferidas desde consultas reales) y exportamos tanto el **bundle OKF** como **Terraform IaC** para GitOps. Y si Javier pregunta por una tabla o pega un SQL en el chat, el agente responde en nuestro formato auditable de **6 pasos**, corre **Dry Run con tope de 20 GB** y aplica **enmascaramiento Zero-PII**."*

**Frase puente al Acto 5:**
> *"Hasta aquí todo está gobernado, seguro y conectado. Falta la pregunta que siempre frena o aprueba un proyecto en la nube: **¿cuánto estamos gastando y qué pasa con nuestras cuotas?** Para eso cerramos con Carlos, nuestro Administrador del Billing."*

---

### 💳 ACTO 5 · El Administrador del Billing — Carlos Benítez, FinOps Lead (`12:00 – 13:45`)

- **Perfil:** `administrador_billing` · **Usuario:** `billing@empresa.com` / `123` · **Tema:** Ámbar Pastel GCP
- **Misión:** Monitorear costos reales de GCP, presupuestos, forecast, facturación por servicio/proyecto y supervisar cuotas críticas para prevenir sobrecostos o caídas operativas.
- **Responsabilidad RACI:** *Accountable (A)* de Agente BigQuery, Presupuestos y Solicitud de Cuotas; *Responsible (R)* de Auditoría FinOps.
- **Pestañas exactas que ve (SOLO 2 módulos — RBAC de mínimo privilegio):**
  1. `🤖 Agente FinOps BigQuery` `[Activo]`
  2. `⚡ Cuotas y Límites GCP` `[Activo]`

**Detalle poderoso para resaltar:**
> *¡Fíjense que al cambiar a FinOps **desaparecen las demás pestañas**!* Eso demuestra **separación de funciones (Separation of Duties)** y **mínimo privilegio**: el equipo financiero no necesita ver esquemas ni tocar reglas de calidad o DLP; tiene un espacio limpio, enfocado y conectado a datos reales de facturación.

**Paso a paso en vivo:**
1. Cambia al perfil **💳 El Administrador del Billing**.
2. Abre **`🤖 Agente FinOps BigQuery`**:
   - Explica que se conecta al **Agente Nativo de BigQuery Studio (Conversational Analytics / `geminidataanalytics`)** sobre el export real de facturación (`gobiernodatos.billing.facturacion` / billing account Argolis).
   - Señala los datos de referencia: presupuesto mensual **`$1,500 USD`**, gasto acumulado **`$1,073.03 USD`** (`71.5%` burn rate), forecast de cierre **`$1,279.38 USD`**.
   - Haz una pregunta en lenguaje natural y muestra respuesta + gráfico.
3. Abre **`⚡ Cuotas y Límites GCP`**:
   - Muestra el monitoreo en vivo vía **Cloud Quotas API & Cloud Monitoring** y el flujo para **solicitar aumento de cuota** antes de que una app se caiga en producción.

**Prompts listos para copiar y pegar:**
- `¿Cuáles son los 5 servicios con mayor costo facturado según el agente de BigQuery?`
- `Muestra la facturación real de BigQuery agrupada por Proyecto y por Servicio`
- `¿Qué servicios consumieron mayor presupuesto este ciclo (Vertex AI, BigQuery, Compute)?`
- `¿Cuál es el estado de las cuotas críticas en nuestros proyectos GCP y qué recomendaciones FinOps sugieres?`

**Qué dices (Guion hablado):**
> *"Noten inmediatamente el cambio de interfaz: Carlos solo ve **2 módulos**. Principio de mínimo privilegio real. Aquí conversa directamente con el **Agente Nativo de BigQuery Studio** sobre la facturación real de Google Cloud para ver en segundos qué proyecto o servicio consume más, con presupuesto, forecast y burn rate. Y al lado supervisa **Cuotas y Límites GCP** en vivo, evitando que un pico de tráfico o de IA nos detenga la operación."*

---

### 🏆 ACTO FINAL · Cierre e Impacto (`13:45 – 15:00`)

**Diagrama de arquitectura para cerrar con solidez técnica:**

```mermaid
flowchart TB
    UI["🎨 SPA Web Google Cloud Pastel<br/>5 Perfiles RBAC • / • /pitch • /slides"]
    AUTH["🔐 Identidad & Guardrails<br/>Admin LDAP • Google OAuth 2.0 • IAP • CORS & CSP"]
    API["⚡ FastAPI en Google Cloud Run<br/>Usuario no-root • Imagen SHA inmutable • Scale-to-zero"]
    BRAIN["🧠 Core Agent Brain<br/>11 Intenciones • Formato 6 Pasos • Privacy Guard (Zero-PII)"]
    MODS["🧩 10 Módulos Desacoplados<br/>1 Catálogo · 2 SDP/DLP · 3 Calidad 7D · 4 Linaje · 5 Privacidad<br/>6 Stewards/RAG · 7 Policy-as-Code MCP · 8 LookML · 9 FinOps/Cuotas · 10 Knowledge Studio OKF"]
    GCP["☁️ APIs Nativas GCP & Multi-Cloud<br/>BigQuery · Knowledge Catalog · Dataplex · Cloud DLP · Lineage<br/>Firestore Native · Cloud Quotas · Monitoring · Conversational Analytics · MySQL/SQL"]

    UI --> AUTH --> API --> BRAIN --> MODS --> GCP
```

**Los 3 mensajes para cerrar (dilos mirando a la audiencia):**
1. **Un solo agente, 5 lenguajes:** Cada persona —CDO, Gestor, Steward/DPO, Arquitecto y FinOps— ve exactamente lo que necesita para decidir y actuar hoy.
2. **IA confiable por diseño:** De un PDF de glosario a contexto **OKF**, calidad en **7 dimensiones**, protección **SDP/DLP Zero-PII** y **Policy as Code** — todo listo para alimentar agentes en Vertex AI y BigQuery sin alucinaciones ni fugas.
3. **Listo para operar en la realidad:** Desplegado serverless en **Google Cloud Run** con persistencia en **Firestore Native**, conectividad híbrida (GCP + MySQL externo), control **FinOps en vivo** y exportación declarativa en **Terraform IaC**.

> *"El objetivo no es agregar más burocracia al dato; es **quitarle la fricción al gobierno** para que la empresa pueda acelerar en analítica e Inteligencia Artificial **con confianza, trazabilidad y control de costos**. Muchas gracias, abrimos preguntas."*

---

## 🧩 Resumen Rápido de los 10 Módulos (Referencia del Presentador)

| # | Módulo | Servicio / Estándar | Qué aporta en 1 línea |
| :---: | :--- | :--- | :--- |
| **1** | **Catálogo Activo** | Knowledge Catalog / Dataplex | Búsqueda unificada (97 activos), edición en lenguaje natural y *Golden Queries*. |
| **2** | **Sensitive Data Protection** | Cloud DLP / SDP | Detección PII, *Risk Analysis (k-anonymity)*, triggers y *BigQuery Policy Tags*. |
| **3** | **Calidad de Datos** | Dataplex Data Quality | 7 dimensiones de calidad + reglas de negocio con umbrales dinámicos y *drill-down*. |
| **4** | **Linaje y Trazabilidad** | Data Catalog Lineage | Grafos end-to-end y análisis de impacto antes de cambiar esquemas. |
| **5** | **Privacidad y Cumplimiento** | Privacy Guard | Regla *Metadata-Only* (Zero-PII) + controles de seguridad en cada respuesta. |
| **6** | **Data Stewards & IA** | AI Readiness Engine | Dueños de datos, matriz RACI, glosario y certificación de datasets para RAG/LLM. |
| **7** | **Policy as Code & MCP** | Knowledge Catalog MCP | Compliance Scorecard, generación de políticas YAML y auto-remediación 1-clic. |
| **8** | **Gobernanza Semántica** | Looker / LookML | Métricas oficiales certificadas y generador automático de `.view.lkml`. |
| **9** | **FinOps, Billing & Cuotas** | BigQuery Studio Agent + Cloud Quotas | Chat analítico sobre facturación real + monitoreo y solicitud de cuotas GCP. |
| **10** | **Knowledge Studio & OKF** | Open Knowledge Format + Vertex AI + Terraform | **PDF → OKF**, escaneo multi-producto GCP/SDP, grafo de joins (57 nodos / 199 aristas), ZIP OKF + **Terraform IaC** y prueba semántica. |

---

## ⏱️ 3 Versiones Según el Tiempo que Tengas

### ⚡ Versión 2 Minutos (Elevator Pitch)
- `0:00–0:30` El problema: datos rotos, PII expuesta y glosarios en PDF frenan la IA.
- `0:30–1:15` La solución: **1 hub con 5 perfiles** (CDO, Gestor, Guardián, Arquitecto, FinOps) sobre Google Cloud con respuesta auditable en 6 pasos y regla Zero-PII.
- `1:15–1:45` Diferenciador: **Módulo 10 (PDF → OKF + Grafo de Joins + Terraform)** + **Módulo 9 (Agente FinOps BigQuery real)**.
- `1:45–2:00` Cierre: corriendo en vivo en Cloud Run, híbrido (BigQuery + MySQL).

### 🚀 Versión 7 Minutos (Demo Express con Cliente)
- `0:00–1:00` Historia + Login con **Admin LDAP**.
- `1:00–1:45` **👔 CDO**: Tablero de Valor & ROI + Compliance Scorecard.
- `1:45–2:30` **📋 Gestor**: Madurez + RACI + Policy as Code.
- `2:30–4:15` **🛡️ Guardián**: `Knowledge Studio` (**PDF → OKF**) + Calidad con drill-down + SDP/PII.
- `4:15–5:45` **⚙️ Arquitecto**: Conectores (`gobiernodatos` + MySQL `bdcomercial2`) + Grafo Insights + Dry Run SQL en 6 pasos.
- `5:45–6:45` **💳 FinOps**: Agente BigQuery Billing + Cuotas (resaltar RBAC de 2 pestañas).
- `6:45–7:00` Cierre y siguientes pasos (PoC).

### 🎓 Versión 15 Minutos (Sustentación Completa / TechWise)
- Usa el guion completo de los **Actos 0 al Final** de este documento.
- **Tip pro:** Puedes abrir **`/pitch`** (trae **cronómetro integrado de 15:00**, toggle **ES/EN** y botón **🎤 Guion**) o **`/slides`** para los primeros minutos y saltar con el botón **`🚀 Live Hub`** a la demo en vivo.

---

## 🛡️ Preguntas Difíciles y Respuestas Claras (Battle Cards Q&A)

| Pregunta de la Audiencia | Respuesta Clara y Directa |
| :--- | :--- |
| **1. ¿El agente lee o filtra datos confidenciales (PII) hacia el LLM?** | **No.** Opera bajo el principio *Metadata-Only* (Módulo 5 Privacy Guard): trabaja sobre esquemas, métricas de calidad, linaje y tags. Cuando se hace preview SQL aplica enmascaramiento PII y `Dry Run` con límites estrictos. |
| **2. ¿Esto reemplaza a Dataplex, Knowledge Catalog o Cloud DLP?** | **No, los potencia y unifica.** Es una capa de orquestación agéntica *sobre* los servicios nativos de Google Cloud para que cualquier perfil los use en lenguaje natural y en un flujo guiado, sin perder la gobernanza nativa. |
| **3. ¿Solo sirve para Google Cloud o también bases externas?** | Es **híbrido y multi-cloud**. Ya opera en vivo con BigQuery/GCS (`gobiernodatos`) y una base **MySQL externa (`bdcomercial2`)** con filtro de tablas o CSV, y deja preparados conectores para PostgreSQL, AWS y Azure. |
| **4. ¿Cómo evitan que un usuario lance un query que dispare la factura?** | Aplicamos guardrails deterministas: `BQ_REQUIRE_WHERE=true`, tope `BQ_MAX_BYTES_BILLED` (20 GB), timeout de 60 segundos y validación `Dry Run` previa antes de ejecutar. |
| **5. ¿Qué es exactamente el formato OKF del Módulo 10?** | *Open Knowledge Format*: convierte documentos de negocio (como el PDF de glosario retail) en archivos Markdown/YAML versionables con términos, definiciones y reglas listas para publicar en Knowledge Catalog y hacer *grounding* en agentes de IA. |
| **6. ¿Cómo garantizan que alguien de negocio no toque infraestructura o billing?** | Con **RBAC por perfil** persistido en Firestore Native, respaldado por **Google OAuth 2.0 / IAP**. Ejemplo visible en vivo: el perfil FinOps solo tiene acceso a sus 2 módulos (`Agente FinOps BigQuery` y `Cuotas y Límites GCP`). |
| **7. ¿Cómo se lleva esto de demo a producción empresarial?** | La imagen se compila de forma inmutable (tag con SHA de Git) como usuario no-root en Cloud Run. Para producción se habilita **IAP** (quitando `--allow-unauthenticated`), **Service Account dedicada de mínimo privilegio**, secretos en **Secret Manager** y gestión declarativa con **Terraform IaC** (que el propio Módulo 10 ayuda a exportar). |
| **8. ¿Qué pasa si queremos empezar rápido con un piloto (PoC)?** | Con el perfil **Gestor** armamos un roadmap de 3 sprints: Sprint 1 conectar 1 dataset BigQuery + 1 fuente externa y generar el OKF desde su glosario PDF; Sprint 2 calidad Dataplex + escaneo SDP/PII; Sprint 3 LookML + FinOps/Cuotas. |

---

## ✅ Checklist Rápido (2 Minutos Antes de Presentar)

- [ ] Abrir la URL en una pestaña limpia (`https://gobierno-datos-agent-version2-6qwmj7xhpa-uc.a.run.app/` o `http://localhost:8085/`) para evitar *cold start* en Cloud Run.
- [ ] Tener a mano (si usas soporte visual) una segunda pestaña con **`/pitch`** o **`/slides`**.
- [ ] Tener el archivo `docs/Glosario_Negocio_Retail_Demo_OKF.pdf` listo por si quieres subirlo en vivo en `Knowledge Studio → 1. PDF → OKF`.
- [ ] Probar el login con **Admin LDAP** (`admin@anitaquevedo.altostrat.com`) y verificar que el selector de los **5 perfiles** cambia los colores pasteles y pestañas.
- [ ] Recordar la orden recomendada del recorrido: **👔 CDO → 📋 Gestor → 🛡️ Guardián → ⚙️ Arquitecto → 💳 FinOps** (*del "¿por qué?" al "¿cuánto cuesta?"*).
