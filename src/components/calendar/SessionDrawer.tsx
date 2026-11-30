import { CheckCircle2, ExternalLink, Gauge, Lock, MapPin, User, Users, X } from 'lucide-react';
import { useState } from 'react';
import { computeAttendanceMetrics } from '../../lib/monitoring';
import {
  canAssignPrivateSupervisor,
  canManageSessionLoad,
  canMarkSessionAttendance,
  canViewSessionDetails,
  filterEligibleSupervisors,
  formatAthleteNamesCompact,
  getPrimarySupervisorIds,
  getSessionSupervisorIds,
  getVisibleAthletesInSession,
  isSessionCollectingLoad,
  isSessionPrivate,
  sessionsOverlap,
} from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { cn, deriveSessionLifecycle, formatDurationMins, formatShortDate, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import { Button } from '../ui/button';
import {
  AthleteStatusLine,
  AttendanceChip,
  AvailabilityChip,
  SessionLifecycleBadge,
} from '../ui/status-badge';

export function SessionDrawer({
  sessionId,
  onClose,
}: {
  sessionId: string | null;
  onClose: () => void;
}) {
  const {
    sessions,
    rosters,
    venues,
    users,
    athletes,
    cases,
    programmes,
    demoClock,
    activeRole,
    activeUserId,
    openSession,
    openSessionLoad,
    openAthleteProfile,
    markAllPresent,
    assignPrivateSupervisor,
  } = useAmsStore();
  const { date: today } = parseClock(demoClock);

  const [pickedSupervisorId, setPickedSupervisorId] = useState('');

  if (!sessionId) return null;
  const session = sessions.find((s) => s.id === sessionId);
  if (!session) return null;

  const activeUser = users.find((u) => u.id === activeUserId);
  const canSee = canViewSessionDetails(session, activeUser, activeRole);
  const canAssign = canAssignPrivateSupervisor(session, activeRole);

  if (!canSee) {
    const eligibleSups = filterEligibleSupervisors(users, session.type, true).filter(
      (u) => u.id !== activeUserId
    );
    const chosenId = pickedSupervisorId || eligibleSups[0]?.id || '';
    const hasClash = Boolean(
      chosenId &&
        sessions.some(
          (other) =>
            other.id !== session.id &&
            other.explicitState !== 'Cancelled' &&
            other.date === session.date &&
            getSessionSupervisorIds(other).includes(chosenId) &&
            sessionsOverlap(session.startTime, session.endTime, other.startTime, other.endTime)
        )
    );
    const athNames = formatAthleteNamesCompact(session.athleteIds, athletes, 10);

    return (
      <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]">
        <div
          className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
          role="dialog"
          aria-label="Unavailable"
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-slate-500" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Unavailable
                </h2>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {formatShortDate(session.date)} · {session.startTime}–{session.endTime}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 p-5 space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="font-semibold text-slate-700 dark:text-slate-200">
                Private session block
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                Athlete(s): {athNames}
              </div>
              <div className="text-slate-500 font-mono tabular-nums">
                Time: {formatShortDate(session.date)} · {session.startTime}–{session.endTime}
              </div>
              <p className="text-slate-500 pt-1">
                Session details (title, type, programme, venue, notes, and attendance) are restricted to the assigned Psychologist supervisor and athlete.
              </p>
            </div>

            {canAssign && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-3 dark:border-indigo-900 dark:bg-indigo-950/30">
                <div className="font-semibold text-indigo-900 dark:text-indigo-200">
                  Assign Psychologist
                </div>
                <select
                  value={chosenId}
                  onChange={(e) => setPickedSupervisorId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {eligibleSups.map((u) => (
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
                <Button
                  size="sm"
                  disabled={hasClash || !chosenId}
                  onClick={() => {
                    const sup = eligibleSups.find((u) => u.id === chosenId);
                    if (!sup) {
                      showErrorToast('Select an eligible Psychologist');
                      return;
                    }
                    if (hasClash) {
                      showErrorToast('Double-booking clash detected across roles');
                      return;
                    }
                    assignPrivateSupervisor(session.id, sup.id, 'Psychologist', 'Assigned by Admin');
                    showActionToast(`Assigned Psychologist ${sup.name}`);
                    onClose();
                  }}
                >
                  Assign Psychologist
                </Button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const roster = rosters.find((r) => r.id === session.rosterId);
  const programme = programmes.find((p) => p.id === session.programmeId);
  const venue = venues.find((v) => v.id === session.venueId);
  const primarySupIds = getPrimarySupervisorIds(session);
  const primarySupLabel =
    primarySupIds.length > 0
      ? primarySupIds
          .map((id) => users.find((u) => u.id === id)?.name)
          .filter(Boolean)
          .join(', ')
      : 'Unassigned';
  const subList = session.substitutes ?? [];
  const lifecycle = deriveSessionLifecycle(session, demoClock);
  const scheduledMins = formatDurationMins(session.startTime, session.endTime);

  const canMarkAtt = canMarkSessionAttendance(session, activeUser, activeRole, demoClock);
  const canRateLoad =
    canManageSessionLoad(session, activeUser, activeRole) &&
    lifecycle === 'Completed' &&
    session.outcome !== 'Not Conducted';
  const isAthlete = activeRole === 'Athlete';
  const isPriv = isSessionPrivate(session);
  const collectingLoad = isSessionCollectingLoad(session);

  const displayedAthletes = getVisibleAthletesInSession(
    session,
    athletes,
    activeUser,
    activeRole
  );

  const metricIds = (
    isPriv && isAthlete ? displayedAthletes.map((a) => a.id) : session.athleteIds
  ).filter((aid) => !session.attendance[aid]?.addedInError);

  const attMetrics = computeAttendanceMetrics(
    metricIds.map((aid) => session.attendance[aid]?.status ?? 'Not Marked')
  );

  const rpeCount = collectingLoad
    ? metricIds.filter(
        (aid) =>
          session.attendance[aid]?.status === 'Present' &&
          typeof session.attendance[aid]?.rpe === 'number'
      ).length
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]">
      <div
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
        role="dialog"
        aria-label={session.title}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <SessionLifecycleBadge lifecycle={lifecycle} outcome={session.outcome} />
              <span className="text-xs text-slate-500 dark:text-slate-400">{session.type}</span>
              {isPriv && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 dark:text-violet-300">
                  <Lock className="h-3 w-3" /> Private
                </span>
              )}
              {session.isReconstructed && (
                <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  · Reconstructed
                </span>
              )}
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {session.title}
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums dark:text-slate-400">
              {formatShortDate(session.date)} · {session.startTime}–{session.endTime}
              {programme ? ` · ${programme.name}` : ''}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Metadata */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center gap-2">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-slate-700 dark:text-slate-200 truncate">
                {isPriv && isAthlete
                  ? '1-on-1 Session'
                  : roster?.name ?? session.rosterNameSnapshot ?? 'Programme Group'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-slate-700 dark:text-slate-200">{venue?.name}</span>
            </div>
            <div className="flex items-start gap-2">
              <User className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
              <div className="min-w-0 text-slate-700 dark:text-slate-200">
                <div className="truncate">{primarySupLabel}</div>
                {subList.length > 0 && (
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {subList.map((sub) => {
                      const u = users.find((x) => x.id === sub.userId);
                      return (
                        <span
                          key={`${sub.userId}-${sub.addedAt}`}
                          className="inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                        >
                          {u?.name ?? sub.userId} · Substitute
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
              Present {attMetrics.present} · Unmarked {attMetrics.notMarked}
              {collectingLoad ? ` · Rated ${rpeCount}/${attMetrics.present}` : ''}
            </div>
          </div>

          {session.outcome === 'Not Conducted' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <div className="font-semibold">Not Conducted · {session.notConductedReason}</div>
              {session.notConductedNote && <div className="mt-0.5">{session.notConductedNote}</div>}
            </div>
          )}

          {/* Roster Snapshot */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Participants {session.snapshotFrozen ? '(Frozen at start)' : '(Live)'}
              </h3>
              {canMarkAtt && session.outcome !== 'Not Conducted' && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => {
                    markAllPresent(session.id);
                    showActionToast('Marked Not Marked athletes Present');
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mark all Present
                </Button>
              )}
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {displayedAthletes.map((ath) => {
                const snap = session.availabilitySnapshot[ath.id] ?? {
                  status: ath.availability,
                  permitted: ath.permittedActivities,
                };
                const att = session.attendance[ath.id];
                const isErr = Boolean(att?.addedInError);
                return (
                  <div
                    key={ath.id}
                    className={cn(
                      'flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs',
                      isErr && 'opacity-50 bg-slate-50/70 dark:bg-slate-800/30'
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() => {
                            onClose();
                            openAthleteProfile(ath.id);
                          }}
                          className={cn(
                            'font-medium text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400 cursor-pointer',
                            isErr && 'line-through'
                          )}
                        >
                          {ath.name}
                        </button>
                        {att?.addedAfterStart && (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            Added after start
                          </span>
                        )}
                        {isErr && (
                          <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            Added in error
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {!session.snapshotFrozen ? (
                          <AthleteStatusLine athlete={ath} cases={cases} today={today} compact />
                        ) : (
                          <>
                            <AvailabilityChip
                              status={snap.status}
                              permittedActivities={snap.permitted}
                              compact
                            />
                            {snap.reviewOverdue && (
                              <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                Review overdue
                              </span>
                            )}
                          </>
                        )}
                        {att?.status === 'Unfit' && att?.unfitDerived && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Unfit (derived)
                          </span>
                        )}
                        {att?.late && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Late
                          </span>
                        )}
                        {att?.leftEarly && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Left early
                          </span>
                        )}
                      </div>
                      {session.snapshotFrozen && snap.status === 'Restricted' && snap.coachInstruction && (
                        <div className="mt-1 text-[10px] text-slate-500 truncate max-w-xs">
                          {snap.coachInstruction}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <AttendanceChip status={att?.status ?? 'Not Marked'} />
                      {collectingLoad && !isErr && typeof att?.rpe === 'number' && (
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          Effort {att.rpe} · {(att.rpe * (att.minutesOverride ?? scheduledMins)).toLocaleString()} AU
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Notes</h3>
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
              {session.notes || 'No session notes recorded yet.'}
            </p>
          </div>

          {/* Audit */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Audit trail ({session.audit.length})
            </h3>
            {session.audit.length === 0 ? (
              <p className="text-xs text-slate-400">No edits recorded since creation.</p>
            ) : (
              <div className="space-y-1.5">
                {session.audit.slice(-4).reverse().map((a) => (
                  <div
                    key={a.id}
                    className={cn(
                      'rounded-lg border border-slate-200 px-3 py-2 text-[11px] dark:border-slate-800'
                    )}
                  >
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {a.actorName} ({a.actorRole}) · {a.field}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {a.oldValue} → {a.newValue}
                      {a.reason ? ` · "${a.reason}"` : ''}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                      {a.timestamp.replace('T', ' ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          <div className="flex items-center gap-2">
            {canRateLoad && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onClose();
                  openSessionLoad(session.id);
                }}
              >
                <Gauge className="h-3.5 w-3.5" />
                Staff-rated Load
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => {
                onClose();
                openSession(session.id);
              }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Session Page
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
