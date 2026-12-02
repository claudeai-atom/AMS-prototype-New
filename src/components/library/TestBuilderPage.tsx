import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Lock,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  canValidateTest,
  type FieldValidationError,
  TEST_TYPE_DEFAULTS,
  validateTestDraft,
} from '../../lib/libraryRules';
import { isStaffRole } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { useAmsStore } from '../../store/useAmsStore';
import {
  LIBRARY_TEST_DOMAINS,
  LIBRARY_TEST_TYPES,
  type LibraryBodyMeasureMethod,
  type LibraryCountingRule,
  type LibraryExtraMeasure,
  type LibraryRatingCriterion,
  type LibraryTest,
  type LibraryTestDirection,
  type LibraryTestDomain,
  type LibraryTestType,
  ROSTER_SPORTS,
  type RosterSport,
} from '../../types/ams';
import { Button } from '../ui/button';
import {
  ConfirmDialog,
  ErrorSummary,
  PageHeader,
  StatusChip,
  Stepper,
  StickyActionBar,
  WhatsThisPopover,
} from './LibraryPrimitives';

const STEPS = [
  { number: 1, name: 'Type & Basics' },
  { number: 2, name: 'Measures' },
  { number: 3, name: 'Instructions & Preview' },
  { number: 4, name: 'Team & Validation' },
  { number: 5, name: 'Review & Ready' },
];

const BODY_METHODS: LibraryBodyMeasureMethod[] = [
  'DEXA',
  'Skinfolds',
  'BIA',
  'Stadiometer / Scale',
  'Tape measure',
];

export function TestBuilderPage({
  editingId,
  initialStep = 1,
  focusField,
  onClose,
}: {
  editingId?: string;
  initialStep?: number;
  focusField?: string;
  onClose: (openDetailTestId?: string) => void;
}) {
  const {
    libraryTests,
    users,
    activeUserId,
    activeRole,
    demoClock,
    librarySaveStatus,
    saveTestDraft,
    saveValidatedTestEdit,
    validateLibraryTest,
    markTestReady,
    createNewTestVersion,
  } = useAmsStore();

  const [draftId, setDraftId] = useState<string | undefined>(editingId);
  const activeTestId = draftId ?? editingId;
  const existing = activeTestId ? libraryTests.find((t) => t.id === activeTestId) : undefined;
  const isAlreadyValidatedOrReady =
    existing && (existing.state === 'Validated' || existing.state === 'Ready');
  const hasResults = Boolean(existing?.hasResults);
  const [step, setStep] = useState<number>(initialStep ?? existing?.draftStep ?? 1);

  // Track which fields the user explicitly touched so "Default" auto-fill never overwrites typed fields
  const touchedRef = useRef<Set<string>>(new Set());

  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState<LibraryTestType>(existing?.type ?? 'Distance or height');
  const [quality, setQuality] = useState(existing?.quality ?? '');
  const [domain, setDomain] = useState<LibraryTestDomain>(
    existing?.type === 'Body measure'
      ? 'Body composition'
      : existing?.domain ?? TEST_TYPE_DEFAULTS[existing?.type ?? 'Distance or height'].domain
  );
  const [sports, setSports] = useState<RosterSport[]>(existing?.sports ?? []);

  const [mainMeasureName, setMainMeasureName] = useState(existing?.mainMeasureName ?? '');
  const [unit, setUnit] = useState(
    existing?.unit ?? TEST_TYPE_DEFAULTS[existing?.type ?? 'Distance or height'].unit
  );
  const [direction, setDirection] = useState<LibraryTestDirection>(
    existing?.direction ?? TEST_TYPE_DEFAULTS[existing?.type ?? 'Distance or height'].direction
  );
  const [decimals, setDecimals] = useState<0 | 1 | 2 | 3>(
    existing?.decimals ?? TEST_TYPE_DEFAULTS[existing?.type ?? 'Distance or height'].decimals
  );
  const [attempts, setAttempts] = useState<number>(
    existing?.attempts ?? TEST_TYPE_DEFAULTS[existing?.type ?? 'Distance or height'].attempts
  );
  const [countingRule, setCountingRule] = useState<LibraryCountingRule>(
    existing?.countingRule ??
      TEST_TYPE_DEFAULTS[existing?.type ?? 'Distance or height'].countingRule
  );
  const [validMin, setValidMin] = useState<string>(
    existing?.validMin !== undefined ? String(existing.validMin) : ''
  );
  const [validMax, setValidMax] = useState<string>(
    existing?.validMax !== undefined ? String(existing.validMax) : ''
  );

  const [bodyMeasureMethod, setBodyMeasureMethod] = useState<LibraryBodyMeasureMethod | ''>(
    existing?.bodyMeasureMethod ?? ''
  );
  const [ratingLevels, setRatingLevels] = useState<number>(existing?.ratingConfig?.levels ?? 5);
  const [ratingCriteria, setRatingCriteria] = useState<LibraryRatingCriterion[]>(
    existing?.ratingConfig?.criteria ?? [
      {
        id: 'crit-1',
        name: 'Execution quality',
        lowestDesc: 'Major technical breakdown',
        middleDesc: 'Consistent with minor compensations',
        highestDesc: 'Crisp, controlled execution throughout',
      },
    ]
  );

  const [sides, setSides] = useState<'None' | 'Left & Right'>(existing?.sides ?? 'None');
  const [calculationType, setCalculationType] = useState<LibraryTest['calculationType']>(
    existing?.calculationType ?? 'None'
  );
  const [extraMeasures, setExtraMeasures] = useState<LibraryExtraMeasure[]>(
    existing?.extraMeasures ?? []
  );

  const [instructions, setInstructions] = useState(existing?.instructions ?? '');
  const [protocol, setProtocol] = useState(existing?.protocol ?? '');
  const [safety, setSafety] = useState(existing?.safety ?? '');
  const [equipment, setEquipment] = useState(existing?.equipment ?? '');
  const [conditions, setConditions] = useState(existing?.conditions ?? '');
  const [ageMin, setAgeMin] = useState(existing?.ageMin !== undefined ? String(existing.ageMin) : '');
  const [ageMax, setAgeMax] = useState(existing?.ageMax !== undefined ? String(existing.ageMax) : '');

  const [collaboratorIds, setCollaboratorIds] = useState<string[]>(
    existing?.collaboratorIds ?? [activeUserId]
  );
  const [validatorId, setValidatorId] = useState<string>(existing?.validatorId ?? '');

  // Collapsed "More settings: N filled"
  const [moreMeasuresOpen, setMoreMeasuresOpen] = useState(false);
  const [moreInstrOpen, setMoreInstrOpen] = useState(false);

  const [errors, setErrors] = useState<FieldValidationError[]>([]);
  const [confirmClearValOpen, setConfirmClearValOpen] = useState(false);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionComparable, setVersionComparable] = useState(true);
  const [versionReason, setVersionReason] = useState('');

  const staffUsers = useMemo(
    () => users.filter((u) => u.roles.some((r) => isStaffRole(r))),
    [users]
  );

  const moreMeasuresFilledCount =
    (sides !== 'None' ? 1 : 0) +
    (calculationType !== 'None' ? 1 : 0) +
    extraMeasures.length +
    (mainMeasureName.trim() ? 1 : 0) +
    (validMin !== '' || validMax !== '' ? 1 : 0);

  const moreInstrFilledCount =
    (protocol.trim() ? 1 : 0) +
    (safety.trim() ? 1 : 0) +
    (equipment.trim() ? 1 : 0) +
    (conditions.trim() ? 1 : 0) +
    (ageMin !== '' || ageMax !== '' ? 1 : 0);

  const buildPayload = (): Partial<LibraryTest> => ({
    name: name.trim(),
    type,
    quality: quality.trim(),
    domain: type === 'Body measure' ? 'Body composition' : domain,
    sports,
    mainMeasureName: mainMeasureName.trim() || undefined,
    unit: type === 'Rating' ? 'scale' : unit.trim(),
    direction,
    decimals,
    attempts,
    countingRule,
    validMin: validMin !== '' && Number.isFinite(Number(validMin)) ? Number(validMin) : undefined,
    validMax: validMax !== '' && Number.isFinite(Number(validMax)) ? Number(validMax) : undefined,
    bodyMeasureMethod:
      (type === 'Body measure' || domain === 'Body composition') && bodyMeasureMethod
        ? bodyMeasureMethod
        : undefined,
    ratingConfig:
      type === 'Rating'
        ? { levels: ratingLevels, criteria: ratingCriteria }
        : undefined,
    sides,
    calculationType,
    extraMeasures,
    instructions: instructions.trim(),
    protocol: protocol.trim() || undefined,
    safety: safety.trim() || undefined,
    equipment: equipment.trim() || undefined,
    conditions: conditions.trim() || undefined,
    ageMin: ageMin !== '' && Number.isFinite(Number(ageMin)) ? Number(ageMin) : undefined,
    ageMax: ageMax !== '' && Number.isFinite(Number(ageMax)) ? Number(ageMax) : undefined,
    collaboratorIds,
    validatorId: validatorId || undefined,
  });

  const fieldError = (fieldId: string) =>
    errors.find((e) => e.field === fieldId)?.message;

  useEffect(() => {
    if (!focusField) return;
    if (['test-valid-min', 'test-main-measure'].includes(focusField) || focusField.startsWith('extra-measure-')) {
      setMoreMeasuresOpen(true);
    }
    if (['test-age-min'].includes(focusField)) {
      setMoreInstrOpen(true);
    }
    const timer = window.setTimeout(() => {
      const el = document.getElementById(focusField);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [focusField]);

  // Apply starting defaults when changing type, without overwriting user-typed fields
  const handleTypeChange = (nextType: LibraryTestType) => {
    setType(nextType);
    const def = TEST_TYPE_DEFAULTS[nextType];
    if (!touchedRef.current.has('unit')) setUnit(def.unit);
    if (!touchedRef.current.has('direction')) setDirection(def.direction);
    if (!touchedRef.current.has('decimals')) setDecimals(def.decimals);
    if (!touchedRef.current.has('attempts')) setAttempts(def.attempts);
    if (!touchedRef.current.has('countingRule')) setCountingRule(def.countingRule);
    if (nextType === 'Body measure') {
      setDomain('Body composition');
    } else if (!touchedRef.current.has('domain')) {
      setDomain(def.domain);
    }
  };

  const persistNow = (targetStep: number): string | undefined => {
    if (isAlreadyValidatedOrReady && existing) {
      const payload = buildPayload();
      const keyChanged =
        payload.type !== existing.type ||
        payload.unit !== existing.unit ||
        payload.direction !== existing.direction ||
        payload.decimals !== existing.decimals ||
        payload.attempts !== existing.attempts ||
        payload.countingRule !== existing.countingRule ||
        payload.sides !== existing.sides ||
        payload.calculationType !== existing.calculationType;

      if (keyChanged && !hasResults) {
        setConfirmClearValOpen(true);
        return undefined;
      }
      const res = saveValidatedTestEdit(existing.id, payload);
      if (!res.ok) {
        showErrorToast(res.error ?? 'Could not save changes');
        return undefined;
      }
      return existing.id;
    }

    const res = saveTestDraft(buildPayload(), draftId, targetStep as 1 | 2 | 3 | 4 | 5);
    if (!res.ok || !res.testId) {
      showErrorToast(res.error ?? 'Could not save draft');
      return undefined;
    }
    setDraftId(res.testId);
    return res.testId;
  };

  const validateCurrentStep = (targetStep: number): boolean => {
    const payload = buildPayload();
    const allErrs = validateTestDraft(payload, libraryTests, draftId);
    let stepErrs: FieldValidationError[] = [];
    if (targetStep === 1) {
      stepErrs = allErrs.filter((e) =>
        ['test-name', 'test-type', 'test-quality'].includes(e.field)
      );
    } else if (targetStep === 2) {
      stepErrs = allErrs.filter((e) => !['test-name', 'test-type', 'test-quality'].includes(e.field));
    } else if (targetStep === 3) {
      if (!instructions.trim()) {
        stepErrs.push({
          field: 'test-instructions',
          label: 'Instructions',
          message: 'Enter brief instructions so testers know how to run the test.',
        });
      }
    } else if (targetStep >= 4) {
      stepErrs = [...allErrs];
      if (!instructions.trim()) {
        stepErrs.push({
          field: 'test-instructions',
          label: 'Instructions',
          message: 'Instructions are required before validating.',
        });
      }
    }
    setErrors(stepErrs);
    return stepErrs.length === 0;
  };

  const goStep = (nextStep: number) => {
    if (nextStep > step && !validateCurrentStep(step)) return;
    setErrors([]);
    const savedId = persistNow(nextStep);
    if (savedId || !isAlreadyValidatedOrReady) {
      setStep(nextStep);
    }
  };

  const handleSaveDraftAndOpenDetail = () => {
    const allErrs = validateTestDraft(buildPayload(), libraryTests, draftId);
    setErrors(allErrs);
    if (allErrs.length > 0) {
      if (allErrs.some((e) => e.field === 'test-valid-min' || e.field === 'test-main-measure' || e.field.startsWith('extra-measure-'))) {
        setMoreMeasuresOpen(true);
      }
      if (allErrs.some((e) => e.field === 'test-age-min')) {
        setMoreInstrOpen(true);
      }
      showErrorToast(allErrs[0].message);
      return;
    }
    const savedId = persistNow(step);
    if (savedId) {
      showActionToast('Test draft saved');
      onClose(savedId);
    }
  };

  const currentTest = libraryTests.find((t) => t.id === (draftId ?? editingId));
  const isValidated = currentTest?.state === 'Validated';
  const isReady = currentTest?.state === 'Ready';

  const handleValidate = () => {
    if (!validateCurrentStep(4)) return;
    const savedId = persistNow(4);
    if (!savedId) return;
    const res = validateLibraryTest(savedId);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not validate test');
      return;
    }
    const updated = useAmsStore.getState().libraryTests.find((t) => t.id === savedId);
    showActionToast(updated?.selfValidated ? 'Validated by creator' : 'Test validated');
    setStep(5);
  };

  const handleMarkReady = () => {
    const id = draftId ?? editingId;
    if (!id) return;
    const res = markTestReady(id);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not mark Ready');
      return;
    }
    showActionToast('Test marked Ready and available for batteries');
    onClose(id);
  };

  return (
    <div className="space-y-4 pb-10">
      <PageHeader
        title={existing ? `Edit Test · ${existing.name}` : 'Create Test'}
        subtitle={
          existing?.copiedFromName
            ? `Copied from "${existing.copiedFromName}". Complete details and validate before marking Ready.`
            : 'Build a simple one-measure test in under a minute, or expand More settings for advanced options.'
        }
        backLabel="Back to Tests"
        onBack={onClose}
        actions={
          <div className="flex items-center gap-2">
            {currentTest?.state === 'Draft' && <StatusChip label="Draft" tone="amber" />}
            {isValidated && (
              <StatusChip
                label={currentTest?.selfValidated ? 'Validated by creator' : 'Validated'}
                tone="indigo"
              />
            )}
            {isReady && <StatusChip label="Ready" tone="emerald" />}
          </div>
        }
      />

      {hasResults && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              This test already has recorded results. Measurement settings are locked so past results stay valid.
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setVersionComparable(true);
              setVersionReason('');
              setVersionModalOpen(true);
            }}
          >
            Start new version
          </Button>
        </div>
      )}

      <Stepper
        steps={STEPS}
        currentStep={step}
        onSelectStep={(n) => {
          if (n <= step || validateCurrentStep(step)) {
            setErrors([]);
            persistNow(n);
            setStep(n);
          }
        }}
      />

      <ErrorSummary errors={errors} />

      {/* STEP 1: TYPE & BASICS */}
      {step === 1 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="test-name" className="font-medium text-slate-800 dark:text-slate-200">
                Test name * (2–100 chars, unique)
              </label>
              <input
                id="test-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., 20m Sprint (Timing Gates)"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              {fieldError('test-name') && (
                <div className="text-[11px] text-rose-600 dark:text-rose-400">
                  {fieldError('test-name')}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="test-type" className="font-medium text-slate-800 dark:text-slate-200">
                Test type *
              </label>
              <select
                id="test-type"
                disabled={hasResults}
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as LibraryTestType)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
              >
                {LIBRARY_TEST_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              {fieldError('test-type') && (
                <div className="text-[11px] text-rose-600 dark:text-rose-400">
                  {fieldError('test-type')}
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Sparkles className="h-3 w-3 text-indigo-500" />
                <span>
                  Starting values: {TEST_TYPE_DEFAULTS[type].unit} ·{' '}
                  {TEST_TYPE_DEFAULTS[type].direction} · {TEST_TYPE_DEFAULTS[type].attempts}{' '}
                  attempt(s) ({TEST_TYPE_DEFAULTS[type].countingRule}). Typed fields are kept.
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="test-quality" className="font-medium text-slate-800 dark:text-slate-200">
                Quality measured *
              </label>
              <input
                id="test-quality"
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
                placeholder="e.g., Acceleration speed, Lower-body power"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              {fieldError('test-quality') && (
                <div className="text-[11px] text-rose-600 dark:text-rose-400">
                  {fieldError('test-quality')}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="test-domain" className="font-medium text-slate-800 dark:text-slate-200">
                Domain * {type === 'Body measure' ? '(automatic for Body measure)' : ''}
              </label>
              <select
                id="test-domain"
                disabled={type === 'Body measure'}
                value={type === 'Body measure' ? 'Body composition' : domain}
                onChange={(e) => {
                  touchedRef.current.add('domain');
                  setDomain(e.target.value as LibraryTestDomain);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800"
              >
                {LIBRARY_TEST_DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-medium text-slate-800 dark:text-slate-200">
              Sports (leave unchecked for all sports)
            </div>
            <div className="flex flex-wrap gap-2">
              {ROSTER_SPORTS.map((sp) => {
                const checked = sports.includes(sp);
                return (
                  <label
                    key={sp}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs cursor-pointer dark:border-slate-700 dark:bg-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSports((prev) =>
                          checked ? prev.filter((s) => s !== sp) : [...prev, sp]
                        )
                      }
                    />
                    <span>{sp}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: MEASURES */}
      {step === 2 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5 text-xs dark:border-slate-800 dark:bg-slate-900">
          {(domain === 'Body composition' || type === 'Body measure') && (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3.5 space-y-2 dark:border-indigo-800 dark:bg-indigo-950/40">
              <label
                htmlFor="test-body-method"
                className="block font-semibold text-indigo-950 dark:text-indigo-100"
              >
                Body composition method * (required for Body composition domain)
              </label>
              <select
                id="test-body-method"
                value={bodyMeasureMethod}
                onChange={(e) => setBodyMeasureMethod(e.target.value as LibraryBodyMeasureMethod)}
                className="w-full max-w-xs rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs dark:border-indigo-700 dark:bg-slate-900"
              >
                <option value="">Select method…</option>
                {BODY_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              {fieldError('test-body-method') && (
                <div className="text-[11px] text-rose-600 dark:text-rose-400">
                  {fieldError('test-body-method')}
                </div>
              )}
            </div>
          )}

          {type === 'Rating' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="test-rating-levels"
                    className="font-medium text-slate-800 dark:text-slate-200"
                  >
                    Scale levels * (whole number 3 to 10)
                  </label>
                  <input
                    id="test-rating-levels"
                    type="number"
                    min={3}
                    max={10}
                    step={1}
                    value={ratingLevels}
                    onChange={(e) => setRatingLevels(Number(e.target.value))}
                    className="w-32 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                  {fieldError('test-rating-levels') && (
                    <div className="text-[11px] text-rose-600 dark:text-rose-400">
                      {fieldError('test-rating-levels')}
                    </div>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label className="font-medium text-slate-800 dark:text-slate-200">
                    Direction
                  </label>
                  <select
                    value={direction}
                    onChange={(e) => {
                      touchedRef.current.add('direction');
                      setDirection(e.target.value as LibraryTestDirection);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="Higher is better">Higher is better</option>
                    <option value="Lower is better">Lower is better</option>
                    <option value="No direction">No direction</option>
                  </select>
                </div>
              </div>

              <div id="test-rating-criteria" className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Rating criteria ({ratingCriteria.length} / 20)
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={ratingCriteria.length >= 20}
                    onClick={() =>
                      setRatingCriteria((prev) => [
                        ...prev,
                        {
                          id: `crit-${Date.now()}`,
                          name: '',
                          lowestDesc: '',
                          middleDesc: '',
                          highestDesc: '',
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add criterion
                  </Button>
                </div>

                {ratingCriteria.map((crit, idx) => (
                  <div
                    key={crit.id}
                    id={`test-rating-criterion-${idx}`}
                    className="rounded-lg border border-slate-200 p-3 space-y-2.5 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        value={crit.name}
                        onChange={(e) =>
                          setRatingCriteria((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c))
                          )
                        }
                        placeholder={`Criterion ${idx + 1} name *`}
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
                      />
                      {ratingCriteria.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setRatingCriteria((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          aria-label={`Remove criterion ${idx + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        value={crit.lowestDesc}
                        onChange={(e) =>
                          setRatingCriteria((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, lowestDesc: e.target.value } : c
                            )
                          )
                        }
                        placeholder="Level 1 (lowest) *"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                      <input
                        value={crit.middleDesc}
                        onChange={(e) =>
                          setRatingCriteria((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, middleDesc: e.target.value } : c
                            )
                          )
                        }
                        placeholder={`Middle level (${Math.ceil(ratingLevels / 2)}) *`}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                      <input
                        value={crit.highestDesc}
                        onChange={(e) =>
                          setRatingCriteria((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, highestDesc: e.target.value } : c
                            )
                          )
                        }
                        placeholder={`Level ${ratingLevels} (highest) *`}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <label htmlFor="test-unit" className="font-medium text-slate-800 dark:text-slate-200">
                  Unit * (e.g. cm, s, kg, reps)
                </label>
                <input
                  id="test-unit"
                  disabled={hasResults}
                  value={unit}
                  onChange={(e) => {
                    touchedRef.current.add('unit');
                    setUnit(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                />
                {fieldError('test-unit') && (
                  <div className="text-[11px] text-rose-600 dark:text-rose-400">
                    {fieldError('test-unit')}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="test-direction"
                  className="font-medium text-slate-800 dark:text-slate-200"
                >
                  Better direction *
                </label>
                <select
                  id="test-direction"
                  disabled={hasResults}
                  value={direction}
                  onChange={(e) => {
                    touchedRef.current.add('direction');
                    setDirection(e.target.value as LibraryTestDirection);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="Higher is better">Higher is better</option>
                  <option value="Lower is better">Lower is better</option>
                  <option value="No direction">No direction</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="test-decimals"
                  className="font-medium text-slate-800 dark:text-slate-200"
                >
                  Decimal places (0–3)
                </label>
                <select
                  id="test-decimals"
                  disabled={hasResults}
                  value={decimals}
                  onChange={(e) => {
                    touchedRef.current.add('decimals');
                    setDecimals(Number(e.target.value) as 0 | 1 | 2 | 3);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                >
                  {[0, 1, 2, 3].map((d) => (
                    <option key={d} value={d}>
                      {d} decimal{d === 1 ? '' : 's'}
                    </option>
                  ))}
                </select>
                {fieldError('test-decimals') && (
                  <div className="text-[11px] text-rose-600 dark:text-rose-400">
                    {fieldError('test-decimals')}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="test-attempts"
                  className="font-medium text-slate-800 dark:text-slate-200"
                >
                  Attempts * (1–20)
                </label>
                <input
                  id="test-attempts"
                  type="number"
                  min={1}
                  max={20}
                  step={1}
                  disabled={hasResults}
                  value={attempts}
                  onChange={(e) => {
                    touchedRef.current.add('attempts');
                    setAttempts(Number(e.target.value));
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono tabular-nums disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                />
                {fieldError('test-attempts') && (
                  <div className="text-[11px] text-rose-600 dark:text-rose-400">
                    {fieldError('test-attempts')}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="test-counting"
                  className="font-medium text-slate-800 dark:text-slate-200"
                >
                  Counting rule *
                </label>
                <select
                  id="test-counting"
                  disabled={hasResults}
                  value={countingRule}
                  onChange={(e) => {
                    touchedRef.current.add('countingRule');
                    setCountingRule(e.target.value as LibraryCountingRule);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="Best">Best</option>
                  <option value="Last">Last</option>
                  <option value="Average">Mean</option>
                  <option value="Median">Median</option>
                  <option value="Sum">Sum</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label htmlFor="test-valid-min" className="font-medium text-slate-800 dark:text-slate-200">
                    Valid min (opt.)
                  </label>
                  <input
                    id="test-valid-min"
                    type="number"
                    step="any"
                    value={validMin}
                    onChange={(e) => setValidMin(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="test-valid-max" className="font-medium text-slate-800 dark:text-slate-200">
                    Valid max (opt.)
                  </label>
                  <input
                    id="test-valid-max"
                    type="number"
                    step="any"
                    value={validMax}
                    onChange={(e) => setValidMax(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                {fieldError('test-valid-min') && (
                  <div className="col-span-2 text-[11px] text-rose-600 dark:text-rose-400">
                    {fieldError('test-valid-min')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Collapsed More settings: N filled */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMoreMeasuresOpen((o) => !o)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {moreMeasuresOpen ? (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-500" />
                )}
                <span>More settings: {moreMeasuresFilledCount} filled</span>
              </span>
              <span className="text-[11px] text-slate-500">
                Main measure name, sides, calculations, extra measures
              </span>
            </button>

            {moreMeasuresOpen && (
              <div className="border-t border-slate-200 p-3.5 space-y-4 dark:border-slate-800">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1 sm:col-span-3">
                    <label htmlFor="test-main-measure" className="font-medium">
                      Main measure name {extraMeasures.length >= 1 ? '* (required with 2+ measures)' : '(optional)'}
                    </label>
                    <input
                      id="test-main-measure"
                      value={mainMeasureName}
                      onChange={(e) => setMainMeasureName(e.target.value)}
                      placeholder="e.g., Jump height"
                      className="w-full max-w-sm rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    {fieldError('test-main-measure') && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400">
                        {fieldError('test-main-measure')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="font-medium">Sides</label>
                    <select
                      disabled={hasResults}
                      value={sides}
                      onChange={(e) => setSides(e.target.value as 'None' | 'Left & Right')}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="None">None (single reading)</option>
                      <option value="Left & Right">Left &amp; Right</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Built-in calculation</label>
                    <select
                      disabled={hasResults}
                      value={calculationType}
                      onChange={(e) =>
                        setCalculationType(e.target.value as LibraryTest['calculationType'])
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="None">None</option>
                      <option value="Sum">Sum</option>
                      <option value="Waist-to-hip ratio">Waist-to-hip ratio</option>
                      <option value="Fat mass & FFM">Fat mass &amp; FFM</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Extra measures ({extraMeasures.length})</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setExtraMeasures((prev) => [
                          ...prev,
                          {
                            id: `em-${Date.now()}`,
                            name: '',
                            unit: unit || 'pts',
                            direction: 'Higher is better',
                            decimals: 1,
                          },
                        ])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add extra measure
                    </Button>
                  </div>
                  {extraMeasures.map((em, idx) => (
                    <div
                      key={em.id}
                      id={`extra-measure-${idx}`}
                      className="grid grid-cols-1 gap-2 sm:grid-cols-5 items-center rounded-lg border border-slate-200 p-2 dark:border-slate-800"
                    >
                      <input
                        value={em.name}
                        onChange={(e) =>
                          setExtraMeasures((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                          )
                        }
                        placeholder="Measure name *"
                        className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                      />
                      <input
                        value={em.unit}
                        onChange={(e) =>
                          setExtraMeasures((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x))
                          )
                        }
                        placeholder="Unit *"
                        className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                      />
                      <select
                        value={em.direction}
                        onChange={(e) =>
                          setExtraMeasures((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, direction: e.target.value as LibraryTestDirection }
                                : x
                            )
                          )
                        }
                        className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="Higher is better">Higher is better</option>
                        <option value="Lower is better">Lower is better</option>
                        <option value="No direction">No direction</option>
                      </select>
                      <input
                        type="number"
                        value={em.decimals}
                        min={0}
                        max={3}
                        onChange={(e) =>
                          setExtraMeasures((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, decimals: Number(e.target.value) } : x
                            )
                          )
                        }
                        placeholder="Decimals"
                        className="rounded border border-slate-200 px-2 py-1 font-mono dark:border-slate-700 dark:bg-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setExtraMeasures((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="justify-self-end rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        aria-label="Remove extra measure"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: INSTRUCTIONS & PREVIEW */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="space-y-1.5">
              <label
                htmlFor="test-instructions"
                className="font-medium text-slate-800 dark:text-slate-200"
              >
                Instructions * (required to validate)
              </label>
              <textarea
                id="test-instructions"
                rows={4}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Write step-by-step tester instructions, warm-up rules, and trial termination criteria..."
                className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              {fieldError('test-instructions') && (
                <div className="text-[11px] text-rose-600 dark:text-rose-400">
                  {fieldError('test-instructions')}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMoreInstrOpen((o) => !o)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {moreInstrOpen ? (
                    <ChevronDown className="h-4 w-4 text-slate-500" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-500" />
                  )}
                  <span>More settings: {moreInstrFilledCount} filled</span>
                </span>
                <span className="text-[11px] text-slate-500">
                  Protocol, safety, equipment, conditions, age range
                </span>
              </button>

              {moreInstrOpen && (
                <div className="border-t border-slate-200 p-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 dark:border-slate-800">
                  <div className="space-y-1">
                    <label className="font-medium">Equipment</label>
                    <input
                      value={equipment}
                      onChange={(e) => setEquipment(e.target.value)}
                      placeholder="e.g., Force plate, timing gates"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Conditions</label>
                    <input
                      value={conditions}
                      onChange={(e) => setConditions(e.target.value)}
                      placeholder="e.g., Indoor, standard footwear"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Protocol reference</label>
                    <input
                      value={protocol}
                      onChange={(e) => setProtocol(e.target.value)}
                      placeholder="Optional protocol citation"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Safety note</label>
                    <input
                      value={safety}
                      onChange={(e) => setSafety(e.target.value)}
                      placeholder="Optional safety note"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="test-age-min" className="font-medium">
                      Min age (optional)
                    </label>
                    <input
                      id="test-age-min"
                      type="number"
                      value={ageMin}
                      onChange={(e) => setAgeMin(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                    {fieldError('test-age-min') && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400">
                        {fieldError('test-age-min')}
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Max age (optional)</label>
                    <input
                      type="number"
                      value={ageMax}
                      onChange={(e) => setAgeMax(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sample Entry Row Preview */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Sample entry row preview
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              How staff will enter results for an athlete using these settings:
            </p>
            {type === 'Rating' ? (
              <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  Sample Athlete · {name || 'Untitled Test'}
                </div>
                {ratingCriteria.map((c, idx) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      {c.name || `Criterion ${idx + 1}`}
                    </span>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: Math.min(10, Math.max(3, ratingLevels)) }, (_, n) => (
                        <span
                          key={n}
                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-slate-50 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800"
                        >
                          {n + 1}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div className="font-medium text-slate-900 dark:text-slate-100 min-w-[120px]">
                  Sample Athlete
                </div>
                {sides === 'Left & Right' && (
                  <span className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300">
                    Left / Right
                  </span>
                )}
                {Array.from({ length: Math.min(5, Math.max(1, attempts)) }, (_, i) => (
                  <div key={i} className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-500">T{i + 1}:</span>
                    <div className="h-7 w-16 rounded border border-slate-200 bg-slate-50 px-2 flex items-center font-mono text-[11px] text-slate-400 dark:border-slate-700 dark:bg-slate-800">
                      0.{''.padEnd(decimals, '0')}
                    </div>
                  </div>
                ))}
                {attempts > 5 && (
                  <span className="text-[11px] text-slate-400">+{attempts - 5} more</span>
                )}
                <div className="ml-auto font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  {countingRule}: — {unit}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 4: TEAM & VALIDATION */}
      {step === 4 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-2">
            <div className="font-medium text-slate-800 dark:text-slate-200">
              Collaborators (can edit draft before validation)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {staffUsers.map((u) => {
                const checked = collaboratorIds.includes(u.id);
                return (
                  <label
                    key={u.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 cursor-pointer dark:border-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setCollaboratorIds((prev) =>
                          checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                        )
                      }
                    />
                    <div className="min-w-0">
                      <div className="font-medium truncate">{u.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{u.roles.join(' + ')}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-medium text-slate-800 dark:text-slate-200">
              Assigned validator (optional)
            </label>
            <select
              value={validatorId}
              onChange={(e) => setValidatorId(e.target.value)}
              className="w-full max-w-sm rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Any eligible staff or creator</option>
              {staffUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.roles.join(', ')})
                </option>
              ))}
            </select>
          </div>

          {(!validatorId || validatorId === activeUserId) && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                If you validate your own test, it will be marked{' '}
                <strong>&ldquo;Validated by creator&rdquo;</strong> until peer-reviewed.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2">
            {(!currentTest || canValidateTest(currentTest, activeUserId, activeRole)) && (
              <Button type="button" size="sm" onClick={handleValidate}>
                Validate test now
              </Button>
            )}
          </div>
        </div>
      )}

      {/* STEP 5: REVIEW & READY */}
      {step === 5 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Review &amp; Mark Ready
            </h2>
            <div className="flex items-center gap-2">
              {currentTest?.previousVersionId && (
                <div className="flex items-center gap-1">
                  <StatusChip
                    label={
                      currentTest.comparableToPrev ? 'Comparable to v' + (currentTest.version - 1) : 'Not comparable'
                    }
                    tone={currentTest.comparableToPrev ? 'emerald' : 'amber'}
                  />
                  <WhatsThisPopover term="comparable" />
                </div>
              )}
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 border-t border-b border-slate-100 py-4 dark:border-slate-800">
            <div>
              <dt className="text-slate-500">Test name</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{name || 'Not specified'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Type &amp; Domain</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">
                {type} · {domain}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Quality measured</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{quality || 'Not specified'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Unit &amp; Direction</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">
                {type === 'Rating' ? `${ratingLevels}-level scale` : `${unit} · ${direction}`}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Attempts &amp; Counting</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">
                {attempts} · {countingRule} · {decimals} decimals
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Sports</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">
                {sports.length > 0 ? sports.join(', ') : 'All sports'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Equipment</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{equipment || 'Not specified'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Protocol</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{protocol || 'Not specified'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Safety</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{safety || 'Not specified'}</dd>
            </div>
          </dl>

          <div className="space-y-1">
            <div className="font-medium text-slate-700 dark:text-slate-300">Instructions</div>
            <p className="text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
              {instructions || 'Not specified'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            {!isValidated && !isReady && (
              <Button type="button" size="sm" onClick={handleValidate}>
                Validate test
              </Button>
            )}
            {isValidated && (
              <Button type="button" size="sm" onClick={handleMarkReady}>
                Mark Ready
              </Button>
            )}
            {isReady && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                This test is Ready for batteries and testing rounds.
              </span>
            )}
          </div>
        </div>
      )}

      <StickyActionBar
        saveStatus={librarySaveStatus}
        onRetrySave={() => persistNow(step)}
        leftActions={
          <>
            <Button type="button" size="sm" variant="outline" onClick={handleSaveDraftAndOpenDetail}>
              Save draft
            </Button>
            {step > 1 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => goStep(step - 1)}
              >
                Back
              </Button>
            )}
          </>
        }
        rightActions={
          step < 5 ? (
            <Button type="button" size="sm" onClick={() => goStep(step + 1)}>
              Next
            </Button>
          ) : isValidated ? (
            <Button type="button" size="sm" onClick={handleMarkReady}>
              Mark Ready
            </Button>
          ) : !isReady ? (
            <Button type="button" size="sm" onClick={handleValidate}>
              Validate test
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={() => onClose(currentTest?.id)}>
              Done
            </Button>
          )
        }
      />

      {/* Confirm clearing validation when editing key fields on an unused Validated/Ready test */}
      <ConfirmDialog
        open={confirmClearValOpen}
        onOpenChange={setConfirmClearValOpen}
        title="Editing key settings clears validation"
        description="Because you changed type, unit, direction, attempts, decimals, counting rule, sides, or calculation, saving will move this test back to Draft and require re-validation."
        confirmLabel="Save & move to Draft"
        reasonRequired
        reasonLabel="Reason for changing key measurement settings"
        onConfirm={(reason) => {
          if (!existing) return;
          const res = saveValidatedTestEdit(existing.id, buildPayload(), reason);
          if (!res.ok) {
            showErrorToast(res.error ?? 'Could not save edit');
            return;
          }
          showActionToast('Saved as Draft — validation cleared');
          setStep(4);
        }}
      />

      {/* Start New Version dialog when test already has results */}
      <ConfirmDialog
        open={versionModalOpen}
        onOpenChange={setVersionModalOpen}
        title={`Start version ${(existing?.version ?? 1) + 1}`}
        description={`Recorded results remain linked to v${existing?.version ?? 1} (${demoClock.slice(0, 10)}). Mark whether the new version will be comparable to the previous version.`}
        confirmLabel="Create new version"
        reasonRequired
        reasonLabel="Reason for new version"
        extraContent={
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={versionComparable}
                  onChange={(e) => setVersionComparable(e.target.checked)}
                />
                <span>Comparable to v{existing?.version ?? 1}</span>
              </label>
              <WhatsThisPopover term="comparable" />
            </div>
          </div>
        }
        onConfirm={(reason) => {
          if (!existing) return;
          const res = createNewTestVersion(existing.id, versionComparable, reason);
          if (!res.ok || !res.testId) {
            showErrorToast(res.error ?? 'Could not create new version');
            return;
          }
          const created = useAmsStore.getState().libraryTests.find((t) => t.id === res.testId);
          if (created) setName(created.name);
          showActionToast('New version created as Draft');
          setDraftId(res.testId);
          setStep(2);
        }}
      />
    </div>
  );
}
