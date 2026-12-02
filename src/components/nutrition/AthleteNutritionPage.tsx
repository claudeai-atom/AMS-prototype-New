import {
  Apple,
  CheckCircle2,
  Clock,
  Info,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getActiveAssignmentsForAthlete,
  getAthleteConsentStatus,
  getOpenRequestForAthlete,
  getPublishedPlanForAthlete,
  hasEverHadAssignmentForAthlete,
} from '../../lib/nutritionRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { cn, formatDateCompact, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import { ConfirmDialog, StatusChip } from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { AthleteNutritionTodayView } from './AthleteNutritionTodayView';
import { NutritionRequestModal } from './NutritionRequestModal';
import { StarterFormWizard } from './StarterFormWizard';

export function AthleteNutritionPage() {
  const {
    activeRole,
    activeUserId,
    demoClock,
    users,
    athletes,
    rosters,
    nutritionAssignments,
    nutritionRequests,
    nutritionConsents,
    nutritionPlans,
    nutritionAdminSettings,
    respondCoachNutritionNotice,
    acceptNutritionConsent,
    declineNutritionConsent,
    withdrawNutritionConsent,
  } = useAmsStore();

  const [requestOpen, setRequestOpen] = useState(false);
  const [withdrawConfirmOpen, setWithdrawConfirmOpen] = useState(false);
  const [section, setSection] = useState<'today' | 'week' | 'profile'>('today');

  if (activeRole !== 'Athlete') {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <Lock className="h-6 w-6 text-slate-500 mb-2" />
          <h2 className="text-base font-semibold">Not available</h2>
          <p className="mt-1 text-xs text-slate-500">
            Only Athlete can open My Nutrition.
          </p>
        </CardContent>
      </Card>
    );
  }

  const activeUser = users.find((u) => u.id === activeUserId);
  const athlete = athletes.find((a) => a.id === activeUser?.athleteId);
  if (!athlete) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-xs text-slate-500">
          Athlete profile not found.
        </CardContent>
      </Card>
    );
  }

  const { date: today } = parseClock(demoClock);
  const activeAssignments = getActiveAssignmentsForAthlete(
    athlete,
    nutritionAssignments,
    rosters,
    today
  );
  const primaryAssignment = activeAssignments[0];
  const assignedNutritionist = primaryAssignment
    ? users.find((u) => u.id === primaryAssignment.nutritionistId)
    : undefined;
  const hadPriorAssignment = hasEverHadAssignmentForAthlete(
    athlete,
    nutritionAssignments,
    rosters
  );

  const consentState = getAthleteConsentStatus(athlete, nutritionConsents, today);
  const publishedPlan = getPublishedPlanForAthlete(athlete.id, nutritionPlans);
  const openRequest = getOpenRequestForAthlete(athlete.id, nutritionRequests);
  const myRequests = [...nutritionRequests]
    .filter((r) => r.athleteId === athlete.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pendingCoachNotice = myRequests.find(
    (r) =>
      r.requestedByRole === 'Coach' &&
      r.status === 'Waiting' &&
      r.athleteAgreementStatus === 'Pending'
  );

  useEffect(() => {
    setSection(consentState.hasActiveConsent && publishedPlan ? 'today' : 'profile');
  }, [athlete.id, consentState.hasActiveConsent, Boolean(publishedPlan)]);

  const athleteCoachNames = rosters
    .filter((r) => r.id === athlete.rosterId || r.athleteIds.includes(athlete.id))
    .flatMap((r) =>
      r.coachIds
        .map((cid) => users.find((u) => u.id === cid)?.name)
        .filter((n): n is string => Boolean(n))
    );

  const showConsentCard = Boolean(primaryAssignment) || Boolean(consentState.record);

  return (
    <div className="space-y-4 w-full max-w-full overflow-x-hidden pb-24 sm:pb-6">
      {/* Header Card */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Apple className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Nutrition</span>
              </CardTitle>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Demo data · Today&apos;s meals, weekly summary, consent, and starter form.
              </p>
            </div>
            <StatusChip
              label={
                primaryAssignment
                  ? consentState.hasActiveConsent
                    ? publishedPlan
                      ? `Plan v${publishedPlan.version}`
                      : 'Plan being prepared.'
                    : 'Consent required'
                  : hadPriorAssignment
                  ? 'Review pending'
                  : 'Not assigned'
              }
              tone={consentState.hasActiveConsent && primaryAssignment ? 'indigo' : 'neutral'}
              icon={
                consentState.hasActiveConsent && primaryAssignment ? (
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                ) : (
                  <Clock className="h-3 w-3 shrink-0" />
                )
              }
            />
          </div>
          {/* Phone-first 48px Sub-navigation */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'Week' },
                { id: 'profile', label: 'Profile & Consent' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSection(t.id)}
                className={cn(
                  'min-h-[48px] rounded-xl border px-2 py-2 text-xs font-semibold cursor-pointer transition-colors',
                  section === t.id
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </CardHeader>
      </Card>

      {/* Coach Request Notice */}
      {pendingCoachNotice && (
        <Card className="border-indigo-200 dark:border-indigo-900">
          <CardContent className="pt-4 space-y-3 text-xs">
            <div className="flex items-start gap-2.5">
              <Info className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Your coach asked for nutrition support. Nothing is shared until you agree.
                </div>
                <div className="text-slate-500">
                  Requested {formatDateCompact(pendingCoachNotice.createdAt.slice(0, 10))}
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                className="min-h-[48px] w-full sm:w-auto"
                onClick={() => {
                  const res = respondCoachNutritionNotice(
                    pendingCoachNotice.id,
                    'Agreed'
                  );
                  if (res.ok) showActionToast('Request confirmed.');
                  else showErrorToast(res.error ?? 'Could not update notice.');
                }}
              >
                Agree
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-[48px] w-full sm:w-auto"
                onClick={() => {
                  const res = respondCoachNutritionNotice(
                    pendingCoachNotice.id,
                    'Declined'
                  );
                  if (res.ok) showActionToast('Request declined.');
                  else showErrorToast(res.error ?? 'Could not update notice.');
                }}
              >
                Not now
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {(section === 'today' || section === 'week') && (
        <AthleteNutritionTodayView athlete={athlete} mode={section} />
      )}

      {section === 'profile' && (
        <>

      {/* Plan Status Notice when assignment ended or left roster */}
      {!primaryAssignment && hadPriorAssignment && (
        <Card>
          <CardContent className="py-4 text-xs">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Review pending
            </div>
            <p className="mt-1 text-slate-500">
              Your active nutrition support period ended or your roster changed. Your centre can set up a new assignment if needed.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Request Nutrition Support (hidden once Nutritionist is assigned) */}
      {!primaryAssignment && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Nutrition support request</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {openRequest ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    Waiting since {formatDateCompact(openRequest.createdAt.slice(0, 10))}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    Category: {openRequest.reason}
                  </div>
                </div>
                <StatusChip
                  label={openRequest.status}
                  tone="indigo"
                  icon={<Clock className="h-3 w-3" />}
                />
              </div>
            ) : (
              <>
                {myRequests[0] && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">Latest request</span>
                      <StatusChip
                        label={myRequests[0].status}
                        tone="neutral"
                        icon={
                          myRequests[0].status === 'Assigned' ? (
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                          ) : (
                            <Clock className="h-3 w-3 shrink-0" />
                          )
                        }
                      />
                    </div>
                  </div>
                )}
                <Button
                  type="button"
                  className="min-h-[48px] w-full sm:w-auto"
                  onClick={() => setRequestOpen(true)}
                >
                  <Apple className="h-4 w-4" />
                  <span>Request nutrition support</span>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Consent Card (Under-18 vs Adult vs Turned-18 vs Withdrawn vs Accepted) */}
      {showConsentCard && (
        <Card>
          <CardHeader className="border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-sm">Who can see my nutrition information</CardTitle>
          </CardHeader>
          <CardContent className="pt-4 space-y-4 text-xs">
            {/* Withdrawn notice */}
            {consentState.status === 'Withdrawn' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                <div className="font-semibold">Consent withdrawn</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Your earlier records are kept until your centre decides how to handle them.
                </p>
              </div>
            )}

            {/* Turned 18 prompt */}
            {consentState.status === 'Re-consent at 18' && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-100">
                <div className="font-semibold">
                  You are now 18. Please review and accept again.
                </div>
              </div>
            )}

            {/* Who can see notice details */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Shared only when consent is active:</span>
              </div>
              <ul className="space-y-1.5 pl-6 list-disc text-slate-700 dark:text-slate-300">
                <li>
                  <strong>Nutritionist</strong>
                  {assignedNutritionist ? ` (${assignedNutritionist.name})` : ''}
                </li>
                {nutritionAdminSettings.coachView !== 'Off' && (
                  <li>
                    <strong>Coach</strong>
                    {athleteCoachNames.length > 0
                      ? ` (${Array.from(new Set(athleteCoachNames)).join(', ')})`
                      : ''}
                  </li>
                )}
              </ul>
              <p className="pt-1 text-slate-600 dark:text-slate-300">
                Your Nutritionist reads your morning check answers and training load. Psychology notes are never included.
              </p>
            </div>

            {/* Under 18 vs Adult action */}
            {consentState.isUnder18 && !consentState.hasActiveConsent ? (
              <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Clock className="h-4 w-4 shrink-0 mt-0.5" />
                <span>Waiting for guardian consent recorded by your centre.</span>
              </div>
            ) : !consentState.hasActiveConsent ? (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  className="min-h-[48px] w-full sm:w-auto"
                  onClick={() => {
                    const res = acceptNutritionConsent(athlete.id);
                    if (res.ok) showActionToast('Consent accepted.');
                    else showErrorToast(res.error ?? 'Could not accept consent.');
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Accept</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[48px] w-full sm:w-auto"
                  onClick={() => {
                    const res = declineNutritionConsent(athlete.id);
                    if (res.ok) showActionToast('Saved as Not now.');
                    else showErrorToast(res.error ?? 'Could not save choice.');
                  }}
                >
                  Not now
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    Consent active
                    {consentState.record?.guardianConsent
                      ? ` (Guardian ref: ${consentState.record.guardianConsent.reference})`
                      : ''}
                  </span>
                </div>
                {!consentState.isUnder18 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-[48px] w-full sm:w-auto"
                    onClick={() => setWithdrawConfirmOpen(true)}
                  >
                    Withdraw consent
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Starter form unlocked ONLY after consent */}
      {consentState.hasActiveConsent ? (
        <StarterFormWizard athleteId={athlete.id} />
      ) : (
        <Card>
          <CardContent className="py-5 text-xs text-slate-500">
            The Starter form unlocks once nutrition support consent is active.
          </CardContent>
        </Card>
      )}
        </>
      )}

      <NutritionRequestModal
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        fixedAthlete={athlete}
      />

      <ConfirmDialog
        open={withdrawConfirmOpen}
        onOpenChange={setWithdrawConfirmOpen}
        title="Withdraw consent?"
        description="This stops new use and coach view at once. Your earlier records are kept until your centre decides how to handle them."
        confirmLabel="Withdraw consent"
        onConfirm={() => {
          const res = withdrawNutritionConsent(athlete.id);
          if (res.ok) {
            showActionToast('Consent withdrawn.');
          } else {
            showErrorToast(res.error ?? 'Could not withdraw consent.');
          }
          setWithdrawConfirmOpen(false);
        }}
      />
    </div>
  );
}
