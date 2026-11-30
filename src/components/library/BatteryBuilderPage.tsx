import { ArrowDown, ArrowUp, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  canTestCountInBatteryRanking,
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
  type LibraryTest,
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

function getNotUsableReason(t: LibraryTest): string {
  if (t.isTemplate) return 'Template, not validated — copy and complete first';
  if (!t.enabled || t.state === 'Disabled') return 'Disabled in Library Settings';
  if (t.state === 'Draft') return 'Draft — validate and mark Ready first';
  if (t.state === 'Validated') return 'Validated only — mark Ready first';
  return 'Not Ready';
}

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
    saveBatteryDraft,
    publishBattery,
  } = useAmsStore();

  const existing = editingId ? libraryBatteries.find((b) => b.id === editingId) : undefined;
  const keepReadyState = existing?.state === 'Ready';
  const [draftId, setDraftId] = useState<string | undefined>(editingId);
  const [step, setStep] = useState<number>(existing?.draftStep ?? initialStep);

  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [intendedGroup, setIntendedGroup] = useState(existing?.intendedGroup ?? '');
  const [sports, setSports] = useState<RosterSport[]>(existing?.sports ?? []);
  const [ageMin, setAgeMin] = useState(existing?.ageMin !== undefined ? String(existing.ageMin) : '');
  const [ageMax, setAgeMax] = useState(existing?.ageMax !== undefined ? String(existing.ageMax) : '');

  const [testSearch, setTestSearch] = useState('');
  const [tests, setTests] = useState<LibraryBatteryTestItem[]>(existing?.tests ?? []);
  const [variants, setVariants] = useState<LibraryBatteryVariant[]>(existing?.variants ?? []);
  const [rankingEnabled, setRankingEnabled] = useState<boolean>(
    existing?.overallRanking.enabled ?? false
  );
  const [weights, setWeights] = useState<Record<string, number>>(
    existing?.overallRanking.weights ?? {}
  );
  const [measureByTest, setMeasureByTest] = useState<Record<string, string>>(
    existing?.overallRanking.measureByTest ?? {}
  );
  const [errors, setErrors] = useState<FieldValidationError[]>([]);

  const readyTests = useMemo(
    () => libraryTests.filter((t) => isTestUsableInRoundOrBattery(t)),
    [libraryTests]
  );

  const filteredPickerTests = useMemo(() => {
    const q = testSearch.trim().toLowerCase();
    return libraryTests
      .filter((t) => {
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.domain.toLowerCase().includes(q) ||
          t.quality.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aReady = isTestUsableInRoundOrBattery(a) ? 0 : 1;
        const bReady = isTestUsableInRoundOrBattery(b) ? 0 : 1;
        if (aReady !== bReady) return aReady - bReady;
        return a.name.localeCompare(b.name);
      });
  }, [libraryTests, testSearch]);

  const buildPayload = (): Partial<LibraryBattery> => ({
    name: name.trim(),
    description: description.trim() || undefined,
    intendedGroup: intendedGroup.trim() || undefined,
    sports,
    ageMin: ageMin !== '' && Number.isFinite(Number(ageMin)) ? Number(ageMin) : undefined,
    ageMax: ageMax !== '' && Number.isFinite(Number(ageMax)) ? Number(ageMax) : undefined,
    tests,
    variants,
    overallRanking: {
      enabled: rankingEnabled,
      weights,
      measureByTest: Object.keys(measureByTest).length > 0 ? measureByTest : undefined,
    },
  });

  const fieldError = (fieldId: string) => errors.find((e) => e.field === fieldId)?.message;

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
    } else if (targetStep === 3) {
      stepErrs = allErrs.filter(
        (e) => e.field.startsWith('battery-variant-') || e.field === 'battery-ranking'
      );
    }
    setErrors(stepErrs);
    return stepErrs.length === 0;
  };

  const goStep = (nextStep: number) => {
    if (nextStep > step && !validateStep(step)) return;
    setErrors([]);
    if (!keepReadyState) {
      const res = saveBatteryDraft(buildPayload(), draftId, nextStep as 1 | 2 | 3 | 4, false);
      if (res.ok && res.batteryId) setDraftId(res.batteryId);
    }
    setStep(nextStep);
  };

  const handleSaveDraft = () => {
    const allErrs = validateBatteryDraft(
      buildPayload(),
      libraryTests,
      libraryBatteries,
      librarySettings,
      draftId
    );
    const saveErrs = keepReadyState
      ? allErrs
      : allErrs.filter((e) => e.field === 'battery-name');
    if (saveErrs.length > 0) {
      setErrors(saveErrs);
      showErrorToast(saveErrs[0].message);
      return;
    }
    const res = saveBatteryDraft(
      buildPayload(),
      draftId,
      step as 1 | 2 | 3 | 4,
      keepReadyState
    );
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not save battery');
      return;
    }
    showActionToast(
      keepReadyState ? 'Battery changes saved' : `Battery draft saved at step ${step} of 4`
    );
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
    if (allErrs.length > 0) {
      showErrorToast(allErrs[0].message);
      return;
    }
    const res = publishBattery(buildPayload(), draftId);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not publish battery');
      return;
    }
    showActionToast('Test battery marked Ready');
    onClose();
  };

  const handleToggleRanking = (checked: boolean) => {
    setRankingEnabled(checked);
    if (!checked) return;

    const eligibleItems = tests.filter((item) => {
      const t = libraryTests.find((x) => x.id === item.testId);
      return canTestCountInBatteryRanking(t).ok;
    });

    const hasExistingPositive = eligibleItems.some((i) => Number(weights[i.testId] ?? 0) > 0);
    if (!hasExistingPositive && eligibleItems.length >= 2) {
      const equal = Math.floor(100 / eligibleItems.length);
      const rem = 100 - equal * eligibleItems.length;
      const nextWeights: Record<string, number> = {};
      eligibleItems.forEach((item, idx) => {
        nextWeights[item.testId] = equal + (idx === 0 ? rem : 0);
      });
      setWeights(nextWeights);
    }
  };

  const totalWeight = tests.reduce((acc, item) => acc + Number(weights[item.testId] ?? 0), 0);

  return (
    <div className="space-y-4 pb-10">
      <PageHeader
        title={existing ? `Edit Battery · ${existing.name}` : 'Create Test Battery'}
        subtitle="Combine Ready tests in order, configure stations, notes or either-of choices, and optional gender/age variants."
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
              {fieldError('battery-name') && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">
                  {fieldError('battery-name')}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="battery-group" className="font-medium">
                Intended group (optional)
              </label>
              <input
                id="battery-group"
                value={intendedGroup}
                onChange={(e) => setIntendedGroup(e.target.value)}
                placeholder="e.g., Senior Badminton & U19 Pathway Squads"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:max-w-xs">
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
              Test Picker ({readyTests.length} Ready)
            </div>
            <p className="text-[11px] text-slate-500">
              Only Ready tests can be added, each once. Drafts, templates, and disabled tests are
              shown as locked below with the reason.
            </p>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={testSearch}
                onChange={(e) => setTestSearch(e.target.value)}
                placeholder="Search tests by name, quality, or domain..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPickerTests.map((t) => {
                const isReady = isTestUsableInRoundOrBattery(t);
                const alreadyAdded = tests.some((x) => x.testId === t.id);
                const disabledReason = !isReady ? getNotUsableReason(t) : undefined;
                return (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-2 py-2 ${
                      !isReady ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{t.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {t.type} · {t.domain}
                        {disabledReason ? ` · ${disabledReason}` : ''}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!isReady || alreadyAdded}
                      title={disabledReason}
                      className="h-7 text-[11px] shrink-0"
                      onClick={() => setTests((prev) => [...prev, { testId: t.id }])}
                    >
                      {alreadyAdded ? 'Added' : isReady ? 'Add' : t.isTemplate ? 'Template' : t.state}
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
            {fieldError('battery-tests') && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400">
                {fieldError('battery-tests')}
              </p>
            )}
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
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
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
                          placeholder='Do "either of these" (group name)'
                          title='Give two tests the same name to mark them as "either of these"'
                          className="rounded border border-slate-200 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                        />
                        <input
                          value={item.note ?? ''}
                          onChange={(e) =>
                            setTests((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, note: e.target.value } : x
                              )
                            )
                          }
                          placeholder="Station note (optional)"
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
                  Variants with overlapping genders cannot overlap ages. If an athlete matches no
                  variant, the battery&apos;s full test list applies.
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

            {variants.map((v, idx) => {
              const vErr = fieldError(`battery-variant-${idx}`);
              return (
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
                  {vErr && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">{vErr}</p>
                  )}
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
              );
            })}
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
                  onChange={(e) => handleToggleRanking(e.target.checked)}
                />
                <span>Enable overall ranking weights (optional)</span>
              </label>
              <WhatsThisPopover term="unusual-limit" inlineLabel="Why limits are required" />
            </div>
            <p className="text-[11px] text-slate-500">
              Requires at least 2 counted tests summing to 100% (equal by default). Ratings, Body
              measures, and No-direction measures cannot count, and each counted test needs an
              unusual-result limit in Settings.
            </p>
            {fieldError('battery-ranking') && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400">
                {fieldError('battery-ranking')}
              </p>
            )}

            {rankingEnabled && (
              <div className="space-y-2">
                {tests.map((item) => {
                  const t = libraryTests.find((x) => x.id === item.testId);
                  const eligible = canTestCountInBatteryRanking(t);
                  const hasLimit = Boolean(librarySettings.unusualLimits[item.testId]);
                  const hasMeasureChoices =
                    t && (t.extraMeasures.length > 0 || t.sides === 'Left & Right');
                  return (
                    <div
                      key={item.testId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                    >
                      <div className="min-w-0">
                        <div className="font-medium">{t?.name ?? item.testId}</div>
                        <div
                          className={`text-[11px] ${
                            !eligible.ok || !hasLimit
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {!eligible.ok
                            ? eligible.reason
                            : hasLimit
                            ? 'Unusual-result limit set'
                            : 'Needs an Admin unusual-result limit in Settings'}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {eligible.ok && hasMeasureChoices && t && (
                          <select
                            aria-label={`Measure or side for ${t.name}`}
                            value={measureByTest[item.testId] ?? 'main'}
                            onChange={(e) =>
                              setMeasureByTest((prev) => ({
                                ...prev,
                                [item.testId]: e.target.value,
                              }))
                            }
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                          >
                            {t.sides === 'Left & Right' ? (
                              <>
                                <option value="left">Left side</option>
                                <option value="right">Right side</option>
                              </>
                            ) : (
                              <option value="main">{t.mainMeasureName || 'Main measure'}</option>
                            )}
                            {t.extraMeasures.map((em) => (
                              <option key={em.id} value={em.id}>
                                {em.name} ({em.unit})
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            disabled={!eligible.ok}
                            value={eligible.ok ? weights[item.testId] ?? 0 : 0}
                            onChange={(e) =>
                              setWeights((prev) => ({
                                ...prev,
                                [item.testId]: Number(e.target.value),
                              }))
                            }
                            className="w-20 rounded border border-slate-200 px-2 py-1 text-right font-mono tabular-nums disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
                          />
                          <span>%</span>
                        </div>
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
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-4 border-y border-slate-100 py-3 dark:border-slate-800">
            <div>
              <dt className="text-slate-500">Name</dt>
              <dd className="font-medium">{name || 'Not specified'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Intended group</dt>
              <dd className="font-medium">{intendedGroup || 'All athletes'}</dd>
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
                  {item.eitherOfGroup ? ` · either of these (${item.eitherOfGroup})` : ''}
                  {item.note ? ` · ${item.note}` : ''}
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
            <Button type="button" size="sm" variant="outline" onClick={handleSaveDraft}>
              {keepReadyState ? 'Save changes' : 'Save draft'}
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

