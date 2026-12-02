import {
  AlertCircle,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  Lock,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  canNutritionistViewAthleteProfile,
  computeNutritionReviewPrompts,
  getActiveAssignmentsForAthlete,
  getAssignmentStatus,
  getAthleteConsentStatus,
  getAthleteDisplayPlanStatus,
  hasEverHadAssignmentForAthlete,
} from '../../lib/nutritionRules';
import { getPublicSessions } from '../../lib/privacy';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  NUTRITION_CHECKUP_TYPES,
  type Athlete,
  type NutritionCheckupType,
  type NutritionFieldAttribution,
} from '../../types/ams';
import { PageHeader, StatusChip } from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { AthleteStatusLine } from '../ui/status-badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { NutritionCheckupViewer, NutritionCheckupWizard } from './NutritionCheckupWizard';
import {
  CreateActionCardDialog,
  NutritionLogsAndCardsPanel,
} from './NutritionLogsAndCardsPanel';
import { NutritionPlanBuilder } from './NutritionPlanBuilder';
import { NutritionTargetsPanel } from './NutritionTargetsPanel';
import { NutritionTemplatesPage } from './NutritionTemplatesPage';
import { NutritionTrendsRow } from './NutritionTrendsRow';
import { StarterFormWizard } from './StarterFormWizard';

function AttributionLine({ attr }: { attr?: NutritionFieldAttribution }) {
  if (!attr) return null;
  return (
    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
      Entered by {attr.enteredByName} ({attr.enteredByRole}) ·{' '}
      <span className="font-mono tabular-nums">{attr.enteredAt.replace('T', ' ')}</span>
    </div>
  );
}

type NutritionSubTab = 'overview' | 'logs' | 'checkup' | 'targets' | 'plans';

export function AthleteNutritionTab({ athlete }: { athlete: Athlete }) {
  const {
    activeRole,
    activeUserId,
    demoClock,
    users,
    rosters,
    cases,
    hooperEntries,
    sessions,
    testResults,
    libraryTests,
    nutritionAssignments,
    nutritionConsents,
    nutritionStarterForms,
    nutritionCheckups,
    nutritionWeightLimits,
    nutritionDismissedPrompts,
    nutritionTargets,
    nutritionPlans,
    confirmNutritionAllergies,
    recordNutritionAccess,
    startNutritionCheckup,
    setNutritionWeightLimit,
    dismissNutritionReviewPrompt,
  } = useAmsStore();

  const [subTab, setSubTab] = useState<NutritionSubTab>('overview');
  const [editingStarter, setEditingStarter] = useState(false);
  const [newCheckupType, setNewCheckupType] = useState<NutritionCheckupType>('Intake');
  const [weightLimitInput, setWeightLimitInput] = useState('');

  const { date: today } = parseClock(demoClock);

  const nutriAccess = useMemo(
    () =>
      canNutritionistViewAthleteProfile(
        athlete,
        activeUserId,
        nutritionAssignments,
        nutritionConsents,
        rosters,
        today
      ),
    [athlete, activeUserId, nutritionAssignments, nutritionConsents, rosters, today]
  );

  // Record access log every time Nutritionist opens consented nutrition data for an athlete
  useEffect(() => {
    if (activeRole === 'Nutritionist' && nutriAccess.canViewData) {
      recordNutritionAccess('Opened athlete Nutrition profile', athlete.id);
    }
  }, [activeRole, activeUserId, athlete.id, nutriAccess.canViewData]);

  const currentWeightLimit = nutritionWeightLimits[athlete.id];

  useEffect(() => {
    setEditingStarter(false);
    setSubTab('overview');
    setWeightLimitInput(
      currentWeightLimit?.maxDeltaKg !== undefined
        ? String(currentWeightLimit.maxDeltaKg)
        : ''
    );
  }, [athlete.id, currentWeightLimit?.maxDeltaKg]);

  const publicSessions = useMemo(() => getPublicSessions(sessions), [sessions]);

  const reviewPrompts = useMemo(() => {
    if (activeRole !== 'Nutritionist' || !nutriAccess.canViewData) return [];
    return computeNutritionReviewPrompts({
      athlete,
      today,
      starterForm: nutritionStarterForms[athlete.id],
      checkups: nutritionCheckups,
      targets: nutritionTargets,
      plans: nutritionPlans,
      weightLimit: nutritionWeightLimits[athlete.id],
      dismissedPrompts: nutritionDismissedPrompts,
      hooperEntries,
      publicSessions,
      cases,
      testResults,
      libraryTests,
    });
  }, [
    activeRole,
    nutriAccess.canViewData,
    athlete,
    today,
    nutritionStarterForms,
    nutritionCheckups,
    nutritionTargets,
    nutritionPlans,
    nutritionWeightLimits,
    nutritionDismissedPrompts,
    hooperEntries,
    publicSessions,
    cases,
    testResults,
    libraryTests,
  ]);

  const athleteCheckups = useMemo(
    () =>
      nutritionCheckups
        .filter((c) => c.athleteId === athlete.id)
        .sort((a, b) => b.versionNumber - a.versionNumber),
    [nutritionCheckups, athlete.id]
  );

  const draftCheckup = athleteCheckups.find((c) => c.status === 'Draft');
  const submittedCheckups = athleteCheckups.filter((c) => c.status === 'Submitted');

  // Role gate: ONLY Nutritionist and Admin can see this tab
  if (activeRole !== 'Nutritionist' && activeRole !== 'Admin') {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Lock className="h-5 w-5 text-slate-500 mb-2" />
          <h3 className="text-sm font-semibold">Not available</h3>
          <p className="mt-1 text-xs text-slate-500">
            Only Nutritionist and Admin can view this Nutrition tab.
          </p>
        </CardContent>
      </Card>
    );
  }

  // Admin-only minimal summary (NO diet, starter form, plan, or message details)
  if (activeRole === 'Admin') {
    const activeAssignments = getActiveAssignmentsForAthlete(
      athlete,
      nutritionAssignments,
      rosters,
      today
    );
    const currentAssignment = activeAssignments[0];
    const consentState = getAthleteConsentStatus(athlete, nutritionConsents, today);
    const nutritionist = currentAssignment
      ? users.find((u) => u.id === currentAssignment.nutritionistId)
      : undefined;

    const supportLabel = currentAssignment
      ? consentState.hasActiveConsent
        ? 'Active'
        : 'Pending'
      : 'None';

    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            Nutrition support summary (Admin privacy view)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-slate-500">Nutrition support</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                Nutrition support: {supportLabel}
              </div>
              {currentAssignment && (
                <div className="mt-1 text-[11px] text-slate-500">
                  {nutritionist?.name ?? 'Nutritionist'} · Ends{' '}
                  <span className="font-mono tabular-nums">{currentAssignment.endDate}</span> (
                  {getAssignmentStatus(currentAssignment, today)})
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-slate-500">Consent status</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                {consentState.status}
              </div>
              {consentState.record?.guardianConsent && (
                <div className="mt-1 text-[11px] text-slate-500">
                  Guardian ref: {consentState.record.guardianConsent.reference} (
                  {consentState.record.guardianConsent.date})
                </div>
              )}
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Diet details, starter-form answers, nutrition check-ups, targets, and plans are hidden from Admin.
          </p>
        </CardContent>
      </Card>
    );
  }

  // Nutritionist guards
  const hadPriorAssignment = hasEverHadAssignmentForAthlete(
    athlete,
    nutritionAssignments,
    rosters
  );

  if (!nutriAccess.assigned || nutriAccess.assignment?.nutritionistId !== activeUserId) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Lock className="h-5 w-5 text-slate-500 mb-2" />
          <h3 className="text-sm font-semibold">
            {hadPriorAssignment ? 'Review pending' : 'Not available'}
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            {hadPriorAssignment
              ? 'This nutrition assignment has ended or the athlete left the roster. Access is paused until reassigned.'
              : 'This athlete is not currently assigned to you.'}
          </p>
        </CardContent>
      </Card>
    );
  }

  if (!nutriAccess.consented) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Clock className="h-5 w-5 text-slate-500 mb-2" />
          <h3 className="text-sm font-semibold">Consent pending</h3>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Waiting for consent before nutrition profile, training load, and morning check data can be shown.
          </p>
        </CardContent>
      </Card>
    );
  }

  const form = nutritionStarterForms[athlete.id];
  const planDisplayStatus = getAthleteDisplayPlanStatus({
    athlete,
    assignments: nutritionAssignments,
    plans: nutritionPlans,
    rosters,
    today,
    consented: nutriAccess.consented,
  });

  const handleStartCheckup = () => {
    const res = startNutritionCheckup(athlete.id, newCheckupType);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not start Nutrition check-up.');
      return;
    }
    setEditingStarter(false);
    setSubTab('checkup');
    showActionToast(
      draftCheckup
        ? 'Opened draft Nutrition check-up.'
        : 'Started Nutrition check-up. Starter form edits by athlete are now locked.'
    );
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Top Status & Quick Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip label="Demo data" tone="neutral" />
          <StatusChip
            label={planDisplayStatus}
            tone={planDisplayStatus.startsWith('Published') ? 'indigo' : 'neutral'}
          />
          <span className="text-slate-500">
            Assignment ends{' '}
            <span className="font-mono tabular-nums">{nutriAccess.assignment.endDate}</span> (
            {getAssignmentStatus(nutriAccess.assignment, today)})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setEditingStarter((v) => !v);
              setSubTab('overview');
            }}
          >
            <ClipboardEdit className="h-3.5 w-3.5" />
            <span>{editingStarter ? 'View Nutrition profile' : 'Fill / edit starter form'}</span>
          </Button>
          {!draftCheckup ? (
            <Button type="button" size="sm" onClick={handleStartCheckup}>
              <Plus className="h-3.5 w-3.5" />
              <span>Start nutrition check-up</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingStarter(false);
                setSubTab('checkup');
              }}
            >
              Continue check-up draft
            </Button>
          )}
        </div>
      </div>

      {/* Review Prompts (ask a person to look only; never auto-change anything) */}
      {reviewPrompts.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs">
              <AlertCircle className="h-4 w-4 text-slate-600" />
              <span>Review prompts ({reviewPrompts.length}) — review only, nothing changed automatically</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {reviewPrompts.map((p) => (
              <div
                key={p.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{p.type}</div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">{p.detail}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => {
                      setEditingStarter(false);
                      if (p.jumpTarget === 'profile' || p.jumpTarget === 'trends') {
                        setSubTab('overview');
                      } else if (p.jumpTarget === 'checkup') {
                        setSubTab('checkup');
                      } else if (p.jumpTarget === 'targets') {
                        setSubTab('targets');
                      } else {
                        setSubTab('plans');
                      }
                    }}
                  >
                    Open
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => dismissNutritionReviewPrompt(p.key)}
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Sub-navigation within Athlete Nutrition Tab */}
      <Tabs
        value={subTab}
        onValueChange={(v) => {
          setEditingStarter(false);
          setSubTab(v as NutritionSubTab);
        }}
      >
        <TabsList>
          <TabsTrigger value="overview">Overview &amp; Trends</TabsTrigger>
          <TabsTrigger value="logs">Logs &amp; Cards</TabsTrigger>
          <TabsTrigger value="checkup">
            Nutrition check-up ({athleteCheckups.length})
          </TabsTrigger>
          <TabsTrigger value="targets">
            Targets ({nutritionTargets.filter((t) => t.athleteId === athlete.id).length})
          </TabsTrigger>
          <TabsTrigger value="plans">Plans</TabsTrigger>
        </TabsList>

        {/* TAB 1: Overview, Trends, Weight Limit & Nutrition Profile */}
        <TabsContent value="overview" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardContent className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="text-slate-500 font-medium">
                  Training availability (read-only)
                </div>
                <AthleteStatusLine athlete={athlete} cases={cases} today={today} />
              </CardContent>
            </Card>

            {/* Weight change limit setting (No default; shows "Not set" until typed) */}
            <Card>
              <CardContent className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-slate-700 dark:text-slate-200">
                    Weight change review limit (kg)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {currentWeightLimit?.maxDeltaKg !== undefined
                      ? `Current limit: ${currentWeightLimit.maxDeltaKg} kg (set by ${currentWeightLimit.setByName})`
                      : 'Not set'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    aria-label="Weight change review limit in kg"
                    value={weightLimitInput}
                    onChange={(e) => setWeightLimitInput(e.target.value)}
                    placeholder="Not set"
                    className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => {
                      const val = Number(weightLimitInput);
                      if (!weightLimitInput.trim()) {
                        setNutritionWeightLimit(athlete.id, undefined);
                        showActionToast('Weight change limit cleared (Not set).');
                        return;
                      }
                      if (Number.isNaN(val) || val <= 0) {
                        showErrorToast('Enter a positive number in kg.');
                        return;
                      }
                      setNutritionWeightLimit(athlete.id, val);
                      showActionToast(`Weight change review limit set to ${val} kg.`);
                    }}
                  >
                    Save limit
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {editingStarter ? (
            <StarterFormWizard
              athleteId={athlete.id}
              embedded
              onDoneEditing={() => setEditingStarter(false)}
            />
          ) : (
            <>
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

              {/* Nutrition Profile (from starter form, with per-field attribution & allergy confirmation) */}
              <Card>
                <CardHeader className="border-b border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-sm">Nutrition Profile</CardTitle>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {form?.status === 'Submitted'
                          ? 'Starter form submitted · Psychology notes are never included.'
                          : form?.status === 'Draft'
                          ? 'Starter form: Draft · Psychology notes are never included.'
                          : 'Starter form: Not started · You can complete it using assisted entry above.'}
                        {form?.checkupOpened
                          ? ' · Athlete starter-form edits locked after check-up opened.'
                          : ''}
                      </p>
                    </div>
                    {form && !form.allergiesConfirmed && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          const res = confirmNutritionAllergies(athlete.id);
                          if (!res.ok) showErrorToast(res.error ?? 'Could not confirm allergies.');
                          else showActionToast('Allergies confirmed.');
                        }}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Confirm allergies</span>
                      </Button>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="pt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  <div className="py-3 first:pt-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Food preference
                    </div>
                    <div className="mt-1 text-slate-700 dark:text-slate-300">
                      {form?.foodPreference
                        ? form.foodPreference === 'Other'
                          ? `Other: ${form.foodPreferenceOther || '—'}`
                          : form.foodPreference
                        : 'Not yet entered'}
                    </div>
                    <AttributionLine attr={form?.foodPreferenceAttr} />
                  </div>

                  <div className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Allergies and intolerances
                      </span>
                      {form && (
                        <StatusChip
                          label={
                            form.allergiesConfirmed
                              ? `Confirmed ${form.allergiesConfirmed.confirmedDate} by ${form.allergiesConfirmed.confirmedByName}`
                              : 'Not yet confirmed'
                          }
                          tone={form.allergiesConfirmed ? 'indigo' : 'neutral'}
                          icon={
                            form.allergiesConfirmed ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )
                          }
                        />
                      )}
                    </div>
                    <div className="mt-1.5 text-slate-700 dark:text-slate-300">
                      {!form
                        ? 'Not yet entered'
                        : form.noKnownAllergies
                        ? 'None known'
                        : form.allergies.length === 0
                        ? 'Not yet entered'
                        : (
                          <ul className="space-y-1">
                            {form.allergies.map((a) => (
                              <li key={a.id} className="flex flex-wrap items-center gap-2">
                                <span className="font-medium">
                                  {a.allergen === 'Other' ? a.otherAllergen || 'Other' : a.allergen}
                                </span>
                                <span className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600 dark:border-slate-700 dark:text-slate-300">
                                  {a.severity}
                                </span>
                                {a.note && <span className="text-slate-500">— {a.note}</span>}
                              </li>
                            ))}
                          </ul>
                        )}
                    </div>
                    <AttributionLine attr={form?.allergiesAttr} />
                  </div>

                  <div className="py-3">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Foods to avoid
                    </div>
                    <div className="mt-1 text-slate-700 dark:text-slate-300">
                      {form?.foodsToAvoid.trim() || 'None listed'}
                    </div>
                    <AttributionLine attr={form?.foodsToAvoidAttr} />
                  </div>

                  <div className="py-3">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Daily routine and meal times
                    </div>
                    <div className="mt-1 space-y-1 text-slate-700 dark:text-slate-300">
                      <div>
                        <span className="text-slate-500">Routine:</span>{' '}
                        {form?.dailyRoutine.trim() || 'Not yet entered'}
                      </div>
                      <div>
                        <span className="text-slate-500">Meal times:</span>{' '}
                        {form?.mealTimes.trim() || 'Not yet entered'}
                      </div>
                    </div>
                    <AttributionLine attr={form?.routineAttr} />
                  </div>

                  <div className="py-3 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Supplements already taken
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Telling us is fine. No one is blamed.
                      </span>
                    </div>
                    <div className="mt-1.5 text-slate-700 dark:text-slate-300">
                      {!form
                        ? 'Not yet entered'
                        : form.noSupplementsTaken
                        ? 'None taken'
                        : form.supplements.length === 0
                        ? 'None listed'
                        : (
                          <ul className="space-y-1">
                            {form.supplements.map((s) => (
                              <li key={s.id}>
                                <span className="font-medium">{s.what}</span> · advised by{' '}
                                {s.whoAdvised}
                                {s.note ? ` — ${s.note}` : ''}
                              </li>
                            ))}
                          </ul>
                        )}
                    </div>
                    <AttributionLine attr={form?.supplementsAttr} />
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* TAB 2: Meal Logs, Coverage, Action Cards & Coach Visibility */}
        <TabsContent value="logs" className="mt-4">
          <NutritionLogsAndCardsPanel athlete={athlete} />
        </TabsContent>

        {/* TAB 3: Nutrition Check-up */}
        <TabsContent value="checkup" className="mt-4 space-y-4">
          {!draftCheckup && (
            <Card>
              <CardContent className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">Check-up type:</span>
                  <select
                    aria-label="New nutrition check-up type"
                    value={newCheckupType}
                    onChange={(e) =>
                      setNewCheckupType(e.target.value as NutritionCheckupType)
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    {NUTRITION_CHECKUP_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <Button type="button" size="sm" onClick={handleStartCheckup}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Start nutrition check-up</span>
                </Button>
              </CardContent>
            </Card>
          )}

          {draftCheckup && (
            <NutritionCheckupWizard checkup={draftCheckup} athlete={athlete} />
          )}

          {submittedCheckups.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Submitted Nutrition check-ups ({submittedCheckups.length})
              </div>
              {submittedCheckups.map((chk) => (
                <NutritionCheckupViewer key={chk.id} checkup={chk} athlete={athlete} />
              ))}
            </div>
          )}

          {athleteCheckups.length === 0 && (
            <Card>
              <CardContent className="py-8 text-center text-slate-500">
                No Nutrition check-up started yet. Choose a type above and click Start nutrition check-up.
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 4: Targets with reasons */}
        <TabsContent value="targets" className="mt-4">
          <NutritionTargetsPanel athlete={athlete} />
        </TabsContent>

        {/* TAB 5: Plans */}
        <TabsContent value="plans" className="mt-4">
          <NutritionPlanBuilder
            athlete={athlete}
            onJumpToSection={(target) => {
              if (target === 'profile' || target === 'consent') setSubTab('overview');
              if (target === 'targets') setSubTab('targets');
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/**
 * Nutritionist sidebar "Nutrition" view: browse assigned athletes (profiles, check-ups,
 * targets, plans) AND manage Nutrition > Templates.
 */
export function NutritionWorkspacePage() {
  const {
    activeRole,
    activeUserId,
    demoClock,
    athletes,
    rosters,
    nutritionAssignments,
    nutritionConsents,
    selectedAthleteId,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);

  const assignedAthletes = useMemo(() => {
    if (activeRole !== 'Nutritionist') return [];
    return athletes
      .filter((a) => {
        if (a.status === 'Deactivated') return false;
        const access = canNutritionistViewAthleteProfile(
          a,
          activeUserId,
          nutritionAssignments,
          nutritionConsents,
          rosters,
          today
        );
        return access.assigned && access.assignment?.nutritionistId === activeUserId;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [activeRole, activeUserId, athletes, nutritionAssignments, nutritionConsents, rosters, today]);

  const [section, setSection] = useState<'athletes' | 'templates'>('athletes');
  const [pickedId, setPickedId] = useState<string>('');
  const [actionCardModalOpen, setActionCardModalOpen] = useState(false);

  const effectiveAthlete =
    assignedAthletes.find((a) => a.id === pickedId) ??
    assignedAthletes.find((a) => a.id === selectedAthleteId) ??
    assignedAthletes[0];

  if (activeRole !== 'Nutritionist') {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <Lock className="h-6 w-6 text-slate-500 mb-2" />
          <h2 className="text-base font-semibold">Not available</h2>
          <p className="mt-1 text-xs text-slate-500">
            Only Nutritionist can open the Nutrition workspace.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nutrition"
        subtitle="Demo data · Nutrition check-ups, targets with reasons, meal templates, meal logs, action cards, and nutrition plans."
        actions={
          <Button type="button" size="sm" onClick={() => setActionCardModalOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>Create action card</span>
          </Button>
        }
      />
      <CreateActionCardDialog
        open={actionCardModalOpen}
        onOpenChange={setActionCardModalOpen}
        defaultAthleteId={effectiveAthlete?.id}
        defaultRosterId={effectiveAthlete?.rosterId}
      />

      <Tabs
        value={section}
        onValueChange={(v) => setSection(v as 'athletes' | 'templates')}
      >
        <TabsList>
          <TabsTrigger value="athletes">
            Assigned athletes ({assignedAthletes.length})
          </TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
        </TabsList>

        <TabsContent value="athletes" className="mt-4 space-y-4">
          {assignedAthletes.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-xs text-slate-500">
                No athletes are currently assigned to you.
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  Assigned athlete
                </label>
                <select
                  value={effectiveAthlete?.id ?? ''}
                  onChange={(e) => setPickedId(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {assignedAthletes.map((a) => {
                    const c = getAthleteConsentStatus(a, nutritionConsents, today);
                    return (
                      <option key={a.id} value={a.id}>
                        {a.name} ({c.hasActiveConsent ? 'Consented' : 'Consent pending'})
                      </option>
                    );
                  })}
                </select>
              </div>

              {effectiveAthlete && <AthleteNutritionTab athlete={effectiveAthlete} />}
            </>
          )}
        </TabsContent>

        <TabsContent value="templates" className="mt-4">
          <NutritionTemplatesPage embedded />
        </TabsContent>
      </Tabs>
    </div>
  );
}
