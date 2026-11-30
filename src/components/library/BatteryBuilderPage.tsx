import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type FieldValidationError,
  isTestUsableInRoundOrBattery,
  validateBatteryDraft,
} from '../../lib/libraryRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { useAmsStore } from '../../store/useAmsStore';
import {
  type LibraryBattery,
  type LibraryBatteryTestItem,
  type LibraryBatteryVariant,
  ROSTER_SPORTS,
  type RosterSport,
} from '../../types/ams';
import { Button } from '../ui/button';
import {
  ErrorSummary,
  PageHeader,
  StatusChip,
  Stepper,
  StickyActionBar,
  WhatsThisPopover,
} from './LibraryPrimitives';

const STEPS = [
  { number: 1, name: 'Basics' },
  { number: 2, name: 'Select & Order Tests' },
  { number: 3, name: 'Variants & Overall Ranking' },
  { number: 4, name: 'Review & Ready' },
];

export function BatteryBuilderPage({
  editingId,
  initialStep = 1,
  onClose,
}: {
  editingId?: string;
  initialStep?: number;
  onClose: () => void;
}) {
  const {
    libraryTests,
    libraryBatteries,
    librarySettings,
    librarySaveStatus,
    setLibrarySaveStatus,
    saveBatteryDraft,
    publishBattery,
  } = useAmsStore();

  const existing = editingId ? libraryBatteries.find((b) => b.id === editingId) : undefined;
  const [draftId, setDraftId] = useState<string | undefined>(editingId);
  const [step, setStep] = useState<number>(existing?.draftStep ?? initialStep);

  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [sports, setSports] = useState<RosterSport[]>(existing?.sports ?? []);
  const [ageMin, setAgeMin] = useState(existing?.ageMin !== undefined ? String(existing.ageMin) : '');
  const [ageMax, setAgeMax] = useState(existing?.ageMax !== undefined ? String(existing.ageMax) : '');

  const [tests, setTests] = useState<LibraryBatteryTestItem[]>(existing?.tests ?? []);
  const [variants, setVariants] = useState<LibraryBatteryVariant[]>(existing?.variants ?? []);
  const [rankingEnabled, setRankingEnabled] = useState<boolean>(
    existing?.overallRanking.enabled ?? false
  );
  const [weights, setWeights] = useState<Record<string, number>>(
    existing?.overallRanking.weights ?? {}
  );
  const [errors, setErrors] = useState<FieldValidationError[]>([]);

  const readyTests = useMemo(
    () => libraryTests.filter((t) => isTestUsableInRoundOrBattery(t)),
    [libraryTests]
  );

  const buildPayload = (): Partial<LibraryBattery> => ({
    name: name.trim() || 'Untitled Battery',
    description: description.trim() || undefined,
    sports,
    ageMin: ageMin !== '' && Number.isFinite(Number(ageMin)) ? Number(ageMin) : undefined,
    ageMax: ageMax !== '' && Number.isFinite(Number(ageMax)) ? Number(ageMax) : undefined,
    tests,
    variants,
    overallRanking: {
      enabled: rankingEnabled,
      weights,
    },
  });

  const mountedRef = useRef(false);
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (!name.trim() && tests.length === 0 && !draftId) return;
    setLibrarySaveStatus({ state: 'saving' });
    const t = window.setTimeout(() => {
      const res = saveBatteryDraft(buildPayload(), draftId, step as 1 | 2 | 3 | 4);
      if (res.ok && res.batteryId && !draftId) {
        setDraftId(res.batteryId);
      }
    }, 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, description, sports, ageMin, ageMax, tests, variants, rankingEnabled, weights, step]);

  const validateStep = (targetStep: number): boolean => {
    const allErrs = validateBatteryDraft(
      buildPayload(),
      libraryTests,
      libraryBatteries,
      librarySettings,
      draftId
    );
    let stepErrs = allErrs;
    if (targetStep === 1) {
      stepErrs = allErrs.filter((e) => e.field === 'battery-name');
    } else if (targetStep === 2) {
      stepErrs = allErrs.filter((e) => e.field === 'battery-tests');
    }
    setErrors(stepErrs);
    return stepErrs.length === 0;
  };

  const goStep = (nextStep: number) => {
    if (nextStep > step && !validateStep(step)) return;
    setErrors([]);
    const res = saveBatteryDraft(buildPayload(), draftId, nextStep as 1 | 2 | 3 | 4);
    if (res.ok && res.batteryId) setDraftId(res.batteryId);
    setStep(nextStep);
  };

  const handleSaveAndExit = () => {
    const res = saveBatteryDraft(buildPayload(), draftId, step as 1 | 2 | 3 | 4);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not save draft');
      return;
    }
    showActionToast(`Battery draft saved at step ${step} of 4`);
    onClose();
  };

  const handlePublish = () => {
    const allErrs = validateBatteryDraft(
      buildPayload(),
      libraryTests,
      libraryBatteries,
      librarySettings,
      draftId
    );
    setErrors(allErrs);
    if (allErrs.length > 0) return;
    const res = publishBattery(buildPayload(), draftId);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not publish battery');
      return;
    }
    showActionToast('Test battery marked Ready');
    onClose();
  };

  const totalWeight = tests.reduce((acc, item) => acc + Number(weights[item.testId] ?? 0), 0);

  return (
    <div className="space-y-4 pb-10">
      <PageHeader
        title={existing ? `Edit Battery · ${existing.name}` : 'Create Test Battery'}
        subtitle="Combine Ready tests in order, configure stations or either-of choices, and optional gender/age variants."
        backLabel="Back to Test Batteries"
        onBack={onClose}
        actions={
          <StatusChip
            label={existing?.state === 'Ready' ? 'Ready' : 'Draft'}
            tone={existing?.state === 'Ready' ? 'emerald' : 'amber'}
          />
        }
      />

      <Stepper
        steps={STEPS}
        currentStep={step}
        onSelectStep={(n) => {
          if (n <= step || validateStep(step)) {
            setErrors([]);
            setStep(n);
          }
        }}
      />

      <ErrorSummary errors={errors} />

      {/* STEP 1 */}
      {step === 1 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="battery-name" className="font-medium">
                Battery name *
              </label>
              <input
                id="battery-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Football Pre-Season Physical Battery"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label className="font-medium">Min age (optional)</label>
                <input
                  type="number"
                  value={ageMin}
                  onChange={(e) => setAgeMin(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-medium">Max age (optional)</label>
                <input
                  type="number"
                  value={ageMax}
                  onChange={(e) => setAgeMax(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="font-medium">Description (optional)</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Purpose, warm-up sequence, or camp context..."
              className="w-full rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="space-y-1.5">
            <div className="font-medium">Sports (leave unchecked for general use)</div>
            <div className="flex flex-wrap gap-2">
              {ROSTER_SPORTS.map((sp) => {
                const checked = sports.includes(sp);
                return (
                  <label
                    key={sp}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 cursor-pointer dark:border-slate-700 dark:bg-slate-800"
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

      {/* STEP 2: SELECT & ORDER READY TESTS */}
      {step === 2 && (
        <div
          id="battery-tests"
          className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs"
        >
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Available Ready Tests ({readyTests.length})
            </div>
            <p className="text-[11px] text-slate-500">
              Only Ready tests (not Templates, Drafts, or Disabled tests) can be added, each once.
            </p>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {readyTests.map((t) => {
                const alreadyAdded = tests.some((x) => x.testId === t.id);
                return (
                  <div key={t.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{t.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {t.type} · {t.domain}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={alreadyAdded}
                      className="h-7 text-[11px] shrink-0"
                      onClick={() => setTests((prev) => [...prev, { testId: t.id }])}
                    >
                      {alreadyAdded ? 'Added' : 'Add'}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Selected Tests in Order ({tests.length})
            </div>
            {tests.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-500 dark:border-slate-700">
                Add at least one Ready test from the left panel.
              </div>
            ) : (
              <div className="space-y-2">
                {tests.map((item, idx) => {
                  const test = libraryTests.find((t) => t.id === item.testId);
                  return (
                    <div
                      key={item.testId}
                      className="rounded-lg border border-slate-200 p-2.5 space-y-2 dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-medium">
                          <span className="font-mono text-slate-400 mr-1.5">{idx + 1}.</span>
                          {test?.name ?? item.testId}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              setTests((prev) => {
                                const copy = [...prev];
                                [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                                return copy;
                              })
                            }
                            className="rounded p-1 hover:bg-slate-100 disabled:opacity-30 cursor-pointer dark:hover:bg-slate-800"
                            aria-label="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === tests.length - 1}
                            onClick={() =>
                              setTests((prev) => {
                                const copy = [...prev];
                                [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                                return copy;
                              })
                            }
                            className="rounded p-1 hover:bg-slate-100 disabled:opacity-30 cursor-pointer dark:hover:bg-slate-800"
                            aria-label="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setTests((prev) => prev.filter((x) => x.testId !== item.testId))
                            }
                            className="rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer dark:hover:bg-rose-950/40"
                            aria-label="Remove test"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          value={item.station ?? ''}
                          onChange={(e) =>
                            setTests((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, station: e.target.value } : x
                              )
                            )
                          }
                          placeholder="Station (optional, e.g. Bay 1)"
                          className="rounded border border-slate-200 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                        />
                        <input
                          value={item.eitherOfGroup ?? ''}
                          onChange={(e) =>
                            setTests((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, eitherOfGroup: e.target.value } : x
                              )
                            )
                          }
                          placeholder="Either-of group (optional)"
                          className="rounded border border-slate-200 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: VARIANTS & OVERALL RANKING */}
      {step === 3 && (
        <div className="space-y-4 text-xs">
          {/* Gender & Age Variants */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Gender &amp; age variants (optional)
                </div>
                <div className="text-[11px] text-slate-500">
                  Variants with overlapping genders must have non-overlapping age ranges.
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setVariants((prev) => [
                    ...prev,
                    {
                      id: `var-${Date.now()}`,
                      label: `Variant ${prev.length + 1}`,
                      gender: 'Any',
                      ageMin: 15,
                      ageMax: 18,
                      testIds: tests.map((t) => t.testId),
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add variant
              </Button>
            </div>

            {variants.map((v, idx) => (
              <div
                key={v.id}
                id={`battery-variant-${idx}`}
                className="rounded-lg border border-slate-200 p-3 space-y-2.5 dark:border-slate-800"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-5 items-center">
                  <input
                    value={v.label}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                      )
                    }
                    placeholder="Variant label"
                    className="sm:col-span-2 rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <select
                    value={v.gender}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? { ...x, gender: e.target.value as LibraryBatteryVariant['gender'] }
                            : x
                        )
                      )
                    }
                    className="rounded border border-slate-200 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="Any">Any gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      value={v.ageMin}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, ageMin: Number(e.target.value) } : x
                          )
                        )
                      }
                      className="w-16 rounded border border-slate-200 px-2 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                    <span>–</span>
                    <input
                      type="number"
                      value={v.ageMax}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, ageMax: Number(e.target.value) } : x
                          )
                        )
                      }
                      className="w-16 rounded border border-slate-200 px-2 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                    className="justify-self-end rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                    aria-label="Remove variant"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {tests.map((item) => {
                    const t = libraryTests.find((x) => x.id === item.testId);
                    const active = v.testIds.includes(item.testId);
                    return (
                      <label key={item.testId} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() =>
                            setVariants((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? {
                                      ...x,
                                      testIds: active
                                        ? x.testIds.filter((id) => id !== item.testId)
                                        : [...x.testIds, item.testId],
                                    }
                                  : x
                              )
                            )
                          }
                        />
                        <span>{t?.name ?? item.testId}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Overall Ranking */}
          <div
            id="battery-ranking"
            className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rankingEnabled}
                  onChange={(e) => setRankingEnabled(e.target.checked)}
                />
                <span>Enable overall ranking weights (optional)</span>
              </label>
              <WhatsThisPopover term="unusual-limit" inlineLabel="Why limits are required" />
            </div>
            <p className="text-[11px] text-slate-500">
              Requires 2+ tests summing to 100%, excludes Rating &amp; Body measure tests, and every
              included test must have an Admin unusual-result limit configured in Settings.
            </p>

            {rankingEnabled && (
              <div className="space-y-2">
                {tests.map((item) => {
                  const t = libraryTests.find((x) => x.id === item.testId);
                  const hasLimit = Boolean(librarySettings.unusualLimits[item.testId]);
                  const disallowedType = t?.type === 'Rating' || t?.type === 'Body measure';
                  return (
                    <div
                      key={item.testId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                    >
                      <div>
                        <div className="font-medium">{t?.name ?? item.testId}</div>
                        <div className="text-[11px] text-slate-500">
                          {disallowedType
                            ? `Excluded type (${t?.type})`
                            : hasLimit
                            ? 'Unusual-result limit set'
                            : 'Missing unusual-result limit in Settings'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={weights[item.testId] ?? 0}
                          onChange={(e) =>
                            setWeights((prev) => ({
                              ...prev,
                              [item.testId]: Number(e.target.value),
                            }))
                          }
                          className="w-20 rounded border border-slate-200 px-2 py-1 text-right font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
                        />
                        <span>%</span>
                      </div>
                    </div>
                  );
                })}
                <div className="text-right font-mono font-semibold tabular-nums">
                  Total: {totalWeight}% {totalWeight === 100 ? '✓' : '(must equal 100%)'}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 4: REVIEW */}
      {step === 4 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold">Review Test Battery</h2>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 border-y border-slate-100 py-3 dark:border-slate-800">
            <div>
              <dt className="text-slate-500">Name</dt>
              <dd className="font-medium">{name || 'Not specified'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Sports</dt>
              <dd className="font-medium">{sports.length > 0 ? sports.join(', ') : 'All sports'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Tests</dt>
              <dd className="font-medium font-mono tabular-nums">{tests.length}</dd>
            </div>
          </dl>
          <ol className="list-decimal pl-5 space-y-1">
            {tests.map((item) => {
              const t = libraryTests.find((x) => x.id === item.testId);
              return (
                <li key={item.testId}>
                  <span className="font-medium">{t?.name ?? item.testId}</span>
                  {item.station ? ` · ${item.station}` : ''}
                  {item.eitherOfGroup ? ` · Either-of: ${item.eitherOfGroup}` : ''}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <StickyActionBar
        saveStatus={librarySaveStatus}
        leftActions={
          <>
            <Button type="button" size="sm" variant="outline" onClick={handleSaveAndExit}>
              Save and exit
            </Button>
            {step > 1 && (
              <Button type="button" size="sm" variant="ghost" onClick={() => goStep(step - 1)}>
                Back
              </Button>
            )}
          </>
        }
        rightActions={
          step < 4 ? (
            <Button type="button" size="sm" onClick={() => goStep(step + 1)}>
              Next
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={handlePublish}>
              Mark Ready
            </Button>
          )
        }
      />
    </div>
  );
}
