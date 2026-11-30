import { AlertTriangle, Users } from 'lucide-react';
import { useMemo } from 'react';
import { isCaseOpen } from '../../lib/caseRules';
import { getPublicSessions, getSessionSupervisorIds } from '../../lib/privacy';
import { parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { AthleteStatusLine } from '../ui/status-badge';

export function TeamManagerDashboard() {
  const {
    activeUserId,
    demoClock,
    rosters,
    athletes,
    sessions,
    venues,
    users,
    cases,
    openSession,
    openAthleteProfile,
    setNav,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);
  const myRosters = rosters.filter((r) => r.teamManagerIds.includes(activeUserId));
  const publicSessions = useMemo(() => getPublicSessions(sessions), [sessions]);

  const upcomingSessions = useMemo(
    () =>
      publicSessions
        .filter((s) => s.date >= today && s.explicitState !== 'Cancelled')
        .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
        .slice(0, 8),
    [publicSessions, today]
  );

  const sharedVenueSessionIds = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i < publicSessions.length; i++) {
      const a = publicSessions[i];
      if (a.explicitState === 'Cancelled' || a.outcome === 'Not Conducted') continue;
      for (let j = i + 1; j < publicSessions.length; j++) {
        const b = publicSessions[j];
        if (b.explicitState === 'Cancelled' || b.outcome === 'Not Conducted') continue;
        if (a.date === b.date && a.venueId === b.venueId && a.startTime < b.endTime && a.endTime > b.startTime) {
          ids.add(a.id);
          ids.add(b.id);
        }
      }
    }
    return ids;
  }, [publicSessions]);

  return (
    <div className="space-y-5">
      {/* My Rosters Availability Counts (Status Only) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {myRosters.map((r) => {
          const rAth = athletes.filter(
            (a) => a.status !== 'Deactivated' && r.athleteIds.includes(a.id)
          );
          const fit = rAth.filter((a) => a.availability === 'Fit').length;
          const mod = rAth.filter((a) => a.availability === 'Restricted').length;
          const unfit = rAth.filter((a) => a.availability === 'Unfit').length;
          return (
            <Card key={r.id}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-indigo-600" />
                  {r.name}
                </CardTitle>
                <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setNav('rosters')}>
                  Manage Members
                </Button>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2 dark:border-emerald-900 dark:bg-emerald-950/30">
                  <div className="font-mono text-lg font-semibold text-emerald-800 dark:text-emerald-300">{fit}</div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400">Fit</div>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2 dark:border-amber-900 dark:bg-amber-950/30">
                  <div className="font-mono text-lg font-semibold text-amber-800 dark:text-amber-300">{mod}</div>
                  <div className="text-[11px] text-amber-700 dark:text-amber-400">Restricted</div>
                </div>
                <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-2 dark:border-rose-900 dark:bg-rose-950/30">
                  <div className="font-mono text-lg font-semibold text-rose-800 dark:text-rose-300">{unfit}</div>
                  <div className="text-[11px] text-rose-700 dark:text-rose-400">Unfit</div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Upcoming Sessions with Venue, Supervisors, Shared Venue */}
      <Card>
        <CardHeader>
          <CardTitle>Upcoming Sessions &amp; Venue Logistics</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800 text-xs">
          {upcomingSessions.map((s) => {
            const v = venues.find((x) => x.id === s.venueId);
            const supNames = getSessionSupervisorIds(s)
              .map((id) => users.find((u) => u.id === id)?.name)
              .filter(Boolean)
              .join(', ');
            const isShared = sharedVenueSessionIds.has(s.id);
            return (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div>
                  <button
                    onClick={() => openSession(s.id)}
                    className="font-semibold hover:text-indigo-600 cursor-pointer"
                  >
                    {s.title}
                  </button>
                  <div className="text-slate-500">
                    Venue: {v?.name} · Supervisor: {supNames || 'Staff'}
                    {isShared && (
                      <span className="ml-2 inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="h-3 w-3" />
                        Shared venue
                      </span>
                    )}
                  </div>
                </div>
                <div className="font-mono tabular-nums text-slate-500">
                  {s.date} · {s.startTime}–{s.endTime}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Competition / Travel Readiness List (Fit/Restricted/Unfit + Stage Name ONLY; clinical diagnoses & medical notes excluded) */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Competition &amp; Travel Readiness List</CardTitle>
            <p className="mt-0.5 text-xs text-slate-500">
              Shows availability status and Return Plan stage name only. Clinical diagnoses and medical notes are excluded.
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                <th className="px-4 py-2.5">Athlete</th>
                <th className="px-3 py-2.5">Roster</th>
                <th className="px-3 py-2.5">Availability</th>
                <th className="px-4 py-2.5">Return Plan Stage (Name Only)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {athletes
                .filter((a) => a.status !== 'Deactivated')
                .map((a) => {
                const roster = rosters.find((r) => r.id === a.rosterId);
                const openCase = cases.find((c) => c.athleteId === a.id && isCaseOpen(c));
                const stageName = openCase?.returnPlan
                  ? `Stage ${openCase.returnPlan.currentStageNumber} · ${
                      openCase.returnPlan.stages.find(
                        (st) => st.stageNumber === openCase.returnPlan!.currentStageNumber
                      )?.name ?? ''
                    }`
                  : '—';

                return (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5">
                      <button
                        onClick={() => openAthleteProfile(a.id)}
                        className="font-medium hover:text-indigo-600 cursor-pointer"
                      >
                        {a.name}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-slate-500">{roster?.name}</td>
                    <td className="px-3 py-2.5">
                      <AthleteStatusLine athlete={a} cases={cases} today={today} compact />
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {stageName}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
