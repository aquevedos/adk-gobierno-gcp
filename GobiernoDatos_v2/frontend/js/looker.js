/**
 * Looker Semantic Layer, Interactive LookML Studio (.view.lkml + .model.lkml) & Metric Governance
 */

const lookerState = {
  viewCode: "",
  modelCode: "",
  activeTab: "view",
  activeTableName: "governed_table"
};

async function initLooker() {
  await Promise.all([
    populateLookerAssetSelector(),
    loadLookerMetrics()
  ]);
}

async function populateLookerAssetSelector() {
  const select = document.getElementById("looker-asset-select");
  const viewer = document.getElementById("lookml-studio-code");
  const metaBadge = document.getElementById("lookml-studio-meta");
  if (!select) return;

  try {
    const assets = typeof getCachedCatalogAssets === "function"
      ? await getCachedCatalogAssets(true)
      : (await (await fetch(`${API_BASE}/api/catalog/assets`)).json()).data || [];

    const activeProj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";
    const sorted = [...assets].sort((a, b) => {
      const aHost = (a.project_or_db === activeProj || a.project_id === activeProj) ? 0 : 1;
      const bHost = (b.project_or_db === activeProj || b.project_id === activeProj) ? 0 : 1;
      if (aHost !== bHost) return aHost - bHost;
      const aGcp = a.cloud === "GCP" ? 0 : 1;
      const bGcp = b.cloud === "GCP" ? 0 : 1;
      return aGcp - bGcp;
    });

    const topAssets = sorted.slice(0, 80);
    if (topAssets.length === 0) {
      select.innerHTML = `<option value="">(Sin tablas sincronizadas — Conecta una fuente en Discovery)</option>`;
      lookerState.viewCode = "# 🔌 Sin fuentes sincronizadas todavía.\n# Abre 'Conectores & Discovery' para conectar GCP BigQuery o MySQL/PostgreSQL y generar LookML de tus tablas sincronizadas.";
      lookerState.modelCode = lookerState.viewCode;
      if (viewer) viewer.textContent = lookerState.viewCode;
      if (metaBadge) metaBadge.textContent = "○ Sin fuentes conectadas";
      return;
    }

    select.innerHTML = topAssets.map(a => {
      const proj = a.project_or_db || a.project_id || a.cloud || "GCP";
      const ds = a.dataset ? `${a.dataset}.` : "";
      const icon = a.cloud === "GCP" ? "☁️" : "🏢";
      const cols = (a.columns || []).length;
      return `<option value="${escapeHtml(a.id)}">${icon} [${escapeHtml(proj)}] ${escapeHtml(ds + a.table_name)} (${cols} cols)</option>`;
    }).join("");

    const preferred = topAssets.find(a =>
      (a.project_or_db === activeProj || a.project_id === activeProj) &&
      (a.dataset === "governed_data_curated" || a.dataset === "lab02_gold_governed")
    ) || topAssets[0];

    if (preferred) {
      select.value = preferred.id;
      await generateLookMLInStudio(preferred.id);
    }
  } catch (err) {
    console.error("Error poblando selector LookML:", err);
  }
}

async function generateLookMLInStudio(assetId) {
  if (!assetId) return;
  const viewer = document.getElementById("lookml-studio-code");
  const metaBadge = document.getElementById("lookml-studio-meta");

  if (viewer) viewer.textContent = "# Generando modelo LookML gobernado con Policy Tags y medidas...";
  if (metaBadge) metaBadge.textContent = "⏳ Generando...";

  try {
    const res = await fetch(`${API_BASE}/api/looker/generate_lookml/${encodeURIComponent(assetId)}`);
    const data = await res.json();
    if (res.ok && data.status === "success") {
      lookerState.viewCode = data.lookml_code || "# Sin código LookML generado";
      lookerState.modelCode = data.lookml_model_code || `# Modelo LookML para ${data.table_name || assetId}`;
      lookerState.activeTableName = data.table_name || "governed_view";

      if (metaBadge) {
        metaBadge.textContent = `✅ ${data.project_id || "GCP"}.${data.dataset || "db"}.${data.table_name || assetId}`;
      }
      renderActiveLookMLTab();
    } else {
      if (viewer) viewer.textContent = `# Error: ${data.detail || "No se pudo generar LookML"}`;
      if (metaBadge) metaBadge.textContent = "⚠️ Error";
    }
  } catch (err) {
    console.error("Error generando LookML:", err);
    if (viewer) viewer.textContent = `# Error de conexión: ${err.message}`;
  }
}

function switchLookMLCodeTab(tab) {
  lookerState.activeTab = tab === "model" ? "model" : "view";
  const viewBtn = document.getElementById("lookml-tab-view");
  const modelBtn = document.getElementById("lookml-tab-model");
  if (viewBtn) viewBtn.classList.toggle("active", lookerState.activeTab === "view");
  if (modelBtn) modelBtn.classList.toggle("active", lookerState.activeTab === "model");
  renderActiveLookMLTab();
}

function renderActiveLookMLTab() {
  const viewer = document.getElementById("lookml-studio-code");
  if (!viewer) return;
  viewer.textContent = lookerState.activeTab === "model" ? lookerState.modelCode : lookerState.viewCode;
}

async function copyActiveLookMLCode() {
  const code = lookerState.activeTab === "model" ? lookerState.modelCode : lookerState.viewCode;
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    showToast("Código LookML copiado al portapapeles.", "success");
  } catch (e) {
    showToast("No se pudo copiar automáticamente; selecciona el texto manualmente.", "info");
  }
}

function downloadActiveLookMLFile() {
  const isModel = lookerState.activeTab === "model";
  const code = isModel ? lookerState.modelCode : lookerState.viewCode;
  if (!code) return;
  const filename = `${lookerState.activeTableName}.${isModel ? "model" : "view"}.lkml`;
  const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`Archivo ${filename} descargado.`, "success");
}

async function loadLookerMetrics() {
  const container = document.getElementById("looker-metrics-grid");
  if (!container) return;

  try {
    const res = await fetch(`${API_BASE}/api/looker/semantic_metrics`);
    const data = await res.json();
    if (res.ok && data.status === "success") {
      renderLookerMetrics(data.data || []);
    }
  } catch (err) {
    console.error("Error loading looker metrics:", err);
  }
}

function renderLookerMetrics(metrics) {
  const container = document.getElementById("looker-metrics-grid");
  if (!container) return;

  if (!metrics || metrics.length === 0) {
    container.innerHTML = `<div style="grid-column: 1 / -1;">${typeof renderNotConnectedEmptyState === "function" ? renderNotConnectedEmptyState("Métricas Semánticas Looker", "Conecta y sincroniza fuentes en Conectores & Discovery para generar métricas certificadas y vistas LookML automáticamente.") : `<div class="pastel-card" style="text-align: center; color: var(--text-muted);">No hay métricas sincronizadas todavía.</div>`}</div>`;
    return;
  }

  container.innerHTML = metrics.map(m => `
    <div class="pastel-card" style="border-top: 3px solid var(--gcp-blue); display: flex; flex-direction: column; gap: 0.65rem;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
        <span class="stat-metric-badge badge-blue">${escapeHtml(m.domain || "Gobierno")}</span>
        <span class="stat-metric-badge badge-emerald">● ${escapeHtml(m.governance_status || "Certificada")}</span>
      </div>

      <div>
        <strong style="color: var(--text-main); font-size: 1rem;">${escapeHtml(m.name)}</strong>
        <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 0.2rem;">${escapeHtml(m.definition)}</div>
      </div>

      <div style="background: #172033; padding: 0.7rem; border-radius: var(--radius-sm); font-family: 'JetBrains Mono', monospace; font-size: 0.74rem; color: #7dd3fc; overflow-x: auto;">
        <div># LookML Measure (${escapeHtml(m.lookml_view)})</div>
        <div>measure: ${escapeHtml(m.id)} {</div>
        <div>  type: number</div>
        <div>  sql: ${escapeHtml(m.lookml_sql)};;</div>
        <div>}</div>
      </div>

      <div style="font-size: 0.75rem; color: var(--text-main); background: var(--bg-app); padding: 0.55rem 0.75rem; border-radius: var(--radius-sm);">
        <div><strong>Tabla Origen:</strong> <code style="color: var(--gcp-pastel-blue-text);">${escapeHtml(m.source_table)}</code></div>
        <div><strong>Steward Responsable:</strong> ${escapeHtml(m.owner_steward)}</div>
        <div><strong>Protección PII:</strong> ${escapeHtml(m.pii_classification)}</div>
      </div>

      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
        <div style="font-size: 0.72rem; color: var(--text-muted);">
          📊 ${(m.dashboard_consumers || []).map(c => escapeHtml(c)).join(" • ")}
        </div>
        ${m.asset_id ? `<button type="button" class="btn-secondary" style="font-size: 0.72rem; padding: 0.25rem 0.55rem;" onclick="selectLookMLAssetFromMetric('${escapeHtml(m.asset_id)}')">🛠️ Abrir LookML</button>` : ""}
      </div>
    </div>
  `).join("");
}

function selectLookMLAssetFromMetric(assetId) {
  const select = document.getElementById("looker-asset-select");
  if (select && [...select.options].some(o => o.value === assetId)) {
    select.value = assetId;
  }
  generateLookMLInStudio(assetId);
  const pane = document.getElementById("pane-looker");
  if (pane) pane.scrollIntoView({ behavior: "smooth", block: "start" });
}

window.initLooker = initLooker;
window.loadLookerMetrics = loadLookerMetrics;
window.generateLookMLInStudio = generateLookMLInStudio;
window.switchLookMLCodeTab = switchLookMLCodeTab;
window.copyActiveLookMLCode = copyActiveLookMLCode;
window.downloadActiveLookMLFile = downloadActiveLookMLFile;
window.selectLookMLAssetFromMetric = selectLookMLAssetFromMetric;
