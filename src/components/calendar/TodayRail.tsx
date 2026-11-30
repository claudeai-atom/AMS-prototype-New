import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Clock,
  HeartPulse,
  Lock,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import { useState } from 'react';
import {
  DEMO_THRESHOLDS,
  getCaseDisplayStage,
  getInactionAlerts,
  hasCaseOwner,
  isCaseMedicNeeded,
  isCaseOpen,
  isCaseReviewOverdue,
  isInCaseCareTeam,
} from '../../lib/caseRules';
import { computeAthleteMonitoring } from '../../lib/monitoring';
import {
  canAssignPrivateSupervisor,
  canMarkSessionAttendance,
  canViewSessionDetails,
  countUnmarkedInSession,
  filterEligibleSupervisors,
  formatAthleteNamesCompact,
  getPublicSessions,
  getSessionSupervisorIds,
  isAthleteActiveInSession,
  isSessionCollectingLoad,
  isSessionPrivate,
  sessionsOverlap,
} from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { deriveSessionLifecycle, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { AthleteStatusLine, CasePriorityBadge } from '../ui/status-badge';

export function TodayRail() {
  const {
    activeRole,
    activeUserId,
    demoClock,
    sessions,
    athletes,
    rosters,
    venues,
    users,
    cases,
    hooperEntries,
    acknowledgements,
    openSession,
    openCase,
    openAthleteProfile,
    setNav,
    nudgeSupervisor,
    approveLeaveRecord,
    markAllPresent,
    toggleOnDuty,
    assignPrivateSupervisor,
    claimCase,
  } = useAmsStore();

  const [assignDrafts, setAssignDrafts] = useState<Record<string, string>>({});

  const { date: today } = parseClock(demoClock);
  const activeUser = users.find((u) => u.id === activeUserId)!;
  const todaysPublicSessions = getPublicSessions(sessions)
    .filter((s) => s.date === today)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  // Admin Rail
  if (activeRole === 'Admin') {
    const publicSessions = getPublicSessions(sessions);
    const unmarkedCompleted = publicSessions
      .filter((s) => {
        const lc = deriveSessionLifecycle(s, demoClock);
        if (lc !== 'Completed' || s.outcome === 'Not Conducted') return false;
        return s.athleteIds.some(
          (aid) =>
            !s.attendance[aid]?.addedInError &&
            (s.attendance[aid]?.status ?? 'Not Marked') === 'Not Marked'
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const unassignedPrivate = sessions.filter(
      (s) =>
        canAssignPrivateSupervisor(s, activeRole) &&
        s.explicitState !== 'Cancelled'
    );

    const unclaimedCount = cases.filter(
      (c) => c.status === 'Awaiting review' && !hasCaseOwner(c) && !c.reportedInError
    ).length;

    const pendingLeaves: Array<{
      sessionId: string;
      sessionTitle: string;
      athleteId: string;
      athleteName: string;
      date: string;
    }> = [];
    for (const s of publicSessions) {
      for (const aid of s.athleteIds) {
        if (!s.attendance[aid]?.addedInError && s.attendance[aid]?.status === 'Leave') {
          const ath = athletes.find((a) => a.id === aid);
          pendingLeaves.push({
            sessionId: s.id,
            sessionTitle: s.title,
            athleteId: aid,
            athleteName: ath?.name ?? aid,
            date: s.date,
          });
        }
      }
    }

    return (
      <div className="space-y-3">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-1 dark:text-slate-400">
          Today · Admin
        </div>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">Today&apos;s Sessions</CardTitle>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {todaysPublicSessions.length}
            </span>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {todaysPublicSessions.slice(0, 4).map((s) => (
              <button
                key={s.id}
                onClick={() => openSession(s.id)}
                className="flex w-full items-center justify-between rounded-lg border border-slate-100 px-2.5 py-2 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60 cursor-pointer"
              >
                <span className="truncate font-medium">{s.title}</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0 ml-2">
                  {s.startTime}
                </span>
              </button>
            ))}
          </CardContent>
        </Card>

        {unassignedPrivate.length > 0 && (
          <Card className="border-amber-200 dark:border-amber-900/70">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-slate-500" />
                Unassigned Private ({unassignedPrivate.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {unassignedPrivate.map((s) => {
                const eligible = filterEligibleSupervisors(users, s.type, true).filter(
                  (u) => u.id !== activeUserId
                );
                const selectedSup = assignDrafts[s.id] ?? eligible[0]?.id ?? '';
                return (
                  <div
                    key={s.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div>
                      <div className="flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                        <Lock className="h-3 w-3 text-slate-400" />
                        <span>Unavailable</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {formatAthleteNamesCompact(s.athleteIds, athletes)} · {s.date} {s.startTime}–{s.endTime}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={selectedSup}
                        onChange={(e) =>
                          setAssignDrafts((d) => ({ ...d, [s.id]: e.target.value }))
                        }
                        className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                      >
                        {eligible.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                      <Button
                        size="sm"
                        className="h-7 px-2 text-[11px] shrink-0"
                        onClick={() => {
                          if (!selectedSup) {
                            showErrorToast('Select an eligible Psychologist');
                            return;
                          }
                          const clash = sessions.some(
                            (other) =>
                              other.id !== s.id &&
                              other.explicitState !== 'Cancelled' &&
                              other.date === s.date &&
                              getSessionSupervisorIds(other).includes(selectedSup) &&
                              sessionsOverlap(s.startTime, s.endTime, other.startTime, other.endTime)
                          );
                          if (clash) {
                            showErrorToast('Psychologist is double-booked at that time');
                            return;
                          }
                          assignPrivateSupervisor(s.id, selectedSup, 'Psychologist');
                          showActionToast('Assigned Psychologist to private session');
                        }}
                      >
                        Assign
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">
              Unmarked Completed ({unmarkedCompleted.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs max-h-64 overflow-y-auto">
            {unmarkedCompleted.map((s) => {
              const supId = getSessionSupervisorIds(s)[0];
              const sup = users.find((u) => u.id === supId);
              const unmarked = s.athleteIds.filter(
                (aid) =>
                  !s.attendance[aid]?.addedInError &&
                  (s.attendance[aid]?.status ?? 'Not Marked') === 'Not Marked'
              ).length;
              return (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <button
                      onClick={() => openSession(s.id)}
                      className="truncate font-medium block text-left hover:text-indigo-600 cursor-pointer"
                    >
                      {s.title}
                    </button>
                    <div className="text-[11px] text-slate-500">
                      {sup?.name ?? 'Unassigned'} · {s.date} · {unmarked} unmarked
                      {s.nudgeSentAt ? ` · Reminded ${s.nudgeSentAt.slice(11, 16)}` : ''}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px] shrink-0"
                    onClick={() => {
                      nudgeSupervisor(s.id);
                      showActionToast(`Sent reminder to ${sup?.name ?? 'supervisor'}`, false);
                    }}
                  >
                    <BellRing className="h-3 w-3" />
                    Remind
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">Unclaimed Cases (Count Only)</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-400">
              Awaiting clinical claim
            </span>
            <span className="font-mono text-base font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              {unclaimedCount}
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">
              Leave Awaiting Approval ({pendingLeaves.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {pendingLeaves.length === 0 ? (
              <p className="text-slate-500">All leave records resolved.</p>
            ) : (
              pendingLeaves.slice(0, 3).map((l) => (
                <div
                  key={`${l.sessionId}-${l.athleteId}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{l.athleteName}</div>
                    <div className="text-[11px] text-slate-500 truncate">{l.date}</div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => {
                      approveLeaveRecord(l.sessionId, l.athleteId);
                      showActionToast(`Approved leave for ${l.athleteName}`);
                    }}
                  >
                    Approve
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Coach Rail
  if (activeRole === 'Coach') {
    const myRosters = rosters.filter((r) => r.coachIds.includes(activeUserId));
    const myRosterIds = new Set(myRosters.map((r) => r.id));
    const myAthletes = athletes.filter(
      (a) => a.status !== 'Deactivated' && myRosterIds.has(a.rosterId)
    );
    const mySessionsToday = todaysPublicSessions.filter(
      (s) =>
        (getSessionSupervisorIds(s).includes(activeUserId) && s.supervisorRole === 'Coach') ||
        myRosterIds.has(s.rosterId)
    );

    const needingLook = myAthletes.filter((a) => {
      if (a.availability === 'Unfit') return false;
      const mon = computeAthleteMonitoring(a, hooperEntries, sessions, demoClock);
      const isAcked = acknowledgements.some((k) => k.athleteId === a.id && k.date === today);
      return (
        !isAcked &&
        (mon.statusVsBaseline === 'Deviating' || mon.statusVsBaseline === 'Marked deviation')
      );
    });

    const rpeMissingSessions = mySessionsToday.filter(
      (s) =>
        isSessionCollectingLoad(s) &&
        deriveSessionLifecycle(s, demoClock) === 'Completed' &&
        s.outcome !== 'Not Conducted' &&
        s.athleteIds.some(
          (aid) =>
            !s.attendance[aid]?.addedInError &&
            s.attendance[aid]?.status === 'Present' &&
            typeof s.attendance[aid]?.rpe !== 'number'
        )
    );

    return (
      <div className="space-y-3">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-1 dark:text-slate-400">
          Today · Coach
        </div>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">
              Today&apos;s Sessions ({mySessionsToday.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {mySessionsToday.map((s) => {
              const canMark = canMarkSessionAttendance(s, activeUser, activeRole, demoClock);
              return (
                <div
                  key={s.id}
                  className="rounded-lg border border-slate-100 p-2.5 space-y-2 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => openSession(s.id)}
                      className="font-medium text-left hover:text-indigo-600 truncate cursor-pointer"
                    >
                      {s.title}
                    </button>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">
                      {s.startTime}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] px-2"
                      onClick={() => openSession(s.id)}
                    >
                      {canMark ? 'Mark attendance' : 'Open session'}
                    </Button>
                    {canMark && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-7 text-[11px] px-2"
                        onClick={() => {
                          markAllPresent(s.id);
                          showActionToast('Marked Not Marked rows Present');
                        }}
                      >
                        All Present
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">
              Athletes Needing a Look ({needingLook.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {needingLook.length === 0 ? (
              <p className="text-slate-500">All deviating athletes acknowledged.</p>
            ) : (
              needingLook.map((a) => (
                <div key={a.id} className="flex items-center justify-between">
                  <span className="font-medium">{a.name}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => setNav('readiness')}
                  >
                    Review
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">
              Roster Status Alerts ({myAthletes.filter((a) => a.availability !== 'Fit').length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {myAthletes.filter((a) => a.availability !== 'Fit').length === 0 ? (
              <p className="text-slate-500">All roster athletes are Fit.</p>
            ) : (
              myAthletes
                .filter((a) => a.availability !== 'Fit')
                .map((a) => {
                  const affectedToday = mySessionsToday.filter(
                    (s) =>
                      s.athleteIds.includes(a.id) &&
                      !s.attendance[a.id]?.addedInError &&
                      s.explicitState !== 'Cancelled'
                  );
                  return (
                    <div
                      key={a.id}
                      className="rounded-lg border border-slate-100 p-2 space-y-1.5 dark:border-slate-800"
                    >
                      <button
                        type="button"
                        onClick={() => openAthleteProfile(a.id)}
                        className="font-medium text-left hover:text-indigo-600 cursor-pointer block"
                      >
                        {a.name}
                      </button>
                      <AthleteStatusLine
                        athlete={a}
                        cases={cases}
                        today={today}
                        compact
                      />
                      {affectedToday.length > 0 && (
                        <div className="text-[11px] text-slate-500">
                          Today: {affectedToday.map((s) => `${s.startTime} ${s.title}`).join(', ')}
                        </div>
                      )}
                    </div>
                  );
                })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">Pending Tasks</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-400">
                Sessions missing Staff-rated load
              </span>
              <button
                onClick={() => setNav('rpe')}
                className="font-mono font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
              >
                {rpeMissingSessions.length}
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Specialist Staff Today Rail (Today's sessions + Unmarked attendance)
  if (
    activeRole === 'S&C Coach' ||
    activeRole === 'Psychologist' ||
    activeRole === 'Performance Analyst' ||
    activeRole === 'Biomechanist' ||
    activeRole === 'Nutritionist'
  ) {
    const myAuthorizedToday = sessions
      .filter(
        (s) =>
          s.date === today &&
          s.explicitState !== 'Cancelled' &&
          canViewSessionDetails(s, activeUser, activeRole) &&
          ((getSessionSupervisorIds(s).includes(activeUserId) &&
            s.supervisorRole === activeRole) ||
            (s.createdById === activeUserId && s.createdByRole === activeRole))
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    const unmarkedSessions = sessions
      .filter(
        (s) =>
          canViewSessionDetails(s, activeUser, activeRole) &&
          getSessionSupervisorIds(s).includes(activeUserId) &&
          s.supervisorRole === activeRole &&
          countUnmarkedInSession(s, demoClock) > 0
      )
      .sort((a, b) => b.date.localeCompare(a.date));

    return (
      <div className="space-y-3">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-1 dark:text-slate-400">
          Today · {activeRole}
        </div>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">
              Today&apos;s Sessions ({myAuthorizedToday.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {myAuthorizedToday.length === 0 ? (
              <p className="text-slate-500">No sessions scheduled today.</p>
            ) : (
              myAuthorizedToday.map((s) => {
                const canMark = canMarkSessionAttendance(s, activeUser, activeRole, demoClock);
                const priv = isSessionPrivate(s);
                return (
                  <div
                    key={s.id}
                    className="rounded-lg border border-slate-100 p-2.5 space-y-1.5 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => openSession(s.id)}
                        className="font-medium text-left hover:text-indigo-600 truncate cursor-pointer flex items-center gap-1"
                      >
                        {priv && <Lock className="h-3 w-3 text-violet-600 shrink-0" />}
                        <span className="truncate">{s.title}</span>
                      </button>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {s.startTime}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {formatAthleteNamesCompact(s.athleteIds, athletes)}
                    </div>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] px-2"
                        onClick={() => openSession(s.id)}
                      >
                        {canMark ? 'Mark attendance' : 'Open session'}
                      </Button>
                      {canMark && countUnmarkedInSession(s, demoClock) > 0 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-7 text-[11px] px-2"
                          onClick={() => {
                            markAllPresent(s.id);
                            showActionToast('Marked Not Marked rows Present');
                          }}
                        >
                          All Present
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">
              Unmarked Attendance ({unmarkedSessions.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {unmarkedSessions.length === 0 ? (
              <p className="text-slate-500">All conducted sessions marked.</p>
            ) : (
              unmarkedSessions.slice(0, 5).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{s.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {s.date} · {countUnmarkedInSession(s, demoClock)} unmarked
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px] shrink-0"
                    onClick={() => openSession(s.id)}
                  >
                    Mark
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Athlete Rail
  if (activeRole === 'Athlete') {
    const ath = athletes.find((a) => a.id === activeUser.athleteId);
    const todayCheck = ath
      ? hooperEntries.find((h) => h.athleteId === ath.id && h.date === today)
      : undefined;
    const myNextSession = sessions.find(
      (s) =>
        ath &&
        isAthleteActiveInSession(s, ath.id) &&
        canViewSessionDetails(s, activeUser, activeRole) &&
        deriveSessionLifecycle(s, demoClock) !== 'Completed' &&
        deriveSessionLifecycle(s, demoClock) !== 'Cancelled'
    );
    const openCase = ath
      ? cases.find((c) => c.athleteId === ath.id && isCaseOpen(c))
      : undefined;

    return (
      <div className="space-y-3">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-1 dark:text-slate-400">
          Today · Athlete
        </div>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs flex items-center gap-1.5">
              <HeartPulse className="h-3.5 w-3.5 text-indigo-600" />
              Morning Check
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {todayCheck ? (
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  Done today · Hooper{' '}
                  {todayCheck.sleep +
                    todayCheck.stress +
                    todayCheck.fatigue +
                    todayCheck.soreness}
                  /28
                </span>
              </div>
            ) : (
              <>
                <p className="text-slate-600 dark:text-slate-400">
                  Not logged yet today (takes 30 seconds).
                </p>
                <Button size="sm" className="w-full" onClick={() => setNav('morning-check')}>
                  Complete Morning Check
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        {ath && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs">My Status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <AthleteStatusLine athlete={ath} cases={cases} today={today} compact />
              {openCase && (
                <div className="pt-1 text-slate-600 dark:text-slate-300">
                  {openCase.returnPlan
                    ? `Return Plan: Stage ${openCase.returnPlan.currentStageNumber} · Review ${openCase.returnPlan.reviewDate}`
                    : `Stage: ${getCaseDisplayStage(openCase)} · Review ${
                        openCase.nextReviewDate ?? openCase.followUpDate ?? 'Pending'
                      }`}
                </div>
              )}
              <Button
                size="sm"
                variant="outline"
                className="w-full"
                onClick={() => setNav('my-status')}
              >
                View My Status
              </Button>
            </CardContent>
          </Card>
        )}

        {myNextSession && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs">Next Session</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-xs">
              <div className="font-medium flex items-center gap-1">
                {isSessionPrivate(myNextSession) && (
                  <Lock className="h-3 w-3 text-slate-500 shrink-0" />
                )}
                <span>{myNextSession.title}</span>
              </div>
              <div className="text-slate-500 font-mono tabular-nums">
                {myNextSession.date} · {myNextSession.startTime}–{myNextSession.endTime}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  // Medic Rail
  if (activeRole === 'Medic') {
    const openCases = cases.filter((c) => isCaseOpen(c));
    const unclaimedCases = openCases.filter(
      (c) => c.status === 'Awaiting review' && !hasCaseOwner(c)
    );
    const urgentReports = openCases.filter((c) => c.priority === 'Urgent');
    const medicNeededCases = openCases.filter((c) => isCaseMedicNeeded(c, demoClock));
    const reviewOverdueCases = openCases.filter((c) => isCaseReviewOverdue(c, today));
    const inaction24hCases = openCases.filter(
      (c) => getInactionAlerts(c, demoClock).ownerInactionAlert
    );
    const returnRequests = openCases.filter((c) => c.athleteRequestedReturn);
    const reviewRequests = openCases.filter((c) => c.reviewRequestedByCoach);
    const followUpsDue = openCases.filter(
      (c) => (c.nextReviewDate || c.followUpDate) === today
    );
    const myTodaySessions = sessions.filter(
      (s) =>
        s.date === today &&
        canViewSessionDetails(s, activeUser, activeRole) &&
        getSessionSupervisorIds(s).includes(activeUserId) &&
        s.supervisorRole === 'Medic'
    );

    return (
      <div className="space-y-3">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-1 dark:text-slate-400">
          Today · Medic
        </div>

        <Card>
          <CardContent className="flex items-center justify-between py-3 text-xs">
            <span className="font-medium flex items-center gap-1.5">
              <Stethoscope className="h-3.5 w-3.5 text-indigo-600" />
              On-Duty Status
            </span>
            <Button
              size="sm"
              variant={activeUser.onDuty ? 'default' : 'outline'}
              className="h-7 text-[11px]"
              onClick={() => toggleOnDuty(activeUserId)}
            >
              {activeUser.onDuty ? 'On Duty' : 'Off Duty'}
            </Button>
          </CardContent>
        </Card>

        {myTodaySessions.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs">
                Today&apos;s Clinical Sessions ({myTodaySessions.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-xs">
              {myTodaySessions.map((s) => (
                <button
                  key={s.id}
                  onClick={() => openSession(s.id)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-100 px-2.5 py-2 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60 cursor-pointer"
                >
                  <span className="truncate font-medium">{s.title}</span>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0 ml-2">
                    {s.startTime}
                  </span>
                </button>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
              Urgent &amp; Unclaimed ({urgentReports.length + unclaimedCases.filter((u) => u.priority !== 'Urgent').length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {[
              ...urgentReports,
              ...unclaimedCases.filter((u) => u.priority !== 'Urgent'),
            ].slice(0, 5).map((c) => {
              const ath = athletes.find((a) => a.id === c.athleteId);
              const unclaimed = !hasCaseOwner(c);
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50/50 px-2.5 py-2 dark:border-rose-900 dark:bg-rose-950/30"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium truncate">{ath?.name}</span>
                      <CasePriorityBadge priority={c.priority} />
                    </div>
                    <div className="text-[11px] text-slate-600 truncate dark:text-slate-400">
                      {getCaseDisplayStage(c)}
                      {isCaseMedicNeeded(c, demoClock) ? ' · Medic needed' : ''}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={unclaimed ? 'default' : 'outline'}
                    className="h-7 px-2 text-[11px] shrink-0"
                    onClick={() => {
                      if (unclaimed) {
                        claimCase(c.id);
                        showActionToast(`Claimed case for ${ath?.name ?? 'athlete'}`);
                      }
                      openCase(c.id);
                    }}
                  >
                    {unclaimed ? 'Claim' : 'Open Case'}
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">Triage &amp; Queue Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Unclaimed pool</span>
              <span className="font-mono font-semibold">{unclaimedCases.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Medic needed</span>
              <span className="font-mono font-semibold text-rose-700 dark:text-rose-400">
                {medicNeededCases.length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Review overdue</span>
              <span className="font-mono font-semibold text-rose-700 dark:text-rose-400">
                {reviewOverdueCases.length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">
                Inaction &gt;24h ({DEMO_THRESHOLDS.label})
              </span>
              <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                {inaction24hCases.length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Return requests</span>
              <span className="font-mono font-semibold">{returnRequests.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Coach review requests</span>
              <span className="font-mono font-semibold">{reviewRequests.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Reviews due today</span>
              <span className="font-mono font-semibold">{followUpsDue.length}</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="w-full mt-1"
              onClick={() => setNav('inbox')}
            >
              Open Clinical Inbox
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Physiotherapist Rail
  if (activeRole === 'Physiotherapist') {
    const myCases = cases.filter(
      (c) =>
        isCaseOpen(c) &&
        ((!hasCaseOwner(c) && c.status === 'Awaiting review') ||
          isInCaseCareTeam(c, activeUserId, 'Physiotherapist'))
    );
    const pendingProposals = myCases
      .filter((c) => isInCaseCareTeam(c, activeUserId, 'Physiotherapist'))
      .flatMap((c) => (c.returnPlan?.proposals ?? []).filter((p) => p.status === 'Pending'));
    const concerns = myCases
      .filter((c) => isInCaseCareTeam(c, activeUserId, 'Physiotherapist'))
      .flatMap((c) => c.returnPlan?.concerns ?? []);
    const myTodaySessions = sessions.filter(
      (s) =>
        s.date === today &&
        canViewSessionDetails(s, activeUser, activeRole) &&
        getSessionSupervisorIds(s).includes(activeUserId) &&
        s.supervisorRole === 'Physiotherapist'
    );

    return (
      <div className="space-y-3">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-1 dark:text-slate-400">
          Today · Physio
        </div>

        {myTodaySessions.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs flex items-center gap-1.5">
                Today&apos;s Rehab Sessions ({myTodaySessions.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {myTodaySessions.map((s) => (
                <button
                  key={s.id}
                  onClick={() => openSession(s.id)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-100 p-2 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{s.title}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {formatAthleteNamesCompact(s.athleteIds, athletes)}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0 ml-2">
                    {s.startTime}
                  </span>
                </button>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs flex items-center gap-1.5">
              <ClipboardList className="h-3.5 w-3.5 text-indigo-600" />
              Care Team &amp; Pool ({myCases.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {myCases.map((c) => {
              const ath = athletes.find((a) => a.id === c.athleteId);
              const unclaimed = !hasCaseOwner(c);
              const overdue = isCaseReviewOverdue(c, today);
              const medNeeded = isCaseMedicNeeded(c, demoClock);
              return (
                <div
                  key={c.id}
                  className="rounded-lg border border-slate-100 p-2 space-y-1.5 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{ath?.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {getCaseDisplayStage(c)}
                        {overdue ? ' · Review overdue' : ''}
                        {medNeeded ? ' · Medic needed' : ''}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={unclaimed ? 'default' : 'outline'}
                      className="h-7 px-2 text-[11px] shrink-0"
                      onClick={() => {
                        if (unclaimed) {
                          claimCase(c.id);
                          showActionToast(`Claimed case for ${ath?.name ?? 'athlete'}`);
                        }
                        openCase(c.id);
                      }}
                    >
                      {unclaimed ? 'Claim' : 'Open Case'}
                    </Button>
                  </div>
                  {ath && (
                    <AthleteStatusLine athlete={ath} cases={cases} today={today} compact />
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-3 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">
                Stage proposals pending
              </span>
              <span className="font-mono font-semibold">{pendingProposals.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Recorded concerns</span>
              <span className="font-mono font-semibold">{concerns.length}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Team Manager Rail (excludes private sessions & deactivated athletes)
  const myTmRosters = rosters.filter((r) => r.teamManagerIds.includes(activeUserId));
  const myTmRosterIds = new Set(myTmRosters.map((r) => r.id));
  const activeAthletes = athletes.filter((a) => a.status !== 'Deactivated');
  const fitCount = activeAthletes.filter((a) => a.availability === 'Fit').length;
  const restrictedCount = activeAthletes.filter((a) => a.availability === 'Restricted').length;
  const unfitCount = activeAthletes.filter((a) => a.availability === 'Unfit').length;
  const myTmAlerts = activeAthletes.filter(
    (a) => myTmRosterIds.has(a.rosterId) && a.availability !== 'Fit'
  );

  const sharedVenueSessions = todaysPublicSessions.filter((s) =>
    todaysPublicSessions.some(
      (other) =>
        other.id !== s.id &&
        other.venueId === s.venueId &&
        other.startTime < s.endTime &&
        other.endTime > s.startTime
    )
  );

  return (
    <div className="space-y-3">
      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-1 dark:text-slate-400">
        Today · Team Manager
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-xs">Roster Availability (Status Only)</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2 dark:border-emerald-900 dark:bg-emerald-950/30">
            <div className="font-mono text-base font-semibold tabular-nums text-emerald-800 dark:text-emerald-300">
              {fitCount}
            </div>
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400">Fit</div>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2 dark:border-amber-900 dark:bg-amber-950/30">
            <div className="font-mono text-base font-semibold tabular-nums text-amber-800 dark:text-amber-300">
              {restrictedCount}
            </div>
            <div className="text-[11px] text-amber-700 dark:text-amber-400">Restricted</div>
          </div>
          <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2 dark:border-rose-900 dark:bg-rose-950/30">
            <div className="font-mono text-base font-semibold tabular-nums text-rose-800 dark:text-rose-300">
              {unfitCount}
            </div>
            <div className="text-[11px] text-rose-700 dark:text-rose-400">Unfit</div>
          </div>
        </CardContent>
      </Card>

      {myTmAlerts.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs">
              My Roster Status Alerts ({myTmAlerts.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {myTmAlerts.map((a) => (
              <div
                key={a.id}
                className="rounded-lg border border-slate-100 p-2 space-y-1 dark:border-slate-800"
              >
                <button
                  type="button"
                  onClick={() => openAthleteProfile(a.id)}
                  className="font-medium text-left hover:text-indigo-600 cursor-pointer block"
                >
                  {a.name}
                </button>
                <AthleteStatusLine athlete={a} cases={cases} today={today} compact />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-xs flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            Logistics Flags
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {sharedVenueSessions.length > 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              Shared venue overlap today at{' '}
              {venues.find((v) => v.id === sharedVenueSessions[0].venueId)?.name} (
              {sharedVenueSessions.length} sessions)
            </div>
          ) : (
            <p className="text-slate-500">No shared venue overlaps today.</p>
          )}
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <Clock className="h-3.5 w-3.5" />
            <span>{todaysPublicSessions.length} sessions scheduled today</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
