import { CheckCircle2, Search, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { canClearOtherUnfit, getReportPermissions } from '../../lib/caseRules';
import { canViewFullDob } from '../../lib/libraryRules';
import {
  computeAthleteLoadMetrics,
  computeAthleteMonitoring,
  computeAttendanceMetrics,
} from '../../lib/monitoring';
import { getPublicSessions } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  ROSTER_SPORTS,
  type Athlete,
  type AttendanceStatus,
  type AvailabilityStatus,
  type Gender,
} from '../../types/ams';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { EmptyState } from '../ui/state-wrappers';
import { AthleteStatusLine, ReadinessChip } from '../ui/status-badge';
import { canCoachSeeAthleteForRequest } from '../../lib/nutritionRules';
import { CoachNutritionRequestControl } from '../nutrition/NutritionRequestModal';
import { MarkAvailabilityModal } from './MarkAvailabilityModal';

export function AthletesPage() {
  const {
    athletes,
    rosters,
    sessions,
    cases,
    users,
    hooperEntries,
    demoClock,
    activeRole,
    activeUserId,
    openAthleteProfile,
    clearOtherUnfit,
  } = useAmsStore();

  const activeUser = users.find((u) => u.id === activeUserId);
  const showDob = canViewFullDob(activeRole, activeUser?.athleteId);

  const [search, setSearch] = useState('');
  const [sportFilter, setSportFilter] = useState<string>('ALL');
  const [genderFilter, setGenderFilter] = useState<'ALL' | Gender>('ALL');
  const [rosterFilter, setRosterFilter] = useState<string>('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState<'ALL' | AvailabilityStatus>('ALL');
  const [statusFilter, setStatusFilter] = useState<'Active' | 'Deactivated' | 'ALL'>('Active');
  const [markTarget, setMarkTarget] = useState<Athlete | null>(null);
  const [clearOtherTarget, setClearOtherTarget] = useState<Athlete | null>(null);
  const [clearOtherReason, setClearOtherReason] = useState('');

  const { date: today } = parseClock(demoClock);
  const publicSessions = useMemo(() => getPublicSessions(sessions), [sessions]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return athletes
      .filter((a) => {
        const athStatus = a.status ?? 'Active';
        if (statusFilter === 'Active' && athStatus === 'Deactivated') return false;
        if (statusFilter === 'Deactivated' && athStatus !== 'Deactivated') return false;
        if (q && !a.name.toLowerCase().includes(q)) return false;
        if (
          sportFilter !== 'ALL' &&
          a.sport !== sportFilter &&
          !a.sportDetails.some((sd) => sd.sport === sportFilter)
        ) {
          return false;
        }
        if (genderFilter !== 'ALL' && a.gender !== genderFilter) return false;
        if (rosterFilter !== 'ALL') {
          const matchingRoster = rosters.find((r) => r.id === rosterFilter);
          const inRoster =
            a.rosterId === rosterFilter || Boolean(matchingRoster?.athleteIds.includes(a.id));
          if (!inRoster) return false;
        }
        if (availabilityFilter !== 'ALL' && a.availability !== availabilityFilter) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((athlete) => {
        const athRosters = rosters.filter(
          (r) => r.id === athlete.rosterId || r.athleteIds.includes(athlete.id)
        );
        const conductedPublic = publicSessions.filter(
          (s) =>
            s.date <= today &&
            s.athleteIds.includes(athlete.id) &&
            !s.attendance[athlete.id]?.addedInError &&
            s.explicitState !== 'Cancelled' &&
            s.outcome !== 'Not Conducted'
        );
        const att = computeAttendanceMetrics(
          conductedPublic.map(
            (s) => s.attendance[athlete.id]?.status ?? 'Not Marked'
          ) as AttendanceStatus[]
        );
        const mon = computeAthleteMonitoring(athlete, hooperEntries, publicSessions, demoClock);
        const load = computeAthleteLoadMetrics(athlete.id, publicSessions, demoClock);

        return {
          athlete,
          rosterNames: athRosters.map((r) => r.name).join(', ') || 'Unassigned',
          att,
          mon,
          load,
        };
      });
  }, [
    athletes,
    rosters,
    publicSessions,
    hooperEntries,
    demoClock,
    today,
    search,
    sportFilter,
    genderFilter,
    rosterFilter,
    availabilityFilter,
    statusFilter,
  ]);

  const showActionsColumn = useMemo(
    () =>
      rows.some(({ athlete }) => {
        if (athlete.status === 'Deactivated') return false;
        const perm = getReportPermissions(athlete.id, activeUserId, activeRole, rosters, sessions);
        const canClear = canClearOtherUnfit(athlete, activeUserId, activeRole, rosters, sessions);
        const canCoachReq =
          activeRole === 'Coach' &&
          canCoachSeeAthleteForRequest(athlete, activeUserId, rosters);
        return perm.canReport || canClear || canCoachReq;
      }),
    [rows, activeUserId, activeRole, rosters, sessions]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Athletes</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Alphabetical directory · Attendance and Staff-rated load exclude private sessions.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          {rows.length} shown
        </span>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-3.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search athlete by name..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <select
              value={sportFilter}
              onChange={(e) => setSportFilter(e.target.value)}
              aria-label="Filter by sport"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">All sports</option>
              {ROSTER_SPORTS.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>

            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value as 'ALL' | Gender)}
              aria-label="Filter by gender"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">All genders</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>

            <select
              value={rosterFilter}
              onChange={(e) => setRosterFilter(e.target.value)}
              aria-label="Filter by roster"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">All rosters</option>
              {rosters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>

            <div className="flex gap-1.5">
              <select
                value={availabilityFilter}
                onChange={(e) => setAvailabilityFilter(e.target.value as 'ALL' | AvailabilityStatus)}
                aria-label="Filter by availability"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="ALL">All availability</option>
                <option value="Fit">Fit</option>
                <option value="Restricted">Restricted</option>
                <option value="Unfit">Unfit</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'Active' | 'Deactivated' | 'ALL')
                }
                aria-label="Filter deactivated athletes"
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="Active">Active</option>
                <option value="Deactivated">Deactivated</option>
                <option value="ALL">Active + Deactivated</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          title="No matching athletes"
          description="Adjust your search or filters to view athletes."
          ctaLabel="Reset filters"
          onCta={() => {
            setSearch('');
            setSportFilter('ALL');
            setGenderFilter('ALL');
            setRosterFilter('ALL');
            setAvailabilityFilter('ALL');
            setStatusFilter('Active');
          }}
        />
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Athlete</th>
                  <th className="px-3 py-3">Sport</th>
                  <th className="px-3 py-3">Gender</th>
                  <th className="px-3 py-3">Roster(s)</th>
                  <th className="px-3 py-3">Availability</th>
                  <th className="px-3 py-3">Status vs baseline</th>
                  <th className="px-3 py-3">
                    Attendance %
                    <div className="font-normal normal-case text-[10px] text-slate-400">
                      Excludes private sessions
                    </div>
                  </th>
                  <th className="px-3 py-3">
                    This week&apos;s load
                    <div className="font-normal normal-case text-[10px] text-slate-400">
                      Staff-rated load · Excludes private sessions
                    </div>
                  </th>
                  {showActionsColumn && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map(({ athlete, rosterNames, att, mon, load }) => {
                  const initials = athlete.name
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  const isDeactivated = athlete.status === 'Deactivated';
                  return (
                    <tr
                      key={athlete.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3">
                        <button
                          onClick={() => openAthleteProfile(athlete.id)}
                          className="flex items-center gap-2.5 text-left font-medium text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400 cursor-pointer"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[11px] font-semibold text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
                            {initials}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span>{athlete.name}</span>
                              {isDeactivated && (
                                <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  Deactivated
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-normal text-slate-400 font-mono tabular-nums">
                              {athlete.age}y{athlete.isMinor ? ' · Minor' : ''}
                              {showDob ? ` · DOB ${athlete.dateOfBirth}` : ''}
                            </div>
                          </div>
                        </button>
                      </td>
                      <td className="px-3 py-3 text-slate-700 dark:text-slate-300">
                        <div>{athlete.mainSport || athlete.sport}</div>
                        {athlete.sportDetails.length > 1 && (
                          <div className="text-[10px] text-indigo-600 dark:text-indigo-400">
                            +{athlete.sportDetails.length - 1} other sport
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-slate-600 dark:text-slate-400">
                        {athlete.gender}
                      </td>
                      <td className="px-3 py-3 text-slate-600 dark:text-slate-300">
                        {rosterNames}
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
                        <ReadinessChip status={mon.statusVsBaseline} />
                      </td>
                      <td className="px-3 py-3 font-mono tabular-nums font-medium">
                        {att.attendancePct !== null ? `${att.attendancePct}%` : '—'}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5 font-mono tabular-nums font-medium">
                          <span>{load.weeklyActualLoad} AU</span>
                          {load.weeklyIncomplete && (
                            <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              Incomplete
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {load.weeklyCoverageLabel}
                        </div>
                      </td>
                      {showActionsColumn && (
                        <td className="px-4 py-3 text-right">
                          {!isDeactivated && (() => {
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
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {perm.canReport && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px] text-rose-700 border-rose-200 hover:bg-rose-50 dark:text-rose-300 dark:border-rose-900 dark:hover:bg-rose-950/40"
                                    onClick={() => setMarkTarget(athlete)}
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
                                    variant="outline"
                                    className="h-7 text-[11px] text-emerald-700 border-emerald-200 hover:bg-emerald-50 dark:text-emerald-300 dark:border-emerald-900 dark:hover:bg-emerald-950/40"
                                    onClick={() => {
                                      setClearOtherTarget(athlete);
                                      setClearOtherReason('');
                                    }}
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    Clear Other
                                  </Button>
                                )}
                                <CoachNutritionRequestControl athlete={athlete} compact />
                              </div>
                            );
                          })()}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Dialog
        open={Boolean(clearOtherTarget)}
        onOpenChange={(o) => {
          if (!o) {
            setClearOtherTarget(null);
            setClearOtherReason('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Clear Non-Medical Unfit · {clearOtherTarget?.name}</DialogTitle>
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
                placeholder="e.g., Personal conflict resolved / cleared to train"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setClearOtherTarget(null);
                  setClearOtherReason('');
                }}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!clearOtherTarget) return;
                  if (!clearOtherReason.trim()) {
                    showErrorToast('Enter a reason to clear this status');
                    return;
                  }
                  const res = clearOtherUnfit(clearOtherTarget.id, clearOtherReason.trim());
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Could not clear status');
                    return;
                  }
                  showActionToast(`${clearOtherTarget.name} set to Fit`);
                  setClearOtherTarget(null);
                  setClearOtherReason('');
                }}
              >
                Set Fit
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <MarkAvailabilityModal athlete={markTarget} onClose={() => setMarkTarget(null)} />
    </div>
  );
}
