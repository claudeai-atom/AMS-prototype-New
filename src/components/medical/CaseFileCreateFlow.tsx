import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Plus,
  ShieldAlert,
  Star,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ILLNESS_BODY_SYSTEMS,
  ILLNESS_LIKELY_CAUSES,
  INJURY_TYPES,
  PROBLEM_HISTORIES,
  getVisibleEarlierCasesForClinician,
  getVisibleLinkedSessionsForCase,
  isPairedBodyArea,
} from '../../lib/caseRules';
import { computeAthleteLoadMetrics, computeAttendanceMetrics } from '../../lib/monitoring';
import { getPublicSessions } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { cn, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type {
  AttendanceStatus,
  BodyAreaFine,
  BodySide,
  CaseIllnessRecord,
  CaseInjuryItem,
  IllnessBodySystem,
  IllnessLikelyCause,
  InjuryType,
  MedicalCase,
  PainValue,
  ProblemHistory,
} from '../../types/ams';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { ClinicalBodyMap } from './BodyMap';

const ILLNESS_SYMPTOM_PRESETS = [
  'Feverish',
  'Sore throat',
  'Dry cough',
  'Fatigue',
  'Headache',
  'Nausea / GI upset',
  'Dizziness',
  'Myalgia / body aches',
];

function createBlankInjury(
  num: number,
  isPrimary: boolean,
  defaultOnsetDate: string,
  defaultArea: BodyAreaFine = 'Unspecified',
  defaultSide: BodySide = 'Midline'
): CaseInjuryItem {
  return {
    id: `inj-draft-${num}-${Date.now().toString(36)}`,
    number: num,
    isPrimary,
    bodyArea: defaultArea,
    side: defaultSide,
    injuryType: 'Not yet known',
    onsetDate: defaultOnsetDate,
    mainComplaint: '',
    painNow: undefined, // Never defaults to 0
    history: 'New',
  };
}

function mapLegacyAreaToFine(c: MedicalCase): BodyAreaFine {
  switch (c.bodyArea) {
    case 'Head / Neck':
      return c.isHeadKnock ? 'Head' : 'Neck';
    case 'Shoulder':
      return 'Shoulder';
    case 'Upper Back / Chest':
      return 'Upper back';
    case 'Elbow / Forearm':
      return 'Elbow';
    case 'Wrist / Hand':
      return 'Wrist';
    case 'Lower Back / Core':
      return 'Lower back or pelvis';
    case 'Hip / Groin':
      return 'Hip or groin';
    case 'Thigh / Hamstring':
      return 'Thigh';
    case 'Knee':
      return 'Knee';
    case 'Lower Leg / Calf':
      return 'Lower leg';
    case 'Ankle / Foot':
      return 'Ankle';
    default:
      return 'Unspecified';
  }
}

export function CaseFileCreateFlow({
  medicalCase,
  onDone,
  onCancel,
}: {
  medicalCase: MedicalCase;
  onDone: () => void;
  onCancel: () => void;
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
    saveCaseFileDraft,
    createCaseFile,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);
  const athlete = athletes.find((a) => a.id === medicalCase.athleteId);
  const roster = rosters.find((r) => r.id === athlete?.rosterId);
  const activeUser = users.find((u) => u.id === activeUserId);
  const defaultOnset = (medicalCase.occurredAt || medicalCase.reportedAt).slice(0, 10);

  const initialProblemType: 'Injury' | 'Illness' =
    medicalCase.caseFile?.problemType ?? medicalCase.reasonCategory;

  const [step, setStep] = useState<1 | 2 | 3>(medicalCase.caseFile?.draftStep ?? 1);
  const [problemType, setProblemType] = useState<'Injury' | 'Illness'>(initialProblemType);
  const [problemTypeChangedReason, setProblemTypeChangedReason] = useState(
    medicalCase.caseFile?.problemTypeChangedReason ?? ''
  );

  const [injuries, setInjuries] = useState<CaseInjuryItem[]>(() => {
    if (medicalCase.caseFile?.injuries && medicalCase.caseFile.injuries.length > 0) {
      return medicalCase.caseFile.injuries;
    }
    const initArea = mapLegacyAreaToFine(medicalCase);
    const initSide: BodySide =
      medicalCase.side === 'Left' || medicalCase.side === 'Right'
        ? medicalCase.side
        : medicalCase.side === 'Central'
        ? 'Midline'
        : isPairedBodyArea(initArea)
        ? 'Left'
        : 'Midline';
    return [createBlankInjury(1, true, defaultOnset, initArea, initSide)];
  });

  const [activeInjuryId, setActiveInjuryId] = useState<string>(
    () => injuries.find((i) => !i.removed && i.isPrimary)?.id ?? injuries[0]?.id ?? ''
  );

  const [illness, setIllness] = useState<CaseIllnessRecord>(() => {
    if (medicalCase.caseFile?.illness) return medicalCase.caseFile.illness;
    return {
      bodySystem: 'Unknown',
      symptoms: [...(medicalCase.symptoms ?? [])],
      onsetDate: defaultOnset,
      onsetTime: medicalCase.occurredAt ? medicalCase.occurredAt.slice(11, 16) : undefined,
      mainComplaint: '',
      history: 'New',
      likelyCause: 'Not yet known',
      painNow: undefined,
    };
  });

  const [customSymptom, setCustomSymptom] = useState('');
  const [clinicalSeverityNote, setClinicalSeverityNote] = useState(
    medicalCase.caseFile?.clinicalSeverityNote ?? ''
  );
  const [removingInjuryId, setRemovingInjuryId] = useState<string | null>(null);
  const [removeReason, setRemoveReason] = useState('');
  const [savedLabel, setSavedLabel] = useState('');

  // Reset form only when switching to a different caseId
  const lastCaseIdRef = useRef(medicalCase.id);
  useEffect(() => {
    if (lastCaseIdRef.current !== medicalCase.id) {
      lastCaseIdRef.current = medicalCase.id;
      setStep(medicalCase.caseFile?.draftStep ?? 1);
      setProblemType(medicalCase.caseFile?.problemType ?? medicalCase.reasonCategory);
      setProblemTypeChangedReason(medicalCase.caseFile?.problemTypeChangedReason ?? '');
    }
  }, [medicalCase.id, medicalCase.caseFile, medicalCase.reasonCategory]);

  // Autosave draft whenever inputs change
  const firstMountRef = useRef(true);
  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      saveCaseFileDraft(medicalCase.id, {
        draftStep: step,
        problemType,
        problemTypeChangedReason: problemTypeChangedReason.trim() || undefined,
        injuries: problemType === 'Injury' ? injuries : [],
        illness: problemType === 'Illness' ? illness : undefined,
        clinicalSeverityNote: clinicalSeverityNote.trim() || undefined,
      });
      setSavedLabel('Draft autosaved');
    }, 250);
    return () => clearTimeout(timer);
  }, [
    step,
    problemType,
    problemTypeChangedReason,
    injuries,
    illness,
    clinicalSeverityNote,
    medicalCase.id,
    saveCaseFileDraft,
  ]);

  const activeInjuries = useMemo(
    () => injuries.filter((i) => !i.removed),
    [injuries]
  );

  const editingInjury =
    activeInjuries.find((i) => i.id === activeInjuryId) ?? activeInjuries[0];

  const visibleLinkedSessions = useMemo(
    () => getVisibleLinkedSessionsForCase(medicalCase, sessions, activeUser, activeRole),
    [medicalCase, sessions, activeUser, activeRole]
  );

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

  const publicSessions = useMemo(() => getPublicSessions(sessions), [sessions]);
  const load28d = useMemo(
    () =>
      athlete
        ? computeAthleteLoadMetrics(athlete.id, publicSessions, demoClock)
        : null,
    [athlete, publicSessions, demoClock]
  );
  const attSummary = useMemo(() => {
    if (!athlete) return null;
    const past = publicSessions.filter(
      (s) =>
        s.date <= today &&
        s.athleteIds.includes(athlete.id) &&
        !s.attendance[athlete.id]?.addedInError &&
        s.explicitState !== 'Cancelled' &&
        s.outcome !== 'Not Conducted'
    );
    return computeAttendanceMetrics(
      past.map((s) => s.attendance[athlete.id]?.status ?? 'Not Marked') as AttendanceStatus[]
    );
  }, [athlete, publicSessions, today]);

  const sortedReports = useMemo(
    () =>
      [...(medicalCase.reports ?? [])].sort((a, b) =>
        a.reportedAt.localeCompare(b.reportedAt)
      ),
    [medicalCase.reports]
  );

  const updateEditingInjury = (partial: Partial<CaseInjuryItem>) => {
    if (!editingInjury) return;
    setInjuries((prev) =>
      prev.map((inj) => (inj.id === editingInjury.id ? { ...inj, ...partial } : inj))
    );
  };

  const handleAddAnotherInjury = () => {
    const nextNum = Math.max(0, ...injuries.map((i) => i.number)) + 1;
    const item = createBlankInjury(nextNum, false, defaultOnset);
    setInjuries((prev) => [...prev, item]);
    setActiveInjuryId(item.id);
  };

  const handleMarkPrimary = (id: string) => {
    setInjuries((prev) =>
      prev.map((inj) => ({ ...inj, isPrimary: inj.id === id && !inj.removed }))
    );
  };

  const confirmRemoveInjury = () => {
    if (!removingInjuryId) return;
    if (activeInjuries.length <= 1) {
      showErrorToast('At least one injury must remain.');
      return;
    }
    if (!removeReason.trim()) {
      showErrorToast('Please provide a reason to remove this injury.');
      return;
    }
    const target = activeInjuries.find((i) => i.id === removingInjuryId);
    const remaining = activeInjuries.filter((i) => i.id !== removingInjuryId);
    const nextPrimaryId = target?.isPrimary ? remaining[0].id : undefined;

    setInjuries((prev) =>
      prev.map((inj) => {
        if (inj.id === removingInjuryId) {
          return {
            ...inj,
            isPrimary: false,
            removed: true,
            removedReason: removeReason.trim(),
            removedAt: demoClock,
          };
        }
        if (nextPrimaryId && inj.id === nextPrimaryId) {
          return { ...inj, isPrimary: true };
        }
        return inj;
      })
    );
    if (activeInjuryId === removingInjuryId) {
      setActiveInjuryId(remaining[0].id);
    }
    setRemovingInjuryId(null);
    setRemoveReason('');
  };

  const validateStep1 = () => {
    if (problemType !== medicalCase.reasonCategory && !problemTypeChangedReason.trim()) {
      showErrorToast('Please explain why the problem type was changed from the report.');
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    if (problemType === 'Injury') {
      if (activeInjuries.length === 0) {
        showErrorToast('Add at least one injury.');
        return false;
      }
      for (const inj of activeInjuries) {
        if (!inj.bodyArea || !inj.side || !inj.injuryType || !inj.onsetDate || !inj.mainComplaint.trim()) {
          showErrorToast(
            `Injury #${inj.number}: complete body area, side, injury type, onset date, and main complaint.`
          );
          return false;
        }
      }
      return true;
    }
    if (!illness.bodySystem || !illness.onsetDate || !illness.mainComplaint.trim()) {
      showErrorToast('Complete body system, onset date, and main complaint for the illness.');
      return false;
    }
    return true;
  };

  const handleFinalize = () => {
    if (!validateStep1() || !validateStep2()) return;
    const res = createCaseFile(medicalCase.id, {
      problemType,
      problemTypeChangedReason: problemTypeChangedReason.trim() || undefined,
      injuries: problemType === 'Injury' ? injuries : [],
      illness: problemType === 'Illness' ? illness : undefined,
      clinicalSeverityNote: clinicalSeverityNote.trim() || undefined,
    });
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not create case file.');
      return;
    }
    showActionToast(`Case file created for ${athlete?.name ?? 'athlete'}`);
    onDone();
  };

  const painChoices: Array<{ label: string; value: PainValue }> = [
    ...Array.from({ length: 11 }, (_, n) => ({ label: String(n), value: n })),
    { label: 'Not assessed', value: 'Not assessed' },
  ];

  return (
    <Card className="border-indigo-200 dark:border-indigo-900">
      <CardHeader className="border-b border-slate-100 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base">
              {medicalCase.caseFile?.status === 'Draft' ? 'Resume Case File Draft' : 'Create Case File'} — {athlete?.name}
            </CardTitle>
            {savedLabel && (
              <span className="text-[11px] text-slate-400">{savedLabel}</span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Adds clinical details to this existing case record (never creates a second case).
          </p>
        </div>

        {/* Stepper */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {[
            { num: 1 as const, label: '1. Check details' },
            { num: 2 as const, label: `2. ${problemType}` },
            { num: 3 as const, label: '3. Review & create' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num === 2 && !validateStep1()) return;
                if (s.num === 3 && (!validateStep1() || !validateStep2())) return;
                setStep(s.num);
              }}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 font-medium cursor-pointer',
                step === s.num
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-5 text-xs">
        {/* STEP 1: CHECK DETAILS */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 dark:border-slate-800 dark:bg-slate-900/40">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Intake Report (Read-only)
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-500">Athlete:</span>{' '}
                    <strong>{athlete?.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Sport / Roster:</span>{' '}
                    <strong>{athlete?.sport} · {roster?.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Reported by:</span>{' '}
                    <strong>{medicalCase.reportedByName} ({medicalCase.reportedByRole})</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Report time:</span>{' '}
                    <strong className="font-mono">{medicalCase.reportedAt.replace('T', ' ')}</strong>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">What they saw or heard</div>
                  <p className="mt-0.5 rounded-lg border border-slate-200 bg-white p-2 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                    {medicalCase.observation || 'No observation recorded.'}
                  </p>
                </div>
                {medicalCase.warningSigns.length > 0 && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span className="capitalize">Warning signs: {medicalCase.warningSigns.join(', ')}</span>
                  </div>
                )}
                {visibleLinkedSessions.length > 0 && (
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Linked sessions</div>
                    <div className="mt-1 space-y-1">
                      {visibleLinkedSessions.map((sess) => (
                        <div key={sess.id} className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900">
                          {sess.title} · {sess.date} ({sess.startTime}–{sess.endTime})
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 dark:border-slate-800 dark:bg-slate-900/40">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Context: Load, Attendance &amp; Earlier Cases
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                    <div className="text-slate-500">28-day load</div>
                    <div className="font-mono text-sm font-semibold">
                      {load28d ? `${Math.round(load28d.total28ActualLoad)} AU` : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                    <div className="text-slate-500">Sessions missed</div>
                    <div className="font-mono text-sm font-semibold">
                      {attSummary ? `${attSummary.missed}` : '0'}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    Earlier cases ({earlierCases.length})
                  </div>
                  {earlierCases.length === 0 ? (
                    <p className="mt-0.5 text-[11px] text-slate-400">No earlier cases recorded.</p>
                  ) : (
                    <div className="mt-1 max-h-28 space-y-1 overflow-y-auto">
                      {earlierCases.map((ec) => (
                        <div key={ec.id} className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900">
                          <span className="font-medium">{ec.title}</span>
                          <span className="ml-1.5 text-slate-500">
                            · {ec.status} · {ec.reportedAt.slice(0, 10)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {sortedReports.length > 0 && (
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Further reports (chronological, {sortedReports.length})
                    </div>
                    <div className="mt-1 max-h-28 space-y-1 overflow-y-auto">
                      {sortedReports.map((rep) => (
                        <div key={rep.id} className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900">
                          <div className="font-mono text-[10px] text-slate-400">
                            {rep.reportedAt.replace('T', ' ')} · {rep.reportedByName} ({rep.reportedByRole})
                          </div>
                          <div>{rep.observation}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Editable Problem Type */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="font-semibold">Problem type *</div>
              <div className="grid grid-cols-2 gap-2 max-w-sm">
                {(['Injury', 'Illness'] as const).map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => setProblemType(pt)}
                    className={cn(
                      'min-h-[44px] rounded-lg border font-semibold cursor-pointer',
                      problemType === pt
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                    )}
                  >
                    {pt}
                  </button>
                ))}
              </div>
              {problemType !== medicalCase.reasonCategory && (
                <div className="space-y-1 pt-1">
                  <label className="font-medium text-amber-800 dark:text-amber-300">
                    Reason for changing problem type from {medicalCase.reasonCategory} *
                  </label>
                  <input
                    value={problemTypeChangedReason}
                    onChange={(e) => setProblemTypeChangedReason(e.target.value)}
                    placeholder="Explain why clinical evaluation changed the problem type..."
                    className="min-h-[44px] w-full rounded-lg border border-amber-300 px-3 dark:border-amber-800 dark:bg-slate-800"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: INJURY OR ILLNESS */}
        {step === 2 && problemType === 'Injury' && editingInjury && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {activeInjuries.map((inj) => (
                  <button
                    key={inj.id}
                    type="button"
                    onClick={() => setActiveInjuryId(inj.id)}
                    className={cn(
                      'inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium cursor-pointer',
                      inj.id === editingInjury.id
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                    )}
                  >
                    <span>#{inj.number}</span>
                    <span>{inj.bodyArea}</span>
                    {inj.isPrimary && (
                      <Star className="h-3 w-3 fill-rose-600 text-rose-600" />
                    )}
                  </button>
                ))}
              </div>
              <Button type="button" size="sm" variant="outline" onClick={handleAddAnotherInjury}>
                <Plus className="h-3.5 w-3.5" />
                Add another injury
              </Button>
            </div>

            <ClinicalBodyMap
              selectedArea={editingInjury.bodyArea}
              selectedSide={editingInjury.side}
              pin={editingInjury.pin}
              exactLocationNote={editingInjury.exactLocationNote}
              onChangeArea={(area, suggestedSide) =>
                updateEditingInjury({
                  bodyArea: area,
                  side: suggestedSide ?? editingInjury.side,
                })
              }
              onChangeSide={(side) => updateEditingInjury({ side })}
              onChangePin={(pin) => updateEditingInjury({ pin })}
              onChangeLocationNote={(exactLocationNote) =>
                updateEditingInjury({ exactLocationNote })
              }
              injuries={injuries}
              activeInjuryId={editingInjury.id}
              onSelectInjury={(id) => setActiveInjuryId(id)}
              onSetPrimaryInjury={handleMarkPrimary}
              onRemoveInjury={(id) => {
                setRemovingInjuryId(id);
                setRemoveReason('');
              }}
            />

            {removingInjuryId && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-2 dark:border-rose-900 dark:bg-rose-950/30">
                <div className="font-semibold text-rose-800 dark:text-rose-200">
                  Remove injury from draft (reason required)
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={removeReason}
                    onChange={(e) => setRemoveReason(e.target.value)}
                    placeholder="Reason for removing..."
                    className="flex-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 dark:border-rose-800 dark:bg-slate-900"
                  />
                  <Button size="sm" variant="destructive" onClick={confirmRemoveInjury}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Confirm Remove
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setRemovingInjuryId(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="font-medium">Injury type *</label>
                <select
                  value={editingInjury.injuryType}
                  onChange={(e) =>
                    updateEditingInjury({ injuryType: e.target.value as InjuryType })
                  }
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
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
                  value={editingInjury.onsetDate}
                  onChange={(e) => updateEditingInjury({ onsetDate: e.target.value })}
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium">Onset time (optional)</label>
                <input
                  type="time"
                  value={editingInjury.onsetTime ?? ''}
                  onChange={(e) =>
                    updateEditingInjury({ onsetTime: e.target.value || undefined })
                  }
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-medium">Main complaint *</label>
              <input
                value={editingInjury.mainComplaint}
                onChange={(e) => updateEditingInjury({ mainComplaint: e.target.value })}
                placeholder="e.g., Sharp posterior thigh pain during high-speed acceleration"
                className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            {/* Pain now (no default value!) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-medium">Pain now (optional, never defaults to 0)</label>
                <span className="font-mono text-[11px] text-slate-500">
                  {editingInjury.painNow === undefined
                    ? 'Not selected'
                    : editingInjury.painNow === 'Not assessed'
                    ? 'Not assessed'
                    : `${editingInjury.painNow}/10`}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {painChoices.map((pc) => {
                  const selected = editingInjury.painNow === pc.value;
                  return (
                    <button
                      key={String(pc.value)}
                      type="button"
                      onClick={() => updateEditingInjury({ painNow: pc.value })}
                      className={cn(
                        'min-h-[40px] min-w-[38px] rounded-lg border px-2.5 text-xs font-medium cursor-pointer',
                        selected
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      )}
                    >
                      {pc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* History & Matching Earlier Cases */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="font-medium">History *</label>
                <select
                  value={editingInjury.history}
                  onChange={(e) =>
                    updateEditingInjury({ history: e.target.value as ProblemHistory })
                  }
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  {PROBLEM_HISTORIES.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Link earlier case (optional, never auto-selected)</label>
                <select
                  value={editingInjury.relatedCaseId ?? ''}
                  onChange={(e) =>
                    updateEditingInjury({ relatedCaseId: e.target.value || undefined })
                  }
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="">None linked</option>
                  {earlierCases.map((ec) => (
                    <option key={ec.id} value={ec.id}>
                      {ec.title} ({ec.reportedAt.slice(0, 10)} · {ec.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-medium">Initial clinical findings (optional)</label>
              <textarea
                rows={2}
                value={editingInjury.findings ?? ''}
                onChange={(e) => updateEditingInjury({ findings: e.target.value })}
                placeholder="Key palpation, swelling, or movement observations..."
                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
        )}

        {/* STEP 2: ILLNESS (NO BODY MAP, NO INJURY FIELDS) */}
        {step === 2 && problemType === 'Illness' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="font-medium">Body system *</label>
                <select
                  value={illness.bodySystem}
                  onChange={(e) =>
                    setIllness((prev) => ({
                      ...prev,
                      bodySystem: e.target.value as IllnessBodySystem,
                    }))
                  }
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  {ILLNESS_BODY_SYSTEMS.map((sys) => (
                    <option key={sys} value={sys}>
                      {sys}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Likely cause (optional)</label>
                <select
                  value={illness.likelyCause}
                  onChange={(e) =>
                    setIllness((prev) => ({
                      ...prev,
                      likelyCause: e.target.value as IllnessLikelyCause,
                    }))
                  }
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  {ILLNESS_LIKELY_CAUSES.map((lc) => (
                    <option key={lc} value={lc}>
                      {lc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-medium">Symptoms</label>
              <div className="flex flex-wrap gap-1.5">
                {ILLNESS_SYMPTOM_PRESETS.map((sym) => {
                  const active = illness.symptoms.includes(sym);
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() =>
                        setIllness((prev) => ({
                          ...prev,
                          symptoms: active
                            ? prev.symptoms.filter((s) => s !== sym)
                            : [...prev.symptoms, sym],
                        }))
                      }
                      className={cn(
                        'min-h-[38px] rounded-lg border px-2.5 text-xs cursor-pointer',
                        active
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                      )}
                    >
                      {sym}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2 pt-1">
                <input
                  value={customSymptom}
                  onChange={(e) => setCustomSymptom(e.target.value)}
                  placeholder="Add custom symptom..."
                  className="min-h-[40px] flex-1 rounded-lg border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-900"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const clean = customSymptom.trim();
                    if (!clean) return;
                    setIllness((prev) => ({
                      ...prev,
                      symptoms: prev.symptoms.includes(clean)
                        ? prev.symptoms
                        : [...prev.symptoms, clean],
                    }));
                    setCustomSymptom('');
                  }}
                >
                  Add
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="font-medium">Onset date *</label>
                <input
                  type="date"
                  max={today}
                  value={illness.onsetDate}
                  onChange={(e) =>
                    setIllness((prev) => ({ ...prev, onsetDate: e.target.value }))
                  }
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium">Onset time (optional)</label>
                <input
                  type="time"
                  value={illness.onsetTime ?? ''}
                  onChange={(e) =>
                    setIllness((prev) => ({
                      ...prev,
                      onsetTime: e.target.value || undefined,
                    }))
                  }
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-medium">Main complaint *</label>
              <input
                value={illness.mainComplaint}
                onChange={(e) =>
                  setIllness((prev) => ({ ...prev, mainComplaint: e.target.value }))
                }
                placeholder="e.g., Feverish, sore throat, dry cough limiting exertion"
                className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="font-medium">History *</label>
                <select
                  value={illness.history}
                  onChange={(e) =>
                    setIllness((prev) => ({
                      ...prev,
                      history: e.target.value as ProblemHistory,
                    }))
                  }
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  {PROBLEM_HISTORIES.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Link earlier case (optional, never auto-selected)</label>
                <select
                  value={illness.relatedCaseId ?? ''}
                  onChange={(e) =>
                    setIllness((prev) => ({
                      ...prev,
                      relatedCaseId: e.target.value || undefined,
                    }))
                  }
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="">None linked</option>
                  {earlierCases.map((ec) => (
                    <option key={ec.id} value={ec.id}>
                      {ec.title} ({ec.reportedAt.slice(0, 10)} · {ec.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-medium">Pain now (optional, never defaults to 0)</label>
              <div className="flex flex-wrap gap-1.5">
                {painChoices.map((pc) => {
                  const selected = illness.painNow === pc.value;
                  return (
                    <button
                      key={String(pc.value)}
                      type="button"
                      onClick={() =>
                        setIllness((prev) => ({ ...prev, painNow: pc.value }))
                      }
                      className={cn(
                        'min-h-[40px] min-w-[38px] rounded-lg border px-2.5 text-xs font-medium cursor-pointer',
                        selected
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      )}
                    >
                      {pc.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: REVIEW & CREATE */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/40">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">Case File Summary ({problemType})</span>
                <span className="text-[11px] text-slate-500">Same case record · {medicalCase.id}</span>
              </div>

              {problemType !== medicalCase.reasonCategory && (
                <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Problem type changed from {medicalCase.reasonCategory} to {problemType}: {problemTypeChangedReason}
                  </span>
                </div>
              )}

              {problemType === 'Injury' ? (
                <div className="space-y-2">
                  {activeInjuries.map((inj) => (
                    <div
                      key={inj.id}
                      className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                    >
                      <div className="flex flex-wrap items-center gap-2 font-semibold">
                        <span>#{inj.number}</span>
                        <span>
                          {inj.side} {inj.bodyArea} · {inj.injuryType}
                        </span>
                        {inj.isPrimary && (
                          <span className="rounded border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-800">
                            Primary
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-slate-600 dark:text-slate-300">
                        Onset {inj.onsetDate}
                        {inj.onsetTime ? ` ${inj.onsetTime}` : ''} · {inj.history} · Pain:{' '}
                        <strong>
                          {inj.painNow === undefined ? 'Not assessed' : inj.painNow}
                        </strong>
                      </div>
                      <div className="mt-0.5 text-slate-800 dark:text-slate-200">
                        {inj.mainComplaint}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1 dark:border-slate-700 dark:bg-slate-900">
                  <div className="font-semibold">
                    {illness.bodySystem} · Likely cause: {illness.likelyCause}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    Onset {illness.onsetDate}
                    {illness.onsetTime ? ` ${illness.onsetTime}` : ''} · {illness.history} · Pain:{' '}
                    <strong>
                      {illness.painNow === undefined ? 'Not assessed' : illness.painNow}
                    </strong>
                  </div>
                  {illness.symptoms.length > 0 && (
                    <div>Symptoms: {illness.symptoms.join(', ')}</div>
                  )}
                  <div>{illness.mainComplaint}</div>
                </div>
              )}

              <div className="space-y-1 pt-1">
                <label className="font-medium">Clinical severity note (optional)</label>
                <input
                  value={clinicalSeverityNote}
                  onChange={(e) => setClinicalSeverityNote(e.target.value)}
                  placeholder="Short clinical summary of severity..."
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Save Draft &amp; Close
          </Button>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
            )}
            {step < 3 ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (step === 1 && validateStep1()) setStep(2);
                  else if (step === 2 && validateStep2()) setStep(3);
                }}
              >
                Continue
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button type="button" size="sm" onClick={handleFinalize}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Create Case File
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
