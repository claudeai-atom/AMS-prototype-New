import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  HelpCircle,
  Lock,
  ShieldCheck,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  getAssignmentStatus,
  getAthleteConsentStatus,
  isAthleteInRoster,
  isUnder18OnDate,
  maskAdminCount,
  NUTRITION_OPEN_QUESTIONS,
} from '../../lib/nutritionRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { addDays, cn, formatDateCompact, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type {
  CoachNutritionViewMode,
  NutritionAssignment,
  NutritionSupportRequest,
} from '../../types/ams';
import {
  ConfirmDialog,
  DataTable,
  PageHeader,
  StatusChip,
  type DataTableColumn,
} from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { NutritionTemplatesPage } from './NutritionTemplatesPage';

export function AdminNutritionPage() {
  const {
    activeRole,
    demoClock,
    users,
    athletes,
    rosters,
    nutritionAssignments,
    nutritionRequests,
    nutritionRosterJoinPrompts,
    nutritionConsents,
    nutritionStarterForms,
    nutritionPlans,
    nutritionAdminSettings,
    nutritionAccessLog,
    nutritionTemplates,
    assignNutritionist,
    respondRosterNutritionPrompt,
    decideNutritionRequest,
    recordGuardianNutritionConsent,
    updateNutritionAdminSettings,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);

  const [tab, setTab] = useState<
    'requests' | 'assignments' | 'templates' | 'counts' | 'settings'
  >('requests');
  const [lateHoursInput, setLateHoursInput] = useState(
    String(nutritionAdminSettings.lateMealEntryHours)
  );
  const [coverageLimitInput, setCoverageLimitInput] = useState(
    String(nutritionAdminSettings.defaultCoverageLimitPct)
  );

  useEffect(() => {
    setLateHoursInput(String(nutritionAdminSettings.lateMealEntryHours));
    setCoverageLimitInput(String(nutritionAdminSettings.defaultCoverageLimitPct));
  }, [
    nutritionAdminSettings.lateMealEntryHours,
    nutritionAdminSettings.defaultCoverageLimitPct,
  ]);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignTargetType, setAssignTargetType] = useState<'Athlete' | 'Roster'>('Athlete');
  const [assignAthleteId, setAssignAthleteId] = useState('');
  const [assignRosterId, setAssignRosterId] = useState('');
  const [assignNutritionistId, setAssignNutritionistId] = useState('user-nutri');
  const [assignEndDate, setAssignEndDate] = useState(addDays(today, 30));
  const [assignFromRequestId, setAssignFromRequestId] = useState<string | undefined>(undefined);

  const [rejectModalReq, setRejectModalReq] = useState<NutritionSupportRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [coveredConfirmReq, setCoveredConfirmReq] =
    useState<NutritionSupportRequest | null>(null);

  const [guardianModalAthleteId, setGuardianModalAthleteId] = useState<string | null>(null);
  const [guardianDate, setGuardianDate] = useState(today);
  const [guardianGivenBy, setGuardianGivenBy] = useState('');
  const [guardianReference, setGuardianReference] = useState('');

  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [accessLogOpen, setAccessLogOpen] = useState(false);

  const nutritionists = users.filter((u) => u.roles.includes('Nutritionist'));
  const activeAthletes = athletes
    .filter((a) => a.status !== 'Deactivated')
    .sort((a, b) => a.name.localeCompare(b.name));

  const pendingPrompts = nutritionRosterJoinPrompts.filter((p) => p.status === 'Pending');

  // Requests sorted oldest first
  const sortedRequests = useMemo(() => {
    return [...nutritionRequests].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [nutritionRequests]);

  const waitingRequestsCount = sortedRequests.filter((r) => r.status === 'Waiting').length;
  const activeAssignmentsCount = nutritionAssignments.filter(
    (a) => getAssignmentStatus(a, today) !== 'Ended'
  ).length;
  const adminCounts = useMemo(() => {
    const assignedIds = new Set<string>();
    nutritionAssignments.forEach((a) => {
      if (getAssignmentStatus(a, today) === 'Ended') return;
      a.coveredAthleteIds.forEach((id) => {
        const ath = athletes.find((x) => x.id === id);
        if (!ath || ath.status === 'Deactivated') return;
        if (
          a.targetType === 'Roster' &&
          a.rosterId &&
          !isAthleteInRoster(ath, a.rosterId, rosters)
        ) {
          return;
        }
        assignedIds.add(id);
      });
    });

    const consentedIds = new Set<string>();
    assignedIds.forEach((id) => {
      const ath = athletes.find((x) => x.id === id);
      if (ath && getAthleteConsentStatus(ath, nutritionConsents, today).hasActiveConsent) {
        consentedIds.add(id);
      }
    });

    let starterFormsSubmitted = 0;
    consentedIds.forEach((id) => {
      if (nutritionStarterForms[id]?.status === 'Submitted') {
        starterFormsSubmitted += 1;
      }
    });

    const publishedPlanAthletes = new Set<string>();
    nutritionPlans.forEach((p) => {
      if (p.status === 'Published' && consentedIds.has(p.athleteId)) {
        publishedPlanAthletes.add(p.athleteId);
      }
    });

    return {
      assignedAthletes: assignedIds.size,
      consented: consentedIds.size,
      starterFormsSubmitted,
      plansPublished: publishedPlanAthletes.size,
      requestsWaiting: waitingRequestsCount,
    };
  }, [
    nutritionAssignments,
    athletes,
    rosters,
    nutritionConsents,
    nutritionStarterForms,
    nutritionPlans,
    waitingRequestsCount,
    today,
  ]);
  const consentedCoveredCount = adminCounts.consented;

  if (activeRole !== 'Admin') {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <Lock className="h-6 w-6 text-slate-500 mb-2" />
          <h2 className="text-base font-semibold">Not available</h2>
          <p className="mt-1 text-xs text-slate-500">
            Only Admin can view centre-wide nutrition requests and assignments.
          </p>
        </CardContent>
      </Card>
    );
  }

  const openAssignModal = (opts?: {
    targetType?: 'Athlete' | 'Roster';
    athleteId?: string;
    fromRequestId?: string;
  }) => {
    setAssignTargetType(opts?.targetType ?? 'Athlete');
    setAssignAthleteId(opts?.athleteId ?? activeAthletes[0]?.id ?? '');
    setAssignRosterId(rosters[0]?.id ?? '');
    setAssignNutritionistId(nutritionists[0]?.id ?? 'user-nutri');
    setAssignEndDate(addDays(today, 30));
    setAssignFromRequestId(opts?.fromRequestId);
    setAssignModalOpen(true);
  };

  const handleSaveAssignment = () => {
    if (!assignEndDate) {
      showErrorToast('End date is required.');
      return;
    }
    const res = assignNutritionist({
      targetType: assignTargetType,
      athleteId: assignTargetType === 'Athlete' ? assignAthleteId : undefined,
      rosterId: assignTargetType === 'Roster' ? assignRosterId : undefined,
      nutritionistId: assignNutritionistId,
      endDate: assignEndDate,
      fromRequestId: assignFromRequestId,
    });
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not save assignment.');
      return;
    }
    showActionToast('Nutritionist assigned.');
    setAssignModalOpen(false);
    setAssignFromRequestId(undefined);
    setTab('assignments');
  };

  const handleRejectSubmit = () => {
    if (!rejectModalReq) return;
    if (!rejectReason.trim()) {
      showErrorToast('Enter a short reason.');
      return;
    }
    const res = decideNutritionRequest(
      rejectModalReq.id,
      'Not taken forward',
      rejectReason.trim()
    );
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not update request.');
      return;
    }
    showActionToast('Request marked Not taken forward.');
    setRejectModalReq(null);
    setRejectReason('');
  };

  const handleGuardianSave = () => {
    if (!guardianModalAthleteId) return;
    const res = recordGuardianNutritionConsent({
      athleteId: guardianModalAthleteId,
      date: guardianDate,
      givenBy: guardianGivenBy,
      reference: guardianReference,
    });
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not record guardian consent.');
      return;
    }
    showActionToast('Guardian consent recorded.');
    setGuardianModalAthleteId(null);
    setGuardianGivenBy('');
    setGuardianReference('');
  };

  const requestColumns: DataTableColumn<NutritionSupportRequest>[] = [
    {
      key: 'athlete',
      header: 'Athlete',
      render: (r) => {
        const ath = athletes.find((a) => a.id === r.athleteId);
        const roster = rosters.find((x) => x.id === ath?.rosterId);
        return (
          <div>
            <div className="font-medium text-slate-900 dark:text-slate-100">
              {ath?.name ?? r.athleteId}
            </div>
            <div className="text-[11px] text-slate-500">{roster?.name ?? '—'}</div>
          </div>
        );
      },
    },
    {
      key: 'requester',
      header: 'Requested by',
      render: (r) => (
        <span className="text-slate-700 dark:text-slate-300">
          {r.requestedByName} · {r.requestedByRole}
        </span>
      ),
    },
    {
      key: 'reason',
      header: 'Category',
      render: (r) => (
        <span className="text-slate-700 dark:text-slate-300">{r.reason}</span>
      ),
    },
    {
      key: 'waiting',
      header: 'Waiting since',
      render: (r) => (
        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
          Waiting since {formatDateCompact(r.createdAt.slice(0, 10))}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <div className="space-y-0.5">
          <StatusChip
            label={r.status}
            tone={r.status === 'Waiting' ? 'indigo' : 'neutral'}
            icon={
              r.status === 'Assigned' ? (
                <Check className="h-3 w-3" />
              ) : r.status === 'Not taken forward' ? (
                <XCircle className="h-3 w-3" />
              ) : (
                <Clock className="h-3 w-3" />
              )
            }
          />
          {r.requestedByRole === 'Coach' && r.athleteAgreementStatus === 'Pending' && (
            <div className="text-[11px] text-slate-500">Athlete agreement pending</div>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) =>
        r.status === 'Waiting' ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() =>
                openAssignModal({
                  targetType: 'Athlete',
                  athleteId: r.athleteId,
                  fromRequestId: r.id,
                })
              }
            >
              Assigned
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => {
                setRejectModalReq(r);
                setRejectReason('');
              }}
            >
              Not taken forward
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => setCoveredConfirmReq(r)}
            >
              Already covered
            </Button>
          </div>
        ) : (
          <span className="text-[11px] text-slate-500">
            {r.decidedAt ? `Updated ${formatDateCompact(r.decidedAt.slice(0, 10))}` : 'Closed'}
          </span>
        ),
    },
  ];

  const assignmentColumns: DataTableColumn<NutritionAssignment>[] = [
    {
      key: 'target',
      header: 'Athlete or roster',
      render: (a) => {
        if (a.targetType === 'Athlete') {
          const ath = athletes.find((x) => x.id === a.athleteId);
          return (
            <div>
              <div className="font-medium text-slate-900 dark:text-slate-100">
                {ath?.name ?? a.athleteId}
              </div>
              <div className="text-[11px] text-slate-500">Individual athlete</div>
            </div>
          );
        }
        const roster = rosters.find((r) => r.id === a.rosterId);
        const currentCovered = a.coveredAthleteIds.filter((id) => {
          const ath = athletes.find((x) => x.id === id);
          return ath && a.rosterId ? isAthleteInRoster(ath, a.rosterId, rosters) : false;
        });
        return (
          <div>
            <div className="font-medium text-slate-900 dark:text-slate-100">
              {roster?.name ?? a.rosterId}
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              Roster · {maskAdminCount(currentCovered.length)} covered
            </div>
          </div>
        );
      },
    },
    {
      key: 'nutritionist',
      header: 'Nutritionist',
      render: (a) => {
        const nut = users.find((u) => u.id === a.nutritionistId);
        return <span>{nut?.name ?? a.nutritionistId}</span>;
      },
    },
    {
      key: 'endDate',
      header: 'End date',
      render: (a) => (
        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
          {a.endDate}
        </span>
      ),
    },
    {
      key: 'consent',
      header: 'Consent status',
      render: (a) => {
        if (a.targetType === 'Athlete' && a.athleteId) {
          const ath = athletes.find((x) => x.id === a.athleteId);
          if (!ath) return '—';
          const c = getAthleteConsentStatus(ath, nutritionConsents, today);
          return (
            <div className="space-y-1">
              <StatusChip
                label={c.status}
                tone={c.hasActiveConsent ? 'indigo' : 'neutral'}
                icon={
                  c.hasActiveConsent ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )
                }
              />
              {c.record?.guardianConsent && (
                <div className="text-[11px] text-slate-500">
                  Ref: {c.record.guardianConsent.reference}
                </div>
              )}
              {c.isUnder18 && !c.hasActiveConsent && (
                <div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => {
                      setGuardianModalAthleteId(ath.id);
                      setGuardianDate(today);
                      setGuardianGivenBy('');
                      setGuardianReference('');
                    }}
                  >
                    Record guardian consent
                  </Button>
                </div>
              )}
            </div>
          );
        }

        // Roster consent summary + under-18 guardian trigger if any under-18 member lacks consent
        const members = a.coveredAthleteIds
          .map((id) => athletes.find((x) => x.id === id))
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
          .filter((x) => !a.rosterId || isAthleteInRoster(x, a.rosterId, rosters));
        const consentedCount = members.filter(
          (m) => getAthleteConsentStatus(m, nutritionConsents, today).hasActiveConsent
        ).length;
        const under18NeedingGuardian = members.filter(
          (m) =>
            isUnder18OnDate(m, today) &&
            !getAthleteConsentStatus(m, nutritionConsents, today).hasActiveConsent
        );
        return (
          <div className="space-y-1">
            <div className="text-xs text-slate-700 dark:text-slate-300 font-mono tabular-nums">
              {maskAdminCount(consentedCount)} consented / {maskAdminCount(members.length)}
            </div>
            {under18NeedingGuardian.map((m) => (
              <div key={m.id}>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => {
                    setGuardianModalAthleteId(m.id);
                    setGuardianDate(today);
                    setGuardianGivenBy('');
                    setGuardianReference('');
                  }}
                >
                  Record guardian consent ({m.name})
                </Button>
              </div>
            ))}
          </div>
        );
      },
    },
    {
      key: 'ticks',
      header: 'Ticks',
      render: (a) => {
        const status = getAssignmentStatus(a, today);
        const assignedTick = status !== 'Ended';
        const consentTick =
          a.targetType === 'Athlete' && a.athleteId
            ? (() => {
                const ath = athletes.find((x) => x.id === a.athleteId);
                return ath
                  ? getAthleteConsentStatus(ath, nutritionConsents, today).hasActiveConsent
                  : false;
              })()
            : a.coveredAthleteIds.some((id) => {
                const ath = athletes.find((x) => x.id === id);
                return ath
                  ? getAthleteConsentStatus(ath, nutritionConsents, today).hasActiveConsent
                  : false;
              });

        return (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium',
                assignedTick
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200'
                  : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800'
              )}
            >
              {assignedTick ? <Check className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
              <span>Assigned</span>
            </span>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium',
                consentTick
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200'
                  : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800'
              )}
            >
              {consentTick ? <Check className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
              <span>Consent</span>
            </span>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (a) => {
        const st = getAssignmentStatus(a, today);
        return (
          <StatusChip
            label={st}
            tone={st === 'Active' ? 'indigo' : st === 'Ends soon' ? 'slate' : 'neutral'}
            icon={
              st === 'Active' ? (
                <ShieldCheck className="h-3 w-3" />
              ) : st === 'Ends soon' ? (
                <Clock className="h-3 w-3" />
              ) : (
                <XCircle className="h-3 w-3" />
              )
            }
          />
        );
      },
    },
  ];

  const guardianAthlete = athletes.find((a) => a.id === guardianModalAthleteId);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nutrition"
        subtitle="Demo data · Counts and statuses only; diet, starter-form, and message content remain private."
        actions={
          <Button type="button" size="sm" onClick={() => openAssignModal()}>
            <UserCheck className="h-4 w-4" />
            <span>Assign Nutritionist</span>
          </Button>
        }
      />

      {/* Privacy-masked Summary Strip (<5 hidden) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-slate-500">Waiting requests</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {maskAdminCount(waitingRequestsCount)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              Shows Fewer than 5 when under 5
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-slate-500">Active assignments</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {maskAdminCount(activeAssignmentsCount)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              Individual and roster assignments
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-slate-500">Consented athletes covered</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {maskAdminCount(consentedCoveredCount)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              No diet or starter-form details shown
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pending Roster Joiner Prompts */}
      {pendingPrompts.length > 0 && (
        <div className="space-y-2">
          {pendingPrompts.map((p) => {
            const ath = athletes.find((a) => a.id === p.athleteId);
            const roster = rosters.find((r) => r.id === p.rosterId);
            if (!ath || !roster) return null;
            return (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs dark:border-indigo-900 dark:bg-indigo-950/30"
              >
                <div className="flex items-center gap-2 text-indigo-950 dark:text-indigo-100">
                  <UserPlus className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <span className="font-medium">
                    {ath.name} joined {roster.name}. Add to nutrition support?
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const res = respondRosterNutritionPrompt(p.id, 'Not now');
                      if (res.ok) showActionToast('Skipped adding to nutrition support.');
                    }}
                  >
                    Not now
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const res = respondRosterNutritionPrompt(p.id, 'Added');
                      if (res.ok) showActionToast(`${ath.name} added to nutrition support.`);
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Tabs
        value={tab}
        onValueChange={(v) =>
          setTab(v as 'requests' | 'assignments' | 'templates' | 'counts' | 'settings')
        }
      >
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="requests">
            Requests ({sortedRequests.length})
          </TabsTrigger>
          <TabsTrigger value="assignments">
            Assignments ({nutritionAssignments.length})
          </TabsTrigger>
          <TabsTrigger value="templates">
            Templates ({nutritionTemplates.filter((t) => t.status !== 'Retired').length})
          </TabsTrigger>
          <TabsTrigger value="counts">Counts</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="requests" className="mt-4">
          <DataTable
            rows={sortedRequests}
            columns={requestColumns}
            rowKey={(r) => r.id}
            renderPhoneCard={(r) => {
              const ath = athletes.find((a) => a.id === r.athleteId);
              return {
                title: ath?.name ?? r.athleteId,
                subtitle: `${r.requestedByName} · ${r.requestedByRole}`,
                badge: (
                  <StatusChip
                    label={r.status}
                    tone={r.status === 'Waiting' ? 'indigo' : 'neutral'}
                    icon={
                      r.status === 'Assigned' ? (
                        <Check className="h-3 w-3" />
                      ) : r.status === 'Not taken forward' ? (
                        <XCircle className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )
                    }
                  />
                ),
                facts: [
                  { label: 'Category', value: r.reason },
                  {
                    label: 'Waiting',
                    value: `Waiting since ${formatDateCompact(r.createdAt.slice(0, 10))}`,
                  },
                ],
              };
            }}
            emptySlot={
              <Card>
                <CardContent className="py-10 text-center text-xs text-slate-500">
                  No nutrition support requests yet.
                </CardContent>
              </Card>
            }
          />
        </TabsContent>

        <TabsContent value="assignments" className="mt-4">
          <DataTable
            rows={nutritionAssignments}
            columns={assignmentColumns}
            rowKey={(a) => a.id}
            renderPhoneCard={(a) => {
              const ath = a.athleteId
                ? athletes.find((x) => x.id === a.athleteId)
                : undefined;
              const roster = a.rosterId
                ? rosters.find((x) => x.id === a.rosterId)
                : undefined;
              const nut = users.find((u) => u.id === a.nutritionistId);
              const st = getAssignmentStatus(a, today);
              return {
                title:
                  a.targetType === 'Athlete'
                    ? ath?.name ?? a.athleteId ?? 'Athlete'
                    : roster?.name ?? a.rosterId ?? 'Roster',
                subtitle: nut?.name ?? a.nutritionistId,
                badge: (
                  <StatusChip
                    label={st}
                    tone={st === 'Active' ? 'indigo' : 'neutral'}
                    icon={
                      st === 'Active' ? (
                        <ShieldCheck className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )
                    }
                  />
                ),
                facts: [
                  { label: 'Target', value: a.targetType },
                  { label: 'End date', value: a.endDate },
                ],
              };
            }}
            emptySlot={
              <Card>
                <CardContent className="py-10 text-center text-xs text-slate-500">
                  No nutrition assignments yet.
                </CardContent>
              </Card>
            }
          />
        </TabsContent>

        <TabsContent value="templates" className="mt-4">
          <NutritionTemplatesPage embedded />
        </TabsContent>

        <TabsContent value="counts" className="mt-4 space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Centre nutrition counts (privacy-masked)</CardTitle>
              <p className="text-[11px] text-slate-500">
                Counts only — no athlete names or nutrition content. Any group below 5 displays &ldquo;Fewer than 5&rdquo;.
              </p>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: 'Assigned athletes', value: adminCounts.assignedAthletes },
                { label: 'Consented', value: adminCounts.consented },
                { label: 'Starter forms submitted', value: adminCounts.starterFormsSubmitted },
                { label: 'Plans published', value: adminCounts.plansPublished },
                { label: 'Requests waiting', value: adminCounts.requestsWaiting },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                >
                  <div className="text-[11px] text-slate-500">{item.label}</div>
                  <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {maskAdminCount(item.value)}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="mt-4 space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Nutrition settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 text-xs">
              <div className="space-y-2">
                <label className="font-semibold text-slate-900 dark:text-slate-100 block">
                  Coach view
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(['Off', 'Follow-up only', 'Plan and follow-up'] as CoachNutritionViewMode[]).map(
                    (mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          updateNutritionAdminSettings({ coachView: mode });
                          showActionToast(`Coach view set to ${mode}.`);
                        }}
                        className={cn(
                          'rounded-lg border px-3 py-2.5 text-left font-medium cursor-pointer',
                          nutritionAdminSettings.coachView === mode
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : 'border-slate-200 dark:border-slate-700'
                        )}
                      >
                        {mode}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3.5 space-y-2 dark:border-slate-800">
                  <label
                    htmlFor="admin-late-meal-hours"
                    className="font-semibold text-slate-900 dark:text-slate-100 block"
                  >
                    Allow late meal entry for
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="admin-late-meal-hours"
                      type="number"
                      min={0}
                      max={168}
                      value={lateHoursInput}
                      onChange={(e) => setLateHoursInput(e.target.value)}
                      className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <span className="text-slate-500">hours</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const val = Number(lateHoursInput);
                        if (Number.isNaN(val) || val < 0 || val > 168) {
                          showErrorToast('Enter hours between 0 and 168.');
                          return;
                        }
                        updateNutritionAdminSettings({ lateMealEntryHours: Math.round(val) });
                        showActionToast(`Late meal entry set to ${Math.round(val)} hours.`);
                      }}
                    >
                      Save
                    </Button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 p-3.5 space-y-2 dark:border-slate-800">
                  <label
                    htmlFor="admin-default-coverage-limit"
                    className="font-semibold text-slate-900 dark:text-slate-100 block"
                  >
                    Default coverage limit
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="admin-default-coverage-limit"
                      type="number"
                      min={0}
                      max={100}
                      value={coverageLimitInput}
                      onChange={(e) => setCoverageLimitInput(e.target.value)}
                      className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <span className="text-slate-500">%</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const val = Number(coverageLimitInput);
                        if (Number.isNaN(val) || val < 0 || val > 100) {
                          showErrorToast('Enter a percentage between 0 and 100.');
                          return;
                        }
                        updateNutritionAdminSettings({
                          defaultCoverageLimitPct: Math.round(val),
                        });
                        showActionToast(
                          `Default coverage limit set to ${Math.round(val)}%.`
                        );
                      }}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Open Questions (N7 / Rule 2) & Metadata-only Access Log */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="py-3">
            <button
              type="button"
              onClick={() => setQuestionsOpen((v) => !v)}
              className="flex w-full items-center justify-between text-left cursor-pointer"
            >
              <CardTitle className="flex items-center gap-2 text-xs">
                <HelpCircle className="h-4 w-4 text-slate-500" />
                <span>Questions ({NUTRITION_OPEN_QUESTIONS.length})</span>
              </CardTitle>
              {questionsOpen ? (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-500" />
              )}
            </button>
          </CardHeader>
          {questionsOpen && (
            <CardContent className="pt-0 divide-y divide-slate-100 text-xs dark:divide-slate-800">
              {NUTRITION_OPEN_QUESTIONS.map((q) => (
                <div
                  key={q.question}
                  className="py-2.5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="text-slate-700 dark:text-slate-300">{q.question}</span>
                  <span className="shrink-0 font-mono text-[11px] text-slate-500">
                    {q.status}
                  </span>
                </div>
              ))}
            </CardContent>
          )}
        </Card>

        <Card>
          <CardHeader className="py-3">
            <button
              type="button"
              onClick={() => setAccessLogOpen((v) => !v)}
              className="flex w-full items-center justify-between text-left cursor-pointer"
            >
              <CardTitle className="flex items-center gap-2 text-xs">
                <ShieldCheck className="h-4 w-4 text-slate-500" />
                <span>Access log (metadata only · {nutritionAccessLog.length})</span>
              </CardTitle>
              {accessLogOpen ? (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-500" />
              )}
            </button>
          </CardHeader>
          {accessLogOpen && (
            <CardContent className="pt-0 divide-y divide-slate-100 text-xs max-h-64 overflow-y-auto dark:divide-slate-800">
              {nutritionAccessLog.length === 0 ? (
                <div className="py-3 text-slate-500">No opens recorded yet.</div>
              ) : (
                nutritionAccessLog.map((entry) => {
                  const ath = entry.athleteId
                    ? athletes.find((a) => a.id === entry.athleteId)
                    : undefined;
                  return (
                    <div key={entry.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {entry.actorName} ({entry.actorRole})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {entry.action}
                          {ath ? ` · ${ath.name}` : ''}
                        </div>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 shrink-0">
                        {entry.timestamp.replace('T', ' ')}
                      </span>
                    </div>
                  );
                })
              )}
            </CardContent>
          )}
        </Card>
      </div>

      {/* Assign Nutritionist Modal */}
      <Dialog open={assignModalOpen} onOpenChange={setAssignModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Assign Nutritionist</DialogTitle>
            <DialogDescription>
              Assign an athlete or roster to a Nutritionist with a required end date.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium block">Assign by</label>
              <div className="grid grid-cols-2 gap-2">
                {(['Athlete', 'Roster'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    disabled={Boolean(assignFromRequestId && t === 'Roster')}
                    onClick={() => setAssignTargetType(t)}
                    className={cn(
                      'rounded-lg border px-3 py-2 font-medium cursor-pointer disabled:opacity-50',
                      assignTargetType === t
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-200 dark:border-slate-700'
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {assignTargetType === 'Athlete' ? (
              <div className="space-y-1">
                <label className="font-medium block">Athlete *</label>
                <select
                  value={assignAthleteId}
                  disabled={Boolean(assignFromRequestId)}
                  onChange={(e) => setAssignAthleteId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {activeAthletes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="font-medium block">Roster *</label>
                <select
                  value={assignRosterId}
                  onChange={(e) => setAssignRosterId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {rosters.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="font-medium block">Nutritionist *</label>
              <select
                value={assignNutritionistId}
                onChange={(e) => setAssignNutritionistId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {nutritionists.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-medium block">End date *</label>
              <input
                type="date"
                required
                min={today}
                value={assignEndDate}
                onChange={(e) => setAssignEndDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAssignModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="button" size="sm" onClick={handleSaveAssignment}>
                Save assignment
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Not taken forward Modal */}
      <Dialog
        open={Boolean(rejectModalReq)}
        onOpenChange={(o) => {
          if (!o) {
            setRejectModalReq(null);
            setRejectReason('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Not taken forward</DialogTitle>
            <DialogDescription>
              Enter a short reason. Do not enter diet or medical details.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium block">Short reason *</label>
              <input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g., Outside current support window"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRejectModalReq(null)}
              >
                Cancel
              </Button>
              <Button type="button" size="sm" onClick={handleRejectSubmit}>
                Confirm
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Already covered confirm */}
      <ConfirmDialog
        open={Boolean(coveredConfirmReq)}
        onOpenChange={(o) => {
          if (!o) setCoveredConfirmReq(null);
        }}
        title="Mark request as Already covered?"
        description="This closes the waiting request without creating a new assignment."
        confirmLabel="Already covered"
        onConfirm={() => {
          if (!coveredConfirmReq) return;
          const res = decideNutritionRequest(coveredConfirmReq.id, 'Already covered');
          if (res.ok) showActionToast('Request marked Already covered.');
          setCoveredConfirmReq(null);
        }}
      />

      {/* Record Guardian Consent Modal (Under 18) */}
      <Dialog
        open={Boolean(guardianModalAthleteId)}
        onOpenChange={(o) => {
          if (!o) setGuardianModalAthleteId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Record guardian consent{guardianAthlete ? ` · ${guardianAthlete.name}` : ''}
            </DialogTitle>
            <DialogDescription>
              Required for athletes under 18 before nutrition support can begin.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium block">Date *</label>
              <input
                type="date"
                value={guardianDate}
                onChange={(e) => setGuardianDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium block">Who gave it *</label>
              <input
                value={guardianGivenBy}
                onChange={(e) => setGuardianGivenBy(e.target.value)}
                placeholder="e.g., Sunita Nair (Mother)"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium block">Reference *</label>
              <input
                value={guardianReference}
                onChange={(e) => setGuardianReference(e.target.value)}
                placeholder="e.g., Signed form GC-2026-114"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setGuardianModalAthleteId(null)}
              >
                Cancel
              </Button>
              <Button type="button" size="sm" onClick={handleGuardianSave}>
                Record consent
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
