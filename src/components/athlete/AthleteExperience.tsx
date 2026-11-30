import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  HeartPulse,
  Lock,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { getCaseDisplayStage, isCaseOpen, isCaseReviewOverdue } from '../../lib/caseRules';
import { canViewFullDob } from '../../lib/libraryRules';
import { hooperIndex, computeAthleteLoadMetrics } from '../../lib/monitoring';
import { getPublicSessions, isSessionPrivate } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { addDays, cn, formatDateCompact, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { AthleteStatusLine } from '../ui/status-badge';

export function AthleteExperience({
  section,
}: {
  section: 'dashboard' | 'morning-check' | 'my-log' | 'my-status';
}) {
  const {
    activeUserId,
    users,
    athletes,
    hooperEntries,
    sessions,
    cases,
    demoClock,
    submitHooperCheck,
    athleteAskToReturn,
    athleteNotReady,
    setNav,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);
  const activeUser = users.find((u) => u.id === activeUserId);
  const athlete = athletes.find((a) => a.id === activeUser?.athleteId) ?? athletes[0];

  const todayEntry = hooperEntries.find(
    (h) => h.athleteId === athlete.id && h.date === today
  );
  const openCase = cases.find(
    (c) => c.athleteId === athlete.id && isCaseOpen(c)
  );

  // Morning check form state (NO default selection!)
  const [sleep, setSleep] = useState<number | null>(todayEntry?.sleep ?? null);
  const [stress, setStress] = useState<number | null>(todayEntry?.stress ?? null);
  const [fatigue, setFatigue] = useState<number | null>(todayEntry?.fatigue ?? null);
  const [soreness, setSoreness] = useState<number | null>(todayEntry?.soreness ?? null);
  const [sleepHours, setSleepHours] = useState<string>(
    todayEntry?.sleepHours ? String(todayEntry.sleepHours) : ''
  );
  const [painFlag, setPainFlag] = useState(Boolean(todayEntry?.painOrIllnessFlag));
  const [caseFeeling, setCaseFeeling] = useState<'Better' | 'Same' | 'Worse' | null>(
    todayEntry?.caseCheckIn?.feeling ?? null
  );
  const [casePain, setCasePain] = useState<number>(todayEntry?.caseCheckIn?.painScore ?? 2);
  const [caseNote, setCaseNote] = useState<string>(todayEntry?.caseCheckIn?.note ?? '');

  // "I'm not ready" modal
  const [notReadyOpen, setNotReadyOpen] = useState(false);
  const [notReadyNote, setNotReadyNote] = useState('');

  const allFourSelected =
    sleep !== null && stress !== null && fatigue !== null && soreness !== null;
  const computedIndex = allFourSelected ? sleep + stress + fatigue + soreness : null;

  const publicSessions = useMemo(() => getPublicSessions(sessions), [sessions]);
  const loadMetrics = useMemo(
    () => computeAthleteLoadMetrics(athlete.id, publicSessions, demoClock),
    [athlete.id, publicSessions, demoClock]
  );

  // 28-day Hooper chart data for My Log
  const logChartData = useMemo(() => {
    const out: Array<{
      date: string;
      Sleep: number | null;
      Stress: number | null;
      Fatigue: number | null;
      Soreness: number | null;
    }> = [];
    for (let i = 27; i >= 0; i--) {
      const d = addDays(today, -i);
      const entry = hooperEntries.find((h) => h.athleteId === athlete.id && h.date === d);
      out.push({
        date: d.slice(5),
        Sleep: entry?.sleep ?? null,
        Stress: entry?.stress ?? null,
        Fatigue: entry?.fatigue ?? null,
        Soreness: entry?.soreness ?? null,
      });
    }
    return out;
  }, [today, hooperEntries, athlete.id]);

  const upcomingSessions = sessions
    .filter(
      (s) =>
        s.athleteIds.includes(athlete.id) &&
        !s.attendance[athlete.id]?.addedInError &&
        s.date >= today &&
        s.explicitState !== 'Cancelled'
    )
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
    .slice(0, 4);

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Athlete Dashboard Overview */}
      {section === 'dashboard' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HeartPulse className="h-4 w-4 text-indigo-600" />
                Morning Check (30s)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {todayEntry ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="h-4 w-4" />
                    Submitted today · Hooper Index {hooperIndex(todayEntry)} / 28
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setNav('morning-check')}>
                    Review / Update Check
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-slate-600 dark:text-slate-400">
                    Log sleep, stress, fatigue, and soreness before training.
                  </p>
                  <Button size="sm" className="w-full sm:w-auto min-h-[44px]" onClick={() => setNav('morning-check')}>
                    Start Morning Check
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>My Availability &amp; Care</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <AthleteStatusLine athlete={athlete} cases={cases} today={today} />
              {openCase && openCase.returnPlan && (
                <div className="text-slate-600 dark:text-slate-300">
                  Current stage: Stage {openCase.returnPlan.currentStageNumber} ·{' '}
                  {
                    openCase.returnPlan.stages.find(
                      (s) => s.stageNumber === openCase.returnPlan!.currentStageNumber
                    )?.name
                  }
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setNav('my-status')}>
                  Open My Status
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-indigo-600" />
                Upcoming Schedule
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800 text-xs">
              {upcomingSessions.map((s) => (
                <div key={s.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold">
                      {isSessionPrivate(s) && <Lock className="h-3 w-3 text-violet-600 shrink-0" />}
                      <span>{s.title}</span>
                    </div>
                    <div className="text-slate-500">{s.type}</div>
                  </div>
                  <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {s.date} · {s.startTime}–{s.endTime}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Morning Check Form */}
      {section === 'morning-check' && (
        <Card>
          <CardHeader className="border-b border-slate-100 dark:border-slate-800">
            <div>
              <CardTitle className="text-base">Morning Check · {today}</CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">
                1–7 scale (higher numbers indicate greater strain/discomfort). No pre-selected defaults.
              </p>
            </div>
            {computedIndex !== null && (
              <div className="text-right">
                <div className="text-[11px] text-slate-500">Hooper Index (higher = worse)</div>
                <div className="font-mono text-xl font-semibold tabular-nums">
                  {computedIndex} / 28
                </div>
              </div>
            )}
          </CardHeader>

          <CardContent className="pt-5 space-y-6">
            {[
              {
                label: 'Sleep quality last night',
                leftAnchor: '1 · Very, very good',
                rightAnchor: '7 · Very, very bad',
                val: sleep,
                setVal: setSleep,
              },
              {
                label: 'Stress',
                leftAnchor: '1 · Very, very low',
                rightAnchor: '7 · Very, very high',
                val: stress,
                setVal: setStress,
              },
              {
                label: 'Fatigue',
                leftAnchor: '1 · Very, very low',
                rightAnchor: '7 · Very, very high',
                val: fatigue,
                setVal: setFatigue,
              },
              {
                label: 'Muscle soreness',
                leftAnchor: '1 · Very, very low',
                rightAnchor: '7 · Very, very high',
                val: soreness,
                setVal: setSoreness,
              },
            ].map((item) => (
              <div key={item.label} className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{item.label}</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {item.val !== null ? `${item.val} / 7` : 'Select 1–7'}
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => item.setVal(n)}
                      className={cn(
                        'min-h-[44px] rounded-lg border font-mono text-sm font-semibold transition-colors cursor-pointer',
                        item.val === n
                          ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>{item.leftAnchor}</span>
                  <span>{item.rightAnchor}</span>
                </div>
              </div>
            ))}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="space-y-1 text-xs">
                <label className="font-medium">Optional sleep hours</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="16"
                  value={sleepHours}
                  onChange={(e) => setSleepHours(e.target.value)}
                  placeholder="e.g., 7.5"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="space-y-1.5 text-xs">
                <label className="font-medium block">Any new pain or illness today?</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPainFlag(!painFlag)}
                    className={cn(
                      'min-h-[40px] rounded-lg border px-3 py-1.5 font-medium cursor-pointer',
                      painFlag
                        ? 'border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                        : 'border-slate-200 dark:border-slate-700'
                    )}
                  >
                    {painFlag ? 'Yes — pain/illness flagged' : 'No new pain or illness'}
                  </button>
                </div>
              </div>
            </div>

            {/* Open Case Daily Follow-Up Questions */}
            {openCase && (
              <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 text-xs dark:border-indigo-900 dark:bg-indigo-950/20">
                <div className="font-semibold text-indigo-950 dark:text-indigo-200">
                  Active Care Follow-Up
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['Better', 'Same', 'Worse'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setCaseFeeling(f)}
                      className={cn(
                        'min-h-[42px] rounded-lg border font-medium cursor-pointer',
                        caseFeeling === f
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                      )}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-medium">Pain score (0–10)</span>
                    <span className="font-mono font-semibold">{casePain} / 10</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={casePain}
                    onChange={(e) => setCasePain(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <input
                  value={caseNote}
                  onChange={(e) => setCaseNote(e.target.value)}
                  placeholder="Short note for your care team..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
              <p className="text-[11px] text-slate-500">
                Who can see this: Your staff care &amp; coaching team can view your daily check-in; Admins see completion counts on the overview.
              </p>
              <Button
                size="lg"
                className="min-h-[44px] w-full sm:w-auto"
                disabled={!allFourSelected}
                onClick={() => {
                  if (!allFourSelected) return;
                  submitHooperCheck({
                    athleteId: athlete.id,
                    sleep: sleep!,
                    stress: stress!,
                    fatigue: fatigue!,
                    soreness: soreness!,
                    sleepHours: sleepHours ? Number(sleepHours) : undefined,
                    painOrIllnessFlag: painFlag,
                    caseCheckIn:
                      openCase && caseFeeling
                        ? { feeling: caseFeeling, painScore: casePain, note: caseNote }
                        : undefined,
                  });
                  showActionToast(`Morning check submitted · Hooper Index ${computedIndex}/28`);
                }}
              >
                Submit Morning Check
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* My Log (28-day trends & read-only Staff-rated load, never readiness labels or ranks) */}
      {section === 'my-log' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>28-Day Daily Check Trends (1–7, higher = worse)</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={logChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis domain={[1, 7]} tick={{ fontSize: 11 }} />
                  <RechartsTooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="Sleep" stroke="#4f46e5" dot={false} connectNulls />
                  <Line type="monotone" dataKey="Stress" stroke="#0284c7" dot={false} connectNulls />
                  <Line type="monotone" dataKey="Fatigue" stroke="#d97706" dot={false} connectNulls />
                  <Line type="monotone" dataKey="Soreness" stroke="#dc2626" dot={false} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>My Staff-rated Load · Planned vs Actual (Read-only)</CardTitle>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {loadMetrics.weeklyCoverageLabel} this week · Excludes private sessions · Training outside AMS is not included
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                <span>
                  This week: {loadMetrics.weeklyActualLoad.toLocaleString()} AU
                  {loadMetrics.weeklyIncomplete && (
                    <span className="ml-1.5 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                      Incomplete
                    </span>
                  )}
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={loadMetrics.dailyBars}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <RechartsTooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Planned" fill="#94a3b8" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Actual" fill="#4f46e5" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {loadMetrics.sessionRows.length > 0 && (
                <div className="overflow-x-auto border-t border-slate-100 pt-3 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 dark:border-slate-800">
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Session</th>
                        <th className="py-2 pr-3 text-right">Planned</th>
                        <th className="py-2 text-right">Actual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {loadMetrics.sessionRows.slice(0, 8).map((row) => (
                        <tr key={row.sessionId}>
                          <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">
                            {row.date}
                          </td>
                          <td className="py-2 pr-3 font-medium">
                            {row.title}{' '}
                            <span className="text-[11px] text-slate-400">({row.type})</span>
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-500">
                            {row.plannedLoad !== null
                              ? `${row.plannedLoad.toLocaleString()} AU (${row.plannedEffort}/10)`
                              : '—'}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums font-semibold">
                            {row.actualLoad !== null ? (
                              `${row.actualLoad.toLocaleString()} AU (${row.actualEffort}/10)`
                            ) : row.missingRating ? (
                              <span className="text-amber-700 dark:text-amber-400">Missing</span>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* My Status & Return Plan Stage Ladder (current stage only) */}
      {section === 'my-status' && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="border-b border-slate-100 dark:border-slate-800">
              <div>
                <CardTitle>My Training Status</CardTitle>
                <p className="mt-0.5 text-xs text-slate-500">
                  Athletes cannot directly set Fit status; only your Medic can clear you to Fit.
                </p>
              </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-4 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 dark:border-slate-800 dark:bg-slate-800/40">
                <span>
                  Main sport: <strong>{athlete.mainSport || athlete.sport}</strong>
                </span>
                <span>
                  Age: <strong className="font-mono tabular-nums">{athlete.age}y</strong>
                </span>
                {canViewFullDob('Athlete', activeUser?.athleteId, athlete.id) && (
                  <span>
                    DOB: <strong className="font-mono tabular-nums">{athlete.dateOfBirth}</strong>
                  </span>
                )}
                {athlete.sportDetails.length > 0 && (
                  <span className="text-slate-600 dark:text-slate-300">
                    Sports:{' '}
                    {athlete.sportDetails
                      .map((sd) =>
                        [sd.sport, sd.position, sd.weightClass, sd.level].filter(Boolean).join(' · ')
                      )
                      .join(' | ')}
                  </span>
                )}
              </div>

              <AthleteStatusLine athlete={athlete} cases={cases} today={today} />

              {openCase ? (
                (() => {
                  const ownerId = openCase.assignedMedicId || openCase.assignedPhysioId;
                  const ownerName = users.find((u) => u.id === ownerId)?.name;
                  const overdue = isCaseReviewOverdue(openCase, today);
                  const nextRev = openCase.nextReviewDate || openCase.followUpDate;
                  const allowed =
                    athlete.permittedActivities.length > 0
                      ? athlete.permittedActivities
                      : openCase.limits?.permittedActivities ?? [];
                  const notAllowed =
                    athlete.notAllowedActivities && athlete.notAllowedActivities.length > 0
                      ? athlete.notAllowedActivities
                      : openCase.limits?.notAllowedActivities ?? [];
                  const compAllowed =
                    athlete.competitionAllowed ?? openCase.limits?.competitionAllowed;
                  const coachInstr =
                    athlete.coachInstruction || openCase.limits?.coachInstruction;

                  return (
                    <div className="space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                      <div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          Care Timeline (Plain Language)
                        </div>
                        <div className="mt-1 text-slate-600 dark:text-slate-400">
                          Reported {openCase.reportedAt.slice(0, 10)} · Stage: {getCaseDisplayStage(openCase)}
                        </div>
                        <div className="mt-1 text-slate-700 dark:text-slate-300 font-medium">
                          {ownerName
                            ? `${ownerName} is looking after you`
                            : 'Your report is awaiting clinical review'}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-4 text-[11px] text-slate-500">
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
                          {(openCase.estimateStart || openCase.estimateEnd) && (
                            <span>
                              Estimate:{' '}
                              <strong className="font-mono text-slate-800 dark:text-slate-200">
                                {openCase.estimateStart
                                  ? formatDateCompact(openCase.estimateStart)
                                  : '?'}
                                {openCase.estimateEnd
                                  ? ` – ${formatDateCompact(openCase.estimateEnd)}`
                                  : ''}
                              </strong>
                            </span>
                          )}
                        </div>

                        {(athlete.availability === 'Restricted' ||
                          allowed.length > 0 ||
                          notAllowed.length > 0 ||
                          coachInstr) && (
                          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 dark:border-slate-800 dark:bg-slate-800/30">
                            {allowed.length > 0 && (
                              <div>
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  Allowed:{' '}
                                </span>
                                <span>{allowed.join(', ')}</span>
                              </div>
                            )}
                            {notAllowed.length > 0 && (
                              <div>
                                <span className="font-semibold text-rose-700 dark:text-rose-400">
                                  Not allowed:{' '}
                                </span>
                                <span>{notAllowed.join(', ')}</span>
                              </div>
                            )}
                            {athlete.availability === 'Restricted' && (
                              <div>
                                <span className="font-semibold">Competition: </span>
                                <span>{compAllowed ? 'Allowed' : 'Not allowed'}</span>
                              </div>
                            )}
                            {coachInstr && (
                              <div>
                                <span className="font-semibold">Guidance: </span>
                                <span>{coachInstr}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {openCase.athleteReleaseSummary && (
                          <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-800 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200">
                            <div className="font-semibold mb-0.5">Summary from Care Team</div>
                            {openCase.athleteReleaseSummary}
                          </div>
                        )}
                      </div>

                      {/* Return Plan Stage Ladder (Current Stage Highlighted Only) */}
                      {openCase.returnPlan && (
                        <div className="space-y-2">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            Return Plan Progress (Next review: {openCase.returnPlan.reviewDate})
                          </div>
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                            {openCase.returnPlan.stages.map((st) => {
                              const isCurrent =
                                st.stageNumber === openCase.returnPlan!.currentStageNumber;
                              const isPast =
                                st.stageNumber < openCase.returnPlan!.currentStageNumber;
                              return (
                                <div
                                  key={st.stageNumber}
                                  className={cn(
                                    'rounded-lg border px-3 py-2',
                                    isCurrent
                                      ? 'border-indigo-600 bg-indigo-50 text-indigo-950 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-100'
                                      : isPast
                                      ? 'border-emerald-200 bg-emerald-50/40 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/20 dark:text-emerald-300'
                                      : 'border-slate-200 text-slate-400 dark:border-slate-800'
                                  )}
                                >
                                  <div className="font-mono text-[10px]">
                                    Stage {st.stageNumber} {isCurrent ? '· Current' : isPast ? '· Done' : ''}
                                  </div>
                                  <div className="font-medium mt-0.5">{st.name}</div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Ask to Return / I'm not ready */}
                      {athlete.availability !== 'Fit' && (
                        <div className="flex flex-wrap gap-2 pt-2">
                          <Button
                            size="sm"
                            className="min-h-[44px] sm:min-h-0"
                            disabled={Boolean(openCase.athleteRequestedReturn)}
                            onClick={() => {
                              athleteAskToReturn(openCase.id);
                              showActionToast('Return check request sent to medical team');
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {openCase.athleteRequestedReturn
                              ? 'Return Request Sent'
                              : 'Ask to return'}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-[44px] sm:min-h-0"
                            onClick={() => setNotReadyOpen(true)}
                          >
                            <AlertCircle className="h-3.5 w-3.5" />
                            I&apos;m not ready
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : athlete.otherAvailability ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    Non-medical unavailability
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    {athlete.otherAvailability.reason} · Reported{' '}
                    {athlete.otherAvailability.reportedAt.slice(0, 10)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Staff can clear this non-medical status once resolved.
                  </div>
                </div>
              ) : (
                <p className="text-slate-500">
                  No open injury or illness cases. You are cleared for full training.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* "I'm not ready" Modal */}
      <Dialog open={notReadyOpen} onOpenChange={setNotReadyOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Let Care Team Know You&apos;re Not Ready</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <textarea
              rows={3}
              value={notReadyNote}
              onChange={(e) => setNotReadyNote(e.target.value)}
              placeholder="Describe what still feels sore or limited..."
              className="w-full rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setNotReadyOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!openCase || !notReadyNote.trim()) {
                    showErrorToast('Enter a brief note');
                    return;
                  }
                  athleteNotReady(openCase.id, notReadyNote.trim());
                  setNotReadyOpen(false);
                  setNotReadyNote('');
                  showActionToast('Update sent to your care team');
                }}
              >
                Send Update
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
