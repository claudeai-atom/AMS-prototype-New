import {
  AlertTriangle,
  CheckCircle2,
  ClipboardEdit,
  Download,
  Eye,
  FileWarning,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  buildAllResultsExportCsv,
  canExportLibraryCsv,
  canImportLibrary,
  canManageLibrarySettings,
  canPublishRound,
  canRecordTestResult,
  computeBodyMassSnapshot,
  evaluateResultAgainstBenchmark,
  getBenchmarksForTest,
  getDefaultBenchmarkForTest,
  isResultCompleteForSubmission,
  isResultReadyToPublish,
  isResultWithinEditWindow,
  isWithinRecordingWindow,
  resolveAthleteSportForResult,
} from '../../lib/libraryRules';
import { canSessionHaveTests } from '../../lib/libraryRules';
import { cn, formatDate } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { ResultTrial, RosterSport, TestResult } from '../../types/ams';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import {
  ConfirmDialog,
  DataTable,
  DetailSheet,
  FilterBar,
  LibraryEmptyState,
  LibrarySkeleton,
  PageHeader,
  StatusChip,
} from './LibraryPrimitives';
import { PastResultsImportWizard } from './PastResultsImportWizard';
import { ResultEntryPage } from './ResultEntryPage';

export function ResultsWorkspacePage() {
  const activeRole = useAmsStore((s) => s.activeRole);
  const demoClock = useAmsStore((s) => s.demoClock);
  const simulatedViewState = useAmsStore((s) => s.simulatedViewState);
  const sessions = useAmsStore((s) => s.sessions);
  const athletes = useAmsStore((s) => s.athletes);
  const rosters = useAmsStore((s) => s.rosters);
  const libraryTests = useAmsStore((s) => s.libraryTests);
  const libraryBenchmarks = useAmsStore((s) => s.libraryBenchmarks);
  const testingRounds = useAmsStore((s) => s.testingRounds);
  const testResults = useAmsStore((s) => s.testResults);
  const lateEntryRequests = useAmsStore((s) => s.lateEntryRequests);
  const correctionRequests = useAmsStore((s) => s.correctionRequests);
  const libraryResultsContext = useAmsStore((s) => s.libraryResultsContext);
  const libraryReturnTarget = useAmsStore((s) => s.libraryReturnTarget);
  const setNav = useAmsStore((s) => s.setNav);
  const openLibrarySection = useAmsStore((s) => s.openLibrarySection);
  const openLibraryResults = useAmsStore((s) => s.openLibraryResults);
  const resolveUnusualResult = useAmsStore((s) => s.resolveUnusualResult);
  const publishResults = useAmsStore((s) => s.publishResults);
  const correctPublishedResult = useAmsStore((s) => s.correctPublishedResult);
  const voidPublishedResult = useAmsStore((s) => s.voidPublishedResult);
  const removeAndRestrictResult = useAmsStore((s) => s.removeAndRestrictResult);
  const decideLateEntryRequest = useAmsStore((s) => s.decideLateEntryRequest);
  const decidePostWindowCorrection = useAmsStore((s) => s.decidePostWindowCorrection);
  const requestPostWindowCorrection = useAmsStore((s) => s.requestPostWindowCorrection);
  const applyBenchmarkRecheck = useAmsStore((s) => s.applyBenchmarkRecheck);

  const tab = libraryResultsContext.tab;
  const isAdmin = canManageLibrarySettings(activeRole);
  const canPublish = canPublishRound(activeRole);
  const canRecord = canRecordTestResult(activeRole);
  const canImport = canImportLibrary(activeRole);
  const canExport = canExportLibraryCsv(activeRole);

  // To publish state
  const [pubSessionFilter, setPubSessionFilter] = useState<string>('ALL');
  const [pubTestFilter, setPubTestFilter] = useState<string>('ALL');
  const [showOnlyFlagged, setShowOnlyFlagged] = useState(false);
  const [selectedPublishIds, setSelectedPublishIds] = useState<string[]>([]);
  const [sportOverrides, setSportOverrides] = useState<Record<string, RosterSport>>({});
  const [benchmarkOverrides, setBenchmarkOverrides] = useState<Record<string, string>>({});
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [athletePreviewResultId, setAthletePreviewResultId] = useState<string | null>(null);

  // Resolve unusual inline modal (for Correct from To publish)
  const [fixUnusualTarget, setFixUnusualTarget] = useState<TestResult | null>(null);
  const [fixTrialsRaw, setFixTrialsRaw] = useState<string[]>([]);

  // All results state
  const [allSearch, setAllSearch] = useState('');
  const [allStateFilter, setAllStateFilter] = useState<'ALL' | 'Published' | 'Corrected' | 'Void'>(
    'ALL'
  );
  const [allOriginFilter, setAllOriginFilter] = useState<'ALL' | 'Session' | 'Imported'>('ALL');
  const [allTestFilter, setAllTestFilter] = useState<string>('ALL');
  const [detailResultId, setDetailResultId] = useState<string | null>(null);
  const [exportCsvConfirmOpen, setExportCsvConfirmOpen] = useState(false);

  // Correction / Post-window / Void / Restrict dialogs
  const [correctTarget, setCorrectTarget] = useState<TestResult | null>(null);
  const [correctTrialsRaw, setCorrectTrialsRaw] = useState<string[]>([]);
  const [correctReason, setCorrectReason] = useState('');
  const [voidTarget, setVoidTarget] = useState<TestResult | null>(null);
  const [restrictTarget, setRestrictTarget] = useState<TestResult | null>(null);

  // Requests approval confirm
  const [requestDecision, setRequestDecision] = useState<{
    kind: 'late' | 'correction';
    id: string;
    approve: boolean;
  } | null>(null);

  // Admin Re-check past results sheet
  const [recheckOpen, setRecheckOpen] = useState(false);
  const [recheckTestId, setRecheckTestId] = useState<string>('test-org-cmj');
  const [recheckBenchmarkId, setRecheckBenchmarkId] = useState<string>('');

  // Submitted results for To publish tab
  const submittedResults = useMemo(() => {
    const list = testResults.filter((r) => {
      if (r.state !== 'Submitted') return false;
      if (pubSessionFilter !== 'ALL' && r.sessionId !== pubSessionFilter) return false;
      if (pubTestFilter !== 'ALL' && r.testId !== pubTestFilter) return false;
      if (showOnlyFlagged && !r.isHeld && !r.unusualFlagged) return false;
      return true;
    });
    // Sort flagged/held first
    return [...list].sort((a, b) => {
      const af = a.isHeld || a.unusualFlagged ? 0 : 1;
      const bf = b.isHeld || b.unusualFlagged ? 0 : 1;
      if (af !== bf) return af - bf;
      return b.recordedAt.localeCompare(a.recordedAt);
    });
  }, [testResults, pubSessionFilter, pubTestFilter, showOnlyFlagged]);

  // Pre-select ready unheld results in To publish
  useEffect(() => {
    const readyIds = submittedResults
      .filter((r) => {
        const t = libraryTests.find((x) => x.id === r.testId);
        return t ? isResultReadyToPublish(r, t) : false;
      })
      .map((r) => r.id);
    setSelectedPublishIds(readyIds);
  }, [submittedResults, libraryTests]);

  // Sessions with tests for To record
  const recordableSessions = useMemo(() => {
    return sessions
      .filter(
        (s) =>
          s.explicitState !== 'Cancelled' &&
          s.outcome !== 'Not Conducted' &&
          canSessionHaveTests(s) &&
          (s.sessionTests?.length ?? 0) > 0
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [sessions]);

  // Active & historical All results rows (excludes Removed/Restricted)
  const allVisibleResults = useMemo(() => {
    const q = allSearch.trim().toLowerCase();
    return testResults
      .filter((r) => {
        if (r.state === 'Draft' || r.state === 'Submitted' || r.state === 'Removed') return false;
        const isCorrected = Boolean(r.correctedFromId || r.supersededById);
        if (allStateFilter === 'Published' && (r.state !== 'Published' || Boolean(r.supersededById))) {
          return false;
        }
        if (allStateFilter === 'Corrected' && !isCorrected) return false;
        if (allStateFilter === 'Void' && r.state !== 'Void') return false;
        if (allOriginFilter !== 'ALL' && r.origin !== allOriginFilter) return false;
        if (allTestFilter !== 'ALL' && r.testId !== allTestFilter) return false;
        if (q) {
          const ath = athletes.find((a) => a.id === r.athleteId);
          const test = libraryTests.find((t) => t.id === r.testId);
          const match =
            (ath?.name ?? '').toLowerCase().includes(q) ||
            (test?.name ?? '').toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => (b.publishedAt ?? b.recordedAt).localeCompare(a.publishedAt ?? a.recordedAt));
  }, [
    testResults,
    allSearch,
    allStateFilter,
    allOriginFilter,
    allTestFilter,
    athletes,
    libraryTests,
  ]);

  const pendingReqCount =
    lateEntryRequests.filter((r) => r.status === 'Pending').length +
    correctionRequests.filter((r) => r.status === 'Pending').length;

  const recheckPreview = useMemo(() => {
    const test = libraryTests.find((t) => t.id === recheckTestId);
    const bm = libraryBenchmarks.find((b) => b.id === recheckBenchmarkId);
    if (!test || !bm) return { total: 0, changed: 0, ids: [] as string[] };
    const candidates = testResults.filter(
      (r) =>
        r.testId === recheckTestId &&
        r.state === 'Published' &&
        !r.supersededById &&
        !r.notTestedReason
    );
    let changed = 0;
    for (const r of candidates) {
      const ath = athletes.find((a) => a.id === r.athleteId);
      if (!ath) continue;
      const evalRes = evaluateResultAgainstBenchmark({
        finalValue: r.finalValue,
        athlete: ath,
        sport: r.sportUsed ?? ath.mainSport,
        benchmark: bm,
        test,
      });
      if (evalRes.level !== r.benchmarkLevel) changed++;
    }
    return {
      total: candidates.length,
      changed,
      ids: candidates.map((c) => c.id),
    };
  }, [recheckTestId, recheckBenchmarkId, libraryTests, libraryBenchmarks, testResults, athletes]);

  if (simulatedViewState === 'loading') {
    return <LibrarySkeleton />;
  }

  if (libraryResultsContext.entryMode === 'entry' && libraryResultsContext.sessionId) {
    return (
      <ResultEntryPage
        sessionId={libraryResultsContext.sessionId}
        initialTestId={libraryResultsContext.testId}
        onBack={() => openLibraryResults({ tab: 'to-record', entryMode: 'list' })}
        onGoToReview={(sid, tid) => {
          setPubSessionFilter(sid);
          setPubTestFilter(tid);
          openLibraryResults({ tab: 'to-publish', entryMode: 'list', sessionId: sid, testId: tid });
        }}
      />
    );
  }

  const athletePreviewTarget = athletePreviewResultId
    ? testResults.find((r) => r.id === athletePreviewResultId)
    : undefined;
  const detailTarget = detailResultId
    ? testResults.find((r) => r.id === detailResultId)
    : undefined;

  const handleConfirmExportCsv = () => {
    const csv = buildAllResultsExportCsv({
      results: testResults,
      athletes,
      tests: libraryTests,
      rounds: testingRounds,
      benchmarks: libraryBenchmarks,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ams_published_results_${demoClock.slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showActionToast('Exported published results CSV');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Results"
        subtitle="Record session tests, review unusual results before publishing, approve requests, and inspect audit history."
        backLabel={libraryReturnTarget?.label ?? 'Library Overview'}
        onBack={() => {
          if (libraryReturnTarget) {
            setNav(libraryReturnTarget.nav);
          } else {
            openLibrarySection('library-overview');
          }
        }}
      />

      {/* Top Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
        {(
          [
            { id: 'to-record', label: `To record (${recordableSessions.length})` },
            {
              id: 'to-publish',
              label: `To publish (${testResults.filter((r) => r.state === 'Submitted').length})`,
            },
            { id: 'requests', label: `Requests (${pendingReqCount})` },
            { id: 'all', label: `All results (${allVisibleResults.length})` },
            ...(canImport ? [{ id: 'import' as const, label: 'Import past results' }] : []),
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => openLibraryResults({ tab: t.id, entryMode: 'list' })}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
              tab === t.id
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* =================================================== */}
      {/* TAB 1: TO RECORD                                    */}
      {/* =================================================== */}
      {tab === 'to-record' && (
        <div className="space-y-3">
          {recordableSessions.length === 0 ? (
            <LibraryEmptyState
              variant="nothing-yet"
              title="No sessions with tests attached"
              description="Attach Ready tests on a session or when scheduling a new session to start recording."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {recordableSessions.map((sess) => {
                const testsCfg = sess.sessionTests ?? [];
                const roster = rosters.find((r) => r.id === sess.rosterId);
                const winOpen = isWithinRecordingWindow(sess, demoClock, lateEntryRequests);
                return (
                  <div
                    key={sess.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {sess.title}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {formatDate(sess.date)} · {sess.startTime}–{sess.endTime} ·{' '}
                          {roster?.name ?? sess.rosterNameSnapshot}
                        </div>
                      </div>
                      <StatusChip
                        label={winOpen ? 'Window open' : 'Window closed'}
                        tone={winOpen ? 'emerald' : 'slate'}
                      />
                    </div>

                    <div className="space-y-1.5">
                      {testsCfg.map((cfg) => {
                        const t = libraryTests.find((x) => x.id === cfg.testId);
                        if (!t) return null;
                        const done = sess.athleteIds.filter((aid) => {
                          const r = testResults.find(
                            (x) =>
                              x.sessionId === sess.id &&
                              x.testId === t.id &&
                              x.athleteId === aid &&
                              x.state !== 'Void' &&
                              x.state !== 'Removed' &&
                              !x.supersededById
                          );
                          return isResultCompleteForSubmission(r, t);
                        }).length;
                        return (
                          <div
                            key={cfg.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {t.name}
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                              {done} of {sess.athleteIds.length} done
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={!canRecord && winOpen}
                        onClick={() =>
                          openLibraryResults({
                            tab: 'to-record',
                            sessionId: sess.id,
                            testId: testsCfg[0]?.testId,
                            entryMode: 'entry',
                          })
                        }
                      >
                        <ClipboardEdit className="h-3.5 w-3.5" />
                        <span>{canRecord ? 'Record results' : 'View entries'}</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 2: TO PUBLISH                                   */}
      {/* =================================================== */}
      {tab === 'to-publish' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={pubSessionFilter}
                onChange={(e) => setPubSessionFilter(e.target.value)}
                aria-label="Filter by session"
                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="ALL">All sessions</option>
                {recordableSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({formatDate(s.date)})
                  </option>
                ))}
              </select>

              <select
                value={pubTestFilter}
                onChange={(e) => setPubTestFilter(e.target.value)}
                aria-label="Filter by test"
                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="ALL">All tests</option>
                {libraryTests
                  .filter((t) => t.state === 'Ready' && !t.isTemplate)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>

              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showOnlyFlagged}
                  onChange={(e) => setShowOnlyFlagged(e.target.checked)}
                />
                <span>Show only flagged</span>
              </label>
            </div>

            {canPublish && (
              <Button
                type="button"
                size="sm"
                disabled={selectedPublishIds.length === 0}
                onClick={() => setPublishConfirmOpen(true)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  Publish {selectedPublishIds.length}{' '}
                  {selectedPublishIds.length === 1 ? 'result' : 'results'}
                </span>
              </Button>
            )}
          </div>

          {submittedResults.length === 0 ? (
            <LibraryEmptyState
              variant="nothing-yet"
              title="No submitted results waiting to publish"
              description="Submit recorded results from a session to review and publish them here."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2.5">Select</th>
                    <th className="px-3 py-2.5">Athlete</th>
                    <th className="px-3 py-2.5">Test</th>
                    <th className="px-3 py-2.5 text-right">Final</th>
                    <th className="px-3 py-2.5">Sport</th>
                    <th className="px-3 py-2.5">Benchmark & Level</th>
                    <th className="px-3 py-2.5">30d Body Mass</th>
                    <th className="px-3 py-2.5">Check / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {submittedResults.map((r) => {
                    const ath = athletes.find((a) => a.id === r.athleteId);
                    const test = libraryTests.find((t) => t.id === r.testId);
                    const sess = sessions.find((s) => s.id === r.sessionId);
                    if (!ath || !test) return null;

                    const readyToPub = isResultReadyToPublish(r, test);
                    const athleteSports = ath.sportDetails?.map((d) => d.sport) ?? [ath.mainSport];
                    const chosenSport =
                      sportOverrides[r.id] ??
                      r.sportUsed ??
                      resolveAthleteSportForResult(ath, sess, rosters);

                    const availableBms = getBenchmarksForTest(test.id, libraryBenchmarks);
                    const defaultBm = getDefaultBenchmarkForTest(test.id, libraryBenchmarks);
                    const chosenBmId = benchmarkOverrides[r.id] ?? defaultBm?.id ?? '';
                    const chosenBm = availableBms.find((b) => b.id === chosenBmId);

                    const evalPreview = r.notTestedReason
                      ? { level: 'Not tested' }
                      : evaluateResultAgainstBenchmark({
                          finalValue: r.finalValue,
                          athlete: ath,
                          sport: chosenSport,
                          benchmark: chosenBm,
                          test,
                        });

                    const bmSnap = computeBodyMassSnapshot({
                      athleteId: ath.id,
                      referenceDate: r.performedDate ?? demoClock.slice(0, 10),
                      testResults,
                      libraryTests,
                    });

                    return (
                      <tr
                        key={r.id}
                        className={cn(r.isHeld && 'bg-amber-50/50 dark:bg-amber-950/20')}
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            disabled={!readyToPub}
                            checked={selectedPublishIds.includes(r.id)}
                            onChange={(e) =>
                              setSelectedPublishIds((prev) =>
                                e.target.checked
                                  ? [...prev, r.id]
                                  : prev.filter((id) => id !== r.id)
                              )
                            }
                          />
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          {ath.name}
                        </td>
                        <td className="px-3 py-2.5">{test.name}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold">
                          {r.notTestedReason
                            ? r.notTestedReason
                            : r.finalValue !== undefined
                            ? `${r.finalValue} ${test.unit}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          {athleteSports.length > 1 ? (
                            <select
                              value={chosenSport}
                              onChange={(e) =>
                                setSportOverrides((prev) => ({
                                  ...prev,
                                  [r.id]: e.target.value as RosterSport,
                                }))
                              }
                              className="rounded border border-slate-200 px-1.5 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                            >
                              {athleteSports.map((sp) => (
                                <option key={sp} value={sp}>
                                  {sp}
                                </option>
                              ))}
                            </select>
                          ) : (
                            chosenSport
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="space-y-1">
                            {availableBms.length > 0 && !r.notTestedReason && (
                              <select
                                value={chosenBmId}
                                onChange={(e) =>
                                  setBenchmarkOverrides((prev) => ({
                                    ...prev,
                                    [r.id]: e.target.value,
                                  }))
                                }
                                className="w-44 rounded border border-slate-200 px-1.5 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                              >
                                {availableBms.map((bm) => (
                                  <option key={bm.id} value={bm.id}>
                                    {bm.name}
                                  </option>
                                ))}
                              </select>
                            )}
                            <div className="text-[11px] text-slate-600 dark:text-slate-400">
                              Level: <strong>{evalPreview.level}</strong>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-[11px]">
                          {bmSnap.note === 'Cannot calculate' ? (
                            <StatusChip label="Cannot calculate" tone="amber" />
                          ) : (
                            bmSnap.note
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {r.isHeld ? (
                              <>
                                <StatusChip label="Held (unusual)" tone="amber" />
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() => {
                                    const out = resolveUnusualResult(r.id, 'Keep value');
                                    if (!out.ok) showErrorToast(out.error ?? 'Failed');
                                    else showActionToast('Unusual value kept & unheld');
                                  }}
                                >
                                  Keep value
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() => {
                                    setFixUnusualTarget(r);
                                    setFixTrialsRaw(
                                      Array.from({ length: test.attempts }, (_, i) => {
                                        const tr = r.trials.find((x) => x.trialIndex === i + 1);
                                        return tr?.value !== undefined ? String(tr.value) : '';
                                      })
                                    );
                                  }}
                                >
                                  Correct
                                </Button>
                              </>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => setAthletePreviewResultId(r.id)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                <span>Athlete preview</span>
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 3: REQUESTS                                     */}
      {/* =================================================== */}
      {tab === 'requests' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Late Entry Requests */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Late entry requests
            </h2>
            {lateEntryRequests.length === 0 ? (
              <p className="text-xs text-slate-500">No late entry requests.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {lateEntryRequests.map((req) => {
                  const sess = sessions.find((s) => s.id === req.sessionId);
                  const test = libraryTests.find((t) => t.id === req.testId);
                  return (
                    <div
                      key={req.id}
                      className="rounded-lg border border-slate-200 p-3 space-y-2 dark:border-slate-800"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {sess?.title ?? req.sessionId} · {test?.name ?? req.testId}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Requested by {req.requestedByName} on{' '}
                            {formatDate(req.requestedAt.slice(0, 10))}
                          </div>
                        </div>
                        <StatusChip
                          label={req.status}
                          tone={
                            req.status === 'Approved'
                              ? 'emerald'
                              : req.status === 'Rejected'
                              ? 'rose'
                              : 'amber'
                          }
                        />
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{req.reason}</p>
                      {req.status === 'Pending' && isAdmin && (
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              setRequestDecision({ kind: 'late', id: req.id, approve: true })
                            }
                          >
                            Approve
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setRequestDecision({ kind: 'late', id: req.id, approve: false })
                            }
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Post-window Correction Requests */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Post-window correction requests
            </h2>
            {correctionRequests.length === 0 ? (
              <p className="text-xs text-slate-500">No post-window correction requests.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {correctionRequests.map((req) => {
                  const resObj = testResults.find((r) => r.id === req.resultId);
                  const ath = resObj ? athletes.find((a) => a.id === resObj.athleteId) : undefined;
                  const test = resObj ? libraryTests.find((t) => t.id === resObj.testId) : undefined;
                  return (
                    <div
                      key={req.id}
                      className="rounded-lg border border-slate-200 p-3 space-y-2 dark:border-slate-800"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {ath?.name ?? 'Athlete'} · {test?.name ?? 'Test'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {resObj?.finalValue ?? '—'} → {req.proposedFinalValue ?? '—'}{' '}
                            {test?.unit ?? ''} · By {req.requestedByName}
                          </div>
                        </div>
                        <StatusChip
                          label={req.status}
                          tone={
                            req.status === 'Approved'
                              ? 'emerald'
                              : req.status === 'Rejected'
                              ? 'rose'
                              : 'amber'
                          }
                        />
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{req.reason}</p>
                      {req.status === 'Pending' && isAdmin && (
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              setRequestDecision({
                                kind: 'correction',
                                id: req.id,
                                approve: true,
                              })
                            }
                          >
                            Approve & apply
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setRequestDecision({
                                kind: 'correction',
                                id: req.id,
                                approve: false,
                              })
                            }
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 4: ALL RESULTS                                  */}
      {/* =================================================== */}
      {tab === 'all' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex-1 min-w-[260px]">
              <FilterBar
                search={allSearch}
                onSearchChange={setAllSearch}
                searchPlaceholder="Search athlete or test…"
                quickFilters={
                  <>
                    <select
                      value={allStateFilter}
                      onChange={(e) =>
                        setAllStateFilter(
                          e.target.value as 'ALL' | 'Published' | 'Corrected' | 'Void'
                        )
                      }
                      aria-label="Filter by result state"
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="ALL">All states</option>
                      <option value="Published">Published (current)</option>
                      <option value="Corrected">Corrected / Superseded</option>
                      <option value="Void">Void</option>
                    </select>
                    <select
                      value={allOriginFilter}
                      onChange={(e) =>
                        setAllOriginFilter(e.target.value as 'ALL' | 'Session' | 'Imported')
                      }
                      aria-label="Filter by origin"
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="ALL">All origins</option>
                      <option value="Session">Session</option>
                      <option value="Imported">Imported</option>
                    </select>
                    <select
                      value={allTestFilter}
                      onChange={(e) => setAllTestFilter(e.target.value)}
                      aria-label="Filter by test"
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="ALL">All tests</option>
                      {libraryTests
                        .filter((t) => !t.isTemplate)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                    </select>
                  </>
                }
                activeChips={[
                  ...(allStateFilter !== 'ALL'
                    ? [
                        {
                          key: 'state',
                          label: `State: ${allStateFilter}`,
                          onRemove: () => setAllStateFilter('ALL'),
                        },
                      ]
                    : []),
                  ...(allOriginFilter !== 'ALL'
                    ? [
                        {
                          key: 'origin',
                          label: `Origin: ${allOriginFilter}`,
                          onRemove: () => setAllOriginFilter('ALL'),
                        },
                      ]
                    : []),
                ]}
                onClearAll={() => {
                  setAllSearch('');
                  setAllStateFilter('ALL');
                  setAllOriginFilter('ALL');
                  setAllTestFilter('ALL');
                }}
                shownCount={allVisibleResults.length}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const defBm = getDefaultBenchmarkForTest(recheckTestId, libraryBenchmarks);
                    setRecheckBenchmarkId(defBm?.id ?? '');
                    setRecheckOpen(true);
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Re-check past results</span>
                </Button>
              )}
              {canExport && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setExportCsvConfirmOpen(true)}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </Button>
              )}
            </div>
          </div>

          <DataTable
            rows={allVisibleResults}
            rowKey={(r) => r.id}
            onRowClick={(r) => setDetailResultId(r.id)}
            columns={[
              {
                key: 'athlete',
                header: 'Athlete',
                sortValue: (r) => athletes.find((a) => a.id === r.athleteId)?.name ?? r.athleteId,
                render: (r) => {
                  const ath = athletes.find((a) => a.id === r.athleteId);
                  return (
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {ath?.name ?? r.athleteId}
                    </div>
                  );
                },
              },
              {
                key: 'test',
                header: 'Test',
                sortValue: (r) => libraryTests.find((t) => t.id === r.testId)?.name ?? r.testId,
                render: (r) => {
                  const t = libraryTests.find((x) => x.id === r.testId);
                  return (
                    <div>
                      <div>{t?.name ?? r.testId}</div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {formatDate(r.performedDate ?? r.recordedAt.slice(0, 10))}
                      </div>
                    </div>
                  );
                },
              },
              {
                key: 'final',
                header: 'Final',
                align: 'right',
                numeric: true,
                sortValue: (r) => r.finalValue ?? -9999,
                render: (r) => {
                  const t = libraryTests.find((x) => x.id === r.testId);
                  return (
                    <span className="font-mono tabular-nums font-semibold">
                      {r.notTestedReason
                        ? r.notTestedReason
                        : r.finalValue !== undefined
                        ? `${r.finalValue} ${t?.unit ?? ''}`
                        : '—'}
                    </span>
                  );
                },
              },
              {
                key: 'level',
                header: 'Benchmark level',
                render: (r) => (
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    {r.benchmarkLevel ?? '—'}
                  </span>
                ),
              },
              {
                key: 'origin',
                header: 'Origin',
                render: (r) => (
                  <StatusChip
                    label={r.origin === 'Imported' ? 'Imported' : 'Session'}
                    tone={r.origin === 'Imported' ? 'indigo' : 'neutral'}
                  />
                ),
              },
              {
                key: 'state',
                header: 'State',
                render: (r) => (
                  <StatusChip
                    label={
                      r.state === 'Void'
                        ? 'Void'
                        : r.supersededById
                        ? 'Original (Corrected)'
                        : r.correctedFromId
                        ? 'Published (Corrected)'
                        : r.state
                    }
                    tone={
                      r.state === 'Void'
                        ? 'rose'
                        : r.supersededById
                        ? 'slate'
                        : r.correctedFromId
                        ? 'indigo'
                        : 'emerald'
                    }
                  />
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                align: 'right',
                render: (r) => {
                  const activePub = r.state === 'Published' && !r.supersededById;
                  return (
                    <div
                      className="flex items-center justify-end gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => setAthletePreviewResultId(r.id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      {activePub && canPublish && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => {
                              const t = libraryTests.find((x) => x.id === r.testId);
                              setCorrectTarget(r);
                              setCorrectReason('');
                              setCorrectTrialsRaw(
                                Array.from({ length: t?.attempts ?? 1 }, (_, i) => {
                                  const tr = r.trials.find((x) => x.trialIndex === i + 1);
                                  return tr?.value !== undefined ? String(tr.value) : '';
                                })
                              );
                            }}
                          >
                            Correct
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px] text-rose-700"
                            onClick={() => setVoidTarget(r)}
                          >
                            Void
                          </Button>
                        </>
                      )}
                      {isAdmin && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px] text-rose-700"
                          onClick={() => setRestrictTarget(r)}
                          title="Remove and restrict"
                        >
                          <Lock className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  );
                },
              },
            ]}
            renderPhoneCard={(r) => {
              const ath = athletes.find((a) => a.id === r.athleteId);
              const t = libraryTests.find((x) => x.id === r.testId);
              return {
                title: ath?.name ?? r.athleteId,
                subtitle: `${t?.name ?? r.testId} · ${formatDate(
                  r.performedDate ?? r.recordedAt.slice(0, 10)
                )}`,
                badge: (
                  <StatusChip
                    label={r.origin === 'Imported' ? 'Imported' : r.state}
                    tone={r.state === 'Void' ? 'rose' : 'emerald'}
                  />
                ),
                facts: [
                  {
                    label: 'Final',
                    value: r.notTestedReason
                      ? r.notTestedReason
                      : r.finalValue !== undefined
                      ? `${r.finalValue} ${t?.unit ?? ''}`
                      : '—',
                  },
                  { label: 'Level', value: r.benchmarkLevel ?? '—' },
                ],
              };
            }}
          />
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 5: IMPORT PAST RESULTS (ADMIN ONLY)             */}
      {/* =================================================== */}
      {tab === 'import' && <PastResultsImportWizard />}

      {/* =================================================== */}
      {/* ATHLETE PREVIEW SHEET (STRICTLY PRIVACY-MASKED)     */}
      {/* No body-measure benchmarks, hidden benchmarks,      */}
      {/* staff names, trial-by-trial numbers, or reasons!    */}
      {/* =================================================== */}
      <DetailSheet
        open={Boolean(athletePreviewTarget)}
        onClose={() => setAthletePreviewResultId(null)}
        title="Athlete preview"
        subtitle="Only the athlete's final value and visible benchmark level are shown."
      >
        {athletePreviewTarget && (() => {
          const ath = athletes.find((a) => a.id === athletePreviewTarget.athleteId);
          const test = libraryTests.find((t) => t.id === athletePreviewTarget.testId);
          const bm = athletePreviewTarget.benchmarkIdUsed
            ? libraryBenchmarks.find((b) => b.id === athletePreviewTarget.benchmarkIdUsed)
            : test
            ? getDefaultBenchmarkForTest(test.id, libraryBenchmarks)
            : undefined;
          const hideBenchmark =
            test?.type === 'Body measure' || Boolean(bm?.hiddenFromAthletes);
          const visibleLevel = hideBenchmark
            ? undefined
            : athletePreviewTarget.benchmarkLevel ??
              (ath && test
                ? evaluateResultAgainstBenchmark({
                    finalValue: athletePreviewTarget.finalValue,
                    athlete: ath,
                    sport:
                      sportOverrides[athletePreviewTarget.id] ??
                      athletePreviewTarget.sportUsed ??
                      ath.mainSport,
                    benchmark: bm,
                    test,
                  }).level
                : undefined);

          return (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-slate-200 p-4 space-y-2 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">
                  {ath?.name ?? 'Athlete'} ·{' '}
                  {formatDate(
                    athletePreviewTarget.performedDate ??
                      athletePreviewTarget.recordedAt.slice(0, 10)
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {test?.name}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {athletePreviewTarget.notTestedReason
                    ? athletePreviewTarget.notTestedReason
                    : athletePreviewTarget.finalValue !== undefined
                    ? `${athletePreviewTarget.finalValue} ${test?.unit ?? ''}`
                    : '—'}
                </div>
                {visibleLevel && (
                  <div className="pt-1">
                    <StatusChip label={visibleLevel} tone="emerald" />
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Hidden from athlete view: trial-by-trial scores, staff names, correction/void
                reasons, and body-measure benchmarks.
              </p>
            </div>
          );
        })()}
      </DetailSheet>

      {/* Result Audit & Details Sheet */}
      <DetailSheet
        open={Boolean(detailTarget)}
        onClose={() => setDetailResultId(null)}
        title="Result details & audit"
        subtitle={
          detailTarget
            ? `${athletes.find((a) => a.id === detailTarget.athleteId)?.name ?? ''} · ${
                libraryTests.find((t) => t.id === detailTarget.testId)?.name ?? ''
              }`
            : undefined
        }
      >
        {detailTarget && (() => {
          const test = libraryTests.find((t) => t.id === detailTarget.testId);
          const originalVersion = detailTarget.correctedFromId
            ? testResults.find((r) => r.id === detailTarget.correctedFromId)
            : undefined;
          const newerVersion = detailTarget.supersededById
            ? testResults.find((r) => r.id === detailTarget.supersededById)
            : undefined;
          return (
            <div className="space-y-4 text-xs">
              <div className="rounded-lg border border-slate-200 p-3 space-y-1.5 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-medium">State</span>
                  <StatusChip
                    label={
                      detailTarget.supersededById
                        ? 'Original (Corrected)'
                        : detailTarget.state
                    }
                    tone={detailTarget.state === 'Void' ? 'rose' : 'emerald'}
                  />
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Final value</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {detailTarget.finalValue ?? detailTarget.notTestedReason ?? '—'}{' '}
                    {test?.unit ?? ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Trials</span>
                  <span className="font-mono tabular-nums">
                    {detailTarget.trials
                      .map((tr) =>
                        tr.leftValue !== undefined || tr.rightValue !== undefined
                          ? `T${tr.trialIndex}: ${tr.leftValue ?? '—'}/${tr.rightValue ?? '—'}`
                          : `T${tr.trialIndex}: ${tr.value ?? '—'}`
                      )
                      .join(', ') || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">30d Body Mass</span>
                  <span>{detailTarget.bodyMassSnapshotNote ?? '—'}</span>
                </div>
                {detailTarget.correctionReason && (
                  <div>
                    <span className="text-slate-500">Correction reason: </span>
                    <span>{detailTarget.correctionReason}</span>
                  </div>
                )}
                {detailTarget.voidReason && (
                  <div className="text-rose-700">
                    Void reason: {detailTarget.voidReason}
                  </div>
                )}
              </div>

              {originalVersion && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 dark:border-indigo-800 dark:bg-indigo-950/30">
                  <div className="font-semibold mb-1">Original (immutable record kept)</div>
                  <div className="font-mono tabular-nums">
                    Original final: {originalVersion.finalValue} {test?.unit ?? ''}
                  </div>
                </div>
              )}

              {newerVersion && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-800 dark:bg-amber-950/30">
                  <div className="font-semibold mb-1">Superseded by newer correction</div>
                  <div className="font-mono tabular-nums">
                    New final: {newerVersion.finalValue} {test?.unit ?? ''} · Reason:{' '}
                    {newerVersion.correctionReason}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold">
                  <History className="h-3.5 w-3.5" />
                  <span>Audit trail</span>
                </div>
                {detailTarget.audit.length === 0 ? (
                  <p className="text-slate-500">No audit events yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detailTarget.audit.map((a) => (
                      <div
                        key={a.id}
                        className="rounded border border-slate-100 p-2 dark:border-slate-800"
                      >
                        <div className="font-medium">
                          {a.field}: {a.oldValue} → {a.newValue}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {a.actorName} ({a.actorRole}) · {a.timestamp}
                          {a.reason ? ` · ${a.reason}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </DetailSheet>

      {/* Publish Confirm Dialog */}
      <ConfirmDialog
        open={publishConfirmOpen}
        onOpenChange={setPublishConfirmOpen}
        title={`Publish ${selectedPublishIds.length} results?`}
        description="Once published, results cannot be edited directly — future edits must use Correct or Void. Each affected athlete receives one neutral notification."
        confirmLabel={`Publish ${selectedPublishIds.length} results`}
        onConfirm={() => {
          const res = publishResults({
            resultIds: selectedPublishIds,
            benchmarkOverrides,
            sportOverrides,
          });
          if (!res.ok) showErrorToast(res.error ?? 'Could not publish.');
          else showActionToast(`Published ${res.publishedCount} results`);
        }}
      />

      {/* Fix Held Unusual Value Dialog */}
      <Dialog
        open={Boolean(fixUnusualTarget)}
        onOpenChange={(o) => {
          if (!o) setFixUnusualTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Correct unusual value</DialogTitle>
            <DialogDescription>
              This result is unusual for this athlete. Please check it.
            </DialogDescription>
          </DialogHeader>
          {fixUnusualTarget && (
            <div className="space-y-3 text-xs">
              {fixTrialsRaw.map((val, idx) => (
                <div key={idx} className="space-y-1">
                  <label className="font-medium">Trial {idx + 1}</label>
                  <input
                    type="number"
                    step="any"
                    value={val}
                    onChange={(e) =>
                      setFixTrialsRaw((prev) =>
                        prev.map((x, i) => (i === idx ? e.target.value : x))
                      )
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              ))}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFixUnusualTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const trials: ResultTrial[] = fixTrialsRaw
                      .map((v, idx) => ({
                        trialIndex: idx + 1,
                        value: v.trim() === '' ? undefined : Number(v),
                      }))
                      .filter((x) => x.value !== undefined);
                    const res = resolveUnusualResult(fixUnusualTarget.id, 'Corrected', trials);
                    if (!res.ok) {
                      showErrorToast(res.error ?? 'Invalid values.');
                      return;
                    }
                    setFixUnusualTarget(null);
                    showActionToast('Result updated');
                  }}
                >
                  Save correction
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Correct Published Result / Request Post-Window Correction Dialog */}
      <Dialog
        open={Boolean(correctTarget)}
        onOpenChange={(o) => {
          if (!o) setCorrectTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          {correctTarget && (() => {
            const withinWindow = isResultWithinEditWindow(
              correctTarget,
              sessions,
              demoClock,
              lateEntryRequests
            );
            const test = libraryTests.find((t) => t.id === correctTarget.testId);
            return (
              <>
                <DialogHeader>
                  <DialogTitle>
                    {withinWindow
                      ? 'Correct published result'
                      : 'Request post-window correction'}
                  </DialogTitle>
                  <DialogDescription>
                    {withinWindow
                      ? 'The original published result stays immutable in audit history while creating the corrected published version.'
                      : 'The 7-day window has closed. Submit this proposed correction for Admin approval.'}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 text-xs">
                  {correctTrialsRaw.map((val, idx) => (
                    <div key={idx} className="space-y-1">
                      <label className="font-medium">
                        Trial {idx + 1} ({test?.unit ?? ''})
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={val}
                        onChange={(e) =>
                          setCorrectTrialsRaw((prev) =>
                            prev.map((x, i) => (i === idx ? e.target.value : x))
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                  ))}
                  <div className="space-y-1">
                    <label className="font-medium">Reason *</label>
                    <textarea
                      rows={2}
                      value={correctReason}
                      onChange={(e) => setCorrectReason(e.target.value)}
                      placeholder="At least 5 characters"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCorrectTarget(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        const trials: ResultTrial[] = correctTrialsRaw
                          .map((v, idx) => ({
                            trialIndex: idx + 1,
                            value: v.trim() === '' ? undefined : Number(v),
                          }))
                          .filter((x) => x.value !== undefined);
                        if (withinWindow) {
                          const res = correctPublishedResult(
                            correctTarget.id,
                            { trials },
                            correctReason
                          );
                          if (!res.ok) {
                            showErrorToast(res.error ?? 'Could not correct result.');
                            return;
                          }
                          setCorrectTarget(null);
                          showActionToast('Corrected result published (original kept)');
                        } else {
                          const nums = trials
                            .map((t) => t.value)
                            .filter((v): v is number => v !== undefined);
                          const proposedFinal = nums.length > 0 ? nums[0] : undefined;
                          const res = requestPostWindowCorrection(
                            correctTarget.id,
                            trials,
                            proposedFinal,
                            correctReason
                          );
                          if (!res.ok) {
                            showErrorToast(res.error ?? 'Could not request correction.');
                            return;
                          }
                          setCorrectTarget(null);
                          showActionToast('Post-window correction sent to Admin');
                        }
                      }}
                    >
                      {withinWindow ? 'Publish correction' : 'Send request'}
                    </Button>
                  </div>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Void confirm */}
      <ConfirmDialog
        open={Boolean(voidTarget)}
        onOpenChange={(o) => {
          if (!o) setVoidTarget(null);
        }}
        title="Void published result?"
        description="Voided results remain in audit logs but are excluded from active summaries and exports."
        confirmLabel="Void result"
        destructive
        reasonRequired
        reasonLabel="Void reason"
        onConfirm={(reason) => {
          if (!voidTarget) return;
          const res = voidPublishedResult(voidTarget.id, reason);
          if (!res.ok) showErrorToast(res.error ?? 'Could not void result.');
          else showActionToast('Result voided');
        }}
      />

      {/* Remove and restrict confirm (Admin) */}
      <ConfirmDialog
        open={Boolean(restrictTarget)}
        onOpenChange={(o) => {
          if (!o) setRestrictTarget(null);
        }}
        title="Remove and restrict result?"
        description="Restricted records are hidden from all views except Admin Library Settings → Restricted records."
        confirmLabel="Remove and restrict"
        destructive
        reasonRequired
        reasonLabel="Restriction reason"
        onConfirm={(reason) => {
          if (!restrictTarget) return;
          const res = removeAndRestrictResult(restrictTarget.id, reason);
          if (!res.ok) showErrorToast(res.error ?? 'Failed.');
          else showActionToast('Result removed and restricted');
        }}
      />

      {/* Request decision confirm (Admin) */}
      <ConfirmDialog
        open={Boolean(requestDecision)}
        onOpenChange={(o) => {
          if (!o) setRequestDecision(null);
        }}
        title={
          requestDecision?.approve
            ? requestDecision.kind === 'late'
              ? 'Approve late entry request?'
              : 'Approve post-window correction?'
            : 'Reject request?'
        }
        description="The requester receives a status update."
        confirmLabel={requestDecision?.approve ? 'Approve' : 'Reject'}
        destructive={!requestDecision?.approve}
        reasonRequired
        reasonLabel="Decision reason"
        onConfirm={(reason) => {
          if (!requestDecision) return;
          const res =
            requestDecision.kind === 'late'
              ? decideLateEntryRequest(requestDecision.id, requestDecision.approve, reason)
              : decidePostWindowCorrection(requestDecision.id, requestDecision.approve, reason);
          if (!res.ok) showErrorToast(res.error ?? 'Failed.');
          else showActionToast(requestDecision.approve ? 'Request approved' : 'Request rejected');
        }}
      />

      {/* Export CSV Confirm Warning */}
      <ConfirmDialog
        open={exportCsvConfirmOpen}
        onOpenChange={setExportCsvConfirmOpen}
        title="Export published results CSV?"
        description="This file leaves AMS control and can't be recalled."
        confirmLabel="Export CSV"
        extraContent={
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            <FileWarning className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Includes published current results only with athlete age (no dates of birth, no
              staff names, and no trial-by-trial numbers).
            </span>
          </div>
        }
        onConfirm={handleConfirmExportCsv}
      />

      {/* Admin Re-check Past Results Sheet */}
      <DetailSheet
        open={recheckOpen}
        onClose={() => setRecheckOpen(false)}
        title="Re-check past results"
        subtitle="Re-evaluate published results for a test using a selected Approved benchmark."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRecheckOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={recheckPreview.ids.length === 0 || !recheckBenchmarkId}
              onClick={() => {
                const res = applyBenchmarkRecheck(
                  recheckTestId,
                  recheckBenchmarkId,
                  recheckPreview.ids
                );
                if (!res.ok) showErrorToast(res.error ?? 'Failed.');
                else {
                  setRecheckOpen(false);
                  showActionToast(`Re-checked ${res.updatedCount} published result(s)`);
                }
              }}
            >
              Apply to {recheckPreview.total} result(s)
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="space-y-1">
            <label className="font-medium">Test</label>
            <select
              value={recheckTestId}
              onChange={(e) => {
                const tid = e.target.value;
                setRecheckTestId(tid);
                const bm = getDefaultBenchmarkForTest(tid, libraryBenchmarks);
                setRecheckBenchmarkId(bm?.id ?? '');
              }}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {libraryTests
                .filter((t) => t.state === 'Ready' && !t.isTemplate)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-medium">Approved benchmark</label>
            <select
              value={recheckBenchmarkId}
              onChange={(e) => setRecheckBenchmarkId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {getBenchmarksForTest(recheckTestId, libraryBenchmarks).map((bm) => (
                <option key={bm.id} value={bm.id}>
                  {bm.name}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex justify-between">
              <span>Published records matching test</span>
              <strong className="font-mono tabular-nums">{recheckPreview.total}</strong>
            </div>
            <div className="flex justify-between">
              <span>Records whose benchmark level will change</span>
              <strong className="font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
                {recheckPreview.changed}
              </strong>
            </div>
          </div>

          {!isAdmin && (
            <div className="flex items-center gap-2 text-rose-600">
              <ShieldAlert className="h-4 w-4" />
              <span>Admin access required.</span>
            </div>
          )}
        </div>
      </DetailSheet>
    </div>
  );
}
