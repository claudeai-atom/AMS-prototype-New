import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Layers,
  Play,
  Settings2,
  Sliders,
  Target,
} from 'lucide-react';
import { useState } from 'react';
import {
  canApproveBenchmarks,
  canCreateLibraryAssets,
  canManageLibrarySettings,
  canManageRounds,
  canPublishRound,
  canRecordTestResult,
  isTestUsableInRoundOrBattery,
} from '../../lib/libraryRules';
import { useAmsStore } from '../../store/useAmsStore';
import { Button } from '../ui/button';
import {
  LibraryEmptyState,
  PageHeader,
  StatusChip,
  WhatsThisPopover,
} from './LibraryPrimitives';

const ADMIN_SETUP_STEPS: Array<{
  id: string;
  title: string;
  why: string;
  targetNav: 'library-tests' | 'library-batteries' | 'library-benchmarks' | 'library-settings';
  targetLabel: string;
}> = [
  {
    id: 'chk-age-groups',
    title: 'Confirm age groups with no overlaps',
    why: 'Prevents gaps or duplicate age assignments across batteries and benchmarks.',
    targetNav: 'library-settings',
    targetLabel: 'Open Settings',
  },
  {
    id: 'chk-builtins',
    title: 'Review built-in tests and tag sports',
    why: 'Keeps staff lists focused by disabling unused built-in tests and tagging relevant sports.',
    targetNav: 'library-settings',
    targetLabel: 'Review Built-ins',
  },
  {
    id: 'chk-templates',
    title: 'Copy and complete templates for your centre',
    why: 'Templates are labelled "Template, not validated" and cannot be used until copied, completed, and validated.',
    targetNav: 'library-tests',
    targetLabel: 'Browse Templates',
  },
  {
    id: 'chk-ready-tests',
    title: 'Validate and mark core tests Ready',
    why: 'Only Ready tests can be included in test batteries and future testing rounds.',
    targetNav: 'library-tests',
    targetLabel: 'View Organisation Tests',
  },
  {
    id: 'chk-limits',
    title: 'Set unusual-result limits for ranking tests',
    why: 'Protects composite battery rankings from data-entry outliers.',
    targetNav: 'library-settings',
    targetLabel: 'Set Limits',
  },
  {
    id: 'chk-batteries',
    title: 'Configure test batteries and variants',
    why: 'Groups Ready tests into reusable stations and gender/age variants.',
    targetNav: 'library-batteries',
    targetLabel: 'Open Test Batteries',
  },
  {
    id: 'chk-benchmarks',
    title: 'Approve main benchmarks for key qualities',
    why: 'Establishes vetted cut-offs, bands, and target ranges with clear source attribution.',
    targetNav: 'library-benchmarks',
    targetLabel: 'Open Benchmarks',
  },
];

export function LibraryOverviewPage() {
  const {
    activeRole,
    activeUserId,
    libraryTests,
    libraryBatteries,
    libraryBenchmarks,
    librarySettings,
    testingRounds,
    testResults,
    sessions,
    lateEntryRequests,
    correctionRequests,
    libraryReturnTarget,
    openLibrarySection,
    openLibraryResults,
    setLibraryRouteFilters,
    setLibraryBuilderContext,
    setNav,
    toggleAdminChecklistItem,
  } = useAmsStore();

  const [checklistOpen, setChecklistOpen] = useState(true);

  const isAdmin = canManageLibrarySettings(activeRole);
  const canCreate = canCreateLibraryAssets(activeRole);
  const canApprove = canApproveBenchmarks(activeRole);

  const readyTestsCount = libraryTests.filter((t) => isTestUsableInRoundOrBattery(t)).length;
  const templatesCount = libraryTests.filter((t) => t.isTemplate).length;
  const readyBatteriesCount = libraryBatteries.filter((b) => b.state === 'Ready').length;
  const approvedBenchmarksCount = libraryBenchmarks.filter((b) => b.state === 'Approved').length;

  // "Needs your action"
  const testsNeedingValidation = libraryTests.filter(
    (t) =>
      !t.isTemplate &&
      t.origin === 'Custom' &&
      t.state === 'Draft' &&
      (t.validatorId === activeUserId || (isAdmin && t.draftStep === 4))
  );
  const testsNeedingReady = libraryTests.filter(
    (t) =>
      t.state === 'Validated' &&
      (t.createdById === activeUserId || t.collaboratorIds.includes(activeUserId) || isAdmin)
  );
  const benchmarksInReview = canApprove
    ? libraryBenchmarks.filter((b) => b.state === 'In review')
    : [];

  const totalActionItems =
    testsNeedingValidation.length + testsNeedingReady.length + benchmarksInReview.length;

  // "Continue your drafts"
  const myDraftTests = libraryTests.filter(
    (t) =>
      !t.isTemplate &&
      t.origin === 'Custom' &&
      t.state === 'Draft' &&
      (t.createdById === activeUserId || t.collaboratorIds.includes(activeUserId) || isAdmin)
  );
  const myDraftBatteries = libraryBatteries.filter(
    (b) => b.origin === 'Custom' && b.state === 'Draft' && (b.createdById === activeUserId || isAdmin)
  );
  const myDraftBenchmarks = libraryBenchmarks.filter(
    (b) => b.state === 'Draft' && (b.createdById === activeUserId || isAdmin)
  );

  const totalDrafts = myDraftTests.length + myDraftBatteries.length + myDraftBenchmarks.length;
  const doneChecklistCount = ADMIN_SETUP_STEPS.filter((s) =>
    librarySettings.checklistDoneIds.includes(s.id)
  ).length;

  const openRoundsCount = testingRounds.filter((r) => r.state === 'Open').length;
  const sessionsWithTestsCount = sessions.filter(
    (s) => s.explicitState !== 'Cancelled' && (s.sessionTests?.length ?? 0) > 0
  ).length;
  const readyToPublishCount = testResults.filter(
    (r) => r.state === 'Submitted' || (r.state === 'Draft' && Boolean(r.isHeld))
  ).length;
  const pendingRequestsCount =
    lateEntryRequests.filter((r) => r.status === 'Pending').length +
    correctionRequests.filter((r) => r.status === 'Pending').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sports Science Library"
        subtitle="Set up tests, batteries, benchmarks, testing rounds, and test results (Demo data)."
        backLabel={libraryReturnTarget?.label}
        onBack={
          libraryReturnTarget
            ? () => setNav(libraryReturnTarget.nav)
            : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <WhatsThisPopover term="testing-round" inlineLabel="About stages & rounds" />
            <Button
              size="sm"
              variant="outline"
              onClick={() => openLibrarySection('library-rankings')}
            >
              Rankings
            </Button>
            {canCreate && (
              <Button
                size="sm"
                onClick={() => {
                  openLibrarySection('library-tests');
                  setLibraryBuilderContext({ mode: 'test-create', step: 1 });
                }}
              >
                Create test
              </Button>
            )}
          </div>
        }
      />

      {/* Role-appropriate summary tiles */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setLibraryRouteFilters({ testsTab: 'Organisation' });
            openLibrarySection('library-tests');
          }}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Tests (Ready)</span>
            <ClipboardCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {readyTestsCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {templatesCount} templates · {libraryTests.filter((t) => t.origin === 'Built-in').length} built-in
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setLibraryRouteFilters({ batteriesTab: 'All' });
            openLibrarySection('library-batteries');
          }}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Test Batteries</span>
            <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {readyBatteriesCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Includes Fit India 5-8 &amp; 9-18
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setLibraryRouteFilters({ benchmarksTab: 'All' });
            openLibrarySection('library-benchmarks');
          }}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Approved Benchmarks</span>
            <Target className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {approvedBenchmarksCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {libraryBenchmarks.filter((b) => b.state === 'In review').length} in review · Demo data
          </div>
        </button>

        {isAdmin ? (
          <button
            type="button"
            onClick={() => openLibrarySection('library-settings')}
            className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700 cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Library Settings</span>
              <Settings2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {librarySettings.ageGroups.length}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Age groups · {Object.keys(librarySettings.unusualLimits).length} unusual limits
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setLibraryRouteFilters({ testsTab: 'Templates' });
              openLibrarySection('library-tests');
            }}
            className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700 cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Start from Template</span>
              <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {templatesCount}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Copy &amp; validate to make Ready
            </div>
          </button>
        )}
      </div>

      {/* Stage 2 Operational Queues: Testing Rounds & Results */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <button
          type="button"
          onClick={() => openLibrarySection('library-rounds')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Open Testing Rounds</span>
            <CalendarClock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {openRoundsCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {canManageRounds(activeRole)
              ? 'Manage rounds, progress grid, and excused athletes'
              : 'View round windows and athlete completion progress'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => openLibraryResults({ tab: 'to-record', entryMode: 'list' })}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Sessions with Tests (To record)</span>
            <ClipboardList className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {sessionsWithTestsCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {canRecordTestResult(activeRole)
              ? 'Record results, upload spreadsheets, or submit drafts'
              : 'Review testing sessions and submitted records'}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            openLibraryResults({
              tab: canPublishRound(activeRole) && readyToPublishCount > 0 ? 'to-publish' : 'all',
              entryMode: 'list',
            })
          }
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Ready to Publish / Requests</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {readyToPublishCount}
            {isAdmin && pendingRequestsCount > 0 ? (
              <span className="ml-2 text-sm font-medium text-amber-700 dark:text-amber-300">
                · {pendingRequestsCount} pending
              </span>
            ) : null}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Submitted/unusual results awaiting review, plus published history
          </div>
        </button>
      </div>

      {/* Collapsible Admin Setup Checklist */}
      {isAdmin && (
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setChecklistOpen((o) => !o)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              {checklistOpen ? (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-500" />
              )}
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Admin Setup Checklist
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Stage 1 setup sequence before teams run Testing Rounds
                </div>
              </div>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
              {doneChecklistCount} of {ADMIN_SETUP_STEPS.length}
            </span>
          </button>

          {checklistOpen && (
            <div className="border-t border-slate-200 divide-y divide-slate-100 dark:border-slate-800 dark:divide-slate-800">
              {ADMIN_SETUP_STEPS.map((step) => {
                const done = librarySettings.checklistDoneIds.includes(step.id);
                return (
                  <div
                    key={step.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-[240px]">
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => toggleAdminChecklistItem(step.id)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300"
                      />
                      <div>
                        <div
                          className={
                            done
                              ? 'font-medium line-through text-slate-500 dark:text-slate-400'
                              : 'font-medium text-slate-900 dark:text-slate-100'
                          }
                        >
                          {step.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Why it matters: {step.why}
                        </div>
                      </div>
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => openLibrarySection(step.targetNav)}
                    >
                      <span>{step.targetLabel}</span>
                      <ArrowRight className="h-3 w-3" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Two-column Workspace: Needs your action + Continue your drafts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Needs your action */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Needs your action
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {totalActionItems}
            </span>
          </div>

          {totalActionItems === 0 ? (
            <LibraryEmptyState
              variant="nothing-yet"
              title="Nothing waiting on you"
              description="Tests awaiting your validation, Validated tests ready to publish, and benchmarks in review will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {benchmarksInReview.map((bm) => (
                <div
                  key={bm.id}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate dark:text-slate-100">
                      {bm.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Benchmark · Submitted by {bm.createdByName}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusChip label="In review" tone="amber" />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => {
                        setLibraryRouteFilters({ benchmarksTab: 'In review' });
                        openLibrarySection('library-benchmarks');
                      }}
                    >
                      Review
                    </Button>
                  </div>
                </div>
              ))}

              {testsNeedingValidation.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate dark:text-slate-100">
                      {t.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Test validation requested · Created by {t.createdByName}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusChip label="Needs validation" tone="amber" />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => {
                        openLibrarySection('library-tests');
                        setLibraryBuilderContext({
                          mode: 'test-edit',
                          editingId: t.id,
                          step: 4,
                        });
                      }}
                    >
                      Open
                    </Button>
                  </div>
                </div>
              ))}

              {testsNeedingReady.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate dark:text-slate-100">
                      {t.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Validated · Mark Ready so teams can use it
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusChip
                      label={t.selfValidated ? 'Validated by creator' : 'Validated'}
                      tone="indigo"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => {
                        openLibrarySection('library-tests');
                        setLibraryBuilderContext({
                          mode: 'test-edit',
                          editingId: t.id,
                          step: 5,
                        });
                      }}
                    >
                      Finish
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Continue your drafts */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Continue your drafts
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">{totalDrafts}</span>
          </div>

          {totalDrafts === 0 ? (
            <LibraryEmptyState
              variant="nothing-yet"
              title="No saved drafts"
              description="Leave any test, battery, or benchmark builder halfway through and pick up from the exact step here."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {myDraftTests.map((t) => {
                const step = t.draftStep ?? 1;
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate dark:text-slate-100">
                        {t.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Test · {t.type} · Updated {t.updatedAt.replace('T', ' ')}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] shrink-0"
                      onClick={() => {
                        openLibrarySection('library-tests');
                        setLibraryBuilderContext({
                          mode: 'test-edit',
                          editingId: t.id,
                          step,
                        });
                      }}
                    >
                      <Play className="h-3 w-3" />
                      <span>Continue: step {step} of 5</span>
                    </Button>
                  </div>
                );
              })}

              {myDraftBatteries.map((b) => {
                const step = b.draftStep ?? 1;
                return (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate dark:text-slate-100">
                        {b.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Battery · {b.tests.length} tests · Updated {b.updatedAt.replace('T', ' ')}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] shrink-0"
                      onClick={() => {
                        openLibrarySection('library-batteries');
                        setLibraryBuilderContext({
                          mode: 'battery-edit',
                          editingId: b.id,
                          step,
                        });
                      }}
                    >
                      <Play className="h-3 w-3" />
                      <span>Continue: step {step} of 4</span>
                    </Button>
                  </div>
                );
              })}

              {myDraftBenchmarks.map((bm) => {
                const step = bm.draftStep ?? 1;
                return (
                  <div
                    key={bm.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate dark:text-slate-100">
                        {bm.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Benchmark · {bm.form} · Updated {bm.updatedAt.replace('T', ' ')}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] shrink-0"
                      onClick={() => {
                        openLibrarySection('library-benchmarks');
                        setLibraryBuilderContext({
                          mode: 'benchmark-edit',
                          editingId: bm.id,
                          step,
                        });
                      }}
                    >
                      <Play className="h-3 w-3" />
                      <span>Continue: step {step} of 4</span>
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Role quick guide (concise, no clutter) */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-slate-500 shrink-0" />
          <span>
            Active role: <strong className="text-slate-900 dark:text-slate-200">{activeRole}</strong>.{' '}
            {canCreate
              ? 'You can create, copy, and validate tests, build batteries, and draft benchmarks.'
              : 'You have read-only access to the Sports Science Library.'}
            {canApprove && ' As Admin, you can also approve benchmarks and manage Library Settings.'}
          </span>
        </div>
        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
      </div>
    </div>
  );
}
