import { CheckCircle2, Lock, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { validateStarterFormForSubmit } from '../../lib/nutritionRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { cn } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  ALLERGEN_OPTIONS,
  FOOD_PREFERENCE_OPTIONS,
  type AllergenOption,
  type AllergySeverity,
  type FoodPreferenceOption,
  type NutritionAllergyRow,
  type NutritionStarterForm,
  type NutritionSupplementRow,
} from '../../types/ams';
import {
  ErrorSummary,
  SaveIndicator,
  Stepper,
  StickyActionBar,
} from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

const STARTER_STEPS = [
  '1. Food preference',
  '2. Allergies and intolerances',
  '3. Foods to avoid',
  '4. Daily routine and meal times',
  '5. Supplements already taken',
  '6. Review',
];

const SEVERITIES: AllergySeverity[] = ['Mild', 'Moderate', 'Severe'];

function makeEmptyStarterForm(athleteId: string): NutritionStarterForm {
  return {
    athleteId,
    status: 'Not started',
    currentStep: 1,
    checkupOpened: false,
    noKnownAllergies: false,
    allergies: [],
    foodsToAvoid: '',
    dailyRoutine: '',
    mealTimes: '',
    noSupplementsTaken: false,
    supplements: [],
  };
}

function formatSavedTimeLabel(lastSavedAt?: string): string | undefined {
  if (!lastSavedAt) return undefined;
  const hhmm = lastSavedAt.split('T')[1]?.slice(0, 5);
  return hhmm || undefined;
}

export function StarterFormWizard({
  athleteId,
  onSubmitted,
  onDoneEditing,
  embedded = false,
}: {
  athleteId: string;
  onSubmitted?: () => void;
  onDoneEditing?: () => void;
  embedded?: boolean;
}) {
  const {
    activeRole,
    nutritionStarterForms,
    saveNutritionStarterDraft,
    submitNutritionStarterForm,
  } = useAmsStore();

  const storedForm =
    nutritionStarterForms[athleteId] ?? makeEmptyStarterForm(athleteId);

  const [step, setStep] = useState<number>(storedForm.currentStep || 1);
  const [errors, setErrors] = useState<
    Array<{ field: string; label: string; message: string }>
  >([]);

  useEffect(() => {
    setStep(storedForm.currentStep || 1);
    setErrors([]);
  }, [athleteId]);

  const isLockedForAthlete = storedForm.checkupOpened && activeRole === 'Athlete';
  const savedTimeLabel = formatSavedTimeLabel(storedForm.lastSavedAt);

  const goStep = (nextStep: number) => {
    const clamped = Math.max(1, Math.min(6, nextStep));
    setStep(clamped);
    if (!isLockedForAthlete) {
      saveNutritionStarterDraft(athleteId, { currentStep: clamped });
    }
  };

  const addAllergyRow = () => {
    const newRow: NutritionAllergyRow = {
      id: `alg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      allergen: 'Peanut',
      severity: 'Mild',
      note: '',
    };
    saveNutritionStarterDraft(
      athleteId,
      {
        noKnownAllergies: false,
        allergies: [...storedForm.allergies, newRow],
      },
      'allergies'
    );
  };

  const updateAllergyRow = (rowId: string, patch: Partial<NutritionAllergyRow>) => {
    saveNutritionStarterDraft(
      athleteId,
      {
        noKnownAllergies: false,
        allergies: storedForm.allergies.map((r) =>
          r.id === rowId ? { ...r, ...patch } : r
        ),
      },
      'allergies'
    );
  };

  const removeAllergyRow = (rowId: string) => {
    saveNutritionStarterDraft(
      athleteId,
      {
        allergies: storedForm.allergies.filter((r) => r.id !== rowId),
      },
      'allergies'
    );
  };

  const addSupplementRow = () => {
    const newRow: NutritionSupplementRow = {
      id: `sup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      what: '',
      whoAdvised: '',
      note: '',
    };
    saveNutritionStarterDraft(
      athleteId,
      {
        noSupplementsTaken: false,
        supplements: [...storedForm.supplements, newRow],
      },
      'supplements'
    );
  };

  const updateSupplementRow = (
    rowId: string,
    patch: Partial<NutritionSupplementRow>
  ) => {
    saveNutritionStarterDraft(
      athleteId,
      {
        noSupplementsTaken: false,
        supplements: storedForm.supplements.map((r) =>
          r.id === rowId ? { ...r, ...patch } : r
        ),
      },
      'supplements'
    );
  };

  const removeSupplementRow = (rowId: string) => {
    saveNutritionStarterDraft(
      athleteId,
      {
        supplements: storedForm.supplements.filter((r) => r.id !== rowId),
      },
      'supplements'
    );
  };

  const handleSubmit = () => {
    if (isLockedForAthlete) {
      showErrorToast('Changes go through your nutritionist.');
      return;
    }
    const validation = validateStarterFormForSubmit(storedForm);
    setErrors(validation);
    if (validation.length > 0) {
      showErrorToast(validation[0].message);
      return;
    }
    const res = submitNutritionStarterForm(athleteId);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not submit starter form.');
      return;
    }
    showActionToast(
      activeRole === 'Nutritionist'
        ? 'Starter form saved and submitted.'
        : 'Starter form submitted.'
    );
    onSubmitted?.();
    onDoneEditing?.();
  };

  return (
    <Card className={cn(embedded ? 'border-indigo-200 dark:border-indigo-900/70' : '')}>
      <CardHeader className="border-b border-slate-100 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">
              {activeRole === 'Nutritionist'
                ? 'Starter form (assisted entry)'
                : 'Starter form'}
            </CardTitle>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {storedForm.status === 'Submitted'
                ? 'Submitted · You can update answers while preparing for your Nutrition check-up.'
                : 'Drafts save automatically as you go.'}
            </p>
          </div>
          <SaveIndicator
            status={{
              state: storedForm.lastSavedAt ? 'saved' : 'idle',
              timeLabel: savedTimeLabel,
            }}
          />
        </div>

        <Stepper
          steps={STARTER_STEPS.map((name, idx) => ({
            number: idx + 1,
            name: name.replace(/^\d+\.\s*/, ''),
          }))}
          currentStep={step}
          onSelectStep={goStep}
        />
      </CardHeader>

      <CardContent className="pt-4 space-y-5 text-xs">
        {isLockedForAthlete && (
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-800 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
            <Lock className="h-4 w-4 shrink-0 mt-0.5 text-slate-600 dark:text-slate-300" />
            <div>
              <div className="font-semibold">Changes go through your nutritionist.</div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Your Nutrition check-up has started, so edits to this starter form are managed with your nutritionist.
              </div>
            </div>
          </div>
        )}

        <ErrorSummary errors={errors} />

        {/* STEP 1: FOOD PREFERENCE */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                1. Food preference
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Select the option that best describes what you eat.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {FOOD_PREFERENCE_OPTIONS.map((opt) => {
                const selected = storedForm.foodPreference === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={isLockedForAthlete}
                    onClick={() =>
                      saveNutritionStarterDraft(
                        athleteId,
                        {
                          foodPreference: opt as FoodPreferenceOption,
                          foodPreferenceOther:
                            opt === 'Other' ? storedForm.foodPreferenceOther ?? '' : undefined,
                        },
                        'foodPreference'
                      )
                    }
                    className={cn(
                      'min-h-[48px] rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer disabled:opacity-60',
                      selected
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    )}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {storedForm.foodPreference === 'Other' && (
              <div className="space-y-1">
                <label className="font-medium block">Please describe *</label>
                <input
                  disabled={isLockedForAthlete}
                  value={storedForm.foodPreferenceOther ?? ''}
                  onChange={(e) =>
                    saveNutritionStarterDraft(
                      athleteId,
                      { foodPreferenceOther: e.target.value },
                      'foodPreference'
                    )
                  }
                  placeholder="Describe your food preference..."
                  className="min-h-[48px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}
          </div>
        )}

        {/* STEP 2: ALLERGIES AND INTOLERANCES */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  2. Allergies and intolerances
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Select &ldquo;None known&rdquo; or list each food allergy or intolerance.
                </p>
              </div>
              <button
                type="button"
                disabled={isLockedForAthlete}
                onClick={() =>
                  saveNutritionStarterDraft(
                    athleteId,
                    {
                      noKnownAllergies: !storedForm.noKnownAllergies,
                      allergies: !storedForm.noKnownAllergies ? [] : storedForm.allergies,
                    },
                    'allergies'
                  )
                }
                className={cn(
                  'min-h-[48px] rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-60',
                  storedForm.noKnownAllergies
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                )}
              >
                None known
              </button>
            </div>

            {!storedForm.noKnownAllergies && (
              <div className="space-y-3">
                {storedForm.allergies.map((row, idx) => (
                  <div
                    key={row.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Item {idx + 1}
                      </span>
                      {!isLockedForAthlete && (
                        <button
                          type="button"
                          onClick={() => removeAllergyRow(row.id)}
                          aria-label={`Remove allergy ${idx + 1}`}
                          className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Allergen
                        </label>
                        <select
                          disabled={isLockedForAthlete}
                          value={row.allergen}
                          onChange={(e) =>
                            updateAllergyRow(row.id, {
                              allergen: e.target.value as AllergenOption,
                              otherAllergen:
                                e.target.value === 'Other' ? row.otherAllergen ?? '' : undefined,
                            })
                          }
                          className="min-h-[48px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {ALLERGEN_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Severity
                        </label>
                        <select
                          disabled={isLockedForAthlete}
                          value={row.severity}
                          onChange={(e) =>
                            updateAllergyRow(row.id, {
                              severity: e.target.value as AllergySeverity,
                            })
                          }
                          className="min-h-[48px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {SEVERITIES.map((sev) => (
                            <option key={sev} value={sev}>
                              {sev}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {row.allergen === 'Other' && (
                      <input
                        disabled={isLockedForAthlete}
                        value={row.otherAllergen ?? ''}
                        onChange={(e) =>
                          updateAllergyRow(row.id, { otherAllergen: e.target.value })
                        }
                        placeholder="Specify allergen..."
                        className="min-h-[48px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    )}
                    <input
                      disabled={isLockedForAthlete}
                      value={row.note ?? ''}
                      onChange={(e) => updateAllergyRow(row.id, { note: e.target.value })}
                      placeholder="Optional note (e.g., reaction or trigger context)"
                      className="min-h-[48px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                ))}

                {!isLockedForAthlete && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-[48px]"
                    onClick={addAllergyRow}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add allergy or intolerance</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 3: FOODS TO AVOID */}
        {step === 3 && (
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                3. Foods to avoid
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                List any foods you prefer not to eat or avoid for cultural, religious, or personal reasons.
              </p>
            </div>
            <textarea
              disabled={isLockedForAthlete}
              rows={4}
              value={storedForm.foodsToAvoid}
              onChange={(e) =>
                saveNutritionStarterDraft(
                  athleteId,
                  { foodsToAvoid: e.target.value },
                  'foodsToAvoid'
                )
              }
              placeholder="Optional — e.g., mushrooms, very spicy food before morning training..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        )}

        {/* STEP 4: DAILY ROUTINE AND MEAL TIMES */}
        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                4. Daily routine and meal times
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Share your usual training, study/work schedule, and normal meal times.
              </p>
            </div>
            <div className="space-y-1">
              <label className="font-medium block">Daily routine</label>
              <textarea
                disabled={isLockedForAthlete}
                rows={3}
                value={storedForm.dailyRoutine}
                onChange={(e) =>
                  saveNutritionStarterDraft(
                    athleteId,
                    { dailyRoutine: e.target.value },
                    'routine'
                  )
                }
                placeholder="e.g., Morning session 06:30, classes 10:00–13:00, evening gym 16:30"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium block">Usual meal times</label>
              <textarea
                disabled={isLockedForAthlete}
                rows={3}
                value={storedForm.mealTimes}
                onChange={(e) =>
                  saveNutritionStarterDraft(
                    athleteId,
                    { mealTimes: e.target.value },
                    'routine'
                  )
                }
                placeholder="e.g., Pre-session snack 06:00, breakfast 09:00, lunch 13:30, dinner 20:30"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
        )}

        {/* STEP 5: SUPPLEMENTS ALREADY TAKEN */}
        {step === 5 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  5. Supplements already taken
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Telling us is fine. No one is blamed.
                </p>
              </div>
              <button
                type="button"
                disabled={isLockedForAthlete}
                onClick={() =>
                  saveNutritionStarterDraft(
                    athleteId,
                    {
                      noSupplementsTaken: !storedForm.noSupplementsTaken,
                      supplements: !storedForm.noSupplementsTaken
                        ? []
                        : storedForm.supplements,
                    },
                    'supplements'
                  )
                }
                className={cn(
                  'min-h-[48px] rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-60',
                  storedForm.noSupplementsTaken
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                )}
              >
                None taken
              </button>
            </div>

            {!storedForm.noSupplementsTaken && (
              <div className="space-y-3">
                {storedForm.supplements.map((sup, idx) => (
                  <div
                    key={sup.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Supplement {idx + 1}
                      </span>
                      {!isLockedForAthlete && (
                        <button
                          type="button"
                          onClick={() => removeSupplementRow(sup.id)}
                          aria-label={`Remove supplement ${idx + 1}`}
                          className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          What
                        </label>
                        <input
                          disabled={isLockedForAthlete}
                          value={sup.what}
                          onChange={(e) =>
                            updateSupplementRow(sup.id, { what: e.target.value })
                          }
                          placeholder="Product or item name"
                          className="min-h-[48px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Who advised
                        </label>
                        <input
                          disabled={isLockedForAthlete}
                          value={sup.whoAdvised}
                          onChange={(e) =>
                            updateSupplementRow(sup.id, { whoAdvised: e.target.value })
                          }
                          placeholder="e.g., S&C Coach, Family, Self"
                          className="min-h-[48px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                    </div>
                    <input
                      disabled={isLockedForAthlete}
                      value={sup.note ?? ''}
                      onChange={(e) =>
                        updateSupplementRow(sup.id, { note: e.target.value })
                      }
                      placeholder="Optional note (when or why you take it)"
                      className="min-h-[48px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                ))}

                {!isLockedForAthlete && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-[48px]"
                    onClick={addSupplementRow}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add supplement</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 6: REVIEW */}
        {step === 6 && (
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                6. Review
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Check your answers below before submitting.
              </p>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              <div className="p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">Food preference</span>
                  <button
                    type="button"
                    onClick={() => goStep(1)}
                    className="text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
                <div className="text-slate-700 dark:text-slate-300">
                  {storedForm.foodPreference
                    ? storedForm.foodPreference === 'Other'
                      ? `Other: ${storedForm.foodPreferenceOther || '—'}`
                      : storedForm.foodPreference
                    : 'Not selected'}
                </div>
              </div>

              <div className="p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">Allergies and intolerances</span>
                  <button
                    type="button"
                    onClick={() => goStep(2)}
                    className="text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
                <div className="text-slate-700 dark:text-slate-300">
                  {storedForm.noKnownAllergies
                    ? 'None known'
                    : storedForm.allergies.length === 0
                    ? 'Not answered'
                    : storedForm.allergies
                        .map(
                          (a) =>
                            `${a.allergen === 'Other' ? a.otherAllergen || 'Other' : a.allergen} (${a.severity})${a.note ? ` — ${a.note}` : ''}`
                        )
                        .join('; ')}
                </div>
              </div>

              <div className="p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">Foods to avoid</span>
                  <button
                    type="button"
                    onClick={() => goStep(3)}
                    className="text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
                <div className="text-slate-700 dark:text-slate-300">
                  {storedForm.foodsToAvoid.trim() || 'None listed'}
                </div>
              </div>

              <div className="p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">Daily routine and meal times</span>
                  <button
                    type="button"
                    onClick={() => goStep(4)}
                    className="text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
                <div className="text-slate-700 dark:text-slate-300 space-y-1">
                  <div>
                    <span className="text-slate-500">Routine:</span>{' '}
                    {storedForm.dailyRoutine.trim() || 'Not entered'}
                  </div>
                  <div>
                    <span className="text-slate-500">Meal times:</span>{' '}
                    {storedForm.mealTimes.trim() || 'Not entered'}
                  </div>
                </div>
              </div>

              <div className="p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">Supplements already taken</span>
                  <button
                    type="button"
                    onClick={() => goStep(5)}
                    className="text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
                <div className="text-slate-700 dark:text-slate-300">
                  {storedForm.noSupplementsTaken
                    ? 'None taken'
                    : storedForm.supplements.length === 0
                    ? 'None listed'
                    : storedForm.supplements
                        .map(
                          (s) =>
                            `${s.what || 'Item'} (advised by ${s.whoAdvised || '—'})${s.note ? ` — ${s.note}` : ''}`
                        )
                        .join('; ')}
                </div>
              </div>
            </div>

            {storedForm.status === 'Submitted' && (
              <div className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 p-2.5 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Starter form submitted</span>
              </div>
            )}
          </div>
        )}

        <StickyActionBar
          saveStatus={{
            state: storedForm.lastSavedAt ? 'saved' : 'idle',
            timeLabel: savedTimeLabel,
          }}
          leftActions={
            <div className="flex items-center gap-2">
              {onDoneEditing && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[48px] sm:min-h-0"
                  onClick={onDoneEditing}
                >
                  Close
                </Button>
              )}
              {step > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[48px] sm:min-h-0"
                  onClick={() => goStep(step - 1)}
                >
                  Back
                </Button>
              )}
            </div>
          }
          rightActions={
            <div className="flex items-center gap-2">
              {step < 6 ? (
                <Button
                  type="button"
                  className="min-h-[48px] sm:min-h-0"
                  onClick={() => goStep(step + 1)}
                >
                  Next
                </Button>
              ) : (
                !isLockedForAthlete && (
                  <Button
                    type="button"
                    className="min-h-[48px] sm:min-h-0"
                    onClick={handleSubmit}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {storedForm.status === 'Submitted'
                        ? 'Save updates'
                        : 'Submit starter form'}
                    </span>
                  </Button>
                )
              )}
            </div>
          }
        />
      </CardContent>
    </Card>
  );
}
