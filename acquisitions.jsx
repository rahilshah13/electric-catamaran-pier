import { createSignal, createMemo, For, Show } from 'solid-js';

export const ACQUISITION_STAGES = [
  'RFI',
  'SOW / Spec',
  'RFP / RFQ',
  'Vendor Vetting',
  'Award & PO'
];

const STAGE_NEXT = {
  'RFI': 'SOW / Spec',
  'SOW / Spec': 'RFP / RFQ',
  'RFP / RFQ': 'Vendor Vetting',
  'Vendor Vetting': 'Award & PO',
  'Award & PO': 'RFI'
};

const STAGE_BADGE = {
  'RFI': 'bg-sky-50 text-sky-800 border-sky-200',
  'SOW / Spec': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'RFP / RFQ': 'bg-amber-50 text-amber-800 border-amber-200',
  'Vendor Vetting': 'bg-violet-50 text-violet-800 border-violet-200',
  'Award & PO': 'bg-emerald-50 text-emerald-800 border-emerald-200'
};

export function createDefaultAcquisitionPackage(branch) {
  return {
    stage: 'RFI',
    solicitationId: `SOL-${String(branch.id || 'STEP').toUpperCase()}`,
    vendorTarget: '',
    estimatedBudgetUsd: '',
    standardRef: branch.standardRef || '',
    acceptanceCriteria: branch.acceptanceCriteria || '',
    artifactName: branch.name || ''
  };
}

export function AcquisitionsTab(props) {
  const [domainFilter, setDomainFilter] = createSignal('all');
  const [stageFilter, setStageFilter] = createSignal('all');

  const packages = () => props.packages || {};

  const ensurePackage = (branch) => {
    return packages()[branch.id] || createDefaultAcquisitionPackage(branch);
  };

  const updatePackage = (branch, patch) => {
    props.onUpdatePackage(branch.id, {
      ...createDefaultAcquisitionPackage(branch),
      ...(packages()[branch.id] || {}),
      ...patch
    });
  };

  const cycleStage = (branch) => {
    const curr = ensurePackage(branch);
    updatePackage(branch, { stage: STAGE_NEXT[curr.stage] || 'RFI' });
  };

  const enrichedRows = createMemo(() => {
    return (props.branches || []).map((branch) => ({
      branch,
      pkg: ensurePackage(branch)
    }));
  });

  const filteredRows = createMemo(() => {
    return enrichedRows().filter(({ branch, pkg }) => {
      if (domainFilter() !== 'all' && branch.domain !== domainFilter()) return false;
      if (stageFilter() !== 'all' && pkg.stage !== stageFilter()) return false;
      return true;
    });
  });

  const stageCounts = createMemo(() => {
    const counts = Object.fromEntries(ACQUISITION_STAGES.map((s) => [s, 0]));
    enrichedRows().forEach(({ pkg }) => {
      counts[pkg.stage] = (counts[pkg.stage] || 0) + 1;
    });
    return counts;
  });

  const exportCsv = () => {
    const headers = ['Step', 'Stage', 'Solicitation', 'Vendor', 'Budget', 'Standard', 'Criteria', 'Artifact'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.map(esc).join(','),
      ...enrichedRows().map(({ branch, pkg }) =>
        [
          branch.branch,
          pkg.stage,
          pkg.solicitationId,
          pkg.vendorTarget,
          pkg.estimatedBudgetUsd,
          pkg.standardRef,
          pkg.acceptanceCriteria,
          pkg.artifactName
        ]
          .map(esc)
          .join(',')
      )
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'acquisitions.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <section class="space-y-3.5">
      <div class="border border-zinc-200 rounded-xl p-3.5 bg-zinc-50/70 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-zinc-900">Acquisitions</h2>
          <button
            type="button"
            onClick={exportCsv}
            class="border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-800 text-xs font-mono px-2.5 py-1 rounded cursor-pointer"
          >
            Export CSV
          </button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <For each={ACQUISITION_STAGES}>
            {(stage) => (
              <button
                type="button"
                onClick={() => setStageFilter((prev) => (prev === stage ? 'all' : stage))}
                class={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs font-mono cursor-pointer ${
                  stageFilter() === stage
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white text-zinc-800 border-zinc-200 hover:border-zinc-300'
                }`}
              >
                <span class="truncate">{stage}</span>
                <span class="font-bold ml-2">{stageCounts()[stage] || 0}</span>
              </button>
            )}
          </For>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 text-xs font-mono">
            <button
              type="button"
              onClick={() => setDomainFilter('all')}
              class={`px-2 py-1 rounded cursor-pointer ${
                domainFilter() === 'all' ? 'bg-zinc-900 text-white' : 'text-zinc-600'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setDomainFilter('catamaran')}
              class={`px-2 py-1 rounded cursor-pointer ${
                domainFilter() === 'catamaran' ? 'bg-zinc-900 text-white' : 'text-zinc-600'
              }`}
            >
              Catamaran
            </button>
            <button
              type="button"
              onClick={() => setDomainFilter('pier')}
              class={`px-2 py-1 rounded cursor-pointer ${
                domainFilter() === 'pier' ? 'bg-zinc-900 text-white' : 'text-zinc-600'
              }`}
            >
              Pier
            </button>
          </div>

          <Show when={domainFilter() !== 'all' || stageFilter() !== 'all'}>
            <button
              type="button"
              onClick={() => {
                setDomainFilter('all');
                setStageFilter('all');
              }}
              class="text-[11px] font-mono text-zinc-600 hover:text-zinc-900 underline cursor-pointer"
            >
              Clear
            </button>
          </Show>
        </div>
      </div>

      <div class="space-y-2.5">
        <For each={filteredRows()}>
          {({ branch, pkg }) => (
            <div class="border border-zinc-200 rounded-xl p-3 bg-white space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="text-xs font-semibold text-zinc-900 truncate">{branch.branch}</div>
                <div class="flex items-center gap-1.5">
                  <select
                    value={pkg.stage}
                    onChange={(e) => updatePackage(branch, { stage: e.target.value })}
                    class={`text-xs font-mono font-semibold px-2 py-1 rounded border cursor-pointer ${
                      STAGE_BADGE[pkg.stage] || 'bg-zinc-100 text-zinc-800 border-zinc-300'
                    }`}
                  >
                    <For each={ACQUISITION_STAGES}>
                      {(st) => <option value={st}>{st}</option>}
                    </For>
                  </select>
                  <button
                    type="button"
                    onClick={() => cycleStage(branch)}
                    class="border border-zinc-300 bg-zinc-50 hover:bg-zinc-100 text-zinc-800 text-xs font-mono px-2 py-1 rounded cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>

              <Show when={pkg.stage === 'RFI'}>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={pkg.solicitationId}
                    onInput={(e) => updatePackage(branch, { solicitationId: e.target.value })}
                    placeholder="RFI ID"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                  <input
                    type="text"
                    value={pkg.standardRef}
                    onInput={(e) => updatePackage(branch, { standardRef: e.target.value })}
                    placeholder="Standard / Spec"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                </div>
              </Show>

              <Show when={pkg.stage === 'SOW / Spec'}>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={pkg.standardRef}
                    onInput={(e) => updatePackage(branch, { standardRef: e.target.value })}
                    placeholder="Standard Ref"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                  <input
                    type="text"
                    value={pkg.acceptanceCriteria}
                    onInput={(e) => updatePackage(branch, { acceptanceCriteria: e.target.value })}
                    placeholder="Acceptance Criteria"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                </div>
              </Show>

              <Show when={pkg.stage === 'RFP / RFQ'}>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={pkg.solicitationId}
                    onInput={(e) => updatePackage(branch, { solicitationId: e.target.value })}
                    placeholder="RFP / RFQ ID"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                  <input
                    type="text"
                    value={pkg.estimatedBudgetUsd}
                    onInput={(e) => updatePackage(branch, { estimatedBudgetUsd: e.target.value })}
                    placeholder="Budget ($)"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                  <input
                    type="text"
                    value={pkg.artifactName}
                    onInput={(e) => updatePackage(branch, { artifactName: e.target.value })}
                    placeholder="Deliverable File"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                </div>
              </Show>

              <Show when={pkg.stage === 'Vendor Vetting'}>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={pkg.vendorTarget}
                    onInput={(e) => updatePackage(branch, { vendorTarget: e.target.value })}
                    placeholder="Candidate Vendor"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                  <input
                    type="text"
                    value={pkg.acceptanceCriteria}
                    onInput={(e) => updatePackage(branch, { acceptanceCriteria: e.target.value })}
                    placeholder="Qualification Criteria"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                </div>
              </Show>

              <Show when={pkg.stage === 'Award & PO'}>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={pkg.vendorTarget}
                    onInput={(e) => updatePackage(branch, { vendorTarget: e.target.value })}
                    placeholder="Awarded Vendor"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                  <input
                    type="text"
                    value={pkg.estimatedBudgetUsd}
                    onInput={(e) => updatePackage(branch, { estimatedBudgetUsd: e.target.value })}
                    placeholder="PO Amount ($)"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                  <input
                    type="text"
                    value={pkg.solicitationId}
                    onInput={(e) => updatePackage(branch, { solicitationId: e.target.value })}
                    placeholder="PO / Solicitation ID"
                    class="text-xs font-mono bg-zinc-50 border border-zinc-200 rounded px-2 py-1"
                  />
                </div>
              </Show>
            </div>
          )}
        </For>
      </div>
    </section>
  );
}