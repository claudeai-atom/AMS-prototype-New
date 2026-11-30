import { Play, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { canApproveBenchmarks, canCreateLibraryAssets } from '../../lib/libraryRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { cn } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { LibraryBenchmark } from '../../types/ams';
import { Button } from '../ui/button';
import { BenchmarkBuilderPage } from './BenchmarkBuilderPage';
import {
  type ActiveFilterChip,
  type DataTableColumn,
  ChartCard,
  ConfirmDialog,
  DataTable,
  DetailSheet,
  FilterBar,
  LibraryEmptyState,
  PageHeader,
  StatusChip,
  WhatsThisPopover,
} from './LibraryPrimitives';

export function BenchmarksLibraryPage() {
  const {
    activeRole,
    libraryTests,
    libraryBenchmarks,
    libraryReturnTarget,
    libraryRouteFilters,
    libraryBuilderContext,
    setLibraryRouteFilters,
    setLibraryBuilderContext,
    setNav,
    submitBenchmarkForReview,
    approveBenchmark,
    rejectBenchmark,
    setBenchmarkMain,
    toggleBenchmarkAthleteVisibility,
  } = useAmsStore();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<LibraryBenchmark | null>(null);

  const canCreate = canCreateLibraryAssets(activeRole);
  const isAdmin = canApproveBenchmarks(activeRole);

  if (
    libraryBuilderContext.mode === 'benchmark-create' ||
    libraryBuilderContext.mode === 'benchmark-edit'
  ) {
    return (
      <BenchmarkBuilderPage
        editingId={libraryBuilderContext.editingId}
        initialStep={libraryBuilderContext.step ?? 1}
        onClose={() => setLibraryBuilderContext({ mode: 'none' })}
      />
    );
  }

  const tab = libraryRouteFilters.benchmarksTab;
  const formFilter = libraryRouteFilters.benchmarksForm;

  const filtered = useMemo(() => {
    const q = libraryRouteFilters.benchmarksSearch.trim().toLowerCase();
    return libraryBenchmarks.filter((bm) => {
      if (tab === 'Main' && !bm.isMain) return false;
      if (tab === 'In review' && bm.state !== 'In review') return false;
      if (tab === 'Drafts' && bm.state !== 'Draft') return false;
      if (formFilter !== 'ALL' && bm.form !== formFilter) return false;
      if (q) {
        const t = libraryTests.find((x) => x.id === bm.testId);
        const hay = `${bm.name} ${bm.source} ${t?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    libraryBenchmarks,
    libraryTests,
    tab,
    formFilter,
    libraryRouteFilters.benchmarksSearch,
  ]);

  const activeChips: ActiveFilterChip[] = [];
  if (tab !== 'All') {
    activeChips.push({
      key: 'tab',
      label: `View: ${tab}`,
      onRemove: () => setLibraryRouteFilters({ benchmarksTab: 'All' }),
    });
  }
  if (formFilter !== 'ALL') {
    activeChips.push({
      key: 'form',
      label: `Form: ${formFilter}`,
      onRemove: () => setLibraryRouteFilters({ benchmarksForm: 'ALL' }),
    });
  }

  const selected = libraryBenchmarks.find((b) => b.id === selectedId) ?? null;
  const selectedTest = selected
    ? libraryTests.find((t) => t.id === selected.testId)
    : undefined;

  const columns: DataTableColumn<LibraryBenchmark>[] = [
    {
      key: 'name',
      header: 'Benchmark',
      sortValue: (b) => b.name,
      render: (b) => {
        const t = libraryTests.find((x) => x.id === b.testId);
        return (
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-slate-900 dark:text-slate-100">{b.name}</span>
              {b.isMain && <StatusChip label="Main" tone="indigo" />}
              {b.hiddenFromAthletes && <StatusChip label="Hidden from athletes" tone="slate" />}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {t?.name ?? 'Unknown test'} · Demo data
            </div>
          </div>
        );
      },
    },
    {
      key: 'form',
      header: 'Form',
      sortValue: (b) => b.form,
      render: (b) => b.form,
    },
    {
      key: 'rows',
      header: 'Rows',
      align: 'right',
      numeric: true,
      sortValue: (b) => b.rows.length,
      render: (b) => b.rows.length,
    },
    {
      key: 'source',
      header: 'Source',
      optional: true,
      render: (b) => <span className="max-w-[220px] truncate block">{b.source || 'Not specified'}</span>,
    },
    {
      key: 'state',
      header: 'Status',
      sortValue: (b) => b.state,
      render: (b) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusChip
            label={b.state}
            tone={
              b.state === 'Approved' ? 'emerald' : b.state === 'In review' ? 'amber' : 'slate'
            }
          />
          {b.state === 'Draft' && b.draftStep && (
            <span className="text-[11px] text-indigo-700 dark:text-indigo-300">
              Continue: step {b.draftStep} of 4
            </span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Benchmarks"
        subtitle="Demo data · Reference standards, cut-offs, and bands with single-Main enforcement per test measure."
        backLabel={libraryReturnTarget?.label}
        onBack={libraryReturnTarget ? () => setNav(libraryReturnTarget.nav) : undefined}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <WhatsThisPopover term="main-vs-reference" />
            {canCreate && (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  setLibraryBuilderContext({ mode: 'benchmark-create', step: 1 })
                }
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New benchmark</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
        {(['All', 'Main', 'In review', 'Drafts'] as const).map((t) => {
          const active = tab === t;
          const count = libraryBenchmarks.filter((bm) => {
            if (t === 'Main') return bm.isMain;
            if (t === 'In review') return bm.state === 'In review';
            if (t === 'Drafts') return bm.state === 'Draft';
            return true;
          }).length;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setLibraryRouteFilters({ benchmarksTab: t })}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer',
                active
                  ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800'
              )}
            >
              <span>{t}</span>
              <span className="font-mono tabular-nums text-[11px] opacity-80">{count}</span>
            </button>
          );
        })}
      </div>

      <FilterBar
        search={libraryRouteFilters.benchmarksSearch}
        onSearchChange={(val) => setLibraryRouteFilters({ benchmarksSearch: val })}
        searchPlaceholder="Search benchmark, test, or source…"
        quickFilters={
          <select
            value={formFilter}
            onChange={(e) => setLibraryRouteFilters({ benchmarksForm: e.target.value })}
            aria-label="Filter by benchmark form"
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="ALL">All forms</option>
            <option value="Bands">Bands</option>
            <option value="Cut-off">Cut-off</option>
            <option value="Target range">Target range</option>
          </select>
        }
        activeChips={activeChips}
        onClearAll={() =>
          setLibraryRouteFilters({
            benchmarksTab: 'All',
            benchmarksSearch: '',
            benchmarksForm: 'ALL',
          })
        }
        shownCount={filtered.length}
        totalCount={libraryBenchmarks.length}
      />

      <DataTable
        rows={filtered}
        rowKey={(b) => b.id}
        columns={columns}
        onRowClick={(b) => setSelectedId(b.id)}
        renderPhoneCard={(b) => {
          const t = libraryTests.find((x) => x.id === b.testId);
          return {
            title: b.name,
            subtitle: `${t?.name ?? 'Unknown test'} · Demo data`,
            badge: (
              <StatusChip
                label={b.isMain ? 'Main' : b.state}
                tone={
                  b.isMain
                    ? 'indigo'
                    : b.state === 'Approved'
                    ? 'emerald'
                    : b.state === 'In review'
                    ? 'amber'
                    : 'slate'
                }
              />
            ),
            facts: [
              { label: 'Form', value: b.form },
              { label: 'Rows', value: String(b.rows.length) },
              {
                label: 'Visibility',
                value: b.hiddenFromAthletes ? 'Hidden from athletes' : 'Visible',
              },
              {
                label: 'Status',
                value:
                  b.state === 'Draft' && b.draftStep
                    ? `Continue: step ${b.draftStep} of 4`
                    : b.state,
              },
            ],
          };
        }}
        emptySlot={
          <LibraryEmptyState
            variant="no-match"
            title="No matching benchmarks"
            description="No benchmarks match your current filter selection."
            ctaLabel="Clear filters"
            onCta={() =>
              setLibraryRouteFilters({
                benchmarksTab: 'All',
                benchmarksSearch: '',
                benchmarksForm: 'ALL',
              })
            }
          />
        }
      />

      <DetailSheet
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected?.name ?? ''}
        subtitle={selected ? `${selectedTest?.name ?? 'Unknown test'} · Demo data` : undefined}
        footer={
          selected && (
            <>
              {selected.state === 'Draft' && canCreate && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedId(null);
                      setLibraryBuilderContext({
                        mode: 'benchmark-edit',
                        editingId: selected.id,
                        step: selected.draftStep ?? 1,
                      });
                    }}
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>
                      {selected.draftStep
                        ? `Continue: step ${selected.draftStep} of 4`
                        : 'Edit draft'}
                    </span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const res = submitBenchmarkForReview(selected.id);
                      if (!res.ok) {
                        showErrorToast(res.error ?? 'Cannot submit');
                        return;
                      }
                      showActionToast('Sent for Admin approval');
                    }}
                  >
                    Send for approval
                  </Button>
                </>
              )}

              {isAdmin && selected.state === 'In review' && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => setRejectTarget(selected)}
                  >
                    Reject (return to Draft)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const res = approveBenchmark(selected.id, false);
                      if (!res.ok) {
                        showErrorToast(res.error ?? 'Cannot approve');
                        return;
                      }
                      showActionToast('Approved as Reference');
                    }}
                  >
                    Approve as Reference
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const res = approveBenchmark(selected.id, true);
                      if (!res.ok) {
                        showErrorToast(res.error ?? 'Cannot approve');
                        return;
                      }
                      showActionToast('Approved as Main benchmark');
                    }}
                  >
                    Approve as Main
                  </Button>
                </>
              )}

              {isAdmin && selected.state === 'Approved' && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const res = toggleBenchmarkAthleteVisibility(
                        selected.id,
                        !selected.hiddenFromAthletes
                      );
                      if (!res.ok) {
                        showErrorToast(res.error ?? 'Cannot update visibility');
                        return;
                      }
                      showActionToast(
                        !selected.hiddenFromAthletes
                          ? 'Hidden from athletes'
                          : 'Visible to athletes'
                      );
                    }}
                  >
                    {selected.hiddenFromAthletes
                      ? 'Show to athletes'
                      : 'Hide from athletes'}
                  </Button>
                  {!selected.isMain && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        const res = setBenchmarkMain(selected.id);
                        if (!res.ok) {
                          showErrorToast(res.error ?? 'Cannot set Main');
                          return;
                        }
                        showActionToast('Set as Main benchmark');
                      }}
                    >
                      Set as Main
                    </Button>
                  )}
                </>
              )}
            </>
          )
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip
                label={selected.state}
                tone={
                  selected.state === 'Approved'
                    ? 'emerald'
                    : selected.state === 'In review'
                    ? 'amber'
                    : 'slate'
                }
              />
              {selected.isMain && <StatusChip label="Main" tone="indigo" />}
              {selected.hiddenFromAthletes && (
                <StatusChip label="Hidden from athletes" tone="slate" />
              )}
              <StatusChip label="Demo data" tone="neutral" />
              <WhatsThisPopover term="main-vs-reference" />
            </div>

            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div>
                <dt className="text-[11px] text-slate-500">Test</dt>
                <dd className="font-medium">{selectedTest?.name ?? 'Unknown test'}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Form</dt>
                <dd className="font-medium">
                  {selected.form}
                  {selected.cutoffDirection ? ` (${selected.cutoffDirection})` : ''}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[11px] text-slate-500">Source</dt>
                <dd className="font-medium">{selected.source || 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Effective from / to</dt>
                <dd className="font-mono">
                  {selected.effectiveFrom || 'Not specified'}
                  {selected.effectiveTo ? ` → ${selected.effectiveTo}` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Purpose</dt>
                <dd className="font-medium">{selected.purpose || 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Age rule</dt>
                <dd className="font-medium">{selected.ageRule || 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Created by</dt>
                <dd className="font-medium">{selected.createdByName}</dd>
              </div>
            </dl>

            {selected.rows.length > 0 && (
              <ChartCard
                title={`Rows (${selected.rows.length})`}
                chartSlot={
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart
                      data={selected.rows.map((r) => ({
                        label: `${r.sport === 'All sports' ? 'All' : r.sport} ${r.gender} ${r.ageMin}-${r.ageMax}`,
                        value:
                          selected.form === 'Cut-off'
                            ? r.cutoffValue ?? 0
                            : selected.form === 'Target range'
                            ? r.targetMax ?? 0
                            : r.bands?.[r.bands.length - 1]?.min ??
                              r.bands?.[r.bands.length - 1]?.max ??
                              0,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <RechartsTooltip />
                      <Bar dataKey="value" fill="#4f46e5" />
                    </BarChart>
                  </ResponsiveContainer>
                }
                tableSlot={
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                        <tr>
                          <th className="px-2.5 py-1.5">Sport</th>
                          <th className="px-2.5 py-1.5">Gender</th>
                          <th className="px-2.5 py-1.5">Ages</th>
                          <th className="px-2.5 py-1.5">Values</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {selected.rows.map((r) => (
                          <tr key={r.id}>
                            <td className="px-2.5 py-1.5">
                              {r.sport}
                              {r.event ? ` · ${r.event}` : ''}
                              {r.weightClass ? ` · ${r.weightClass}` : ''}
                              {r.level ? ` · ${r.level}` : ''}
                            </td>
                            <td className="px-2.5 py-1.5">{r.gender}</td>
                            <td className="px-2.5 py-1.5 font-mono tabular-nums">
                              {r.ageMin}–{r.ageMax}
                            </td>
                            <td className="px-2.5 py-1.5 font-mono tabular-nums">
                              {selected.form === 'Cut-off'
                                ? `${r.cutoffDirection ?? selected.cutoffDirection ?? ''} ${r.cutoffValue}`
                                : selected.form === 'Target range'
                                ? `${r.targetMin}–${r.targetMax}`
                                : (r.bands ?? [])
                                    .map((b, bIdx) => {
                                      const lb = b.minInclusive === false ? '>' : '≥';
                                      const ub = b.maxInclusive === false ? '<' : '≤';
                                      return `#${b.order ?? bIdx + 1} ${b.label}: ${b.min !== undefined ? `${lb}${b.min}` : '—'} to ${b.max !== undefined ? `${ub}${b.max}` : '—'}`;
                                    })
                                    .join(' · ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                }
              />
            )}

            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">Audit trail</div>
              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 dark:border-slate-800 dark:divide-slate-800">
                {selected.audit.slice(-4).map((a) => (
                  <div key={a.id} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-medium">{a.field}:</span>{' '}
                      <span className="text-slate-500">
                        {a.oldValue} → {a.newValue}
                      </span>
                      {a.reason && (
                        <div className="text-[11px] text-slate-400">Reason: {a.reason}</div>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-slate-400">
                      {a.timestamp.replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </DetailSheet>

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        onOpenChange={(o) => {
          if (!o) setRejectTarget(null);
        }}
        title={`Reject "${rejectTarget?.name ?? ''}"?`}
        description="This returns the benchmark to Draft so the creator can update it."
        confirmLabel="Return to Draft"
        destructive
        reasonRequired
        reasonLabel="Rejection reason"
        onConfirm={(reason) => {
          if (!rejectTarget) return;
          const res = rejectBenchmark(rejectTarget.id, reason);
          if (!res.ok) {
            showErrorToast(res.error ?? 'Could not reject benchmark');
            return;
          }
          setRejectTarget(null);
          showActionToast('Benchmark returned to Draft');
        }}
      />
    </div>
  );
}
