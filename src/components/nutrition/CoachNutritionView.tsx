import {
  Apple,
  CheckCircle2,
  Clock,
  Droplets,
  Flag,
  Lock,
  ShieldAlert,
  Utensils,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  canCoachSeeAthleteForRequest,
  canCoachViewAthleteNutrition,
  computeMealCoverageAndFollowed,
  getActiveActionCardsForAthlete,
  getAthleteEffectiveCoverageLimit,
  getPublishedPlanForAthlete,
  getSlotsForDayType,
  isSlotAllDoNotFollow,
  suggestDayTypeFromCalendar,
} from '../../lib/nutritionRules';
import { getPublicSessions } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { addDays, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { Athlete } from '../../types/ams';
import { StatusChip } from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { CoachNutritionRequestControl } from './NutritionRequestModal';

const MANDATORY_COACH_BANNER =
  'Nutrition follow-through is never used for attendance, selection or punishment.';

export function CoachNutritionFollowupCard() {
  const {
    activeRole,
    activeUserId,
    demoClock,
    athletes,
    rosters,
    nutritionAssignments,
    nutritionConsents,
    nutritionCoachHides,
    nutritionAdminSettings,
    nutritionFollowUps,
    openAthleteProfile,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);

  const reminderAthletes = useMemo(() => {
    if (activeRole !== 'Coach' || nutritionAdminSettings.coachView === 'Off') return [];
    return athletes
      .filter((a) => {
        if (a.status === 'Deactivated') return false;
        const access = canCoachViewAthleteNutrition({
          athlete: a,
          coachUserId: activeUserId,
          rosters,
          assignments: nutritionAssignments,
          consents: nutritionConsents,
          coachHides: nutritionCoachHides,
          adminSettings: nutritionAdminSettings,
          today,
        });
        if (access.status !== 'ok') return false;
        return Boolean(nutritionFollowUps[a.id]?.needsReminder);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [
    activeRole,
    activeUserId,
    athletes,
    rosters,
    nutritionAssignments,
    nutritionConsents,
    nutritionCoachHides,
    nutritionAdminSettings,
    nutritionFollowUps,
    today,
  ]);

  if (activeRole !== 'Coach' || nutritionAdminSettings.coachView === 'Off') {
    return null;
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Apple className="h-4 w-4 text-slate-600 dark:text-slate-300" />
          <span>Nutrition follow-up ({reminderAthletes.length})</span>
        </CardTitle>
        <p className="text-[11px] text-slate-500">{MANDATORY_COACH_BANNER}</p>
      </CardHeader>
      <CardContent className="space-y-2 text-xs">
        {reminderAthletes.length === 0 ? (
          <p className="text-slate-500">No athletes currently marked Needs a reminder.</p>
        ) : (
          reminderAthletes.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800"
            >
              <button
                type="button"
                onClick={() => openAthleteProfile(a.id, 'nutrition')}
                className="font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 cursor-pointer"
              >
                {a.name}
              </button>
              <StatusChip
                label="Needs a reminder"
                tone="indigo"
                icon={<Flag className="h-3 w-3" />}
              />
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

export function CoachNutritionView({ athlete }: { athlete: Athlete }) {
  const {
    activeRole,
    activeUserId,
    demoClock,
    rosters,
    sessions,
    nutritionAssignments,
    nutritionConsents,
    nutritionCoachHides,
    nutritionAdminSettings,
    nutritionPlans,
    nutritionMealLogs,
    nutritionActionCards,
    nutritionFollowUps,
    markActionCardDone,
    coachAskNutritionistToReview,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);
  const publicSessions = useMemo(() => getPublicSessions(sessions), [sessions]);

  if (
    activeRole !== 'Coach' ||
    nutritionAdminSettings.coachView === 'Off' ||
    !canCoachSeeAthleteForRequest(athlete, activeUserId, rosters)
  ) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Lock className="mb-2 h-5 w-5 text-slate-500" />
          <h3 className="text-sm font-semibold">Not available</h3>
        </CardContent>
      </Card>
    );
  }

  const access = canCoachViewAthleteNutrition({
    athlete,
    coachUserId: activeUserId,
    rosters,
    assignments: nutritionAssignments,
    consents: nutritionConsents,
    coachHides: nutritionCoachHides,
    adminSettings: nutritionAdminSettings,
    today,
  });

  if (access.status === 'hidden') {
    return (
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          {MANDATORY_COACH_BANNER}
        </div>
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="mb-2 h-5 w-5 text-slate-500" />
            <h3 className="text-sm font-semibold">Not available</h3>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (access.status === 'no-support') {
    return (
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          {MANDATORY_COACH_BANNER}
        </div>
        <Card>
          <CardContent className="py-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Plan active: No
              </div>
              <p className="mt-1 text-slate-500">
                Active nutrition support and athlete consent are required before follow-up details are shown.
              </p>
            </div>
            <CoachNutritionRequestControl athlete={athlete} />
          </CardContent>
        </Card>
      </div>
    );
  }

  const publishedPlan = getPublishedPlanForAthlete(athlete.id, nutritionPlans);
  const coverageLimitPct = getAthleteEffectiveCoverageLimit(
    athlete.id,
    nutritionFollowUps,
    nutritionAdminSettings
  );
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const weekSummary = computeMealCoverageAndFollowed({
    plan: publishedPlan,
    logs: nutritionMealLogs,
    dates: weekDates,
    publicSessions,
    athleteId: athlete.id,
    coverageLimitPct,
    today,
  });

  const activeCards = getActiveActionCardsForAthlete(
    athlete,
    nutritionActionCards,
    rosters,
    today
  );
  const needsReminder = Boolean(nutritionFollowUps[athlete.id]?.needsReminder);

  const todayDayType = publishedPlan
    ? publishedPlan.confirmedDayType ??
      publishedPlan.suggestedDayType ??
      suggestDayTypeFromCalendar(athlete.id, publicSessions, today)
    : undefined;
  const todaySlots =
    publishedPlan && todayDayType ? getSlotsForDayType(publishedPlan, todayDayType) : [];

  return (
    <div className="space-y-4 text-xs">
      {/* Mandatory Coach Banner */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-medium text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
        {MANDATORY_COACH_BANNER}
      </div>

      {/* Follow-up Status & Two Separate Measures */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="py-3.5 space-y-1.5">
            <div className="text-[11px] text-slate-500">Plan status</div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Plan active: {publishedPlan ? 'Yes' : 'No'}
            </div>
            {needsReminder && (
              <StatusChip
                label="Needs a reminder"
                tone="indigo"
                icon={<Flag className="h-3 w-3" />}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-3.5">
            <div className="text-[11px] text-slate-500">Logging coverage (7 days)</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {weekSummary.coveragePct !== null ? `${weekSummary.coveragePct}%` : 'No data'}
            </div>
            <div className="text-[11px] text-slate-500">
              {weekSummary.mealsPlanned > 0
                ? `${weekSummary.mealsLogged} / ${weekSummary.mealsPlanned} meals logged`
                : 'No data'}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-3.5">
            <div className="text-[11px] text-slate-500">Plan followed (7 days)</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {weekSummary.belowCoverageLimit || weekSummary.followedPct === null
                ? 'Not enough data'
                : `${weekSummary.followedPct}%`}
            </div>
            <div className="text-[11px] text-slate-500">
              Needs {coverageLimitPct}% logging coverage
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Coach Actions (No free text, no editing) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <span className="text-slate-600 dark:text-slate-300">
          Need the nutritionist to take another look?
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <CoachNutritionRequestControl athlete={athlete} />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const res = coachAskNutritionistToReview(athlete.id);
              if (!res.ok) {
                showErrorToast(res.error ?? 'Could not send review request.');
                return;
              }
              showActionToast('Review request sent to the nutritionist.');
            }}
          >
            Ask nutritionist to review
          </Button>
        </div>
      </div>

      {/* Active Action Cards */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Action cards ({activeCards.length})</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
          {activeCards.length === 0 ? (
            <div className="py-4 text-slate-500">No active action cards.</div>
          ) : (
            activeCards.map((card) => (
              <div
                key={card.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
              >
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {card.title}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500">
                    {card.validFrom} to {card.validTo}
                  </div>
                </div>
                {card.doneAt ? (
                  <StatusChip
                    label="Done"
                    tone="indigo"
                    icon={<CheckCircle2 className="h-3 w-3" />}
                  />
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const res = markActionCardDone(card.id);
                      if (!res.ok) {
                        showErrorToast(res.error ?? 'Could not mark card Done.');
                        return;
                      }
                      showActionToast('Action card marked Done.');
                    }}
                  >
                    Done
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Plan and Follow-up Mode: Today's meals & timing, fluid & before/after training notes */}
      {access.mode === 'Plan and follow-up' && publishedPlan && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Utensils className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                <span>Today&apos;s meals &amp; timing ({todayDayType})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
              {todaySlots.map((slot) => {
                const slotFlagged = isSlotAllDoNotFollow(slot);
                return (
                  <div key={slot.id} className="py-3 first:pt-1 last:pb-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {slot.slotName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                        <Clock className="h-3 w-3" />
                        <span>{slot.timeOffset}</span>
                      </span>
                    </div>

                    {slotFlagged ? (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                        <StatusChip
                          label="Do not follow"
                          tone="neutral"
                          icon={<ShieldAlert className="h-3 w-3" />}
                        />
                        <span>Your nutritionist is updating this meal.</span>
                      </div>
                    ) : (
                      <ul className="space-y-1">
                        {slot.items.map((item) =>
                          item.doNotFollow ? (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-300"
                            >
                              <StatusChip
                                label="Do not follow"
                                tone="neutral"
                                icon={<ShieldAlert className="h-3 w-3" />}
                              />
                              <span>Your nutritionist is updating this meal.</span>
                            </li>
                          ) : (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-slate-700 dark:text-slate-300"
                            >
                              <span>{item.foodGroup}</span>
                              <span className="text-slate-500">{item.householdPortion}</span>
                            </li>
                          )
                        )}
                      </ul>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {(publishedPlan.hydrationNotes.trim() ||
            publishedPlan.beforeTrainingNotes.trim() ||
            publishedPlan.afterTrainingNotes.trim()) && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Droplets className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                  <span>Fluid &amp; training notes</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-slate-700 dark:text-slate-300">
                {publishedPlan.hydrationNotes.trim() && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Fluid
                    </div>
                    <p className="mt-0.5">{publishedPlan.hydrationNotes}</p>
                  </div>
                )}
                {publishedPlan.beforeTrainingNotes.trim() && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Before training
                    </div>
                    <p className="mt-0.5">{publishedPlan.beforeTrainingNotes}</p>
                  </div>
                )}
                {publishedPlan.afterTrainingNotes.trim() && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      After training
                    </div>
                    <p className="mt-0.5">{publishedPlan.afterTrainingNotes}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
