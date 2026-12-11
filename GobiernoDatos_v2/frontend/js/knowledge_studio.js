/**
 * Módulo 10 — Knowledge Studio (OKF v0.2)
 * - IIFE aislada: CERO colisiones globales (evita conflictos como const SVG_NS con lineage.js).
 * - CERO uso de DOM raw strings: usa exclusivamente createElement / createElementNS / textContent / replaceChildren.
 * - Flujo visual interactivo L400 "Glossary & PDF: Parsing -> /OKF/glossary" (colores Google Cloud + pasteles).
 */
(() => {
  "use strict";

  const KS_SVG_NS = "http://www.w3.org/2000/svg";

  const KSState = {
    subtab: "pdf_okf",
    pipelineStatus: "idle", // "idle" | "running" | "done" | "error"
    pipelineLabel: "",
    inspectorTab: "okf", // "markdown" | "terms" | "okf" | "docs"
    scanData: null,
    selectedBucket: "",
    bucketObjects: [],
    allGcsScan: null,
    gcsChipsLoaded: false,
    sdpProfileTab: "file",
    documents: [],
    glossaryState: null,
    selectedGlossaryFile: "OKF/glossary.md",
    lastMarkdownPreview: "",
    insights: null,
    insightsFilter: "all",
    selectedNodeId: null,
    selectedEdgeIdx: null,
    nodePositions: {},
    okfBundle: null,
    selectedOkfFile: "bundle/agents.md",
    terraformHcl: "",
    dropzoneBound: false,
  };

  function _apiBase() {
    return typeof API_BASE !== "undefined" ? API_BASE : "";
  }

  function _toast(msg, kind = "info") {
    if (typeof showToast === "function") showToast(msg, kind);
  }

  // Safe DOM element builder
  function ksEl(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "style" && typeof v === "string") {
        node.setAttribute("style", v);
      } else if (k === "className") {
        node.className = String(v);
      } else if (k === "text") {
        node.textContent = String(v);
      } else if (k === "onClick" && typeof v === "function") {
        node.addEventListener("click", v);
      } else if (k === "href") {
        const s = String(v);
        if (s.startsWith("/") || s.startsWith("https://") || s.startsWith("http://")) {
          node.setAttribute("href", s);
        }
      } else if (["type", "value", "placeholder", "title", "target", "rel", "id"].includes(k)) {
        node.setAttribute(k, String(v));
      } else if (k === "disabled") {
        node.disabled = Boolean(v);
      } else if (k.startsWith("data-") || k.startsWith("aria-")) {
        node.setAttribute(k, String(v));
      }
    }
    const list = Array.isArray(children) ? children : [children];
    for (const ch of list) {
      if (ch === null || ch === undefined || ch === false) continue;
      if (typeof ch === "string" || typeof ch === "number") {
        node.appendChild(document.createTextNode(String(ch)));
      } else {
        node.appendChild(ch);
      }
    }
    return node;
  }

  // Safe SVG element builder
  function ksSvg(tag, attrs = {}, children = []) {
    const node = document.createElementNS(KS_SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "onClick" && typeof v === "function") {
        node.addEventListener("click", v);
      } else if (k === "text") {
        node.textContent = String(v);
      } else {
        node.setAttribute(k, String(v));
      }
    }
    const list = Array.isArray(children) ? children : [children];
    for (const ch of list) {
      if (ch === null || ch === undefined || ch === false) continue;
      if (typeof ch === "string" || typeof ch === "number") {
        node.appendChild(document.createTextNode(String(ch)));
      } else {
        node.appendChild(ch);
      }
    }
    return node;
  }

  function ksCopyText(text, label = "Texto") {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => _toast(`📋 Copiado: ${label}`, "success"),
        () => _toast("No se pudo copiar al portapapeles.", "warning")
      );
    }
  }

  function ksFormatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function ksTrunc(str, max) {
    const s = String(str || "");
    return s.length > max ? `${s.slice(0, max - 1)}…` : s;
  }

  function ksColorTokens(color) {
    const map = {
      blue: { bg: "#e8f0fe", border: "#aecbfa", text: "#1a73e8", dot: "#4285F4" },
      green: { bg: "#e6f4ea", border: "#ceead6", text: "#137333", dot: "#34A853" },
      yellow: { bg: "#fef7e0", border: "#feefc3", text: "#b06000", dot: "#FBBC04" },
      red: { bg: "#fce8e6", border: "#fad2cf", text: "#c5221f", dot: "#EA4335" },
      purple: { bg: "#faf5ff", border: "#e9d5ff", text: "#6b21a8", dot: "#9333ea" },
    };
    return map[color] || map.blue;
  }

  function ksScoreBadge(scoreRaw) {
    const u = String(scoreRaw || "UNKNOWN").toUpperCase();
    let bg = "#f1f5f9", border = "#cbd5e1", color = "#475569";
    const label = u.replace("SENSITIVITY_", "").replace("RISK_", "");
    if (u.includes("HIGH")) { bg = "#fce8e6"; border = "#fad2cf"; color = "#c5221f"; }
    else if (u.includes("MODERATE") || u.includes("MEDIUM")) { bg = "#fef7e0"; border = "#feefc3"; color = "#b06000"; }
    else if (u.includes("LOW")) { bg = "#e6f4ea"; border = "#ceead6"; color = "#137333"; }
    return ksEl("span", {
      text: label,
      style: `font-size:0.66rem;font-weight:800;padding:0.12rem 0.48rem;border-radius:999px;background:${bg};color:${color};border:1px solid ${border};white-space:nowrap;`,
    });
  }

  // =========================================================================
  // INITIALIZATION & TAB SWITCHER
  // =========================================================================
  function bindDropzoneOnce() {
    if (KSState.dropzoneBound) return;
    const dz = document.getElementById("ks-dropzone");
    const fileInput = document.getElementById("ks-glossary-file-input");
    if (fileInput) {
      fileInput.addEventListener("change", () => {
        if (fileInput.files && fileInput.files.length > 0) {
          ksProcessUploadedFile(fileInput.files[0]);
        }
      });
    }
    if (dz) {
      dz.addEventListener("click", (e) => {
        if (e.target.closest("button, select, input, label")) return;
        if (fileInput) fileInput.click();
      });
      dz.addEventListener("dragover", (e) => {
        e.preventDefault();
        dz.classList.add("drag-over");
      });
      dz.addEventListener("dragleave", () => dz.classList.remove("drag-over"));
      dz.addEventListener("drop", (e) => {
        e.preventDefault();
        dz.classList.remove("drag-over");
        const f = e.dataTransfer?.files?.[0];
        if (f) ksProcessUploadedFile(f);
      });
    }
    KSState.dropzoneBound = true;
  }

  function initKnowledgeStudio() {
    bindDropzoneOnce();
    ksSwitchSubtab(KSState.subtab || "pdf_okf");
    ksRenderPipelineSvg();
    ksLoadGlossaryState();
    ksLoadDocuments();
    ksLoadInsights();
    ksLoadLatestOkf();
    if (!KSState.gcsChipsLoaded) {
      ksLoadGcsQuickChips(false);
    }
  }

  function ksSwitchSubtab(tab) {
    const validTabs = ["pdf_okf", "coverage", "insights", "okf", "semantic"];
    const target = validTabs.includes(tab) ? tab : "pdf_okf";
    KSState.subtab = target;

    document.querySelectorAll(".ks-subtab-btn").forEach((btn) => {
      const active = btn.dataset.ksTab === target;
      const isSem = btn.dataset.ksTab === "semantic";
      btn.classList.toggle("ks-tab-active", active);
      btn.style.background = active ? (isSem ? "#9333ea" : "#4285F4") : (isSem ? "#faf5ff" : "#e8f0fe");
      btn.style.color = active ? "#ffffff" : (isSem ? "#6b21a8" : "#1a73e8");
      btn.style.borderColor = active ? (isSem ? "#9333ea" : "#4285F4") : (isSem ? "#e9d5ff" : "#aecbfa");
      btn.style.fontWeight = active ? "700" : "600";
    });

    validTabs.forEach((k) => {
      const el = document.getElementById(`ks-panel-${k}`);
      if (el) el.style.display = k === target ? "block" : "none";
    });

    if (target === "pdf_okf") {
      ksRenderPipelineSvg();
    } else if (target === "coverage" && !KSState.scanData) {
      ksRunMultiproductScan();
    } else if (target === "insights") {
      if (KSState.insights && (KSState.insights.nodes || []).length > 0) {
        ksRenderInsightsGraph();
      } else {
        ksLoadInsights(true);
      }
    } else if (target === "okf") {
      ksRenderOkfBundle();
    } else if (target === "semantic") {
      ksInitSemanticPlayground();
    }
  }

  // =========================================================================
  // INTERACTIVE L400 SVG PIPELINE DIAGRAM (faithful to "Glossary: Parsing" slide)
  // PDF -> pdf-to-markdown -> Markdown -> Term & Definition -> glossary-to-okf -> /OKF/glossary
  // =========================================================================
  function ksRenderPipelineSvg() {
    const host = document.getElementById("ks-pipeline-svg-host");
    if (!host) return;

    const st = KSState.glossaryState || { terms: [], runs: [], okf_glossary: { file_list: [] } };
    const terms = st.terms || [];
    const lastRun = (st.runs || [])[0] || null;
    const filesCount = (st.okf_glossary?.file_list || []).length;
    const isRunning = KSState.pipelineStatus === "running";
    const isDone = !isRunning && terms.length > 0;

    const statusLine = document.getElementById("ks-diagram-status-text");
    if (statusLine) {
      if (isRunning) {
        statusLine.textContent = `⏳ Ejecutando pipeline en vivo: ${KSState.pipelineLabel || "convirtiendo PDF → Markdown → /OKF/glossary"}...`;
        statusLine.style.color = "#1a73e8";
      } else if (isDone) {
        const srcName = lastRun?.filename || terms[0]?.source_file || "documento";
        const pii = lastRun?.pii_hits ? ` · ${lastRun.pii_hits} PII enmascarado(s)` : " · Zero-PII ✓";
        statusLine.textContent = `✅ Último flujo: ${srcName} → ${terms.length} término(s)/sección(es) → ${filesCount} archivo(s) en /OKF/glossary${pii}. Haz clic en cualquier etapa del gráfico para inspeccionarla.`;
        statusLine.style.color = "#137333";
      } else {
        statusLine.textContent = "👆 Sube un PDF/DOCX/CSV abajo o elige un PDF real de Cloud Storage (o clic en '✨ Probar con ejemplo') para ver cómo se transforma en /OKF/glossary.";
        statusLine.style.color = "#64748b";
      }
    }

    const svg = ksSvg("svg", {
      viewBox: "0 0 1060 248",
      style: "width:100%;min-width:740px;height:auto;max-height:252px;display:block;background:radial-gradient(#dbeafe 1px, #fcfdff 1px);background-size:20px 20px;border-radius:12px;border:1px solid #d2e3fc;",
      role: "img",
      "aria-label": "Diagrama interactivo PDF a Open Knowledge Format (/OKF/glossary)",
    });

    // Google Cloud 4-color gradient & arrow marker
    const defs = ksSvg("defs", {}, [
      ksSvg("linearGradient", { id: "ksGcpSparkGrad", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, [
        ksSvg("stop", { offset: "0%", "stop-color": "#4285F4" }),
        ksSvg("stop", { offset: "38%", "stop-color": "#34A853" }),
        ksSvg("stop", { offset: "68%", "stop-color": "#FBBC04" }),
        ksSvg("stop", { offset: "100%", "stop-color": "#EA4335" }),
      ]),
      ksSvg("marker", { id: "ksArrow", viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "6", markerHeight: "6", orient: "auto-start-reverse" }, [
        ksSvg("path", { d: "M 0 1 L 10 5 L 0 9 z", fill: isDone ? "#34A853" : "#4285F4" }),
      ]),
    ]);
    svg.appendChild(defs);

    const lineColor = isRunning ? "#4285F4" : (isDone ? "#34A853" : "#94a3b8");
    const lineClass = isRunning ? "ks-flow-running" : null;

    // Connectors between stages
    const addLine = (d, hasArrow = true) => {
      svg.appendChild(ksSvg("path", {
        d,
        fill: "none",
        stroke: lineColor,
        "stroke-width": isRunning || isDone ? "2.4" : "1.8",
        class: lineClass,
        "marker-end": hasArrow ? "url(#ksArrow)" : null,
      }));
    };

    // 1 -> 2 -> 3
    addLine("M 148 118 L 210 118");
    addLine("M 318 118 L 380 118");
    // 3 -> 3 split Term & Definition branches (matching slide!)
    addLine("M 518 118 C 544 118, 540 50, 568 50");
    addLine("M 518 118 L 568 118");
    addLine("M 518 118 C 544 118, 540 186, 568 186");
    // Curly brace from 3 branches converging into glossary-to-okf
    svg.appendChild(ksSvg("path", {
      d: "M 702 36 C 716 36, 712 114, 728 118 C 712 122, 716 200, 702 200",
      fill: "none",
      stroke: isDone ? "#34A853" : "#64748b",
      "stroke-width": "2.2",
      "stroke-linecap": "round",
    }));
    addLine("M 730 118 L 760 118");
    addLine("M 868 118 L 908 118");

    // Helper for small status pill badge on top right of a node
    const addStatusDot = (group, x, y, text, ok) => {
      const w = Math.max(22, text.length * 6 + 10);
      group.appendChild(ksSvg("rect", {
        x: String(x - w / 2), y: String(y - 10), width: String(w), height: "18", rx: "9",
        fill: ok ? "#34A853" : (isRunning ? "#4285F4" : "#94a3b8"),
      }));
      group.appendChild(ksSvg("text", {
        x: String(x), y: String(y + 2.5), "text-anchor": "middle",
        "font-size": "9.5", "font-weight": "800", fill: "#ffffff", text,
      }));
    };

    // Helper for Google Cloud 4-color Agent Skill emblem (slide icon)
    const buildAgentSkillNode = (cx, cy, skillName, subNote, onClick) => {
      const active = isDone || isRunning;
      const g = ksSvg("g", { class: "ks-svg-node", onClick }, [
        ksSvg("rect", {
          x: String(cx - 52), y: String(cy - 44), width: "104", height: "88", rx: "16",
          fill: active ? "#faf5ff" : "#ffffff",
          stroke: active ? "#9333ea" : "#cbd5e1",
          "stroke-width": active ? "2" : "1.5",
        }),
        // Rainbow ring circle representing Agent Skill spark
        ksSvg("circle", { cx: String(cx), cy: String(cy - 12), r: "20", fill: "#ffffff", stroke: "url(#ksGcpSparkGrad)", "stroke-width": "4.5" }),
        ksSvg("path", {
          d: `M ${cx} ${cy - 22} L ${cx + 3} ${cy - 15} L ${cx + 10} ${cy - 12} L ${cx + 3} ${cy - 9} L ${cx} ${cy - 2} L ${cx - 3} ${cy - 9} L ${cx - 10} ${cy - 12} L ${cx - 3} ${cy - 15} Z`,
          fill: "url(#ksGcpSparkGrad)",
        }),
        ksSvg("text", { x: String(cx), y: String(cy + 24), "text-anchor": "middle", "font-size": "11", "font-weight": "800", fill: "#1e293b", text: "Agent Skill" }),
        ksSvg("text", { x: String(cx), y: String(cy + 37), "text-anchor": "middle", "font-size": "9.2", "font-family": "monospace", "font-weight": "700", fill: "#6b21a8", text: skillName }),
        ksSvg("text", { x: String(cx), y: String(cy + 62), "text-anchor": "middle", "font-size": "9", fill: "#64748b", text: subNote }),
      ]);
      if (isDone) addStatusDot(g, cx + 42, cy - 38, "✓", true);
      else if (isRunning) addStatusDot(g, cx + 42, cy - 38, "…", false);
      return g;
    };

    // --- STAGE 1: Customer provided Terms (PDF / DOCX / CSV / MD) ---
    const srcFileLabel = lastRun?.filename
      ? ksTrunc(lastRun.filename, 19)
      : (KSState.pipelineStatus === "running" && KSState.pipelineLabel ? ksTrunc(KSState.pipelineLabel, 19) : "Sube un PDF aquí");
    const g1 = ksSvg("g", {
      class: "ks-svg-node",
      onClick: () => document.getElementById("ks-glossary-file-input")?.click(),
    }, [
      ksSvg("rect", {
        x: "18", y: "66", width: "128", height: "104", rx: "14",
        fill: isDone ? "#e8f0fe" : "#f8fbff",
        stroke: "#4285F4",
        "stroke-width": isDone ? "2.2" : "1.8",
        "stroke-dasharray": isDone ? null : "5,3",
      }),
      ksSvg("text", { x: "82", y: "103", "text-anchor": "middle", "font-size": "28", text: lastRun?.ext === ".pdf" ? "📕" : "📖" }),
      ksSvg("text", { x: "82", y: "126", "text-anchor": "middle", "font-size": "11", "font-weight": "800", fill: "#1a73e8", text: "Customer Terms" }),
      ksSvg("text", { x: "82", y: "141", "text-anchor": "middle", "font-size": "8.8", "font-family": "monospace", fill: "#334155", text: srcFileLabel }),
      ksSvg("text", { x: "82", y: "156", "text-anchor": "middle", "font-size": "8.3", fill: "#64748b", text: lastRun ? `${lastRun.page_count || 1} pág · ${lastRun.ext}` : "(PDF, DOCX, CSV, MD)" }),
      ksSvg("text", { x: "82", y: "190", "text-anchor": "middle", "font-size": "9", "font-weight": "700", fill: "#1a73e8", text: "1. Fuente (clic: subir)" }),
    ]);
    if (isDone) addStatusDot(g1, 136, 72, "✓", true);
    svg.appendChild(g1);

    // --- STAGE 2: Agent Skill (pdf-to-markdown) ---
    svg.appendChild(buildAgentSkillNode(
      264, 118,
      "pdf-to-markdown",
      lastRun ? `DLP: ${lastRun.pii_hits || 0} PII red.` : "2. Extrae texto + DLP",
      () => { KSState.inspectorTab = "markdown"; ksRenderGlossaryWorkspace(); }
    ));

    // --- STAGE 3: Customer Terms (markdown) ---
    const isMdSelected = KSState.inspectorTab === "markdown" && isDone;
    const g3 = ksSvg("g", {
      class: "ks-svg-node",
      onClick: () => { KSState.inspectorTab = "markdown"; ksRenderGlossaryWorkspace(); ksRenderPipelineSvg(); },
    }, [
      ksSvg("rect", {
        x: "384", y: "68", width: "132", height: "100", rx: "14",
        fill: isDone ? "#fef7e0" : "#ffffff",
        stroke: isMdSelected ? "#1a73e8" : (isDone ? "#FBBC04" : "#cbd5e1"),
        "stroke-width": isMdSelected ? "2.8" : "2",
      }),
      // Mini markdown lines icon
      ksSvg("rect", { x: "428", y: "82", width: "44", height: "34", rx: "5", fill: "#ffffff", stroke: "#b06000", "stroke-width": "1.2" }),
      ksSvg("line", { x1: "435", y1: "92", x2: "465", y2: "92", stroke: "#4285F4", "stroke-width": "2.2" }),
      ksSvg("line", { x1: "435", y1: "99", x2: "461", y2: "99", stroke: "#64748b", "stroke-width": "1.6" }),
      ksSvg("line", { x1: "435", y1: "106", x2: "456", y2: "106", stroke: "#64748b", "stroke-width": "1.6" }),
      ksSvg("text", { x: "450", y: "133", "text-anchor": "middle", "font-size": "10.8", "font-weight": "800", fill: "#1e293b", text: "Customer Terms" }),
      ksSvg("text", { x: "450", y: "147", "text-anchor": "middle", "font-size": "9", "font-family": "monospace", fill: "#b06000", text: lastRun ? `${Number(lastRun.markdown_chars || 0).toLocaleString()} chars (.md)` : "(markdown)" }),
      ksSvg("text", { x: "450", y: "160", "text-anchor": "middle", "font-size": "8", fill: "#64748b", text: isDone ? "clic para ver .md" : "texto limpio" }),
      ksSvg("text", { x: "450", y: "190", "text-anchor": "middle", "font-size": "9", "font-weight": "700", fill: "#b06000", text: "3. Markdown limpio" }),
    ]);
    if (isDone) addStatusDot(g3, 506, 74, "✓", true);
    svg.appendChild(g3);

    // --- STAGE 4: Split into 3 Term & Definition cards (real names when parsed!) ---
    const isTermsSel = KSState.inspectorTab === "terms" && isDone;
    const sampleSlots = [
      { y: 24, label: terms[0]?.term ? ksTrunc(terms[0].term, 18) : "Term & Definition", sub: terms[0]?.pattern || "concepto 1" },
      { y: 92, label: terms[1]?.term ? ksTrunc(terms[1].term, 18) : "Term & Definition", sub: terms[1]?.pattern || "concepto 2" },
      {
        y: 160,
        label: terms.length > 3 ? `+ ${terms.length - 2} términos más` : (terms[2]?.term ? ksTrunc(terms[2].term, 18) : "Term & Definition"),
        sub: terms.length > 3 ? `Total: ${terms.length}` : (terms[2]?.pattern || "concepto 3"),
      },
    ];
    sampleSlots.forEach((slot, idx) => {
      const filled = idx < terms.length;
      const gSlot = ksSvg("g", {
        class: "ks-svg-node",
        onClick: () => { KSState.inspectorTab = "terms"; ksRenderGlossaryWorkspace(); ksRenderPipelineSvg(); },
      }, [
        ksSvg("rect", {
          x: "572", y: String(slot.y), width: "126", height: "52", rx: "10",
          fill: filled ? "#e8f0fe" : "#ffffff",
          stroke: isTermsSel ? "#1a73e8" : (filled ? "#4285F4" : "#cbd5e1"),
          "stroke-width": isTermsSel ? "2.4" : (filled ? "1.7" : "1.3"),
        }),
        ksSvg("text", { x: "588", y: String(slot.y + 29), "font-size": "14", text: "📄" }),
        ksSvg("text", { x: "606", y: String(slot.y + 23), "font-size": "9.6", "font-weight": "700", fill: "#1e293b", text: slot.label }),
        ksSvg("text", { x: "606", y: String(slot.y + 38), "font-size": "8", fill: filled ? "#1a73e8" : "#94a3b8", text: slot.sub }),
      ]);
      svg.appendChild(gSlot);
    });
    svg.appendChild(ksSvg("text", {
      x: "635", y: "228", "text-anchor": "middle", "font-size": "9", "font-weight": "700", fill: "#1a73e8",
      text: isDone ? `4. Split: ${terms.length} item(s) (clic)` : "4. Split en términos",
    }));

    // --- STAGE 5: Agent Skill (glossary-to-okf) ---
    svg.appendChild(buildAgentSkillNode(
      814, 118,
      "glossary-to-okf",
      "5. Compila YAML OKF",
      () => { KSState.inspectorTab = "okf"; ksRenderGlossaryWorkspace(); ksRenderPipelineSvg(); }
    ));

    // --- STAGE 6: Open Knowledge Format (/OKF/glossary) ---
    const isOkfSel = KSState.inspectorTab === "okf" && isDone;
    const g6 = ksSvg("g", {
      class: "ks-svg-node",
      onClick: () => { KSState.inspectorTab = "okf"; ksRenderGlossaryWorkspace(); ksRenderPipelineSvg(); },
    }, [
      ksSvg("rect", {
        x: "912", y: "58", width: "132", height: "120", rx: "16",
        fill: isDone ? "#e6f4ea" : "#ffffff",
        stroke: isOkfSel ? "#137333" : (isDone ? "#34A853" : "#cbd5e1"),
        "stroke-width": isOkfSel ? "3" : "2.2",
      }),
      // Stacked folder/book graphic in pastel green
      ksSvg("text", { x: "978", y: "98", "text-anchor": "middle", "font-size": "29", text: "📦" }),
      ksSvg("text", { x: "978", y: "121", "text-anchor": "middle", "font-size": "10.5", "font-weight": "800", fill: "#137333", text: "Open Knowledge" }),
      ksSvg("text", { x: "978", y: "134", "text-anchor": "middle", "font-size": "10.5", "font-weight": "800", fill: "#137333", text: "Format (OKF)" }),
      ksSvg("rect", { x: "930", y: "143", width: "96", height: "20", rx: "6", fill: "#ffffff", stroke: "#a8dab5", "stroke-width": "1" }),
      ksSvg("text", { x: "978", y: "156", "text-anchor": "middle", "font-size": "8.8", "font-family": "monospace", "font-weight": "700", fill: "#137333", text: "/OKF/glossary" }),
      ksSvg("text", { x: "978", y: "197", "text-anchor": "middle", "font-size": "9.3", "font-weight": "800", fill: isDone ? "#137333" : "#64748b", text: isDone ? `¡Listo! ${filesCount} archivo(s) .md` : "6. Salida OKF v0.2" }),
      ksSvg("text", { x: "978", y: "212", "text-anchor": "middle", "font-size": "8", fill: "#64748b", text: isDone ? "clic para inspeccionar" : "listo para Knowledge Catalog" }),
    ]);
    if (isDone) addStatusDot(g6, 1034, 64, `${filesCount}`, true);
    svg.appendChild(g6);

    host.replaceChildren(svg);
  }

  // =========================================================================
  // TAB 1 ACTIONS: UPLOAD PDF/DOCX/CSV/MD/JSON, REAL GCS CHIPS, DEMO, INSPECTOR
  // =========================================================================
  async function ksLoadGcsQuickChips(showFeedback = false) {
    const host = document.getElementById("ks-gcs-quick-chips");
    const btn = document.getElementById("ks-btn-refresh-gcs-chips");
    const proj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";
    if (btn) btn.disabled = true;
    if (host) {
      host.replaceChildren(ksEl("span", { style: "font-size:0.71rem;color:var(--text-muted);", text: `🔎 Buscando PDFs y docs en buckets de ${proj}...` }));
    }
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/gcs/scan-all?project_id=${encodeURIComponent(proj)}&only_docs=true`);
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "No se pudo leer Cloud Storage");
      const objs = (json.data?.objects || []).filter((o) => [".pdf", ".docx", ".md", ".markdown", ".csv", ".tsv", ".json", ".yaml", ".yml", ".txt"].includes(o.ext));
      // Sort PDFs first, then MD, then CSV
      const rank = { ".pdf": 0, ".docx": 1, ".md": 2, ".markdown": 2, ".csv": 3, ".json": 4, ".yaml": 5, ".yml": 5, ".txt": 6 };
      objs.sort((a, b) => (rank[a.ext] ?? 9) - (rank[b.ext] ?? 9) || (a.size_bytes - b.size_bytes));
      KSState.allGcsScan = json.data;
      KSState.gcsChipsLoaded = true;

      if (!host) return;
      if (!objs.length) {
        host.replaceChildren(ksEl("span", { style: "font-size:0.71rem;color:var(--text-muted);", text: "No se encontraron PDFs/MD/CSV en los buckets del proyecto." }));
        return;
      }
      host.replaceChildren(
        ...objs.slice(0, 14).map((o) => {
          const base = o.name.split("/").pop() || o.name;
          const isPdf = o.ext === ".pdf";
          const icon = isPdf ? "📕" : o.ext === ".md" ? "📘" : o.ext === ".csv" ? "📊" : "📄";
          return ksEl("button", {
            type: "button",
            className: `ks-gcs-chip${isPdf ? " is-pdf" : ""}`,
            title: `Clic para convertir gs://${o.bucket}/${o.name} (${ksFormatBytes(o.size_bytes)}) a /OKF/glossary`,
            text: `${icon} ${ksTrunc(base, 30)} (${ksFormatBytes(o.size_bytes)})`,
            onClick: () => ksConvertGcsFileToOkf(o.bucket, o.name),
          });
        })
      );
      if (showFeedback) _toast(`✅ ${objs.length} archivo(s) reales listos en Cloud Storage.`, "success");
    } catch (err) {
      if (host) {
        host.replaceChildren(ksEl("span", { style: "font-size:0.71rem;color:#c5221f;", text: `No se pudieron listar buckets: ${err.message}` }));
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function ksProcessUploadedFile(file) {
    if (!file) return;
    const ext = `.${(file.name.split(".").pop() || "").toLowerCase()}`;
    const domain = document.getElementById("ks-glossary-domain")?.value || "general";
    const scanDlp = document.getElementById("ks-glossary-dlp-check")?.checked ?? true;
    const btn = document.getElementById("ks-btn-pick-pdf");
    const input = document.getElementById("ks-glossary-file-input");

    KSState.pipelineStatus = "running";
    KSState.pipelineLabel = file.name;
    ksRenderPipelineSvg();
    if (btn) { btn.disabled = true; btn.textContent = `⏳ Procesando ${ksTrunc(file.name, 22)}...`; }
    _toast(`⚡ Ejecutando pdf-to-markdown → glossary-to-okf sobre '${file.name}'...`, "info");

    try {
      // Special case: .zip OKF bundle or insights_final.json -> documents/upload endpoint
      if (ext === ".zip" || file.name.toLowerCase().includes("insight")) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("scan_dlp", String(scanDlp));
        fd.append("domain", domain);
        const res = await fetch(`${_apiBase()}/api/knowledge-studio/documents/upload`, { method: "POST", body: fd });
        const json = await res.json();
        if (!res.ok || json.status !== "success") throw new Error(json.detail || "No se pudo importar el archivo.");
        KSState.pipelineStatus = "done";
        _toast(json.data.message || "✅ Archivo importado", "success");
        await ksLoadDocuments();
        if (json.data.kind === "insights_json") {
          KSState.insights = json.data.insights_graph;
          ksSwitchSubtab("insights");
        } else {
          KSState.inspectorTab = "docs";
          ksRenderGlossaryWorkspace();
        }
        return;
      }

      const fd = new FormData();
      fd.append("file", file);
      fd.append("domain", domain);
      fd.append("scan_dlp", String(scanDlp));
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/glossary/upload`, { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "No se pudo convertir el archivo a OKF.");

      KSState.pipelineStatus = "done";
      KSState.lastMarkdownPreview = json.data.markdown_preview || "";
      KSState.inspectorTab = "okf";
      const firstTermFile = json.data.extracted_terms?.[0]?.okf_path;
      if (firstTermFile) KSState.selectedGlossaryFile = firstTermFile;

      await Promise.all([ksLoadGlossaryState(), ksLoadDocuments()]);
      _toast(json.data.message || "✅ OKF generado", json.data.extracted_count > 0 ? "success" : "warning");
    } catch (err) {
      KSState.pipelineStatus = "error";
      ksRenderPipelineSvg();
      _toast(err.message || "Error procesando archivo.", "error");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "📂 Elegir archivo y generar OKF"; }
      if (input) input.value = "";
    }
  }

  async function ksConvertGcsFileToOkf(bucket, objectName) {
    const shortName = objectName.split("/").pop() || objectName;
    const domain = document.getElementById("ks-glossary-domain")?.value || "general";
    const scanDlp = document.getElementById("ks-glossary-dlp-check")?.checked ?? true;

    ksSwitchSubtab("pdf_okf");
    KSState.pipelineStatus = "running";
    KSState.pipelineLabel = shortName;
    ksRenderPipelineSvg();
    _toast(`☁️ Descargando gs://${bucket}/${objectName} y generando OKF v0.2...`, "info");

    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/glossary/from-gcs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bucket, object_name: objectName, domain, scan_dlp: scanDlp }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "Error convirtiendo archivo GCS a OKF");

      KSState.pipelineStatus = "done";
      KSState.lastMarkdownPreview = json.data.markdown_preview || "";
      KSState.inspectorTab = "okf";
      const firstTermFile = json.data.extracted_terms?.[0]?.okf_path;
      if (firstTermFile) KSState.selectedGlossaryFile = firstTermFile;

      await Promise.all([ksLoadGlossaryState(), ksLoadDocuments()]);
      _toast(json.data.message || "✅ Archivo GCS convertido a OKF", json.data.extracted_count > 0 ? "success" : "warning");
    } catch (err) {
      KSState.pipelineStatus = "error";
      ksRenderPipelineSvg();
      _toast(err.message || "No se pudo convertir el archivo GCS.", "error");
    }
  }

  async function ksRunSampleGlossaryDemo() {
    const sample = [
      "## ACV (Annual Contract Value)",
      "Valor anualizado recurrente de un contrato comercial activo, excluyendo servicios profesionales de una sola vez.",
      "- **Domain:** finanzas",
      "- **Synonyms:** ARR Contrato, Valor Anual",
      "- **Formula:** SAFE_DIVIDE(total_contract_value, contract_months) * 12",
      "",
      "## Margen Bruto (Gross Margin)",
      "Porcentaje de utilidad bruta sobre ingresos netos después de deducir el costo de bienes vendidos (COGS).",
      "- **Domain:** finanzas",
      "- **Formula:** SAFE_DIVIDE(net_revenue - cogs, net_revenue) * 100",
      "",
      "## Cliente Activo",
      "Cuenta registrada que presenta al menos una transacción facturada y sin devolución en los últimos 90 días calendario.",
      "- **Domain:** clientes",
      "- **Synonyms:** Active Account",
      "",
      "## Tasa de Churn Mensual",
      "Proporción de clientes activos al inicio del mes que cancelan o no renuevan su suscripción antes del cierre.",
      "- **Domain:** ventas",
      "- **Formula:** SAFE_DIVIDE(churned_customers, active_start_customers) * 100",
    ].join("\n");

    KSState.pipelineStatus = "running";
    KSState.pipelineLabel = "glosario_corporativo_ejemplo.md";
    ksRenderPipelineSvg();

    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/glossary/parse-text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raw_text: sample,
          source_name: "glosario_corporativo_ejemplo.md",
          domain: "finanzas",
          scan_dlp: false,
        }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "Error ejecutando ejemplo");
      KSState.pipelineStatus = "done";
      KSState.lastMarkdownPreview = json.data.markdown_preview || "";
      KSState.inspectorTab = "okf";
      if (json.data.extracted_terms?.[0]?.okf_path) {
        KSState.selectedGlossaryFile = json.data.extracted_terms[0].okf_path;
      }
      await Promise.all([ksLoadGlossaryState(), ksLoadDocuments()]);
      _toast("✅ Ejemplo convertido: 4 términos → 5 archivos en /OKF/glossary.", "success");
    } catch (err) {
      KSState.pipelineStatus = "error";
      ksRenderPipelineSvg();
      _toast(err.message, "error");
    }
  }

  async function ksParseGlossaryRawText() {
    const ta = document.getElementById("ks-glossary-raw-text");
    const rawText = (ta?.value || "").trim();
    if (rawText.length < 8) {
      _toast("Pega al menos un término y su definición.", "error");
      return;
    }
    const domain = document.getElementById("ks-glossary-domain")?.value || "general";
    const scanDlp = document.getElementById("ks-glossary-dlp-check")?.checked ?? true;
    KSState.pipelineStatus = "running";
    KSState.pipelineLabel = "customer_terms.md";
    ksRenderPipelineSvg();
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/glossary/parse-text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw_text: rawText, source_name: "customer_terms.md", domain, scan_dlp: scanDlp }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "Error parseando texto");
      KSState.pipelineStatus = "done";
      KSState.lastMarkdownPreview = json.data.markdown_preview || "";
      KSState.inspectorTab = "okf";
      if (json.data.extracted_terms?.[0]?.okf_path) {
        KSState.selectedGlossaryFile = json.data.extracted_terms[0].okf_path;
      }
      await Promise.all([ksLoadGlossaryState(), ksLoadDocuments()]);
      _toast(json.data.message, json.data.extracted_count > 0 ? "success" : "warning");
    } catch (err) {
      KSState.pipelineStatus = "error";
      ksRenderPipelineSvg();
      _toast(err.message, "error");
    }
  }

  async function ksLoadGlossaryState() {
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/glossary`);
      const json = await res.json();
      if (res.ok && json.status === "success") {
        KSState.glossaryState = json.data;
        if (json.data?.runs?.[0]?.markdown_preview) {
          KSState.lastMarkdownPreview = json.data.runs[0].markdown_preview;
        }
        if ((json.data?.terms || []).length > 0 && KSState.pipelineStatus === "idle") {
          KSState.pipelineStatus = "done";
        }
        ksRenderPipelineSvg();
        ksRenderGlossaryWorkspace();
      }
    } catch (_err) {
      ksRenderPipelineSvg();
    }
  }

  async function ksDeleteGlossaryTerm(termId) {
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/glossary/term/${encodeURIComponent(termId)}`, { method: "DELETE" });
      if (res.ok) {
        _toast("Término eliminado de /OKF/glossary.", "info");
        await ksLoadGlossaryState();
      }
    } catch (_err) {
      _toast("Error eliminando término.", "error");
    }
  }

  async function ksClearGlossaryTerms() {
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/glossary/clear`, { method: "DELETE" });
      const json = await res.json();
      if (res.ok) {
        KSState.lastMarkdownPreview = "";
        KSState.pipelineStatus = "idle";
        KSState.selectedGlossaryFile = "OKF/glossary.md";
        _toast(json.message || "🧹 Limpiado.", "info");
        await ksLoadGlossaryState();
      }
    } catch (_err) {
      _toast("Error limpiando términos.", "error");
    }
  }

  async function ksSyncGlossaryToCatalog() {
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/glossary/sync-catalog`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "Error sincronizando glosario");
      _toast(json.data.message || "✅ Glosario sincronizado.", "success");
    } catch (err) {
      _toast(err.message, "error");
    }
  }

  async function ksLoadDocuments() {
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/documents`);
      const json = await res.json();
      if (res.ok && json.status === "success") {
        KSState.documents = json.data || [];
        const b = document.getElementById("ks-docs-count-badge");
        if (b) b.textContent = String(KSState.documents.length);
        if (KSState.glossaryState || KSState.inspectorTab === "docs") ksRenderGlossaryWorkspace();
      }
    } catch (_err) { /* silent */ }
  }

  async function ksDeleteDoc(docId) {
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/documents/${encodeURIComponent(docId)}`, { method: "DELETE" });
      if (res.ok) {
        _toast("Documento eliminado.", "info");
        await ksLoadDocuments();
      }
    } catch (_err) {
      _toast("Error eliminando documento.", "error");
    }
  }

  async function ksSendDocToGlossary(docId) {
    KSState.pipelineStatus = "running";
    KSState.pipelineLabel = "documento ingerido";
    ksRenderPipelineSvg();
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/glossary/parse-doc/${encodeURIComponent(docId)}`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "Error parseando documento");
      KSState.pipelineStatus = "done";
      KSState.lastMarkdownPreview = json.data.markdown_preview || "";
      KSState.inspectorTab = "okf";
      await ksLoadGlossaryState();
      _toast(json.data.message, "success");
    } catch (err) {
      KSState.pipelineStatus = "error";
      ksRenderPipelineSvg();
      _toast(err.message, "error");
    }
  }

  function ksRenderGlossaryWorkspace() {
    const st = KSState.glossaryState || { terms: [], runs: [], okf_glossary: { file_list: [], files: {} } };
    const terms = st.terms || [];
    const docs = KSState.documents || [];
    const okf = st.okf_glossary || { file_list: [], files: {} };
    const files = okf.files || {};
    const fileList = okf.file_list || Object.keys(files);

    const badge = document.getElementById("ks-glossary-count-badge");
    if (badge) badge.textContent = String(terms.length);

    const wrap = document.getElementById("ks-glossary-workspace");
    if (!wrap) return;

    if (!terms.length && !docs.length) {
      wrap.replaceChildren(
        ksEl("div", {
          className: "pastel-card",
          style: "background:#f8fafc;border:1px solid var(--border-light);border-radius:12px;padding:1.1rem;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0.75rem;font-size:0.75rem;",
        }, [
          ksEl("div", { style: "background:#e8f0fe;border:1px solid #aecbfa;border-radius:10px;padding:0.7rem;" }, [
            ksEl("strong", { style: "color:#1a73e8;display:block;margin-bottom:0.2rem;", text: "Paso 1 · Sube o elige un PDF" }),
            ksEl("span", { style: "color:#334155;", text: "Arrastra un PDF/DOCX/CSV desde tu equipo o haz clic en cualquiera de tus PDFs reales de Cloud Storage arriba." }),
          ]),
          ksEl("div", { style: "background:#fef7e0;border:1px solid #feefc3;border-radius:10px;padding:0.7rem;" }, [
            ksEl("strong", { style: "color:#b06000;display:block;margin-bottom:0.2rem;", text: "Paso 2 · Conversión + Cloud DLP" }),
            ksEl("span", { style: "color:#334155;", text: "Extraemos el texto a Markdown (pdf-to-markdown), enmascaramos PII y lo dividimos en términos y secciones verbatim." }),
          ]),
          ksEl("div", { style: "background:#e6f4ea;border:1px solid #ceead6;border-radius:10px;padding:0.7rem;" }, [
            ksEl("strong", { style: "color:#137333;display:block;margin-bottom:0.2rem;", text: "Paso 3 · Descarga OKF v0.2" }),
            ksEl("span", { style: "color:#334155;", text: "Obtienes archivos /OKF/glossary/*.md listos para descargar en .ZIP o enviar directo al Knowledge Catalog." }),
          ]),
        ])
      );
      return;
    }

    const mode = KSState.inspectorTab || "okf";
    const tabBar = ksEl("div", {
      style: "display:flex;flex-wrap:wrap;gap:0.35rem;align-items:center;margin-bottom:0.65rem;",
    }, [
      ksEl("span", { style: "font-size:0.74rem;font-weight:800;color:var(--text-muted);margin-right:0.25rem;", text: "Inspeccionar etapa:" }),
      ...[
        { id: "okf", lbl: `📦 5. Archivos OKF v0.2 (${fileList.length})` },
        { id: "terms", lbl: `🧩 4. Términos & Secciones (${terms.length})` },
        { id: "markdown", lbl: "📝 3. Markdown (pdf-to-markdown)" },
        { id: "docs", lbl: `📄 Historial de archivos (${docs.length})` },
      ].map((t) => ksEl("button", {
        type: "button",
        className: `ks-service-pill${mode === t.id ? " active" : ""}`,
        text: t.lbl,
        onClick: () => { KSState.inspectorTab = t.id; ksRenderGlossaryWorkspace(); ksRenderPipelineSvg(); },
      })),
    ]);

    let bodyNode = null;

    if (mode === "markdown") {
      const mdTxt = KSState.lastMarkdownPreview || "Aún no hay una salida Markdown generada en esta sesión.";
      bodyNode = ksEl("div", { style: "background:#fff;border:1.5px solid #feefc3;border-radius:12px;overflow:hidden;" }, [
        ksEl("div", { style: "background:#fef7e0;padding:0.48rem 0.85rem;display:flex;justify-content:space-between;align-items:center;font-size:0.76rem;font-weight:700;color:#b06000;" }, [
          ksEl("span", { text: `📝 Salida intermedia — Skill pdf-to-markdown (${st.runs?.[0]?.filename || "documento"})` }),
          ksEl("button", { type: "button", className: "btn-secondary", style: "font-size:0.68rem;padding:0.18rem 0.55rem;", text: "📋 Copiar Markdown", onClick: () => ksCopyText(mdTxt, "Markdown") }),
        ]),
        ksEl("pre", { style: "margin:0;padding:0.85rem;font-size:0.72rem;line-height:1.48;max-height:360px;overflow:auto;white-space:pre-wrap;font-family:'JetBrains Mono',monospace;color:#1e293b;", text: mdTxt }),
      ]);
    } else if (mode === "terms") {
      bodyNode = ksEl("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(275px,1fr));gap:0.65rem;" },
        terms.map((t) => ksEl("div", {
          style: "background:#fff;border:1.5px solid #aecbfa;border-top:3px solid #4285F4;border-radius:10px;padding:0.75rem 0.85rem;display:flex;flex-direction:column;gap:0.3rem;",
        }, [
          ksEl("div", { style: "display:flex;justify-content:space-between;align-items:flex-start;gap:0.4rem;" }, [
            ksEl("strong", { style: "font-size:0.84rem;color:#1e293b;", text: t.term }),
            ksEl("button", { type: "button", style: "border:none;background:none;cursor:pointer;color:#c5221f;font-size:0.75rem;", title: "Quitar", text: "✕", onClick: () => ksDeleteGlossaryTerm(t.id) }),
          ]),
          ksEl("p", { style: "margin:0;font-size:0.74rem;color:#475569;line-height:1.4;max-height:105px;overflow:auto;", text: t.definition }),
          t.formula ? ksEl("div", { style: "font-size:0.69rem;" }, ["Fórmula: ", ksEl("code", { text: t.formula })]) : null,
          ksEl("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:0.3rem;border-top:1px dashed #e2e8f0;font-size:0.66rem;" }, [
            ksEl("span", { style: "color:#64748b;", text: `${t.domain || "general"} · ${t.pattern || ""}` }),
            ksEl("button", {
              type: "button",
              style: "border:none;background:none;color:#137333;font-weight:800;cursor:pointer;font-size:0.68rem;",
              text: "Ver OKF .md →",
              onClick: () => { KSState.selectedGlossaryFile = t.okf_path; KSState.inspectorTab = "okf"; ksRenderGlossaryWorkspace(); ksRenderPipelineSvg(); },
            }),
          ]),
        ]))
      );
    } else if (mode === "docs") {
      bodyNode = docs.length
        ? ksEl("div", { style: "display:flex;flex-direction:column;gap:0.55rem;" }, docs.map((d) => ksEl("div", {
            style: "background:#fff;border:1.5px solid #aecbfa;border-radius:10px;padding:0.75rem 0.95rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;",
          }, [
            ksEl("div", {}, [
              ksEl("strong", { style: "font-size:0.84rem;", text: `${d.ext === ".pdf" ? "📕" : "📄"} ${d.title || d.filename}` }),
              ksEl("div", { style: "font-size:0.7rem;color:#64748b;font-family:'JetBrains Mono',monospace;", text: `${d.source_uri} · ${d.page_count} pág. · ${Number(d.char_count || 0).toLocaleString()} chars · ${d.pii_total_hits || 0} PII red.` }),
            ]),
            ksEl("div", { style: "display:flex;gap:0.35rem;" }, [
              ksEl("button", { type: "button", className: "btn-secondary", style: "font-size:0.7rem;padding:0.22rem 0.55rem;background:#e6f4ea;color:#137333;border-color:#ceead6;font-weight:700;", text: "⚡ Re-generar OKF", onClick: () => ksSendDocToGlossary(d.id) }),
              ksEl("button", { type: "button", className: "btn-secondary", style: "font-size:0.7rem;padding:0.22rem 0.5rem;background:#fce8e6;color:#c5221f;border-color:#fad2cf;", text: "🗑️", onClick: () => ksDeleteDoc(d.id) }),
            ]),
          ])))
        : ksEl("div", { style: "font-size:0.78rem;color:var(--text-muted);padding:0.8rem;", text: "Aún no hay archivos en el historial." });
    } else {
      // Default: OKF v0.2 split tree + code viewer (/OKF/glossary/*.md)
      const curFile = KSState.selectedGlossaryFile && files[KSState.selectedGlossaryFile] ? KSState.selectedGlossaryFile : fileList[0];
      const curContent = curFile ? (files[curFile] || "") : "";
      bodyNode = ksEl("div", { className: "ks-split-grid" }, [
        ksEl("div", { style: "background:#f8fafc;border:1.5px solid #ceead6;border-radius:12px;padding:0.65rem;max-height:365px;overflow-y:auto;" }, [
          ksEl("div", { style: "font-size:0.69rem;font-weight:800;text-transform:uppercase;letter-spacing:0.04em;color:#137333;margin-bottom:0.4rem;", text: `📁 /OKF/glossary (${fileList.length})` }),
          ...fileList.map((fp) => ksEl("button", {
            type: "button",
            style: `width:100%;text-align:left;font-family:'JetBrains Mono',monospace;font-size:0.69rem;padding:0.32rem 0.48rem;margin-bottom:0.18rem;border-radius:6px;cursor:pointer;border:1px solid ${fp === curFile ? "#34A853" : "transparent"};background:${fp === curFile ? "#e6f4ea" : "transparent"};color:${fp === curFile ? "#137333" : "#1e293b"};font-weight:${fp === curFile ? "700" : "500"};word-break:break-all;`,
            text: `${fp.endsWith("glossary.md") ? "📑" : "📘"} /${fp}`,
            onClick: () => { KSState.selectedGlossaryFile = fp; ksRenderGlossaryWorkspace(); },
          })),
        ]),
        ksEl("div", { style: "background:#fff;border:1.5px solid #ceead6;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;" }, [
          ksEl("div", { style: "background:#e6f4ea;padding:0.48rem 0.85rem;display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;" }, [
            ksEl("span", { style: "font-family:'JetBrains Mono',monospace;font-size:0.74rem;font-weight:800;color:#137333;", text: `📦 /${curFile || "OKF/glossary.md"}` }),
            ksEl("div", { style: "display:flex;gap:0.35rem;" }, [
              ksEl("button", { type: "button", className: "btn-secondary", style: "font-size:0.68rem;padding:0.18rem 0.55rem;background:#fff;", text: "📋 Copiar", onClick: () => ksCopyText(curContent, curFile) }),
              ksEl("a", { href: `${_apiBase()}/api/knowledge-studio/glossary/download-zip`, className: "btn-primary", style: "font-size:0.68rem;padding:0.2rem 0.6rem;text-decoration:none;background:#137333;border-color:#137333;", text: "⬇️ .ZIP" }),
            ]),
          ]),
          ksEl("pre", { style: "margin:0;padding:0.85rem;font-size:0.72rem;line-height:1.5;max-height:320px;overflow:auto;white-space:pre-wrap;font-family:'JetBrains Mono',monospace;color:#1e293b;", text: curContent }),
        ]),
      ]);
    }

    wrap.replaceChildren(tabBar, bodyNode);
  }

  // =========================================================================
  // TAB 2: MULTI-PRODUCT LIVE GCP & SDP COVERAGE + SYNC TO CATALOG (Foto 3)
  // =========================================================================
  async function ksRunMultiproductScan() {
    const btn = document.getElementById("ks-btn-scan-all");
    const grid = document.getElementById("ks-coverage-grid");
    const details = document.getElementById("ks-coverage-details");
    const proj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";
    const loc = (typeof AppState !== "undefined" && AppState.activeLocation) ? AppState.activeLocation : "us-central1";

    if (btn) { btn.disabled = true; btn.textContent = "⏳ Escaneando 7 fuentes..."; }
    if (grid) {
      grid.replaceChildren(
        ksEl("div", {
          className: "pastel-card",
          style: "grid-column:1/-1;text-align:center;padding:1.8rem;background:#e8f0fe;border:1.5px dashed #aecbfa;border-radius:12px;",
        }, [
          ksEl("div", { style: "font-size:1.5rem;margin-bottom:0.3rem;", text: "🔄" }),
          ksEl("strong", { style: "color:#1a73e8;", text: `Escaneando en vivo ${proj} (${loc})...` }),
          ksEl("p", { style: "font-size:0.77rem;color:#64748b;margin-top:0.25rem;", text: "BigQuery · Cloud SQL · Cloud Storage · Vertex AI Datasets · Vertex AI Tuning Jobs · Secret Manager · Knowledge Catalog · SDP Profiles" }),
        ])
      );
    }

    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/multiproduct-scan?project_id=${encodeURIComponent(proj)}&location=${encodeURIComponent(loc)}`);
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "No se pudo escanear GCP.");
      KSState.scanData = json.data;
      const bdg = document.getElementById("ks-coverage-count-badge");
      if (bdg) bdg.textContent = String(json.data.total_resources_discovered ?? 0);
      ksRenderCoverageDashboard(json.data);
      if (details) details.style.display = "block";
      _toast(`✅ ${json.data.total_resources_discovered} recurso(s) descubiertos en ${proj}.`, "success");
    } catch (err) {
      if (grid) {
        grid.replaceChildren(ksEl("div", { style: "grid-column:1/-1;background:#fce8e6;border:1px solid #fad2cf;color:#c5221f;padding:1rem;border-radius:10px;font-size:0.8rem;", text: `❌ ${err.message}` }));
      }
      _toast(err.message, "error");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🔄 Re-escanear 7 fuentes GCP"; }
    }
  }

  async function ksSyncAllToCatalog() {
    const btn = document.getElementById("ks-btn-sync-catalog");
    const banner = document.getElementById("ks-sync-banner");
    const proj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";
    const loc = (typeof AppState !== "undefined" && AppState.activeLocation) ? AppState.activeLocation : "us-central1";

    if (btn) { btn.disabled = true; btn.textContent = "⏳ Indexando TODO..."; }
    _toast(`📥 Escaneando e indexando TODO (${proj}) en Knowledge Catalog...`, "info");

    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/sync-to-catalog`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: proj, location: loc,
          include_bigquery: true, include_gcs_buckets: true, include_gcs_objects: true,
          include_cloud_sql: true, include_vertex: true, include_secrets: true,
          include_ingested_docs: true, include_glossary_terms: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "No se pudo indexar el catálogo.");
      if (typeof invalidateCatalogCache === "function") invalidateCatalogCache();
      if (typeof refreshGlobalConnectivityStatus === "function") refreshGlobalConnectivityStatus();

      if (banner) {
        banner.style.display = "block";
        banner.replaceChildren(
          ksEl("div", {
            style: "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;background:#e6f4ea;border:1.5px solid #ceead6;color:#137333;border-radius:10px;padding:0.55rem 0.85rem;font-size:0.77rem;",
          }, [
            ksEl("span", { text: json.data.message }),
            ksEl("button", {
              type: "button", className: "btn-primary",
              style: "font-size:0.72rem;padding:0.28rem 0.72rem;background:#137333;border-color:#137333;",
              text: "⚡ Abrir Knowledge Catalog →",
              onClick: () => { if (typeof navigateToTab === "function") navigateToTab("pane-catalog"); },
            }),
          ])
        );
      }
      _toast(`✅ ${json.data.total_assets_indexed} activo(s) indexado(s) en Knowledge Catalog.`, "success");
    } catch (err) {
      _toast(err.message, "error");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "📥 Indexar TODO en Knowledge Catalog"; }
    }
  }

  function ksRenderCoverageDashboard(data) {
    const kpiBar = document.getElementById("ks-coverage-kpis");
    const totalSdp = data.sdp_total_products || 6;
    if (kpiBar) {
      kpiBar.replaceChildren(
        ksEl("span", { className: "stat-metric-badge badge-emerald", text: `☁️ ${data.project_id} (${data.location})` }),
        ksEl("span", { className: "stat-metric-badge badge-blue", text: `📦 ${data.total_resources_discovered} Recursos Live` }),
        ksEl("span", { className: "stat-metric-badge badge-emerald", text: `🛡️ ${data.sdp_active_products}/${totalSdp} SDP Activos` }),
        ksEl("span", { className: "stat-metric-badge badge-purple", text: `📊 ${(data.sdp_table_profiles || []).length} BQ + ${(data.sdp_file_profiles || []).length} GCS Profiles` })
      );
    }

    const grid = document.getElementById("ks-coverage-grid");
    if (grid) {
      grid.replaceChildren(...(data.product_coverage || []).map((pc) => {
        const tok = ksColorTokens(pc.color);
        const isOk = pc.api_status === "ok";
        const children = [
          ksEl("div", { style: "display:flex;justify-content:space-between;align-items:flex-start;gap:0.4rem;" }, [
            ksEl("div", { style: "font-weight:700;font-size:0.92rem;color:#1e293b;", text: `${pc.icon} ${pc.name}` }),
            ksEl("span", {
              style: pc.discovery_enabled
                ? "font-size:0.67rem;font-weight:700;padding:0.14rem 0.48rem;border-radius:999px;background:#e6f4ea;color:#137333;border:1px solid #ceead6;white-space:nowrap;"
                : "font-size:0.67rem;font-weight:700;padding:0.14rem 0.48rem;border-radius:999px;background:#fce8e6;color:#c5221f;border:1px solid #fad2cf;white-space:nowrap;",
              text: pc.discovery_enabled ? "✓ Discovery enabled" : "! Action required",
            }),
          ]),
          ksEl("div", { style: "font-size:0.72rem;color:#64748b;", text: pc.secondary_metric || "" }),
          ksEl("div", { style: "display:flex;flex-direction:column;gap:0.24rem;font-size:0.77rem;border-top:1px solid #e5e7eb;padding-top:0.42rem;" }, [
            ksEl("div", { style: "display:flex;justify-content:space-between;" }, [ksEl("span", { text: "Total profiles" }), ksEl("strong", { text: String(pc.total_profiles ?? 0) })]),
            ksEl("div", { style: "display:flex;justify-content:space-between;" }, [ksEl("span", { text: "Total resources" }), ksEl("strong", { style: `color:${tok.text};font-size:0.88rem;`, text: String(pc.total_resources ?? 0) })]),
            ksEl("div", { style: "display:flex;justify-content:space-between;" }, [ksEl("span", { text: "Configurations" }), ksEl("strong", { text: String(pc.configs_count ?? 0) })]),
            ksEl("div", { style: "display:flex;justify-content:space-between;" }, [
              ksEl("span", { text: "Last update" }),
              ksEl("span", { style: "font-size:0.7rem;color:#64748b;", text: pc.last_update ? String(pc.last_update).slice(0, 16).replace("T", " ") : "—" }),
            ]),
          ]),
        ];
        if (!isOk && pc.api_error) {
          children.push(ksEl("div", { style: "font-size:0.68rem;color:#c5221f;background:#fce8e6;padding:0.36rem 0.5rem;border-radius:6px;border:1px solid #fad2cf;" }, [
            ksEl("div", { text: ksTrunc(pc.api_error, 118) }),
            pc.api_remediation
              ? ksEl("button", { type: "button", className: "btn-secondary", style: "margin-top:0.28rem;font-size:0.64rem;padding:0.14rem 0.42rem;background:#fff;color:#c5221f;border-color:#fad2cf;font-weight:700;", text: "📋 Copiar gcloud enable", onClick: () => ksCopyText(pc.api_remediation, "comando gcloud") })
              : null,
          ]));
        }
        children.push(ksEl("div", { style: "display:flex;justify-content:flex-end;" }, [
          ksEl("a", { href: pc.console_url || "#", target: "_blank", rel: "noopener noreferrer", style: `font-size:0.71rem;font-weight:600;color:${tok.text};text-decoration:none;`, text: "Abrir en GCP Console ↗" }),
        ]));
        return ksEl("div", {
          className: "pastel-card",
          style: `background:linear-gradient(180deg, ${tok.bg} 0%, #FFFFFF 34%);border:1.5px solid ${tok.border};border-radius:12px;padding:0.95rem 1.05rem;display:flex;flex-direction:column;justify-content:space-between;gap:0.48rem;`,
        }, children);
      }));
    }

    const bucketListEl = document.getElementById("ks-gcs-buckets-list");
    const buckets = data.gcs_buckets || [];
    if (bucketListEl) {
      bucketListEl.replaceChildren(...(buckets.length
        ? buckets.map((b) => ksEl("button", {
            type: "button", className: "btn-secondary",
            style: `font-size:0.74rem;padding:0.3rem 0.66rem;background:${KSState.selectedBucket === b.name ? "#34A853" : "#e6f4ea"};color:${KSState.selectedBucket === b.name ? "#fff" : "#137333"};border:1px solid #ceead6;border-radius:999px;font-weight:600;`,
            text: `🪣 ${b.name} (${b.location || ""})`,
            onClick: () => ksBrowseGcsBucket(b.name),
          }))
        : [ksEl("span", { style: "font-size:0.76rem;color:#64748b;", text: "No se encontraron buckets GCS." })]));
    }

    ksRenderSdpProfilesTable(data);

    const extraEl = document.getElementById("ks-other-products-list");
    if (extraEl) {
      const cfgs = data.sdp_configs || [];
      const csql = data.cloud_sql_instances || [];
      const vtx = data.vertex_datasets || [];
      const vtxJ = data.vertex_tuning_jobs || [];
      const secs = data.secrets_metadata || [];
      const egs = data.dataplex_entry_groups || [];
      const gls = data.kc_glossaries || [];
      extraEl.replaceChildren(ksEl("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(255px,1fr));gap:0.8rem;" }, [
        ksEl("div", { style: "background:#f9fafb;border:1px solid #e2e8f0;border-radius:10px;padding:0.8rem;" }, [
          ksEl("div", { style: "font-weight:700;font-size:0.8rem;margin-bottom:0.4rem;", text: `🛡️ SDP Discovery Configs (${cfgs.length})` }),
          ...(cfgs.length ? cfgs.map((c) => ksEl("div", { style: "font-size:0.72rem;padding:0.28rem 0;border-bottom:1px dashed #e2e8f0;" }, [
            ksEl("strong", { text: `${c.display_name} ` }),
            ksEl("span", { style: `color:${c.status === "RUNNING" ? "#137333" : "#b06000"};font-weight:700;`, text: `[${c.status}]` }),
            ksEl("div", { style: "color:#64748b;font-size:0.68rem;", text: `${c.location} · ${(c.targets || []).join(", ")}` }),
          ])) : [ksEl("div", { style: "font-size:0.72rem;color:#64748b;", text: "Sin configuraciones." })]),
        ]),
        ksEl("div", { style: "background:#f9fafb;border:1px solid #e2e8f0;border-radius:10px;padding:0.8rem;" }, [
          ksEl("div", { style: "font-weight:700;font-size:0.8rem;margin-bottom:0.4rem;", text: `🐘 Cloud SQL (${csql.length}) · 🤖 Vertex AI (${vtx.length} DS · ${vtxJ.length} Jobs)` }),
          ...csql.map((i) => ksEl("div", { style: "font-size:0.72rem;padding:0.2rem 0;", text: `🐘 ${i.name} (${i.database_version || ""})` })),
          ...vtx.map((v) => ksEl("div", { style: "font-size:0.72rem;padding:0.2rem 0;", text: `🤖 ${v.display_name || v.name}` })),
          ...vtxJ.map((j) => ksEl("div", { style: "font-size:0.72rem;padding:0.2rem 0;", text: `🎛️ ${j.display_name || j.name}` })),
          ...(!csql.length && !vtx.length && !vtxJ.length ? [ksEl("div", { style: "font-size:0.72rem;color:#64748b;", text: `0 instancias/datasets en ${data.location}.` })] : []),
        ]),
        ksEl("div", { style: "background:#f9fafb;border:1px solid #e2e8f0;border-radius:10px;padding:0.8rem;" }, [
          ksEl("div", { style: "font-weight:700;font-size:0.8rem;margin-bottom:0.4rem;", text: `🔐 Secrets (${secs.length}) · 📚 KC Groups (${egs.length}) · Glossaries (${gls.length})` }),
          ...secs.slice(0, 6).map((s) => ksEl("div", { style: "font-size:0.72rem;padding:0.18rem 0;", text: `🔐 ${s.name} (${s.replication})` })),
          ...egs.slice(0, 6).map((g) => ksEl("div", { style: "font-size:0.72rem;padding:0.18rem 0;", text: `📚 ${g.id} (${g.location})` })),
          ...gls.slice(0, 6).map((gl) => ksEl("div", { style: "font-size:0.72rem;padding:0.18rem 0;", text: `📖 ${gl.display_name || gl.id} (${gl.term_count})` })),
          ...(!secs.length && !egs.length && !gls.length ? [ksEl("div", { style: "font-size:0.72rem;color:#64748b;", text: "Sin secretos ni Entry Groups custom." })] : []),
        ]),
      ]));
    }
  }

  function ksRenderSdpProfilesTable(data) {
    const wrap = document.getElementById("ks-sdp-profiles-container");
    if (!wrap) return;
    const fProfs = data.sdp_file_profiles || [];
    const tProfs = data.sdp_table_profiles || [];
    if (!fProfs.length && !tProfs.length) { wrap.replaceChildren(); return; }
    const mode = KSState.sdpProfileTab === "table" && tProfs.length ? "table" : (fProfs.length ? "file" : "table");
    const rows = mode === "file" ? fProfs : tProfs;

    wrap.replaceChildren(
      ksEl("div", { className: "pastel-card", style: "background:#fff;border:1.5px solid #feefc3;border-radius:12px;padding:0.9rem 1.05rem;" }, [
        ksEl("div", { style: "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.5rem;" }, [
          ksEl("h3", { style: "font-size:0.86rem;font-weight:700;margin:0;color:#b06000;", text: "🛡️ Perfiles Reales de Sensibilidad — Sensitive Data Protection (SDP)" }),
          ksEl("div", { style: "display:flex;gap:0.35rem;" }, [
            ksEl("button", { type: "button", className: `ks-service-pill${mode === "file" ? " active" : ""}`, text: `🪣 Cloud Storage (${fProfs.length})`, onClick: () => { KSState.sdpProfileTab = "file"; ksRenderSdpProfilesTable(data); } }),
            ksEl("button", { type: "button", className: `ks-service-pill${mode === "table" ? " active" : ""}`, text: `📊 BigQuery / SQL (${tProfs.length})`, onClick: () => { KSState.sdpProfileTab = "table"; ksRenderSdpProfilesTable(data); } }),
          ]),
        ]),
        ksEl("div", { style: "max-height:215px;overflow:auto;border:1px solid #e2e8f0;border-radius:8px;" }, [
          ksEl("table", { style: "width:100%;border-collapse:collapse;font-size:0.73rem;" }, [
            ksEl("thead", {}, [ksEl("tr", { style: "background:#fef7e0;color:#b06000;text-align:left;" }, [
              ksEl("th", { style: "padding:0.4rem 0.6rem;", text: "Recurso" }),
              ksEl("th", { style: "padding:0.4rem 0.5rem;", text: "Región" }),
              ksEl("th", { style: "padding:0.4rem 0.5rem;", text: "Sensitivity" }),
              ksEl("th", { style: "padding:0.4rem 0.5rem;", text: "Data Risk" }),
            ])]),
            ksEl("tbody", {}, rows.slice(0, 30).map((p) => ksEl("tr", { style: "border-top:1px solid #eef0f2;" }, [
              ksEl("td", { style: "padding:0.35rem 0.6rem;font-family:'JetBrains Mono',monospace;font-size:0.7rem;word-break:break-all;", text: mode === "file" ? (p.file_store_path || p.full_resource || p.name) : (p.dataset_id && p.table_id ? `${p.dataset_id}.${p.table_id}` : p.name) }),
              ksEl("td", { style: "padding:0.35rem 0.5rem;", text: p.location || "us" }),
              ksEl("td", { style: "padding:0.35rem 0.5rem;" }, [ksScoreBadge(p.sensitivity)]),
              ksEl("td", { style: "padding:0.35rem 0.5rem;" }, [ksScoreBadge(p.data_risk)]),
            ]))),
          ]),
        ]),
      ])
    );
  }

  function ksRenderGcsObjectsTable(out, objs, headerText) {
    if (!objs.length) {
      out.replaceChildren(ksEl("div", { style: "font-size:0.76rem;color:#64748b;padding:0.6rem;background:#f8f9fa;border-radius:8px;", text: headerText }));
      return;
    }
    out.replaceChildren(
      ksEl("div", { style: "font-size:0.74rem;color:#64748b;margin-bottom:0.35rem;", text: headerText }),
      ksEl("div", { style: "max-height:245px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px;" }, [
        ksEl("table", { style: "width:100%;border-collapse:collapse;font-size:0.74rem;" }, [
          ksEl("thead", {}, [ksEl("tr", { style: "background:#e6f4ea;color:#137333;text-align:left;" }, [
            ksEl("th", { style: "padding:0.42rem 0.6rem;", text: "Archivo (GCS URI)" }),
            ksEl("th", { style: "padding:0.42rem 0.45rem;", text: "Tipo" }),
            ksEl("th", { style: "padding:0.42rem 0.45rem;", text: "Tamaño" }),
            ksEl("th", { style: "padding:0.42rem 0.6rem;text-align:right;", text: "Acción" }),
          ])]),
          ksEl("tbody", {}, objs.map((o) => {
            const bkt = o.bucket || KSState.selectedBucket;
            const icon = o.ext === ".pdf" ? "📕" : o.ext === ".docx" ? "📝" : o.ext === ".md" ? "📘" : "📄";
            const canOkf = [".pdf", ".docx", ".md", ".markdown", ".csv", ".tsv", ".json", ".yaml", ".yml", ".txt"].includes(o.ext);
            return ksEl("tr", { style: "border-top:1px solid #eef0f2;" }, [
              ksEl("td", { style: "padding:0.38rem 0.6rem;font-family:'JetBrains Mono',monospace;font-size:0.71rem;word-break:break-all;", text: `${icon} gs://${bkt}/${o.name}` }),
              ksEl("td", { style: "padding:0.38rem 0.45rem;" }, [ksEl("code", { text: o.ext || "bin" })]),
              ksEl("td", { style: "padding:0.38rem 0.45rem;white-space:nowrap;", text: ksFormatBytes(o.size_bytes) }),
              ksEl("td", { style: "padding:0.38rem 0.6rem;text-align:right;white-space:nowrap;" }, [
                canOkf
                  ? ksEl("button", { type: "button", className: "btn-secondary", style: "font-size:0.68rem;padding:0.2rem 0.56rem;background:#e8f0fe;color:#1a73e8;border-color:#aecbfa;font-weight:700;", text: "⚡ Generar OKF", onClick: () => ksConvertGcsFileToOkf(bkt, o.name) })
                  : ksEl("span", { style: "font-size:0.67rem;color:#64748b;", text: "Solo catálogo" }),
              ]),
            ]);
          })),
        ]),
      ])
    );
  }

  async function ksBrowseGcsBucket(bucketName) {
    KSState.selectedBucket = bucketName;
    if (KSState.scanData) ksRenderCoverageDashboard(KSState.scanData);
    const onlyDocs = document.getElementById("ks-gcs-only-docs")?.checked ?? true;
    const out = document.getElementById("ks-gcs-objects-container");
    if (out) out.replaceChildren(ksEl("div", { style: "font-size:0.76rem;color:#1a73e8;padding:0.5rem;", text: `⏳ Listando gs://${bucketName}...` }));
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/gcs/objects?bucket=${encodeURIComponent(bucketName)}&only_docs=${onlyDocs}`);
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "Error listando bucket");
      const objs = json.data.objects || [];
      ksRenderGcsObjectsTable(out, objs, objs.length ? `${objs.length} de ${json.data.total_scanned} archivo(s) en gs://${bucketName}:` : `Sin documentos en gs://${bucketName} (${json.data.total_scanned} revisados).`);
    } catch (err) {
      if (out) out.replaceChildren(ksEl("div", { style: "color:#c5221f;font-size:0.76rem;", text: err.message }));
    }
  }

  async function ksScanAllGcsBuckets() {
    const btn = document.getElementById("ks-btn-scan-all-gcs");
    const out = document.getElementById("ks-gcs-objects-container");
    const onlyDocs = document.getElementById("ks-gcs-only-docs")?.checked ?? true;
    const proj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";
    KSState.selectedBucket = "";
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Escaneando..."; }
    if (out) out.replaceChildren(ksEl("div", { style: "font-size:0.76rem;color:#137333;padding:0.5rem;", text: `🔎 Escaneando todos los buckets de ${proj}...` }));
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/gcs/scan-all?project_id=${encodeURIComponent(proj)}&only_docs=${onlyDocs}`);
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "Error en escaneo batch");
      const d = json.data;
      const extStr = Object.entries(d.by_extension || {}).map(([k, v]) => `${k}: ${v}`).join(" · ");
      ksRenderGcsObjectsTable(out, d.objects || [], `✅ ${d.buckets_scanned} bucket(s) · ${d.total_docs_found} archivo(s)${extStr ? ` (${extStr})` : ""}:`);
      _toast(`✅ ${d.total_docs_found} archivo(s) en ${d.buckets_scanned} bucket(s).`, "success");
    } catch (err) {
      if (out) out.replaceChildren(ksEl("div", { style: "color:#c5221f;font-size:0.76rem;", text: err.message }));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🔎 Escanear TODOS los Buckets"; }
    }
  }

  // =========================================================================
  // TAB 3: INSIGHTS SCAN GRAPH (Foto 1 — Usage-based + Inferred Joins)
  // =========================================================================
  async function ksLoadInsights(autoRender = false) {
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/insights`);
      const json = await res.json();
      if (res.ok && json.status === "success") {
        KSState.insights = json.data;
        const bdg = document.getElementById("ks-insights-count-badge");
        if (bdg && json.data?.stats) bdg.textContent = `${json.data.stats.nodes_count || 0}`;
        if (autoRender || KSState.subtab === "insights") ksRenderInsightsGraph();
      }
    } catch (_err) { /* silent */ }
  }

  async function ksRunInsightsScan() {
    const btn = document.getElementById("ks-btn-insights-scan");
    const days = parseInt(document.getElementById("ks-insights-days")?.value || "30", 10);
    const liveBq = document.getElementById("ks-insights-live-bq")?.checked ?? true;
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Escaneando joins..."; }
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/insights/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days_back: days, include_inferred: true, include_live_bq_tables: liveBq }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "Error en Insights Scan");
      KSState.insights = json.data;
      KSState.selectedNodeId = null;
      KSState.selectedEdgeIdx = null;
      KSState.nodePositions = {};
      const bdg = document.getElementById("ks-insights-count-badge");
      if (bdg) bdg.textContent = `${json.data.stats.nodes_count || 0}`;
      ksRenderInsightsGraph();
      _toast(`✅ ${json.data.stats.nodes_count} nodos y ${json.data.stats.edges_count} relaciones.`, "success");
    } catch (err) {
      _toast(err.message, "error");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🔍 Escanear Insights (BQ + Multi-Cloud)"; }
    }
  }

  async function ksImportInsightsFile(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/insights/import-json`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: parsed, source_label: file.name }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "JSON inválido");
      KSState.insights = json.data;
      KSState.selectedNodeId = null;
      KSState.selectedEdgeIdx = null;
      KSState.nodePositions = {};
      const bdg = document.getElementById("ks-insights-count-badge");
      if (bdg) bdg.textContent = `${json.data.stats.nodes_count || 0}`;
      ksRenderInsightsGraph();
      _toast(`✅ Importado ${file.name}: ${json.data.stats.nodes_count} nodos, ${json.data.stats.edges_count} joins.`, "success");
    } catch (err) {
      _toast(`❌ Error importando JSON: ${err.message}`, "error");
    } finally {
      inputEl.value = "";
    }
  }

  function ksRenderInsightsGraph() {
    const g = KSState.insights;
    const legendEl = document.getElementById("ks-graph-legend");
    const svgWrap = document.getElementById("ks-graph-svg-wrap");
    const notesEl = document.getElementById("ks-graph-notes");
    const inspEl = document.getElementById("ks-graph-inspector");
    if (!svgWrap || !legendEl) return;

    if (!g || !(g.nodes || []).length) {
      legendEl.replaceChildren(ksEl("div", { style: "font-size:0.78rem;color:#64748b;", text: "0 nodes, 0 edges" }));
      svgWrap.replaceChildren(ksEl("div", {
        style: "display:flex;flex-direction:column;align-items:center;justify-content:center;height:380px;color:#64748b;text-align:center;padding:1.5rem;background:radial-gradient(#d2e3fc 1px, #fbfdff 1px);background-size:18px 18px;border-radius:10px;border:1px solid #aecbfa;",
      }, [
        ksEl("div", { style: "font-size:2rem;margin-bottom:0.4rem;", text: "🕸️" }),
        ksEl("strong", { style: "color:#1a73e8;", text: "Grafo listo para escanear" }),
        ksEl("p", { style: "font-size:0.78rem;max-width:440px;margin:0.35rem 0 0.8rem;", text: "Descubre joins reales Usage-based desde BigQuery + relaciones Inferred multi-cloud, o importa insights_final.json." }),
        ksEl("button", { type: "button", className: "btn-primary", style: "font-size:0.77rem;padding:0.42rem 0.95rem;", text: "🔍 Escanear ahora", onClick: ksRunInsightsScan }),
      ]));
      if (notesEl) notesEl.replaceChildren();
      if (inspEl) inspEl.replaceChildren();
      return;
    }

    const allNodes = g.nodes || [];
    const allEdges = g.edges || [];
    const filter = KSState.insightsFilter || "all";
    const visibleEdges = allEdges.filter((e) => {
      if (filter === "usage") return e.origin === "usage-based" || e.origin === "both";
      if (filter === "inferred") return e.origin === "inferred" || e.origin === "both";
      if (filter === "cross") return !!e.cross_engine;
      return true;
    });

    const engineBg = (eng) => eng === "mysql" ? "#34A853" : (eng === "postgresql" ? "#7627BB" : "#1A73E8");

    const filterBtns = [
      ksEl("button", { type: "button", style: `font-size:0.66rem;padding:0.18rem 0.44rem;border-radius:5px;cursor:pointer;border:1px solid #d2e3fc;background:${filter === "all" ? "#4285F4" : "#f1f3f4"};color:${filter === "all" ? "#fff" : "#3c4043"};font-weight:600;`, text: `Todos ${allEdges.length}`, onClick: () => { KSState.insightsFilter = "all"; KSState.selectedEdgeIdx = null; ksRenderInsightsGraph(); } }),
      ksEl("button", { type: "button", style: `font-size:0.66rem;padding:0.18rem 0.44rem;border-radius:5px;cursor:pointer;border:1px solid #dadce0;background:${filter === "inferred" ? "#5f6368" : "#f1f3f4"};color:${filter === "inferred" ? "#fff" : "#3c4043"};font-weight:600;`, text: `Inferred ${g.stats?.inferred || 0}`, onClick: () => { KSState.insightsFilter = "inferred"; KSState.selectedEdgeIdx = null; ksRenderInsightsGraph(); } }),
      ksEl("button", { type: "button", style: `font-size:0.66rem;padding:0.18rem 0.44rem;border-radius:5px;cursor:pointer;border:1px solid #a8dab5;background:${filter === "usage" ? "#34A853" : "#e6f4ea"};color:${filter === "usage" ? "#fff" : "#137333"};font-weight:600;`, text: `Usage-based ${g.stats?.usage_based || 0}`, onClick: () => { KSState.insightsFilter = "usage"; KSState.selectedEdgeIdx = null; ksRenderInsightsGraph(); } }),
    ];
    if ((g.stats?.cross_engine || 0) > 0) {
      filterBtns.push(ksEl("button", { type: "button", style: `font-size:0.66rem;padding:0.18rem 0.44rem;border-radius:5px;cursor:pointer;border:1px solid #fde293;background:${filter === "cross" ? "#fbbc04" : "#fef7e0"};color:#5c3c00;font-weight:700;`, text: `Multi-Cloud ${g.stats.cross_engine}`, onClick: () => { KSState.insightsFilter = "cross"; KSState.selectedEdgeIdx = null; ksRenderInsightsGraph(); } }));
    }

    legendEl.replaceChildren(
      ksEl("div", { style: "font-weight:700;font-size:0.84rem;color:#1e293b;margin-bottom:0.5rem;display:flex;justify-content:space-between;" }, [
        ksEl("span", { text: `${allNodes.length} nodes, ${visibleEdges.length} edges` }),
        KSState.selectedNodeId ? ksEl("button", { type: "button", style: "border:none;background:none;color:#1a73e8;font-size:0.7rem;cursor:pointer;font-weight:700;", text: "Limpiar", onClick: () => { KSState.selectedNodeId = null; KSState.selectedEdgeIdx = null; ksRenderInsightsGraph(); } }) : null,
      ]),
      ksEl("div", { style: "display:flex;flex-wrap:wrap;gap:0.3rem;max-height:290px;overflow-y:auto;align-content:flex-start;" }, allNodes.map((n) => {
        const active = KSState.selectedNodeId === n.id;
        return ksEl("button", {
          type: "button",
          title: `${n.full_name || n.label} (${n.engine})`,
          style: `border:${active ? "2px solid #202124" : "1px solid transparent"};background:${engineBg(n.engine)};color:#fff;font-family:'JetBrains Mono',monospace;font-size:0.65rem;font-weight:700;padding:0.2rem 0.44rem;border-radius:5px;cursor:pointer;opacity:${KSState.selectedNodeId && !active ? "0.42" : "1"};max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;`,
          onClick: () => { KSState.selectedNodeId = active ? null : n.id; KSState.selectedEdgeIdx = null; ksRenderInsightsGraph(); },
        }, [`${n.label} `, ksEl("span", { style: "opacity:0.8;", text: String(n.degree || 0) })]);
      })),
      ksEl("div", { style: "display:flex;flex-wrap:wrap;gap:0.28rem;margin-top:0.6rem;padding-top:0.5rem;border-top:1px solid #e5e7eb;" }, filterBtns),
      ksEl("div", { style: "margin-top:0.42rem;font-size:0.64rem;color:#64748b;display:flex;gap:0.5rem;flex-wrap:wrap;" }, [
        ksEl("span", {}, [ksEl("b", { style: "color:#1A73E8;", text: "■ " }), "BigQuery"]),
        ksEl("span", {}, [ksEl("b", { style: "color:#34A853;", text: "■ " }), "MySQL"]),
        ksEl("span", {}, [ksEl("b", { style: "color:#7627BB;", text: "■ " }), "PostgreSQL"]),
      ])
    );

    // Show top 26 nodes if dense unless a node is selected (keeps graph clean & readable!)
    const displayNodes = KSState.selectedNodeId
      ? allNodes.filter((n) => n.id === KSState.selectedNodeId || visibleEdges.some((e) => (e.source === KSState.selectedNodeId && e.target === n.id) || (e.target === KSState.selectedNodeId && e.source === n.id)))
      : allNodes.slice(0, 26);
    const displayIds = new Set(displayNodes.map((n) => n.id));
    const displayEdges = visibleEdges.filter((e) => displayIds.has(e.source) && displayIds.has(e.target));

    const W = 780, H = 430, cx = W / 2, cy = H / 2;
    const pos = {};
    const cnt = displayNodes.length;
    displayNodes.forEach((n, idx) => {
      if (KSState.selectedNodeId === n.id) {
        pos[n.id] = { x: cx, y: cy };
        return;
      }
      const inner = cnt > 12 && !KSState.selectedNodeId ? Math.ceil(cnt / 3) : 0;
      const ring = inner > 0 && idx < inner ? 0.52 : 1.0;
      const ringItems = inner > 0 ? (ring < 1 ? inner : cnt - inner) : (KSState.selectedNodeId ? Math.max(1, cnt - 1) : cnt);
      const ringIdx = inner > 0 && ring === 1 ? idx - inner : idx;
      const angle = (2 * Math.PI * ringIdx) / Math.max(1, ringItems) - Math.PI / 2 + (ring < 1 ? 0.3 : 0);
      pos[n.id] = { x: Math.round(cx + W * 0.39 * ring * Math.cos(angle)), y: Math.round(cy + H * 0.4 * ring * Math.sin(angle)) };
    });

    const svg = ksSvg("svg", {
      viewBox: `0 0 ${W} ${H}`,
      style: "width:100%;height:420px;background:radial-gradient(#d2e3fc 1px, #fbfdff 1px);background-size:18px 18px;border-radius:10px;border:1px solid #aecbfa;",
    });

    displayEdges.forEach((e, i) => {
      const p1 = pos[e.source], p2 = pos[e.target];
      if (!p1 || !p2) return;
      const isUsage = e.origin === "usage-based" || e.origin === "both";
      const isSel = KSState.selectedEdgeIdx === i;
      const stroke = isSel ? "#EA4335" : (e.cross_engine ? "#F9AB00" : (isUsage ? "#1A73E8" : "#9AA0A6"));
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
      const dx = p2.y - p1.y, dy = p1.x - p2.x, len = Math.hypot(dx, dy) || 1;
      const bend = (i % 2 === 0 ? 1 : -1) * Math.min(20, len * 0.07);
      const qx = Math.round(mx + (dx / len) * bend), qy = Math.round(my + (dy / len) * bend);
      const dPath = `M ${p1.x} ${p1.y} Q ${qx} ${qy} ${p2.x} ${p2.y}`;
      const showLbl = displayEdges.length <= 22 || !!KSState.selectedNodeId || isSel;

      const ge = ksSvg("g", { style: "cursor:pointer;", opacity: isSel ? "1" : "0.78", onClick: () => { KSState.selectedEdgeIdx = i; ksRenderInsightsGraph(); } }, [
        ksSvg("path", { d: dPath, fill: "none", stroke, "stroke-width": String(isSel ? 3 : (isUsage ? 2.2 : 1.3)), "stroke-dasharray": isUsage ? null : "5,4" }),
        ksSvg("path", { d: dPath, fill: "none", stroke: "transparent", "stroke-width": "10" }),
      ]);
      if (showLbl) {
        ge.appendChild(ksSvg("rect", { x: String(qx - 36), y: String(qy - 7.5), width: "72", height: "14", rx: "4", fill: isUsage ? "#E8F0FE" : "#F1F3F4", stroke, "stroke-width": "0.6" }));
        ge.appendChild(ksSvg("text", { x: String(qx), y: String(qy + 2.5), "text-anchor": "middle", "font-size": "7.8", "font-weight": "600", fill: isUsage ? "#1967D2" : "#5F6368", text: e.origin === "both" ? "Both" : (isUsage ? "Usage-based" : "Inferred") }));
      }
      svg.appendChild(ge);
    });

    displayNodes.forEach((n) => {
      const p = pos[n.id];
      const lbl = ksTrunc(n.label, 19);
      const w = Math.max(72, lbl.length * 6.2 + 16);
      const isSel = KSState.selectedNodeId === n.id;
      const fill = engineBg(n.engine);
      svg.appendChild(ksSvg("g", { style: "cursor:pointer;", onClick: () => { KSState.selectedNodeId = isSel ? null : n.id; KSState.selectedEdgeIdx = null; ksRenderInsightsGraph(); } }, [
        ksSvg("rect", { x: String(p.x - w / 2), y: String(p.y - 12), width: String(w), height: "24", rx: "6", fill, stroke: isSel ? "#202124" : "#fff", "stroke-width": String(isSel ? 2.5 : 1.4) }),
        ksSvg("text", { x: String(p.x), y: String(p.y + 3.5), "text-anchor": "middle", "font-family": "monospace", "font-size": "9", "font-weight": "700", fill: "#fff", text: lbl }),
      ]));
    });

    svgWrap.replaceChildren(svg);
    if (notesEl) {
      const extraNote = !KSState.selectedNodeId && allNodes.length > 26
        ? `Mostrando top 26 de ${allNodes.length} tablas en el lienzo (haz clic en cualquier tabla de la izquierda para enfocar sus joins).`
        : null;
      notesEl.replaceChildren(...[...(g.notes || []), ...(extraNote ? [extraNote] : [])].map((t) => ksEl("span", { style: "font-size:0.71rem;color:#64748b;margin-right:0.85rem;", text: `• ${t}` })));
    }
    if (inspEl) {
      if (KSState.selectedEdgeIdx !== null && displayEdges[KSState.selectedEdgeIdx]) {
        const e = displayEdges[KSState.selectedEdgeIdx];
        inspEl.replaceChildren(ksEl("div", { style: "background:#e8f0fe;border:1px solid #aecbfa;border-radius:8px;padding:0.6rem 0.85rem;font-size:0.76rem;" }, [
          ksEl("strong", { text: `🔗 ${e.label}: ` }),
          ksEl("code", { text: e.source }), " ↔ ", ksEl("code", { text: e.target }),
          e.condition ? ksEl("span", {}, [" · ON ", ksEl("code", { text: e.condition })]) : null,
          e.sample_sql ? ksEl("pre", { style: "margin-top:0.35rem;background:#fff;padding:0.45rem;border-radius:6px;font-size:0.7rem;max-height:105px;overflow:auto;", text: e.sample_sql }) : null,
        ]));
      } else if (KSState.selectedNodeId) {
        inspEl.replaceChildren(ksEl("div", { style: "background:#e6f4ea;border:1px solid #ceead6;border-radius:8px;padding:0.55rem 0.85rem;font-size:0.75rem;", text: `📌 Enfocando '${KSState.selectedNodeId}': ${displayEdges.length} relación(es). Haz clic en cualquier línea para ver la condición JOIN ON.` }));
      } else {
        inspEl.replaceChildren(ksEl("div", { style: "font-size:0.72rem;color:#64748b;", text: "💡 Haz clic en cualquier tabla (izquierda o grafo) para centrar sus relaciones y ver sus joins JOIN ON." }));
      }
    }
  }

  // =========================================================================
  // TAB 4: OKF v0.2 BUNDLE STUDIO & TERRAFORM IaC
  // =========================================================================
  async function ksLoadLatestOkf() {
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/okf/latest`);
      const json = await res.json();
      if (res.ok && json.status === "success" && json.data) {
        KSState.okfBundle = json.data;
        if (KSState.subtab === "okf") ksRenderOkfBundle();
      }
    } catch (_err) { /* silent */ }
  }

  async function ksGenerateOkfBundle() {
    const btn = document.getElementById("ks-btn-okf-gen");
    const csId = document.getElementById("ks-okf-id")?.value.trim() || "enterprise-governance-context";
    const title = document.getElementById("ks-okf-title")?.value.trim() || "Enterprise Data Governance Context Set";
    const location = document.getElementById("ks-okf-location")?.value.trim() || "us";
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Generando OKF v0.2..."; }
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/okf/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context_set_id: csId, title, location,
          include_tables: document.getElementById("ks-okf-inc-tables")?.checked ?? true,
          include_documents: document.getElementById("ks-okf-inc-docs")?.checked ?? true,
          include_glossary: document.getElementById("ks-okf-inc-glossary")?.checked ?? true,
          include_multiproduct: document.getElementById("ks-okf-inc-mp")?.checked ?? true,
          save_to_disk: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "No se pudo generar el bundle OKF.");
      KSState.okfBundle = json.data;
      KSState.selectedOkfFile = json.data.files?.["bundle/agents.md"] ? "bundle/agents.md" : (json.data.file_list?.[0] || "");
      ksRenderOkfBundle();
      _toast(`✅ Bundle OKF v0.2 validado (${json.data.files_count} archivos · ${json.data.validation.passed}/${json.data.validation.total} OK).`, "success");
    } catch (err) {
      _toast(err.message, "error");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "✨ Generar & Validar Bundle OKF"; }
    }
  }

  function ksRenderOkfBundle() {
    const wrap = document.getElementById("ks-okf-output");
    if (!wrap) return;
    const b = KSState.okfBundle;
    if (!b) {
      wrap.replaceChildren(ksEl("div", {
        className: "pastel-card",
        style: "text-align:center;padding:1.4rem;background:#f8fafc;border:1.5px dashed #cbd5e1;border-radius:10px;font-size:0.79rem;color:#64748b;",
        text: "Presiona '✨ Generar & Validar Bundle OKF' arriba para empaquetar tus tablas, PDFs, /OKF/glossary y snapshot SDP en un .ZIP validado.",
      }));
      return;
    }

    const val = b.validation || { checks: [], passed: 0, total: 0, valid: false };
    const fileList = b.file_list || Object.keys(b.files || {});
    const curFile = KSState.selectedOkfFile && b.files?.[KSState.selectedOkfFile] ? KSState.selectedOkfFile : fileList[0];
    const curContent = curFile ? (b.files[curFile] || "") : "";

    wrap.replaceChildren(
      ksEl("div", {
        style: `display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.6rem;background:${val.valid ? "#e6f4ea" : "#fce8e6"};border:1.5px solid ${val.valid ? "#ceead6" : "#fad2cf"};border-radius:10px;padding:0.7rem 1rem;margin-bottom:0.8rem;`,
      }, [
        ksEl("div", { style: `font-size:0.78rem;color:${val.valid ? "#137333" : "#c5221f"};` }, [
          ksEl("strong", { text: val.valid ? "✅ Validación OKF v0.2 APROBADA (0 errores)" : "⚠️ Revisar hallazgos OKF" }),
          ` · ${val.passed}/${val.total} checks · ${b.files_count} archivos · ${b.tables_count} tablas · ${b.documents_count} docs · ${b.glossary_terms_count || 0} términos`,
        ]),
        ksEl("a", { href: `${_apiBase()}/api/knowledge-studio/okf/download-zip`, className: "btn-primary", style: "font-size:0.75rem;padding:0.4rem 0.85rem;text-decoration:none;background:#137333;border-color:#137333;", text: "⬇️ Descargar Bundle .ZIP" }),
      ]),
      ksEl("div", { className: "ks-split-grid", style: "margin-bottom:0.8rem;" }, [
        ksEl("div", { style: "background:#f8f9fa;border:1px solid #e2e8f0;border-radius:10px;padding:0.6rem;max-height:340px;overflow-y:auto;" }, [
          ksEl("div", { style: "font-size:0.68rem;font-weight:800;text-transform:uppercase;color:#64748b;margin-bottom:0.4rem;", text: `Árbol OKF v0.2 (${fileList.length})` }),
          ...fileList.map((f) => ksEl("button", {
            type: "button",
            style: `width:100%;text-align:left;font-family:'JetBrains Mono',monospace;font-size:0.69rem;padding:0.3rem 0.45rem;margin-bottom:0.15rem;border-radius:6px;cursor:pointer;border:1px solid ${f === curFile ? "#4285F4" : "transparent"};background:${f === curFile ? "#e8f0fe" : "transparent"};color:${f === curFile ? "#1a73e8" : "#1e293b"};font-weight:${f === curFile ? "700" : "500"};word-break:break-all;`,
            text: `${f.endsWith(".yaml") ? "⚙️" : f.includes("agents.md") ? "🧭" : f.includes("glossary") ? "📖" : f.includes("/documents/") ? "📄" : "📊"} ${f}`,
            onClick: () => { KSState.selectedOkfFile = f; ksRenderOkfBundle(); },
          })),
        ]),
        ksEl("div", { style: "border:1px solid #aecbfa;border-radius:10px;overflow:hidden;display:flex;flex-direction:column;" }, [
          ksEl("div", { style: "background:#e8f0fe;padding:0.42rem 0.78rem;display:flex;justify-content:space-between;align-items:center;font-family:'JetBrains Mono',monospace;font-size:0.73rem;font-weight:700;color:#1a73e8;" }, [
            ksEl("span", { text: curFile || "" }),
            ksEl("button", { type: "button", className: "btn-secondary", style: "font-size:0.67rem;padding:0.16rem 0.5rem;", text: "📋 Copiar", onClick: () => ksCopyText(curContent, curFile) }),
          ]),
          ksEl("pre", { style: "margin:0;padding:0.8rem;background:#fff;font-size:0.71rem;line-height:1.46;max-height:300px;overflow:auto;white-space:pre-wrap;font-family:'JetBrains Mono',monospace;", text: curContent }),
        ]),
      ]),
      ksEl("div", { style: "background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:0.75rem;" }, [
        ksEl("div", { style: "font-weight:700;font-size:0.79rem;margin-bottom:0.4rem;", text: "🧪 Checklist de Validación OKF v0.2" }),
        ...(val.checks || []).map((c) => ksEl("div", { style: "display:flex;justify-content:space-between;gap:0.5rem;font-size:0.71rem;padding:0.25rem 0;border-bottom:1px dashed #eef0f2;" }, [
          ksEl("span", { text: `${c.status === "PASSED" ? "✅" : c.status === "WARNING" ? "⚠️" : "❌"} ${c.rule}` }),
          ksEl("span", { style: "color:#64748b;text-align:right;", text: c.details || "" }),
        ])),
      ])
    );
  }

  async function ksLoadTerraformIac() {
    const pre = document.getElementById("ks-terraform-code");
    const proj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : "gobiernodatos";
    const loc = (typeof AppState !== "undefined" && AppState.activeLocation) ? AppState.activeLocation : "us-central1";
    const csId = document.getElementById("ks-okf-id")?.value.trim() || "enterprise-governance-context";
    try {
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/terraform-iac?project_id=${encodeURIComponent(proj)}&location=${encodeURIComponent(loc)}&context_set_id=${encodeURIComponent(csId)}`);
      const json = await res.json();
      if (!res.ok || json.status !== "success") throw new Error(json.detail || "No se pudo generar Terraform");
      KSState.terraformHcl = json.data.hcl || "";
      if (pre) { pre.style.display = "block"; pre.textContent = KSState.terraformHcl; }
      _toast("✅ Terraform IaC generado.", "success");
    } catch (err) {
      _toast(err.message, "error");
    }
  }

  function ksCopyTerraformIac() {
    if (!KSState.terraformHcl) {
      ksLoadTerraformIac().then(() => { if (KSState.terraformHcl) ksCopyText(KSState.terraformHcl, "knowledge_catalog_sdp.tf"); });
      return;
    }
    ksCopyText(KSState.terraformHcl, "knowledge_catalog_sdp.tf");
  }

  // =========================================================================
  // TAB 5: PRUEBA EN VIVO DE BÚSQUEDA SEMÁNTICA (Vertex AI Embeddings)
  // Muestra Sin OKF vs. Con OKF + ranking vectorial vs. coincidencia literal
  // =========================================================================
  const KS_SEMANTIC_DEMO_CHIPS = [
    { label: "💳 ¿Cuánto gasta alguien cada vez que compra?", q: "¿Cuánto gasta una persona cada vez que compra?", hint: "Sin usar 'Ticket' ni 'AOV'" },
    { label: "🔁 ¿Qué significa AOV?", q: "¿Qué significa AOV?", hint: "Sinónimo exacto" },
    { label: "🤝 Contrato B2B sin costos de implementación", q: "Contrato B2B sin costos de implementación", hint: "Encuentra ACV" },
    { label: "📉 Ganancia de un producto menor al 15%", q: "¿Qué pasa si la ganancia de un producto baja del 15%?", hint: "Regla de Margen Bruto" },
    { label: "🛒 ¿Quiénes siguen comprando seguido?", q: "¿Cómo medimos los clientes que vuelven a comprar frecuentemente?", hint: "Recurrencia" },
    { label: "🛡️ Correos o teléfonos confidenciales", q: "¿Cómo identifico y protejo correos o teléfonos confidenciales?", hint: "Dato Personal / PII" },
    { label: "✅ ¿Cuándo un comprador cuenta como vigente?", q: "¿Cuándo un comprador se considera vigente en los últimos 3 meses?", hint: "Cliente Activo (90 días)" },
    { label: "💵 Venta real descontando devoluciones e IVA", q: "Venta real descontando cupones, devoluciones e impuestos", hint: "Ingreso Neto" },
  ];

  function ksInitSemanticPlayground() {
    const chipsHost = document.getElementById("ks-semantic-chips");
    if (chipsHost && chipsHost.children.length === 0) {
      KS_SEMANTIC_DEMO_CHIPS.forEach((c) => {
        const btn = ksEl("button", {
          type: "button",
          className: "ks-gcs-chip",
          title: c.hint,
          style: "background:#ffffff;border:1px solid #d8b4fe;color:#6b21a8;font-size:0.72rem;padding:0.26rem 0.62rem;border-radius:999px;cursor:pointer;font-weight:600;",
          text: c.label,
          onClick: () => {
            const inp = document.getElementById("ks-semantic-query-input");
            if (inp) inp.value = c.q;
            ksRunSemanticSearch(c.q);
          },
        });
        chipsHost.appendChild(btn);
      });
    }

    const resHost = document.getElementById("ks-semantic-results");
    if (!KSState.lastSemanticResult && resHost && resHost.children.length === 0) {
      const termsCount = (KSState.glossaryState?.terms || []).length;
      if (termsCount > 0) {
        resHost.replaceChildren(ksEl("div", {
          className: "pastel-card",
          style: "text-align:center;padding:1.6rem 1.2rem;background:#fbfdff;border:1.5px dashed #d8b4fe;border-radius:12px;",
        }, [
          ksEl("div", { style: "font-size:1.85rem;margin-bottom:0.35rem;", text: "✨" }),
          ksEl("div", { style: "font-weight:800;font-size:0.95rem;color:#6b21a8;", text: `Tienes ${termsCount} ficha(s) OKF listas para búsqueda semántica real` }),
          ksEl("p", { style: "font-size:0.77rem;color:#64748b;margin:0.3rem auto 0.85rem;max-width:520px;", text: "Haz clic en cualquiera de las preguntas trampa de arriba (o escribe la tuya) para comparar qué responde el sistema SIN OKF vs. CON OKF + Vertex AI Embeddings." }),
          ksEl("button", {
            type: "button",
            className: "btn-primary",
            style: "background:#9333ea;border-color:#9333ea;font-size:0.79rem;padding:0.46rem 1.05rem;font-weight:700;",
            text: "🚀 Correr primera prueba: '¿Cuánto gasta alguien cada vez que compra?'",
            onClick: () => {
              const q0 = KS_SEMANTIC_DEMO_CHIPS[0].q;
              const inp = document.getElementById("ks-semantic-query-input");
              if (inp) inp.value = q0;
              ksRunSemanticSearch(q0);
            },
          }),
        ]));
      } else {
        resHost.replaceChildren(ksEl("div", {
          className: "pastel-card",
          style: "text-align:center;padding:1.6rem;background:#fef7e0;border:1.5px solid #feefc3;border-radius:12px;",
        }, [
          ksEl("strong", { style: "color:#b06000;", text: "⚠️ Aún no hay fichas en /OKF/glossary" }),
          ksEl("p", { style: "font-size:0.77rem;color:#64748b;margin:0.3rem 0 0.75rem;", text: "Primero sube un PDF en la pestaña '1. PDF → OKF (Gráfico)' y vuelve aquí para probar la búsqueda semántica." }),
          ksEl("button", {
            type: "button",
            className: "btn-primary",
            style: "background:#4285F4;border-color:#4285F4;font-size:0.77rem;",
            text: "← Ir a subir PDF",
            onClick: () => ksSwitchSubtab("pdf_okf"),
          }),
        ]));
      }
    } else if (KSState.lastSemanticResult) {
      ksRenderSemanticResults(KSState.lastSemanticResult);
    }
  }

  async function ksRunSemanticSearch(overrideQuery) {
    const inp = document.getElementById("ks-semantic-query-input");
    const btn = document.getElementById("ks-btn-semantic-search");
    const resHost = document.getElementById("ks-semantic-results");
    const engBadge = document.getElementById("ks-sem-engine-badge");
    const q = String(overrideQuery !== undefined ? overrideQuery : (inp?.value || "")).trim();
    if (!q) {
      _toast("Escribe una pregunta o elige una pregunta trampa.", "warning");
      if (inp) inp.focus();
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Vectorizando..."; }
    if (engBadge) engBadge.textContent = "⏳ Calculando embeddings en Vertex AI...";
    if (resHost) {
      resHost.replaceChildren(ksEl("div", {
        className: "pastel-card",
        style: "padding:1.3rem;text-align:center;background:#faf5ff;border:1px solid #e9d5ff;border-radius:12px;color:#6b21a8;font-size:0.82rem;font-weight:600;",
        text: `🧠 Generando vector de tu consulta y comparando contra /OKF/glossary en Vertex AI...`,
      }));
    }
    try {
      const proj = (typeof AppState !== "undefined" && AppState.activeProjectId) ? AppState.activeProjectId : undefined;
      const loc = (typeof AppState !== "undefined" && AppState.activeLocation) ? AppState.activeLocation : undefined;
      const res = await fetch(`${_apiBase()}/api/knowledge-studio/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q, top_k: 5, include_tables: true, project_id: proj, location: loc }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "success") {
        throw new Error(json.detail || "No se pudo ejecutar la búsqueda semántica.");
      }
      KSState.lastSemanticResult = json.data;
      ksRenderSemanticResults(json.data);
    } catch (err) {
      if (engBadge) engBadge.textContent = "Error";
      if (resHost) {
        resHost.replaceChildren(ksEl("div", {
          className: "pastel-card",
          style: "padding:1rem;background:#fce8e6;border:1px solid #fad2cf;border-radius:12px;color:#c5221f;font-size:0.8rem;",
          text: `❌ ${err.message}`,
        }));
      }
      _toast(err.message, "error");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🔎 Buscar con Embeddings"; }
    }
  }

  function ksRenderSemanticResults(data) {
    const resHost = document.getElementById("ks-semantic-results");
    const engBadge = document.getElementById("ks-sem-engine-badge");
    if (!resHost) return;

    const isVertex = data.engine === "vertex_ai_embeddings";
    if (engBadge) {
      engBadge.textContent = isVertex
        ? `✅ Vertex AI · ${data.model} (${data.dimensions} dims · ${data.latency_ms} ms)`
        : data.engine === "empty"
          ? "Sin fichas OKF"
          : `⚙️ Fallback local coseno (${data.latency_ms} ms)`;
      engBadge.style.background = isVertex ? "#e6f4ea" : "#fef7e0";
      engBadge.style.color = isVertex ? "#137333" : "#b06000";
      engBadge.style.border = isVertex ? "1px solid #ceead6" : "1px solid #feefc3";
    }

    if (!data.with_okf || !(data.matches || []).length) {
      resHost.replaceChildren(ksEl("div", {
        className: "pastel-card",
        style: "padding:1.25rem;background:#fef7e0;border:1px solid #feefc3;border-radius:12px;color:#b06000;font-size:0.82rem;",
        text: data.message || "No se encontraron fichas OKF indexadas. Sube un PDF en la pestaña 1.",
      }));
      return;
    }

    const wo = data.without_okf || {};
    const ok = data.with_okf;
    const best = data.matches[0];

    // 1) Side-by-side comparison: ❌ SIN OKF vs ✅ CON OKF
    const leftList = (wo.tables || []).length > 0
      ? ksEl("div", { style: "display:flex;flex-direction:column;gap:0.35rem;margin:0.55rem 0;" }, wo.tables.map((tb) =>
          ksEl("div", {
            style: "background:#ffffff;border:1px solid #fad2cf;border-radius:8px;padding:0.42rem 0.6rem;font-size:0.74rem;display:flex;justify-content:space-between;align-items:center;gap:0.4rem;",
          }, [
            ksEl("code", { style: "color:#334155;font-weight:600;", text: tb.fqn || tb.name }),
            ksEl("span", { style: "font-size:0.66rem;color:#c5221f;", text: "Sin fórmula ni definición" }),
          ])
        ))
      : ksEl("div", {
          style: "background:#ffffff;border:1px dashed #f28b82;border-radius:8px;padding:0.75rem;margin:0.55rem 0;text-align:center;color:#c5221f;font-size:0.77rem;font-weight:600;",
          text: "∅ 0 tablas encontradas por coincidencia de palabras",
        });

    const leftCard = ksEl("div", {
      className: "pastel-card",
      style: "background:#fce8e6;border:1.5px solid #fad2cf;border-top:4px solid #EA4335;border-radius:12px;padding:0.95rem 1.05rem;",
    }, [
      ksEl("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-bottom:0.35rem;" }, [
        ksEl("strong", { style: "color:#c5221f;font-size:0.88rem;", text: "❌ SIN OKF (solo tablas crudas)" }),
        ksEl("span", { style: "font-size:0.66rem;font-weight:700;background:#ffffff;color:#c5221f;border:1px solid #fad2cf;padding:0.12rem 0.45rem;border-radius:999px;", text: "Búsqueda literal" }),
      ]),
      ksEl("p", { style: "font-size:0.75rem;color:#7f1d1d;margin:0;line-height:1.4;", text: wo.verdict || "Sin definiciones." }),
      leftList,
      ksEl("div", { style: "display:flex;gap:0.4rem;flex-wrap:wrap;margin-top:0.45rem;font-size:0.68rem;" }, [
        ksEl("span", { style: "background:#ffffff;color:#c5221f;padding:0.15rem 0.48rem;border-radius:6px;border:1px solid #fad2cf;", text: "✗ 0 definiciones oficiales" }),
        ksEl("span", { style: "background:#ffffff;color:#c5221f;padding:0.15rem 0.48rem;border-radius:6px;border:1px solid #fad2cf;", text: "✗ 0 fórmulas SQL" }),
        ksEl("span", { style: "background:#ffffff;color:#c5221f;padding:0.15rem 0.48rem;border-radius:6px;border:1px solid #fad2cf;", text: "✗ 0 citas a PDF" }),
      ]),
    ]);

    const rightChildren = [
      ksEl("div", { style: "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.35rem;margin-bottom:0.35rem;" }, [
        ksEl("strong", { style: "color:#137333;font-size:0.88rem;", text: "✅ CON OKF + Vertex AI Embeddings" }),
        ksEl("span", {
          style: "font-size:0.7rem;font-weight:800;background:#34A853;color:#ffffff;padding:0.16rem 0.58rem;border-radius:999px;",
          text: `Similitud: ${ok.semantic_pct}%`,
        }),
      ]),
      ksEl("div", { style: "display:flex;align-items:center;flex-wrap:wrap;gap:0.38rem;margin:0.3rem 0 0.45rem;" }, [
        ksEl("span", { style: "font-size:1.05rem;font-weight:800;color:#0f172a;", text: ok.top_term }),
        ksEl("span", { style: "font-size:0.66rem;font-weight:700;background:#e8f0fe;color:#1a73e8;border:1px solid #aecbfa;padding:0.1rem 0.45rem;border-radius:999px;", text: ok.domain }),
        ksEl("span", {
          style: `font-size:0.66rem;font-weight:700;background:${ok.pure_semantic_win ? "#faf5ff" : "#fef7e0"};color:${ok.pure_semantic_win ? "#6b21a8" : "#b06000"};border:1px solid ${ok.pure_semantic_win ? "#d8b4fe" : "#feefc3"};padding:0.1rem 0.48rem;border-radius:999px;`,
          text: ok.match_reason,
        }),
      ]),
      ksEl("div", {
        style: "background:#ffffff;border:1px solid #ceead6;border-radius:9px;padding:0.6rem 0.75rem;font-size:0.78rem;color:#1e293b;line-height:1.45;margin-bottom:0.5rem;",
        text: ok.definition,
      }),
    ];

    if (ok.formula) {
      rightChildren.push(ksEl("div", {
        style: "background:#f8fafc;border:1px solid #aecbfa;border-radius:8px;padding:0.42rem 0.65rem;margin-bottom:0.45rem;display:flex;justify-content:space-between;align-items:center;gap:0.5rem;",
      }, [
        ksEl("div", { style: "font-size:0.72rem;overflow-x:auto;" }, [
          ksEl("strong", { style: "color:#1a73e8;", text: "🧮 Fórmula: " }),
          ksEl("code", { style: "color:#0f172a;", text: ok.formula }),
        ]),
        ksEl("button", {
          type: "button",
          className: "btn-secondary",
          style: "font-size:0.64rem;padding:0.14rem 0.42rem;flex-shrink:0;",
          text: "📋",
          title: "Copiar fórmula",
          onClick: () => ksCopyText(ok.formula, "Fórmula SQL"),
        }),
      ]));
    }

    const metaRow = [];
    if ((ok.synonyms || []).length) {
      metaRow.push(ksEl("span", { style: "font-size:0.71rem;color:#334155;" }, [
        ksEl("strong", { text: "🔁 Sinónimos: " }),
        document.createTextNode(ok.synonyms.join(", ")),
      ]));
    }
    if (ok.owner) {
      metaRow.push(ksEl("span", { style: "font-size:0.71rem;color:#334155;" }, [
        ksEl("strong", { text: "👤 Responsable: " }),
        document.createTextNode(ok.owner),
      ]));
    }
    metaRow.push(ksEl("span", { style: "font-size:0.71rem;color:#137333;" }, [
      ksEl("strong", { text: "📎 Cita exacta: " }),
      ksEl("code", { style: "background:#ffffff;padding:0.08rem 0.35rem;border-radius:4px;border:1px solid #ceead6;", text: `${ok.source_file} → ${ok.okf_path}` }),
    ]));
    rightChildren.push(ksEl("div", { style: "display:flex;flex-direction:column;gap:0.22rem;margin-bottom:0.5rem;" }, metaRow));

    if ((ok.linked_tables || []).length) {
      rightChildren.push(ksEl("div", { style: "display:flex;flex-wrap:wrap;gap:0.3rem;align-items:center;margin-top:0.25rem;" }, [
        ksEl("strong", { style: "font-size:0.7rem;color:#137333;", text: "🗄️ Tablas BQ vinculadas:" }),
        ...ok.linked_tables.map((tb) => ksEl("span", {
          style: "font-size:0.68rem;background:#e8f0fe;color:#1a73e8;border:1px solid #aecbfa;padding:0.12rem 0.48rem;border-radius:999px;font-family:'JetBrains Mono',monospace;",
          text: tb.in_catalog ? `${tb.fqn} (${Number(tb.row_count || 0).toLocaleString()} filas)` : tb.fqn,
        })),
      ]));
    }

    if ((ok.linked_joins || []).length) {
      rightChildren.push(ksEl("div", { style: "display:flex;flex-wrap:wrap;gap:0.3rem;align-items:center;margin-top:0.3rem;" }, [
        ksEl("strong", { style: "font-size:0.7rem;color:#6b21a8;", text: "🕸️ Joins verificados:" }),
        ...ok.linked_joins.map((jn) => ksEl("span", {
          style: "font-size:0.67rem;background:#faf5ff;color:#6b21a8;border:1px solid #e9d5ff;padding:0.12rem 0.46rem;border-radius:999px;",
          text: `${jn.source} ↔ ${jn.target}${jn.condition ? ` (${jn.condition})` : ""}`,
        })),
      ]));
    }

    const rightCard = ksEl("div", {
      className: "pastel-card",
      style: "background:#e6f4ea;border:1.5px solid #ceead6;border-top:4px solid #34A853;border-radius:12px;padding:0.95rem 1.05rem;",
    }, rightChildren);

    const compareGrid = ksEl("div", {
      className: "ks-upload-grid",
      style: "display:grid;grid-template-columns:0.85fr 1.35fr;gap:0.9rem;margin-bottom:0.95rem;",
    }, [leftCard, rightCard]);

    // 2) Full Vector vs Lexical Ranking Bar Chart (visual proof!)
    const scoreRows = (data.all_scores || data.matches || []).map((row, idx) => {
      const isWinner = idx === 0;
      const semW = Math.max(4, Math.min(100, Number(row.semantic_pct || 0)));
      const lexW = Math.max(0, Math.min(100, Number(row.lexical_title_pct || 0)));
      const matchedObj = (data.matches || []).find((m) => m.okf_path === row.okf_path);
      return ksEl("div", {
        style: `display:grid;grid-template-columns:1.25fr 1.6fr 0.7fr;gap:0.6rem;align-items:center;padding:0.45rem 0.6rem;border-radius:8px;background:${isWinner ? "#e6f4ea" : "#ffffff"};border:1px solid ${isWinner ? "#34A853" : "#e2e8f0"};`,
      }, [
        ksEl("div", {}, [
          ksEl("div", { style: "font-size:0.77rem;font-weight:700;color:#0f172a;" }, [
            document.createTextNode(`${idx + 1}. ${row.term} `),
            ...(row.pure_semantic_win ? [ksEl("span", { style: "font-size:0.61rem;background:#faf5ff;color:#6b21a8;border:1px solid #d8b4fe;padding:0.04rem 0.32rem;border-radius:999px;margin-left:0.2rem;", text: "🧠 semántica pura" })] : []),
          ]),
          ksEl("div", { style: "font-size:0.65rem;color:#64748b;font-family:'JetBrains Mono',monospace;", text: `${row.domain} · ${row.okf_path}` }),
        ]),
        ksEl("div", { style: "display:flex;flex-direction:column;gap:0.22rem;" }, [
          ksEl("div", { style: "display:flex;align-items:center;gap:0.4rem;" }, [
            ksEl("span", { style: "font-size:0.63rem;color:#1a73e8;width:72px;font-weight:700;", text: "Vectorial IA" }),
            ksEl("div", { style: "flex:1;height:8px;background:#e8f0fe;border-radius:999px;overflow:hidden;" }, [
              ksEl("div", { style: `width:${semW}%;height:100%;background:${isWinner ? "#34A853" : "#4285F4"};border-radius:999px;transition:width 0.35s ease;` }),
            ]),
            ksEl("strong", { style: `font-size:0.7rem;width:40px;text-align:right;color:${isWinner ? "#137333" : "#1a73e8"};`, text: `${row.semantic_pct}%` }),
          ]),
          ksEl("div", { style: "display:flex;align-items:center;gap:0.4rem;" }, [
            ksEl("span", { style: "font-size:0.63rem;color:#b06000;width:72px;font-weight:600;", text: "Literal título" }),
            ksEl("div", { style: "flex:1;height:6px;background:#fef7e0;border-radius:999px;overflow:hidden;" }, [
              ksEl("div", { style: `width:${lexW}%;height:100%;background:#FBBC04;border-radius:999px;` }),
            ]),
            ksEl("span", { style: "font-size:0.66rem;width:40px;text-align:right;color:#b06000;", text: `${row.lexical_title_pct}%` }),
          ]),
        ]),
        ksEl("div", { style: "text-align:right;" }, [
          matchedObj
            ? ksEl("button", {
                type: "button",
                className: "btn-secondary",
                style: "font-size:0.66rem;padding:0.22rem 0.5rem;",
                text: "📄 Ver .md",
                onClick: () => {
                  const pre = document.getElementById("ks-sem-md-preview");
                  const titleEl = document.getElementById("ks-sem-md-title");
                  const box = document.getElementById("ks-sem-md-box");
                  if (pre && box) {
                    pre.textContent = matchedObj.okf_markdown || "";
                    if (titleEl) titleEl.textContent = `📄 Ficha fuente usada por la IA: ${matchedObj.okf_path}`;
                    box.style.display = "block";
                  }
                },
              })
            : ksEl("span", { style: "font-size:0.65rem;color:#94a3b8;", text: "—" }),
        ]),
      ]);
    });

    const rankingCard = ksEl("div", {
      className: "pastel-card",
      style: "background:#ffffff;border:1.5px solid #aecbfa;border-radius:12px;padding:0.95rem 1.1rem;margin-bottom:0.85rem;",
    }, [
      ksEl("div", { style: "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.6rem;" }, [
        ksEl("div", {}, [
          ksEl("strong", { style: "font-size:0.88rem;color:#1e293b;", text: `📊 Ranking real de las ${(data.all_scores || []).length} fichas OKF` }),
          ksEl("div", { style: "font-size:0.7rem;color:#64748b;", text: "Compara la similitud vectorial real (azul/verde) contra la coincidencia literal de palabras del título (amarillo). Si 'Literal título' es 0% y aun así gana #1, es prueba directa de comprensión semántica." }),
        ]),
        ksEl("span", {
          style: "font-size:0.67rem;background:#e8f0fe;color:#1a73e8;border:1px solid #aecbfa;padding:0.15rem 0.52rem;border-radius:999px;font-weight:700;",
          text: isVertex ? `${data.dimensions} dims · ${data.cached_vectors} en caché` : "Modo coseno local",
        }),
      ]),
      ksEl("div", { style: "display:flex;flex-direction:column;gap:0.38rem;" }, scoreRows),
    ]);

    // 3) Expandable OKF source file preview box (shows exact YAML + citation of winner by default)
    const mdBox = ksEl("div", {
      id: "ks-sem-md-box",
      className: "pastel-card",
      style: "background:#f8fafc;border:1.5px solid #ceead6;border-radius:12px;padding:0.8rem 1rem;",
    }, [
      ksEl("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem;" }, [
        ksEl("strong", { id: "ks-sem-md-title", style: "font-size:0.78rem;color:#137333;", text: `📄 Ficha OKF v0.2 ganadora: ${best.okf_path}` }),
        ksEl("button", {
          type: "button",
          className: "btn-secondary",
          style: "font-size:0.66rem;padding:0.18rem 0.5rem;",
          text: "📋 Copiar .md",
          onClick: () => ksCopyText(document.getElementById("ks-sem-md-preview")?.textContent || "", best.okf_path),
        }),
      ]),
      ksEl("pre", {
        id: "ks-sem-md-preview",
        style: "margin:0;font-size:0.7rem;line-height:1.45;max-height:240px;overflow:auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:0.65rem;font-family:'JetBrains Mono',monospace;white-space:pre-wrap;",
        text: best.okf_markdown || "",
      }),
    ]);

    resHost.replaceChildren(compareGrid, rankingCard, mdBox);
  }

  // Expose ONLY the clean public API on window
  window.KSState = KSState;
  window.initKnowledgeStudio = initKnowledgeStudio;
  window.ksSwitchSubtab = ksSwitchSubtab;
  window.ksLoadGcsQuickChips = ksLoadGcsQuickChips;
  window.ksRunSampleGlossaryDemo = ksRunSampleGlossaryDemo;
  window.ksParseGlossaryRawText = ksParseGlossaryRawText;
  window.ksClearGlossaryTerms = ksClearGlossaryTerms;
  window.ksSyncGlossaryToCatalog = ksSyncGlossaryToCatalog;
  window.ksRunMultiproductScan = ksRunMultiproductScan;
  window.ksSyncAllToCatalog = ksSyncAllToCatalog;
  window.ksBrowseGcsBucket = ksBrowseGcsBucket;
  window.ksScanAllGcsBuckets = ksScanAllGcsBuckets;
  window.ksRunInsightsScan = ksRunInsightsScan;
  window.ksImportInsightsFile = ksImportInsightsFile;
  window.ksGenerateOkfBundle = ksGenerateOkfBundle;
  window.ksLoadTerraformIac = ksLoadTerraformIac;
  window.ksCopyTerraformIac = ksCopyTerraformIac;
  window.ksRunSemanticSearch = ksRunSemanticSearch;
  window.ksInitSemanticPlayground = ksInitSemanticPlayground;
})();
