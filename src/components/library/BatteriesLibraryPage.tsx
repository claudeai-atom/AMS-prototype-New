import { Copy, Play, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { canCreateLibraryAssets } from '../../lib/libraryRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { cn } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { LibraryBattery } from '../../types/ams';
import { Button } from '../ui/button';
import {
  type ActiveFilterChip,
  type DataTableColumn,
  DataTable,
  DetailSheet,
  FilterBar,
  LibraryEmptyState,
  PageHeader,
  StatusChip,
} from './LibraryPrimitives';
import { BatteryBuilderPage } from './BatteryBuilderPage';

export function BatteriesLibraryPage() {
  const {
    activeRole,
    libraryBatteries,
    libraryTests,
    libraryReturnTarget,
    libraryRouteFilters,
    libraryBuilderContext,
    setLibraryRouteFilters,
    setLibraryBuilderContext,
    setNav,
    copyLibraryBattery,
    toggleBatteryInactive,
  } = useAmsStore();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const canCreate = canCreateLibraryAssets(activeRole);

  const tab = libraryRouteFilters.batteriesTab;

  const filtered = useMemo(() => {
    const q = libraryRouteFilters.batteriesSearch.trim().toLowerCase();
    return libraryBatteries.filter((b) => {
      if (tab === 'Built-in' && b.origin !== 'Built-in') return false;
      if (tab === 'Organisation' && b.origin !== 'Custom') return false;
      if (tab === 'Drafts' && b.state !== 'Draft') return false;
      if (q && !b.name.toLowerCase().includes(q) && !(b.description ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [libraryBatteries, tab, libraryRouteFilters.batteriesSearch]);

  if (
    libraryBuilderContext.mode === 'battery-create' ||
    libraryBuilderContext.mode === 'battery-edit'
  ) {
    return (
      <BatteryBuilderPage
        key={libraryBuilderContext.editingId ?? 'new'}
        editingId={libraryBuilderContext.editingId}
        initialStep={libraryBuilderContext.step ?? 1}
        onClose={() => setLibraryBuilderContext({ mode: 'none' })}
      />
    );
  }

  const activeChips: ActiveFilterChip[] = [];
  if (tab !== 'All') {
    activeChips.push({
      key: 'tab',
      label: `View: ${tab}`,
      onRemove: () => setLibraryRouteFilters({ batteriesTab: 'All' }),
    });
  }

  const selected = libraryBatteries.find((b) => b.id === selectedId) ?? null;

  const handleCopy = (b: LibraryBattery) => {
    const res = copyLibraryBattery(b.id);
    if (!res.ok || !res.batteryId) {
      showErrorToast(res.error ?? 'Could not copy battery');
      return;
    }
    setSelectedId(null);
    showActionToast(`Copied "${b.name}" as Draft`);
    setLibraryBuilderContext({ mode: 'battery-edit', editingId: res.batteryId, step: 1 });
  };

  const columns: DataTableColumn<LibraryBattery>[] = [
    {
      key: 'name',
      header: 'Test Battery',
      sortValue: (b) => b.name,
      render: (b) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-slate-100">{b.name}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {b.intendedGroup || b.description || 'Not specified'}
          </div>
        </div>
      ),
    },
    {
      key: 'origin',
      header: 'Origin',
      render: (b) => b.origin,
    },
    {
      key: 'tests',
      header: 'Tests',
      align: 'right',
      numeric: true,
      sortValue: (b) => b.tests.length,
      render: (b) => b.tests.length,
    },
    {
      key: 'ageRange',
      header: 'Age range',
      render: (b) =>
        b.ageMin !== undefined || b.ageMax !== undefined
          ? `${b.ageMin ?? '—'}–${b.ageMax ?? '—'}`
          : 'All ages',
    },
    {
      key: 'ranking',
      header: 'Overall ranking',
      render: (b) =>
        b.origin === 'Built-in'
          ? 'Not specified'
          : b.overallRanking.enabled
          ? 'Weighted (100%)'
          : 'None',
    },
    {
      key: 'state',
      header: 'Status',
      render: (b) => (
        <div className="flex flex-wrap items-center gap-1">
          <StatusChip
            label={b.state}
            tone={b.state === 'Ready' ? 'emerald' : 'amber'}
          />
          {b.inactive && <StatusChip label="Inactive" tone="slate" />}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (b) => (
        <div
          className="inline-flex items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {b.state === 'Draft' && b.origin === 'Custom' && canCreate && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() =>
                setLibraryBuilderContext({
                  mode: 'battery-edit',
                  editingId: b.id,
                  step: b.draftStep ?? 1,
                })
              }
            >
              <Play className="h-3 w-3" />
              <span>Continue: step {b.draftStep ?? 1} of 4</span>
            </Button>
          )}
          {canCreate && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => handleCopy(b)}
            >
              <Copy className="h-3 w-3" />
              <span>{b.origin === 'Built-in' ? 'Copy' : 'Copy existing'}</span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Test Batteries"
        subtitle="Built-in Fit India 5-8 and Fit India 9-18 batteries plus your centre’s custom batteries."
        backLabel={libraryReturnTarget?.label}
        onBack={libraryReturnTarget ? () => setNav(libraryReturnTarget.nav) : undefined}
        actions={
          canCreate && (
            <Button
              size="sm"
              onClick={() => setLibraryBuilderContext({ mode: 'battery-create', step: 1 })}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create battery</span>
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-800/70">
        {(['All', 'Built-in', 'Organisation', 'Drafts'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setLibraryRouteFilters({ batteriesTab: t })}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer',
              tab === t
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            )}
          >
            {t}
          </button>
        ))}
      </div>

      <FilterBar
        search={libraryRouteFilters.batteriesSearch}
        onSearchChange={(val) => setLibraryRouteFilters({ batteriesSearch: val })}
        searchPlaceholder="Search test batteries..."
        activeChips={activeChips}
        onClearAll={() =>
          setLibraryRouteFilters({ batteriesTab: 'All', batteriesSearch: '' })
        }
        shownCount={filtered.length}
        totalCount={libraryBatteries.length}
      />

      <DataTable
        rows={filtered}
        rowKey={(b) => b.id}
        columns={columns}
        onRowClick={(b) => setSelectedId(b.id)}
        renderPhoneCard={(b) => ({
          title: b.name,
          subtitle: b.origin,
          badge: (
            <div className="flex flex-wrap gap-1">
              <StatusChip
                label={b.state}
                tone={b.state === 'Ready' ? 'emerald' : 'amber'}
              />
              {b.inactive && <StatusChip label="Inactive" tone="slate" />}
            </div>
          ),
          facts: [
            { label: 'Tests', value: String(b.tests.length) },
            {
              label: 'Age range',
              value:
                b.ageMin !== undefined || b.ageMax !== undefined
                  ? `${b.ageMin ?? '—'}–${b.ageMax ?? '—'}`
                  : 'All ages',
            },
            { label: 'Variants', value: String(b.variants.length) },
            {
              label: 'Ranking',
              value:
                b.origin === 'Built-in'
                  ? 'Not specified'
                  : b.overallRanking.enabled
                  ? 'Weighted'
                  : 'None',
            },
          ],
        })}
        emptySlot={
          <LibraryEmptyState
            variant="no-match"
            title="No matching test batteries"
            description="Adjust your search or create a new battery from Ready tests."
            ctaLabel="Clear all"
            onCta={() =>
              setLibraryRouteFilters({ batteriesTab: 'All', batteriesSearch: '' })
            }
          />
        }
      />

      <DetailSheet
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected?.name ?? ''}
        subtitle={
          selected
            ? `${selected.origin} · ${selected.state}${selected.inactive ? ' · Inactive' : ''}`
            : ''
        }
        footer={
          selected && (
            <>
              {canCreate && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleCopy(selected)}
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{selected.origin === 'Built-in' ? 'Copy' : 'Copy existing'}</span>
                </Button>
              )}
              {selected.origin === 'Custom' && canCreate && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const res = toggleBatteryInactive(selected.id, !selected.inactive);
                      if (!res.ok) {
                        showErrorToast(res.error ?? 'Could not update battery');
                        return;
                      }
                      showActionToast(
                        selected.inactive ? 'Battery reactivated' : 'Battery marked inactive'
                      );
                    }}
                  >
                    {selected.inactive ? 'Reactivate' : 'Make inactive'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const id = selected.id;
                      const step = selected.draftStep ?? 1;
                      setSelectedId(null);
                      setLibraryBuilderContext({
                        mode: 'battery-edit',
                        editingId: id,
                        step,
                      });
                    }}
                  >
                    {selected.state === 'Draft'
                      ? `Continue: step ${selected.draftStep ?? 1} of 4`
                      : 'Edit battery'}
                  </Button>
                </>
              )}
            </>
          )
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <StatusChip
                label={selected.state}
                tone={selected.state === 'Ready' ? 'emerald' : 'amber'}
              />
              {selected.inactive && <StatusChip label="Inactive" tone="slate" />}
            </div>
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div>
                <dt className="text-slate-500">Description</dt>
                <dd className="font-medium">{selected.description ?? 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Intended group</dt>
                <dd className="font-medium">{selected.intendedGroup ?? 'Not specified'}</dd>
              </div>
            </dl>
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Ordered Tests ({selected.tests.length})
              </div>
              <ol className="space-y-1.5">
                {selected.tests.map((item, idx) => {
                  const t = libraryTests.find((x) => x.id === item.testId);
                  const w = selected.overallRanking.weights[item.testId];
                  return (
                    <li
                      key={item.testId}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                    >
                      <span>
                        <span className="font-mono text-slate-400 mr-1.5">{idx + 1}.</span>
                        <span className="font-medium">{t?.name ?? item.testId}</span>
                        {item.station && (
                          <span className="ml-2 text-slate-500">· {item.station}</span>
                        )}
                        {item.eitherOfGroup && (
                          <span className="ml-2 text-indigo-600 dark:text-indigo-400">
                            · either of these ({item.eitherOfGroup})
                          </span>
                        )}
                        {item.note && (
                          <span className="ml-2 text-slate-500">· {item.note}</span>
                        )}
                      </span>
                      {selected.overallRanking.enabled && w !== undefined && (
                        <span className="font-mono font-semibold tabular-nums">{w}%</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                Scoring / Weights
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                {selected.origin === 'Built-in'
                  ? 'Not specified'
                  : selected.overallRanking.enabled
                  ? 'Composite ranking enabled (100% total)'
                  : 'Not configured'}
              </div>
            </div>
            {selected.variants.length > 0 && (
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                  Variants ({selected.variants.length})
                </div>
                <p className="text-[11px] text-slate-500 mb-2">
                  If an athlete matches no variant, the battery&apos;s default test list applies.
                </p>
                <div className="space-y-1.5">
                  {selected.variants.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                    >
                      <div className="font-medium">{v.label}</div>
                      <div className="text-[11px] text-slate-500">
                        {v.gender} · Ages {v.ageMin}–{v.ageMax} · {v.testIds.length} tests
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </DetailSheet>
    </div>
  );
}

