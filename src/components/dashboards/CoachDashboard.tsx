import { Activity, Apple, Calendar, Gauge } from 'lucide-react';
import { useMemo, useState } from 'react';
import { computeAthleteMonitoring, computeAttendanceMetrics } from '../../lib/monitoring';
import { getActiveAssignmentsForAthlete } from '../../lib/nutritionRules';
import { getPublicSessions, getSessionSupervisorIds } from '../../lib/privacy';
import { deriveSessionLifecycle, formatDurationMins, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { AttendanceStatus } from '../../types/ams';
import { CoachNutritionFollowupCard } from '../nutrition/CoachNutritionView';
import { NutritionRequestModal } from '../nutrition/NutritionRequestModal';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { AthleteStatusLine, ReadinessChip } from '../ui/status-badge';

export function CoachDashboard() {
  const {
    activeUserId,
    activeRole,
    demoClock,
    rosters,
    athletes,
    sessions,
    hooperEntries,
    acknowledgements,
    programmes,
    cases,
    nutritionAssignments,
    openSession,
    openAthleteProfile,
    openProgramme,
    setNav,
    recordNutritionAccess,
  } = useAmsStore();

  const [nutriReqOpen, setNutriReqOpen] = useState(false);

  const { date: today } = parseClock(demoClock);
  const myRosters = rosters.filter((r) => r.coachIds.includes(activeUserId));
  const myRosterIds = new Set(myRosters.map((r) => r.id));
  const myAthletes = athletes.filter(
    (a) => a.status !== 'Deactivated' && myRosterIds.has(a.rosterId)
  );
  const publicSessions = useMemo(() => getPublicSessions(sessions), [sessions]);

  const todaysSessions = publicSessions
    .filter(
      (s) =>
        s.date === today &&
        ((getSessionSupervisorIds(s).includes(activeUserId) && s.supervisorRole === activeRole) ||
          myRosterIds.has(s.rosterId))
    )
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const needsAction = useMemo(() => {
    return myAthletes
      .filter((a) => a.availability !== 'Unfit')
      .map((a) => ({
        athlete: a,
        mon: computeAthleteMonitoring(a, hooperEntries, publicSessions, demoClock),
        acked: acknowledgements.some((k) => k.athleteId === a.id && k.date === today),
      }))
      .filter(
        (x) =>
          !x.acked &&
          (x.mon.statusVsBaseline === 'Deviating' ||
            x.mon.statusVsBaseline === 'Marked deviation')
      );
  }, [myAthletes, hooperEntries, publicSessions, demoClock, acknowledgements, today]);

  const unavailableOrRestricted = myAthletes.filter(
    (a) => a.availability === 'Restricted' || a.availability === 'Unfit'
  );

  // Org attendance (read-only) & Hours trained (public sessions only)
  const completedSessions = publicSessions.filter(
    (s) =>
      s.date <= today &&
      s.explicitState !== 'Cancelled' &&
      s.outcome !== 'Not Conducted' &&
      deriveSessionLifecycle(s, demoClock) === 'Completed'
  );

  const orgStatuses: AttendanceStatus[] = [];
  for (const s of completedSessions) {
    for (const aid of s.athleteIds) {
      if (s.attendance[aid]?.addedInError) continue;
      orgStatuses.push(s.attendance[aid]?.status ?? 'Not Marked');
    }
  }
  const orgAtt = computeAttendanceMetrics(orgStatuses);

  const myHoursTrained = useMemo(() => {
    let mins = 0;
    for (const s of completedSessions) {
      if (
        (getSessionSupervisorIds(s).includes(activeUserId) && s.supervisorRole === activeRole) ||
        myRosterIds.has(s.rosterId)
      ) {
        mins += formatDurationMins(s.startTime, s.endTime);
      }
    }
    return (mins / 60).toFixed(1);
  }, [completedSessions, activeUserId, activeRole, myRosterIds]);

  const myProgrammes = programmes.filter(
    (p) => p.ownerId === activeUserId && p.ownerRole === activeRole
  );

  return (
    <div className="space-y-5">
      {/* Quick Action Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-slate-500">Needs Action</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              {needsAction.length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-slate-500">Unavailable / Restricted</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {unavailableOrRestricted.length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-slate-500">Hours Trained (28d)</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {myHoursTrained}h
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-slate-500">Org Attendance (Read-Only)</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {orgAtt.attendancePct !== null ? `${orgAtt.attendancePct}%` : '—'}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Shortcuts to Coach Workflows */}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setNav('readiness')}>
          <Activity className="h-3.5 w-3.5" />
          Open Readiness Board
        </Button>
        <Button size="sm" variant="outline" onClick={() => setNav('rpe')}>
          <Gauge className="h-3.5 w-3.5" />
          Staff-rated Load
        </Button>
        <Button size="sm" variant="outline" onClick={() => setNav('calendar')}>
          <Calendar className="h-3.5 w-3.5" />
          Calendar
        </Button>
        {myAthletes.some(
          (a) =>
            getActiveAssignmentsForAthlete(a, nutritionAssignments, rosters, today)
              .length === 0
        ) && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              recordNutritionAccess('Opened nutrition support request dialog');
              setNutriReqOpen(true);
            }}
          >
            <Apple className="h-3.5 w-3.5" />
            Request nutrition support
          </Button>
        )}
      </div>

      <NutritionRequestModal
        open={nutriReqOpen}
        onClose={() => setNutriReqOpen(false)}
        eligibleAthletes={myAthletes.filter(
          (a) =>
            getActiveAssignmentsForAthlete(a, nutritionAssignments, rosters, today)
              .length === 0
        )}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Today&apos;s Sessions ({todaysSessions.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {todaysSessions.length === 0 ? (
              <p className="text-slate-500">No sessions scheduled today for your rosters.</p>
            ) : (
              todaysSessions.map((s) => (
                <button
                  key={s.id}
                  onClick={() => openSession(s.id)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-100 p-2.5 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60 cursor-pointer"
                >
                  <div>
                    <div className="font-semibold">{s.title}</div>
                    <div className="text-[11px] text-slate-500">{s.type}</div>
                  </div>
                  <span className="font-mono tabular-nums text-slate-500">
                    {s.startTime}–{s.endTime}
                  </span>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Needs Action · Readiness Deviations ({needsAction.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {needsAction.length === 0 ? (
              <p className="text-slate-500">No unacknowledged deviations.</p>
            ) : (
              needsAction.map((item) => (
                <div
                  key={item.athlete.id}
                  className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/40 p-2.5 dark:border-amber-900 dark:bg-amber-950/20"
                >
                  <div>
                    <button
                      onClick={() => openAthleteProfile(item.athlete.id)}
                      className="font-semibold hover:text-indigo-600 cursor-pointer"
                    >
                      {item.athlete.name}
                    </button>
                    <div className="mt-1">
                      <ReadinessChip status={item.mon.statusVsBaseline} />
                    </div>
                  </div>
                  <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setNav('readiness')}>
                    Acknowledge
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Unavailable &amp; Restricted (Status Only)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {unavailableOrRestricted.length === 0 ? (
              <p className="text-slate-500">All roster athletes are Fit.</p>
            ) : (
              unavailableOrRestricted.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 dark:border-slate-800">
                  <button
                    onClick={() => openAthleteProfile(a.id)}
                    className="font-semibold hover:text-indigo-600 cursor-pointer"
                  >
                    {a.name}
                  </button>
                  <AthleteStatusLine athlete={a} cases={cases} today={today} compact />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Programmes I Own ({myProgrammes.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {myProgrammes.map((p) => (
              <button
                key={p.id}
                onClick={() => openProgramme(p.id)}
                className="flex w-full items-center justify-between rounded-lg border border-slate-100 p-2.5 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60 cursor-pointer"
              >
                <div>
                  <div className="font-semibold">{p.name}</div>
                  <div className="text-[11px] text-slate-500">{p.schedulePattern}</div>
                </div>
                <span className="text-indigo-600 font-medium dark:text-indigo-400">{p.status}</span>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      <CoachNutritionFollowupCard />
    </div>
  );
}
