import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Info,
  Lock,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  findMatchingRoundsForSessionTest,
  isTestUsableInRoundOrBattery,
  resolveAutoRoundLink,
} from '../../lib/libraryRules';
import {
  canAddSessionToProgramme,
  canViewSessionDetails,
  filterEligibleSupervisors,
  getDefaultCollectLoad,
  getEligibleSupervisorRoles,
  getProgrammeAthleteIds,
  getSessionSupervisorIds,
  isLoadCollectionAllowed,
  isLoadCollectionSwitchable,
  isPrivateSessionSpec,
  isSessionCollectingLoad,
  isSessionPrivate,
  isStaffRole,
} from '../../lib/privacy';
import { showActionToast } from '../../lib/toast';
import {
  addDays,
  cn,
  deriveSessionLifecycle,
  diffDays,
  formatDurationMins,
  parseClock,
  timeToMinutes,
} from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type {
  Role,
  SessionTestConfig,
  SessionType,
  TrainingSession,
  UserPerson,
} from '../../types/ams';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';

const BASE_SESSION_TYPES: SessionType[] = [
  'Training',
  'Strength & Conditioning',
  'Recovery',
  'Competition/Match',
  'Assessment/Testing',
  'Meeting/Camp Admin',
];

export interface ValidationItem {
  severity: 'block' | 'warning' | 'info';
  title: string;
  detail: string;
}

export function validateSessionPlacement(params: {
  sessions: TrainingSession[];
  athletes: ReturnType<typeof useAmsStore.getState>['athletes'];
  holidays: Array<{ date: string; name: string }>;
  closureDates: string[];
  todayDate: string;
  activeUser: UserPerson | undefined;
  activeRole: Role;
  ignoreSessionId?: string;
  date: string;
  startTime: string;
  endTime: string;
  athleteIds: string[];
  venueId: string;
  supervisorIds: string[];
}): ValidationItem[] {
  const items: ValidationItem[] = [];
  const startM = timeToMinutes(params.startTime);
  const endM = timeToMinutes(params.endTime);

  if (endM <= startM) {
    items.push({
      severity: 'block',
      title: 'Invalid time range',
      detail: 'End time must be later than start time.',
    });
  }

  const daysAgo = diffDays(params.date, params.todayDate);
  if (daysAgo > 30) {
    items.push({
      severity: 'block',
      title: 'Backdate limit exceeded',
      detail: 'Sessions cannot be backdated more than 30 days.',
    });
  }

  const targetAthIds = new Set(params.athleteIds);
  const targetSupIds = new Set(params.supervisorIds);

  // Overlap checks across ALL roles of supervisors, venue, and athletes
  for (const s of params.sessions) {
    if (s.id === params.ignoreSessionId) continue;
    if (s.date !== params.date) continue;
    if (s.explicitState === 'Cancelled' || s.outcome === 'Not Conducted') continue;

    const sStart = timeToMinutes(s.startTime);
    const sEnd = timeToMinutes(s.endTime);
    const overlaps = startM < sEnd && endM > sStart;
    if (!overlaps) continue;

    const privHidden =
      isSessionPrivate(s) && !canViewSessionDetails(s, params.activeUser, params.activeRole);

    const sessSups = getSessionSupervisorIds(s);
    if (sessSups.some((id) => targetSupIds.has(id))) {
      items.push({
        severity: 'block',
        title: 'Supervisor is unavailable',
        detail: privHidden
          ? `Supervisor is unavailable (${s.startTime}–${s.endTime}).`
          : `Supervisor is already assigned to "${s.title}" (${s.startTime}–${s.endTime}).`,
      });
    }

    if (s.venueId === params.venueId) {
      items.push({
        severity: 'warning',
        title: 'Venue is booked',
        detail: privHidden
          ? `Venue is booked (${s.startTime}–${s.endTime}).`
          : `Overlaps with "${s.title}" (${s.startTime}–${s.endTime}). Confirming will mark both as Shared venue.`,
      });
    }

    const overlappingAthletes = s.athleteIds.filter((aid) => targetAthIds.has(aid));
    if (overlappingAthletes.length > 0) {
      items.push({
        severity: 'warning',
        title: 'Athlete is unavailable',
        detail: privHidden
          ? `${overlappingAthletes.length} athlete(s) unavailable (${s.startTime}–${s.endTime}).`
          : `${overlappingAthletes.length} athlete(s) already scheduled in "${s.title}" (${s.startTime}–${s.endTime}).`,
      });
    }
  }

  const holiday = params.holidays.find((h) => h.date === params.date);
  if (holiday || params.closureDates.includes(params.date)) {
    items.push({
      severity: 'warning',
      title: 'Holiday / closure date',
      detail: holiday
        ? `${holiday.name} falls on ${params.date}.`
        : `${params.date} is a centre closure date.`,
    });
  }

  const selectedAthletes = params.athletes.filter((a) => targetAthIds.has(a.id));
  const unfitCount = selectedAthletes.filter((a) => a.availability === 'Unfit').length;
  const restrictedCount = selectedAthletes.filter((a) => a.availability === 'Restricted').length;
  if (unfitCount > 0 || restrictedCount > 0) {
    items.push({
      severity: 'info',
      title: 'Availability note',
      detail: `${unfitCount} Unfit and ${restrictedCount} Restricted athlete(s) included.`,
    });
  }

  return items;
}

export function ScheduleSessionModal({
  open,
  onOpenChange,
  initialDate,
  initialStartTime,
  initialEndTime,
  initialProgrammeId,
  rescheduleTarget,
  editTarget,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialDate?: string;
  initialStartTime?: string;
  initialEndTime?: string;
  initialProgrammeId?: string;
  rescheduleTarget?: {
    session: TrainingSession;
    newDate: string;
    newStartTime: string;
    newEndTime: string;
  } | null;
  editTarget?: TrainingSession | null;
}) {
  const {
    demoClock,
    activeUserId,
    activeRole,
    rosters,
    venues,
    users,
    programmes,
    sessions,
    athletes,
    settings,
    libraryTests,
    libraryBatteries,
    testingRounds,
    scheduleSession,
    editSession,
    rescheduleSession,
  } = useAmsStore();

  const { date: todayDate } = parseClock(demoClock);
  const activeUser = users.find((u) => u.id === activeUserId);

  const sessionTypeOptions: SessionType[] = useMemo(() => {
    if (editTarget) {
      return editTarget.type === 'Psychology' ? ['Psychology'] : BASE_SESSION_TYPES;
    }
    if (activeRole === 'Psychologist') {
      return [...BASE_SESSION_TYPES, 'Psychology'];
    }
    return BASE_SESSION_TYPES;
  }, [activeRole, editTarget]);

  const eligibleProgrammes = useMemo(
    () =>
      programmes.filter((p) =>
        canAddSessionToProgramme(p, rosters, activeUser, activeRole)
      ),
    [programmes, rosters, activeUser, activeRole]
  );

  const defaultProgId =
    editTarget?.programmeId ??
    rescheduleTarget?.session.programmeId ??
    (initialProgrammeId && eligibleProgrammes.some((p) => p.id === initialProgrammeId)
      ? initialProgrammeId
      : eligibleProgrammes[0]?.id ?? '');

  const [title, setTitle] = useState(
    editTarget?.title ?? rescheduleTarget?.session.title ?? ''
  );
  const [type, setType] = useState<SessionType>(
    editTarget?.type ??
      rescheduleTarget?.session.type ??
      (activeRole === 'Psychologist' ? 'Psychology' : 'Training')
  );
  const [programmeId, setProgrammeId] = useState<string>(defaultProgId);

  const selectedProg = programmes.find((p) => p.id === programmeId);
  const progAthletePool = useMemo(
    () => (selectedProg ? getProgrammeAthleteIds(selectedProg, rosters) : []),
    [selectedProg, rosters]
  );

  const [rosterId, setRosterId] = useState<string>(
    editTarget?.rosterId ??
      rescheduleTarget?.session.rosterId ??
      selectedProg?.rosterIds[0] ??
      ''
  );
  const [selectedAthleteIds, setSelectedAthleteIds] = useState<string[]>(
    editTarget?.athleteIds ??
      rescheduleTarget?.session.athleteIds ??
      progAthletePool
  );

  const [venueId, setVenueId] = useState(
    editTarget?.venueId ?? rescheduleTarget?.session.venueId ?? venues[0]?.id ?? ''
  );

  const effectiveCreatedRole = editTarget?.createdByRole ?? activeRole;
  const isPriv = isPrivateSessionSpec(type, effectiveCreatedRole);

  const eligibleSupervisors = useMemo(
    () => filterEligibleSupervisors(users, type, isPriv),
    [users, type, isPriv]
  );

  const [supervisorIds, setSupervisorIds] = useState<string[]>(() => {
    if (editTarget) return getSessionSupervisorIds(editTarget);
    if (rescheduleTarget) return getSessionSupervisorIds(rescheduleTarget.session);
    const defaultEligible = filterEligibleSupervisors(
      users,
      activeRole === 'Psychologist' ? 'Psychology' : 'Training',
      isPrivateSessionSpec(activeRole === 'Psychologist' ? 'Psychology' : 'Training', activeRole)
    );
    if (defaultEligible.some((u) => u.id === activeUserId)) return [activeUserId];
    return defaultEligible[0] ? [defaultEligible[0].id] : [];
  });

  const [date, setDate] = useState(
    editTarget?.date ?? rescheduleTarget?.newDate ?? initialDate ?? todayDate
  );
  const [startTime, setStartTime] = useState(
    editTarget?.startTime ?? rescheduleTarget?.newStartTime ?? initialStartTime ?? '10:00'
  );
  const [endTime, setEndTime] = useState(
    editTarget?.endTime ?? rescheduleTarget?.newEndTime ?? initialEndTime ?? '11:30'
  );
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringWeeks, setRecurringWeeks] = useState(4);
  const [notes, setNotes] = useState(editTarget?.notes ?? '');
  const [reconstructedReason, setReconstructedReason] = useState('');
  const [editScope, setEditScope] = useState<'this' | 'following'>('this');
  const [rescheduleReason, setRescheduleReason] = useState('Adjusted schedule slot on calendar');
  const [editReason, setEditReason] = useState('Updated session details');

  const [collectLoad, setCollectLoad] = useState<boolean>(() =>
    editTarget ? isSessionCollectingLoad(editTarget) : getDefaultCollectLoad(type)
  );
  const [plannedEffort, setPlannedEffort] = useState<string>(
    editTarget?.plannedEffort ? String(editTarget.plannedEffort) : ''
  );
  const [sessionTests, setSessionTests] = useState<SessionTestConfig[]>(
    editTarget?.sessionTests ?? []
  );

  // Sync collectLoad when session type changes
  const handleTypeChange = (nextType: SessionType) => {
    setType(nextType);
    const nextDefault = getDefaultCollectLoad(nextType);
    setCollectLoad(nextDefault);
    if (!isLoadCollectionAllowed(nextType) || !nextDefault) {
      setPlannedEffort('');
    }
    if (nextType === 'Psychology') {
      setSessionTests([]);
    }
  };

  // Keep athlete selection valid when programme changes (during create)
  useEffect(() => {
    if (editTarget || rescheduleTarget || !selectedProg) return;
    const pool = getProgrammeAthleteIds(selectedProg, rosters);
    const firstRosterId = selectedProg.rosterIds[0] ?? '';
    setRosterId(firstRosterId);
    if (firstRosterId) {
      const r = rosters.find((x) => x.id === firstRosterId);
      setSelectedAthleteIds(r ? r.athleteIds.filter((id) => pool.includes(id)) : pool);
    } else {
      setSelectedAthleteIds(pool);
    }
  }, [programmeId, editTarget, rescheduleTarget]);

  // Keep supervisors valid when session type changes
  useEffect(() => {
    if (rescheduleTarget) return;
    const eligibleIds = new Set(eligibleSupervisors.map((u) => u.id));
    setSupervisorIds((prev) => {
      const filtered = prev.filter((id) => eligibleIds.has(id));
      if (filtered.length > 0) return filtered;
      if (isPriv) {
        return eligibleSupervisors.some((u) => u.id === activeUserId) ? [activeUserId] : [];
      }
      if (eligibleSupervisors.some((u) => u.id === activeUserId)) return [activeUserId];
      return eligibleSupervisors[0] ? [eligibleSupervisors[0].id] : [];
    });
  }, [type, isPriv, eligibleSupervisors, activeUserId, rescheduleTarget]);

  const derivedSupervisorRole: Role = useMemo(() => {
    const eligibleRoles = getEligibleSupervisorRoles(type, isPriv);
    const primaryUser = users.find((u) => u.id === supervisorIds[0]);
    if (eligibleRoles) {
      if (eligibleRoles.includes(activeRole) && (!primaryUser || primaryUser.roles.includes(activeRole))) {
        return activeRole;
      }
      if (primaryUser) {
        const match = primaryUser.roles.find((r) => eligibleRoles.includes(r));
        if (match) return match;
      }
      return eligibleRoles[0];
    }
    if (primaryUser) {
      if (primaryUser.roles.includes(activeRole) && isStaffRole(activeRole)) return activeRole;
      const staffRole = primaryUser.roles.find((r) => isStaffRole(r));
      if (staffRole) return staffRole;
    }
    return activeRole;
  }, [type, isPriv, supervisorIds, users, activeRole]);

  const isSingleSession = editTarget ? !editTarget.recurrenceGroupId : !isRecurring;
  const isOwnerOfSelectedProg = Boolean(
    selectedProg && selectedProg.ownerId === activeUserId && selectedProg.ownerRole === activeRole
  );
  const canIncludeNonParticipants =
    isSingleSession && (activeRole === 'Admin' || isOwnerOfSelectedProg);

  // Strip non-participant selections if switching to recurring
  useEffect(() => {
    if (!canIncludeNonParticipants && !editTarget && !rescheduleTarget) {
      setSelectedAthleteIds((prev) => prev.filter((id) => progAthletePool.includes(id)));
    }
  }, [canIncludeNonParticipants, editTarget, rescheduleTarget, progAthletePool]);

  const isRehabSpec =
    type === 'Recovery' &&
    (effectiveCreatedRole === 'Medic' || effectiveCreatedRole === 'Physiotherapist');

  const canPlanLoad = useMemo(() => {
    if (!isLoadCollectionAllowed(type) || !collectLoad) return false;
    if (isRehabSpec) {
      return (
        (activeRole === 'Medic' || activeRole === 'Physiotherapist') &&
        supervisorIds.includes(activeUserId)
      );
    }
    if (activeRole === 'Admin') return true;
    return (
      (activeRole === 'Coach' || activeRole === 'S&C Coach') &&
      supervisorIds.includes(activeUserId)
    );
  }, [type, collectLoad, isRehabSpec, activeRole, supervisorIds, activeUserId]);

  const editSessionStarted = Boolean(
    editTarget && deriveSessionLifecycle(editTarget, demoClock) !== 'Upcoming'
  );

  const isBackdated = !editTarget && !rescheduleTarget && date < todayDate;
  const activeDate = rescheduleTarget ? rescheduleTarget.newDate : date;
  const activeStart = rescheduleTarget ? rescheduleTarget.newStartTime : startTime;
  const activeEnd = rescheduleTarget ? rescheduleTarget.newEndTime : endTime;
  const activeVenue = rescheduleTarget ? rescheduleTarget.session.venueId : venueId;
  const activeSupIds = rescheduleTarget
    ? getSessionSupervisorIds(rescheduleTarget.session)
    : supervisorIds;
  const activeAthIds = rescheduleTarget
    ? rescheduleTarget.session.athleteIds
    : selectedAthleteIds;

  const scheduledMins = formatDurationMins(activeStart, activeEnd);

  const validations = useMemo(
    () =>
      validateSessionPlacement({
        sessions,
        athletes,
        holidays: settings.holidays,
        closureDates: settings.closureDates,
        todayDate,
        activeUser,
        activeRole,
        ignoreSessionId: editTarget?.id ?? rescheduleTarget?.session.id,
        date: activeDate,
        startTime: activeStart,
        endTime: activeEnd,
        athleteIds: activeAthIds,
        venueId: activeVenue,
        supervisorIds: activeSupIds,
      }),
    [
      sessions,
      athletes,
      settings.holidays,
      settings.closureDates,
      todayDate,
      activeUser,
      activeRole,
      editTarget?.id,
      rescheduleTarget?.session.id,
      activeDate,
      activeStart,
      activeEnd,
      activeAthIds,
      activeVenue,
      activeSupIds,
    ]
  );

  const hasBlock = validations.some((v) => v.severity === 'block');
  const needsProgramme = !rescheduleTarget && !editTarget && !programmeId;
  const needsAthletes = !rescheduleTarget && selectedAthleteIds.length === 0;
  const needsSupervisor = !rescheduleTarget && !isPriv && supervisorIds.length === 0;
  const needsBackdateReason = isBackdated && !reconstructedReason.trim();
  const needsRescheduleReason = Boolean(rescheduleTarget) && !rescheduleReason.trim();
  const needsEditReason = Boolean(editTarget) && !editReason.trim();
  const needsTitle = !rescheduleTarget && !title.trim();

  const toggleAthlete = (aid: string) => {
    setSelectedAthleteIds((prev) =>
      prev.includes(aid) ? prev.filter((x) => x !== aid) : [...prev, aid]
    );
  };

  const toggleSupervisor = (uid: string) => {
    setSupervisorIds((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      hasBlock ||
      needsProgramme ||
      needsAthletes ||
      needsSupervisor ||
      needsBackdateReason ||
      needsTitle ||
      needsRescheduleReason ||
      needsEditReason
    ) {
      return;
    }

    const loadAllowed = isLoadCollectionAllowed(type);
    const effectiveCollectLoad = loadAllowed
      ? isLoadCollectionSwitchable(type)
        ? collectLoad
        : true
      : false;
    const parsedEffort =
      effectiveCollectLoad && canPlanLoad && plannedEffort ? Number(plannedEffort) : undefined;

    const normalizedSessionTests =
      !isPriv && !isRehabSpec
        ? sessionTests.map((st, idx) => ({ ...st, order: idx }))
        : [];

    if (rescheduleTarget) {
      rescheduleSession(
        rescheduleTarget.session.id,
        rescheduleTarget.newDate,
        rescheduleTarget.newStartTime,
        rescheduleTarget.newEndTime,
        editScope,
        rescheduleReason.trim()
      );
      showActionToast(`Rescheduled "${rescheduleTarget.session.title}"`);
    } else if (editTarget) {
      editSession(
        editTarget.id,
        {
          title: title.trim(),
          type,
          venueId,
          supervisorIds,
          supervisorRole: derivedSupervisorRole,
          athleteIds: selectedAthleteIds,
          date,
          startTime,
          endTime,
          notes,
          collectLoad: effectiveCollectLoad,
          plannedEffort: effectiveCollectLoad ? (parsedEffort ?? null) : null,
          sessionTests: normalizedSessionTests,
        },
        editReason.trim()
      );
      showActionToast(`Updated "${title.trim()}"`);
    } else {
      scheduleSession({
        title: title.trim(),
        type,
        programmeId,
        rosterId,
        athleteIds: selectedAthleteIds,
        venueId,
        supervisorIds,
        supervisorRole: derivedSupervisorRole,
        date,
        startTime,
        endTime,
        notes,
        collectLoad: effectiveCollectLoad,
        plannedEffort: parsedEffort,
        recurringWeeks: isRecurring ? recurringWeeks : 1,
        reconstructedReason: isBackdated ? reconstructedReason.trim() : undefined,
        sessionTests: normalizedSessionTests,
      });
      showActionToast(
        isRecurring
          ? `Scheduled ${recurringWeeks} recurring sessions for "${title.trim()}"`
          : `Scheduled "${title.trim()}"`
      );
    }
    onOpenChange(false);
  };

  const progRosterList = selectedProg
    ? rosters.filter((r) => selectedProg.rosterIds.includes(r.id))
    : [];
  const activeAthletes = athletes.filter((a) => a.status !== 'Deactivated');
  const progAthletesList = activeAthletes.filter((a) => progAthletePool.includes(a.id));
  const nonParticipantAthletes = canIncludeNonParticipants
    ? activeAthletes.filter((a) => !progAthletePool.includes(a.id))
    : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {rescheduleTarget
              ? 'Confirm Session Reschedule'
              : editTarget
              ? 'Edit Upcoming Session'
              : 'Schedule Session'}
          </DialogTitle>
          <DialogDescription>
            {rescheduleTarget
              ? `Moving "${rescheduleTarget.session.title}" from ${rescheduleTarget.session.date} ${rescheduleTarget.session.startTime}–${rescheduleTarget.session.endTime} to ${rescheduleTarget.newDate} ${rescheduleTarget.newStartTime}–${rescheduleTarget.newEndTime}.`
              : editTarget
              ? 'Update details for this upcoming session.'
              : 'Every session belongs to a programme. Conflicts across all roles are checked automatically.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {rescheduleTarget ? (
            <div className="space-y-3">
              {rescheduleTarget.session.recurrenceGroupId && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Edit scope
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditScope('this')}
                      className={cn(
                        'flex-1 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer',
                        editScope === 'this'
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700'
                      )}
                    >
                      This session only
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditScope('following')}
                      className={cn(
                        'flex-1 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer',
                        editScope === 'following'
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700'
                      )}
                    >
                      This and following
                    </button>
                  </div>
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Reason for reschedule (recorded in audit log)
                </label>
                <input
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  placeholder="Enter reason (Don't enter medical details)..."
                />
                <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
              </div>
            </div>
          ) : (
            <>
              {!editTarget && eligibleProgrammes.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  You do not own or collaborate on an active programme in your current role ({activeRole}). Create a programme first or ask a programme owner to add you as a collaborator.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Session title
                    </label>
                    <input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g., Football High-Speed Conditioning"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Session type
                    </label>
                    <select
                      value={type}
                      disabled={Boolean(editTarget && editTarget.type === 'Psychology')}
                      onChange={(e) => handleTypeChange(e.target.value as SessionType)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 disabled:opacity-60"
                    >
                      {sessionTypeOptions.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Programme (required)
                    </label>
                    <select
                      required
                      disabled={Boolean(editTarget)}
                      value={programmeId}
                      onChange={(e) => setProgrammeId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 disabled:opacity-60"
                    >
                      {eligibleProgrammes.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sport})
                        </option>
                      ))}
                      {editTarget && !eligibleProgrammes.some((p) => p.id === editTarget.programmeId) && (
                        <option value={editTarget.programmeId}>
                          {programmes.find((p) => p.id === editTarget.programmeId)?.name ?? editTarget.programmeId}
                        </option>
                      )}
                    </select>
                  </div>

                  {isPriv && (
                    <div className="sm:col-span-2 flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50/70 px-3 py-2 text-xs text-violet-900 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-200">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Private Psychology session: automatically hidden from Admin, coaches, programme owners, and other staff. Visible only to assigned Psychologist supervisor(s) and selected athletes.
                      </span>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Venue
                    </label>
                    <select
                      value={venueId}
                      onChange={(e) => setVenueId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      {venues.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                          {v.centre ? ` (${v.centre})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Date
                    </label>
                    <input
                      type="date"
                      min={addDays(todayDate, -30)}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Start time
                    </label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      End time
                    </label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  {/* Staff-rated Load Settings */}
                  <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        Staff-rated Load (1–10 effort × minutes)
                      </span>
                      {!isLoadCollectionAllowed(type) ? (
                        <span className="text-[11px] text-slate-500">
                          Not collected for {type}
                        </span>
                      ) : isLoadCollectionSwitchable(type) ? (
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={collectLoad}
                            onChange={(e) => {
                              setCollectLoad(e.target.checked);
                              if (!e.target.checked) setPlannedEffort('');
                            }}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          <span className="font-medium">Collect Staff-rated load</span>
                        </label>
                      ) : (
                        <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                          Always ON for {type}
                        </span>
                      )}
                    </div>

                    {collectLoad && isLoadCollectionAllowed(type) && canPlanLoad && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-700/70 text-xs">
                        <div className="flex items-center gap-2">
                          <label className="text-slate-600 dark:text-slate-300">
                            Planned effort (optional, 1–10):
                          </label>
                          <select
                            disabled={editSessionStarted}
                            value={plannedEffort}
                            onChange={(e) => setPlannedEffort(e.target.value)}
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 disabled:opacity-60"
                          >
                            <option value="">None</option>
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                              <option key={n} value={String(n)}>
                                {n} / 10
                              </option>
                            ))}
                          </select>
                        </div>
                        {plannedEffort && scheduledMins > 0 && (
                          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                            Planned load: {(Number(plannedEffort) * scheduledMins).toLocaleString()} AU ({scheduledMins} min)
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Session Tests (performance assessment only — hidden for private/rehab sessions) */}
                  {!isPriv && !isRehabSpec && (
                    <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                          Session tests ({sessionTests.length})
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          For performance assessment only, not rehab or return-to-play testing.
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          aria-label="Add Ready test"
                          value=""
                          onChange={(e) => {
                            const tid = e.target.value;
                            if (!tid) return;
                            const test = libraryTests.find((t) => t.id === tid);
                            if (!test || sessionTests.some((st) => st.testId === tid)) return;
                            const pseudoSession = {
                              id: editTarget?.id ?? 'draft-session',
                              date,
                              athleteIds: selectedAthleteIds,
                            } as TrainingSession;
                            const autoLink = resolveAutoRoundLink(
                              pseudoSession,
                              test,
                              testingRounds
                            );
                            setSessionTests((prev) => [
                              ...prev,
                              {
                                id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                testId: tid,
                                order: prev.length,
                                roundLink: autoLink,
                              },
                            ]);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="">+ Add test (Ready)...</option>
                          {libraryTests
                            .filter(
                              (t) =>
                                isTestUsableInRoundOrBattery(t) &&
                                !sessionTests.some((st) => st.testId === t.id)
                            )
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.unit || 'rating'})
                              </option>
                            ))}
                        </select>

                        <select
                          aria-label="Add Ready battery"
                          value=""
                          onChange={(e) => {
                            const bid = e.target.value;
                            if (!bid) return;
                            const bat = libraryBatteries.find((b) => b.id === bid);
                            if (!bat) return;
                            const pseudoSession = {
                              id: editTarget?.id ?? 'draft-session',
                              date,
                              athleteIds: selectedAthleteIds,
                            } as TrainingSession;
                            setSessionTests((prev) => {
                              const existing = new Set(prev.map((x) => x.testId));
                              const additions: SessionTestConfig[] = [];
                              for (const item of bat.tests) {
                                if (existing.has(item.testId)) continue;
                                const test = libraryTests.find((t) => t.id === item.testId);
                                if (!test || !isTestUsableInRoundOrBattery(test)) continue;
                                existing.add(item.testId);
                                additions.push({
                                  id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                  testId: item.testId,
                                  batteryId: bat.id,
                                  order: prev.length + additions.length,
                                  roundLink: resolveAutoRoundLink(
                                    pseudoSession,
                                    test,
                                    testingRounds
                                  ),
                                });
                              }
                              return [...prev, ...additions];
                            });
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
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
                            const rnd = testingRounds.find((r) => r.id === rid);
                            if (!rnd) return;
                            setSessionTests((prev) => {
                              const byTest = new Map<string, SessionTestConfig>();
                              prev.forEach((st) => byTest.set(st.testId, st));
                              for (const tid of rnd.testIds) {
                                const test = libraryTests.find((t) => t.id === tid);
                                if (!test || !isTestUsableInRoundOrBattery(test)) continue;
                                if (!byTest.has(tid)) {
                                  byTest.set(tid, {
                                    id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                    testId: tid,
                                    order: byTest.size,
                                    roundLink: { roundId: rnd.id },
                                  });
                                } else {
                                  const existingCfg = byTest.get(tid)!;
                                  if (!existingCfg.roundLink?.roundId && !existingCfg.roundLink?.removed) {
                                    byTest.set(tid, {
                                      ...existingCfg,
                                      roundLink: { roundId: rnd.id },
                                    });
                                  }
                                }
                              }
                              return Array.from(byTest.values()).map((st, idx) => ({
                                ...st,
                                order: idx,
                              }));
                            });
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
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

                      {sessionTests.length > 0 && (
                        <div className="space-y-1.5">
                          {sessionTests.map((st, idx) => {
                            const test = libraryTests.find((t) => t.id === st.testId);
                            const pseudoSession = {
                              id: editTarget?.id ?? 'draft-session',
                              date,
                              athleteIds: selectedAthleteIds,
                            } as TrainingSession;
                            const matchingRounds = test
                              ? findMatchingRoundsForSessionTest(
                                  pseudoSession,
                                  test,
                                  testingRounds
                                )
                              : [];
                            const autoResolved =
                              test && !st.roundLink?.removed && !st.roundLink?.roundId
                                ? resolveAutoRoundLink(pseudoSession, test, testingRounds)
                                : undefined;
                            const effectiveRoundId = st.roundLink?.removed
                              ? undefined
                              : st.roundLink?.roundId ?? autoResolved?.roundId;
                            const linkedRound = testingRounds.find(
                              (r) => r.id === effectiveRoundId
                            );
                            return (
                              <div
                                key={st.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                              >
                                <div className="min-w-0 flex items-center gap-2">
                                  <span className="font-mono text-[11px] text-slate-400">
                                    #{idx + 1}
                                  </span>
                                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                    {test?.name ?? st.testId}
                                  </span>
                                  {linkedRound && (
                                    <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                                      Counts towards: {linkedRound.name}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1">
                                  {matchingRounds.length > 0 && (
                                    <select
                                      aria-label={`Round link for ${test?.name ?? st.testId}`}
                                      value={effectiveRoundId ?? ''}
                                      onChange={(e) => {
                                        const nextRid = e.target.value;
                                        setSessionTests((prev) =>
                                          prev.map((x) =>
                                            x.id === st.id
                                              ? {
                                                  ...x,
                                                  roundLink: nextRid
                                                    ? { roundId: nextRid }
                                                    : { removed: true, removedReason: 'Unlinked in modal' },
                                                }
                                              : x
                                          )
                                        );
                                      }}
                                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                                    >
                                      <option value="">Not linked</option>
                                      {matchingRounds.map((r) => (
                                        <option key={r.id} value={r.id}>
                                          {r.name}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() =>
                                      setSessionTests((prev) => {
                                        const arr = [...prev];
                                        [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                                        return arr;
                                      })
                                    }
                                    className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                    aria-label="Move test up"
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === sessionTests.length - 1}
                                    onClick={() =>
                                      setSessionTests((prev) => {
                                        const arr = [...prev];
                                        [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                                        return arr;
                                      })
                                    }
                                    className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                    aria-label="Move test down"
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSessionTests((prev) => prev.filter((x) => x.id !== st.id))
                                    }
                                    className="rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                    aria-label="Remove test"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Eligible Supervisors */}
                  <div className="sm:col-span-2 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Supervisor(s) {isPriv ? '(optional — Admin can assign Psychologist later)' : '(at least one required)'}
                      </label>
                      {isPriv && supervisorIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSupervisorIds([])}
                          className="text-[11px] text-indigo-600 hover:underline cursor-pointer"
                        >
                          Leave unassigned
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2 max-h-32 overflow-y-auto dark:border-slate-800 dark:bg-slate-800/40">
                      {eligibleSupervisors.map((u) => {
                        const checked = supervisorIds.includes(u.id);
                        return (
                          <label
                            key={u.id}
                            className="flex items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSupervisor(u.id)}
                              className="rounded border-slate-300 text-indigo-600"
                            />
                            <span className="truncate font-medium">{u.name}</span>
                            <span className="text-[10px] text-slate-400 truncate">
                              ({u.roles.filter((r) => isStaffRole(r)).join(', ')})
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Programme Athletes (+ optional non-participant active athletes on single session) */}
                  <div className="sm:col-span-2 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Athletes ({selectedAthleteIds.length} selected)
                      </label>
                      <div className="flex items-center gap-2 text-[11px]">
                        {progRosterList.length > 0 && (
                          <select
                            value={rosterId}
                            onChange={(e) => {
                              const nextRid = e.target.value;
                              setRosterId(nextRid);
                              if (nextRid) {
                                const r = rosters.find((x) => x.id === nextRid);
                                if (r) {
                                  setSelectedAthleteIds(
                                    r.athleteIds.filter((id) => progAthletePool.includes(id))
                                  );
                                }
                              }
                            }}
                            className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                          >
                            <option value="">Custom subset</option>
                            {progRosterList.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedAthleteIds(progAthletePool)}
                          className="text-indigo-600 hover:underline cursor-pointer"
                        >
                          Programme All
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedAthleteIds([])}
                          className="text-slate-500 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-50/70 p-2 max-h-40 overflow-y-auto dark:border-slate-800 dark:bg-slate-800/40">
                      {progAthletesList.length === 0 && nonParticipantAthletes.length === 0 ? (
                        <div className="col-span-2 py-2 text-center text-xs text-slate-400">
                          No active athletes available.
                        </div>
                      ) : (
                        <>
                          {progAthletesList.map((a) => (
                            <label
                              key={a.id}
                              className="flex items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={selectedAthleteIds.includes(a.id)}
                                onChange={() => toggleAthlete(a.id)}
                                className="rounded border-slate-300 text-indigo-600"
                              />
                              <span className="truncate">{a.name}</span>
                              {a.availability !== 'Fit' && (
                                <span className="text-[10px] text-amber-600 shrink-0">
                                  ({a.availability})
                                </span>
                              )}
                            </label>
                          ))}
                          {nonParticipantAthletes.length > 0 && (
                            <>
                              <div className="col-span-1 sm:col-span-2 mt-1 border-t border-slate-200 pt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:border-slate-700">
                                Non-participant active athletes (single session only)
                              </div>
                              {nonParticipantAthletes.map((a) => (
                                <label
                                  key={a.id}
                                  className="flex items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={selectedAthleteIds.includes(a.id)}
                                    onChange={() => toggleAthlete(a.id)}
                                    className="rounded border-slate-300 text-indigo-600"
                                  />
                                  <span className="truncate">{a.name}</span>
                                  <span className="text-[10px] text-slate-400 shrink-0">
                                    {a.sport}
                                  </span>
                                </label>
                              ))}
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* One-time / Recurring toggle (create only) */}
              {!editTarget && eligibleProgrammes.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsRecurring(false)}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer',
                        !isRecurring
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                          : 'text-slate-500'
                      )}
                    >
                      One-time
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRecurring(true)}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer',
                        isRecurring
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                          : 'text-slate-500'
                      )}
                    >
                      Recurring weekly
                    </button>
                  </div>
                  {isRecurring && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-600 dark:text-slate-300">Weeks:</span>
                      <input
                        type="number"
                        min={2}
                        max={12}
                        value={recurringWeeks}
                        onChange={(e) => setRecurringWeeks(Number(e.target.value) || 2)}
                        className="w-14 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  )}
                </div>
              )}

              {isBackdated && (
                <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-800/70 dark:bg-amber-950/30">
                  <label className="text-xs font-medium text-amber-900 dark:text-amber-200">
                    Backdated session reason (flagged as &quot;reconstructed&quot;)
                  </label>
                  <input
                    required
                    value={reconstructedReason}
                    onChange={(e) => setReconstructedReason(e.target.value)}
                    placeholder="Reason for logging historical session (Don't enter medical details)..."
                    className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs dark:border-amber-800 dark:bg-slate-900"
                  />
                  <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                    Don&apos;t enter medical details.
                  </p>
                </div>
              )}

              {editTarget && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Edit reason (recorded in audit log)
                  </label>
                  <input
                    required
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="Reason for edit (Don't enter medical details)..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Session notes
                </label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional focus cues or equipment checklist (Don't enter medical details)..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <p className="text-[11px] text-slate-500">Don&apos;t enter medical details.</p>
              </div>
            </>
          )}

          {/* Consolidated Validation Summary */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Validation summary
            </div>
            {validations.length === 0 ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                No conflicts detected for supervisor, venue, or athletes.
              </p>
            ) : (
              <div className="space-y-1.5">
                {validations.map((v, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      'flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs',
                      v.severity === 'block'
                        ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                        : v.severity === 'warning'
                        ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                        : 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200'
                    )}
                  >
                    {v.severity === 'block' ? (
                      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    ) : v.severity === 'warning' ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    ) : (
                      <Info className="h-4 w-4 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold">
                        {v.severity === 'block'
                          ? 'Blocked: '
                          : v.severity === 'warning'
                          ? 'Warning: '
                          : 'Info: '}
                        {v.title}
                      </div>
                      <div className="text-[11px] opacity-90">{v.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={
                hasBlock ||
                needsProgramme ||
                needsAthletes ||
                needsSupervisor ||
                needsBackdateReason ||
                needsTitle ||
                needsRescheduleReason ||
                needsEditReason
              }
            >
              {hasBlock && <AlertCircle className="h-3.5 w-3.5" />}
              {rescheduleTarget
                ? 'Confirm Reschedule'
                : editTarget
                ? 'Save Changes'
                : 'Commit Session'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
