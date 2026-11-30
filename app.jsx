import { render } from '@solidjs/web';
import { createSignal, createMemo, Show, For } from 'solid-js';
import JSZip from 'jszip';
import {
  UNIT_MAP,
  INITIAL_CATAMARAN_BRANCHES,
  INITIAL_PIER_BRANCHES
} from './data/catamaran.js';
import {
  createActionSpaceController,
  ActionSpaceGraphPanel,
  BranchTopologyTriggerAndModal,
  estimateEdgeCost
} from './action-space.jsx';
import { AcquisitionsTab, createDefaultAcquisitionPackage } from './acquisitions.jsx';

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
      const base = tokens.slice(0, -len).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
      return `${base} (${UNIT_MAP[suffix]})`;
    }
  }
  return tokens.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

function App() {
  const [activeTab, setActiveTab] = createSignal('compliance');
  const [catBranches, setCatBranches] = createSignal(INITIAL_CATAMARAN_BRANCHES);
  const [pierBranches, setPierBranches] = createSignal(INITIAL_PIER_BRANCHES);
  const [acquisitionPackages, setAcquisitionPackages] = createSignal({});
  const [globalProgress, setGlobalProgress] = createSignal('');
  const [isExportingZip, setIsExportingZip] = createSignal(false);
  const [exportProgressText, setExportProgressText] = createSignal('');

  const [modalItem, setModalItem] = createSignal(null);
  const [modalDomain, setModalDomain] = createSignal(null);
  const [modalParams, setModalParams] = createSignal({});

  const allBranches = createMemo(() => [
    ...catBranches().map((b) => ({ ...b, domain: 'catamaran', domainLabel: 'Catamaran' })),
    ...pierBranches().map((b) => ({ ...b, domain: 'pier', domainLabel: 'Pier & Boathouse' }))
  ]);

  const updateAcquisitionPackage = (branchId, nextPkg) => {
    setAcquisitionPackages((prev) => ({
      ...prev,
      [branchId]: nextPkg
    }));
  };

  const actionSpace = createActionSpaceController(allBranches, acquisitionPackages);

  if (typeof window !== 'undefined') {
    setTimeout(() => {
      void actionSpace.loadPrologKb();
    }, 0);
  }

  const openPrologKbEditor = async () => {
    setActiveTab('compliance');
    actionSpace.setShowProjectPlan(true);
    if (!actionSpace.showRawDebug()) {
      await actionSpace.togglePrologKbEditor();
    } else {
      await actionSpace.loadPrologKb();
    }
  };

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
    setModalParams((prev) => ({ ...prev, [key]: value }));
    const curr = modalItem();
    const dom = modalDomain();
    if (!curr || !dom) return;
    const updater = (prev) =>
      prev.map((b) =>
        b.id === curr.id
          ? { ...b, parameters: { ...(b.parameters || {}), [key]: value } }
          : b
      );
    if (dom === 'catamaran') setCatBranches(updater);
    else setPierBranches(updater);
  };

  const downloadTemplateFile = (item, paramsOverride = null) => {
    const activeParams = paramsOverride || item.parameters || {};
    const paramSummary = Object.entries(activeParams)
      .map(([k, v]) => `  - ${formatParamLabel(k)}: ${v}`)
      .join('\n');

    const fileContent = `=== SPECIFICATION TEMPLATE ===\nArtifact: ${item.name}\nStandard: ${item.standardRef || 'N/A'}\nCriteria: ${item.acceptanceCriteria || 'N/A'}\nTimestamp: ${new Date().toISOString()}\n\nParameters:\n${paramSummary}\n\n<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600">\n  <rect width="100%" height="100%" fill="#ffffff"/>\n  <text x="50" y="50" font-family="monospace" font-size="18" font-weight="bold">${item.name}</text>\n  ${Object.entries(activeParams)
      .map(
        ([k, v], i) =>
          `<text x="50" y="${90 + i * 26}" font-family="monospace" font-size="12" fill="#333333">${formatParamLabel(k)}: ${v}</text>`
      )
      .join('\n  ')}\n</svg>`;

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

    const sectionMap = actionSpace.topologySectionByBranchId();
    const pkgMap = acquisitionPackages();
    const costRange = actionSpace.projectCostRange();
    const contentBody = [
      { text: 'MARINE ASSEMBLY & COMPLIANCE MANUAL', fontSize: 16, bold: true, margin: [0, 0, 0, 4] },
      { text: `Generated: ${new Date().toISOString()}`, fontSize: 8, color: '#666', margin: [0, 0, 0, 4] },
      { text: `Estimated Project Cost Range: ${costRange.formatted}`, fontSize: 9, bold: true, color: '#065f46', margin: [0, 0, 0, 12] },
      { text: '1. ELECTRIC CATAMARAN MANUFACTURING', fontSize: 12, bold: true, margin: [0, 0, 0, 8] }
    ];

    const appendBranchesToPdf = (branches) => {
      branches.forEach((b, idx) => {
        const isUploaded = b.status === 'Uploaded & Verified';
        const stepNum = `0${idx + 1}`.slice(-2);
        const sec = sectionMap[b.id];
        const acq = pkgMap[b.id] || createDefaultAcquisitionPackage(b);

        const stackItems = [
          { text: b.branch, fontSize: 10, bold: true, color: '#111', margin: [0, 0, 0, 2] },
          { text: `${b.standardRef || b.category} · ${b.type} · Acq: ${acq.stage}`, fontSize: 8, color: '#555', margin: [0, 0, 0, 4] },
          {
            text: b.tasks.map((t, ti) => `${ti + 1}. ${t}`).join('\n'),
            fontSize: 8,
            color: '#222',
            margin: [0, 0, 0, 4]
          }
        ];

        if (sec && sec.edges.length > 0) {
          stackItems.push({
            text: `TOPOLOGY: ${sec.edges.map((e) => `${e.from} -> ${e.to}`).join(' | ')}`,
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
                { stackItems, margin: [6, 5, 6, 5] }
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

    await new Promise((r) => setTimeout(r, 120));

    try {
      const zip = new JSZip();

      const pdfBlob = await buildIncompleteManualPdfBlob();
      if (pdfBlob) {
        zip.file('incomplete_manual.pdf', pdfBlob);
      }

      zip.file(
        'unified_staged_plan.json',
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            costRange: actionSpace.projectCostRange(),
            plan: actionSpace.unifiedStagedPlan(),
            edges: actionSpace.augmentedEdges()
          },
          null,
          2
        )
      );

      const sectionMap = actionSpace.topologySectionByBranchId();
      const packFolder = (folder, list) => {
        list.forEach((b) => {
          folder.file(b.name, b.content);
          const sec = sectionMap[b.id];
          const topoSection =
            sec && sec.edges.length > 0
              ? `\n\nTOPOLOGY EDGES:\n${sec.edges
                  .map(
                    (e) =>
                      `- ${e.from} -> ${e.to} (${e.capacity} u/cyc, ${Math.round(e.loss * 100)}% loss, $${estimateEdgeCost(e).toFixed(2)})`
                  )
                  .join('\n')}`
              : '';
          folder.file(
            `${b.name}.instructions.txt`,
            `STATUS: ${b.status}\nSTANDARD: ${b.standardRef || 'N/A'}\nCRITERIA: ${b.acceptanceCriteria || 'N/A'}\n\nTASKS:\n${b.tasks
              .map((t, i) => `${i + 1}. ${t}`)
              .join('\n')}${topoSection}`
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
      setGlobalProgress('Exported incomplete_manual_package.zip');
    } finally {
      setIsExportingZip(false);
      setExportProgressText('');
    }
  };

  const handleFileUpload = (domain, id, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetDomain = domain || 'catamaran';

    const reader = new FileReader();
    reader.onload = (event) => {
      const fileContent = event.target.result;
      const updater = (prev) =>
        prev.map((b) =>
          b.id === id
            ? {
                ...b,
                name: file.name,
                content: fileContent,
                status: 'Uploaded & Verified'
              }
            : b
        );
      if (targetDomain === 'catamaran') setCatBranches(updater);
      else setPierBranches(updater);
      setModalItem((curr) =>
        curr && curr.id === id
          ? { ...curr, name: file.name, content: fileContent, status: 'Uploaded & Verified' }
          : curr
      );
    };
    reader.readAsText(file);
  };

  const calculateProgress = (branches) => {
    const uploaded = branches.filter((b) => b.status === 'Uploaded & Verified').length;
    return Math.round((uploaded / branches.length) * 100);
  };

  const renderBranchCard = (domain, b) => {
    const isUploaded = b.status === 'Uploaded & Verified';
    const primaryStd = b.standardRef ? b.standardRef.split('/')[0].trim() : '';
    const paramCount = Object.keys(b.parameters || {}).length;

    return (
      <div class="border-l-2 border-zinc-200 hover:border-zinc-900 px-3.5 py-3 transition bg-zinc-50/70 hover:bg-zinc-100/70 rounded-r-lg">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex flex-col gap-1.5 min-w-0 flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span
                title={b.category}
                onClick={() => openModal(domain, b)}
                class={`text-[9px] uppercase tracking-wider font-mono px-2 py-0.5 rounded border cursor-pointer ${getCategoryBadgeClass(
                  b.category
                )}`}
              >
                {b.category}
              </span>
              <span
                class={`text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                  isUploaded
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : getTypeBadgeClass(b.type)
                }`}
              >
                {b.type}
              </span>
              <BranchTopologyTriggerAndModal controller={actionSpace} branchId={b.id} />
            </div>

            <div
              class="text-xs font-mono font-semibold text-zinc-900 truncate cursor-pointer"
              onClick={() => openModal(domain, b)}
            >
              {b.branch}
            </div>

            <Show when={primaryStd}>
              <div
                class="text-[10px] font-mono text-zinc-500 truncate cursor-pointer"
                onClick={() => openModal(domain, b)}
              >
                {primaryStd}
              </div>
            </Show>
          </div>

          <div class="flex sm:flex-col items-center sm:items-end justify-between gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => openModal(domain, b)}
              title={`Edit ${paramCount} parameters`}
              aria-label={`Edit ${paramCount} parameters`}
              class="inline-flex items-center gap-1.5 border border-zinc-200 hover:border-zinc-300 text-zinc-700 hover:text-zinc-950 px-2.5 py-1.5 rounded text-[11px] font-mono transition bg-white cursor-pointer"
            >
              <svg
                class="w-3.5 h-3.5 text-zinc-500"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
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
              <span>{paramCount} params</span>
            </button>

            <span class="text-[10px] font-mono text-zinc-400 truncate max-w-[140px]">
              {b.name}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div class="min-h-screen bg-white text-zinc-900 font-sans antialiased selection:bg-zinc-950 selection:text-white pb-16 relative">
      <Show when={modalItem()}>
        <div class="fixed inset-0 bg-zinc-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div class="bg-white border border-zinc-200 rounded-lg p-5 max-w-lg w-full shadow-xl space-y-4">
            <div class="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <span class={`text-[9px] uppercase tracking-wider font-mono px-1.5 py-0.5 rounded border mr-2 ${getTypeBadgeClass(modalItem().type)}`}>
                  {modalItem().type}
                </span>
                <h3 class="text-sm font-semibold text-zinc-900 inline">{modalItem().branch}</h3>
              </div>
              <button type="button" onClick={closeModal} class="text-zinc-400 hover:text-zinc-700 text-xs font-mono cursor-pointer">
                ✕
              </button>
            </div>

            <Show when={modalItem().standardRef || modalItem().acceptanceCriteria}>
              <div class="bg-zinc-50 border border-zinc-200 rounded p-2.5 text-[11px] space-y-1 text-zinc-600">
                <Show when={modalItem().standardRef}>
                  <div>
                    <span class="font-mono font-semibold text-zinc-700">Standard:</span> {modalItem().standardRef}
                  </div>
                </Show>
                <Show when={modalItem().acceptanceCriteria}>
                  <div>
                    <span class="font-mono font-semibold text-zinc-700">Criteria:</span> {modalItem().acceptanceCriteria}
                  </div>
                </Show>
                <div>
                  <span class="font-mono font-semibold text-zinc-700">Artifact:</span> {modalItem().name}
                </div>
              </div>
            </Show>

            <div class="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              <For each={Object.keys(modalParams())}>
                {(paramKey) => (
                  <div>
                    <label class="block text-[10px] font-mono text-zinc-600 mb-1">{formatParamLabel(paramKey)}</label>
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

            <div class="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100">
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadTemplateFile(modalItem(), modalParams())}
                  class="border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-mono px-3 py-1.5 rounded transition cursor-pointer"
                >
                  Template
                </button>
                <label class="border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-mono px-3 py-1.5 rounded transition cursor-pointer">
                  Upload
                  <input type="file" onChange={(e) => handleFileUpload(modalDomain(), modalItem().id, e)} class="hidden" />
                </label>
              </div>
              <button
                type="button"
                onClick={closeModal}
                class="bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium px-4 py-1.5 rounded transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </Show>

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
        <header class="border-b border-zinc-200 pb-3.5 flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          <div>
            <p class="text-[10px] uppercase tracking-widest text-zinc-500 font-medium">Industrial &amp; Municipal Compliance Pipeline</p>
            <h1 class="text-xl font-semibold tracking-tight">Compliance Verifier &amp; Project Action Space Dashboard</h1>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={openPrologKbEditor}
              class="border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-mono px-3 py-1.5 rounded transition cursor-pointer"
            >
              {actionSpace.showRawDebug() && actionSpace.showProjectPlan() ? 'Hide Prolog KB' : 'Edit Prolog KB'}
            </button>

            <button
              type="button"
              onClick={() => actionSpace.generateProjectPlan(actionSpace.augmentedEdges().length > 0)}
              disabled={actionSpace.isPlanLoading()}
              class="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs font-medium px-3.5 py-1.5 rounded transition cursor-pointer"
            >
              {actionSpace.isPlanLoading()
                ? `Synthesizing Topology (${actionSpace.elapsedSeconds().toFixed(1)} s)...`
                : actionSpace.augmentedEdges().length > 0
                ? '↻ Regenerate Project Plan'
                : '⚡ Generate Project Plan'}
            </button>

            <Show when={actionSpace.augmentedEdges().length > 0 || actionSpace.isPlanLoading()}>
              <button
                type="button"
                onClick={() => actionSpace.setShowProjectPlan((prev) => !prev)}
                class="border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-medium px-3 py-1.5 rounded transition cursor-pointer"
              >
                {actionSpace.showProjectPlan() ? 'Hide Topology' : `Show Topology (${actionSpace.augmentedEdges().length})`}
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

        <nav class="flex items-center gap-2 border-b border-zinc-200 pb-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('compliance')}
            class={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition cursor-pointer ${
              activeTab() === 'compliance'
                ? 'bg-zinc-900 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            Compliance &amp; Topology
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('acquisitions')}
            class={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition cursor-pointer ${
              activeTab() === 'acquisitions'
                ? 'bg-zinc-900 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            Acquisitions
          </button>
        </nav>

        <Show when={globalProgress()}>
          <div class="text-xs font-mono text-zinc-600 bg-zinc-50 border border-zinc-200 p-2 rounded-md">{globalProgress()}</div>
        </Show>

        <Show when={activeTab() === 'compliance'}>
          <ActionSpaceGraphPanel controller={actionSpace} totalSteps={allBranches().length} />

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
            <section class="flex flex-col">
              <div class="flex justify-between items-center mb-3.5 pb-2.5 border-b border-zinc-200">
                <h2 class="text-sm font-semibold text-zinc-900">Electric Catamaran Manufacturing</h2>
                <span class="text-xs font-mono font-bold bg-zinc-100 text-zinc-800 px-2.5 py-1 rounded">
                  {calculateProgress(catBranches())}% Complete
                </span>
              </div>

              <div class="space-y-3">
                <For each={catBranches()}>{(b) => renderBranchCard('catamaran', b)}</For>
              </div>
            </section>

            <section class="flex flex-col">
              <div class="flex justify-between items-center mb-3.5 pb-2.5 border-b border-zinc-200">
                <h2 class="text-sm font-semibold text-zinc-900">Pier &amp; Boathouse Operations</h2>
                <span class="text-xs font-mono font-bold bg-zinc-100 text-zinc-800 px-2.5 py-1 rounded">
                  {calculateProgress(pierBranches())}% Complete
                </span>
              </div>

              <div class="space-y-3">
                <For each={pierBranches()}>{(b) => renderBranchCard('pier', b)}</For>
              </div>
            </section>
          </div>
        </Show>

        <Show when={activeTab() === 'acquisitions'}>
          <AcquisitionsTab
            branches={allBranches()}
            packages={acquisitionPackages()}
            onUpdatePackage={updateAcquisitionPackage}
          />
        </Show>
      </div>
    </div>
  );
}

render(() => <App />, document.getElementById('root'));