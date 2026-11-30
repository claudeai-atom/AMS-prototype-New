import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  Columns2,
  Copy,
  Edit3,
  FilePlus2,
  Lock,
  Plus,
  ShieldAlert,
  Star,
  Stethoscope,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  BODY_AREAS_FINE,
  ILLNESS_BODY_SYSTEMS,
  ILLNESS_LIKELY_CAUSES,
  INJURY_TYPES,
  PROBLEM_HISTORIES,
  calculateTimeOut,
  getActiveInjuries,
  getPrimaryInjury,
  getVisibleEarlierCasesForClinician,
  isPairedBodyArea,
} from '../../lib/caseRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { cn, parseClock, timeToMinutes } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type {
  AssessmentActivity,
  AssessmentContactType,
  AssessmentMechanism,
  AssessmentSymptomOnset,
  BodyAreaFine,
  BodyMapPin,
  BodySide,
  CaseAssessment,
  CaseAssessmentNamedTest,
  IllnessBodySystem,
  IllnessLikelyCause,
  InjuryType,
  MedicalCase,
  PainValue,
  ProblemHistory,
} from '../../types/ams';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { ClinicalBodyMap } from './BodyMap';

const MECHANISMS: AssessmentMechanism[] = ['Single event', 'Repeated stress', 'Both', 'Unknown'];
const SYMPTOM_ONSETS: AssessmentSymptomOnset[] = ['Sudden', 'Gradual'];
const ACTIVITIES: AssessmentActivity[] = [
  'Warm-up',
  'Training',
  'Competition',
  'Conditioning',
  'Daily life',
  'Other',
  'Unknown',
];
const CONTACTS: AssessmentContactType[] = [
  'None',
  'Indirect through a person',
  'Indirect through an object',
  'Direct with a person',
  'Direct with an object',
  'Unknown',
];

function displayValueOrNotAssessed(val: string | number | undefined): string {
  if (val === undefined || val === '') return 'Not assessed';
  return String(val);
}

function PainPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: PainValue | undefined;
  onChange: (v: PainValue | undefined) => void;
}) {
  const choices: Array<{ label: string; value: PainValue }> = [
    ...Array.from({ length: 11 }, (_, n) => ({ label: String(n), value: n })),
    { label: 'Not assessed', value: 'Not assessed' },
  ];
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-slate-600 dark:text-slate-300">{label}</span>
        <span className="font-mono text-slate-500">
          {value === undefined ? 'Not assessed' : value === 'Not assessed' ? 'Not assessed' : `${value}/10`}
        </span>
      </div>
      <div className="flex flex-wrap gap-1">
        {choices.map((c) => (
          <button
            key={String(c.value)}
            type="button"
            onClick={() => onChange(value === c.value ? undefined : c.value)}
            className={cn(
              'min-h-[32px] min-w-[30px] rounded border px-2 text-[11px] font-medium cursor-pointer',
              value === c.value
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            )}
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CaseAssessmentsPanel({
  medicalCase,
  openComposerSignal,
  focusDiagnosisSignal,
  onLaunchCreateFlow,
}: {
  medicalCase: MedicalCase;
  openComposerSignal?: number;
  focusDiagnosisSignal?: number;
  onLaunchCreateFlow: () => void;
}) {
  const {
    activeRole,
    activeUserId,
    demoClock,
    cases,
    sessions,
    addInjuryToCaseFile,
    setPrimaryCaseInjury,
    removeCaseInjury,
    updateCaseFileIllness,
    updateClinicalSeverityNote,
    saveWorkingImpression,
    recordConfirmedDiagnosis,
    saveCaseAssessment,
    addAssessmentAddendum,
    markAssessmentEnteredInError,
    addCaseEvidenceFile,
  } = useAmsStore();

  const { date: today, time: nowTime } = parseClock(demoClock);
  const isMedic = activeRole === 'Medic';
  const caseFile = medicalCase.caseFile;
  const activeInjuries = useMemo(() => getActiveInjuries(medicalCase), [medicalCase]);
  const primaryInjury = useMemo(() => getPrimaryInjury(medicalCase), [medicalCase]);
  const removedInjuries = (caseFile?.injuries ?? []).filter((i) => i.removed);

  const [selectedInjuryId, setSelectedInjuryId] = useState<string>(
    () => primaryInjury?.id ?? activeInjuries[0]?.id ?? ''
  );

  useEffect(() => {
    if (activeInjuries.length > 0 && !activeInjuries.some((i) => i.id === selectedInjuryId)) {
      setSelectedInjuryId(primaryInjury?.id ?? activeInjuries[0].id);
    }
  }, [activeInjuries, primaryInjury?.id, selectedInjuryId]);

  const selectedInjury =
    activeInjuries.find((i) => i.id === selectedInjuryId) ?? primaryInjury;

  // Working Impression & Confirmed Diagnosis drafts
  const currentWorkingImpression =
    caseFile?.problemType === 'Illness'
      ? caseFile.illness?.workingImpression
      : selectedInjury?.workingImpression;
  const currentConfirmedDiag =
    caseFile?.problemType === 'Illness'
      ? caseFile.illness?.confirmedDiagnosis
      : selectedInjury?.confirmedDiagnosis;
  const currentDiagHistory =
    caseFile?.problemType === 'Illness'
      ? caseFile.illness?.confirmedDiagnosisHistory ?? []
      : selectedInjury?.confirmedDiagnosisHistory ?? [];

  const [impressionDraft, setImpressionDraft] = useState(
    currentWorkingImpression?.text ?? ''
  );
  const [diagDraft, setDiagDraft] = useState(currentConfirmedDiag?.diagnosis ?? '');
  const [diagCodeDraft, setDiagCodeDraft] = useState(currentConfirmedDiag?.code ?? '');
  const [diagReasonDraft, setDiagReasonDraft] = useState('');
  const [severityDraft, setSeverityDraft] = useState(caseFile?.clinicalSeverityNote ?? '');

  useEffect(() => {
    setImpressionDraft(currentWorkingImpression?.text ?? '');
    setDiagDraft(currentConfirmedDiag?.diagnosis ?? '');
    setDiagCodeDraft(currentConfirmedDiag?.code ?? '');
    setDiagReasonDraft('');
  }, [
    medicalCase.id,
    selectedInjury?.id,
    currentWorkingImpression?.text,
    currentConfirmedDiag?.diagnosis,
    currentConfirmedDiag?.code,
  ]);

  useEffect(() => {
    setSeverityDraft(caseFile?.clinicalSeverityNote ?? '');
  }, [medicalCase.id, caseFile?.clinicalSeverityNote]);

  // Add Injury Modal state
  const [addInjuryOpen, setAddInjuryOpen] = useState(false);
  const [newInjArea, setNewInjArea] = useState<BodyAreaFine>('Knee');
  const [newInjSide, setNewInjSide] = useState<BodySide>('Left');
  const [newInjPin, setNewInjPin] = useState<BodyMapPin | undefined>(undefined);
  const [newInjLocNote, setNewInjLocNote] = useState('');
  const [newInjType, setNewInjType] = useState<InjuryType>('Not yet known');
  const [newInjOnsetDate, setNewInjOnsetDate] = useState(today);
  const [newInjOnsetTime, setNewInjOnsetTime] = useState('');
  const [newInjComplaint, setNewInjComplaint] = useState('');
  const [newInjPain, setNewInjPain] = useState<PainValue | undefined>(undefined);
  const [newInjHistory, setNewInjHistory] = useState<ProblemHistory>('Related later problem');
  const [newInjRelatedCaseId, setNewInjRelatedCaseId] = useState('');
  const [newInjFindings, setNewInjFindings] = useState('');
  const [newInjPrimary, setNewInjPrimary] = useState(false);
  const [newInjPrimaryReason, setNewInjPrimaryReason] = useState('');

  // Set Primary / Remove Injury Modals
  const [setPrimaryTargetId, setSetPrimaryTargetId] = useState<string | null>(null);
  const [setPrimaryReason, setSetPrimaryReason] = useState('');
  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null);
  const [removeReason, setRemoveReason] = useState('');

  // Illness quick edit modal
  const [editIllnessOpen, setEditIllnessOpen] = useState(false);
  const [illSysDraft, setIllSysDraft] = useState<IllnessBodySystem>(
    caseFile?.illness?.bodySystem ?? 'Unknown'
  );
  const [illCauseDraft, setIllCauseDraft] = useState<IllnessLikelyCause>(
    caseFile?.illness?.likelyCause ?? 'Not yet known'
  );
  const [illComplaintDraft, setIllComplaintDraft] = useState(
    caseFile?.illness?.mainComplaint ?? ''
  );

  // Assessment Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingAssessmentId, setEditingAssessmentId] = useState<string | undefined>(undefined);
  const [assTargetInjuryId, setAssTargetInjuryId] = useState<string | undefined>(
    () => selectedInjury?.id
  );
  // 1. How it happened
  const [mechanism, setMechanism] = useState<AssessmentMechanism | undefined>(undefined);
  const [symptomOnset, setSymptomOnset] = useState<AssessmentSymptomOnset | undefined>(undefined);
  const [activity, setActivity] = useState<AssessmentActivity | undefined>(undefined);
  const [settingText, setSettingText] = useState('');
  // 2. Contact
  const [contact, setContact] = useState<AssessmentContactType | undefined>(undefined);
  // 3. Pain
  const [painNow, setPainNow] = useState<PainValue | undefined>(undefined);
  const [painRest, setPainRest] = useState<PainValue | undefined>(undefined);
  const [painMove, setPainMove] = useState<PainValue | undefined>(undefined);
  const [painWorst, setPainWorst] = useState<PainValue | undefined>(undefined);
  const [painType, setPainType] = useState('');
  const [whatWorsens, setWhatWorsens] = useState('');
  const [whatEases, setWhatEases] = useState('');
  // 4. What athlete says
  const [athSymptoms, setAthSymptoms] = useState('');
  const [dailyEffect, setDailyEffect] = useState('');
  const [prevTx, setPrevTx] = useState('');
  // 5. Examination
  const [swelling, setSwelling] = useState('');
  const [bruising, setBruising] = useState('');
  const [movAff, setMovAff] = useState('');
  const [movOther, setMovOther] = useState('');
  const [strAff, setStrAff] = useState('');
  const [strOther, setStrOther] = useState('');
  const [weightBearing, setWeightBearing] = useState('');
  const [fnAff, setFnAff] = useState('');
  const [fnOther, setFnOther] = useState('');
  const [namedTests, setNamedTests] = useState<CaseAssessmentNamedTest[]>([]);
  const [newTestName, setNewTestName] = useState('');
  const [newTestAff, setNewTestAff] = useState('');
  const [newTestOther, setNewTestOther] = useState('');
  // 6. Safety
  const [safeWarnings, setSafeWarnings] = useState('');
  const [allergies, setAllergies] = useState('');
  const [medicines, setMedicines] = useState('');
  const [medHistory, setMedHistory] = useState('');
  // 7. Evidence & Plan
  const [evidenceFileIds, setEvidenceFileIds] = useState<string[]>([]);
  const [newEvName, setNewEvName] = useState('');
  const [newEvType, setNewEvType] = useState('Imaging / Lab');
  const [planText, setPlanText] = useState('');

  // Addendum / Error / Compare modals
  const [addendumTargetId, setAddendumTargetId] = useState<string | null>(null);
  const [addendumText, setAddendumText] = useState('');
  const [errorTargetId, setErrorTargetId] = useState<string | null>(null);
  const [errorReason, setErrorReason] = useState('');
  const [compareIds, setCompareIds] = useState<{
    current: CaseAssessment;
    previous: CaseAssessment;
  } | null>(null);

  const resetComposer = (targetInjId?: string) => {
    setEditingAssessmentId(undefined);
    setAssTargetInjuryId(targetInjId ?? selectedInjury?.id);
    setMechanism(undefined);
    setSymptomOnset(undefined);
    setActivity(undefined);
    setSettingText('');
    setContact(undefined);
    setPainNow(undefined);
    setPainRest(undefined);
    setPainMove(undefined);
    setPainWorst(undefined);
    setPainType('');
    setWhatWorsens('');
    setWhatEases('');
    setAthSymptoms('');
    setDailyEffect('');
    setPrevTx('');
    setSwelling('');
    setBruising('');
    setMovAff('');
    setMovOther('');
    setStrAff('');
    setStrOther('');
    setWeightBearing('');
    setFnAff('');
    setFnOther('');
    setNamedTests([]);
    setNewTestName('');
    setNewTestAff('');
    setNewTestOther('');
    setSafeWarnings('');
    setAllergies('');
    setMedicines('');
    setMedHistory('');
    setEvidenceFileIds([]);
    setPlanText('');
  };

  useEffect(() => {
    if (openComposerSignal && openComposerSignal > 0 && caseFile?.status === 'Created') {
      resetComposer(selectedInjury?.id);
      setComposerOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openComposerSignal]);

  useEffect(() => {
    if (focusDiagnosisSignal && focusDiagnosisSignal > 0) {
      const el = document.getElementById('diagnosis-judgement-card');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusDiagnosisSignal]);

  const earlierCases = useMemo(
    () =>
      getVisibleEarlierCasesForClinician(
        medicalCase.athleteId,
        medicalCase.id,
        cases,
        sessions,
        activeRole
      ),
    [medicalCase.athleteId, medicalCase.id, cases, sessions, activeRole]
  );

  const timeOut = useMemo(() => calculateTimeOut(medicalCase, today), [medicalCase, today]);

  if (!caseFile || caseFile.status !== 'Created') {
    return (
      <Card>
        <CardContent className="py-8 text-center space-y-3 text-xs">
          <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
            {caseFile?.status === 'Draft'
              ? 'Case file is saved as a Draft'
              : 'Case file not created yet'}
          </div>
          <p className="mx-auto max-w-md text-slate-500">
            Create the case file to record structured injury/illness details, multi-injury body map pins, working impressions, confirmed diagnosis, and dated assessments.
          </p>
          <Button size="sm" onClick={onLaunchCreateFlow}>
            {caseFile?.status === 'Draft' ? 'Resume Draft' : 'Create Case File'}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const isInjuryMode = caseFile.problemType === 'Injury';
  const assessments = [...caseFile.assessments].sort((a, b) =>
    b.assessedAt.localeCompare(a.assessedAt)
  );
  const activeNonErrorAssessments = [...caseFile.assessments]
    .filter((a) => !a.enteredInError)
    .sort((a, b) => a.assessedAt.localeCompare(b.assessedAt));

  const composerTargetArea = isInjuryMode
    ? activeInjuries.find((i) => i.id === assTargetInjuryId)?.bodyArea ?? selectedInjury?.bodyArea
    : undefined;
  const composerPaired = isInjuryMode && isPairedBodyArea(composerTargetArea);

  const loadAssessmentIntoComposer = (a: CaseAssessment) => {
    setEditingAssessmentId(a.id);
    setAssTargetInjuryId(a.targetInjuryId);
    setMechanism(a.howItHappened?.mechanism);
    setSymptomOnset(a.howItHappened?.symptomOnset);
    setActivity(a.howItHappened?.activity);
    setSettingText(a.howItHappened?.setting ?? '');
    setContact(a.contact);
    setPainNow(a.pain?.now);
    setPainRest(a.pain?.atRest);
    setPainMove(a.pain?.duringMovement);
    setPainWorst(a.pain?.worst24h);
    setPainType(a.pain?.painType ?? '');
    setWhatWorsens(a.pain?.whatWorsens ?? '');
    setWhatEases(a.pain?.whatEases ?? '');
    setAthSymptoms(a.athleteAccount?.symptoms ?? '');
    setDailyEffect(a.athleteAccount?.dailyAndSportEffect ?? '');
    setPrevTx(a.athleteAccount?.previousTreatment ?? '');
    setSwelling(a.examination?.swelling ?? '');
    setBruising(a.examination?.bruising ?? '');
    setMovAff(a.examination?.movementAffected ?? '');
    setMovOther(a.examination?.movementOther ?? '');
    setStrAff(a.examination?.strengthAffected ?? '');
    setStrOther(a.examination?.strengthOther ?? '');
    setWeightBearing(a.examination?.weightBearing ?? '');
    setFnAff(a.examination?.functionAffected ?? '');
    setFnOther(a.examination?.functionOther ?? '');
    setNamedTests(a.examination?.namedTests ?? []);
    setSafeWarnings((a.safety?.warningSigns ?? []).join(', '));
    setAllergies(a.safety?.allergies ?? '');
    setMedicines(a.safety?.relevantMedicines ?? '');
    setMedHistory(a.safety?.medicalHistory ?? '');
    setEvidenceFileIds(a.evidenceFileIds ?? []);
    setPlanText(a.planText ?? '');
    setComposerOpen(true);
  };

  const handleCopyPreviousPlanOnly = () => {
    const prevList = activeNonErrorAssessments.filter(
      (a) => !isInjuryMode || !assTargetInjuryId || a.targetInjuryId === assTargetInjuryId
    );
    const latest = prevList[prevList.length - 1] ?? activeNonErrorAssessments[activeNonErrorAssessments.length - 1];
    if (!latest?.planText) {
      showErrorToast('No previous assessment plan text to copy.');
      return;
    }
    setPlanText(latest.planText);
    showActionToast('Copied previous plan text only (pain and exam kept blank)', false);
  };

  const handleSaveAssessment = (asDraft: boolean) => {
    const hasHow = mechanism || symptomOnset || activity || settingText.trim();
    const hasPain =
      painNow !== undefined ||
      painRest !== undefined ||
      painMove !== undefined ||
      painWorst !== undefined ||
      painType.trim() ||
      whatWorsens.trim() ||
      whatEases.trim();
    const hasAth = athSymptoms.trim() || dailyEffect.trim() || prevTx.trim();
    const hasExam =
      swelling.trim() ||
      bruising.trim() ||
      movAff.trim() ||
      movOther.trim() ||
      strAff.trim() ||
      strOther.trim() ||
      weightBearing.trim() ||
      fnAff.trim() ||
      fnOther.trim() ||
      namedTests.length > 0;
    const hasSafety =
      safeWarnings.trim() || allergies.trim() || medicines.trim() || medHistory.trim();

    const res = saveCaseAssessment(medicalCase.id, {
      id: editingAssessmentId,
      targetType: caseFile.problemType,
      targetInjuryId: isInjuryMode ? assTargetInjuryId : undefined,
      assessedAt: demoClock,
      isDraft: asDraft,
      howItHappened: hasHow
        ? {
            mechanism,
            symptomOnset,
            activity,
            setting: settingText.trim() || undefined,
          }
        : undefined,
      contact,
      pain: hasPain
        ? {
            now: painNow,
            atRest: painRest,
            duringMovement: painMove,
            worst24h: painWorst,
            painType: painType.trim() || undefined,
            whatWorsens: whatWorsens.trim() || undefined,
            whatEases: whatEases.trim() || undefined,
          }
        : undefined,
      athleteAccount: hasAth
        ? {
            symptoms: athSymptoms.trim() || undefined,
            dailyAndSportEffect: dailyEffect.trim() || undefined,
            previousTreatment: prevTx.trim() || undefined,
          }
        : undefined,
      examination: hasExam
        ? {
            swelling: swelling.trim() || undefined,
            bruising: bruising.trim() || undefined,
            movementAffected: movAff.trim() || undefined,
            movementOther: movOther.trim() || undefined,
            strengthAffected: strAff.trim() || undefined,
            strengthOther: strOther.trim() || undefined,
            weightBearing: weightBearing.trim() || undefined,
            functionAffected: fnAff.trim() || undefined,
            functionOther: fnOther.trim() || undefined,
            namedTests: namedTests.length > 0 ? namedTests : undefined,
          }
        : undefined,
      safety: hasSafety
        ? {
            warningSigns: safeWarnings
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            allergies: allergies.trim() || undefined,
            relevantMedicines: medicines.trim() || undefined,
            medicalHistory: medHistory.trim() || undefined,
          }
        : undefined,
      evidenceFileIds: evidenceFileIds.length > 0 ? evidenceFileIds : undefined,
      planText: planText.trim() || undefined,
    });

    if (!res.ok) {
      showErrorToast(res.error ?? 'Failed to save assessment.');
      return;
    }
    setComposerOpen(false);
    resetComposer();
    showActionToast(asDraft ? 'Assessment draft saved' : 'Assessment signed & appended');
  };

  return (
    <div className="space-y-4 text-xs">
      {/* SECTION A: INJURY BODY MAP + MULTI-INJURY OR ILLNESS (NO BODY MAP) */}
      {isInjuryMode ? (
        <Card>
          <CardHeader className="border-b border-slate-100 dark:border-slate-800">
            <div>
              <CardTitle className="text-sm">
                Injuries &amp; Anatomical Body Map ({activeInjuries.length} active)
              </CardTitle>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Exactly one injury is marked Primary. Select any numbered marker to view or record its impression and diagnosis.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setAddInjuryOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Injury
            </Button>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <ClinicalBodyMap
              selectedArea={selectedInjury?.bodyArea ?? 'Unspecified'}
              selectedSide={selectedInjury?.side ?? 'Midline'}
              pin={selectedInjury?.pin}
              exactLocationNote={selectedInjury?.exactLocationNote}
              onChangeArea={() => {}}
              onChangeSide={() => {}}
              injuries={caseFile.injuries}
              activeInjuryId={selectedInjury?.id}
              onSelectInjury={(id) => setSelectedInjuryId(id)}
              onSetPrimaryInjury={(id) => {
                setSetPrimaryTargetId(id);
                setSetPrimaryReason('');
              }}
              onRemoveInjury={(id) => {
                setRemoveTargetId(id);
                setRemoveReason('');
              }}
            />

            {selectedInjury && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2 dark:border-slate-800 dark:bg-slate-900/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 font-semibold text-sm">
                    <span>
                      #{selectedInjury.number} · {selectedInjury.side} {selectedInjury.bodyArea} ({selectedInjury.injuryType})
                    </span>
                    {selectedInjury.isPrimary && (
                      <span className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                        <Star className="h-2.5 w-2.5 fill-current" />
                        Primary
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    Onset {selectedInjury.onsetDate}
                    {selectedInjury.onsetTime ? ` ${selectedInjury.onsetTime}` : ''} · {selectedInjury.history}
                  </span>
                </div>
                <div className="text-slate-800 dark:text-slate-200">
                  <strong>Main complaint:</strong> {selectedInjury.mainComplaint}
                </div>
                {selectedInjury.exactLocationNote && (
                  <div className="text-slate-600 dark:text-slate-300">
                    <strong>Location note:</strong> {selectedInjury.exactLocationNote}
                  </div>
                )}
                {selectedInjury.findings && (
                  <div className="text-slate-600 dark:text-slate-300">
                    <strong>Findings:</strong> {selectedInjury.findings}
                  </div>
                )}
                <div>
                  <strong>Pain at intake:</strong>{' '}
                  {selectedInjury.painNow === undefined || selectedInjury.painNow === 'Not assessed'
                    ? 'Not assessed'
                    : `${selectedInjury.painNow} / 10`}
                </div>
              </div>
            )}

            {removedInjuries.length > 0 && (
              <div className="space-y-1 text-[11px] text-slate-500">
                <div className="font-semibold">Removed injuries (history kept):</div>
                {removedInjuries.map((ri) => (
                  <div key={ri.id} className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-800">
                    #{ri.number} {ri.side} {ri.bodyArea} — Removed by {ri.removedBy ?? 'Clinician'}: {ri.removedReason}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        /* ILLNESS FILE CARD — NO BODY MAP OR INJURY FIELDS */
        <Card>
          <CardHeader className="border-b border-slate-100 dark:border-slate-800">
            <div>
              <CardTitle className="text-sm">
                Illness File · {caseFile.illness?.bodySystem ?? 'Unknown'}
              </CardTitle>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Systemic / illness workflow (body map and injury fields are omitted).
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setIllSysDraft(caseFile.illness?.bodySystem ?? 'Unknown');
                setIllCauseDraft(caseFile.illness?.likelyCause ?? 'Not yet known');
                setIllComplaintDraft(caseFile.illness?.mainComplaint ?? '');
                setEditIllnessOpen(true);
              }}
            >
              Edit Illness Details
            </Button>
          </CardHeader>
          <CardContent className="pt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="text-slate-500">Body system:</span>{' '}
              <strong>{caseFile.illness?.bodySystem}</strong>
            </div>
            <div>
              <span className="text-slate-500">Likely cause:</span>{' '}
              <strong>{caseFile.illness?.likelyCause ?? 'Not yet known'}</strong>
            </div>
            <div>
              <span className="text-slate-500">Onset:</span>{' '}
              <strong className="font-mono">
                {caseFile.illness?.onsetDate}
                {caseFile.illness?.onsetTime ? ` ${caseFile.illness.onsetTime}` : ''}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">History:</span>{' '}
              <strong>{caseFile.illness?.history}</strong>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-500">Main complaint:</span>{' '}
              <strong>{caseFile.illness?.mainComplaint}</strong>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-500">Symptoms:</span>{' '}
              <strong>
                {caseFile.illness?.symptoms?.length
                  ? caseFile.illness.symptoms.join(', ')
                  : 'None listed'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Pain:</span>{' '}
              <strong>
                {caseFile.illness?.painNow === undefined ||
                caseFile.illness.painNow === 'Not assessed'
                  ? 'Not assessed'
                  : `${caseFile.illness.painNow} / 10`}
              </strong>
            </div>
          </CardContent>
        </Card>
      )}

      {/* SECTION B: WORKING IMPRESSION, CONFIRMED DIAGNOSIS (MEDIC ONLY) & SEVERITY / TIME OUT */}
      <Card id="diagnosis-judgement-card">
        <CardHeader className="border-b border-slate-100 dark:border-slate-800">
          <CardTitle className="text-sm flex items-center gap-2">
            <Stethoscope className="h-4 w-4 text-indigo-600" />
            Diagnosis &amp; Clinical Judgement
            {isInjuryMode && selectedInjury && (
              <span className="text-xs font-normal text-slate-500">
                (Injury #{selectedInjury.number}: {selectedInjury.side} {selectedInjury.bodyArea})
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Working Impression (Medic or Care-team Physio) */}
          <div className="space-y-2 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Working Impression</span>
              <span className="text-[11px] text-slate-400">Medic or care-team Physio</span>
            </div>
            {currentWorkingImpression && (
              <div className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] dark:bg-slate-800/50">
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  {currentWorkingImpression.text}
                </div>
                <div className="text-slate-500 mt-0.5">
                  By {currentWorkingImpression.authorName} ({currentWorkingImpression.authorRole}) ·{' '}
                  {currentWorkingImpression.updatedAt.replace('T', ' ')}
                </div>
              </div>
            )}
            <textarea
              rows={2}
              value={impressionDraft}
              onChange={(e) => setImpressionDraft(e.target.value)}
              placeholder="Record current working clinical impression..."
              className="w-full rounded-lg border border-slate-200 p-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const res = saveWorkingImpression(
                    medicalCase.id,
                    caseFile.problemType,
                    isInjuryMode ? selectedInjury?.id : undefined,
                    impressionDraft
                  );
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Could not save working impression.');
                    return;
                  }
                  showActionToast('Working impression saved');
                }}
              >
                Save Working Impression
              </Button>
            </div>
          </div>

          {/* Confirmed Diagnosis (Medic ONLY; Physio read-only) */}
          <div className="space-y-2 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Confirmed Diagnosis</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Lock className="h-3 w-3" />
                Medic only
              </span>
            </div>

            {currentConfirmedDiag ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 px-2.5 py-2 text-[11px] dark:border-emerald-900 dark:bg-emerald-950/30">
                <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                  {currentConfirmedDiag.diagnosis}
                  {currentConfirmedDiag.code ? ` [${currentConfirmedDiag.code}]` : ''}
                </div>
                <div className="text-emerald-800/80 dark:text-emerald-300/80 mt-0.5">
                  Confirmed by {currentConfirmedDiag.authorName} ·{' '}
                  {currentConfirmedDiag.recordedAt.replace('T', ' ')}
                  {currentConfirmedDiag.reason ? ` · "${currentConfirmedDiag.reason}"` : ''}
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-2 text-[11px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                No confirmed diagnosis recorded yet.
              </div>
            )}

            {isMedic ? (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_130px]">
                  <input
                    value={diagDraft}
                    onChange={(e) => setDiagDraft(e.target.value)}
                    placeholder="Confirmed diagnosis..."
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    value={diagCodeDraft}
                    onChange={(e) => setDiagCodeDraft(e.target.value)}
                    placeholder="Code (optional)"
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                {currentConfirmedDiag && (
                  <input
                    value={diagReasonDraft}
                    onChange={(e) => setDiagReasonDraft(e.target.value)}
                    placeholder="Reason for updating confirmed diagnosis *"
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                  />
                )}
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={() => {
                      const res = recordConfirmedDiagnosis(
                        medicalCase.id,
                        caseFile.problemType,
                        isInjuryMode ? selectedInjury?.id : undefined,
                        diagDraft,
                        diagCodeDraft,
                        diagReasonDraft
                      );
                      if (!res.ok) {
                        showErrorToast(res.error ?? 'Could not save diagnosis.');
                        return;
                      }
                      setDiagReasonDraft('');
                      showActionToast('Confirmed diagnosis saved');
                    }}
                  >
                    {currentConfirmedDiag ? 'Update Diagnosis' : 'Confirm Diagnosis'}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-slate-500 italic">
                Confirmed diagnosis is read-only for Physiotherapists; a Medic must confirm or update it.
              </div>
            )}

            {currentDiagHistory.length > 0 && (
              <div className="border-t border-slate-100 pt-2 space-y-1 dark:border-slate-800">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Prior Diagnosis Versions ({currentDiagHistory.length})
                </div>
                {currentDiagHistory.map((h) => (
                  <div key={h.id} className="text-[11px] text-slate-500">
                    {h.diagnosis}
                    {h.code ? ` [${h.code}]` : ''} · {h.authorName} · {h.recordedAt.replace('T', ' ')}
                    {h.reason ? ` · "${h.reason}"` : ''}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Clinical severity note + Time out */}
          <div className="lg:col-span-2 grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-900/30">
            <div className="space-y-1.5">
              <label className="font-semibold">Clinical severity note</label>
              <div className="flex gap-2">
                <input
                  value={severityDraft}
                  onChange={(e) => setSeverityDraft(e.target.value)}
                  placeholder="Clinician note on clinical severity..."
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const res = updateClinicalSeverityNote(medicalCase.id, severityDraft);
                    if (res.ok) showActionToast('Severity note saved', false);
                  }}
                >
                  Save
                </Button>
              </div>
            </div>
            <div className="space-y-1">
              <div className="font-semibold">Calculated Time Out</div>
              {!timeOut.hasOnset ? (
                <div className="text-slate-500">Onset date required to compute time out.</div>
              ) : (
                <div className="space-y-0.5 text-[11px]">
                  <div>
                    <span className="font-mono text-sm font-semibold">
                      {timeOut.totalDays} days {timeOut.isSoFar ? 'so far' : 'total'}
                    </span>{' '}
                    <span className="ml-1.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-medium dark:border-slate-700 dark:bg-slate-800">
                      Band: {timeOut.bandLabel}
                    </span>
                  </div>
                  <div className="text-slate-500 font-mono">
                    Unfit: {timeOut.unfitDays}d · Restricted: {timeOut.restrictedDays}d
                    {timeOut.statusNotRecordedDays > 0
                      ? ` · Status not recorded: ${timeOut.statusNotRecordedDays}d`
                      : ''}
                  </div>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* SECTION C: ASSESSMENTS (APPEND-ONLY) */}
      <Card>
        <CardHeader className="border-b border-slate-100 dark:border-slate-800">
          <div>
            <CardTitle className="text-sm">
              Clinical Assessments ({assessments.length})
            </CardTitle>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Append-only history: adding an assessment never overwrites earlier assessments.
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => {
              resetComposer(selectedInjury?.id);
              setComposerOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Assessment
          </Button>
        </CardHeader>

        <CardContent className="pt-4 space-y-3">
          {/* Assessment Composer */}
          {composerOpen && (
            <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/20 p-4 space-y-4 dark:border-indigo-900 dark:bg-indigo-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-sm">
                  {editingAssessmentId ? 'Edit Assessment' : 'New Assessment'}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!editingAssessmentId && activeNonErrorAssessments.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleCopyPreviousPlanOnly}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy previous (plan only)
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setComposerOpen(false);
                      resetComposer();
                    }}
                  >
                    Close
                  </Button>
                </div>
              </div>

              {isInjuryMode && activeInjuries.length > 1 && (
                <div className="space-y-1">
                  <label className="font-medium">Injury assessed</label>
                  <select
                    value={assTargetInjuryId ?? ''}
                    onChange={(e) => setAssTargetInjuryId(e.target.value)}
                    className="w-full max-w-sm rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-900"
                  >
                    {activeInjuries.map((inj) => (
                      <option key={inj.id} value={inj.id}>
                        #{inj.number} {inj.side} {inj.bodyArea} ({inj.injuryType})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 1. How it happened & 2. Contact */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="space-y-1">
                  <label className="font-medium">1. Mechanism</label>
                  <select
                    value={mechanism ?? ''}
                    onChange={(e) =>
                      setMechanism((e.target.value || undefined) as AssessmentMechanism | undefined)
                    }
                    className="w-full rounded border border-slate-200 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Not assessed</option>
                    {MECHANISMS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-medium">Symptom onset</label>
                  <select
                    value={symptomOnset ?? ''}
                    onChange={(e) =>
                      setSymptomOnset(
                        (e.target.value || undefined) as AssessmentSymptomOnset | undefined
                      )
                    }
                    className="w-full rounded border border-slate-200 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Not assessed</option>
                    {SYMPTOM_ONSETS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-medium">Activity</label>
                  <select
                    value={activity ?? ''}
                    onChange={(e) =>
                      setActivity((e.target.value || undefined) as AssessmentActivity | undefined)
                    }
                    className="w-full rounded border border-slate-200 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Not assessed</option>
                    {ACTIVITIES.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-medium">2. Contact</label>
                  <select
                    value={contact ?? ''}
                    onChange={(e) =>
                      setContact((e.target.value || undefined) as AssessmentContactType | undefined)
                    }
                    className="w-full rounded border border-slate-200 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Not assessed</option>
                    {CONTACTS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-medium">Setting</label>
                  <input
                    value={settingText}
                    onChange={(e) => setSettingText(e.target.value)}
                    placeholder="e.g., Turf pitch"
                    className="w-full rounded border border-slate-200 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              {/* 3. Pain */}
              <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="font-semibold">3. Pain (blank stays &ldquo;Not assessed&rdquo;, never 0)</div>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <PainPicker label="Pain now" value={painNow} onChange={setPainNow} />
                  <PainPicker label="Pain at rest" value={painRest} onChange={setPainRest} />
                  <PainPicker
                    label="Pain during movement"
                    value={painMove}
                    onChange={setPainMove}
                  />
                  <PainPicker label="Worst in 24h" value={painWorst} onChange={setPainWorst} />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 pt-1">
                  <input
                    value={painType}
                    onChange={(e) => setPainType(e.target.value)}
                    placeholder="Pain type (sharp, dull, ache...)"
                    className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    value={whatWorsens}
                    onChange={(e) => setWhatWorsens(e.target.value)}
                    placeholder="What worsens it"
                    className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    value={whatEases}
                    onChange={(e) => setWhatEases(e.target.value)}
                    placeholder="What eases it"
                    className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              {/* 4. What the athlete says */}
              <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 dark:border-slate-800 dark:bg-slate-900">
                <div className="font-semibold">4. What the athlete says</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <textarea
                    rows={2}
                    value={athSymptoms}
                    onChange={(e) => setAthSymptoms(e.target.value)}
                    placeholder="Symptoms..."
                    className="rounded border border-slate-200 p-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <textarea
                    rows={2}
                    value={dailyEffect}
                    onChange={(e) => setDailyEffect(e.target.value)}
                    placeholder="Daily & sport effect..."
                    className="rounded border border-slate-200 p-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <textarea
                    rows={2}
                    value={prevTx}
                    onChange={(e) => setPrevTx(e.target.value)}
                    placeholder="Previous treatment..."
                    className="rounded border border-slate-200 p-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              {/* 5. Examination (side-by-side Affected vs Other for paired areas) */}
              <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    5. Examination {composerPaired ? `(${composerTargetArea}: side-by-side Affected vs Other)` : ''}
                  </span>
                  <span className="text-[11px] text-slate-400">Leave blank for &ldquo;Not assessed&rdquo;</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    value={swelling}
                    onChange={(e) => setSwelling(e.target.value)}
                    placeholder="Swelling"
                    className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    value={bruising}
                    onChange={(e) => setBruising(e.target.value)}
                    placeholder="Bruising"
                    className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    value={weightBearing}
                    onChange={(e) => setWeightBearing(e.target.value)}
                    placeholder="Weight bearing / gait"
                    className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                {composerPaired ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      value={movAff}
                      onChange={(e) => setMovAff(e.target.value)}
                      placeholder="Movement — Affected side"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={movOther}
                      onChange={(e) => setMovOther(e.target.value)}
                      placeholder="Movement — Other side"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={strAff}
                      onChange={(e) => setStrAff(e.target.value)}
                      placeholder="Strength — Affected side"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={strOther}
                      onChange={(e) => setStrOther(e.target.value)}
                      placeholder="Strength — Other side"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={fnAff}
                      onChange={(e) => setFnAff(e.target.value)}
                      placeholder="Function — Affected side"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={fnOther}
                      onChange={(e) => setFnOther(e.target.value)}
                      placeholder="Function — Other side"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      value={movAff}
                      onChange={(e) => setMovAff(e.target.value)}
                      placeholder="Movement"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={strAff}
                      onChange={(e) => setStrAff(e.target.value)}
                      placeholder="Strength"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={fnAff}
                      onChange={(e) => setFnAff(e.target.value)}
                      placeholder="Function"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                )}

                {/* Named special tests */}
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Named special tests
                  </div>
                  {namedTests.map((nt) => (
                    <div
                      key={nt.id}
                      className="flex items-center justify-between rounded border border-slate-200 px-2.5 py-1 text-[11px] dark:border-slate-700"
                    >
                      <span>
                        <strong>{nt.name}</strong>: Affected {nt.affectedResult || 'Not assessed'}
                        {composerPaired
                          ? ` | Other ${nt.otherResult || 'Not assessed'}`
                          : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setNamedTests((prev) => prev.filter((x) => x.id !== nt.id))
                        }
                        className="text-rose-600 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[1fr_1fr_1fr_auto]">
                    <input
                      value={newTestName}
                      onChange={(e) => setNewTestName(e.target.value)}
                      placeholder="Test name (e.g., Lachman)"
                      className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={newTestAff}
                      onChange={(e) => setNewTestAff(e.target.value)}
                      placeholder={composerPaired ? 'Affected result' : 'Result'}
                      className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                    />
                    {composerPaired && (
                      <input
                        value={newTestOther}
                        onChange={(e) => setNewTestOther(e.target.value)}
                        placeholder="Other side result"
                        className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                      />
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (!newTestName.trim()) return;
                        setNamedTests((prev) => [
                          ...prev,
                          {
                            id: `nt-${Date.now().toString(36)}-${prev.length}`,
                            name: newTestName.trim(),
                            affectedResult: newTestAff.trim() || 'Not assessed',
                            otherResult: composerPaired
                              ? newTestOther.trim() || 'Not assessed'
                              : undefined,
                          },
                        ]);
                        setNewTestName('');
                        setNewTestAff('');
                        setNewTestOther('');
                      }}
                    >
                      Add test
                    </Button>
                  </div>
                </div>
              </div>

              {/* 6. Safety & 7. Evidence & Plan */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 dark:border-slate-800 dark:bg-slate-900">
                  <div className="font-semibold">6. Safety</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      value={safeWarnings}
                      onChange={(e) => setSafeWarnings(e.target.value)}
                      placeholder="Warning signs (comma-separated)"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={allergies}
                      onChange={(e) => setAllergies(e.target.value)}
                      placeholder="Allergies"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={medicines}
                      onChange={(e) => setMedicines(e.target.value)}
                      placeholder="Relevant medicines"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={medHistory}
                      onChange={(e) => setMedHistory(e.target.value)}
                      placeholder="Relevant medical history"
                      className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 dark:border-slate-800 dark:bg-slate-900">
                  <div className="font-semibold">7. Evidence &amp; Plan</div>
                  {medicalCase.files.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {medicalCase.files.map((f) => {
                        const checked = evidenceFileIds.includes(f.id);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() =>
                              setEvidenceFileIds((prev) =>
                                checked ? prev.filter((x) => x !== f.id) : [...prev, f.id]
                              )
                            }
                            className={cn(
                              'rounded border px-2 py-1 text-[11px] cursor-pointer',
                              checked
                                ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                                : 'border-slate-200 dark:border-slate-700'
                            )}
                          >
                            {f.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    <input
                      value={newEvName}
                      onChange={(e) => setNewEvName(e.target.value)}
                      placeholder="Attach new file (e.g., MRI_Knee.pdf)"
                      className="flex-1 rounded border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={newEvType}
                      onChange={(e) => setNewEvType(e.target.value)}
                      placeholder="Type"
                      className="w-28 rounded border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const res = addCaseEvidenceFile(medicalCase.id, newEvName, newEvType);
                        if (res.ok && res.fileId) {
                          setEvidenceFileIds((prev) => [...prev, res.fileId!]);
                          setNewEvName('');
                          showActionToast('Evidence file attached to case', false);
                        }
                      }}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Attach
                    </Button>
                  </div>
                  <textarea
                    rows={2}
                    value={planText}
                    onChange={(e) => setPlanText(e.target.value)}
                    placeholder="Clinical plan..."
                    className="w-full rounded border border-slate-200 p-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleSaveAssessment(true)}
                >
                  Save Draft
                </Button>
                <Button type="button" size="sm" onClick={() => handleSaveAssessment(false)}>
                  <Check className="h-3.5 w-3.5" />
                  Sign &amp; Save Assessment
                </Button>
              </div>
            </div>
          )}

          {/* Assessment List */}
          {assessments.length === 0 ? (
            <div className="py-6 text-center text-slate-500">
              No clinical assessments recorded yet. Click <strong>Add Assessment</strong> to start.
            </div>
          ) : (
            assessments.map((ass) => {
              const targetInj = ass.targetInjuryId
                ? caseFile.injuries.find((i) => i.id === ass.targetInjuryId)
                : undefined;
              const targetPaired =
                ass.targetType === 'Injury' && isPairedBodyArea(targetInj?.bodyArea);
              const withinEditWindow = Boolean(
                ass.signedAt &&
                  !ass.enteredInError &&
                  Math.abs(
                    new Date(demoClock).getTime() - new Date(ass.signedAt).getTime()
                  ) <=
                    15 * 60 * 1000
              );
              const canEditEntry = !ass.enteredInError && (ass.isDraft || withinEditWindow);

              // Find immediate previous non-error assessment chronologically
              const idxInAsc = activeNonErrorAssessments.findIndex((x) => x.id === ass.id);
              const previousAss = idxInAsc > 0 ? activeNonErrorAssessments[idxInAsc - 1] : undefined;

              return (
                <div
                  key={ass.id}
                  className={cn(
                    'rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-slate-900',
                    ass.enteredInError && 'opacity-60'
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {ass.assessedAt.replace('T', ' ')}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {ass.authorName} ({ass.authorRole})
                      </span>
                      {targetInj && (
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-800">
                          #{targetInj.number} {targetInj.side} {targetInj.bodyArea}
                        </span>
                      )}
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                          ass.enteredInError
                            ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            : ass.isDraft
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                        )}
                      >
                        {ass.enteredInError
                          ? 'Entered in error'
                          : ass.isDraft
                          ? 'Draft'
                          : 'Signed'}
                      </span>
                      {!ass.enteredInError && !ass.isDraft && (
                        <span className="text-[10px] text-slate-400">
                          {withinEditWindow ? '(15m edit window active)' : '(Locked — addendum only)'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {previousAss && !ass.enteredInError && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => setCompareIds({ current: ass, previous: previousAss })}
                        >
                          <Columns2 className="h-3 w-3" />
                          Compare with previous
                        </Button>
                      )}
                      {canEditEntry && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => loadAssessmentIntoComposer(ass)}
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </Button>
                      )}
                      {!ass.enteredInError && !ass.isDraft && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => {
                            setAddendumTargetId(ass.id);
                            setAddendumText('');
                          }}
                        >
                          Add Addendum
                        </Button>
                      )}
                      {!ass.enteredInError && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-[11px] text-rose-600"
                          onClick={() => {
                            setErrorTargetId(ass.id);
                            setErrorReason('');
                          }}
                        >
                          <XCircle className="h-3 w-3" />
                          Entered in error
                        </Button>
                      )}
                    </div>
                  </div>

                  {ass.enteredInError && ass.errorReason && (
                    <div className="rounded bg-slate-100 px-2.5 py-1.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      Error reason: {ass.errorReason}
                    </div>
                  )}

                  {/* Summary grid — blank values ALWAYS show "Not assessed" */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
                    <div className="rounded-lg border border-slate-100 p-2 dark:border-slate-800">
                      <div className="font-semibold text-slate-500">Pain</div>
                      <div>
                        Now: <strong>{displayValueOrNotAssessed(ass.pain?.now)}</strong> · Rest:{' '}
                        <strong>{displayValueOrNotAssessed(ass.pain?.atRest)}</strong>
                      </div>
                      <div>
                        Movement: <strong>{displayValueOrNotAssessed(ass.pain?.duringMovement)}</strong> · Worst 24h:{' '}
                        <strong>{displayValueOrNotAssessed(ass.pain?.worst24h)}</strong>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-100 p-2 dark:border-slate-800">
                      <div className="font-semibold text-slate-500">Examination</div>
                      <div>
                        Movement:{' '}
                        <strong>{displayValueOrNotAssessed(ass.examination?.movementAffected)}</strong>
                        {targetPaired &&
                          ` (Other: ${displayValueOrNotAssessed(ass.examination?.movementOther)})`}
                      </div>
                      <div>
                        Strength:{' '}
                        <strong>{displayValueOrNotAssessed(ass.examination?.strengthAffected)}</strong>
                        {targetPaired &&
                          ` (Other: ${displayValueOrNotAssessed(ass.examination?.strengthOther)})`}
                      </div>
                      {ass.examination?.namedTests && ass.examination.namedTests.length > 0 && (
                        <div className="mt-0.5 text-slate-600 dark:text-slate-300">
                          {ass.examination.namedTests
                            .map(
                              (nt) =>
                                `${nt.name}: ${displayValueOrNotAssessed(nt.affectedResult)}${
                                  targetPaired
                                    ? ` vs ${displayValueOrNotAssessed(nt.otherResult)}`
                                    : ''
                                }`
                            )
                            .join(' · ')}
                        </div>
                      )}
                    </div>

                    <div className="rounded-lg border border-slate-100 p-2 dark:border-slate-800">
                      <div className="font-semibold text-slate-500">Plan &amp; Context</div>
                      <div>
                        {ass.planText ? ass.planText : 'Not assessed'}
                      </div>
                      {ass.howItHappened?.mechanism && (
                        <div className="mt-0.5 text-slate-500">
                          {ass.howItHappened.mechanism} · {ass.howItHappened.symptomOnset ?? '—'}
                        </div>
                      )}
                      {ass.evidenceFileIds && ass.evidenceFileIds.length > 0 && (
                        <div className="mt-0.5 text-indigo-600 dark:text-indigo-400">
                          Evidence:{' '}
                          {ass.evidenceFileIds
                            .map((fid) => medicalCase.files.find((f) => f.id === fid)?.name ?? fid)
                            .join(', ')}
                        </div>
                      )}
                    </div>
                  </div>

                  {ass.addenda.map((ad) => (
                    <div
                      key={ad.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800/50"
                    >
                      <strong>
                        Addendum ({ad.authorName}, {ad.createdAt.replace('T', ' ')}):
                      </strong>{' '}
                      {ad.text}
                    </div>
                  ))}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* ADD INJURY DIALOG */}
      <Dialog open={addInjuryOpen} onOpenChange={setAddInjuryOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Another Injury to Case File</DialogTitle>
            <DialogDescription>
              Adds a numbered injury to this same incident record. Pain never defaults to 0.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="font-medium">Body area *</label>
                <select
                  value={newInjArea}
                  onChange={(e) => {
                    const area = e.target.value as BodyAreaFine;
                    setNewInjArea(area);
                    if (!isPairedBodyArea(area)) setNewInjSide('Midline');
                  }}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {BODY_AREAS_FINE.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Side *</label>
                <select
                  value={newInjSide}
                  onChange={(e) => setNewInjSide(e.target.value as BodySide)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {(['Left', 'Right', 'Both', 'Midline'] as const).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Injury type *</label>
                <select
                  value={newInjType}
                  onChange={(e) => setNewInjType(e.target.value as InjuryType)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {INJURY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Onset date *</label>
                <input
                  type="date"
                  max={today}
                  value={newInjOnsetDate}
                  onChange={(e) => setNewInjOnsetDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <input
              value={newInjLocNote}
              onChange={(e) => setNewInjLocNote(e.target.value)}
              placeholder="Exact location note (optional)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />

            <input
              value={newInjComplaint}
              onChange={(e) => setNewInjComplaint(e.target.value)}
              placeholder="Main complaint *"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />

            <PainPicker label="Pain now (optional)" value={newInjPain} onChange={setNewInjPain} />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="font-medium">History *</label>
                <select
                  value={newInjHistory}
                  onChange={(e) => setNewInjHistory(e.target.value as ProblemHistory)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {PROBLEM_HISTORIES.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Link earlier case (optional)</label>
                <select
                  value={newInjRelatedCaseId}
                  onChange={(e) => setNewInjRelatedCaseId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">None linked</option>
                  {earlierCases.map((ec) => (
                    <option key={ec.id} value={ec.id}>
                      {ec.title} ({ec.reportedAt.slice(0, 10)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <textarea
              rows={2}
              value={newInjFindings}
              onChange={(e) => setNewInjFindings(e.target.value)}
              placeholder="Initial findings (optional)"
              className="w-full rounded-lg border border-slate-200 p-2 dark:border-slate-700 dark:bg-slate-800"
            />

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newInjPrimary}
                onChange={(e) => setNewInjPrimary(e.target.checked)}
              />
              <span>Mark this new injury as Primary</span>
            </label>
            {newInjPrimary && (
              <input
                value={newInjPrimaryReason}
                onChange={(e) => setNewInjPrimaryReason(e.target.value)}
                placeholder="Reason for switching Primary injury *"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setAddInjuryOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const res = addInjuryToCaseFile(medicalCase.id, {
                    bodyArea: newInjArea,
                    side: newInjSide,
                    pin: newInjPin,
                    exactLocationNote: newInjLocNote,
                    injuryType: newInjType,
                    onsetDate: newInjOnsetDate,
                    onsetTime: newInjOnsetTime || undefined,
                    mainComplaint: newInjComplaint,
                    painNow: newInjPain,
                    history: newInjHistory,
                    relatedCaseId: newInjRelatedCaseId || undefined,
                    findings: newInjFindings,
                    markAsPrimary: newInjPrimary,
                    primaryChangeReason: newInjPrimaryReason,
                  });
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Could not add injury.');
                    return;
                  }
                  if (res.injuryId) setSelectedInjuryId(res.injuryId);
                  setAddInjuryOpen(false);
                  setNewInjComplaint('');
                  setNewInjFindings('');
                  setNewInjPain(undefined);
                  setNewInjPrimary(false);
                  setNewInjPrimaryReason('');
                  showActionToast('Injury added to case file');
                }}
              >
                Add Injury
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* SET PRIMARY INJURY MODAL */}
      <Dialog
        open={Boolean(setPrimaryTargetId)}
        onOpenChange={(o) => !o && setSetPrimaryTargetId(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Switch Primary Injury</DialogTitle>
            <DialogDescription>
              A reason is required and recorded in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={setPrimaryReason}
              onChange={(e) => setSetPrimaryReason(e.target.value)}
              placeholder="Clinical reason for changing Primary injury *"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setSetPrimaryTargetId(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!setPrimaryTargetId) return;
                  const res = setPrimaryCaseInjury(
                    medicalCase.id,
                    setPrimaryTargetId,
                    setPrimaryReason
                  );
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Reason required');
                    return;
                  }
                  setSetPrimaryTargetId(null);
                  showActionToast('Primary injury updated');
                }}
              >
                Confirm Primary
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* REMOVE INJURY MODAL */}
      <Dialog open={Boolean(removeTargetId)} onOpenChange={(o) => !o && setRemoveTargetId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Remove Injury from Active List</DialogTitle>
            <DialogDescription>
              History is kept. At least one active injury must remain.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={removeReason}
              onChange={(e) => setRemoveReason(e.target.value)}
              placeholder="Reason for removing injury *"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setRemoveTargetId(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  if (!removeTargetId) return;
                  const res = removeCaseInjury(medicalCase.id, removeTargetId, removeReason);
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Could not remove injury.');
                    return;
                  }
                  setRemoveTargetId(null);
                  showActionToast('Injury removed (history preserved)');
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Confirm Remove
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* EDIT ILLNESS DETAILS MODAL */}
      <Dialog open={editIllnessOpen} onOpenChange={setEditIllnessOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Update Illness Details</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium">Body system</label>
              <select
                value={illSysDraft}
                onChange={(e) => setIllSysDraft(e.target.value as IllnessBodySystem)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {ILLNESS_BODY_SYSTEMS.map((sys) => (
                  <option key={sys} value={sys}>
                    {sys}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-medium">Likely cause</label>
              <select
                value={illCauseDraft}
                onChange={(e) => setIllCauseDraft(e.target.value as IllnessLikelyCause)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {ILLNESS_LIKELY_CAUSES.map((lc) => (
                  <option key={lc} value={lc}>
                    {lc}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-medium">Main complaint</label>
              <input
                value={illComplaintDraft}
                onChange={(e) => setIllComplaintDraft(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditIllnessOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const res = updateCaseFileIllness(medicalCase.id, {
                    bodySystem: illSysDraft,
                    likelyCause: illCauseDraft,
                    mainComplaint: illComplaintDraft.trim(),
                  });
                  if (res.ok) {
                    setEditIllnessOpen(false);
                    showActionToast('Illness details updated');
                  }
                }}
              >
                Save
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ASSESSMENT ADDENDUM MODAL */}
      <Dialog
        open={Boolean(addendumTargetId)}
        onOpenChange={(o) => !o && setAddendumTargetId(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Assessment Addendum</DialogTitle>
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
                  if (!addendumTargetId) return;
                  const res = addAssessmentAddendum(
                    medicalCase.id,
                    addendumTargetId,
                    addendumText
                  );
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Text required');
                    return;
                  }
                  setAddendumTargetId(null);
                  showActionToast('Addendum appended');
                }}
              >
                Save Addendum
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ASSESSMENT ENTERED IN ERROR MODAL */}
      <Dialog open={Boolean(errorTargetId)} onOpenChange={(o) => !o && setErrorTargetId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Mark Assessment Entered in Error</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <input
              value={errorReason}
              onChange={(e) => setErrorReason(e.target.value)}
              placeholder="Reason *"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setErrorTargetId(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  if (!errorTargetId) return;
                  const res = markAssessmentEnteredInError(
                    medicalCase.id,
                    errorTargetId,
                    errorReason
                  );
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Reason required');
                    return;
                  }
                  setErrorTargetId(null);
                  showActionToast('Assessment marked entered in error');
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* COMPARE WITH PREVIOUS MODAL */}
      <Dialog open={Boolean(compareIds)} onOpenChange={(o) => !o && setCompareIds(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-indigo-600" />
              Compare Assessments Side-by-Side
            </DialogTitle>
            <DialogDescription>
              Previous ({compareIds?.previous.assessedAt.replace('T', ' ')}) vs Current ({compareIds?.current.assessedAt.replace('T', ' ')})
            </DialogDescription>
          </DialogHeader>
          {compareIds && (
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-2 font-semibold dark:border-slate-700">
                <div>Field</div>
                <div>Previous ({compareIds.previous.assessedAt.slice(0, 10)})</div>
                <div>Selected ({compareIds.current.assessedAt.slice(0, 10)})</div>
              </div>
              {[
                ['Pain now', displayValueOrNotAssessed(compareIds.previous.pain?.now), displayValueOrNotAssessed(compareIds.current.pain?.now)],
                ['Pain at rest', displayValueOrNotAssessed(compareIds.previous.pain?.atRest), displayValueOrNotAssessed(compareIds.current.pain?.atRest)],
                ['Pain during movement', displayValueOrNotAssessed(compareIds.previous.pain?.duringMovement), displayValueOrNotAssessed(compareIds.current.pain?.duringMovement)],
                ['Swelling', displayValueOrNotAssessed(compareIds.previous.examination?.swelling), displayValueOrNotAssessed(compareIds.current.examination?.swelling)],
                ['Movement (Affected)', displayValueOrNotAssessed(compareIds.previous.examination?.movementAffected), displayValueOrNotAssessed(compareIds.current.examination?.movementAffected)],
                ['Movement (Other)', displayValueOrNotAssessed(compareIds.previous.examination?.movementOther), displayValueOrNotAssessed(compareIds.current.examination?.movementOther)],
                ['Strength (Affected)', displayValueOrNotAssessed(compareIds.previous.examination?.strengthAffected), displayValueOrNotAssessed(compareIds.current.examination?.strengthAffected)],
                ['Strength (Other)', displayValueOrNotAssessed(compareIds.previous.examination?.strengthOther), displayValueOrNotAssessed(compareIds.current.examination?.strengthOther)],
                ['Function (Affected)', displayValueOrNotAssessed(compareIds.previous.examination?.functionAffected), displayValueOrNotAssessed(compareIds.current.examination?.functionAffected)],
                ['Plan', displayValueOrNotAssessed(compareIds.previous.planText), displayValueOrNotAssessed(compareIds.current.planText)],
              ].map(([field, prevVal, curVal]) => (
                <div
                  key={field}
                  className="grid grid-cols-3 gap-2 border-b border-slate-100 py-1.5 dark:border-slate-800"
                >
                  <div className="font-medium text-slate-500">{field}</div>
                  <div>{prevVal}</div>
                  <div className="font-medium text-slate-900 dark:text-slate-100">{curVal}</div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
