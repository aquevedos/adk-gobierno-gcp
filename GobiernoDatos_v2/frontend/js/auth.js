/**
 * Authentication, Admin LDAP, Google OAuth 2.0 & In-App Profile Switcher Controller
 */

let currentUser = null;
let _gisRetryCount = 0;

async function initAuth() {
  setupLoginForm();

  // 1. Check active server session first (HttpOnly cookie) or local cache
  let restored = false;
  try {
    const res = await fetch(`${API_BASE}/api/auth/current_user`, { credentials: "same-origin" });
    if (res.ok) {
      const data = await res.json();
      if (data.authenticated && data.user) {
        currentUser = data.user;
        localStorage.setItem("governance_user", JSON.stringify(currentUser));
        applyAuthenticatedUser(currentUser);
        hideLoginModal();
        restored = true;
      }
    }
  } catch (err) {
    console.warn("Session check fallback:", err);
  }

  if (!restored) {
    const savedUser = localStorage.getItem("governance_user");
    if (savedUser) {
      try {
        currentUser = JSON.parse(savedUser);
        applyAuthenticatedUser(currentUser);
        hideLoginModal();
        restored = true;
      } catch (e) {
        localStorage.removeItem("governance_user");
      }
    }
  }

  if (!restored) {
    showLoginModal();
  }

  // Always setup Google OAuth button asynchronously (non-blocking)
  setupGoogleAuthButton();
}

async function setupGoogleAuthButton() {
  const btnContainer = document.getElementById("google-signin-btn-container");
  const fallbackMsg = document.getElementById("google-signin-fallback-msg");

  try {
    const cfg = AppState.gcpConfig || (await loadActiveGcpHeaderConfig()) || {};
    const clientId = cfg.google_client_id;

    if (!clientId) {
      if (fallbackMsg) {
        fallbackMsg.textContent = "Google OAuth listo para configurar con GOOGLE_CLIENT_ID en .env (usa Admin LDAP arriba).";
      }
      return;
    }

    if (typeof google === "undefined" || !google.accounts || !google.accounts.id) {
      if (_gisRetryCount < 10) {
        _gisRetryCount += 1;
        setTimeout(setupGoogleAuthButton, 400);
      } else if (fallbackMsg) {
        fallbackMsg.textContent = "Google Identity Services no respondió en este entorno. Usa tu Admin LDAP arriba.";
      }
      return;
    }

    if (fallbackMsg) fallbackMsg.style.display = "none";

    google.accounts.id.initialize({
      client_id: clientId,
      callback: handleGoogleOauthResponse,
      context: "signin",
      ux_mode: "popup"
    });

    if (btnContainer) {
      btnContainer.innerHTML = "";
      google.accounts.id.renderButton(btnContainer, {
        theme: "outline",
        size: "large",
        width: 340,
        text: "signin_with",
        shape: "pill"
      });
    }
  } catch (e) {
    console.warn("Error setting up Google OAuth:", e);
    if (fallbackMsg) {
      fallbackMsg.textContent = "Usa Admin LDAP corporativo arriba para acceso inmediato.";
    }
  }
}

function showLoginModal() {
  const overlay = document.getElementById("login-overlay");
  if (overlay) overlay.style.display = "flex";
}

function hideLoginModal() {
  const overlay = document.getElementById("login-overlay");
  if (overlay) overlay.style.display = "none";
}

// =========================================================================
// 1. ADMIN LDAP LOGIN (FAST, TECHWISE-READY, UNLOCKS PROFILE COMBOBOX)
// =========================================================================
async function handleAdminLdapLogin(event) {
  if (event) event.preventDefault();
  const ldapInput = document.getElementById("admin-ldap-input");
  const profileSelect = document.getElementById("admin-initial-profile");
  const submitBtn = document.getElementById("btn-admin-ldap-submit");

  const ldapOrEmail = (ldapInput?.value || "").trim();
  const profileId = profileSelect?.value || "arquitecto_ingeniero";

  if (!ldapOrEmail) {
    showToast("Ingresa tu LDAP o correo Admin de Google Cloud.", "error");
    return;
  }

  const origText = submitBtn ? submitBtn.innerHTML : "";
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = "<span>⏳ Conectando Admin LDAP...</span>";
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/ldap_login`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ldap_or_email: ldapOrEmail,
        profile_id: profileId
      })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      currentUser = data.user || data.data?.user;
      localStorage.setItem("governance_user", JSON.stringify(currentUser));
      AppState.initializedPanes = {};
      applyAuthenticatedUser(currentUser);
      hideLoginModal();
      showToast(data.message || `Sesión Admin iniciada (${currentUser.authenticated_email})`, "success");
    } else {
      showToast(data.detail || "No se pudo autenticar el LDAP de Admin.", "error");
    }
  } catch (err) {
    console.error("Error Admin LDAP login:", err);
    showToast("Error de conexión con el servidor de autenticación.", "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origText;
    }
  }
}

// =========================================================================
// 2. GOOGLE OAUTH 2.0 CALLBACK
// =========================================================================
async function handleGoogleOauthResponse(response) {
  if (!response || !response.credential) return;
  try {
    showToast("Verificando credencial Google OAuth 2.0...", "info");
    const profileSelect = document.getElementById("admin-initial-profile");
    const profileId = profileSelect ? profileSelect.value : "arquitecto_ingeniero";

    const res = await fetch(`${API_BASE}/api/auth/google_login`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        credential: response.credential,
        profile_id: profileId,
        selected_role: "Data Architect / Engineer / Custodian"
      })
    });

    const data = await res.json();
    if (res.ok && data.status === "success") {
      currentUser = data.user || data.data?.user;
      localStorage.setItem("governance_user", JSON.stringify(currentUser));
      AppState.initializedPanes = {};
      applyAuthenticatedUser(currentUser);
      hideLoginModal();
      showToast(data.message || "Autenticado con Google OAuth 2.0", "success");
    } else {
      showToast(data.detail || "No se pudo validar el token de Google OAuth.", "error");
    }
  } catch (err) {
    console.error("Error Google OAuth:", err);
    showToast("Error conectando al servicio de autenticación OAuth.", "error");
  }
}

// =========================================================================
// 3. DEMO ROLE LOGIN (FALLBACK / ALTERNATIVE)
// =========================================================================
function setupLoginForm() {
  const form = document.getElementById("login-form");
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const email = document.getElementById("login-email")?.value;
      const password = document.getElementById("login-password")?.value;
      await performLogin(email, password);
    };
  }
}

function quickSelectLoginRole(email, password) {
  const emailInput = document.getElementById("login-email");
  const passInput = document.getElementById("login-password");
  if (emailInput) emailInput.value = email;
  if (passInput) passInput.value = password;

  document.querySelectorAll(".role-option-btn").forEach(b => b.classList.remove("selected"));
  const activeBtn = document.querySelector(`.role-option-btn[data-email="${email}"]`);
  if (activeBtn) activeBtn.classList.add("selected");

  performLogin(email, password);
}

async function performLogin(email, password) {
  try {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: (email || "").trim(), password: (password || "").trim() })
    });

    const data = await res.json();
    if (res.ok && data.status === "success") {
      currentUser = data.user;
      localStorage.setItem("governance_user", JSON.stringify(currentUser));
      AppState.initializedPanes = {};
      applyAuthenticatedUser(currentUser);
      hideLoginModal();
      showToast(`Sesión iniciada como: ${currentUser.authenticated_name || currentUser.user_name || currentUser.name}`, "success");
    } else {
      showToast(data.detail || "Credenciales incorrectas.", "error");
    }
  } catch (err) {
    console.error("Login error:", err);
    showToast("Error de conexión con el servidor.", "error");
  }
}

// =========================================================================
// 4. IN-APP PROFILE SWITCHER COMBOBOX (SWITCHES PROFILE WITHOUT LOGOUT!)
// =========================================================================
async function switchWorkspaceProfileFromCombobox(profileId) {
  if (!profileId) return;
  const selectEl = document.getElementById("admin-profile-switcher");
  if (selectEl) selectEl.disabled = true;

  try {
    const res = await fetch(`${API_BASE}/api/profiles/switch`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile_id: profileId })
    });
    const data = await res.json();
    if (res.ok && data.status === "success") {
      const switched = data.data?.active_profile;
      if (switched) {
        // Preserve authenticated Admin LDAP / Google OAuth identity across switches
        currentUser = {
          ...switched,
          authenticated_email: switched.authenticated_email || currentUser?.authenticated_email || currentUser?.email,
          authenticated_name: switched.authenticated_name || currentUser?.authenticated_name || currentUser?.user_name,
          is_admin: Boolean(switched.is_admin || currentUser?.is_admin),
          can_switch_profiles: true
        };
        localStorage.setItem("governance_user", JSON.stringify(currentUser));
        AppState.initializedPanes = {};
        applyAuthenticatedUser(currentUser);
        showToast(`Perfil activo cambiado a: ${switched.name} (${switched.role})`, "success");
      }
    } else {
      showToast(data.detail || "No se pudo cambiar el perfil.", "error");
    }
  } catch (err) {
    console.error("Error cambiando perfil:", err);
    showToast("Error de red al cambiar de perfil.", "error");
  } finally {
    if (selectEl) selectEl.disabled = false;
  }
}

// =========================================================================
// 5. APPLY USER & DYNAMIC WORKSPACE TABS
// =========================================================================
function applyAuthenticatedUser(user) {
  if (!user) return;
  const activeProfileId = user.active_profile_id || user.id || "arquitecto_ingeniero";

  // 1. Header Identity
  const headerAvatar = document.getElementById("header-user-avatar");
  const headerName = document.getElementById("header-user-name");
  const headerRole = document.getElementById("header-user-role");
  const headerCard = document.getElementById("header-user-card");

  const displayName = user.authenticated_name || user.user_name || user.name || "Admin Gobierno";
  const displayEmail = user.authenticated_email || user.email || "";

  if (headerAvatar) headerAvatar.innerText = user.avatar || "🏗️";
  if (headerName) {
    headerName.innerText = displayName;
    headerName.title = displayEmail;
  }
  if (headerRole) {
    headerRole.innerText = user.is_admin ? `Admin • ${user.role || user.name}` : (user.role || user.name);
    headerRole.style.background = user.theme_pastel?.badge_bg || "var(--gcp-pastel-blue-bg)";
    headerRole.style.color = user.theme_pastel?.text || "var(--gcp-pastel-blue-text)";
  }
  if (headerCard) headerCard.style.display = "flex";

  // 2. Role Workspace Banner & Sidebar Identity
  const bannerAvatar = document.getElementById("role-banner-avatar");
  const bannerTitle = document.getElementById("role-banner-title");
  const bannerMission = document.getElementById("role-banner-mission");
  if (bannerAvatar) bannerAvatar.innerText = user.avatar || "🏗️";
  if (bannerTitle) {
    const emailTag = displayEmail ? ` (${displayEmail})` : "";
    bannerTitle.innerText = `${user.name} — ${displayName}${emailTag}`;
  }
  if (bannerMission) bannerMission.innerText = `🎯 ${user.mission || "Plataforma de Gobierno de Datos Google Cloud"}`;

  // Sync In-App Profile Switcher Combobox
  const switcherSelect = document.getElementById("admin-profile-switcher");
  if (switcherSelect) {
    switcherSelect.value = activeProfileId;
  }

  // Update Left Sidebar Header & Mobile Pill
  const sidebarAvatar = document.getElementById("sidebar-role-avatar");
  const sidebarTitle = document.getElementById("sidebar-role-title");
  const mobileRolePill = document.getElementById("mobile-role-pill");

  if (sidebarAvatar) sidebarAvatar.innerText = user.avatar || "🏗️";
  if (sidebarTitle) sidebarTitle.innerText = user.role || user.name;
  if (mobileRolePill) mobileRolePill.innerText = `${user.avatar || "🏗️"} ${user.role || user.name}`;

  // 3. Render Left Sidebar Tabs for Active Profile
  renderRoleSpecificTabs(activeProfileId);

  // 4. Update Chat Workspace Persona & Quick Prompts
  if (typeof updateChatForRole === "function") {
    updateChatForRole(user);
  }

  // 5. Sync real connector status badges (Disconnected until explicitly connected)
  if (typeof refreshGlobalConnectivityStatus === "function") {
    refreshGlobalConnectivityStatus();
  }
}

function renderRoleSpecificTabs(roleId) {
  const tabsContainer = document.getElementById("nav-tabs-bar");
  if (!tabsContainer) return;

  let tabDefinitions = [];

  if (roleId === "estratega_ejecutivo") {
    tabDefinitions = [
      { id: "tab-cdo-chat", name: "💬 Asistente Estratégico (CDO)", paneId: "pane-chat" },
      { id: "tab-cdo-roi", name: "💼 Tablero de Valor & ROI", paneId: "pane-cdo-roi" },
      { id: "tab-cdo-ks", name: "🧠 Knowledge Studio & OKF", paneId: "pane-knowledge-studio", badge: "L400" },
      { id: "tab-cdo-quality", name: "🩺 Calidad Dataplex & Negocio", paneId: "pane-quality" },
      { id: "tab-cdo-sdp", name: "🛡️ SDP: Sensibilidad & Riesgo PII", paneId: "pane-dlp" },
      { id: "tab-tagging", name: "🏷️ Metadatos & Tagging", paneId: "pane-tagging" },
      { id: "tab-looker", name: "📊 Looker & Capa Semántica", paneId: "pane-looker" },
      { id: "tab-policies", name: "📜 Compliance Scorecard (KC MCP)", paneId: "pane-policies" },
      { id: "tab-cdo-catalog", name: "⚡ Esquemas Técnicos & Queries", paneId: "pane-catalog" }
    ];
  } else if (roleId === "gestor_programa") {
    tabDefinitions = [
      { id: "tab-gov-chat", name: "💬 Asistente de Gobernanza Ágil", paneId: "pane-chat" },
      { id: "tab-gov-ks", name: "🧠 Knowledge Studio & OKF", paneId: "pane-knowledge-studio", badge: "L400" },
      { id: "tab-gov-quality", name: "🩺 Calidad Dataplex & Negocio", paneId: "pane-quality" },
      { id: "tab-gov-maturity", name: "📋 Diagnóstico de Madurez & Sprints", paneId: "pane-maturity" },
      { id: "tab-gov-sdp", name: "🛡️ SDP: Discovery & Content Policies", paneId: "pane-dlp" },
      { id: "tab-tagging", name: "🏷️ Metadatos & Tagging", paneId: "pane-tagging" },
      { id: "tab-gov-raci", name: "👥 Matriz RACI & Comités", paneId: "pane-raci" },
      { id: "tab-looker", name: "📊 Métricas Semánticas Looker", paneId: "pane-looker" },
      { id: "tab-policies", name: "📜 Policy as Code (KC MCP)", paneId: "pane-policies" },
      { id: "tab-gov-catalog", name: "⚡ Esquemas Técnicos & Queries", paneId: "pane-catalog" }
    ];
  } else if (roleId === "guardian_dato") {
    tabDefinitions = [
      { id: "tab-steward-chat", name: "💬 Asistente de Calidad & DLP", paneId: "pane-chat" },
      { id: "tab-steward-ks", name: "🧠 Knowledge Studio & OKF", paneId: "pane-knowledge-studio", badge: "L400" },
      { id: "tab-steward-quality", name: "🩺 Calidad Dataplex & Negocio", paneId: "pane-quality" },
      { id: "tab-steward-sdp", name: "🛡️ Sensitive Data Protection (SDP)", paneId: "pane-dlp" },
      { id: "tab-tagging", name: "🏷️ Metadatos & Tagging (KC)", paneId: "pane-tagging" },
      { id: "tab-policies", name: "📜 Policy as Code (KC MCP)", paneId: "pane-policies" },
      { id: "tab-steward-glossary", name: "📖 Glosario & Certificación RAG", paneId: "pane-stewards" },
      { id: "tab-steward-catalog", name: "⚡ Esquemas Técnicos & Queries", paneId: "pane-catalog" }
    ];
  } else if (roleId === "administrador_billing") {
    tabDefinitions = [
      { id: "tab-billing-agent", name: "🤖 Agente FinOps BigQuery", paneId: "pane-billing-agent", badge: "Activo" },
      { id: "tab-billing-quotas", name: "⚡ Cuotas y Límites GCP", paneId: "pane-quotas", badge: "Activo" }
    ];
  } else { // arquitecto_ingeniero
    tabDefinitions = [
      { id: "tab-arch-chat", name: "💬 Asistente Técnico & SQL", paneId: "pane-chat" },
      { id: "tab-arch-connectors", name: "🔌 Conectores & Discovery (GCP/SQL)", paneId: "pane-connectors" },
      { id: "tab-arch-ks", name: "🧠 Knowledge Studio & OKF", paneId: "pane-knowledge-studio", badge: "L400" },
      { id: "tab-arch-quality", name: "🩺 Calidad Dataplex & Negocio", paneId: "pane-quality" },
      { id: "tab-arch-sdp", name: "🛡️ SDP: Pipelines & BigQuery Risk", paneId: "pane-dlp" },
      { id: "tab-tagging", name: "🏷️ Metadatos & Tagging", paneId: "pane-tagging" },
      { id: "tab-arch-lineage", name: "🔗 Linaje End-to-End & Impacto", paneId: "pane-lineage" },
      { id: "tab-looker", name: "📊 Modelos LookML Semánticos", paneId: "pane-looker" },
      { id: "tab-arch-catalog", name: "⚡ Esquemas Técnicos & Queries", paneId: "pane-catalog" }
    ];
  }

  tabsContainer.innerHTML = `
    <div class="sidebar-nav-header">
      <span class="sidebar-nav-title">OPCIONES DE GOBIERNO</span>
      <span class="sidebar-nav-badge">${tabDefinitions.length} Módulos</span>
    </div>
    <div class="sidebar-nav-items">
      ${tabDefinitions.map((t, idx) => `
        <button type="button" class="tab-btn ${idx === 0 ? "active" : ""}" data-pane="${t.paneId}" onclick="switchWorkspaceTab('${t.paneId}', this)">
          <span class="tab-btn-content" style="display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 0.35rem;">
            <span>${t.name}</span>
            ${t.badge ? `<span style="font-size: 0.62rem; padding: 0.15rem 0.45rem; border-radius: 10px; font-weight: 700; white-space: nowrap; background: var(--gcp-pastel-green-bg); color: var(--gcp-pastel-green-text); border: 1px solid var(--gcp-pastel-green-border);">${t.badge}</span>` : ""}
          </span>
          <span class="tab-btn-chevron">›</span>
        </button>
      `).join("")}
    </div>
  `;

  if (tabDefinitions.length > 0) {
    const firstBtn = tabsContainer.querySelector(".tab-btn");
    switchWorkspaceTab(tabDefinitions[0].paneId, firstBtn);
  }
}

// =========================================================================
// 6. LAZY TAB INITIALIZER (INITIALIZES EVERY MODULE ONLY WHEN OPENED!)
// =========================================================================
function switchWorkspaceTab(paneId, btnEl) {
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
  if (btnEl) {
    btnEl.classList.add("active");
  } else {
    const matching = document.querySelector(`.tab-btn[data-pane="${paneId}"]`);
    if (matching) matching.classList.add("active");
  }

  document.querySelectorAll(".tab-content-pane").forEach(p => p.classList.remove("active"));
  const target = document.getElementById(paneId);
  if (target) {
    target.classList.add("active");
  }
  AppState.activeTab = paneId;

  const mobileLabel = document.getElementById("mobile-active-tab-name");
  const activeBtn = btnEl || document.querySelector(`.tab-btn[data-pane="${paneId}"]`);
  if (mobileLabel && activeBtn) {
    const textSpan = activeBtn.querySelector(".tab-btn-content");
    mobileLabel.textContent = textSpan ? textSpan.textContent.trim() : activeBtn.textContent.replace("›", "").trim();
  }

  closeMobileSidebar();

  // Lazy-initialize each workspace module cleanly
  try {
    if (paneId === "pane-chat") {
      if (!AppState.initializedPanes["domains-mini"] && typeof loadDomains === "function") {
        AppState.initializedPanes["domains-mini"] = true;
        loadDomains();
      }
    } else if (paneId === "pane-connectors") {
      if (typeof initConnectors === "function") initConnectors();
    } else if (paneId === "pane-knowledge-studio") {
      if (typeof initKnowledgeStudio === "function") initKnowledgeStudio();
    } else if (paneId === "pane-quality") {
      if (typeof initQuality === "function") initQuality();
    } else if (paneId === "pane-dlp") {
      if (typeof initSDP === "function") initSDP();
    } else if (paneId === "pane-tagging") {
      if (typeof initTagging === "function") initTagging();
    } else if (paneId === "pane-lineage") {
      if (!AppState.initializedPanes["pane-lineage"] && typeof initLineage === "function") {
        AppState.initializedPanes["pane-lineage"] = true;
        initLineage();
      } else if (typeof renderCurrentLineage === "function") {
        renderCurrentLineage();
      }
    } else if (paneId === "pane-looker") {
      if (typeof initLooker === "function") initLooker();
    } else if (paneId === "pane-catalog") {
      if (typeof initCatalog === "function") initCatalog();
    } else if (paneId === "pane-policies") {
      if (typeof initPolicies === "function") initPolicies();
    } else if (paneId === "pane-stewards" || paneId === "pane-cdo-roi") {
      if (typeof initStewards === "function") initStewards();
    } else if (paneId === "pane-maturity") {
      if (typeof initProfiles === "function") initProfiles();
    } else if (paneId === "pane-billing") {
      if (typeof initBilling === "function") initBilling();
    } else if (paneId === "pane-quotas") {
      if (typeof initQuotas === "function") initQuotas();
    } else if (paneId === "pane-billing-agent") {
      if (typeof initBillingAgent === "function") initBillingAgent();
    }
  } catch (err) {
    console.error(`Error inicializando módulo '${paneId}':`, err);
  }
}

function toggleMobileSidebar() {
  const sidebar = document.getElementById("workspace-sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  if (sidebar) sidebar.classList.toggle("mobile-open");
  if (backdrop) backdrop.classList.toggle("mobile-open");
}

function closeMobileSidebar() {
  const sidebar = document.getElementById("workspace-sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  if (sidebar) sidebar.classList.remove("mobile-open");
  if (backdrop) backdrop.classList.remove("mobile-open");
}

async function logoutUser() {
  try {
    await fetch(`${API_BASE}/api/auth/logout`, { method: "POST", credentials: "same-origin" });
  } catch (e) {
    console.warn("Logout request warning:", e);
  }
  localStorage.removeItem("governance_user");
  currentUser = null;
  AppState.initializedPanes = {};
  const headerCard = document.getElementById("header-user-card");
  if (headerCard) headerCard.style.display = "none";
  showLoginModal();
  showToast("Sesión cerrada correctamente.", "info");
}

function switchToBillingAgentTab() {
  const btn = document.querySelector('.tab-btn[data-pane="pane-billing-agent"]');
  switchWorkspaceTab("pane-billing-agent", btn);
}

window.handleAdminLdapLogin = handleAdminLdapLogin;
window.switchWorkspaceProfileFromCombobox = switchWorkspaceProfileFromCombobox;
window.quickSelectLoginRole = quickSelectLoginRole;
window.switchWorkspaceTab = switchWorkspaceTab;
window.toggleMobileSidebar = toggleMobileSidebar;
window.closeMobileSidebar = closeMobileSidebar;
window.logoutUser = logoutUser;
window.switchToBillingAgentTab = switchToBillingAgentTab;
