import {
  AlertCircle,
  Ban,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  Lock,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  evaluatePlanPublishChecks,
  formatTemplateChoiceLabel,
  getAthleteConsentStatus,
} from '../../lib/nutritionRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { cn, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  ALLERGEN_OPTIONS,
  NUTRITION_DAY_TYPES,
  NUTRITION_TEMPLATE_PREFERENCES,
  type AllergenOption,
  type Athlete,
  type NutritionDayType,
  type NutritionMealItem,
  type NutritionPlan,
  type NutritionTemplatePreference,
} from '../../types/ams';
import { ConfirmDialog, StatusChip } from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';

export function NutritionPlanBuilder({
  athlete,
  assignmentEnded = false,
  onJumpToSection,
}: {
  athlete: Athlete;
  assignmentEnded?: boolean;
  onJumpToSection?: (target: 'profile' | 'targets' | 'consent') => void;
}) {
  const {
    demoClock,
    athletes,
    nutritionTemplates,
    nutritionPlans,
    nutritionStarterForms,
    nutritionTargets,
    nutritionConsents,
    createNutritionPlan,
    createNewPlanVersionDraft,
    saveNutritionPlanDraft,
    confirmPlanDayType,
    publishNutritionPlan,
    endNutritionPlan,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);

  const athletePlans = useMemo(
    () =>
      nutritionPlans
        .filter((p) => p.athleteId === athlete.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [nutritionPlans, athlete.id]
  );

  const draftPlan = athletePlans.find((p) => p.status === 'Draft');
  const publishedPlan = athletePlans.find((p) => p.status === 'Published');
  const endedPlans = athletePlans.filter((p) => p.status === 'Ended');

  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const activePlan =
    athletePlans.find((p) => p.id === selectedPlanId) ??
    draftPlan ??
    publishedPlan ??
    endedPlans[0];

  const [activeDayTab, setActiveDayTab] = useState<NutritionDayType>('Hard');
  const [newPlanModalOpen, setNewPlanModalOpen] = useState(false);
  const [newSourceType, setNewSourceType] = useState<'Template' | 'Copy' | 'Blank'>('Template');
  const [selectedTplId, setSelectedTplId] = useState('');
  const [selectedCopyPlanId, setSelectedCopyPlanId] = useState('');
  const [endPlanTarget, setEndPlanTarget] = useState<NutritionPlan | null>(null);
  const [versionsOpen, setVersionsOpen] = useState(false);

  const approvedTemplates = useMemo(
    () => nutritionTemplates.filter((t) => t.status === 'Approved'),
    [nutritionTemplates]
  );

  const copyablePlans = useMemo(
    () => nutritionPlans.filter((p) => p.versions.length > 0 || p.dayVersions.length > 0),
    [nutritionPlans]
  );

  const starterForm = nutritionStarterForms[athlete.id];
  const athleteTargets = nutritionTargets.filter((t) => t.athleteId === athlete.id);
  const consentState = getAthleteConsentStatus(athlete, nutritionConsents, today);

  const checkResult = useMemo(() => {
    if (!activePlan) return null;
    return evaluatePlanPublishChecks({
      plan: activePlan,
      starterForm,
      athleteTargets,
      athlete,
      today,
      consentState,
    });
  }, [activePlan, starterForm, athleteTargets, athlete, today, consentState]);

  const effectiveDayVersion = activePlan
    ? activePlan.dayVersions.find((dv) => dv.dayType === activeDayTab) ?? activePlan.dayVersions[0]
    : undefined;

  const openNewPlanModal = () => {
    setNewSourceType(approvedTemplates.length > 0 ? 'Template' : 'Blank');
    setSelectedTplId(approvedTemplates[0]?.id ?? '');
    setSelectedCopyPlanId(copyablePlans[0]?.id ?? '');
    setNewPlanModalOpen(true);
  };

  const handleCreatePlan = () => {
    const res = createNutritionPlan({
      athleteId: athlete.id,
      sourceType: newSourceType,
      sourceTemplateId: newSourceType === 'Template' ? selectedTplId : undefined,
      copiedFromPlanId: newSourceType === 'Copy' ? selectedCopyPlanId : undefined,
    });
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not create plan.');
      return;
    }
    showActionToast(
      newSourceType === 'Copy'
        ? 'Plan copied without athlete name, allergies, or personal notes.'
        : 'New draft plan created.'
    );
    if (res.planId) setSelectedPlanId(res.planId);
    setNewPlanModalOpen(false);
  };

  const addDayVersion = (dayType: NutritionDayType) => {
    if (!activePlan || activePlan.status !== 'Draft') return;
    if (activePlan.dayVersions.some((d) => d.dayType === dayType)) {
      setActiveDayTab(dayType);
      return;
    }
    saveNutritionPlanDraft(activePlan.id, {
      dayVersions: [
        ...activePlan.dayVersions,
        {
          id: `dv-${Date.now()}`,
          dayType,
          slots: [
            {
              id: `slot-${Date.now()}`,
              slotName: 'Breakfast',
              timeOffset: '08:00',
              items: [],
            },
          ],
        },
      ],
    });
    setActiveDayTab(dayType);
  };

  const updateDaySlots = (
    dayVersionId: string,
    updater: (slots: NonNullable<typeof effectiveDayVersion>['slots']) => NonNullable<typeof effectiveDayVersion>['slots']
  ) => {
    if (!activePlan || activePlan.status !== 'Draft') return;
    saveNutritionPlanDraft(activePlan.id, {
      dayVersions: activePlan.dayVersions.map((dv) =>
        dv.id === dayVersionId ? { ...dv, slots: updater(dv.slots) } : dv
      ),
    });
  };

  const addItemToPlanSlot = (dayVersionId: string, slotId: string) => {
    const item: NutritionMealItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      foodGroup: '',
      householdPortion: '',
      allergenTags: [],
      preferenceTag:
        starterForm?.foodPreference && starterForm.foodPreference !== 'Other'
          ? starterForm.foodPreference
          : 'Veg',
    };
    updateDaySlots(dayVersionId, (slots) =>
      slots.map((s) => (s.id === slotId ? { ...s, items: [...s.items, item] } : s))
    );
  };

  const handlePublish = () => {
    if (!activePlan) return;
    const res = publishNutritionPlan(activePlan.id, activePlan.whatChanged);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not publish plan.');
      return;
    }
    showActionToast(`Plan v${activePlan.version} published.`);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {assignmentEnded && (
            <StatusChip label="Review pending" tone="slate" icon={<Lock className="h-3 w-3" />} />
          )}
          {athletePlans.length > 0 && (
            <select
              aria-label="Select athlete plan"
              value={activePlan?.id ?? ''}
              onChange={(e) => setSelectedPlanId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {athletePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  v{p.version} · {p.status}
                  {p.publishedAt ? ` (${p.publishedAt.slice(0, 10)})` : ''}
                </option>
              ))}
            </select>
          )}
        </div>
        <Button type="button" size="sm" onClick={openNewPlanModal}>
          <Plus className="h-3.5 w-3.5" />
          <span>New plan</span>
        </Button>
      </div>

      {!activePlan ? (
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <div className="text-sm font-semibold">Plan: None</div>
            <p className="text-slate-500 max-w-md mx-auto">
              Start a nutrition plan from an approved template, copy another plan without personal details, or start blank.
            </p>
            <Button type="button" size="sm" onClick={openNewPlanModal}>
              <Plus className="h-3.5 w-3.5" />
              <span>New plan</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Check before publishing (always visible for Draft and Published) */}
          {checkResult && (
            <Card id="plan-publish-checks">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm">Check before publishing</CardTitle>
                  <StatusChip
                    label={checkResult.allPassed ? 'All checks pass' : 'Blocked'}
                    tone={checkResult.allPassed ? 'indigo' : 'slate'}
                    icon={
                      checkResult.allPassed ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertCircle className="h-3 w-3" />
                      )
                    }
                  />
                </div>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {checkResult.checks.map((chk) => (
                  <div
                    key={chk.key}
                    className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-medium">
                        {chk.passed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                        )}
                        <span>{chk.label}</span>
                      </div>
                      {!chk.passed && chk.reason && (
                        <p className="mt-1 text-[11px] text-slate-500">{chk.reason}</p>
                      )}
                    </div>
                    {!chk.passed && (
                      <button
                        type="button"
                        onClick={() => {
                          if (chk.jumpTarget === 'meals') {
                            document
                              .getElementById('plan-meals-section')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          } else {
                            onJumpToSection?.(chk.jumpTarget);
                          }
                        }}
                        className="shrink-0 text-[11px] font-medium text-indigo-700 underline dark:text-indigo-300 cursor-pointer"
                      >
                        Go to
                      </button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Plan Summary & Publish / Lifecycle Controls */}
          <Card>
            <CardHeader className="border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-sm">
                    Nutrition plan v{activePlan.version}
                  </CardTitle>
                  <StatusChip
                    label={
                      activePlan.status === 'Published'
                        ? `Published (v${activePlan.version})`
                        : activePlan.status
                    }
                    tone={activePlan.status === 'Published' ? 'indigo' : 'neutral'}
                  />
                  {assignmentEnded && <StatusChip label="Review pending" tone="slate" />}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activePlan.status === 'Published' && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const res = createNewPlanVersionDraft(activePlan.id);
                          if (res.ok && res.planId) {
                            setSelectedPlanId(res.planId);
                            showActionToast('Created new Draft version.');
                          }
                        }}
                      >
                        Revise (new version)
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setEndPlanTarget(activePlan)}
                      >
                        End plan
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {/* Day-type suggestion from calendar + confirm (never recalculates targets) */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <span className="font-medium">
                    Calendar day-type suggestion for {today}:{' '}
                    <strong>{activePlan.suggestedDayType ?? 'Moderate'}</strong>
                  </span>
                  <div className="text-[11px] text-slate-500">
                    Confirming day type updates today&apos;s meal view only and never recalculates targets.
                    {activePlan.confirmedDayType &&
                      ` · Confirmed: ${activePlan.confirmedDayType}`}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Confirm day type"
                    value={
                      activePlan.confirmedDayType ?? activePlan.suggestedDayType ?? 'Moderate'
                    }
                    onChange={(e) => {
                      const chosen = e.target.value as NutritionDayType;
                      confirmPlanDayType(activePlan.id, chosen);
                      setActiveDayTab(chosen);
                      showActionToast(`Confirmed day type: ${chosen}.`);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    {NUTRITION_DAY_TYPES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const d =
                        activePlan.confirmedDayType ??
                        activePlan.suggestedDayType ??
                        'Moderate';
                      confirmPlanDayType(activePlan.id, d);
                      setActiveDayTab(d);
                      showActionToast(`Confirmed day type: ${d}.`);
                    }}
                  >
                    <CalendarCheck className="h-3.5 w-3.5" />
                    <span>Confirm day type</span>
                  </Button>
                </div>
              </div>

              {/* Metadata & Goal */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-3 space-y-1">
                  <label className="font-medium block">Goal</label>
                  {activePlan.status === 'Draft' ? (
                    <input
                      value={activePlan.goal}
                      onChange={(e) =>
                        saveNutritionPlanDraft(activePlan.id, { goal: e.target.value })
                      }
                      placeholder="Plain-language goal for this plan..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                    />
                  ) : (
                    <div className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                      {activePlan.goal || '—'}
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="font-medium block">Start date</label>
                  <input
                    type="date"
                    disabled={activePlan.status !== 'Draft'}
                    value={activePlan.startDate}
                    onChange={(e) =>
                      saveNutritionPlanDraft(activePlan.id, { startDate: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium block">Review date</label>
                  <input
                    type="date"
                    disabled={activePlan.status !== 'Draft'}
                    value={activePlan.reviewDate}
                    onChange={(e) =>
                      saveNutritionPlanDraft(activePlan.id, { reviewDate: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium block">What changed</label>
                  <input
                    disabled={activePlan.status !== 'Draft'}
                    value={activePlan.whatChanged}
                    onChange={(e) =>
                      saveNutritionPlanDraft(activePlan.id, { whatChanged: e.target.value })
                    }
                    placeholder="Summary of changes in this version"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              {/* Linked Targets */}
              <div className="space-y-1.5">
                <div className="font-semibold">Linked targets</div>
                {athleteTargets.length === 0 ? (
                  <div className="text-slate-500">
                    No targets set yet. You can add targets on the Targets tab.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {athleteTargets.map((t) => {
                      const checked = activePlan.targetIds.includes(t.id);
                      return (
                        <label
                          key={t.id}
                          className="flex items-start gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800"
                        >
                          <input
                            type="checkbox"
                            disabled={activePlan.status !== 'Draft'}
                            checked={checked}
                            onChange={() => {
                              const nextIds = checked
                                ? activePlan.targetIds.filter((id) => id !== t.id)
                                : [...activePlan.targetIds, t.id];
                              saveNutritionPlanDraft(activePlan.id, { targetIds: nextIds });
                            }}
                          />
                          <div>
                            <div className="font-medium">
                              {t.name === 'Other' && t.customName ? t.customName : t.name}:{' '}
                              {t.valueOrRange} {t.unit}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Reason: {t.reason}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Day-type Versions & Meal Slots */}
              <div id="plan-meals-section" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold">Day-type meal options &amp; swaps</div>
                  {activePlan.status === 'Draft' && (
                    <div className="flex flex-wrap items-center gap-1">
                      {NUTRITION_DAY_TYPES.filter(
                        (d) => !activePlan.dayVersions.some((dv) => dv.dayType === d)
                      ).map((d) => (
                        <Button
                          key={d}
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => addDayVersion(d)}
                        >
                          + {d}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
                  {activePlan.dayVersions.map((dv) => (
                    <button
                      key={dv.id}
                      type="button"
                      onClick={() => setActiveDayTab(dv.dayType)}
                      className={cn(
                        'rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer',
                        effectiveDayVersion?.id === dv.id
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-500 dark:bg-indigo-950/50 dark:text-indigo-200'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      )}
                    >
                      {dv.dayType}
                    </button>
                  ))}
                </div>

                {effectiveDayVersion && (
                  <div className="space-y-3">
                    {effectiveDayVersion.slots.map((slot) => (
                      <div
                        key={slot.id}
                        className="rounded-lg border border-slate-200 p-3 space-y-2 dark:border-slate-800"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {activePlan.status === 'Draft' ? (
                            <div className="flex flex-wrap items-center gap-2 flex-1">
                              <input
                                value={slot.slotName}
                                onChange={(e) =>
                                  updateDaySlots(effectiveDayVersion.id, (slots) =>
                                    slots.map((s) =>
                                      s.id === slot.id ? { ...s, slotName: e.target.value } : s
                                    )
                                  )
                                }
                                className="rounded border border-slate-200 bg-white px-2.5 py-1 font-semibold dark:border-slate-700 dark:bg-slate-800"
                              />
                              <input
                                value={slot.timeOffset}
                                onChange={(e) =>
                                  updateDaySlots(effectiveDayVersion.id, (slots) =>
                                    slots.map((s) =>
                                      s.id === slot.id ? { ...s, timeOffset: e.target.value } : s
                                    )
                                  )
                                }
                                placeholder="Time offset"
                                className="rounded border border-slate-200 bg-white px-2.5 py-1 text-slate-600 dark:border-slate-700 dark:bg-slate-800"
                              />
                            </div>
                          ) : (
                            <div>
                              <span className="font-semibold">{slot.slotName}</span>{' '}
                              <span className="text-[11px] text-slate-500">
                                · {slot.timeOffset}
                              </span>
                            </div>
                          )}

                          {activePlan.status === 'Draft' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              onClick={() => addItemToPlanSlot(effectiveDayVersion.id, slot.id)}
                            >
                              <Plus className="h-3 w-3" />
                              <span>Add item</span>
                            </Button>
                          )}
                        </div>

                        {slot.items.map((item) => (
                          <div
                            key={item.id}
                            className={cn(
                              'rounded-lg border p-2.5 space-y-1.5',
                              item.doNotFollow
                                ? 'border-slate-900 bg-slate-100 dark:border-slate-300 dark:bg-slate-800'
                                : 'border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/30'
                            )}
                          >
                            {item.doNotFollow && (
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusChip
                                  label="Do not follow"
                                  tone="slate"
                                  icon={<Ban className="h-3 w-3" />}
                                />
                                {item.doNotFollowReason && (
                                  <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                                    {item.doNotFollowReason}
                                  </span>
                                )}
                              </div>
                            )}

                            {activePlan.status === 'Draft' ? (
                              <>
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1.5fr_1fr_130px_auto] items-center">
                                  <input
                                    value={item.foodGroup}
                                    onChange={(e) =>
                                      updateDaySlots(effectiveDayVersion.id, (slots) =>
                                        slots.map((s) =>
                                          s.id === slot.id
                                            ? {
                                                ...s,
                                                items: s.items.map((it) =>
                                                  it.id === item.id
                                                    ? { ...it, foodGroup: e.target.value }
                                                    : it
                                                ),
                                              }
                                            : s
                                        )
                                      )
                                    }
                                    placeholder="Food group / item"
                                    className="rounded border border-slate-200 bg-white px-2.5 py-1 dark:border-slate-700 dark:bg-slate-900"
                                  />
                                  <input
                                    value={item.householdPortion}
                                    onChange={(e) =>
                                      updateDaySlots(effectiveDayVersion.id, (slots) =>
                                        slots.map((s) =>
                                          s.id === slot.id
                                            ? {
                                                ...s,
                                                items: s.items.map((it) =>
                                                  it.id === item.id
                                                    ? { ...it, householdPortion: e.target.value }
                                                    : it
                                                ),
                                              }
                                            : s
                                        )
                                      )
                                    }
                                    placeholder="Household portion"
                                    className="rounded border border-slate-200 bg-white px-2.5 py-1 dark:border-slate-700 dark:bg-slate-900"
                                  />
                                  <select
                                    value={item.preferenceTag}
                                    onChange={(e) =>
                                      updateDaySlots(effectiveDayVersion.id, (slots) =>
                                        slots.map((s) =>
                                          s.id === slot.id
                                            ? {
                                                ...s,
                                                items: s.items.map((it) =>
                                                  it.id === item.id
                                                    ? {
                                                        ...it,
                                                        preferenceTag: e.target
                                                          .value as NutritionTemplatePreference,
                                                      }
                                                    : it
                                                ),
                                              }
                                            : s
                                        )
                                      )
                                    }
                                    className="rounded border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                                  >
                                    {NUTRITION_TEMPLATE_PREFERENCES.map((p) => (
                                      <option key={p} value={p}>
                                        {p}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateDaySlots(effectiveDayVersion.id, (slots) =>
                                        slots.map((s) =>
                                          s.id === slot.id
                                            ? {
                                                ...s,
                                                items: s.items.filter((it) => it.id !== item.id),
                                              }
                                            : s
                                        )
                                      )
                                    }
                                    aria-label="Remove item"
                                    className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] text-slate-500">Allergens:</span>
                                  {ALLERGEN_OPTIONS.map((alg) => (
                                    <label
                                      key={alg}
                                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] cursor-pointer dark:border-slate-700 dark:bg-slate-900"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={item.allergenTags.includes(alg)}
                                        onChange={() => {
                                          const has = item.allergenTags.includes(alg);
                                          const nextTags: AllergenOption[] = has
                                            ? item.allergenTags.filter((x) => x !== alg)
                                            : [...item.allergenTags, alg];
                                          updateDaySlots(effectiveDayVersion.id, (slots) =>
                                            slots.map((s) =>
                                              s.id === slot.id
                                                ? {
                                                    ...s,
                                                    items: s.items.map((it) =>
                                                      it.id === item.id
                                                        ? { ...it, allergenTags: nextTags }
                                                        : it
                                                    ),
                                                  }
                                                : s
                                            )
                                          );
                                        }}
                                      />
                                      <span>{alg}</span>
                                    </label>
                                  ))}
                                </div>
                              </>
                            ) : (
                              <div>
                                <div className="font-medium">{item.foodGroup}</div>
                                <div className="text-[11px] text-slate-500">
                                  Portion: {item.householdPortion} · Preference: {item.preferenceTag}
                                  {item.allergenTags.length > 0
                                    ? ` · Allergens: ${item.allergenTags.join(', ')}`
                                    : ''}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}

                        {activePlan.status === 'Draft' ? (
                          <input
                            value={slot.swapNotes ?? ''}
                            onChange={(e) =>
                              updateDaySlots(effectiveDayVersion.id, (slots) =>
                                slots.map((s) =>
                                  s.id === slot.id ? { ...s, swapNotes: e.target.value } : s
                                )
                              )
                            }
                            placeholder="Swap options (optional)"
                            className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                          />
                        ) : (
                          slot.swapNotes && (
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              <span className="font-medium">Swaps:</span> {slot.swapNotes}
                            </div>
                          )
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Hydration, Around Training, Competition, Instructions */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    { key: 'hydrationNotes', label: 'Hydration' },
                    { key: 'beforeTrainingNotes', label: 'Before training' },
                    { key: 'duringTrainingNotes', label: 'During training' },
                    { key: 'afterTrainingNotes', label: 'After training' },
                    { key: 'competitionNotes', label: 'Competition notes' },
                    { key: 'instructions', label: 'Instructions' },
                  ] as const
                ).map((field) => (
                  <div key={field.key} className="space-y-1">
                    <label className="font-medium block">{field.label}</label>
                    {activePlan.status === 'Draft' ? (
                      <textarea
                        rows={2}
                        value={activePlan[field.key]}
                        onChange={(e) =>
                          saveNutritionPlanDraft(activePlan.id, {
                            [field.key]: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                      />
                    ) : (
                      <div className="rounded-lg border border-slate-200 px-3 py-2 min-h-[40px] text-slate-700 dark:border-slate-800 dark:text-slate-300">
                        {activePlan[field.key] || '—'}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Publish Bar for Draft Plans */}
              {activePlan.status === 'Draft' && checkResult && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {checkResult.allPassed ? (
                      <span>Ready to publish as v{activePlan.version}.</span>
                    ) : (
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        Blocked: {checkResult.firstBlockingReason}
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!checkResult.allPassed}
                    onClick={handlePublish}
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Publish plan</span>
                  </Button>
                </div>
              )}

              {activePlan.status === 'Ended' && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                  Ended by {activePlan.endedByName} on{' '}
                  <span className="font-mono">{activePlan.endedAt?.replace('T', ' ')}</span> ·
                  Reason: {activePlan.endReason}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Earlier versions (readable by Nutritionist) */}
          {activePlan.versions.length > 0 && (
            <Card>
              <CardHeader className="py-3">
                <button
                  type="button"
                  onClick={() => setVersionsOpen((v) => !v)}
                  className="flex w-full items-center justify-between text-left cursor-pointer"
                >
                  <CardTitle className="flex items-center gap-2 text-xs">
                    <FileText className="h-4 w-4 text-slate-500" />
                    <span>Earlier published versions ({activePlan.versions.length})</span>
                  </CardTitle>
                  {versionsOpen ? (
                    <ChevronDown className="h-4 w-4 text-slate-500" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-500" />
                  )}
                </button>
              </CardHeader>
              {versionsOpen && (
                <CardContent className="pt-0 divide-y divide-slate-100 dark:divide-slate-800">
                  {[...activePlan.versions].reverse().map((snap) => (
                    <div key={snap.version} className="py-3 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">
                          Version {snap.version} · Published by {snap.publishedByName}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          {snap.publishedAt.replace('T', ' ')}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        <span className="font-medium">What changed:</span> {snap.whatChanged}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Goal: {snap.goal || '—'} · Targets included: {snap.targetSnapshots.length} ·
                        Day versions: {snap.dayVersions.map((d) => d.dayType).join(', ')}
                      </div>
                    </div>
                  ))}
                </CardContent>
              )}
            </Card>
          )}
        </>
      )}

      {/* New Plan Modal */}
      <Dialog open={newPlanModalOpen} onOpenChange={setNewPlanModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New plan</DialogTitle>
            <DialogDescription>
              Start from an approved template, copy another plan, or start blank.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              {(['Template', 'Copy', 'Blank'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setNewSourceType(src)}
                  className={cn(
                    'rounded-lg border px-3 py-2 font-medium cursor-pointer',
                    newSourceType === src
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'border-slate-200 dark:border-slate-700'
                  )}
                >
                  {src === 'Template'
                    ? 'From template'
                    : src === 'Copy'
                    ? 'Copy plan'
                    : 'Blank'}
                </button>
              ))}
            </div>

            {newSourceType === 'Template' && (
              <div className="space-y-1">
                <label className="font-medium block">Approved template</label>
                {approvedTemplates.length === 0 ? (
                  <div className="text-slate-500">No approved templates available.</div>
                ) : (
                  <select
                    value={selectedTplId}
                    onChange={(e) => setSelectedTplId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {approvedTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {formatTemplateChoiceLabel(t)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {newSourceType === 'Copy' && (
              <div className="space-y-2">
                <label className="font-medium block">Plan to copy</label>
                {copyablePlans.length === 0 ? (
                  <div className="text-slate-500">No existing plans to copy.</div>
                ) : (
                  <select
                    value={selectedCopyPlanId}
                    onChange={(e) => setSelectedCopyPlanId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {copyablePlans.map((p) => {
                      const owner = athletes.find((a) => a.id === p.athleteId);
                      return (
                        <option key={p.id} value={p.id}>
                          {owner?.name ?? p.athleteId} · v{p.version} ({p.status})
                        </option>
                      );
                    })}
                  </select>
                )}
                <div className="flex items-start gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                  <Copy className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>
                    Copying strips athlete name, allergies, personal notes, targets, and version history.
                  </span>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setNewPlanModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={
                  (newSourceType === 'Template' && !selectedTplId) ||
                  (newSourceType === 'Copy' && !selectedCopyPlanId)
                }
                onClick={handleCreatePlan}
              >
                Create draft plan
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* End Plan Confirm */}
      <ConfirmDialog
        open={Boolean(endPlanTarget)}
        onOpenChange={(o) => {
          if (!o) setEndPlanTarget(null);
        }}
        title={`End nutrition plan v${endPlanTarget?.version ?? ''}?`}
        description="Plans are only ended manually by a Nutritionist. Enter a short reason."
        confirmLabel="End plan"
        reasonRequired
        reasonLabel="Reason for ending plan"
        onConfirm={(reason) => {
          if (!endPlanTarget) return;
          const res = endNutritionPlan(endPlanTarget.id, reason);
          if (res.ok) showActionToast('Nutrition plan ended.');
          else showErrorToast(res.error ?? 'Could not end plan.');
          setEndPlanTarget(null);
        }}
      />
    </div>
  );
}
