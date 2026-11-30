import { AlertTriangle, CheckCircle2, HelpCircle, Lock, MessageSquarePlus, ShieldAlert, Stethoscope } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Line, LineChart, ResponsiveContainer } from 'recharts';
import { canClearOtherUnfit, getReportPermissions, isCaseOpen } from '../../lib/caseRules';
import { computeAthleteMonitoring } from '../../lib/monitoring';
import { canViewSessionDetails, getPublicSessions } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { cn, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { Athlete, ReadinessStatus } from '../../types/ams';
import { MarkAvailabilityModal } from '../shared/MarkAvailabilityModal';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Popover, PopoverContent, PopoverTrigger, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/popover';
import { EmptyState } from '../ui/state-wrappers';
import { AthleteStatusLine, ReadinessChip } from '../ui/status-badge';

const SORT_PRIORITY: Record<ReadinessStatus, number> = {
  'Marked deviation': 0,
  Deviating: 1,
  'Insufficient data': 2,
  'In range': 3,
};

export function ReadinessBoard() {
  const {
    rosters,
    athletes,
    hooperEntries,
    sessions,
    users,
    acknowledgements,
    cases,
    demoClock,
    activeUserId,
    activeRole,
    openAthleteProfile,
    acknowledgeAthleteReadiness,
    requestMedicalReview,
    recordLeaveForAthlete,
    clearOtherUnfit,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);
  const activeUser = users.find((u) => u.id === activeUserId);
  const myRosters =
    activeRole === 'Coach'
      ? rosters.filter((r) => r.coachIds.includes(activeUserId))
      : rosters;

  const [selectedRosterId, setSelectedRosterId] = useState<string>(myRosters[0]?.id ?? rosters[0]?.id);
  const [ackTarget, setAckTarget] = useState<{ athleteId: string; name: string } | null>(null);
  const [ackNote, setAckNote] = useState('');

  const [markAth, setMarkAth] = useState<Athlete | null>(null);
  const [clearOtherAth, setClearOtherAth] = useState<Athlete | null>(null);
  const [clearOtherReason, setClearOtherReason] = useState('');

  const [reviewAth, setReviewAth] = useState<{ id: string; name: string } | null>(null);
  const [reviewReason, setReviewReason] = useState('');

  const [leaveAth, setLeaveAth] = useState<{ id: string; name: string } | null>(null);
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveConfirmed, setLeaveConfirmed] = useState(false);

  const activeRoster = rosters.find((r) => r.id === selectedRosterId) ?? rosters[0];

  const rows = useMemo(() => {
    if (!activeRoster) return [];
    const rosterAthletes = athletes.filter(
      (a) => a.status !== 'Deactivated' && a.rosterId === activeRoster.id
    );
    return rosterAthletes.map((a) => {
      // Unfit dates for baseline exclusion (from sessions where marked Unfit)
      const unfitDates = new Set<string>();
      for (const s of sessions) {
        if (!s.attendance[a.id]?.addedInError && s.attendance[a.id]?.status === 'Unfit') {
          unfitDates.add(s.date);
        }
      }
      const mon = computeAthleteMonitoring(a, hooperEntries, sessions, demoClock, unfitDates);
      const ackToday = acknowledgements.find((k) => k.athleteId === a.id && k.date === today);
      const todaysSess = sessions.filter(
        (s) =>
          s.date === today &&
          s.athleteIds.includes(a.id) &&
          !s.attendance[a.id]?.addedInError &&
          s.explicitState !== 'Cancelled'
      );
      const openCase = cases.find((c) => c.athleteId === a.id && isCaseOpen(c));
      return { athlete: a, mon, ackToday, todaysSess, openCase };
    });
  }, [activeRoster, athletes, sessions, hooperEntries, demoClock, acknowledgements, today, cases]);

  const monitoredRows = useMemo(
    () =>
      rows
        .filter((r) => r.athlete.availability !== 'Unfit')
        .sort((a, b) => SORT_PRIORITY[a.mon.statusVsBaseline] - SORT_PRIORITY[b.mon.statusVsBaseline]),
    [rows]
  );

  const unfitRows = useMemo(() => rows.filter((r) => r.athlete.availability === 'Unfit'), [rows]);

  if (!activeRoster) {
    return (
      <EmptyState
        title="No rosters available"
        description="Rosters are managed by Admins. Once a roster is created, readiness monitoring will appear here."
      />
    );
  }

  return (
    <TooltipProvider>
      <div className="space-y-4">
        {/* Roster selector + Daily 10:00 snapshot note */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {rosters.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelectedRosterId(r.id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer',
                  activeRoster.id === r.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                )}
              >
                {r.name}
              </button>
            ))}
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            Daily snapshot · 10:00 · Advisory only (never alters availability)
          </div>
        </div>

        {/* Main Readiness Table */}
        <Card>
          <CardHeader className="border-b border-slate-100 dark:border-slate-800">
            <CardTitle>{activeRoster.name} · Monitoring &amp; Readiness Board</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                  <th className="px-4 py-2.5">Athlete</th>
                  <th className="px-3 py-2.5">Availability</th>
                  <th className="px-3 py-2.5">
                    <span className="inline-flex items-center gap-1">
                      Status vs baseline
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" aria-label="Status vs baseline definition" className="text-slate-400 hover:text-slate-600">
                            <HelpCircle className="h-3.5 w-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>
                          Advisory comparison against the athlete&apos;s own 28-day baseline (excludes Unfit and Return period days). Evaluates Wellness (W1–W3), Load (L1–L3), and Data (D1–D3) rules.
                        </TooltipContent>
                      </Tooltip>
                    </span>
                  </th>
                  <th className="px-3 py-2.5 text-right">Hooper (Δ)</th>
                  <th className="px-3 py-2.5">14d Trend</th>
                  <th className="px-3 py-2.5 text-right">
                    <span className="inline-flex items-center gap-1">
                      Weekly Load / ACWR
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" aria-label="ACWR definition" className="text-slate-400 hover:text-slate-600">
                            <HelpCircle className="h-3.5 w-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>
                          ACWR = 7-day acute load ÷ 28-day chronic weekly average (Effort × minutes). Suppressed if load rating completion &lt; 70% or &lt; 14 days of data.
                        </TooltipContent>
                      </Tooltip>
                    </span>
                  </th>
                  <th className="px-3 py-2.5">Today&apos;s Sessions</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {monitoredRows.map(({ athlete, mon, ackToday, todaysSess, openCase }) => (
                  <tr key={athlete.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => openAthleteProfile(athlete.id)}
                        className="font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400 cursor-pointer"
                      >
                        {athlete.name}
                      </button>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        {mon.inReturnPeriod && (
                          <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                            Return period · Day {mon.returnPeriodDay}/28
                          </span>
                        )}
                        {mon.todayEntry?.painOrIllnessFlag && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            Reported pain/illness
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3">
                      <AthleteStatusLine
                        athlete={athlete}
                        cases={cases}
                        today={today}
                        compact
                      />
                    </td>

                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5">
                        <ReadinessChip status={mon.statusVsBaseline} />
                        <Popover>
                          <PopoverTrigger asChild>
                            <button className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer">
                              Why
                            </button>
                          </PopoverTrigger>
                          <PopoverContent className="w-80 space-y-2 text-xs">
                            <div className="font-semibold">
                              {athlete.name} · {mon.statusVsBaseline}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              28d baseline: {mon.baselineLabel} ({mon.baselineCount} entries)
                            </div>
                            {mon.notLoggedYetBeforeCutoff && (
                              <div className="rounded bg-slate-100 p-2 text-[11px] dark:bg-slate-800">
                                Not logged yet (before 10:00 cut-off)
                              </div>
                            )}
                            {mon.rulesFired.length === 0 ? (
                              <div className="text-emerald-700 dark:text-emerald-400">
                                All Wellness, Load, and Data rules within normal bounds.
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                {mon.rulesFired.map((r) => (
                                  <div
                                    key={r.code}
                                    className="rounded-lg border border-slate-200 p-2 dark:border-slate-700"
                                  >
                                    <div className="font-semibold">
                                      {r.code}: {r.label}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {r.detail}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                      {ackToday && (
                        <div className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-400">
                          Acknowledged · &ldquo;{ackToday.note}&rdquo;
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {mon.todayIndex !== null ? (
                        <div>
                          <span className="font-semibold">{mon.todayIndex}</span>
                          <span className="text-slate-400">/28</span>
                          {mon.deltaVsBaseline !== null && (
                            <div
                              className={cn(
                                'text-[11px]',
                                mon.deltaVsBaseline > 2
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-500'
                              )}
                            >
                              {mon.deltaVsBaseline >= 0 ? '+' : ''}
                              {mon.deltaVsBaseline} vs base
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">
                          {mon.notLoggedYetBeforeCutoff ? 'Not logged yet' : '—'}
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-3 w-28">
                      <div className="h-8 w-24">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={mon.sparkline14d}>
                            <Line
                              type="monotone"
                              dataKey="index"
                              stroke="#4f46e5"
                              strokeWidth={1.75}
                              dot={false}
                              connectNulls
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {mon.loadIncomplete ? (
                        <span className="text-[11px] text-slate-400">
                          Load incomplete ({mon.rpeCompletionPct}% rated)
                        </span>
                      ) : (
                        <div>
                          <div className="font-medium">
                            {mon.weeklyLoad.toLocaleString()} AU
                          </div>
                          <div className="text-[11px] text-slate-500">
                            vs {mon.chronicWeeklyAvg.toLocaleString()} ·{' '}
                            <span
                              className={cn(
                                mon.acwr && (mon.acwr > 1.5 || mon.acwr < 0.8)
                                  ? 'text-amber-700 font-semibold dark:text-amber-400'
                                  : ''
                              )}
                            >
                              ACWR {mon.acwr?.toFixed(2)}
                              {mon.acwr && (mon.acwr > 1.5 || mon.acwr < 0.8) ? ' (Load change)' : ''}
                            </span>
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-3">
                      <div className="space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {todaysSess.length === 0 ? (
                          <span className="text-slate-400">None</span>
                        ) : (
                          todaysSess.map((s) => {
                            const canSee = canViewSessionDetails(s, activeUser, activeRole);
                            if (!canSee) {
                              return (
                                <div key={s.id} className="flex items-center gap-1 truncate max-w-[140px] text-slate-400">
                                  <Lock className="h-2.5 w-2.5 shrink-0" />
                                  <span>{s.startTime} Unavailable</span>
                                </div>
                              );
                            }
                            return (
                              <div key={s.id} className="truncate max-w-[140px]">
                                {s.startTime} {s.title}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1">
                        {(mon.statusVsBaseline === 'Deviating' ||
                          mon.statusVsBaseline === 'Marked deviation') &&
                          !ackToday && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setAckTarget({ athleteId: athlete.id, name: athlete.name })}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Acknowledge
                            </Button>
                          )}
                        {openCase && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => setReviewAth({ id: athlete.id, name: athlete.name })}
                          >
                            <Stethoscope className="h-3 w-3" />
                            Request review
                          </Button>
                        )}
                        {(() => {
                          const perm = getReportPermissions(
                            athlete.id,
                            activeUserId,
                            activeRole,
                            rosters,
                            sessions
                          );
                          const canClear = canClearOtherUnfit(
                            athlete,
                            activeUserId,
                            activeRole,
                            rosters,
                            sessions
                          );
                          return (
                            <>
                              {perm.canReport && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-[11px] text-rose-700 dark:text-rose-300"
                                  onClick={() => setMarkAth(athlete)}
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
                                    setClearOtherAth(athlete);
                                    setClearOtherReason('');
                                  }}
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Clear Other
                                </Button>
                              )}
                            </>
                          );
                        })()}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => {
                            setLeaveConfirmed(false);
                            setLeaveAth({ id: athlete.id, name: athlete.name });
                          }}
                        >
                          <MessageSquarePlus className="h-3 w-3" />
                          Leave
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Unfit Athletes Grouped Separately (Chip Only) */}
            {unfitRows.length > 0 && (
              <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Unavailable / Unfit (Chip Only — Readiness Monitoring Suspended)
                </div>
                <div className="flex flex-wrap gap-3">
                  {unfitRows.map(({ athlete, mon }) => {
                    const perm = getReportPermissions(
                      athlete.id,
                      activeUserId,
                      activeRole,
                      rosters,
                      sessions
                    );
                    const canClear = canClearOtherUnfit(
                      athlete,
                      activeUserId,
                      activeRole,
                      rosters,
                      sessions
                    );
                    return (
                      <div
                        key={athlete.id}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        <button
                          onClick={() => openAthleteProfile(athlete.id)}
                          className="font-medium hover:text-indigo-600 cursor-pointer"
                        >
                          {athlete.name}
                        </button>
                        <AthleteStatusLine
                          athlete={athlete}
                          cases={cases}
                          today={today}
                          compact
                        />
                        {mon.todayEntry?.painOrIllnessFlag && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            Reported pain/illness
                          </span>
                        )}
                        {perm.canReport && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 text-[10px] text-rose-700 dark:text-rose-300"
                            onClick={() => setMarkAth(athlete)}
                          >
                            {perm.canChooseRestricted
                              ? 'Mark Unfit / Restricted'
                              : 'Mark Unfit'}
                          </Button>
                        )}
                        {canClear && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 text-[10px] text-emerald-700 dark:text-emerald-300"
                            onClick={() => {
                              setClearOtherAth(athlete);
                              setClearOtherReason('');
                            }}
                          >
                            Clear Other
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Acknowledge Modal */}
        <Dialog open={Boolean(ackTarget)} onOpenChange={(o) => !o && setAckTarget(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Acknowledge Readiness · {ackTarget?.name}</DialogTitle>
              <DialogDescription>
                Acknowledging removes {ackTarget?.name} from &ldquo;Needs attention&rdquo; while keeping the computed state and rule reasons visible.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-xs">
              <textarea
                rows={3}
                value={ackNote}
                onChange={(e) => setAckNote(e.target.value)}
                placeholder="Note action taken (e.g., Adjusted today's pitch volume after check-in)..."
                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800"
              />
              <p className="text-[11px] text-slate-400">Don&apos;t enter medical details.</p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setAckTarget(null)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    if (!ackTarget || !ackNote.trim()) {
                      showErrorToast('Please add a brief note');
                      return;
                    }
                    acknowledgeAthleteReadiness(ackTarget.athleteId, ackNote.trim());
                    setAckTarget(null);
                    setAckNote('');
                    showActionToast(`Acknowledged ${ackTarget.name}`);
                  }}
                >
                  Save Acknowledgement
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Request Review Modal */}
        <Dialog open={Boolean(reviewAth)} onOpenChange={(o) => !o && setReviewAth(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Request Medical Review · {reviewAth?.name}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 text-xs">
              <input
                value={reviewReason}
                onChange={(e) => setReviewReason(e.target.value)}
                placeholder="Reason for review request (e.g., Upcoming fixture clearance check)..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <p className="text-[11px] text-slate-400">Don&apos;t enter medical details.</p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setReviewAth(null)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    if (!reviewAth || !reviewReason.trim()) {
                      showErrorToast('Enter a reason');
                      return;
                    }
                    requestMedicalReview(reviewAth.id, reviewReason.trim());
                    setReviewAth(null);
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

        {/* Record Leave Modal (never lists or touches private sessions; asks confirmation if attendance already marked) */}
        {(() => {
          const affectedMarked = leaveAth
            ? getPublicSessions(sessions).filter((s) => {
                if (s.date !== today || s.explicitState === 'Cancelled') return false;
                if (!s.athleteIds.includes(leaveAth.id) || s.attendance[leaveAth.id]?.addedInError) {
                  return false;
                }
                const st = s.attendance[leaveAth.id]?.status ?? 'Not Marked';
                return st !== 'Not Marked' && st !== 'Leave' && st !== 'Approved Leave';
              })
            : [];
          const needsConfirm = affectedMarked.length > 0 && !leaveConfirmed;

          return (
            <Dialog
              open={Boolean(leaveAth)}
              onOpenChange={(o) => {
                if (!o) {
                  setLeaveAth(null);
                  setLeaveConfirmed(false);
                }
              }}
            >
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Record Leave · {leaveAth?.name}</DialogTitle>
                </DialogHeader>
                <div className="space-y-3 text-xs">
                  <input
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Reason for today's leave..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <p className="text-[11px] text-slate-400">Don&apos;t enter medical details.</p>

                  {affectedMarked.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-1.5 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                      <div className="font-semibold">
                        Attendance already marked on {affectedMarked.length} session(s) today:
                      </div>
                      <ul className="space-y-1">
                        {affectedMarked.map((s) => (
                          <li key={s.id} className="flex items-center justify-between">
                            <span className="truncate pr-2">
                              {s.startTime} · {s.title}
                            </span>
                            <span className="font-mono shrink-0">
                              {s.attendance[leaveAth!.id]?.status}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <label className="flex items-center gap-2 pt-1 font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={leaveConfirmed}
                          onChange={(e) => setLeaveConfirmed(e.target.checked)}
                        />
                        <span>Confirm replacing existing marked attendance with Leave</span>
                      </label>
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setLeaveAth(null);
                        setLeaveConfirmed(false);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      disabled={needsConfirm}
                      onClick={() => {
                        if (!leaveAth || !leaveReason.trim()) {
                          showErrorToast('Enter a reason');
                          return;
                        }
                        if (needsConfirm) return;
                        recordLeaveForAthlete(leaveAth.id, today, leaveReason.trim());
                        setLeaveAth(null);
                        setLeaveConfirmed(false);
                        setLeaveReason('');
                        showActionToast(`Recorded Leave for ${leaveAth.name}`);
                      }}
                    >
                      Record Leave
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          );
        })()}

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
                  placeholder="e.g., Personal commitment resolved"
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

        <MarkAvailabilityModal athlete={markAth} onClose={() => setMarkAth(null)} />
      </div>
    </TooltipProvider>
  );
}
