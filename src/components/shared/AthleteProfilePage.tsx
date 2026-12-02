import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Info,
  Lock,
  ShieldAlert,
  Stethoscope,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  canClearOtherUnfit,
  getCaseDisplayStage,
  getReportPermissions,
  hasCaseOwner,
  isCaseOpen,
  isCaseReviewOverdue,
  isInCaseCareTeam,
} from '../../lib/caseRules';
import {
  ANTHROPOMETRY_GROUPS,
  canTestCountInBatteryRanking,
  canViewFullDob,
  canViewLibrary,
  computeQualityRadarData,
  evaluateResultAgainstBenchmark,
  formatPlainChangeText,
  formatResultValue,
  formatShortMonDate,
  getAnthropometryGroup,
  getAthletePublishedResults,
  getDefaultBenchmarkForTest,
  getResultDate,
  isResultComparableTo,
} from '../../lib/libraryRules';
import {
  computeAthleteLoadMetrics,
  computeAthleteMonitoring,
  computeAttendanceMetrics,
  hooperIndex,
} from '../../lib/monitoring';
import {
  canViewProgramme,
  canViewSessionDetails,
  getAuthorizedPrivateSessions,
  getPublicSessions,
  getSessionSupervisorIds,
} from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { addDays, cn, formatDateCompact, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { AttendanceStatus } from '../../types/ams';
import { ChartCard, LibraryEmptyState, StatusChip } from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { EmptyState } from '../ui/state-wrappers';
import {
  AthleteStatusLine,
  AttendanceChip,
  ReadinessChip,
} from '../ui/status-badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { canCoachSeeAthleteForRequest } from '../../lib/nutritionRules';
import { AthleteNutritionTab } from '../nutrition/AthleteNutritionTab';
import { CoachNutritionView } from '../nutrition/CoachNutritionView';
import { CoachNutritionRequestControl } from '../nutrition/NutritionRequestModal';
import { MarkAvailabilityModal } from './MarkAvailabilityModal';
import { WeeklyLoadVsPlanCard } from './WeeklyLoadVsPlanCard';

export function AthleteProfilePage() {
  const {
    selectedAthleteId,
    athletes,
    rosters,
    programmes,
    sessions,
    users,
    hooperEntries,
    cases,
    performanceResults,
    libraryTests,
    libraryBenchmarks,
    librarySettings,
    testResults,
    athleteTestBaselines,
    nutritionAdminSettings,
    athleteProfileInitialTab,
    demoClock,
    activeRole,
    activeUserId,
    setNav,
    openLibrarySection,
    openLibraryRankings,
    openCase,
    openSession,
    openProgramme,
    clearOtherUnfit,
    requestMedicalReview,
    assignClinicianToCase,
    setAthleteTestBaseline,
    clearAthleteTestBaseline,
  } = useAmsStore();

  const [markOpen, setMarkOpen] = useState(false);
  const [clearOtherOpen, setClearOtherOpen] = useState(false);
  const [clearOtherReason, setClearOtherReason] = useState('');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewReason, setReviewReason] = useState('');
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignRole, setAssignRole] = useState<'Medic' | 'Physiotherapist'>('Medic');
  const [assignClinicianId, setAssignClinicianId] = useState('');
  const [assignReason, setAssignReason] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [perfSubTab, setPerfSubTab] = useState<'overview' | 'detail' | 'anthropometry' | 'history'>('overview');
  const [selectedDetailTestId, setSelectedDetailTestId] = useState<string>('');
  const [openAnthroGroups, setOpenAnthroGroups] = useState<Record<string, boolean>>({
    'Body size': true,
    Skinfolds: true,
    Girths: true,
    Breadths: true,
  });

  const athlete = athletes.find((a) => a.id === selectedAthleteId);

  const canSeeNutritionTab =
    activeRole === 'Nutritionist' ||
    activeRole === 'Admin' ||
    (activeRole === 'Coach' &&
      nutritionAdminSettings.coachView !== 'Off' &&
      Boolean(athlete) &&
      canCoachSeeAthleteForRequest(athlete!, activeUserId, rosters));

  useEffect(() => {
    const initial =
      athleteProfileInitialTab === 'nutrition' && !canSeeNutritionTab
        ? 'overview'
        : athleteProfileInitialTab || 'overview';
    setActiveTab(initial);
    setPerfSubTab('overview');
    setSelectedDetailTestId('');
  }, [selectedAthleteId, athleteProfileInitialTab, canSeeNutritionTab]);

  if (!athlete) {
    return (
      <EmptyState
        title="No athlete selected"
        description="Open Athletes or search via Cmd+K to view an athlete profile."
        ctaLabel="Back to Calendar"
        onCta={() => setNav('calendar')}
      />
    );
  }

  const { date: today } = parseClock(demoClock);
  const activeUser = users.find((u) => u.id === activeUserId);
  const athRosters = rosters.filter(
    (r) => r.id === athlete.rosterId || r.athleteIds.includes(athlete.id)
  );
  const rosterLabel = athRosters.map((r) => r.name).join(', ') || 'Unassigned';
  const isClinical = activeRole === 'Medic' || activeRole === 'Physiotherapist';
  const isStaff = activeRole !== 'Athlete';
  const reportPerm = getReportPermissions(athlete.id, activeUserId, activeRole, rosters, sessions);
  const canClearOther = canClearOtherUnfit(
    athlete,
    activeUserId,
    activeRole,
    rosters,
    sessions
  );

  const todayHooper = hooperEntries.find(
    (h) => h.athleteId === athlete.id && h.date === today
  );
  const showReportedPainChip = isStaff && Boolean(todayHooper?.painOrIllnessFlag);

  const publicSessions = getPublicSessions(sessions);
  const attRecords = publicSessions
    .filter(
      (s) =>
        s.date <= today &&
        s.athleteIds.includes(athlete.id) &&
        !s.attendance[athlete.id]?.addedInError &&
        s.explicitState !== 'Cancelled' &&
        s.outcome !== 'Not Conducted'
    )
    .sort((a, b) => `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`));

  const attMetrics = computeAttendanceMetrics(
    attRecords.map((s) => s.attendance[athlete.id]?.status ?? 'Not Marked') as AttendanceStatus[]
  );

  const authorizedPrivateRecords = getAuthorizedPrivateSessions(sessions, activeUser, activeRole)
    .filter(
      (s) =>
        s.athleteIds.includes(athlete.id) &&
        !s.attendance[athlete.id]?.addedInError &&
        s.explicitState !== 'Cancelled'
    )
    .sort((a, b) => `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`));

  const mon = computeAthleteMonitoring(athlete, hooperEntries, publicSessions, demoClock);
  const loadMetrics = computeAthleteLoadMetrics(athlete.id, publicSessions, demoClock);

  const upcomingSessions = sessions
    .filter(
      (s) =>
        s.date >= today &&
        s.explicitState !== 'Cancelled' &&
        s.athleteIds.includes(athlete.id) &&
        !s.attendance[athlete.id]?.addedInError &&
        canViewSessionDetails(s, activeUser, activeRole)
    )
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
    .slice(0, 6);

  const athleteProgrammes = programmes.filter(
    (p) =>
      p.status !== 'Cancelled' &&
      canViewProgramme(p, rosters, activeUser, activeRole) &&
      (p.individualAthleteIds.includes(athlete.id) ||
        p.rosterIds.some((rId) => athRosters.some((ar) => ar.id === rId)))
  );

  const readinessChartData = Array.from({ length: 14 }, (_, idx) => {
    const d = addDays(today, idx - 13);
    const e = hooperEntries.find((h) => h.athleteId === athlete.id && h.date === d);
    return {
      date: d.slice(5),
      Hooper: e ? hooperIndex(e) : null,
      Sleep: e ? e.sleep : null,
      Stress: e ? e.stress : null,
      Fatigue: e ? e.fatigue : null,
      Soreness: e ? e.soreness : null,
    };
  });

  const athleteCases = cases.filter((c) => c.athleteId === athlete.id);
  const activeCase = athleteCases.find((c) => isCaseOpen(c));
  const activeStage = activeCase?.returnPlan
    ? activeCase.returnPlan.stages.find(
        (st) => st.stageNumber === activeCase.returnPlan!.currentStageNumber
      )
    : undefined;

  // Non-clinical availability & return stage history (no diagnosis or clinical notes)
  const availabilityHistory = athleteCases
    .flatMap((c) =>
      c.audit
        .filter((aud) => aud.field === 'Availability' || aud.field === 'Return Plan Stage')
        .map((aud) => ({
          id: aud.id,
          timestamp: aud.timestamp,
          field: aud.field,
          oldValue: aud.oldValue,
          newValue: aud.newValue,
        }))
    )
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  // Legacy Performance: Psychology tests visible ONLY to Psychologist
  const visiblePerfResults = performanceResults
    .filter((r) => {
      if (r.athleteId !== athlete.id) return false;
      if (r.isPsychologyTest || r.category === 'Psychology') {
        return activeRole === 'Psychologist';
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  // Stage 3 Published Library Test Results (Psychology domain visible ONLY to Psychologist)
  const visiblePublishedResults = useMemo(() => {
    const raw = getAthletePublishedResults(athlete.id, testResults);
    return raw.filter((r) => {
      const test = libraryTests.find((t) => t.id === r.testId);
      if (!test) return false;
      if (test.domain === 'Psychology & Cognition' && activeRole !== 'Psychologist') {
        return false;
      }
      return true;
    });
  }, [athlete.id, testResults, libraryTests, activeRole]);

  const hideHiddenBenchmarks = !isStaff;

  const qualityRadar = useMemo(
    () =>
      computeQualityRadarData({
        athlete,
        results: visiblePublishedResults,
        tests: libraryTests,
        benchmarks: libraryBenchmarks,
        hideHiddenBenchmarks,
      }),
    [athlete, visiblePublishedResults, libraryTests, libraryBenchmarks, hideHiddenBenchmarks]
  );

  const testedPerformanceTests = useMemo(() => {
    const byTest = new Map<string, typeof visiblePublishedResults>();
    visiblePublishedResults.forEach((r) => {
      const test = libraryTests.find((t) => t.id === r.testId);
      if (!test) return;
      const list = byTest.get(test.id) ?? [];
      list.push(r);
      byTest.set(test.id, list);
    });
    return Array.from(byTest.entries()).map(([testId, list]) => {
      const test = libraryTests.find((t) => t.id === testId)!;
      const sorted = [...list].sort((a, b) => getResultDate(a).localeCompare(getResultDate(b)));
      const latest = sorted[sorted.length - 1];
      const baselineKey = `${athlete.id}::${test.id}`;
      const chosenBaselineId = athleteTestBaselines[baselineKey];
      const baselineRes = chosenBaselineId
        ? sorted.find((r) => r.id === chosenBaselineId)
        : undefined;
      const previousRes = sorted.length >= 2 ? sorted[sorted.length - 2] : undefined;
      const comparisonRes =
        baselineRes && baselineRes.id !== latest.id ? baselineRes : previousRes;

      const changeInfo = formatPlainChangeText({
        current: latest,
        comparison: comparisonRes,
        test,
        settings: librarySettings,
      });

      const bmUsed = latest.benchmarkIdUsed
        ? libraryBenchmarks.find((b) => b.id === latest.benchmarkIdUsed)
        : getDefaultBenchmarkForTest(test.id, libraryBenchmarks);
      const bmHidden = Boolean(bmUsed?.hiddenFromAthletes && hideHiddenBenchmarks);
      const bmLevel = bmHidden
        ? undefined
        : latest.benchmarkLevel ??
          evaluateResultAgainstBenchmark({
            finalValue: latest.finalValue,
            athlete,
            sport: latest.sportUsed ?? athlete.mainSport,
            benchmark: bmUsed,
            test,
          }).level;

      return {
        test,
        results: sorted,
        latest,
        comparisonRes,
        isCustomBaseline: Boolean(baselineRes && baselineRes.id !== latest.id),
        changeInfo,
        bmLevel,
        anthroGroup: getAnthropometryGroup(test),
      };
    });
  }, [
    visiblePublishedResults,
    libraryTests,
    athlete,
    athleteTestBaselines,
    librarySettings,
    libraryBenchmarks,
    hideHiddenBenchmarks,
  ]);

  const nonAnthroTests = useMemo(
    () => testedPerformanceTests.filter((item) => !item.anthroGroup),
    [testedPerformanceTests]
  );
  const anthroTests = useMemo(
    () => testedPerformanceTests.filter((item) => Boolean(item.anthroGroup)),
    [testedPerformanceTests]
  );

  const canSetBaseline =
    activeRole === 'Admin' || activeRole === 'Coach' || activeRole === 'S&C Coach';

  const latestOverviewSummary = useMemo(() => {
    if (testedPerformanceTests.length > 0) {
      const sortedLatest = [...testedPerformanceTests].sort((a, b) =>
        getResultDate(b.latest).localeCompare(getResultDate(a.latest))
      );
      const top = sortedLatest[0];
      return {
        name: top.test.name,
        val: formatResultValue(top.latest.finalValue, top.test),
        meta: `${formatShortMonDate(getResultDate(top.latest))} · ${top.test.domain}`,
      };
    }
    if (visiblePerfResults.length > 0) {
      return {
        name: visiblePerfResults[0].metricName,
        val: `${visiblePerfResults[0].value} ${visiblePerfResults[0].unit}`,
        meta: `${visiblePerfResults[0].date} · ${visiblePerfResults[0].category}`,
      };
    }
    return null;
  }, [testedPerformanceTests, visiblePerfResults]);

  const activeDetailEntry =
    testedPerformanceTests.find((t) => t.test.id === selectedDetailTestId) ??
    nonAnthroTests[0] ??
    testedPerformanceTests[0];

  const initials = athlete.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">
            {initials}
          </div>
          <div>
            <button
              onClick={() => setNav(isStaff ? 'athletes' : 'calendar')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {isStaff ? 'Back to Athletes' : 'Back'}
            </button>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold">{athlete.name}</h1>
              {athlete.status === 'Deactivated' && (
                <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Deactivated
                </span>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{athlete.mainSport || athlete.sport}</span>
              {athlete.sportDetails.length > 1 && (
                <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300">
                  {athlete.sportDetails.length} sports
                </span>
              )}
              <span>·</span>
              <span>{athlete.gender}</span>
              <span>·</span>
              <span>{rosterLabel}</span>
              <span>·</span>
              <span className="font-mono tabular-nums">
                {athlete.age} years{athlete.isMinor ? ' (Minor)' : ''}
                {canViewFullDob(activeRole, activeUser?.athleteId, athlete.id)
                  ? ` · DOB: ${athlete.dateOfBirth}`
                  : ''}
              </span>
              <span>·</span>
              <AthleteStatusLine athlete={athlete} cases={cases} today={today} />
              {isStaff && <ReadinessChip status={mon.statusVsBaseline} />}
              {showReportedPainChip && (
                <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Reported pain/illness
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {reportPerm.canReport && athlete.status !== 'Deactivated' && (
            <Button
              size="sm"
              variant="outline"
              className="text-rose-700 border-rose-200 hover:bg-rose-50 dark:text-rose-300 dark:border-rose-900 dark:hover:bg-rose-950/40"
              onClick={() => setMarkOpen(true)}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {reportPerm.canChooseRestricted ? 'Mark Unfit / Restricted' : 'Mark Unfit'}
            </Button>
          )}
          {canClearOther && athlete.status !== 'Deactivated' && (
            <Button
              size="sm"
              variant="outline"
              className="text-emerald-700 border-emerald-200 hover:bg-emerald-50 dark:text-emerald-300 dark:border-emerald-900 dark:hover:bg-emerald-950/40"
              onClick={() => {
                setClearOtherReason('');
                setClearOtherOpen(true);
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Clear Other
            </Button>
          )}
          {activeCase && (activeRole === 'Coach' || activeRole === 'Team Manager') && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setReviewReason('');
                setReviewOpen(true);
              }}
            >
              <Stethoscope className="h-3.5 w-3.5" />
              Request review
            </Button>
          )}
          {activeCase && activeRole === 'Admin' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const defaultMedics = users.filter((u) => u.roles.includes('Medic'));
                setAssignRole('Medic');
                setAssignClinicianId(
                  activeCase.assignedMedicId ?? defaultMedics[0]?.id ?? ''
                );
                setAssignReason('');
                setAssignOpen(true);
              }}
            >
              <UserCheck className="h-3.5 w-3.5" />
              Assign / Reassign Clinician
            </Button>
          )}
          <CoachNutritionRequestControl athlete={athlete} />
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="load">Training load</TabsTrigger>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
          <TabsTrigger value="readiness">Readiness</TabsTrigger>
          <TabsTrigger value="availability">Availability</TabsTrigger>
          <TabsTrigger value="performance">Performance</TabsTrigger>
          {canSeeNutritionTab && (
            <TabsTrigger value="nutrition">Nutrition</TabsTrigger>
          )}
        </TabsList>

        {/* 1. OVERVIEW */}
        <TabsContent value="overview" className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs">Attendance</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-2xl font-semibold tabular-nums">
                  {attMetrics.attendancePct !== null ? `${attMetrics.attendancePct}%` : '—'}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Engagement: {attMetrics.engagementPct !== null ? `${attMetrics.engagementPct}%` : '—'}
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">Excludes private sessions</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs">This Week&apos;s Staff-rated Load</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2 font-mono text-2xl font-semibold tabular-nums">
                  <span>{loadMetrics.weeklyActualLoad} AU</span>
                  {loadMetrics.weeklyIncomplete && (
                    <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      Incomplete
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {loadMetrics.weeklyCoverageLabel}
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">Excludes private sessions</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs">Readiness</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {isStaff ? (
                  <>
                    <ReadinessChip status={mon.statusVsBaseline} />
                    <div className="text-[11px] text-slate-500">
                      Baseline: <span className="font-mono">{mon.baselineLabel}</span>
                    </div>
                  </>
                ) : (
                  <div className="text-slate-500">Logged in Morning Check</div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs">Latest Performance</CardTitle>
              </CardHeader>
              <CardContent>
                {!latestOverviewSummary ? (
                  <div className="text-slate-500">No results recorded</div>
                ) : (
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {latestOverviewSummary.name}
                    </div>
                    <div className="font-mono text-lg font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                      {latestOverviewSummary.val}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {latestOverviewSummary.meta}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {isStaff && (
            <WeeklyLoadVsPlanCard
              athleteId={athlete.id}
              variant="compact"
              onOpenDetails={() => setActiveTab('load')}
            />
          )}

          {/* Sport & Profile Details */}
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-xs">
                Sport Details · Main sport: {athlete.mainSport || athlete.sport}
              </CardTitle>
              {canViewLibrary(activeRole) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() =>
                    openLibrarySection('library-overview', {
                      nav: 'athlete-profile',
                      label: `Back to ${athlete.name}`,
                    })
                  }
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Sports Science Library</span>
                </Button>
              )}
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {athlete.sportDetails.map((sd, i) => (
                <div
                  key={`${sd.sport}-${i}`}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {sd.sport}
                    </span>
                    {sd.sport === (athlete.mainSport || athlete.sport) && (
                      <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300">
                        Main
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                    <div>Position / Event: {sd.position ?? 'Not specified'}</div>
                    {sd.weightClass && <div>Weight class: {sd.weightClass}</div>}
                    <div>Level: {sd.level ?? 'Not specified'}</div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Programmes ({athleteProgrammes.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800">
                {athleteProgrammes.length === 0 ? (
                  <div className="px-5 py-4 text-slate-500">No visible programmes.</div>
                ) : (
                  athleteProgrammes.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => openProgramme(p.id)}
                      className="flex w-full items-center justify-between px-5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <div>
                        <div className="font-medium">{p.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {p.sport} · {p.startDate} → {p.endDate}
                        </div>
                      </div>
                      <span className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300">
                        {p.status}
                      </span>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Upcoming Sessions ({upcomingSessions.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800">
                {upcomingSessions.length === 0 ? (
                  <div className="px-5 py-4 text-slate-500">No upcoming sessions scheduled.</div>
                ) : (
                  upcomingSessions.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => openSession(s.id)}
                      className="flex w-full items-center justify-between px-5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <div>
                        <div className="font-medium">{s.title}</div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {s.date} · {s.startTime}–{s.endTime}
                        </div>
                      </div>
                      <span className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300">
                        {s.type}
                      </span>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 2. TRAINING LOAD (NO ACWR or injury wording!) */}
        <TabsContent value="load" className="space-y-4 text-xs">
          {isStaff && <WeeklyLoadVsPlanCard athleteId={athlete.id} variant="full" />}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-indigo-600 shrink-0" />
              <span>
                <strong>Staff-rated load</strong> (effort 1–10 × minutes). Missing ratings are not counted as zero.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Training outside AMS is not included</span>
              <span>·</span>
              <span>Excludes private sessions</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs">This Week (Planned vs Actual)</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2 font-mono text-lg font-semibold tabular-nums">
                  <span>{loadMetrics.weeklyActualLoad} AU</span>
                  <span className="text-slate-400 font-normal text-xs">
                    / {loadMetrics.weeklyPlannedLoad} planned
                  </span>
                  {loadMetrics.weeklyIncomplete && (
                    <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      Incomplete
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {loadMetrics.weeklyCoverageLabel}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs">28-Day Total (Planned vs Actual)</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2 font-mono text-lg font-semibold tabular-nums">
                  <span>{loadMetrics.total28ActualLoad} AU</span>
                  <span className="text-slate-400 font-normal text-xs">
                    / {loadMetrics.total28PlannedLoad} planned
                  </span>
                  {loadMetrics.total28Incomplete && (
                    <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      Incomplete
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {loadMetrics.total28CoverageLabel}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs">Coverage Scope</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                <div>Training outside AMS is not included</div>
                <div>Excludes private sessions</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Daily Load (Last 14 Days · Planned vs Actual)</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={loadMetrics.dailyBars}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <RechartsTooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Planned" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Actual" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Weekly Load Trend (28 Days · Planned vs Actual)</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={loadMetrics.weeklyBars}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <RechartsTooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="Planned" stroke="#94a3b8" strokeWidth={2} />
                    <Line type="monotone" dataKey="Actual" stroke="#4f46e5" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Breakdown by Session Type (28 Days)</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800">
              {loadMetrics.bySessionType.length === 0 ? (
                <div className="px-5 py-4 text-slate-500">No load-collecting sessions in the past 28 days.</div>
              ) : (
                loadMetrics.bySessionType.map((row) => (
                  <div key={row.type} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                    <div>
                      <div className="font-medium">{row.type}</div>
                      <div className="text-[11px] text-slate-400">
                        {row.ratedCount} of {row.ratableCount} sessions rated
                      </div>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-slate-500">Planned: {row.plannedLoad} AU</span>
                      <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                        Actual: {row.actualLoad} AU
                      </span>
                      {row.ratableCount > row.ratedCount && (
                        <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          Incomplete
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. ATTENDANCE */}
        <TabsContent value="attendance" className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs">Attendance %</CardTitle>
              </CardHeader>
              <CardContent className="font-mono text-2xl font-semibold tabular-nums">
                {attMetrics.attendancePct !== null ? `${attMetrics.attendancePct}%` : '—'}
                <div className="mt-1 font-sans text-[10px] font-normal text-slate-400">
                  Excludes private sessions
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs">Engagement %</CardTitle>
              </CardHeader>
              <CardContent className="font-mono text-2xl font-semibold tabular-nums">
                {attMetrics.engagementPct !== null ? `${attMetrics.engagementPct}%` : '—'}
                <div className="mt-1 font-sans text-[10px] font-normal text-slate-400">
                  Present + Excused
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs">Counts (Conducted)</CardTitle>
              </CardHeader>
              <CardContent className="font-mono text-xs space-y-0.5 tabular-nums">
                <div>Present: {attMetrics.present}</div>
                <div>Excused: {attMetrics.excused}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs">Missed & Unmarked</CardTitle>
              </CardHeader>
              <CardContent className="font-mono text-xs space-y-0.5 tabular-nums">
                <div>Missed: {attMetrics.missed}</div>
                <div>Not Marked: {attMetrics.notMarked}</div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Session Attendance History</CardTitle>
              <span className="text-[11px] text-slate-400">Excludes private sessions</span>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800">
              {attRecords.length === 0 ? (
                <div className="px-5 py-4 text-slate-500">No conducted training sessions recorded yet.</div>
              ) : (
                attRecords.slice(0, 20).map((s) => {
                  const rec = s.attendance[athlete.id];
                  return (
                    <button
                      key={s.id}
                      onClick={() => openSession(s.id)}
                      className="flex w-full items-center justify-between px-5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 font-medium">
                          <span>{s.title}</span>
                          {rec?.late && (
                            <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-800">
                              Late
                            </span>
                          )}
                          {rec?.leftEarly && (
                            <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-800">
                              Left early
                            </span>
                          )}
                          {rec?.addedAfterStart && (
                            <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-700">
                              Added after start
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {s.date} · {s.startTime}–{s.endTime} · {s.type}
                        </div>
                      </div>
                      <AttendanceChip status={rec?.status ?? 'Not Marked'} />
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>

          {authorizedPrivateRecords.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-violet-600" />
                  Private Sessions ({authorizedPrivateRecords.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800">
                {authorizedPrivateRecords.map((s) => {
                  const rec = s.attendance[athlete.id];
                  const supNames = getSessionSupervisorIds(s)
                    .map((id) => users.find((u) => u.id === id)?.name)
                    .filter(Boolean)
                    .join(', ');
                  return (
                    <button
                      key={s.id}
                      onClick={() => openSession(s.id)}
                      className="flex w-full items-center justify-between px-5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <div>
                        <div className="font-medium">{s.title}</div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {s.date} · {s.startTime}–{s.endTime} · {s.type}
                          {supNames ? ` · ${supNames}` : ''}
                        </div>
                      </div>
                      <AttendanceChip status={rec?.status ?? 'Not Marked'} />
                    </button>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* 4. READINESS (Visible to ALL 7 staff roles) */}
        <TabsContent value="readiness" className="space-y-4 text-xs">
          {!isStaff ? (
            <Card>
              <CardContent className="p-6 text-center text-slate-500">
                Morning check entries are visible in Morning Check and My Log.
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs">Status vs Baseline</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <ReadinessChip status={mon.statusVsBaseline} />
                    <div className="text-[11px] text-slate-500">
                      28-day baseline: <span className="font-mono">{mon.baselineLabel}</span> ({mon.baselineCount} entries)
                    </div>
                    {mon.todayIndex !== null && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        Today&apos;s Hooper index:{' '}
                        <span className="font-mono font-semibold">{mon.todayIndex} / 28</span>
                        {mon.deltaVsBaseline !== null && (
                          <span className="ml-1 font-mono text-slate-500">
                            ({mon.deltaVsBaseline >= 0 ? '+' : ''}
                            {mon.deltaVsBaseline} vs baseline)
                          </span>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs">Today&apos;s Individual Morning Check Answers</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {!todayHooper ? (
                      <div className="text-slate-500">No morning check submitted yet today.</div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                        <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                          <div className="text-[11px] text-slate-400">Sleep (1–7)</div>
                          <div className="font-mono text-lg font-semibold">{todayHooper.sleep}</div>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                          <div className="text-[11px] text-slate-400">Stress (1–7)</div>
                          <div className="font-mono text-lg font-semibold">{todayHooper.stress}</div>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                          <div className="text-[11px] text-slate-400">Fatigue (1–7)</div>
                          <div className="font-mono text-lg font-semibold">{todayHooper.fatigue}</div>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                          <div className="text-[11px] text-slate-400">Soreness (1–7)</div>
                          <div className="font-mono text-lg font-semibold">{todayHooper.soreness}</div>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                          <div className="text-[11px] text-slate-400">Sleep Hours</div>
                          <div className="font-mono text-lg font-semibold">
                            {todayHooper.sleepHours ? `${todayHooper.sleepHours}h` : '—'}
                          </div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {mon.rulesFired.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs">Rules Fired ({mon.rulesFired.length})</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1.5">
                    {mon.rulesFired.map((rule) => (
                      <div
                        key={rule.code}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold dark:bg-slate-800">
                            {rule.code}
                          </span>
                          <span className="font-medium">{rule.label}</span>
                        </div>
                        <span className="text-slate-600 dark:text-slate-300">{rule.detail}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <CardTitle>14-Day Hooper &amp; Wellness Item Trends (higher = worse)</CardTitle>
                </CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={readinessChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis domain={[1, 28]} tick={{ fontSize: 11 }} />
                      <RechartsTooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line type="monotone" dataKey="Hooper" stroke="#4f46e5" strokeWidth={2} connectNulls />
                      <Line type="monotone" dataKey="Sleep" stroke="#0284c7" strokeWidth={1.5} connectNulls />
                      <Line type="monotone" dataKey="Fatigue" stroke="#d97706" strokeWidth={1.5} connectNulls />
                      <Line type="monotone" dataKey="Soreness" stroke="#e11d48" strokeWidth={1.5} connectNulls />
                      <Line type="monotone" dataKey="Stress" stroke="#7c3aed" strokeWidth={1.5} connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* 5. AVAILABILITY */}
        <TabsContent value="availability" className="space-y-4 text-xs">
          <Card>
            <CardHeader>
              <CardTitle>Training Availability &amp; Return Stage</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <AthleteStatusLine athlete={athlete} cases={cases} today={today} />
                {activeStage && (
                  <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                    Return Stage {activeStage.stageNumber}: {activeStage.name}
                  </span>
                )}
              </div>

              {(() => {
                const allowed =
                  athlete.permittedActivities.length > 0
                    ? athlete.permittedActivities
                    : activeCase?.limits?.permittedActivities ?? [];
                const notAllowed =
                  athlete.notAllowedActivities && athlete.notAllowedActivities.length > 0
                    ? athlete.notAllowedActivities
                    : activeCase?.limits?.notAllowedActivities ?? [];
                const compAllowed =
                  athlete.competitionAllowed ?? activeCase?.limits?.competitionAllowed;
                const coachInstr =
                  athlete.coachInstruction || activeCase?.limits?.coachInstruction;
                const nextRev =
                  athlete.nextReviewDate ||
                  activeCase?.nextReviewDate ||
                  activeCase?.followUpDate;
                const estStart = athlete.estimateStart || activeCase?.estimateStart;
                const estEnd = athlete.estimateEnd || activeCase?.estimateEnd;
                const overdue = Boolean(
                  (activeCase && isCaseReviewOverdue(activeCase, today)) ||
                    (athlete.availability !== 'Fit' && nextRev && nextRev < today)
                );

                return (
                  <div className="space-y-2.5">
                    {(athlete.availability === 'Restricted' ||
                      allowed.length > 0 ||
                      notAllowed.length > 0 ||
                      coachInstr ||
                      nextRev ||
                      estStart ||
                      estEnd) && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 dark:border-slate-800 dark:bg-slate-800/30">
                        {allowed.length > 0 && (
                          <div>
                            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mb-1">
                              Allowed activities
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {allowed.map((act) => (
                                <span
                                  key={act}
                                  className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                                >
                                  {act}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {notAllowed.length > 0 && (
                          <div>
                            <div className="text-[11px] font-medium text-rose-700 dark:text-rose-400 mb-1">
                              Not allowed
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {notAllowed.map((act) => (
                                <span
                                  key={act}
                                  className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                                >
                                  {act}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {athlete.availability === 'Restricted' && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="font-semibold">Competition: </span>
                            {compAllowed ? 'Allowed' : 'Not allowed'}
                          </div>
                        )}
                        {coachInstr && (
                          <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                            <span className="font-semibold">Coach instruction: </span>
                            {coachInstr}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-4 text-[11px] text-slate-500">
                          {activeCase && (
                            <span>
                              Case stage:{' '}
                              <strong className="text-slate-800 dark:text-slate-200">
                                {getCaseDisplayStage(activeCase)}
                              </strong>
                            </span>
                          )}
                          {nextRev && (
                            <span>
                              Next review:{' '}
                              <strong
                                className={
                                  overdue
                                    ? 'font-mono text-rose-700 dark:text-rose-400'
                                    : 'font-mono text-slate-800 dark:text-slate-200'
                                }
                              >
                                {formatDateCompact(nextRev)}
                                {overdue ? ' · Review overdue' : ''}
                              </strong>
                            </span>
                          )}
                          {(estStart || estEnd) && (
                            <span>
                              Estimate:{' '}
                              <strong className="font-mono text-slate-800 dark:text-slate-200">
                                {estStart ? formatDateCompact(estStart) : '?'}
                                {estEnd ? ` – ${formatDateCompact(estEnd)}` : ''}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {athlete.otherAvailability && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          Non-medical unavailability (&ldquo;Other&rdquo;)
                        </div>
                        <div className="mt-1 text-slate-600 dark:text-slate-300">
                          {athlete.otherAvailability.reason} · Reported{' '}
                          {athlete.otherAvailability.reportedAt.slice(0, 10)} by{' '}
                          {athlete.otherAvailability.reportedByName}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {!isClinical ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                  <Lock className="inline h-3.5 w-3.5 mr-1.5" />
                  Clinical diagnoses, observations, and medical files are restricted to the Medic &amp; assigned care team.
                </div>
              ) : (
                (() => {
                  const careTeamCases = athleteCases.filter(
                    (c) =>
                      !c.reportedInError && isInCaseCareTeam(c, activeUserId, activeRole)
                  );
                  const unclaimedCases = athleteCases.filter(
                    (c) =>
                      !c.reportedInError &&
                      !isInCaseCareTeam(c, activeUserId, activeRole) &&
                      c.status === 'Awaiting review' &&
                      !hasCaseOwner(c)
                  );
                  return (
                    <div className="space-y-2 pt-2">
                      <div className="font-semibold text-slate-700 dark:text-slate-200">
                        Clinical Cases ({careTeamCases.length + unclaimedCases.length})
                      </div>
                      {careTeamCases.length === 0 && unclaimedCases.length === 0 ? (
                        <p className="text-slate-500">
                          {athleteCases.length > 0
                            ? 'No cases assigned to your care team for this athlete.'
                            : 'No medical cases recorded for this athlete.'}
                        </p>
                      ) : (
                        <>
                          {careTeamCases.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                            >
                              <div>
                                <div className="font-semibold">{c.title}</div>
                                <div className="text-slate-500">
                                  {getCaseDisplayStage(c)} · {c.reportedAt.slice(0, 10)}
                                </div>
                              </div>
                              <Button size="sm" variant="outline" onClick={() => openCase(c.id)}>
                                Open Case
                              </Button>
                            </div>
                          ))}
                          {unclaimedCases.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/40 p-3 dark:border-amber-800 dark:bg-amber-950/20"
                            >
                              <div>
                                <div className="font-semibold">
                                  {athlete.name} · Unclaimed report
                                </div>
                                <div className="text-slate-500">
                                  Unclaimed · {c.reportedAt.slice(0, 10)}
                                </div>
                              </div>
                              <Button size="sm" variant="outline" onClick={() => openCase(c.id)}>
                                Open to Claim
                              </Button>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  );
                })()
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status History</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800">
              {availabilityHistory.length === 0 ? (
                <div className="px-5 py-4 text-slate-500">
                  No availability transitions recorded.
                </div>
              ) : (
                availabilityHistory.map((item) => (
                  <div key={item.id} className="flex items-center justify-between px-5 py-2.5">
                    <div>
                      <div className="font-medium">{item.field}</div>
                      <div className="text-[11px] text-slate-500">
                        {item.oldValue} → {item.newValue}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">
                      {item.timestamp.replace('T', ' ')}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. PERFORMANCE */}
        <TabsContent value="performance" className="space-y-4 text-xs">
          {/* Sub-tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'overview', label: 'Overview' },
                  { id: 'detail', label: 'Test detail' },
                  { id: 'anthropometry', label: `Anthropometry (${anthroTests.length})` },
                  { id: 'history', label: `All results (${visiblePublishedResults.length})` },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setPerfSubTab(st.id)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                    perfSubTab === st.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                  )}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {canViewLibrary(activeRole) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() =>
                    openLibraryRankings({
                      rosterId: athlete.rosterId,
                      testId: activeDetailEntry?.test.id,
                    })
                  }
                >
                  <Trophy className="h-3.5 w-3.5" />
                  <span>Open rankings</span>
                </Button>
              )}
            </div>
          </div>

          {/* 6A. OVERVIEW (Quality Radar + Latest Summary Cards) */}
          {perfSubTab === 'overview' && (
            <div className="space-y-4">
              {qualityRadar.axes.length >= 3 ? (
                <ChartCard
                  title="Quality Profile Radar (Normalized Band Score)"
                  subtitle="Compares latest published performance across qualities mapped to approved Main Bands benchmarks."
                  summary={`Showing ${qualityRadar.axes.length} performance quality axis(es).${
                    qualityRadar.unplotted.length > 0
                      ? ` ${qualityRadar.unplotted.length} test(s) not plotted on radar.`
                      : ''
                  }`}
                  chartSlot={
                    <ResponsiveContainer width="100%" height={280}>
                      <RadarChart data={qualityRadar.axes}>
                        <PolarGrid stroke="#cbd5e1" />
                        <PolarAngleAxis dataKey="quality" tick={{ fontSize: 11 }} />
                        <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                        <RechartsTooltip
                          formatter={(_val: unknown, _name: unknown, props: { payload?: (typeof qualityRadar.axes)[number] }) => {
                            const p = props?.payload;
                            return p ? [`${p.valueDisplay} (${p.bandLabel})`, p.testName] : ['—', ''];
                          }}
                        />
                        <Radar
                          name={athlete.name}
                          dataKey="score"
                          stroke="#4f46e5"
                          fill="#4f46e5"
                          fillOpacity={0.28}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  }
                  tableSlot={
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                          <tr>
                            <th className="px-3 py-2">Quality</th>
                            <th className="px-3 py-2">Test</th>
                            <th className="px-3 py-2 text-right">Latest Value</th>
                            <th className="px-3 py-2">Band</th>
                            <th className="px-3 py-2">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {qualityRadar.axes.map((ax) => (
                            <tr key={ax.testId}>
                              <td className="px-3 py-2 font-medium">{ax.quality}</td>
                              <td className="px-3 py-2">{ax.testName}</td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums">
                                {ax.valueDisplay}
                              </td>
                              <td className="px-3 py-2">
                                <StatusChip label={ax.bandLabel} tone="indigo" />
                              </td>
                              <td className="px-3 py-2 text-slate-500">{ax.date}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  }
                />
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  Quality Radar requires at least 3 tests with approved Main Bands benchmarks ({qualityRadar.axes.length} available).
                </div>
              )}

              {nonAnthroTests.length === 0 ? (
                <LibraryEmptyState
                  variant="nothing-yet"
                  title="No published performance test results yet"
                  description="Published physical, speed, endurance, and skill test results will appear here."
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {nonAnthroTests.map((entry) => (
                    <div
                      key={entry.test.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                            {entry.test.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {entry.test.quality} · {formatShortMonDate(getResultDate(entry.latest))}
                          </div>
                        </div>
                        {entry.bmLevel &&
                          entry.bmLevel !== 'No benchmark' &&
                          entry.bmLevel !== 'No matching row' && (
                            <StatusChip label={entry.bmLevel} tone="indigo" />
                          )}
                      </div>

                      <div className="font-mono text-xl font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                        {formatResultValue(entry.latest.finalValue, entry.test)}
                      </div>

                      <div
                        className={cn(
                          'text-[11px]',
                          entry.changeInfo.tone === 'positive'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : entry.changeInfo.tone === 'negative'
                            ? 'text-rose-700 dark:text-rose-300'
                            : 'text-slate-600 dark:text-slate-400'
                        )}
                      >
                        <div>{entry.changeInfo.text}</div>
                        {entry.changeInfo.helperText && (
                          <div className="text-amber-700 dark:text-amber-300">
                            {entry.changeInfo.helperText}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDetailTestId(entry.test.id);
                            setPerfSubTab('detail');
                          }}
                          className="text-[11px] font-medium text-indigo-700 hover:underline dark:text-indigo-300 cursor-pointer"
                        >
                          View trend &amp; detail →
                        </button>
                        {canViewLibrary(activeRole) &&
                          canTestCountInBatteryRanking(entry.test).ok && (
                            <button
                              type="button"
                              onClick={() =>
                                openLibraryRankings({
                                  testId: entry.test.id,
                                  rosterId: athlete.rosterId,
                                })
                              }
                              className="text-[11px] font-medium text-slate-600 hover:text-indigo-700 dark:text-slate-400 dark:hover:text-indigo-300 cursor-pointer"
                            >
                              Rankings
                            </button>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 6B. TEST DETAIL */}
          {perfSubTab === 'detail' && (
            <div className="space-y-4">
              {testedPerformanceTests.length === 0 ? (
                <LibraryEmptyState
                  variant="nothing-yet"
                  title="No published tests to inspect"
                  description="Publish at least one test result for this athlete to explore trends."
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-500">Test</label>
                        <select
                          value={activeDetailEntry?.test.id ?? ''}
                          onChange={(e) => setSelectedDetailTestId(e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                        >
                          {testedPerformanceTests.map((entry) => (
                            <option key={entry.test.id} value={entry.test.id}>
                              {entry.test.name} ({entry.results.length} results)
                            </option>
                          ))}
                        </select>
                      </div>

                      {canSetBaseline && activeDetailEntry && activeDetailEntry.results.length >= 2 && (
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-slate-500">
                            Compare against baseline
                          </label>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={
                                athleteTestBaselines[`${athlete.id}::${activeDetailEntry.test.id}`] ?? ''
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) {
                                  clearAthleteTestBaseline(athlete.id, activeDetailEntry.test.id);
                                  showActionToast('Baseline reset to previous result');
                                } else {
                                  const out = setAthleteTestBaseline(
                                    athlete.id,
                                    activeDetailEntry.test.id,
                                    val
                                  );
                                  if (!out.ok) showErrorToast(out.error ?? 'Cannot set baseline');
                                  else showActionToast('Comparison baseline updated');
                                }
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                            >
                              <option value="">Previous result (default)</option>
                              {activeDetailEntry.results
                                .slice(0, -1)
                                .map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {formatShortMonDate(getResultDate(r))} ·{' '}
                                    {formatResultValue(r.finalValue, activeDetailEntry.test)}
                                  </option>
                                ))}
                            </select>
                          </div>
                        </div>
                      )}
                    </div>

                    {canViewLibrary(activeRole) &&
                      activeDetailEntry &&
                      canTestCountInBatteryRanking(activeDetailEntry.test).ok && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            openLibraryRankings({
                              testId: activeDetailEntry.test.id,
                              rosterId: athlete.rosterId,
                            })
                          }
                        >
                          <Trophy className="h-3.5 w-3.5" />
                          <span>Open rankings for this test</span>
                        </Button>
                      )}
                  </div>

                  {activeDetailEntry && (
                    <ChartCard
                      title={`${activeDetailEntry.test.name}${
                        activeDetailEntry.test.unit ? ` (${activeDetailEntry.test.unit})` : ''
                      }`}
                      subtitle={`${activeDetailEntry.test.direction} · Latest: ${formatResultValue(
                        activeDetailEntry.latest.finalValue,
                        activeDetailEntry.test
                      )} on ${formatShortMonDate(getResultDate(activeDetailEntry.latest))}`}
                      summary={`${
                        activeDetailEntry.isCustomBaseline ? 'Compared to selected baseline: ' : ''
                      }${activeDetailEntry.changeInfo.text}${
                        activeDetailEntry.changeInfo.helperText
                          ? ` — ${activeDetailEntry.changeInfo.helperText}`
                          : ''
                      }`}
                      chartSlot={
                        <ResponsiveContainer width="100%" height={240}>
                          <LineChart
                            data={activeDetailEntry.results.map((r) => ({
                              date: formatShortMonDate(getResultDate(r)),
                              value: r.finalValue,
                              method: r.method ?? 'Standard',
                              origin: r.origin,
                            }))}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
                            <RechartsTooltip />
                            <Line
                              type="monotone"
                              dataKey="value"
                              name={activeDetailEntry.test.name}
                              stroke="#4f46e5"
                              strokeWidth={2}
                              dot={{ r: 4 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      }
                      tableSlot={
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                              <tr>
                                <th className="px-3 py-2">Date</th>
                                <th className="px-3 py-2 text-right">Value</th>
                                <th className="px-3 py-2">Method / Version</th>
                                <th className="px-3 py-2">Origin</th>
                                <th className="px-3 py-2">Benchmark</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {[...activeDetailEntry.results].reverse().map((r) => {
                                const comparableToLatest = isResultComparableTo(
                                  r,
                                  activeDetailEntry.latest,
                                  activeDetailEntry.test
                                );
                                return (
                                  <tr key={r.id}>
                                    <td className="px-3 py-2 font-mono">
                                      {formatShortMonDate(getResultDate(r))}
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                                      {formatResultValue(r.finalValue, activeDetailEntry.test)}
                                    </td>
                                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                                      v{r.testVersion}
                                      {r.method ? ` · ${r.method}` : ''}
                                      {!comparableToLatest && (
                                        <span className="ml-1.5 text-[10px] text-amber-700 dark:text-amber-300">
                                          (not comparable to latest)
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2">{r.origin}</td>
                                    <td className="px-3 py-2">
                                      {hideHiddenBenchmarks
                                        ? '—'
                                        : r.benchmarkLevel ?? '—'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      }
                    />
                  )}
                </>
              )}
            </div>
          )}

          {/* 6C. ANTHROPOMETRY */}
          {perfSubTab === 'anthropometry' && (
            <div className="space-y-4">
              {anthroTests.length === 0 ? (
                <LibraryEmptyState
                  variant="nothing-yet"
                  title="No published body measures"
                  description="Height, body mass, skinfolds, girths, and breadths appear in collapsible groups once published."
                />
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {anthroTests.slice(0, 4).map((entry) => (
                      <div
                        key={entry.test.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="text-[11px] text-slate-500">{entry.test.name}</div>
                        <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatResultValue(entry.latest.finalValue, entry.test)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {entry.changeInfo.text}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-3">
                    {ANTHROPOMETRY_GROUPS.map((grp) => {
                      const items = anthroTests.filter((t) => t.anthroGroup === grp);
                      if (items.length === 0) return null;
                      const isOpen = openAnthroGroups[grp] ?? true;
                      return (
                        <section
                          key={grp}
                          className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setOpenAnthroGroups((prev) => ({ ...prev, [grp]: !isOpen }))
                            }
                            className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
                          >
                            <span>
                              {grp} ({items.length})
                            </span>
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 text-slate-500" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-slate-500" />
                            )}
                          </button>
                          {isOpen && (
                            <div className="border-t border-slate-200 divide-y divide-slate-100 dark:border-slate-800 dark:divide-slate-800">
                              {items.map((entry) => (
                                <div
                                  key={entry.test.id}
                                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                                >
                                  <div>
                                    <div className="font-medium text-slate-900 dark:text-slate-100">
                                      {entry.test.name}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {formatShortMonDate(getResultDate(entry.latest))} ·{' '}
                                      {entry.changeInfo.text}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {entry.bmLevel &&
                                      entry.bmLevel !== 'No benchmark' &&
                                      entry.bmLevel !== 'No matching row' && (
                                        <StatusChip label={entry.bmLevel} tone="neutral" />
                                      )}
                                    <span className="font-mono font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                                      {formatResultValue(entry.latest.finalValue, entry.test)}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </section>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 6D. ALL RESULTS / HISTORY */}
          {perfSubTab === 'history' && (
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Published Library Test Results ({visiblePublishedResults.length})</CardTitle>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  {visiblePublishedResults.length === 0 ? (
                    <div className="px-5 py-6 text-slate-500">
                      No published Sports Science Library results recorded for this athlete yet.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                        <tr>
                          <th className="px-4 py-2.5">Date</th>
                          <th className="px-3 py-2.5">Test</th>
                          <th className="px-3 py-2.5 text-right">Value</th>
                          <th className="px-3 py-2.5">Benchmark</th>
                          <th className="px-3 py-2.5">Origin</th>
                          <th className="px-4 py-2.5">Method / Version</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {[...visiblePublishedResults].reverse().map((r) => {
                          const t = libraryTests.find((x) => x.id === r.testId);
                          if (!t) return null;
                          const bmUsed = r.benchmarkIdUsed
                            ? libraryBenchmarks.find((b) => b.id === r.benchmarkIdUsed)
                            : undefined;
                          const hideBm = Boolean(bmUsed?.hiddenFromAthletes && hideHiddenBenchmarks);
                          return (
                            <tr key={r.id}>
                              <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                                {formatShortMonDate(getResultDate(r))}
                              </td>
                              <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                                {t.name}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                                {formatResultValue(r.finalValue, t)}
                              </td>
                              <td className="px-3 py-2.5">
                                {hideBm ? '—' : r.benchmarkLevel ?? '—'}
                              </td>
                              <td className="px-3 py-2.5">{r.origin}</td>
                              <td className="px-4 py-2.5 text-slate-500">
                                v{r.testVersion}
                                {r.method ? ` · ${r.method}` : ''}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </CardContent>
              </Card>

              {visiblePerfResults.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Competition &amp; Additional Results ({visiblePerfResults.length})</CardTitle>
                  </CardHeader>
                  <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800">
                    {visiblePerfResults.map((res) => (
                      <div key={res.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                        <div>
                          <div className="flex items-center gap-2 font-medium">
                            <span>{res.metricName}</span>
                            <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {res.category}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {res.date}
                            {res.note ? ` · ${res.note}` : ''}
                          </div>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-indigo-700 dark:text-indigo-400">
                          {res.value} {res.unit}
                        </span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </TabsContent>

        {canSeeNutritionTab && (
          <TabsContent value="nutrition" className="space-y-4 text-xs">
            {activeRole === 'Coach' ? (
              <CoachNutritionView athlete={athlete} />
            ) : (
              <AthleteNutritionTab athlete={athlete} />
            )}
          </TabsContent>
        )}
      </Tabs>

      {/* Clear Other Modal */}
      <Dialog
        open={clearOtherOpen}
        onOpenChange={(o) => {
          if (!o) {
            setClearOtherOpen(false);
            setClearOtherReason('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Clear Non-Medical Unfit · {athlete.name}</DialogTitle>
            <DialogDescription>
              Set availability back to Fit for this non-medical (&ldquo;Other&rdquo;) entry.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              If this is really an injury or illness, submit a new report instead.
            </div>
            <div className="space-y-1">
              <label className="font-medium">Reason for clearing *</label>
              <input
                value={clearOtherReason}
                onChange={(e) => setClearOtherReason(e.target.value)}
                placeholder="e.g., Personal commitment resolved"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setClearOtherOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!clearOtherReason.trim()) {
                    showErrorToast('Enter a reason to clear this status');
                    return;
                  }
                  const res = clearOtherUnfit(athlete.id, clearOtherReason.trim());
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Could not clear status');
                    return;
                  }
                  showActionToast(`${athlete.name} set to Fit`);
                  setClearOtherOpen(false);
                  setClearOtherReason('');
                }}
              >
                Set Fit
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Request Review Modal (Coach / Team Manager) */}
      <Dialog
        open={reviewOpen}
        onOpenChange={(o) => {
          if (!o) {
            setReviewOpen(false);
            setReviewReason('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Request Medical Review · {athlete.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={reviewReason}
              onChange={(e) => setReviewReason(e.target.value)}
              placeholder="Reason for review request (e.g., Upcoming fixture check)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <p className="text-[11px] text-slate-400">Don&apos;t enter medical details.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setReviewOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!reviewReason.trim()) {
                    showErrorToast('Enter a reason');
                    return;
                  }
                  requestMedicalReview(athlete.id, reviewReason.trim());
                  setReviewOpen(false);
                  setReviewReason('');
                  showActionToast('Review request sent to Medical team');
                }}
              >
                Send Request
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Admin Assign / Reassign Clinician Modal */}
      <Dialog
        open={assignOpen}
        onOpenChange={(o) => {
          if (!o) {
            setAssignOpen(false);
            setAssignReason('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Assign / Reassign Clinician · {athlete.name}</DialogTitle>
            <DialogDescription>
              Assign or reassign a Medic or Physiotherapist to the active case. Clinical details remain hidden.
            </DialogDescription>
          </DialogHeader>
          {activeCase && (
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-medium">Clinician Role</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Medic', 'Physiotherapist'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setAssignRole(r);
                        const list = users.filter((u) => u.roles.includes(r));
                        setAssignClinicianId(list[0]?.id ?? '');
                      }}
                      className={`rounded-lg border px-3 py-2 font-medium cursor-pointer ${
                        assignRole === r
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <label className="font-medium">{assignRole}</label>
                <select
                  value={assignClinicianId}
                  onChange={(e) => setAssignClinicianId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {users
                    .filter((u) => u.roles.includes(assignRole))
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                        {u.roles.includes('Medic') && !u.onDuty ? ' (Off duty)' : ''}
                      </option>
                    ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Reason *</label>
                <input
                  value={assignReason}
                  onChange={(e) => setAssignReason(e.target.value)}
                  placeholder="e.g., Coverage handover / escalation"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setAssignOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    if (!assignClinicianId || !assignReason.trim()) {
                      showErrorToast('Select a clinician and enter a reason');
                      return;
                    }
                    assignClinicianToCase(
                      activeCase.id,
                      assignClinicianId,
                      assignRole,
                      assignReason.trim()
                    );
                    showActionToast(`Assigned ${assignRole} to ${athlete.name}'s case`);
                    setAssignOpen(false);
                    setAssignReason('');
                  }}
                >
                  Save Assignment
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <MarkAvailabilityModal
        athlete={markOpen ? athlete : null}
        onClose={() => setMarkOpen(false)}
      />
    </div>
  );
}
