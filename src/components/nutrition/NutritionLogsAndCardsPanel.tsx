import {
  CheckCircle2,
  CircleDot,
  Clock,
  EyeOff,
  Flag,
  MinusCircle,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  computeMealCoverageAndFollowed,
  containsSensitiveNutritionTerms,
  getActiveActionCardsForAthlete,
  getAthleteEffectiveCoverageLimit,
  getPublishedPlanForAthlete,
  getSlotsForDayType,
  isSlotAllDoNotFollow,
  suggestDayTypeFromCalendar,
} from '../../lib/nutritionRules';
import { getPublicSessions } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { addDays, formatDateCompact, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  NUTRITION_ACTION_CARD_PRESETS,
  type Athlete,
  type NutritionDayType,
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
import { NutritionTrendsRow } from './NutritionTrendsRow';

export function CreateActionCardDialog({
  open,
  onOpenChange,
  defaultAthleteId,
  defaultRosterId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultAthleteId?: string;
  defaultRosterId?: string;
}) {
  const { demoClock, athletes, rosters, createNutritionActionCard } = useAmsStore();
  const { date: today } = parseClock(demoClock);

  const [targetType, setTargetType] = useState<'Athlete' | 'Roster'>(
    defaultAthleteId ? 'Athlete' : 'Roster'
  );
  const [athleteId, setAthleteId] = useState(defaultAthleteId ?? athletes[0]?.id ?? '');
  const [rosterId, setRosterId] = useState(defaultRosterId ?? rosters[0]?.id ?? '');
  const [title, setTitle] = useState(NUTRITION_ACTION_CARD_PRESETS[0]);
  const [validFrom, setValidFrom] = useState(today);
  const [validTo, setValidTo] = useState(addDays(today, 14));
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (open) {
      setTargetType(defaultAthleteId ? 'Athlete' : 'Roster');
      setAthleteId(defaultAthleteId ?? athletes[0]?.id ?? '');
      setRosterId(defaultRosterId ?? rosters[0]?.id ?? '');
      setTitle(NUTRITION_ACTION_CARD_PRESETS[0]);
      setValidFrom(today);
      setValidTo(addDays(today, 14));
      setErrorMsg('');
    }
  }, [open, defaultAthleteId, defaultRosterId, today]);

  const handleSave = () => {
    setErrorMsg('');
    if (!title.trim()) {
      setErrorMsg('Enter an action card title.');
      return;
    }
    if (containsSensitiveNutritionTerms(title)) {
      setErrorMsg('Do not include allergy, medical, or weight details in action cards.');
      return;
    }
    const res = createNutritionActionCard({
      title,
      targetType,
      athleteId: targetType === 'Athlete' ? athleteId : undefined,
      rosterId: targetType === 'Roster' ? rosterId : undefined,
      validFrom,
      validTo,
    });
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not create action card.');
      return;
    }
    showActionToast('Action card created.');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create action card</DialogTitle>
          <DialogDescription>
            Send a short practical reminder to an athlete and coach. Do not include allergy, medical, or weight details.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-xs">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-slate-300 bg-slate-100 p-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {errorMsg}
            </div>
          )}

          <div className="space-y-1">
            <label className="font-medium block">Applies to</label>
            <div className="grid grid-cols-2 gap-2">
              {(['Athlete', 'Roster'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTargetType(t)}
                  className={`rounded-lg border px-3 py-2 font-medium cursor-pointer ${
                    targetType === t
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {targetType === 'Athlete' ? (
            <div className="space-y-1">
              <label className="font-medium block">Athlete</label>
              <select
                value={athleteId}
                onChange={(e) => setAthleteId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {athletes
                  .filter((a) => a.status !== 'Deactivated')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </div>
          ) : (
            <div className="space-y-1">
              <label className="font-medium block">Roster</label>
              <select
                value={rosterId}
                onChange={(e) => setRosterId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {rosters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="font-medium block">Presets</label>
            <div className="flex flex-wrap gap-1.5">
              {NUTRITION_ACTION_CARD_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setTitle(preset);
                    setErrorMsg('');
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-medium block">Card title *</label>
            <input
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setErrorMsg('');
              }}
              placeholder="e.g., Give a drink break"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <p className="text-[11px] text-slate-500">
              Do not include allergy, medical, or weight details.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="font-medium block">Valid from *</label>
              <input
                type="date"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium block">Valid to *</label>
              <input
                type="date"
                value={validTo}
                onChange={(e) => setValidTo(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={handleSave}>
              Create card
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function NutritionLogsAndCardsPanel({ athlete }: { athlete: Athlete }) {
  const {
    demoClock,
    rosters,
    sessions,
    cases,
    hooperEntries,
    testResults,
    libraryTests,
    nutritionPlans,
    nutritionCheckups,
    nutritionMealLogs,
    nutritionActionCards,
    nutritionFollowUps,
    nutritionCoachHides,
    nutritionAdminSettings,
    setAthleteNeedsReminder,
    setAthleteCoverageLimit,
    setAthleteHiddenFromCoach,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);
  const publicSessions = useMemo(() => getPublicSessions(sessions), [sessions]);
  const publishedPlan = getPublishedPlanForAthlete(athlete.id, nutritionPlans);

  const coverageLimitPct = getAthleteEffectiveCoverageLimit(
    athlete.id,
    nutritionFollowUps,
    nutritionAdminSettings
  );
  const followUp = nutritionFollowUps[athlete.id];
  const hideRec = nutritionCoachHides[athlete.id];

  const [limitInput, setLimitInput] = useState(String(coverageLimitPct));
  const [cardDialogOpen, setCardDialogOpen] = useState(false);
  const [hideModalOpen, setHideModalOpen] = useState(false);
  const [hideReason, setHideReason] = useState('');

  useEffect(() => {
    setLimitInput(String(coverageLimitPct));
  }, [athlete.id, coverageLimitPct]);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)),
    [today]
  );

  const todaySummary = useMemo(
    () =>
      computeMealCoverageAndFollowed({
        plan: publishedPlan,
        logs: nutritionMealLogs,
        dates: [today],
        publicSessions,
        athleteId: athlete.id,
        coverageLimitPct,
        today,
      }),
    [publishedPlan, nutritionMealLogs, today, publicSessions, athlete.id, coverageLimitPct]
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

  const athleteCards = getActiveActionCardsForAthlete(
    athlete,
    nutritionActionCards,
    rosters,
    today
  );

  const allRelatedCards = nutritionActionCards.filter(
    (c) =>
      (c.targetType === 'Athlete' && c.athleteId === athlete.id) ||
      (c.targetType === 'Roster' && c.rosterId === athlete.rosterId)
  );

  return (
    <div className="space-y-4 text-xs">
      {/* Coverage & Follow-up Summary Cards (Two Separate Measures) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="py-3.5">
            <div className="text-[11px] text-slate-500">Today · Logging coverage</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {todaySummary.coveragePct !== null ? `${todaySummary.coveragePct}%` : 'No data'}
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              {todaySummary.mealsLogged} / {todaySummary.mealsPlanned} meals logged
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-3.5">
            <div className="text-[11px] text-slate-500">Today · Plan followed</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {todaySummary.belowCoverageLimit || todaySummary.followedPct === null
                ? 'Not enough data'
                : `${todaySummary.followedPct}%`}
            </div>
            <div className="text-[11px] text-slate-500">
              Limit: {coverageLimitPct}% coverage
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-3.5">
            <div className="text-[11px] text-slate-500">7 days · Logging coverage</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {weekSummary.coveragePct !== null ? `${weekSummary.coveragePct}%` : 'No data'}
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              {weekSummary.mealsLogged} / {weekSummary.mealsPlanned} meals · No data:{' '}
              {weekSummary.noDataCount}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-3.5">
            <div className="text-[11px] text-slate-500">7 days · Plan followed</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {weekSummary.belowCoverageLimit || weekSummary.followedPct === null
                ? 'Not enough data'
                : `${weekSummary.followedPct}%`}
            </div>
            <div className="text-[11px] text-slate-500">
              Had it: {weekSummary.hadItCount} · Partly: {weekSummary.partlyCount} · Missed:{' '}
              {weekSummary.missedCount}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Follow-up, Coverage Limit & Coach Visibility Controls */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Follow-up &amp; coach visibility controls</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {/* Needs a reminder */}
          <div className="rounded-xl border border-slate-200 p-3 space-y-2 dark:border-slate-800">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Coach follow-up flag
            </div>
            <p className="text-[11px] text-slate-500">
              Shows only the phrase &ldquo;Needs a reminder&rdquo; to the coach.
            </p>
            <Button
              type="button"
              size="sm"
              variant={followUp?.needsReminder ? 'default' : 'outline'}
              onClick={() => {
                const next = !followUp?.needsReminder;
                const res = setAthleteNeedsReminder(athlete.id, next);
                if (res.ok) {
                  showActionToast(
                    next ? 'Marked Needs a reminder.' : 'Cleared Needs a reminder.'
                  );
                }
              }}
            >
              <Flag className="h-3.5 w-3.5" />
              <span>
                {followUp?.needsReminder ? 'Needs a reminder ✓' : 'Mark Needs a reminder'}
              </span>
            </Button>
          </div>

          {/* Athlete Coverage Limit */}
          <div className="rounded-xl border border-slate-200 p-3 space-y-2 dark:border-slate-800">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Athlete coverage limit (%)
            </div>
            <p className="text-[11px] text-slate-500">
              Below this limit, Plan followed shows &ldquo;Not enough data&rdquo; (default{' '}
              {nutritionAdminSettings.defaultCoverageLimitPct}%).
            </p>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={100}
                value={limitInput}
                onChange={(e) => setLimitInput(e.target.value)}
                className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const val = Number(limitInput);
                  if (Number.isNaN(val) || val < 0 || val > 100) {
                    showErrorToast('Enter a percentage between 0 and 100.');
                    return;
                  }
                  setAthleteCoverageLimit(athlete.id, val);
                  showActionToast(`Coverage limit saved (${Math.round(val)}%).`);
                }}
              >
                Save limit
              </Button>
            </div>
          </div>

          {/* Hide from coach */}
          <div className="rounded-xl border border-slate-200 p-3 space-y-2 dark:border-slate-800">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Hide from coach
            </div>
            <p className="text-[11px] text-slate-500">
              {hideRec?.hidden
                ? `Hidden (private reason: ${hideRec.reason})`
                : 'Visible to coach when Admin Coach view and consent are active.'}
            </p>
            {hideRec?.hidden ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setAthleteHiddenFromCoach(athlete.id, false, '');
                  showActionToast('Athlete visible to coach again.');
                }}
              >
                Restore coach view
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setHideReason('');
                  setHideModalOpen(true);
                }}
              >
                <EyeOff className="h-3.5 w-3.5" />
                <span>Hide from coach</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Morning Check & Load Trends Reuse */}
      <NutritionTrendsRow
        athlete={athlete}
        today={today}
        hooperEntries={hooperEntries}
        publicSessions={publicSessions}
        cases={cases}
        testResults={testResults}
        libraryTests={libraryTests}
        checkups={nutritionCheckups}
      />

      {/* Per-Day Meal Log Review */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Daily meal logs &amp; No data gaps (last 7 days)</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
          {!publishedPlan ? (
            <div className="py-4 text-slate-500">No published plan yet.</div>
          ) : (
            [...weekDates].reverse().map((d) => {
              if (d < publishedPlan.startDate) return null;
              const dayType: NutritionDayType =
                d === today
                  ? publishedPlan.confirmedDayType ??
                    publishedPlan.suggestedDayType ??
                    suggestDayTypeFromCalendar(athlete.id, publicSessions, d)
                  : publishedPlan.dayVersions.some(
                      (dv) => dv.dayType === suggestDayTypeFromCalendar(athlete.id, publicSessions, d)
                    )
                  ? suggestDayTypeFromCalendar(athlete.id, publicSessions, d)
                  : publishedPlan.confirmedDayType ??
                    publishedPlan.dayVersions[0]?.dayType ??
                    'Hard';
              const slots = getSlotsForDayType(publishedPlan, dayType).filter(
                (s) => !isSlotAllDoNotFollow(s)
              );
              const daySum = computeMealCoverageAndFollowed({
                plan: publishedPlan,
                logs: nutritionMealLogs,
                dates: [d],
                publicSessions,
                athleteId: athlete.id,
                coverageLimitPct,
                today,
              });

              return (
                <div key={d} className="py-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {d === today ? `Today · ${formatDateCompact(d)}` : formatDateCompact(d)} (
                      {dayType})
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      <span>
                        Coverage:{' '}
                        {daySum.coveragePct !== null ? `${daySum.coveragePct}%` : 'No data'}
                      </span>
                      <span>
                        Followed:{' '}
                        {daySum.belowCoverageLimit || daySum.followedPct === null
                          ? 'Not enough data'
                          : `${daySum.followedPct}%`}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {slots.map((slot) => {
                      const entry = nutritionMealLogs.find(
                        (l) =>
                          l.athleteId === athlete.id &&
                          l.scheduledDate === d &&
                          (l.slotId === slot.id || l.slotName === slot.slotName)
                      );
                      return (
                        <div
                          key={slot.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-800/40"
                        >
                          <span className="font-medium">{slot.slotName}:</span>
                          {entry ? (
                            <span className="inline-flex items-center gap-1">
                              {entry.status === 'Had it' ? (
                                <CheckCircle2 className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
                              ) : entry.status === 'Partly' ? (
                                <CircleDot className="h-3 w-3 text-slate-500" />
                              ) : (
                                <MinusCircle className="h-3 w-3 text-slate-500" />
                              )}
                              <span>{entry.status}</span>
                              <span className="font-mono text-[10px] text-slate-400">
                                ({entry.loggedAt.slice(11, 16)})
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Clock className="h-3 w-3" />
                              <span>No data</span>
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Action Cards */}
      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm">
              Action cards ({athleteCards.length} active)
            </CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Practical reminders for athlete and coach. Do not include allergy, medical, or weight details.
            </p>
          </div>
          <Button type="button" size="sm" onClick={() => setCardDialogOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            <span>Create action card</span>
          </Button>
        </CardHeader>
        <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
          {allRelatedCards.length === 0 ? (
            <div className="py-4 text-slate-500">No action cards yet.</div>
          ) : (
            allRelatedCards.map((c) => (
              <div
                key={c.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    {c.title}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {c.targetType === 'Roster' ? 'Roster card' : 'Athlete card'} ·{' '}
                    <span className="font-mono tabular-nums">
                      {c.validFrom} to {c.validTo}
                    </span>
                  </div>
                </div>
                <StatusChip
                  label={c.doneAt ? `Done by ${c.doneByCoachName ?? 'Coach'}` : 'Active'}
                  tone={c.doneAt ? 'indigo' : 'neutral'}
                  icon={
                    c.doneAt ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <Clock className="h-3 w-3" />
                    )
                  }
                />
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <CreateActionCardDialog
        open={cardDialogOpen}
        onOpenChange={setCardDialogOpen}
        defaultAthleteId={athlete.id}
        defaultRosterId={athlete.rosterId}
      />

      {/* Hide from Coach Modal */}
      <Dialog open={hideModalOpen} onOpenChange={setHideModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Hide {athlete.name} from coach</DialogTitle>
            <DialogDescription>
              The coach will see &ldquo;Not available&rdquo; for this athlete&apos;s nutrition view. Your reason remains private.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium block">Private reason *</label>
              <input
                value={hideReason}
                onChange={(e) => setHideReason(e.target.value)}
                placeholder="e.g., Athlete requested temporary coach pause"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setHideModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const res = setAthleteHiddenFromCoach(athlete.id, true, hideReason);
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Enter a reason.');
                    return;
                  }
                  showActionToast('Hidden from coach.');
                  setHideModalOpen(false);
                }}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Hide from coach</span>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
