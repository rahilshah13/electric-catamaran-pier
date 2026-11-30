import { createSignal, createMemo, createEffect, onCleanup, Show, For } from 'solid-js';
import ELK from 'elkjs/lib/elk.bundled.js';

const elk = new ELK();

function slugifyAtom(val) {
  const s = String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return s || 'node';
}

export function artifactAtomForBranch(branch) {
  const raw = branch?.name || branch?.id || 'output';
  return `artifact_${slugifyAtom(raw)}`;
}

export function humanizeAtom(atom, labelMeta = {}) {
  if (labelMeta && labelMeta[atom]) return labelMeta[atom];
  const raw = String(atom || '');
  if (raw.startsWith('artifact_')) {
    return `Deliverable: ${raw.replace(/^artifact_/, '').replace(/_/g, ' ')}`;
  }
  if (raw.startsWith('step_')) {
    return `Execute: ${raw.replace(/^step_/, '').replace(/_/g, ' ')}`;
  }
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function compactNodeLabel(atom, labelMeta = {}) {
  const full = humanizeAtom(atom, labelMeta);
  if (full.length <= 26) return full;
  return `${full.slice(0, 24)}…`;
}

export function estimateEdgeHours(edge) {
  const cap = Math.max(1, Number(edge?.capacity) || 1);
  const loss = Math.min(0.9, Math.max(0, Number(edge?.loss) || 0));
  const baseHours = 24 / cap;
  const reworkFactor = 1 + loss * 1.5;
  return Number((baseHours * reworkFactor).toFixed(1));
}

export function estimateEdgeCost(edge) {
  const cap = Math.max(1, Number(edge?.capacity) || 1);
  const loss = Math.min(0.9, Math.max(0, Number(edge?.loss) || 0));
  if (edge && edge.cost !== undefined && edge.cost !== null && Number.isFinite(Number(edge.cost))) {
    return Number((Number(edge.cost) * (1 + loss)).toFixed(2));
  }
  const base = 1200 * (24 / cap) * 0.25;
  return Number((base * (1 + loss)).toFixed(2));
}

function formatUsdCompact(amount) {
  const n = Number(amount) || 0;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${Math.round(n).toLocaleString('en-US')}`;
  return `$${n.toFixed(0)}`;
}

function buildLayeredLayout(nodes, validEdges) {
  const NODE_W = 176;
  const NODE_H = 40;
  const PAD_X = 36;
  const PAD_Y = 36;
  const GAP_X = 96;
  const GAP_Y = 22;

  const inDeg = new Map(nodes.map((n) => [n, 0]));
  const adj = new Map(nodes.map((n) => [n, []]));
  validEdges.forEach((e) => {
    if (adj.has(e.from)) adj.get(e.from).push(e.to);
    if (inDeg.has(e.to)) inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1);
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
    const u = queue.shift();
    const lu = layerOf.get(u) || 0;
    (adj.get(u) || []).forEach((v) => {
      const lv = Math.max(layerOf.get(v) || 0, lu + 1);
      layerOf.set(v, lv);
      const rem = (inDeg.get(v) || 1) - 1;
      inDeg.set(v, rem);
      if (rem <= 0) queue.push(v);
    });
  }

  nodes.forEach((n, idx) => {
    if (!layerOf.has(n)) layerOf.set(n, idx % 4);
  });

  const nonArtifactMax = Math.max(
    0,
    ...nodes
      .filter((n) => !String(n).startsWith('artifact_'))
      .map((n) => layerOf.get(n) || 0)
  );
  nodes.forEach((n) => {
    if (String(n).startsWith('artifact_')) {
      layerOf.set(n, Math.max(layerOf.get(n) || 0, nonArtifactMax + 1));
    }
  });

  const layersMap = new Map();
  nodes.forEach((n) => {
    const l = layerOf.get(n);
    if (!layersMap.has(l)) layersMap.set(l, []);
    layersMap.get(l).push(n);
  });

  const sortedLayers = Array.from(layersMap.keys()).sort((a, b) => a - b);
  const maxRows = Math.max(1, ...sortedLayers.map((l) => layersMap.get(l).length));
  const nodeMap = {};

  sortedLayers.forEach((lKey, colIdx) => {
    const colNodes = layersMap.get(lKey);
    const x = PAD_X + colIdx * (NODE_W + GAP_X);
    const colSpan = colNodes.length * NODE_H + Math.max(0, colNodes.length - 1) * GAP_Y;
    const totalSpan = maxRows * NODE_H + Math.max(0, maxRows - 1) * GAP_Y;
    const yOffset = PAD_Y + (totalSpan - colSpan) / 2;

    colNodes.forEach((atom, rowIdx) => {
      const y = yOffset + rowIdx * (NODE_H + GAP_Y);
      nodeMap[atom] = {
        x,
        y,
        width: NODE_W,
        height: NODE_H,
        cx: x + NODE_W / 2,
        cy: y + NODE_H / 2
      };
    });
  });

  const routedEdges = validEdges.map((orig, idx) => {
    const p1 = nodeMap[orig.from];
    const p2 = nodeMap[orig.to];
    if (!p1 || !p2) {
      return { ...orig, id: `e_${idx}`, points: [], pointsAttr: '', labelPos: { x: 0, y: 0 } };
    }
    const start = { x: p1.x + p1.width, y: p1.cy };
    const end = { x: p2.x, y: p2.cy };
    const midX = (start.x + end.x) / 2;
    const points = [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end];
    return {
      ...orig,
      id: `e_${idx}`,
      points,
      pointsAttr: points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' '),
      labelPos: { x: midX, y: (start.y + end.y) / 2 - 5 }
    };
  });

  const width = Math.max(
    1100,
    PAD_X * 2 + sortedLayers.length * NODE_W + Math.max(0, sortedLayers.length - 1) * GAP_X
  );
  const height = Math.max(
    620,
    PAD_Y * 2 + maxRows * NODE_H + Math.max(0, maxRows - 1) * GAP_Y
  );

  return { width, height, nodes: nodeMap, edges: routedEdges };
}

function normalizeEdges(rawEdges) {
  if (!Array.isArray(rawEdges)) return [];
  const seen = new Set();
  const out = [];
  rawEdges.forEach((e) => {
    if (!e || !e.from || !e.to) return;
    const from = slugifyAtom(e.from);
    const to = slugifyAtom(e.to);
    if (!from || !to || from === to) return;
    const key = `${from}->${to}`;
    if (seen.has(key)) return;
    seen.add(key);
    const capNum = Number(e.capacity);
    const lossNum = Number(e.loss);
    const costNum = Number(e.cost);
    out.push({
      from,
      to,
      actionLabel: e.actionLabel || e.transition || '',
      capacity: Number.isFinite(capNum) && capNum > 0 ? capNum : 1,
      loss: Number.isFinite(lossNum) && lossNum >= 0 ? lossNum : 0,
      cost: Number.isFinite(costNum) && costNum >= 0 ? costNum : estimateEdgeCost({ capacity: capNum, loss: lossNum })
    });
  });
  return out;
}

export function createActionSpaceController(allBranches, acquisitionPackages = () => ({})) {
  const [showProjectPlan, setShowProjectPlan] = createSignal(true);
  const [isPlanLoading, setIsPlanLoading] = createSignal(false);
  const [elapsedSeconds, setElapsedSeconds] = createSignal(0);
  const [pipelineStage, setPipelineStage] = createSignal({ step: 0, label: 'Ready', estimate: '' });
  const [showRawDebug, setShowRawDebug] = createSignal(false);
  const [kbDraft, setKbDraft] = createSignal('');
  const [isSavingKb, setIsSavingKb] = createSignal(false);
  const [kbStatus, setKbStatus] = createSignal('');
  const [hoveredNode, setHoveredNode] = createSignal(null);
  const [activeCardModal, setActiveCardModal] = createSignal(null);
  const [panOffset, setPanOffset] = createSignal({ x: 0, y: 0 });
  const [zoomScale, setZoomScale] = createSignal(1);
  const [isPanning, setIsPanning] = createSignal(false);
  const [elkLayoutGraph, setElkLayoutGraph] = createSignal({
    width: 1100,
    height: 620,
    nodes: {},
    edges: []
  });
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
  let layoutRunToken = 0;
  let dragStart = null;
  let viewportEl = null;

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

  const handlePanStart = (e) => {
    if (e.button !== 0) return;
    setIsPanning(true);
    dragStart = { x: e.clientX - panOffset().x, y: e.clientY - panOffset().y };
  };

  const handlePanMove = (e) => {
    if (!isPanning() || !dragStart) return;
    setPanOffset({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handlePanEnd = () => {
    setIsPanning(false);
    dragStart = null;
  };

  const resetPan = () => {
    setPanOffset({ x: 0, y: 0 });
    setZoomScale(1);
  };

  const fitEntireView = () => {
    const graph = elkLayoutGraph();
    const vw = viewportEl?.clientWidth || 1000;
    const vh = viewportEl?.clientHeight || 620;
    const fitScale = Math.min(1, Math.max(0.15, Math.min((vw - 32) / graph.width, (vh - 32) / graph.height)));
    const scaledW = graph.width * fitScale;
    const scaledH = graph.height * fitScale;
    setZoomScale(Number(fitScale.toFixed(3)));
    setPanOffset({
      x: Math.round((vw - scaledW) / 2),
      y: Math.round((vh - scaledH) / 2)
    });
  };

  const updateStageFromStatus = (statusText) => {
    if (statusText.startsWith('[4/4]')) {
      setPipelineStage({ step: 4, label: '4/4 Compiling project plan & PDF', estimate: 'Finalizing' });
    } else if (statusText.startsWith('[3/4]')) {
      setPipelineStage({ step: 3, label: '3/4 Synthesizing master sequence (Gemma 2B)', estimate: '~5–12 s' });
    } else if (statusText.startsWith('[2/4]')) {
      setPipelineStage({ step: 2, label: '2/4 Solving project DP paths (Trealla Prolog)', estimate: '< 2 s' });
    } else if (statusText.startsWith('[1/4]')) {
      setPipelineStage({ step: 1, label: '1/4 Generating project edge/5 facts (Gemma 2B)', estimate: '~5–15 s' });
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

  const loadPrologKb = async () => {
    setKbStatus('Loading Prolog KB...');
    try {
      const currentKey = projectPlanData().cacheKey;
      const query = currentKey ? `?cacheKey=${encodeURIComponent(currentKey)}` : '';
      const res = await fetch(`/api/kb${query}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const facts = data.facts || projectPlanData().llmResponse || '';
      setKbDraft(facts);
      if (data.cacheKey && !currentKey) {
        const edges = normalizeEdges(data.edges || []);
        setProjectPlanData((prev) => ({
          ...prev,
          cacheKey: data.cacheKey,
          llmResponse: facts,
          edges: edges.length > 0 ? edges : prev.edges
        }));
      }
      setKbStatus(facts ? 'Loaded KB from disk' : 'No cached KB yet — edit or generate');
    } catch (err) {
      setKbDraft(projectPlanData().llmResponse || '');
      setKbStatus(`Load fallback: ${err.message || String(err)}`);
    }
  };

  const togglePrologKbEditor = async () => {
    const nextOpen = !showRawDebug();
    setShowRawDebug(nextOpen);
    if (nextOpen) {
      if (projectPlanData().llmResponse) {
        setKbDraft(projectPlanData().llmResponse);
      }
      await loadPrologKb();
    }
  };

  const appendSampleEdgeToKb = () => {
    const existing = kbDraft().trim();
    const newLine = 'edge(rfi_market_scan, sow_spec_lock, 10, 0.05, 1250.00).';
    setKbDraft(existing ? `${existing}\n${newLine}` : newLine);
  };

  const savePrologKb = async () => {
    setIsSavingKb(true);
    setKbStatus('Sanitizing & solving edge/5 KB in Trealla Prolog...');
    try {
      const res = await fetch('/api/kb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cacheKey: projectPlanData().cacheKey,
          facts: kbDraft()
        })
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      const edges = normalizeEdges(data.edges || []);
      setKbDraft(data.llmResponse || kbDraft());
      setProjectPlanData({
        cacheKey: data.cacheKey || projectPlanData().cacheKey,
        llmResponse: data.llmResponse || '',
        explanation: data.explanation || projectPlanData().explanation,
        edges,
        paths: data.paths || [],
        prologOutput: data.prologOutput || ''
      });
      setPipelineStage({
        step: 4,
        label: 'KB Verified (Manual Edit)',
        estimate: `${edges.length} edges`
      });
      setKbStatus(`Saved & verified (${edges.length} edges)`);
    } catch (err) {
      setKbStatus(`Error: ${err.message || String(err)}`);
    } finally {
      setIsSavingKb(false);
    }
  };

  const nodeLabelMap = createMemo(() => {
    const map = {};
    allBranches().forEach((b) => {
      const idSlug = slugifyAtom(b.id);
      const artNode = artifactAtomForBranch(b);
      const stepAtom = `step_${idSlug}`;
      map[idSlug] = b.branch;
      map[stepAtom] = `${b.category}: ${b.branch}`;
      map[artNode] = `File: ${b.name}`;
    });
    return map;
  });

  const augmentedEdges = createMemo(() => {
    const raw = projectPlanData().edges || [];
    const base = normalizeEdges(raw);
    const branches = allBranches();
    if (branches.length === 0) return base;

    const seen = new Set(base.map((e) => `${e.from}->${e.to}`));
    const extra = [];

    branches.forEach((b) => {
      const artNode = artifactAtomForBranch(b);
      const idSlug = slugifyAtom(b.id);
      const idCompact = idSlug.replace(/_/g, '');
      const keywords = String(b.branch || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 3 && !['and', 'with', 'for', 'the'].includes(w));

      const matchedNodes = new Set();
      base.forEach((e) => {
        if (String(e.to).startsWith('artifact_') || String(e.from).startsWith('artifact_')) return;
        const hay = `${e.from} ${e.to}`.toLowerCase();
        const hayCompact = hay.replace(/_/g, '');
        if (
          hay.includes(idSlug) ||
          hayCompact.includes(idCompact) ||
          keywords.some((kw) => hay.includes(kw))
        ) {
          matchedNodes.add(e.to);
        }
      });

      if (matchedNodes.size === 0) {
        const stepAtom = `step_${idSlug}`;
        const k1 = `${idSlug}->${stepAtom}`;
        if (!seen.has(k1)) {
          seen.add(k1);
          extra.push({
            from: idSlug,
            to: stepAtom,
            actionLabel: `${b.type} build`,
            capacity: 1,
            loss: 0,
            cost: 750
          });
        }
        const k2 = `${stepAtom}->${artNode}`;
        if (!seen.has(k2)) {
          seen.add(k2);
          extra.push({
            from: stepAtom,
            to: artNode,
            actionLabel: 'release file',
            capacity: 1,
            loss: 0,
            cost: 250
          });
        }
      } else {
        matchedNodes.forEach((src) => {
          const k = `${src}->${artNode}`;
          if (!seen.has(k)) {
            seen.add(k);
            extra.push({
              from: src,
              to: artNode,
              actionLabel: 'release file',
              capacity: 1,
              loss: 0,
              cost: 250
            });
          }
        });
      }
    });

    return [...base, ...extra];
  });

  const projectCostRange = createMemo(() => {
    const edges = augmentedEdges();
    const pkgs = acquisitionPackages() || {};
    const branches = allBranches();

    const pkgBudgets = branches
      .map((b) => Number(pkgs[b.id]?.estimatedBudgetUsd))
      .filter((v) => Number.isFinite(v) && v > 0);

    const prologCosts = (projectPlanData().paths || [])
      .map((p) => Number(p?.cost))
      .filter((v) => Number.isFinite(v) && v > 0);

    const activeSum = edges.reduce((acc, e) => acc + estimateEdgeCost(e), 0);
    const baseMin = prologCosts.length > 0 ? Math.min(...prologCosts, activeSum) : activeSum;
    const pkgExtra = pkgBudgets.reduce((acc, v) => acc + v, 0);

    const minUsd = Number(Math.max(0, baseMin + pkgExtra * 0.85).toFixed(0));
    const maxUsd = Number(
      Math.max(minUsd, activeSum * 1.25 + (prologCosts.length > 0 ? Math.max(...prologCosts) : 0) + pkgExtra * 1.15).toFixed(0)
    );

    return {
      minUsd,
      maxUsd,
      formatted: `${formatUsdCompact(minUsd)} – ${formatUsdCompact(maxUsd)}`
    };
  });

  const unifiedStagedPlan = createMemo(() => {
    const branches = allBranches();
    const edges = augmentedEdges();
    const pkgs = acquisitionPackages() || {};

    const stageDefs = [
      { id: 1, title: 'Stage 1: RFI', hours: 0, rawCost: 0, budgetUsd: 0, steps: [] },
      { id: 2, title: 'Stage 2: RFP/RFQ', hours: 0, rawCost: 0, budgetUsd: 0, steps: [] },
      { id: 3, title: 'Stage 3: Build', hours: 0, rawCost: 0, budgetUsd: 0, steps: [] },
      { id: 4, title: 'Stage 4: QA', hours: 0, rawCost: 0, budgetUsd: 0, steps: [] }
    ];

    const unifiedSteps = branches.map((b) => {
      const idSlug = slugifyAtom(b.id);
      const artNode = artifactAtomForBranch(b);
      const relatedEdges = edges.filter(
        (e) => e.from === idSlug || e.to === idSlug || e.to === artNode || e.from === `step_${idSlug}`
      );
      const edgeHours =
        relatedEdges.length > 0
          ? relatedEdges.reduce((sum, e) => sum + estimateEdgeHours(e), 0)
          : 6.0;
      const edgeCost =
        relatedEdges.length > 0
          ? relatedEdges.reduce((sum, e) => sum + estimateEdgeCost(e), 0)
          : 1000;

      const pkg = pkgs[b.id] || {
        stage: 'RFI',
        solicitationId: `SOL-${String(b.id).toUpperCase()}`,
        vendorTarget: '',
        estimatedBudgetUsd: ''
      };

      const budgetNum = Number(pkg.estimatedBudgetUsd);
      const stepBudget = Number.isFinite(budgetNum) && budgetNum > 0 ? budgetNum : 0;

      const paramKeys = Object.keys(b.parameters || {});
      const isVerifiedFile = b.status === 'Uploaded & Verified';

      let stageIndex = 0;
      if (isVerifiedFile) stageIndex = 3;
      else if (pkg.stage === 'Award & PO' || paramKeys.length >= 2) stageIndex = 2;
      else if (pkg.stage === 'SOW / Spec' || pkg.stage === 'RFP / RFQ' || pkg.stage === 'Vendor Vetting') stageIndex = 1;

      const roundedHours = Number(edgeHours.toFixed(1));
      const roundedCost = Number(edgeCost.toFixed(2));
      stageDefs[stageIndex].hours = Number((stageDefs[stageIndex].hours + roundedHours).toFixed(1));
      stageDefs[stageIndex].rawCost = Number((stageDefs[stageIndex].rawCost + roundedCost).toFixed(2));
      stageDefs[stageIndex].budgetUsd = Number((stageDefs[stageIndex].budgetUsd + stepBudget).toFixed(2));
      stageDefs[stageIndex].steps.push(b.id);

      return {
        id: b.id,
        domain: b.domain,
        domainLabel: b.domainLabel,
        category: b.category,
        title: b.branch,
        artifactName: b.name,
        artifactType: b.type,
        fileVerified: isVerifiedFile,
        paramCount: paramKeys.length,
        parameters: b.parameters || {},
        acquisitionStage: pkg.stage,
        solicitationId: pkg.solicitationId,
        vendorTarget: pkg.vendorTarget,
        estimatedBudgetUsd: pkg.estimatedBudgetUsd,
        stageNumber: stageIndex + 1,
        stageTitle: stageDefs[stageIndex].title,
        estimatedHours: roundedHours,
        estimatedDays: Number((roundedHours / 8).toFixed(1)),
        estimatedCostUsd: roundedCost
      };
    });

    const enrichedStages = stageDefs.map((st) => {
      const minCostUsd = Number(Math.max(0, st.rawCost * 0.85 + st.budgetUsd * 0.85).toFixed(0));
      const maxCostUsd = Number(Math.max(minCostUsd, st.rawCost * 1.25 + st.budgetUsd * 1.15).toFixed(0));
      return {
        ...st,
        minCostUsd,
        maxCostUsd,
        costRangeLabel: `${formatUsdCompact(minCostUsd)} – ${formatUsdCompact(maxCostUsd)}`
      };
    });

    const totalHours = Number(enrichedStages.reduce((acc, s) => acc + s.hours, 0).toFixed(1));

    return {
      stages: enrichedStages,
      steps: unifiedSteps,
      totalHours,
      totalDays: Number((totalHours / 8).toFixed(1))
    };
  });

  const generateProjectPlan = async (forceRefresh = false) => {
    if (currentAbortController) {
      currentAbortController.abort();
    }
    stopTimer();

    const ctrl = new AbortController();
    currentAbortController = ctrl;
    const startTime = Date.now();

    setShowProjectPlan(true);
    resetPan();
    setElapsedSeconds(0);
    setIsPlanLoading(true);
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
      .map((s) => `[${s.id}] ${s.branch} -> ${s.name} (${s.domainLabel} · ${s.category} · ${s.type})`)
      .join('; ');

    const allTasks = steps.map((s) => `${s.id}: ${s.branch} (artifact: ${s.name}) — ${(s.tasks || [])[0] || ''}`);
    const mergedParams = {};
    steps.forEach((s) => {
      Object.entries(s.parameters || {}).forEach(([k, v]) => {
        mergedParams[`${s.id}_${k}`] = v;
      });
    });

    const projectPrompt = `Synthesize the unified project-wide operational action space DAG across all ${steps.length} Electric Catamaran Manufacturing and Pier & Boathouse Operations steps culminating in each step's output artifact file. Use step IDs (cat_01..cat_16, pier_01..pier_11) or step names in edge/5 transitions: ${stepSummary}`;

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
              const edges = normalizeEdges(data.edges || []);
              setPipelineStage({
                step: 4,
                label: data.cached
                  ? `Cached (${elapsedSeconds().toFixed(1)} s)`
                  : `Verified (${elapsedSeconds().toFixed(1)} s)`,
                estimate: `${edges.length} edges`
              });
              setKbDraft(data.llmResponse || '');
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

  const topologyGraphNodes = createMemo(() => {
    const set = new Set();
    augmentedEdges().forEach((e) => {
      set.add(e.from);
      set.add(e.to);
    });
    return Array.from(set);
  });

  createEffect(
    () => ({
      nodes: topologyGraphNodes(),
      edges: augmentedEdges()
    }),
    ({ nodes, edges }) => {
      const token = ++layoutRunToken;

      if (nodes.length === 0) {
        setElkLayoutGraph({ width: 1100, height: 620, nodes: {}, edges: [] });
        return;
      }

      const fallback = buildLayeredLayout(nodes, edges);
      setElkLayoutGraph(fallback);

      const NODE_W = 176;
      const NODE_H = 40;

      const elkInput = {
        id: 'root',
        layoutOptions: {
          'elk.algorithm': 'layered',
          'elk.direction': 'RIGHT',
          'elk.edgeRouting': 'ORTHOGONAL',
          'elk.spacing.nodeNode': '22',
          'elk.layered.spacing.nodeNodeBetweenLayers': '96',
          'elk.layered.spacing.edgeNodeBetweenLayers': '22',
          'elk.layered.spacing.edgeEdgeBetweenLayers': '12',
          'elk.padding': '[top=36,left=36,bottom=36,right=36]'
        },
        children: nodes.map((atom) => ({
          id: atom,
          width: NODE_W,
          height: NODE_H
        })),
        edges: edges.map((e, idx) => ({
          id: `e_${idx}`,
          sources: [e.from],
          targets: [e.to]
        }))
      };

      elk
        .layout(elkInput)
        .then((res) => {
          if (token !== layoutRunToken) return;

          const nodeMap = {};
          (res.children || []).forEach((child) => {
            nodeMap[child.id] = {
              x: child.x || 0,
              y: child.y || 0,
              width: child.width || NODE_W,
              height: child.height || NODE_H,
              cx: (child.x || 0) + (child.width || NODE_W) / 2,
              cy: (child.y || 0) + (child.height || NODE_H) / 2
            };
          });

          if (Object.keys(nodeMap).length === 0) return;

          const routedEdges = (res.edges || []).map((laidEdge, idx) => {
            const orig = edges[idx] || {
              from: laidEdge.sources?.[0],
              to: laidEdge.targets?.[0],
              capacity: 1,
              loss: 0,
              cost: 0
            };
            const section = (laidEdge.sections && laidEdge.sections[0]) || null;
            let points = [];

            if (section && section.startPoint && section.endPoint) {
              points = [
                section.startPoint,
                ...(section.bendPoints || []),
                section.endPoint
              ];
            } else {
              const p1 = nodeMap[orig.from];
              const p2 = nodeMap[orig.to];
              if (p1 && p2) {
                const midX = (p1.x + p1.width + p2.x) / 2;
                points = [
                  { x: p1.x + p1.width, y: p1.cy },
                  { x: midX, y: p1.cy },
                  { x: midX, y: p2.cy },
                  { x: p2.x, y: p2.cy }
                ];
              }
            }

            const midIdx = Math.max(0, Math.floor((points.length - 1) / 2));
            const a = points[midIdx] || { x: 0, y: 0 };
            const b = points[midIdx + 1] || a;

            return {
              ...orig,
              id: laidEdge.id,
              points,
              pointsAttr: points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' '),
              labelPos: {
                x: (a.x + b.x) / 2,
                y: (a.y + b.y) / 2 - 5
              }
            };
          });

          setElkLayoutGraph({
            width: Math.max(1100, Math.ceil(res.width || 1100)),
            height: Math.max(620, Math.ceil(res.height || 620)),
            nodes: nodeMap,
            edges: routedEdges
          });
        })
        .catch(() => {
          // Layered layout fallback already active
        });
    }
  );

  const hoveredNodeDetails = createMemo(() => {
    const node = hoveredNode();
    if (!node) return null;
    const edges = augmentedEdges();
    const meta = nodeLabelMap();
    const incoming = edges.filter((e) => e.to === node);
    const outgoing = edges.filter((e) => e.from === node);
    const allTouch = [...incoming, ...outgoing];
    const estHours =
      allTouch.length > 0
        ? Number(allTouch.reduce((s, e) => s + estimateEdgeHours(e), 0).toFixed(1))
        : 4.0;
    const estCost =
      allTouch.length > 0
        ? Number(allTouch.reduce((s, e) => s + estimateEdgeCost(e), 0).toFixed(0))
        : 0;

    const matchedBranch = allBranches().find(
      (b) =>
        slugifyAtom(b.id) === node ||
        `step_${slugifyAtom(b.id)}` === node ||
        artifactAtomForBranch(b) === node
    );

    const shortSteps = [];
    if (incoming.length > 0) {
      shortSteps.push(`Receive inputs from ${incoming.map((e) => humanizeAtom(e.from, meta)).join(', ')}`);
    }
    if (matchedBranch && Array.isArray(matchedBranch.tasks) && matchedBranch.tasks.length > 0) {
      shortSteps.push(matchedBranch.tasks[0]);
    } else {
      shortSteps.push(`Complete ${humanizeAtom(node, meta)} within capacity & tolerance`);
    }
    if (outgoing.length > 0) {
      shortSteps.push(`Hand off to ${outgoing.map((e) => humanizeAtom(e.to, meta)).join(', ')}`);
    } else if (matchedBranch) {
      shortSteps.push(`Verify and store artifact ${matchedBranch.name}`);
    }

    return {
      atom: node,
      title: humanizeAtom(node, meta),
      estHours,
      estCostFormatted: formatUsdCompact(estCost),
      shortSteps: shortSteps.slice(0, 3),
      incomingCount: incoming.length,
      outgoingCount: outgoing.length
    };
  });

  const topologySectionByBranchId = createMemo(() => {
    const edges = augmentedEdges();
    if (edges.length === 0) return {};

    const branches = allBranches();
    const result = {};

    branches.forEach((b) => {
      const artNode = artifactAtomForBranch(b);
      const idSlug = slugifyAtom(b.id);
      const idCompact = idSlug.replace(/_/g, '');
      const keywords = String(b.branch || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 3 && !['and', 'with', 'for', 'the'].includes(w));

      const bEdges = edges.filter((e) => {
        if (e.to === artNode || e.from === artNode) return true;
        const hay = `${e.from} ${e.to}`.toLowerCase();
        const hayCompact = hay.replace(/_/g, '');
        return (
          hay.includes(idSlug) ||
          hayCompact.includes(idCompact) ||
          keywords.some((kw) => hay.includes(kw))
        );
      });

      if (bEdges.length === 0) return;

      const nodeSet = new Set();
      bEdges.forEach((e) => {
        nodeSet.add(e.from);
        nodeSet.add(e.to);
      });
      const bNodes = Array.from(nodeSet);
      const subLayout = buildLayeredLayout(bNodes, bEdges);

      result[b.id] = {
        branch: b,
        artifactNode: artNode,
        nodes: bNodes,
        edges: bEdges,
        subLayout
      };
    });

    return result;
  });

  const progressBarPercent = () => {
    const step = pipelineStage().step || 0;
    return Math.min(100, Math.max(15, (step / 4) * 100));
  };

  return {
    showProjectPlan,
    setShowProjectPlan,
    isPlanLoading,
    elapsedSeconds,
    pipelineStage,
    showRawDebug,
    setShowRawDebug,
    kbDraft,
    setKbDraft,
    isSavingKb,
    kbStatus,
    loadPrologKb,
    togglePrologKbEditor,
    appendSampleEdgeToKb,
    savePrologKb,
    hoveredNode,
    setHoveredNode,
    activeCardModal,
    setActiveCardModal,
    panOffset,
    zoomScale,
    isPanning,
    handlePanStart,
    handlePanMove,
    handlePanEnd,
    resetPan,
    fitEntireView,
    setViewportRef: (el) => {
      viewportEl = el;
    },
    elkLayoutGraph,
    projectPlanData,
    nodeLabelMap,
    augmentedEdges,
    topologyGraphNodes,
    unifiedStagedPlan,
    projectCostRange,
    hoveredNodeDetails,
    topologySectionByBranchId,
    progressBarPercent,
    generateProjectPlan,
    cancelProjectPlanRequest
  };
}

export function ActionSpaceGraphPanel(props) {
  const plan = () => props.controller;
  const totalSteps = () => props.totalSteps || 0;
  const labels = () => plan().nodeLabelMap();
  const stagedPlan = () => plan().unifiedStagedPlan();

  return (
    <Show when={plan().showProjectPlan()}>
      <section class="border border-zinc-200 rounded-xl p-4 bg-zinc-50/70 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-[9px] uppercase tracking-wider font-mono bg-indigo-600 text-white px-2 py-0.5 rounded">
              Unified Action Space
            </span>
            <h2 class="text-sm font-semibold text-zinc-900">
              Action Space Topology ({totalSteps()} steps · ~{stagedPlan().totalHours}h / {stagedPlan().totalDays}d)
            </h2>
            <span
              title="Aggregate project cost range across topology transitions and acquisition estimates"
              class="text-[11px] font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded"
            >
              Est. Cost: {plan().projectCostRange().formatted}
            </span>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-mono text-[11px] font-semibold text-zinc-700 bg-white border border-zinc-200 px-2.5 py-1 rounded">
              {plan().elapsedSeconds().toFixed(1)} s
            </span>
            <Show when={plan().isPlanLoading()}>
              <button
                type="button"
                onClick={plan().cancelProjectPlanRequest}
                class="text-[11px] font-mono text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-2.5 py-1 rounded cursor-pointer transition"
              >
                Cancel
              </button>
            </Show>
            <Show when={!plan().isPlanLoading()}>
              <Show when={plan().projectPlanData().cacheKey}>
                <a
                  href={`/api/pdf?cacheKey=${plan().projectPlanData().cacheKey}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="border border-zinc-300 bg-white hover:border-zinc-400 text-zinc-700 text-[11px] font-medium px-2.5 py-1 rounded transition"
                >
                  Plan Report (.pdf)
                </a>
              </Show>
              <button
                type="button"
                onClick={plan().togglePrologKbEditor}
                class="text-[11px] font-mono bg-white border border-zinc-200 hover:border-zinc-300 text-zinc-700 px-2.5 py-1 rounded cursor-pointer"
              >
                {plan().showRawDebug() ? 'Hide Prolog KB' : 'Edit Prolog KB'}
              </button>
            </Show>
            <button
              type="button"
              onClick={() => plan().setShowProjectPlan(false)}
              class="text-zinc-400 hover:text-zinc-800 text-xs font-mono px-1.5 py-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <For each={stagedPlan().stages}>
            {(st) => (
              <div class="inline-flex items-center gap-1.5 bg-white border border-zinc-200 rounded-md px-2 py-1 text-[10px] font-mono">
                <span class="font-semibold text-zinc-800">{st.title}</span>
                <span class="text-zinc-400">({st.steps.length})</span>
                <span class="font-bold text-indigo-700">~{st.hours}h</span>
                <span class="font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                  {st.costRangeLabel}
                </span>
              </div>
            )}
          </For>
        </div>

        <div class="space-y-1">
          <div class="flex items-center justify-between text-[11px] font-mono text-zinc-500">
            <span>{plan().pipelineStage().label}</span>
            <span>{plan().pipelineStage().estimate}</span>
          </div>
          <div class="w-full bg-zinc-200/70 h-1 rounded-full overflow-hidden">
            <div
              class={
                plan().isPlanLoading()
                  ? 'h-full bg-indigo-600 animate-pulse transition-all duration-300'
                  : 'h-full bg-emerald-600 transition-all duration-300'
              }
              style={`width: ${plan().progressBarPercent()}%`}
            ></div>
          </div>
        </div>

        <div
          ref={plan().setViewportRef}
          class={`relative w-full h-[620px] bg-zinc-950 rounded-lg border border-zinc-800 overflow-hidden select-none ${
            plan().isPlanLoading() ? '' : 'cursor-grab active:cursor-grabbing'
          }`}
          onMouseDown={plan().handlePanStart}
          onMouseMove={plan().handlePanMove}
          onMouseUp={plan().handlePanEnd}
          onMouseLeave={() => {
            plan().handlePanEnd();
            plan().setHoveredNode(null);
          }}
        >
          <div class="absolute top-3 left-3 z-20 flex items-center gap-1.5">
            <span class="text-[10px] font-mono text-zinc-300 bg-zinc-900/95 border border-zinc-700 px-2.5 py-1 rounded pointer-events-none">
              {plan().topologyGraphNodes().length} nodes · {plan().augmentedEdges().length} edges · {Math.round(plan().zoomScale() * 100)}%
            </span>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={plan().resetPan}
              class="text-[10px] font-mono text-zinc-200 bg-zinc-900/95 hover:bg-zinc-800 border border-zinc-700 px-2 py-1 rounded cursor-pointer"
            >
              Reset Pan
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={plan().fitEntireView}
              class="text-[10px] font-mono text-indigo-200 bg-indigo-950/95 hover:bg-indigo-900 border border-indigo-500/50 px-2 py-1 rounded cursor-pointer"
            >
              Fit All
            </button>
          </div>

          <Show when={plan().hoveredNodeDetails()}>
            {(info) => (
              <div class="absolute top-3 right-3 z-30 w-72 bg-zinc-900/95 border border-indigo-400/70 rounded-lg p-3 shadow-2xl text-left pointer-events-none space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="text-xs font-semibold text-white leading-snug">{info().title}</div>
                  <div class="flex flex-col items-end gap-1 flex-shrink-0">
                    <span class="text-[10px] font-mono bg-indigo-500/20 text-indigo-200 border border-indigo-400/40 px-1.5 py-0.5 rounded">
                      ~{info().estHours}h
                    </span>
                    <span class="text-[10px] font-mono bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 px-1.5 py-0.5 rounded">
                      {info().estCostFormatted}
                    </span>
                  </div>
                </div>
                <div class="text-[10px] font-mono text-zinc-400">
                  In: {info().incomingCount} · Out: {info().outgoingCount}
                </div>
                <div class="border-t border-zinc-800 pt-1.5 space-y-1">
                  <div class="text-[9px] uppercase tracking-wider font-mono text-zinc-400">
                    Completion Steps
                  </div>
                  <For each={info().shortSteps}>
                    {(stepText, idx) => (
                      <div class="text-[11px] text-zinc-200 leading-snug">
                        {idx() + 1}. {stepText}
                      </div>
                    )}
                  </For>
                </div>
              </div>
            )}
          </Show>

          <svg
            width={plan().elkLayoutGraph().width}
            height={plan().elkLayoutGraph().height}
            viewBox={`0 0 ${plan().elkLayoutGraph().width} ${plan().elkLayoutGraph().height}`}
            style={`transform-origin: 0 0; transform: translate(${plan().panOffset().x}px, ${plan().panOffset().y}px) scale(${plan().zoomScale()}); transition: ${
              plan().isPanning() ? 'none' : 'transform 80ms ease-out'
            };`}
          >
            <defs>
              <marker id="arrow-default" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#52525b" />
              </marker>
              <marker id="arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#818cf8" />
              </marker>
            </defs>

            <Show
              when={plan().topologyGraphNodes().length > 0}
              fallback={
                <text x="550" y="310" fill="#a1a1aa" dominant-baseline="middle" text-anchor="middle" font-size="11" font-family="monospace">
                  {plan().isPlanLoading()
                    ? `Generating project topology (${plan().elapsedSeconds().toFixed(1)} s)...`
                    : 'Click Generate Project Plan or Edit Prolog KB to build topology.'}
                </text>
              }
            >
              <For each={plan().elkLayoutGraph().edges}>
                {(e) => {
                  const active = plan().hoveredNode();
                  const isConnected = active && (e.from === active || e.to === active);
                  const isDimmed = active && !isConnected;
                  const hrs = estimateEdgeHours(e);
                  const costLabel = formatUsdCompact(estimateEdgeCost(e));
                  const edgeText = e.actionLabel
                    ? `${e.actionLabel} · ~${hrs}h · ${costLabel}`
                    : `~${hrs}h · ${costLabel} · ${Math.round(e.loss * 100)}%`;
                  return (
                    <g style={`opacity: ${isDimmed ? 0.16 : 1}; transition: opacity 120ms ease;`}>
                      <polyline
                        points={e.pointsAttr}
                        fill="none"
                        stroke={isConnected ? '#818cf8' : '#3f3f46'}
                        stroke-width={isConnected ? '2' : '1.35'}
                        stroke-linejoin="round"
                        marker-end={isConnected ? 'url(#arrow-active)' : 'url(#arrow-default)'}
                      />
                      <text
                        x={e.labelPos.x}
                        y={e.labelPos.y}
                        fill={isConnected ? '#c7d2fe' : '#71717a'}
                        font-size="8"
                        font-family="monospace"
                        text-anchor="middle"
                      >
                        {edgeText}
                      </text>
                    </g>
                  );
                }}
              </For>

              <For each={plan().topologyGraphNodes()}>
                {(node) => {
                  const box = plan().elkLayoutGraph().nodes[node];
                  if (!box) return null;
                  const isArtifact = String(node).startsWith('artifact_');
                  const active = plan().hoveredNode();
                  const isHovered = active === node;
                  const isNeighbor =
                    active &&
                    plan().augmentedEdges().some(
                      (e) => (e.from === active && e.to === node) || (e.to === active && e.from === node)
                    );
                  const isDimmed = active && !isHovered && !isNeighbor;

                  return (
                    <g
                      class="cursor-pointer"
                      style={`opacity: ${isDimmed ? 0.25 : 1}; transition: opacity 120ms ease;`}
                      onMouseEnter={() => plan().setHoveredNode(node)}
                    >
                      <rect
                        x={box.x}
                        y={box.y}
                        width={box.width}
                        height={box.height}
                        rx="6"
                        ry="6"
                        fill={isHovered ? '#312e81' : isArtifact ? '#064e3b' : isNeighbor ? '#1e1b4b' : '#18181b'}
                        stroke={isHovered ? '#818cf8' : isArtifact ? '#34d399' : isNeighbor ? '#a5b4fc' : '#52525b'}
                        stroke-width={isHovered ? '2' : '1.25'}
                      />
                      <text
                        x={box.cx}
                        y={box.cy + 3}
                        fill="#ffffff"
                        font-size="8.5"
                        font-family="monospace"
                        text-anchor="middle"
                        pointer-events="none"
                      >
                        {compactNodeLabel(node, labels())}
                      </text>
                    </g>
                  );
                }}
              </For>
            </Show>
          </svg>
        </div>

        <Show when={plan().showRawDebug()}>
          <div class="border border-zinc-800 rounded-lg bg-zinc-950 p-3.5 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
              <div class="flex items-center gap-2">
                <span class="text-[11px] font-mono font-semibold text-indigo-300">
                  Prolog Edge Knowledge Base (edge/5)
                </span>
                <Show when={plan().kbStatus()}>
                  <span class="text-[10px] font-mono text-zinc-400">· {plan().kbStatus()}</span>
                </Show>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={plan().loadPrologKb}
                  class="text-[10px] font-mono bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 px-2.5 py-1 rounded cursor-pointer"
                >
                  Reload Disk KB
                </button>
                <button
                  type="button"
                  onClick={plan().appendSampleEdgeToKb}
                  class="text-[10px] font-mono bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 px-2.5 py-1 rounded cursor-pointer"
                >
                  + Add edge/5
                </button>
                <button
                  type="button"
                  onClick={plan().savePrologKb}
                  disabled={plan().isSavingKb()}
                  class="text-[10px] font-mono font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 text-white px-3 py-1 rounded cursor-pointer transition"
                >
                  {plan().isSavingKb() ? 'Solving...' : 'Save & Re-Solve KB'}
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div class="text-[10px] font-mono text-indigo-400 mb-1">
                  edge(from, to, capacity, variance, cost_usd).
                </div>
                <textarea
                  value={plan().kbDraft()}
                  onInput={(e) => plan().setKbDraft(e.target.value)}
                  rows={8}
                  spellcheck={false}
                  placeholder="edge(rfi_market_scan, sow_spec_lock, 10, 0.05, 1250.00)."
                  class="w-full text-[11px] text-emerald-300 bg-zinc-900 border border-zinc-700 focus:border-indigo-400 focus:outline-none rounded p-2.5 font-mono leading-relaxed"
                />
              </div>
              <div>
                <div class="text-[10px] font-mono text-indigo-400 mb-1">Trealla Prolog Solved Paths (Path-Loss-Cost)</div>
                <pre class="text-[11px] text-zinc-300 bg-zinc-900/70 border border-zinc-800 rounded p-2.5 whitespace-pre-wrap overflow-x-auto h-40 font-mono">
                  {plan().projectPlanData().prologOutput || 'No solved paths yet. Click Save & Re-Solve KB.'}
                </pre>
              </div>
            </div>
          </div>
        </Show>
      </section>
    </Show>
  );
}

export function BranchTopologyTriggerAndModal(props) {
  const plan = () => props.controller;
  const section = () => plan().topologySectionByBranchId()[props.branchId] || null;
  const isOpen = () => plan().activeCardModal() === props.branchId;
  const labels = () => plan().nodeLabelMap();

  return (
    <>
      <Show when={section()}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            plan().setActiveCardModal(props.branchId);
          }}
          class="text-[10px] font-mono text-indigo-600 hover:text-indigo-800 underline underline-offset-2 cursor-pointer inline-block"
        >
          ↗ topology
        </button>
      </Show>

      <Show when={isOpen() && section()}>
        <div
          class="fixed inset-0 bg-zinc-900/65 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div class="bg-white border border-zinc-200 rounded-xl p-5 max-w-3xl w-full shadow-2xl space-y-4">
            <div class="flex items-start justify-between gap-3 border-b border-zinc-100 pb-3">
              <div>
                <span class="text-[9px] uppercase tracking-wider font-mono bg-indigo-600 text-white px-2 py-0.5 rounded mr-2">
                  Topology Section
                </span>
                <h3 class="text-sm font-semibold text-zinc-900 inline">{section().branch.branch}</h3>
                <div class="text-[10px] font-mono text-zinc-500 mt-1">
                  Artifact: {section().branch.name}
                </div>
              </div>
              <button
                type="button"
                onClick={() => plan().setActiveCardModal(null)}
                class="text-zinc-400 hover:text-zinc-800 text-sm font-mono cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div class="w-full h-72 bg-zinc-950 rounded-lg border border-zinc-800 overflow-auto p-2">
              <svg
                width={section().subLayout.width}
                height={section().subLayout.height}
                viewBox={`0 0 ${section().subLayout.width} ${section().subLayout.height}`}
              >
                <defs>
                  <marker id={`modal-arrow-${props.branchId}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#818cf8" />
                  </marker>
                </defs>

                <For each={section().subLayout.edges}>
                  {(e) => (
                    <g>
                      <polyline
                        points={e.pointsAttr}
                        fill="none"
                        stroke="#818cf8"
                        stroke-width="1.6"
                        stroke-linejoin="round"
                        marker-end={`url(#modal-arrow-${props.branchId})`}
                      />
                      <text
                        x={e.labelPos.x}
                        y={e.labelPos.y}
                        fill="#c7d2fe"
                        font-size="8"
                        font-family="monospace"
                        text-anchor="middle"
                      >
                        {e.actionLabel ? `${e.actionLabel} · ${formatUsdCompact(estimateEdgeCost(e))}` : `~${estimateEdgeHours(e)}h · ${formatUsdCompact(estimateEdgeCost(e))}`}
                      </text>
                    </g>
                  )}
                </For>

                <For each={section().nodes}>
                  {(node) => {
                    const box = section().subLayout.nodes[node];
                    if (!box) return null;
                    const isArtifact = String(node).startsWith('artifact_');
                    return (
                      <g>
                        <rect
                          x={box.x}
                          y={box.y}
                          width={box.width}
                          height={box.height}
                          rx="6"
                          ry="6"
                          fill={isArtifact ? '#064e3b' : '#1e1b4b'}
                          stroke={isArtifact ? '#34d399' : '#818cf8'}
                          stroke-width="1.5"
                        />
                        <text
                          x={box.cx}
                          y={box.cy + 3}
                          fill="#ffffff"
                          font-size="8.5"
                          font-family="monospace"
                          text-anchor="middle"
                        >
                          {compactNodeLabel(node, labels())}
                        </text>
                      </g>
                    );
                  }}
                </For>
              </svg>
            </div>

            <div class="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => {
                  plan().setActiveCardModal(null);
                  plan().setShowProjectPlan(true);
                }}
                class="border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-medium px-3.5 py-1.5 rounded transition cursor-pointer"
              >
                Open Full Topology
              </button>
              <button
                type="button"
                onClick={() => plan().setActiveCardModal(null)}
                class="bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium px-4 py-1.5 rounded transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </Show>
    </>
  );
}