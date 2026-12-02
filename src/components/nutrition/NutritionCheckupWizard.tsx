import { Calendar, CheckCircle2, Lock, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  formatResultValue,
  formatShortMonDate,
  getAnthropometryGroup,
  getAthletePublishedResults,
  getResultDate,
} from '../../lib/libraryRules';
import { validateCheckupForSubmit } from '../../lib/nutritionRules';
import { getPublicSessions } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  NUTRITION_CHECKUP_TYPES,
  NUTRITION_READINESS_STAGES,
  type Athlete,
  type NutritionCheckup,
  type NutritionCheckupGoal,
  type NutritionCheckupType,
  type NutritionReadinessStage,
  type NutritionRecallRow,
} from '../../types/ams';
import {
  ErrorSummary,
  SaveIndicator,
  StatusChip,
  Stepper,
  StickyActionBar,
} from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

const CHECKUP_STEPS = [
  { number: 1, name: 'A. Body' },
  { number: 2, name: 'B. Clinical' },
  { number: 3, name: 'C. Diet' },
  { number: 4, name: 'D. Training & recovery' },
  { number: 5, name: 'E. Environment' },
  { number: 6, name: 'F. Behaviour' },
  { number: 7, name: 'Output' },
];

function formatSavedTime(ts?: string): string | undefined {
  if (!ts) return undefined;
  return ts.split('T')[1]?.slice(0, 5) || undefined;
}

export function NutritionCheckupViewer({
  checkup,
  athlete,
}: {
  checkup: NutritionCheckup;
  athlete: Athlete;
}) {
  const { testResults, libraryTests } = useAmsStore();

  const anthroRows = useMemo(() => {
    const published = getAthletePublishedResults(athlete.id, testResults);
    return published
      .map((r) => {
        const test = libraryTests.find((t) => t.id === r.testId);
        if (!test || !getAnthropometryGroup(test)) return null;
        return {
          id: r.id,
          test,
          result: r,
          date: getResultDate(r),
          method: test.bodyMeasureMethod ?? r.method ?? test.methodBrief ?? 'Standard method',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [athlete.id, testResults, libraryTests]);

  return (
    <Card>
      <CardHeader className="border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm">
              Nutrition check-up #{checkup.versionNumber} · {checkup.type}
            </CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {checkup.formVersionLabel} · Submitted{' '}
              <span className="font-mono tabular-nums">
                {checkup.submittedAt?.replace('T', ' ') ?? checkup.lastSavedAt.replace('T', ' ')}
              </span>{' '}
              by {checkup.createdByName}
            </p>
          </div>
          <StatusChip
            label="Read-only"
            tone="neutral"
            icon={<Lock className="h-3 w-3" />}
          />
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-4 text-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-3 space-y-1.5 dark:border-slate-800">
            <div className="font-semibold text-slate-900 dark:text-slate-100">A. Body (read-only)</div>
            {anthroRows.length === 0 ? (
              <div className="text-slate-500">Not published</div>
            ) : (
              <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                {anthroRows.slice(0, 4).map((row) => (
                  <li key={row.id}>
                    {row.test.name}:{' '}
                    <span className="font-mono font-semibold tabular-nums">
                      {formatResultValue(row.result.finalValue, row.test)}
                    </span>{' '}
                    <span className="text-slate-500">
                      ({formatShortMonDate(row.date)} · {row.method})
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 p-3 space-y-1.5 dark:border-slate-800">
            <div className="font-semibold text-slate-900 dark:text-slate-100">B. Clinical notes</div>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Tiredness', active: checkup.clinical.tiredness },
                { label: 'Frequent illness', active: checkup.clinical.frequentIllness },
                { label: 'Stomach issues', active: checkup.clinical.stomachIssues },
                { label: 'Appetite changes', active: checkup.clinical.appetite },
              ]
                .filter((i) => i.active)
                .map((i) => (
                  <StatusChip key={i.label} label={i.label} tone="slate" />
                ))}
              {!checkup.clinical.tiredness &&
                !checkup.clinical.frequentIllness &&
                !checkup.clinical.stomachIssues &&
                !checkup.clinical.appetite && (
                  <span className="text-slate-500">None ticked</span>
                )}
            </div>
            {checkup.clinical.note && (
              <p className="text-slate-700 dark:text-slate-300">{checkup.clinical.note}</p>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 p-3 space-y-2 dark:border-slate-800">
          <div className="font-semibold text-slate-900 dark:text-slate-100">C. Diet (24-hour recall)</div>
          {checkup.diet.recallRows.length === 0 ? (
            <div className="text-slate-500">No recall rows entered.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-1 pr-3">Time</th>
                  <th className="py-1 px-2">What was eaten</th>
                  <th className="py-1 pl-2">How much</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {checkup.diet.recallRows.map((row) => (
                  <tr key={row.id}>
                    <td className="py-1 pr-3 font-mono tabular-nums">{row.time || '—'}</td>
                    <td className="py-1 px-2">{row.whatEaten || '—'}</td>
                    <td className="py-1 pl-2">{row.howMuch || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1 text-slate-600 dark:text-slate-300">
            <div>
              <span className="text-slate-500">Skipped meals:</span>{' '}
              {checkup.diet.skippedMeals || 'None noted'}
            </div>
            <div>
              <span className="text-slate-500">Fluids:</span> {checkup.diet.fluids || '—'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-slate-200 p-3 space-y-1 dark:border-slate-800">
            <div className="font-semibold text-slate-900 dark:text-slate-100">D. Training & recovery</div>
            <div>Day types: {checkup.trainingRecovery.dayTypes || '—'}</div>
            <div>Heat exposure: {checkup.trainingRecovery.heatExposure || '—'}</div>
            <div>Around training: {checkup.trainingRecovery.fuellingAroundTraining || '—'}</div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3 space-y-1 dark:border-slate-800">
            <div className="font-semibold text-slate-900 dark:text-slate-100">E. Environment</div>
            <div>Food access: {checkup.environment.foodAccess || '—'}</div>
            <div>Who cooks: {checkup.environment.whoCooks || '—'}</div>
            <div>Home / hostel: {checkup.environment.homeOrHostelFood || '—'}</div>
            <div>Cost: {checkup.environment.cost || '—'}</div>
            <div>Travel: {checkup.environment.travel || '—'}</div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3 space-y-1 dark:border-slate-800">
            <div className="font-semibold text-slate-900 dark:text-slate-100">F. Behaviour</div>
            <div>Readiness: {checkup.behaviour.readinessToChange || '—'}</div>
            <div>Concerns: {checkup.behaviour.concerns || 'None reported'}</div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 p-3 space-y-2 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-slate-900 dark:text-slate-100">Output</div>
            <span className="text-[11px] text-slate-500">
              Review date:{' '}
              <span className="font-mono tabular-nums">{checkup.output.reviewDate || 'Not set'}</span>
            </span>
          </div>
          <div>
            <span className="text-slate-500">Findings:</span> {checkup.output.findings || '—'}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/40">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">What</div>
              <div>{checkup.output.problemStatement.what || '—'}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Because of</div>
              <div>{checkup.output.problemStatement.becauseOf || '—'}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Shown by</div>
              <div>{checkup.output.problemStatement.shownBy || '—'}</div>
            </div>
          </div>
          {checkup.output.goals.length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold text-slate-700 dark:text-slate-300">Goals</div>
              <ul className="space-y-1">
                {checkup.output.goals.map((g) => (
                  <li key={g.id} className="rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-700">
                    <span className="font-medium">{g.description}</span> · Measure: {g.measure} · Target:{' '}
                    <span className="font-mono tabular-nums">{g.targetDate}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function NutritionCheckupWizard({
  checkup,
  athlete,
  onSubmitted,
}: {
  checkup: NutritionCheckup;
  athlete: Athlete;
  onSubmitted?: () => void;
}) {
  const {
    demoClock,
    sessions,
    testResults,
    libraryTests,
    saveNutritionCheckupDraft,
    submitNutritionCheckup,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);
  const [step, setStep] = useState<number>(checkup.currentStep || 1);
  const [errors, setErrors] = useState<
    Array<{ field: string; label: string; message: string }>
  >([]);

  useEffect(() => {
    setStep(checkup.currentStep || 1);
    setErrors([]);
  }, [checkup.id]);

  const anthroRows = useMemo(() => {
    const published = getAthletePublishedResults(athlete.id, testResults);
    return published
      .map((r) => {
        const test = libraryTests.find((t) => t.id === r.testId);
        if (!test || !getAnthropometryGroup(test)) return null;
        return {
          id: r.id,
          test,
          result: r,
          date: getResultDate(r),
          method: test.bodyMeasureMethod ?? r.method ?? test.methodBrief ?? 'Standard method',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [athlete.id, testResults, libraryTests]);

  const upcomingPublicSessions = useMemo(() => {
    return getPublicSessions(sessions)
      .filter(
        (s) =>
          s.date >= today &&
          s.explicitState !== 'Cancelled' &&
          s.athleteIds.includes(athlete.id) &&
          !s.attendance[athlete.id]?.addedInError
      )
      .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
      .slice(0, 6);
  }, [sessions, today, athlete.id]);

  const goStep = (next: number) => {
    const clamped = Math.max(1, Math.min(7, next));
    setStep(clamped);
    saveNutritionCheckupDraft(checkup.id, { currentStep: clamped });
  };

  const addRecallRow = () => {
    const row: NutritionRecallRow = {
      id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      time: '',
      whatEaten: '',
      howMuch: '',
    };
    saveNutritionCheckupDraft(checkup.id, {
      diet: {
        ...checkup.diet,
        recallRows: [...checkup.diet.recallRows, row],
      },
    });
  };

  const updateRecallRow = (rowId: string, patch: Partial<NutritionRecallRow>) => {
    saveNutritionCheckupDraft(checkup.id, {
      diet: {
        ...checkup.diet,
        recallRows: checkup.diet.recallRows.map((r) =>
          r.id === rowId ? { ...r, ...patch } : r
        ),
      },
    });
  };

  const removeRecallRow = (rowId: string) => {
    saveNutritionCheckupDraft(checkup.id, {
      diet: {
        ...checkup.diet,
        recallRows: checkup.diet.recallRows.filter((r) => r.id !== rowId),
      },
    });
  };

  const addGoal = () => {
    const g: NutritionCheckupGoal = {
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      description: '',
      measure: '',
      targetDate: today,
    };
    saveNutritionCheckupDraft(checkup.id, {
      output: {
        ...checkup.output,
        goals: [...checkup.output.goals, g],
      },
    });
  };

  const updateGoal = (goalId: string, patch: Partial<NutritionCheckupGoal>) => {
    saveNutritionCheckupDraft(checkup.id, {
      output: {
        ...checkup.output,
        goals: checkup.output.goals.map((g) => (g.id === goalId ? { ...g, ...patch } : g)),
      },
    });
  };

  const removeGoal = (goalId: string) => {
    saveNutritionCheckupDraft(checkup.id, {
      output: {
        ...checkup.output,
        goals: checkup.output.goals.filter((g) => g.id !== goalId),
      },
    });
  };

  const handleSubmit = () => {
    const validation = validateCheckupForSubmit(checkup);
    setErrors(validation);
    if (validation.length > 0) {
      setStep(7);
      return;
    }
    const res = submitNutritionCheckup(checkup.id);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not submit Nutrition check-up.');
      return;
    }
    showActionToast('Nutrition check-up submitted.');
    onSubmitted?.();
  };

  const savedAtTime = formatSavedTime(checkup.lastSavedAt);
  const saveStatus = {
    state: 'saved' as const,
    timeLabel: savedAtTime ? `at ${savedAtTime}` : undefined,
  };

  return (
    <div className="space-y-4 text-xs">
      <Card>
        <CardContent className="py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip label={checkup.formVersionLabel} tone="indigo" />
            <StatusChip label="Draft" tone="neutral" />
            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span>Check-up type</span>
              <select
                value={checkup.type}
                onChange={(e) =>
                  saveNutritionCheckupDraft(checkup.id, {
                    type: e.target.value as NutritionCheckupType,
                  })
                }
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {NUTRITION_CHECKUP_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <SaveIndicator status={saveStatus} />
        </CardContent>
      </Card>

      <Stepper steps={CHECKUP_STEPS} currentStep={step} onSelectStep={goStep} />
      <ErrorSummary errors={errors} />

      <Card>
        <CardHeader className="border-b border-slate-100 dark:border-slate-800">
          <CardTitle className="text-sm">{CHECKUP_STEPS[step - 1]?.name}</CardTitle>
        </CardHeader>
        <CardContent className="pt-4 space-y-4">
          {step === 1 && (
            <div className="space-y-3">
              <p className="text-slate-600 dark:text-slate-300">
                Read-only published anthropometry from Sports Science Library. Body measurements are entered in Sports Science Library, not here.
              </p>
              {anthroRows.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 py-8 text-center text-slate-500 dark:border-slate-700">
                  Not published
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Measure</th>
                      <th className="py-2 px-2">Value</th>
                      <th className="py-2 px-2">Date</th>
                      <th className="py-2 pl-2">Method</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {anthroRows.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2 pr-3 font-medium">{row.test.name}</td>
                        <td className="py-2 px-2 font-mono font-semibold tabular-nums">
                          {formatResultValue(row.result.finalValue, row.test)}
                        </td>
                        <td className="py-2 px-2 font-mono tabular-nums">{row.date}</td>
                        <td className="py-2 pl-2 text-slate-500">{row.method}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <p className="text-slate-600 dark:text-slate-300">
                Nutritionist&apos;s own clinical check-up notes.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    { key: 'tiredness', label: 'Tiredness' },
                    { key: 'frequentIllness', label: 'Frequent illness' },
                    { key: 'stomachIssues', label: 'Stomach issues' },
                    { key: 'appetite', label: 'Appetite changes' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 cursor-pointer dark:border-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={checkup.clinical[item.key]}
                      onChange={(e) =>
                        saveNutritionCheckupDraft(checkup.id, {
                          clinical: { ...checkup.clinical, [item.key]: e.target.checked },
                        })
                      }
                    />
                    <span className="font-medium">{item.label}</span>
                  </label>
                ))}
              </div>
              <div className="space-y-1">
                <label className="font-medium block">Note</label>
                <textarea
                  rows={3}
                  value={checkup.clinical.note}
                  onChange={(e) =>
                    saveNutritionCheckupDraft(checkup.id, {
                      clinical: { ...checkup.clinical, note: e.target.value },
                    })
                  }
                  placeholder="Nutritionist notes from check-up conversation..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    24-hour diet recall
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Free-text recall (no automated nutrient calculations).
                  </p>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={addRecallRow}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add row</span>
                </Button>
              </div>
              <div className="space-y-2">
                {checkup.diet.recallRows.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-[110px_1fr_1fr_auto] items-center rounded-lg border border-slate-200 p-2 dark:border-slate-800"
                  >
                    <input
                      value={row.time}
                      onChange={(e) => updateRecallRow(row.id, { time: e.target.value })}
                      placeholder="Time (08:00)"
                      className="rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={row.whatEaten}
                      onChange={(e) => updateRecallRow(row.id, { whatEaten: e.target.value })}
                      placeholder="What was eaten"
                      className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={row.howMuch}
                      onChange={(e) => updateRecallRow(row.id, { howMuch: e.target.value })}
                      placeholder="How much (household portion)"
                      className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => removeRecallRow(row.id)}
                      aria-label="Remove recall row"
                      className="rounded p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="font-medium block">Skipped meals</label>
                  <input
                    value={checkup.diet.skippedMeals}
                    onChange={(e) =>
                      saveNutritionCheckupDraft(checkup.id, {
                        diet: { ...checkup.diet, skippedMeals: e.target.value },
                      })
                    }
                    placeholder="e.g., Skips pre-evening snack on Tue/Thu"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium block">Fluids</label>
                  <input
                    value={checkup.diet.fluids}
                    onChange={(e) =>
                      saveNutritionCheckupDraft(checkup.id, {
                        diet: { ...checkup.diet, fluids: e.target.value },
                      })
                    }
                    placeholder="e.g., Plain water 2 bottles/day"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3">
                <div className="space-y-1">
                  <label className="font-medium block">Training day types</label>
                  <input
                    value={checkup.trainingRecovery.dayTypes}
                    onChange={(e) =>
                      saveNutritionCheckupDraft(checkup.id, {
                        trainingRecovery: {
                          ...checkup.trainingRecovery,
                          dayTypes: e.target.value,
                        },
                      })
                    }
                    placeholder="e.g., Hard double days Mon/Wed/Fri; Rest Sunday"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium block">Heat exposure</label>
                  <input
                    value={checkup.trainingRecovery.heatExposure}
                    onChange={(e) =>
                      saveNutritionCheckupDraft(checkup.id, {
                        trainingRecovery: {
                          ...checkup.trainingRecovery,
                          heatExposure: e.target.value,
                        },
                      })
                    }
                    placeholder="e.g., Outdoor midday sun or warm hall"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium block">Fuelling around training</label>
                  <textarea
                    rows={2}
                    value={checkup.trainingRecovery.fuellingAroundTraining}
                    onChange={(e) =>
                      saveNutritionCheckupDraft(checkup.id, {
                        trainingRecovery: {
                          ...checkup.trainingRecovery,
                          fuellingAroundTraining: e.target.value,
                        },
                      })
                    }
                    placeholder="What athlete takes before, during, and after training"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3 space-y-2 dark:border-slate-800">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  <Calendar className="h-3.5 w-3.5 text-slate-500" />
                  <span>Upcoming public sessions (read-only)</span>
                </div>
                {upcomingPublicSessions.length === 0 ? (
                  <div className="text-slate-500">No upcoming public sessions scheduled.</div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {upcomingPublicSessions.map((s) => (
                      <li key={s.id} className="py-1.5 flex items-center justify-between gap-2">
                        <span className="font-medium">{s.title}</span>
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          {s.date} · {s.startTime}–{s.endTime}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(
                [
                  { key: 'foodAccess', label: 'Food access' },
                  { key: 'whoCooks', label: 'Who cooks' },
                  { key: 'homeOrHostelFood', label: 'Home or hostel food' },
                  { key: 'cost', label: 'Cost' },
                  { key: 'travel', label: 'Travel' },
                ] as const
              ).map((field) => (
                <div key={field.key} className="space-y-1">
                  <label className="font-medium block">{field.label}</label>
                  <input
                    value={checkup.environment[field.key]}
                    onChange={(e) =>
                      saveNutritionCheckupDraft(checkup.id, {
                        environment: { ...checkup.environment, [field.key]: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              ))}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="font-medium block">Readiness to change</label>
                <select
                  value={checkup.behaviour.readinessToChange}
                  onChange={(e) =>
                    saveNutritionCheckupDraft(checkup.id, {
                      behaviour: {
                        ...checkup.behaviour,
                        readinessToChange: e.target.value as NutritionReadinessStage | '',
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">Select readiness stage</option>
                  {NUTRITION_READINESS_STAGES.map((stage) => (
                    <option key={stage} value={stage}>
                      {stage}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium block">Athlete concerns</label>
                <textarea
                  rows={3}
                  value={checkup.behaviour.concerns}
                  onChange={(e) =>
                    saveNutritionCheckupDraft(checkup.id, {
                      behaviour: { ...checkup.behaviour, concerns: e.target.value },
                    })
                  }
                  placeholder="Any practical barriers or concerns raised by the athlete..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="font-medium block">Findings</label>
                <textarea
                  rows={2}
                  value={checkup.output.findings}
                  onChange={(e) =>
                    saveNutritionCheckupDraft(checkup.id, {
                      output: { ...checkup.output, findings: e.target.value },
                    })
                  }
                  placeholder="Summary of check-up findings..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="rounded-lg border border-slate-200 p-3 space-y-2.5 dark:border-slate-800">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Nutrition problem statement (all 3 parts required)
                </div>
                <div className="space-y-1">
                  <label htmlFor="checkup-what" className="font-medium block">
                    What *
                  </label>
                  <input
                    id="checkup-what"
                    value={checkup.output.problemStatement.what}
                    onChange={(e) =>
                      saveNutritionCheckupDraft(checkup.id, {
                        output: {
                          ...checkup.output,
                          problemStatement: {
                            ...checkup.output.problemStatement,
                            what: e.target.value,
                          },
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="checkup-because" className="font-medium block">
                    Because of *
                  </label>
                  <input
                    id="checkup-because"
                    value={checkup.output.problemStatement.becauseOf}
                    onChange={(e) =>
                      saveNutritionCheckupDraft(checkup.id, {
                        output: {
                          ...checkup.output,
                          problemStatement: {
                            ...checkup.output.problemStatement,
                            becauseOf: e.target.value,
                          },
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="checkup-shownby" className="font-medium block">
                    Shown by *
                  </label>
                  <input
                    id="checkup-shownby"
                    value={checkup.output.problemStatement.shownBy}
                    onChange={(e) =>
                      saveNutritionCheckupDraft(checkup.id, {
                        output: {
                          ...checkup.output,
                          problemStatement: {
                            ...checkup.output.problemStatement,
                            shownBy: e.target.value,
                          },
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">Goals</div>
                  <Button type="button" size="sm" variant="outline" onClick={addGoal}>
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add goal</span>
                  </Button>
                </div>
                {checkup.output.goals.map((g) => (
                  <div
                    key={g.id}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-[1.5fr_1fr_140px_auto] items-center rounded-lg border border-slate-200 p-2 dark:border-slate-800"
                  >
                    <input
                      value={g.description}
                      onChange={(e) => updateGoal(g.id, { description: e.target.value })}
                      placeholder="Goal description"
                      className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={g.measure}
                      onChange={(e) => updateGoal(g.id, { measure: e.target.value })}
                      placeholder="Measure (how checked)"
                      className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      type="date"
                      value={g.targetDate}
                      onChange={(e) => updateGoal(g.id, { targetDate: e.target.value })}
                      className="rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => removeGoal(g.id)}
                      aria-label="Remove goal"
                      className="rounded p-1.5 text-slate-400 hover:text-slate-800 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="max-w-xs space-y-1">
                <label className="font-medium block">Review date</label>
                <input
                  type="date"
                  value={checkup.output.reviewDate}
                  onChange={(e) =>
                    saveNutritionCheckupDraft(checkup.id, {
                      output: { ...checkup.output, reviewDate: e.target.value },
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <StickyActionBar
        saveStatus={saveStatus}
        leftActions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={step <= 1}
            onClick={() => goStep(step - 1)}
          >
            Previous
          </Button>
        }
        rightActions={
          <>
            {step < 7 ? (
              <Button type="button" size="sm" onClick={() => goStep(step + 1)}>
                Next
              </Button>
            ) : (
              <Button type="button" size="sm" onClick={handleSubmit}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Submit check-up</span>
              </Button>
            )}
          </>
        }
      />
    </div>
  );
}
