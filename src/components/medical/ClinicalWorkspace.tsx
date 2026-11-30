import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FilePlus2,
  FileText,
  Lock,
  MessageSquareWarning,
  RotateCcw,
  ShieldAlert,
  Stethoscope,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  DEMO_THRESHOLDS,
  calculateTimeOut,
  canCreateOrEditCaseFile,
  canPhysioModifyLimits,
  getActiveInjuries,
  getCaseDisplayStage,
  getCaseEffectiveAvailability,
  getCaseFileStatus,
  getCaseNextAction,
  getCasePrimaryAreaLabel,
  getInactionAlerts,
  getPrimaryInjury,
  hasCaseOwner,
  isCaseMedicNeeded,
  isCaseOpen,
  isCaseReviewOverdue,
  isInCaseCareTeam,
} from '../../lib/caseRules';
import { isSessionPrivate } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { addDays, cn, diffDays, formatDateCompact, parseClock, timeToMinutes } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { AvailabilityStatus, CaseFileStatus, MedicalCase } from '../../types/ams';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { AccessDeniedView, EmptyState } from '../ui/state-wrappers';
import {
  AthleteStatusLine,
  AvailabilityChip,
  CasePriorityBadge,
  CaseStatusBadge,
} from '../ui/status-badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { CaseAssessmentsPanel } from './CaseAssessmentsPanel';
import { CaseFileCreateFlow } from './CaseFileCreateFlow';

const ALLOWED_PRESETS = [
  'Pool',
  'Upper body S&C',
  'Lower body S&C',
  'Linear running',
  'Footwork only',
  'Non-contact drills',
  'Stationary bike',
  'Mobility',
];

const NOT_ALLOWED_PRESETS = [
  'Full contact',
  'Max sprint',
  'Jumping / plyometrics',
  'Overhead strokes',
  'Match play',
  'Heavy squats / deadlifts',
];

type TriageView =
  | 'all'
  | 'urgent'
  | 'unclaimed'
  | 'mine'
  | 'medic-needed'
  | 'review-overdue'
  | 'no-file';

type CaseDetailTab = 'summary' | 'assessments' | 'return-plan' | 'notes-files' | 'timeline';

interface PendingDetailIntent {
  caseId: string;
  tab?: CaseDetailTab;
  launchCreateFlow?: boolean;
  openComposer?: boolean;
  focusDiagnosis?: boolean;
}

let pendingDetailIntent: PendingDetailIntent | null = null;

function CaseFileStatusChip({ status }: { status: CaseFileStatus }) {
  const styles: Record<CaseFileStatus, string> = {
    'Not started':
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    Draft:
      'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    Created:
      'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium',
        styles[status]
      )}
    >
      <FilePlus2 className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>Case file: {status}</span>
    </span>
  );
}

export function ClinicalWorkspace({
  mode,
}: {
  mode: 'dashboard' | 'inbox' | 'cases';
}) {
  const {
    activeRole,
    activeUserId,
    demoClock,
    users,
    athletes,
    rosters,
    sessions,
    cases,
    hooperEntries,
    selectedCaseId,
    openCase,
    openAthleteProfile,
    toggleOnDuty,
    claimCase,
    advanceCaseStageToTreatment,
    manageCareTeamPhysios,
    toggleMedicalHold,
    updateCaseAvailability,
    markCaseReportedInError,
    addClinicalNote,
    addNoteAddendum,
    markNoteEnteredInError,
    addMeasurement,
    toggleTask,
    markFileReviewed,
    releaseToAthlete,
    closeCase,
    reopenCase,
    initiateReturnPlan,
    toggleCriterion,
    advanceOrChangeStage,
    proposeStageChange,
    decideStageProposal,
    recordConcern,
  } = useAmsStore();

  const isMedic = activeRole === 'Medic';
  const isPhysio = activeRole === 'Physiotherapist';
  const { date: today, time: nowTime } = parseClock(demoClock);
  const activeUser = users.find((u) => u.id === activeUserId)!;

  // Triage views & filters
  const [triageView, setTriageView] = useState<TriageView>('all');
  const [sportFilter, setSportFilter] = useState<string>('ALL');
  const [rosterFilter, setRosterFilter] = useState<string>('ALL');
  const [stageFilter, setStageFilter] = useState<string>('ALL');

  // Case Detail tab & Create Flow & Panel signals
  const [activeCaseTab, setActiveCaseTab] = useState<CaseDetailTab>('summary');
  const [createFlowCaseId, setCreateFlowCaseId] = useState<string | null>(null);
  const [openComposerSignal, setOpenComposerSignal] = useState(0);
  const [focusDiagnosisSignal, setFocusDiagnosisSignal] = useState(0);

  // Form states for Availability & Limits
  const [availDraft, setAvailDraft] = useState<AvailabilityStatus>('Restricted');
  const [permDraft, setPermDraft] = useState<string[]>(['Non-contact drills']);
  const [notAllowedDraft, setNotAllowedDraft] = useState<string[]>(['Full contact']);
  const [customAllowed, setCustomAllowed] = useState('');
  const [customNotAllowed, setCustomNotAllowed] = useState('');
  const [compAllowedDraft, setCompAllowedDraft] = useState<boolean>(false);
  const [coachInstrDraft, setCoachInstrDraft] = useState<string>('');
  const [nextReviewDraft, setNextReviewDraft] = useState<string>('');
  const [estStartDraft, setEstStartDraft] = useState<string>('');
  const [estEndDraft, setEstEndDraft] = useState<string>('');
  const [fitMode, setFitMode] = useState<'monitoring' | 'close'>('monitoring');
  const [availReason, setAvailReason] = useState('');

  // Clinical Note form + autosave draft
  const [noteTemplate, setNoteTemplate] = useState<'SOAP' | 'Progress' | 'Functional'>('SOAP');
  const [subj, setSubj] = useState('');
  const [obj, setObj] = useState('');
  const [assess, setAssess] = useState('');
  const [plan, setPlan] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [autosaveStatus, setAutosaveStatus] = useState('');

  const [addendumTargetId, setAddendumTargetId] = useState<string | null>(null);
  const [addendumText, setAddendumText] = useState('');

  // Measurements / Release / Close / Reported in error modals
  const [measLabel, setMeasLabel] = useState('');
  const [measVal, setMeasVal] = useState('');
  const [releaseText, setReleaseText] = useState('');
  const [closeOutcome, setCloseOutcome] = useState('Returned to full training without restriction');
  const [startReturnPeriod, setStartReturnPeriod] = useState(true);

  const [reportedInErrorOpen, setReportedInErrorOpen] = useState(false);
  const [errorReason, setErrorReason] = useState('');
  const [resetErrorAttendance, setResetErrorAttendance] = useState(true);

  // Care team modal
  const [careTeamOpen, setCareTeamOpen] = useState(false);
  const [careTeamDraft, setCareTeamDraft] = useState<string[]>([]);

  // Return Plan modal states
  const [stageActionModal, setStageActionModal] = useState<{
    action: 'Advanced' | 'Held' | 'Stepped Back';
    targetStage: number;
  } | null>(null);
  const [stageReason, setStageReason] = useState('');

  const [proposeOpen, setProposeOpen] = useState(false);
  const [proposeStage, setProposeStage] = useState<number>(4);
  const [proposeRationale, setProposeRationale] = useState('');

  const [concernOpen, setConcernOpen] = useState(false);
  const [concernTarget, setConcernTarget] = useState('Stage progression / Medical hold');
  const [concernNote, setConcernNote] = useState('');

  const [proposalDecision, setProposalDecision] = useState<{
    proposalId: string;
    approve: boolean;
  } | null>(null);
  const [proposalDecisionReason, setProposalDecisionReason] = useState('');

  // Medic sees all cases; Physio sees Unclaimed pool OR cases where in care team
  const visibleCases = isMedic
    ? cases
    : isPhysio
    ? cases.filter(
        (c) =>
          (c.status === 'Awaiting review' && !hasCaseOwner(c) && !c.reportedInError) ||
          isInCaseCareTeam(c, activeUserId, 'Physiotherapist')
      )
    : [];

  // Sort: open before closed/in-error, Urgent first, oldest overdue, then newest reported
  const sortedCases = useMemo(() => {
    return [...visibleCases].sort((a, b) => {
      const aOpen = isCaseOpen(a);
      const bOpen = isCaseOpen(b);
      if (aOpen && !bOpen) return -1;
      if (!aOpen && bOpen) return 1;

      if (a.priority === 'Urgent' && b.priority !== 'Urgent') return -1;
      if (b.priority === 'Urgent' && a.priority !== 'Urgent') return 1;

      const aOverdue = isCaseReviewOverdue(a, today);
      const bOverdue = isCaseReviewOverdue(b, today);
      if (aOverdue && !bOverdue) return -1;
      if (!aOverdue && bOverdue) return 1;
      if (aOverdue && bOverdue) {
        const aRev = a.nextReviewDate ?? a.followUpDate ?? '9999-12-31';
        const bRev = b.nextReviewDate ?? b.followUpDate ?? '9999-12-31';
        const cmp = aRev.localeCompare(bRev);
        if (cmp !== 0) return cmp;
      }

      return b.reportedAt.localeCompare(a.reportedAt);
    });
  }, [visibleCases, today]);

  const selectedCase =
    sortedCases.find((c) => c.id === selectedCaseId) ?? sortedCases[0] ?? null;
  const selectedAthlete = selectedCase
    ? athletes.find((a) => a.id === selectedCase.athleteId)
    : null;

  const canViewSelectedCaseClinical = selectedCase
    ? isInCaseCareTeam(selectedCase, activeUserId, activeRole)
    : false;

  useEffect(() => {
    if (selectedCase) {
      const eff = getCaseEffectiveAvailability(selectedCase);
      setAvailDraft(eff);
      setPermDraft(selectedCase.limits?.permittedActivities ?? []);
      setNotAllowedDraft(selectedCase.limits?.notAllowedActivities ?? ['Full contact']);
      setCompAllowedDraft(selectedCase.limits?.competitionAllowed ?? false);
      setCoachInstrDraft(selectedCase.limits?.coachInstruction ?? '');
      setNextReviewDraft(selectedCase.nextReviewDate ?? selectedCase.followUpDate ?? '');
      setEstStartDraft(selectedCase.estimateStart ?? '');
      setEstEndDraft(selectedCase.estimateEnd ?? '');
      setFitMode(selectedCase.status === 'Monitoring' ? 'monitoring' : 'close');
      setReleaseText(selectedCase.athleteReleaseSummary ?? '');
    }
  }, [
    selectedCase?.id,
    selectedCase?.caseAvailability,
    selectedCase?.status,
    selectedCase?.limits,
    selectedCase?.nextReviewDate,
  ]);

  useEffect(() => {
    setCreateFlowCaseId((prev) => (prev && selectedCase && prev !== selectedCase.id ? null : prev));
  }, [selectedCase?.id]);

  useEffect(() => {
    if (mode !== 'cases' || !selectedCase) return;
    if (pendingDetailIntent && pendingDetailIntent.caseId === selectedCase.id) {
      const intent = pendingDetailIntent;
      pendingDetailIntent = null;
      if (intent.tab) setActiveCaseTab(intent.tab);
      if (intent.launchCreateFlow) setCreateFlowCaseId(selectedCase.id);
      if (intent.openComposer) setOpenComposerSignal((n) => n + 1);
      if (intent.focusDiagnosis) setFocusDiagnosisSignal((n) => n + 1);
    }
  }, [mode, selectedCase?.id]);

  useEffect(() => {
    if (!subj && !bodyText) return;
    setAutosaveStatus('Draft autosaved');
  }, [subj, obj, assess, plan, bodyText]);

  // Enforce strict privacy: non-clinical roles see AccessDeniedView
  if (!isMedic && !isPhysio) {
    return <AccessDeniedView resourceName="Clinical Inbox & Case Records" />;
  }

  const physios = users.filter((u) => u.roles.includes('Physiotherapist'));

  const addCustomTag = (
    val: string,
    setter: (v: string) => void,
    list: string[],
    setList: (next: string[]) => void
  ) => {
    const clean = val.trim();
    if (!clean) return;
    if (!list.includes(clean)) setList([...list, clean]);
    setter('');
  };

  const navigateWithIntent = (c: MedicalCase, intent: Omit<PendingDetailIntent, 'caseId'>) => {
    pendingDetailIntent = { caseId: c.id, ...intent };
    openCase(c.id);
  };

  const handleRowNextAction = (c: MedicalCase, athleteName: string) => {
    const next = getCaseNextAction(c, activeUserId, activeRole, today);
    if (next.kind === 'claim') {
      claimCase(c.id);
      showActionToast(`Claimed case for ${athleteName}`);
      openCase(c.id);
      return;
    }
    if (next.kind === 'create' || next.kind === 'resume') {
      navigateWithIntent(c, { tab: 'assessments', launchCreateFlow: true });
      return;
    }
    if (next.kind === 'confirm-diagnosis') {
      navigateWithIntent(c, { tab: 'assessments', focusDiagnosis: true });
      return;
    }
    if (next.kind === 'assess') {
      navigateWithIntent(c, { tab: 'assessments', openComposer: true });
      return;
    }
    if (next.kind === 'overdue') {
      navigateWithIntent(c, { tab: 'summary' });
      return;
    }
    openCase(c.id);
  };

  // Dashboard / Inbox Triage View
  if (mode === 'dashboard' || mode === 'inbox') {
    const urgentQueue = sortedCases.filter((c) => c.priority === 'Urgent' && isCaseOpen(c));
    const unclaimedPool = sortedCases.filter(
      (c) => c.status === 'Awaiting review' && !hasCaseOwner(c) && !c.reportedInError
    );
    const mineList = sortedCases.filter(
      (c) =>
        isCaseOpen(c) &&
        (c.assignedMedicId === activeUserId ||
          c.assignedPhysioId === activeUserId ||
          (isPhysio && c.careTeamPhysioIds?.includes(activeUserId)))
    );
    const medicNeededList = sortedCases.filter((c) => isCaseMedicNeeded(c, demoClock));
    const reviewOverdueList = sortedCases.filter((c) => isCaseReviewOverdue(c, today));
    const noFileList = sortedCases.filter(
      (c) => isCaseOpen(c) && getCaseFileStatus(c) !== 'Created'
    );
    const inactionAlertList = sortedCases.filter(
      (c) => getInactionAlerts(c, demoClock).ownerInactionAlert
    );

    const availableSports = Array.from(new Set(rosters.map((r) => r.sport))).sort();
    const filteredRosters =
      sportFilter === 'ALL' ? rosters : rosters.filter((r) => r.sport === sportFilter);

    const viewFilteredCases = sortedCases.filter((c) => {
      if (triageView === 'urgent' && !(c.priority === 'Urgent' && isCaseOpen(c))) return false;
      if (
        triageView === 'unclaimed' &&
        !(c.status === 'Awaiting review' && !hasCaseOwner(c) && !c.reportedInError)
      ) {
        return false;
      }
      if (
        triageView === 'mine' &&
        !(
          isCaseOpen(c) &&
          (c.assignedMedicId === activeUserId ||
            c.assignedPhysioId === activeUserId ||
            (isPhysio && c.careTeamPhysioIds?.includes(activeUserId)))
        )
      ) {
        return false;
      }
      if (triageView === 'medic-needed' && !isCaseMedicNeeded(c, demoClock)) return false;
      if (triageView === 'review-overdue' && !isCaseReviewOverdue(c, today)) return false;
      if (triageView === 'no-file' && !(isCaseOpen(c) && getCaseFileStatus(c) !== 'Created')) {
        return false;
      }

      const ath = athletes.find((a) => a.id === c.athleteId);
      const roster = rosters.find((r) => r.id === ath?.rosterId);
      if (sportFilter !== 'ALL' && roster?.sport !== sportFilter && ath?.sport !== sportFilter) {
        return false;
      }
      if (rosterFilter !== 'ALL' && ath?.rosterId !== rosterFilter) return false;
      if (stageFilter !== 'ALL' && getCaseDisplayStage(c) !== stageFilter) return false;

      return true;
    });

    const viewTabs: Array<{ id: TriageView; label: string; count: number }> = [
      { id: 'all', label: 'All', count: sortedCases.length },
      { id: 'urgent', label: 'Urgent', count: urgentQueue.length },
      { id: 'unclaimed', label: 'Unclaimed', count: unclaimedPool.length },
      { id: 'mine', label: 'Mine', count: mineList.length },
      { id: 'medic-needed', label: 'Medic needed', count: medicNeededList.length },
      { id: 'review-overdue', label: 'Review overdue', count: reviewOverdueList.length },
      { id: 'no-file', label: 'Case file not created', count: noFileList.length },
    ];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">
              {isMedic ? 'Medic Clinical Inbox' : 'Physiotherapy Rehab Overview'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isMedic
                ? 'Urgent first, then oldest overdue, then newest. Claim reports, build case files, and review stage proposals.'
                : 'Unclaimed reports you can claim and your assigned care-team rehab caseload.'}
            </p>
          </div>
          {isMedic && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">On-Duty Status:</span>
              <Button
                size="sm"
                variant={activeUser.onDuty ? 'default' : 'outline'}
                onClick={() => {
                  toggleOnDuty(activeUserId);
                  showActionToast(
                    activeUser.onDuty ? 'Switched to Off Duty' : 'Switched to On Duty',
                    false
                  );
                }}
              >
                <Stethoscope className="h-3.5 w-3.5" />
                {activeUser.onDuty ? 'On Duty' : 'Off Duty'}
              </Button>
            </div>
          )}
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Card
            className="cursor-pointer hover:border-rose-300 dark:hover:border-rose-800"
            onClick={() => setTriageView('urgent')}
          >
            <CardContent className="py-3.5">
              <div className="text-xs text-slate-500">Urgent Open</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-rose-700 dark:text-rose-400">
                {urgentQueue.length}
              </div>
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer hover:border-amber-300 dark:hover:border-amber-800"
            onClick={() => setTriageView('unclaimed')}
          >
            <CardContent className="py-3.5">
              <div className="text-xs text-slate-500">Unclaimed</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-amber-700 dark:text-amber-400">
                {unclaimedPool.length}
              </div>
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer hover:border-rose-300 dark:hover:border-rose-800"
            onClick={() => setTriageView('medic-needed')}
          >
            <CardContent className="py-3.5">
              <div className="text-xs text-slate-500">Medic needed</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-rose-700 dark:text-rose-400">
                {medicNeededList.length}
              </div>
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer hover:border-amber-300 dark:hover:border-amber-800"
            onClick={() => setTriageView('review-overdue')}
          >
            <CardContent className="py-3.5">
              <div className="text-xs text-slate-500">Review overdue</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-amber-700 dark:text-amber-400">
                {reviewOverdueList.length}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-3.5">
              <div className="flex items-center justify-between gap-1 text-xs text-slate-500">
                <span>Inaction &gt;24h</span>
                <span className="rounded border border-slate-200 px-1 py-0.5 text-[9px] dark:border-slate-700">
                  {DEMO_THRESHOLDS.label}
                </span>
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold text-indigo-600 dark:text-indigo-400">
                {inactionAlertList.length}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Triage Views & Filters */}
        <Card>
          <CardHeader className="space-y-3 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Clinical Triage Queue</CardTitle>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label="Filter by sport"
                  value={sportFilter}
                  onChange={(e) => {
                    setSportFilter(e.target.value);
                    setRosterFilter('ALL');
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="ALL">All sports</option>
                  {availableSports.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by roster"
                  value={rosterFilter}
                  onChange={(e) => setRosterFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="ALL">All rosters</option>
                  {filteredRosters.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by stage"
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="ALL">All stages</option>
                  {[
                    'Unclaimed',
                    'Awaiting review',
                    'Under assessment',
                    'Under treatment',
                    'Monitoring',
                    'Closed',
                  ].map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {viewTabs.map((vt) => (
                <button
                  key={vt.id}
                  type="button"
                  onClick={() => setTriageView(vt.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    triageView === vt.id
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  )}
                >
                  <span>{vt.label}</span>
                  <span className="font-mono text-[11px] opacity-80">({vt.count})</span>
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="divide-y divide-slate-100 px-0 dark:divide-slate-800">
            {viewFilteredCases.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                No cases match this triage view and filter combination.
              </div>
            ) : (
              viewFilteredCases.map((c) => {
                const ath = athletes.find((a) => a.id === c.athleteId);
                const roster = rosters.find((r) => r.id === ath?.rosterId);
                const owned = hasCaseOwner(c);
                const inCareTeam = isInCaseCareTeam(c, activeUserId, activeRole);
                const canShowClinical = owned && inCareTeam;
                const medicNeeded = isCaseMedicNeeded(c, demoClock);
                const reviewOverdue = isCaseReviewOverdue(c, today);
                const inaction = getInactionAlerts(c, demoClock);
                const fileStatus = getCaseFileStatus(c);
                const nextAction = getCaseNextAction(c, activeUserId, activeRole, today);
                const hasProposal = c.returnPlan?.proposals.some((p) => p.status === 'Pending');
                const hasConcern = (c.returnPlan?.concerns.length ?? 0) > 0;
                const medicOwner = users.find((u) => u.id === c.assignedMedicId);
                const physioOwner = users.find((u) => u.id === c.assignedPhysioId);
                const nextReview = c.nextReviewDate || c.followUpDate;

                return (
                  <div
                    key={c.id}
                    className={cn(
                      'flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between text-xs',
                      c.reportedInError && 'opacity-60'
                    )}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CasePriorityBadge priority={c.priority} />
                        <CaseStatusBadge status={c.status} hasOwner={owned} />
                        {canShowClinical && <CaseFileStatusChip status={fileStatus} />}
                        {medicNeeded && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                            <Stethoscope className="h-3 w-3" />
                            Medic needed
                          </span>
                        )}
                        {reviewOverdue && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                            <AlertCircle className="h-3 w-3" />
                            Review overdue
                          </span>
                        )}
                        {inaction.ownerInactionAlert && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                            <Clock className="h-3 w-3" />
                            Inaction &gt;24h
                          </span>
                        )}
                        {c.reportedInError && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            <XCircle className="h-3 w-3" />
                            Reported in error
                          </span>
                        )}
                        {c.isRecurrence && (
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            · Recurrence (&lt;90d)
                          </span>
                        )}
                        {hasProposal && (
                          <span className="font-medium text-indigo-600 dark:text-indigo-400">
                            · Stage proposal pending
                          </span>
                        )}
                        {hasConcern && (
                          <span className="font-medium text-amber-700 dark:text-amber-400">
                            · Concern recorded
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openCase(c.id)}
                          className="text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400 text-left cursor-pointer"
                        >
                          {ath?.name} —{' '}
                          {canShowClinical
                            ? getCasePrimaryAreaLabel(c)
                            : 'Unclaimed report'}
                        </button>
                        {ath && <AthleteStatusLine athlete={ath} cases={cases} today={today} compact />}
                      </div>

                      <div className="text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{roster?.name ?? ath?.sport}</span>
                        <span>·</span>
                        <span>
                          Owner:{' '}
                          <strong className="text-slate-700 dark:text-slate-300">
                            {owned
                              ? [medicOwner?.name, physioOwner?.name].filter(Boolean).join(' & ')
                              : 'Unclaimed'}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Next review:{' '}
                          <span className="font-mono">
                            {nextReview ? formatDateCompact(nextReview) : 'Not set'}
                          </span>
                        </span>
                        <span>·</span>
                        <span>Reported {c.reportedAt.replace('T', ' ')}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant={nextAction.kind === 'view-only' ? 'outline' : 'default'}
                        className="h-7 text-[11px]"
                        onClick={() => handleRowNextAction(c, ath?.name ?? 'athlete')}
                      >
                        {nextAction.label}
                      </Button>
                      {nextAction.kind !== 'view-only' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => openCase(c.id)}
                        >
                          Open
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Case List + Case Detail View
  if (!selectedCase || !selectedAthlete) {
    return (
      <EmptyState
        title="No clinical cases in your view"
        description="Unclaimed reports or assigned care-team cases will appear here."
      />
    );
  }

  const owned = hasCaseOwner(selectedCase);
  const canAccessClinical = owned && canViewSelectedCaseClinical;
  const medicNeeded = isCaseMedicNeeded(selectedCase, demoClock);
  const reviewOverdue = isCaseReviewOverdue(selectedCase, today);
  const inaction = getInactionAlerts(selectedCase, demoClock);
  const fileStatus = getCaseFileStatus(selectedCase);
  const canCreateEditFile = canCreateOrEditCaseFile(selectedCase, activeUserId, activeRole);
  const nextAction = getCaseNextAction(selectedCase, activeUserId, activeRole, today);
  const medicOwner = users.find((u) => u.id === selectedCase.assignedMedicId);
  const physioOwner = users.find((u) => u.id === selectedCase.assignedPhysioId);
  const careTeamPhysioNames = (selectedCase.careTeamPhysioIds ?? [])
    .map((id) => users.find((u) => u.id === id)?.name)
    .filter(Boolean);

  const currentStage = selectedCase.returnPlan?.stages.find(
    (s) => s.stageNumber === selectedCase.returnPlan?.currentStageNumber
  );

  const canModifyAvailability = canAccessClinical && !selectedCase.reportedInError;
  const isShowingCreateFlow =
    createFlowCaseId === selectedCase.id && canCreateEditFile;

  const primaryInjury = getPrimaryInjury(selectedCase);
  const activeInjuries = getActiveInjuries(selectedCase);
  const caseFile = selectedCase.caseFile;
  const timeoutSummary = calculateTimeOut(selectedCase, today);

  // Latest pain & Hooper daily check-in for Summary
  const latestAssessmentWithPain = (caseFile?.assessments ?? [])
    .filter(
      (a) =>
        !a.enteredInError &&
        a.pain?.now !== undefined &&
        a.pain.now !== 'Not assessed'
    )
    .sort((a, b) => b.assessedAt.localeCompare(a.assessedAt))[0];
  const primaryPain =
    caseFile?.problemType === 'Illness'
      ? caseFile.illness?.painNow
      : primaryInjury?.painNow;
  const latestPainDisplay =
    latestAssessmentWithPain?.pain?.now !== undefined
      ? `${latestAssessmentWithPain.pain.now}/10 (${latestAssessmentWithPain.assessedAt.slice(0, 10)})`
      : primaryPain !== undefined && primaryPain !== 'Not assessed'
      ? `${primaryPain}/10 (Initial)`
      : 'Not assessed';

  const latestHooperCheckIn = [...hooperEntries]
    .filter((h) => h.athleteId === selectedAthlete.id && (h.caseCheckIn || h.painOrIllnessFlag))
    .sort((a, b) => b.date.localeCompare(a.date))[0];

  const handleApplyAvailability = () => {
    if (!canModifyAvailability) {
      showErrorToast('Claim or join the care team before updating availability.');
      return;
    }
    if (isPhysio && availDraft === 'Fit') {
      showErrorToast('Only a Medic can set Fit on an injury or illness case.');
      return;
    }
    if (isPhysio) {
      const check = canPhysioModifyLimits(
        selectedCase,
        availDraft,
        availDraft === 'Restricted'
          ? {
              permittedActivities: permDraft,
              notAllowedActivities: notAllowedDraft,
              competitionAllowed: compAllowedDraft,
              coachInstruction: coachInstrDraft.trim(),
            }
          : undefined
      );
      if (!check.allowed) {
        showErrorToast(check.reason ?? 'Blocked by Medical Hold');
        return;
      }
    }

    const res = updateCaseAvailability(selectedCase.id, availDraft, {
      permittedActivities: availDraft === 'Restricted' ? permDraft : undefined,
      notAllowedActivities: availDraft === 'Restricted' ? notAllowedDraft : undefined,
      competitionAllowed: availDraft === 'Restricted' ? compAllowedDraft : undefined,
      coachInstruction: availDraft === 'Restricted' ? coachInstrDraft.trim() : undefined,
      nextReviewDate: nextReviewDraft || undefined,
      estimateStart: estStartDraft || undefined,
      estimateEnd: estEndDraft || undefined,
      setMonitoringWhenFit: availDraft === 'Fit' ? fitMode === 'monitoring' : undefined,
      reason: availReason.trim() || 'Clinical evaluation update',
    });

    if (!res.ok) {
      showErrorToast(res.error ?? 'Unable to update availability');
      return;
    }
    setAvailReason('');
    showActionToast(`Availability updated to ${availDraft}`);
  };

  const handleStickyPrimaryCta = () => {
    if (nextAction.kind === 'claim') {
      claimCase(selectedCase.id);
      showActionToast(`Claimed case for ${selectedAthlete.name}`);
      return;
    }
    if (nextAction.kind === 'create' || nextAction.kind === 'resume') {
      setCreateFlowCaseId(selectedCase.id);
      return;
    }
    if (nextAction.kind === 'confirm-diagnosis') {
      setActiveCaseTab('assessments');
      setFocusDiagnosisSignal((n) => n + 1);
      return;
    }
    if (nextAction.kind === 'assess') {
      setActiveCaseTab('assessments');
      setOpenComposerSignal((n) => n + 1);
      return;
    }
    if (nextAction.kind === 'overdue') {
      setActiveCaseTab('summary');
    }
  };

  // Unified chronological timeline items
  const timelineEvents = [
    ...selectedCase.audit.map((a) => ({
      id: `aud-${a.id}`,
      timestamp: a.timestamp,
      title: `${a.actorName} (${a.actorRole}) · ${a.field}`,
      detail: `${a.oldValue} → ${a.newValue}${a.reason ? ` · "${a.reason}"` : ''}`,
      kind: 'Audit',
    })),
    ...(selectedCase.reports ?? []).map((r) => ({
      id: `rep-${r.id}`,
      timestamp: r.reportedAt,
      title: `Report logged · ${r.reportedByName} (${r.reportedByRole})`,
      detail: `${r.reasonCategory} — ${r.observation}`,
      kind: 'Report',
    })),
    ...(caseFile?.assessments ?? []).map((as) => ({
      id: `ass-${as.id}`,
      timestamp: as.signedAt ?? as.assessedAt,
      title: `${as.isDraft ? 'Draft assessment' : 'Signed assessment'} · ${as.authorName} (${as.authorRole})`,
      detail: `${as.enteredInError ? 'Entered in error · ' : ''}${
        as.planText || as.athleteAccount?.symptoms || 'Clinical assessment recorded'
      }`,
      kind: 'Assessment',
    })),
    ...(selectedCase.returnPlan?.stageHistory ?? []).map((sh) => ({
      id: `rp-${sh.id}`,
      timestamp: sh.date,
      title: `Return Plan ${sh.action} · ${sh.actorName}`,
      detail: `${sh.fromStage ? `Stg ${sh.fromStage} → ` : ''}Stg ${sh.toStage} — ${sh.reason}`,
      kind: 'Return Plan',
    })),
  ].sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr] items-start">
      {/* Left Case Selector */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-1">
          {isMedic ? `All Cases (${sortedCases.length})` : `My & Pool Cases (${sortedCases.length})`}
        </div>
        {sortedCases.map((c) => {
          const ath = athletes.find((a) => a.id === c.athleteId);
          const isSel = c.id === selectedCase.id;
          const cOwned = hasCaseOwner(c);
          const inTeam = isInCaseCareTeam(c, activeUserId, activeRole);
          const showLabel = cOwned && inTeam;
          return (
            <button
              key={c.id}
              onClick={() => openCase(c.id)}
              className={cn(
                'w-full rounded-xl border p-3 text-left text-xs transition-colors cursor-pointer',
                isSel
                  ? 'border-indigo-500 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/30'
                  : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60',
                c.reportedInError && 'opacity-60'
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <CasePriorityBadge priority={c.priority} />
                <span className="text-[11px] text-slate-500">{getCaseDisplayStage(c)}</span>
              </div>
              <div className="mt-1.5 font-semibold text-slate-900 dark:text-slate-100">
                {ath?.name}
                {!cOwned && isCaseOpen(c) && (
                  <span className="ml-1.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                    · Unclaimed
                  </span>
                )}
              </div>
              <div className="truncate text-[11px] text-slate-500">
                {showLabel ? getCasePrimaryAreaLabel(c) : 'Unclaimed report'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Right Case Detail Workspace */}
      <div className="space-y-4 min-w-0">
        {/* Sticky Case Header */}
        <Card className="sticky top-14 z-20 border-slate-200 bg-white/95 backdrop-blur shadow-sm dark:border-slate-800 dark:bg-slate-900/95">
          <CardHeader className="py-3.5 space-y-2.5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <CasePriorityBadge priority={selectedCase.priority} />
                  <CaseStatusBadge status={selectedCase.status} hasOwner={owned} />
                  {canAccessClinical && <CaseFileStatusChip status={fileStatus} />}
                  {medicNeeded && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                      <Stethoscope className="h-3 w-3" />
                      Medic needed
                    </span>
                  )}
                  {reviewOverdue && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                      <AlertCircle className="h-3 w-3" />
                      Review overdue
                    </span>
                  )}
                  {inaction.ownerInactionAlert && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                      <Clock className="h-3 w-3" />
                      Inaction &gt;24h
                    </span>
                  )}
                  {canAccessClinical && selectedCase.isRecurrence && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                      <AlertTriangle className="h-3 w-3" />
                      Recurrence (&le;90d)
                    </span>
                  )}
                  {selectedCase.medicalHold && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                      <Lock className="h-3 w-3" />
                      Medical Hold
                    </span>
                  )}
                  {selectedCase.reportedInError && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <XCircle className="h-3 w-3" />
                      Reported in error
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <CardTitle className="text-base sm:text-lg">
                    <button
                      type="button"
                      onClick={() => openAthleteProfile(selectedAthlete.id)}
                      className="hover:text-indigo-600 cursor-pointer"
                    >
                      {selectedAthlete.name}
                    </button>{' '}
                    — {canAccessClinical ? getCasePrimaryAreaLabel(selectedCase) : 'Unclaimed report'}
                  </CardTitle>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {getCaseEffectiveAvailability(selectedCase)} · {getCaseDisplayStage(selectedCase)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                  <span>
                    Age {selectedAthlete.age}
                    {selectedAthlete.isMinor ? ' (Minor)' : ''}
                  </span>
                  <span>·</span>
                  <span>
                    Medic: <strong>{medicOwner?.name ?? 'Unassigned'}</strong>
                  </span>
                  <span>·</span>
                  <span>
                    Physio: <strong>{physioOwner?.name ?? 'Unassigned'}</strong>
                  </span>
                  {careTeamPhysioNames.length > 0 && (
                    <>
                      <span>·</span>
                      <span>Care team: {careTeamPhysioNames.join(', ')}</span>
                    </>
                  )}
                  <span>·</span>
                  <span>
                    Next review:{' '}
                    <strong>
                      {selectedCase.nextReviewDate || selectedCase.followUpDate
                        ? formatDateCompact(selectedCase.nextReviewDate || selectedCase.followUpDate!)
                        : 'Not set'}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {nextAction.kind !== 'view-only' && !isShowingCreateFlow && (
                  <Button size="sm" onClick={handleStickyPrimaryCta}>
                    {nextAction.label}
                  </Button>
                )}
                {selectedCase.status === 'Under assessment' &&
                  isCaseOpen(selectedCase) &&
                  (isMedic || selectedCase.assignedPhysioId === activeUserId) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        advanceCaseStageToTreatment(selectedCase.id);
                        showActionToast('Stage moved to Under treatment');
                      }}
                    >
                      Move to Under treatment
                    </Button>
                  )}
                {(isMedic || selectedCase.assignedPhysioId === activeUserId) &&
                  isCaseOpen(selectedCase) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const existing = Array.from(
                          new Set([
                            ...(selectedCase.careTeamPhysioIds ?? []),
                            ...(selectedCase.assignedPhysioId ? [selectedCase.assignedPhysioId] : []),
                          ])
                        );
                        setCareTeamDraft(existing);
                        setCareTeamOpen(true);
                      }}
                    >
                      <Users className="h-3.5 w-3.5" />
                      Care Team
                    </Button>
                  )}
                {isMedic && owned && !selectedCase.reportedInError && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-rose-700 border-rose-200 hover:bg-rose-50 dark:text-rose-300 dark:border-rose-900 dark:hover:bg-rose-950/40"
                    onClick={() => {
                      setErrorReason('');
                      setResetErrorAttendance(true);
                      setReportedInErrorOpen(true);
                    }}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reported in error
                  </Button>
                )}
                {isMedic && selectedCase.status === 'Closed' && !selectedCase.reportedInError && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      reopenCase(selectedCase.id, 'Reopened by Medic for follow-up');
                      showActionToast('Case reopened');
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reopen Case
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* Unclaimed Pool Notice — NO clinical details, body area, diagnosis, or Create case file */}
        {!canAccessClinical ? (
          <Card>
            <CardContent className="py-6 text-xs">
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                This report is currently in the unclaimed pool. Click <strong>Claim</strong> above to claim ownership and access clinical details, create the case file, and manage limits.
              </div>
            </CardContent>
          </Card>
        ) : isShowingCreateFlow ? (
          <CaseFileCreateFlow
            medicalCase={selectedCase}
            onDone={() => {
              setCreateFlowCaseId(null);
              setActiveCaseTab('assessments');
            }}
            onCancel={() => setCreateFlowCaseId(null)}
          />
        ) : (
          <Tabs
            value={activeCaseTab}
            onValueChange={(v) => setActiveCaseTab(v as CaseDetailTab)}
          >
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="summary">Summary</TabsTrigger>
              <TabsTrigger value="assessments">
                Injury and assessments
                {caseFile?.assessments?.length ? ` (${caseFile.assessments.length})` : ''}
              </TabsTrigger>
              <TabsTrigger value="return-plan">Return plan</TabsTrigger>
              <TabsTrigger value="notes-files">
                Notes and files ({selectedCase.notes.length + selectedCase.files.length})
              </TabsTrigger>
              <TabsTrigger value="timeline">Timeline ({timelineEvents.length})</TabsTrigger>
            </TabsList>

            {/* 1. Summary Tab */}
            <TabsContent value="summary" className="space-y-4 text-xs">
              {selectedCase.reportedInError && (
                <div className="rounded-xl border border-slate-300 bg-slate-100 p-3 text-slate-800 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
                  <div className="font-semibold">
                    Closed — Reported in error ({selectedCase.reportedInErrorAt?.replace('T', ' ')})
                  </div>
                  <div className="mt-0.5">
                    By {selectedCase.reportedInErrorBy}: {selectedCase.reportedInErrorReason}
                  </div>
                </div>
              )}

              {fileStatus !== 'Created' && canCreateEditFile && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-indigo-950 dark:border-indigo-900 dark:bg-indigo-950/30 dark:text-indigo-200">
                  <div>
                    <div className="font-semibold">
                      Case file: {fileStatus}
                    </div>
                    <div className="text-[11px] opacity-85">
                      {fileStatus === 'Draft'
                        ? 'Finish your saved draft to record injury/illness details, diagnosis, and assessments. You can still update availability and limits below anytime.'
                        : 'Add clinical injury/illness details to this case record. Updating availability and limits works immediately even before the case file is created.'}
                    </div>
                  </div>
                  <Button size="sm" onClick={() => setCreateFlowCaseId(selectedCase.id)}>
                    <FilePlus2 className="h-3.5 w-3.5" />
                    {fileStatus === 'Draft' ? 'Resume draft' : 'Create case file'}
                  </Button>
                </div>
              )}

              {(selectedCase.warningSigns?.length > 0 || selectedCase.redFlags.length > 0) && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                  <div className="font-semibold flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4" />
                    Urgent Warning Signs
                    {selectedCase.isHeadKnock && (
                      <span className="ml-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Head knock
                      </span>
                    )}
                  </div>
                  <div className="mt-1 capitalize">
                    {Array.from(
                      new Set([...(selectedCase.warningSigns ?? []), ...selectedCase.redFlags])
                    ).join(' · ')}
                  </div>
                </div>
              )}

              {(selectedCase.athleteRequestedReturn || selectedCase.reviewRequestedByCoach) && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-indigo-900 dark:border-indigo-900 dark:bg-indigo-950/30 dark:text-indigo-200 space-y-1">
                  {selectedCase.athleteRequestedReturn && (
                    <div>
                      <strong>Athlete Return Request:</strong> {selectedAthlete.name} pressed &ldquo;Ask to return&rdquo; ({selectedCase.athleteRequestedReturnAt?.replace('T', ' ')}).
                    </div>
                  )}
                  {selectedCase.reviewRequestedByCoach && (
                    <div>
                      <strong>Coach Review Request:</strong> {selectedCase.reviewRequestReason}
                    </div>
                  )}
                </div>
              )}

              {/* Clinical Snapshot: Primary Problem, Impressions/Diagnosis, Severity, Time Out, Latest Pain / Check-in */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs">Clinical Snapshot &amp; Diagnosis</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Primary problem</span>
                      <span className="font-semibold text-right">
                        {getCasePrimaryAreaLabel(selectedCase)}
                        {activeInjuries.length > 1 ? ` (+${activeInjuries.length - 1} more)` : ''}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Working impression</span>
                      <span className="text-right font-medium">
                        {caseFile?.problemType === 'Illness'
                          ? caseFile.illness?.workingImpression?.text ?? 'None recorded'
                          : primaryInjury?.workingImpression?.text ?? 'None recorded'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Confirmed diagnosis</span>
                      <span className="text-right font-semibold text-emerald-700 dark:text-emerald-400">
                        {caseFile?.problemType === 'Illness'
                          ? caseFile.illness?.confirmedDiagnosis
                            ? `${caseFile.illness.confirmedDiagnosis.diagnosis}${
                                caseFile.illness.confirmedDiagnosis.code
                                  ? ` (${caseFile.illness.confirmedDiagnosis.code})`
                                  : ''
                              }`
                            : 'Not yet confirmed'
                          : primaryInjury?.confirmedDiagnosis
                          ? `${primaryInjury.confirmedDiagnosis.diagnosis}${
                              primaryInjury.confirmedDiagnosis.code
                                ? ` (${primaryInjury.confirmedDiagnosis.code})`
                                : ''
                            }`
                          : 'Not yet confirmed'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Clinical severity</span>
                      <span className="text-right">
                        {caseFile?.clinicalSeverityNote || 'Not recorded'}
                      </span>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs">Time Out, Pain &amp; Daily Check-in</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Time out</span>
                      <span className="font-mono font-semibold text-right">
                        {timeoutSummary.totalDays} days{timeoutSummary.isSoFar ? ' (so far)' : ''} ·{' '}
                        {timeoutSummary.bandLabel}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 text-[11px] text-slate-500">
                      <span>Breakdown</span>
                      <span className="font-mono text-right">
                        Unfit: {timeoutSummary.unfitDays}d · Restricted: {timeoutSummary.restrictedDays}d
                        {timeoutSummary.statusNotRecordedDays > 0
                          ? ` · Not recorded: ${timeoutSummary.statusNotRecordedDays}d`
                          : ''}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Latest clinical pain</span>
                      <span className="font-mono font-medium">{latestPainDisplay}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Latest athlete check-in</span>
                      <span className="text-right">
                        {latestHooperCheckIn?.caseCheckIn
                          ? `${latestHooperCheckIn.date}: ${latestHooperCheckIn.caseCheckIn.feeling} · Pain ${latestHooperCheckIn.caseCheckIn.painScore}/10`
                          : latestHooperCheckIn?.painOrIllnessFlag
                          ? `${latestHooperCheckIn.date}: Reported pain/illness flag`
                          : 'No recent check-in'}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Availability & Medical Hold Controls (Update 05 preserved intact) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">Athlete Availability:</span>
                    <AvailabilityChip
                      status={selectedAthlete.availability}
                      permittedActivities={selectedAthlete.permittedActivities}
                    />
                  </div>
                  {isMedic ? (
                    <Button
                      size="sm"
                      variant={selectedCase.medicalHold ? 'destructive' : 'outline'}
                      className="h-7 text-[11px]"
                      onClick={() => {
                        toggleMedicalHold(
                          selectedCase.id,
                          !selectedCase.medicalHold,
                          selectedCase.medicalHold
                            ? 'Medical hold lifted by Medic'
                            : 'Medical hold enabled by Medic'
                        );
                        showActionToast(
                          selectedCase.medicalHold ? 'Medical hold lifted' : 'Medical hold enabled'
                        );
                      }}
                    >
                      <Lock className="h-3 w-3" />
                      {selectedCase.medicalHold ? 'Lift Medical Hold' : 'Enable Medical Hold'}
                    </Button>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      {selectedCase.medicalHold
                        ? 'Medical Hold active: cannot ease limits or set Fit'
                        : 'Physio: cannot set Fit or toggle Medical Hold'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="font-medium">Case Availability</label>
                    <select
                      value={availDraft}
                      onChange={(e) => setAvailDraft(e.target.value as AvailabilityStatus)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="Unfit">Unfit</option>
                      <option value="Restricted">Restricted</option>
                      <option value="Fit" disabled={isPhysio}>
                        Fit {isPhysio ? '(Medic only)' : ''}
                      </option>
                    </select>
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-medium">Reason (audit log)</label>
                    <input
                      value={availReason}
                      onChange={(e) => setAvailReason(e.target.value)}
                      placeholder="Clinical rationale for availability change..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </div>

                {availDraft === 'Restricted' && (
                  <div className="space-y-3 rounded-xl border border-amber-200 bg-white p-3 dark:border-amber-900/70 dark:bg-slate-900">
                    <div className="space-y-1.5">
                      <label className="font-medium">Allowed activities *</label>
                      <div className="flex flex-wrap gap-1.5">
                        {ALLOWED_PRESETS.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() =>
                              setPermDraft((prev) =>
                                prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
                              )
                            }
                            className={cn(
                              'rounded-md border px-2 py-1 text-[11px] cursor-pointer',
                              permDraft.includes(p)
                                ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                                : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                            )}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          value={customAllowed}
                          onChange={(e) => setCustomAllowed(e.target.value)}
                          placeholder="Add allowed activity..."
                          className="flex-1 rounded border border-slate-200 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            addCustomTag(customAllowed, setCustomAllowed, permDraft, setPermDraft)
                          }
                        >
                          Add
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-medium">Not-allowed activities *</label>
                      <div className="flex flex-wrap gap-1.5">
                        {NOT_ALLOWED_PRESETS.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() =>
                              setNotAllowedDraft((prev) =>
                                prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
                              )
                            }
                            className={cn(
                              'rounded-md border px-2 py-1 text-[11px] cursor-pointer',
                              notAllowedDraft.includes(p)
                                ? 'border-rose-600 bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                                : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                            )}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          value={customNotAllowed}
                          onChange={(e) => setCustomNotAllowed(e.target.value)}
                          placeholder="Add not-allowed activity..."
                          className="flex-1 rounded border border-slate-200 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            addCustomTag(
                              customNotAllowed,
                              setCustomNotAllowed,
                              notAllowedDraft,
                              setNotAllowedDraft
                            )
                          }
                        >
                          Add
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <label className="font-medium">Competition allowed? *</label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {[false, true].map((val) => (
                            <button
                              key={String(val)}
                              type="button"
                              onClick={() => setCompAllowedDraft(val)}
                              className={cn(
                                'rounded-lg border py-1.5 font-medium cursor-pointer',
                                compAllowedDraft === val
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-slate-200 dark:border-slate-700'
                              )}
                            >
                              {val ? 'Yes' : 'No'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="font-medium">Coach instruction *</label>
                          <span className="text-[10px] text-slate-400">No medical details</span>
                        </div>
                        <input
                          value={coachInstrDraft}
                          onChange={(e) => setCoachInstrDraft(e.target.value)}
                          placeholder="e.g. Non-contact drills only; cap sprints at 75%"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {availDraft === 'Fit' && isMedic && (
                  <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="fit-mode"
                        checked={fitMode === 'monitoring'}
                        onChange={() => setFitMode('monitoring')}
                      />
                      <span>Keep Monitoring (case stays open; requires Next review)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="fit-mode"
                        checked={fitMode === 'close'}
                        onChange={() => setFitMode('close')}
                      />
                      <span>Close case (Cleared to Fit)</span>
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="font-medium">
                      Next review
                      {(availDraft === 'Restricted' || (availDraft === 'Fit' && fitMode === 'monitoring')) &&
                        ' *'}
                    </label>
                    <input
                      type="date"
                      value={nextReviewDraft}
                      onChange={(e) => setNextReviewDraft(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Estimate from</label>
                    <input
                      type="date"
                      value={estStartDraft}
                      onChange={(e) => setEstStartDraft(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Estimate to</label>
                    <input
                      type="date"
                      value={estEndDraft}
                      onChange={(e) => setEstEndDraft(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    size="sm"
                    disabled={!canModifyAvailability}
                    onClick={handleApplyAvailability}
                  >
                    Apply Status Update
                  </Button>
                </div>
              </div>

              {/* Intake Observation & Linked Reports */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Intake Observation ({selectedCase.reasonCategory})
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Occurred {selectedCase.occurredAt.replace('T', ' ')} · Reported by{' '}
                    {selectedCase.reportedByName} ({selectedCase.reportedByRole})
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300">
                  {selectedCase.observation || 'No initial observation recorded.'}
                </p>
                {selectedCase.reports && selectedCase.reports.length > 0 && (
                  <div className="border-t border-slate-100 pt-2 space-y-1.5 dark:border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Linked Reports ({selectedCase.reports.length})
                    </div>
                    {selectedCase.reports.map((rep) => {
                      const sess = rep.sourceSessionId
                        ? sessions.find((s) => s.id === rep.sourceSessionId)
                        : undefined;
                      const isPsychHidden =
                        rep.sourceSessionIsPrivate ||
                        rep.reportedByRole === 'Psychologist' ||
                        Boolean(sess && isSessionPrivate(sess));
                      const sessLabel = rep.sourceSessionId
                        ? isPsychHidden
                          ? 'Private session'
                          : sess?.title ?? rep.sourceSessionId
                        : null;
                      return (
                        <div
                          key={rep.id}
                          className="rounded-lg border border-slate-100 bg-slate-50/70 p-2 text-[11px] dark:border-slate-800 dark:bg-slate-800/40"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 font-medium">
                            <span>
                              {rep.reasonCategory} · {rep.reportedByName} ({rep.reportedByRole})
                            </span>
                            <span className="font-mono text-slate-400">
                              {rep.reportedAt.replace('T', ' ')}
                            </span>
                          </div>
                          <div className="mt-0.5 text-slate-700 dark:text-slate-300">
                            {rep.observation}
                          </div>
                          {sessLabel && (
                            <div className="mt-0.5 text-slate-500">
                              Session: {sessLabel}
                              {rep.tookPartInSession
                                ? ` · Left early at ${rep.timeStopped ?? 'session end'}`
                                : ' · Did not take part'}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Release & Close (Medic Only) */}
              {isMedic && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-xs">Release Plain-Language Summary to Athlete</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <textarea
                        rows={4}
                        value={releaseText}
                        onChange={(e) => setReleaseText(e.target.value)}
                        placeholder="Write clear guidance for the athlete's My Status view (excludes internal clinical shorthand)..."
                        className="w-full rounded-lg border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-800"
                      />
                      <Button
                        size="sm"
                        onClick={() => {
                          if (!releaseText.trim()) return;
                          releaseToAthlete(selectedCase.id, releaseText.trim());
                          showActionToast('Summary released to athlete');
                        }}
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Release to Athlete
                      </Button>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-xs">Case Closure Form</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono tabular-nums dark:border-slate-800 dark:bg-slate-800/50">
                        Computed days lost: {Math.max(0, diffDays(selectedCase.reportedAt.slice(0, 10), today))} days
                      </div>
                      <input
                        value={closeOutcome}
                        onChange={(e) => setCloseOutcome(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                      />
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={startReturnPeriod}
                          onChange={(e) => setStartReturnPeriod(e.target.checked)}
                        />
                        <span>Initiate 28-day Return period on Readiness Board</span>
                      </label>
                      <Button
                        size="sm"
                        disabled={selectedCase.status === 'Closed'}
                        onClick={() => {
                          closeCase(selectedCase.id, closeOutcome, startReturnPeriod);
                          showActionToast('Case closed and athlete set to Fit');
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {selectedCase.status === 'Closed' ? 'Already Closed' : 'Close Case'}
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              )}
            </TabsContent>

            {/* 2. Injury and assessments Tab */}
            <TabsContent value="assessments">
              <CaseAssessmentsPanel
                medicalCase={selectedCase}
                openComposerSignal={openComposerSignal}
                focusDiagnosisSignal={focusDiagnosisSignal}
                onLaunchCreateFlow={() => setCreateFlowCaseId(selectedCase.id)}
              />
            </TabsContent>

            {/* 3. Return plan Tab (Unchanged) */}
            <TabsContent value="return-plan" className="space-y-4">
              {!selectedCase.returnPlan ? (
                <Card>
                  <CardContent className="py-8 text-center space-y-3 text-xs">
                    <p className="text-slate-600 dark:text-slate-400">
                      No Return Plan initiated for this case yet. Template stages are provided as{' '}
                      <strong>Example, review before use</strong>.
                    </p>
                    {isMedic && (
                      <Button
                        size="sm"
                        onClick={() => {
                          initiateReturnPlan(selectedCase.id, addDays(today, 3));
                          showActionToast('Return Plan initiated at Stage 1');
                        }}
                      >
                        Initiate 6-Stage Return Plan (Example, review before use)
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-4">
                  {/* Pending Physio Proposals */}
                  {selectedCase.returnPlan.proposals.filter((p) => p.status === 'Pending').length > 0 && (
                    <Card className="border-indigo-300 dark:border-indigo-800">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-xs text-indigo-700 dark:text-indigo-300">
                          Pending Stage Change Proposals
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs">
                        {selectedCase.returnPlan.proposals
                          .filter((p) => p.status === 'Pending')
                          .map((prop) => (
                            <div
                              key={prop.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 dark:border-indigo-900 dark:bg-indigo-950/30"
                            >
                              <div>
                                <div className="font-semibold">
                                  Proposed by {prop.proposedByName}: Stage {prop.fromStage} → Stage {prop.toStage}
                                </div>
                                <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                                  {prop.rationale}
                                </div>
                              </div>
                              {isMedic && (
                                <div className="flex gap-2 shrink-0">
                                  <Button
                                    size="sm"
                                    className="h-7 text-[11px]"
                                    onClick={() =>
                                      setProposalDecision({ proposalId: prop.id, approve: true })
                                    }
                                  >
                                    Approve
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px]"
                                    onClick={() =>
                                      setProposalDecision({ proposalId: prop.id, approve: false })
                                    }
                                  >
                                    Reject
                                  </Button>
                                </div>
                              )}
                            </div>
                          ))}
                      </CardContent>
                    </Card>
                  )}

                  {/* Recorded Concerns */}
                  {selectedCase.returnPlan.concerns.length > 0 && (
                    <Card className="border-amber-200 dark:border-amber-900">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-xs text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <MessageSquareWarning className="h-3.5 w-3.5" />
                          Recorded Clinician Concerns (Medic decision stands)
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs">
                        {selectedCase.returnPlan.concerns.map((conc) => (
                          <div key={conc.id} className="rounded-lg border border-amber-200 bg-amber-50/40 p-2.5 dark:border-amber-900 dark:bg-amber-950/20">
                            <div className="font-semibold">
                              {conc.recordedByName} on {conc.targetDecision}
                            </div>
                            <div className="text-slate-700 dark:text-slate-300 mt-0.5">{conc.note}</div>
                            <div className="font-mono text-[10px] text-slate-400 mt-1">
                              {conc.recordedAt.replace('T', ' ')}
                            </div>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  )}

                  {/* Stage Controls */}
                  <Card>
                    <CardHeader className="border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <CardTitle className="text-sm">
                          Return Plan · {selectedCase.returnPlan.templateLabel}
                        </CardTitle>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Current: Stage {selectedCase.returnPlan.currentStageNumber} ({currentStage?.name}) · Review: {selectedCase.returnPlan.reviewDate} · Nothing auto-advances
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {isMedic && (
                          <>
                            {selectedCase.returnPlan.currentStageNumber < 6 && (
                              <Button
                                size="sm"
                                onClick={() =>
                                  setStageActionModal({
                                    action: 'Advanced',
                                    targetStage: selectedCase.returnPlan!.currentStageNumber + 1,
                                  })
                                }
                              >
                                Advance to Stage {selectedCase.returnPlan.currentStageNumber + 1}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setStageActionModal({
                                  action: 'Held',
                                  targetStage: selectedCase.returnPlan!.currentStageNumber,
                                })
                              }
                            >
                              Hold
                            </Button>
                            {selectedCase.returnPlan.currentStageNumber > 1 && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setStageActionModal({
                                    action: 'Stepped Back',
                                    targetStage: selectedCase.returnPlan!.currentStageNumber - 1,
                                  })
                                }
                              >
                                Step Back
                              </Button>
                            )}
                          </>
                        )}
                        {isPhysio && (
                          <>
                            <Button
                              size="sm"
                              onClick={() => {
                                setProposeStage(
                                  Math.min(6, selectedCase.returnPlan!.currentStageNumber + 1)
                                );
                                setProposeOpen(true);
                              }}
                            >
                              Propose Stage Change
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setConcernOpen(true)}
                            >
                              <MessageSquareWarning className="h-3.5 w-3.5" />
                              Record Concern
                            </Button>
                          </>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-3 text-xs">
                      {selectedCase.returnPlan.stages.map((st) => {
                        const isCur = st.stageNumber === selectedCase.returnPlan!.currentStageNumber;
                        return (
                          <div
                            key={st.stageNumber}
                            className={cn(
                              'rounded-xl border p-3.5 space-y-2',
                              isCur
                                ? 'border-indigo-500 bg-indigo-50/30 dark:border-indigo-500 dark:bg-indigo-950/20'
                                : 'border-slate-200 dark:border-slate-800'
                            )}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-semibold text-sm">
                                Stage {st.stageNumber}: {st.name}{' '}
                                {isCur && <span className="text-indigo-600 dark:text-indigo-400">· Active</span>}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                <AvailabilityChip
                                  status={st.mappedAvailability}
                                  permittedActivities={st.permittedActivities}
                                  compact
                                />
                                <span>
                                  · Competition {st.competitionAllowed ? 'allowed' : 'not allowed'}
                                </span>
                              </div>
                            </div>

                            <div className="space-y-1">
                              {st.criteria.map((cr) => (
                                <label
                                  key={cr.id}
                                  className="flex items-start gap-2 rounded-lg px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={cr.completed}
                                    onChange={() => toggleCriterion(selectedCase.id, st.stageNumber, cr.id)}
                                    className="mt-0.5"
                                  />
                                  <span className={cn(cr.completed && 'line-through text-slate-400')}>
                                    {cr.text}
                                    {cr.completedBy && (
                                      <span className="ml-2 text-[10px] text-emerald-700 dark:text-emerald-400">
                                        (Ticked by {cr.completedBy})
                                      </span>
                                    )}
                                  </span>
                                </label>
                              ))}
                            </div>
                          </div>
                        );
                      })}

                      {/* Stage History */}
                      <div className="pt-2 space-y-1.5">
                        <div className="font-semibold text-slate-700 dark:text-slate-300">
                          Stage History
                        </div>
                        {selectedCase.returnPlan.stageHistory.map((sh) => (
                          <div key={sh.id} className="text-[11px] text-slate-600 dark:text-slate-400">
                            <span className="font-mono tabular-nums">{sh.date.replace('T', ' ')}</span> ·{' '}
                            <strong>{sh.action}</strong> ({sh.fromStage ? `Stg ${sh.fromStage} → ` : ''}Stg {sh.toStage}) by {sh.actorName} — {sh.reason}
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </TabsContent>

            {/* 4. Notes and files Tab */}
            <TabsContent value="notes-files" className="space-y-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-indigo-600" />
                    New Clinical Note
                  </CardTitle>
                  <span className="text-[11px] text-slate-400">{autosaveStatus}</span>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="flex gap-2">
                    {(['SOAP', 'Progress', 'Functional'] as const).map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        onClick={() => setNoteTemplate(tpl)}
                        className={cn(
                          'rounded-md border px-3 py-1 font-medium cursor-pointer',
                          noteTemplate === tpl
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : 'border-slate-200 dark:border-slate-700'
                        )}
                      >
                        {tpl}
                      </button>
                    ))}
                  </div>

                  {noteTemplate === 'SOAP' ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <textarea rows={2} value={subj} onChange={(e) => setSubj(e.target.value)} placeholder="Subjective..." className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-800" />
                      <textarea rows={2} value={obj} onChange={(e) => setObj(e.target.value)} placeholder="Objective..." className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-800" />
                      <textarea rows={2} value={assess} onChange={(e) => setAssess(e.target.value)} placeholder="Assessment..." className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-800" />
                      <textarea rows={2} value={plan} onChange={(e) => setPlan(e.target.value)} placeholder="Plan..." className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-800" />
                    </div>
                  ) : (
                    <textarea
                      rows={4}
                      value={bodyText}
                      onChange={(e) => setBodyText(e.target.value)}
                      placeholder={`Write ${noteTemplate} clinical note...`}
                      className="w-full rounded-lg border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  )}

                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        addClinicalNote(selectedCase.id, {
                          isDraft: true,
                          template: noteTemplate,
                          subjective: subj,
                          objective: obj,
                          assessment: assess,
                          plan,
                          bodyText: bodyText || `${subj} ${assess}`.trim(),
                        });
                        showActionToast('Draft saved', false);
                      }}
                    >
                      Save Draft
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        addClinicalNote(selectedCase.id, {
                          isDraft: false,
                          template: noteTemplate,
                          subjective: subj,
                          objective: obj,
                          assessment: assess,
                          plan,
                          bodyText: bodyText || `${subj} ${assess}`.trim(),
                        });
                        setSubj('');
                        setObj('');
                        setAssess('');
                        setPlan('');
                        setBodyText('');
                        showActionToast('Clinical note signed and saved', false);
                      }}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Sign &amp; Save
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Existing Notes */}
              <div className="space-y-2">
                {selectedCase.notes.map((n) => {
                  const withinEditWindow =
                    n.signedAt &&
                    n.signedAt.slice(0, 10) === today &&
                    Math.abs(timeToMinutes(nowTime) - timeToMinutes(n.signedAt.slice(11, 16))) <= 15;
                  return (
                    <Card key={n.id} className={cn(n.enteredInError && 'opacity-60')}>
                      <CardContent className="py-3.5 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold">
                            {n.template} Note · {n.authorName} ({n.authorRole})
                            {n.isDraft ? ' · Draft' : ' · Signed'}
                            {n.enteredInError && ' · Entered in error'}
                          </div>
                          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                            <span>{n.createdAt.replace('T', ' ')}</span>
                            {!n.enteredInError && !n.isDraft && (
                              <span className="text-[10px] text-slate-500">
                                {withinEditWindow ? '(15m edit window active)' : '(Locked — addendum only)'}
                              </span>
                            )}
                          </div>
                        </div>

                        {n.template === 'SOAP' && n.subjective ? (
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-slate-700 dark:text-slate-300">
                            <div><strong>S:</strong> {n.subjective}</div>
                            <div><strong>O:</strong> {n.objective}</div>
                            <div><strong>A:</strong> {n.assessment}</div>
                            <div><strong>P:</strong> {n.plan}</div>
                          </div>
                        ) : (
                          <p className="text-slate-700 dark:text-slate-300">{n.bodyText}</p>
                        )}

                        {n.addenda.map((ad) => (
                          <div key={ad.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px] dark:border-slate-700 dark:bg-slate-800/50">
                            <strong>Addendum ({ad.authorName}, {ad.createdAt.replace('T', ' ')}):</strong> {ad.text}
                          </div>
                        ))}

                        {!n.enteredInError && (
                          <div className="flex gap-2 pt-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              onClick={() => setAddendumTargetId(n.id)}
                            >
                              Add Addendum
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-[11px] text-rose-600"
                              onClick={() => {
                                markNoteEnteredInError(selectedCase.id, n.id, 'Marked entered in error');
                                showActionToast('Note marked entered in error', false);
                              }}
                            >
                              Entered in error
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Measurements, Tasks, Files */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 text-xs">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-xs">Measurements</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {selectedCase.measurements.map((m) => (
                      <div key={m.id} className="rounded-lg border border-slate-100 p-2 dark:border-slate-800">
                        <div className="font-semibold">{m.label}: {m.value}</div>
                        <div className="text-[11px] text-slate-500">{m.date} · {m.recordedBy}</div>
                      </div>
                    ))}
                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <input value={measLabel} onChange={(e) => setMeasLabel(e.target.value)} placeholder="Test (e.g., SL Hop)" className="w-full rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800" />
                      <input value={measVal} onChange={(e) => setMeasVal(e.target.value)} placeholder="Value (e.g., 162 cm / 94%)" className="w-full rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800" />
                      <Button
                        size="sm"
                        className="w-full"
                        onClick={() => {
                          if (!measLabel || !measVal) return;
                          addMeasurement(selectedCase.id, measLabel, measVal);
                          setMeasLabel('');
                          setMeasVal('');
                          showActionToast('Measurement added', false);
                        }}
                      >
                        Add Measurement
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-xs">Case Tasks</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {selectedCase.tasks.length === 0 ? (
                      <p className="text-slate-500">No tasks assigned.</p>
                    ) : (
                      selectedCase.tasks.map((t) => (
                        <label key={t.id} className="flex items-start gap-2 rounded-lg border border-slate-100 p-2 dark:border-slate-800 cursor-pointer">
                          <input type="checkbox" checked={t.done} onChange={() => toggleTask(selectedCase.id, t.id)} className="mt-0.5" />
                          <div>
                            <div className={cn(t.done && 'line-through text-slate-400')}>{t.text}</div>
                            <div className="text-[10px] text-slate-400">{t.assigneeName} · Due {t.dueDate}</div>
                          </div>
                        </label>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-xs">Attached Files</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {selectedCase.files.length === 0 ? (
                      <p className="text-slate-500">No files uploaded.</p>
                    ) : (
                      selectedCase.files.map((f) => (
                        <div key={f.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-2 dark:border-slate-800">
                          <div className="min-w-0">
                            <div className="font-medium truncate">{f.name}</div>
                            <div className="text-[10px] text-slate-400">{f.type} · {f.status}</div>
                          </div>
                          {f.status === 'Pending review' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              onClick={() => {
                                markFileReviewed(selectedCase.id, f.id);
                                showActionToast('File marked Reviewed', false);
                              }}
                            >
                              Mark Reviewed
                            </Button>
                          )}
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* 5. Timeline Tab */}
            <TabsContent value="timeline">
              <Card>
                <CardContent className="py-4 space-y-2 text-xs">
                  {timelineEvents.length === 0 ? (
                    <p className="text-slate-500">No timeline records yet.</p>
                  ) : (
                    timelineEvents.map((ev) => (
                      <div key={ev.id} className="rounded-lg border border-slate-100 p-2.5 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-semibold">{ev.title}</div>
                          <span className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-500 dark:border-slate-700">
                            {ev.kind}
                          </span>
                        </div>
                        <div className="text-slate-600 dark:text-slate-300 mt-0.5">{ev.detail}</div>
                        <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                          {ev.timestamp.replace('T', ' ')}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </div>

      {/* Care Team Physios Modal */}
      <Dialog open={careTeamOpen} onOpenChange={setCareTeamOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Care Team Physiotherapists</DialogTitle>
            <DialogDescription>
              Only the Medic and care-team Physiotherapists can view notes, case files, and update case limits.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1.5">
              {physios.map((p) => {
                const isLead = selectedCase.assignedPhysioId === p.id;
                const checked = isMedic ? careTeamDraft.includes(p.id) : isLead || careTeamDraft.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={isLead && !isMedic}
                        checked={checked}
                        onChange={() =>
                          setCareTeamDraft((prev) =>
                            prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                          )
                        }
                      />
                      <span className="font-medium">{p.name}</span>
                    </span>
                    {isLead && <span className="text-[10px] text-slate-400">Owner</span>}
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setCareTeamOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  manageCareTeamPhysios(selectedCase.id, careTeamDraft);
                  setCareTeamOpen(false);
                  showActionToast('Care team updated');
                }}
              >
                Save Care Team
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reported in error Modal (Medic only) */}
      <Dialog open={reportedInErrorOpen} onOpenChange={setReportedInErrorOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Mark Case Reported in Error</DialogTitle>
            <DialogDescription>
              Closes this case as Reported in error and recalculates {selectedAthlete.name}&apos;s availability.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            {(selectedCase.affectedAttendance?.length ?? 0) > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="font-semibold">
                  Affected sessions ({selectedCase.affectedAttendance!.length}):
                </div>
                {selectedCase.affectedAttendance!.map((aff, idx) => {
                  const sess = sessions.find((s) => s.id === aff.sessionId);
                  const sessLabel = sess
                    ? isSessionPrivate(sess)
                      ? 'Private session'
                      : sess.title
                    : aff.sessionId;
                  return (
                    <div key={`${aff.sessionId}-${idx}`} className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="truncate pr-2">
                        {sessLabel} ({sess ? formatDateCompact(sess.date) : ''})
                      </span>
                      <span className="font-mono shrink-0">
                        {aff.kind === 'LeftEarly' ? 'Left early' : 'Unfit (derived)'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-1">
              <label className="font-medium">Reason *</label>
              <input
                value={errorReason}
                onChange={(e) => setErrorReason(e.target.value)}
                placeholder="e.g., Submitted against wrong athlete"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={resetErrorAttendance}
                onChange={(e) => setResetErrorAttendance(e.target.checked)}
              />
              <span>Reset affected attendance records back to Not Marked</span>
            </label>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setReportedInErrorOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  const res = markCaseReportedInError(
                    selectedCase.id,
                    errorReason.trim(),
                    resetErrorAttendance
                  );
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Reason required');
                    return;
                  }
                  setReportedInErrorOpen(false);
                  showActionToast('Case marked Reported in error');
                }}
              >
                Confirm Reported in Error
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Stage Action Modal (Medic) */}
      <Dialog open={Boolean(stageActionModal)} onOpenChange={(o) => !o && setStageActionModal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {stageActionModal?.action} Return Plan · Stage {stageActionModal?.targetStage}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={stageReason}
              onChange={(e) => setStageReason(e.target.value)}
              placeholder="Clinical reason for stage decision..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setStageActionModal(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!stageActionModal || !stageReason.trim()) {
                    showErrorToast('Enter a clinical reason');
                    return;
                  }
                  advanceOrChangeStage(
                    selectedCase.id,
                    stageActionModal.action,
                    stageActionModal.targetStage,
                    stageReason.trim()
                  );
                  setStageActionModal(null);
                  setStageReason('');
                  showActionToast(`Return Plan ${stageActionModal.action}`);
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Approve / Reject Proposal Modal (Medic) */}
      <Dialog open={Boolean(proposalDecision)} onOpenChange={(o) => !o && setProposalDecision(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {proposalDecision?.approve ? 'Approve' : 'Reject'} Physio Stage Proposal
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={proposalDecisionReason}
              onChange={(e) => setProposalDecisionReason(e.target.value)}
              placeholder="Decision reason..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setProposalDecision(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!proposalDecision) return;
                  decideStageProposal(
                    selectedCase.id,
                    proposalDecision.proposalId,
                    proposalDecision.approve,
                    proposalDecisionReason || (proposalDecision.approve ? 'Approved by Medic' : 'Held by Medic')
                  );
                  setProposalDecision(null);
                  setProposalDecisionReason('');
                  showActionToast(proposalDecision.approve ? 'Proposal approved' : 'Proposal rejected');
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Physio Propose Stage Change */}
      <Dialog open={proposeOpen} onOpenChange={setProposeOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Propose Stage Change</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <select
              value={proposeStage}
              onChange={(e) => setProposeStage(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {selectedCase.returnPlan?.stages.map((st) => (
                <option key={st.stageNumber} value={st.stageNumber}>
                  Stage {st.stageNumber}: {st.name}
                </option>
              ))}
            </select>
            <textarea
              rows={3}
              value={proposeRationale}
              onChange={(e) => setProposeRationale(e.target.value)}
              placeholder="Functional criteria met and clinical rationale..."
              className="w-full rounded-lg border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setProposeOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!proposeRationale.trim()) {
                    showErrorToast('Enter rationale');
                    return;
                  }
                  proposeStageChange(selectedCase.id, proposeStage, proposeRationale.trim());
                  setProposeOpen(false);
                  setProposeRationale('');
                  showActionToast('Stage proposal sent to Medic');
                }}
              >
                Submit Proposal
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Physio Record Concern */}
      <Dialog open={concernOpen} onOpenChange={setConcernOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Concern on Medic Decision</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={concernTarget}
              onChange={(e) => setConcernTarget(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <textarea
              rows={3}
              value={concernNote}
              onChange={(e) => setConcernNote(e.target.value)}
              placeholder="Note your clinical concern (visible to case team; Medic decision stands)..."
              className="w-full rounded-lg border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setConcernOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!concernNote.trim()) {
                    showErrorToast('Enter concern note');
                    return;
                  }
                  recordConcern(selectedCase.id, concernTarget, concernNote.trim());
                  setConcernOpen(false);
                  setConcernNote('');
                  showActionToast('Concern recorded and Medic notified');
                }}
              >
                Record Concern
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Addendum Modal */}
      <Dialog open={Boolean(addendumTargetId)} onOpenChange={(o) => !o && setAddendumTargetId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Note Addendum</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <textarea
              rows={3}
              value={addendumText}
              onChange={(e) => setAddendumText(e.target.value)}
              placeholder="Enter addendum text..."
              className="w-full rounded-lg border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setAddendumTargetId(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!addendumTargetId || !addendumText.trim()) return;
                  addNoteAddendum(selectedCase.id, addendumTargetId, addendumText.trim());
                  setAddendumTargetId(null);
                  setAddendumText('');
                  showActionToast('Addendum added', false);
                }}
              >
                Save Addendum
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
