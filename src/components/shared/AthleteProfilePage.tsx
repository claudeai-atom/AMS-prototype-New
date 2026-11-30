import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Info,
  Lock,
  ShieldAlert,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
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
import { canViewFullDob, canViewLibrary } from '../../lib/libraryRules';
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
import { addDays, formatDateCompact, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { AttendanceStatus } from '../../types/ams';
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
    demoClock,
    activeRole,
    activeUserId,
    setNav,
    openLibrarySection,
    openCase,
    openSession,
    openProgramme,
    clearOtherUnfit,
    requestMedicalReview,
    assignClinicianToCase,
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

  useEffect(() => {
    setActiveTab('overview');
  }, [selectedAthleteId]);

  const athlete = athletes.find((a) => a.id === selectedAthleteId);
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

  // Performance: Psychology tests visible ONLY to Psychologist
  const visiblePerfResults = performanceResults
    .filter((r) => {
      if (r.athleteId !== athlete.id) return false;
      if (r.isPsychologyTest || r.category === 'Psychology') {
        return activeRole === 'Psychologist';
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const perfMetricsByName = Array.from(
    visiblePerfResults.reduce((map, item) => {
      const list = map.get(item.metricName) ?? [];
      list.push(item);
      map.set(item.metricName, list);
      return map;
    }, new Map<string, typeof visiblePerfResults>())
  ).filter(([, list]) => list.length >= 2);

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
                {visiblePerfResults.length === 0 ? (
                  <div className="text-slate-500">No results recorded</div>
                ) : (
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {visiblePerfResults[0].metricName}
                    </div>
                    <div className="font-mono text-lg font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                      {visiblePerfResults[0].value} {visiblePerfResults[0].unit}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {visiblePerfResults[0].date} · {visiblePerfResults[0].category}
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
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
            Demo data. Performance module not yet designed
          </div>

          {perfMetricsByName.length > 0 && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {perfMetricsByName.map(([metricName, list]) => {
                const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
                return (
                  <Card key={metricName}>
                    <CardHeader>
                      <CardTitle>
                        {metricName} ({sorted[0].unit})
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={sorted.map((item) => ({
                            date: item.date.slice(5),
                            Value: item.value,
                          }))}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
                          <RechartsTooltip />
                          <Line type="monotone" dataKey="Value" stroke="#4f46e5" strokeWidth={2} />
                        </LineChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Test &amp; Competition Results</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800">
              {visiblePerfResults.length === 0 ? (
                <div className="px-5 py-4 text-slate-500">
                  No test or competition results recorded for this athlete.
                </div>
              ) : (
                visiblePerfResults.map((res) => (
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
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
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
