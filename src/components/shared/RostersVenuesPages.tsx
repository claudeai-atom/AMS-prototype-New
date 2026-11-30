import {
  ArrowLeft,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  HelpCircle,
  Lock,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { canClearOtherUnfit, getReportPermissions } from '../../lib/caseRules';
import {
  canViewLibrary,
  computeRosterPerformanceAnalysis,
  formatShortMonDate,
} from '../../lib/libraryRules';
import { computeAttendanceMetrics } from '../../lib/monitoring';
import { getPublicSessions, getSessionSupervisorIds } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { addDays, cn, deriveSessionLifecycle, formatShortDate, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  ROSTER_SPORTS,
  type Athlete,
  type AttendanceStatus,
  type Gender,
  type Roster,
  type RosterSport,
  type Venue,
} from '../../types/ams';
import { SessionDrawer } from '../calendar/SessionDrawer';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../ui/popover';
import { EmptyState } from '../ui/state-wrappers';
import { AthleteStatusLine, SessionLifecycleBadge } from '../ui/status-badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { MarkAvailabilityModal } from './MarkAvailabilityModal';

type DateRangeKey = '7d' | '14d' | '28d' | 'all';

export function RostersPage() {
  const {
    rosters,
    athletes,
    users,
    sessions,
    cases,
    venues,
    libraryTests,
    libraryBenchmarks,
    librarySettings,
    testResults,
    demoClock,
    activeRole,
    activeUserId,
    createRoster,
    updateRoster,
    updateRosterMembers,
    deleteRoster,
    openAthleteProfile,
    openLibraryRankings,
    setRosterAthleteRanking,
    clearOtherUnfit,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);
  const isAdmin = activeRole === 'Admin';
  const isTeamManager = activeRole === 'Team Manager';
  const isStaff = activeRole !== 'Athlete';

  const coaches = users.filter((u) => u.roles.includes('Coach'));
  const managers = users.filter((u) => u.roles.includes('Team Manager'));

  const [selectedRosterId, setSelectedRosterId] = useState<string | null>(null);
  const [drawerSessionId, setDrawerSessionId] = useState<string | null>(null);
  const [markAth, setMarkAth] = useState<Athlete | null>(null);
  const [clearOtherAth, setClearOtherAth] = useState<Athlete | null>(null);
  const [clearOtherReason, setClearOtherReason] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeKey>('28d');
  const [perfTestId, setPerfTestId] = useState<string>('');

  // Create Roster state
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createSport, setCreateSport] = useState<RosterSport>('Football');
  const [createGender, setCreateGender] = useState<Gender>('Male');
  const [createCoachIds, setCreateCoachIds] = useState<string[]>(
    coaches[0] ? [coaches[0].id] : []
  );
  const [createManagerId, setCreateManagerId] = useState<string>(managers[0]?.id ?? '');
  const [createMemberIds, setCreateMemberIds] = useState<string[]>([]);

  // Edit Roster state
  const [editTarget, setEditTarget] = useState<Roster | null>(null);
  const [editName, setEditName] = useState('');
  const [editSport, setEditSport] = useState<RosterSport>('Football');
  const [editGender, setEditGender] = useState<Gender>('Male');
  const [editCoachIds, setEditCoachIds] = useState<string[]>([]);
  const [editManagerId, setEditManagerId] = useState<string>('');
  const [editMemberIds, setEditMemberIds] = useState<string[]>([]);

  // Manage Members modal (Admin or that roster's Team Manager)
  const [manageRosterId, setManageRosterId] = useState<string | null>(null);
  const [memberDraft, setMemberDraft] = useState<string[]>([]);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<Roster | null>(null);

  const selectedRoster = rosters.find((r) => r.id === selectedRosterId) ?? null;

  const openCreateModal = () => {
    setCreateName('');
    setCreateSport('Football');
    setCreateGender('Male');
    setCreateCoachIds(coaches[0] ? [coaches[0].id] : []);
    setCreateManagerId(managers[0]?.id ?? '');
    setCreateMemberIds([]);
    setCreateOpen(true);
  };

  const openEditModal = (r: Roster) => {
    if (!isAdmin) return;
    setEditTarget(r);
    setEditName(r.name);
    setEditSport(r.sport);
    setEditGender(r.gender);
    setEditCoachIds([...r.coachIds]);
    setEditManagerId(r.teamManagerIds[0] ?? managers[0]?.id ?? '');
    setEditMemberIds([...r.athleteIds]);
  };

  const eligibleCreateAthletes = useMemo(
    () => athletes.filter((a) => a.sport === createSport && a.gender === createGender),
    [athletes, createSport, createGender]
  );

  const eligibleEditAthletes = useMemo(
    () => athletes.filter((a) => a.sport === editSport && a.gender === editGender),
    [athletes, editSport, editGender]
  );

  const editRosterHasSessions = useMemo(
    () => (editTarget ? sessions.some((s) => s.rosterId === editTarget.id) : false),
    [editTarget, sessions]
  );

  const deleteUpcomingSessions = useMemo(() => {
    if (!deleteTarget) return [];
    return sessions
      .filter(
        (s) =>
          s.rosterId === deleteTarget.id &&
          deriveSessionLifecycle(s, demoClock) === 'Upcoming'
      )
      .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
  }, [deleteTarget, sessions, demoClock]);

  // Detail page computations
  const detailData = useMemo(() => {
    if (!selectedRoster) return null;
    const members = athletes.filter((a) => selectedRoster.athleteIds.includes(a.id));
    const rCoaches = users.filter((u) => selectedRoster.coachIds.includes(u.id));
    const rManagers = users.filter((u) => selectedRoster.teamManagerIds.includes(u.id));
    const publicSessions = getPublicSessions(sessions);
    const rosterSessions = publicSessions
      .filter((s) => s.rosterId === selectedRoster.id)
      .sort((a, b) => `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`));

    const upcoming = rosterSessions
      .filter((s) => deriveSessionLifecycle(s, demoClock) === 'Upcoming')
      .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
    const ongoing = rosterSessions.filter(
      (s) => deriveSessionLifecycle(s, demoClock) === 'Ongoing'
    );
    const completed = rosterSessions.filter(
      (s) =>
        deriveSessionLifecycle(s, demoClock) === 'Completed' ||
        deriveSessionLifecycle(s, demoClock) === 'Cancelled'
    );

    const rangeStart =
      dateRange === '7d'
        ? addDays(today, -6)
        : dateRange === '14d'
        ? addDays(today, -13)
        : dateRange === '28d'
        ? addDays(today, -27)
        : '0000-01-01';

    const conductedInRange = rosterSessions.filter(
      (s) =>
        s.date >= rangeStart &&
        s.date <= today &&
        s.explicitState !== 'Cancelled' &&
        s.outcome !== 'Not Conducted' &&
        deriveSessionLifecycle(s, demoClock) === 'Completed'
    );

    const summaryStatuses: AttendanceStatus[] = [];
    for (const s of conductedInRange) {
      for (const aid of s.athleteIds) {
        summaryStatuses.push(s.attendance[aid]?.status ?? 'Not Marked');
      }
    }
    const summaryMetrics = computeAttendanceMetrics(summaryStatuses);

    // Top 5 athletes by Attendance % (staff only; strictly no health/readiness data)
    const topAthletes = members
      .map((ath) => {
        const athStatuses: AttendanceStatus[] = [];
        for (const s of conductedInRange) {
          if (s.athleteIds.includes(ath.id)) {
            athStatuses.push(s.attendance[ath.id]?.status ?? 'Not Marked');
          }
        }
        const m = computeAttendanceMetrics(athStatuses);
        return {
          id: ath.id,
          name: ath.name,
          attendancePct: m.attendancePct,
          engagementPct: m.engagementPct,
          present: m.present,
          denominator: m.present + m.missed,
        };
      })
      .filter((row) => row.attendancePct !== null)
      .sort((a, b) => {
        const diff = (b.attendancePct ?? 0) - (a.attendancePct ?? 0);
        if (diff !== 0) return diff;
        return (b.engagementPct ?? 0) - (a.engagementPct ?? 0);
      })
      .slice(0, 5);

    const canManageMembers =
      isAdmin || (isTeamManager && selectedRoster.teamManagerIds.includes(activeUserId));

    const showMemberActions = members.some((a) => {
      if (a.status === 'Deactivated') return false;
      const perm = getReportPermissions(a.id, activeUserId, activeRole, rosters, sessions);
      const canClear = canClearOtherUnfit(a, activeUserId, activeRole, rosters, sessions);
      return perm.canReport || canClear;
    });

    return {
      members,
      rCoaches,
      rManagers,
      upcoming,
      ongoing,
      completed,
      summaryMetrics,
      topAthletes,
      canManageMembers,
      showMemberActions,
    };
  }, [
    selectedRoster,
    athletes,
    users,
    sessions,
    rosters,
    demoClock,
    dateRange,
    today,
    isAdmin,
    isTeamManager,
    activeUserId,
  ]);

  const manageTargetRoster = rosters.find((r) => r.id === manageRosterId) ?? null;
  const manageEligibleAthletes = useMemo(() => {
    if (!manageTargetRoster) return [];
    return athletes.filter(
      (a) =>
        a.sport === manageTargetRoster.sport && a.gender === manageTargetRoster.gender
    );
  }, [athletes, manageTargetRoster]);

  const availablePerfTests = useMemo(
    () =>
      libraryTests
        .filter(
          (t) =>
            !t.isTemplate &&
            t.enabled &&
            t.state === 'Ready' &&
            (t.domain !== 'Psychology & Cognition' || activeRole === 'Psychologist')
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [libraryTests, activeRole]
  );

  const selectedPerfTest =
    availablePerfTests.find((t) => t.id === perfTestId) ?? availablePerfTests[0];

  const rosterPerfAnalysis = useMemo(() => {
    if (!selectedRoster || !selectedPerfTest) return null;
    return computeRosterPerformanceAnalysis({
      roster: selectedRoster,
      athletes,
      test: selectedPerfTest,
      results: testResults,
      settings: librarySettings,
      benchmarks: libraryBenchmarks,
      todayDate: today,
    });
  }, [
    selectedRoster,
    selectedPerfTest,
    athletes,
    testResults,
    librarySettings,
    libraryBenchmarks,
    today,
  ]);

  return (
    <TooltipProvider>
      <div className="space-y-4">
        {/* Roster Detail View */}
        {selectedRoster && detailData ? (
          <div className="space-y-5">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelectedRosterId(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Rosters
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-xl font-semibold tracking-tight">
                    {selectedRoster.name}
                  </h1>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedRoster.sport} · {selectedRoster.gender} · {detailData.members.length}{' '}
                    members
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Coach:{' '}
                  <span className="font-medium text-slate-900 dark:text-slate-200">
                    {detailData.rCoaches.map((c) => c.name).join(', ') || '—'}
                  </span>{' '}
                  · Team Manager:{' '}
                  <span className="font-medium text-slate-900 dark:text-slate-200">
                    {detailData.rManagers.map((m) => m.name).join(', ') || '—'}
                  </span>
                </div>
              </div>

              {isAdmin && (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openEditModal(selectedRoster)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setDeleteTarget(selectedRoster)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              )}
            </div>

            {/* Date range + Attendance / Engagement Summary */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs dark:bg-slate-800">
                {(
                  [
                    { key: '7d', label: '7 days' },
                    { key: '14d', label: '14 days' },
                    { key: '28d', label: '28 days' },
                    { key: 'all', label: 'All' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setDateRange(opt.key)}
                    className={cn(
                      'rounded-md px-2.5 py-1 font-medium cursor-pointer',
                      dateRange === opt.key
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Card>
                <CardContent className="py-4">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <span>Attendance %</span>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label="Attendance percentage definition"
                          className="text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>
                        Attendance % = Present ÷ (Present + Missed). Missed includes Absent and unapproved Leave; Excused and Not Marked are excluded from the denominator.
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                    {detailData.summaryMetrics.attendancePct !== null
                      ? `${detailData.summaryMetrics.attendancePct}%`
                      : '—'}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="py-4">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <span>Engagement %</span>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label="Engagement percentage definition"
                          className="text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>
                        Engagement % = (Present + Excused) ÷ (Present + Excused + Missed). Includes Holiday, In-Competition, In-Recovery, In S&C, Approved Leave, and Unfit.
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                    {detailData.summaryMetrics.engagementPct !== null
                      ? `${detailData.summaryMetrics.engagementPct}%`
                      : '—'}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="py-4">
                  <div className="text-xs text-slate-500">Availability Summary (Status Only)</div>
                  <div className="mt-1.5 font-mono text-sm font-semibold tabular-nums">
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {detailData.members.filter((a) => a.availability === 'Fit').length} Fit
                    </span>{' '}
                    ·{' '}
                    <span className="text-amber-700 dark:text-amber-400">
                      {detailData.members.filter((a) => a.availability === 'Restricted').length}{' '}
                      Restricted
                    </span>{' '}
                    ·{' '}
                    <span className="text-rose-700 dark:text-rose-400">
                      {detailData.members.filter((a) => a.availability === 'Unfit').length} Unfit
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Members Table */}
              <Card className={isStaff ? 'lg:col-span-2' : 'lg:col-span-3'}>
                <CardHeader className="border-b border-slate-100 dark:border-slate-800">
                  <CardTitle className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-indigo-600" />
                    Squad Members ({detailData.members.length})
                  </CardTitle>
                  {detailData.canManageMembers && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setManageRosterId(selectedRoster.id);
                        setMemberDraft([...selectedRoster.athleteIds]);
                      }}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Add / Remove Members
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  {detailData.members.length === 0 ? (
                    <div className="p-6">
                      <EmptyState
                        title="No members assigned"
                        description={`Add ${selectedRoster.gender} ${selectedRoster.sport} athletes to this roster.`}
                        ctaLabel={detailData.canManageMembers ? 'Add Members' : undefined}
                        onCta={
                          detailData.canManageMembers
                            ? () => {
                                setManageRosterId(selectedRoster.id);
                                setMemberDraft([...selectedRoster.athleteIds]);
                              }
                            : undefined
                        }
                      />
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                          <th className="px-4 py-2.5">Athlete</th>
                          <th className="px-3 py-2.5">Age</th>
                          <th className="px-3 py-2.5">Availability</th>
                          {detailData.showMemberActions && (
                            <th className="px-4 py-2.5 text-right">Actions</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {detailData.members.map((a) => {
                          const perm = getReportPermissions(
                            a.id,
                            activeUserId,
                            activeRole,
                            rosters,
                            sessions
                          );
                          const canClear = canClearOtherUnfit(
                            a,
                            activeUserId,
                            activeRole,
                            rosters,
                            sessions
                          );
                          return (
                            <tr
                              key={a.id}
                              className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                            >
                              <td className="px-4 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => openAthleteProfile(a.id)}
                                  className="font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400 cursor-pointer"
                                >
                                  {a.name}
                                </button>
                              </td>
                              <td className="px-3 py-2.5 font-mono tabular-nums text-slate-500">
                                {a.age}y{a.isMinor ? ' · Minor' : ''}
                              </td>
                              <td className="px-3 py-2.5">
                                <AthleteStatusLine
                                  athlete={a}
                                  cases={cases}
                                  today={today}
                                  compact
                                />
                              </td>
                              {detailData.showMemberActions && (
                                <td className="px-4 py-2.5 text-right">
                                  {a.status !== 'Deactivated' && (
                                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                      {perm.canReport && (
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          className="h-7 px-2 text-[11px] text-rose-700 dark:text-rose-300"
                                          onClick={() => setMarkAth(a)}
                                        >
                                          <ShieldAlert className="h-3 w-3" />
                                          {perm.canChooseRestricted
                                            ? 'Mark Unfit / Restricted'
                                            : 'Mark Unfit'}
                                        </Button>
                                      )}
                                      {canClear && (
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          className="h-7 px-2 text-[11px] text-emerald-700 dark:text-emerald-300"
                                          onClick={() => {
                                            setClearOtherAth(a);
                                            setClearOtherReason('');
                                          }}
                                        >
                                          <CheckCircle2 className="h-3 w-3" />
                                          Clear Other
                                        </Button>
                                      )}
                                    </div>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </CardContent>
              </Card>

              {/* Top Athletes (Staff Only; No Health or Readiness Data) */}
              {isStaff && (
                <Card>
                  <CardHeader className="border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <Award className="h-4 w-4 text-indigo-600" />
                        Top Athletes (Top 5)
                      </CardTitle>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Ranked by Attendance % ({dateRange === 'all' ? 'All time' : dateRange})
                      </p>
                    </div>
                  </CardHeader>
                  <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800 text-xs">
                    {detailData.topAthletes.length === 0 ? (
                      <div className="p-5 text-center text-slate-500">
                        No marked attendance records in this date range.
                      </div>
                    ) : (
                      detailData.topAthletes.map((row, index) => (
                        <div
                          key={row.id}
                          className="flex items-center justify-between px-4 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono text-[11px] text-slate-400 w-4">
                              #{index + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => openAthleteProfile(row.id)}
                              className="font-medium text-slate-900 hover:text-indigo-600 truncate dark:text-slate-100 dark:hover:text-indigo-400 cursor-pointer"
                            >
                              {row.name}
                            </button>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0 ml-2">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {row.attendancePct}% Att
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {row.engagementPct !== null ? `${row.engagementPct}% Eng` : '— Eng'}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Roster Testing & Performance Analysis (Stage 3) */}
            {isStaff && selectedPerfTest && rosterPerfAnalysis && (
              <Card>
                <CardHeader className="border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Trophy className="h-4 w-4 text-indigo-600" />
                      Roster Testing &amp; Rankings (Last 12 Months)
                    </CardTitle>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Tested: <strong className="font-mono tabular-nums">{rosterPerfAnalysis.testedCount}</strong> of{' '}
                      <strong className="font-mono tabular-nums">{rosterPerfAnalysis.totalCount}</strong> members · Grouped by comparable version and method
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={selectedPerfTest.id}
                      onChange={(e) => setPerfTestId(e.target.value)}
                      aria-label="Select performance test"
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      {availablePerfTests.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.unit || t.type})
                        </option>
                      ))}
                    </select>
                    {canViewLibrary(activeRole) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openLibraryRankings({
                            rosterId: selectedRoster.id,
                            testId: selectedPerfTest.id,
                          })
                        }
                      >
                        <Trophy className="h-3.5 w-3.5" />
                        <span>Open rankings</span>
                      </Button>
                    )}
                    {isAdmin && (
                      <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedRoster.athleteRosterRankingEnabled)}
                          onChange={(e) => {
                            const out = setRosterAthleteRanking(
                              selectedRoster.id,
                              e.target.checked
                            );
                            if (!out.ok) showErrorToast(out.error ?? 'Failed');
                            else
                              showActionToast(
                                e.target.checked
                                  ? 'Athlete roster rankings enabled'
                                  : 'Athlete roster rankings disabled'
                              );
                          }}
                        />
                        <span>Visible to athletes</span>
                      </label>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="pt-4 space-y-4 text-xs">
                  {rosterPerfAnalysis.streams.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-slate-500 dark:border-slate-800">
                      No published {selectedPerfTest.name} results in the last 12 months for this roster.
                    </div>
                  ) : (
                    rosterPerfAnalysis.streams.map((stream) => (
                      <div
                        key={stream.streamKey}
                        className="rounded-xl border border-slate-200 p-3.5 space-y-3 dark:border-slate-800"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            Comparable stream: {stream.label}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {stream.rows.length} athlete(s)
                          </span>
                        </div>

                        {stream.top5ByGender.map((gGroup) => (
                          <div
                            key={gGroup.gender}
                            className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 space-y-2 dark:border-slate-800 dark:bg-slate-800/30"
                          >
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              Top 5 ({gGroup.gender} · session results only)
                            </div>
                            {gGroup.blockedReason ? (
                              <div className="text-[11px] text-slate-500">{gGroup.blockedReason}</div>
                            ) : (
                              <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                                {gGroup.rankedRows.map((rk) => (
                                  <div
                                    key={rk.athlete.id}
                                    className="flex items-center justify-between py-1.5"
                                  >
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono text-[11px] text-slate-400 w-5">
                                        #{rk.position}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => openAthleteProfile(rk.athlete.id)}
                                        className="font-medium hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                      >
                                        {rk.athlete.name}
                                      </button>
                                    </div>
                                    <div className="font-mono tabular-nums">
                                      <span className="font-semibold">{rk.valueDisplay}</span>{' '}
                                      <span className="text-[11px] text-slate-400">
                                        ({formatShortMonDate(rk.date)})
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}

                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                              <tr>
                                <th className="py-1.5 pr-3">Athlete</th>
                                <th className="py-1.5 pr-3 text-right">Latest Value</th>
                                <th className="py-1.5 pr-3">Date</th>
                                <th className="py-1.5 pr-3">Benchmark</th>
                                <th className="py-1.5">Origin</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {stream.rows.map((row) => (
                                <tr key={row.athlete.id}>
                                  <td className="py-1.5 pr-3 font-medium">
                                    <button
                                      type="button"
                                      onClick={() => openAthleteProfile(row.athlete.id)}
                                      className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                    >
                                      {row.athlete.name}
                                    </button>
                                  </td>
                                  <td className="py-1.5 pr-3 text-right font-mono font-semibold tabular-nums">
                                    {row.valueDisplay}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono text-slate-500">
                                    {formatShortMonDate(row.date)}
                                  </td>
                                  <td className="py-1.5 pr-3">{row.benchmarkLevel}</td>
                                  <td className="py-1.5 text-slate-500">
                                    {row.isImported ? 'Imported' : 'Session'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            )}

            {/* Roster Sessions in Upcoming / Ongoing / Completed Tabs */}
            <Card>
              <CardHeader className="border-b border-slate-100 dark:border-slate-800">
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-indigo-600" />
                  Allotted Sessions
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <Tabs defaultValue="upcoming">
                  <TabsList>
                    <TabsTrigger value="upcoming">
                      Upcoming ({detailData.upcoming.length})
                    </TabsTrigger>
                    <TabsTrigger value="ongoing">
                      Ongoing ({detailData.ongoing.length})
                    </TabsTrigger>
                    <TabsTrigger value="completed">
                      Completed ({detailData.completed.length})
                    </TabsTrigger>
                  </TabsList>

                  {(
                    [
                      { key: 'upcoming', list: detailData.upcoming, empty: 'No upcoming sessions allotted to this roster.' },
                      { key: 'ongoing', list: detailData.ongoing, empty: 'No ongoing sessions right now.' },
                      { key: 'completed', list: detailData.completed, empty: 'No completed sessions recorded for this roster.' },
                    ] as const
                  ).map((tab) => (
                    <TabsContent key={tab.key} value={tab.key}>
                      {tab.list.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800">
                          {tab.empty}
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800 text-xs">
                          {tab.list.map((s) => {
                            const lc = deriveSessionLifecycle(s, demoClock);
                            const venue = venues.find((v) => v.id === s.venueId);
                            const supNames = getSessionSupervisorIds(s)
                              .map((id) => users.find((u) => u.id === id)?.name)
                              .filter(Boolean)
                              .join(', ');
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => setDrawerSessionId(s.id)}
                                className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                              >
                                <div className="space-y-0.5 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                                      {s.title}
                                    </span>
                                    <SessionLifecycleBadge lifecycle={lc} outcome={s.outcome} />
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {s.type} · {venue?.name ?? 'Venue'} · {supNames || 'Staff'}
                                  </div>
                                </div>
                                <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                                  {formatShortDate(s.date)} · {s.startTime}–{s.endTime}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </TabsContent>
                  ))}
                </Tabs>
              </CardContent>
            </Card>
          </div>
        ) : (
          /* Rosters Grid View */
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Centre Rosters ({rosters.length})</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isAdmin
                    ? 'Click any roster to inspect members, allotted sessions, and edit or delete squads.'
                    : isTeamManager
                    ? 'Click a roster to manage athlete membership and view allotted sessions.'
                    : 'Click any roster to view members, sessions, and squad attendance.'}
                </p>
              </div>
              {isAdmin && (
                <Button size="sm" onClick={openCreateModal}>
                  <Plus className="h-3.5 w-3.5" />
                  Create Roster
                </Button>
              )}
            </div>

            {rosters.length === 0 ? (
              <EmptyState
                title="No rosters created"
                description="Create a roster by selecting a sport, gender, coach, team manager, and eligible athletes."
                ctaLabel={isAdmin ? 'Create Roster' : undefined}
                onCta={isAdmin ? openCreateModal : undefined}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {rosters.map((r) => {
                  const rAthletes = athletes.filter((a) => r.athleteIds.includes(a.id));
                  const rCoaches = users
                    .filter((u) => r.coachIds.includes(u.id))
                    .map((u) => u.name);
                  const rManagers = users
                    .filter((u) => r.teamManagerIds.includes(u.id))
                    .map((u) => u.name);

                  const fitCount = rAthletes.filter((a) => a.availability === 'Fit').length;
                  const restrictedCount = rAthletes.filter(
                    (a) => a.availability === 'Restricted'
                  ).length;
                  const unfitCount = rAthletes.filter((a) => a.availability === 'Unfit').length;

                  return (
                    <Card
                      key={r.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedRosterId(r.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedRosterId(r.id);
                        }
                      }}
                      className="cursor-pointer transition-colors hover:border-indigo-400 hover:bg-slate-50/40 dark:hover:border-indigo-700 dark:hover:bg-slate-800/30 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
                        <div className="space-y-1 min-w-0">
                          <CardTitle className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-indigo-600 shrink-0" />
                            <span className="truncate">{r.name}</span>
                          </CardTitle>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {r.sport} · {r.gender} · {rAthletes.length}{' '}
                            {rAthletes.length === 1 ? 'member' : 'members'}
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="pt-3.5 space-y-3 text-xs">
                        <div className="space-y-1 text-slate-600 dark:text-slate-300">
                          <div className="truncate">
                            <span className="text-slate-400">Coach: </span>
                            {rCoaches.join(', ') || '—'}
                          </div>
                          <div className="truncate">
                            <span className="text-slate-400">Team Manager: </span>
                            {rManagers.join(', ') || '—'}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono tabular-nums">
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 py-1.5 dark:border-emerald-900 dark:bg-emerald-950/30">
                            <div className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                              {fitCount}
                            </div>
                            <div className="text-[10px] font-sans text-emerald-700 dark:text-emerald-400">
                              Fit
                            </div>
                          </div>
                          <div className="rounded-lg border border-amber-200 bg-amber-50/60 py-1.5 dark:border-amber-900 dark:bg-amber-950/30">
                            <div className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                              {restrictedCount}
                            </div>
                            <div className="text-[10px] font-sans text-amber-700 dark:text-amber-400">
                              Restricted
                            </div>
                          </div>
                          <div className="rounded-lg border border-rose-200 bg-rose-50/60 py-1.5 dark:border-rose-900 dark:bg-rose-950/30">
                            <div className="text-sm font-semibold text-rose-800 dark:text-rose-300">
                              {unfitCount}
                            </div>
                            <div className="text-[10px] font-sans text-rose-700 dark:text-rose-400">
                              Unfit
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Create Roster Modal (Admin Only) */}
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create Roster</DialogTitle>
              <DialogDescription>
                Assign sport, gender, coach(es), team manager, and initial squad members.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!createName.trim()) {
                  showErrorToast('Enter a roster name');
                  return;
                }
                if (createCoachIds.length === 0) {
                  showErrorToast('Select at least one Coach');
                  return;
                }
                if (!createManagerId) {
                  showErrorToast('Select a Team Manager');
                  return;
                }
                createRoster({
                  name: createName.trim(),
                  sport: createSport,
                  gender: createGender,
                  coachIds: createCoachIds,
                  teamManagerId: createManagerId,
                  athleteIds: createMemberIds,
                });
                setCreateOpen(false);
                showActionToast(`Created roster "${createName.trim()}"`);
              }}
              className="space-y-4 text-xs"
            >
              <div className="space-y-1">
                <label className="font-medium">Roster Name</label>
                <input
                  required
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="e.g., Hockey Women's Squad"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="font-medium">Sport</label>
                  <select
                    value={createSport}
                    onChange={(e) => {
                      const nextSport = e.target.value as RosterSport;
                      setCreateSport(nextSport);
                      setCreateMemberIds([]);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {ROSTER_SPORTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-medium block">Gender</label>
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    {(['Male', 'Female'] as const).map((g) => (
                      <label
                        key={g}
                        className={cn(
                          'flex items-center justify-center gap-2 rounded-lg border px-3 py-2 cursor-pointer font-medium',
                          createGender === g
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : 'border-slate-200 dark:border-slate-700'
                        )}
                      >
                        <input
                          type="radio"
                          name="create-roster-gender"
                          checked={createGender === g}
                          onChange={() => {
                            setCreateGender(g);
                            setCreateMemberIds([]);
                          }}
                        />
                        <span>{g}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-medium">Coach (required, select 1 or more)</label>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {coaches.map((c) => (
                    <label
                      key={c.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={createCoachIds.includes(c.id)}
                        onChange={() =>
                          setCreateCoachIds((prev) =>
                            prev.includes(c.id)
                              ? prev.filter((id) => id !== c.id)
                              : [...prev, c.id]
                          )
                        }
                      />
                      <span>{c.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-medium">Team Manager (required, 1)</label>
                <select
                  required
                  value={createManagerId}
                  onChange={(e) => setCreateManagerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-medium">
                  Add Members ({createSport} · {createGender})
                </label>
                <div className="max-h-44 overflow-y-auto space-y-1.5 rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                  {eligibleCreateAthletes.length === 0 ? (
                    <div className="py-4 text-center text-slate-500">
                      No {createGender.toLowerCase()} {createSport} athletes currently registered.
                    </div>
                  ) : (
                    eligibleCreateAthletes.map((a) => (
                      <label
                        key={a.id}
                        className="flex items-center justify-between rounded-md px-2.5 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={createMemberIds.includes(a.id)}
                            onChange={() =>
                              setCreateMemberIds((prev) =>
                                prev.includes(a.id)
                                  ? prev.filter((id) => id !== a.id)
                                  : [...prev, a.id]
                              )
                            }
                          />
                          <span className="font-medium">{a.name}</span>
                        </span>
                        <span className="text-slate-400">
                          {a.sport} · {a.gender}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  Create Roster
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Edit Roster Modal (Admin Only) */}
        <Dialog open={Boolean(editTarget)} onOpenChange={(o) => !o && setEditTarget(null)}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Edit Roster · {editTarget?.name}</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!editTarget) return;
                if (!editName.trim()) {
                  showErrorToast('Enter a roster name');
                  return;
                }
                if (editCoachIds.length === 0) {
                  showErrorToast('Select at least one Coach');
                  return;
                }
                if (!editManagerId) {
                  showErrorToast('Select a Team Manager');
                  return;
                }
                updateRoster(editTarget.id, {
                  name: editName.trim(),
                  sport: editSport,
                  gender: editGender,
                  coachIds: editCoachIds,
                  teamManagerIds: [editManagerId],
                  athleteIds: editMemberIds,
                });
                setEditTarget(null);
                showActionToast('Roster updated');
              }}
              className="space-y-4 text-xs"
            >
              <div className="space-y-1">
                <label className="font-medium">Roster Name</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <label className="font-medium">Sport</label>
                    {editRosterHasSessions && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 cursor-help">
                            <Lock className="h-3 w-3" />
                            Locked
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          Sport and gender are locked once this roster has at least one allotted session.
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                  <select
                    disabled={editRosterHasSessions}
                    value={editSport}
                    onChange={(e) => {
                      setEditSport(e.target.value as RosterSport);
                      setEditMemberIds([]);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {ROSTER_SPORTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <label className="font-medium">Gender</label>
                    {editRosterHasSessions && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 cursor-help">
                            <Lock className="h-3 w-3" />
                            Locked
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          Sport and gender are locked once this roster has at least one allotted session.
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    {(['Male', 'Female'] as const).map((g) => (
                      <label
                        key={g}
                        className={cn(
                          'flex items-center justify-center gap-2 rounded-lg border px-3 py-2 font-medium',
                          editRosterHasSessions ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer',
                          editGender === g
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : 'border-slate-200 dark:border-slate-700'
                        )}
                      >
                        <input
                          type="radio"
                          name="edit-roster-gender"
                          disabled={editRosterHasSessions}
                          checked={editGender === g}
                          onChange={() => {
                            setEditGender(g);
                            setEditMemberIds([]);
                          }}
                        />
                        <span>{g}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-medium">Coach (required, 1 or more)</label>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {coaches.map((c) => (
                    <label
                      key={c.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={editCoachIds.includes(c.id)}
                        onChange={() =>
                          setEditCoachIds((prev) =>
                            prev.includes(c.id)
                              ? prev.filter((id) => id !== c.id)
                              : [...prev, c.id]
                          )
                        }
                      />
                      <span>{c.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-medium">Team Manager (required, 1)</label>
                <select
                  required
                  value={editManagerId}
                  onChange={(e) => setEditManagerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-medium">
                  Members ({editSport} · {editGender})
                </label>
                <div className="max-h-44 overflow-y-auto space-y-1.5 rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                  {eligibleEditAthletes.length === 0 ? (
                    <div className="py-4 text-center text-slate-500">
                      No {editGender.toLowerCase()} {editSport} athletes available.
                    </div>
                  ) : (
                    eligibleEditAthletes.map((a) => (
                      <label
                        key={a.id}
                        className="flex items-center justify-between rounded-md px-2.5 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={editMemberIds.includes(a.id)}
                            onChange={() =>
                              setEditMemberIds((prev) =>
                                prev.includes(a.id)
                                  ? prev.filter((id) => id !== a.id)
                                  : [...prev, a.id]
                              )
                            }
                          />
                          <span className="font-medium">{a.name}</span>
                        </span>
                        <span className="text-slate-400">
                          {a.sport} · {a.gender}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  Save Changes
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Manage Members Modal (Admin or assigned Team Manager) */}
        <Dialog open={Boolean(manageRosterId)} onOpenChange={(o) => !o && setManageRosterId(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                Manage Members · {manageTargetRoster?.name}
              </DialogTitle>
              <DialogDescription>
                Filtered to {manageTargetRoster?.gender} {manageTargetRoster?.sport} athletes.
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-72 overflow-y-auto space-y-1.5 text-xs">
              {manageEligibleAthletes.length === 0 ? (
                <div className="py-6 text-center text-slate-500">
                  No {manageTargetRoster?.gender.toLowerCase()} {manageTargetRoster?.sport} athletes available.
                </div>
              ) : (
                manageEligibleAthletes.map((a) => (
                  <label
                    key={a.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={memberDraft.includes(a.id)}
                        onChange={() =>
                          setMemberDraft((prev) =>
                            prev.includes(a.id)
                              ? prev.filter((x) => x !== a.id)
                              : [...prev, a.id]
                          )
                        }
                      />
                      <span className="font-medium">{a.name}</span>
                    </span>
                    <span className="text-slate-400">
                      {a.sport} · {a.gender}
                    </span>
                  </label>
                ))
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setManageRosterId(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!manageRosterId) return;
                  updateRosterMembers(manageRosterId, memberDraft);
                  setManageRosterId(null);
                  showActionToast('Roster members updated');
                }}
              >
                Save Members
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Roster Confirmation Dialog (Admin Only) */}
        <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Delete Roster · {deleteTarget?.name}</DialogTitle>
              <DialogDescription>
                This roster will be removed from all lists and filters. Past sessions keep the roster name on record.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Upcoming sessions this roster will be removed from ({deleteUpcomingSessions.length}):
                </div>
                {deleteUpcomingSessions.length === 0 ? (
                  <p className="text-slate-500">No upcoming sessions allotted.</p>
                ) : (
                  <ul className="space-y-1 max-h-40 overflow-y-auto">
                    {deleteUpcomingSessions.map((s) => (
                      <li key={s.id} className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                        <span className="truncate pr-2">{s.title}</span>
                        <span className="font-mono text-[11px] text-slate-400 shrink-0">
                          {s.date} · {s.startTime}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    if (!deleteTarget) return;
                    const deletedName = deleteTarget.name;
                    deleteRoster(deleteTarget.id);
                    setDeleteTarget(null);
                    setSelectedRosterId(null);
                    showActionToast(`Deleted roster "${deletedName}"`);
                  }}
                >
                  Confirm Delete
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog
          open={Boolean(clearOtherAth)}
          onOpenChange={(o) => {
            if (!o) {
              setClearOtherAth(null);
              setClearOtherReason('');
            }
          }}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Clear Non-Medical Unfit · {clearOtherAth?.name}</DialogTitle>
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
                  placeholder="e.g., Travel delay resolved"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setClearOtherAth(null);
                    setClearOtherReason('');
                  }}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    if (!clearOtherAth) return;
                    if (!clearOtherReason.trim()) {
                      showErrorToast('Enter a reason to clear this status');
                      return;
                    }
                    const res = clearOtherUnfit(clearOtherAth.id, clearOtherReason.trim());
                    if (!res.ok) {
                      showErrorToast(res.error ?? 'Could not clear status');
                      return;
                    }
                    showActionToast(`${clearOtherAth.name} set to Fit`);
                    setClearOtherAth(null);
                    setClearOtherReason('');
                  }}
                >
                  Set Fit
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        <SessionDrawer sessionId={drawerSessionId} onClose={() => setDrawerSessionId(null)} />
        <MarkAvailabilityModal athlete={markAth} onClose={() => setMarkAth(null)} />
      </div>
    </TooltipProvider>
  );
}

export function VenuesPage() {
  const { venues, sessions, activeRole, createVenue, updateVenue } = useAmsStore();
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Venue | null>(null);
  const [name, setName] = useState('');
  const [centre, setCentre] = useState('');
  const [notes, setNotes] = useState('');

  const isAdmin = activeRole === 'Admin';

  const openCreate = () => {
    setEditTarget(null);
    setName('');
    setCentre('');
    setNotes('');
    setCreateOpen(true);
  };

  const openEdit = (v: Venue) => {
    setEditTarget(v);
    setName(v.name);
    setCentre(v.centre ?? '');
    setNotes(v.notes ?? '');
    setCreateOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold">Centre Venues ({venues.length})</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Training venues, centre locations, and active schedule volume.
          </p>
        </div>
        {isAdmin && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" />
            Add Venue
          </Button>
        )}
      </div>

      {venues.length === 0 ? (
        <EmptyState
          title="No venues added"
          description="Add training venues to schedule sessions across the centre."
          ctaLabel={isAdmin ? 'Add Venue' : undefined}
          onCta={isAdmin ? openCreate : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {venues.map((v) => {
            const bookedCount = getPublicSessions(sessions).filter(
              (s) => s.venueId === v.id && s.explicitState !== 'Cancelled'
            ).length;
            return (
              <Card key={v.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-indigo-600 shrink-0" />
                    <span className="truncate">{v.name}</span>
                  </CardTitle>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      aria-label={`Edit ${v.name}`}
                      className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {v.centre && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Centre</span>
                      <span className="font-medium text-right">{v.centre}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Scheduled blocks</span>
                    <span className="font-mono tabular-nums">{bookedCount}</span>
                  </div>
                  {v.notes && <p className="pt-1 text-slate-500 dark:text-slate-400">{v.notes}</p>}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editTarget ? 'Edit Venue' : 'Add Venue'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) {
                showErrorToast('Enter a venue name');
                return;
              }
              if (editTarget) {
                updateVenue(editTarget.id, {
                  name: name.trim(),
                  centre,
                  notes,
                });
                showActionToast('Venue updated');
              } else {
                createVenue({
                  name: name.trim(),
                  centre,
                  notes,
                });
                showActionToast('Venue created');
              }
              setCreateOpen(false);
            }}
            className="space-y-3 text-xs"
          >
            <div className="space-y-1">
              <label className="font-medium">Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Venue name"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium">Centre (optional)</label>
              <input
                value={centre}
                onChange={(e) => setCentre(e.target.value)}
                placeholder="e.g., Apex HPC Main"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Surface, equipment, or booking notes..."
                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                {editTarget ? 'Save Changes' : 'Add Venue'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
