import { Copy, ExternalLink, Play, Plus, Target } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  canCreateLibraryAssets,
  canEditTest,
  canManageLibrarySettings,
  canValidateTest,
  getTestReadyBlockers,
} from '../../lib/libraryRules';
import { isStaffRole } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { cn } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  LIBRARY_TEST_DOMAINS,
  LIBRARY_TEST_TYPES,
  type LibraryTest,
  ROSTER_SPORTS,
} from '../../types/ams';
import { Button } from '../ui/button';
import {
  type ActiveFilterChip,
  ConfirmDialog,
  type DataTableColumn,
  DataTable,
  DetailSheet,
  FilterBar,
  LibraryEmptyState,
  PageHeader,
  StatusChip,
  WhatsThisPopover,
} from './LibraryPrimitives';
import { TestBuilderPage } from './TestBuilderPage';

function renderTestStateBadge(t: LibraryTest) {
  if (t.isTemplate) {
    return <StatusChip label="Template, not validated" tone="amber" />;
  }
  if (!t.enabled || t.state === 'Disabled') {
    return <StatusChip label="Disabled" tone="slate" />;
  }
  if (t.state === 'Ready') {
    return <StatusChip label="Ready" tone="emerald" />;
  }
  if (t.state === 'Validated') {
    return (
      <StatusChip
        label={t.selfValidated ? 'Validated by creator' : 'Validated'}
        tone="indigo"
      />
    );
  }
  return <StatusChip label="Draft" tone="amber" />;
}

function getStepForTestField(field: string): number {
  if (['test-name', 'test-type', 'test-quality'].includes(field)) return 1;
  if (['test-instructions', 'test-age-min'].includes(field)) return 3;
  if (['test-validate', 'test-enabled'].includes(field)) return 4;
  return 2;
}

export function TestsLibraryPage() {
  const {
    activeRole,
    activeUserId,
    users,
    libraryTests,
    librarySettings,
    libraryReturnTarget,
    libraryRouteFilters,
    libraryBuilderContext,
    setLibraryRouteFilters,
    setLibraryBuilderContext,
    setNav,
    openBenchmarkBuilderForTest,
    copyLibraryTest,
    saveTestDraft,
    saveValidatedTestEdit,
    validateLibraryTest,
    markTestReady,
    createNewTestVersion,
  } = useAmsStore();

  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [builderFocusField, setBuilderFocusField] = useState<string | undefined>(undefined);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionComparable, setVersionComparable] = useState(true);

  const canCreate = canCreateLibraryAssets(activeRole);
  const isAdmin = canManageLibrarySettings(activeRole);

  const tab = libraryRouteFilters.testsTab;

  const baseForTab = useMemo(() => {
    if (tab === 'Built-in') {
      return libraryTests.filter((t) => t.origin === 'Built-in');
    }
    if (tab === 'Templates') {
      return libraryTests.filter((t) => t.isTemplate);
    }
    if (tab === 'My drafts') {
      return libraryTests.filter(
        (t) =>
          !t.isTemplate &&
          t.origin === 'Custom' &&
          t.state === 'Draft' &&
          (t.createdById === activeUserId || t.collaboratorIds.includes(activeUserId) || isAdmin)
      );
    }
    return libraryTests.filter((t) => t.origin === 'Custom' && !t.isTemplate);
  }, [libraryTests, tab, activeUserId, isAdmin]);

  const filtered = useMemo(() => {
    const q = libraryRouteFilters.testsSearch.trim().toLowerCase();
    return baseForTab.filter((t) => {
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !t.quality.toLowerCase().includes(q) &&
        !t.domain.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (
        libraryRouteFilters.testsDomain !== 'ALL' &&
        t.domain !== libraryRouteFilters.testsDomain
      ) {
        return false;
      }
      if (
        libraryRouteFilters.testsSport !== 'ALL' &&
        t.sports.length > 0 &&
        !t.sports.includes(libraryRouteFilters.testsSport as (typeof ROSTER_SPORTS)[number])
      ) {
        return false;
      }
      if (
        libraryRouteFilters.testsType !== 'ALL' &&
        t.type !== libraryRouteFilters.testsType
      ) {
        return false;
      }
      if (libraryRouteFilters.testsState !== 'ALL') {
        const effState = !t.enabled ? 'Disabled' : t.state;
        if (effState !== libraryRouteFilters.testsState) return false;
      }
      return true;
    });
  }, [baseForTab, libraryRouteFilters]);

  const activeChips: ActiveFilterChip[] = [];
  if (libraryRouteFilters.testsDomain !== 'ALL') {
    activeChips.push({
      key: 'domain',
      label: `Domain: ${libraryRouteFilters.testsDomain}`,
      onRemove: () => setLibraryRouteFilters({ testsDomain: 'ALL' }),
    });
  }
  if (libraryRouteFilters.testsSport !== 'ALL') {
    activeChips.push({
      key: 'sport',
      label: `Sport: ${libraryRouteFilters.testsSport}`,
      onRemove: () => setLibraryRouteFilters({ testsSport: 'ALL' }),
    });
  }
  if (libraryRouteFilters.testsType !== 'ALL') {
    activeChips.push({
      key: 'type',
      label: `Type: ${libraryRouteFilters.testsType}`,
      onRemove: () => setLibraryRouteFilters({ testsType: 'ALL' }),
    });
  }
  if (libraryRouteFilters.testsState !== 'ALL') {
    activeChips.push({
      key: 'state',
      label: `State: ${libraryRouteFilters.testsState}`,
      onRemove: () => setLibraryRouteFilters({ testsState: 'ALL' }),
    });
  }

  const clearAllFilters = () =>
    setLibraryRouteFilters({
      testsSearch: '',
      testsDomain: 'ALL',
      testsSport: 'ALL',
      testsType: 'ALL',
      testsState: 'ALL',
    });

  const selectedTest = libraryTests.find((t) => t.id === selectedTestId) ?? null;
  const selectedLimit = selectedTest ? librarySettings.unusualLimits[selectedTest.id] : undefined;
  const selectedTypicalError = selectedTest
    ? librarySettings.typicalErrors[selectedTest.id]
    : undefined;
  const selectedBlockers = selectedTest
    ? getTestReadyBlockers(selectedTest, libraryTests)
    : [];
  const staffCandidates = useMemo(
    () => users.filter((u) => u.roles.some((r) => isStaffRole(r))),
    [users]
  );

  if (
    libraryBuilderContext.mode === 'test-create' ||
    libraryBuilderContext.mode === 'test-edit'
  ) {
    return (
      <TestBuilderPage
        key={libraryBuilderContext.editingId ?? 'new'}
        editingId={libraryBuilderContext.editingId}
        initialStep={libraryBuilderContext.step ?? 1}
        focusField={builderFocusField}
        onClose={(openDetailTestId) => {
          setBuilderFocusField(undefined);
          setLibraryBuilderContext({ mode: 'none' });
          if (openDetailTestId) {
            setSelectedTestId(openDetailTestId);
          }
        }}
      />
    );
  }

  const handleCopy = (src: LibraryTest) => {
    const res = copyLibraryTest(src.id);
    if (!res.ok || !res.testId) {
      showErrorToast(res.error ?? 'Could not copy test');
      return;
    }
    setSelectedTestId(null);
    showActionToast(`Copied "${src.name}" as Draft`);
    setBuilderFocusField(undefined);
    setLibraryBuilderContext({ mode: 'test-edit', editingId: res.testId, step: 1 });
  };

  const getCopyActionLabel = (t: LibraryTest) => {
    if (t.isTemplate) return 'Use template';
    if (t.origin === 'Built-in') return 'Copy';
    return 'Copy existing';
  };

  const columns: DataTableColumn<LibraryTest>[] = [
    {
      key: 'name',
      header: 'Test',
      sortValue: (t) => t.name,
      render: (t) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-slate-900 dark:text-slate-100">{t.name}</span>
            {t.sourceLabel && <StatusChip label={t.sourceLabel} tone="indigo" />}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.quality}</div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      sortValue: (t) => t.type,
      render: (t) => t.type,
    },
    {
      key: 'domain',
      header: 'Domain',
      optional: true,
      sortValue: (t) => t.domain,
      render: (t) => t.domain,
    },
    {
      key: 'unit',
      header: 'Unit & Direction',
      render: (t) => (
        <span className="text-slate-700 dark:text-slate-300">
          {t.type === 'Rating'
            ? `${t.ratingConfig?.levels ?? 5}-level scale`
            : `${t.unit} · ${t.direction}`}
        </span>
      ),
    },
    {
      key: 'attempts',
      header: 'Attempts',
      align: 'right',
      numeric: true,
      sortValue: (t) => t.attempts,
      render: (t) => (
        <span className="inline-flex items-center gap-1.5">
          <span>{t.attempts}</span>
          {t.systemDefaultAttemptsRule && (
            <StatusChip label="System default" tone="neutral" />
          )}
        </span>
      ),
    },
    {
      key: 'sports',
      header: 'Sports',
      render: (t) => (t.sports.length > 0 ? t.sports.join(', ') : 'All sports'),
    },
    {
      key: 'state',
      header: 'Status',
      sortValue: (t) => (t.isTemplate ? 'Template' : !t.enabled ? 'Disabled' : t.state),
      render: (t) => renderTestStateBadge(t),
    },
    {
      key: 'version',
      header: 'Version',
      align: 'right',
      numeric: true,
      optional: true,
      render: (t) => `v${t.version}`,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (t) => (
        <div
          className="inline-flex items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {t.state === 'Draft' && !t.isTemplate && canEditTest(t, activeUserId, activeRole) && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => {
                setBuilderFocusField(undefined);
                setLibraryBuilderContext({
                  mode: 'test-edit',
                  editingId: t.id,
                  step: t.draftStep ?? 1,
                });
              }}
            >
              <Play className="h-3 w-3" />
              <span>Continue: step {t.draftStep ?? 1} of 5</span>
            </Button>
          )}
          {canCreate && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => handleCopy(t)}
            >
              <Copy className="h-3 w-3" />
              <span>{getCopyActionLabel(t)}</span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  const tabs: Array<{ id: typeof tab; label: string; count: number }> = [
    {
      id: 'Organisation',
      label: 'Organisation',
      count: libraryTests.filter((t) => t.origin === 'Custom' && !t.isTemplate).length,
    },
    {
      id: 'Templates',
      label: 'Templates',
      count: libraryTests.filter((t) => t.isTemplate).length,
    },
    {
      id: 'Built-in',
      label: 'Built-in',
      count: libraryTests.filter((t) => t.origin === 'Built-in').length,
    },
    {
      id: 'My drafts',
      label: 'My drafts',
      count: libraryTests.filter(
        (t) =>
          !t.isTemplate &&
          t.origin === 'Custom' &&
          t.state === 'Draft' &&
          (t.createdById === activeUserId || t.collaboratorIds.includes(activeUserId) || isAdmin)
      ).length,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tests"
        subtitle={
          tab === 'Templates'
            ? 'Templates are starting drafts labelled "Template, not validated". Use template to copy one, complete it, and validate before marking Ready.'
            : tab === 'Built-in'
            ? 'Built-in Fit India catalog with method summaries. Method summary only. Full instructions and safety note: Content not yet written.'
            : 'Manage your centre’s validated and draft tests.'
        }
        backLabel={libraryReturnTarget?.label}
        onBack={
          libraryReturnTarget ? () => setNav(libraryReturnTarget.nav) : undefined
        }
        actions={
          canCreate && (
            <Button
              size="sm"
              onClick={() => {
                setBuilderFocusField(undefined);
                setLibraryBuilderContext({ mode: 'test-create', step: 1 });
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create test</span>
            </Button>
          )
        }
      />

      {/* Tabs */}
      <div
        className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-800/70"
        role="tablist"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            type="button"
            onClick={() => setLibraryRouteFilters({ testsTab: t.id })}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
              tab === t.id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            )}
          >
            {t.label}{' '}
            <span className="ml-1 font-mono text-[11px] tabular-nums opacity-75">
              {t.count}
            </span>
          </button>
        ))}
      </div>

      <FilterBar
        search={libraryRouteFilters.testsSearch}
        onSearchChange={(val) => setLibraryRouteFilters({ testsSearch: val })}
        searchPlaceholder="Search tests by name, quality, or domain..."
        quickFilters={
          <>
            <select
              value={libraryRouteFilters.testsDomain}
              onChange={(e) => setLibraryRouteFilters({ testsDomain: e.target.value })}
              aria-label="Filter by domain"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">All domains</option>
              {LIBRARY_TEST_DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={libraryRouteFilters.testsSport}
              onChange={(e) => setLibraryRouteFilters({ testsSport: e.target.value })}
              aria-label="Filter by sport"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">All sports</option>
              {ROSTER_SPORTS.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </>
        }
        moreFiltersContent={
          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-medium">Test type</label>
              <select
                value={libraryRouteFilters.testsType}
                onChange={(e) => setLibraryRouteFilters({ testsType: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="ALL">All types</option>
                {LIBRARY_TEST_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="font-medium">Status</label>
              <select
                value={libraryRouteFilters.testsState}
                onChange={(e) => setLibraryRouteFilters({ testsState: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="ALL">All states</option>
                <option value="Ready">Ready</option>
                <option value="Validated">Validated</option>
                <option value="Draft">Draft</option>
                <option value="Disabled">Disabled</option>
              </select>
            </div>
          </div>
        }
        activeChips={activeChips}
        onClearAll={clearAllFilters}
        shownCount={filtered.length}
        totalCount={baseForTab.length}
      />

      <DataTable
        rows={filtered}
        rowKey={(t) => t.id}
        columns={columns}
        onRowClick={(t) => setSelectedTestId(t.id)}
        renderPhoneCard={(t) => ({
          title: t.name,
          subtitle: `${t.sourceLabel ? `${t.sourceLabel} · ` : ''}${t.type} · ${t.domain}`,
          badge: renderTestStateBadge(t),
          facts: [
            { label: 'Quality', value: t.quality },
            {
              label: 'Measure',
              value:
                t.type === 'Rating'
                  ? `${t.ratingConfig?.levels ?? 5} levels`
                  : `${t.unit} (${t.direction})`,
            },
            {
              label: 'Attempts',
              value: `${t.attempts} (${t.countingRule === 'Average' ? 'Mean' : t.countingRule})`,
            },
            {
              label: 'Sports',
              value: t.sports.length > 0 ? t.sports.join(', ') : 'All sports',
            },
          ],
        })}
        emptySlot={
          baseForTab.length === 0 ? (
            <LibraryEmptyState
              variant="nothing-yet"
              title={
                tab === 'My drafts'
                  ? 'No test drafts in progress'
                  : 'No tests in this tab yet'
              }
              description="Create a simple one-measure test or copy an existing template to get started."
              ctaLabel={canCreate ? 'Create test' : undefined}
              onCta={
                canCreate
                  ? () => {
                      setBuilderFocusField(undefined);
                      setLibraryBuilderContext({ mode: 'test-create', step: 1 });
                    }
                  : undefined
              }
            />
          ) : (
            <LibraryEmptyState
              variant="no-match"
              title="No matching tests"
              description="No tests matched your active search or filter criteria."
              ctaLabel="Clear all"
              onCta={clearAllFilters}
            />
          )
        }
      />

      {/* Detail Sheet */}
      <DetailSheet
        open={Boolean(selectedTest)}
        onClose={() => setSelectedTestId(null)}
        title={selectedTest?.name ?? ''}
        subtitle={
          selectedTest
            ? `${selectedTest.origin} · ${selectedTest.type} · ${selectedTest.domain}`
            : ''
        }
        footer={
          selectedTest && (
            <>
              {canCreate && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleCopy(selectedTest)}
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{getCopyActionLabel(selectedTest)}</span>
                </Button>
              )}

              {canCreate && !selectedTest.isTemplate && selectedTest.enabled && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const id = selectedTest.id;
                    setSelectedTestId(null);
                    openBenchmarkBuilderForTest(id);
                  }}
                >
                  <Target className="h-3.5 w-3.5" />
                  <span>Add benchmark</span>
                </Button>
              )}

              {!selectedTest.isTemplate &&
                selectedTest.origin === 'Custom' &&
                canEditTest(selectedTest, activeUserId, activeRole) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const id = selectedTest.id;
                      const st = selectedTest.draftStep ?? 1;
                      setSelectedTestId(null);
                      setBuilderFocusField(undefined);
                      setLibraryBuilderContext({
                        mode: 'test-edit',
                        editingId: id,
                        step: st,
                      });
                    }}
                  >
                    {selectedTest.state === 'Draft'
                      ? `Continue: step ${selectedTest.draftStep ?? 1} of 5`
                      : 'Edit settings'}
                  </Button>
                )}

              {selectedTest.state === 'Draft' &&
                !selectedTest.isTemplate &&
                canValidateTest(selectedTest, activeUserId, activeRole) && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const res = validateLibraryTest(selectedTest.id);
                      if (!res.ok) {
                        showErrorToast(res.error ?? 'Could not validate test');
                        return;
                      }
                      const updated = useAmsStore
                        .getState()
                        .libraryTests.find((t) => t.id === selectedTest.id);
                      showActionToast(
                        updated?.selfValidated ? 'Validated by creator' : 'Test validated'
                      );
                    }}
                  >
                    Validate
                  </Button>
                )}

              {selectedTest.state === 'Validated' &&
                !selectedTest.isTemplate &&
                (canEditTest(selectedTest, activeUserId, activeRole) || isAdmin) && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const res = markTestReady(selectedTest.id);
                      if (!res.ok) {
                        showErrorToast(res.error ?? 'Could not mark Ready');
                        return;
                      }
                      showActionToast('Test marked Ready');
                    }}
                  >
                    Mark Ready
                  </Button>
                )}

              {selectedTest.hasResults && canCreate && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setVersionComparable(true);
                    setVersionModalOpen(true);
                  }}
                >
                  Start new version
                </Button>
              )}
            </>
          )
        }
      >
        {selectedTest && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {renderTestStateBadge(selectedTest)}
              <StatusChip label={`v${selectedTest.version}`} tone="neutral" />
              {selectedTest.sourceLabel && (
                <StatusChip label={`Source: ${selectedTest.sourceLabel}`} tone="indigo" />
              )}
              {selectedTest.hasResults && (
                <StatusChip label="Has recorded results (key settings locked)" tone="indigo" />
              )}
            </div>

            {selectedTest.isTemplate && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                <strong>Template, not validated.</strong> Use template to copy, complete instructions
                and measures, validate it, and mark it Ready before using it in a battery or round.
              </div>
            )}

            {selectedTest.origin === 'Built-in' && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-indigo-950 space-y-1.5 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200">
                <div className="font-semibold">
                  Method summary only. Full instructions and safety note: Content not yet written.
                </div>
                {selectedTest.methodBrief && (
                  <div className="text-[11px]">{selectedTest.methodBrief}</div>
                )}
              </div>
            )}

            {!selectedTest.isTemplate &&
              selectedTest.origin === 'Custom' &&
              selectedTest.state !== 'Ready' &&
              selectedBlockers.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 space-y-2 dark:border-amber-800 dark:bg-amber-950/40">
                  <div className="font-semibold text-amber-950 dark:text-amber-200">
                    Before Mark Ready ({selectedBlockers.length})
                  </div>
                  <ul className="space-y-1">
                    {selectedBlockers.map((err, i) => (
                      <li key={`${err.field}-${i}`}>
                        <button
                          type="button"
                          onClick={() => {
                            const targetStep = getStepForTestField(err.field);
                            const id = selectedTest.id;
                            setSelectedTestId(null);
                            setBuilderFocusField(err.field);
                            setLibraryBuilderContext({
                              mode: 'test-edit',
                              editingId: id,
                              step: targetStep,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 text-left text-amber-900 underline decoration-amber-400 underline-offset-2 hover:text-amber-700 dark:text-amber-200 cursor-pointer"
                        >
                          <ExternalLink className="h-3 w-3 shrink-0" />
                          <span>{err.message}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <div>
                <dt className="text-slate-500">Quality measured</dt>
                <dd className="font-medium">{selectedTest.quality || 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Unit &amp; Direction</dt>
                <dd className="font-medium">
                  {selectedTest.type === 'Rating'
                    ? `${selectedTest.ratingConfig?.levels ?? 5} levels · ${selectedTest.direction}`
                    : `${selectedTest.unit} · ${selectedTest.direction}`}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 flex items-center gap-1.5">
                  <span>Attempts &amp; Rule</span>
                  {selectedTest.systemDefaultAttemptsRule && (
                    <StatusChip label="System default" tone="neutral" />
                  )}
                </dt>
                <dd className="font-medium tabular-nums">
                  {selectedTest.attempts} ·{' '}
                  {selectedTest.countingRule === 'Average' ? 'Mean' : selectedTest.countingRule} ·{' '}
                  {selectedTest.decimals} decimals
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Valid range</dt>
                <dd className="font-medium font-mono tabular-nums">
                  {selectedTest.validMin !== undefined || selectedTest.validMax !== undefined
                    ? `${selectedTest.validMin ?? '—'} to ${selectedTest.validMax ?? '—'} ${selectedTest.unit}`
                    : 'Not specified'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Body composition method</dt>
                <dd className="font-medium">
                  {selectedTest.bodyMeasureMethod ?? 'Not specified'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Equipment</dt>
                <dd className="font-medium">{selectedTest.equipment ?? 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Protocol</dt>
                <dd className="font-medium">{selectedTest.protocol ?? 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Safety</dt>
                <dd className="font-medium">{selectedTest.safety ?? 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-slate-500 flex items-center gap-1">
                  <span>Unusual-result limit</span>
                  <WhatsThisPopover term="unusual-limit" />
                </dt>
                <dd className="font-medium font-mono tabular-nums">
                  {selectedLimit
                    ? `${selectedLimit.minLimit ?? '—'} to ${selectedLimit.maxLimit ?? '—'} ${selectedTest.unit}`
                    : 'Not specified'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 flex items-center gap-1">
                  <span>Typical error</span>
                  <WhatsThisPopover term="typical-error" />
                </dt>
                <dd className="font-medium">
                  {selectedTypicalError
                    ? `${selectedTypicalError.value} ${selectedTypicalError.unit} (stored, not used yet)`
                    : 'Not specified'}
                </dd>
              </div>
            </dl>

            <div className="space-y-1">
              <div className="font-semibold text-slate-900 dark:text-slate-100">Instructions</div>
              <p className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                {selectedTest.instructions || 'Not specified'}
              </p>
            </div>

            {selectedTest.origin === 'Custom' &&
              !selectedTest.isTemplate &&
              canEditTest(selectedTest, activeUserId, activeRole) && (
                <div className="rounded-xl border border-slate-200 p-3.5 space-y-3 dark:border-slate-800">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Collaborators &amp; Validator
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-500">
                      Collaborators (optional)
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {staffCandidates
                        .filter((u) => u.id !== selectedTest.createdById)
                        .map((u) => {
                          const checked = selectedTest.collaboratorIds.includes(u.id);
                          return (
                            <label
                              key={u.id}
                              className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 cursor-pointer dark:border-slate-700"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const nextCollabs = checked
                                    ? selectedTest.collaboratorIds.filter((id) => id !== u.id)
                                    : [...selectedTest.collaboratorIds, u.id];
                                  if (selectedTest.state === 'Draft') {
                                    saveTestDraft(
                                      { collaboratorIds: nextCollabs },
                                      selectedTest.id,
                                      selectedTest.draftStep ?? 1
                                    );
                                  } else {
                                    saveValidatedTestEdit(selectedTest.id, {
                                      collaboratorIds: nextCollabs,
                                    });
                                  }
                                }}
                              />
                              <span className="truncate">{u.name}</span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                  {selectedTest.state === 'Draft' && (
                    <div className="space-y-1.5">
                      <label htmlFor="detail-validator-select" className="text-[11px] font-medium text-slate-500">
                        Choose validator
                      </label>
                      <select
                        id="detail-validator-select"
                        value={selectedTest.validatorId ?? ''}
                        onChange={(e) => {
                          const nextVal = e.target.value || undefined;
                          saveTestDraft(
                            { validatorId: nextVal },
                            selectedTest.id,
                            selectedTest.draftStep ?? 4
                          );
                          showActionToast('Validator updated');
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="">Any authorised validator (incl. self-validation)</option>
                        {staffCandidates.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.roles.join(', ')})
                            {u.id === selectedTest.createdById ? ' — Creator (Self)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

            {selectedTest.ratingConfig && (
              <div className="space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Rating Rubric ({selectedTest.ratingConfig.levels} levels)
                </div>
                {selectedTest.ratingConfig.criteria.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-slate-200 p-2.5 space-y-1 dark:border-slate-800"
                  >
                    <div className="font-medium">{c.name}</div>
                    <div className="text-[11px] text-slate-500">
                      1: {c.lowestDesc} · Mid: {c.middleDesc} · {selectedTest.ratingConfig!.levels}:{' '}
                      {c.highestDesc}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Sample entry row preview */}
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Sample entry row preview
              </div>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <span className="font-medium">Sample Athlete</span>
                {Array.from({ length: Math.min(4, selectedTest.attempts) }, (_, i) => (
                  <span
                    key={i}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-800"
                  >
                    T{i + 1}: —
                  </span>
                ))}
                <span className="ml-auto font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                  {selectedTest.countingRule === 'Average' ? 'Mean' : selectedTest.countingRule} (
                  {selectedTest.unit})
                </span>
              </div>
            </div>

            <div className="text-[11px] text-slate-500 space-y-1 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div>
                Created by {selectedTest.createdByName} · Updated{' '}
                {selectedTest.updatedAt.replace('T', ' ')}
              </div>
              {selectedTest.validatedByName && (
                <div>
                  {selectedTest.selfValidated ? 'Validated by creator' : 'Validated by'}:{' '}
                  {selectedTest.validatedByName} ({selectedTest.validatedAt?.replace('T', ' ')})
                </div>
              )}
            </div>
          </div>
        )}
      </DetailSheet>

      <ConfirmDialog
        open={versionModalOpen}
        onOpenChange={setVersionModalOpen}
        title={selectedTest ? `Start version ${selectedTest.version + 1}` : 'Start new version'}
        description="Existing results remain tied to the previous version. Choose whether this version stays comparable."
        confirmLabel="Create draft version"
        reasonRequired
        reasonLabel="Reason for new version"
        extraContent={
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-between dark:border-slate-800 dark:bg-slate-800/50">
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={versionComparable}
                onChange={(e) => setVersionComparable(e.target.checked)}
              />
              <span>Comparable to previous version</span>
            </label>
            <WhatsThisPopover term="comparable" />
          </div>
        }
        onConfirm={(reason) => {
          if (!selectedTest) return;
          const res = createNewTestVersion(selectedTest.id, versionComparable, reason);
          if (!res.ok || !res.testId) {
            showErrorToast(res.error ?? 'Could not create new version');
            return;
          }
          setSelectedTestId(null);
          showActionToast('New version created as Draft');
          setBuilderFocusField(undefined);
          setLibraryBuilderContext({ mode: 'test-edit', editingId: res.testId, step: 2 });
        }}
      />
    </div>
  );
}

