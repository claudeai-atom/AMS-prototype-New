import {
  getCaseEffectiveAvailability,
  moreRestrictiveAvailability,
} from './caseRules';
import { addDays, diffDays } from './utils';
import type {
  AllergenOption,
  Athlete,
  AvailabilityStatus,
  FoodPreferenceOption,
  HooperEntry,
  LibraryTest,
  MedicalCase,
  NutritionActionCard,
  NutritionAdminSettings,
  NutritionAssignment,
  NutritionCheckup,
  NutritionCoachHideRecord,
  NutritionConsentRecord,
  NutritionDayType,
  NutritionDismissedPrompt,
  NutritionFollowUpState,
  NutritionMealItem,
  NutritionMealLogEntry,
  NutritionMealSlot,
  NutritionPlan,
  NutritionPlanDayVersion,
  NutritionReviewPromptType,
  NutritionStarterForm,
  NutritionSupportRequest,
  NutritionTarget,
  NutritionTargetName,
  NutritionTemplate,
  NutritionTemplatePreference,
  NutritionWeightLimitSetting,
  Role,
  Roster,
  TestResult,
  TrainingSession,
} from '../types/ams';

export function getAthleteAvailabilityOnDate(
  athlete: Athlete,
  cases: MedicalCase[],
  date: string
): AvailabilityStatus {
  let result: AvailabilityStatus = athlete.otherAvailability ? 'Unfit' : 'Fit';
  for (const c of cases) {
    if (c.athleteId !== athlete.id || c.reportedInError) continue;
    const startD = (c.occurredAt || c.reportedAt).slice(0, 10);
    const endD = c.closedAt ? c.closedAt.slice(0, 10) : undefined;
    if (date < startD) continue;
    if (endD && date > endD) continue;
    if (c.status === 'Closed') {
      if (c.canTrainToday === 'No') result = moreRestrictiveAvailability(result, 'Unfit');
      else if (c.canTrainToday === 'With limits') {
        result = moreRestrictiveAvailability(result, 'Restricted');
      }
    } else {
      result = moreRestrictiveAvailability(result, getCaseEffectiveAvailability(c));
    }
  }
  return result;
}

export type AssignmentLifecycleStatus = 'Active' | 'Ends soon' | 'Ended';

export type EffectiveConsentStatus =
  | 'Accepted'
  | 'Pending'
  | 'Guardian pending'
  | 'Not now'
  | 'Withdrawn'
  | 'Re-consent at 18';

export const NUTRITION_OPEN_QUESTIONS: Array<{ question: string; status: string }> = [
  {
    question:
      'What happens to earlier nutrition records after an athlete withdraws consent (retention period vs deletion)?',
    status: 'Not specified',
  },
  {
    question:
      'Whether standalone requests vs centre-managed assignments follow different approval rules',
    status: 'Not specified',
  },
  {
    question: 'Supported languages for consent notices and starter form screens',
    status: 'Not specified',
  },
  {
    question:
      'Whether a coach’s nutrition support request requires athlete agreement for adults only or all ages',
    status: 'Not specified',
  },
  {
    question:
      'Exact missed-entry threshold for triggering the Repeated Missed or no data prompt',
    status: 'Not specified',
  },
  {
    question:
      'Whether publishing a plan with zero linked targets should require at least one target',
    status: 'Not specified',
  },
  {
    question: 'Whether coach "Needs a reminder" label exposes nutrition status',
    status: 'Not specified',
  },
  {
    question:
      'Whether coach sees athlete weight through existing anthropometry section (decision N-6 open)',
    status: 'Not specified',
  },
  {
    question:
      'Parked legal point L-3 on coach view safeguarding (coach view defaults to Plan and follow-up)',
    status: 'Not specified',
  },
  {
    question: 'Gujarati and Hindi text fit on athlete and staff nutrition screens',
    status: 'Not specified',
  },
  {
    question: 'Late meal entry window (48 hours) and default coverage limit (50%) policy',
    status: 'Not specified',
  },
  {
    question: 'Guardian view access for athlete plans and meal logs (assumed none)',
    status: 'Not specified',
  },
];

/**
 * Computes exact chronological age on a given YYYY-MM-DD date from the athlete's
 * onboarding dateOfBirth (YYYY-MM-DD).
 */
export function getAgeOnDate(dateOfBirth: string, onDate: string): number {
  const [by, bm, bd] = dateOfBirth.split('-').map(Number);
  const [cy, cm, cd] = onDate.split('-').map(Number);
  let age = (cy || 0) - (by || 0);
  if (cm < bm || (cm === bm && cd < bd)) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function isUnder18OnDate(athlete: Athlete, onDate: string): boolean {
  return getAgeOnDate(athlete.dateOfBirth, onDate) < 18;
}

export function getAssignmentStatus(
  assignment: NutritionAssignment,
  today: string
): AssignmentLifecycleStatus {
  if (assignment.endedEarlyAt || today > assignment.endDate) {
    return 'Ended';
  }
  const daysLeft = diffDays(today, assignment.endDate);
  if (daysLeft >= 0 && daysLeft <= 14) {
    return 'Ends soon';
  }
  return 'Active';
}

export function isAthleteInRoster(
  athlete: Athlete,
  rosterId: string,
  rosters: Roster[]
): boolean {
  if (athlete.status === 'Deactivated') return false;
  const roster = rosters.find((r) => r.id === rosterId);
  if (!roster) return false;
  return athlete.rosterId === rosterId || roster.athleteIds.includes(athlete.id);
}

export function isAssignmentCoveringAthlete(
  assignment: NutritionAssignment,
  athlete: Athlete,
  rosters: Roster[],
  today: string
): boolean {
  if (athlete.status === 'Deactivated') return false;
  if (getAssignmentStatus(assignment, today) === 'Ended') return false;
  if (assignment.targetType === 'Athlete') {
    return assignment.athleteId === athlete.id;
  }
  if (!assignment.rosterId) return false;
  // Must currently belong to the roster AND be explicitly included in coveredAthleteIds
  return (
    isAthleteInRoster(athlete, assignment.rosterId, rosters) &&
    assignment.coveredAthleteIds.includes(athlete.id)
  );
}

export function getActiveAssignmentsForAthlete(
  athlete: Athlete,
  assignments: NutritionAssignment[],
  rosters: Roster[],
  today: string
): NutritionAssignment[] {
  return assignments.filter((a) => isAssignmentCoveringAthlete(a, athlete, rosters, today));
}

export function hasEverHadAssignmentForAthlete(
  athlete: Athlete,
  assignments: NutritionAssignment[],
  rosters: Roster[]
): boolean {
  return assignments.some((a) => {
    if (a.targetType === 'Athlete') return a.athleteId === athlete.id;
    if (!a.rosterId) return false;
    return (
      a.coveredAthleteIds.includes(athlete.id) ||
      isAthleteInRoster(athlete, a.rosterId, rosters)
    );
  });
}

export function getAthleteConsentStatus(
  athlete: Athlete,
  consents: Record<string, NutritionConsentRecord>,
  today: string
): {
  age: number;
  isUnder18: boolean;
  status: EffectiveConsentStatus;
  hasActiveConsent: boolean;
  record: NutritionConsentRecord | undefined;
} {
  const age = getAgeOnDate(athlete.dateOfBirth, today);
  const isUnder18 = age < 18;
  const record = consents[athlete.id];

  if (!record) {
    return {
      age,
      isUnder18,
      status: isUnder18 ? 'Guardian pending' : 'Pending',
      hasActiveConsent: false,
      record: undefined,
    };
  }

  if (record.choice === 'Withdrawn') {
    return {
      age,
      isUnder18,
      status: 'Withdrawn',
      hasActiveConsent: false,
      record,
    };
  }

  if (record.choice === 'Not now') {
    return {
      age,
      isUnder18,
      status: isUnder18 ? 'Guardian pending' : 'Not now',
      hasActiveConsent: false,
      record,
    };
  }

  if (record.choice === 'Accepted') {
    // Turning 18 rule: if guardian consent was recorded while under 18 and athlete is now >= 18,
    // consent does NOT switch on automatically — require adult re-consent.
    if ((record.acceptedByUnder18Guardian || record.turned18ReconsentPending) && !isUnder18) {
      return {
        age,
        isUnder18,
        status: 'Re-consent at 18',
        hasActiveConsent: false,
        record,
      };
    }
    return {
      age,
      isUnder18,
      status: 'Accepted',
      hasActiveConsent: true,
      record,
    };
  }

  return {
    age,
    isUnder18,
    status: isUnder18 ? 'Guardian pending' : 'Pending',
    hasActiveConsent: false,
    record,
  };
}

export function canNutritionistViewAthleteProfile(
  athlete: Athlete,
  nutritionistId: string,
  assignments: NutritionAssignment[],
  consents: Record<string, NutritionConsentRecord>,
  rosters: Roster[],
  today: string
): {
  assigned: boolean;
  consented: boolean;
  canViewData: boolean;
  assignment: NutritionAssignment | undefined;
  consentState: ReturnType<typeof getAthleteConsentStatus>;
} {
  const activeForUser = getActiveAssignmentsForAthlete(
    athlete,
    assignments,
    rosters,
    today
  ).filter((a) => a.nutritionistId === nutritionistId);

  const anyActive = getActiveAssignmentsForAthlete(athlete, assignments, rosters, today);
  const assignment = activeForUser[0] ?? anyActive[0];
  const assigned = Boolean(assignment);
  const consentState = getAthleteConsentStatus(athlete, consents, today);

  return {
    assigned,
    consented: consentState.hasActiveConsent,
    canViewData: assigned && consentState.hasActiveConsent,
    assignment,
    consentState,
  };
}

export function getOpenRequestForAthlete(
  athleteId: string,
  requests: NutritionSupportRequest[]
): NutritionSupportRequest | undefined {
  return requests.find((r) => r.athleteId === athleteId && r.status === 'Waiting');
}

export function getCoachCooldownDaysRemaining(
  athleteId: string,
  requests: NutritionSupportRequest[],
  today: string
): number {
  const declined = requests
    .filter(
      (r) =>
        r.athleteId === athleteId &&
        r.requestedByRole === 'Coach' &&
        r.athleteAgreementStatus === 'Declined' &&
        Boolean(r.athleteAgreementAt)
    )
    .sort((a, b) => (b.athleteAgreementAt ?? '').localeCompare(a.athleteAgreementAt ?? ''));
  if (declined.length === 0) return 0;
  const declinedDate = declined[0].athleteAgreementAt!.slice(0, 10);
  const elapsed = diffDays(declinedDate, today);
  return elapsed < 30 ? 30 - elapsed : 0;
}

export function maskAdminCount(count: number): string {
  if (count < 5) {
    return 'Fewer than 5';
  }
  return String(count);
}

export function canRoleAccessNutritionAdmin(role: Role): boolean {
  return role === 'Admin';
}

export function canRoleAccessNutritionQueue(role: Role): boolean {
  return role === 'Nutritionist';
}

export function canRoleAccessAthleteNutritionTab(role: Role): boolean {
  return role === 'Nutritionist' || role === 'Admin';
}

export function canCoachSeeAthleteForRequest(
  athlete: Athlete,
  coachUserId: string,
  rosters: Roster[]
): boolean {
  if (athlete.status === 'Deactivated') return false;
  const coachRosters = rosters.filter((r) => r.coachIds.includes(coachUserId));
  return coachRosters.some(
    (r) => athlete.rosterId === r.id || r.athleteIds.includes(athlete.id)
  );
}

export function validateStarterFormForSubmit(
  form: NutritionStarterForm
): Array<{ field: string; label: string; message: string }> {
  const errors: Array<{ field: string; label: string; message: string }> = [];
  if (!form.foodPreference) {
    errors.push({
      field: 'starter-step-1',
      label: 'Step 1 · Food preference',
      message: 'Step 1: Select a food preference.',
    });
  } else if (form.foodPreference === 'Other' && !form.foodPreferenceOther?.trim()) {
    errors.push({
      field: 'starter-step-1',
      label: 'Step 1 · Food preference',
      message: 'Step 1: Enter details for "Other" food preference.',
    });
  }

  if (!form.noKnownAllergies && form.allergies.length === 0) {
    errors.push({
      field: 'starter-step-2',
      label: 'Step 2 · Allergies and intolerances',
      message: 'Step 2: Select "None known" or add at least one allergy or intolerance.',
    });
  } else {
    form.allergies.forEach((row, idx) => {
      if (row.allergen === 'Other' && !row.otherAllergen?.trim()) {
        errors.push({
          field: 'starter-step-2',
          label: `Step 2 · Allergy row ${idx + 1}`,
          message: `Step 2: Specify the allergen name for "Other" (row ${idx + 1}).`,
        });
      }
    });
  }

  if (!form.dailyRoutine.trim() && !form.mealTimes.trim()) {
    errors.push({
      field: 'starter-step-4',
      label: 'Step 4 · Daily routine and meal times',
      message: 'Step 4: Add your daily routine or usual meal times.',
    });
  }

  if (!form.noSupplementsTaken && form.supplements.length > 0) {
    form.supplements.forEach((sup, idx) => {
      if (!sup.what.trim()) {
        errors.push({
          field: 'starter-step-5',
          label: `Step 5 · Supplement ${idx + 1}`,
          message: `Step 5: Enter the supplement name or remove the empty row (row ${idx + 1}).`,
        });
      }
      if (!sup.whoAdvised.trim()) {
        errors.push({
          field: 'starter-step-5',
          label: `Step 5 · Supplement ${idx + 1}`,
          message: `Step 5: Enter who advised this supplement (row ${idx + 1}).`,
        });
      }
    });
  }

  return errors;
}

// ============================================================================
// NUTRITION STAGE 2 RULES
// ============================================================================

export const NUTRITION_AUTHORITY_ORDER: string[] = [
  'Safety and medical',
  'Allergy and food belief',
  'Growth and age',
  'Sport, goal and season',
  'Training day type',
  'Body and lab trends',
  'Food access',
  'Likes',
];

export const NUTRITION_REFERENCE_SOURCE_LINE =
  '2016 joint position paper (Academy of Nutrition and Dietetics, Dietitians of Canada, ACSM). Adult athlete ranges. Check the current statement before use.';

export function canRoleApproveOrRetireTemplate(role: Role): boolean {
  return role === 'Admin' || role === 'Nutritionist';
}

export function canRoleEditTemplates(role: Role): boolean {
  return role === 'Nutritionist';
}

const WEIGHT_LOSS_PATTERN =
  /\b(weight\s*loss|lose\s*weight|fat\s*loss|cutting\s*weight|weight\s*cut|calor(?:ie|ic)\s*deficit|energy\s*deficit|slimming|drop\s*weight)\b/i;

const CALORIE_UNIT_OR_VALUE_PATTERN = /\b(\d[\d,.]*\s*(kcal|cal|calories|kj)|kcal|cal|calories)\b/i;

export function isTargetAllowedForAthlete(
  input: {
    name: NutritionTargetName;
    customName?: string;
    valueOrRange: string;
    unit: string;
    reason: string;
    isWeightLossTarget?: boolean;
  },
  athlete: Athlete,
  today: string
): { allowed: boolean; message?: string } {
  if (!isUnder18OnDate(athlete, today)) {
    return { allowed: true };
  }

  const combinedText = `${input.customName ?? ''} ${input.valueOrRange} ${input.unit} ${input.reason}`;
  if (input.isWeightLossTarget || WEIGHT_LOSS_PATTERN.test(combinedText)) {
    return {
      allowed: false,
      message: 'Not allowed for athletes under 18 in this version.',
    };
  }

  const hasDigit = /\d/.test(input.valueOrRange);
  if (
    (input.name === 'Energy' && hasDigit) ||
    CALORIE_UNIT_OR_VALUE_PATTERN.test(`${input.valueOrRange} ${input.unit}`)
  ) {
    return {
      allowed: false,
      message: 'Not allowed for athletes under 18 in this version.',
    };
  }

  return { allowed: true };
}

export function isFoodPreferenceCompatible(
  athletePref: FoodPreferenceOption | undefined,
  itemPref: NutritionTemplatePreference
): boolean {
  if (!athletePref || athletePref === 'Other') return true;
  if (athletePref === 'Non-veg') return true;
  if (athletePref === 'Egg') {
    return itemPref === 'Egg' || itemPref === 'Veg' || itemPref === 'Vegan' || itemPref === 'Jain';
  }
  if (athletePref === 'Veg') {
    return itemPref === 'Veg' || itemPref === 'Vegan' || itemPref === 'Jain';
  }
  if (athletePref === 'Vegan') {
    return itemPref === 'Vegan';
  }
  if (athletePref === 'Jain') {
    return itemPref === 'Jain';
  }
  return true;
}

export interface PlanConflictDetail {
  dayType: NutritionDayType;
  slotName: string;
  itemId: string;
  foodGroup: string;
  matchedAllergens: AllergenOption[];
  preferenceConflict: boolean;
}

export function getItemAllergyMatches(
  item: NutritionMealItem,
  starterForm: NutritionStarterForm | undefined
): AllergenOption[] {
  if (!starterForm || starterForm.noKnownAllergies) return [];
  const athleteAllergens = starterForm.allergies.map((a) => a.allergen);
  const matches = item.allergenTags.filter((tag) => athleteAllergens.includes(tag));

  // Also check "Other" custom allergen text against item foodGroup
  const otherTexts = starterForm.allergies
    .filter((a) => a.allergen === 'Other' && a.otherAllergen?.trim())
    .map((a) => a.otherAllergen!.trim().toLowerCase());
  if (
    otherTexts.some((txt) => item.foodGroup.toLowerCase().includes(txt)) &&
    !matches.includes('Other')
  ) {
    matches.push('Other');
  }
  return matches;
}

export function findPlanConflicts(
  plan: Pick<NutritionPlan, 'dayVersions'>,
  starterForm: NutritionStarterForm | undefined
): {
  allergyConflicts: PlanConflictDetail[];
  preferenceConflicts: PlanConflictDetail[];
} {
  const allergyConflicts: PlanConflictDetail[] = [];
  const preferenceConflicts: PlanConflictDetail[] = [];
  const athletePref = starterForm?.foodPreference;

  for (const dv of plan.dayVersions) {
    for (const slot of dv.slots) {
      for (const item of slot.items) {
        const matchedAllergens = getItemAllergyMatches(item, starterForm);
        const prefConflict = !isFoodPreferenceCompatible(athletePref, item.preferenceTag);
        if (matchedAllergens.length > 0) {
          allergyConflicts.push({
            dayType: dv.dayType,
            slotName: slot.slotName,
            itemId: item.id,
            foodGroup: item.foodGroup,
            matchedAllergens,
            preferenceConflict: prefConflict,
          });
        }
        if (prefConflict) {
          preferenceConflicts.push({
            dayType: dv.dayType,
            slotName: slot.slotName,
            itemId: item.id,
            foodGroup: item.foodGroup,
            matchedAllergens,
            preferenceConflict: true,
          });
        }
      }
    }
  }

  return { allergyConflicts, preferenceConflicts };
}

export interface PlanPublishCheckItem {
  key:
    | 'allergiesConfirmed'
    | 'noAllergyConflict'
    | 'noPreferenceConflict'
    | 'targetReasons'
    | 'under18Respected'
    | 'consentPresent';
  label: string;
  passed: boolean;
  reason?: string;
  jumpTarget: 'profile' | 'meals' | 'targets' | 'consent';
}

export function evaluatePlanPublishChecks(params: {
  plan: NutritionPlan;
  starterForm: NutritionStarterForm | undefined;
  athleteTargets: NutritionTarget[];
  athlete: Athlete;
  today: string;
  consentState: ReturnType<typeof getAthleteConsentStatus>;
}): {
  allPassed: boolean;
  checks: PlanPublishCheckItem[];
  firstBlockingReason?: string;
} {
  const { plan, starterForm, athleteTargets, athlete, today, consentState } = params;
  const conflicts = findPlanConflicts(plan, starterForm);
  const linkedTargets = athleteTargets.filter((t) => plan.targetIds.includes(t.id));
  const targetsToCheck = linkedTargets.length > 0 ? linkedTargets : athleteTargets;
  const missingReasons = targetsToCheck.filter((t) => !t.reason.trim());

  const under18 = isUnder18OnDate(athlete, today);
  const invalidUnder18Targets = under18
    ? targetsToCheck.filter((t) => !isTargetAllowedForAthlete(t, athlete, today).allowed)
    : [];
  const under18GoalBlocked = under18 && WEIGHT_LOSS_PATTERN.test(plan.goal);

  const checks: PlanPublishCheckItem[] = [
    {
      key: 'allergiesConfirmed',
      label: 'Allergies confirmed by the Nutritionist',
      passed: Boolean(starterForm?.allergiesConfirmed),
      reason: starterForm?.allergiesConfirmed
        ? undefined
        : 'Allergies must be confirmed by the Nutritionist on the Nutrition profile.',
      jumpTarget: 'profile',
    },
    {
      key: 'noAllergyConflict',
      label: 'No allergy conflict in meals',
      passed: conflicts.allergyConflicts.length === 0,
      reason:
        conflicts.allergyConflicts.length === 0
          ? undefined
          : `Allergy conflict in ${conflicts.allergyConflicts[0].foodGroup} (${conflicts.allergyConflicts[0].matchedAllergens.join(', ')}).`,
      jumpTarget: 'meals',
    },
    {
      key: 'noPreferenceConflict',
      label: 'No food-preference conflict in meals',
      passed: conflicts.preferenceConflicts.length === 0,
      reason:
        conflicts.preferenceConflicts.length === 0
          ? undefined
          : `Food-preference conflict in ${conflicts.preferenceConflicts[0].foodGroup}.`,
      jumpTarget: 'meals',
    },
    {
      key: 'targetReasons',
      label: 'Every target has a reason',
      passed: missingReasons.length === 0,
      reason:
        missingReasons.length === 0
          ? undefined
          : `Target "${missingReasons[0].name}" is missing a required reason.`,
      jumpTarget: 'targets',
    },
    {
      key: 'under18Respected',
      label: 'Under-18 settings respected',
      passed: invalidUnder18Targets.length === 0 && !under18GoalBlocked,
      reason:
        invalidUnder18Targets.length === 0 && !under18GoalBlocked
          ? undefined
          : 'Not allowed for athletes under 18 in this version.',
      jumpTarget: 'targets',
    },
    {
      key: 'consentPresent',
      label: 'Consent present',
      passed: consentState.hasActiveConsent,
      reason: consentState.hasActiveConsent
        ? undefined
        : 'Active athlete or guardian consent is required before publishing.',
      jumpTarget: 'consent',
    },
  ];

  const firstFailed = checks.find((c) => !c.passed);
  return {
    allPassed: !firstFailed,
    checks,
    firstBlockingReason: firstFailed?.reason,
  };
}

export function applyAllergyRecheckToPlans(
  athleteId: string,
  starterForm: NutritionStarterForm | undefined,
  plans: NutritionPlan[]
): { updatedPlans: NutritionPlan[]; newlyFlaggedCount: number } {
  let newlyFlaggedCount = 0;

  const updatedPlans = plans.map((plan) => {
    if (plan.athleteId !== athleteId || plan.status !== 'Published') {
      return plan;
    }
    let changed = false;
    const nextDayVersions = plan.dayVersions.map((dv) => ({
      ...dv,
      slots: dv.slots.map((slot) => ({
        ...slot,
        items: slot.items.map((item) => {
          const matches = getItemAllergyMatches(item, starterForm);
          if (matches.length > 0) {
            if (!item.doNotFollow) newlyFlaggedCount += 1;
            changed = true;
            return {
              ...item,
              doNotFollow: true,
              doNotFollowReason: `Allergy: ${matches.join(', ')}`,
            };
          }
          if (item.doNotFollow) {
            changed = true;
            return {
              ...item,
              doNotFollow: false,
              doNotFollowReason: undefined,
            };
          }
          return item;
        }),
      })),
    }));

    return changed ? { ...plan, dayVersions: nextDayVersions } : plan;
  });

  return { updatedPlans, newlyFlaggedCount };
}

export function suggestDayTypeFromCalendar(
  athleteId: string,
  publicSessions: TrainingSession[],
  today: string
): NutritionDayType {
  const todays = publicSessions.filter(
    (s) =>
      s.date === today &&
      s.athleteIds.includes(athleteId) &&
      s.explicitState !== 'Cancelled'
  );
  if (todays.length === 0) return 'Rest or light';

  if (
    todays.some((s) =>
      /\b(match|competition|tournament|meet|championship|fixture)\b/i.test(
        `${s.type} ${s.title}`
      )
    )
  ) {
    return 'Competition';
  }
  if (
    todays.some((s) =>
      /\b(travel|departure|flight|transit|away)\b/i.test(`${s.title} ${s.notes ?? ''}`)
    )
  ) {
    return 'Travel';
  }

  const totalPlannedMinutes = todays.reduce((sum, s) => {
    const [sh, sm] = s.startTime.split(':').map(Number);
    const [eh, em] = s.endTime.split(':').map(Number);
    return sum + Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
  }, 0);
  const maxEffort = Math.max(...todays.map((s) => s.plannedEffort ?? 5));

  if (todays.length >= 2 || totalPlannedMinutes >= 120 || maxEffort >= 7) {
    return 'Hard';
  }
  if (totalPlannedMinutes >= 45 || maxEffort >= 4) {
    return 'Moderate';
  }
  return 'Rest or light';
}

export function cloneSlotsForDraft(slots: NutritionMealSlot[], clearDoNotFollow = true): NutritionMealSlot[] {
  return slots.map((slot, sIdx) => ({
    id: `slot-${sIdx}-${Math.random().toString(36).slice(2, 7)}`,
    slotName: slot.slotName,
    timeOffset: slot.timeOffset,
    swapNotes: clearDoNotFollow ? '' : slot.swapNotes,
    items: slot.items.map((item, iIdx) => ({
      id: `item-${sIdx}-${iIdx}-${Math.random().toString(36).slice(2, 7)}`,
      foodGroup: item.foodGroup,
      householdPortion: item.householdPortion,
      allergenTags: [...item.allergenTags],
      preferenceTag: item.preferenceTag,
      ...(clearDoNotFollow ? {} : { doNotFollow: item.doNotFollow, doNotFollowReason: item.doNotFollowReason }),
    })),
  }));
}

export function clonePlanWithoutPersonalData(params: {
  sourcePlan: NutritionPlan;
  sourceAthleteName?: string;
  targetAthleteId: string;
  authorId: string;
  authorName: string;
  nowClock: string;
  suggestedDayType?: NutritionDayType;
}): Omit<NutritionPlan, 'id'> {
  const {
    sourcePlan,
    sourceAthleteName,
    targetAthleteId,
    authorId,
    authorName,
    nowClock,
    suggestedDayType,
  } = params;
  const { date: today } = { date: nowClock.slice(0, 10) };

  const stripName = (txt: string): string => {
    if (!sourceAthleteName?.trim()) return txt;
    const escaped = sourceAthleteName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return txt.replace(new RegExp(escaped, 'gi'), '').replace(/\s{2,}/g, ' ').trim();
  };

  // Strip athlete name, allergies (doNotFollow), personal notes, targets, and version history
  const dayVersions: NutritionPlanDayVersion[] = sourcePlan.dayVersions.map((dv, idx) => ({
    id: `dv-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    dayType: dv.dayType,
    slots: cloneSlotsForDraft(dv.slots, true),
  }));

  return {
    athleteId: targetAthleteId,
    sourceType: 'Copy',
    copiedFromPlanId: sourcePlan.id,
    goal: stripName(sourcePlan.goal),
    startDate: today,
    reviewDate: addDays(today, 28),
    suggestedDayType,
    confirmedDayType: undefined,
    targetIds: [],
    dayVersions,
    hydrationNotes: '',
    beforeTrainingNotes: '',
    duringTrainingNotes: '',
    afterTrainingNotes: '',
    competitionNotes: '',
    instructions: '',
    version: 1,
    status: 'Draft',
    whatChanged: '',
    createdById: authorId,
    createdByName: authorName,
    createdAt: nowClock,
    updatedAt: nowClock,
    versions: [],
  };
}

export interface ComputedNutritionReviewPrompt {
  key: string;
  type: NutritionReviewPromptType;
  detail: string;
  jumpTarget: 'profile' | 'trends' | 'checkup' | 'targets' | 'plans';
}

export function computeNutritionReviewPrompts(params: {
  athlete: Athlete;
  today: string;
  starterForm: NutritionStarterForm | undefined;
  checkups: NutritionCheckup[];
  targets: NutritionTarget[];
  plans: NutritionPlan[];
  weightLimit: NutritionWeightLimitSetting | undefined;
  dismissedPrompts: Record<string, NutritionDismissedPrompt>;
  hooperEntries: HooperEntry[];
  publicSessions: TrainingSession[];
  cases: MedicalCase[];
  testResults: TestResult[];
  libraryTests: LibraryTest[];
}): ComputedNutritionReviewPrompt[] {
  const {
    athlete,
    today,
    starterForm,
    checkups,
    targets,
    plans,
    weightLimit,
    dismissedPrompts,
    hooperEntries,
    publicSessions,
    cases,
    testResults,
    libraryTests,
  } = params;

  const prompts: ComputedNutritionReviewPrompt[] = [];

  // 1. New allergy or conflict
  const publishedPlans = plans.filter(
    (p) => p.athleteId === athlete.id && p.status === 'Published'
  );
  const flaggedItems = publishedPlans.flatMap((p) =>
    p.dayVersions.flatMap((dv) =>
      dv.slots.flatMap((s) => s.items.filter((i) => i.doNotFollow))
    )
  );
  const hasUnconfirmedAllergies = Boolean(
    starterForm &&
      !starterForm.allergiesConfirmed &&
      (starterForm.allergies.length > 0 || starterForm.noKnownAllergies)
  );
  if (flaggedItems.length > 0 || hasUnconfirmedAllergies) {
    const fingerprint = `${flaggedItems.length}-${hasUnconfirmedAllergies ? 'unconf' : 'conf'}-${starterForm?.allergies.map((a) => a.allergen).join(',') ?? ''}`;
    const key = `${athlete.id}::New allergy or conflict::${fingerprint}`;
    if (!dismissedPrompts[key]) {
      prompts.push({
        key,
        type: 'New allergy or conflict',
        detail:
          flaggedItems.length > 0
            ? `${flaggedItems.length} meal item(s) marked Do not follow on published plan.`
            : 'Allergies updated and awaiting Nutritionist confirmation.',
        jumpTarget: flaggedItems.length > 0 ? 'plans' : 'profile',
      });
    }
  }

  // 2. Weight change beyond your limit (no default; only runs if maxDeltaKg is set)
  if (weightLimit?.maxDeltaKg !== undefined && weightLimit.maxDeltaKg > 0) {
    const bodyMassResults = testResults
      .filter((r) => {
        if (r.athleteId !== athlete.id || r.state !== 'Published') return false;
        const t = libraryTests.find((lt) => lt.id === r.testId);
        return (
          t &&
          t.type === 'Body measure' &&
          (t.id === 'test-org-bodymass' ||
            t.quality.toLowerCase().includes('body mass') ||
            t.name.toLowerCase().includes('body mass') ||
            t.unit === 'kg')
        );
      })
      .sort((a, b) =>
        (a.performedDate ?? a.recordedAt.slice(0, 10)).localeCompare(
          b.performedDate ?? b.recordedAt.slice(0, 10)
        )
      );
    if (bodyMassResults.length >= 2) {
      const prev = bodyMassResults[bodyMassResults.length - 2];
      const latest = bodyMassResults[bodyMassResults.length - 1];
      if (typeof prev.finalValue === 'number' && typeof latest.finalValue === 'number') {
        const delta = Math.abs(latest.finalValue - prev.finalValue);
        if (delta > weightLimit.maxDeltaKg) {
          const key = `${athlete.id}::Weight change beyond your limit::${latest.id}-${weightLimit.maxDeltaKg}`;
          if (!dismissedPrompts[key]) {
            prompts.push({
              key,
              type: 'Weight change beyond your limit',
              detail: `Published body mass changed by ${delta.toFixed(1)} kg (limit: ${weightLimit.maxDeltaKg} kg).`,
              jumpTarget: 'trends',
            });
          }
        }
      }
    }
  }

  // 3. Repeated Missed or no data (last 7 days Hooper or session attendance)
  const cutoff7 = addDays(today, -6);
  const recentHooperCount = hooperEntries.filter(
    (h) => h.athleteId === athlete.id && h.date >= cutoff7 && h.date <= today
  ).length;
  const recentMissedSessions = publicSessions.filter((s) => {
    if (s.date < cutoff7 || s.date > today) return false;
    if (!s.athleteIds.includes(athlete.id)) return false;
    if (s.explicitState === 'Cancelled' || s.outcome === 'Not Conducted') return false;
    const st = s.attendance[athlete.id]?.status;
    return st === 'Absent' || !st || st === 'Not Marked';
  }).length;
  if (recentHooperCount <= 3 || recentMissedSessions >= 2) {
    const key = `${athlete.id}::Repeated Missed or no data::${today}-${recentHooperCount}-${recentMissedSessions}`;
    if (!dismissedPrompts[key]) {
      prompts.push({
        key,
        type: 'Repeated Missed or no data',
        detail: `${recentHooperCount} morning check entries and ${recentMissedSessions} missed/unmarked sessions in the last 7 days.`,
        jumpTarget: 'trends',
      });
    }
  }

  // 4. Athlete reported a concern
  const athleteCheckups = checkups
    .filter((c) => c.athleteId === athlete.id)
    .sort((a, b) => b.lastSavedAt.localeCompare(a.lastSavedAt));
  const latestConcernCheckup = athleteCheckups.find((c) => c.behaviour.concerns.trim().length > 0);
  const latestHooperWithNote = hooperEntries
    .filter((h) => h.athleteId === athlete.id && h.caseCheckIn?.note?.trim())
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (latestConcernCheckup || latestHooperWithNote) {
    const srcId = latestConcernCheckup?.id ?? latestHooperWithNote?.id ?? 'none';
    const key = `${athlete.id}::Athlete reported a concern::${srcId}`;
    if (!dismissedPrompts[key]) {
      prompts.push({
        key,
        type: 'Athlete reported a concern',
        detail:
          latestConcernCheckup?.behaviour.concerns.trim() ||
          latestHooperWithNote?.caseCheckIn?.note?.trim() ||
          'Concern noted on recent check.',
        jumpTarget: latestConcernCheckup ? 'checkup' : 'trends',
      });
    }
  }

  // 5. New injury or Unfit (uses neutral availability computation — zero clinical diagnosis exposed)
  const avail = getAthleteAvailabilityOnDate(athlete, cases, today);
  if (avail === 'Unfit' || avail === 'Restricted') {
    const key = `${athlete.id}::New injury or Unfit::${avail}`;
    if (!dismissedPrompts[key]) {
      prompts.push({
        key,
        type: 'New injury or Unfit',
        detail: `Current training availability status: ${avail}.`,
        jumpTarget: 'trends',
      });
    }
  }

  // 6. Review date passed
  const passedDates: string[] = [];
  athleteCheckups
    .filter((c) => c.status === 'Submitted' && c.output.reviewDate && c.output.reviewDate < today)
    .forEach((c) => passedDates.push(`Check-up (${c.output.reviewDate})`));
  targets
    .filter((t) => t.athleteId === athlete.id && t.reviewDate && t.reviewDate < today)
    .forEach((t) => passedDates.push(`Target ${t.name} (${t.reviewDate})`));
  publishedPlans
    .filter((p) => p.reviewDate && p.reviewDate < today)
    .forEach((p) => passedDates.push(`Plan v${p.version} (${p.reviewDate})`));

  if (passedDates.length > 0) {
    const key = `${athlete.id}::Review date passed::${passedDates.join('|')}`;
    if (!dismissedPrompts[key]) {
      prompts.push({
        key,
        type: 'Review date passed',
        detail: passedDates[0],
        jumpTarget: passedDates[0].startsWith('Plan')
          ? 'plans'
          : passedDates[0].startsWith('Target')
          ? 'targets'
          : 'checkup',
      });
    }
  }

  return prompts;
}

export function getAthleteDisplayPlanStatus(params: {
  athlete: Athlete;
  assignments: NutritionAssignment[];
  plans: NutritionPlan[];
  rosters: Roster[];
  today: string;
  consented: boolean;
}): string {
  const { athlete, assignments, plans, rosters, today, consented } = params;
  if (!consented) return '—';

  const activeAssignments = getActiveAssignmentsForAthlete(athlete, assignments, rosters, today);
  const athletePlans = plans
    .filter((p) => p.athleteId === athlete.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  if (activeAssignments.length === 0) {
    const hadPrior = hasEverHadAssignmentForAthlete(athlete, assignments, rosters);
    if (hadPrior || athletePlans.some((p) => p.status !== 'Ended')) {
      return 'Review pending';
    }
    return 'Plan: None';
  }

  const published = athletePlans.find((p) => p.status === 'Published');
  if (published) return `Published (v${published.version})`;

  const draft = athletePlans.find((p) => p.status === 'Draft');
  if (draft) return 'Draft';

  const ended = athletePlans.find((p) => p.status === 'Ended');
  if (ended) return 'Ended';

  return 'Plan: None';
}

export function validateCheckupForSubmit(
  checkup: NutritionCheckup
): Array<{ field: string; label: string; message: string }> {
  const errors: Array<{ field: string; label: string; message: string }> = [];
  if (!checkup.output.problemStatement.what.trim()) {
    errors.push({
      field: 'checkup-what',
      label: 'Problem statement — What',
      message: 'Output: Enter "What" in the nutrition problem statement.',
    });
  }
  if (!checkup.output.problemStatement.becauseOf.trim()) {
    errors.push({
      field: 'checkup-because',
      label: 'Problem statement — Because of',
      message: 'Output: Enter "Because of" in the nutrition problem statement.',
    });
  }
  if (!checkup.output.problemStatement.shownBy.trim()) {
    errors.push({
      field: 'checkup-shownby',
      label: 'Problem statement — Shown by',
      message: 'Output: Enter "Shown by" in the nutrition problem statement.',
    });
  }
  return errors;
}

export function formatTemplateChoiceLabel(t: NutritionTemplate): string {
  return `${t.name} (v${t.version} · ${t.dayType} · ${t.preference})`;
}

// ============================================================================
// NUTRITION STAGE 3 RULES
// ============================================================================

export function getPublishedPlanForAthlete(
  athleteId: string,
  plans: NutritionPlan[]
): NutritionPlan | undefined {
  return plans
    .filter((p) => p.athleteId === athleteId && p.status === 'Published')
    .sort((a, b) => (b.publishedAt ?? b.updatedAt).localeCompare(a.publishedAt ?? a.updatedAt))[0];
}

export function getSlotsForDayType(
  plan: NutritionPlan,
  dayType: NutritionDayType
): NutritionMealSlot[] {
  const exact = plan.dayVersions.find((dv) => dv.dayType === dayType);
  if (exact) return exact.slots;
  return plan.dayVersions[0]?.slots ?? [];
}

export function isSlotAllDoNotFollow(slot: NutritionMealSlot): boolean {
  return slot.items.length > 0 && slot.items.every((item) => Boolean(item.doNotFollow));
}

export function didTrainingChangeForAthleteOnDate(
  athleteId: string,
  plan: NutritionPlan | undefined,
  publicSessions: TrainingSession[],
  today: string
): boolean {
  if (!plan) return false;
  const baselineTs = plan.publishedAt ?? plan.updatedAt ?? plan.createdAt;
  const todaysSessions = publicSessions.filter(
    (s) => s.date === today && s.athleteIds.includes(athleteId)
  );

  // Check if any public session on today was scheduled, edited, or cancelled after plan publish
  for (const s of todaysSessions) {
    const latestAudit = s.audit[s.audit.length - 1];
    if (latestAudit && latestAudit.timestamp > baselineTs) {
      return true;
    }
  }

  // Also check if calendar suggested day type differs from plan's published suggested/confirmed day type
  const currentSuggested = suggestDayTypeFromCalendar(athleteId, publicSessions, today);
  const planDay = plan.confirmedDayType ?? plan.suggestedDayType;
  if (planDay && currentSuggested !== planDay && todaysSessions.some((s) => s.audit.some((a) => a.timestamp > baselineTs))) {
    return true;
  }

  return false;
}

export function isWithinLateEntryWindow(
  slotDate: string,
  today: string,
  lateMealEntryHours: number
): boolean {
  if (slotDate > today) return false;
  if (slotDate === today) return true;
  const daysAgo = diffDays(slotDate, today);
  return daysAgo * 24 <= Math.max(0, lateMealEntryHours);
}

export interface MealCoverageSummary {
  mealsPlanned: number;
  mealsLogged: number;
  hadItCount: number;
  partlyCount: number;
  missedCount: number;
  noDataCount: number;
  coveragePct: number | null;
  followedPct: number | null;
  coverageLimitPct: number;
  belowCoverageLimit: boolean;
}

export function computeMealCoverageAndFollowed(params: {
  plan: NutritionPlan | undefined;
  logs: NutritionMealLogEntry[];
  dates: string[];
  publicSessions: TrainingSession[];
  athleteId: string;
  coverageLimitPct: number;
  today: string;
}): MealCoverageSummary {
  const { plan, logs, dates, publicSessions, athleteId, coverageLimitPct, today } = params;
  if (!plan) {
    return {
      mealsPlanned: 0,
      mealsLogged: 0,
      hadItCount: 0,
      partlyCount: 0,
      missedCount: 0,
      noDataCount: 0,
      coveragePct: null,
      followedPct: null,
      coverageLimitPct,
      belowCoverageLimit: true,
    };
  }

  const planStart = plan.startDate;
  let mealsPlanned = 0;
  let mealsLogged = 0;
  let hadItCount = 0;
  let partlyCount = 0;
  let missedCount = 0;
  let noDataCount = 0;

  for (const d of dates) {
    if (d < planStart || d > today) continue;
    const dayType: NutritionDayType =
      d === today
        ? plan.confirmedDayType ?? plan.suggestedDayType ?? suggestDayTypeFromCalendar(athleteId, publicSessions, d)
        : plan.dayVersions.some((dv) => dv.dayType === suggestDayTypeFromCalendar(athleteId, publicSessions, d))
        ? suggestDayTypeFromCalendar(athleteId, publicSessions, d)
        : plan.confirmedDayType ?? plan.dayVersions[0]?.dayType ?? 'Hard';
    const slots = getSlotsForDayType(plan, dayType).filter((s) => !isSlotAllDoNotFollow(s));

    for (const slot of slots) {
      mealsPlanned += 1;
      const entry = logs.find(
        (l) =>
          l.athleteId === athleteId &&
          l.scheduledDate === d &&
          (l.slotId === slot.id || l.slotName === slot.slotName)
      );
      if (!entry) {
        noDataCount += 1;
      } else {
        mealsLogged += 1;
        if (entry.status === 'Had it') hadItCount += 1;
        else if (entry.status === 'Partly') partlyCount += 1;
        else if (entry.status === 'Missed') missedCount += 1;
      }
    }
  }

  const coveragePct =
    mealsPlanned > 0 ? Math.round((mealsLogged / mealsPlanned) * 100) : null;
  const followedPct =
    mealsLogged > 0
      ? Math.round(((hadItCount + 0.5 * partlyCount) / mealsLogged) * 100)
      : null;
  const belowCoverageLimit =
    coveragePct === null || coveragePct < coverageLimitPct;

  return {
    mealsPlanned,
    mealsLogged,
    hadItCount,
    partlyCount,
    missedCount,
    noDataCount,
    coveragePct,
    followedPct,
    coverageLimitPct,
    belowCoverageLimit,
  };
}

const SENSITIVE_CARD_TERM_PATTERN =
  /\b(allerg(?:y|ies|en|ic)|peanut|tree\s*nut|gluten|dairy|lactose|intoleran(?:ce|t)|weight|kg|bmi|body\s*fat|skinfold|calor(?:ie|ies)|kcal|kj|diagnos(?:is|ed)|injur(?:y|ies|ed)|illness|medic(?:ation|al|ine)|supplement)\b/i;

export function containsSensitiveNutritionTerms(text: string): boolean {
  return SENSITIVE_CARD_TERM_PATTERN.test(text);
}

export function getActiveActionCardsForAthlete(
  athlete: Athlete,
  actionCards: NutritionActionCard[],
  rosters: Roster[],
  today: string
): NutritionActionCard[] {
  return actionCards.filter((card) => {
    if (today < card.validFrom || today > card.validTo) return false;
    if (card.targetType === 'Athlete') return card.athleteId === athlete.id;
    if (card.targetType === 'Roster' && card.rosterId) {
      return isAthleteInRoster(athlete, card.rosterId, rosters);
    }
    return false;
  });
}

export function getAthleteEffectiveCoverageLimit(
  athleteId: string,
  followUps: Record<string, NutritionFollowUpState>,
  adminSettings: NutritionAdminSettings
): number {
  return followUps[athleteId]?.coverageLimitPct ?? adminSettings.defaultCoverageLimitPct;
}

export function canCoachViewAthleteNutrition(params: {
  athlete: Athlete;
  coachUserId: string;
  rosters: Roster[];
  assignments: NutritionAssignment[];
  consents: Record<string, NutritionConsentRecord>;
  coachHides: Record<string, NutritionCoachHideRecord>;
  adminSettings: NutritionAdminSettings;
  today: string;
}): {
  status: 'off' | 'no-roster' | 'hidden' | 'no-support' | 'ok';
  mode: NutritionAdminSettings['coachView'];
} {
  const {
    athlete,
    coachUserId,
    rosters,
    assignments,
    consents,
    coachHides,
    adminSettings,
    today,
  } = params;

  if (adminSettings.coachView === 'Off') {
    return { status: 'off', mode: 'Off' };
  }
  if (!canCoachSeeAthleteForRequest(athlete, coachUserId, rosters)) {
    return { status: 'no-roster', mode: adminSettings.coachView };
  }
  const hasAssignment =
    getActiveAssignmentsForAthlete(athlete, assignments, rosters, today).length > 0;
  const consentState = getAthleteConsentStatus(athlete, consents, today);
  if (!hasAssignment || !consentState.hasActiveConsent) {
    return { status: 'no-support', mode: adminSettings.coachView };
  }
  if (coachHides[athlete.id]?.hidden) {
    return { status: 'hidden', mode: adminSettings.coachView };
  }
  return { status: 'ok', mode: adminSettings.coachView };
}


