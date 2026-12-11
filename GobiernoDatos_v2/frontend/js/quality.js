/**
 * Dataplex Data Quality, Live GCP DataScans & Advanced Business Quality Rules
 */

let allQualityAssets = [];
let currentQualityOriginFilter = "ALL";
let allRealDataplexScans = [];

function initQuality() {
  loadQualityDimensionsFramework();
  loadQualitySelector();
  loadGlobalHealthBreakdown();
  loadRealDataplexConsoleScans(false);
  loadBusinessQualityRules();
}

async function loadQualityDimensionsFramework() {
  const container = document.getElementById("quality-dimensions-framework-container");
  const countBadge = document.getElementById("quality-dimensions-count-badge");
  if (!container) return;

  try {
    const res = await fetch(`${API_BASE}/api/quality/dimensions`);
    const data = await res.json();
    if (data.status === "success") {
      const dims = data.data || [];
      if (countBadge) countBadge.textContent = `${dims.length} Dimensiones Activas`;

      const badgeMap = {
        "Completitud": "badge-blue",
        "Unicidad": "badge-purple",
        "Validez": "badge-emerald",
        "Consistencia": "badge-amber",
        "Exactitud": "badge-blue",
        "Integridad": "badge-purple",
        "Oportunidad": "badge-emerald"
      };

      container.innerHTML = `
        <table class="table-clean" style="font-size: 0.8rem;">
          <thead>
            <tr>
              <th>Dimensión</th>
              <th>Definición</th>
              <th>Ejemplo de Regla (MDM)</th>
              <th>Estado de Aplicación</th>
            </tr>
          </thead>
          <tbody>
            ${dims.map(d => `
              <tr>
                <td><span class="stat-metric-badge ${badgeMap[d.dimension] || "badge-purple"}">● ${escapeHtml(d.dimension)}</span></td>
                <td style="color: var(--text-main); font-weight: 500;">${escapeHtml(d.definicion)}</td>
                <td style="color: var(--gcp-pastel-blue-text); font-family: 'JetBrains Mono', monospace; font-size: 0.75rem;">${escapeHtml(d.ejemplo_regla_mdm)}</td>
                <td><span class="stat-metric-badge badge-emerald">✅ Aplicada por Agente</span></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      `;
    }
  } catch (err) {
    console.error("Error loading quality dimensions framework:", err);
  }
}

function toggleAddDimensionForm() {
  const el = document.getElementById("add-dimension-form-container");
  if (el) el.style.display = el.style.display === "none" ? "block" : "none";
}

async function submitNewQualityDimension() {
  const nameEl = document.getElementById("new-dim-name");
  const defEl = document.getElementById("new-dim-def");
  const mdmEl = document.getElementById("new-dim-mdm");
  if (!nameEl || !defEl || !mdmEl) return;

  const nombre = nameEl.value.trim();
  const definicion = defEl.value.trim();
  const ejemplo_regla_mdm = mdmEl.value.trim();
  if (!nombre || !definicion || !ejemplo_regla_mdm) {
    showToast("Completa todos los campos para incorporar la dimensión.", "error");
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/quality/dimensions/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre, definicion, ejemplo_regla_mdm })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      showToast(data.message || "Dimensión incorporada exitosamente.", "success");
      nameEl.value = "";
      defEl.value = "";
      mdmEl.value = "";
      toggleAddDimensionForm();
      loadQualityDimensionsFramework();
    } else {
      showToast(data.message || "Error al agregar dimensión.", "error");
    }
  } catch (err) {
    console.error("Error adding dimension:", err);
    showToast("Error al incorporar la dimensión.", "error");
  }
}

function getAssetOriginInfo(asset) {
  const cloud = (asset?.cloud || "").toUpperCase();
  const id = (asset?.id || "").toLowerCase();

  if (cloud.includes("MYSQL") || id.includes("mysql")) {
    return {
      key: "MYSQL",
      groupLabel: "🐬 Base de Datos Externa (MySQL Online)",
      pillLabel: "🐬 MySQL",
      icon: "🐬",
      badgeClass: "badge-amber"
    };
  } else if (cloud.includes("POSTGRES") || id.includes("postgres") || id.includes("pg")) {
    return {
      key: "POSTGRES",
      groupLabel: "🐘 Google Cloud SQL (PostgreSQL)",
      pillLabel: "🐘 PostgreSQL",
      icon: "🐘",
      badgeClass: "badge-purple"
    };
  } else if (cloud === "GCP" || cloud.includes("BIGQUERY") || id.includes("gcp") || id.includes("bq")) {
    return {
      key: "GCP",
      groupLabel: "☁️ Google Cloud Platform (BigQuery Lakehouse)",
      pillLabel: "☁️ GCP BigQuery",
      icon: "☁️",
      badgeClass: "badge-blue"
    };
  } else {
    return {
      key: "HYBRID",
      groupLabel: "🌐 Otras Fuentes Conectadas",
      pillLabel: "🏢 Híbrido",
      icon: "🏢",
      badgeClass: "badge-purple"
    };
  }
}

async function loadQualitySelector() {
  const selectEl = document.getElementById("quality-asset-select");
  if (!selectEl) return;

  try {
    const assets = typeof getCachedCatalogAssets === "function"
      ? await getCachedCatalogAssets(true)
      : (await (await fetch(`${API_BASE}/api/catalog/assets`)).json()).data || [];

    const activeProj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";
    allQualityAssets = [...assets]
      .filter(a => {
        const c = (a.cloud || "").toUpperCase();
        return c !== "AWS" && c !== "AZURE";
      })
      .sort((a, b) => {
        const aHost = (a.project_or_db === activeProj || a.project_id === activeProj) ? 0 : 1;
        const bHost = (b.project_or_db === activeProj || b.project_id === activeProj) ? 0 : 1;
        if (aHost !== bHost) return aHost - bHost;
        return (a.cloud === "GCP" ? 0 : 1) - (b.cloud === "GCP" ? 0 : 1);
      });

    currentQualityOriginFilter = "ALL";
    renderQualityOriginPills();
    renderQualityAssetOptions();
  } catch (err) {
    console.error("Error loading quality assets:", err);
  }
}

function renderQualityOriginPills() {
  const container = document.getElementById("quality-origin-pills");
  if (!container) return;

  const counts = { ALL: allQualityAssets.length, GCP: 0, MYSQL: 0, POSTGRES: 0, HYBRID: 0 };
  allQualityAssets.forEach(a => {
    const info = getAssetOriginInfo(a);
    counts[info.key] = (counts[info.key] || 0) + 1;
  });

  const pills = [{ key: "ALL", label: `🌐 Sincronizados (${counts.ALL})` }];
  if (counts.GCP > 0) pills.push({ key: "GCP", label: `☁️ GCP BigQuery (${counts.GCP})` });
  if (counts.MYSQL > 0) pills.push({ key: "MYSQL", label: `🐬 MySQL (${counts.MYSQL})` });
  if (counts.POSTGRES > 0) pills.push({ key: "POSTGRES", label: `🐘 PostgreSQL (${counts.POSTGRES})` });
  if (counts.HYBRID > 0) pills.push({ key: "HYBRID", label: `⚡ Híbridas (${counts.HYBRID})` });

  container.innerHTML = pills.map(p => {
    const isActive = currentQualityOriginFilter === p.key;
    const activeStyle = isActive
      ? "background: var(--gcp-pastel-blue-bg); border: 1.5px solid var(--gcp-pastel-blue-border); color: var(--gcp-pastel-blue-text); font-weight: 700;"
      : "background: var(--bg-app); border: 1px solid var(--border-light); color: var(--text-muted);";

    return `
      <button type="button" class="btn-secondary" style="font-size: 0.72rem; padding: 0.25rem 0.6rem; border-radius: 20px; cursor: pointer; ${activeStyle}" onclick="filterQualityAssetsByOrigin('${p.key}')">
        ${p.label}
      </button>
    `;
  }).join("");
}

function filterQualityAssetsByOrigin(originKey) {
  currentQualityOriginFilter = originKey;
  renderQualityOriginPills();
  renderQualityAssetOptions();
}

function renderQualityAssetOptions() {
  const selectEl = document.getElementById("quality-asset-select");
  const resultsCont = document.getElementById("quality-results-container");
  const badgeEl = document.getElementById("quality-asset-origin-badge");
  if (!selectEl) return;

  let filtered = allQualityAssets;
  if (currentQualityOriginFilter !== "ALL") {
    filtered = allQualityAssets.filter(a => getAssetOriginInfo(a).key === currentQualityOriginFilter);
  }

  if (filtered.length === 0) {
    selectEl.innerHTML = `<option value="">(Sin tablas sincronizadas — Conecta una fuente en Discovery)</option>`;
    if (badgeEl) {
      badgeEl.className = "stat-metric-badge badge-amber";
      badgeEl.textContent = "○ Sin fuentes conectadas";
    }
    if (resultsCont) {
      resultsCont.innerHTML = typeof renderNotConnectedEmptyState === "function"
        ? renderNotConnectedEmptyState(
            "Calidad Dataplex & 7 Dimensiones MDM",
            "Aún no hay tablas sincronizadas. Conecta tu proyecto/datasets de GCP BigQuery o MySQL/PostgreSQL en Conectores & Discovery y aquí aparecerán exclusivamente las tablas sincronizadas."
          )
        : `<div class="pastel-card" style="text-align:center;color:var(--text-muted);">Sin tablas sincronizadas.</div>`;
    }
    return;
  }

  const grouped = {};
  filtered.slice(0, 120).forEach(a => {
    const info = getAssetOriginInfo(a);
    if (!grouped[info.groupLabel]) grouped[info.groupLabel] = [];
    grouped[info.groupLabel].push(a);
  });

  let html = "";
  let firstAssetId = null;

  for (const [groupLabel, assets] of Object.entries(grouped)) {
    html += `<optgroup label="${escapeHtml(groupLabel)} (${assets.length})">`;
    assets.forEach(a => {
      if (!firstAssetId) firstAssetId = a.id;
      const proj = a.project_or_db || a.project_id || a.cloud;
      const score = a.dataplex_quality?.overall_score ?? 95;
      html += `<option value="${escapeHtml(a.id)}">[${escapeHtml(proj)}] ${escapeHtml(a.dataset || "db")}.${escapeHtml(a.table_name || a.name)} — Score: ${score}%</option>`;
    });
    html += `</optgroup>`;
  }

  selectEl.innerHTML = html;

  const activeProj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";
  const preferred = filtered.find(a =>
    (a.project_or_db === activeProj || a.project_id === activeProj) &&
    (a.dataset === "governed_data_curated" || a.dataset === "lab02_gold_governed")
  );
  const initialId = preferred ? preferred.id : firstAssetId;
  if (initialId) {
    selectEl.value = initialId;
    onQualityAssetSelectChange(initialId);
  }
}

function onQualityAssetSelectChange(assetId) {
  if (!assetId) return;
  const targetAsset = allQualityAssets.find(a => a.id === assetId);
  const badgeEl = document.getElementById("quality-asset-origin-badge");
  if (badgeEl && targetAsset) {
    const info = getAssetOriginInfo(targetAsset);
    badgeEl.className = `stat-metric-badge ${info.badgeClass}`;
    badgeEl.textContent = `${info.icon} Origen: ${targetAsset.project_or_db || targetAsset.cloud || info.key}`;
  }
  runQualityScanForAsset(assetId);
}

async function loadGlobalHealthBreakdown() {
  const alertsCont = document.getElementById("quality-alerts-container");
  if (!alertsCont) return;

  try {
    const res = await fetch(`${API_BASE}/api/quality/health`);
    const data = await res.json();
    if (data.status === "success" && data.data) {
      const alerts = data.data.alerts || [];
      if (alerts.length === 0) {
        alertsCont.innerHTML = `<div style="color: var(--gcp-pastel-green-text); font-size: 0.82rem;">✅ Todos los activos gobernados cumplen el umbral mínimo de calidad (>90%).</div>`;
      } else {
        alertsCont.innerHTML = alerts.slice(0, 10).map(al => `
          <div style="background: var(--gcp-pastel-red-bg); border: 1px solid var(--gcp-pastel-red-border); padding: 0.7rem; border-radius: var(--radius-sm); margin-bottom: 0.5rem;">
            <div style="display: flex; justify-content: space-between;">
              <strong style="color: var(--gcp-pastel-red-text); font-size: 0.82rem;">${escapeHtml(al.name)} (${escapeHtml(al.cloud)})</strong>
              <span style="font-weight: 700; color: var(--gcp-pastel-red-text);">${al.score}%</span>
            </div>
            <p style="color: var(--text-main); font-size: 0.75rem; margin-top: 0.2rem;">${escapeHtml(al.issue)}</p>
          </div>
        `).join("");
      }
    }
  } catch (err) {
    console.error("Error loading health breakdown:", err);
  }
}

async function runQualityScanForAsset(assetId) {
  const container = document.getElementById("quality-results-container");
  if (!container) return;

  container.innerHTML = `
    <div class="pastel-card" style="text-align: center; padding: 1.5rem; color: var(--gcp-pastel-blue-text);">
      ⏳ Ejecutando escaneo de calidad en tiempo real sobre BigQuery & Dataplex...
    </div>
  `;

  try {
    const res = await fetch(`${API_BASE}/api/quality/scan/${encodeURIComponent(assetId)}`);
    const data = await res.json();
    if (!res.ok || data.status !== "success") {
      container.innerHTML = `<div class="pastel-card" style="color: var(--gcp-pastel-red-text);">❌ ${escapeHtml(data.detail || "No se pudo ejecutar el escaneo.")}</div>`;
      return;
    }

    const payload = data.data;
    const q = payload.quality || {};
    const score = q.overall_score ?? 95;
    const rules = q.rule_results || q.rules || [];
    const liveBadge = payload.is_live_bq
      ? `<span class="stat-metric-badge badge-emerald">⚡ BigQuery Live SQL (${Number(payload.real_row_count || 0).toLocaleString()} filas)</span>`
      : `<span class="stat-metric-badge badge-blue">📋 Perfil Catálogo</span>`;
    const dataplexLinked = (payload.linked_dataplex_scans || []).length > 0
      ? `<span class="stat-metric-badge badge-purple">☁️ ${payload.linked_dataplex_scans.length} Dataplex DataScan(s) en GCP</span>`
      : "";

    const badgeMap = {
      "Completitud": "badge-blue",
      "Unicidad": "badge-purple",
      "Validez": "badge-emerald",
      "Consistencia": "badge-amber",
      "Exactitud": "badge-blue",
      "Integridad": "badge-purple",
      "Oportunidad": "badge-emerald"
    };

    const isPassed = score >= 90;
    const scoreBg = isPassed ? "var(--gcp-pastel-green-bg)" : "var(--gcp-pastel-red-bg)";
    const scoreBorder = isPassed ? "var(--gcp-pastel-green-border)" : "var(--gcp-pastel-red-border)";
    const scoreText = isPassed ? "var(--gcp-pastel-green-text)" : "var(--gcp-pastel-red-text)";
    const scoreAccent = isPassed ? "var(--gcp-green)" : "var(--gcp-red)";

    container.innerHTML = `
      <div class="pastel-card" style="border-top: 4px solid ${scoreAccent}; padding: 1.25rem;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.15rem; border-bottom: 1px solid var(--border-light); padding-bottom: 1rem;">
          <div>
            <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
              <h3 style="font-size: 1.15rem; font-weight: 800; color: var(--text-main); margin: 0;">${escapeHtml(payload.name)}</h3>
              <span class="stat-metric-badge ${isPassed ? "badge-emerald" : "badge-rose"}" style="font-weight: 700;">
                ${isPassed ? "● Dataplex Aprobado" : "● Requiere Remediación"}
              </span>
              ${liveBadge}
              ${dataplexLinked}
            </div>
            <p style="font-size: 0.78rem; color: var(--gcp-pastel-blue-text); font-family: 'JetBrains Mono', monospace; margin-top: 0.35rem;">
              📍 Recurso: <code>${escapeHtml(payload.resource)}</code> [${escapeHtml(payload.cloud)}]
            </p>
          </div>

          <div style="display: flex; align-items: center; gap: 0.8rem; background: ${scoreBg}; border: 1px solid ${scoreBorder}; padding: 0.6rem 1.05rem; border-radius: var(--radius-md);">
            <div style="text-align: right;">
              <div style="font-size: 0.68rem; text-transform: uppercase; font-weight: 800; color: ${scoreText};">Dataplex Quality Score</div>
              <div style="font-size: 2rem; font-weight: 800; color: ${scoreText}; line-height: 1.1;">${score}%</div>
            </div>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 0.75rem; margin-bottom: 1.15rem;">
          <div style="background: var(--bg-app); border: 1px solid var(--border-light); padding: 0.6rem 0.8rem; border-radius: var(--radius-sm);">
            <div style="font-size: 0.7rem; color: var(--text-muted); font-weight: 600;">📊 Score General</div>
            <div style="font-size: 1.08rem; font-weight: 700; color: var(--text-main);">${score}%</div>
          </div>
          <div style="background: var(--bg-app); border: 1px solid var(--border-light); padding: 0.6rem 0.8rem; border-radius: var(--radius-sm);">
            <div style="font-size: 0.7rem; color: var(--text-muted); font-weight: 600;">⏱️ SLA Frescura</div>
            <div style="font-size: 1.08rem; font-weight: 700; color: var(--text-main);">${q.freshness_hours ?? 1.0}h</div>
          </div>
          <div style="background: var(--bg-app); border: 1px solid var(--border-light); padding: 0.6rem 0.8rem; border-radius: var(--radius-sm);">
            <div style="font-size: 0.7rem; color: var(--text-muted); font-weight: 600;">🧪 Reglas Aprobadas</div>
            <div style="font-size: 1.08rem; font-weight: 700; color: var(--gcp-pastel-green-text);">${q.rules_passed ?? rules.length} / ${q.total_rules ?? rules.length}</div>
          </div>
          <div style="background: var(--bg-app); border: 1px solid var(--border-light); padding: 0.6rem 0.8rem; border-radius: var(--radius-sm);">
            <div style="font-size: 0.7rem; color: var(--text-muted); font-weight: 600;">🛡️ Tasa de Nulos</div>
            <div style="font-size: 1.08rem; font-weight: 700; color: var(--gcp-pastel-blue-text);">${q.null_rate_pct ?? 0.0}%</div>
          </div>
        </div>

        <div style="overflow-x: auto; border: 1px solid var(--border-light); border-radius: var(--radius-md);">
          <table class="table-clean" style="width: 100%; font-size: 0.8rem;">
            <thead>
              <tr>
                <th>Dimensión</th>
                <th>Regla de Calidad</th>
                <th>Ejemplo MDM</th>
                <th style="text-align: center;">Estado</th>
                <th>Detalle de Inspección</th>
              </tr>
            </thead>
            <tbody>
              ${rules.map(r => `
                <tr>
                  <td><span class="stat-metric-badge ${badgeMap[r.dimension] || "badge-blue"}">${escapeHtml(r.dimension || "Calidad")}</span></td>
                  <td><strong style="color: var(--text-main);">${escapeHtml(r.rule)}</strong></td>
                  <td style="color: var(--gcp-pastel-blue-text); font-family: 'JetBrains Mono', monospace; font-size: 0.74rem;">${escapeHtml(r.mdm_example || "-")}</td>
                  <td style="text-align: center;">
                    <span class="stat-metric-badge ${r.status === "PASSED" ? "badge-emerald" : "badge-rose"}">
                      ${r.status === "PASSED" ? "PASÓ" : "FALLÓ"}
                    </span>
                  </td>
                  <td style="color: var(--text-main); line-height: 1.4;">${escapeHtml(r.details)}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) {
    console.error("Error running quality scan:", err);
    container.innerHTML = `<div class="pastel-card" style="color: var(--gcp-pastel-red-text);">❌ Error de conexión al ejecutar el escaneo de calidad.</div>`;
  }
}

async function triggerCreateRealDataplexScan() {
  const selectEl = document.getElementById("quality-asset-select");
  const assetId = selectEl?.value;
  if (!assetId) {
    showToast("Selecciona primero una tabla BigQuery en el selector superior.", "info");
    return;
  }

  showToast("Creando Data Quality Scan real en Google Cloud Dataplex...", "info");
  try {
    const res = await fetch(`${API_BASE}/api/quality/create_dataplex_scan/${encodeURIComponent(assetId)}`, {
      method: "POST"
    });
    const data = await res.json();
    if (res.ok && (data.status === "success" || data.status === "already_exists")) {
      showToast(data.message || "DataScan registrado en Google Cloud Dataplex.", "success");
      await loadRealDataplexConsoleScans(true);
    } else {
      showToast(data.detail || data.message || "No se pudo crear el DataScan en Dataplex.", "error");
    }
  } catch (err) {
    showToast("Error de red al crear DataScan en Dataplex.", "error");
  }
}

async function loadRealDataplexConsoleScans(forceRefresh = false) {
  const tableBody = document.getElementById("real-dataplex-scans-table");
  if (!tableBody) return;

  try {
    const url = `${API_BASE}/api/quality/real_dataplex_scans${forceRefresh ? "?refresh=true" : ""}`;
    const res = await fetch(url);
    const data = await res.json();
    if (res.ok && data.status === "success" && Array.isArray(data.data)) {
      allRealDataplexScans = data.data;
      const dpPath = document.getElementById("dataplex-scans-project-path");
      if (dpPath) {
        dpPath.textContent = data.connected === false
          ? "GCP BigQuery desconectado (0 scans)"
          : `projects/${data.project_id}/locations/${data.location || "us-central1"} (${data.total} scans en alcance sincronizado)`;
      }
      renderDataplexScansRows(allRealDataplexScans, data.connected !== false, data.message);
    }
  } catch (err) {
    console.error("Error loading real dataplex scans:", err);
  }
}

function filterDataplexScansTable(query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) {
    renderDataplexScansRows(allRealDataplexScans, true);
    return;
  }
  const filtered = allRealDataplexScans.filter(s =>
    (s.display_name || "").toLowerCase().includes(q) ||
    (s.scan_id || "").toLowerCase().includes(q) ||
    (s.type || "").toLowerCase().includes(q) ||
    (s.resource || "").toLowerCase().includes(q)
  );
  renderDataplexScansRows(filtered, true);
}

function renderDataplexScansRows(scans, isConnected = true, emptyMsg = "") {
  const tableBody = document.getElementById("real-dataplex-scans-table");
  if (!tableBody) return;
  if (!scans || scans.length === 0) {
    const msg = !isConnected
      ? (emptyMsg || "Google Cloud Platform está desconectado. Conecta y sincroniza un proyecto en 🔌 Conectores & Discovery para ver sus DataScans.")
      : "No se encontraron DataScans de Dataplex para las tablas/datasets sincronizados actualmente.";
    tableBody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: 1.15rem;">${escapeHtml(msg)}</td></tr>`;
    return;
  }
  tableBody.innerHTML = scans.map(s => {
    const typeClass = s.type === "DATA_QUALITY" ? "badge-emerald" : (s.type === "DATA_PROFILE" ? "badge-blue" : "badge-purple");
    return `
      <tr>
        <td>
          <strong style="color: var(--text-main);">${escapeHtml(s.display_name || s.scan_id)}</strong>
          <div style="font-size: 0.7rem; color: var(--text-muted); font-family: 'JetBrains Mono', monospace;">${escapeHtml(s.scan_id || "")}</div>
        </td>
        <td><span class="stat-metric-badge ${typeClass}">${escapeHtml(s.type)}</span></td>
        <td><code style="font-size: 0.74rem; color: var(--gcp-pastel-blue-text);">${escapeHtml(s.resource)}</code></td>
        <td><span class="stat-metric-badge badge-emerald">● ${escapeHtml(s.state || "ACTIVE")}</span></td>
      </tr>
    `;
  }).join("");
}

// --- REGLAS DE NEGOCIO AVANZADAS ---
async function loadBusinessQualityRules() {
  try {
    const res = await fetch(`${API_BASE}/api/quality/business_rules`);
    const data = await res.json();
    if (res.ok && data.status === "success") {
      renderBusinessRulesList(data.data || []);
      if (data.last_evaluation) renderBusinessRulesEvaluation(data.last_evaluation);
    }
  } catch (err) {
    console.error("Error loading business rules:", err);
  }
}

function renderBusinessRulesList(rules) {
  const container = document.getElementById("business-rules-list-container");
  if (!container) return;

  container.innerHTML = rules.map(r => {
    let thresholdInput = "";
    if (r.metric_type === "PERCENT_DEVIATION") {
      thresholdInput = `
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <input type="number" step="1" min="1" max="100" id="threshold-${escapeHtml(r.rule_id)}" class="form-input" style="width: 80px; padding: 0.3rem 0.5rem; font-size: 0.8rem;" value="${r.current_threshold_percent}">
          <span style="font-size: 0.75rem; color: var(--text-muted);">% máx</span>
          <button type="button" class="btn-secondary" style="font-size: 0.7rem; padding: 0.3rem 0.6rem;" onclick="updateThreshold('${escapeHtml(r.rule_id)}')">Guardar</button>
        </div>
      `;
    } else if (r.metric_type === "TOLERANCE_AMOUNT_USD") {
      thresholdInput = `
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <input type="number" step="0.01" min="0" id="threshold-${escapeHtml(r.rule_id)}" class="form-input" style="width: 80px; padding: 0.3rem 0.5rem; font-size: 0.8rem;" value="${r.current_threshold_amount}">
          <span style="font-size: 0.75rem; color: var(--text-muted);">$ USD</span>
          <button type="button" class="btn-secondary" style="font-size: 0.7rem; padding: 0.3rem 0.6rem;" onclick="updateThreshold('${escapeHtml(r.rule_id)}')">Guardar</button>
        </div>
      `;
    } else {
      thresholdInput = `
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <input type="number" step="0.5" min="0.5" id="threshold-${escapeHtml(r.rule_id)}" class="form-input" style="width: 80px; padding: 0.3rem 0.5rem; font-size: 0.8rem;" value="${r.current_threshold_hours}">
          <span style="font-size: 0.75rem; color: var(--text-muted);">horas SLA</span>
          <button type="button" class="btn-secondary" style="font-size: 0.7rem; padding: 0.3rem 0.6rem;" onclick="updateThreshold('${escapeHtml(r.rule_id)}')">Guardar</button>
        </div>
      `;
    }

    return `
      <tr>
        <td>
          <strong style="color: var(--text-main); font-size: 0.85rem;">${escapeHtml(r.name)}</strong>
          <div style="font-size: 0.75rem; color: var(--text-muted);">${escapeHtml(r.description)}</div>
        </td>
        <td><span class="stat-metric-badge badge-purple">${escapeHtml(r.category)}</span></td>
        <td>${thresholdInput}</td>
        <td><span class="stat-metric-badge badge-emerald">● ${escapeHtml(r.status)}</span></td>
      </tr>
    `;
  }).join("");
}

async function updateThreshold(ruleId) {
  const input = document.getElementById(`threshold-${ruleId}`);
  if (!input) return;
  const val = parseFloat(input.value);
  try {
    const res = await fetch(`${API_BASE}/api/quality/business_rules/update_threshold`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rule_id: ruleId, new_threshold: val })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      showToast(data.message || "Umbral actualizado.", "success");
    }
  } catch (err) {
    showToast("Error al actualizar umbral.", "error");
  }
}

async function triggerEvaluateBusinessRules() {
  showToast("Evaluando reglas de negocio y anomalías...", "info");
  try {
    const res = await fetch(`${API_BASE}/api/quality/business_rules/evaluate`, { method: "POST" });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      showToast(`Evaluación completada: ${data.data.failed_rules_count} anomalías detectadas.`, "success");
      renderBusinessRulesEvaluation(data.data);
    }
  } catch (err) {
    showToast("Error al evaluar reglas de negocio.", "error");
  }
}

function renderBusinessRulesEvaluation(evalData) {
  const container = document.getElementById("business-rules-results-container");
  if (!container || !evalData) return;

  const failures = evalData.drill_down_failures || [];
  container.innerHTML = `
    <div style="margin-top: 1rem;">
      <div class="card-grid" style="margin-bottom: 1rem;">
        <div class="pastel-card" style="border-top: 3px solid var(--gcp-red);">
          <span class="stat-metric-badge badge-rose">ESTADO DE REGLAS DE NEGOCIO</span>
          <div style="font-size: 1.35rem; font-weight: 800; color: var(--text-main);">${escapeHtml(evalData.overall_status)}</div>
          <p style="font-size: 0.78rem; color: var(--text-muted);">${evalData.failed_rules_count} alertas • ${evalData.passed_rules_count} conformes</p>
        </div>
        <div class="pastel-card" style="border-top: 3px solid var(--gcp-blue);">
          <span class="stat-metric-badge badge-blue">ÚLTIMA AUDITORÍA</span>
          <div style="font-size: 1.05rem; font-weight: 700; color: var(--text-main);">${escapeHtml(evalData.evaluated_at)}</div>
          <p style="font-size: 0.78rem; color: var(--text-muted);">${evalData.total_rules_evaluated} reglas evaluadas.</p>
        </div>
      </div>

      ${failures.length > 0 ? `
        <div class="pastel-card" style="border-left: 4px solid var(--gcp-red);">
          <h4 style="font-size: 0.95rem; font-weight: 700; color: var(--gcp-pastel-red-text); margin-bottom: 0.75rem;">🔍 Drill-Down de Anomalías Detectadas</h4>
          ${failures.map(f => `
            <div style="background: var(--bg-app); border: 1px solid var(--border-light); border-radius: var(--radius-sm); padding: 0.85rem; margin-bottom: 0.75rem;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <strong style="color: var(--text-main); font-size: 0.88rem;">${escapeHtml(f.rule_name)}</strong>
                <span class="stat-metric-badge badge-rose">Entidad: ${escapeHtml(f.failed_entity)}</span>
              </div>
              <div style="margin-top: 0.5rem; overflow-x: auto;">
                <table class="table-clean" style="font-size: 0.78rem;">
                  <thead><tr>${Object.keys((f.sample_records || [])[0] || {}).map(k => `<th>${escapeHtml(k)}</th>`).join("")}</tr></thead>
                  <tbody>${(f.sample_records || []).map(rec => `<tr>${Object.values(rec).map(v => `<td>${escapeHtml(String(v))}</td>`).join("")}</tr>`).join("")}</tbody>
                </table>
              </div>
              <div style="margin-top: 0.5rem; font-size: 0.78rem; color: var(--gcp-pastel-blue-text);">
                💡 <strong>Remediación:</strong> ${escapeHtml(f.suggested_remediation)}
              </div>
            </div>
          `).join("")}
        </div>
      ` : `
        <div style="background: var(--gcp-pastel-green-bg); border: 1px solid var(--gcp-pastel-green-border); padding: 1rem; border-radius: var(--radius-sm); color: var(--gcp-pastel-green-text); text-align: center;">
          🎉 Cero anomalías en ventas o conciliación financiera.
        </div>
      `}
    </div>
  `;
}

window.initQuality = initQuality;
window.toggleAddDimensionForm = toggleAddDimensionForm;
window.submitNewQualityDimension = submitNewQualityDimension;
window.filterQualityAssetsByOrigin = filterQualityAssetsByOrigin;
window.onQualityAssetSelectChange = onQualityAssetSelectChange;
window.runQualityScanForAsset = runQualityScanForAsset;
window.loadRealDataplexConsoleScans = loadRealDataplexConsoleScans;
window.filterDataplexScansTable = filterDataplexScansTable;
window.triggerCreateRealDataplexScan = triggerCreateRealDataplexScan;
window.updateThreshold = updateThreshold;
window.triggerEvaluateBusinessRules = triggerEvaluateBusinessRules;
