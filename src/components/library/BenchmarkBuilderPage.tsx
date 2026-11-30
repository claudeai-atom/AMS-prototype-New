import { Download, Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  type FieldValidationError,
  canApproveBenchmarks,
  evaluateSampleAgainstBenchmark,
  generateBenchmarkCsvTemplate,
  getAllowedBenchmarkForms,
  parseBenchmarkCsv,
  validateBenchmarkDraft,
} from '../../lib/libraryRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  type BenchmarkBand,
  type BenchmarkForm,
  type BenchmarkRow,
  type LibraryBenchmark,
  ROSTER_SPORTS,
  type RosterSport,
} from '../../types/ams';
import { Button } from '../ui/button';
import {
  ChartCard,
  ConfirmDialog,
  ErrorSummary,
  PageHeader,
  StatusChip,
  Stepper,
  StickyActionBar,
  WhatsThisPopover,
} from './LibraryPrimitives';

const STEPS = [
  { number: 1, name: 'Source & Target' },
  { number: 2, name: 'Rows & Cut-offs' },
  { number: 3, name: 'Review & Submit' },
  { number: 4, name: 'Approval Status' },
];

function createDefaultRow(form: BenchmarkForm, sport: RosterSport | 'All sports' = 'All sports'): BenchmarkRow {
  const base: BenchmarkRow = {
    id: `bm-row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sport,
    gender: 'Any',
    ageMin: 18,
    ageMax: 25,
  };
  if (form === 'Cut-off') {
    base.cutoffValue = 0;
  } else if (form === 'Target range') {
    base.targetMin = 0;
    base.targetMax = 10;
  } else {
    base.bands = [
      { label: 'Developing', order: 1, min: 0, max: 49.9, minInclusive: true, maxInclusive: true },
      { label: 'Proficient', order: 2, min: 50, max: 74.9, minInclusive: true, maxInclusive: true },
      { label: 'Elite', order: 3, min: 75, max: 100, minInclusive: true, maxInclusive: true },
    ];
  }
  return base;
}

export function BenchmarkBuilderPage({
  editingId,
  initialStep = 1,
  onClose,
}: {
  editingId?: string;
  initialStep?: number;
  onClose: () => void;
}) {
  const {
    activeRole,
    athletes,
    demoClock,
    libraryTests,
    libraryBenchmarks,
    librarySaveStatus,
    benchmarkPreTestId,
    saveBenchmarkDraft,
    submitBenchmarkForReview,
    approveBenchmark,
    rejectBenchmark,
  } = useAmsStore();

  const { date: todayDate } = parseClock(demoClock);
  const existing = editingId ? libraryBenchmarks.find((b) => b.id === editingId) : undefined;
  const [draftId, setDraftId] = useState<string | undefined>(editingId);
  const [step, setStep] = useState<number>(existing?.draftStep ?? initialStep);

  const selectableTests = useMemo(
    () =>
      libraryTests
        .filter((t) => !t.isTemplate && t.enabled)
        .sort((a, b) => {
          if (a.state === 'Ready' && b.state !== 'Ready') return -1;
          if (a.state !== 'Ready' && b.state === 'Ready') return 1;
          return a.name.localeCompare(b.name);
        }),
    [libraryTests]
  );

  const defaultTest =
    (existing?.testId ? libraryTests.find((t) => t.id === existing.testId) : undefined) ??
    (benchmarkPreTestId ? libraryTests.find((t) => t.id === benchmarkPreTestId) : undefined) ??
    selectableTests.find((t) => t.state === 'Ready') ??
    selectableTests[0];

  const initialAllowedForms = getAllowedBenchmarkForms(defaultTest);
  const initialForm: BenchmarkForm =
    existing?.form ??
    (initialAllowedForms.includes('Bands') ? 'Bands' : initialAllowedForms[0] ?? 'Bands');

  const [source, setSource] = useState(existing?.source ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [testId, setTestId] = useState(existing?.testId ?? defaultTest?.id ?? '');
  const [measureKey, setMeasureKey] = useState(existing?.measureKey ?? 'main');
  const [criterionId, setCriterionId] = useState(existing?.criterionId ?? 'overall-avg');
  const [form, setForm] = useState<BenchmarkForm>(initialForm);
  const [cutoffDirection, setCutoffDirection] = useState<'At least' | 'At most'>(
    existing?.cutoffDirection ?? 'At least'
  );
  const [effectiveFrom, setEffectiveFrom] = useState(existing?.effectiveFrom ?? '');
  const [effectiveTo, setEffectiveTo] = useState(existing?.effectiveTo ?? '');
  const [purpose, setPurpose] = useState(existing?.purpose ?? '');
  const [ageRule, setAgeRule] = useState(existing?.ageRule ?? '');
  const [hiddenFromAthletes, setHiddenFromAthletes] = useState<boolean>(
    existing?.hiddenFromAthletes ?? defaultTest?.domain === 'Body composition'
  );
  const [rows, setRows] = useState<BenchmarkRow[]>(
    existing?.rows && existing.rows.length > 0
      ? existing.rows
      : [createDefaultRow(initialForm)]
  );

  const [errors, setErrors] = useState<FieldValidationError[]>([]);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvRaw, setCsvRaw] = useState('');
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [csvPreviewRows, setCsvPreviewRows] = useState<BenchmarkRow[]>([]);
  const [rejectOpen, setRejectOpen] = useState(false);

  // Sample evaluation state on Step 3
  const activeDemoAthletes = useMemo(
    () => athletes.filter((a) => a.status !== 'Deactivated'),
    [athletes]
  );
  const [sampleAthleteId, setSampleAthleteId] = useState<string>(
    () => activeDemoAthletes[0]?.id ?? ''
  );
  const [sampleValueRaw, setSampleValueRaw] = useState<string>('45');

  const selectedTest = libraryTests.find((t) => t.id === testId);
  const allowedForms = useMemo(() => getAllowedBenchmarkForms(selectedTest), [selectedTest]);
  const currentRecord = draftId
    ? libraryBenchmarks.find((b) => b.id === draftId)
    : existing;
  const isAdmin = canApproveBenchmarks(activeRole);

  const buildPayload = (): Partial<LibraryBenchmark> => ({
    name: name.trim(),
    source: source.trim(),
    testId,
    measureKey,
    criterionId: selectedTest?.type === 'Rating' ? criterionId || 'overall-avg' : undefined,
    form,
    cutoffDirection: form === 'Cut-off' ? cutoffDirection : undefined,
    effectiveFrom: effectiveFrom.trim() || undefined,
    effectiveTo: effectiveTo.trim() || undefined,
    purpose: purpose.trim() || undefined,
    ageRule: ageRule.trim() || undefined,
    hiddenFromAthletes,
    rows,
  });

  const liveValidation = useMemo(
    () =>
      validateBenchmarkDraft(
        buildPayload(),
        libraryBenchmarks,
        todayDate,
        draftId,
        selectedTest
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      name,
      source,
      testId,
      measureKey,
      criterionId,
      form,
      cutoffDirection,
      effectiveFrom,
      effectiveTo,
      purpose,
      ageRule,
      hiddenFromAthletes,
      rows,
      libraryBenchmarks,
      todayDate,
      draftId,
      selectedTest,
    ]
  );

  const handleFormChange = (nextForm: BenchmarkForm) => {
    setForm(nextForm);
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        cutoffValue: nextForm === 'Cut-off' ? r.cutoffValue ?? 0 : undefined,
        targetMin: nextForm === 'Target range' ? r.targetMin ?? 0 : undefined,
        targetMax: nextForm === 'Target range' ? r.targetMax ?? 10 : undefined,
        bands:
          nextForm === 'Bands'
            ? r.bands && r.bands.length >= 2
              ? r.bands
              : [
                  { label: 'Developing', order: 1, min: 0, max: 49.9, minInclusive: true, maxInclusive: true },
                  { label: 'Proficient', order: 2, min: 50, max: 74.9, minInclusive: true, maxInclusive: true },
                  { label: 'Elite', order: 3, min: 75, max: 100, minInclusive: true, maxInclusive: true },
                ]
            : undefined,
      }))
    );
  };

  const handleTestChange = (nextTestId: string) => {
    setTestId(nextTestId);
    setMeasureKey('main');
    const nextTest = libraryTests.find((t) => t.id === nextTestId);
    if (nextTest?.domain === 'Body composition') {
      setHiddenFromAthletes(true);
    }
    if (nextTest?.type === 'Rating') {
      setCriterionId('overall-avg');
    }
    const nextAllowed = getAllowedBenchmarkForms(nextTest);
    if (!nextAllowed.includes(form)) {
      handleFormChange(nextAllowed[0] ?? 'Bands');
    }
  };

  const validateStep = (targetStep: number): boolean => {
    const { errors: allErrs } = validateBenchmarkDraft(
      buildPayload(),
      libraryBenchmarks,
      todayDate,
      draftId,
      selectedTest
    );
    let stepErrs = allErrs;
    if (targetStep === 1) {
      stepErrs = allErrs.filter(
        (e) =>
          e.field === 'benchmark-source' ||
          e.field === 'benchmark-name' ||
          e.field === 'benchmark-test' ||
          e.field === 'benchmark-form' ||
          e.field === 'benchmark-effective-to'
      );
    } else if (targetStep === 2) {
      stepErrs = allErrs.filter(
        (e) => e.field === 'benchmark-rows' || e.field.startsWith('benchmark-row-')
      );
    }
    setErrors(stepErrs);
    if (stepErrs.length > 0) {
      showErrorToast(stepErrs[0].message);
      return false;
    }
    return true;
  };

  const goNext = () => {
    if (!validateStep(step)) return;
    const next = Math.min(4, step + 1);
    const saved = saveBenchmarkDraft(buildPayload(), draftId, next as 1 | 2 | 3 | 4);
    if (saved.ok && saved.benchmarkId && !draftId) {
      setDraftId(saved.benchmarkId);
    }
    setErrors([]);
    setStep(next);
  };

  const handleSaveAndExit = () => {
    const saved = saveBenchmarkDraft(buildPayload(), draftId, step as 1 | 2 | 3 | 4);
    if (!saved.ok) {
      showErrorToast(saved.error ?? 'Could not save draft');
      return;
    }
    showActionToast(`Draft saved at step ${step} of 4`);
    onClose();
  };

  const handleSubmitForReview = () => {
    const { errors: allErrs } = validateBenchmarkDraft(
      buildPayload(),
      libraryBenchmarks,
      todayDate,
      draftId,
      selectedTest
    );
    setErrors(allErrs);
    if (allErrs.length > 0) {
      showErrorToast(allErrs[0].message);
      return;
    }
    const saved = saveBenchmarkDraft(buildPayload(), draftId, 3);
    if (!saved.ok || !saved.benchmarkId) {
      showErrorToast(saved.error ?? 'Could not save benchmark');
      return;
    }
    const sub = submitBenchmarkForReview(saved.benchmarkId);
    if (!sub.ok) {
      showErrorToast(sub.error ?? 'Could not submit for review');
      return;
    }
    setDraftId(saved.benchmarkId);
    setStep(4);
    showActionToast('Benchmark submitted for Admin review');
  };

  const handleDownloadCsvTemplate = () => {
    const csv = generateBenchmarkCsvTemplate(form);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `benchmark-template-${form.toLowerCase().replace(/\s+/g, '-')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showActionToast('Benchmark CSV template downloaded');
  };

  const handleParseCsv = (text: string) => {
    setCsvRaw(text);
    if (!text.trim()) {
      setCsvPreviewRows([]);
      setCsvErrors([]);
      return;
    }
    const parsed = parseBenchmarkCsv(text, form);
    setCsvPreviewRows(parsed.rows);
    setCsvErrors(parsed.parseErrors);
  };

  const rowErrorMap = useMemo(() => {
    const map = new Map<number, string[]>();
    liveValidation.errors.forEach((e) => {
      if (e.rowIndex !== undefined) {
        const list = map.get(e.rowIndex) ?? [];
        list.push(e.message);
        map.set(e.rowIndex, list);
      }
    });
    return map;
  }, [liveValidation.errors]);

  const updateRow = (idx: number, patch: Partial<BenchmarkRow>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const updateBand = (rowIdx: number, bandIdx: number, patch: Partial<BenchmarkBand>) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== rowIdx) return r;
        const bands = [...(r.bands ?? [])];
        bands[bandIdx] = { ...bands[bandIdx], ...patch };
        return { ...r, bands };
      })
    );
  };

  const chartPreviewData = useMemo(
    () =>
      rows.map((r, idx) => {
        if (form === 'Cut-off') {
          return {
            label: `${r.sport === 'All sports' ? 'All' : r.sport} ${r.gender} ${r.ageMin}-${r.ageMax}`,
            value: r.cutoffValue ?? 0,
            rowNum: idx + 1,
          };
        }
        if (form === 'Target range') {
          return {
            label: `${r.sport === 'All sports' ? 'All' : r.sport} ${r.gender} ${r.ageMin}-${r.ageMax}`,
            min: r.targetMin ?? 0,
            max: r.targetMax ?? 0,
          };
        }
        const topBand = r.bands?.[r.bands.length - 1];
        return {
          label: `${r.sport === 'All sports' ? 'All' : r.sport} ${r.gender} ${r.ageMin}-${r.ageMax}`,
          value: topBand?.min ?? topBand?.max ?? 0,
        };
      }),
    [rows, form]
  );

  const measureUnit =
    measureKey === 'main'
      ? selectedTest?.unit ?? ''
      : selectedTest?.extraMeasures.find((m) => m.id === measureKey)?.unit ?? '';

  return (
    <div className="space-y-4">
      <PageHeader
        title={existing ? `Edit Benchmark · ${existing.name}` : 'New benchmark'}
        subtitle="Demo data · Set source, target measure, non-overlapping demographic rows, and send for Admin approval."
        backLabel="Back to Benchmarks"
        onBack={onClose}
        actions={
          <div className="flex items-center gap-2">
            {currentRecord && (
              <StatusChip
                label={currentRecord.state}
                tone={
                  currentRecord.state === 'Approved'
                    ? 'emerald'
                    : currentRecord.state === 'In review'
                    ? 'amber'
                    : 'slate'
                }
              />
            )}
            <StatusChip label="Demo data" tone="neutral" />
          </div>
        }
      />

      <Stepper
        steps={STEPS}
        currentStep={step}
        onSelectStep={(s) => {
          if (s <= step || currentRecord?.state === 'In review' || currentRecord?.state === 'Approved') {
            setErrors([]);
            setStep(s);
          } else if (validateStep(step)) {
            setErrors([]);
            setStep(s);
          }
        }}
      />

      <ErrorSummary errors={errors} />

      {/* STEP 1: SOURCE & TARGET */}
      {step === 1 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900 text-xs">
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            Demo data · Enter the reference source first (for example: normative handbook, NGB standard, or internal HPC cohort).
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1 md:col-span-2">
              <label htmlFor="benchmark-source" className="font-medium">
                Source *
              </label>
              <input
                id="benchmark-source"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="e.g., Apex HPC Reference Cohort 2026 (Demo data)"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              {errors
                .filter((e) => e.field === 'benchmark-source')
                .map((e, i) => (
                  <p key={i} className="text-[11px] text-rose-600 dark:text-rose-400">
                    {e.message}
                  </p>
                ))}
            </div>

            <div className="space-y-1">
              <label htmlFor="benchmark-name" className="font-medium">
                Benchmark name *
              </label>
              <input
                id="benchmark-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., CMJ Senior Bands (Demo data)"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              {errors
                .filter((e) => e.field === 'benchmark-name')
                .map((e, i) => (
                  <p key={i} className="text-[11px] text-rose-600 dark:text-rose-400">
                    {e.message}
                  </p>
                ))}
            </div>

            <div className="space-y-1">
              <label htmlFor="benchmark-test" className="font-medium">
                Test *
              </label>
              <select
                id="benchmark-test"
                value={testId}
                onChange={(e) => handleTestChange(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {selectableTests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.state})
                  </option>
                ))}
              </select>
              {errors
                .filter((e) => e.field === 'benchmark-test')
                .map((e, i) => (
                  <p key={i} className="text-[11px] text-rose-600 dark:text-rose-400">
                    {e.message}
                  </p>
                ))}
            </div>

            {selectedTest && (
              <div className="space-y-1">
                <label className="font-medium">Measure</label>
                <select
                  value={measureKey}
                  onChange={(e) => setMeasureKey(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="main">
                    {selectedTest.mainMeasureName || 'Main measure'} ({selectedTest.unit || 'scale'})
                  </option>
                  {selectedTest.extraMeasures.map((em) => (
                    <option key={em.id} value={em.id}>
                      {em.name} ({em.unit})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedTest?.type === 'Rating' && (
              <div className="space-y-1">
                <label className="font-medium">Rating target</label>
                <select
                  value={criterionId}
                  onChange={(e) => setCriterionId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="overall-avg">Overall average across criteria</option>
                  {(selectedTest.ratingConfig?.criteria ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      Criterion: {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="benchmark-form" className="font-medium">
                Benchmark form *
              </label>
              <select
                id="benchmark-form"
                value={form}
                onChange={(e) => handleFormChange(e.target.value as BenchmarkForm)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {allowedForms.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
              {selectedTest && allowedForms.length < 3 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedTest.type} tests allow {allowedForms.join(' or ')} only.
                </p>
              )}
              {errors
                .filter((e) => e.field === 'benchmark-form')
                .map((e, i) => (
                  <p key={i} className="text-[11px] text-rose-600 dark:text-rose-400">
                    {e.message}
                  </p>
                ))}
            </div>

            {form === 'Cut-off' && (
              <div className="space-y-1">
                <label className="font-medium">Default cut-off direction</label>
                <select
                  value={cutoffDirection}
                  onChange={(e) => setCutoffDirection(e.target.value as 'At least' | 'At most')}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="At least">At least (≥ value)</option>
                  <option value="At most">At most (≤ value)</option>
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="font-medium">Effective from (optional)</label>
              <input
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
              {liveValidation.warnings.map((w, i) => (
                <div
                  key={i}
                  className="mt-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  {w}
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <label htmlFor="benchmark-effective-to" className="font-medium">
                Effective to (optional)
              </label>
              <input
                id="benchmark-effective-to"
                type="date"
                value={effectiveTo}
                onChange={(e) => setEffectiveTo(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
              {errors
                .filter((e) => e.field === 'benchmark-effective-to')
                .map((e, i) => (
                  <p key={i} className="text-[11px] text-rose-600 dark:text-rose-400">
                    {e.message}
                  </p>
                ))}
            </div>

            <div className="space-y-1">
              <label className="font-medium">Purpose (optional)</label>
              <input
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g., National squad selection & profiling"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="space-y-1">
              <label className="font-medium">Age rule (optional)</label>
              <input
                value={ageRule}
                onChange={(e) => setAgeRule(e.target.value)}
                placeholder="e.g., Age on test date"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex items-center gap-2 pt-2 md:col-span-2">
              <input
                id="bm-hidden-athletes"
                type="checkbox"
                checked={hiddenFromAthletes}
                onChange={(e) => setHiddenFromAthletes(e.target.checked)}
              />
              <label htmlFor="bm-hidden-athletes" className="font-medium cursor-pointer">
                Hide from athletes (default for Body composition)
              </label>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: ROWS & CUT-OFFS */}
      {step === 2 && (
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-slate-100">
                  <span>Rows &amp; {form}</span>
                  <WhatsThisPopover term="main-vs-reference" />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Rows within the same sport, event, gender, weight class, and level must have contiguous, non-overlapping age ranges without gaps or shared edges.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={handleDownloadCsvTemplate}>
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV template</span>
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setCsvOpen((o) => !o)}>
                  <Upload className="h-3.5 w-3.5" />
                  <span>Import CSV</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setRows((prev) => [...prev, createDefaultRow(form)])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add row</span>
                </Button>
              </div>
            </div>

            {csvOpen && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2.5 dark:border-indigo-900 dark:bg-indigo-950/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-indigo-950 dark:text-indigo-200">
                    Upload or paste CSV / TSV ({form})
                  </div>
                  <input
                    type="file"
                    accept=".csv,.tsv,.txt"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => handleParseCsv(String(reader.result ?? ''));
                      reader.readAsText(file);
                    }}
                    className="text-[11px]"
                  />
                </div>
                <textarea
                  rows={4}
                  value={csvRaw}
                  onChange={(e) => handleParseCsv(e.target.value)}
                  placeholder={generateBenchmarkCsvTemplate(form)}
                  className="w-full rounded-lg border border-slate-200 bg-white p-2 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                />
                {csvErrors.length > 0 && (
                  <div className="rounded border border-rose-300 bg-rose-50 p-2 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                    {csvErrors.map((err, i) => (
                      <div key={i}>{err}</div>
                    ))}
                  </div>
                )}
                {csvPreviewRows.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                      Parsed {csvPreviewRows.length} valid row(s)
                    </span>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRows((prev) => [...prev, ...csvPreviewRows]);
                          setCsvOpen(false);
                          showActionToast(`Appended ${csvPreviewRows.length} row(s)`);
                        }}
                      >
                        Append rows
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setRows(csvPreviewRows);
                          setCsvOpen(false);
                          showActionToast(`Loaded ${csvPreviewRows.length} row(s)`);
                        }}
                      >
                        Replace rows
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div id="benchmark-rows" className="space-y-3">
              {rows.map((row, idx) => {
                const rowErrs = rowErrorMap.get(idx) ?? [];
                return (
                  <div
                    key={row.id}
                    id={`benchmark-row-${idx}`}
                    className={`rounded-xl border p-3.5 space-y-3 ${
                      rowErrs.length > 0
                        ? 'border-rose-400 bg-rose-50/40 dark:border-rose-700 dark:bg-rose-950/20'
                        : 'border-slate-200 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-800/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        Row {idx + 1}
                        {rowErrs.length > 0 && (
                          <span className="ml-2 text-rose-700 dark:text-rose-300">
                            · {rowErrs.length} issue{rowErrs.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={rows.length <= 1}
                        onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    </div>

                    {rowErrs.length > 0 && (
                      <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                        {rowErrs.map((msg, mIdx) => (
                          <div key={mIdx}>{msg}</div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium">Sport</label>
                        <select
                          value={row.sport}
                          onChange={(e) =>
                            updateRow(idx, { sport: e.target.value as RosterSport | 'All sports' })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="All sports">All sports</option>
                          {ROSTER_SPORTS.map((sp) => (
                            <option key={sp} value={sp}>
                              {sp}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-medium">Event (opt.)</label>
                        <input
                          value={row.event ?? ''}
                          onChange={(e) => updateRow(idx, { event: e.target.value || undefined })}
                          placeholder="e.g., 100m"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-medium">Gender</label>
                        <select
                          value={row.gender}
                          onChange={(e) =>
                            updateRow(idx, { gender: e.target.value as 'Male' | 'Female' | 'Any' })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="Any">Any</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-medium">Age min</label>
                        <input
                          type="number"
                          value={row.ageMin}
                          onChange={(e) => updateRow(idx, { ageMin: Number(e.target.value) })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-medium">Age max</label>
                        <input
                          type="number"
                          value={row.ageMax}
                          onChange={(e) => updateRow(idx, { ageMax: Number(e.target.value) })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-medium">Weight class</label>
                        <input
                          value={row.weightClass ?? ''}
                          onChange={(e) =>
                            updateRow(idx, { weightClass: e.target.value || undefined })
                          }
                          placeholder="e.g., 73 kg"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-medium">Level</label>
                        <input
                          value={row.level ?? ''}
                          onChange={(e) => updateRow(idx, { level: e.target.value || undefined })}
                          placeholder="e.g., Senior"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                    </div>

                    {form === 'Cut-off' && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium">Row direction</label>
                          <select
                            value={row.cutoffDirection ?? cutoffDirection}
                            onChange={(e) =>
                              updateRow(idx, {
                                cutoffDirection: e.target.value as 'At least' | 'At most',
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                          >
                            <option value="At least">At least (≥ value)</option>
                            <option value="At most">At most (≤ value)</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium">
                            Cut-off ({row.cutoffDirection ?? cutoffDirection}, {measureUnit || 'unit'})
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={row.cutoffValue ?? ''}
                            onChange={(e) =>
                              updateRow(idx, {
                                cutoffValue: e.target.value === '' ? undefined : Number(e.target.value),
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                      </div>
                    )}

                    {form === 'Target range' && (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium">
                            Target min ({measureUnit || 'unit'})
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={row.targetMin ?? ''}
                            onChange={(e) =>
                              updateRow(idx, {
                                targetMin: e.target.value === '' ? undefined : Number(e.target.value),
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium">
                            Target max ({measureUnit || 'unit'})
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={row.targetMax ?? ''}
                            onChange={(e) =>
                              updateRow(idx, {
                                targetMax: e.target.value === '' ? undefined : Number(e.target.value),
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                      </div>
                    )}

                    {form === 'Bands' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium">
                            Bands ({measureUnit || 'unit'}) · Order 1 = lowest level
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            onClick={() =>
                              updateRow(idx, {
                                bands: [
                                  ...(row.bands ?? []),
                                  {
                                    label: '',
                                    order: (row.bands ?? []).length + 1,
                                    min: undefined,
                                    max: undefined,
                                    minInclusive: true,
                                    maxInclusive: true,
                                  },
                                ],
                              })
                            }
                          >
                            <Plus className="h-3 w-3" />
                            <span>Add band</span>
                          </Button>
                        </div>
                        <div className="space-y-1.5">
                          {(row.bands ?? []).map((b, bIdx) => (
                            <div key={bIdx} className="grid grid-cols-12 gap-1.5 items-center">
                              <input
                                type="number"
                                min={1}
                                step={1}
                                value={b.order ?? bIdx + 1}
                                onChange={(e) =>
                                  updateBand(idx, bIdx, {
                                    order: e.target.value === '' ? undefined : Number(e.target.value),
                                  })
                                }
                                title="Order (1 is lowest level)"
                                aria-label="Band order"
                                className="col-span-1 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-center font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                              />
                              <input
                                value={b.label}
                                onChange={(e) => updateBand(idx, bIdx, { label: e.target.value })}
                                placeholder="Band label"
                                className="col-span-4 rounded-lg border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateBand(idx, bIdx, {
                                    minInclusive: b.minInclusive === false ? true : false,
                                  })
                                }
                                title="Toggle min inclusivity (≥ vs >)"
                                className="col-span-1 rounded border border-slate-200 bg-white px-1 py-1 text-[11px] font-mono dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                              >
                                {b.minInclusive === false ? '>' : '≥'}
                              </button>
                              <input
                                type="number"
                                step="any"
                                value={b.min ?? ''}
                                onChange={(e) =>
                                  updateBand(idx, bIdx, {
                                    min: e.target.value === '' ? undefined : Number(e.target.value),
                                  })
                                }
                                placeholder="Min"
                                className="col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateBand(idx, bIdx, {
                                    maxInclusive: b.maxInclusive === false ? true : false,
                                  })
                                }
                                title="Toggle max inclusivity (≤ vs <)"
                                className="col-span-1 rounded border border-slate-200 bg-white px-1 py-1 text-[11px] font-mono dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                              >
                                {b.maxInclusive === false ? '<' : '≤'}
                              </button>
                              <input
                                type="number"
                                step="any"
                                value={b.max ?? ''}
                                onChange={(e) =>
                                  updateBand(idx, bIdx, {
                                    max: e.target.value === '' ? undefined : Number(e.target.value),
                                  })
                                }
                                placeholder="Max"
                                className="col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                              />
                              <button
                                type="button"
                                disabled={(row.bands ?? []).length <= 2}
                                onClick={() =>
                                  updateRow(idx, {
                                    bands: (row.bands ?? []).filter((_, j) => j !== bIdx),
                                  })
                                }
                                aria-label="Remove band"
                                className="col-span-1 flex justify-center text-rose-600 disabled:opacity-30 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: REVIEW & SUBMIT */}
      {step === 3 && (
        <div className="space-y-4 text-xs">
          {liveValidation.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              {liveValidation.warnings.map((w, i) => (
                <div key={i}>{w}</div>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {name || 'Untitled Benchmark'}
              </h2>
              <StatusChip label="Demo data" tone="neutral" />
            </div>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <dt className="text-[11px] text-slate-500">Test</dt>
                <dd className="font-medium">{selectedTest?.name ?? 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Form</dt>
                <dd className="font-medium">
                  {form}
                  {form === 'Cut-off' ? ` (${cutoffDirection})` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Source</dt>
                <dd className="font-medium">{source || 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Athlete visibility</dt>
                <dd className="font-medium">
                  {hiddenFromAthletes ? 'Hidden from athletes' : 'Visible to athletes'}
                </dd>
              </div>
            </dl>
          </div>

          <ChartCard
            title="Benchmark Preview"
            subtitle="Toggle between chart and full row table before sending for Admin review."
            chartSlot={
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chartPreviewData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <RechartsTooltip />
                  {form === 'Target range' ? (
                    <>
                      <Bar dataKey="min" name="Target min" fill="#6366f1" />
                      <Bar dataKey="max" name="Target max" fill="#10b981" />
                    </>
                  ) : (
                    <Bar dataKey="value" name={form === 'Bands' ? 'Elite min' : 'Cut-off'} fill="#4f46e5" />
                  )}
                </BarChart>
              </ResponsiveContainer>
            }
            tableSlot={
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                    <tr>
                      <th className="px-3 py-2">Sport / Event</th>
                      <th className="px-3 py-2">Gender</th>
                      <th className="px-3 py-2">Ages</th>
                      <th className="px-3 py-2">Values</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2">
                          {r.sport}
                          {r.event ? ` · ${r.event}` : ''}
                          {r.weightClass ? ` · ${r.weightClass}` : ''}
                        </td>
                        <td className="px-3 py-2">{r.gender}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">
                          {r.ageMin}–{r.ageMax}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums">
                          {form === 'Cut-off'
                            ? `${r.cutoffDirection ?? cutoffDirection} ${r.cutoffValue} ${measureUnit}`
                            : form === 'Target range'
                            ? `${r.targetMin}–${r.targetMax} ${measureUnit}`
                            : (r.bands ?? [])
                                .map(
                                  (b, i) =>
                                    `#${b.order ?? i + 1} ${b.label}: ${b.minInclusive === false ? '>' : '≥'}${b.min ?? '—'} to ${b.maxInclusive === false ? '<' : '≤'}${b.max ?? '—'}`
                                )
                                .join(' · ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            }
          />

          {/* Sample athlete + value live tester */}
          {(() => {
            const sampleAth =
              activeDemoAthletes.find((a) => a.id === sampleAthleteId) ?? activeDemoAthletes[0];
            const parsedSampleVal =
              sampleValueRaw.trim() === '' ? undefined : Number(sampleValueRaw);
            const sampleEval =
              sampleAth && parsedSampleVal !== undefined && Number.isFinite(parsedSampleVal)
                ? evaluateSampleAgainstBenchmark({
                    finalValue: parsedSampleVal,
                    sport: sampleAth.mainSport,
                    gender: sampleAth.gender,
                    age: sampleAth.age,
                    weightClass: sampleAth.sportDetails?.find(
                      (d) => d.sport === sampleAth.mainSport
                    )?.weightClass,
                    event: sampleAth.sportDetails?.find(
                      (d) => d.sport === sampleAth.mainSport
                    )?.position,
                    benchmark: {
                      id: draftId ?? 'preview',
                      form,
                      cutoffDirection,
                      rows,
                    },
                    test: selectedTest,
                  })
                : null;
            return (
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Sample athlete + value evaluation
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium">Sample athlete</label>
                    <select
                      value={sampleAth?.id ?? ''}
                      onChange={(e) => setSampleAthleteId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    >
                      {activeDemoAthletes.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.mainSport}, {a.gender}, {a.age}y)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium">
                      Sample result ({measureUnit || 'value'})
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={sampleValueRaw}
                      onChange={(e) => setSampleValueRaw(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium">Evaluated outcome</div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                      {sampleEval ? sampleEval.level : 'Enter a numeric value'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {liveValidation.errors.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              {liveValidation.errors.length} issue{liveValidation.errors.length > 1 ? 's' : ''} must be resolved before sending for approval.
            </div>
          )}

          <div className="flex justify-end">
            <Button
              type="button"
              disabled={liveValidation.errors.length > 0}
              onClick={handleSubmitForReview}
            >
              Send for approval
            </Button>
          </div>
        </div>
      )}

      {/* STEP 4: APPROVAL STATUS */}
      {step === 4 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Approval &amp; Main Benchmark Status
              </h2>
              <p className="text-slate-500 dark:text-slate-400">
                Only an Admin can approve a benchmark as Main or Reference, or return it to Draft.
              </p>
            </div>
            <WhatsThisPopover term="main-vs-reference" />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5 dark:border-slate-800 dark:bg-slate-800/40">
            <div>
              Current state:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {currentRecord?.state ?? 'Draft'}
              </strong>
              {currentRecord?.isMain ? ' · Main benchmark' : ''}
            </div>
            {currentRecord?.approvedByName && (
              <div className="text-slate-500">
                Approved by {currentRecord.approvedByName} at {currentRecord.approvedAt?.replace('T', ' ')}
              </div>
            )}
          </div>

          {isAdmin && currentRecord && currentRecord.state === 'In review' && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const res = approveBenchmark(currentRecord.id, true);
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Could not approve');
                    return;
                  }
                  showActionToast('Approved as Main benchmark');
                }}
              >
                Approve as Main
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const res = approveBenchmark(currentRecord.id, false);
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Could not approve');
                    return;
                  }
                  showActionToast('Approved as Reference benchmark');
                }}
              >
                Approve as Reference
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => setRejectOpen(true)}
              >
                Reject (return to Draft)
              </Button>
            </div>
          )}

          {!isAdmin && currentRecord?.state === 'In review' && (
            <div className="text-slate-500">
              Submitted and awaiting Admin review.
            </div>
          )}
        </div>
      )}

      <StickyActionBar
        saveStatus={librarySaveStatus}
        onRetrySave={() => {
          const res = saveBenchmarkDraft(buildPayload(), draftId, step as 1 | 2 | 3 | 4);
          if (res.ok && res.benchmarkId && !draftId) setDraftId(res.benchmarkId);
        }}
        leftActions={
          <Button type="button" variant="outline" size="sm" onClick={handleSaveAndExit}>
            Save draft
          </Button>
        }
        rightActions={
          <>
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setErrors([]);
                  setStep((s) => Math.max(1, s - 1));
                }}
              >
                Back
              </Button>
            )}
            {step < 3 && (
              <Button type="button" size="sm" onClick={goNext}>
                Continue
              </Button>
            )}
            {step === 4 && (
              <Button type="button" size="sm" onClick={onClose}>
                Done
              </Button>
            )}
          </>
        }
      />

      <ConfirmDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title="Reject benchmark and return to Draft"
        description="The creator will see this reason in the benchmark audit trail."
        confirmLabel="Return to Draft"
        destructive
        reasonRequired
        reasonLabel="Rejection reason"
        onConfirm={(reason) => {
          if (!currentRecord) return;
          const res = rejectBenchmark(currentRecord.id, reason);
          if (!res.ok) {
            showErrorToast(res.error ?? 'Could not reject');
            return;
          }
          setStep(3);
          showActionToast('Returned to Draft');
        }}
      />
    </div>
  );
}
