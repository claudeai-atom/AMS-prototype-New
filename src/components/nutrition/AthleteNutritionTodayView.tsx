import {
  AlertCircle,
  CheckCircle2,
  CircleDot,
  Clock,
  Droplets,
  History,
  Info,
  MinusCircle,
  RotateCcw,
  Utensils,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeMealCoverageAndFollowed,
  didTrainingChangeForAthleteOnDate,
  getActiveActionCardsForAthlete,
  getActiveAssignmentsForAthlete,
  getAthleteConsentStatus,
  getAthleteEffectiveCoverageLimit,
  getPublishedPlanForAthlete,
  getSlotsForDayType,
  hasEverHadAssignmentForAthlete,
  isSlotAllDoNotFollow,
  isWithinLateEntryWindow,
  suggestDayTypeFromCalendar,
} from '../../lib/nutritionRules';
import { getPublicSessions } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { addDays, cn, formatDateCompact, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type {
  Athlete,
  NutritionDayType,
  NutritionMealCheckStatus,
  NutritionMealLogEntry,
} from '../../types/ams';
import { StatusChip } from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';

const MEAL_CHECK_CHOICES: Array<{
  status: NutritionMealCheckStatus;
  icon: typeof CheckCircle2;
}> = [
  { status: 'Had it', icon: CheckCircle2 },
  { status: 'Partly', icon: CircleDot },
  { status: 'Missed', icon: MinusCircle },
];

export function AthleteNutritionTodayView({
  athlete,
  mode,
}: {
  athlete: Athlete;
  mode: 'today' | 'week';
}) {
  const {
    demoClock,
    rosters,
    sessions,
    nutritionAssignments,
    nutritionConsents,
    nutritionPlans,
    nutritionMealLogs,
    nutritionActionCards,
    nutritionFollowUps,
    nutritionAdminSettings,
    nutritionInstructionAcks,
    logAthleteMealCheck,
    ateAsPlannedToday,
    undoAteAsPlanned,
    acknowledgePlanInstruction,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);
  const publicSessions = useMemo(() => getPublicSessions(sessions), [sessions]);

  const activeAssignments = getActiveAssignmentsForAthlete(
    athlete,
    nutritionAssignments,
    rosters,
    today
  );
  const primaryAssignment = activeAssignments[0];
  const hadPriorAssignment = hasEverHadAssignmentForAthlete(
    athlete,
    nutritionAssignments,
    rosters
  );
  const consentState = getAthleteConsentStatus(athlete, nutritionConsents, today);
  const publishedPlan = getPublishedPlanForAthlete(athlete.id, nutritionPlans);

  const [selectedDate, setSelectedDate] = useState(today);
  const [whatChangedOpen, setWhatChangedOpen] = useState(false);
  const [undoSnapshot, setUndoSnapshot] = useState<NutritionMealLogEntry[] | null>(null);
  const [readGuidanceOpen, setReadGuidanceOpen] = useState(false);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedDate(today);
  }, [today, athlete.id]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const lateWindowDays = useMemo(() => {
    const list: string[] = [today];
    for (let offset = 1; offset <= 7; offset += 1) {
      const d = addDays(today, -offset);
      if (
        isWithinLateEntryWindow(d, today, nutritionAdminSettings.lateMealEntryHours)
      ) {
        list.push(d);
      }
    }
    return list;
  }, [today, nutritionAdminSettings.lateMealEntryHours]);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)),
    [today]
  );

  const coverageLimitPct = getAthleteEffectiveCoverageLimit(
    athlete.id,
    nutritionFollowUps,
    nutritionAdminSettings
  );

  const weekSummary = useMemo(
    () =>
      computeMealCoverageAndFollowed({
        plan: publishedPlan,
        logs: nutritionMealLogs,
        dates: weekDates,
        publicSessions,
        athleteId: athlete.id,
        coverageLimitPct,
        today,
      }),
    [publishedPlan, nutritionMealLogs, weekDates, publicSessions, athlete.id, coverageLimitPct, today]
  );

  const trainingChanged = didTrainingChangeForAthleteOnDate(
    athlete.id,
    publishedPlan,
    publicSessions,
    today
  );

  const activeCards = getActiveActionCardsForAthlete(
    athlete,
    nutritionActionCards,
    rosters,
    today
  );

  // Guard: consent required before plan/meals are shown
  if (!consentState.hasActiveConsent) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-xs text-slate-600 dark:text-slate-300">
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {primaryAssignment
              ? 'Consent is needed before your nutrition plan can be shown.'
              : 'No active nutrition plan right now.'}
          </p>
          <p className="mt-1 text-slate-500">
            Open the Profile &amp; Consent tab to view or update consent.
          </p>
        </CardContent>
      </Card>
    );
  }

  // Guard: no published plan yet
  if (!publishedPlan) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-xs space-y-2">
          <Clock className="mx-auto h-5 w-5 text-slate-500" />
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {!primaryAssignment && hadPriorAssignment
              ? 'Review pending'
              : 'Plan being prepared.'}
          </div>
          <p className="text-slate-500 max-w-sm mx-auto">
            {!primaryAssignment && hadPriorAssignment
              ? 'Your nutrition support period ended. A new assignment can be arranged by your centre.'
              : 'Your nutritionist is preparing your meal plan.'}
          </p>
        </CardContent>
      </Card>
    );
  }

  const assignmentEnded = !primaryAssignment && hadPriorAssignment;
  const activeDayType: NutritionDayType =
    selectedDate === today
      ? publishedPlan.confirmedDayType ??
        publishedPlan.suggestedDayType ??
        suggestDayTypeFromCalendar(athlete.id, publicSessions, today)
      : publishedPlan.dayVersions.some(
          (dv) => dv.dayType === suggestDayTypeFromCalendar(athlete.id, publicSessions, selectedDate)
        )
      ? suggestDayTypeFromCalendar(athlete.id, publicSessions, selectedDate)
      : publishedPlan.confirmedDayType ?? publishedPlan.dayVersions[0]?.dayType ?? 'Hard';

  const slotsForSelectedDay = getSlotsForDayType(publishedPlan, activeDayType);
  const isSelectedDateAllowed = isWithinLateEntryWindow(
    selectedDate,
    today,
    nutritionAdminSettings.lateMealEntryHours
  );

  const instructionAcked = nutritionInstructionAcks.some(
    (a) =>
      a.athleteId === athlete.id &&
      a.planId === publishedPlan.id &&
      a.version === publishedPlan.version &&
      a.instructionKey === 'main-instruction'
  );

  const guidanceReadAcked =
    readGuidanceOpen ||
    nutritionInstructionAcks.some(
      (a) =>
        a.athleteId === athlete.id &&
        a.planId === publishedPlan.id &&
        a.version === publishedPlan.version &&
        a.instructionKey === 'timing-guidance'
    );

  const handleAteAsPlanned = () => {
    const res = ateAsPlannedToday(athlete.id);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not save meals.');
      return;
    }
    setUndoSnapshot(res.previousSnapshot ?? []);
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setUndoSnapshot(null);
      undoTimerRef.current = null;
    }, 5000);
    showActionToast('Marked today’s planned meals as Had it.');
  };

  const handleUndoAteAsPlanned = () => {
    if (!undoSnapshot) return;
    undoAteAsPlanned(undoSnapshot);
    setUndoSnapshot(null);
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    showActionToast('Undid Ate as planned.');
  };

  if (mode === 'week') {
    return (
      <div className="space-y-4 w-full max-w-full">
        {assignmentEnded && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
            <div className="font-semibold">Review pending</div>
            <p className="mt-0.5 text-slate-500">
              Your support period ended. You can keep viewing your current plan.
            </p>
          </div>
        )}

        {/* Two separate measures — never combined or compared */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Card>
            <CardContent className="py-4">
              <div className="text-xs text-slate-500">Logging coverage (7 days)</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {weekSummary.coveragePct !== null ? `${weekSummary.coveragePct}%` : 'No data'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                {weekSummary.mealsLogged} / {weekSummary.mealsPlanned} meals logged
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="py-4">
              <div className="text-xs text-slate-500">Plan followed (7 days)</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {weekSummary.belowCoverageLimit || weekSummary.followedPct === null
                  ? 'Not enough data'
                  : `${weekSummary.followedPct}%`}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {weekSummary.belowCoverageLimit
                  ? `Shown when coverage reaches ${weekSummary.coverageLimitPct}%`
                  : 'Calculated from your logged meals only'}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Calm Day-by-Day Summary */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Last 7 days</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 px-4 dark:divide-slate-800 text-xs">
            {[...weekDates].reverse().map((d) => {
              const daySum = computeMealCoverageAndFollowed({
                plan: publishedPlan,
                logs: nutritionMealLogs,
                dates: [d],
                publicSessions,
                athleteId: athlete.id,
                coverageLimitPct,
                today,
              });
              const canLateFill = isWithinLateEntryWindow(
                d,
                today,
                nutritionAdminSettings.lateMealEntryHours
              );
              return (
                <div
                  key={d}
                  className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {d === today ? `Today · ${formatDateCompact(d)}` : formatDateCompact(d)}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                      {daySum.mealsPlanned === 0 ? (
                        <span>No meals planned</span>
                      ) : daySum.mealsLogged === 0 ? (
                        <StatusChip
                          label="No data"
                          tone="neutral"
                          icon={<Clock className="h-3 w-3 shrink-0" />}
                        />
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            Had it: {daySum.hadItCount}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <CircleDot className="h-3.5 w-3.5 text-slate-500" />
                            Partly: {daySum.partlyCount}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <MinusCircle className="h-3.5 w-3.5 text-slate-500" />
                            Missed: {daySum.missedCount}
                          </span>
                          {daySum.noDataCount > 0 && (
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-500">
                              <Clock className="h-3 w-3" />
                              No data: {daySum.noDataCount}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  {canLateFill && daySum.mealsPlanned > 0 && (
                    <span className="text-[11px] text-slate-500">
                      Open in Today &amp; recent view
                    </span>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    );
  }

  // TODAY VIEW
  return (
    <div className="space-y-4 w-full max-w-full">
      {/* Status banners */}
      {assignmentEnded && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
          <div className="font-semibold">Review pending</div>
          <p className="mt-0.5 text-slate-500">
            Your support period ended. You can keep viewing your current plan.
          </p>
        </div>
      )}

      {trainingChanged && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-3 text-xs text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-100"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
          <span className="font-medium">Training changed; check today&apos;s plan.</span>
        </div>
      )}

      {/* Plan Summary & "What changed" */}
      <Card>
        <CardContent className="pt-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip
                  label={`Day type: ${activeDayType}`}
                  tone="indigo"
                  icon={<Utensils className="h-3 w-3 shrink-0" />}
                />
                <StatusChip label={`Plan v${publishedPlan.version}`} tone="neutral" />
              </div>
              {publishedPlan.goal && (
                <p className="mt-2 text-slate-700 dark:text-slate-200 font-medium">
                  {publishedPlan.goal}
                </p>
              )}
            </div>

            {(publishedPlan.versions.length > 0 || publishedPlan.whatChanged) && (
              <Button
                type="button"
                variant="outline"
                className="min-h-[48px] px-4 text-xs shrink-0"
                onClick={() => setWhatChangedOpen(true)}
              >
                <History className="h-4 w-4" />
                <span>What changed</span>
              </Button>
            )}
          </div>

          {/* Primary first button on Today: Ate as planned */}
          {selectedDate === today && (
            <div className="pt-1 space-y-2">
              <Button
                type="button"
                className="min-h-[48px] w-full text-sm font-semibold"
                onClick={handleAteAsPlanned}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Ate as planned</span>
              </Button>
              {undoSnapshot && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-2 text-xs text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-100">
                  <span>All active meals for today marked Had it.</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-[48px] px-3 shrink-0"
                    onClick={handleUndoAteAsPlanned}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Undo</span>
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Active Action Cards (if any) */}
      {activeCards.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Today&apos;s helpful reminders</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {activeCards.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {c.title}
                </span>
                <span className="text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
                  Until {formatDateCompact(c.validTo)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Important Instruction (requires Got it) & Timing Guidance (Read) */}
      {(publishedPlan.instructions.trim() ||
        publishedPlan.hydrationNotes.trim() ||
        publishedPlan.beforeTrainingNotes.trim() ||
        publishedPlan.duringTrainingNotes.trim() ||
        publishedPlan.afterTrainingNotes.trim() ||
        publishedPlan.competitionNotes.trim()) && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Droplets className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>Instructions &amp; timing</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {publishedPlan.instructions.trim() && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2 dark:border-indigo-900 dark:bg-indigo-950/30">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Important instruction
                </div>
                <p className="text-slate-700 dark:text-slate-200">
                  {publishedPlan.instructions}
                </p>
                {instructionAcked ? (
                  <StatusChip
                    label="Got it"
                    tone="indigo"
                    icon={<CheckCircle2 className="h-3 w-3 shrink-0" />}
                  />
                ) : (
                  <Button
                    type="button"
                    className="min-h-[48px] w-full sm:w-auto"
                    onClick={() => {
                      const res = acknowledgePlanInstruction(
                        athlete.id,
                        publishedPlan.id,
                        publishedPlan.version,
                        'main-instruction'
                      );
                      if (res.ok) showActionToast('Marked Got it.');
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Got it</span>
                  </Button>
                )}
              </div>
            )}

            <div className="space-y-2 text-slate-700 dark:text-slate-300">
              {publishedPlan.hydrationNotes.trim() && (
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Hydration:{' '}
                  </span>
                  {publishedPlan.hydrationNotes}
                </div>
              )}
              {publishedPlan.beforeTrainingNotes.trim() && (
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Before training:{' '}
                  </span>
                  {publishedPlan.beforeTrainingNotes}
                </div>
              )}
              {publishedPlan.duringTrainingNotes.trim() && (
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    During training:{' '}
                  </span>
                  {publishedPlan.duringTrainingNotes}
                </div>
              )}
              {publishedPlan.afterTrainingNotes.trim() && (
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    After training:{' '}
                  </span>
                  {publishedPlan.afterTrainingNotes}
                </div>
              )}
              {publishedPlan.competitionNotes.trim() && (
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Competition:{' '}
                  </span>
                  {publishedPlan.competitionNotes}
                </div>
              )}
            </div>

            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                className="min-h-[48px] w-full sm:w-auto"
                onClick={() => {
                  setReadGuidanceOpen(true);
                  acknowledgePlanInstruction(
                    athlete.id,
                    publishedPlan.id,
                    publishedPlan.version,
                    'timing-guidance'
                  );
                }}
              >
                <Info className="h-4 w-4" />
                <span>{guidanceReadAcked ? 'Read ✓' : 'Read'}</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Day Picker for Today + Late Entry Window (48h default) */}
      <div className="flex flex-wrap items-center gap-2">
        {lateWindowDays.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setSelectedDate(d)}
            className={cn(
              'min-h-[48px] rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors',
              selectedDate === d
                ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-100'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
            )}
          >
            {d === today ? 'Today' : formatDateCompact(d)}
          </button>
        ))}
      </div>

      {/* Meal Slots & 3-Tap Meal Check */}
      <div className="space-y-3">
        {slotsForSelectedDay.map((slot) => {
          const allDoNotFollow = isSlotAllDoNotFollow(slot);
          const hasAnyDoNotFollow = slot.items.some((item) => Boolean(item.doNotFollow));
          const existingLog = nutritionMealLogs.find(
            (l) =>
              l.athleteId === athlete.id &&
              l.scheduledDate === selectedDate &&
              (l.slotId === slot.id || l.slotName === slot.slotName)
          );

          return (
            <Card key={slot.id}>
              <CardContent className="pt-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {slot.slotName}
                    </div>
                    {slot.timeOffset && (
                      <div className="text-[11px] text-slate-500">{slot.timeOffset}</div>
                    )}
                  </div>

                  {hasAnyDoNotFollow ? (
                    <StatusChip
                      label="Do not follow"
                      tone="neutral"
                      icon={<AlertCircle className="h-3 w-3 shrink-0" />}
                    />
                  ) : existingLog ? (
                    <div className="text-right space-y-0.5">
                      <StatusChip
                        label={existingLog.status}
                        tone={existingLog.status === 'Had it' ? 'indigo' : 'neutral'}
                        icon={
                          existingLog.status === 'Had it' ? (
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                          ) : existingLog.status === 'Partly' ? (
                            <CircleDot className="h-3 w-3 shrink-0" />
                          ) : (
                            <MinusCircle className="h-3 w-3 shrink-0" />
                          )
                        }
                      />
                      <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                        Logged at {existingLog.loggedAt.slice(11, 16)}
                      </div>
                    </div>
                  ) : (
                    <StatusChip
                      label="No data"
                      tone="neutral"
                      icon={<Clock className="h-3 w-3 shrink-0" />}
                    />
                  )}
                </div>

                {/* Meal Items */}
                <ul className="space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  {slot.items.map((item) =>
                    item.doNotFollow ? (
                      <li
                        key={item.id}
                        className="flex flex-col gap-1 text-slate-800 dark:text-slate-200"
                      >
                        <div className="flex items-center gap-2 font-semibold">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                          <span>Do not follow</span>
                        </div>
                        <span className="text-slate-600 dark:text-slate-300">
                          Your nutritionist is updating this meal.
                        </span>
                      </li>
                    ) : (
                      <li key={item.id} className="text-slate-700 dark:text-slate-200">
                        <span className="font-medium">{item.foodGroup}</span>
                        {item.householdPortion ? (
                          <span className="text-slate-500"> · {item.householdPortion}</span>
                        ) : null}
                      </li>
                    )
                  )}
                </ul>

                {slot.swapNotes && !allDoNotFollow && (
                  <p className="text-[11px] text-slate-500">{slot.swapNotes}</p>
                )}

                {/* Meal Check Buttons (48px touch targets; disabled if Do not follow) */}
                {!allDoNotFollow && isSelectedDateAllowed && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {MEAL_CHECK_CHOICES.map(({ status, icon: Icon }) => {
                      const active = existingLog?.status === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          onClick={() => {
                            const res = logAthleteMealCheck({
                              athleteId: athlete.id,
                              planId: publishedPlan.id,
                              slotId: slot.id,
                              slotName: slot.slotName,
                              dayType: activeDayType,
                              scheduledDate: selectedDate,
                              status,
                            });
                            if (!res.ok) {
                              showErrorToast(res.error ?? 'Could not save check.');
                            }
                          }}
                          className={cn(
                            'min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-medium cursor-pointer transition-colors',
                            active
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-100'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          )}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{status}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* What changed Modal */}
      <Dialog open={whatChangedOpen} onOpenChange={setWhatChangedOpen}>
        <DialogContent className="max-w-md w-[calc(100vw-24px)] rounded-xl">
          <DialogHeader>
            <DialogTitle>What changed</DialogTitle>
            <DialogDescription>
              Published plan versions for your current nutrition support.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs max-h-80 overflow-y-auto">
            {publishedPlan.versions.length === 0 ? (
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div className="font-semibold">Version {publishedPlan.version}</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {publishedPlan.whatChanged || 'Initial plan published.'}
                </p>
              </div>
            ) : (
              [...publishedPlan.versions]
                .sort((a, b) => b.version - a.version)
                .map((ver) => (
                  <div
                    key={ver.version}
                    className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Version {ver.version}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {formatDateCompact(ver.publishedAt.slice(0, 10))}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      {ver.whatChanged}
                    </p>
                  </div>
                ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
