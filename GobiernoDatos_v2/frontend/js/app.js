/**
 * Master Application State & Global UI Controller (Optimized for Fast Startup)
 */

const API_BASE = "";

const AppState = {
  activeTab: "pane-chat",
  activeProjectId: "gobiernodatos",
  activeLocation: "us-central1",
  gcpConfig: null,
  assets: [],
  assetsLoadedAt: 0,
  glossary: [],
  selectedAsset: null,
  healthData: null,
  initializedPanes: {}
};

// Global HTML Escaper (XSS protection)
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Shared cached catalog fetcher (properly caches 0 synced assets as well)
async function getCachedCatalogAssets(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && AppState.assetsLoadedAt > 0 && (now - AppState.assetsLoadedAt) < 45000) {
    return AppState.assets || [];
  }
  const res = await fetch(`${API_BASE}/api/catalog/assets`);
  const data = await res.json();
  if (data.status === "success" && Array.isArray(data.data)) {
    AppState.assets = data.data;
    AppState.assetsLoadedAt = now;
    return AppState.assets;
  }
  return AppState.assets || [];
}

function invalidateCatalogCache() {
  AppState.assets = [];
  AppState.assetsLoadedAt = 0;
  AppState.initializedPanes = {};
}

// Reusable Google Cloud + Pastel empty state when no sources are synced yet
function renderNotConnectedEmptyState(moduleName, detailText) {
  const desc = detailText || "Todos los conectores inician desconectados por gobernanza y solo se listan las tablas que sincronices explícitamente.";
  return `
    <div class="pastel-card" style="text-align: center; padding: 2rem 1.5rem; border: 1.5px dashed var(--gcp-pastel-blue-border); background: var(--gcp-pastel-blue-bg);">
      <div style="font-size: 2rem; margin-bottom: 0.45rem;">🔌</div>
      <h3 style="font-size: 1.05rem; font-weight: 700; color: var(--gcp-pastel-blue-text); margin: 0 0 0.35rem 0;">
        Sin fuentes sincronizadas para ${escapeHtml(moduleName)}
      </h3>
      <p style="font-size: 0.82rem; color: var(--text-main); max-width: 560px; margin: 0 auto 1rem auto; line-height: 1.5;">
        ${escapeHtml(desc)}
      </p>
      <button type="button" class="btn-primary" onclick="navigateToTab('pane-connectors')" style="font-size: 0.82rem; padding: 0.55rem 1.15rem;">
        🚀 Ir a Conectores & Discovery para conectar fuentes
      </button>
    </div>
  `;
}

// Dynamic connectivity indicators across Header, Left Sidebar & Catalog Banner
function syncConnectivityIndicators(connectors) {
  const list = Array.isArray(connectors) ? connectors : [];
  const gcpConn = list.find(c => c.id === "gcp");
  const mysqlConn = list.find(c => c.id === "mysql");
  const pgConn = list.find(c => c.id === "cloud_sql_postgres");

  const gcpConnected = gcpConn?.status === "CONNECTED";
  const mysqlConnected = mysqlConn?.status === "CONNECTED";
  const pgConnected = pgConn?.status === "CONNECTED";
  const onpremConnected = mysqlConnected || pgConnected;

  // 1. Header Badges
  const bqBadge = document.getElementById("gcp-live-badge");
  if (bqBadge) {
    bqBadge.textContent = gcpConnected ? "● BigQuery (Conectado)" : "○ BigQuery (Desconectado)";
    bqBadge.className = `stat-metric-badge ${gcpConnected ? "badge-emerald" : "badge-amber"}`;
  }
  const mysqlBadge = document.getElementById("mysql-header-badge");
  if (mysqlBadge) {
    mysqlBadge.textContent = mysqlConnected ? "● MySQL (Conectado)" : "○ MySQL (Desconectado)";
    mysqlBadge.className = `stat-metric-badge ${mysqlConnected ? "badge-emerald" : "badge-amber"}`;
  }
  const pgBadge = document.getElementById("postgres-header-badge");
  if (pgBadge) {
    pgBadge.textContent = pgConnected ? "● Cloud SQL PostgreSQL (Conectado)" : "○ Cloud SQL PostgreSQL (Desconectado)";
    pgBadge.className = `stat-metric-badge ${pgConnected ? "badge-emerald" : "badge-purple"}`;
  }

  // 2. Left Sidebar Connectivity Card
  const sideGcp = document.getElementById("sidebar-cloud-gcp");
  if (sideGcp) {
    sideGcp.className = `cloud-status-item ${gcpConnected ? "active" : "disabled"}`;
    const dot = sideGcp.querySelector(".cloud-status-dot");
    const badge = sideGcp.querySelector(".cloud-status-badge");
    if (dot) dot.className = `cloud-status-dot ${gcpConnected ? "green" : "gray"}`;
    if (badge) {
      badge.className = `cloud-status-badge ${gcpConnected ? "badge-green" : "badge-gray"}`;
      badge.textContent = gcpConnected ? "Conectado" : "Desconectado";
    }
  }
  const sideOnprem = document.getElementById("sidebar-cloud-onprem");
  if (sideOnprem) {
    sideOnprem.className = `cloud-status-item ${onpremConnected ? "active" : "disabled"}`;
    const dot = sideOnprem.querySelector(".cloud-status-dot");
    const badge = sideOnprem.querySelector(".cloud-status-badge");
    if (dot) dot.className = `cloud-status-dot ${onpremConnected ? "green" : "gray"}`;
    if (badge) {
      badge.className = `cloud-status-badge ${onpremConnected ? "badge-green" : "badge-gray"}`;
      badge.textContent = onpremConnected ? "Conectado" : "Desconectado";
    }
  }

  // 3. Catalog Pane Header Badges
  const catGcp = document.getElementById("catalog-badge-gcp");
  if (catGcp) {
    catGcp.textContent = gcpConnected ? "● GCP BigQuery (Conectado)" : "○ GCP BigQuery (Desconectado)";
    catGcp.className = `stat-metric-badge ${gcpConnected ? "badge-emerald" : "badge-amber"}`;
  }
  const catOnprem = document.getElementById("catalog-badge-onprem");
  if (catOnprem) {
    catOnprem.textContent = onpremConnected ? "● On-Premises (Conectado)" : "○ On-Premises (Desconectado)";
    catOnprem.className = `stat-metric-badge ${onpremConnected ? "badge-emerald" : "badge-amber"}`;
  }
}

async function refreshGlobalConnectivityStatus() {
  try {
    const res = await fetch(`${API_BASE}/api/connectors/status`);
    const data = await res.json();
    if (res.ok && data.status === "success") {
      syncConnectivityIndicators(data.data || []);
      return data.data || [];
    }
  } catch (err) {
    console.warn("No se pudo refrescar estado de conectores:", err);
  }
  return [];
}

// Global Tab Navigator
function navigateToTab(paneId) {
  const tabBtn = document.querySelector(`.tab-btn[data-pane="${paneId}"]`);
  if (typeof switchWorkspaceTab === "function") {
    switchWorkspaceTab(paneId, tabBtn);
    return;
  }
  if (tabBtn) tabBtn.click();
}

// Global Modal Closer (handles all modals safely without being overwritten)
function closeAllModals() {
  document.querySelectorAll(".modal-backdrop, .modal-overlay").forEach(m => {
    m.style.display = "none";
  });
  [
    "infotype-edit-modal",
    "infotype-test-modal",
    "gcp-config-modal",
    "external-db-modal",
    "metadata-modal",
    "asset-detail-modal",
    "sql-dryrun-modal",
    "create-glossary-modal",
    "registered-tag-templates-modal",
    "quota-detail-modal",
    "quota-increase-modal"
  ].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  });
}

// Close modals on Escape key
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeAllModals();
});

// Sync active GCP project/region badges across header and panes
function applyGcpConfigToUI(cfg) {
  if (!cfg) return;
  AppState.gcpConfig = cfg;
  AppState.activeProjectId = cfg.project_id || "gobiernodatos";
  AppState.activeLocation = cfg.location || "us-central1";

  const badgeEl = document.getElementById("gcp-header-badge");
  if (badgeEl) {
    badgeEl.textContent = `☁️ GCP Project: ${AppState.activeProjectId} (${AppState.activeLocation})`;
  }

  const dpPath = document.getElementById("dataplex-scans-project-path");
  if (dpPath) {
    dpPath.textContent = `projects/${AppState.activeProjectId}/locations/${AppState.activeLocation}`;
  }

  const tagPath = document.getElementById("tag-templates-project-path");
  if (tagPath) {
    tagPath.textContent = `projects/${AppState.activeProjectId}/locations/global/aspectTypes`;
  }

  const dryRunProj = document.getElementById("sql-dryrun-project");
  if (dryRunProj && (!dryRunProj.value || dryRunProj.value === "gobiernodatos")) {
    dryRunProj.value = AppState.activeProjectId;
  }

  const ldapInput = document.getElementById("admin-ldap-input");
  if (ldapInput && cfg.admin_default_email && !ldapInput.dataset.userEdited) {
    ldapInput.value = cfg.admin_default_email;
  }
}

async function loadActiveGcpHeaderConfig() {
  try {
    const res = await fetch(`${API_BASE}/api/config/gcp`);
    const data = await res.json();
    if (data.status === "success" && data.data) {
      applyGcpConfigToUI(data.data);
      return data.data;
    }
  } catch (err) {
    console.warn("No se pudo cargar /api/config/gcp:", err);
  }
  return null;
}

// Global GCP Config Modal Handler (uses the real modal in index.html)
async function openGCPConfigModal() {
  const modalEl = document.getElementById("gcp-config-modal");
  if (!modalEl) return;
  modalEl.style.display = "flex";

  const cfg = AppState.gcpConfig || (await loadActiveGcpHeaderConfig()) || {};
  const projInput = document.getElementById("gcp-modal-project-id");
  const regionSelect = document.getElementById("gcp-modal-region");
  if (projInput) projInput.value = cfg.project_id || AppState.activeProjectId || "gobiernodatos";
  if (regionSelect && cfg.location) regionSelect.value = cfg.location;
}

function closeGCPConfigModal() {
  const modalEl = document.getElementById("gcp-config-modal");
  if (modalEl) modalEl.style.display = "none";
}

function setModalGCPProject(projectId) {
  const input = document.getElementById("gcp-modal-project-id");
  if (input) input.value = projectId;
}

async function saveGCPConfigOnly() {
  const projectId = document.getElementById("gcp-modal-project-id")?.value.trim();
  const location = document.getElementById("gcp-modal-region")?.value.trim() || "us-central1";
  if (!projectId) {
    showToast("Por favor ingresa un GCP Project ID válido.", "error");
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/config/gcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_id: projectId, location })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      applyGcpConfigToUI({ ...(AppState.gcpConfig || {}), project_id: projectId, location });
      invalidateCatalogCache();
      showToast(data.message || `Proyecto GCP actualizado a ${projectId}`, "success");
      closeGCPConfigModal();
    } else {
      showToast(data.detail || "Error al guardar configuración GCP", "error");
    }
  } catch (err) {
    showToast("Error de conexión al guardar configuración GCP", "error");
  }
}

async function executeGCPDeploymentFromModal() {
  const projectId = document.getElementById("gcp-modal-project-id")?.value.trim();
  const region = document.getElementById("gcp-modal-region")?.value.trim() || "us-central1";
  const deployTarget = document.getElementById("gcp-modal-deploy-target")?.value || "cloud_function";
  const consoleBox = document.getElementById("gcp-deploy-console-box");
  const consoleText = document.getElementById("gcp-deploy-console-text");

  if (!projectId) {
    showToast("Ingresa un ID de proyecto GCP objetivo.", "error");
    return;
  }

  if (consoleBox) consoleBox.style.display = "block";
  if (consoleText) consoleText.textContent = `🚀 Iniciando despliegue (${deployTarget}) hacia ${projectId} (${region})...\n`;

  try {
    const res = await fetch(`${API_BASE}/api/deploy/gcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_id: projectId, region, deploy_target: deployTarget })
    });
    const data = await res.json();
    if (consoleText) consoleText.textContent += (data.logs || data.message || JSON.stringify(data));
    if (res.ok && data.status === "success") {
      showToast(data.message, "success");
    } else {
      showToast(data.message || data.detail || "Fallo en despliegue GCP", "error");
    }
  } catch (err) {
    if (consoleText) consoleText.textContent += `\n❌ Error de red: ${err.message}`;
    showToast("Error ejecutando despliegue en GCP", "error");
  }
}

async function loadGlobalHealth() {
  try {
    const res = await fetch(`${API_BASE}/api/quality/health`);
    const data = await res.json();
    if (data.status === "success") {
      AppState.healthData = data.data;
      updateRibbonStats(data.data);
    }
  } catch (err) {
    console.warn("Error loading health metrics:", err);
  }
}

function updateRibbonStats(health) {
  const healthEl = document.getElementById("stat-avg-quality");
  if (healthEl) healthEl.innerText = `${health.average_score}%`;

  const totalEl = document.getElementById("stat-total-assets");
  if (totalEl) totalEl.innerText = health.total_assets;

  const passedEl = document.getElementById("stat-passed-rules");
  if (passedEl) passedEl.innerText = health.status_breakdown?.passed || "0";
}

function showToast(message, type = "info") {
  const container = document.getElementById("toast-container") || document.body;
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.innerText = message;

  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 4200);
}

function initToast() {
  if (!document.getElementById("toast-container")) {
    const cont = document.createElement("div");
    cont.id = "toast-container";
    cont.className = "toast-container";
    document.body.appendChild(cont);
  }
}

// FAST STARTUP: Only initialize Toast, GCP Config, and Auth.
// All heavy module panes initialize LAZILY when logged in and opened!
document.addEventListener("DOMContentLoaded", () => {
  initToast();
  const ldapInput = document.getElementById("admin-ldap-input");
  if (ldapInput) {
    ldapInput.addEventListener("input", () => {
      ldapInput.dataset.userEdited = "1";
    });
  }

  loadActiveGcpHeaderConfig();
  refreshGlobalConnectivityStatus();

  try {
    if (typeof initChat === "function") initChat();
  } catch (e) {
    console.error("Error initChat:", e);
  }

  try {
    if (typeof initAuth === "function") initAuth();
  } catch (e) {
    console.error("Error initAuth:", e);
  }
});

window.escapeHtml = escapeHtml;
window.getCachedCatalogAssets = getCachedCatalogAssets;
window.invalidateCatalogCache = invalidateCatalogCache;
window.renderNotConnectedEmptyState = renderNotConnectedEmptyState;
window.syncConnectivityIndicators = syncConnectivityIndicators;
window.refreshGlobalConnectivityStatus = refreshGlobalConnectivityStatus;
window.navigateToTab = navigateToTab;
window.closeAllModals = closeAllModals;
window.openGCPConfigModal = openGCPConfigModal;
window.closeGCPConfigModal = closeGCPConfigModal;
window.setModalGCPProject = setModalGCPProject;
window.saveGCPConfigOnly = saveGCPConfigOnly;
window.executeGCPDeploymentFromModal = executeGCPDeploymentFromModal;
window.loadActiveGcpHeaderConfig = loadActiveGcpHeaderConfig;
window.showToast = showToast;
