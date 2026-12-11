/**
 * Data Governance Agent Chat Controller + Inline BigQuery SQL Dry Run Workbench
 */

function initChat() {
  const sendBtn = document.getElementById("chat-send-btn");
  const chatInput = document.getElementById("chat-input");

  if (sendBtn && chatInput) {
    sendBtn.onclick = () => handleSendMessage();
    chatInput.onkeydown = (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSendMessage();
      }
    };
  }

  attachPromptChipsEvents();
}

function attachPromptChipsEvents() {
  const chips = document.querySelectorAll(".chip-btn");
  const chatInput = document.getElementById("chat-input");

  chips.forEach(chip => {
    chip.onclick = () => {
      const text = chip.getAttribute("data-prompt") || chip.innerText.trim();
      if (chatInput && text) {
        chatInput.value = text;
        handleSendMessage();
      }
    };
  });
}

function updateChatForRole(user) {
  const container = document.getElementById("quick-prompts-container");
  if (container && user && user.quick_prompts) {
    container.innerHTML = user.quick_prompts.map(p => `
      <button type="button" class="chip-btn" data-prompt="${escapeHtml(p)}">
        ${escapeHtml(p)}
      </button>
    `).join("");
    attachPromptChipsEvents();
  }

  const messagesCont = document.getElementById("chat-history-container");
  if (messagesCont && user) {
    const avatar = user.avatar || "🏗️";
    const name = user.name || "Agente de Gobierno";
    const role = user.role || "Especialista";
    const mission = user.mission || "Gobernar activos de datos en Google Cloud.";
    const activeProject = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";

    messagesCont.innerHTML = `
      <div class="msg-row agent">
        <div class="role-avatar" style="font-size: 1.4rem; background: var(--gcp-pastel-blue-bg); border: 1px solid var(--gcp-pastel-blue-border); width: 40px; height: 40px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${escapeHtml(avatar)}</div>
        <div class="msg-bubble-card">
          <div style="font-size: 0.75rem; color: var(--gcp-pastel-blue-text); font-weight: 700; margin-bottom: 0.25rem;">
            ${escapeHtml(name)} • ${escapeHtml(role)} • Proyecto <code>${escapeHtml(activeProject)}</code>
          </div>
          <p><strong>¡Hola!</strong> Soy tu <strong>Agente de Gobierno de Datos en Google Cloud</strong> configurado para el perfil <strong>${escapeHtml(name)}</strong>.</p>
          <p style="margin-top: 0.35rem; color: var(--text-main);">🎯 <strong>Misión:</strong> ${escapeHtml(mission)}</p>
          <div style="margin-top: 0.5rem; display: flex; flex-wrap: wrap; gap: 0.3rem;">
            ${(user.skills || []).map(s => `<span class="stat-metric-badge badge-blue">${escapeHtml(s)}</span>`).join("")}
          </div>
        </div>
      </div>
    `;
    messagesCont.scrollTop = messagesCont.scrollHeight;
  }
}

async function handleSendMessage() {
  const chatInput = document.getElementById("chat-input");
  if (!chatInput) return;
  const message = chatInput.value.trim();
  if (!message) return;

  const container = document.getElementById("chat-history-container");
  chatInput.value = "";

  const userHtml = `
    <div class="msg-row user">
      <div class="role-avatar" style="font-size: 1.25rem; background: var(--gcp-pastel-blue-bg); width: 36px; height: 36px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">👤</div>
      <div class="msg-bubble-card">
        <p>${escapeHtml(message)}</p>
      </div>
    </div>
  `;
  container.insertAdjacentHTML("beforeend", userHtml);
  container.scrollTop = container.scrollHeight;

  const user = (typeof currentUser !== "undefined" && currentUser)
    ? currentUser
    : { id: "arquitecto_ingeniero", active_profile_id: "arquitecto_ingeniero", avatar: "🏗️", name: "El Arquitecto" };
  const activeProfileId = user.active_profile_id || user.id || "arquitecto_ingeniero";

  const typingId = `typing-${Date.now()}`;
  const typingHtml = `
    <div class="msg-row agent" id="${typingId}">
      <div class="role-avatar" style="font-size: 1.3rem; background: var(--gcp-pastel-green-bg); width: 36px; height: 36px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${escapeHtml(user.avatar || "🤖")}</div>
      <div class="msg-bubble-card">
        <span style="color: var(--text-muted);"><em>[${escapeHtml(user.name)}] Consultando BigQuery, Dataplex, Cloud DLP y Knowledge Catalog en vivo...</em></span>
      </div>
    </div>
  `;
  container.insertAdjacentHTML("beforeend", typingHtml);
  container.scrollTop = container.scrollHeight;

  try {
    const res = await fetch(`${API_BASE}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: message,
        profile_id: activeProfileId
      })
    });
    const data = await res.json();
    const typingEl = document.getElementById(typingId);
    if (typingEl) typingEl.remove();

    if (res.ok && data.status === "success") {
      renderGovernanceAgentResponse(data.data, user);
    } else {
      renderGovernanceChatError(data.detail || "Error al procesar la solicitud con el Agente.");
    }
  } catch (err) {
    console.error("Chat error:", err);
    const typingEl = document.getElementById(typingId);
    if (typingEl) typingEl.remove();
    renderGovernanceChatError("Error de conexión con el backend.");
  }
}

function renderGovernanceAgentResponse(responseData, user) {
  const container = document.getElementById("chat-history-container");
  if (!container) return;
  const rawText = (responseData && responseData.message) ? responseData.message : "Respuesta procesada sin contenido.";
  const profile = (responseData && responseData.active_profile) ? responseData.active_profile : user;
  const formattedHtml = parseMarkdownToPastelHtml(rawText);

  const responseHtml = `
    <div class="msg-row agent">
      <div class="role-avatar" style="font-size: 1.3rem; background: var(--gcp-pastel-blue-bg); width: 36px; height: 36px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${escapeHtml(profile.avatar || "🤖")}</div>
      <div class="msg-bubble-card">
        <div style="font-size: 0.75rem; color: var(--gcp-pastel-blue-text); font-weight: 700; margin-bottom: 0.3rem;">
          ${escapeHtml(profile.name)} • ${escapeHtml(profile.role || "")}
        </div>
        ${formattedHtml}
      </div>
    </div>
  `;

  container.insertAdjacentHTML("beforeend", responseHtml);
  container.scrollTop = container.scrollHeight;
}

function renderGovernanceChatError(msg) {
  const container = document.getElementById("chat-history-container");
  if (!container) return;
  const errHtml = `
    <div class="msg-row agent">
      <div class="role-avatar" style="font-size: 1.3rem;">⚠️</div>
      <div class="msg-bubble-card" style="border-left: 3px solid var(--gcp-red);">
        <p style="color: var(--gcp-pastel-red-text);"><strong>Error:</strong> ${escapeHtml(msg)}</p>
      </div>
    </div>
  `;
  container.insertAdjacentHTML("beforeend", errHtml);
  container.scrollTop = container.scrollHeight;
}

/**
 * XSS-safe Markdown renderer (escapes HTML first, then formats fenced blocks, tables, headings, lists).
 */
function parseMarkdownToPastelHtml(md) {
  if (!md) return "";
  const codeBlocks = [];

  // 1. Extract fenced code blocks before escaping text
  let work = String(md).replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const isSql = (lang || "").toLowerCase() === "sql";
    const blockHtml = isSql
      ? `<div class="sql-code-box"><pre style="margin:0;white-space:pre-wrap;"><code>${escapeHtml(code.trim())}</code></pre></div>`
      : `<pre style="background:#172033;padding:0.75rem;border-radius:8px;overflow-x:auto;color:#bae6fd;font-size:0.78rem;margin:0.5rem 0;"><code>${escapeHtml(code.trim())}</code></pre>`;
    codeBlocks.push(blockHtml);
    return `@@CODEBLOCK_${idx}@@`;
  });

  // 2. Escape all remaining raw HTML
  work = escapeHtml(work);

  // 3. Render Markdown tables cleanly
  const lines = work.split("\n");
  const outLines = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith("|") && i + 1 < lines.length && /^\s*\|[\s\-:|]+\|\s*$/.test(lines[i + 1])) {
      const headers = line.trim().slice(1, -1).split("|").map(h => h.trim());
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(lines[i].trim().slice(1, -1).split("|").map(c => c.trim()));
        i++;
      }
      const thead = `<thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody>`;
      outLines.push(`<div style="overflow-x:auto;"><table class="markdown-table">${thead}${tbody}</table></div>`);
      continue;
    }
    outLines.push(line);
    i++;
  }
  work = outLines.join("\n");

  // 4. Headings, inline styles, lists
  work = work
    .replace(/^### (.*)$/gim, '<h4 style="color: var(--gcp-pastel-blue-text); margin: 0.7rem 0 0.25rem; font-size: 0.92rem;">$1</h4>')
    .replace(/^## (.*)$/gim, '<h3 style="color: var(--text-main); margin: 0.8rem 0 0.3rem; font-size: 1rem;">$1</h3>')
    .replace(/^# (.*)$/gim, '<h3 style="color: var(--text-main); margin: 0.8rem 0 0.3rem; font-size: 1.05rem;">$1</h3>')
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.*?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, '<code style="background: var(--bg-app); border: 1px solid var(--border-light); padding: 0.1rem 0.3rem; border-radius: 4px; color: var(--gcp-pastel-blue-text); font-size: 0.84em;">$1</code>')
    .replace(/^\s*[-*]\s+(.*)$/gim, '<li style="margin-left: 1.2rem; color: var(--text-main); margin-bottom: 0.2rem;">$1</li>')
    .replace(/\n\n+/g, "<br/><br/>")
    .replace(/\n/g, "<br/>");

  // 5. Re-insert escaped code blocks
  work = work.replace(/@@CODEBLOCK_(\d+)@@/g, (_, idx) => codeBlocks[Number(idx)] || "");
  return work;
}

// =========================================================================
// INLINE SQL DRY RUN + ZERO-PII PREVIEW WORKBENCH INSIDE PANE-CHAT
// =========================================================================
function toggleInlineSqlWorkbench() {
  const drawer = document.getElementById("inline-sql-workbench");
  if (!drawer) return;
  drawer.style.display = drawer.style.display === "none" ? "block" : "none";
}

function loadSampleGovernedSql(kind) {
  const ta = document.getElementById("inline-sql-input");
  const proj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";
  if (!ta) return;
  if (kind === "resumen") {
    ta.value = `SELECT cliente_id, region, segmento, ingreso_mensual_pen, total_transacciones, categoria_fidelidad\nFROM \`${proj}.lab02_gold_governed.resumen_financiero_clientes\`\nLIMIT 20`;
  } else {
    ta.value = `SELECT customer_id, city, state, predicted_credit_amount\nFROM \`${proj}.governed_data_curated.customer\`\nLIMIT 20`;
  }
}

async function runInlineSqlDryRun(executePreview = false) {
  const ta = document.getElementById("inline-sql-input");
  const resultBox = document.getElementById("inline-sql-result");
  const sql = (ta?.value || "").trim();
  const proj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";

  if (!sql) {
    showToast("Escribe una consulta SELECT para validar con BigQuery Dry Run.", "info");
    return;
  }

  if (resultBox) {
    resultBox.innerHTML = `<div style="color: var(--gcp-pastel-blue-text);">⏳ ${executePreview ? "Ejecutando Dry Run + Preview Gobernado (Zero-PII)" : "Ejecutando Dry Run"} en BigQuery (${escapeHtml(proj)})...</div>`;
  }

  try {
    const res = await fetch(`${API_BASE}/api/sql/dry_run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sql, project_id: proj, execute_preview: Boolean(executePreview), max_rows: 10 })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      const notesHtml = (data.governance_notes || []).map(n => `<li>${escapeHtml(n)}</li>`).join("");
      const schemaChips = (data.schema_fields || []).slice(0, 10).map(f =>
        `<span class="stat-metric-badge badge-blue" style="font-size:0.68rem;">${escapeHtml(f.name)}: ${escapeHtml(f.type)}</span>`
      ).join(" ");

      let previewHtml = "";
      if (data.preview_executed && Array.isArray(data.preview_columns) && data.preview_columns.length > 0) {
        const rows = data.preview_rows || [];
        previewHtml = rows.length > 0 ? `
          <div style="margin-top: 0.65rem; overflow-x: auto; background: #ffffff; border: 1px solid var(--gcp-pastel-blue-border); border-radius: 6px; padding: 0.45rem;">
            <div style="font-size: 0.72rem; font-weight: 700; color: var(--gcp-pastel-blue-text); margin-bottom: 0.3rem;">
              📊 Vista Previa Gobernada (${rows.length} filas • Enmascaramiento Zero-PII Automático):
            </div>
            <table class="markdown-table" style="margin: 0; font-size: 0.72rem;">
              <thead><tr>${data.preview_columns.map(c => `<th>${escapeHtml(c)}</th>`).join("")}</tr></thead>
              <tbody>
                ${rows.map(r => `<tr>${data.preview_columns.map(c => `<td>${escapeHtml(r[c] === null || r[c] === undefined ? "NULL" : String(r[c]))}</td>`).join("")}</tr>`).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div style="margin-top:0.45rem;font-size:0.74rem;color:var(--text-muted);">Consulta válida: retornó 0 filas.</div>`;
      }

      if (resultBox) {
        resultBox.innerHTML = `
          <div style="background: var(--gcp-pastel-green-bg); border: 1px solid var(--gcp-pastel-green-border); border-radius: 8px; padding: 0.65rem 0.8rem;">
            <div style="font-weight: 700; color: var(--gcp-pastel-green-text);">✅ ${escapeHtml(data.message)}</div>
            <div style="margin-top: 0.35rem; display: flex; gap: 0.6rem; flex-wrap: wrap; font-size: 0.74rem; color: var(--text-main);">
              <span>📦 <strong>Bytes:</strong> ${(data.bytes_processed || 0).toLocaleString()}</span>
              <span>💾 <strong>MB:</strong> ${data.mb_processed} MB</span>
              <span>💵 <strong>Costo Est.:</strong> $${data.estimated_cost_usd} USD</span>
            </div>
            ${schemaChips ? `<div style="margin-top:0.4rem;display:flex;gap:0.3rem;flex-wrap:wrap;">${schemaChips}</div>` : ""}
            <ul style="margin: 0.45rem 0 0 1.1rem; font-size: 0.74rem; color: var(--text-main);">${notesHtml}</ul>
            ${previewHtml}
          </div>
        `;
      }
      showToast(executePreview ? "Preview Gobernado (Zero-PII) completado." : "BigQuery Dry Run completado exitosamente.", "success");
    } else {
      if (resultBox) {
        resultBox.innerHTML = `
          <div style="background: var(--gcp-pastel-red-bg); border: 1px solid var(--gcp-pastel-red-border); border-radius: 8px; padding: 0.6rem 0.8rem; color: var(--gcp-pastel-red-text);">
            ❌ <strong>Validación rechazada:</strong> ${escapeHtml(data.detail || data.message || "Error SQL")}
          </div>
        `;
      }
    }
  } catch (err) {
    if (resultBox) {
      resultBox.innerHTML = `<div style="color: var(--gcp-pastel-red-text);">❌ Error de conexión al ejecutar Dry Run.</div>`;
    }
  }
}

window.toggleInlineSqlWorkbench = toggleInlineSqlWorkbench;
window.loadSampleGovernedSql = loadSampleGovernedSql;
window.runInlineSqlDryRun = runInlineSqlDryRun;
