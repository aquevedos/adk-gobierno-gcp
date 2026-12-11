/**
 * Data Stewards, Business Domains & AI/RAG Dataset Readiness UI Controller
 */

function initStewards() {
  loadDomains();
  loadAIReadiness();
}

async function loadDomains() {
  const miniCont = document.getElementById("domains-list-mini");
  const cdoCont = document.getElementById("cdo-domains-grid");
  const legacyCont = document.getElementById("domains-grid");
  if (!miniCont && !cdoCont && !legacyCont) return;

  try {
    const res = await fetch(`${API_BASE}/api/stewards/domains`);
    const data = await res.json();
    if (data.status === "success" && Array.isArray(data.data)) {
      renderDomains(data.data);
    }
  } catch (err) {
    console.error("Error loading domains:", err);
  }
}

function renderDomains(domains) {
  const miniCont = document.getElementById("domains-list-mini");
  if (miniCont) {
    miniCont.innerHTML = domains.map(d => `
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.4rem 0.55rem; background: var(--gcp-pastel-blue-bg); border: 1px solid var(--gcp-pastel-blue-border); border-radius: 8px; margin-bottom: 0.35rem; font-size: 0.74rem;">
        <span style="font-weight: 700; color: var(--gcp-pastel-blue-text);">${escapeHtml(d.nombre || d.name)}</span>
        <span class="stat-metric-badge badge-emerald" style="font-size: 0.66rem;">${d.active_assets_count || 0} activos</span>
      </div>
    `).join("");
  }

  const cardsHtml = domains.map(d => `
    <div class="pastel-card" style="border-top: 3px solid var(--gcp-blue); display: flex; flex-direction: column; gap: 0.65rem;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.4rem;">
        <div>
          <span class="stat-metric-badge badge-blue">Dominio de Negocio</span>
          <h3 style="margin-top: 0.35rem; font-size: 0.98rem; font-weight: 700; color: var(--text-main);">${escapeHtml(d.nombre || d.name)}</h3>
        </div>
        <span class="stat-metric-badge ${d.criticidad === "Crítica" ? "badge-rose" : "badge-amber"}">${escapeHtml(d.criticidad || "Alta")}</span>
      </div>

      <div style="font-size: 0.8rem; color: var(--text-muted);">
        👤 <strong>Data Steward:</strong> ${escapeHtml(d.steward || "Data Steward")}<br/>
        ✉️ <code>${escapeHtml(d.email || "steward@empresa.com")}</code>
      </div>

      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.5rem; background: var(--bg-app); padding: 0.55rem; border-radius: 8px; text-align: center;">
        <div>
          <div style="color: var(--text-muted); font-size: 0.66rem; font-weight: 700;">TABLAS</div>
          <div style="font-weight: 800; color: var(--text-main);">${d.active_assets_count || 0}</div>
        </div>
        <div>
          <div style="color: var(--text-muted); font-size: 0.66rem; font-weight: 700;">CALIDAD</div>
          <div style="font-weight: 800; color: var(--gcp-pastel-green-text);">${d.avg_quality_score || 95}%</div>
        </div>
        <div>
          <div style="color: var(--text-muted); font-size: 0.66rem; font-weight: 700;">IA READY</div>
          <div style="font-weight: 800; color: var(--gcp-pastel-blue-text);">${d.ai_certified_assets || 0}</div>
        </div>
      </div>
    </div>
  `).join("");

  const cdoCont = document.getElementById("cdo-domains-grid");
  if (cdoCont) cdoCont.innerHTML = cardsHtml;

  const legacyCont = document.getElementById("domains-grid");
  if (legacyCont) legacyCont.innerHTML = cardsHtml;
}

async function loadAIReadiness() {
  const gridCont = document.getElementById("ai-readiness-grid");
  const tbodyCont = document.getElementById("ai-readiness-table-body");
  if (!gridCont && !tbodyCont) return;

  try {
    const res = await fetch(`${API_BASE}/api/stewards/ai_readiness`);
    const data = await res.json();
    if (data.status === "success" && Array.isArray(data.data)) {
      renderAIReadiness(data.data);
    }
  } catch (err) {
    console.error("Error loading AI readiness:", err);
  }
}

function renderAIReadiness(items) {
  const gridCont = document.getElementById("ai-readiness-grid");
  const topItems = items.slice(0, 36);

  if (gridCont) {
    gridCont.innerHTML = topItems.map(item => {
      const isCert = Boolean(item.certified_for_rag);
      return `
        <div class="pastel-card" style="border-top: 3px solid ${isCert ? "var(--gcp-green)" : "var(--gcp-yellow)"}; display: flex; flex-direction: column; gap: 0.6rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.4rem;">
            <span class="stat-metric-badge badge-blue">${escapeHtml(item.cloud || "GCP")}</span>
            <span class="stat-metric-badge ${isCert ? "badge-emerald" : "badge-amber"}">${isCert ? "✅ Certificado RAG" : "⚠️ Pendiente"}</span>
          </div>
          <div>
            <strong style="color: var(--text-main); font-size: 0.94rem;">${escapeHtml(item.name)}</strong>
            <div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 0.15rem;">Dominio: <code>${escapeHtml(item.domain)}</code></div>
          </div>
          <div style="display: flex; gap: 0.5rem; flex-wrap: wrap; font-size: 0.75rem;">
            <span>🩺 Calidad: <strong>${item.quality_score || 0}%</strong></span>
            <span>${item.dynamic_masking ? "🔒 Masked (DLP)" : "👁️ Unmasked"}</span>
          </div>
          <div style="font-size: 0.72rem; color: var(--text-muted);">${escapeHtml(item.compliance_status || "")}</div>
          <div style="margin-top: auto;">
            <button type="button" class="${isCert ? "btn-secondary" : "btn-primary"}" style="width: 100%; font-size: 0.76rem; padding: 0.4rem;" onclick="toggleAICertification('${escapeHtml(item.asset_id)}', ${!isCert})">
              ${isCert ? "Revocar Certificación IA" : "✅ Certificar Dataset para IA/RAG"}
            </button>
          </div>
        </div>
      `;
    }).join("");
  }

  const tbodyCont = document.getElementById("ai-readiness-table-body");
  if (tbodyCont) {
    tbodyCont.innerHTML = topItems.map(item => {
      const isCert = Boolean(item.certified_for_rag);
      return `
        <tr>
          <td><strong>${escapeHtml(item.name)}</strong></td>
          <td><span class="stat-metric-badge badge-blue">${escapeHtml(item.cloud || "GCP")}</span></td>
          <td><code>${escapeHtml(item.domain)}</code></td>
          <td><strong>${item.quality_score || 0}%</strong></td>
          <td>${item.dynamic_masking ? "🔒 Masked (DLP)" : "👁️ Unmasked"}</td>
          <td>${isCert ? "✅ Certificado RAG" : "⚠️ No Aprobado"}</td>
          <td>
            <button type="button" class="${isCert ? "btn-secondary" : "btn-primary"}" style="padding: 0.3rem 0.65rem; font-size: 0.75rem;" onclick="toggleAICertification('${escapeHtml(item.asset_id)}', ${!isCert})">
              ${isCert ? "Revocar" : "Certificar IA"}
            </button>
          </td>
        </tr>
      `;
    }).join("");
  }
}

async function toggleAICertification(assetId, newState) {
  try {
    const res = await fetch(`${API_BASE}/api/stewards/certify_ai/${encodeURIComponent(assetId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        certified: newState,
        notes: newState ? "Certificado por Data Steward para Modelos RAG" : "Revocado por revisión de cumplimiento"
      })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      showToast(data.data?.message || "Certificación actualizada.", "success");
      loadAIReadiness();
      loadDomains();
    } else {
      showToast(data.detail || "No se pudo actualizar la certificación.", "error");
    }
  } catch (err) {
    console.error("Error certifying AI dataset:", err);
    showToast("Error al actualizar certificación", "error");
  }
}

window.initStewards = initStewards;
window.loadDomains = loadDomains;
window.loadAIReadiness = loadAIReadiness;
window.toggleAICertification = toggleAICertification;
