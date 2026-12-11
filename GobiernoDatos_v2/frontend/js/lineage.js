/**
 * End-to-End Data Lineage & Impact Analysis UI Controller
 * Renders Google Cloud + Pastel SVG lineage graphs from real BigQuery history.
 * Uses pure DOM/SVG APIs (zero innerHTML) for XSS safety.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

let currentLineageData = null;
let currentImpactResult = null;
let lineageRequestSeq = 0;
let lineageResizeTimer = null;

function initLineage() {
  loadLineageSelector();
  if (!window.__lineageResizeBound) {
    window.__lineageResizeBound = true;
    window.addEventListener("resize", () => {
      clearTimeout(lineageResizeTimer);
      lineageResizeTimer = setTimeout(() => {
        const pane = document.getElementById("pane-lineage");
        if (pane && pane.classList.contains("active") && currentLineageData) {
          renderLineageDiagram(currentLineageData, currentImpactResult);
        }
      }, 150);
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeSchemaImpactModal();
      }
    });
  }
}

async function loadLineageSelector(preferredAssetId = null) {
  const selectEl = document.getElementById("lineage-asset-select");
  if (!selectEl) return;

  try {
    const rawAssets = typeof getCachedCatalogAssets === "function"
      ? await getCachedCatalogAssets(true)
      : (await (await fetch(`${API_BASE}/api/catalog/assets`)).json()).data || [];

    const activeProj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";
    const assets = [...rawAssets]
      .filter((a) => {
        const c = (a.cloud || "").toUpperCase();
        return c !== "AWS" && c !== "AZURE";
      })
      .sort((a, b) => {
        const aHost = (a.project_or_db === activeProj || a.project_id === activeProj) ? 0 : 1;
        const bHost = (b.project_or_db === activeProj || b.project_id === activeProj) ? 0 : 1;
        if (aHost !== bHost) return aHost - bHost;
        const aMedallion = (a.dataset || "").includes("governed") || (a.dataset || "").includes("lab02") ? 0 : 1;
        const bMedallion = (b.dataset || "").includes("governed") || (b.dataset || "").includes("lab02") ? 0 : 1;
        if (aMedallion !== bMedallion) return aMedallion - bMedallion;
        return (a.cloud === "GCP" ? 0 : 1) - (b.cloud === "GCP" ? 0 : 1);
      })
      .slice(0, 120);

    const previousVal = preferredAssetId || selectEl.value;
    selectEl.replaceChildren();

    assets.forEach((asset) => {
      const opt = document.createElement("option");
      opt.value = asset.id || "";
      const proj = asset.project_or_db || asset.project_id || asset.cloud || "GCP";
      const ds = asset.dataset ? `${asset.dataset}.` : "";
      const tbl = asset.table_name || asset.name || asset.id;
      opt.textContent = `[${proj}] ${ds}${tbl}`;
      selectEl.appendChild(opt);
    });

    if (assets.length > 0) {
      const exists = assets.some((a) => a.id === previousVal);
      const preferredDefault = assets.find(
        (a) =>
          (a.project_or_db === activeProj || a.project_id === activeProj) &&
          ((a.dataset === "governed_data_curated" && a.table_name === "customer") ||
           (a.dataset === "lab02_gold_governed" && a.table_name === "clientes_desidentificados_sdp"))
      ) || assets[0];

      const targetId = exists ? previousVal : preferredDefault.id;
      selectEl.value = targetId;
      await fetchAndRenderLineage(targetId, { switchTab: false, refresh: false });
    } else {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "(Sin tablas sincronizadas — Conecta una fuente en Discovery)";
      selectEl.appendChild(opt);
      currentLineageData = null;
      renderEmptyLineageState("Sin fuentes sincronizadas. Ve a Conectores & Discovery para conectar GCP BigQuery o MySQL/PostgreSQL y visualizar el linaje de tus tablas sincronizadas.");
    }
  } catch (err) {
    console.error("Error loading lineage selector", err);
    renderEmptyLineageState("No se pudo cargar el listado de activos.");
  }
}

function activateLineagePane() {
  const pane = document.getElementById("pane-lineage");
  if (pane && pane.classList.contains("active")) return;

  const sidebarBtn = document.querySelector('[data-pane="pane-lineage"]');
  if (typeof switchWorkspaceTab === "function") {
    switchWorkspaceTab("pane-lineage", sidebarBtn);
    return;
  }
  if (sidebarBtn) {
    sidebarBtn.click();
    return;
  }
  const legacyTabBtn = document.querySelector('[data-target="lineage-tab"]');
  if (legacyTabBtn && !legacyTabBtn.classList.contains("active")) {
    legacyTabBtn.click();
  }
}

async function fetchAndRenderLineage(assetId, options = {}) {
  const { switchTab = false, refresh = false } = options;
  const selectEl = document.getElementById("lineage-asset-select");
  const resolvedId = assetId || (selectEl ? selectEl.value : "");
  if (!resolvedId) return;

  if (switchTab) {
    activateLineagePane();
  }
  if (selectEl) {
    selectEl.value = resolvedId;
  }

  const reqSeq = ++lineageRequestSeq;
  currentImpactResult = null;
  clearImpactResultsPanel();
  renderLineageLoadingState(refresh ? "Actualizando historial de BigQuery..." : "Consultando linaje en el historial de BigQuery...");

  try {
    const querySuffix = refresh ? "?refresh=true" : "";
    const res = await fetch(`${API_BASE}/api/lineage/${encodeURIComponent(resolvedId)}${querySuffix}`);
    const data = await res.json();

    if (reqSeq !== lineageRequestSeq) return;

    if (res.ok && data.status === "success" && data.data) {
      currentLineageData = data.data;
      updateLineageHeaderMeta(data.data);
      renderLineageDiagram(data.data, null);
      if (refresh && typeof showToast === "function") {
        showToast("Linaje actualizado desde el historial de BigQuery.", "success");
      }
    } else {
      renderEmptyLineageState("No se encontró información de linaje para el activo seleccionado.");
    }
  } catch (err) {
    if (reqSeq !== lineageRequestSeq) return;
    console.error("Error fetching lineage");
    renderEmptyLineageState("Error de conexión al consultar el linaje del activo.");
  }
}

async function viewLineageForAsset(assetId, switchTab = true) {
  await fetchAndRenderLineage(assetId, { switchTab, refresh: false });
}

async function renderLineageForAsset(assetId) {
  await fetchAndRenderLineage(assetId, { switchTab: false, refresh: false });
}

async function refreshCurrentLineage() {
  const selectEl = document.getElementById("lineage-asset-select");
  const assetId = (selectEl && selectEl.value) || (currentLineageData && currentLineageData.asset_id);
  if (!assetId) {
    await loadLineageSelector();
    return;
  }
  await fetchAndRenderLineage(assetId, { switchTab: false, refresh: true });
}

function renderCurrentLineage() {
  if (currentLineageData) {
    requestAnimationFrame(() => {
      updateLineageHeaderMeta(currentLineageData);
      renderLineageDiagram(currentLineageData, currentImpactResult);
    });
  } else {
    loadLineageSelector();
  }
}

function updateLineageHeaderMeta(lineage) {
  const pillEl = document.getElementById("lineage-project-pill");
  const pillTextEl = document.getElementById("lineage-project-pill-text");
  if (pillEl && pillTextEl) {
    const proj = lineage.project_id || "";
    if (proj) {
      pillTextEl.textContent = proj;
      pillEl.style.display = "inline-flex";
    } else {
      pillEl.style.display = "none";
    }
  }

  const metaEl = document.getElementById("lineage-canvas-meta");
  if (metaEl) {
    metaEl.replaceChildren();

    const badge = document.createElement("span");
    const isWarn = lineage.lineage_source === "bigquery_unavailable";
    badge.className = isWarn ? "lineage-source-badge source-warn" : "lineage-source-badge";
    badge.textContent = lineage.lineage_source_label || "Historial de BigQuery";
    metaEl.appendChild(badge);

    const hint = document.createElement("span");
    const days = lineage.lookback_days || 180;
    const isBq = (lineage.cloud || "").toUpperCase() === "GCP" && (lineage.service || "").toLowerCase().includes("bigquery");
    hint.textContent = isBq
      ? `Ventana: últimos ${days} días · Pasa el cursor sobre un nodo para ver detalles`
      : "Dependencias registradas en el catálogo multi-cloud";
    metaEl.appendChild(hint);
  }
}

function renderLineageLoadingState(message) {
  const container = document.getElementById("lineage-svg-container");
  if (!container) return;
  container.replaceChildren();

  const wrap = document.createElement("div");
  wrap.className = "lineage-loading-state";

  const spinner = document.createElement("div");
  spinner.className = "lineage-spinner";

  const label = document.createElement("span");
  label.textContent = message;

  wrap.appendChild(spinner);
  wrap.appendChild(label);
  container.appendChild(wrap);
}

function renderEmptyLineageState(message) {
  const container = document.getElementById("lineage-svg-container");
  if (container) {
    container.replaceChildren();
    const wrap = document.createElement("div");
    wrap.className = "lineage-loading-state";
    const text = document.createElement("span");
    text.textContent = message;
    wrap.appendChild(text);
    container.appendChild(wrap);
  }

  const summaryEl = document.getElementById("lineage-impact-summary");
  if (summaryEl) {
    summaryEl.replaceChildren();
  }
}

function svgEl(tag, attrs = {}, textContent = null) {
  const el = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v !== null && v !== undefined) {
      el.setAttribute(k, String(v));
    }
  });
  if (textContent !== null && textContent !== undefined) {
    el.textContent = String(textContent);
  }
  return el;
}

function formatQualityScore(score) {
  if (score === null || score === undefined || Number.isNaN(Number(score))) {
    return "Sin evaluar";
  }
  const num = Number(score);
  return Number.isInteger(num) ? `${num}%` : `${num.toFixed(1).replace(/\.0$/, "")}%`;
}

function formatRiskColor(riskLevel) {
  const lower = String(riskLevel || "").toLowerCase();
  if (lower.includes("crítico") || lower.includes("critico") || lower.includes("alto")) {
    return "#c5221f";
  }
  if (lower.includes("medio")) {
    return "#b06000";
  }
  return "#137333";
}

function formatLastRun(isoStr) {
  if (!isoStr) return "";
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return String(isoStr);
  return dt.toLocaleString("es-ES", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildNodeTooltip(node, roleLabel) {
  const parts = [`${roleLabel}: ${node.label || ""}`];
  if (node.subtext) parts.push(node.subtext);
  if (node.transformation) parts.push(`Operación: ${node.transformation}`);
  if (node.job_count) {
    const jWord = node.job_count === 1 ? "ejecución" : "ejecuciones";
    parts.push(`Historial: ${node.job_count} ${jWord}`);
  }
  if (node.last_run) parts.push(`Última ejecución: ${formatLastRun(node.last_run)}`);
  if (node.catalog_asset_id) parts.push("Clic para inspeccionar el linaje de este activo");
  return parts.join("\n");
}

function renderLineageDiagram(lineage, impactResult = null) {
  const container = document.getElementById("lineage-svg-container");
  if (!container) return;

  const nodes = lineage.nodes || [];
  const upstreamNodes = nodes.filter((n) => n.type === "upstream");
  const centralNode = nodes.find((n) => n.type === "central") || {
    id: "central",
    label: lineage.asset_name || "",
    subtext: `[${lineage.cloud || "GCP"} / ${lineage.service || "BigQuery"}] ${lineage.table_name || ""}`,
    quality_score: null,
    risk_level: "Sin inspeccionar",
  };
  const downstreamNodes = nodes.filter((n) => n.type === "downstream");

  const hasUp = upstreamNodes.length > 0;
  const hasDown = downstreamNodes.length > 0;

  const measuredWidth = container.clientWidth || 1020;
  const width = Math.max(measuredWidth, hasUp && hasDown ? 980 : 840);
  const maxSideCount = Math.max(upstreamNodes.length, downstreamNodes.length, 1);
  const height = Math.max(390, maxSideCount * 108 + 90);

  const upW = 236;
  const upH = 82;
  const centW = 290;
  const centH = 122;
  const downW = 236;
  const downH = 82;

  let upCenterX;
  let centCenterX;
  let downCenterX;

  if (hasUp && !hasDown) {
    // Matches clean two-node composition: ORIGEN on left, ACTIVO SELECCIONADO centered
    const gap = Math.min(165, Math.max(95, Math.round(width * 0.13)));
    centCenterX = Math.max(upW + gap + centW / 2 + 36, Math.round(width * 0.54));
    upCenterX = centCenterX - centW / 2 - gap - upW / 2;
    downCenterX = width - downW / 2 - 36;
  } else if (!hasUp && hasDown) {
    const gap = Math.min(165, Math.max(95, Math.round(width * 0.13)));
    centCenterX = Math.min(width - downW - gap - centW / 2 - 36, Math.round(width * 0.42));
    downCenterX = centCenterX + centW / 2 + gap + downW / 2;
    upCenterX = upW / 2 + 36;
  } else if (hasUp && hasDown) {
    centCenterX = Math.round(width * 0.5);
    upCenterX = Math.max(upW / 2 + 28, Math.round(width * 0.165));
    downCenterX = Math.min(width - downW / 2 - 28, Math.round(width * 0.835));
  } else {
    centCenterX = Math.round(width * 0.5);
    upCenterX = upW / 2 + 36;
    downCenterX = width - downW / 2 - 36;
  }

  const centralY = Math.round(height / 2);

  const upPositions = upstreamNodes.map((node, i) => ({
    x: upCenterX,
    y: Math.round(((i + 1) * height) / (upstreamNodes.length + 1)),
    data: node,
  }));

  const downPositions = downstreamNodes.map((node, i) => ({
    x: downCenterX,
    y: Math.round(((i + 1) * height) / (downstreamNodes.length + 1)),
    data: node,
  }));

  const impactedNodeIds = new Set(
    (impactResult && Array.isArray(impactResult.impacted_consumers)
      ? impactResult.impacted_consumers
      : []
    )
      .map((item) => item.node_id)
      .filter(Boolean)
  );

  const svg = svgEl("svg", {
    id: "lineage-graph-svg",
    class: "lineage-svg",
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": `Grafo de linaje de datos para ${lineage.asset_name || "activo"}`,
  });

  // <defs>: drop shadows, light grid pattern, arrowhead markers
  const defs = svgEl("defs");

  const cardShadow = svgEl("filter", {
    id: "lineageCardShadow",
    x: "-15%",
    y: "-20%",
    width: "130%",
    height: "150%",
  });
  cardShadow.appendChild(
    svgEl("feDropShadow", {
      dx: "0",
      dy: "4",
      stdDeviation: "6",
      "flood-color": "#1a73e8",
      "flood-opacity": "0.08",
    })
  );
  defs.appendChild(cardShadow);

  const centralShadow = svgEl("filter", {
    id: "lineageCentralShadow",
    x: "-15%",
    y: "-20%",
    width: "130%",
    height: "150%",
  });
  centralShadow.appendChild(
    svgEl("feDropShadow", {
      dx: "0",
      dy: "6",
      stdDeviation: "10",
      "flood-color": "#4285F4",
      "flood-opacity": "0.14",
    })
  );
  defs.appendChild(centralShadow);

  const makeArrowMarker = (id, fill) => {
    const marker = svgEl("marker", {
      id,
      viewBox: "0 0 10 10",
      refX: "8.5",
      refY: "5",
      markerWidth: "7",
      markerHeight: "7",
      orient: "auto-start-reverse",
    });
    marker.appendChild(svgEl("path", { d: "M 0 1.2 L 9 5 L 0 8.8 z", fill }));
    return marker;
  };
  defs.appendChild(makeArrowMarker("lineage-arrow-up", "#4285F4"));
  defs.appendChild(makeArrowMarker("lineage-arrow-down", "#34A853"));
  defs.appendChild(makeArrowMarker("lineage-arrow-impact", "#EA4335"));

  const gridPattern = svgEl("pattern", {
    id: "lineageGridPattern",
    width: "32",
    height: "32",
    patternUnits: "userSpaceOnUse",
  });
  gridPattern.appendChild(
    svgEl("path", {
      d: "M 32 0 L 0 0 0 32",
      fill: "none",
      stroke: "#f1f5f9",
      "stroke-width": "1",
    })
  );
  defs.appendChild(gridPattern);
  svg.appendChild(defs);

  // Canvas background + pastel grid
  svg.appendChild(svgEl("rect", { width, height, fill: "#ffffff", rx: "8" }));
  svg.appendChild(svgEl("rect", { width, height, fill: "url(#lineageGridPattern)", rx: "8" }));

  // Edges Layer
  const edgesGroup = svgEl("g", { class: "lineage-edges" });

  upPositions.forEach((up) => {
    const startX = up.x + upW / 2;
    const startY = up.y;
    const endX = centCenterX - centW / 2 - 2;
    const endY = centralY;
    const midX = Math.round((startX + endX) / 2);
    const d =
      Math.abs(startY - endY) < 2
        ? `M ${startX} ${startY} L ${endX} ${endY}`
        : `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;

    const path = svgEl("path", {
      d,
      fill: "none",
      stroke: "#669df6",
      "stroke-width": "2.2",
      "stroke-dasharray": "6 5",
      "marker-end": "url(#lineage-arrow-up)",
    });
    path.appendChild(svgEl("title", {}, `${up.data.label} → ${centralNode.label} (${up.data.transformation || "BigQuery"})`));
    edgesGroup.appendChild(path);
  });

  downPositions.forEach((down) => {
    const isImpacted = impactedNodeIds.has(down.data.id);
    const startX = centCenterX + centW / 2;
    const startY = centralY;
    const endX = down.x - downW / 2 - 2;
    const endY = down.y;
    const midX = Math.round((startX + endX) / 2);
    const d =
      Math.abs(startY - endY) < 2
        ? `M ${startX} ${startY} L ${endX} ${endY}`
        : `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;

    const path = svgEl("path", {
      d,
      fill: "none",
      stroke: isImpacted ? "#EA4335" : "#5bb974",
      "stroke-width": isImpacted ? "2.6" : "2.2",
      "marker-end": isImpacted ? "url(#lineage-arrow-impact)" : "url(#lineage-arrow-down)",
    });
    path.appendChild(svgEl("title", {}, `${centralNode.label} → ${down.data.label} (${down.data.transformation || "Consumo"})`));
    edgesGroup.appendChild(path);
  });

  svg.appendChild(edgesGroup);

  // Upstream Nodes (ORIGEN)
  const upGroup = svgEl("g", { class: "lineage-nodes-upstream" });
  upPositions.forEach((pos) => {
    const node = pos.data;
    const g = svgEl("g", {
      transform: `translate(${Math.round(pos.x - upW / 2)}, ${Math.round(pos.y - upH / 2)})`,
      filter: "url(#lineageCardShadow)",
      class: node.catalog_asset_id ? "lineage-node-clickable" : "lineage-node",
    });

    g.appendChild(
      svgEl("rect", {
        class: "lineage-node-rect",
        width: upW,
        height: upH,
        rx: "12",
        fill: "#ffffff",
        stroke: "#4285F4",
        "stroke-width": "1.6",
      })
    );
    g.appendChild(
      svgEl(
        "text",
        {
          x: "16",
          y: "26",
          fill: "#1a73e8",
          "font-size": "10.5",
          "font-weight": "700",
          "letter-spacing": "0.06em",
        },
        "ORIGEN"
      )
    );
    g.appendChild(
      svgEl(
        "text",
        {
          x: "16",
          y: "48",
          fill: "#0f172a",
          "font-size": "13.5",
          "font-weight": "700",
        },
        truncateStr(node.label || "", 26)
      )
    );
    g.appendChild(
      svgEl(
        "text",
        {
          x: "16",
          y: "67",
          fill: "#64748b",
          "font-size": "11",
          "font-weight": "500",
        },
        truncateStr(node.subtext || "GCP / BigQuery", 31)
      )
    );
    g.appendChild(svgEl("title", {}, buildNodeTooltip(node, "ORIGEN")));

    if (node.catalog_asset_id) {
      g.addEventListener("click", () => {
        fetchAndRenderLineage(node.catalog_asset_id, { switchTab: false, refresh: false });
      });
    }
    upGroup.appendChild(g);
  });
  svg.appendChild(upGroup);

  // Central Node (ACTIVO SELECCIONADO)
  const centralGroup = svgEl("g", {
    class: "lineage-node-central",
    transform: `translate(${Math.round(centCenterX - centW / 2)}, ${Math.round(centralY - centH / 2)})`,
    filter: "url(#lineageCentralShadow)",
  });
  centralGroup.appendChild(
    svgEl("rect", {
      width: centW,
      height: centH,
      rx: "14",
      fill: "#e8f0fe",
      stroke: "#4285F4",
      "stroke-width": "2.2",
    })
  );
  centralGroup.appendChild(
    svgEl(
      "text",
      {
        x: "18",
        y: "29",
        fill: "#1a73e8",
        "font-size": "10.5",
        "font-weight": "700",
        "letter-spacing": "0.06em",
      },
      "ACTIVO SELECCIONADO"
    )
  );
  centralGroup.appendChild(
    svgEl(
      "text",
      {
        x: "18",
        y: "56",
        fill: "#0f172a",
        "font-size": "15",
        "font-weight": "700",
      },
      truncateStr(centralNode.label || "", 27)
    )
  );
  centralGroup.appendChild(
    svgEl(
      "text",
      {
        x: "18",
        y: "79",
        fill: "#64748b",
        "font-size": "11.5",
        "font-weight": "500",
      },
      truncateStr(centralNode.subtext || "", 36)
    )
  );
  const qualityText = formatQualityScore(centralNode.quality_score);
  const riskText = centralNode.risk_level || "Sin inspeccionar";
  centralGroup.appendChild(
    svgEl(
      "text",
      {
        x: "18",
        y: "103",
        fill: formatRiskColor(riskText),
        "font-size": "11.5",
        "font-weight": "600",
      },
      truncateStr(`Calidad ${qualityText} · Riesgo ${riskText}`, 38)
    )
  );
  centralGroup.appendChild(
    svgEl(
      "title",
      {},
      `ACTIVO SELECCIONADO: ${centralNode.label || ""}\n${centralNode.subtext || ""}\nCalidad: ${qualityText} | Riesgo: ${riskText}`
    )
  );
  svg.appendChild(centralGroup);

  // Downstream Nodes (CONSUMIDOR)
  const downGroup = svgEl("g", { class: "lineage-nodes-downstream" });
  downPositions.forEach((pos) => {
    const node = pos.data;
    const isImpacted = impactedNodeIds.has(node.id);
    const g = svgEl("g", {
      transform: `translate(${Math.round(pos.x - downW / 2)}, ${Math.round(pos.y - downH / 2)})`,
      filter: "url(#lineageCardShadow)",
      class: node.catalog_asset_id ? "lineage-node-clickable" : "lineage-node",
    });

    g.appendChild(
      svgEl("rect", {
        class: "lineage-node-rect",
        width: downW,
        height: downH,
        rx: "12",
        fill: isImpacted ? "#fce8e6" : "#ffffff",
        stroke: isImpacted ? "#EA4335" : "#34A853",
        "stroke-width": isImpacted ? "2.1" : "1.6",
      })
    );
    g.appendChild(
      svgEl(
        "text",
        {
          x: "16",
          y: "26",
          fill: isImpacted ? "#c5221f" : "#137333",
          "font-size": "10.5",
          "font-weight": "700",
          "letter-spacing": "0.06em",
        },
        isImpacted ? "CONSUMIDOR · IMPACTADO" : "CONSUMIDOR"
      )
    );
    g.appendChild(
      svgEl(
        "text",
        {
          x: "16",
          y: "48",
          fill: "#0f172a",
          "font-size": "13.5",
          "font-weight": "700",
        },
        truncateStr(node.label || "", 26)
      )
    );
    g.appendChild(
      svgEl(
        "text",
        {
          x: "16",
          y: "67",
          fill: "#64748b",
          "font-size": "11",
          "font-weight": "500",
        },
        truncateStr(node.subtext || "GCP / BigQuery", 31)
      )
    );
    g.appendChild(svgEl("title", {}, buildNodeTooltip(node, "CONSUMIDOR")));

    if (node.catalog_asset_id) {
      g.addEventListener("click", () => {
        fetchAndRenderLineage(node.catalog_asset_id, { switchTab: false, refresh: false });
      });
    }
    downGroup.appendChild(g);
  });
  svg.appendChild(downGroup);

  // Subtle caption when isolated (0 origins and 0 consumers)
  if (!hasUp && !hasDown) {
    svg.appendChild(
      svgEl(
        "text",
        {
          x: centCenterX,
          y: centralY + centH / 2 + 34,
          "text-anchor": "middle",
          fill: "#64748b",
          "font-size": "12",
          "font-weight": "500",
        },
        "Sin orígenes ni consumidores detectados en el historial de BigQuery para esta ventana."
      )
    );
  }

  container.replaceChildren(svg);
  renderLineageSummary(lineage);
}

function renderLineageSummary(lineage) {
  const impactSummaryEl = document.getElementById("lineage-impact-summary");
  if (!impactSummaryEl) return;

  const upCount = Number(lineage.upstream_count || 0);
  const downCount = Number(lineage.downstream_count || 0);
  const upWord = upCount === 1 ? "origen" : "orígenes";
  const downWord = downCount === 1 ? "consumidor" : "consumidores";

  const box = document.createElement("div");
  box.className = "lineage-summary-box";

  const title = document.createElement("div");
  title.className = "lineage-summary-title";
  title.textContent = "Linaje y dependencias";

  const p = document.createElement("p");
  p.className = "lineage-summary-text";

  const strongName = document.createElement("strong");
  strongName.textContent = lineage.asset_name || lineage.table_name || "";

  const strongUp = document.createElement("strong");
  strongUp.textContent = String(upCount);

  const strongDown = document.createElement("strong");
  strongDown.textContent = String(downCount);

  p.appendChild(strongName);
  p.appendChild(document.createTextNode(" se alimenta de "));
  p.appendChild(strongUp);
  p.appendChild(document.createTextNode(` ${upWord} y alimenta a `));
  p.appendChild(strongDown);
  p.appendChild(document.createTextNode(` ${downWord}. Un cambio de esquema aquí impacta a todos ellos.`));

  box.appendChild(title);
  box.appendChild(p);

  if (lineage.warning) {
    const warn = document.createElement("div");
    warn.className = "lineage-warning-note";
    warn.textContent = lineage.warning;
    box.appendChild(warn);
  }

  impactSummaryEl.replaceChildren(box);
}

function exportLineageSvg() {
  const liveSvg = document.getElementById("lineage-graph-svg");
  if (!liveSvg) {
    if (typeof showToast === "function") {
      showToast("No hay un grafo de linaje cargado para exportar.", "warning");
    }
    return;
  }

  const clone = liveSvg.cloneNode(true);
  clone.setAttribute("xmlns", SVG_NS);
  clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");

  const viewBox = (clone.getAttribute("viewBox") || "0 0 960 400").split(/\s+/);
  if (viewBox.length === 4) {
    clone.setAttribute("width", viewBox[2]);
    clone.setAttribute("height", viewBox[3]);
  }
  clone.setAttribute(
    "style",
    "font-family: 'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #ffffff;"
  );

  const serializer = new XMLSerializer();
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
  const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const rawName = (currentLineageData && (currentLineageData.table_name || currentLineageData.asset_id)) || "grafo";
  const safeName = String(rawName).replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^_+|_+$/g, "") || "grafo";

  const link = document.createElement("a");
  link.href = url;
  link.download = `linaje_${safeName}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  if (typeof showToast === "function") {
    showToast(`Grafo exportado como linaje_${safeName}.svg`, "success");
  }
}

function openSchemaImpactModal() {
  if (!currentLineageData) {
    if (typeof showToast === "function") {
      showToast("Selecciona primero un activo para simular un cambio de esquema.", "warning");
    }
    return;
  }

  let backdrop = document.getElementById("lineage-impact-modal");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "lineage-impact-modal";
    backdrop.className = "lineage-modal-backdrop";
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeSchemaImpactModal();
    });
    document.body.appendChild(backdrop);
  }

  const card = document.createElement("div");
  card.className = "lineage-modal-card";

  // Header
  const header = document.createElement("div");
  header.style.display = "flex";
  header.style.justifyContent = "space-between";
  header.style.alignItems = "flex-start";
  header.style.borderBottom = "1px solid var(--border-light)";
  header.style.paddingBottom = "0.75rem";

  const titleWrap = document.createElement("div");
  const h3 = document.createElement("h3");
  h3.textContent = "Simular cambio de esquema";
  h3.style.fontSize = "1.05rem";
  h3.style.fontWeight = "700";
  h3.style.margin = "0";
  h3.style.color = "var(--text-main)";

  const sub = document.createElement("div");
  sub.textContent = `Activo: ${currentLineageData.asset_name || currentLineageData.table_name}`;
  sub.style.fontSize = "0.78rem";
  sub.style.color = "var(--text-muted)";
  sub.style.marginTop = "0.15rem";

  titleWrap.appendChild(h3);
  titleWrap.appendChild(sub);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.textContent = "×";
  closeBtn.setAttribute("aria-label", "Cerrar modal");
  closeBtn.style.background = "none";
  closeBtn.style.border = "none";
  closeBtn.style.fontSize = "1.4rem";
  closeBtn.style.cursor = "pointer";
  closeBtn.style.color = "var(--text-muted)";
  closeBtn.addEventListener("click", closeSchemaImpactModal);

  header.appendChild(titleWrap);
  header.appendChild(closeBtn);
  card.appendChild(header);

  // Change type select
  const typeGroup = document.createElement("div");
  const typeLabel = document.createElement("label");
  typeLabel.className = "lineage-selector-label";
  typeLabel.textContent = "Tipo de modificación:";
  typeLabel.setAttribute("for", "lineage-change-type");

  const typeSelect = document.createElement("select");
  typeSelect.id = "lineage-change-type";
  typeSelect.className = "form-input";
  typeSelect.style.width = "100%";
  typeSelect.style.marginTop = "0.3rem";

  [
    { value: "alter_type", label: "Cambiar tipo de dato" },
    { value: "rename_column", label: "Renombrar columna" },
    { value: "drop_column", label: "Eliminar columna" },
    { value: "not_null", label: "Agregar restricción NOT NULL" },
  ].forEach((optDef) => {
    const o = document.createElement("option");
    o.value = optDef.value;
    o.textContent = optDef.label;
    typeSelect.appendChild(o);
  });
  typeGroup.appendChild(typeLabel);
  typeGroup.appendChild(typeSelect);
  card.appendChild(typeGroup);

  // Columns selector
  const cols = Array.isArray(currentLineageData.columns) ? currentLineageData.columns : [];
  const colGroup = document.createElement("div");
  const colHeader = document.createElement("div");
  colHeader.style.display = "flex";
  colHeader.style.justifyContent = "space-between";
  colHeader.style.alignItems = "center";
  colHeader.style.marginBottom = "0.35rem";

  const colLabel = document.createElement("span");
  colLabel.className = "lineage-selector-label";
  colLabel.textContent = cols.length > 0
    ? `Columnas afectadas (${cols.length} disponibles):`
    : "Columnas afectadas:";
  colHeader.appendChild(colLabel);
  colGroup.appendChild(colHeader);

  if (cols.length > 0) {
    const grid = document.createElement("div");
    grid.className = "lineage-columns-grid";
    cols.forEach((col, idx) => {
      const itemLabel = document.createElement("label");
      itemLabel.className = "lineage-col-checkbox";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "lineage-sim-col-cb";
      cb.value = col.name;
      if (idx < Math.min(3, cols.length)) cb.checked = true;

      const txt = document.createElement("span");
      txt.textContent = `${col.name}`;
      txt.title = `${col.name} (${col.type || ""})`;
      txt.style.overflow = "hidden";
      txt.style.textOverflow = "ellipsis";
      txt.style.whiteSpace = "nowrap";

      itemLabel.appendChild(cb);
      itemLabel.appendChild(txt);
      grid.appendChild(itemLabel);
    });
    colGroup.appendChild(grid);
  }

  const customInput = document.createElement("input");
  customInput.type = "text";
  customInput.id = "lineage-custom-columns";
  customInput.className = "form-input";
  customInput.style.width = "100%";
  customInput.style.marginTop = "0.45rem";
  customInput.placeholder = cols.length > 0
    ? "Columnas adicionales (opcional, separadas por coma)"
    : "Ej: id_producto, precio_unitario";
  colGroup.appendChild(customInput);
  card.appendChild(colGroup);

  // Actions
  const actions = document.createElement("div");
  actions.style.display = "flex";
  actions.style.justifyContent = "flex-end";
  actions.style.gap = "0.5rem";
  actions.style.borderTop = "1px solid var(--border-light)";
  actions.style.paddingTop = "0.85rem";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn-secondary";
  cancelBtn.textContent = "Cancelar";
  cancelBtn.addEventListener("click", closeSchemaImpactModal);

  const runBtn = document.createElement("button");
  runBtn.type = "button";
  runBtn.className = "btn-primary";
  runBtn.textContent = "Ejecutar simulación";
  runBtn.addEventListener("click", async () => {
    const selected = Array.from(card.querySelectorAll(".lineage-sim-col-cb:checked")).map((c) => c.value);
    const extra = customInput.value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const allCols = [...new Set([...selected, ...extra])];
    const changeType = typeSelect.value;
    closeSchemaImpactModal();
    await executeImpactSimulation(currentLineageData.asset_id, allCols, changeType);
  });

  actions.appendChild(cancelBtn);
  actions.appendChild(runBtn);
  card.appendChild(actions);

  backdrop.replaceChildren(card);
  backdrop.style.display = "flex";
}

function closeSchemaImpactModal() {
  const backdrop = document.getElementById("lineage-impact-modal");
  if (backdrop) backdrop.style.display = "none";
}

async function executeImpactSimulation(assetId, modifiedColumns, changeType = "modify") {
  if (!assetId) return;
  try {
    const res = await fetch(`${API_BASE}/api/lineage/impact_analysis/${encodeURIComponent(assetId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        modified_columns: modifiedColumns,
        change_type: changeType,
      }),
    });
    const data = await res.json();
    if (res.ok && data.status === "success" && data.data) {
      currentImpactResult = data.data;
      if (currentLineageData) {
        renderLineageDiagram(currentLineageData, currentImpactResult);
      }
      renderImpactResultsPanel(data.data);
      if (typeof showToast === "function") {
        const count = data.data.total_downstream_impacted || 0;
        showToast(
          count === 0
            ? "Simulación completada: sin consumidores downstream impactados."
            : `Impacto simulado: ${count} consumidor(es) downstream afectado(s).`,
          count === 0 ? "success" : "info"
        );
      }
    } else if (typeof showToast === "function") {
      showToast("No se pudo ejecutar la simulación de impacto.", "error");
    }
  } catch (err) {
    console.error("Error analyzing schema impact");
    if (typeof showToast === "function") {
      showToast("Error de conexión al simular cambio de esquema.", "error");
    }
  }
}

function clearImpactResultsPanel() {
  const el = document.getElementById("lineage-impact-results");
  if (el) {
    el.replaceChildren();
    el.style.display = "none";
  }
}

function renderImpactResultsPanel(imp) {
  const container = document.getElementById("lineage-impact-results");
  if (!container) return;

  const total = Number(imp.total_downstream_impacted || 0);
  const panel = document.createElement("div");
  panel.className = total === 0 ? "lineage-impact-panel impact-safe" : "lineage-impact-panel impact-alert";

  const header = document.createElement("div");
  header.className = "lineage-impact-header";

  const title = document.createElement("div");
  title.style.fontWeight = "700";
  title.style.fontSize = "0.88rem";
  title.style.color = total === 0 ? "var(--gcp-pastel-green-text)" : "var(--gcp-pastel-red-text)";
  title.textContent = total === 0
    ? "Resultado de simulación: Sin impacto downstream"
    : `Resultado de simulación: ${total} consumidor(es) impactado(s)`;

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "lineage-action-btn";
  clearBtn.style.padding = "0.25rem 0.6rem";
  clearBtn.style.fontSize = "0.74rem";
  clearBtn.textContent = "Ocultar";
  clearBtn.addEventListener("click", () => {
    currentImpactResult = null;
    clearImpactResultsPanel();
    if (currentLineageData) renderLineageDiagram(currentLineageData, null);
  });

  header.appendChild(title);
  header.appendChild(clearBtn);
  panel.appendChild(header);

  const summary = document.createElement("p");
  summary.className = "lineage-summary-text";
  summary.textContent = imp.impact_summary || "";
  panel.appendChild(summary);

  const consumers = Array.isArray(imp.impacted_consumers) ? imp.impacted_consumers : [];
  if (consumers.length > 0) {
    const list = document.createElement("div");
    list.className = "lineage-impact-list";

    consumers.forEach((c) => {
      const lvlRaw = String(c.impact_level || "Medio").toLowerCase();
      const lvlClass = lvlRaw.includes("crítico") || lvlRaw.includes("critico")
        ? "level-critico"
        : lvlRaw.includes("alto")
          ? "level-alto"
          : "level-medio";

      const item = document.createElement("div");
      item.className = `lineage-impact-item ${lvlClass}`;

      const topRow = document.createElement("div");
      topRow.style.display = "flex";
      topRow.style.justifyContent = "space-between";
      topRow.style.alignItems = "center";
      topRow.style.gap = "0.4rem";

      const targetName = document.createElement("strong");
      targetName.style.fontSize = "0.82rem";
      targetName.style.color = "var(--text-main)";
      targetName.textContent = c.target || "";

      const pill = document.createElement("span");
      pill.className = `lineage-level-pill ${lvlClass}`;
      pill.textContent = c.impact_level || "Alto";

      topRow.appendChild(targetName);
      topRow.appendChild(pill);

      const meta = document.createElement("div");
      meta.style.fontSize = "0.74rem";
      meta.style.color = "var(--text-muted)";
      meta.textContent = `${c.dependency_kind || "Directo"} · ${c.subtext || c.type || "GCP / BigQuery"} · ${c.purpose || ""}`;

      const rec = document.createElement("div");
      rec.style.fontSize = "0.75rem";
      rec.style.color = "var(--text-main)";
      rec.textContent = c.recommended_action || "";

      item.appendChild(topRow);
      item.appendChild(meta);
      item.appendChild(rec);
      list.appendChild(item);
    });

    panel.appendChild(list);
  }

  container.replaceChildren(panel);
  container.style.display = "block";
}

function triggerImpactSimulation() {
  openSchemaImpactModal();
}

function triggerSimulateSchemaChange() {
  openSchemaImpactModal();
}

function truncateStr(str, max) {
  if (!str) return "";
  const value = String(str);
  return value.length > max ? `${value.substring(0, max)}...` : value;
}

// Expose global bindings used by inline HTML handlers & other modules
window.initLineage = initLineage;
window.loadLineageSelector = loadLineageSelector;
window.viewLineageForAsset = viewLineageForAsset;
window.renderLineageForAsset = renderLineageForAsset;
window.renderCurrentLineage = renderCurrentLineage;
window.refreshCurrentLineage = refreshCurrentLineage;
window.exportLineageSvg = exportLineageSvg;
window.triggerImpactSimulation = triggerImpactSimulation;
window.triggerSimulateSchemaChange = triggerSimulateSchemaChange;
window.closeSchemaImpactModal = closeSchemaImpactModal;
