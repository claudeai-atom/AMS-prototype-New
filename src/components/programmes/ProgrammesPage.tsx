import {
  Ban,
  CalendarPlus,
  CheckCircle2,
  FolderKanban,
  Lock,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  canAddSessionToProgramme,
  canEditProgramme,
  canViewProgramme,
  canViewSessionDetails,
  formatAthleteNamesCompact,
  isSessionPrivate,
  isStaffRole,
  STAFF_ROLES,
} from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { addDays, cn, deriveSessionLifecycle, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import { ROSTER_SPORTS, type Programme, type RosterSport } from '../../types/ams';
import { ScheduleSessionModal } from '../sessions/ScheduleSessionModal';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { EmptyState } from '../ui/state-wrappers';

export function ProgrammesPage() {
  const {
    programmes,
    rosters,
    athletes,
    sessions,
    users,
    demoClock,
    activeRole,
    activeUserId,
    selectedProgrammeId,
    deletedProgrammeAudits,
    openProgramme,
    openSession,
    createProgramme,
    updateProgramme,
    manageProgrammeCollaborators,
    manageProgrammeParticipants,
    cancelProgramme,
    deleteProgramme,
  } = useAmsStore();

  const { date: todayDate } = parseClock(demoClock);
  const activeUser = users.find((u) => u.id === activeUserId);
  const [statusFilter, setStatusFilter] = useState<'All' | Programme['status']>('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);

  // Create form state
  const [name, setName] = useState('');
  const [sport, setSport] = useState<RosterSport>('Football');
  const [rosterIds, setRosterIds] = useState<string[]>([rosters[0]?.id ?? '']);
  const [indAthleteIds, setIndAthleteIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(todayDate);
  const [endDate, setEndDate] = useState(addDays(todayDate, 28));
  const [pattern, setPattern] = useState('Mon / Wed / Fri · Morning Block');
  const [phase1Name, setPhase1Name] = useState('General Prep');

  // Edit / lifecycle modal state
  const [editName, setEditName] = useState('');
  const [editSport, setEditSport] = useState<RosterSport>('Football');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [editPattern, setEditPattern] = useState('');
  const [editReason, setEditReason] = useState('Updated programme details');
  const [collabDraft, setCollabDraft] = useState<string[]>([]);
  const [partRosterDraft, setPartRosterDraft] = useState<string[]>([]);
  const [partAthDraft, setPartAthDraft] = useState<string[]>([]);
  const [partReason, setPartReason] = useState('Updated programme roster/participants');
  const [actionReason, setActionReason] = useState('');

  const canCreate = activeRole !== 'Athlete';

  const staffUsers = useMemo(
    () =>
      users.filter(
        (u) => u.roles.some((r) => isStaffRole(r)) && u.roles.some((r) => STAFF_ROLES.includes(r))
      ),
    [users]
  );

  const visibleProgrammes = useMemo(
    () => programmes.filter((p) => canViewProgramme(p, rosters, activeUser, activeRole)),
    [programmes, rosters, activeUser, activeRole]
  );

  const filtered = visibleProgrammes.filter(
    (p) => statusFilter === 'All' || p.status === statusFilter
  );
  const selected =
    visibleProgrammes.find((p) => p.id === selectedProgrammeId) ?? filtered[0] ?? null;

  const canEditSelected = selected
    ? canEditProgramme(selected, activeUser, activeRole)
    : false;
  const canAddToSelected = selected
    ? canAddSessionToProgramme(selected, rosters, activeUser, activeRole)
    : false;

  const linkedSessions = selected
    ? sessions
        .filter((s) => s.programmeId === selected.id)
        .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
    : [];

  // Summary counts exclude hidden private sessions for unauthorized viewers
  const metricSessions = linkedSessions.filter(
    (s) => !isSessionPrivate(s) || canViewSessionDetails(s, activeUser, activeRole)
  );
  const completedCount = metricSessions.filter(
    (s) => deriveSessionLifecycle(s, demoClock) === 'Completed'
  ).length;
  const progressPct =
    metricSessions.length > 0 ? Math.round((completedCount / metricSessions.length) * 100) : 0;

  // Latest locked session date for Ongoing endDate shortening rule
  const latestLockedDate = useMemo(() => {
    if (!selected) return null;
    let latest: string | null = null;
    for (const s of linkedSessions) {
      const hasMarked = Object.values(s.attendance).some((r) => r.status !== 'Not Marked');
      if (hasMarked || s.outcome === 'Not Conducted') {
        if (!latest || s.date > latest) latest = s.date;
      }
    }
    return latest;
  }, [selected, linkedSessions]);

  const createDuplicateName = programmes.some(
    (p) =>
      p.sport === sport &&
      p.name.trim().toLowerCase() === name.trim().toLowerCase() &&
      name.trim().length > 0
  );
  const createDateInvalid = endDate < startDate || endDate < todayDate;

  const openEditModal = () => {
    if (!selected) return;
    setEditName(selected.name);
    setEditSport(selected.sport);
    setEditStart(selected.startDate);
    setEditEnd(selected.endDate);
    setEditPattern(selected.schedulePattern);
    setEditReason('Updated programme schedule');
    setEditOpen(true);
  };

  const openCollabModal = () => {
    if (!selected) return;
    setCollabDraft(selected.collaboratorIds);
    setCollabOpen(true);
  };

  const openParticipantsModal = () => {
    if (!selected) return;
    setPartRosterDraft(selected.rosterIds);
    setPartAthDraft(selected.individualAthleteIds);
    setPartReason('Updated programme participants');
    setParticipantsOpen(true);
  };

  const editDuplicateName =
    selected &&
    programmes.some(
      (p) =>
        p.id !== selected.id &&
        p.sport === editSport &&
        p.name.trim().toLowerCase() === editName.trim().toLowerCase() &&
        editName.trim().length > 0
    );
  const editShortenBlocked =
    selected?.status === 'Ongoing' && Boolean(latestLockedDate && editEnd < latestLockedDate);
  const editDateInvalid = editEnd < editStart;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          {(['All', 'Upcoming', 'Ongoing', 'Completed', 'Cancelled'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer',
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              {st}
            </button>
          ))}
        </div>
        {canCreate && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New Programme
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No programmes match this filter"
          description="Create a new training programme or switch the status filter above."
          icon={<FolderKanban className="h-5 w-5" />}
          ctaLabel={canCreate ? 'Create Programme' : undefined}
          onCta={canCreate ? () => setCreateOpen(true) : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr] items-start">
          {/* List */}
          <div className="space-y-2">
            {filtered.map((p) => {
              const owner = users.find((u) => u.id === p.ownerId);
              const isSelected = selected?.id === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => openProgramme(p.id)}
                  className={cn(
                    'w-full rounded-xl border p-4 text-left transition-colors cursor-pointer',
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/30'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                      {p.status} · {p.sport}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {p.startDate.slice(5)} → {p.endDate.slice(5)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {p.ownerRole === 'Psychologist' && <Lock className="h-3.5 w-3.5 text-violet-600 shrink-0" />}
                    <span className="truncate">{p.name}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {owner?.name} ({p.ownerRole})
                    {p.collaboratorIds.length > 0 ? ` · +${p.collaboratorIds.length} collab` : ''}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail */}
          {selected && (
            <Card>
              <CardHeader className="border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-indigo-600 font-medium dark:text-indigo-400">
                    <span>
                      {selected.status} · {selected.sport}
                    </span>
                    <span>·</span>
                    <span>
                      Owner: {users.find((u) => u.id === selected.ownerId)?.name} ({selected.ownerRole})
                    </span>
                  </div>
                  <CardTitle className="text-base flex items-center gap-1.5">
                    {selected.ownerRole === 'Psychologist' && (
                      <Lock className="h-4 w-4 text-violet-600 shrink-0" />
                    )}
                    {selected.name}
                  </CardTitle>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    {selected.startDate} to {selected.endDate} · {selected.schedulePattern}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canAddToSelected && (
                    <Button size="sm" variant="outline" onClick={() => setScheduleOpen(true)}>
                      <CalendarPlus className="h-3.5 w-3.5" />
                      Add Session
                    </Button>
                  )}

                  {canEditSelected &&
                    (selected.status === 'Upcoming' || selected.status === 'Ongoing') && (
                      <Button size="sm" variant="outline" onClick={openEditModal}>
                        <Pencil className="h-3.5 w-3.5" />
                        {selected.status === 'Ongoing' ? 'Extend / Shorten' : 'Edit'}
                      </Button>
                    )}

                  {canEditSelected && selected.status === 'Upcoming' && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setActionReason('');
                          setCancelOpen(true);
                        }}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setActionReason('');
                          setDeleteOpen(true);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </>
                  )}

                  {canEditSelected && selected.status === 'Ongoing' && (
                    <Button
                      size="sm"
                      onClick={() => {
                        updateProgramme(
                          selected.id,
                          {
                            status: 'Completed',
                            summary: `Programme completed on ${todayDate}. ${completedCount}/${metricSessions.length} sessions delivered.`,
                          },
                          'Marked completed from Programme detail'
                        );
                        showActionToast('Programme marked Completed');
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Complete
                    </Button>
                  )}
                </div>
              </CardHeader>

              <CardContent className="pt-4 space-y-5 text-xs">
                {/* Progress */}
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Session Delivery Progress
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {metricSessions.length > 0
                        ? `${completedCount} / ${metricSessions.length} (${progressPct}%)`
                        : '0 sessions (—)'}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 dark:bg-indigo-500"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {selected.summary && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                    <div className="font-semibold">Completion Summary</div>
                    <div className="mt-0.5">{selected.summary}</div>
                  </div>
                )}

                {/* Collaborators */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Collaborators ({selected.collaboratorIds.length})
                    </span>
                    {canEditSelected &&
                      (selected.status === 'Upcoming' || selected.status === 'Ongoing') && (
                        <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={openCollabModal}>
                          <UserPlus className="h-3 w-3" />
                          Manage Collaborators
                        </Button>
                      )}
                  </div>
                  {selected.collaboratorIds.length === 0 ? (
                    <p className="text-slate-400">No collaborators assigned yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {selected.collaboratorIds.map((cid) => {
                        const u = users.find((x) => x.id === cid);
                        if (!u) return null;
                        return (
                          <span
                            key={cid}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200"
                          >
                            {u.name} · {u.roles.filter((r) => isStaffRole(r)).join(', ')}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Participants */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Participants
                    </span>
                    {canEditSelected &&
                      (selected.status === 'Upcoming' || selected.status === 'Ongoing') && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={openParticipantsModal}
                        >
                          <Users className="h-3 w-3" />
                          Edit Participants
                        </Button>
                      )}
                  </div>
                  <div className="flex flex-wrap gap-2 text-slate-600 dark:text-slate-300">
                    {selected.rosterIds.map((rid) => (
                      <span
                        key={rid}
                        className="rounded-md border border-slate-200 px-2.5 py-1 dark:border-slate-700"
                      >
                        {rosters.find((r) => r.id === rid)?.name ?? rid}
                      </span>
                    ))}
                    {selected.individualAthleteIds.map((aid) => (
                      <span
                        key={aid}
                        className="rounded-md border border-slate-200 px-2.5 py-1 dark:border-slate-700"
                      >
                        + {athletes.find((a) => a.id === aid)?.name ?? aid}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Phases */}
                <div className="space-y-2">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Phases ({selected.phases.length})
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {selected.phases.map((ph) => (
                      <div
                        key={ph.id}
                        className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                      >
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {ph.name}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {ph.startDate} → {ph.endDate}
                        </div>
                        <div className="mt-1 text-slate-600 dark:text-slate-400">{ph.focus}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Linked Sessions (redacting locked private sessions) */}
                <div className="space-y-2">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Sessions ({linkedSessions.length})
                  </div>
                  {linkedSessions.length === 0 ? (
                    <p className="text-slate-400">No sessions scheduled under this programme yet.</p>
                  ) : (
                    <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                      {linkedSessions.map((s) => {
                        const canSee = canViewSessionDetails(s, activeUser, activeRole);
                        if (!canSee) {
                          return (
                            <div
                              key={s.id}
                              className="flex w-full items-center justify-between px-3 py-2 text-left text-slate-500 bg-slate-50/70 dark:bg-slate-800/40"
                            >
                              <span className="flex items-center gap-1.5 font-medium truncate">
                                <Lock className="h-3 w-3 shrink-0" />
                                Unavailable · {formatAthleteNamesCompact(s.athleteIds, athletes)}
                              </span>
                              <span className="font-mono text-[11px] tabular-nums shrink-0 ml-2">
                                {s.date} · {s.startTime}–{s.endTime}
                              </span>
                            </div>
                          );
                        }
                        return (
                          <button
                            key={s.id}
                            onClick={() => openSession(s.id)}
                            className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                          >
                            <span className="flex items-center gap-1.5 font-medium truncate">
                              {isSessionPrivate(s) && <Lock className="h-3 w-3 text-violet-600 shrink-0" />}
                              <span className="truncate">{s.title}</span>
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0 ml-2">
                              {s.date} · {s.startTime}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Programme Audit */}
                {selected.audit.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      Audit Log ({selected.audit.length})
                    </div>
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {[...selected.audit].reverse().map((a) => (
                        <div
                          key={a.id}
                          className="rounded-lg border border-slate-100 px-2.5 py-1.5 text-[11px] dark:border-slate-800"
                        >
                          <span className="font-medium">
                            {a.actorName} ({a.actorRole}) · {a.field}
                          </span>
                          <span className="text-slate-500">
                            {' '}
                            · {a.oldValue} → {a.newValue}
                            {a.reason ? ` ("${a.reason}")` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Deleted Programme / Session Audits */}
      {activeRole !== 'Athlete' && deletedProgrammeAudits.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Deletion Audit Log ({deletedProgrammeAudits.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            {deletedProgrammeAudits.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800"
              >
                <div>
                  <span className="font-medium">{a.field}:</span> {a.oldValue} → {a.newValue}
                  {a.reason ? ` · "${a.reason}"` : ''}
                </div>
                <span className="font-mono text-[11px] text-slate-400">
                  {a.actorName} ({a.actorRole}) · {a.timestamp.replace('T', ' ')}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Create Programme Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Training Programme</DialogTitle>
            <DialogDescription>
              Name must be unique per sport and cannot end in the past.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || createDuplicateName || createDateInvalid) return;
              const id = createProgramme({
                name: name.trim(),
                sport,
                status: startDate > todayDate ? 'Upcoming' : 'Ongoing',
                rosterIds,
                individualAthleteIds: indAthleteIds,
                startDate,
                endDate,
                schedulePattern: pattern,
                phases: [
                  {
                    id: `ph-${Date.now()}`,
                    name: phase1Name,
                    startDate,
                    endDate,
                    focus: 'Primary block objective',
                    color: 'indigo',
                  },
                ],
              });
              if (!id) {
                showErrorToast('Check name uniqueness per sport and end date');
                return;
              }
              openProgramme(id);
              setCreateOpen(false);
              setName('');
              setIndAthleteIds([]);
              showActionToast('Programme created');
            }}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="font-medium">Programme name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., National Championship Taper"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
                {createDuplicateName && (
                  <p className="text-[11px] text-rose-600">
                    A {sport} programme with this name already exists.
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <label className="font-medium">Sport</label>
                <select
                  value={sport}
                  onChange={(e) => setSport(e.target.value as RosterSport)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {ROSTER_SPORTS.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="font-medium">Start date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium">End date</label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate > todayDate ? startDate : todayDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            {createDateInvalid && (
              <p className="text-[11px] text-rose-600">
                End date must be on or after start date and cannot be wholly in the past.
              </p>
            )}

            <div className="space-y-1">
              <label className="font-medium">Initial Phase</label>
              <input
                value={phase1Name}
                onChange={(e) => setPhase1Name(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="space-y-1">
              <label className="font-medium">Rosters</label>
              <div className="space-y-1 rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                {rosters.map((r) => (
                  <label key={r.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rosterIds.includes(r.id)}
                      onChange={() =>
                        setRosterIds((prev) =>
                          prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id]
                        )
                      }
                    />
                    <span>
                      {r.name} ({r.sport})
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-medium">Individual athletes (optional)</label>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 p-2 max-h-28 overflow-y-auto dark:border-slate-800">
                {athletes
                  .filter((a) => a.status !== 'Deactivated')
                  .map((a) => (
                  <label key={a.id} className="flex items-center gap-1.5 cursor-pointer truncate">
                    <input
                      type="checkbox"
                      checked={indAthleteIds.includes(a.id)}
                      onChange={() =>
                        setIndAthleteIds((prev) =>
                          prev.includes(a.id) ? prev.filter((x) => x !== a.id) : [...prev, a.id]
                        )
                      }
                    />
                    <span className="truncate">{a.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-medium">Schedule pattern</label>
              <input
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!name.trim() || createDuplicateName || createDateInvalid}
              >
                Create Programme
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Upcoming / Ongoing Programme Modal */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {selected?.status === 'Ongoing' ? 'Adjust Ongoing Programme' : 'Edit Upcoming Programme'}
            </DialogTitle>
            <DialogDescription>
              {selected?.status === 'Ongoing'
                ? latestLockedDate
                  ? `End date can be extended, or shortened down to ${latestLockedDate} (latest session with attendance marked or Not Conducted).`
                  : 'End date can be extended or shortened to match schedule.'
                : 'Update name, sport, dates, or schedule pattern.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium">Programme name</label>
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              {editDuplicateName && (
                <p className="text-[11px] text-rose-600">
                  Name already exists for {editSport}.
                </p>
              )}
            </div>
            {selected?.status === 'Upcoming' && (
              <div className="space-y-1">
                <label className="font-medium">Sport</label>
                <select
                  value={editSport}
                  onChange={(e) => setEditSport(e.target.value as RosterSport)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {ROSTER_SPORTS.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="font-medium">Start date</label>
                <input
                  type="date"
                  disabled={selected?.status === 'Ongoing'}
                  value={editStart}
                  onChange={(e) => setEditStart(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium">End date</label>
                <input
                  type="date"
                  value={editEnd}
                  onChange={(e) => setEditEnd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            {editShortenBlocked && (
              <p className="text-[11px] text-rose-600">
                Cannot shorten end date earlier than {latestLockedDate} because a session already has attendance marked or Not Conducted.
              </p>
            )}
            {editDateInvalid && (
              <p className="text-[11px] text-rose-600">End date must be on or after start date.</p>
            )}
            <div className="space-y-1">
              <label className="font-medium">Schedule pattern</label>
              <input
                value={editPattern}
                onChange={(e) => setEditPattern(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium">Reason (audit log)</label>
              <input
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="Reason for change (don't enter medical details)..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <p className="text-[11px] text-slate-400">Don&apos;t enter medical details.</p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={
                  !editName.trim() ||
                  Boolean(editDuplicateName) ||
                  editShortenBlocked ||
                  editDateInvalid ||
                  !editReason.trim()
                }
                onClick={() => {
                  if (!selected) return;
                  updateProgramme(
                    selected.id,
                    {
                      name: editName.trim(),
                      sport: editSport,
                      startDate: editStart,
                      endDate: editEnd,
                      schedulePattern: editPattern,
                    },
                    editReason.trim()
                  );
                  setEditOpen(false);
                  showActionToast('Programme updated');
                }}
              >
                Save Changes
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Manage Collaborators Modal */}
      <Dialog open={collabOpen} onOpenChange={setCollabOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Manage Collaborators</DialogTitle>
            <DialogDescription>
              Collaborators can add sessions using programme athletes and edit their own sessions. Removing a collaborator keeps their existing sessions under programme owner management.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="max-h-60 overflow-y-auto space-y-1 rounded-lg border border-slate-200 p-2 dark:border-slate-800">
              {staffUsers
                .filter((u) => u.id !== selected?.ownerId)
                .map((u) => (
                  <label
                    key={u.id}
                    className="flex items-center justify-between gap-2 rounded px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={collabDraft.includes(u.id)}
                        onChange={() =>
                          setCollabDraft((prev) =>
                            prev.includes(u.id) ? prev.filter((x) => x !== u.id) : [...prev, u.id]
                          )
                        }
                      />
                      <span className="font-medium">{u.name}</span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {u.roles.filter((r) => isStaffRole(r)).join(', ')}
                    </span>
                  </label>
                ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setCollabOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!selected) return;
                  manageProgrammeCollaborators(
                    selected.id,
                    collabDraft,
                    'Updated programme collaborators'
                  );
                  setCollabOpen(false);
                  showActionToast('Collaborators updated');
                }}
              >
                Save Collaborators
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Participants Modal */}
      <Dialog open={participantsOpen} onOpenChange={setParticipantsOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Programme Participants</DialogTitle>
            <DialogDescription>
              Removing athletes drops them from Upcoming sessions only. Added athletes join from the next Upcoming session onward.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium">Rosters</label>
              <div className="space-y-1 rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                {rosters.map((r) => (
                  <label key={r.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={partRosterDraft.includes(r.id)}
                      onChange={() =>
                        setPartRosterDraft((prev) =>
                          prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id]
                        )
                      }
                    />
                    <span>{r.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <label className="font-medium">Individual athletes</label>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 p-2 max-h-40 overflow-y-auto dark:border-slate-800">
                {athletes
                  .filter((a) => a.status !== 'Deactivated')
                  .map((a) => (
                  <label key={a.id} className="flex items-center gap-1.5 cursor-pointer truncate">
                    <input
                      type="checkbox"
                      checked={partAthDraft.includes(a.id)}
                      onChange={() =>
                        setPartAthDraft((prev) =>
                          prev.includes(a.id) ? prev.filter((x) => x !== a.id) : [...prev, a.id]
                        )
                      }
                    />
                    <span className="truncate">{a.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <label className="font-medium">Reason</label>
              <input
                value={partReason}
                onChange={(e) => setPartReason(e.target.value)}
                placeholder="Reason for participant change (don't enter medical details)..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <p className="text-[11px] text-slate-400">Don&apos;t enter medical details.</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setParticipantsOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!selected) return;
                  manageProgrammeParticipants(
                    selected.id,
                    partRosterDraft,
                    partAthDraft,
                    partReason.trim() || 'Participant list updated'
                  );
                  setParticipantsOpen(false);
                  showActionToast('Participants synced with upcoming sessions');
                }}
              >
                Save & Sync
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Upcoming Programme Modal */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Upcoming Programme</DialogTitle>
            <DialogDescription>
              Cancels this programme and its Upcoming sessions with an audit entry.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="Reason for cancellation (don't enter medical details)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <p className="text-[11px] text-slate-400">Don&apos;t enter medical details.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setCancelOpen(false)}>
                Keep
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  if (!selected || !actionReason.trim()) {
                    showErrorToast('Enter a reason');
                    return;
                  }
                  cancelProgramme(selected.id, actionReason.trim());
                  setCancelOpen(false);
                  showActionToast('Programme cancelled');
                }}
              >
                Confirm Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Upcoming Programme Modal */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Upcoming Programme</DialogTitle>
            <DialogDescription>
              Permanently deletes this Upcoming programme and its Upcoming sessions while retaining an audit record.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="Reason for permanent deletion (don't enter medical details)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <p className="text-[11px] text-slate-400">Don&apos;t enter medical details.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setDeleteOpen(false)}>
                Keep
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  if (!selected || !actionReason.trim()) {
                    showErrorToast('Enter a reason');
                    return;
                  }
                  deleteProgramme(selected.id, actionReason.trim());
                  setDeleteOpen(false);
                  showActionToast('Programme deleted (audit retained)');
                }}
              >
                Delete Permanently
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {scheduleOpen && selected && (
        <ScheduleSessionModal
          open={scheduleOpen}
          onOpenChange={setScheduleOpen}
          initialProgrammeId={selected.id}
        />
      )}
    </div>
  );
}
