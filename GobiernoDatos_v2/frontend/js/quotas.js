/**
 * Módulo 9: Control de Cuotas y Límites de Consumo GCP (FinOps & Platform Governance)
 * - Integra datos reales de Cloud Quotas API v1 / Service Usage API v1beta1 + Cloud Monitoring v3 + Compute API v1.
 * - Paleta de colores oficiales de Google Cloud y tonos pasteles.
 * - 100% seguro frente a XSS: manipula el DOM exclusivamente con createElement / textContent / createElementNS (cero innerHTML).
 * - Cero diálogos nativos (alert/confirm/prompt).
 */

(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const ALLOWED_EXTERNAL_HOSTS = new Set([
    "console.cloud.google.com",
    "cloud.google.com",
    "support.google.com",
    "docs.cloud.google.com",
  ]);

  const STATUS_META = {
    CRITICAL: { label: "Crítica", cls: "q-badge-critical", barCls: "q-bar-critical", dotColor: "#EA4335" },
    WARNING: { label: "Alerta", cls: "q-badge-warning", barCls: "q-bar-warning", dotColor: "#FBBC04" },
    NORMAL: { label: "Normal", cls: "q-badge-normal", barCls: "q-bar-normal", dotColor: "#34A853" },
    NORMAL_ZERO: { label: "Sin consumo", cls: "q-badge-zero", barCls: "q-bar-zero", dotColor: "#4285F4" },
    NO_DATA: { label: "Sin telemetría", cls: "q-badge-nodata", barCls: "q-bar-nodata", dotColor: "#94a3b8" },
    UNLIMITED: { label: "Ilimitada", cls: "q-badge-unlimited", barCls: "q-bar-unlimited", dotColor: "#00897b" },
  };

  const REQUEST_STATUS_META = {
    SUBMITTED_TO_GCP: { label: "Enviada a GCP", cls: "q-badge-normal" },
    OVERRIDE_APPLIED_IN_GCP: { label: "Aplicada en GCP", cls: "q-badge-normal" },
    RECONCILING_IN_GCP: { label: "En revisión GCP", cls: "q-badge-zero" },
    GRANTED_IN_GCP: { label: "Concedida en GCP", cls: "q-badge-normal" },
    RECORDED_GOVERNANCE_TICKET: { label: "Ticket FinOps", cls: "q-badge-zero" },
    PENDING_API_ENABLEMENT: { label: "Pendiente API", cls: "q-badge-warning" },
    PENDING_IAM_OR_MANUAL: { label: "Requiere IAM / IaC", cls: "q-badge-warning" },
    PENDING_MANUAL_REVIEW: { label: "Revisión manual", cls: "q-badge-warning" },
  };

  const state = {
    snapshot: null,
    allQuotas: [],
    services: [],
    projectsInfo: [],
    requests: [],
    requestsLiveEnabled: false,
    projectId: "",
    window: "7d",
    serviceFilter: "all",
    statusFilter: "all", // all | with_usage | active_nonzero | CRITICAL | WARNING | NORMAL | NO_DATA
    typeFilter: "all",   // all | adjustable | fixed | RATE | ALLOCATION | CONCURRENT | unlimited
    searchQuery: "",
    sortBy: "priority",  // priority | usage_desc | limit_desc | name_asc | service_asc
    viewMode: "cards",   // cards | table
    activeSubTab: "monitor", // monitor | requests
    page: 1,
    pageSize: 24,
    loading: false,
    loadingRequests: false,
    requestSeq: 0,
    searchTimer: null,
    activeDetailQuota: null,
    activeDetailIacTab: "terraform",
    activeRequestQuota: null,
    modalMode: "increase", // increase | decrease
    lastSubmissionRecord: null,
    boundGlobalListeners: false,
  };

  // ---------------------------------------------------------------------------
  // Pure DOM & SVG Helpers (Zero innerHTML)
  // ---------------------------------------------------------------------------
  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props) {
      Object.entries(props).forEach(([key, value]) => {
        if (value === undefined || value === null || value === false) return;
        if (key === "className") {
          node.className = value;
        } else if (key === "text") {
          node.textContent = String(value);
        } else if (key === "style" && typeof value === "object") {
          Object.assign(node.style, value);
        } else if (key.startsWith("on") && typeof value === "function") {
          node.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (key === "dataset" && typeof value === "object") {
          Object.entries(value).forEach(([dk, dv]) => {
            node.dataset[dk] = String(dv);
          });
        } else if (key === "disabled" || key === "checked" || key === "selected" || key === "required") {
          node[key] = Boolean(value);
        } else {
          node.setAttribute(key, String(value));
        }
      });
    }
    if (children !== undefined && children !== null) {
      const list = Array.isArray(children) ? children : [children];
      list.forEach((child) => {
        if (child === undefined || child === null || child === false) return;
        if (typeof child === "string" || typeof child === "number") {
          node.appendChild(document.createTextNode(String(child)));
        } else {
          node.appendChild(child);
        }
      });
    }
    return node;
  }

  function svgIcon(name, size) {
    const px = size || 15;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", String(px));
    svg.setAttribute("height", String(px));
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const addPath = (d) => {
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", d);
      svg.appendChild(p);
    };
    const addRect = (x, y, w, h, rx) => {
      const r = document.createElementNS(SVG_NS, "rect");
      r.setAttribute("x", String(x));
      r.setAttribute("y", String(y));
      r.setAttribute("width", String(w));
      r.setAttribute("height", String(h));
      if (rx) r.setAttribute("rx", String(rx));
      svg.appendChild(r);
    };

    if (name === "copy") {
      addRect(9, 9, 13, 13, 2);
      addPath("M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1");
    } else if (name === "external") {
      addPath("M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6");
      addPath("M15 3h6v6");
      addPath("M10 14L21 3");
    } else if (name === "refresh") {
      addPath("M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8");
      addPath("M3 3v5h5");
      addPath("M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16");
      addPath("M16 16h5v5");
    } else if (name === "grid") {
      addRect(3, 3, 7, 7, 1.5);
      addRect(14, 3, 7, 7, 1.5);
      addRect(3, 14, 7, 7, 1.5);
      addRect(14, 14, 7, 7, 1.5);
    } else if (name === "table") {
      addRect(3, 4, 18, 16, 2);
      addPath("M3 10h18");
      addPath("M3 15h18");
      addPath("M9 10v10");
    } else if (name === "info") {
      const c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("cx", "12");
      c.setAttribute("cy", "12");
      c.setAttribute("r", "10");
      svg.appendChild(c);
      addPath("M12 16v-4");
      addPath("M12 8h.01");
    } else if (name === "arrow-up") {
      addPath("M12 19V5");
      addPath("M5 12l7-7 7 7");
    } else if (name === "lock") {
      addRect(3, 11, 18, 11, 2);
      addPath("M7 11V7a5 5 0 0 1 10 0v4");
    } else if (name === "download") {
      addPath("M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4");
      addPath("M7 10l5 5 5-5");
      addPath("M12 15V3");
    } else if (name === "alert") {
      addPath("M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z");
      addPath("M12 9v4");
      addPath("M12 17h.01");
    } else if (name === "check") {
      addPath("M20 6L9 17l-5-5");
    } else if (name === "code") {
      addPath("M16 18l6-6-6-6");
      addPath("M8 6l-6 6 6 6");
    }
    return svg;
  }

  function isSafeGoogleUrl(url) {
    if (!url || typeof url !== "string") return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === "https:" && ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname);
    } catch (_) {
      return false;
    }
  }

  function safeConsoleUrl(url, projectId) {
    if (isSafeGoogleUrl(url)) return url;
    const proj = encodeURIComponent(projectId || state.projectId || "");
    return `https://console.cloud.google.com/iam-admin/quotas${proj ? "?project=" + proj : ""}`;
  }

  function notify(msg, type) {
    if (typeof window.showToast === "function") {
      window.showToast(msg, type || "info");
    }
  }

  function copyText(text, successMsg) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(text)).then(
        () => notify(successMsg || "Copiado al portapapeles", "success"),
        () => fallbackCopy(String(text), successMsg)
      );
    } else {
      fallbackCopy(String(text), successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      notify(successMsg || "Copiado al portapapeles", "success");
    } catch (_) {
      notify("No se pudo copiar al portapapeles", "error");
    }
    document.body.removeChild(ta);
  }

  // Mask email PII in table display per secure frontend guidelines
  function maskEmail(email) {
    const clean = String(email || "").trim();
    const parts = clean.split("@");
    if (parts.length !== 2 || !parts[0] || !parts[1]) return "—";
    const local = parts[0];
    const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
    return `${visible}***@${parts[1]}`;
  }

  function formatPct(pct, usage) {
    if (pct === null || pct === undefined || Number.isNaN(Number(pct))) return "—";
    const n = Number(pct);
    if (usage !== null && usage !== undefined && Number(usage) > 0 && n > 0 && n < 0.1) {
      return "<0.1%";
    }
    if (n >= 10) return `${n.toFixed(1).replace(/\.0$/, "")}%`;
    return `${n.toFixed(2).replace(/0$/, "").replace(/\.$/, "")}%`;
  }

  function formatIsoShort(isoStr) {
    if (!isoStr) return "";
    try {
      const dt = new Date(isoStr);
      if (Number.isNaN(dt.getTime())) return isoStr;
      return dt.toLocaleString("es-EC", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (_) {
      return isoStr;
    }
  }

  function getQuotaStatusMeta(q) {
    if (q.is_unlimited || q.status === "UNLIMITED") return STATUS_META.UNLIMITED;
    if (q.status === "CRITICAL" || (q.exceeded_count || 0) > 0) return STATUS_META.CRITICAL;
    if (q.status === "WARNING") return STATUS_META.WARNING;
    if (q.status === "NORMAL") {
      if (q.current_usage !== null && q.current_usage !== undefined && Number(q.current_usage) === 0) {
        return STATUS_META.NORMAL_ZERO;
      }
      return STATUS_META.NORMAL;
    }
    return STATUS_META.NO_DATA;
  }

  function formatNumericRaw(val) {
    if (val === null || val === undefined) return "—";
    const n = Number(val);
    if (!Number.isFinite(n)) return String(val);
    return n.toLocaleString("en-US", { maximumFractionDigits: 3 });
  }

  function previewHumanValue(rawVal, quota) {
    const n = Number(rawVal);
    if (!Number.isFinite(n) || n <= 0 || !quota) return "";
    const mu = String(quota.raw_metric_unit || "").split("/")[0].replace(/\{[^}]*\}/g, "").trim();
    const suffix = quota.refresh_label || "";
    const siScales = { By: 1, B: 1, kBy: 1e3, KBy: 1e3, MBy: 1e6, MByte: 1e6, GBy: 1e9, GByte: 1e9, TBy: 1e12 };
    const iecScales = { KiBy: 1024, MiBy: 1024 ** 2, GiBy: 1024 ** 3, TiBy: 1024 ** 4 };

    if (mu in siScales || ((mu === "" || mu === "1") && String(quota.metric || "").toLowerCase().includes("bytes"))) {
      const total = n * (siScales[mu] || 1);
      const units = [
        ["PB", 1e15],
        ["TB", 1e12],
        ["GB", 1e9],
        ["MB", 1e6],
        ["KB", 1e3],
        ["B", 1],
      ];
      for (const [sym, factor] of units) {
        if (total >= factor) {
          const s = (total / factor).toLocaleString("en-US", { maximumFractionDigits: 2 });
          return `≈ ${s} ${sym}${suffix}`;
        }
      }
    }
    if (mu in iecScales) {
      const total = n * iecScales[mu];
      const units = [
        ["TiB", 1024 ** 4],
        ["GiB", 1024 ** 3],
        ["MiB", 1024 ** 2],
        ["KiB", 1024],
        ["B", 1],
      ];
      for (const [sym, factor] of units) {
        if (total >= factor) {
          const s = (total / factor).toLocaleString("en-US", { maximumFractionDigits: 2 });
          return `≈ ${s} ${sym}${suffix}`;
        }
      }
    }
    return `= ${n.toLocaleString("en-US")} ${quota.unit || ""}`.trim();
  }

  function sanitizeCsvCell(value) {
    const str = value === null || value === undefined ? "" : String(value);
    const trimmed = str.trimStart();
    const needsPrefix = /^[=+\-@\t\r]/.test(trimmed);
    const safe = needsPrefix ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  // ---------------------------------------------------------------------------
  // Lifecycle & Data Fetching
  // ---------------------------------------------------------------------------
  function bindGlobalListeners() {
    if (state.boundGlobalListeners) return;
    state.boundGlobalListeners = true;

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeQuotaDetailModal();
        closeQuotaModal();
      }
    });

    const detailModal = document.getElementById("quota-detail-modal");
    if (detailModal) {
      detailModal.addEventListener("click", (e) => {
        if (e.target === detailModal) closeQuotaDetailModal();
      });
    }

    const incModal = document.getElementById("quota-increase-modal");
    if (incModal) {
      incModal.addEventListener("click", (e) => {
        if (e.target === incModal) closeQuotaModal();
      });
    }

    const searchInput = document.getElementById("quotas-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        clearTimeout(state.searchTimer);
        state.searchTimer = setTimeout(() => {
          state.searchQuery = searchInput.value || "";
          state.page = 1;
          updateSearchClearButton();
          renderQuotasContent();
        }, 160);
      });
    }

    const clearBtn = document.getElementById("quotas-search-clear");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        const inp = document.getElementById("quotas-search-input");
        if (inp) inp.value = "";
        state.searchQuery = "";
        state.page = 1;
        updateSearchClearButton();
        renderQuotasContent();
      });
    }

    const typeSel = document.getElementById("quotas-type-filter");
    if (typeSel) {
      typeSel.addEventListener("change", () => {
        state.typeFilter = typeSel.value || "all";
        state.page = 1;
        renderQuotasContent();
      });
    }

    const sortSel = document.getElementById("quotas-sort-select");
    if (sortSel) {
      sortSel.addEventListener("change", () => {
        state.sortBy = sortSel.value || "priority";
        state.page = 1;
        renderQuotasContent();
      });
    }

    const winSel = document.getElementById("quotas-window-select");
    if (winSel) {
      winSel.addEventListener("change", () => {
        state.window = winSel.value || "7d";
        state.page = 1;
        loadBillingQuotas({ refresh: false });
      });
    }

    const projSel = document.getElementById("quotas-project-select");
    if (projSel) {
      projSel.addEventListener("change", () => {
        state.projectId = projSel.value || "";
        state.serviceFilter = "all";
        state.statusFilter = "all";
        state.page = 1;
        loadBillingQuotas({ refresh: false });
        loadQuotaRequests();
      });
    }

    const newLimitInput = document.getElementById("quota-modal-new-limit");
    if (newLimitInput) {
      newLimitInput.addEventListener("input", updateModalLimitPreview);
    }

    const regionSel = document.getElementById("quota-modal-region");
    if (regionSel) {
      regionSel.addEventListener("change", onModalRegionChange);
    }
  }

  async function initQuotas(forceRefresh) {
    bindGlobalListeners();
    await Promise.all([
      loadBillingQuotas({ refresh: Boolean(forceRefresh) }),
      loadQuotaRequests(),
    ]);
  }

  async function refreshQuotasLive() {
    await initQuotas(true);
    if (state.snapshot && state.snapshot.meta && state.snapshot.meta.source !== "unavailable") {
      notify("Cuotas y telemetría actualizadas desde Google Cloud", "success");
    }
  }

  async function loadBillingQuotas(opts) {
    const options = opts || {};
    const seq = ++state.requestSeq;
    state.loading = true;
    setRefreshButtonLoading(true);
    renderLoadingSkeleton();

    try {
      const base = typeof API_BASE !== "undefined" ? API_BASE : "";
      const params = new URLSearchParams();
      params.set("window", state.window || "7d");
      if (state.projectId) params.set("project_id", state.projectId);
      if (options.refresh) params.set("refresh", "true");

      const res = await fetch(`${base}/api/billing/quotas?${params.toString()}`, {
        cache: "no-store",
      });
      if (seq !== state.requestSeq) return;

      if (!res.ok) {
        let errDetail = "No se pudieron consultar las cuotas de Google Cloud.";
        try {
          const errJson = await res.json();
          if (errJson && errJson.detail) errDetail = String(errJson.detail);
        } catch (_) {}
        renderErrorBanner(errDetail);
        state.allQuotas = [];
        state.services = [];
        renderQuotasAll();
        return;
      }

      const payload = await res.json();
      if (seq !== state.requestSeq) return;

      state.snapshot = payload;
      state.allQuotas = Array.isArray(payload.data) ? payload.data : [];
      state.services = Array.isArray(payload.services) ? payload.services : [];
      state.projectsInfo = Array.isArray(payload.available_projects_info) ? payload.available_projects_info : [];
      state.projectId = payload.project_id || state.projectId;

      populateProjectSelector(payload.available_projects || [], state.projectsInfo, state.projectId);
      renderHeaderMeta(payload);
      renderWarningsBanner(payload.meta || {});
      renderQuotasAll();
    } catch (_) {
      if (seq !== state.requestSeq) return;
      renderErrorBanner("Error de conexión con el backend de cuotas. Verifica que el servidor esté activo.");
      state.allQuotas = [];
      state.services = [];
      renderQuotasAll();
    } finally {
      if (seq === state.requestSeq) {
        state.loading = false;
        setRefreshButtonLoading(false);
      }
    }
  }

  async function loadQuotaRequests() {
    state.loadingRequests = true;
    try {
      const base = typeof API_BASE !== "undefined" ? API_BASE : "";
      const params = new URLSearchParams();
      if (state.projectId) params.set("project_id", state.projectId);
      const res = await fetch(`${base}/api/billing/quotas/requests?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      state.requests = Array.isArray(json.data) ? json.data : [];
      state.requestsLiveEnabled = Boolean(json.live_preferences_enabled);
      updateSubTabBadges();
      if (state.activeSubTab === "requests") {
        renderRequestsTable();
      }
    } catch (_) {
      // Non-blocking audit history fetch
    } finally {
      state.loadingRequests = false;
    }
  }

  function setRefreshButtonLoading(isLoading) {
    const btn = document.getElementById("quotas-refresh-btn");
    if (!btn) return;
    btn.disabled = isLoading;
    btn.classList.toggle("is-loading", isLoading);
    const lbl = document.getElementById("quotas-refresh-label");
    if (lbl) lbl.textContent = isLoading ? "Consultando..." : "Refrescar cuotas";
  }

  function updateSearchClearButton() {
    const btn = document.getElementById("quotas-search-clear");
    if (!btn) return;
    btn.style.display = state.searchQuery.trim() ? "inline-flex" : "none";
  }

  function populateProjectSelector(projects, projectsInfo, activeProject) {
    const sel = document.getElementById("quotas-project-select");
    const countLbl = document.getElementById("quotas-project-count-label");
    if (!sel) return;
    sel.replaceChildren();

    const infoList = Array.isArray(projectsInfo) && projectsInfo.length
      ? projectsInfo
      : (projects || []).map((pid) => ({ project_id: pid, name: pid, group: "governed", is_host: pid === activeProject }));

    if (!infoList.length && activeProject) {
      infoList.push({ project_id: activeProject, name: activeProject, group: "governed", is_host: true });
    }

    if (countLbl) {
      countLbl.textContent = infoList.length > 1 ? `${infoList.length} activos` : "";
    }

    const governed = infoList.filter((p) => p.group === "governed");
    const discovered = infoList.filter((p) => p.group !== "governed");

    const buildOpt = (p) => {
      const label = p.is_host
        ? `${p.project_id} (Host)`
        : p.name && p.name.toLowerCase() !== p.project_id.toLowerCase()
        ? `${p.project_id} · ${p.name}`
        : p.project_id;
      return el("option", { value: p.project_id, text: label, selected: p.project_id === activeProject });
    };

    if (governed.length && discovered.length) {
      sel.appendChild(el("optgroup", { label: `Principales / Gobierno (${governed.length})` }, governed.map(buildOpt)));
      sel.appendChild(el("optgroup", { label: `Otros proyectos GCP activos (${discovered.length})` }, discovered.map(buildOpt)));
    } else {
      infoList.forEach((p) => sel.appendChild(buildOpt(p)));
    }

    if (activeProject) sel.value = activeProject;
  }

  // ---------------------------------------------------------------------------
  // Filtering & Sorting (Client-side instant UX over full live snapshot)
  // ---------------------------------------------------------------------------
  function getServiceScopedQuotas() {
    if (!state.serviceFilter || state.serviceFilter === "all") {
      return state.allQuotas;
    }
    return state.allQuotas.filter((q) => q.service_key === state.serviceFilter);
  }

  function getFilteredQuotas() {
    let list = getServiceScopedQuotas();

    if (state.statusFilter === "with_usage") {
      list = list.filter((q) => q.current_usage !== null && q.current_usage !== undefined);
    } else if (state.statusFilter === "active_nonzero") {
      list = list.filter((q) => q.current_usage !== null && q.current_usage !== undefined && Number(q.current_usage) > 0);
    } else if (state.statusFilter === "CRITICAL") {
      list = list.filter((q) => q.status === "CRITICAL" || (q.exceeded_count || 0) > 0);
    } else if (state.statusFilter === "WARNING") {
      list = list.filter((q) => q.status === "WARNING");
    } else if (state.statusFilter === "NORMAL") {
      list = list.filter((q) => q.status === "NORMAL");
    } else if (state.statusFilter === "NO_DATA") {
      list = list.filter((q) => q.status === "NO_DATA");
    }

    if (state.typeFilter === "adjustable") {
      list = list.filter((q) => !q.is_fixed && !q.is_unlimited);
    } else if (state.typeFilter === "fixed") {
      list = list.filter((q) => Boolean(q.is_fixed));
    } else if (state.typeFilter === "unlimited") {
      list = list.filter((q) => Boolean(q.is_unlimited));
    } else if (["RATE", "ALLOCATION", "CONCURRENT"].includes(state.typeFilter)) {
      list = list.filter((q) => q.quota_type === state.typeFilter);
    }

    const qStr = state.searchQuery.trim().toLowerCase();
    if (qStr) {
      list = list.filter((q) => {
        const hay = `${q.name || ""} ${q.quota_id || ""} ${q.metric || ""} ${q.service || ""} ${q.region || ""} ${q.scope || ""}`.toLowerCase();
        return hay.includes(qStr);
      });
    }

    const sorted = list.slice();
    if (state.sortBy === "usage_desc") {
      sorted.sort((a, b) => {
        const pa = a.usage_pct === null || a.usage_pct === undefined ? -1 : Number(a.usage_pct);
        const pb = b.usage_pct === null || b.usage_pct === undefined ? -1 : Number(b.usage_pct);
        if (pb !== pa) return pb - pa;
        const ua = a.current_usage === null || a.current_usage === undefined ? -1 : Number(a.current_usage);
        const ub = b.current_usage === null || b.current_usage === undefined ? -1 : Number(b.current_usage);
        return ub - ua;
      });
    } else if (state.sortBy === "limit_desc") {
      sorted.sort((a, b) => {
        const la = a.is_unlimited ? Number.MAX_SAFE_INTEGER : Number(a.limit || 0);
        const lb = b.is_unlimited ? Number.MAX_SAFE_INTEGER : Number(b.limit || 0);
        return lb - la;
      });
    } else if (state.sortBy === "name_asc") {
      sorted.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "es"));
    } else if (state.sortBy === "service_asc") {
      sorted.sort((a, b) => {
        const sc = String(a.service || "").localeCompare(String(b.service || ""), "es");
        return sc !== 0 ? sc : String(a.name || "").localeCompare(String(b.name || ""), "es");
      });
    }
    // "priority" already comes pre-sorted from backend (_quota_sort_key)
    return sorted;
  }

  function computeLocalSummary(quotas) {
    let withUsage = 0;
    let activeNonZero = 0;
    let noData = 0;
    let warning = 0;
    let critical = 0;
    let exceeded = 0;
    let unlimited = 0;
    let fixed = 0;
    quotas.forEach((q) => {
      if (q.current_usage !== null && q.current_usage !== undefined) {
        withUsage += 1;
        if (Number(q.current_usage) > 0) activeNonZero += 1;
      }
      if (q.status === "NO_DATA") noData += 1;
      if (q.status === "WARNING") warning += 1;
      if (q.status === "CRITICAL" || (q.exceeded_count || 0) > 0) critical += 1;
      if ((q.exceeded_count || 0) > 0) exceeded += 1;
      if (q.is_unlimited) unlimited += 1;
      if (q.is_fixed) fixed += 1;
    });
    return {
      total: quotas.length,
      withUsage,
      activeNonZero,
      noData,
      warning,
      critical,
      exceeded,
      unlimited,
      fixed,
    };
  }

  // ---------------------------------------------------------------------------
  // Header, Banners, KPI Strip & Service Chips
  // ---------------------------------------------------------------------------
  function renderHeaderMeta(payload) {
    const sourceBadge = document.getElementById("quotas-source-badge");
    const updatedEl = document.getElementById("quotas-updated-label");
    const consoleLink = document.getElementById("quotas-console-link");
    const meta = payload.meta || {};

    if (sourceBadge) {
      sourceBadge.replaceChildren();
      const dot = el("span", { className: "q-dot" });
      sourceBadge.appendChild(dot);
      sourceBadge.appendChild(
        document.createTextNode(meta.source_label || "Google Cloud APIs")
      );
      sourceBadge.className =
        "quotas-source-pill " +
        (meta.source === "cloudquotas_v1"
          ? "is-primary"
          : meta.source === "unavailable"
          ? "is-error"
          : "is-fallback");
    }

    if (updatedEl) {
      const ts = formatIsoShort(meta.fetched_at);
      const cacheTag = meta.cached ? " · caché 5m" : " · en vivo";
      updatedEl.textContent = ts ? `Actualizado: ${ts}${cacheTag}` : "";
    }

    if (consoleLink) {
      consoleLink.setAttribute("href", safeConsoleUrl(meta.console_url, payload.project_id));
      consoleLink.setAttribute("target", "_blank");
      consoleLink.setAttribute("rel", "noopener noreferrer");
    }
  }

  function renderWarningsBanner(meta) {
    const container = document.getElementById("quotas-warnings-container");
    if (!container) return;
    container.replaceChildren();
    const warnings = Array.isArray(meta.warnings) ? meta.warnings.filter(Boolean) : [];
    if (!warnings.length) {
      container.style.display = "none";
      return;
    }
    container.style.display = "flex";
    const isErr = meta.source === "unavailable";

    warnings.forEach((msg) => {
      const isCqNotice = msg.includes("cloudquotas.googleapis.com");
      const card = el("div", {
        className: `quotas-notice-banner ${isErr ? "is-error" : "is-info"}`,
      });
      const iconWrap = el("span", { className: "quotas-notice-icon" }, svgIcon(isErr ? "alert" : "info", 16));
      const textEl = el("div", { className: "quotas-notice-text", text: msg });
      card.appendChild(iconWrap);
      card.appendChild(textEl);

      if (isCqNotice && state.projectId) {
        const enableCmd = `gcloud services enable cloudquotas.googleapis.com monitoring.googleapis.com --project=${state.projectId}`;
        const enableBtn = el(
          "button",
          {
            type: "button",
            className: "quotas-notice-action is-primary",
            title: `Habilitar cloudquotas.googleapis.com en ${state.projectId}`,
            onClick: async () => {
              enableBtn.disabled = true;
              enableBtn.textContent = "Habilitando...";
              await enableCloudQuotasApiForProject(state.projectId, enableBtn);
            },
          },
          [el("span", { text: "Habilitar Cloud Quotas API" })]
        );
        const copyBtn = el(
          "button",
          {
            type: "button",
            className: "quotas-notice-action",
            title: enableCmd,
            onClick: () => copyText(enableCmd, "Comando gcloud copiado al portapapeles"),
          },
          [svgIcon("copy", 13), el("span", { text: "Copiar comando" })]
        );
        card.appendChild(el("div", { className: "quotas-notice-actions" }, [enableBtn, copyBtn]));
      }
      container.appendChild(card);
    });
  }

  async function enableCloudQuotasApiForProject(projectId, btnEl) {
    try {
      const base = typeof API_BASE !== "undefined" ? API_BASE : "";
      notify(`Habilitando cloudquotas.googleapis.com en ${projectId}...`, "info");
      const res = await fetch(`${base}/api/billing/quotas/enable_api`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_id: projectId, api_name: "cloudquotas.googleapis.com" }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== "success") {
        notify(data.detail || data.message || "No se pudo habilitar Cloud Quotas API.", "error");
        if (btnEl) {
          btnEl.disabled = false;
          btnEl.textContent = "Habilitar Cloud Quotas API";
        }
        return;
      }
      notify(data.message || "Cloud Quotas API habilitada. Recargando cuotas...", "success");
      await initQuotas(true);
    } catch (_) {
      notify("Error de conexión al intentar habilitar Cloud Quotas API.", "error");
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = "Habilitar Cloud Quotas API";
      }
    }
  }

  function renderErrorBanner(msg) {
    renderWarningsBanner({ source: "unavailable", warnings: [msg] });
  }

  function renderQuotasAll() {
    renderKpiStrip();
    renderServiceChips();
    updateSubTabBadges();
    if (state.activeSubTab === "monitor") {
      renderQuotasContent();
    } else {
      renderRequestsTable();
    }
  }

  function renderKpiStrip() {
    const container = document.getElementById("quotas-kpi-strip");
    if (!container) return;
    container.replaceChildren();

    const scoped = getServiceScopedQuotas();
    const stats = computeLocalSummary(scoped);

    const kpis = [
      {
        id: "all",
        label: "Cuotas reales",
        value: stats.total,
        sub: stats.fixed > 0 ? `${stats.fixed} fijas · ${stats.total - stats.fixed} ajustables` : `${stats.unlimited} ilimitadas`,
        tone: "blue",
      },
      {
        id: "with_usage",
        label: "Con telemetría",
        value: stats.withUsage,
        sub: stats.activeNonZero > 0 ? `${stats.activeNonZero} con uso activo > 0` : "Monitoring / Compute API",
        tone: "green",
      },
      {
        id: "WARNING",
        label: "En alerta (70–84%)",
        value: stats.warning,
        sub: stats.warning > 0 ? "Revisar capacidad pronto" : "Sin advertencias activas",
        tone: "yellow",
      },
      {
        id: "CRITICAL",
        label: "Críticas (≥85%)",
        value: stats.critical,
        sub: stats.exceeded > 0 ? `${stats.exceeded} con rechazos 429` : "Sin saturación crítica",
        tone: "red",
      },
      {
        id: "NO_DATA",
        label: "Sin telemetría",
        value: stats.noData,
        sub: "No publicadas en Monitoring",
        tone: "slate",
      },
    ];

    kpis.forEach((k) => {
      const isActive = state.statusFilter === k.id;
      const card = el(
        "button",
        {
          type: "button",
          className: `quotas-kpi-card tone-${k.tone}${isActive ? " is-active" : ""}`,
          "aria-pressed": String(isActive),
          onClick: () => {
            state.statusFilter = isActive && k.id !== "all" ? "all" : k.id;
            state.page = 1;
            renderKpiStrip();
            renderQuotasContent();
          },
        },
        [
          el("div", { className: "quotas-kpi-top" }, [
            el("span", { className: "quotas-kpi-dot" }),
            el("span", { className: "quotas-kpi-label", text: k.label }),
          ]),
          el("div", { className: "quotas-kpi-value", text: stats.total === 0 && state.loading ? "—" : k.value.toLocaleString("en-US") }),
          el("div", { className: "quotas-kpi-sub", text: k.sub }),
        ]
      );
      container.appendChild(card);
    });
  }

  function renderServiceChips() {
    const bar = document.getElementById("quotas-service-chips");
    if (!bar) return;
    bar.replaceChildren();

    const totalCount = state.allQuotas.length;
    const allChip = el(
      "button",
      {
        type: "button",
        className: `quotas-svc-chip${state.serviceFilter === "all" ? " active" : ""}`,
        onClick: () => {
          state.serviceFilter = "all";
          state.page = 1;
          renderQuotasAll();
        },
      },
      [
        el("span", { text: "Todos los servicios" }),
        el("span", { className: "quotas-svc-count", text: String(totalCount) }),
      ]
    );
    bar.appendChild(allChip);

    state.services.forEach((svc) => {
      const isActive = state.serviceFilter === svc.key;
      const hasTelemetry = (svc.active_nonzero || 0) > 0;
      const chip = el(
        "button",
        {
          type: "button",
          className: `quotas-svc-chip accent-${svc.accent || "blue"}${isActive ? " active" : ""}`,
          title: svc.error
            ? `${svc.label}: ${svc.error}`
            : `${svc.label} (${svc.api_service}) · ${svc.count} cuotas, ${svc.with_usage} con telemetría`,
          onClick: () => {
            state.serviceFilter = svc.key;
            state.page = 1;
            renderQuotasAll();
          },
        },
        [
          el("span", { className: `quotas-svc-dot accent-${svc.accent || "blue"}` }),
          el("span", { text: svc.label }),
          el("span", { className: "quotas-svc-count", text: String(svc.count || 0) }),
          hasTelemetry
            ? el("span", {
                className: "quotas-svc-live-pip",
                title: `${svc.active_nonzero} cuotas con consumo activo > 0`,
              })
            : null,
        ]
      );
      bar.appendChild(chip);
    });
  }

  function updateSubTabBadges() {
    const monCount = document.getElementById("quotas-subtab-monitor-count");
    const reqCount = document.getElementById("quotas-subtab-requests-count");
    if (monCount) monCount.textContent = String(state.allQuotas.length);
    if (reqCount) reqCount.textContent = String(state.requests.length);
  }

  function setQuotasSubTab(tabName) {
    state.activeSubTab = tabName === "requests" ? "requests" : "monitor";
    const monBtn = document.getElementById("quotas-subtab-monitor");
    const reqBtn = document.getElementById("quotas-subtab-requests");
    const monWrap = document.getElementById("quotas-monitor-section");
    const reqWrap = document.getElementById("quotas-requests-section");

    if (monBtn) monBtn.classList.toggle("active", state.activeSubTab === "monitor");
    if (reqBtn) reqBtn.classList.toggle("active", state.activeSubTab === "requests");
    if (monWrap) monWrap.style.display = state.activeSubTab === "monitor" ? "block" : "none";
    if (reqWrap) reqWrap.style.display = state.activeSubTab === "requests" ? "block" : "none";

    if (state.activeSubTab === "requests") {
      renderRequestsTable();
    } else {
      renderQuotasContent();
    }
  }

  function setQuotasViewMode(mode) {
    state.viewMode = mode === "table" ? "table" : "cards";
    const cardsBtn = document.getElementById("quotas-view-cards-btn");
    const tableBtn = document.getElementById("quotas-view-table-btn");
    if (cardsBtn) cardsBtn.classList.toggle("active", state.viewMode === "cards");
    if (tableBtn) tableBtn.classList.toggle("active", state.viewMode === "table");
    renderQuotasContent();
  }

  function resetQuotasFilters() {
    state.serviceFilter = "all";
    state.statusFilter = "all";
    state.typeFilter = "all";
    state.searchQuery = "";
    state.sortBy = "priority";
    state.page = 1;

    const searchInp = document.getElementById("quotas-search-input");
    const typeSel = document.getElementById("quotas-type-filter");
    const sortSel = document.getElementById("quotas-sort-select");
    if (searchInp) searchInp.value = "";
    if (typeSel) typeSel.value = "all";
    if (sortSel) sortSel.value = "priority";
    updateSearchClearButton();
    renderQuotasAll();
  }

  // ---------------------------------------------------------------------------
  // Loading Skeleton & Empty States
  // ---------------------------------------------------------------------------
  function renderLoadingSkeleton() {
    const container = document.getElementById("quotas-cards-container");
    const pagEl = document.getElementById("quotas-pagination-bar");
    if (pagEl) pagEl.replaceChildren();
    if (!container) return;
    container.className = "quotas-grid";
    container.replaceChildren();

    for (let i = 0; i < 6; i++) {
      const sk = el("div", { className: "quota-card quota-skeleton" }, [
        el("div", { className: "q-skel-row" }, [
          el("span", { className: "q-skel-pill w-24" }),
          el("span", { className: "q-skel-pill w-28" }),
        ]),
        el("div", { className: "q-skel-line w-85" }),
        el("div", { className: "q-skel-line w-55" }),
        el("div", { className: "q-skel-bar" }),
        el("div", { className: "q-skel-row" }, [
          el("span", { className: "q-skel-line w-45" }),
          el("span", { className: "q-skel-pill w-28" }),
        ]),
      ]);
      container.appendChild(sk);
    }
  }

  // ---------------------------------------------------------------------------
  // Main Quotas Content Renderer (Cards OR Table + Pagination)
  // ---------------------------------------------------------------------------
  function renderQuotasContent() {
    const container = document.getElementById("quotas-cards-container");
    const resultsMeta = document.getElementById("quotas-results-meta");
    const pagEl = document.getElementById("quotas-pagination-bar");
    if (!container) return;

    const filtered = getFilteredQuotas();
    const total = filtered.length;
    const pageSize = state.pageSize === 0 ? Math.max(1, total) : state.pageSize;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (state.page > totalPages) state.page = totalPages;

    const startIdx = (state.page - 1) * pageSize;
    const pageItems = filtered.slice(startIdx, startIdx + pageSize);

    if (resultsMeta) {
      resultsMeta.replaceChildren();
      if (total === 0) {
        resultsMeta.appendChild(el("span", { text: "0 cuotas coinciden con los filtros actuales" }));
      } else {
        const endIdx = Math.min(startIdx + pageItems.length, total);
        resultsMeta.appendChild(
          el("span", {
            text: `Mostrando ${startIdx + 1}–${endIdx} de ${total.toLocaleString("en-US")} cuotas`,
          })
        );
      }

      const hasActiveFilters =
        state.serviceFilter !== "all" ||
        state.statusFilter !== "all" ||
        state.typeFilter !== "all" ||
        state.searchQuery.trim() !== "";
      if (hasActiveFilters) {
        resultsMeta.appendChild(
          el("button", {
            type: "button",
            className: "quotas-clear-filters-link",
            text: "Limpiar filtros",
            onClick: resetQuotasFilters,
          })
        );
      }
    }

    container.replaceChildren();
    if (!total) {
      container.className = "quotas-empty-wrap";
      const isUnavailable = state.snapshot && state.snapshot.meta && state.snapshot.meta.source === "unavailable";
      container.appendChild(
        el("div", { className: "quotas-empty-card" }, [
          el("div", { className: "quotas-empty-icon" }, svgIcon(isUnavailable ? "alert" : "info", 28)),
          el("h4", {
            className: "quotas-empty-title",
            text: isUnavailable
              ? "Sin conexión en vivo a Google Cloud"
              : "No hay cuotas que coincidan con este filtro",
          }),
          el("p", {
            className: "quotas-empty-desc",
            text: isUnavailable
              ? "Autentica tus credenciales locales (ADC) o verifica que la Service Account tenga acceso de lectura de cuotas y monitoreo en el proyecto."
              : "Prueba cambiando el estado, el servicio o borrando el término de búsqueda.",
          }),
          !isUnavailable
            ? el("button", {
                type: "button",
                className: "btn-secondary",
                text: "Mostrar todas las cuotas",
                onClick: resetQuotasFilters,
              })
            : el("button", {
                type: "button",
                className: "btn-primary",
                text: "Reintentar conexión",
                onClick: refreshQuotasLive,
              }),
        ])
      );
      if (pagEl) pagEl.replaceChildren();
      return;
    }

    if (state.viewMode === "table") {
      container.className = "quotas-table-wrap";
      container.appendChild(buildQuotasTable(pageItems));
    } else {
      container.className = "quotas-grid";
      const frag = document.createDocumentFragment();
      pageItems.forEach((q) => frag.appendChild(buildQuotaCard(q)));
      container.appendChild(frag);
    }

    renderPaginationBar(total, totalPages, startIdx, pageItems.length);
  }

  function buildQuotaCard(q) {
    const st = getQuotaStatusMeta(q);
    const hasUsage = q.current_usage !== null && q.current_usage !== undefined;
    const isUnlimited = Boolean(q.is_unlimited);
    const pctNum = q.usage_pct === null || q.usage_pct === undefined ? 0 : Number(q.usage_pct);
    const visualBarPct = hasUsage
      ? Number(q.current_usage) > 0
        ? Math.max(3, Math.min(100, pctNum))
        : 0
      : 0;
    const extraDims = (q.dimensions_count || 1) > 1 ? q.dimensions_count - 1 : 0;

    // Row 1: Service + Region + Optional Fixed/Exceeded chip | Right: Non-clipping status badge
    const leftChips = el("div", { className: "q-card-chips" }, [
      el("span", { className: `q-svc-tag accent-${q.service_accent || "blue"}` }, [
        el("span", { className: "q-svc-tag-dot" }),
        el("span", { text: q.service_short || q.service }),
      ]),
      el("span", {
        className: "q-meta-tag",
        text: q.region || "global",
        title: extraDims > 0 ? `Región mostrada: ${q.region} (+${extraDims} ubicaciones)` : `Ubicación: ${q.region || "global"}`,
      }),
      extraDims > 0
        ? el("span", {
            className: "q-meta-tag q-meta-tag-multi",
            text: `+${extraDims}`,
            title: `Click en Detalle para inspeccionar las ${q.dimensions_count} dimensiones/regiones`,
          })
        : null,
      q.is_fixed ? el("span", { className: "q-fixed-tag", text: "Fija" }) : null,
      q.has_override ? el("span", { className: "q-override-tag", text: "Override" }) : null,
      (q.exceeded_count || 0) > 0
        ? el("span", {
            className: "q-exceeded-tag",
            text: `${q.exceeded_count}× 429`,
            title: `${q.exceeded_count} eventos de cuota excedida en la ventana ${state.window}`,
          })
        : null,
    ]);

    const statusPill = el("span", {
      className: `q-status-pill ${st.cls}`,
      text: st.label,
    });

    const headerRow = el("div", { className: "q-card-header" }, [leftChips, statusPill]);

    // Row 2: Readable title (zero mid-word break) + concise type/scope subtitle
    const titleBtn = el("button", {
      type: "button",
      className: "q-card-title",
      text: q.name || q.quota_id,
      title: `${q.name || q.quota_id}\nMétrica: ${q.metric || ""}`,
      onClick: () => openQuotaDetailModal(q),
    });

    const subtitleParts = [q.quota_type_label || "Cuota"];
    if (q.refresh_label) subtitleParts.push(q.refresh_label);
    if (q.scope) subtitleParts.push(q.scope);
    const subtitleEl = el("div", {
      className: "q-card-subtitle",
      text: subtitleParts.join(" · "),
    });

    const titleBlock = el("div", { className: "q-card-title-block" }, [titleBtn, subtitleEl]);

    // Row 3: Limit & real consumption bar
    let metricsChildren = [];
    if (isUnlimited) {
      metricsChildren = [
        el("div", { className: "q-metric-row" }, [
          el("span", { className: "q-metric-label", text: hasUsage ? "Consumo / Límite" : "Límite efectivo" }),
          el("span", { className: "q-metric-val-group" }, [
            hasUsage ? el("strong", { className: "q-metric-strong", text: `${q.usage_short || q.current_usage} / ` }) : null,
            el("span", { className: "q-unlimited-val", text: "Sin límite (∞)" }),
          ]),
        ]),
        el("div", { className: "q-track q-track-unlimited" }, [
          el("div", { className: "q-track-fill q-bar-unlimited", style: { width: hasUsage && Number(q.current_usage) > 0 ? "18%" : "100%", opacity: "0.35" } }),
        ]),
        el("div", {
          className: "q-metric-caption",
          text: hasUsage ? q.usage_source_label : "Sin tope numérico fijo en este proyecto",
        }),
      ];
    } else if (hasUsage) {
      const labelTxt = q.quota_type === "RATE" ? `Pico ${state.window} / Límite` : "Consumo / Límite";
      metricsChildren = [
        el("div", { className: "q-metric-row" }, [
          el("span", { className: "q-metric-label", text: labelTxt }),
          el("span", { className: "q-metric-val-group" }, [
            el("strong", { className: "q-metric-strong", text: q.usage_short || formatNumericRaw(q.current_usage) }),
            el("span", { className: "q-metric-sep", text: " / " }),
            el("span", { className: "q-metric-limit", text: q.limit_formatted || formatNumericRaw(q.limit) }),
            el("span", { className: `q-pct-chip ${st.cls}`, text: formatPct(q.usage_pct, q.current_usage) }),
          ]),
        ]),
        el("div", { className: "q-track" }, [
          el("div", {
            className: `q-track-fill ${st.barCls}`,
            style: { width: `${visualBarPct}%` },
          }),
        ]),
        el("div", { className: "q-metric-caption-row" }, [
          el("span", { className: "q-metric-caption is-live", text: q.usage_source_label || "Cloud Monitoring" }),
          q.last_sample_time
            ? el("span", { className: "q-metric-time", text: formatIsoShort(q.last_sample_time) })
            : null,
        ]),
      ];
    } else {
      metricsChildren = [
        el("div", { className: "q-metric-row" }, [
          el("span", { className: "q-metric-label", text: "Límite efectivo" }),
          el("span", {
            className: "q-metric-limit-bold",
            text: q.limit_formatted || formatNumericRaw(q.limit),
            title: `Valor exacto API: ${formatNumericRaw(q.limit)} (${q.raw_metric_unit || "1"})`,
          }),
        ]),
        el("div", { className: "q-track q-track-empty" }),
        el("div", {
          className: "q-metric-caption",
          text: "Cloud Monitoring no publica consumo para esta cuota",
        }),
      ];
    }

    const metricsBlock = el("div", { className: "q-card-metrics" }, metricsChildren);

    // Row 4: Clean truncated single-line copyable ID + aligned action buttons
    const idChip = el(
      "button",
      {
        type: "button",
        className: "q-id-copy-chip",
        title: `Copiar ID: ${q.quota_id}\nMétrica: ${q.metric}`,
        onClick: () => copyText(q.quota_id || q.metric, `ID copiado: ${q.quota_id || q.metric}`),
      },
      [
        el("span", { className: "q-id-text", text: q.quota_id || (q.metric || "").split("/").pop() }),
        el("span", { className: "q-id-icon" }, svgIcon("copy", 12)),
      ]
    );

    let actionNode;
    if (q.is_fixed) {
      actionNode = el(
        "span",
        {
          className: "q-non-adjustable-lbl",
          title: q.ineligibility_reason || "Cuota fija del sistema no ampliable",
        },
        [svgIcon("lock", 12), el("span", { text: "No ampliable" })]
      );
    } else if (isUnlimited) {
      actionNode = el("button", {
        type: "button",
        className: "q-btn-ghost",
        text: "Ver detalle",
        onClick: () => openQuotaDetailModal(q),
      });
    } else if (q.adjustability_known && !q.is_eligible_for_increase) {
      actionNode = el(
        "a",
        {
          className: "q-btn-ghost",
          href: safeConsoleUrl(q.service_request_uri || q.console_url, state.projectId),
          target: "_blank",
          rel: "noopener noreferrer",
          title: q.ineligibility_reason || "Revisar elegibilidad en Google Cloud Console",
        },
        [el("span", { text: "Consola" }), svgIcon("external", 12)]
      );
    } else {
      actionNode = el("button", {
        type: "button",
        className: "q-btn-increase",
        text: "Modificar cuota",
        title: "Solicitar aumento o fijar un tope menor (override) en GCP",
        onClick: () => openQuotaModalForObject(q),
      });
    }

    const actionsGroup = el("div", { className: "q-card-actions" }, [
      !isUnlimited
        ? el(
            "button",
            {
              type: "button",
              className: "q-btn-icon-detail",
              title: "Ver detalle, regiones y Terraform IaC",
              "aria-label": `Ver detalle de ${q.name}`,
              onClick: () => openQuotaDetailModal(q),
            },
            svgIcon("info", 14)
          )
        : null,
      actionNode,
    ]);

    const footerRow = el("div", { className: "q-card-footer" }, [idChip, actionsGroup]);

    return el(
      "article",
      {
        className: `quota-card${q.status === "CRITICAL" ? " is-critical" : q.status === "WARNING" ? " is-warning" : ""}`,
      },
      [headerRow, titleBlock, metricsBlock, footerRow]
    );
  }

  function buildQuotasTable(items) {
    const thead = el("thead", null, [
      el("tr", null, [
        el("th", { text: "Cuota y métrica" }),
        el("th", { text: "Servicio" }),
        el("th", { text: "Ubicación / Alcance" }),
        el("th", { text: "Tipo" }),
        el("th", { className: "is-right", text: "Consumo" }),
        el("th", { className: "is-right", text: "Límite efectivo" }),
        el("th", { className: "is-center", text: "Uso %" }),
        el("th", { className: "is-center", text: "Estado" }),
        el("th", { className: "is-right", text: "Acción" }),
      ]),
    ]);

    const tbody = el("tbody");
    items.forEach((q) => {
      const st = getQuotaStatusMeta(q);
      const hasUsage = q.current_usage !== null && q.current_usage !== undefined;
      const pctNum = q.usage_pct === null || q.usage_pct === undefined ? 0 : Number(q.usage_pct);
      const barPct = hasUsage ? (Number(q.current_usage) > 0 ? Math.max(4, Math.min(100, pctNum)) : 0) : 0;

      const nameCell = el("td", { className: "qt-name-cell" }, [
        el("button", {
          type: "button",
          className: "qt-name-link",
          text: q.name || q.quota_id,
          title: q.metric,
          onClick: () => openQuotaDetailModal(q),
        }),
        el("div", { className: "qt-id-sub" }, [
          el("code", { text: q.quota_id }),
          q.is_fixed ? el("span", { className: "q-fixed-tag", text: "Fija" }) : null,
        ]),
      ]);

      const svcCell = el("td", null, [
        el("span", { className: `q-svc-tag accent-${q.service_accent || "blue"}` }, [
          el("span", { className: "q-svc-tag-dot" }),
          el("span", { text: q.service_short || q.service }),
        ]),
      ]);

      const locCell = el("td", null, [
        el("div", { className: "qt-loc-main", text: q.region || "global" }),
        el("div", {
          className: "qt-loc-sub",
          text: (q.dimensions_count || 1) > 1 ? `${q.scope} (+${q.dimensions_count - 1})` : q.scope,
        }),
      ]);

      const typeCell = el("td", null, [
        el("span", {
          className: "qt-type-text",
          text: q.refresh_label ? `${q.quota_type_label} (${q.refresh_label})` : q.quota_type_label,
        }),
      ]);

      const usageCell = el("td", { className: "is-right qt-num" }, [
        hasUsage
          ? el("strong", { text: q.usage_short || formatNumericRaw(q.current_usage) })
          : el("span", { className: "qt-muted", text: "Sin dato" }),
      ]);

      const limitCell = el("td", { className: "is-right qt-num" }, [
        el("span", {
          className: q.is_unlimited ? "q-unlimited-val" : "qt-limit-val",
          text: q.is_unlimited ? "Sin límite (∞)" : q.limit_formatted || formatNumericRaw(q.limit),
          title: q.is_unlimited ? "Cuota ilimitada" : `Valor crudo API: ${formatNumericRaw(q.limit)}`,
        }),
      ]);

      const pctCell = el("td", { className: "is-center" }, [
        hasUsage && !q.is_unlimited
          ? el("div", { className: "qt-bar-cell" }, [
              el("span", { className: "qt-pct-text", text: formatPct(q.usage_pct, q.current_usage) }),
              el("div", { className: "q-track q-track-sm" }, [
                el("div", { className: `q-track-fill ${st.barCls}`, style: { width: `${barPct}%` } }),
              ]),
            ])
          : el("span", { className: "qt-muted", text: "—" }),
      ]);

      const statusCell = el("td", { className: "is-center" }, [
        el("span", { className: `q-status-pill ${st.cls}`, text: st.label }),
      ]);

      const canRequest = !q.is_fixed && !q.is_unlimited && (!q.adjustability_known || q.is_eligible_for_increase);
      const actionCell = el("td", { className: "is-right qt-action-cell" }, [
        el("div", { className: "qt-action-group" }, [
          el("button", {
            type: "button",
            className: "q-btn-icon-detail",
            title: "Detalle / Terraform IaC",
            onClick: () => openQuotaDetailModal(q),
          }, svgIcon("info", 14)),
          canRequest
            ? el("button", {
                type: "button",
                className: "q-btn-increase q-btn-sm",
                text: "Modificar",
                title: "Solicitar aumento o fijar un tope menor (override) en GCP",
                onClick: () => openQuotaModalForObject(q),
              })
            : el("span", { className: "qt-muted-sm", text: q.is_fixed ? "Fija" : "—" }),
        ]),
      ]);

      tbody.appendChild(
        el("tr", null, [nameCell, svcCell, locCell, typeCell, usageCell, limitCell, pctCell, statusCell, actionCell])
      );
    });

    return el("table", { className: "quotas-table" }, [thead, tbody]);
  }

  function renderPaginationBar(total, totalPages, startIdx, shownCount) {
    const pagEl = document.getElementById("quotas-pagination-bar");
    if (!pagEl) return;
    pagEl.replaceChildren();
    if (total <= 12) return;

    const sizeSel = el(
      "select",
      {
        className: "quotas-select-compact",
        "aria-label": "Cuotas por página",
        onChange: (e) => {
          state.pageSize = parseInt(e.target.value, 10);
          state.page = 1;
          renderQuotasContent();
        },
      },
      [
        el("option", { value: "24", text: "24 por página", selected: state.pageSize === 24 }),
        el("option", { value: "48", text: "48 por página", selected: state.pageSize === 48 }),
        el("option", { value: "96", text: "96 por página", selected: state.pageSize === 96 }),
        el("option", { value: "0", text: `Todas (${total})`, selected: state.pageSize === 0 }),
      ]
    );

    const left = el("div", { className: "q-pag-left" }, [
      el("span", { text: `Mostrando ${startIdx + 1}–${startIdx + shownCount} de ${total.toLocaleString("en-US")}` }),
      sizeSel,
    ]);

    const right = el("div", { className: "q-pag-right" }, [
      el("button", {
        type: "button",
        className: "q-btn-ghost",
        text: "← Anterior",
        disabled: state.page <= 1,
        onClick: () => {
          if (state.page > 1) {
            state.page -= 1;
            renderQuotasContent();
          }
        },
      }),
      el("span", { className: "q-pag-indicator", text: `Página ${state.page} de ${totalPages}` }),
      el("button", {
        type: "button",
        className: "q-btn-ghost",
        text: "Siguiente →",
        disabled: state.page >= totalPages,
        onClick: () => {
          if (state.page < totalPages) {
            state.page += 1;
            renderQuotasContent();
          }
        },
      }),
    ]);

    pagEl.appendChild(left);
    pagEl.appendChild(right);
  }

  // ---------------------------------------------------------------------------
  // Requests Audit History Sub-tab
  // ---------------------------------------------------------------------------
  function renderRequestsTable() {
    const container = document.getElementById("quotas-requests-container");
    const badgeEl = document.getElementById("quotas-requests-source-note");
    if (!container) return;
    container.replaceChildren();

    if (badgeEl) {
      badgeEl.textContent = state.requestsLiveEnabled
        ? "Sincronizado con Cloud Quotas API v1 (QuotaPreferences) + bitácora local/Firestore."
        : "Bitácora de auditoría FinOps (habilita cloudquotas.googleapis.com para sincronizar QuotaPreferences en vivo).";
    }

    if (!state.requests.length) {
      container.appendChild(
        el("div", { className: "quotas-empty-card" }, [
          el("div", { className: "quotas-empty-icon" }, svgIcon("code", 26)),
          el("h4", { className: "quotas-empty-title", text: "Aún no hay solicitudes de aumento registradas" }),
          el("p", {
            className: "quotas-empty-desc",
            text: "Cuando solicites un aumento desde cualquier cuota ampliable, aquí verás el estado real de Cloud Quotas API, el ticket auditado y el bloque Terraform HCL / gcloud.",
          }),
          el("button", {
            type: "button",
            className: "btn-secondary",
            text: "Volver al monitor de cuotas",
            onClick: () => setQuotasSubTab("monitor"),
          }),
        ])
      );
      return;
    }

    const table = el("table", { className: "quotas-table" }, [
      el("thead", null, [
        el("tr", null, [
          el("th", { text: "Fecha" }),
          el("th", { text: "Cuota / Servicio" }),
          el("th", { text: "Región" }),
          el("th", { className: "is-right", text: "Cambio de límite" }),
          el("th", { text: "Contacto" }),
          el("th", { className: "is-center", text: "Estado" }),
          el("th", { className: "is-right", text: "IaC / Consola" }),
        ]),
      ]),
      el(
        "tbody",
        null,
        state.requests.map((r) => {
          const st = REQUEST_STATUS_META[r.status] || { label: r.status || "Registrada", cls: "q-badge-nodata" };
          const prevTxt = r.previous_limit_formatted || formatNumericRaw(r.previous_limit);
          const reqTxt = r.requested_limit_formatted || formatNumericRaw(r.requested_limit);
          return el("tr", null, [
            el("td", { className: "qt-loc-sub", text: formatIsoShort(r.requested_at) || "—" }),
            el("td", null, [
              el("div", { className: "qt-loc-main", text: r.quota_name || r.quota_id }),
              el("div", { className: "qt-id-sub" }, [
                el("span", { className: "q-meta-tag", text: r.service || r.api_service || "GCP" }),
                el("code", { text: r.quota_id || r.request_id }),
              ]),
              r.note ? el("div", { className: "qt-req-note", text: r.note }) : null,
            ]),
            el("td", { className: "qt-loc-sub", text: r.region || "global" }),
            el("td", { className: "is-right qt-num" }, [
              el("span", { className: "qt-muted", text: `${prevTxt} → ` }),
              el("strong", { text: reqTxt }),
            ]),
            el("td", { className: "qt-loc-sub", text: maskEmail(r.contact_email) }),
            el("td", { className: "is-center" }, [
              el("span", { className: `q-status-pill ${st.cls}`, text: st.label }),
            ]),
            el("td", { className: "is-right" }, [
              el("div", { className: "qt-action-group" }, [
                r.terraform_snippet
                  ? el("button", {
                      type: "button",
                      className: "q-btn-ghost q-btn-sm",
                      text: "Terraform",
                      title: "Copiar bloque Terraform HCL",
                      onClick: () => copyText(r.terraform_snippet, "Terraform HCL copiado"),
                    })
                  : null,
                r.gcloud_command
                  ? el("button", {
                      type: "button",
                      className: "q-btn-ghost q-btn-sm",
                      text: "gcloud",
                      title: "Copiar comando gcloud beta quotas",
                      onClick: () => copyText(r.gcloud_command, "Comando gcloud copiado"),
                    })
                  : null,
                el(
                  "a",
                  {
                    className: "q-btn-icon-detail",
                    href: safeConsoleUrl(r.console_url, r.project_id || state.projectId),
                    target: "_blank",
                    rel: "noopener noreferrer",
                    title: "Abrir en Google Cloud Console",
                  },
                  svgIcon("external", 13)
                ),
              ]),
            ]),
          ]);
        })
      ),
    ]);

    container.appendChild(el("div", { className: "quotas-table-wrap" }, table));
  }

  // ---------------------------------------------------------------------------
  // Quota Detail Modal (Metadata + Regional Breakdown + Terraform / gcloud IaC)
  // ---------------------------------------------------------------------------
  function openQuotaDetailModal(quota) {
    const modal = document.getElementById("quota-detail-modal");
    const body = document.getElementById("quota-detail-body");
    const titleEl = document.getElementById("quota-detail-title");
    const subEl = document.getElementById("quota-detail-subtitle");
    const footerEl = document.getElementById("quota-detail-footer");
    if (!modal || !body) return;

    state.activeDetailQuota = quota;
    state.activeDetailIacTab = "terraform";

    const st = getQuotaStatusMeta(quota);
    if (titleEl) titleEl.textContent = quota.name || quota.quota_id;
    if (subEl) subEl.textContent = `${quota.service} · ${quota.api_service} · Proyecto ${state.projectId}`;

    body.replaceChildren();

    // Badges bar
    body.appendChild(
      el("div", { className: "qd-badges-row" }, [
        el("span", { className: `q-svc-tag accent-${quota.service_accent || "blue"}` }, [
          el("span", { className: "q-svc-tag-dot" }),
          el("span", { text: quota.service }),
        ]),
        el("span", { className: `q-status-pill ${st.cls}`, text: st.label }),
        el("span", { className: "q-meta-tag", text: `${quota.quota_type_label}${quota.refresh_label ? " · " + quota.refresh_label : ""}` }),
        el("span", { className: "q-meta-tag", text: quota.scope || "Proyecto" }),
        quota.is_fixed
          ? el("span", { className: "q-fixed-tag", text: "Fija · No ampliable" })
          : el("span", {
              className: "q-meta-tag",
              text: quota.adjustability_known ? "Elegibilidad verificada (Cloud Quotas v1)" : "Límite vía Service Usage v1beta1",
            }),
      ])
    );

    // 4-cell metrics strip
    const hasUsage = quota.current_usage !== null && quota.current_usage !== undefined;
    body.appendChild(
      el("div", { className: "qd-stats-grid" }, [
        el("div", { className: "qd-stat-box" }, [
          el("div", { className: "qd-stat-lbl", text: quota.quota_type === "RATE" ? `Pico (${state.window})` : "Consumo actual" }),
          el("div", { className: "qd-stat-val", text: hasUsage ? quota.usage_formatted || formatNumericRaw(quota.current_usage) : "Sin dato" }),
          el("div", { className: "qd-stat-sub", text: hasUsage ? quota.usage_source_label : "No publicado en Monitoring" }),
        ]),
        el("div", { className: "qd-stat-box" }, [
          el("div", { className: "qd-stat-lbl", text: "Límite efectivo" }),
          el("div", { className: "qd-stat-val", text: quota.is_unlimited ? "Sin límite (∞)" : quota.limit_formatted }),
          el("div", {
            className: "qd-stat-sub",
            text: quota.is_unlimited ? "Sin tope fijo" : `Valor crudo: ${formatNumericRaw(quota.limit)} (${quota.raw_metric_unit || "1"})`,
          }),
        ]),
        el("div", { className: "qd-stat-box" }, [
          el("div", { className: "qd-stat-lbl", text: "Saturación" }),
          el("div", { className: "qd-stat-val", text: hasUsage && !quota.is_unlimited ? formatPct(quota.usage_pct, quota.current_usage) : "—" }),
          el("div", { className: "qd-stat-sub", text: `Región: ${quota.region || "global"}` }),
        ]),
        el("div", { className: "qd-stat-box" }, [
          el("div", { className: "qd-stat-lbl", text: `Rechazos 429 (${state.window})` }),
          el("div", {
            className: `qd-stat-val${(quota.exceeded_count || 0) > 0 ? " is-danger" : ""}`,
            text: String(quota.exceeded_count || 0),
          }),
          el("div", { className: "qd-stat-sub", text: "quota/exceeded · Monitoring" }),
        ]),
      ])
    );

    // Technical identifiers
    body.appendChild(
      el("div", { className: "qd-tech-box" }, [
        el("div", { className: "qd-tech-row" }, [
          el("span", { className: "qd-tech-k", text: "Quota ID" }),
          el("code", { className: "qd-tech-v", text: quota.quota_id || "—" }),
          el("button", {
            type: "button",
            className: "q-btn-icon-detail",
            title: "Copiar Quota ID",
            onClick: () => copyText(quota.quota_id, "Quota ID copiado"),
          }, svgIcon("copy", 13)),
        ]),
        el("div", { className: "qd-tech-row" }, [
          el("span", { className: "qd-tech-k", text: "Métrica GCP" }),
          el("code", { className: "qd-tech-v", text: quota.metric || "—" }),
          el("button", {
            type: "button",
            className: "q-btn-icon-detail",
            title: "Copiar métrica",
            onClick: () => copyText(quota.metric, "Métrica copiada"),
          }, svgIcon("copy", 13)),
        ]),
        el("div", { className: "qd-tech-row" }, [
          el("span", { className: "qd-tech-k", text: "Unidad API" }),
          el("code", { className: "qd-tech-v", text: `${quota.raw_metric_unit || "1"} · límite: ${quota.raw_limit_unit || "—"}` }),
          el("span"),
        ]),
      ])
    );

    // Regional / Dimensions breakdown
    const breakdown = Array.isArray(quota.dimensions_breakdown) ? quota.dimensions_breakdown : [];
    if (breakdown.length > 0) {
      const canReq = !quota.is_fixed && !quota.is_unlimited && (!quota.adjustability_known || quota.is_eligible_for_increase);
      const bRows = breakdown.slice(0, 20).map((b) =>
        el("tr", null, [
          el("td", { text: b.location || "global" }),
          el("td", { className: "is-right qt-num", text: b.current_usage !== null && b.current_usage !== undefined ? b.usage_formatted || formatNumericRaw(b.current_usage) : "Sin dato" }),
          el("td", { className: "is-right qt-num", text: b.is_unlimited ? "Sin límite (∞)" : b.limit_formatted }),
          el("td", { className: "is-center", text: b.usage_pct !== null && b.usage_pct !== undefined ? formatPct(b.usage_pct, b.current_usage) : "—" }),
          el("td", { className: "is-right" }, [
            canReq && !b.is_unlimited
              ? el("button", {
                  type: "button",
                  className: "q-btn-ghost q-btn-sm",
                  text: "Modificar",
                  onClick: () => {
                    closeQuotaDetailModal();
                    openQuotaModalForObject(quota, b.location);
                  },
                })
              : el("span", { className: "qt-muted-sm", text: b.has_override ? "Override" : "—" }),
          ]),
        ])
      );
      body.appendChild(
        el("div", { className: "qd-section" }, [
          el("div", { className: "qd-section-title", text: `Dimensiones y límites (${quota.dimensions_count || breakdown.length})` }),
          el("div", { className: "qd-dim-table-wrap" }, [
            el("table", { className: "quotas-table qd-mini-table" }, [
              el("thead", null, [
                el("tr", null, [
                  el("th", { text: "Ubicación" }),
                  el("th", { className: "is-right", text: "Consumo" }),
                  el("th", { className: "is-right", text: "Límite" }),
                  el("th", { className: "is-center", text: "Uso %" }),
                  el("th", { className: "is-right", text: "Acción" }),
                ]),
              ]),
              el("tbody", null, bRows),
            ]),
          ]),
        ])
      );
    }

    // Terraform / gcloud IaC snippet section (GitOps Platform CE workflow)
    if (!quota.is_fixed && !quota.is_unlimited && (quota.terraform_snippet || quota.gcloud_command)) {
      const preEl = el("pre", { className: "qd-code-pre", text: quota.terraform_snippet || "" });
      const tfBtn = el("button", {
        type: "button",
        className: "qd-iac-tab active",
        text: "Terraform IaC",
        onClick: () => {
          state.activeDetailIacTab = "terraform";
          tfBtn.classList.add("active");
          gcBtn.classList.remove("active");
          preEl.textContent = quota.terraform_snippet || "";
        },
      });
      const gcBtn = el("button", {
        type: "button",
        className: "qd-iac-tab",
        text: "gcloud CLI",
        onClick: () => {
          state.activeDetailIacTab = "gcloud";
          gcBtn.classList.add("active");
          tfBtn.classList.remove("active");
          preEl.textContent = quota.gcloud_command || "";
        },
      });
      const copyIacBtn = el(
        "button",
        {
          type: "button",
          className: "q-btn-ghost q-btn-sm",
          onClick: () => {
            const snippet = state.activeDetailIacTab === "gcloud" ? quota.gcloud_command : quota.terraform_snippet;
            copyText(snippet, state.activeDetailIacTab === "gcloud" ? "Comando gcloud copiado" : "Terraform HCL copiado");
          },
        },
        [svgIcon("copy", 12), el("span", { text: "Copiar" })]
      );

      body.appendChild(
        el("div", { className: "qd-section" }, [
          el("div", { className: "qd-iac-header" }, [
            el("div", { className: "qd-iac-tabs" }, [tfBtn, gcBtn]),
            copyIacBtn,
          ]),
          preEl,
        ])
      );
    }

    if (footerEl) {
      footerEl.replaceChildren();
      const canReq = !quota.is_fixed && !quota.is_unlimited && (!quota.adjustability_known || quota.is_eligible_for_increase);
      footerEl.appendChild(
        el(
          "a",
          {
            className: "btn-secondary q-btn-inline-icon",
            href: safeConsoleUrl(quota.service_request_uri || quota.console_url, state.projectId),
            target: "_blank",
            rel: "noopener noreferrer",
          },
          [el("span", { text: "Abrir en Cloud Console" }), svgIcon("external", 14)]
        )
      );
      const rightBtns = el("div", { style: { display: "flex", gap: "0.5rem" } }, [
        el("button", { type: "button", className: "btn-secondary", text: "Cerrar", onClick: closeQuotaDetailModal }),
        canReq
          ? el("button", {
              type: "button",
              className: "btn-primary",
              text: "Modificar cuota",
              onClick: () => {
                closeQuotaDetailModal();
                openQuotaModalForObject(quota);
              },
            })
          : null,
      ]);
      footerEl.appendChild(rightBtns);
    }

    modal.style.display = "flex";
  }

  function closeQuotaDetailModal() {
    const modal = document.getElementById("quota-detail-modal");
    if (modal) modal.style.display = "none";
  }

  // ---------------------------------------------------------------------------
  // Quota Modification Modal (Bidirectional: Increase & Lower Override Cap)
  // ---------------------------------------------------------------------------
  let resetConfirmTimer = null;

  function clearResetOverrideConfirmState() {
    if (resetConfirmTimer) {
      clearTimeout(resetConfirmTimer);
      resetConfirmTimer = null;
    }
    const resetBtn = document.getElementById("quota-modal-reset-btn");
    if (resetBtn) {
      resetBtn.dataset.confirmPending = "0";
      resetBtn.textContent = "↺ Restablecer valor por defecto";
    }
  }

  function getActiveModalDimensionContext(quota) {
    const q = quota || state.activeRequestQuota;
    if (!q) return null;
    const regionSel = document.getElementById("quota-modal-region");
    const location = (regionSel && regionSel.value) || q.region || "global";
    const breakdown = Array.isArray(q.dimensions_breakdown) ? q.dimensions_breakdown : [];
    const match = breakdown.find((b) => b.location === location);
    const currentLimit = match && match.limit !== undefined ? Number(match.limit) : Number(q.limit || 0);
    const defaultLimit =
      match && match.default_limit !== undefined && match.default_limit !== null
        ? Number(match.default_limit)
        : q.default_limit !== undefined && q.default_limit !== null
          ? Number(q.default_limit)
          : currentLimit;
    const currentUsage =
      match && match.current_usage !== null && match.current_usage !== undefined
        ? Number(match.current_usage)
        : q.current_usage !== null && q.current_usage !== undefined
          ? Number(q.current_usage)
          : null;
    const usageFmt =
      match && match.usage_formatted
        ? match.usage_formatted
        : q.usage_formatted || (currentUsage !== null ? formatNumericRaw(currentUsage) : null);
    const currentFmt = (match && match.limit_formatted) || q.limit_formatted || formatNumericRaw(currentLimit);
    const overrideName = (match && match.consumer_override_name) || (location === q.region ? q.consumer_override_name : null) || null;
    const hasOverride = Boolean(overrideName || (match && match.has_override));
    const isCqLive = q.source === "cloudquotas_v1";
    const canIncrease = !q.adjustability_known || Boolean(q.is_eligible_for_increase);
    return {
      location,
      currentLimit,
      defaultLimit,
      currentUsage,
      usageFmt,
      currentFmt,
      overrideName,
      hasOverride,
      isCqLive,
      canIncrease,
    };
  }

  function renderModalPresets(mode) {
    const presetsWrap = document.getElementById("quota-modal-presets");
    if (!presetsWrap) return;
    presetsWrap.replaceChildren();
    const defs =
      mode === "decrease"
        ? [
            { label: "−10%", mult: 0.9 },
            { label: "−25%", mult: 0.75 },
            { label: "−50%", mult: 0.5 },
          ]
        : [
            { label: "+25%", mult: 1.25 },
            { label: "+50%", mult: 1.5 },
            { label: "2×", mult: 2 },
          ];
    defs.forEach((d) => {
      presetsWrap.appendChild(
        el("button", {
          type: "button",
          className: "qm-preset-btn",
          text: d.label,
          onClick: () => applyQuotaPreset(d.mult),
        })
      );
    });
  }

  function updateModalActionCopy() {
    const ctx = getActiveModalDimensionContext();
    if (!ctx) return;
    const isDecrease = state.modalMode === "decrease";
    const submitGcpCheck = document.getElementById("quota-modal-submit-gcp");
    const submitTitleEl = document.getElementById("quota-modal-submit-title");
    const submitHintEl = document.getElementById("quota-modal-submit-hint");
    const submitBtn = document.getElementById("quota-modal-submit-btn");
    const newLimitRaw = document.getElementById("quota-modal-new-limit")?.value ?? "";
    const parsedLimit = newLimitRaw.trim() === "" ? NaN : Number(newLimitRaw);
    const effectiveDecrease = Number.isFinite(parsedLimit) ? parsedLimit < ctx.currentLimit : isDecrease;
    const withinDefaultOverride =
      !effectiveDecrease &&
      Number.isFinite(parsedLimit) &&
      ctx.hasOverride &&
      parsedLimit <= ctx.defaultLimit;
    const applyLive = Boolean(submitGcpCheck?.checked);

    if (submitTitleEl) {
      if (effectiveDecrease || withinDefaultOverride) {
        submitTitleEl.textContent = ctx.isCqLive
          ? "Aplicar cambio directamente vía Cloud Quotas API v1"
          : "Aplicar tope real directamente vía Service Usage API v1beta1";
      } else {
        submitTitleEl.textContent = "Enviar solicitud directamente a Google Cloud API";
      }
    }

    if (submitHintEl) {
      if (effectiveDecrease) {
        submitHintEl.textContent = ctx.isCqLive
          ? "Creará o actualizará un QuotaPreference real en Cloud Quotas API v1 para reducir el tope operativo (FinOps safety cap)."
          : "Aplicará un consumerOverride real en Service Usage API v1beta1 (funciona incluso sin habilitar cloudquotas.googleapis.com).";
      } else if (withinDefaultOverride) {
        submitHintEl.textContent = `Al estar dentro del valor por defecto (${formatNumericRaw(ctx.defaultLimit)}), se actualizará el consumerOverride directamente en GCP.`;
      } else if (ctx.isCqLive) {
        submitHintEl.textContent =
          "Creará o actualizará un recurso QuotaPreference real en Cloud Quotas API v1 (requiere roles/cloudquotas.admin).";
      } else {
        submitHintEl.textContent =
          "Este proyecto usa Service Usage v1beta1 (cloudquotas.googleapis.com no habilitada). Se registrará un ticket FinOps auditado con Terraform HCL y gcloud listos; para enviar aumentos por encima del límite por defecto, habilita Cloud Quotas API arriba.";
      }
    }

    if (submitBtn && !submitBtn.disabled) {
      if (!applyLive) {
        submitBtn.textContent = "Guardar ticket FinOps";
      } else if (effectiveDecrease) {
        submitBtn.textContent = "Aplicar tope menor";
      } else if (withinDefaultOverride) {
        submitBtn.textContent = "Actualizar override";
      } else if (ctx.isCqLive) {
        submitBtn.textContent = "Solicitar aumento en GCP";
      } else {
        submitBtn.textContent = "Enviar solicitud";
      }
    }
  }

  function setQuotaModalMode(mode, opts) {
    const quota = state.activeRequestQuota;
    if (!quota) return;
    const ctx = getActiveModalDimensionContext(quota);
    let nextMode = mode === "decrease" ? "decrease" : "increase";
    if (nextMode === "increase" && ctx && !ctx.canIncrease) {
      nextMode = "decrease";
      notify(quota.ineligibility_reason || "Esta cuota no es elegible para aumento; solo permite tope menor.", "warning");
    }
    if (nextMode === "decrease" && ctx && ctx.currentLimit <= 0) {
      notify("El límite actual ya es 0; no es posible reducirlo más.", "warning");
      nextMode = ctx.canIncrease ? "increase" : "decrease";
    }
    state.modalMode = nextMode;

    const incBtn = document.getElementById("quota-mode-inc-btn");
    const decBtn = document.getElementById("quota-mode-dec-btn");
    if (incBtn) {
      incBtn.classList.toggle("active", nextMode === "increase");
      incBtn.setAttribute("aria-pressed", String(nextMode === "increase"));
      incBtn.disabled = Boolean(ctx && !ctx.canIncrease);
      incBtn.title = ctx && !ctx.canIncrease ? quota.ineligibility_reason || "No elegible para aumento" : "";
    }
    if (decBtn) {
      decBtn.classList.toggle("active", nextMode === "decrease");
      decBtn.setAttribute("aria-pressed", String(nextMode === "decrease"));
      decBtn.disabled = Boolean(ctx && ctx.currentLimit <= 0);
    }

    renderModalPresets(nextMode);

    const submitGcpCheck = document.getElementById("quota-modal-submit-gcp");
    if (submitGcpCheck && !(opts && opts.preserveCheckbox)) {
      submitGcpCheck.checked = nextMode === "decrease" ? true : Boolean(ctx && (ctx.isCqLive || (ctx.hasOverride && ctx.defaultLimit > ctx.currentLimit)));
    }

    const newLimitInput = document.getElementById("quota-modal-new-limit");
    if (newLimitInput && ctx && !(opts && opts.skipSuggest)) {
      newLimitInput.step = "1";
      if (nextMode === "decrease") {
        newLimitInput.min = "0";
        newLimitInput.removeAttribute("max");
        const suggested = ctx.currentLimit <= 1 ? 0 : Math.max(0, Math.min(ctx.currentLimit - 1, Math.floor(ctx.currentLimit * 0.75)));
        newLimitInput.value = String(suggested);
      } else {
        newLimitInput.min = "0";
        newLimitInput.removeAttribute("max");
        const suggested = Math.max(ctx.currentLimit + 1, Math.ceil(ctx.currentLimit * 1.5));
        newLimitInput.value = String(suggested);
      }
    }

    const belowCheck = document.getElementById("quota-modal-below-usage");
    if (belowCheck && !(opts && opts.skipSuggest)) belowCheck.checked = false;

    updateModalLimitPreview();
  }

  function openQuotaModalForObject(quota, preselectedRegion, initialMode) {
    const modal = document.getElementById("quota-increase-modal");
    const form = document.getElementById("quota-increase-form");
    const resultBox = document.getElementById("quota-modal-result");
    if (!modal || !form) return;

    state.activeRequestQuota = quota;
    state.lastSubmissionRecord = null;
    clearResetOverrideConfirmState();
    form.style.display = "flex";
    if (resultBox) {
      resultBox.style.display = "none";
      resultBox.replaceChildren();
    }

    const titleEl = document.getElementById("quota-modal-title");
    const subEl = document.getElementById("quota-modal-subtitle");
    const idInput = document.getElementById("quota-modal-id");
    const regionSel = document.getElementById("quota-modal-region");
    const justInput = document.getElementById("quota-modal-justification");
    const submitGcpCheck = document.getElementById("quota-modal-submit-gcp");
    const belowCheck = document.getElementById("quota-modal-below-usage");

    if (titleEl) titleEl.textContent = "Modificar cuota GCP";
    if (subEl) subEl.textContent = `${quota.name} · ${quota.service} (${quota.quota_id})`;
    if (idInput) idInput.value = quota.id || quota.quota_id;
    if (justInput) justInput.value = "";
    if (belowCheck) belowCheck.checked = false;
    if (submitGcpCheck) submitGcpCheck.onchange = updateModalActionCopy;

    const breakdown =
      Array.isArray(quota.dimensions_breakdown) && quota.dimensions_breakdown.length
        ? quota.dimensions_breakdown
        : [{ location: quota.region || "global", limit: quota.limit, limit_formatted: quota.limit_formatted }];

    if (regionSel) {
      regionSel.replaceChildren();
      const targetLoc = preselectedRegion || quota.region || breakdown[0].location || "global";
      const seen = new Set();
      breakdown.forEach((b) => {
        const loc = b.location || "global";
        if (seen.has(loc)) return;
        seen.add(loc);
        const ovTag = b.consumer_override_name || b.has_override ? " · override activo" : "";
        regionSel.appendChild(
          el("option", {
            value: loc,
            text: `${loc} (actual: ${b.is_unlimited ? "∞" : b.limit_formatted}${ovTag})`,
            selected: loc === targetLoc,
          })
        );
      });
    }

    const canIncrease = !quota.adjustability_known || Boolean(quota.is_eligible_for_increase);
    const defaultMode = initialMode === "decrease" || !canIncrease ? "decrease" : "increase";
    state.modalMode = defaultMode;
    onModalRegionChange();
    modal.style.display = "flex";
  }

  function onModalRegionChange() {
    const quota = state.activeRequestQuota;
    if (!quota) return;
    clearResetOverrideConfirmState();
    const ctx = getActiveModalDimensionContext(quota);
    if (!ctx) return;

    const currentEl = document.getElementById("quota-modal-current-limit");
    const rawHintEl = document.getElementById("quota-modal-current-raw");
    const unitEl = document.getElementById("quota-modal-unit-label");
    const resetBtn = document.getElementById("quota-modal-reset-btn");

    if (currentEl) currentEl.textContent = ctx.currentFmt;
    if (rawHintEl) {
      const parts = [`Valor base API: ${formatNumericRaw(ctx.currentLimit)} (${quota.raw_metric_unit || "1"})`];
      if (ctx.defaultLimit !== ctx.currentLimit) {
        parts.push(`defecto: ${formatNumericRaw(ctx.defaultLimit)}`);
      }
      if (ctx.currentUsage !== null) {
        parts.push(`consumo: ${ctx.usageFmt}`);
      }
      rawHintEl.textContent = parts.join(" · ");
    }
    if (unitEl) {
      unitEl.textContent =
        quota.raw_metric_unit && quota.raw_metric_unit !== "1"
          ? `unidad base: ${quota.raw_metric_unit}`
          : quota.unit || "unidades";
    }
    if (resetBtn) {
      resetBtn.style.display = ctx.overrideName ? "inline-flex" : "none";
      resetBtn.disabled = false;
      resetBtn.title = ctx.overrideName
        ? `Eliminar consumerOverride activo y volver al límite por defecto (${formatNumericRaw(ctx.defaultLimit)})`
        : "";
    }

    setQuotaModalMode(state.modalMode);
  }

  function applyQuotaPreset(multiplier) {
    const ctx = getActiveModalDimensionContext();
    const newLimitInput = document.getElementById("quota-modal-new-limit");
    if (!ctx || !newLimitInput) return;

    const mult = Number(multiplier);
    let target;
    if (state.modalMode === "decrease" || mult < 1) {
      if (ctx.currentLimit <= 0) {
        target = 0;
      } else {
        target = Math.max(0, Math.min(ctx.currentLimit - 1, Math.floor(ctx.currentLimit * mult)));
      }
    } else {
      target = Math.max(ctx.currentLimit + 1, Math.ceil(ctx.currentLimit * mult));
    }
    newLimitInput.value = String(target);
    updateModalLimitPreview();
  }

  function updateModalLimitPreview() {
    const previewEl = document.getElementById("quota-modal-preview");
    const newLimitInput = document.getElementById("quota-modal-new-limit");
    const belowWrap = document.getElementById("quota-modal-below-usage-wrap");
    const belowText = document.getElementById("quota-modal-below-usage-text");
    const belowCheck = document.getElementById("quota-modal-below-usage");
    const quota = state.activeRequestQuota;
    if (!previewEl || !newLimitInput || !quota) return;

    const ctx = getActiveModalDimensionContext(quota);
    const rawStr = String(newLimitInput.value || "").trim();
    const n = rawStr === "" ? NaN : Number(rawStr);

    if (!Number.isFinite(n) || n < 0) {
      previewEl.textContent = "";
    } else if (n === 0) {
      previewEl.textContent = "≈ 0 (bloqueo preventivo / tope cero)";
    } else {
      const baseTxt = previewHumanValue(n, quota);
      let deltaTxt = "";
      if (ctx && ctx.currentLimit > 0) {
        if (n === ctx.currentLimit) {
          deltaTxt = " · sin cambio";
        } else {
          const pct = ((n - ctx.currentLimit) / ctx.currentLimit) * 100;
          const sign = pct > 0 ? "+" : "";
          deltaTxt = ` (${sign}${pct.toFixed(0)}%)`;
        }
      }
      previewEl.textContent = `${baseTxt}${deltaTxt}`;
    }

    const needsBelowUsageConfirm =
      Boolean(ctx) &&
      Number.isFinite(n) &&
      n >= 0 &&
      n < ctx.currentLimit &&
      ctx.currentUsage !== null &&
      n < ctx.currentUsage;

    if (belowWrap) {
      belowWrap.style.display = needsBelowUsageConfirm ? "flex" : "none";
    }
    if (belowText && needsBelowUsageConfirm) {
      belowText.textContent = `El tope propuesto (${formatNumericRaw(n)}) es inferior al consumo actual detectado (${ctx.usageFmt} / ${formatNumericRaw(ctx.currentUsage)}). Podría generar errores HTTP 429 o rechazos de nuevas asignaciones.`;
    }
    if (!needsBelowUsageConfirm && belowCheck) {
      belowCheck.checked = false;
    }

    updateModalActionCopy();
  }

  function openQuotaModal(quotaId) {
    const found = state.allQuotas.find((q) => q.id === quotaId || q.quota_id === quotaId);
    if (found) openQuotaModalForObject(found);
  }

  function closeQuotaModal() {
    clearResetOverrideConfirmState();
    const modal = document.getElementById("quota-increase-modal");
    if (modal) modal.style.display = "none";
  }

  async function submitQuotaIncreaseForm(e) {
    if (e) e.preventDefault();
    const quota = state.activeRequestQuota;
    if (!quota) return;

    const ctx = getActiveModalDimensionContext(quota);
    const regionVal = ctx ? ctx.location : quota.region || "global";
    const rawVal = (document.getElementById("quota-modal-new-limit")?.value || "").trim();
    const newLimit = rawVal === "" ? NaN : Number(rawVal);
    const justification = (document.getElementById("quota-modal-justification")?.value || "").trim();
    const email = (document.getElementById("quota-modal-email")?.value || "").trim();
    const submitToGcp = Boolean(document.getElementById("quota-modal-submit-gcp")?.checked);
    const allowBelowUsage = Boolean(document.getElementById("quota-modal-below-usage")?.checked);
    const submitBtn = document.getElementById("quota-modal-submit-btn");

    if (!Number.isFinite(newLimit) || newLimit < 0 || !Number.isInteger(newLimit)) {
      notify("Especifica un límite entero mayor o igual a 0.", "error");
      return;
    }
    if (ctx && newLimit === ctx.currentLimit) {
      notify(`El nuevo límite (${formatNumericRaw(newLimit)}) es igual al límite efectivo actual.`, "warning");
      return;
    }
    if (ctx && newLimit > ctx.currentLimit && !ctx.canIncrease) {
      notify(quota.ineligibility_reason || "Esta cuota no es elegible para aumento.", "error");
      return;
    }
    if (ctx && newLimit < ctx.currentLimit && ctx.currentUsage !== null && newLimit < ctx.currentUsage && !allowBelowUsage) {
      const belowCheck = document.getElementById("quota-modal-below-usage");
      if (belowCheck) belowCheck.focus();
      notify("Confirma la casilla de seguridad para fijar un límite inferior al consumo actual.", "warning");
      return;
    }
    if (justification.length < 10) {
      notify("La justificación debe tener al menos 10 caracteres.", "warning");
      return;
    }
    if (!email || !email.includes("@")) {
      notify("Ingresa un correo corporativo válido.", "error");
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Aplicando...";
    }

    try {
      const base = typeof API_BASE !== "undefined" ? API_BASE : "";
      const res = await fetch(`${base}/api/billing/quotas/request_increase`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quota_id: quota.id,
          requested_limit: newLimit,
          justification,
          contact_email: email,
          project_id: state.projectId,
          region: regionVal,
          api_service: quota.api_service,
          submit_to_gcp: submitToGcp,
          allow_below_usage: allowBelowUsage,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== "success") {
        notify(data.detail || data.message || "No se pudo procesar la modificación de cuota.", "error");
        return;
      }

      const rec = data.request_record;
      state.lastSubmissionRecord = rec;
      renderQuotaSubmissionResult(rec);
      notify(data.message || "Modificación procesada", "success");
      if (data.live_mutated === true) {
        await loadBillingQuotas({ refresh: true });
      }
      await loadQuotaRequests();
    } catch (_) {
      notify("Error de conexión al enviar la modificación de cuota.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        updateModalActionCopy();
      }
    }
  }

  async function resetCurrentQuotaOverride() {
    const quota = state.activeRequestQuota;
    const resetBtn = document.getElementById("quota-modal-reset-btn");
    if (!quota || !resetBtn) return;
    const ctx = getActiveModalDimensionContext(quota);
    if (!ctx || !ctx.overrideName) {
      notify("No hay un consumerOverride activo en esta región.", "warning");
      return;
    }

    if (resetBtn.dataset.confirmPending !== "1") {
      resetBtn.dataset.confirmPending = "1";
      resetBtn.textContent = "¿Confirmar restablecimiento?";
      resetConfirmTimer = setTimeout(clearResetOverrideConfirmState, 5000);
      return;
    }

    clearResetOverrideConfirmState();
    resetBtn.disabled = true;
    resetBtn.textContent = "Restableciendo...";

    try {
      const base = typeof API_BASE !== "undefined" ? API_BASE : "";
      const res = await fetch(`${base}/api/billing/quotas/override/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quota_id: quota.id,
          project_id: state.projectId,
          region: ctx.location,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== "success") {
        notify(data.detail || data.message || "No se pudo restablecer el override.", "error");
        return;
      }
      notify(data.message || "Override eliminado; cuota restablecida al valor por defecto.", "success");
      await loadBillingQuotas({ refresh: true });
      await loadQuotaRequests();
      closeQuotaModal();
    } catch (_) {
      notify("Error de conexión al restablecer el override de cuota.", "error");
    } finally {
      resetBtn.disabled = false;
      resetBtn.textContent = "↺ Restablecer valor por defecto";
    }
  }

  function renderQuotaSubmissionResult(rec) {
    const form = document.getElementById("quota-increase-form");
    const box = document.getElementById("quota-modal-result");
    if (!box || !rec) return;
    if (form) form.style.display = "none";

    const st = REQUEST_STATUS_META[rec.status] || { label: rec.status, cls: "q-badge-zero" };
    box.replaceChildren();
    box.style.display = "flex";

    box.appendChild(
      el("div", { className: "qm-res-banner" }, [
        el("div", { className: "qm-res-top" }, [
          el("span", { className: `q-status-pill ${st.cls}`, text: st.label }),
          el("code", { className: "qm-res-id", text: rec.request_id }),
        ]),
        el("div", { className: "qm-res-msg", text: rec.message }),
        rec.note ? el("p", { className: "qm-res-note", text: rec.note }) : null,
        el("div", { className: "qm-res-diff" }, [
          el("span", { text: `${rec.quota_name} (${rec.region}): ` }),
          el("strong", { text: `${rec.previous_limit_formatted} → ${rec.requested_limit_formatted}` }),
        ]),
      ])
    );

    if (rec.terraform_snippet) {
      box.appendChild(
        el("div", { className: "qd-section" }, [
          el("div", { className: "qd-iac-header" }, [
            el("span", { className: "qd-section-title", text: "Terraform IaC (GitOps)" }),
            el("button", {
              type: "button",
              className: "q-btn-ghost q-btn-sm",
              onClick: () => copyText(rec.terraform_snippet, "Terraform HCL copiado"),
            }, [svgIcon("copy", 12), el("span", { text: "Copiar HCL" })]),
          ]),
          el("pre", { className: "qd-code-pre", text: rec.terraform_snippet }),
        ])
      );
    }

    if (rec.gcloud_command) {
      box.appendChild(
        el("div", { className: "qd-section" }, [
          el("div", { className: "qd-iac-header" }, [
            el("span", { className: "qd-section-title", text: "Comando gcloud CLI" }),
            el("button", {
              type: "button",
              className: "q-btn-ghost q-btn-sm",
              onClick: () => copyText(rec.gcloud_command, "Comando gcloud copiado"),
            }, [svgIcon("copy", 12), el("span", { text: "Copiar" })]),
          ]),
          el("pre", { className: "qd-code-pre", text: rec.gcloud_command }),
        ])
      );
    }

    box.appendChild(
      el("div", { className: "qm-res-actions" }, [
        el(
          "a",
          {
            className: "btn-secondary q-btn-inline-icon",
            href: safeConsoleUrl(rec.console_url, rec.project_id || state.projectId),
            target: "_blank",
            rel: "noopener noreferrer",
          },
          [el("span", { text: "Cloud Console" }), svgIcon("external", 13)]
        ),
        el("div", { style: { display: "flex", gap: "0.5rem" } }, [
          el("button", {
            type: "button",
            className: "btn-secondary",
            text: "Ver historial",
            onClick: () => {
              closeQuotaModal();
              setQuotasSubTab("requests");
            },
          }),
          el("button", {
            type: "button",
            className: "btn-primary",
            text: "Listo",
            onClick: closeQuotaModal,
          }),
        ]),
      ])
    );
  }

  // ---------------------------------------------------------------------------
  // CSV Export (with spreadsheet formula-injection neutralization)
  // ---------------------------------------------------------------------------
  function exportQuotasCSV() {
    const items = getFilteredQuotas();
    if (!items.length) {
      notify("No hay cuotas filtradas para exportar.", "warning");
      return;
    }

    const headers = [
      "project_id",
      "service",
      "api_service",
      "quota_id",
      "display_name",
      "metric",
      "region",
      "scope",
      "quota_type",
      "current_usage",
      "usage_formatted",
      "limit",
      "limit_formatted",
      "usage_pct",
      "exceeded_count",
      "status",
      "is_fixed",
      "source",
    ];
    const rows = [headers.join(",")];
    items.forEach((q) => {
      rows.push(
        [
          state.projectId,
          q.service,
          q.api_service,
          q.quota_id,
          q.name,
          q.metric,
          q.region,
          q.scope,
          q.quota_type,
          q.current_usage === null || q.current_usage === undefined ? "" : q.current_usage,
          q.usage_formatted || "Sin dato",
          q.is_unlimited ? "UNLIMITED" : q.limit,
          q.limit_formatted,
          q.usage_pct === null || q.usage_pct === undefined ? "" : q.usage_pct,
          q.exceeded_count || 0,
          q.status,
          Boolean(q.is_fixed),
          q.source,
        ]
          .map(sanitizeCsvCell)
          .join(",")
      );
    });

    const blob = new Blob(["\uFEFF" + rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `gcp_quotas_${state.projectId || "project"}_${state.window}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`Exportadas ${items.length} cuotas a CSV`, "success");
  }

  // Backward-compatible global bindings for inline handlers / auth.js
  window.initQuotas = initQuotas;
  window.refreshQuotasLive = refreshQuotasLive;
  window.setQuotasSubTab = setQuotasSubTab;
  window.setQuotasViewMode = setQuotasViewMode;
  window.resetQuotasFilters = resetQuotasFilters;
  window.exportQuotasCSV = exportQuotasCSV;
  window.openQuotaModal = openQuotaModal;
  window.closeQuotaModal = closeQuotaModal;
  window.closeQuotaDetailModal = closeQuotaDetailModal;
  window.setQuotaModalMode = setQuotaModalMode;
  window.resetCurrentQuotaOverride = resetCurrentQuotaOverride;
  window.applyQuotaPreset = applyQuotaPreset;
  window.submitQuotaIncreaseForm = submitQuotaIncreaseForm;
  window.setQuotasFilter = function (serviceKey) {
    state.serviceFilter = serviceKey || "all";
    state.page = 1;
    renderQuotasAll();
  };
})();
