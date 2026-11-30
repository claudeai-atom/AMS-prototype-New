import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Ban,
  CheckCircle2,
  ClipboardList,
  FileWarning,
  Gauge,
  Lock,
  Pencil,
  ShieldAlert,
  StopCircle,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  canClearOtherUnfit,
  computeEffectiveAthleteState,
  getReportPermissions,
} from '../../lib/caseRules';
import {
  canRecordTestResult,
  canViewLibrary,
  findMatchingRoundsForSessionTest,
  getEffectiveSessionTestRoundId,
  isResultCompleteForSubmission,
  isTestUsableInRoundOrBattery,
} from '../../lib/libraryRules';
import { computeAttendanceMetrics } from '../../lib/monitoring';
import {
  canAddSubstitute,
  canAssignPrivateSupervisor,
  canEditOrCancelSession,
  canManageSessionLoad,
  canManageSessionOutcomeAndNotes,
  canMarkSessionAttendance,
  canViewSessionDetails,
  filterEligibleSupervisors,
  formatAthleteNamesCompact,
  getPrimarySupervisorIds,
  getSessionSupervisorIds,
  getVisibleAthletesInSession,
  isLoadCollectionAllowed,
  isLoadCollectionSwitchable,
  isRehabSession,
  isSessionCollectingLoad,
  isSessionPrivate,
  isStaffRole,
  isSupervisorInRole,
  sessionsOverlap,
} from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { deriveSessionLifecycle, formatDurationMins, formatShortDate, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { Athlete, AttendanceStatus, NotConductedReason, Role } from '../../types/ams';
import { ConfirmDialog } from '../library/LibraryPrimitives';
import { MarkAvailabilityModal } from '../shared/MarkAvailabilityModal';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { EmptyState } from '../ui/state-wrappers';
import {
  AthleteStatusLine,
  AttendanceChip,
  AvailabilityChip,
  SessionLifecycleBadge,
} from '../ui/status-badge';
import { ScheduleSessionModal } from './ScheduleSessionModal';

const ATTENDANCE_OPTIONS: AttendanceStatus[] = [
  'Present',
  'Absent',
  'Leave',
  'Approved Leave',
  'Holiday',
  'In-Competition',
  'In-Recovery',
  'In S&C',
  'Unfit',
];

const NOT_CONDUCTED_REASONS: NotConductedReason[] = [
  'Holiday',
  'Weather',
  'Facility Unavailable',
  'Staff Unavailable',
  'Other',
];

export function SessionDetailPage() {
  const {
    selectedSessionId,
    sessions,
    rosters,
    venues,
    users,
    athletes,
    cases,
    programmes,
    libraryTests,
    libraryBatteries,
    testingRounds,
    testResults,
    demoClock,
    activeRole,
    activeUserId,
    setNav,
    openSessionLoad,
    openAthleteProfile,
    openLibraryResults,
    markAttendance,
    markAllPresent,
    setSessionNotConducted,
    cancelSession,
    deleteSession,
    stopSessionSeries,
    updateSessionNotes,
    assignPrivateSupervisor,
    addSubstituteSupervisor,
    addAthleteAfterStart,
    toggleAthleteAddedInError,
    updatePresentAttributes,
    toggleSessionCollectLoad,
    clearOtherUnfit,
    updateSessionTests,
    addSessionTest,
    addSessionBattery,
    fillSessionTestsFromRound,
    setSessionTestRoundLink,
  } = useAmsStore();

  const session = sessions.find((s) => s.id === selectedSessionId);
  const activeUser = users.find((u) => u.id === activeUserId);

  const [exceptionTarget, setExceptionTarget] = useState<{
    athleteId: string;
    athleteName: string;
    status: AttendanceStatus;
    existingStatus: AttendanceStatus;
    reason: string;
    confirmedOverwrite: boolean;
  } | null>(null);

  const [notConductedOpen, setNotConductedOpen] = useState(false);
  const [ncReason, setNcReason] = useState<NotConductedReason>('Weather');
  const [ncNote, setNcNote] = useState('');

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');

  const [stopSeriesOpen, setStopSeriesOpen] = useState(false);
  const [stopReason, setStopReason] = useState('');

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [markAth, setMarkAth] = useState<Athlete | null>(null);
  const [clearOtherAth, setClearOtherAth] = useState<Athlete | null>(null);
  const [clearOtherReason, setClearOtherReason] = useState('');
  const [pickedSupId, setPickedSupId] = useState('');

  // Substitute modal
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subUserId, setSubUserId] = useState('');
  const [subRole, setSubRole] = useState<Role>('Coach');
  const [subReason, setSubReason] = useState('');

  // Added after start modal
  const [addAthOpen, setAddAthOpen] = useState(false);
  const [addAthId, setAddAthId] = useState('');
  const [addAthReason, setAddAthReason] = useState('');

  // Added in error modal
  const [errorTarget, setErrorTarget] = useState<{
    athleteId: string;
    athleteName: string;
    currentlyInError: boolean;
    reason: string;
  } | null>(null);

  // Present note edit modal
  const [presentNoteTarget, setPresentNoteTarget] = useState<{
    athleteId: string;
    athleteName: string;
    late: boolean;
    leftEarly: boolean;
    note: string;
  } | null>(null);

  const [removeRoundLinkTarget, setRemoveRoundLinkTarget] = useState<{
    configId: string;
    testName: string;
    roundName: string;
  } | null>(null);

  const [notesDraft, setNotesDraft] = useState(session?.notes ?? '');
  useEffect(() => {
    setNotesDraft(session?.notes ?? '');
  }, [session?.id, session?.notes]);

  if (!session) {
    return (
      <EmptyState
        title="No session selected"
        description="Choose a session from the Calendar or Today rail to mark attendance, log notes, or review its audit log."
        ctaLabel="Back to Calendar"
        onCta={() => setNav('calendar')}
      />
    );
  }

  const canSee = canViewSessionDetails(session, activeUser, activeRole);
  const canAssign = canAssignPrivateSupervisor(session, activeRole);

  if (!canSee) {
    const eligibleSups = filterEligibleSupervisors(users, session.type, true).filter(
      (u) => u.id !== activeUserId
    );
    const chosenId =
      eligibleSups.some((u) => u.id === pickedSupId)
        ? pickedSupId
        : eligibleSups[0]?.id ?? '';
    return (
      <div className="space-y-5">
        <button
          onClick={() => setNav('calendar')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Calendar
        </button>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-slate-500" />
              <CardTitle>Unavailable</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="space-y-1 text-slate-600 dark:text-slate-300">
              <div className="font-mono tabular-nums">
                {formatShortDate(session.date)} · {session.startTime}–{session.endTime}
              </div>
              <div>
                Athlete(s): {formatAthleteNamesCompact(session.athleteIds, athletes, 10)}
              </div>
            </div>
            <p className="text-slate-500">
              This is a private Psychology session. Details are restricted to the assigned Psychologist supervisor(s) and athlete(s).
            </p>
            {canAssign && (
              <div className="max-w-sm rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2.5 dark:border-indigo-900 dark:bg-indigo-950/30">
                <div className="font-semibold text-indigo-900 dark:text-indigo-200">
                  Assign Psychologist
                </div>
                {eligibleSups.length === 0 ? (
                  <p className="text-slate-500">No eligible Psychologists available to assign.</p>
                ) : (
                  <>
                    <select
                      value={chosenId}
                      onChange={(e) => setPickedSupId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      {eligibleSups.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      onClick={() => {
                        const sup = eligibleSups.find((u) => u.id === chosenId);
                        if (!sup) {
                          showErrorToast('Select an eligible Psychologist');
                          return;
                        }
                        const hasClash = sessions.some(
                          (other) =>
                            other.id !== session.id &&
                            other.explicitState !== 'Cancelled' &&
                            other.date === session.date &&
                            getSessionSupervisorIds(other).includes(sup.id) &&
                            sessionsOverlap(
                              session.startTime,
                              session.endTime,
                              other.startTime,
                              other.endTime
                            )
                        );
                        if (hasClash) {
                          showErrorToast('Supervisor is unavailable at this session time');
                          return;
                        }
                        assignPrivateSupervisor(
                          session.id,
                          sup.id,
                          'Psychologist',
                          'Assigned by Admin'
                        );
                        showActionToast(`Assigned Psychologist ${sup.name}`);
                      }}
                    >
                      Assign Psychologist
                    </Button>
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const roster = rosters.find((r) => r.id === session.rosterId);
  const programme = programmes.find((p) => p.id === session.programmeId);
  const venue = venues.find((v) => v.id === session.venueId);
  const primarySupIds = getPrimarySupervisorIds(session);
  const allSupIds = getSessionSupervisorIds(session);
  const primarySupervisorNames =
    primarySupIds.length > 0
      ? primarySupIds
          .map((id) => users.find((u) => u.id === id)?.name)
          .filter(Boolean)
          .join(', ')
      : 'Unassigned';
  const lifecycle = deriveSessionLifecycle(session, demoClock);

  const isPriv = isSessionPrivate(session);
  const isAthlete = activeRole === 'Athlete';

  const canMarkAtt = canMarkSessionAttendance(session, activeUser, activeRole, demoClock);
  const canManageOutcome = canManageSessionOutcomeAndNotes(session, activeUser, activeRole);
  const canEditCancel = canEditOrCancelSession(
    session,
    programme,
    activeUser,
    activeRole,
    demoClock
  );
  const canSubstitute = canAddSubstitute(session, programme, activeUser, activeRole, demoClock);
  const canAddLateAthlete =
    !isAthlete &&
    (lifecycle === 'Ongoing' || lifecycle === 'Completed') &&
    session.explicitState !== 'Cancelled' &&
    session.outcome !== 'Not Conducted' &&
    (isPriv
      ? canSee && isSupervisorInRole(session, activeUserId, activeRole)
      : activeRole === 'Admin' || isSupervisorInRole(session, activeUserId, activeRole));

  const { date: today } = parseClock(demoClock);

  const loadAllowed = !isPriv && isLoadCollectionAllowed(session.type);
  const loadSwitchable = isLoadCollectionSwitchable(session.type);
  const collectingLoad = isSessionCollectingLoad(session);
  const isRehab = isRehabSession(session);
  const canManageLoad = canManageSessionLoad(session, activeUser, activeRole);
  const canToggleLoadSwitch =
    !isAthlete &&
    loadAllowed &&
    loadSwitchable &&
    session.explicitState !== 'Cancelled' &&
    (isRehab
      ? (activeRole === 'Medic' || activeRole === 'Physiotherapist') &&
        isSupervisorInRole(session, activeUserId, activeRole)
      : activeRole === 'Admin' ||
        ((activeRole === 'Coach' || activeRole === 'S&C Coach') &&
          isSupervisorInRole(session, activeUserId, activeRole)));

  const scheduledMins = formatDurationMins(session.startTime, session.endTime);

  const rosterLabel =
    isPriv && isAthlete
      ? 'Private 1-on-1'
      : roster?.name ?? session.rosterNameSnapshot ?? 'Programme Group';

  const sessionAthletes = getVisibleAthletesInSession(
    session,
    athletes,
    activeUser,
    activeRole
  );
  const metricsIds = (
    isPriv && isAthlete ? sessionAthletes.map((a) => a.id) : session.athleteIds
  ).filter((aid) => !session.attendance[aid]?.addedInError);
  const metrics = computeAttendanceMetrics(
    metricsIds.map((aid) => session.attendance[aid]?.status ?? 'Not Marked')
  );

  // Present active athletes for Staff-rated load coverage
  const presentActiveIds = session.athleteIds.filter(
    (aid) => !session.attendance[aid]?.addedInError && session.attendance[aid]?.status === 'Present'
  );
  const ratedPresentCount = presentActiveIds.filter(
    (aid) => typeof session.attendance[aid]?.rpe === 'number'
  ).length;

  // Eligible substitute candidates & unlisted active athletes
  const subCandidates = filterEligibleSupervisors(users, session.type, isPriv).filter(
    (u) => !allSupIds.includes(u.id) && !(isPriv && activeRole === 'Admin' && u.id === activeUserId)
  );
  const unlistedActiveAthletes = athletes.filter(
    (a) => a.status !== 'Deactivated' && !session.athleteIds.includes(a.id)
  );

  const openSubstituteModal = () => {
    const first = subCandidates[0];
    setSubUserId(first?.id ?? '');
    if (first) {
      const firstRole = isPriv
        ? 'Psychologist'
        : first.roles.find((r) => isStaffRole(r)) ?? 'Coach';
      setSubRole(firstRole);
    }
    setSubReason('');
    setSubModalOpen(true);
  };

  const openAddAfterStartModal = () => {
    setAddAthId(unlistedActiveAthletes[0]?.id ?? '');
    setAddAthReason('');
    setAddAthOpen(true);
  };

  const handleStatusTap = (athId: string, athName: string, nextStatus: AttendanceStatus) => {
    if (!canMarkAtt || session.attendance[athId]?.addedInError) return;
    const curStatus = session.attendance[athId]?.status ?? 'Not Marked';
    if (nextStatus === 'Present') {
      markAttendance(session.id, athId, 'Present');
      showActionToast(`${athName} marked Present`);
    } else {
      setExceptionTarget({
        athleteId: athId,
        athleteName: athName,
        status: nextStatus,
        existingStatus: curStatus,
        reason: session.attendance[athId]?.reason ?? '',
        confirmedOverwrite: false,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <button
            onClick={() => setNav('calendar')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Calendar
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            {isPriv && <Lock className="h-4 w-4 text-violet-600 dark:text-violet-400" />}
            <h1 className="text-xl font-semibold tracking-tight">{session.title}</h1>
            <SessionLifecycleBadge lifecycle={lifecycle} outcome={session.outcome} />
            {session.isReconstructed && (
              <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                Reconstructed · {session.reconstructedReason}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {formatShortDate(session.date)} · {session.startTime}–{session.endTime}
            </span>
            <span>·</span>
            <span>{programme ? `${programme.name} · ` : ''}{rosterLabel} · {venue?.name}</span>
            <span>·</span>
            <span>Supervisor: {primarySupervisorNames}</span>
            {(session.substitutes ?? []).map((sub) => {
              const u = users.find((x) => x.id === sub.userId);
              return (
                <span
                  key={`${sub.userId}-${sub.addedAt}`}
                  className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
                  title={sub.reason}
                >
                  {u?.name ?? sub.userId} ({sub.role}) · Substitute
                </span>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageLoad &&
            lifecycle === 'Completed' &&
            session.outcome !== 'Not Conducted' && (
              <Button size="sm" variant="outline" onClick={() => openSessionLoad(session.id)}>
                <Gauge className="h-3.5 w-3.5" />
                Staff-rated Load
              </Button>
            )}

          {canSubstitute && subCandidates.length > 0 && (
            <Button size="sm" variant="outline" onClick={openSubstituteModal}>
              <UserCheck className="h-3.5 w-3.5" />
              Add Substitute
            </Button>
          )}

          {canAddLateAthlete && unlistedActiveAthletes.length > 0 && (
            <Button size="sm" variant="outline" onClick={openAddAfterStartModal}>
              <UserPlus className="h-3.5 w-3.5" />
              Add Athlete After Start
            </Button>
          )}

          {canEditCancel && (
            <>
              <Button size="sm" variant="outline" onClick={() => setEditModalOpen(true)}>
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
              {session.recurrenceGroupId && (
                <Button size="sm" variant="outline" onClick={() => setStopSeriesOpen(true)}>
                  <StopCircle className="h-3.5 w-3.5" />
                  Stop Series
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setCancelOpen(true)}>
                <Ban className="h-3.5 w-3.5" />
                Cancel Session
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </>
          )}

          {canManageOutcome && session.outcome !== 'Not Conducted' && (
            <Button size="sm" variant="outline" onClick={() => setNotConductedOpen(true)}>
              <FileWarning className="h-3.5 w-3.5" />
              Mark Not Conducted
            </Button>
          )}

          {canMarkAtt && session.outcome !== 'Not Conducted' && (
            <Button
              size="sm"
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
      </div>

      {!canMarkAtt && lifecycle === 'Upcoming' && !isAthlete && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
          Upcoming session: attendance marking opens when the session starts (Ongoing or Completed). You can still edit, cancel, delete, or add notes if permitted.
        </div>
      )}

      {!canMarkAtt && lifecycle !== 'Upcoming' && !isAthlete && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
          Read-only attendance view: only assigned supervisor(s) or substitutes in the active role ({primarySupervisorNames}) or an Admin (for non-private sessions) can mark attendance.
        </div>
      )}

      {/* Attendance Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Card>
          <CardContent className="py-3">
            <div className="text-[11px] text-slate-500">Present</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {metrics.present}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3">
            <div className="text-[11px] text-slate-500">Excused</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              {metrics.excused}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3">
            <div className="text-[11px] text-slate-500">Missed</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-rose-700 dark:text-rose-400">
              {metrics.missed}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3">
            <div className="text-[11px] text-slate-500">Not Marked</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {metrics.notMarked}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3">
            <div className="text-[11px] text-slate-500">Attendance / Engagement</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {metrics.attendancePct !== null ? `${metrics.attendancePct}%` : '—'} /{' '}
              {metrics.engagementPct !== null ? `${metrics.engagementPct}%` : '—'}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Staff-rated Load Card */}
      {!isAthlete && !isPriv && isLoadCollectionAllowed(session.type) && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                <Gauge className="h-4 w-4 text-indigo-600" />
                <span>Staff-rated Load (1–10 effort × minutes)</span>
                <span
                  className={
                    collectingLoad
                      ? 'rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }
                >
                  {collectingLoad ? 'Collection ON' : 'Collection OFF'}
                </span>
                {collectingLoad &&
                  lifecycle === 'Completed' &&
                  session.outcome !== 'Not Conducted' &&
                  presentActiveIds.length > 0 &&
                  ratedPresentCount < presentActiveIds.length && (
                    <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                      Incomplete
                    </span>
                  )}
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                {collectingLoad ? (
                  <>
                    {typeof session.plannedEffort === 'number'
                      ? `Planned effort: ${session.plannedEffort}/10 (${(
                          session.plannedEffort * scheduledMins
                        ).toLocaleString()} AU) · `
                      : 'No planned effort set · '}
                    {lifecycle === 'Completed' && session.outcome !== 'Not Conducted'
                      ? `${ratedPresentCount} of ${presentActiveIds.length} Present athletes rated`
                      : 'Actual ratings open after session completes'}
                    {isRehab ? ' · Rehab load managed by assigned Medic/Physiotherapist' : ''}
                  </>
                ) : (
                  'Load collection is switched off for this session.'
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canToggleLoadSwitch && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    toggleSessionCollectLoad(session.id, !collectingLoad);
                    showActionToast(
                      !collectingLoad
                        ? 'Staff-rated load collection turned ON'
                        : 'Staff-rated load collection turned OFF'
                    );
                  }}
                >
                  {collectingLoad ? 'Turn Load Collection OFF' : 'Turn Load Collection ON'}
                </Button>
              )}
              {canManageLoad &&
                lifecycle === 'Completed' &&
                session.outcome !== 'Not Conducted' && (
                  <Button size="sm" onClick={() => openSessionLoad(session.id)}>
                    <Gauge className="h-3.5 w-3.5" />
                    Enter / Edit Staff-rated Load
                  </Button>
                )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tests Card (Performance assessment only — hidden for private/rehab sessions) */}
      {!isAthlete && !isPriv && !isRehab && canViewLibrary(activeRole) && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-indigo-600" />
                <span>Tests ({session.sessionTests?.length ?? 0})</span>
              </CardTitle>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                For performance assessment only, not rehab or return-to-play testing.
              </p>
            </div>

            {canRecordTestResult(activeRole) &&
              (session.sessionTests?.length ?? 0) > 0 &&
              session.explicitState !== 'Cancelled' &&
              session.outcome !== 'Not Conducted' && (
                <Button
                  size="sm"
                  onClick={() =>
                    openLibraryResults({
                      tab: 'to-record',
                      sessionId: session.id,
                      testId: session.sessionTests?.[0]?.testId,
                      entryMode: 'entry',
                    })
                  }
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                  Record results
                </Button>
              )}
          </CardHeader>

          <CardContent className="space-y-3 text-xs">
            {session.explicitState !== 'Cancelled' && session.outcome !== 'Not Conducted' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  aria-label="Add Ready test to session"
                  value=""
                  onChange={(e) => {
                    const tid = e.target.value;
                    if (!tid) return;
                    const res = addSessionTest(session.id, tid);
                    if (!res.ok) {
                      showErrorToast(res.error ?? 'Could not add test');
                      return;
                    }
                    showActionToast('Test added to session');
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">+ Add test (Ready)...</option>
                  {libraryTests
                    .filter(
                      (t) =>
                        isTestUsableInRoundOrBattery(t) &&
                        !(session.sessionTests ?? []).some((st) => st.testId === t.id)
                    )
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.unit || 'rating'})
                      </option>
                    ))}
                </select>

                <select
                  aria-label="Add Ready battery to session"
                  value=""
                  onChange={(e) => {
                    const bid = e.target.value;
                    if (!bid) return;
                    const res = addSessionBattery(session.id, bid);
                    if (!res.ok) {
                      showErrorToast(res.error ?? 'Could not add battery');
                      return;
                    }
                    showActionToast('Battery tests added to session');
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">+ Add battery...</option>
                  {libraryBatteries
                    .filter((b) => b.state === 'Ready')
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.tests.length})
                      </option>
                    ))}
                </select>

                <select
                  aria-label="Fill from round"
                  value=""
                  onChange={(e) => {
                    const rid = e.target.value;
                    if (!rid) return;
                    const res = fillSessionTestsFromRound(session.id, rid);
                    if (!res.ok) {
                      showErrorToast(res.error ?? 'Could not fill from round');
                      return;
                    }
                    showActionToast(
                      `Added ${res.addedCount ?? 0} test(s) from round`
                    );
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">Fill from round...</option>
                  {testingRounds
                    .filter((r) => r.state !== 'Closed')
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.startDate} to {r.endDate})
                      </option>
                    ))}
                </select>
              </div>
            )}

            {(!session.sessionTests || session.sessionTests.length === 0) ? (
              <div className="rounded-lg border border-dashed border-slate-200 px-4 py-4 text-center text-slate-500 dark:border-slate-800 dark:text-slate-400">
                No tests attached yet. Add a Ready test, a Ready battery, or choose &quot;Fill from round&quot;.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {session.sessionTests.map((st, idx) => {
                  const test = libraryTests.find((t) => t.id === st.testId);
                  const matchingRounds = test
                    ? findMatchingRoundsForSessionTest(session, test, testingRounds)
                    : [];
                  const effectiveRoundId = getEffectiveSessionTestRoundId(
                    st,
                    session,
                    test,
                    testingRounds
                  );
                  const linkedRound = testingRounds.find((r) => r.id === effectiveRoundId);

                  const totalAth = session.athleteIds.length;
                  let doneCount = 0;
                  if (test) {
                    for (const aid of session.athleteIds) {
                      const recRes = testResults.find(
                        (r) =>
                          r.sessionId === session.id &&
                          r.testId === test.id &&
                          r.athleteId === aid &&
                          !r.supersededById &&
                          r.state !== 'Void' &&
                          r.state !== 'Removed'
                      );
                      if (isResultCompleteForSubmission(recRes, test)) doneCount++;
                    }
                  }

                  return (
                    <div
                      key={st.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-slate-400">#{idx + 1}</span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {test?.name ?? st.testId}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-500">
                            {doneCount} of {totalAth} done
                          </span>
                          {linkedRound && (
                            <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                              Counts towards: {linkedRound.name}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {matchingRounds.length > 0 && (
                          <select
                            aria-label={`Counts towards round for ${test?.name ?? st.testId}`}
                            value={effectiveRoundId ?? ''}
                            onChange={(e) => {
                              const nextRid = e.target.value;
                              if (!nextRid && linkedRound) {
                                setRemoveRoundLinkTarget({
                                  configId: st.id,
                                  testName: test?.name ?? st.testId,
                                  roundName: linkedRound.name,
                                });
                                return;
                              }
                              const res = setSessionTestRoundLink(
                                session.id,
                                st.id,
                                nextRid || undefined
                              );
                              if (!res.ok) {
                                showErrorToast(res.error ?? 'Could not update round link');
                                return;
                              }
                              showActionToast('Round link updated');
                            }}
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                          >
                            <option value="">Not linked</option>
                            {matchingRounds.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        )}

                        {linkedRound && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px] text-slate-500"
                            onClick={() =>
                              setRemoveRoundLinkTarget({
                                configId: st.id,
                                testName: test?.name ?? st.testId,
                                roundName: linkedRound.name,
                              })
                            }
                          >
                            Unlink
                          </Button>
                        )}

                        {canRecordTestResult(activeRole) &&
                          session.explicitState !== 'Cancelled' &&
                          session.outcome !== 'Not Conducted' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() =>
                                openLibraryResults({
                                  tab: 'to-record',
                                  sessionId: session.id,
                                  testId: st.testId,
                                  entryMode: 'entry',
                                })
                              }
                            >
                              Record
                            </Button>
                          )}

                        {session.explicitState !== 'Cancelled' &&
                          session.outcome !== 'Not Conducted' && (
                            <>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => {
                                  const arr = [...(session.sessionTests ?? [])];
                                  [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                                  updateSessionTests(session.id, arr, 'Reordered session tests');
                                }}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                aria-label="Move test up"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === (session.sessionTests?.length ?? 1) - 1}
                                onClick={() => {
                                  const arr = [...(session.sessionTests ?? [])];
                                  [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                                  updateSessionTests(session.id, arr, 'Reordered session tests');
                                }}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                aria-label="Move test down"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = (session.sessionTests ?? []).filter(
                                    (x) => x.id !== st.id
                                  );
                                  updateSessionTests(
                                    session.id,
                                    next,
                                    `Removed ${test?.name ?? st.testId}`
                                  );
                                  showActionToast('Test removed from session');
                                }}
                                className="rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                aria-label="Remove test from session"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Phone-First Roster Attendance List */}
      <Card>
        <CardHeader>
          <CardTitle>
            Participants &amp; Attendance{' '}
            {session.snapshotFrozen ? '· Snapshot frozen at start' : '· Pre-session list'}
          </CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800">
          {sessionAthletes.map((ath) => {
            const snap = session.availabilitySnapshot[ath.id] ?? {
              status: ath.availability,
              permitted: ath.permittedActivities,
            };
            const rec = session.attendance[ath.id];
            const curStatus = rec?.status ?? 'Not Marked';
            const inError = Boolean(rec?.addedInError);
            const reportPerm = getReportPermissions(
              ath.id,
              activeUserId,
              activeRole,
              rosters,
              sessions,
              session
            );
            const canClearOther = canClearOtherUnfit(
              ath,
              activeUserId,
              activeRole,
              rosters,
              sessions
            );
            const effState = computeEffectiveAthleteState(
              ath.id,
              cases,
              ath.otherAvailability
            );
            const willAutoUnfitAtStart =
              lifecycle === 'Upcoming' &&
              !inError &&
              effState.hasMedicalUnfit &&
              curStatus === 'Not Marked';

            return (
              <div
                key={ath.id}
                className={
                  inError
                    ? 'flex flex-col gap-3 px-5 py-3.5 bg-slate-50/70 opacity-75 sm:flex-row sm:items-center sm:justify-between dark:bg-slate-900/40'
                    : 'flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between'
                }
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => openAthleteProfile(ath.id)}
                      className="text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400 cursor-pointer"
                    >
                      {ath.name}
                    </button>
                    {!session.snapshotFrozen ? (
                      <AthleteStatusLine athlete={ath} cases={cases} today={today} compact />
                    ) : (
                      <div className="inline-flex flex-wrap items-center gap-1.5">
                        <AvailabilityChip
                          status={snap.status}
                          permittedActivities={snap.permitted}
                        />
                        {snap.reviewOverdue && (
                          <span className="rounded border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                            Review overdue
                          </span>
                        )}
                      </div>
                    )}
                    {rec?.addedAfterStart && (
                      <span
                        title={rec.addedAfterStartReason}
                        className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
                      >
                        Added after start
                      </span>
                    )}
                    {inError && (
                      <span
                        title={rec?.addedInErrorReason}
                        className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                      >
                        Added in error{rec?.addedInErrorReason ? ` · ${rec.addedInErrorReason}` : ''}
                      </span>
                    )}
                  </div>
                  {session.snapshotFrozen && snap.status === 'Restricted' && (snap.coachInstruction || (snap.notAllowed && snap.notAllowed.length > 0)) && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      {snap.notAllowed && snap.notAllowed.length > 0 && (
                        <span>Not allowed: {snap.notAllowed.join(', ')} · </span>
                      )}
                      {typeof snap.competitionAllowed === 'boolean' && (
                        <span>Competition {snap.competitionAllowed ? 'allowed' : 'not allowed'} · </span>
                      )}
                      {snap.coachInstruction && <span>{snap.coachInstruction}</span>}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <AttendanceChip status={curStatus} />
                    {curStatus === 'Unfit' && rec?.unfitDerived && (
                      <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                        Unfit (derived)
                      </span>
                    )}
                    {willAutoUnfitAtStart && (
                      <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                        Unfit (derived) at start
                      </span>
                    )}
                    {rec?.late && !inError && (
                      <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                        Late
                      </span>
                    )}
                    {rec?.leftEarly && !inError && (
                      <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                        Left early
                      </span>
                    )}
                    {rec?.presentNote && !inError && <span>· Note: {rec.presentNote}</span>}
                    {rec?.reason && rec.reason !== 'Unfit (derived)' && <span>· {rec.reason}</span>}
                    {typeof rec?.rpe === 'number' && !inError && (
                      <span className="font-mono tabular-nums">
                        · Effort {rec.rpe}/10 ({(rec.rpe * (rec.minutesOverride ?? scheduledMins)).toLocaleString()} AU)
                        {rec.isGroupEffort ? ' · Group' : ''}
                      </span>
                    )}
                  </div>
                </div>

                {session.outcome !== 'Not Conducted' &&
                  lifecycle !== 'Cancelled' &&
                  (canMarkAtt || reportPerm.canReport || canClearOther) && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {canMarkAtt && !inError && (
                        <>
                          <Button
                            size="sm"
                            variant={curStatus === 'Present' ? 'default' : 'outline'}
                            className="min-h-[40px] sm:min-h-0 h-8 text-xs"
                            onClick={() => handleStatusTap(ath.id, ath.name, 'Present')}
                          >
                            Present
                          </Button>
                          {curStatus === 'Present' && (
                            <>
                              <Button
                                size="sm"
                                variant={rec?.late ? 'default' : 'outline'}
                                className="h-8 text-[11px] px-2"
                                onClick={() => {
                                  updatePresentAttributes(session.id, ath.id, {
                                    late: !rec?.late,
                                    leftEarly: rec?.leftEarly,
                                    presentNote: rec?.presentNote,
                                  });
                                }}
                              >
                                Late
                              </Button>
                              <Button
                                size="sm"
                                variant={rec?.leftEarly ? 'default' : 'outline'}
                                className="h-8 text-[11px] px-2"
                                onClick={() => {
                                  updatePresentAttributes(session.id, ath.id, {
                                    late: rec?.late,
                                    leftEarly: !rec?.leftEarly,
                                    presentNote: rec?.presentNote,
                                  });
                                }}
                              >
                                Left early
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-[11px] px-2"
                                onClick={() =>
                                  setPresentNoteTarget({
                                    athleteId: ath.id,
                                    athleteName: ath.name,
                                    late: Boolean(rec?.late),
                                    leftEarly: Boolean(rec?.leftEarly),
                                    note: rec?.presentNote ?? '',
                                  })
                                }
                              >
                                Note
                              </Button>
                            </>
                          )}
                          <select
                            aria-label={`Set attendance exception for ${ath.name}`}
                            value={curStatus}
                            onChange={(e) =>
                              handleStatusTap(ath.id, ath.name, e.target.value as AttendanceStatus)
                            }
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                          >
                            <option value="Not Marked" disabled>
                              Flip exception...
                            </option>
                            {ATTENDANCE_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </>
                      )}

                      {canMarkAtt && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-[11px] px-2"
                          onClick={() =>
                            setErrorTarget({
                              athleteId: ath.id,
                              athleteName: ath.name,
                              currentlyInError: inError,
                              reason: '',
                            })
                          }
                        >
                          <UserX className="h-3 w-3" />
                          {inError ? 'Restore' : 'Added in error'}
                        </Button>
                      )}

                      {reportPerm.canReport && !inError && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs text-rose-700 border-rose-200 hover:bg-rose-50 dark:text-rose-300 dark:border-rose-900 dark:hover:bg-rose-950/40"
                          onClick={() => setMarkAth(ath)}
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          {reportPerm.canChooseRestricted ? 'Mark Unfit / Restricted' : 'Mark Unfit'}
                        </Button>
                      )}

                      {canClearOther && !inError && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-[11px]"
                          onClick={() => {
                            setClearOtherReason('');
                            setClearOtherAth(ath);
                          }}
                        >
                          Clear Other
                        </Button>
                      )}
                    </div>
                  )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Session Notes & Audit Trail */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Session Notes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <textarea
              rows={4}
              readOnly={!canManageOutcome}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Document focus, environmental factors, or session adjustments (Don't enter medical details)..."
              className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
            {canManageOutcome && (
              <Button
                size="sm"
                onClick={() => {
                  updateSessionNotes(session.id, notesDraft);
                  showActionToast('Session notes saved', false);
                }}
              >
                Save Notes
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Audit Trail ({session.audit.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-60 overflow-y-auto text-xs">
            {session.audit.length === 0 ? (
              <p className="text-slate-500">No changes recorded.</p>
            ) : (
              [...session.audit].reverse().map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg border border-slate-100 p-2.5 dark:border-slate-800"
                >
                  <div className="font-medium">
                    {a.actorName} ({a.actorRole}) · {a.field}
                  </div>
                  <div className="text-slate-500">
                    {a.oldValue} → {a.newValue}
                    {a.reason ? ` · "${a.reason}"` : ''}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {a.timestamp.replace('T', ' ')}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Required Reason Modal for Non-Present Attendance */}
      <Dialog open={Boolean(exceptionTarget)} onOpenChange={(o) => !o && setExceptionTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reason Required · {exceptionTarget?.status}</DialogTitle>
            <DialogDescription>
              Recording {exceptionTarget?.status} for {exceptionTarget?.athleteName}. A reason is
              required for all non-Present statuses.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              autoFocus
              value={exceptionTarget?.reason ?? ''}
              onChange={(e) =>
                setExceptionTarget((prev) => (prev ? { ...prev, reason: e.target.value } : null))
              }
              placeholder="Enter reason (e.g., Exam leave, Travel — Don't enter medical details)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>

            {exceptionTarget &&
              (exceptionTarget.status === 'Leave' ||
                exceptionTarget.status === 'Approved Leave') &&
              exceptionTarget.existingStatus !== 'Not Marked' &&
              exceptionTarget.existingStatus !== exceptionTarget.status && (
                <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exceptionTarget.confirmedOverwrite}
                    onChange={(e) =>
                      setExceptionTarget((prev) =>
                        prev ? { ...prev, confirmedOverwrite: e.target.checked } : null
                      )
                    }
                    className="mt-0.5 rounded border-amber-400 text-indigo-600"
                  />
                  <span>
                    Confirm changing already-marked attendance ({exceptionTarget.existingStatus}) to{' '}
                    {exceptionTarget.status}.
                  </span>
                </label>
              )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setExceptionTarget(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!exceptionTarget?.reason.trim()) {
                    showErrorToast('Please enter a reason');
                    return;
                  }
                  const needsLeaveOverwriteConfirm =
                    (exceptionTarget.status === 'Leave' ||
                      exceptionTarget.status === 'Approved Leave') &&
                    exceptionTarget.existingStatus !== 'Not Marked' &&
                    exceptionTarget.existingStatus !== exceptionTarget.status;
                  if (needsLeaveOverwriteConfirm && !exceptionTarget.confirmedOverwrite) {
                    showErrorToast('Confirm changing already-marked attendance to Leave');
                    return;
                  }
                  markAttendance(
                    session.id,
                    exceptionTarget.athleteId,
                    exceptionTarget.status,
                    exceptionTarget.reason.trim()
                  );
                  showActionToast(
                    `${exceptionTarget.athleteName} marked ${exceptionTarget.status}`
                  );
                  setExceptionTarget(null);
                }}
              >
                Save Status
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Substitute Supervisor Modal */}
      <Dialog open={subModalOpen} onOpenChange={setSubModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Substitute Supervisor</DialogTitle>
            <DialogDescription>
              Primary supervisor(s) remain listed. Clashes across all roles are checked automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium">Substitute staff member</label>
              <select
                value={subUserId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSubUserId(nextId);
                  const u = subCandidates.find((x) => x.id === nextId);
                  if (u) {
                    setSubRole(
                      isPriv ? 'Psychologist' : u.roles.find((r) => isStaffRole(r)) ?? 'Coach'
                    );
                  }
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {subCandidates.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            {!isPriv && (
              <div className="space-y-1">
                <label className="font-medium">Acting role</label>
                <select
                  value={subRole}
                  onChange={(e) => setSubRole(e.target.value as Role)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {(subCandidates.find((u) => u.id === subUserId)?.roles ?? [])
                    .filter((r) => isStaffRole(r))
                    .map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                </select>
              </div>
            )}
            <div className="space-y-1">
              <label className="font-medium">Reason (required)</label>
              <input
                value={subReason}
                onChange={(e) => setSubReason(e.target.value)}
                placeholder="Reason for substitute coverage (Don't enter medical details)..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setSubModalOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!subUserId || !subReason.trim()) {
                    showErrorToast('Select a substitute and enter a reason');
                    return;
                  }
                  const ok = addSubstituteSupervisor(
                    session.id,
                    subUserId,
                    subRole,
                    subReason.trim()
                  );
                  if (!ok) {
                    showErrorToast('Supervisor is unavailable at this session time');
                    return;
                  }
                  setSubModalOpen(false);
                  showActionToast('Substitute supervisor added');
                }}
              >
                Add Substitute
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Athlete After Start Modal */}
      <Dialog open={addAthOpen} onOpenChange={setAddAthOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Athlete After Start</DialogTitle>
            <DialogDescription>
              Adds an unlisted active athlete to this session with an &quot;Added after start&quot; flag.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium">Active athlete</label>
              <select
                value={addAthId}
                onChange={(e) => setAddAthId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {unlistedActiveAthletes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.sport})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-medium">Reason (required)</label>
              <input
                value={addAthReason}
                onChange={(e) => setAddAthReason(e.target.value)}
                placeholder="Reason for adding after start (Don't enter medical details)..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setAddAthOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!addAthId || !addAthReason.trim()) {
                    showErrorToast('Select an athlete and enter a reason');
                    return;
                  }
                  const ok = addAthleteAfterStart(session.id, addAthId, addAthReason.trim());
                  if (!ok) {
                    showErrorToast('Unable to add athlete');
                    return;
                  }
                  setAddAthOpen(false);
                  showActionToast('Athlete added after start');
                }}
              >
                Add Athlete
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Added In Error Toggle Modal */}
      <Dialog open={Boolean(errorTarget)} onOpenChange={(o) => !o && setErrorTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {errorTarget?.currentlyInError ? 'Restore Athlete Record' : 'Flag Added in Error'}
            </DialogTitle>
            <DialogDescription>
              {errorTarget?.currentlyInError
                ? `Restore ${errorTarget.athleteName} to active attendance and load totals.`
                : `Exclude ${errorTarget?.athleteName} from attendance %, counts, load, reminders, and athlete schedule view (reversible).`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              autoFocus
              value={errorTarget?.reason ?? ''}
              onChange={(e) =>
                setErrorTarget((prev) => (prev ? { ...prev, reason: e.target.value } : null))
              }
              placeholder="Reason (Don't enter medical details)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setErrorTarget(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!errorTarget?.reason.trim()) {
                    showErrorToast('Enter a reason');
                    return;
                  }
                  toggleAthleteAddedInError(
                    session.id,
                    errorTarget.athleteId,
                    errorTarget.reason.trim()
                  );
                  showActionToast(
                    errorTarget.currentlyInError
                      ? `${errorTarget.athleteName} restored`
                      : `${errorTarget.athleteName} flagged Added in error`
                  );
                  setErrorTarget(null);
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Present Note Modal */}
      <Dialog
        open={Boolean(presentNoteTarget)}
        onOpenChange={(o) => !o && setPresentNoteTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Attendance Note · {presentNoteTarget?.athleteName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              autoFocus
              value={presentNoteTarget?.note ?? ''}
              onChange={(e) =>
                setPresentNoteTarget((prev) => (prev ? { ...prev, note: e.target.value } : null))
              }
              placeholder="Optional attendance note (Don't enter medical details)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setPresentNoteTarget(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!presentNoteTarget) return;
                  updatePresentAttributes(session.id, presentNoteTarget.athleteId, {
                    late: presentNoteTarget.late,
                    leftEarly: presentNoteTarget.leftEarly,
                    presentNote: presentNoteTarget.note.trim(),
                  });
                  setPresentNoteTarget(null);
                  showActionToast('Attendance note updated');
                }}
              >
                Save Note
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Not Conducted Modal */}
      <Dialog open={notConductedOpen} onOpenChange={setNotConductedOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Mark Session Not Conducted</DialogTitle>
            <DialogDescription>
              Not Conducted sessions remain on the record without counting toward attendance denominators.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium">Reason</label>
              <select
                value={ncReason}
                onChange={(e) => setNcReason(e.target.value as NotConductedReason)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {NOT_CONDUCTED_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-medium">Note</label>
              <input
                value={ncNote}
                onChange={(e) => setNcNote(e.target.value)}
                placeholder="Additional context (Don't enter medical details)..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" size="sm" onClick={() => setNotConductedOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setSessionNotConducted(session.id, ncReason, ncNote);
                  setNotConductedOpen(false);
                  showActionToast('Session marked Not Conducted');
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Session Modal */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Upcoming Session</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Reason for cancellation (Don't enter medical details)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setCancelOpen(false)}>
                Keep Session
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  if (!cancelReason.trim()) {
                    showErrorToast('Enter a cancellation reason');
                    return;
                  }
                  cancelSession(session.id, cancelReason.trim());
                  setCancelOpen(false);
                  showActionToast('Session cancelled');
                }}
              >
                Confirm Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Upcoming Session Modal */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Upcoming Session</DialogTitle>
            <DialogDescription>
              Deletes this upcoming session from the schedule and writes an audit record.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Reason for deletion (Don't enter medical details)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setDeleteOpen(false)}>
                Keep
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  if (!deleteReason.trim()) {
                    showErrorToast('Enter a reason');
                    return;
                  }
                  deleteSession(session.id, deleteReason.trim());
                  setDeleteOpen(false);
                  setNav('calendar');
                  showActionToast('Session deleted');
                }}
              >
                Confirm Delete
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Stop Series Modal */}
      <Dialog open={stopSeriesOpen} onOpenChange={setStopSeriesOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Stop Recurring Series</DialogTitle>
            <DialogDescription>
              Stops future recurring sessions after {session.date} while keeping this and all existing sessions intact.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={stopReason}
              onChange={(e) => setStopReason(e.target.value)}
              placeholder="Reason for stopping series (Don't enter medical details)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setStopSeriesOpen(false)}>
                Keep Series
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!stopReason.trim()) {
                    showErrorToast('Enter a reason');
                    return;
                  }
                  stopSessionSeries(session.id, stopReason.trim());
                  setStopSeriesOpen(false);
                  showActionToast('Series stopped; existing sessions kept');
                }}
              >
                Stop Series
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {editModalOpen && (
        <ScheduleSessionModal
          open={editModalOpen}
          onOpenChange={setEditModalOpen}
          editTarget={session}
        />
      )}

      <Dialog open={Boolean(clearOtherAth)} onOpenChange={(o) => !o && setClearOtherAth(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Clear Non-Medical Unfit · {clearOtherAth?.name}</DialogTitle>
            <DialogDescription>
              If this is really an injury or illness, submit a new report instead.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={clearOtherReason}
              onChange={(e) => setClearOtherReason(e.target.value)}
              placeholder="Reason for setting Fit (required)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setClearOtherAth(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!clearOtherAth) return;
                  const res = clearOtherUnfit(clearOtherAth.id, clearOtherReason);
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Reason required');
                    return;
                  }
                  showActionToast(`${clearOtherAth.name} set to Fit`);
                  setClearOtherAth(null);
                }}
              >
                Confirm Clear
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <MarkAvailabilityModal
        athlete={markAth}
        sessionContext={session}
        onClose={() => setMarkAth(null)}
      />

      <ConfirmDialog
        open={Boolean(removeRoundLinkTarget)}
        onOpenChange={(o) => {
          if (!o) setRemoveRoundLinkTarget(null);
        }}
        title={`Remove link to "${removeRoundLinkTarget?.roundName ?? ''}"?`}
        description={`Removing the round link for "${removeRoundLinkTarget?.testName ?? ''}" stops unpublished results from counting towards this round.`}
        confirmLabel="Remove link"
        reasonRequired
        reasonLabel="Reason (required)"
        onConfirm={(reason) => {
          if (!removeRoundLinkTarget) return;
          const res = setSessionTestRoundLink(
            session.id,
            removeRoundLinkTarget.configId,
            undefined,
            reason
          );
          if (!res.ok) {
            showErrorToast(res.error ?? 'Could not remove link');
            return;
          }
          showActionToast('Round link removed');
          setRemoveRoundLinkTarget(null);
        }}
      />
    </div>
  );
}
