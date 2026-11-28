import { render } from '@solidjs/web';
import { createSignal, createMemo, onCleanup, Show, For } from 'solid-js';
import JSZip from 'jszip';
import {
  UNIT_MAP,
  INITIAL_CATAMARAN_BRANCHES,
  INITIAL_PIER_BRANCHES
} from './data/catamaran.js';

const CATEGORY_BADGE_STYLES = {
  Tooling: 'bg-amber-50 text-amber-800 border-amber-200',
  Materials: 'bg-lime-50 text-lime-800 border-lime-200',
  Fabrication: 'bg-orange-50 text-orange-800 border-orange-200',
  'Quality Assurance': 'bg-teal-50 text-teal-800 border-teal-200',
  QA: 'bg-teal-50 text-teal-800 border-teal-200',
  Structural: 'bg-stone-100 text-stone-800 border-stone-300',
  Interior: 'bg-rose-50 text-rose-800 border-rose-200',
  Electrical: 'bg-sky-50 text-sky-800 border-sky-200',
  Firmware: 'bg-violet-50 text-violet-800 border-violet-200',
  Propulsion: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Foils: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  Regulatory: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'County Law': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'State Law': 'bg-teal-50 text-teal-800 border-teal-200',
  'Federal Law': 'bg-cyan-50 text-cyan-800 border-cyan-200',
  Survey: 'bg-amber-50 text-amber-800 border-amber-200',
  Engineering: 'bg-blue-50 text-blue-800 border-blue-200',
  '3D Scene': 'bg-purple-50 text-purple-800 border-purple-200',
  Utilities: 'bg-sky-50 text-sky-800 border-sky-200',
  Equipment: 'bg-indigo-50 text-indigo-800 border-indigo-200'
};

const TYPE_BADGE_STYLES = {
  STEP: 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200',
  JSON: 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200',
  CSV: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200',
  GLTF: 'bg-purple-50 hover:bg-purple-100 text-purple-800 border-purple-200',
  GLB: 'bg-fuchsia-50 hover:bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200'
};

function getCategoryBadgeClass(category) {
  return CATEGORY_BADGE_STYLES[category] || 'bg-zinc-100 text-zinc-700 border-zinc-200';
}

function getTypeBadgeClass(type) {
  return TYPE_BADGE_STYLES[type] || 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border-zinc-300';
}

function formatParamLabel(key) {
  const tokens = String(key).replace(/([A-Z])/g, ' $1').trim().split(/\s+/);
  for (let len = Math.min(3, tokens.length - 1); len >= 1; len--) {
    const suffix = tokens.slice(-len).join('');
    if (UNIT_MAP[suffix]) {
      const base = tokens.slice(0, -len).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
      return `${base} (${UNIT_MAP[suffix]})`;
    }
  }
  return tokens.map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
}

function slugifyId(id) {
  return String(id || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function App() {
  const [catBranches, setCatBranches] = createSignal(INITIAL_CATAMARAN_BRANCHES);
  const [pierBranches, setPierBranches] = createSignal(INITIAL_PIER_BRANCHES);
  const [globalProgress, setGlobalProgress] = createSignal('');
  const [isExportingZip, setIsExportingZip] = createSignal(false);
  const [exportProgressText, setExportProgressText] = createSignal('');

  // Parameter Modal state
  const [modalItem, setModalItem] = createSignal(null);
  const [modalDomain, setModalDomain] = createSignal(null);
  const [modalParams, setModalParams] = createSignal({});

  // Project-Wide Action Space Plan View state
  const [showProjectPlan, setShowProjectPlan] = createSignal(false);
  const [isPlanLoading, setIsPlanLoading] = createSignal(false);
  const [elapsedSeconds, setElapsedSeconds] = createSignal(0);
  const [pipelineStage, setPipelineStage] = createSignal({ step: 0, label: 'Not generated', estimate: '' });
  const [showRawDebug, setShowRawDebug] = createSignal(false);
  const [hoveredNode, setHoveredNode] = createSignal(null);
  const [projectPlanData, setProjectPlanData] = createSignal({
    cacheKey: '',
    llmResponse: '',
    explanation: '',
    edges: [],
    paths: [],
    prologOutput: ''
  });

  let timerInterval = null;
  let currentAbortController = null;

  const allBranches = createMemo(() => [
    ...catBranches().map(b => ({ ...b, domain: 'catamaran', domainLabel: 'Catamaran' })),
    ...pierBranches().map(b => ({ ...b, domain: 'pier', domainLabel: 'Pier & Boathouse' }))
  ]);

  const stopTimer = () => {
    if (timerInterval !== null) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  };

  onCleanup(() => {
    stopTimer();
    if (currentAbortController) {
      currentAbortController.abort();
      currentAbortController = null;
    }
  });

  const openModal = (domain, item) => {
    setModalDomain(domain);
    setModalItem(item);
    setModalParams({ ...(item.parameters || {}) });
  };

  const closeModal = () => {
    setModalItem(null);
    setModalDomain(null);
    setModalParams({});
  };

  const handleParamChange = (key, value) => {
    setModalParams(prev => ({ ...prev, [key]: value }));
  };

  const updateStageFromStatus = (statusText) => {
    if (statusText.startsWith('[4/4]')) {
      setPipelineStage({ step: 4, label: '4/4 Compiling project plan & PDF', estimate: 'Finalizing' });
    } else if (statusText.startsWith('[3/4]')) {
      setPipelineStage({ step: 3, label: '3/4 Synthesizing master sequence (Gemma 2B)', estimate: '~5–12 s' });
    } else if (statusText.startsWith('[2/4]')) {
      setPipelineStage({ step: 2, label: '2/4 Solving project DP paths (Trealla Prolog)', estimate: '< 2 s' });
    } else if (statusText.startsWith('[1/4]')) {
      setPipelineStage({ step: 1, label: '1/4 Generating project edge/4 facts (Gemma 2B)', estimate: '~5–15 s' });
    }
  };

  const cancelProjectPlanRequest = () => {
    if (currentAbortController) {
      currentAbortController.abort();
      currentAbortController = null;
    }
    stopTimer();
    setIsPlanLoading(false);
    setPipelineStage({
      step: 0,
      label: 'Cancelled',
      estimate: `${elapsedSeconds().toFixed(1)} s`
    });
  };

  const generateProjectPlan = async (forceRefresh = false) => {
    if (currentAbortController) {
      currentAbortController.abort();
    }
    stopTimer();

    const ctrl = new AbortController();
    currentAbortController = ctrl;
    const startTime = Date.now();

    setShowProjectPlan(true);
    setElapsedSeconds(0);
    setIsPlanLoading(true);
    setShowRawDebug(false);
    setHoveredNode(null);
    setPipelineStage({
      step: 1,
      label: '1/4 Connecting to project solver stream',
      estimate: '~5–15 s'
    });

    timerInterval = setInterval(() => {
      setElapsedSeconds((Date.now() - startTime) / 1000);
    }, 100);

    const steps = allBranches();
    const stepSummary = steps
      .map(s => `[${s.id}] ${s.branch} (${s.domainLabel} · ${s.category} · ${s.type})`)
      .join('; ');

    const allTasks = steps.map(s => `${s.id}: ${s.branch} — ${(s.tasks || [])[0] || ''}`);
    const mergedParams = {};
    steps.forEach(s => {
      Object.entries(s.parameters || {}).forEach(([k, v]) => {
        mergedParams[`${s.id}_${k}`] = v;
      });
    });

    const projectPrompt = `Synthesize the unified project-wide operational action space DAG across all ${steps.length} Electric Catamaran Manufacturing and Pier & Boathouse Operations steps. Use step IDs (cat_01..cat_16, pier_01..pier_11) or step names in edge/4 transitions so each step maps to its dependencies and downstream handoffs: ${stepSummary}`;

    try {
      const response = await fetch('/api/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stepId: 'project-master-plan',
          prompt: projectPrompt,
          tasks: allTasks,
          parameters: mergedParams,
          forceRefresh
        }),
        signal: ctrl.signal
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (!response.body) throw new Error('Stream unavailable');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = JSON.parse(line.substring(6));
            if (data.status) updateStageFromStatus(data.status);
            if (data.complete) {
              const edges = data.edges || [];
              setPipelineStage({
                step: 4,
                label: data.cached
                  ? `Cached (${elapsedSeconds().toFixed(1)} s)`
                  : `Verified (${elapsedSeconds().toFixed(1)} s)`,
                estimate: `${edges.length} edges`
              });
              setProjectPlanData({
                cacheKey: data.cacheKey || '',
                llmResponse: data.llmResponse || '',
                explanation: data.explanation || '',
                edges,
                paths: data.paths || [],
                prologOutput: data.prologOutput || ''
              });
            }
          }
        }
      }
    } catch (err) {
      if (err && err.name !== 'AbortError') {
        setPipelineStage({
          step: 0,
          label: 'Pipeline error',
          estimate: err.message || String(err)
        });
      }
    } finally {
      stopTimer();
      currentAbortController = null;
      setIsPlanLoading(false);
    }
  };

  const humanizeAtom = (atom) =>
    String(atom || '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const topologyGraphNodes = createMemo(() => {
    const set = new Set();
    const edges = projectPlanData().edges || [];
    edges.forEach(e => {
      set.add(e.from);
      set.add(e.to);
    });
    return Array.from(set);
  });

  const topologyNodeCoords = createMemo(() => {
    const nodes = topologyGraphNodes();
    const edges = projectPlanData().edges || [];
    const coords = {};
    if (nodes.length === 0) return coords;

    const inDeg = new Map(nodes.map(n => [n, 0]));
    const adj = new Map(nodes.map(n => [n, []]));
    edges.forEach(e => {
      inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1);
      adj.get(e.from)?.push(e.to);
    });

    const layerOf = new Map();
    const queue = [];
    inDeg.forEach((deg, n) => {
      if (deg === 0) {
        layerOf.set(n, 0);
        queue.push(n);
      }
    });

    while (queue.length > 0) {
      const curr = queue.shift();
      const currLayer = layerOf.get(curr) || 0;
      (adj.get(curr) || []).forEach(nxt => {
        if ((layerOf.get(nxt) ?? -1) < currLayer + 1) {
          layerOf.set(nxt, currLayer + 1);
        }
        const rem = (inDeg.get(nxt) || 1) - 1;
        inDeg.set(nxt, rem);
        if (rem <= 0) queue.push(nxt);
      });
    }

    nodes.forEach((n, idx) => {
      if (!layerOf.has(n)) layerOf.set(n, idx % 4);
    });

    const columns = new Map();
    nodes.forEach(n => {
      const col = layerOf.get(n);
      if (!columns.has(col)) columns.set(col, []);
      columns.get(col).push(n);
    });

    const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);
    const width = 920;
    const height = 280;
    const padX = 76;
    const padY = 44;
    const colSpan = sortedCols.length > 1 ? (width - padX * 2) / (sortedCols.length - 1) : 0;

    sortedCols.forEach((colIdx, ci) => {
      const colNodes = columns.get(colIdx);
      const x = sortedCols.length === 1 ? width / 2 : padX + ci * colSpan;
      const rowSpan = colNodes.length > 1 ? (height - padY * 2) / (colNodes.length - 1) : 0;
      colNodes.forEach((node, ri) => {
        const y = colNodes.length === 1 ? height / 2 : padY + ri * rowSpan;
        coords[node] = { x, y, layer: colIdx };
      });
    });

    return coords;
  });

  const hoveredNodeDetails = createMemo(() => {
    const node = hoveredNode();
    if (!node) return null;
    const edges = projectPlanData().edges || [];
    return {
      atom: node,
      title: humanizeAtom(node),
      incoming: edges.filter(e => e.to === node),
      outgoing: edges.filter(e => e.from === node)
    };
  });

  const overviewBullets = createMemo(() => {
    const raw = projectPlanData().explanation || '';
    if (!raw.trim()) return [];
    return raw
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#*`>-]+/g, ' ')
      .split(/(?<=[.!?])\s+|\n+/)
      .map(s => s.replace(/\s+/g, ' ').trim())
      .filter(s => s.length > 18 && !/^edge\s*\(/i.test(s))
      .slice(0, 3);
  });

  const orderedManualSteps = createMemo(() => {
    const data = projectPlanData();
    const edges = data.edges || [];
    if (edges.length === 0) return [];

    const rawSentences = (data.explanation || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#*`>-]+/g, ' ')
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter((s) => s.length > 18 && !/^edge\s*\(/i.test(s));

    const inDegree = new Map();
    const adj = new Map();
    edges.forEach((e) => {
      if (!inDegree.has(e.from)) inDegree.set(e.from, 0);
      if (!inDegree.has(e.to)) inDegree.set(e.to, 0);
      inDegree.set(e.to, inDegree.get(e.to) + 1);
      if (!adj.has(e.from)) adj.set(e.from, []);
      adj.get(e.from).push(e);
    });

    const queue = [];
    inDegree.forEach((deg, node) => {
      if (deg === 0) queue.push(node);
    });

    const orderedEdges = [];
    const visitedNodes = new Set();

    while (queue.length > 0) {
      const curr = queue.shift();
      visitedNodes.add(curr);
      const outgoing = adj.get(curr) || [];
      outgoing.forEach((edge) => {
        orderedEdges.push(edge);
        const nextDeg = (inDegree.get(edge.to) || 1) - 1;
        inDegree.set(edge.to, nextDeg);
        if (nextDeg <= 0 && !visitedNodes.has(edge.to)) {
          queue.push(edge.to);
        }
      });
    }

    edges.forEach((e) => {
      if (!orderedEdges.includes(e)) orderedEdges.push(e);
    });

    const bestPathNodes =
      data.paths && data.paths.length > 0 && Array.isArray(data.paths[0].path)
        ? data.paths[0].path
        : [];
    const optimalEdgeSet = new Set();
    for (let i = 0; i < bestPathNodes.length - 1; i++) {
      optimalEdgeSet.add(`${bestPathNodes[i]}->${bestPathNodes[i + 1]}`);
    }

    const outgoingCount = {};
    orderedEdges.forEach((e) => {
      outgoingCount[e.from] = (outgoingCount[e.from] || 0) + 1;
    });

    return orderedEdges.map((edge, idx) => {
      const fromTitle = humanizeAtom(edge.from);
      const toTitle = humanizeAtom(edge.to);
      const isParallel = (outgoingCount[edge.from] || 0) > 1;
      const isCritical = optimalEdgeSet.has(`${edge.from}->${edge.to}`);
      const lossPct = Math.round((Number(edge.loss) || 0) * 100);
      const pairedNote = rawSentences[idx] || '';

      return {
        stepNum: String(idx + 1).padStart(2, '0'),
        fromAtom: edge.from,
        toAtom: edge.to,
        fromTitle,
        toTitle,
        capacity: edge.capacity,
        lossPct,
        isParallel,
        isCritical,
        note: pairedNote ? pairedNote.replace(/\.$/, '') + '.' : `Transition ${fromTitle} → ${toTitle} (${edge.capacity} u/cyc).`
      };
    });
  });

  // Map project-wide plan slices onto each discrete branch card
  const planSliceByBranchId = createMemo(() => {
    const steps = orderedManualSteps();
    const map = {};
    if (steps.length === 0) return map;

    const branches = allBranches();
    const bestPathNodes =
      projectPlanData().paths &&
      projectPlanData().paths.length > 0 &&
      Array.isArray(projectPlanData().paths[0].path)
        ? projectPlanData().paths[0].path
        : [];

    const unmatched = new Set(steps.map((_, i) => i));

    branches.forEach((b) => {
      const idSlug = slugifyId(b.id);
      const idCompact = idSlug.replace(/_/g, '');
      const keywords = b.branch
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 3 && !['and', 'with', 'for', 'the'].includes(w));

      const matched = [];
      steps.forEach((s, idx) => {
        const hay = `${s.fromAtom} ${s.toAtom}`.toLowerCase();
        const hayCompact = hay.replace(/_/g, '');
        if (
          hay.includes(idSlug) ||
          hayCompact.includes(idCompact) ||
          keywords.some(kw => hay.includes(kw))
        ) {
          matched.push(s);
          unmatched.delete(idx);
        }
      });

      map[b.id] = matched;
    });

    // Partition any unmapped DAG phases sequentially across remaining cards so every card displays its corresponding plan segment
    const remainingSteps = Array.from(unmatched).map(i => steps[i]);
    if (remainingSteps.length > 0) {
      const emptyBranches = branches.filter(b => !map[b.id] || map[b.id].length === 0);
      const targetList = emptyBranches.length > 0 ? emptyBranches : branches;
      const chunkSize = Math.max(1, Math.ceil(remainingSteps.length / targetList.length));
      targetList.forEach((b, idx) => {
        const slice = remainingSteps.slice(idx * chunkSize, (idx + 1) * chunkSize);
        if (slice.length > 0) {
          map[b.id] = [...(map[b.id] || []), ...slice];
        }
      });
    }

    // Annotate critical-path membership if bestPathNodes hits any atom in slice
    Object.keys(map).forEach((bId) => {
      const slice = map[bId];
      if (!slice || slice.length === 0) return;
      const onCritical = slice.some(
        s => s.isCritical || bestPathNodes.includes(s.fromAtom) || bestPathNodes.includes(s.toAtom)
      );
      map[bId] = slice.map(s => ({ ...s, onCritical }));
    });

    return map;
  });

  const progressBarPercent = () => {
    const step = pipelineStage().step || 0;
    return Math.min(100, Math.max(15, (step / 4) * 100));
  };

  const downloadTemplateFile = (item, paramsOverride = null) => {
    const activeParams = paramsOverride || item.parameters || {};
    const paramSummary = Object.entries(activeParams)
      .map(([k, v]) => `  - ${formatParamLabel(k)}: ${v}`)
      .join('\n');

    const fileContent = `=== SPECIFICATION TEMPLATE ===\nArtifact: ${item.name}\nStandard: ${item.standardRef || 'N/A'}\nCriteria: ${item.acceptanceCriteria || 'N/A'}\nTimestamp: ${new Date().toISOString()}\n\nParameters:\n${paramSummary}\n\n<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600">\n  <rect width="100%" height="100%" fill="#ffffff"/>\n  <text x="50" y="50" font-family="monospace" font-size="18" font-weight="bold">${item.name}</text>\n  ${Object.entries(activeParams).map(([k, v], i) => `<text x="50" y="${90 + (i * 26)}" font-family="monospace" font-size="12" fill="#333333">${formatParamLabel(k)}: ${v}</text>`).join('\n  ')}\n</svg>`;

    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `template_${item.name}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setGlobalProgress(`Exported template_${item.name}.svg`);
  };

  const buildIncompleteManualPdfBlob = () => {
    if (typeof window === 'undefined' || !window.pdfMake) return Promise.resolve(null);

    const planMap = planSliceByBranchId();
    const contentBody = [
      { text: 'MARINE ASSEMBLY & COMPLIANCE MANUAL', fontSize: 16, bold: true, margin: [0, 0, 0, 4] },
      { text: `Generated: ${new Date().toISOString()}`, fontSize: 8, color: '#666', margin: [0, 0, 0, 14] },
      { text: '1. ELECTRIC CATAMARAN MANUFACTURING', fontSize: 12, bold: true, margin: [0, 0, 0, 8] }
    ];

    const appendBranchesToPdf = (branches) => {
      branches.forEach((b, idx) => {
        const isUploaded = b.status === 'Uploaded & Verified';
        const stepNum = `0${idx + 1}`.slice(-2);
        const planSlice = planMap[b.id] || [];

        const stackItems = [
          { text: b.branch, fontSize: 10, bold: true, color: '#111', margin: [0, 0, 0, 2] },
          { text: `${b.standardRef || b.category} · ${b.type}`, fontSize: 8, color: '#555', margin: [0, 0, 0, 4] },
          {
            text: b.tasks.map((t, ti) => `${ti + 1}. ${t}`).join('\n'),
            fontSize: 8,
            color: '#222',
            margin: [0, 0, 0, 4]
          }
        ];

        if (planSlice.length > 0) {
          stackItems.push({
            text: `PLAN SEQUENCE: ${planSlice.map(p => `[${p.stepNum}] ${p.fromTitle} -> ${p.toTitle} (${p.capacity} u/cyc)`).join(' | ')}`,
            fontSize: 7.5,
            color: '#3730a3',
            margin: [0, 0, 0, 4]
          });
        }

        stackItems.push(
          isUploaded
            ? { text: `VERIFIED: ${b.name}`, fontSize: 7, color: '#065f46' }
            : { text: `PENDING: ${b.name}`, fontSize: 7, color: '#991b1b' }
        );

        contentBody.push({
          table: {
            widths: [40, '*'],
            body: [
              [
                { text: stepNum, fontSize: 12, bold: true, alignment: 'center', fillColor: '#18181b', color: '#fff', margin: [4, 10, 4, 10] },
                { stack: stackItems, margin: [6, 5, 6, 5] }
              ]
            ]
          },
          layout: {
            hLineWidth: () => 0.75,
            vLineWidth: () => 0.75,
            hLineColor: () => '#d4d4d8',
            vLineColor: () => '#d4d4d8',
            paddingLeft: () => 0,
            paddingRight: () => 0,
            paddingTop: () => 0,
            paddingBottom: () => 0
          },
          margin: [0, 0, 0, 8]
        });
      });
    };

    appendBranchesToPdf(catBranches());
    contentBody.push({ text: '2. PIER & BOATHOUSE OPERATIONS', fontSize: 12, bold: true, margin: [0, 14, 0, 8] });
    appendBranchesToPdf(pierBranches());

    const docDefinition = {
      content: contentBody,
      defaultStyle: { font: 'Helvetica' }
    };

    return new Promise((resolve) => {
      try {
        window.pdfMake.createPdf(docDefinition).getBlob((blob) => resolve(blob));
      } catch (err) {
        console.error('pdfMake error:', err);
        resolve(null);
      }
    });
  };

  const exportIncompleteManualZip = async () => {
    setIsExportingZip(true);
    setExportProgressText('Compiling incomplete manual PDF & archiving artifacts...');

    await new Promise(r => setTimeout(r, 120));

    try {
      const zip = new JSZip();

      const pdfBlob = await buildIncompleteManualPdfBlob();
      if (pdfBlob) {
        zip.file('incomplete_manual.pdf', pdfBlob);
      }

      if (orderedManualSteps().length > 0) {
        zip.file(
          'project_action_plan.json',
          JSON.stringify(
            {
              generatedAt: new Date().toISOString(),
              cacheKey: projectPlanData().cacheKey,
              steps: orderedManualSteps(),
              paths: projectPlanData().paths
            },
            null,
            2
          )
        );
      }

      const planMap = planSliceByBranchId();
      const packFolder = (folder, list) => {
        list.forEach((b) => {
          folder.file(b.name, b.content);
          const planSlice = planMap[b.id] || [];
          const planSection =
            planSlice.length > 0
              ? `\n\nPROJECT PLAN SEGMENT:\n${planSlice
                  .map(p => `- Step ${p.stepNum}: ${p.fromTitle} -> ${p.toTitle} (${p.capacity} u/cyc, ${p.lossPct}% var)`)
                  .join('\n')}`
              : '';
          folder.file(
            `${b.name}.instructions.txt`,
            `STATUS: ${b.status}\nSTANDARD: ${b.standardRef || 'N/A'}\nCRITERIA: ${b.acceptanceCriteria || 'N/A'}\n\nTASKS:\n${b.tasks.map((t, i) => `${i + 1}. ${t}`).join('\n')}${planSection}`
          );
        });
      };

      packFolder(zip.folder('catamaran_artifacts'), catBranches());
      packFolder(zip.folder('pier_artifacts'), pierBranches());

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'incomplete_manual_package.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setGlobalProgress('Exported incomplete_manual_package.zip (includes incomplete_manual.pdf + artifacts)');
    } finally {
      setIsExportingZip(false);
      setExportProgressText('');
    }
  };

  const handleFileUpload = (domain, id, e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const fileContent = event.target.result;
      const updater = prev => prev.map(b => b.id === id ? {
        ...b,
        name: file.name,
        content: fileContent,
        status: 'Uploaded & Verified'
      } : b);
      if (domain === 'catamaran') setCatBranches(updater);
      else setPierBranches(updater);
    };
    reader.readAsText(file);
  };

  const calculateProgress = (branches) => {
    const uploaded = branches.filter(b => b.status === 'Uploaded & Verified').length;
    return Math.round((uploaded / branches.length) * 100);
  };

  const renderBranchCard = (domain, b) => {
    const isUploaded = b.status === 'Uploaded & Verified';
    const primaryStd = b.standardRef ? b.standardRef.split('/')[0].trim() : '';
    const paramCount = Object.keys(b.parameters || {}).length;
    const planSlice = () => planSliceByBranchId()[b.id] || [];

    return (
      <div class="relative border-l-2 border-zinc-200 hover:border-zinc-900 pl-3.5 pr-2.5 pt-3.5 pb-6 transition group bg-zinc-50/70 hover:bg-zinc-100/70 rounded-r-lg">
        <div class="grid grid-cols-1 sm:grid-cols-[7.75rem_minmax(0,1fr)_auto] items-center gap-3">
          {/* Columnarly Aligned Category Badge */}
          <div
            onClick={() => openModal(domain, b)}
            class="cursor-pointer flex-shrink-0"
          >
            <span
              title={b.category}
              class={`block w-full text-[9px] uppercase tracking-wider font-mono px-1.5 py-1 rounded border text-center truncate ${getCategoryBadgeClass(b.category)}`}
            >
              {b.category}
            </span>
          </div>

          {/* Step Title & Primary Standard */}
          <div class="min-w-0 cursor-pointer space-y-0.5" onClick={() => openModal(domain, b)}>
            <div class="text-xs font-mono font-semibold text-zinc-800 group-hover:text-zinc-950 truncate">
              {b.branch}
            </div>
            <Show when={primaryStd}>
              <div class="text-[10px] font-mono text-zinc-500 truncate">
                {primaryStd}
              </div>
            </Show>
          </div>

          {/* Icon-Only Action Controls */}
          <div class="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => openModal(domain, b)}
              title={`Edit ${paramCount} parameters`}
              aria-label={`Edit ${paramCount} parameters`}
              class="inline-flex items-center gap-1 border border-zinc-200 hover:border-zinc-300 text-zinc-700 hover:text-zinc-950 px-2 py-1.5 rounded text-[11px] font-mono transition bg-white cursor-pointer"
            >
              <svg class="w-3.5 h-3.5 text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="4" y1="21" x2="4" y2="14" />
                <line x1="4" y1="10" x2="4" y2="3" />
                <line x1="12" y1="21" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12" y2="3" />
                <line x1="20" y1="21" x2="20" y2="16" />
                <line x1="20" y1="12" x2="20" y2="3" />
                <line x1="2" y1="14" x2="6" y2="14" />
                <line x1="10" y1="8" x2="14" y2="8" />
                <line x1="18" y1="16" x2="22" y2="16" />
              </svg>
              <span>{paramCount}</span>
            </button>

            {/* Download Template Icon (Icon Only) */}
            <button
              type="button"
              onClick={() => downloadTemplateFile(b)}
              title={`Download ${b.type} template (${b.name})`}
              aria-label={`Download ${b.type} template`}
              class={`inline-flex items-center justify-center border p-2 rounded transition cursor-pointer ${getTypeBadgeClass(b.type)}`}
            >
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
            </button>

            {/* Upload File Icon (Icon Only) */}
            <label
              title={isUploaded ? `Verified: ${b.name} (click to replace)` : `Upload ${b.type} verification file`}
              aria-label={isUploaded ? `Verified: ${b.name}` : `Upload ${b.type} verification file`}
              class={
                isUploaded
                  ? 'cursor-pointer inline-flex items-center justify-center border border-emerald-300 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 p-2 rounded transition'
                  : `cursor-pointer inline-flex items-center justify-center border p-2 rounded transition ${getTypeBadgeClass(b.type)}`
              }
            >
              <Show
                when={isUploaded}
                fallback={
                  <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                }
              >
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </Show>
              <input type="file" onChange={(e) => handleFileUpload(domain, b.id, e)} class="hidden" />
            </label>
          </div>
        </div>

        {/* Corresponding Segment from Project-Wide Action Plan */}
        <Show when={planSlice().length > 0}>
          <div class="mt-2.5 pt-2 border-t border-zinc-200/80 space-y-1 pr-12">
            <For each={planSlice().slice(0, 2)}>
              {(seg) => (
                <div
                  onMouseEnter={() => {
                    setShowProjectPlan(true);
                    setHoveredNode(seg.fromAtom);
                  }}
                  onMouseLeave={() => setHoveredNode(null)}
                  class="flex items-center justify-between gap-2 text-[10px] font-mono bg-indigo-50/70 hover:bg-indigo-100/80 border border-indigo-200/70 text-indigo-950 px-2 py-1 rounded transition cursor-default"
                >
                  <div class="truncate">
                    <span class="font-bold text-indigo-700 mr-1.5">#{seg.stepNum}</span>
                    <span>{seg.fromTitle}</span>
                    <span class="text-indigo-400 mx-1">→</span>
                    <span>{seg.toTitle}</span>
                  </div>
                  <div class="flex items-center gap-1.5 flex-shrink-0 text-[9px] text-indigo-700">
                    <span>{seg.capacity} u/cyc</span>
                    <Show when={seg.onCritical}>
                      <span class="bg-indigo-600 text-white px-1 rounded">opt</span>
                    </Show>
                  </div>
                </div>
              )}
            </For>
            <Show when={planSlice().length > 2}>
              <button
                type="button"
                onClick={() => setShowProjectPlan(true)}
                class="text-[10px] font-mono text-indigo-700 hover:text-indigo-900 underline cursor-pointer"
              >
                +{planSlice().length - 2} more plan transitions
              </button>
            </Show>
          </div>
        </Show>

        {/* Lower-Right Corner File Type Label */}
        <span
          class={`absolute bottom-1.5 right-2.5 text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.2 rounded border pointer-events-none ${getTypeBadgeClass(b.type)}`}
        >
          {b.type}
        </span>
      </div>
    );
  };

  return (
    <div class="min-h-screen bg-white text-zinc-900 font-sans antialiased selection:bg-zinc-950 selection:text-white pb-16 relative">

      {/* Parameter Configuration Modal */}
      <Show when={modalItem()}>
        <div class="fixed inset-0 bg-zinc-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div class="bg-white border border-zinc-200 rounded-lg p-5 max-w-lg w-full shadow-xl space-y-4">
            <div class="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <span class={`text-[9px] uppercase tracking-wider font-mono px-1.5 py-0.5 rounded border mr-2 ${getTypeBadgeClass(modalItem().type)}`}>{modalItem().type}</span>
                <h3 class="text-sm font-semibold text-zinc-900 inline">{modalItem().branch}</h3>
              </div>
              <button type="button" onClick={closeModal} class="text-zinc-400 hover:text-zinc-700 text-xs font-mono cursor-pointer">✕</button>
            </div>

            <Show when={modalItem().standardRef || modalItem().acceptanceCriteria}>
              <div class="bg-zinc-50 border border-zinc-200 rounded p-2.5 text-[11px] space-y-1 text-zinc-600">
                <Show when={modalItem().standardRef}>
                  <div><span class="font-mono font-semibold text-zinc-700">Standard:</span> {modalItem().standardRef}</div>
                </Show>
                <Show when={modalItem().acceptanceCriteria}>
                  <div><span class="font-mono font-semibold text-zinc-700">Criteria:</span> {modalItem().acceptanceCriteria}</div>
                </Show>
              </div>
            </Show>

            <div class="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              <For each={Object.keys(modalParams())}>
                {(paramKey) => (
                  <div>
                    <label class="block text-[10px] font-mono text-zinc-600 mb-1">
                      {formatParamLabel(paramKey)}
                    </label>
                    <input
                      type="text"
                      value={modalParams()[paramKey]}
                      onInput={(e) => handleParamChange(paramKey, e.target.value)}
                      class="w-full text-xs font-mono bg-zinc-50 border border-zinc-300 rounded px-3 py-1.5 focus:outline-none focus:border-zinc-900"
                    />
                  </div>
                )}
              </For>
            </div>

            <div class="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100">
              <button
                type="button"
                onClick={closeModal}
                class="bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium px-4 py-1.5 rounded transition cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      </Show>

      {/* ZIP Export Progress Modal */}
      <Show when={isExportingZip()}>
        <div class="fixed inset-0 bg-zinc-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-6">
          <div class="bg-white border border-zinc-200 rounded-lg p-6 max-w-md w-full shadow-xl space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-semibold text-zinc-900">{exportProgressText()}</h3>
              <div class="w-4 h-4 border-2 border-zinc-900 border-t-transparent rounded-full animate-spin"></div>
            </div>
            <div class="w-full bg-zinc-100 h-1.5 rounded-full overflow-hidden">
              <div class="bg-zinc-900 h-full animate-pulse w-full"></div>
            </div>
          </div>
        </div>
      </Show>

      <div class="max-w-7xl mx-auto px-5 pt-6 space-y-6">

        {/* Header */}
        <header class="border-b border-zinc-200 pb-3.5 flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          <div>
            <p class="text-[10px] uppercase tracking-widest text-zinc-500 font-medium">Industrial &amp; Municipal Compliance Pipeline</p>
            <h1 class="text-xl font-semibold tracking-tight">Compliance Verifier &amp; Project Action Space Dashboard</h1>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => generateProjectPlan(orderedManualSteps().length > 0)}
              disabled={isPlanLoading()}
              class="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs font-medium px-3.5 py-1.5 rounded transition cursor-pointer"
            >
              {isPlanLoading()
                ? `Synthesizing Plan (${elapsedSeconds().toFixed(1)} s)...`
                : orderedManualSteps().length > 0
                ? '↻ Regenerate Project Plan'
                : '⚡ Generate Project Plan'}
            </button>

            <Show when={orderedManualSteps().length > 0 || isPlanLoading()}>
              <button
                type="button"
                onClick={() => setShowProjectPlan(prev => !prev)}
                class="border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-medium px-3 py-1.5 rounded transition cursor-pointer"
              >
                {showProjectPlan() ? 'Hide Plan Graph' : `Show Plan Graph (${orderedManualSteps().length})`}
              </button>
            </Show>

            <button
              type="button"
              onClick={exportIncompleteManualZip}
              disabled={isExportingZip()}
              class="bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-400 text-white text-xs font-medium px-3.5 py-1.5 rounded transition cursor-pointer"
            >
              {isExportingZip() ? 'Exporting .ZIP...' : 'Export Incomplete Manual (.zip)'}
            </button>
          </div>
        </header>

        <Show when={globalProgress()}>
          <div class="text-xs font-mono text-zinc-600 bg-zinc-50 border border-zinc-200 p-2 rounded-md">
            {globalProgress()}
          </div>
        </Show>

        {/* Project-Wide Action Space Plan View */}
        <Show when={showProjectPlan()}>
          <section class="border border-zinc-200 rounded-xl p-4 bg-zinc-50/70 space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5">
              <div class="flex items-center gap-2">
                <span class="text-[9px] uppercase tracking-wider font-mono bg-indigo-600 text-white px-2 py-0.5 rounded">
                  Master Action Space
                </span>
                <h2 class="text-sm font-semibold text-zinc-900">
                  Unified Project Execution DAG ({allBranches().length} compliance steps)
                </h2>
              </div>

              <div class="flex items-center gap-2">
                <span class="font-mono text-[11px] font-semibold text-zinc-700 bg-white border border-zinc-200 px-2.5 py-1 rounded">
                  {elapsedSeconds().toFixed(1)} s
                </span>
                <Show when={isPlanLoading()}>
                  <button
                    type="button"
                    onClick={cancelProjectPlanRequest}
                    class="text-[11px] font-mono text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-2.5 py-1 rounded cursor-pointer transition"
                  >
                    Cancel
                  </button>
                </Show>
                <Show when={!isPlanLoading() && projectPlanData().llmResponse}>
                  <a
                    href={`/api/pdf?cacheKey=${projectPlanData().cacheKey}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="border border-zinc-300 bg-white hover:border-zinc-400 text-zinc-700 text-[11px] font-medium px-2.5 py-1 rounded transition"
                  >
                    Plan Report (.pdf)
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowRawDebug(prev => !prev)}
                    class="text-[11px] font-mono bg-white border border-zinc-200 hover:border-zinc-300 text-zinc-700 px-2.5 py-1 rounded cursor-pointer"
                  >
                    {showRawDebug() ? 'Hide Prolog' : 'Show Prolog'}
                  </button>
                </Show>
                <button
                  type="button"
                  onClick={() => setShowProjectPlan(false)}
                  class="text-zinc-400 hover:text-zinc-800 text-xs font-mono px-1.5 py-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Progress Bar */}
            <div class="space-y-1">
              <div class="flex items-center justify-between text-[11px] font-mono text-zinc-500">
                <span>{pipelineStage().label}</span>
                <span>{pipelineStage().estimate}</span>
              </div>
              <div class="w-full bg-zinc-200/70 h-1 rounded-full overflow-hidden">
                <div
                  class={isPlanLoading() ? 'h-full bg-indigo-600 animate-pulse transition-all duration-300' : 'h-full bg-emerald-600 transition-all duration-300'}
                  style={`width: ${progressBarPercent()}%`}
                ></div>
              </div>
            </div>

            {/* Interactive Project-Wide DAG */}
            <div class="relative w-full h-72 bg-zinc-950 rounded-lg border border-zinc-800 overflow-hidden">
              <div class="absolute top-2.5 left-3 z-10 pointer-events-none">
                <span class="text-[10px] font-mono text-zinc-400 bg-zinc-900/90 border border-zinc-800 px-2 py-0.5 rounded">
                  Project State DAG ({topologyGraphNodes().length} nodes · {projectPlanData().edges.length} edges) — hover node or step plan slice
                </span>
              </div>

              <Show when={hoveredNodeDetails()}>
                {(info) => (
                  <div class="absolute top-2.5 right-3 z-20 w-64 bg-zinc-900/95 border border-indigo-500/60 rounded-lg p-2.5 shadow-xl text-left pointer-events-none space-y-1.5">
                    <div>
                      <div class="text-xs font-semibold text-white leading-snug">{info().title}</div>
                      <div class="text-[10px] font-mono text-zinc-400">{info().atom}</div>
                    </div>
                    <Show when={info().incoming.length > 0}>
                      <div class="space-y-0.5 pt-1 border-t border-zinc-800">
                        <div class="text-[9px] font-mono text-zinc-400">In ({info().incoming.length})</div>
                        <For each={info().incoming}>
                          {(e) => (
                            <div class="text-[10px] font-mono text-zinc-200 flex justify-between gap-2">
                              <span class="truncate">← {humanizeAtom(e.from)}</span>
                              <span class="text-zinc-400 flex-shrink-0">{e.capacity} u/cyc · {Math.round(e.loss * 100)}%</span>
                            </div>
                          )}
                        </For>
                      </div>
                    </Show>
                    <Show when={info().outgoing.length > 0}>
                      <div class="space-y-0.5 pt-1 border-t border-zinc-800">
                        <div class="text-[9px] font-mono text-zinc-400">Out ({info().outgoing.length})</div>
                        <For each={info().outgoing}>
                          {(e) => (
                            <div class="text-[10px] font-mono text-emerald-300 flex justify-between gap-2">
                              <span class="truncate">→ {humanizeAtom(e.to)}</span>
                              <span class="text-zinc-400 flex-shrink-0">{e.capacity} u/cyc · {Math.round(e.loss * 100)}%</span>
                            </div>
                          )}
                        </For>
                      </div>
                    </Show>
                  </div>
                )}
              </Show>

              <svg class="w-full h-full" viewBox="0 0 920 280" onMouseLeave={() => setHoveredNode(null)}>
                <defs>
                  <marker id="arrow-default" viewBox="0 0 10 10" refX="25" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#52525b" />
                  </marker>
                  <marker id="arrow-active" viewBox="0 0 10 10" refX="25" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#818cf8" />
                  </marker>
                </defs>

                <Show
                  when={topologyGraphNodes().length > 0}
                  fallback={
                    <text x="50%" y="50%" fill="#a1a1aa" dominant-baseline="middle" text-anchor="middle" font-size="11" font-family="monospace">
                      {isPlanLoading()
                        ? `Solving project-wide DAG (${elapsedSeconds().toFixed(1)} s)...`
                        : 'No transitions returned.'}
                    </text>
                  }
                >
                  <For each={projectPlanData().edges}>
                    {(e) => {
                      const coords = topologyNodeCoords();
                      const p1 = coords[e.from] || { x: 100, y: 100 };
                      const p2 = coords[e.to] || { x: 300, y: 180 };
                      const active = hoveredNode();
                      const isConnected = active && (e.from === active || e.to === active);
                      const isDimmed = active && !isConnected;
                      return (
                        <g style={`opacity: ${isDimmed ? 0.18 : 1}; transition: opacity 120ms ease;`}>
                          <line
                            x1={p1.x}
                            y1={p1.y}
                            x2={p2.x}
                            y2={p2.y}
                            stroke={isConnected ? '#818cf8' : '#3f3f46'}
                            stroke-width={isConnected ? '2' : '1.5'}
                            marker-end={isConnected ? 'url(#arrow-active)' : 'url(#arrow-default)'}
                          />
                          <text
                            x={(p1.x + p2.x) / 2}
                            y={(p1.y + p2.y) / 2 - 5}
                            fill={isConnected ? '#c7d2fe' : '#71717a'}
                            font-size="8.5"
                            font-family="monospace"
                            text-anchor="middle"
                          >
                            {e.capacity} u/cyc · {Math.round(e.loss * 100)}%
                          </text>
                        </g>
                      );
                    }}
                  </For>

                  <For each={topologyGraphNodes()}>
                    {(node) => {
                      const pt = topologyNodeCoords()[node] || { x: 100, y: 100 };
                      const active = hoveredNode();
                      const isHovered = active === node;
                      const isNeighbor = active && (projectPlanData().edges || []).some(
                        e => (e.from === active && e.to === node) || (e.to === active && e.from === node)
                      );
                      const isDimmed = active && !isHovered && !isNeighbor;

                      return (
                        <g
                          class="cursor-pointer"
                          style={`opacity: ${isDimmed ? 0.25 : 1}; transition: opacity 120ms ease;`}
                          onMouseEnter={() => setHoveredNode(node)}
                        >
                          <circle cx={pt.x} cy={pt.y} r="28" fill="transparent" />
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r="18"
                            fill={isHovered ? '#312e81' : isNeighbor ? '#1e1b4b' : '#18181b'}
                            stroke={isHovered ? '#818cf8' : isNeighbor ? '#a5b4fc' : '#71717a'}
                            stroke-width={isHovered ? '2' : '1.5'}
                          />
                          <text
                            x={pt.x}
                            y={pt.y + 3}
                            fill="#ffffff"
                            font-size="8"
                            font-family="monospace"
                            text-anchor="middle"
                            pointer-events="none"
                          >
                            {node.length > 10 ? node.substring(0, 8) + '..' : node}
                          </text>
                        </g>
                      );
                    }}
                  </For>
                </Show>
              </svg>
            </div>

            <Show when={overviewBullets().length > 0}>
              <ul class="list-disc list-inside px-3 py-2 border border-zinc-200 rounded-lg text-[11px] text-zinc-600 space-y-0.5 bg-white">
                <For each={overviewBullets()}>
                  {(point) => <li>{point}</li>}
                </For>
              </ul>
            </Show>

            <Show when={showRawDebug()}>
              <div class="border border-zinc-800 rounded-lg bg-zinc-950 p-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <div class="text-[10px] font-mono text-indigo-400 mb-1">edge/4 facts</div>
                  <pre class="text-[11px] text-emerald-400 whitespace-pre-wrap overflow-x-auto h-28 font-mono">
                    {projectPlanData().llmResponse}
                  </pre>
                </div>
                <div>
                  <div class="text-[10px] font-mono text-indigo-400 mb-1">tpl paths</div>
                  <pre class="text-[11px] text-zinc-300 whitespace-pre-wrap overflow-x-auto h-28 font-mono">
                    {projectPlanData().prologOutput}
                  </pre>
                </div>
              </div>
            </Show>
          </section>
        </Show>

        {/* Two-Column Responsive Inline Layout */}
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">

          {/* Column 1: Electric Catamaran */}
          <section class="flex flex-col">
            <div class="flex justify-between items-center mb-3.5 pb-2.5 border-b border-zinc-200">
              <h2 class="text-sm font-semibold text-zinc-900">Electric Catamaran Manufacturing</h2>
              <span class="text-xs font-mono font-bold bg-zinc-100 text-zinc-800 px-2.5 py-1 rounded">
                {calculateProgress(catBranches())}% Complete
              </span>
            </div>

            <div class="space-y-3">
              <For each={catBranches()}>
                {(b) => renderBranchCard('catamaran', b)}
              </For>
            </div>
          </section>

          {/* Column 2: Pier & Boathouse Operations */}
          <section class="flex flex-col">
            <div class="flex justify-between items-center mb-3.5 pb-2.5 border-b border-zinc-200">
              <h2 class="text-sm font-semibold text-zinc-900">Pier &amp; Boathouse Operations</h2>
              <span class="text-xs font-mono font-bold bg-zinc-100 text-zinc-800 px-2.5 py-1 rounded">
                {calculateProgress(pierBranches())}% Complete
              </span>
            </div>

            <div class="space-y-3">
              <For each={pierBranches()}>
                {(b) => renderBranchCard('pier', b)}
              </For>
            </div>
          </section>

        </div>

      </div>
    </div>
  );
}

render(() => <App />, document.getElementById('root'));