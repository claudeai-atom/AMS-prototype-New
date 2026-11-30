import { BellRing, CheckCircle2, Lock, Settings2, ShieldCheck, UserCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DEMO_THRESHOLDS,
  getCaseDisplayStage,
  getInactionAlerts,
  hasCaseOwner,
  isCaseOpen,
} from '../../lib/caseRules';
import { computeAttendanceMetrics } from '../../lib/monitoring';
import {
  canAssignPrivateSupervisor,
  filterEligibleSupervisors,
  formatAthleteNamesCompact,
  getEligibleSupervisorRoles,
  getPublicSessions,
  getSessionSupervisorIds,
} from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { addDays, deriveSessionLifecycle, formatDurationMins, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { AttendanceStatus } from '../../types/ams';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { AthleteStatusLine } from '../ui/status-badge';

export function AdminDashboard() {
  const {
    activeUserId,
    demoClock,
    sessions,
    athletes,
    rosters,
    venues,
    users,
    programmes,
    cases,
    hooperEntries,
    settings,
    nudgeSupervisor,
    approveLeaveRecord,
    assignClinicianToCase,
    assignPrivateSupervisor,
    setPrimaryMedic,
    updateSettings,
    openSession,
    openAthleteProfile,
    setNav,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);
  const medics = users.filter((u) => u.roles.includes('Medic'));
  const physios = users.filter((u) => u.roles.includes('Physiotherapist'));
  const activeAthletes = useMemo(
    () => athletes.filter((a) => a.status !== 'Deactivated'),
    [athletes]
  );
  const publicSessions = useMemo(() => getPublicSessions(sessions), [sessions]);
  const visibleProgrammes = useMemo(
    () => programmes.filter((p) => p.ownerRole !== 'Psychologist'),
    [programmes]
  );

  const unassignedPrivates = useMemo(
    () => sessions.filter((s) => canAssignPrivateSupervisor(s, 'Admin')),
    [sessions]
  );

  const [assignTargetCaseId, setAssignTargetCaseId] = useState<string | null>(null);
  const [assignClinicianRole, setAssignClinicianRole] = useState<'Medic' | 'Physiotherapist'>('Medic');
  const [assignClinicianId, setAssignClinicianId] = useState(medics[0]?.id ?? 'user-meera');
  const [assignReason, setAssignReason] = useState('Balanced on-duty clinical caseload');
  const [closureDateDraft, setClosureDateDraft] = useState('');
  const [assignPrivSessionId, setAssignPrivSessionId] = useState<string | null>(null);
  const [assignPrivSupId, setAssignPrivSupId] = useState<string>('');

  // Attendance & Engagement metrics (public sessions only)
  const conductedSessions = useMemo(
    () =>
      publicSessions.filter(
        (s) =>
          s.date <= today &&
          s.explicitState !== 'Cancelled' &&
          s.outcome !== 'Not Conducted' &&
          deriveSessionLifecycle(s, demoClock) === 'Completed'
      ),
    [publicSessions, today, demoClock]
  );

  const centreMetrics = useMemo(() => {
    const allStatuses: AttendanceStatus[] = [];
    for (const s of conductedSessions) {
      for (const aid of s.athleteIds) {
        if (s.attendance[aid]?.addedInError) continue;
        allStatuses.push(s.attendance[aid]?.status ?? 'Not Marked');
      }
    }
    return computeAttendanceMetrics(allStatuses);
  }, [conductedSessions]);

  // Weekly trend (4 weeks)
  const weeklyTrendData = useMemo(() => {
    return [3, 2, 1, 0].map((wAgo) => {
      const wEnd = addDays(today, -wAgo * 7);
      const wStart = addDays(wEnd, -6);
      const statuses: AttendanceStatus[] = [];
      for (const s of conductedSessions) {
        if (s.date >= wStart && s.date <= wEnd) {
          for (const aid of s.athleteIds) {
            if (s.attendance[aid]?.addedInError) continue;
            statuses.push(s.attendance[aid]?.status ?? 'Not Marked');
          }
        }
      }
      const m = computeAttendanceMetrics(statuses);
      return {
        week: `${wStart.slice(5)}`,
        Attendance: m.attendancePct ?? 0,
        Engagement: m.engagementPct ?? 0,
      };
    });
  }, [conductedSessions, today]);

  // Hours by session type (public sessions only)
  const hoursByType = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of publicSessions) {
      if (s.explicitState === 'Cancelled' || s.outcome === 'Not Conducted') continue;
      const hrs = formatDurationMins(s.startTime, s.endTime) / 60;
      map.set(s.type, Number(((map.get(s.type) ?? 0) + hrs).toFixed(1)));
    }
    return Array.from(map.entries()).map(([type, hours]) => ({
      type: type.replace('Strength & Conditioning', 'S&C').replace('Meeting/Camp Admin', 'Admin'),
      hours,
    }));
  }, [publicSessions]);

  // Unmarked attendance by supervisor (ALL completed non-private sessions with Not Marked)
  const unmarkedBySupervisor = useMemo(() => {
    const rows: Array<{ sessionId: string; title: string; date: string; supervisorName: string; count: number; remindedAt?: string }> = [];
    for (const s of conductedSessions) {
      const unmarked = s.athleteIds.filter(
        (aid) =>
          !s.attendance[aid]?.addedInError &&
          (s.attendance[aid]?.status ?? 'Not Marked') === 'Not Marked'
      ).length;
      if (unmarked > 0) {
        const supNames = getSessionSupervisorIds(s)
          .map((id) => users.find((u) => u.id === id)?.name)
          .filter(Boolean)
          .join(', ');
        rows.push({
          sessionId: s.id,
          title: s.title,
          date: s.date,
          supervisorName: supNames || 'Staff',
          count: unmarked,
          remindedAt: s.nudgeSentAt,
        });
      }
    }
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [conductedSessions, users]);

  // Roster attendance ranking (lowest first)
  const rosterStats = useMemo(() => {
    return rosters
      .map((r) => {
        const statuses: AttendanceStatus[] = [];
        for (const s of conductedSessions) {
          if (s.rosterId === r.id) {
            for (const aid of s.athleteIds) {
              if (s.attendance[aid]?.addedInError) continue;
              statuses.push(s.attendance[aid]?.status ?? 'Not Marked');
            }
          }
        }
        const m = computeAttendanceMetrics(statuses);
        const rAth = activeAthletes.filter((a) => r.athleteIds.includes(a.id));
        const hooperDoneToday = rAth.filter((a) =>
          hooperEntries.some((h) => h.athleteId === a.id && h.date === today)
        ).length;
        return {
          roster: r,
          attPct: m.attendancePct,
          engPct: m.engagementPct,
          hooperDoneToday,
          totalAth: rAth.length,
        };
      })
      .sort((a, b) => (a.attPct ?? 101) - (b.attPct ?? 101));
  }, [rosters, conductedSessions, activeAthletes, hooperEntries, today]);

  // Athletes needing attention (< threshold or 3 consecutive Absent)
  const athletesNeedingAttention = useMemo(() => {
    const list: Array<{ athlete: typeof athletes[number]; attPct: number | null; consecAbsent: number }> = [];
    for (const a of activeAthletes) {
      const statuses: AttendanceStatus[] = [];
      const orderedSessions = [...conductedSessions]
        .filter((s) => s.athleteIds.includes(a.id) && !s.attendance[a.id]?.addedInError)
        .sort((x, y) => x.date.localeCompare(y.date));
      let consecAbsent = 0;
      let maxConsec = 0;
      for (const s of orderedSessions) {
        const st = s.attendance[a.id]?.status ?? 'Not Marked';
        statuses.push(st);
        if (st === 'Absent') {
          consecAbsent++;
          if (consecAbsent > maxConsec) maxConsec = consecAbsent;
        } else if (st !== 'Not Marked') {
          consecAbsent = 0;
        }
      }
      const m = computeAttendanceMetrics(statuses);
      if ((m.attendancePct !== null && m.attendancePct < settings.needsAttentionPct) || maxConsec >= 3) {
        list.push({ athlete: a, attPct: m.attendancePct, consecAbsent: maxConsec });
      }
    }
    return list;
  }, [activeAthletes, conductedSessions, settings.needsAttentionPct]);

  // Pending Leave conversions (public sessions only)
  const pendingLeaves = useMemo(() => {
    const out: Array<{ sessionId: string; title: string; date: string; athleteId: string; athleteName: string }> = [];
    for (const s of publicSessions) {
      for (const aid of s.athleteIds) {
        if (!s.attendance[aid]?.addedInError && s.attendance[aid]?.status === 'Leave') {
          const ath = athletes.find((a) => a.id === aid);
          out.push({
            sessionId: s.id,
            title: s.title,
            date: s.date,
            athleteId: aid,
            athleteName: ath?.name ?? aid,
          });
        }
      }
    }
    return out;
  }, [publicSessions, athletes]);

  // Medical oversight: stage, owner(s), age & inaction alerts ONLY (zero clinical content!)
  const oversightCases = useMemo(() => {
    return cases
      .filter((c) => isCaseOpen(c))
      .map((c) => {
        const ath = athletes.find((a) => a.id === c.athleteId);
        const medicOwner = users.find((u) => u.id === c.assignedMedicId)?.name;
        const physioOwner = users.find((u) => u.id === c.assignedPhysioId)?.name;
        const owners = [medicOwner, physioOwner].filter(Boolean).join(' · ') || 'Unclaimed';
        const alerts = getInactionAlerts(c, demoClock);
        const ageLabel =
          alerts.ageHours < 24
            ? `${Math.max(1, Math.round(alerts.ageHours))}h`
            : `${Math.floor(alerts.ageHours / 24)}d`;
        return {
          id: c.id,
          athleteName: ath?.name ?? 'Athlete',
          stage: getCaseDisplayStage(c),
          hasOwner: hasCaseOwner(c),
          priority: c.priority,
          ownerName: owners,
          ageHours: alerts.ageHours,
          ageLabel,
          unclaimedAlertAdmin: alerts.unclaimedAlertAdmin,
          ownerInactionAlert: alerts.ownerInactionAlert,
          adminEscalationAlert: alerts.adminEscalationAlert,
          assignedMedicId: c.assignedMedicId,
          assignedPhysioId: c.assignedPhysioId,
        };
      })
      .sort((a, b) => b.ageHours - a.ageHours);
  }, [cases, athletes, users, demoClock]);

  const todaysCount = publicSessions.filter((s) => s.date === today).length;
  const fitCount = activeAthletes.filter((a) => a.availability === 'Fit').length;
  const restrictedAthletes = activeAthletes.filter((a) => a.availability === 'Restricted');
  const unfitCount = activeAthletes.filter((a) => a.availability === 'Unfit').length;

  return (
    <div className="space-y-5">
      {/* KPI Strip: Today at a glance */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-slate-500">Centre Attendance</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums">
                {centreMetrics.attendancePct !== null ? `${centreMetrics.attendancePct}%` : '—'}
              </span>
              <span className="text-xs text-slate-400">Target {settings.attendanceTargetPct}%</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-slate-500">Centre Engagement</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                {centreMetrics.engagementPct !== null ? `${centreMetrics.engagementPct}%` : '—'}
              </span>
              <span className="text-xs text-slate-400">Includes excused</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-slate-500">Today&apos;s Sessions &amp; People</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {todaysCount} <span className="text-xs font-sans font-normal text-slate-500">sessions · {activeAthletes.length} active athletes</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-slate-500">Availability Snapshot</div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-400">{fitCount} Fit</span> ·{' '}
              <span className="text-amber-700 dark:text-amber-400">{restrictedAthletes.length} Mod</span> ·{' '}
              <span className="text-rose-700 dark:text-rose-400">{unfitCount} Unfit</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Centre Attendance &amp; Engagement Trend (Target {settings.attendanceTargetPct}%)</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weeklyTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                <YAxis domain={[50, 100]} tick={{ fontSize: 11 }} />
                <RechartsTooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine
                  y={settings.attendanceTargetPct}
                  stroke="#4f46e5"
                  strokeDasharray="4 4"
                  label={{ value: `Target ${settings.attendanceTargetPct}%`, fontSize: 10, fill: '#4f46e5' }}
                />
                <Line type="monotone" dataKey="Attendance" stroke="#0f172a" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="Engagement" stroke="#4f46e5" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Scheduled Hours by Type</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hoursByType} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="type" type="category" width={92} tick={{ fontSize: 10 }} />
                <RechartsTooltip />
                <Bar dataKey="hours" fill="#4f46e5" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Operations Row: Unmarked + Leave + Athletes Needing Attention */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Unmarked Attendance ({unmarkedBySupervisor.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs max-h-80 overflow-y-auto">
            {unmarkedBySupervisor.length === 0 ? (
              <p className="text-slate-500">All completed sessions fully marked.</p>
            ) : (
              unmarkedBySupervisor.map((row) => (
                <div key={row.sessionId} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 dark:border-slate-800">
                  <div className="min-w-0">
                    <button
                      onClick={() => openSession(row.sessionId)}
                      className="font-medium truncate block text-left hover:text-indigo-600 cursor-pointer"
                    >
                      {row.title}
                    </button>
                    <div className="text-[11px] text-slate-500">
                      {row.supervisorName} · {row.date} · {row.count} unmarked
                      {row.remindedAt ? ` · Last reminded ${row.remindedAt.replace('T', ' ')}` : ''}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px] px-2 shrink-0"
                    onClick={() => {
                      nudgeSupervisor(row.sessionId);
                      showActionToast(`Sent reminder to ${row.supervisorName}`, false);
                    }}
                  >
                    <BellRing className="h-3 w-3" />
                    Remind
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Leave &amp; Excused Conversion</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {pendingLeaves.length === 0 ? (
              <p className="text-slate-500">No Leave records awaiting Approved Leave conversion.</p>
            ) : (
              pendingLeaves.map((l) => (
                <div key={`${l.sessionId}-${l.athleteId}`} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 dark:border-slate-800">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{l.athleteName}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {l.date} · {l.title}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    className="h-7 text-[11px] px-2.5 shrink-0"
                    onClick={() => {
                      approveLeaveRecord(l.sessionId, l.athleteId);
                      showActionToast(`Converted to Approved Leave for ${l.athleteName}`);
                    }}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Approve Leave
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Athletes Needing Attention</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {athletesNeedingAttention.length === 0 ? (
              <p className="text-slate-500">
                No athletes below {settings.needsAttentionPct}% or 3 consecutive Absent.
              </p>
            ) : (
              athletesNeedingAttention.map((item) => (
                <div key={item.athlete.id} className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50/40 p-2.5 dark:border-rose-900 dark:bg-rose-950/20">
                  <div>
                    <button
                      onClick={() => openAthleteProfile(item.athlete.id)}
                      className="font-medium hover:text-indigo-600 cursor-pointer"
                    >
                      {item.athlete.name}
                    </button>
                    <div className="text-[11px] text-slate-500">
                      {item.consecAbsent >= 3
                        ? `${item.consecAbsent} consecutive Absent`
                        : `Attendance ${item.attPct}%`}
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {item.attPct !== null ? `${item.attPct}%` : '—'}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Roster Monitoring Counts + Restricted Status List (No Causes!) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Lowest-Attendance Rosters &amp; Wellness Completion (Counts Only)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {rosterStats.map((rs) => (
              <div key={rs.roster.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3 dark:border-slate-800">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{rs.roster.name}</div>
                  <div className="text-[11px] text-slate-500">
                    Morning check today: {rs.hooperDoneToday}/{rs.totalAth} logged
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="font-semibold">
                    {rs.attPct !== null ? `${rs.attPct}% Att` : '— Att'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {rs.engPct !== null ? `${rs.engPct}% Eng` : '— Eng'}
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Restricted Athletes (Limits Only · No Cause)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {restrictedAthletes.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 dark:border-slate-800">
                <div>
                  <button
                    onClick={() => openAthleteProfile(a.id)}
                    className="font-medium hover:text-indigo-600 cursor-pointer"
                  >
                    {a.name}
                  </button>
                  <div className="mt-1">
                    <AthleteStatusLine athlete={a} cases={cases} today={today} compact />
                  </div>
                </div>
                <span className="text-[11px] text-slate-400">
                  {rosters.find((r) => r.id === a.rosterId)?.name}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Medical Oversight (Stage, Owner & Age Only · Zero Clinical Content) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              Medical Oversight (Stage, Owner &amp; Age Only)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {oversightCases.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 dark:border-slate-800">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                    <span>{c.athleteName}</span>
                    <span>·</span>
                    <span>{c.stage}</span>
                    {c.priority === 'Urgent' && (
                      <span className="rounded border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                        Urgent
                      </span>
                    )}
                    {c.unclaimedAlertAdmin && (
                      <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Unclaimed &gt;{DEMO_THRESHOLDS.unclaimedAdminAlertHours}h ({DEMO_THRESHOLDS.label})
                      </span>
                    )}
                    {c.adminEscalationAlert ? (
                      <span className="rounded border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                        Escalated &gt;28h ({DEMO_THRESHOLDS.label})
                      </span>
                    ) : c.ownerInactionAlert ? (
                      <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Owner inaction &gt;24h ({DEMO_THRESHOLDS.label})
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Owner: {c.ownerName} · Age: {c.ageLabel}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] shrink-0"
                  onClick={() => {
                    setAssignTargetCaseId(c.id);
                    setAssignClinicianRole('Medic');
                    setAssignClinicianId(c.assignedMedicId ?? medics[0]?.id ?? '');
                    setAssignReason('Balanced on-duty clinical caseload');
                  }}
                >
                  <UserCheck className="h-3 w-3" />
                  Assign / Reassign
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Primary Medic per Athlete &amp; Set-Up Health</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-center dark:border-slate-800 dark:bg-slate-800/50">
              <div>
                <div className="font-mono text-base font-semibold">{rosters.length}</div>
                <div className="text-[11px] text-slate-500">Rosters</div>
              </div>
              <div>
                <div className="font-mono text-base font-semibold">{venues.length}</div>
                <div className="text-[11px] text-slate-500">Venues</div>
              </div>
              <div>
                <div className="font-mono text-base font-semibold">{visibleProgrammes.length}</div>
                <div className="text-[11px] text-slate-500">Programmes</div>
              </div>
            </div>
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {activeAthletes.slice(0, 8).map((a) => (
                <div key={a.id} className="flex items-center justify-between px-3 py-2">
                  <span className="font-medium">{a.name}</span>
                  <select
                    aria-label={`Primary medic for ${a.name}`}
                    value={a.primaryMedicId}
                    onChange={(e) => {
                      setPrimaryMedic(a.id, e.target.value);
                      showActionToast(`Updated primary Medic for ${a.name}`);
                    }}
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                  >
                    {medics.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.onDuty ? 'On duty' : 'Off duty'})
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setNav('rosters')}>
                Manage Rosters &amp; Venues
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Centre Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-indigo-600" />
            Centre Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-4 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">Attendance Target (%)</label>
            <input
              type="number"
              min={50}
              max={100}
              value={settings.attendanceTargetPct}
              onChange={(e) =>
                updateSettings({ attendanceTargetPct: Number(e.target.value) || 85 })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">Needs-Attention Threshold (%)</label>
            <input
              type="number"
              min={40}
              max={95}
              value={settings.needsAttentionPct}
              onChange={(e) =>
                updateSettings({ needsAttentionPct: Number(e.target.value) || 75 })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Morning Check Time (+{settings.reminderOffsetHours}h reminder)
            </label>
            <input
              type="time"
              value={settings.morningCheckTime}
              onChange={(e) => updateSettings({ morningCheckTime: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">Pause Morning Check (Closure Date)</label>
            <div className="flex gap-1.5">
              <input
                type="date"
                value={closureDateDraft}
                onChange={(e) => setClosureDateDraft(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (!closureDateDraft) return;
                  updateSettings({
                    closureDates: [...settings.closureDates, closureDateDraft],
                  });
                  setClosureDateDraft('');
                  showActionToast(`Paused check for closure date ${closureDateDraft}`);
                }}
              >
                Add
              </Button>
            </div>
            {settings.closureDates.length > 0 && (
              <div className="text-[11px] text-slate-500 font-mono">
                Paused: {settings.closureDates.join(', ')}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Unassigned Private Sessions (Admin assigns eligible supervisor without seeing details) */}
      {unassignedPrivates.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-slate-500" />
              Unassigned Private Sessions ({unassignedPrivates.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {unassignedPrivates.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div>
                  <div className="font-semibold flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-slate-500" />
                    Unavailable · {formatAthleteNamesCompact(s.athleteIds, athletes)}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {s.date} · {s.startTime}–{s.endTime}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => {
                    const eligible = filterEligibleSupervisors(users, s.type, true).filter(
                      (u) => u.id !== activeUserId
                    );
                    setAssignPrivSessionId(s.id);
                    setAssignPrivSupId(eligible[0]?.id ?? '');
                  }}
                >
                  Assign Psychologist
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Assign / Reassign Clinician Modal */}
      <Dialog open={Boolean(assignTargetCaseId)} onOpenChange={(o) => !o && setAssignTargetCaseId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Assign / Reassign Clinician</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              {(['Medic', 'Physiotherapist'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setAssignClinicianRole(r);
                    const list = r === 'Medic' ? medics : physios;
                    setAssignClinicianId(list[0]?.id ?? '');
                  }}
                  className={`rounded-lg border px-3 py-2 font-medium cursor-pointer ${
                    assignClinicianRole === r
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <select
              value={assignClinicianId}
              onChange={(e) => setAssignClinicianId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {(assignClinicianRole === 'Medic' ? medics : physios).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.roles.includes('Medic') ? ` (${c.onDuty ? 'On duty' : 'Off duty'})` : ''}
                </option>
              ))}
            </select>
            <input
              value={assignReason}
              onChange={(e) => setAssignReason(e.target.value)}
              placeholder="Assignment reason..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setAssignTargetCaseId(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!assignTargetCaseId || !assignClinicianId || !assignReason.trim()) {
                    showErrorToast('Select a clinician and enter a reason');
                    return;
                  }
                  assignClinicianToCase(
                    assignTargetCaseId,
                    assignClinicianId,
                    assignClinicianRole,
                    assignReason.trim()
                  );
                  setAssignTargetCaseId(null);
                  showActionToast(`${assignClinicianRole} assigned to case`);
                }}
              >
                Assign
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Assign Psychologist to Private Session Modal */}
      {(() => {
        const target = unassignedPrivates.find((x) => x.id === assignPrivSessionId);
        const eligible = target
          ? filterEligibleSupervisors(users, target.type, true).filter((u) => u.id !== activeUserId)
          : [];
        const hasClash = Boolean(
          target &&
            assignPrivSupId &&
            sessions.some(
              (other) =>
                other.id !== target.id &&
                other.explicitState !== 'Cancelled' &&
                other.date === target.date &&
                getSessionSupervisorIds(other).includes(assignPrivSupId) &&
                target.startTime < other.endTime &&
                target.endTime > other.startTime
            )
        );
        return (
          <Dialog open={Boolean(target)} onOpenChange={(o) => !o && setAssignPrivSessionId(null)}>
            <DialogContent className="max-w-sm">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-slate-500" />
                  Assign Psychologist · Unavailable
                </DialogTitle>
              </DialogHeader>
              {target && (
                <div className="space-y-3 text-xs">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                    <div>Athlete(s): {formatAthleteNamesCompact(target.athleteIds, athletes, 6)}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {target.date} · {target.startTime}–{target.endTime}
                    </div>
                  </div>
                  <select
                    value={assignPrivSupId}
                    onChange={(e) => setAssignPrivSupId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {eligible.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                  {hasClash && (
                    <p className="text-[11px] text-rose-600">
                      This Psychologist is already supervising an overlapping session at this time.
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setAssignPrivSessionId(null)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      disabled={hasClash || !assignPrivSupId}
                      onClick={() => {
                        const sup = eligible.find((u) => u.id === assignPrivSupId);
                        if (!sup) {
                          showErrorToast('Select an eligible Psychologist');
                          return;
                        }
                        if (hasClash) {
                          showErrorToast('Double-booking clash detected across roles');
                          return;
                        }
                        const roles = getEligibleSupervisorRoles(target.type, true);
                        const role =
                          (roles && sup.roles.find((r) => roles.includes(r))) ?? sup.roles[0];
                        assignPrivateSupervisor(target.id, sup.id, role, 'Assigned by Admin');
                        setAssignPrivSessionId(null);
                        showActionToast(`Assigned Psychologist ${sup.name}`);
                      }}
                    >
                      Assign Psychologist
                    </Button>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
        );
      })()}
    </div>
  );
}
