/**
 * Knowledge Catalog, Technical Schemas, Golden Queries, SQL Dry Run & Business Glossary Controller
 */

let currentCatalogCloudFilter = "all";
let currentCatalogDomainFilter = "all";
let currentCatalogProjectFilter = "all";
let currentCatalogServiceFilter = "all";
let currentCatalogAssets = [];
let catalogDisplayLimit = 24;
let _catalogSearchBound = false;

function _matchesCatalogServiceFilter(asset, svcFilter) {
  if (!svcFilter || svcFilter === "all") return true;
  const atype = (asset.asset_type || "").toLowerCase();
  const svc = (asset.service || "").toLowerCase();
  const aid = (asset.id || "").toLowerCase();
  const cloud = (asset.cloud || "").toLowerCase();
  if (svcFilter === "bigquery") {
    return !aid.startsWith("ks_") && (cloud === "gcp" || svc.includes("bigquery"));
  }
  if (svcFilter === "gcs") {
    return atype === "gcs_bucket" || atype === "gcs_object" || svc.includes("cloud storage");
  }
  if (svcFilter === "docs") {
    return atype === "knowledge_doc" || svc.includes("pdf") || svc.includes("okf");
  }
  if (svcFilter === "sql") {
    return atype === "cloud_sql_instance" || svc.includes("sql") || cloud.includes("mysql") || cloud.includes("postgres");
  }
  if (svcFilter === "vertex") {
    return atype === "vertex_dataset" || atype === "vertex_tuning_job" || svc.includes("vertex");
  }
  if (svcFilter === "secrets") {
    return atype === "secret_metadata" || svc.includes("secret");
  }
  if (svcFilter === "kc") {
    return atype === "kc_entry_group" || svc.includes("knowledge catalog");
  }
  return true;
}

function selectCatalogServiceFilter(svc, btnEl) {
  currentCatalogServiceFilter = svc || "all";
  catalogDisplayLimit = 24;
  document.querySelectorAll(".ks-service-pill").forEach(p => p.classList.remove("active"));
  if (btnEl) {
    btnEl.classList.add("active");
  } else {
    const m = document.querySelector(`.ks-service-pill[data-service="${currentCatalogServiceFilter}"]`);
    if (m) m.classList.add("active");
  }
  renderAssetCards(currentCatalogAssets);
}
window.selectCatalogServiceFilter = selectCatalogServiceFilter;

async function initCatalog() {
  currentCatalogProjectFilter = "all";
  await populateCatalogProjectOptions();
  await loadCatalogAssets(currentCatalogCloudFilter);

  const searchInput = document.getElementById("catalog-search-input");
  if (searchInput && !_catalogSearchBound) {
    _catalogSearchBound = true;
    searchInput.addEventListener("input", debounce(() => {
      catalogDisplayLimit = 24;
      const q = searchInput.value.trim();
      if (q.length > 0) {
        searchAssets(q);
      } else {
        loadCatalogAssets(currentCatalogCloudFilter);
      }
    }, 280));
  }
}

async function populateCatalogProjectOptions() {
  const select = document.getElementById("filter-project");
  if (!select) return;
  try {
    const assets = typeof getCachedCatalogAssets === "function" ? await getCachedCatalogAssets(true) : [];
    const activeProj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";
    const projectsSet = new Set();
    assets.forEach(a => {
      const p = a.project_or_db || a.project_id;
      if (p) projectsSet.add(p);
    });
    const projects = Array.from(projectsSet);
    select.innerHTML = `<option value="all" ${currentCatalogProjectFilter === "all" ? "selected" : ""}>☁️ Todos los Sincronizados (${assets.length})</option>` +
      projects.map(p => `<option value="${escapeHtml(p)}" ${p === currentCatalogProjectFilter ? "selected" : ""}>${p === activeProj ? "⭐ " : "📁 "}${escapeHtml(p)}${p === activeProj ? " (Host)" : ""}</option>`).join("");
  } catch (e) {
    console.warn("Error poblando proyectos de catálogo:", e);
  }
}

function handleDisabledCloudClick(cloudName) {
  showToast(`⚠️ La opción de ${cloudName} se encuentra deshabilitada ya que actualmente solo se han conectado fuentes de Google Cloud (GCP) y On-Premise (MySQL / PostgreSQL).`, "warning");
}

function selectCatalogCloudFilter(cloud, btnEl) {
  if (cloud === "AWS" || cloud === "Azure") {
    handleDisabledCloudClick(cloud === "AWS" ? "Amazon Web Services (AWS)" : "Microsoft Azure");
    return;
  }
  currentCatalogCloudFilter = cloud;
  catalogDisplayLimit = 24;

  document.querySelectorAll(".catalog-cloud-pill").forEach(p => p.classList.remove("active"));
  if (btnEl) {
    btnEl.classList.add("active");
  } else {
    const matchingPill = document.querySelector(`.catalog-cloud-pill[data-cloud="${cloud}"]`);
    if (matchingPill) matchingPill.classList.add("active");
  }

  const selectEl = document.getElementById("filter-cloud");
  if (selectEl && selectEl.value !== cloud) selectEl.value = cloud;
  if (cloud === "On-Premises") {
    currentCatalogProjectFilter = "all";
    const projSel = document.getElementById("filter-project");
    if (projSel) projSel.value = "all";
  }

  loadCatalogAssets(cloud);
}

function onCatalogCloudSelectChange(cloudVal) {
  if (cloudVal === "AWS" || cloudVal === "Azure") {
    handleDisabledCloudClick(cloudVal === "AWS" ? "Amazon Web Services (AWS)" : "Microsoft Azure");
    const selectEl = document.getElementById("filter-cloud");
    if (selectEl) selectEl.value = currentCatalogCloudFilter;
    return;
  }
  selectCatalogCloudFilter(cloudVal);
}

function onCatalogDomainSelectChange(domainVal) {
  currentCatalogDomainFilter = domainVal || "all";
  catalogDisplayLimit = 24;
  loadCatalogAssets(currentCatalogCloudFilter);
}

function onCatalogProjectSelectChange(projVal) {
  currentCatalogProjectFilter = projVal || "all";
  catalogDisplayLimit = 24;
  loadCatalogAssets(currentCatalogCloudFilter);
}

async function loadCatalogAssets(cloud = "all") {
  try {
    let url = `${API_BASE}/api/catalog/assets`;
    const params = [];
    if (cloud && cloud !== "all") params.push(`cloud=${encodeURIComponent(cloud)}`);
    if (currentCatalogDomainFilter && currentCatalogDomainFilter !== "all") params.push(`domain=${encodeURIComponent(currentCatalogDomainFilter)}`);
    if (currentCatalogProjectFilter && currentCatalogProjectFilter !== "all") params.push(`project_id=${encodeURIComponent(currentCatalogProjectFilter)}`);
    if (params.length > 0) url += `?${params.join("&")}`;

    const res = await fetch(url);
    const data = await res.json();
    if (res.ok && data.status === "success") {
      let filtered = (data.data || []).filter(a => {
        const c = (a.cloud || "").toUpperCase();
        return c !== "AWS" && c !== "AZURE";
      });
      currentCatalogAssets = filtered;
      renderAssetCards(filtered);
    }
  } catch (err) {
    console.error("Error loading catalog assets:", err);
  }
}

async function searchAssets(query) {
  try {
    const res = await fetch(`${API_BASE}/api/catalog/search?q=${encodeURIComponent(query)}`);
    const data = await res.json();
    if (res.ok && data.status === "success") {
      const results = (data.data || []).filter(a => {
        const c = (a.cloud || "").toUpperCase();
        return c !== "AWS" && c !== "AZURE";
      });
      currentCatalogAssets = results;
      renderAssetCards(results);
    }
  } catch (err) {
    console.error("Error searching assets:", err);
  }
}

function showMoreCatalogAssets() {
  catalogDisplayLimit += 24;
  renderAssetCards(currentCatalogAssets);
}

function renderAssetCards(assets) {
  const grid = document.getElementById("assets-grid");
  const summaryEl = document.getElementById("catalog-results-summary");
  const pagEl = document.getElementById("catalog-pagination-bar");
  if (!grid) return;

  const svcFiltered = (assets || []).filter(a => _matchesCatalogServiceFilter(a, currentCatalogServiceFilter));
  const total = svcFiltered.length;
  const visible = svcFiltered.slice(0, catalogDisplayLimit);

  if (summaryEl) {
    summaryEl.innerHTML = `
      <span>Mostrando <strong>${visible.length}</strong> de <strong>${total}</strong> activos en Knowledge Catalog${currentCatalogServiceFilter !== "all" ? ` (filtro: <code>${escapeHtml(currentCatalogServiceFilter)}</code>)` : ""}</span>
      <span>Alcance: <code>${escapeHtml(currentCatalogProjectFilter === "all" ? "Todas las fuentes sincronizadas + Knowledge Studio" : currentCatalogProjectFilter)}</code></span>
    `;
  }

  if (total === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1;">
        ${typeof renderNotConnectedEmptyState === "function"
          ? renderNotConnectedEmptyState(
              "Knowledge Catalog Multi-Producto",
              "No hay activos indexados para este filtro. Conecta BigQuery/MySQL/PostgreSQL en Conectores & Discovery, o presiona '📥 Indexar TODO en Knowledge Catalog' dentro de 🧠 Knowledge Studio & OKF para catalogar GCS, PDFs, OKF, Vertex AI, Cloud SQL y Secrets."
            )
          : `<div class="pastel-card" style="text-align:center;color:var(--text-muted);">No se encontraron activos sincronizados.</div>`}
      </div>
    `;
    if (pagEl) pagEl.innerHTML = "";
    return;
  }

  grid.innerHTML = visible.map(asset => {
    const cloudRaw = (asset.cloud || "").toUpperCase();
    const atype = (asset.asset_type || "").toLowerCase();
    const isKsMulti = (asset.id || "").startsWith("ks_");
    let cloudIcon = "☁️";
    let cloudBadgeClass = "badge-blue";
    let borderTopColor = "var(--gcp-pastel-blue-border)";
    let cloudDisplayName = `${asset.cloud || "GCP"} • ${asset.service || "BigQuery"}`;

    if (atype === "gcs_bucket") {
      cloudIcon = "🪣";
      cloudBadgeClass = "badge-emerald";
      borderTopColor = "var(--gcp-pastel-green-border)";
      cloudDisplayName = "GCP • Cloud Storage Bucket";
    } else if (atype === "gcs_object") {
      cloudIcon = "📎";
      cloudBadgeClass = "badge-emerald";
      borderTopColor = "var(--gcp-pastel-green-border)";
      cloudDisplayName = `GCP • GCS Objeto (${asset.file_ext || "file"})`;
    } else if (atype === "knowledge_doc") {
      cloudIcon = "📄";
      cloudBadgeClass = "badge-purple";
      borderTopColor = "var(--pastel-purple-border)";
      cloudDisplayName = "Knowledge Studio • PDF / OKF";
    } else if (atype === "cloud_sql_instance") {
      cloudIcon = "🐘";
      cloudBadgeClass = "badge-purple";
      borderTopColor = "var(--pastel-purple-border)";
      cloudDisplayName = "GCP • Cloud SQL";
    } else if (atype === "vertex_dataset" || atype === "vertex_tuning_job") {
      cloudIcon = atype === "vertex_tuning_job" ? "🎛️" : "🤖";
      cloudBadgeClass = "badge-amber";
      borderTopColor = "var(--gcp-pastel-yellow-border)";
      cloudDisplayName = atype === "vertex_tuning_job" ? "GCP • Vertex AI Tuning Job" : "GCP • Vertex AI Dataset";
    } else if (atype === "secret_metadata") {
      cloudIcon = "🔐";
      cloudBadgeClass = "badge-rose";
      borderTopColor = "var(--gcp-pastel-red-border)";
      cloudDisplayName = "GCP • Secrets (Solo Meta)";
    } else if (atype === "kc_entry_group") {
      cloudIcon = "📚";
      cloudBadgeClass = "badge-blue";
      borderTopColor = "var(--gcp-pastel-blue-border)";
      cloudDisplayName = "GCP • KC Entry Group";
    } else if (cloudRaw.includes("GCP") || cloudRaw.includes("BIGQUERY")) {
      cloudIcon = "☁️";
      cloudBadgeClass = "badge-blue";
      cloudDisplayName = "GCP • BigQuery";
    } else if (cloudRaw.includes("MYSQL") || (asset.id || "").includes("mysql")) {
      cloudIcon = "🐬";
      cloudBadgeClass = "badge-emerald";
      cloudDisplayName = "On-Premises • MySQL";
    } else if (cloudRaw.includes("POSTGRES") || (asset.id || "").includes("pg")) {
      cloudIcon = "🐘";
      cloudBadgeClass = "badge-purple";
      cloudDisplayName = "On-Premises • PostgreSQL";
    }

    const qualityScore = asset.dataplex_quality?.overall_score ?? 95;
    const qualityBadgeColor = qualityScore >= 90 ? "var(--gcp-pastel-green-text)" : "var(--gcp-pastel-yellow-text)";
    const dlpRisk = asset.dlp_status?.risk_level || "Bajo";
    const rowCount = asset.row_count ?? asset.num_rows ?? null;
    const subtitleUri = asset.source_uri
      ? asset.source_uri
      : `${asset.project_or_db}.${asset.dataset}.${asset.table_name}`;
    const sizeOrRowsLabel = isKsMulti
      ? (asset.size_bytes ? `${(Number(asset.size_bytes) / 1024).toFixed(1)} KB` : `${asset.columns?.length || 0} attrs`)
      : `${asset.columns?.length || 0}c${rowCount !== null ? ` • ${Number(rowCount).toLocaleString()}f` : ""}`;

    return `
      <div class="asset-card" style="border-top: 3px solid ${borderTopColor};">
        <div class="asset-header">
          <div style="width: 100%;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.35rem;">
              <span class="stat-metric-badge ${cloudBadgeClass}" style="font-weight: 700;">${cloudIcon} ${escapeHtml(cloudDisplayName)}</span>
              <span class="stat-metric-badge badge-emerald" style="font-size: 0.64rem;">● ACTIVO</span>
            </div>
            <h3 class="asset-name" style="margin-top: 0.45rem; font-size: 1.02rem; word-break: break-word;">${escapeHtml(asset.name || asset.table_name)}</h3>
            <span class="asset-table-sub" style="font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; word-break: break-all;">${escapeHtml(subtitleUri)}</span>
          </div>
        </div>

        <p class="asset-desc" style="font-size: 0.79rem; line-height: 1.4; color: var(--text-muted);">${escapeHtml(asset.description || "Activo gobernado en Knowledge Catalog")}</p>

        <div class="metrics-row" style="background: var(--bg-app); border: 1px solid var(--border-light); border-radius: var(--radius-sm); padding: 0.5rem 0.7rem; margin: 0.55rem 0;">
          <div>
            <span style="color: var(--text-muted); font-size: 0.66rem; font-weight: 700;">CALIDAD</span>
            <div style="font-weight: 800; color: ${qualityBadgeColor}; font-size: 0.92rem;">${qualityScore}%</div>
          </div>
          <div>
            <span style="color: var(--text-muted); font-size: 0.66rem; font-weight: 700;">RIESGO SDP</span>
            <div style="font-weight: 800; color: ${dlpRisk.includes("Alto") || dlpRisk.includes("Crítico") ? "var(--gcp-pastel-red-text)" : "var(--gcp-pastel-blue-text)"}; font-size: 0.85rem;">${escapeHtml(dlpRisk)}</div>
          </div>
          <div>
            <span style="color: var(--text-muted); font-size: 0.66rem; font-weight: 700;">${isKsMulti ? "META / TAMAÑO" : "COLS / FILAS"}</span>
            <div style="font-weight: 800; color: var(--text-main); font-size: 0.86rem;">${escapeHtml(sizeOrRowsLabel)}</div>
          </div>
        </div>

        <div class="asset-actions" style="display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: auto;">
          ${isKsMulti ? `
            <button type="button" class="btn-secondary" style="font-size: 0.73rem; padding: 0.32rem 0.58rem;" onclick="openAssetDetailModal('${escapeHtml(asset.id)}')">📋 Metadatos</button>
            <button type="button" class="btn-secondary" style="font-size: 0.73rem; padding: 0.32rem 0.58rem;" onclick="navigateToAssetTagging('${escapeHtml(asset.id)}')">🏷️ Tags</button>
            <button type="button" class="btn-secondary" style="font-size: 0.73rem; padding: 0.32rem 0.58rem; background: var(--gcp-pastel-blue-bg); color: var(--gcp-pastel-blue-text); border-color: var(--gcp-pastel-blue-border);" onclick="navigateToTab('pane-knowledge-studio')">🧠 Studio</button>
            <button type="button" class="btn-primary" style="font-size: 0.73rem; padding: 0.32rem 0.58rem;" onclick="openMetadataEditModal('${escapeHtml(asset.id)}')">✏️ Editar</button>
          ` : `
            <button type="button" class="btn-secondary" style="font-size: 0.73rem; padding: 0.32rem 0.58rem;" onclick="runSQLDryRunForAsset('${escapeHtml(asset.id)}')">⚡ Dry Run SQL</button>
            <button type="button" class="btn-secondary" style="font-size: 0.73rem; padding: 0.32rem 0.58rem;" onclick="generateLookMLForAsset('${escapeHtml(asset.id)}')">📊 LookML</button>
            <button type="button" class="btn-secondary" style="font-size: 0.73rem; padding: 0.32rem 0.58rem;" onclick="openAssetDetailModal('${escapeHtml(asset.id)}')">📋 Esquema</button>
            <button type="button" class="btn-secondary" style="font-size: 0.73rem; padding: 0.32rem 0.58rem;" onclick="viewLineageForAsset('${escapeHtml(asset.id)}')">🔗 Linaje</button>
            <button type="button" class="btn-secondary" style="font-size: 0.73rem; padding: 0.32rem 0.58rem;" onclick="navigateToAssetTagging('${escapeHtml(asset.id)}')">🏷️ Tags</button>
            <button type="button" class="btn-primary" style="font-size: 0.73rem; padding: 0.32rem 0.58rem;" onclick="openMetadataEditModal('${escapeHtml(asset.id)}')">✏️ Editar</button>
          `}
        </div>
      </div>
    `;
  }).join("");

  if (pagEl) {
    if (visible.length < total) {
      pagEl.innerHTML = `
        <button type="button" class="btn-secondary" onclick="showMoreCatalogAssets()">
          ➕ Mostrar más (${total - visible.length} restantes)
        </button>
      `;
    } else {
      pagEl.innerHTML = "";
    }
  }
}

function navigateToAssetTagging(assetId) {
  if (typeof switchWorkspaceTab === "function") {
    switchWorkspaceTab("pane-tagging");
  }
  setTimeout(() => {
    if (typeof selectTaggingAsset === "function") selectTaggingAsset(assetId);
  }, 150);
}

async function openAssetDetailModal(assetId) {
  try {
    const res = await fetch(`${API_BASE}/api/catalog/assets/${encodeURIComponent(assetId)}`);
    const data = await res.json();
    if (!res.ok || data.status !== "success") return;

    const asset = data.data;
    AppState.selectedAsset = asset;

    const modal = document.getElementById("asset-detail-modal");
    const titleEl = document.getElementById("modal-asset-title");
    const bodyEl = document.getElementById("modal-asset-body");

    if (titleEl) titleEl.innerText = `📋 Esquema Técnico: ${asset.name || asset.table_name} (${asset.cloud})`;

    const columnsHtml = (asset.columns || []).map(col => `
      <tr>
        <td><strong>${escapeHtml(col.name)}</strong></td>
        <td><code>${escapeHtml(col.type)}</code></td>
        <td>${escapeHtml(col.description || "-")}</td>
        <td>${col.is_pii ? `<span class="stat-metric-badge badge-rose">${escapeHtml(col.dlp_info_type || "PII")}</span>` : `<span style="color: var(--text-muted);">No</span>`}</td>
        <td>${col.policy_tag ? `<span class="stat-metric-badge badge-blue">${escapeHtml(col.policy_tag)}</span>` : `<span style="color: var(--text-muted);">Ninguno</span>`}</td>
        <td>${col.masked ? "🔒 Enmascarado" : "👁️ Visible"}</td>
      </tr>
    `).join("");

    if (bodyEl) {
      bodyEl.innerHTML = `
        <div style="background: var(--gcp-pastel-blue-bg); border: 1px solid var(--gcp-pastel-blue-border); border-radius: 8px; padding: 0.75rem 0.9rem; margin-bottom: 0.85rem;">
          <p style="color: var(--text-main); margin: 0 0 0.35rem; font-size: 0.84rem;"><strong>Descripción:</strong> ${escapeHtml(asset.description || "-")}</p>
          <div style="display: flex; gap: 1rem; flex-wrap: wrap; font-size: 0.78rem; color: var(--text-muted);">
            <span>👤 <strong>Steward:</strong> ${escapeHtml(asset.steward || "Data Architect")}</span>
            <span>📍 <strong>Tabla:</strong> <code>${escapeHtml(asset.project_or_db)}.${escapeHtml(asset.dataset)}.${escapeHtml(asset.table_name)}</code></span>
            ${asset.row_count !== undefined ? `<span>📊 <strong>Filas:</strong> ${Number(asset.row_count).toLocaleString()}</span>` : ""}
          </div>
        </div>

        <h4 style="margin: 0.6rem 0 0.4rem; color: var(--gcp-pastel-blue-text); font-size: 0.92rem;">Esquema y Clasificación de Columnas (${(asset.columns || []).length})</h4>
        <div style="overflow-x: auto; border: 1px solid var(--border-light); border-radius: 8px;">
          <table class="table-clean" style="font-size: 0.78rem;">
            <thead>
              <tr>
                <th>Columna</th>
                <th>Tipo</th>
                <th>Descripción</th>
                <th>DLP PII</th>
                <th>Policy Tag</th>
                <th>Enmascaramiento</th>
              </tr>
            </thead>
            <tbody>${columnsHtml || `<tr><td colspan="6" style="text-align:center;">Sin columnas registradas</td></tr>`}</tbody>
          </table>
        </div>

        <div style="margin-top: 1rem;">
          <h4 style="color: var(--gcp-pastel-blue-text); font-size: 0.92rem; margin-bottom: 0.4rem;">⚡ Golden Query Pre-Aprobada (Zero-PII)</h4>
          <pre class="lookml-code-viewer" style="max-height: 180px;">${escapeHtml(asset.golden_query || `SELECT * FROM \`${asset.project_or_db}.${asset.dataset}.${asset.table_name}\` LIMIT 100;`)}</pre>
        </div>
      `;
    }
    if (modal) modal.style.display = "flex";
  } catch (err) {
    console.error("Error opening asset modal:", err);
    showToast("No se pudo abrir el detalle técnico del activo.", "error");
  }
}

function openMetadataEditModal(assetId) {
  const asset = currentCatalogAssets.find(a => a.id === assetId) || (AppState.assets || []).find(a => a.id === assetId);
  if (!asset) return;

  const modal = document.getElementById("metadata-modal");
  const idInput = document.getElementById("edit-asset-id");
  const locDiv = document.getElementById("edit-asset-location");
  const descInput = document.getElementById("edit-asset-description");
  const stewardInput = document.getElementById("edit-asset-steward");
  const goldenInput = document.getElementById("edit-asset-golden-query");
  const titleEl = document.getElementById("metadata-modal-title");

  if (idInput) idInput.value = asset.id;
  if (titleEl) titleEl.innerText = `✏️ Editar Metadatos: ${asset.name || asset.table_name}`;
  if (locDiv) locDiv.innerText = `${asset.project_or_db}.${asset.dataset}.${asset.table_name}`;
  if (descInput) descInput.value = asset.description || "";
  if (stewardInput) stewardInput.value = asset.steward || "";
  if (goldenInput) goldenInput.value = asset.golden_query || "";

  if (modal) modal.style.display = "flex";
}

async function saveMetadataEdits() {
  const assetId = document.getElementById("edit-asset-id")?.value;
  const description = document.getElementById("edit-asset-description")?.value.trim();
  const steward = document.getElementById("edit-asset-steward")?.value.trim();
  const golden_query = document.getElementById("edit-asset-golden-query")?.value.trim();
  if (!assetId) return;

  try {
    const res = await fetch(`${API_BASE}/api/catalog/assets/${encodeURIComponent(assetId)}/update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description, steward, golden_query })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      if (typeof invalidateCatalogCache === "function") invalidateCatalogCache();
      showToast("Metadatos actualizados en Knowledge Catalog.", "success");
      closeAllModals();
      loadCatalogAssets(currentCatalogCloudFilter);
    } else {
      showToast(data.detail || "No se pudo actualizar metadatos.", "error");
    }
  } catch (err) {
    console.error("Error updating metadata:", err);
    showToast("Error al guardar cambios de metadatos.", "error");
  }
}

// --- IN-APP BIGQUERY SQL DRY RUN MODAL (NO NATIVE ALERT) ---
function runSQLDryRunForAsset(assetId) {
  const asset = currentCatalogAssets.find(a => a.id === assetId) || (AppState.assets || []).find(a => a.id === assetId);
  if (!asset) return;

  const modal = document.getElementById("sql-dryrun-modal");
  const projInput = document.getElementById("sql-dryrun-project");
  const sqlInput = document.getElementById("sql-dryrun-textarea");
  const resultsEl = document.getElementById("sql-dryrun-results");

  const defaultSql = asset.golden_query || `SELECT * FROM \`${asset.project_or_db}.${asset.dataset}.${asset.table_name}\` LIMIT 100`;
  if (projInput) projInput.value = (asset.cloud === "GCP" && asset.project_or_db) ? asset.project_or_db : (AppState.activeProjectId || "gobiernodatos");
  if (sqlInput) sqlInput.value = defaultSql;
  if (resultsEl) resultsEl.innerHTML = "";
  if (modal) modal.style.display = "flex";

  executeModalSqlDryRun();
}

async function executeModalSqlDryRun() {
  const proj = document.getElementById("sql-dryrun-project")?.value.trim() || AppState.activeProjectId || "gobiernodatos";
  const sql = document.getElementById("sql-dryrun-textarea")?.value.trim() || "";
  const resultsEl = document.getElementById("sql-dryrun-results");

  if (!sql) {
    showToast("Ingresa una consulta SQL SELECT.", "info");
    return;
  }

  if (resultsEl) {
    resultsEl.innerHTML = `<div style="padding: 0.65rem; background: var(--gcp-pastel-blue-bg); border-radius: 8px; color: var(--gcp-pastel-blue-text); font-size: 0.8rem;">⏳ Validando SQL Dry Run en BigQuery (${escapeHtml(proj)})...</div>`;
  }

  try {
    const res = await fetch(`${API_BASE}/api/sql/dry_run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sql, project_id: proj })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      const notes = (data.governance_notes || []).map(n => `<li>${escapeHtml(n)}</li>`).join("");
      const fieldsHtml = (data.schema_fields || []).map(f =>
        `<span class="stat-metric-badge badge-blue" style="font-size: 0.7rem;">${escapeHtml(f.name)}: ${escapeHtml(f.type)}</span>`
      ).join(" ");

      if (resultsEl) {
        resultsEl.innerHTML = `
          <div style="background: var(--gcp-pastel-green-bg); border: 1px solid var(--gcp-pastel-green-border); border-radius: 10px; padding: 0.85rem 1rem;">
            <div style="font-weight: 800; color: var(--gcp-pastel-green-text); font-size: 0.9rem;">✅ ${escapeHtml(data.message)}</div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 0.5rem; margin-top: 0.65rem;">
              <div style="background: #ffffff; padding: 0.45rem 0.6rem; border-radius: 8px; border: 1px solid var(--border-light);">
                <div style="font-size: 0.66rem; color: var(--text-muted); font-weight: 700;">BYTES</div>
                <div style="font-weight: 800; color: var(--text-main);">${(data.bytes_processed || 0).toLocaleString()}</div>
              </div>
              <div style="background: #ffffff; padding: 0.45rem 0.6rem; border-radius: 8px; border: 1px solid var(--border-light);">
                <div style="font-size: 0.66rem; color: var(--text-muted); font-weight: 700;">MEGAS</div>
                <div style="font-weight: 800; color: var(--text-main);">${data.mb_processed} MB</div>
              </div>
              <div style="background: #ffffff; padding: 0.45rem 0.6rem; border-radius: 8px; border: 1px solid var(--border-light);">
                <div style="font-size: 0.66rem; color: var(--text-muted); font-weight: 700;">COSTO EST.</div>
                <div style="font-weight: 800; color: var(--gcp-pastel-green-text);">$${data.estimated_cost_usd} USD</div>
              </div>
              <div style="background: #ffffff; padding: 0.45rem 0.6rem; border-radius: 8px; border: 1px solid var(--border-light);">
                <div style="font-size: 0.66rem; color: var(--text-muted); font-weight: 700;">COLUMNAS</div>
                <div style="font-weight: 800; color: var(--text-main);">${(data.schema_fields || []).length}</div>
              </div>
            </div>
            ${fieldsHtml ? `<div style="margin-top: 0.6rem; display: flex; flex-wrap: wrap; gap: 0.3rem;">${fieldsHtml}</div>` : ""}
            <ul style="margin: 0.6rem 0 0 1.1rem; font-size: 0.78rem; color: var(--text-main);">${notes}</ul>
          </div>
        `;
      }
      showToast("BigQuery Dry Run validado exitosamente.", "success");
    } else {
      if (resultsEl) {
        resultsEl.innerHTML = `
          <div style="background: var(--gcp-pastel-red-bg); border: 1px solid var(--gcp-pastel-red-border); border-radius: 8px; padding: 0.75rem; color: var(--gcp-pastel-red-text); font-size: 0.8rem;">
            ❌ <strong>Error en Dry Run:</strong> ${escapeHtml(data.detail || "Consulta inválida")}
          </div>
        `;
      }
    }
  } catch (err) {
    if (resultsEl) {
      resultsEl.innerHTML = `<div style="color: var(--gcp-pastel-red-text); font-size: 0.8rem;">❌ Error conectando con BigQuery.</div>`;
    }
  }
}

async function generateLookMLForAsset(assetId) {
  try {
    showToast("Generando código LookML (.view.lkml + .model.lkml)...", "info");
    const res = await fetch(`${API_BASE}/api/looker/generate_lookml/${encodeURIComponent(assetId)}`);
    const data = await res.json();
    if (res.ok && data.status === "success") {
      const modal = document.getElementById("asset-detail-modal");
      const titleEl = document.getElementById("modal-asset-title");
      const bodyEl = document.getElementById("modal-asset-body");

      if (titleEl) titleEl.innerText = `📊 Modelo LookML Generado: ${data.table_name}.view.lkml`;
      if (bodyEl) {
        bodyEl.innerHTML = `
          <div style="margin-bottom: 0.75rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
            <span class="stat-metric-badge badge-blue">LookML Gobernado • ${escapeHtml(data.project_id || "GCP")}.${escapeHtml(data.dataset || "")}</span>
            <button type="button" class="btn-secondary" style="font-size: 0.74rem;" onclick="navigator.clipboard?.writeText(document.getElementById('modal-lookml-view-pre').textContent); showToast('LookML copiado','success')">📋 Copiar LookML</button>
          </div>
          <h4 style="font-size: 0.86rem; color: var(--gcp-pastel-blue-text); margin: 0.4rem 0;">📄 ${escapeHtml(data.table_name)}.view.lkml</h4>
          <pre id="modal-lookml-view-pre" class="lookml-code-viewer" style="max-height: 290px;">${escapeHtml(data.lookml_code || "")}</pre>
          ${data.lookml_model_code ? `
            <h4 style="font-size: 0.86rem; color: var(--gcp-pastel-green-text); margin: 0.85rem 0 0.4rem;">🧩 ${escapeHtml(data.table_name)}.model.lkml</h4>
            <pre class="lookml-code-viewer" style="max-height: 200px;">${escapeHtml(data.lookml_model_code)}</pre>
          ` : ""}
        `;
      }
      if (modal) modal.style.display = "flex";
    }
  } catch (err) {
    console.error("Error generando LookML:", err);
    showToast("Error al generar LookML", "error");
  }
}

// --- BUSINESS GLOSSARY MODAL ---
function openCreateTermModal() {
  const modal = document.getElementById("create-glossary-modal");
  if (modal) modal.style.display = "flex";
}

async function submitCreateGlossaryTerm(event) {
  if (event) event.preventDefault();
  const term = document.getElementById("glossary-term-input")?.value.trim();
  const domain = document.getElementById("glossary-domain-input")?.value.trim();
  const definition = document.getElementById("glossary-definition-input")?.value.trim();
  if (!term || !definition) {
    showToast("Completa el término y la definición.", "error");
    return;
  }

  const approvedBy = (typeof currentUser !== "undefined" && currentUser?.authenticated_name)
    ? currentUser.authenticated_name
    : "Admin Gobierno";

  try {
    const res = await fetch(`${API_BASE}/api/catalog/glossary`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ term, domain, definition, approved_by: approvedBy })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      showToast(`📖 Término '${term}' agregado al Glosario de Negocio.`, "success");
      document.getElementById("create-glossary-form")?.reset();
      closeAllModals();
    } else {
      showToast(data.detail || "No se pudo guardar el término.", "error");
    }
  } catch (err) {
    showToast("Error al guardar término en el glosario.", "error");
  }
}

function debounce(func, wait) {
  let timeout;
  return function(...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), wait);
  };
}

window.initCatalog = initCatalog;
window.loadCatalogAssets = loadCatalogAssets;
window.selectCatalogCloudFilter = selectCatalogCloudFilter;
window.handleDisabledCloudClick = handleDisabledCloudClick;
window.onCatalogCloudSelectChange = onCatalogCloudSelectChange;
window.onCatalogDomainSelectChange = onCatalogDomainSelectChange;
window.onCatalogProjectSelectChange = onCatalogProjectSelectChange;
window.showMoreCatalogAssets = showMoreCatalogAssets;
window.openAssetDetailModal = openAssetDetailModal;
window.openMetadataEditModal = openMetadataEditModal;
window.saveMetadataEdits = saveMetadataEdits;
window.runSQLDryRunForAsset = runSQLDryRunForAsset;
window.executeModalSqlDryRun = executeModalSqlDryRun;
window.generateLookMLForAsset = generateLookMLForAsset;
window.navigateToAssetTagging = navigateToAssetTagging;
window.openCreateTermModal = openCreateTermModal;
window.submitCreateGlossaryTerm = submitCreateGlossaryTerm;
