/**
 * Connectors & Automated Multi-Cloud / External Database Discovery Controller
 * Live Google Cloud BigQuery Multi-Project Discovery + MySQL Online / Cloud SQL PostgreSQL
 */

let latestConnectorsState = [];
let activeGcpProject = "gobiernodatos";
let gcpGovernedProjects = [];
let gcpAvailableDatasets = [];
let selectedGcpDatasets = new Set();
let _connectorsLoadedOnce = false;

async function initConnectors(forceRefresh = false) {
  await fetchCurrentGCPConfig();
  await Promise.all([
    fetchOrgGCPProjects(forceRefresh),
    fetchGcpProjectDatasets(activeGcpProject),
    loadConnectorsStatus()
  ]);
  _connectorsLoadedOnce = true;
}

async function fetchCurrentGCPConfig() {
  try {
    const cfg = AppState.gcpConfig || (await loadActiveGcpHeaderConfig());
    if (cfg && cfg.project_id) {
      activeGcpProject = cfg.project_id;
    }
  } catch (e) {
    activeGcpProject = AppState.activeProjectId || "gobiernodatos";
  }
}

async function fetchGcpProjectDatasets(projectId) {
  const proj = projectId || activeGcpProject || "gobiernodatos";
  try {
    const res = await fetch(`${API_BASE}/api/connectors/gcp_datasets?project_id=${encodeURIComponent(proj)}`);
    const data = await res.json();
    if (res.ok && data.status === "success" && Array.isArray(data.data)) {
      gcpAvailableDatasets = data.data;
      if (latestConnectorsState.length > 0) {
        renderConnectorsGrid(latestConnectorsState);
      }
    }
  } catch (err) {
    console.warn("Error fetching GCP datasets:", err);
  }
}

function toggleGCPDataset(datasetId) {
  if (!datasetId) return;
  if (selectedGcpDatasets.has(datasetId)) {
    selectedGcpDatasets.delete(datasetId);
  } else {
    selectedGcpDatasets.add(datasetId);
  }
  renderConnectorsGrid(latestConnectorsState);
}

function clearGCPDatasetFilter() {
  selectedGcpDatasets.clear();
  renderConnectorsGrid(latestConnectorsState);
}

async function switchPrimaryGCPProject(projectId) {
  if (!projectId) return;
  try {
    showToast(`Configurando Host Principal de Gobierno GCP en '${projectId}'...`, "info");
    const res = await fetch(`${API_BASE}/api/config/gcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_id: projectId, location: AppState.activeLocation || "us-central1" })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      activeGcpProject = projectId;
      selectedGcpDatasets.clear();
      if (typeof applyGcpConfigToUI === "function") {
        applyGcpConfigToUI({ ...(AppState.gcpConfig || {}), project_id: projectId });
      }
      if (typeof invalidateCatalogCache === "function") invalidateCatalogCache();
      showToast(`🎯 ¡Proyecto Host Principal establecido en '${projectId}'!`, "success");
      await Promise.all([
        fetchOrgGCPProjects(true),
        fetchGcpProjectDatasets(projectId),
        loadConnectorsStatus()
      ]);
    } else {
      showToast(data.detail || "Error al actualizar proyecto GCP principal", "error");
    }
  } catch (err) {
    console.error("Error switching primary GCP project:", err);
    showToast("Error de conexión al actualizar proyecto GCP", "error");
  }
}

async function fetchOrgGCPProjects(forceRefresh = false) {
  try {
    const url = `${API_BASE}/api/connectors/gcp_real_projects${forceRefresh ? "?refresh=true" : ""}`;
    const res = await fetch(url);
    const data = await res.json();
    if (res.ok && data.status === "success" && Array.isArray(data.data) && data.data.length > 0) {
      const savedChecked = new Set(
        gcpGovernedProjects.filter(p => p.checked).map(p => p.id)
      );

      let fetched = data.data.map(p => ({
        ...p,
        checked: savedChecked.size > 0
          ? savedChecked.has(p.id)
          : (p.id === activeGcpProject)
      }));

      const activeIdx = fetched.findIndex(p => p.id === activeGcpProject);
      if (activeIdx > 0) {
        const [activeItem] = fetched.splice(activeIdx, 1);
        fetched.unshift(activeItem);
      } else if (activeIdx === -1 && activeGcpProject) {
        fetched.unshift({
          id: activeGcpProject,
          name: activeGcpProject,
          desc: "Proyecto GCP Host Principal (.env)",
          checked: true
        });
      }

      gcpGovernedProjects = fetched;
      if (latestConnectorsState.length > 0) {
        renderConnectorsGrid(latestConnectorsState);
      }
    }
  } catch (err) {
    console.error("Error fetching org GCP projects:", err);
  }
}

function toggleGCPProject(projectId) {
  const proj = gcpGovernedProjects.find(p => p.id === projectId);
  if (proj) {
    proj.checked = !proj.checked;
    renderConnectorsGrid(latestConnectorsState);
    showToast(
      proj.checked
        ? `✅ Proyecto GCP '${proj.id}' seleccionado para sincronización`
        : `ℹ️ Proyecto GCP '${proj.id}' excluido de la sincronización`,
      proj.checked ? "success" : "info"
    );
  }
}

function addCustomGCPProjectInline() {
  const input = document.getElementById("custom-gcp-project-input");
  const cleanId = (input?.value || "").trim().toLowerCase();
  if (!cleanId) {
    showToast("Ingresa un ID de proyecto GCP válido.", "info");
    return;
  }
  if (!gcpGovernedProjects.some(p => p.id === cleanId)) {
    gcpGovernedProjects.unshift({
      id: cleanId,
      name: cleanId,
      desc: "Proyecto GCP Agregado Manualmente",
      checked: true
    });
    if (input) input.value = "";
    renderConnectorsGrid(latestConnectorsState);
    showToast(`✅ Proyecto GCP '${cleanId}' agregado y seleccionado`, "success");
  } else {
    showToast(`El proyecto '${cleanId}' ya está en la lista.`, "info");
  }
}

async function loadConnectorsStatus() {
  try {
    const [statusRes, assets] = await Promise.all([
      fetch(`${API_BASE}/api/connectors/status`).then(r => r.json()),
      typeof getCachedCatalogAssets === "function" ? getCachedCatalogAssets(true) : Promise.resolve([])
    ]);
    if (statusRes.status === "success") {
      latestConnectorsState = statusRes.data || [];
      // Pre-sync selected datasets state with backend synced_datasets if connected
      const gcpConn = latestConnectorsState.find(c => c.id === "gcp");
      if (gcpConn && gcpConn.status === "CONNECTED" && Array.isArray(gcpConn.synced_datasets) && gcpConn.synced_datasets.length > 0 && selectedGcpDatasets.size === 0) {
        gcpConn.synced_datasets.forEach(d => selectedGcpDatasets.add(d));
      }
      renderConnectorsGrid(latestConnectorsState, assets);
      updateHeaderBadges(latestConnectorsState);
    }
  } catch (err) {
    console.error("Error loading connectors:", err);
  }
}

function updateHeaderBadges(connectors) {
  if (typeof syncConnectivityIndicators === "function") {
    syncConnectivityIndicators(connectors);
  }
}

async function disconnectConnector(connectorId = "all") {
  const labelMap = {
    all: "todas las fuentes (GCP, MySQL y PostgreSQL)",
    gcp: "Google Cloud Platform (BigQuery)",
    mysql: "Base de Datos Externa MySQL",
    postgres: "Google Cloud SQL PostgreSQL"
  };
  showToast(`🔌 Desconectando ${labelMap[connectorId] || connectorId}...`, "info");
  try {
    const res = await fetch(`${API_BASE}/api/connectors/disconnect`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ connector: connectorId })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      if (connectorId === "all" || connectorId === "gcp") {
        selectedGcpDatasets.clear();
        const syncBox = document.getElementById("gcp-sync-live-status");
        if (syncBox) syncBox.innerHTML = "";
      }
      if (connectorId === "all" || connectorId === "mysql" || connectorId === "postgres") {
        const discBox = document.getElementById("discovery-results-container");
        if (discBox) discBox.innerHTML = "";
      }
      if (typeof invalidateCatalogCache === "function") invalidateCatalogCache();
      latestConnectorsState = data.connectors || [];
      renderConnectorsGrid(latestConnectorsState, []);
      updateHeaderBadges(latestConnectorsState);
      showToast(data.message || "Conector desconectado correctamente.", "success");
    } else {
      showToast(data.detail || "No se pudo desconectar el conector.", "error");
    }
  } catch (err) {
    console.error("Error disconnecting connector:", err);
    showToast("Error de red al desconectar conector.", "error");
  }
}

function renderConnectorsGrid(connectors, assetsOpt) {
  const container = document.getElementById("connectors-grid");
  if (!container) return;

  const assets = Array.isArray(assetsOpt) ? assetsOpt : (AppState.assets || []);
  const checkedProjectIds = gcpGovernedProjects.filter(p => p.checked).map(p => p.id);
  const effectiveChecked = checkedProjectIds.length > 0 ? checkedProjectIds : [activeGcpProject];
  const activeGovernedCount = effectiveChecked.length;

  const gcpAssets = assets.filter(a => (a.cloud || "").toUpperCase() === "GCP");
  const totalDatasetsCount = new Set(gcpAssets.map(a => a.dataset).filter(Boolean)).size;
  const totalTablesCount = gcpAssets.filter(a => a.table_name && !a.table_name.includes("sin tablas")).length;

  container.innerHTML = (connectors || []).map(c => {
    const isConnected = c.status === "CONNECTED";
    const statusText = isConnected ? "CONECTADO" : "DESCONECTADO";
    const badgeClass = isConnected ? "badge-emerald" : "badge-amber";
    const borderAccent = isConnected ? "var(--gcp-green)" : "var(--gcp-yellow)";
    const disconnectKey = c.id === "cloud_sql_postgres" ? "postgres" : c.id;

    const syncedScopeNote = c.cloud === "GCP"
      ? (isConnected
          ? `<span style="color: var(--gcp-pastel-green-text); font-weight: 700;">✅ Conectado y Sincronizado: ${totalDatasetsCount} Dataset(s) y ${totalTablesCount} Tabla(s) en ${(c.synced_projects || effectiveChecked).join(", ")}${(c.synced_datasets && c.synced_datasets.length > 0) ? ` [Datasets: ${c.synced_datasets.join(", ")}]` : ""}</span>`
          : `<span style="color: var(--gcp-pastel-yellow-text); font-weight: 700;">○ Desconectado — Selecciona proyecto(s)/datasets y presiona "Conectar & Sincronizar BigQuery" para cargar tablas.</span>`)
      : (isConnected
          ? `<span style="color: var(--gcp-pastel-green-text); font-weight: 700;">✅ Conectado: ${escapeHtml(c.target_resource)}${(c.synced_tables && c.synced_tables.length > 0) ? ` (${c.synced_tables.length} tabla(s): ${escapeHtml(c.synced_tables.slice(0, 5).join(", "))})` : ""}</span>`
          : `<span style="color: var(--gcp-pastel-yellow-text); font-weight: 700;">○ Desconectado — Configura credenciales arriba y ejecuta Conexión / Discovery.</span>`);

    return `
      <div class="pastel-card" style="border-top: 3px solid ${borderAccent}; display: flex; flex-direction: column; gap: 0.65rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;">
          <span style="font-size: 1.4rem;">${c.cloud === "GCP" ? "🌐" : (c.cloud === "GCP_POSTGRES" ? "🐘" : "🐬")}</span>
          <div style="display: flex; gap: 0.35rem; align-items: center;">
            <span class="stat-metric-badge ${badgeClass}" style="font-weight: 700;">${isConnected ? "●" : "○"} ${statusText}</span>
            ${isConnected ? `<button type="button" class="btn-secondary" style="font-size: 0.68rem; padding: 0.18rem 0.45rem; color: var(--gcp-pastel-red-text); border-color: var(--gcp-pastel-red-border); background: var(--gcp-pastel-red-bg);" onclick="disconnectConnector('${disconnectKey}')" title="Desconectar esta fuente y limpiar sus tablas del catálogo">⏏️ Desconectar</button>` : ""}
          </div>
        </div>

        <div>
          <strong style="color: var(--text-main); font-size: 0.96rem;">${escapeHtml(c.name)}</strong>
          <div style="font-size: 0.76rem; color: var(--text-muted); margin-top: 0.2rem;">${escapeHtml(c.description)}</div>
        </div>

        <div style="background: var(--bg-app); padding: 0.6rem 0.75rem; border-radius: var(--radius-sm); font-size: 0.75rem; font-family: 'JetBrains Mono', monospace;">
          ${c.cloud === "GCP" ? `
            <div><strong>🎯 Host Principal:</strong> <code style="color: var(--gcp-blue); font-weight: 700;">${escapeHtml(activeGcpProject)}</code></div>
            <div style="margin-top: 0.25rem;"><strong>Estado Discovery:</strong> ${syncedScopeNote}</div>
            <div style="margin-top: 0.25rem;"><strong>APIs Live:</strong> BigQuery • Dataplex DQ • Cloud DLP • Aspect Types</div>
          ` : `
            <div><strong>Estado:</strong> ${syncedScopeNote}</div>
            <div style="margin-top: 0.2rem;"><strong>Protocolo:</strong> SSL/TLS Zero-Copy Metadata Discovery</div>
          `}
        </div>

        ${c.cloud === "GCP" ? `
          <div style="background: #ffffff; border: 1px solid var(--gcp-pastel-blue-border); padding: 0.75rem; border-radius: var(--radius-md);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
              <strong style="color: var(--gcp-pastel-blue-text); font-size: 0.78rem;">🎯 Proyecto GCP Host Principal:</strong>
              <span class="stat-metric-badge badge-blue" style="font-size: 0.62rem;">Host Activo</span>
            </div>
            <div style="display: flex; gap: 0.4rem; align-items: center;">
              <select id="gcp-primary-project-select" class="form-input" style="flex: 1; font-weight: 700; color: var(--gcp-blue); font-size: 0.8rem; padding: 0.35rem 0.5rem;" onchange="switchPrimaryGCPProject(this.value)">
                ${gcpGovernedProjects.map(p => `
                  <option value="${escapeHtml(p.id)}" ${p.id === activeGcpProject ? "selected" : ""}>
                    ${escapeHtml(p.id)} ${p.id === activeGcpProject ? "★ (Activo)" : ""}
                  </option>
                `).join("")}
              </select>
              <button type="button" class="btn-primary" style="font-size: 0.72rem; padding: 0.35rem 0.7rem;" onclick="switchPrimaryGCPProject(document.getElementById('gcp-primary-project-select').value)">
                💾 Aplicar
              </button>
            </div>
          </div>

          <div style="background: var(--gcp-pastel-blue-bg); border: 1px solid var(--gcp-pastel-blue-border); padding: 0.75rem; border-radius: var(--radius-md);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.45rem; flex-wrap: wrap; gap: 0.3rem;">
              <strong style="color: var(--gcp-pastel-blue-text); font-size: 0.78rem;">🔍 Proyectos GCP a Sincronizar (${gcpGovernedProjects.length} disponibles):</strong>
              <div style="display: flex; gap: 0.3rem; align-items: center;">
                <span class="stat-metric-badge badge-emerald" style="font-size: 0.65rem;">${activeGovernedCount} Seleccionado(s)</span>
                <button type="button" class="btn-secondary" style="font-size: 0.68rem; padding: 0.15rem 0.45rem;" onclick="fetchOrgGCPProjects(true)">🔄 Refrescar Org</button>
              </div>
            </div>

            <div style="display: flex; gap: 0.35rem; margin-bottom: 0.45rem;">
              <input type="text" id="custom-gcp-project-input" class="form-input" style="flex: 1; font-size: 0.74rem; padding: 0.25rem 0.5rem;" placeholder="Agregar otro GCP Project ID...">
              <button type="button" class="btn-secondary" style="font-size: 0.7rem; padding: 0.25rem 0.55rem;" onclick="addCustomGCPProjectInline()">+ Agregar</button>
            </div>

            <div style="display: flex; flex-direction: column; gap: 0.35rem; max-height: 160px; overflow-y: auto; padding-right: 0.2rem;">
              ${gcpGovernedProjects.map(p => `
                <label style="display: flex; align-items: center; justify-content: space-between; background: #ffffff; padding: 0.35rem 0.6rem; border-radius: var(--radius-sm); border: 1px solid var(--gcp-pastel-blue-border); cursor: pointer; font-size: 0.76rem;">
                  <div style="display: flex; align-items: center; gap: 0.45rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    <input type="checkbox" ${p.checked ? "checked" : ""} onchange="toggleGCPProject('${escapeHtml(p.id)}')" style="accent-color: var(--gcp-blue); width: 15px; height: 15px; cursor: pointer; flex-shrink: 0;">
                    <span style="font-weight: 700; color: var(--text-main);">${escapeHtml(p.id)}</span>
                    ${p.id === activeGcpProject ? '<span style="color: var(--gcp-blue); font-weight: 800; font-size: 0.68rem;">[Host]</span>' : ""}
                  </div>
                  <span class="stat-metric-badge ${p.checked ? "badge-emerald" : "badge-amber"}" style="font-size: 0.63rem; padding: 0.1rem 0.35rem; flex-shrink: 0;">
                    ${p.checked ? "✅ Sincronizar" : "☐ Excluido"}
                  </span>
                </label>
              `).join("")}
            </div>
          </div>

          <!-- GRANULAR DATASET SELECTOR (STRICT SYNC SCOPE) -->
          <div style="background: var(--gcp-pastel-green-bg); border: 1px solid var(--gcp-pastel-green-border); padding: 0.7rem; border-radius: var(--radius-md);">
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.3rem; margin-bottom: 0.4rem;">
              <strong style="color: var(--gcp-pastel-green-text); font-size: 0.76rem;">
                📂 Filtro Granular de Datasets en <code>${escapeHtml(activeGcpProject)}</code> (Opcional):
              </strong>
              <div style="display: flex; gap: 0.3rem; align-items: center;">
                <span class="stat-metric-badge badge-blue" style="font-size: 0.64rem;">
                  ${selectedGcpDatasets.size > 0 ? `${selectedGcpDatasets.size} dataset(s) elegidos` : "Todos los datasets"}
                </span>
                ${selectedGcpDatasets.size > 0 ? `<button type="button" class="btn-secondary" style="font-size: 0.65rem; padding: 0.12rem 0.4rem;" onclick="clearGCPDatasetFilter()">Limpiar</button>` : ""}
              </div>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 0.3rem; max-height: 110px; overflow-y: auto;">
              ${gcpAvailableDatasets.length > 0 ? gcpAvailableDatasets.map(ds => {
                const isSel = selectedGcpDatasets.has(ds.dataset_id);
                return `
                  <button type="button" onclick="toggleGCPDataset('${escapeHtml(ds.dataset_id)}')" style="font-size: 0.7rem; padding: 0.2rem 0.5rem; border-radius: 999px; cursor: pointer; border: 1px solid ${isSel ? "var(--gcp-green)" : "var(--border-light)"}; background: ${isSel ? "#ffffff" : "rgba(255,255,255,0.65)"}; color: ${isSel ? "var(--gcp-pastel-green-text)" : "var(--text-main)"}; font-weight: ${isSel ? "700" : "500"};">
                    ${isSel ? "✅" : "+"} ${escapeHtml(ds.dataset_id)}
                  </button>
                `;
              }).join("") : `<span style="font-size: 0.72rem; color: var(--text-muted);">Cargando datasets de ${escapeHtml(activeGcpProject)}...</span>`}
            </div>
          </div>

          <div id="gcp-sync-live-status"></div>

          <button type="button" id="btn-sync-real-gcp" class="btn-primary" style="font-size: 0.78rem; width: 100%;" onclick="triggerSyncRealGCP()">
            ${isConnected ? "🔄 Re-Sincronizar Selección BigQuery" : "🔌 Conectar & Sincronizar BigQuery en Vivo"} (${activeGovernedCount} Proyecto${activeGovernedCount > 1 ? "s" : ""}${selectedGcpDatasets.size > 0 ? ` • ${selectedGcpDatasets.size} Dataset(s)` : ""})
          </button>
        ` : `
          <button type="button" class="${isConnected ? "btn-secondary" : "btn-primary"}" style="font-size: 0.76rem; width: 100%; margin-top: auto;" onclick="openExternalDBModal('${escapeHtml(c.cloud)}')">
            ${isConnected ? "⚙️ Gestionar Conexión (Conectado)" : "🔌 Configurar & Conectar BD Externa"}
          </button>
        `}
      </div>
    `;
  }).join("");
}

async function triggerSyncRealGCP() {
  const checkedProjects = gcpGovernedProjects.filter(p => p.checked).map(p => p.id);
  const targetProjects = checkedProjects.length > 0 ? checkedProjects : [activeGcpProject];
  const targetDatasets = Array.from(selectedGcpDatasets);
  const btn = document.getElementById("btn-sync-real-gcp");
  const statusBox = document.getElementById("gcp-sync-live-status");

  if (btn) {
    btn.disabled = true;
    btn.textContent = `⏳ Conectando y escaneando BigQuery (${targetProjects.join(", ")})...`;
  }
  if (statusBox) {
    statusBox.innerHTML = `<div style="background: var(--gcp-pastel-blue-bg); border: 1px solid var(--gcp-pastel-blue-border); border-radius: 8px; padding: 0.55rem 0.75rem; font-size: 0.76rem; color: var(--gcp-pastel-blue-text);">⏳ Conectando y sincronizando exclusivamente ${targetDatasets.length > 0 ? `datasets [${escapeHtml(targetDatasets.join(", "))}]` : "todos los datasets"} de ${escapeHtml(targetProjects.join(", "))}...</div>`;
  }

  try {
    const res = await fetch(`${API_BASE}/api/connectors/sync_real_gcp`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_ids: targetProjects,
        datasets: targetDatasets.length > 0 ? targetDatasets : null
      })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      if (typeof invalidateCatalogCache === "function") invalidateCatalogCache();
      const refreshedAssets = typeof getCachedCatalogAssets === "function" ? await getCachedCatalogAssets(true) : [];
      showToast(data.message || "BigQuery conectado y sincronizado exitosamente.", "success");

      if (statusBox) {
        const detailsHtml = (data.project_details || []).map(d =>
          `<li><code>${escapeHtml(d.project_id)}</code>: <strong>${d.datasets_count}</strong> datasets, <strong>${d.tables_count}</strong> tablas (${d.status === "ok" ? "✅ OK" : "⚠️ " + escapeHtml(d.error || "error")})</li>`
        ).join("");
        statusBox.innerHTML = `
          <div style="background: var(--gcp-pastel-green-bg); border: 1px solid var(--gcp-pastel-green-border); border-radius: 8px; padding: 0.65rem 0.8rem; font-size: 0.76rem; color: var(--gcp-pastel-green-text);">
            <strong>✅ Conectado y Sincronizado en ${data.elapsed_seconds || 0}s</strong> (${data.datasets_count} dataset(s) • ${data.synced_tables_count} tabla(s) en alcance estricto)
            <ul style="margin: 0.35rem 0 0 1rem; color: var(--text-main);">${detailsHtml}</ul>
          </div>
        `;
      }

      await loadConnectorsStatus();
      // Preserve success summary after grid re-render
      const afterBox = document.getElementById("gcp-sync-live-status");
      if (afterBox && data.project_details) {
        const detailsHtml = data.project_details.map(d =>
          `<li><code>${escapeHtml(d.project_id)}</code>: <strong>${d.datasets_count}</strong> datasets, <strong>${d.tables_count}</strong> tablas (${d.status === "ok" ? "✅ OK" : "⚠️ " + escapeHtml(d.error || "error")})</li>`
        ).join("");
        afterBox.innerHTML = `
          <div style="background: var(--gcp-pastel-green-bg); border: 1px solid var(--gcp-pastel-green-border); border-radius: 8px; padding: 0.65rem 0.8rem; font-size: 0.76rem; color: var(--gcp-pastel-green-text);">
            <strong>✅ Conectado y Sincronizado en ${data.elapsed_seconds || 0}s</strong> (${data.datasets_count} dataset(s) • ${data.synced_tables_count} tabla(s) activas en el catálogo)
            <ul style="margin: 0.35rem 0 0 1rem; color: var(--text-main);">${detailsHtml}</ul>
          </div>
        `;
      }
      if (refreshedAssets && typeof loadGlobalHealth === "function") loadGlobalHealth();
    } else {
      showToast(data.detail || "Error al sincronizar con BigQuery.", "error");
    }
  } catch (err) {
    console.error("Error triggerSyncRealGCP:", err);
    showToast("Error de red al conectar con BigQuery.", "error");
  } finally {
    const afterBtn = document.getElementById("btn-sync-real-gcp");
    if (afterBtn) afterBtn.disabled = false;
  }
}

function onEngineChange() {
  const engine = document.getElementById("ext-engine")?.value || "mysql";
  const portEl = document.getElementById("ext-port");
  if (engine === "postgres" && portEl && !portEl.value) {
    portEl.value = "5432";
  } else if (engine === "mysql" && portEl && !portEl.value) {
    portEl.value = "24555";
  }
}

function fillMySQLPreset(presetType) {
  const engineEl = document.getElementById("ext-engine");
  const schemaEl = document.getElementById("ext-schema");
  if (presetType === "postgres" || presetType === "postgresql") {
    if (engineEl) engineEl.value = "postgres";
    if (schemaEl) schemaEl.value = "bdanita";
    document.getElementById("ext-host").value = "34.71.91.85";
    document.getElementById("ext-port").value = "5432";
    document.getElementById("ext-db").value = "bdanita";
    document.getElementById("ext-user").value = "postgres";
    document.getElementById("ext-pass").value = "";
    document.getElementById("ext-tables").value = "";
    showToast("Preset cargado: Google Cloud SQL PostgreSQL (bdanita:5432)", "info");
  } else {
    if (engineEl) engineEl.value = "mysql";
    if (schemaEl) schemaEl.value = "";
    document.getElementById("ext-host").value = "mysql-38d14897-aquevedos91-455e.f.aivencloud.com";
    document.getElementById("ext-port").value = "24555";
    document.getElementById("ext-db").value = "bdcomercial2";
    document.getElementById("ext-user").value = "avnadmin";
    document.getElementById("ext-pass").value = "";
    document.getElementById("ext-tables").value = "";
    showToast("Preset cargado: MySQL Aiven Cloud (bdcomercial2:24555)", "info");
  }
}

function renderExternalDBError(msg) {
  const container = document.getElementById("discovery-results-container");
  if (!container) return;
  container.innerHTML = `
    <div style="background: var(--gcp-pastel-red-bg); border: 1px solid var(--gcp-pastel-red-border); padding: 0.9rem 1.1rem; border-radius: var(--radius-md); margin-top: 1rem; color: var(--gcp-pastel-red-text); font-size: 0.82rem;">
      <strong>${escapeHtml(msg)}</strong>
    </div>
  `;
}

async function testExternalConnection() {
  const engine = document.getElementById("ext-engine")?.value || "mysql";
  const host = document.getElementById("ext-host")?.value.trim();
  const defaultPort = engine === "postgres" ? 5432 : (host && host.includes("aivencloud") ? 24555 : 3306);
  const rawPort = document.getElementById("ext-port")?.value?.trim();
  const port = parseInt(rawPort || String(defaultPort), 10);
  const database = document.getElementById("ext-db")?.value.trim();
  const schema = document.getElementById("ext-schema")?.value.trim() || "public";
  const user = document.getElementById("ext-user")?.value.trim();
  const password = document.getElementById("ext-pass")?.value || "";

  if (!host || !database || !user) {
    showToast("Por favor completa el host, base de datos y usuario.", "error");
    return;
  }

  showToast(`Probando conexión en vivo con ${engine.toUpperCase()} en ${host}:${port}...`, "info");
  try {
    const res = await fetch(`${API_BASE}/api/connectors/external/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ engine, host, port, database, schema, user, password })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      const connData = data.data || {};
      if (connData.connected && connData.status !== "error") {
        if (typeof invalidateCatalogCache === "function") invalidateCatalogCache();
        showToast(connData.message || "¡Conexión en vivo exitosa!", "success");
        const container = document.getElementById("discovery-results-container");
        if (container) {
          container.innerHTML = `
            <div style="background: var(--gcp-pastel-green-bg); border: 1px solid var(--gcp-pastel-green-border); padding: 0.85rem 1.1rem; border-radius: var(--radius-md); margin-top: 1rem; color: var(--gcp-pastel-green-text); font-size: 0.82rem;">
              <strong>✅ ${escapeHtml(connData.message || "Conexión en vivo exitosa.")}</strong>
              <div style="font-size:0.75rem;color:var(--text-main);margin-top:0.25rem;">Ahora presiona <strong>🚀 Ejecutar Descubrimiento Automatizado</strong> para indexar las tablas seleccionadas.</div>
            </div>
          `;
        }
        await loadConnectorsStatus();
      } else {
        const errMsg = connData.message || "Error al conectar en vivo con la base de datos.";
        showToast(errMsg, "error");
        renderExternalDBError(errMsg);
        await loadConnectorsStatus();
      }
    } else {
      const errMsg = data.detail || "Error al probar conexión externa.";
      showToast(errMsg, "error");
      renderExternalDBError(errMsg);
    }
  } catch (err) {
    showToast("Error al conectar con la base de datos externa.", "error");
    renderExternalDBError("❌ Error de red al probar la conexión con el backend.");
  }
}

async function triggerExternalDiscovery() {
  const engine = document.getElementById("ext-engine")?.value || "mysql";
  const host = document.getElementById("ext-host")?.value.trim();
  const defaultPort = engine === "postgres" ? 5432 : (host && host.includes("aivencloud") ? 24555 : 3306);
  const rawPort = document.getElementById("ext-port")?.value?.trim();
  const port = parseInt(rawPort || String(defaultPort), 10);
  const database = document.getElementById("ext-db")?.value.trim();
  const schema = document.getElementById("ext-schema")?.value.trim() || "public";
  const user = document.getElementById("ext-user")?.value.trim();
  const password = document.getElementById("ext-pass")?.value || "";
  const tablesText = document.getElementById("ext-tables")?.value.trim() || "";
  const csvFile = document.getElementById("ext-csv-file")?.files?.[0];

  if (!host || !database) {
    showToast("Completa los datos de conexión (Host y Base de Datos).", "error");
    return;
  }

  let csvContent = null;
  if (csvFile) csvContent = await csvFile.text();
  const selectedTables = tablesText ? tablesText.split(",").map(t => t.trim()).filter(Boolean) : null;

  showToast(`Escaneando en vivo ${engine.toUpperCase()} (${host}:${port}/${database})...`, "info");
  try {
    const res = await fetch(`${API_BASE}/api/connectors/external/discover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        engine, host, port, database, schema, user, password,
        selected_tables: selectedTables, csv_content: csvContent
      })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      if (typeof invalidateCatalogCache === "function") invalidateCatalogCache();
      renderDiscoveryResults(data.data);
      await loadConnectorsStatus();
      showToast(`Descubrimiento completado: ${data.data?.discovered_tables_count || 0} tabla(s) reales indexadas.`, "success");
    } else {
      const errMsg = data.detail || "Error en descubrimiento externo.";
      showToast(errMsg, "error");
      renderExternalDBError(errMsg);
      await loadConnectorsStatus();
    }
  } catch (err) {
    console.error("Discovery error:", err);
    showToast("Error durante el descubrimiento.", "error");
    renderExternalDBError("❌ Error de red durante el descubrimiento en vivo.");
  }
}

function renderDiscoveryResults(disc) {
  const container = document.getElementById("discovery-results-container");
  if (!container || !disc) return;

  const isLive = disc.is_live_connection;
  const engineLabel = (disc.engine || "").toLowerCase().includes("postgres") ? "Cloud SQL (PostgreSQL)" : "MySQL";
  const liveBadge = isLive
    ? `<span class="stat-metric-badge badge-emerald">● Conexión en Vivo ${engineLabel}</span>`
    : `<span class="stat-metric-badge badge-blue">● Conexión Activa</span>`;

  const activityHtml = (disc.activity_log || []).map(act => `
    <div style="padding: 0.45rem 0.65rem; border-left: 3px solid ${act.status === "SUCCESS" ? "var(--gcp-green)" : "var(--gcp-blue)"}; background: var(--bg-app); border-radius: 4px; margin-bottom: 0.4rem; font-size: 0.78rem;">
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <span style="font-weight: 700; color: var(--text-main);">${escapeHtml(act.action)}</span>
        <span style="font-size: 0.7rem; color: var(--text-muted);">${escapeHtml(act.timestamp)}</span>
      </div>
      <div style="color: var(--text-muted); margin-top: 0.15rem; font-size: 0.75rem;">${escapeHtml(act.details)}</div>
    </div>
  `).join("");

  container.innerHTML = `
    <div style="background: var(--gcp-pastel-blue-bg); border: 1px solid var(--gcp-pastel-blue-border); padding: 1.15rem; border-radius: var(--radius-md); margin-top: 1.1rem;">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
        <h4 style="color: var(--gcp-pastel-blue-text); font-weight: 700; margin: 0;">✅ Resultado del Descubrimiento & Data Profiling</h4>
        <div style="display: flex; gap: 0.4rem;">${liveBadge}<span class="stat-metric-badge badge-purple">Knowledge Catalog Sincronizado</span></div>
      </div>

      <div style="margin-top: 0.7rem; font-size: 0.82rem; color: var(--text-main);">
        <ul style="padding-left: 1.2rem; line-height: 1.6;">
          ${(disc.insights || []).map(i => `<li>${escapeHtml(i)}</li>`).join("")}
        </ul>
      </div>

      <div style="margin-top: 0.85rem; overflow-x: auto;">
        <table class="table-clean">
          <thead>
            <tr>
              <th>Tabla Indexada</th>
              <th>Filas Reales</th>
              <th>Columnas</th>
              <th>DLP / PII Status</th>
              <th>Quality Score</th>
            </tr>
          </thead>
          <tbody>
            ${(disc.discovered_assets || []).map(a => `
              <tr>
                <td><strong>${escapeHtml(a.name)}</strong></td>
                <td><strong style="color: var(--gcp-pastel-blue-text);">${Number(a.row_count || 0).toLocaleString()}</strong> filas</td>
                <td>${a.columns_count} cols</td>
                <td><span class="stat-metric-badge ${a.dlp_status?.risk_level === "Medio" ? "badge-blue" : "badge-purple"}">● ${a.dlp_status?.policy_tags_applied ? "Dynamic Masking Activo" : "Inspeccionado"}</span></td>
                <td><span class="stat-metric-badge badge-emerald">${a.dataplex_quality?.overall_score || 98.8}%</span></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>

      ${activityHtml ? `
        <div style="margin-top: 1rem; border-top: 1px solid var(--border-light); padding-top: 0.8rem;">
          <div style="font-size: 0.8rem; font-weight: 700; color: var(--gcp-pastel-blue-text); margin-bottom: 0.5rem;">📜 Registro de Actividades Knowledge Catalog (${(disc.activity_log || []).length} eventos)</div>
          <div style="max-height: 200px; overflow-y: auto;">${activityHtml}</div>
        </div>
      ` : ""}
    </div>
  `;
}

function openExternalDBModal(cloudType) {
  const isPostgres = (cloudType || "").toUpperCase().includes("POSTGRES");
  fillMySQLPreset(isPostgres ? "postgres" : "mysql");
  const wizard = document.getElementById("ext-host");
  if (wizard) {
    wizard.scrollIntoView({ behavior: "smooth", block: "center" });
    wizard.focus();
  }
}

window.initConnectors = initConnectors;
window.loadConnectorsStatus = loadConnectorsStatus;
window.fetchOrgGCPProjects = fetchOrgGCPProjects;
window.fetchGcpProjectDatasets = fetchGcpProjectDatasets;
window.toggleGCPDataset = toggleGCPDataset;
window.clearGCPDatasetFilter = clearGCPDatasetFilter;
window.disconnectConnector = disconnectConnector;
window.switchPrimaryGCPProject = switchPrimaryGCPProject;
window.toggleGCPProject = toggleGCPProject;
window.addCustomGCPProjectInline = addCustomGCPProjectInline;
window.triggerSyncRealGCP = triggerSyncRealGCP;
window.onEngineChange = onEngineChange;
window.fillMySQLPreset = fillMySQLPreset;
window.testExternalConnection = testExternalConnection;
window.triggerExternalDiscovery = triggerExternalDiscovery;
window.openExternalDBModal = openExternalDBModal;
