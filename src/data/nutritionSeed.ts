import { NUTRITION_REFERENCE_SOURCE_LINE } from '../lib/nutritionRules';
import { addDays } from '../lib/utils';
import type {
  NutritionAccessLogEntry,
  NutritionActionCard,
  NutritionAdminSettings,
  NutritionAssignment,
  NutritionCheckup,
  NutritionCoachHideRecord,
  NutritionCoachReviewRequest,
  NutritionConsentRecord,
  NutritionDismissedPrompt,
  NutritionFollowUpState,
  NutritionInstructionAck,
  NutritionMealLogEntry,
  NutritionPlan,
  NutritionReferenceValues,
  NutritionRosterJoinPrompt,
  NutritionStarterForm,
  NutritionSupportRequest,
  NutritionTarget,
  NutritionTemplate,
  NutritionWeightLimitSetting,
} from '../types/ams';

export const NUTRITION_DEMO_LABEL = 'Demo data';

export interface NutritionSeedSlice {
  nutritionAssignments: NutritionAssignment[];
  nutritionRequests: NutritionSupportRequest[];
  nutritionRosterJoinPrompts: NutritionRosterJoinPrompt[];
  nutritionConsents: Record<string, NutritionConsentRecord>;
  nutritionStarterForms: Record<string, NutritionStarterForm>;
  nutritionAccessLog: NutritionAccessLogEntry[];
  // Stage 2
  nutritionCheckups: NutritionCheckup[];
  nutritionWeightLimits: Record<string, NutritionWeightLimitSetting>;
  nutritionDismissedPrompts: Record<string, NutritionDismissedPrompt>;
  nutritionTargets: NutritionTarget[];
  nutritionReferenceValues: NutritionReferenceValues;
  nutritionTemplates: NutritionTemplate[];
  nutritionPlans: NutritionPlan[];
  // Stage 3
  nutritionAdminSettings: NutritionAdminSettings;
  nutritionMealLogs: NutritionMealLogEntry[];
  nutritionActionCards: NutritionActionCard[];
  nutritionFollowUps: Record<string, NutritionFollowUpState>;
  nutritionCoachHides: Record<string, NutritionCoachHideRecord>;
  nutritionCoachReviewRequests: NutritionCoachReviewRequest[];
  nutritionInstructionAcks: NutritionInstructionAck[];
}

export function createNutritionSeedData(todayDate: string): NutritionSeedSlice {
  const nutritionAssignments: NutritionAssignment[] = [
    // 1. Aged 16 (Rohan Nair) with guardian consent not yet recorded
    {
      id: 'nutri-assign-rohan',
      targetType: 'Athlete',
      athleteId: 'ath-rohan',
      coveredAthleteIds: ['ath-rohan'],
      nutritionistId: 'user-nutri',
      assignedById: 'user-anil',
      assignedByName: 'Anil Verma',
      assignedAt: `${addDays(todayDate, -7)}T10:15`,
      startDate: addDays(todayDate, -7),
      endDate: addDays(todayDate, 45),
    },
    // 2, 3, 4. Badminton Squad roster assignment
    {
      id: 'nutri-assign-badminton',
      targetType: 'Roster',
      rosterId: 'roster-badminton',
      coveredAthleteIds: [
        'ath-riya',
        'ath-ananya',
        'ath-tarun',
        'ath-meenakshi',
        'ath-nikhil',
        'ath-shreya',
        'ath-aditya',
        'ath-kavita',
        'ath-pooja',
        'ath-sneha',
        'ath-tanvi',
      ],
      nutritionistId: 'user-nutri',
      assignedById: 'user-anil',
      assignedByName: 'Anil Verma',
      assignedAt: `${addDays(todayDate, -14)}T09:30`,
      startDate: addDays(todayDate, -14),
      endDate: addDays(todayDate, 40),
    },
    // 5. Kabir Deshmukh: adult with consent given & starter form submitted (Ends soon <= 14 days)
    {
      id: 'nutri-assign-kabir',
      targetType: 'Athlete',
      athleteId: 'ath-kabir',
      coveredAthleteIds: ['ath-kabir'],
      nutritionistId: 'user-nutri',
      assignedById: 'user-anil',
      assignedByName: 'Anil Verma',
      assignedAt: `${addDays(todayDate, -20)}T11:00`,
      startDate: addDays(todayDate, -20),
      endDate: addDays(todayDate, 10),
    },
  ];

  const nutritionRosterJoinPrompts: NutritionRosterJoinPrompt[] = [
    {
      id: 'nutri-join-naina',
      assignmentId: 'nutri-assign-badminton',
      rosterId: 'roster-badminton',
      athleteId: 'ath-naina',
      createdAt: `${addDays(todayDate, -1)}T14:20`,
      status: 'Pending',
    },
  ];

  const nutritionRequests: NutritionSupportRequest[] = [
    {
      id: 'nutri-req-vikramaditya',
      athleteId: 'ath-vikramaditya',
      requestedById: 'user-vikram',
      requestedByName: 'Vikram Singh',
      requestedByRole: 'Coach',
      reason: 'Competition or travel',
      note: 'Upcoming away track meet next month; travel food routine planning.',
      createdAt: `${addDays(todayDate, -5)}T09:10`,
      status: 'Waiting',
      athleteAgreementStatus: 'Agreed',
      athleteAgreementAt: `${addDays(todayDate, -5)}T12:00`,
    },
    {
      id: 'nutri-req-dev',
      athleteId: 'ath-dev',
      requestedById: 'user-ritu',
      requestedByName: 'Ritu Sharma',
      requestedByRole: 'Coach',
      reason: 'Low energy or tiredness',
      note: 'Afternoon double pitch sessions; would benefit from routine check-up.',
      createdAt: `${addDays(todayDate, -2)}T16:40`,
      status: 'Waiting',
      athleteAgreementStatus: 'Pending',
    },
  ];

  const nutritionConsents: Record<string, NutritionConsentRecord> = {
    'ath-rohan': {
      athleteId: 'ath-rohan',
      choice: 'Pending',
      coachViewEnabled: true,
    },
    'ath-ananya': {
      athleteId: 'ath-ananya',
      choice: 'Accepted',
      acceptedAt: `${addDays(todayDate, -13)}T11:15`,
      coachViewEnabled: true,
    },
    'ath-riya': {
      athleteId: 'ath-riya',
      choice: 'Pending',
      coachViewEnabled: true,
    },
    'ath-kabir': {
      athleteId: 'ath-kabir',
      choice: 'Accepted',
      acceptedAt: `${addDays(todayDate, -19)}T10:05`,
      coachViewEnabled: true,
    },
  };

  const nutritionStarterForms: Record<string, NutritionStarterForm> = {
    'ath-ananya': {
      athleteId: 'ath-ananya',
      status: 'Submitted',
      currentStep: 6,
      lastSavedAt: `${addDays(todayDate, -12)}T16:20`,
      submittedAt: `${addDays(todayDate, -12)}T16:22`,
      checkupOpened: true,
      foodPreference: 'Veg',
      foodPreferenceAttr: {
        enteredById: 'user-ananya',
        enteredByName: 'Ananya Bose',
        enteredByRole: 'Athlete',
        enteredAt: `${addDays(todayDate, -12)}T16:15`,
      },
      noKnownAllergies: false,
      allergies: [
        {
          id: 'alg-ananya-1',
          allergen: 'Peanut',
          severity: 'Moderate',
          note: 'Avoids peanut oil and roasted peanuts.',
        },
      ],
      allergiesAttr: {
        enteredById: 'user-ananya',
        enteredByName: 'Ananya Bose',
        enteredByRole: 'Athlete',
        enteredAt: `${addDays(todayDate, -12)}T16:17`,
      },
      allergiesConfirmed: {
        confirmedDate: addDays(todayDate, -11),
        confirmedById: 'user-nutri',
        confirmedByName: 'Nandini Iyer',
        confirmedAt: `${addDays(todayDate, -11)}T10:00`,
      },
      foodsToAvoid: 'Mushrooms, very spicy fried snacks before court sessions',
      foodsToAvoidAttr: {
        enteredById: 'user-ananya',
        enteredByName: 'Ananya Bose',
        enteredByRole: 'Athlete',
        enteredAt: `${addDays(todayDate, -12)}T16:18`,
      },
      dailyRoutine: 'Morning court at 06:30, college lecture 10:00–13:00, evening hall 16:00.',
      mealTimes: 'Pre-training snack 06:00, breakfast 09:00, lunch 13:30, dinner 20:30.',
      routineAttr: {
        enteredById: 'user-ananya',
        enteredByName: 'Ananya Bose',
        enteredByRole: 'Athlete',
        enteredAt: `${addDays(todayDate, -12)}T16:20`,
      },
      noSupplementsTaken: true,
      supplements: [],
      supplementsAttr: {
        enteredById: 'user-ananya',
        enteredByName: 'Ananya Bose',
        enteredByRole: 'Athlete',
        enteredAt: `${addDays(todayDate, -12)}T16:21`,
      },
    },
    'ath-kabir': {
      athleteId: 'ath-kabir',
      status: 'Submitted',
      currentStep: 6,
      lastSavedAt: `${addDays(todayDate, -18)}T15:10`,
      submittedAt: `${addDays(todayDate, -18)}T15:12`,
      checkupOpened: false,
      foodPreference: 'Non-veg',
      foodPreferenceAttr: {
        enteredById: 'user-nutri',
        enteredByName: 'Nandini Iyer',
        enteredByRole: 'Nutritionist',
        enteredAt: `${addDays(todayDate, -18)}T15:05`,
      },
      noKnownAllergies: false,
      allergies: [
        {
          id: 'alg-kabir-1',
          allergen: 'Milk',
          severity: 'Mild',
          note: 'Stomach discomfort with whole milk before sprint intervals.',
        },
      ],
      allergiesAttr: {
        enteredById: 'user-nutri',
        enteredByName: 'Nandini Iyer',
        enteredByRole: 'Nutritionist',
        enteredAt: `${addDays(todayDate, -18)}T15:07`,
      },
      foodsToAvoid: 'Heavy dairy drinks within 2 hours of track work',
      foodsToAvoidAttr: {
        enteredById: 'user-nutri',
        enteredByName: 'Nandini Iyer',
        enteredByRole: 'Nutritionist',
        enteredAt: `${addDays(todayDate, -18)}T15:08`,
      },
      dailyRoutine: 'Track session 07:00, afternoon rehab pool 15:30.',
      mealTimes: 'Breakfast 09:15, lunch 13:00, evening snack 18:00, dinner 21:00.',
      routineAttr: {
        enteredById: 'user-nutri',
        enteredByName: 'Nandini Iyer',
        enteredByRole: 'Nutritionist',
        enteredAt: `${addDays(todayDate, -18)}T15:09`,
      },
      noSupplementsTaken: false,
      supplements: [
        {
          id: 'sup-kabir-1',
          what: 'Electrolyte sachets',
          whoAdvised: 'S&C Coach',
          note: 'Taken during warm-weather track blocks.',
        },
      ],
      supplementsAttr: {
        enteredById: 'user-nutri',
        enteredByName: 'Nandini Iyer',
        enteredByRole: 'Nutritionist',
        enteredAt: `${addDays(todayDate, -18)}T15:10`,
      },
    },
  };

  const nutritionAccessLog: NutritionAccessLogEntry[] = [
    {
      id: 'nutri-log-1',
      actorId: 'user-nutri',
      actorName: 'Nandini Iyer',
      actorRole: 'Nutritionist',
      athleteId: 'ath-ananya',
      action: 'Opened Nutrition profile & confirmed allergies',
      timestamp: `${addDays(todayDate, -11)}T10:00`,
    },
  ];

  // Stage 2: Check-ups
  const nutritionCheckups: NutritionCheckup[] = [
    {
      id: 'nutri-chk-ananya-1',
      athleteId: 'ath-ananya',
      formVersionLabel: 'Check-up form v1',
      versionNumber: 1,
      type: 'Intake',
      status: 'Submitted',
      currentStep: 7,
      createdAt: `${addDays(todayDate, -10)}T09:40`,
      lastSavedAt: `${addDays(todayDate, -10)}T10:25`,
      submittedAt: `${addDays(todayDate, -10)}T10:25`,
      createdById: 'user-nutri',
      createdByName: 'Nandini Iyer',
      clinical: {
        tiredness: true,
        frequentIllness: false,
        stomachIssues: false,
        appetite: false,
        note: 'Reports late-afternoon tiredness on double-session court days.',
      },
      diet: {
        recallRows: [
          { id: 'rec-1', time: '06:00', whatEaten: 'Banana and water', howMuch: '1 medium' },
          { id: 'rec-2', time: '09:00', whatEaten: 'Poha with vegetables', howMuch: '1 medium bowl' },
          { id: 'rec-3', time: '13:30', whatEaten: 'Dal, rice, chapati, seasonal vegetable, curd', howMuch: '1 full plate' },
          { id: 'rec-4', time: '20:30', whatEaten: 'Paneer curry, roti, mixed salad', howMuch: '2 rotis + 1 bowl' },
        ],
        skippedMeals: 'Occasionally skips afternoon snack between college and 16:00 court session.',
        fluids: 'Drinks plain water regularly; carries a 750 ml bottle to sessions.',
      },
      trainingRecovery: {
        dayTypes: 'Hard double days Mon/Wed/Fri; Moderate Tue/Thu/Sat; Rest Sunday.',
        heatExposure: 'Indoor hall warm during afternoon block.',
        fuellingAroundTraining: 'Usually arrives at 16:00 session without a 15:00 snack.',
      },
      environment: {
        foodAccess: 'HPC canteen for breakfast/lunch; family meals at home for dinner.',
        whoCooks: 'HPC kitchen and mother at home.',
        homeOrHostelFood: 'Mixed (canteen daytime, home dinner).',
        cost: 'Covered by centre meal card.',
        travel: 'Upcoming domestic tournament travel next month.',
      },
      behaviour: {
        readinessToChange: 'Ready',
        concerns: 'Wants practical snack ideas to avoid feeling sluggish before evening badminton.',
      },
      output: {
        findings: 'Consistent vegetarian meal base, but long gap between 13:30 lunch and 16:00 evening session.',
        problemStatement: {
          what: 'Inconsistent pre-evening-session carbohydrate and fluid intake on double training days',
          becauseOf: 'Long transit gap between college lectures and afternoon hall session without a packed option',
          shownBy: 'Skipped afternoon snack in 24-hour recall and reported fatigue before evening court block',
        },
        goals: [
          {
            id: 'goal-ananya-1',
            description: 'Add a consistent pre-session snack 45–60 min before 16:00 court work',
            measure: '4 out of 5 training days per week',
            targetDate: addDays(todayDate, 14),
          },
          {
            id: 'goal-ananya-2',
            description: 'Carry filled bottle to morning and evening sessions',
            measure: '2 bottles finished across training hours',
            targetDate: addDays(todayDate, 21),
          },
        ],
        reviewDate: addDays(todayDate, 14),
      },
    },
  ];

  // Stage 2: Reference Values (editable; adult ranges only; hidden for <18)
  const nutritionReferenceValues: NutritionReferenceValues = {
    version: 'v1',
    sourceLine: NUTRITION_REFERENCE_SOURCE_LINE,
    updatedAt: `${addDays(todayDate, -14)}T09:00`,
    updatedByName: 'Nandini Iyer',
    rows: [
      {
        id: 'ref-cho-mod',
        nutrient: 'Carbohydrate (moderate)',
        rangeText: '5 to 7 g/kg/day',
        notes: 'Moderate exercise program (~1 hr/day).',
      },
      {
        id: 'ref-cho-high',
        nutrient: 'Carbohydrate (high)',
        rangeText: '6 to 10 g/kg/day',
        notes: 'Endurance / moderate-to-high intensity (1–3 hrs/day).',
      },
      {
        id: 'ref-cho-vhigh',
        nutrient: 'Carbohydrate (very high)',
        rangeText: '8 to 12 g/kg/day',
        notes: 'Extreme commitment (4–5+ hrs/day).',
      },
      {
        id: 'ref-protein',
        nutrient: 'Protein',
        rangeText: '1.2 to 2.0 g/kg/day',
        notes: 'Spaced across meals and post-training.',
      },
      {
        id: 'ref-fat',
        nutrient: 'Fat',
        rangeText: '20 to 35% of energy',
        notes: 'Supports essential fatty acids and fat-soluble vitamins.',
      },
      {
        id: 'ref-fluid',
        nutrient: 'Fluid after exercise',
        rangeText: 'about 125 to 150% of the remaining deficit',
        notes: 'Gradual rehydration following session sweat loss.',
      },
    ],
  };

  // Stage 2: Targets with reasons
  const nutritionTargets: NutritionTarget[] = [
    {
      id: 'nutri-tgt-ananya-1',
      athleteId: 'ath-ananya',
      name: 'Protein',
      valueOrRange: '1.4 to 1.7',
      unit: 'g/kg/day',
      source: '2016 joint position paper & intake check-up',
      reason: 'Support recovery across double-session badminton days using vegetarian protein sources.',
      setById: 'user-nutri',
      setByName: 'Nandini Iyer',
      date: addDays(todayDate, -10),
      reviewDate: addDays(todayDate, 14),
      createdAt: `${addDays(todayDate, -10)}T10:30`,
      updatedAt: `${addDays(todayDate, -10)}T10:30`,
    },
    {
      id: 'nutri-tgt-ananya-2',
      athleteId: 'ath-ananya',
      name: 'Before training',
      valueOrRange: '1 fruit + 2 wholegrain crackers or toast',
      unit: 'serving',
      source: '24-hour recall gap before 16:00 session',
      reason: 'Bridge the 13:30 lunch to 16:00 court gap without causing stomach heaviness.',
      setById: 'user-nutri',
      setByName: 'Nandini Iyer',
      date: addDays(todayDate, -10),
      reviewDate: addDays(todayDate, 14),
      createdAt: `${addDays(todayDate, -10)}T10:35`,
      updatedAt: `${addDays(todayDate, -10)}T10:35`,
    },
  ];

  // Stage 2: 3 Seeded Demo Templates (no nutrient numbers, no calories)
  const nutritionTemplates: NutritionTemplate[] = [
    {
      id: 'tpl-hard-veg',
      seriesId: 'series-hard-veg',
      name: 'Hard day veg',
      dayType: 'Hard',
      preference: 'Veg',
      status: 'Approved',
      version: 1,
      authorId: 'user-nutri',
      authorName: 'Nandini Iyer',
      createdAt: `${addDays(todayDate, -20)}T10:00`,
      updatedAt: `${addDays(todayDate, -19)}T14:00`,
      approvedById: 'user-anil',
      approvedByName: 'Anil Verma',
      approvedAt: `${addDays(todayDate, -19)}T14:00`,
      slots: [
        {
          id: 'slot-hv-1',
          slotName: 'Pre-morning session',
          timeOffset: '45 min before training',
          items: [
            {
              id: 'item-hv-1',
              foodGroup: 'Fresh fruit (banana or apple)',
              householdPortion: '1 medium piece',
              allergenTags: [],
              preferenceTag: 'Vegan',
            },
          ],
        },
        {
          id: 'slot-hv-2',
          slotName: 'Breakfast',
          timeOffset: '30 min after morning session',
          items: [
            {
              id: 'item-hv-2',
              foodGroup: 'Rolled oats cooked with milk or curd',
              householdPortion: '1 large bowl',
              allergenTags: ['Milk'],
              preferenceTag: 'Veg',
            },
            {
              id: 'item-hv-3',
              foodGroup: 'Sprouted moong & vegetable chilla',
              householdPortion: '2 medium chillas',
              allergenTags: [],
              preferenceTag: 'Vegan',
            },
          ],
        },
        {
          id: 'slot-hv-3',
          slotName: 'Lunch',
          timeOffset: 'Midday main meal',
          items: [
            {
              id: 'item-hv-4',
              foodGroup: 'Wholewheat roti & steamed rice',
              householdPortion: '2 rotis + 1 katori rice',
              allergenTags: ['Gluten'],
              preferenceTag: 'Vegan',
            },
            {
              id: 'item-hv-5',
              foodGroup: 'Dal / rajma + paneer bhurji + cooked vegetables',
              householdPortion: '1 bowl each',
              allergenTags: ['Milk'],
              preferenceTag: 'Veg',
            },
          ],
        },
        {
          id: 'slot-hv-4',
          slotName: 'Pre-evening snack',
          timeOffset: '60 min before afternoon session',
          items: [
            {
              id: 'item-hv-6',
              foodGroup: 'Wholegrain toast with fruit jam or banana',
              householdPortion: '2 slices',
              allergenTags: ['Gluten'],
              preferenceTag: 'Vegan',
            },
          ],
        },
        {
          id: 'slot-hv-5',
          slotName: 'Dinner',
          timeOffset: 'Evening recovery meal',
          items: [
            {
              id: 'item-hv-7',
              foodGroup: 'Vegetable khichdi with curd and roasted seeds',
              householdPortion: '1 large bowl + 1 small bowl curd',
              allergenTags: ['Milk', 'Sesame'],
              preferenceTag: 'Veg',
            },
          ],
        },
      ],
      preferenceVariants: [
        {
          preference: 'Veg',
          summary: 'Uses milk, curd, and paneer alongside lentils and grains.',
          slots: [],
        },
        {
          preference: 'Vegan',
          summary: 'Swaps dairy milk/curd/paneer for soy milk, tofu, and extra legumes.',
          slots: [],
        },
      ],
      notes: 'Demo data · Designed for double-training or high-volume days with pre/post-session slots.',
    },
    {
      id: 'tpl-rest-veg',
      seriesId: 'series-rest-veg',
      name: 'Rest day veg',
      dayType: 'Rest or light',
      preference: 'Veg',
      status: 'Approved',
      version: 1,
      authorId: 'user-nutri',
      authorName: 'Nandini Iyer',
      createdAt: `${addDays(todayDate, -20)}T10:30`,
      updatedAt: `${addDays(todayDate, -19)}T14:05`,
      approvedById: 'user-anil',
      approvedByName: 'Anil Verma',
      approvedAt: `${addDays(todayDate, -19)}T14:05`,
      slots: [
        {
          id: 'slot-rv-1',
          slotName: 'Breakfast',
          timeOffset: '08:30–09:00',
          items: [
            {
              id: 'item-rv-1',
              foodGroup: 'Vegetable poha or upma with curd',
              householdPortion: '1 medium bowl + 1 small bowl curd',
              allergenTags: ['Milk'],
              preferenceTag: 'Veg',
            },
          ],
        },
        {
          id: 'slot-rv-2',
          slotName: 'Lunch',
          timeOffset: '13:00–13:30',
          items: [
            {
              id: 'item-rv-2',
              foodGroup: 'Wholewheat roti, dal, sautéed greens, cucumber salad',
              householdPortion: '2 rotis + 1 bowl dal + generous salad',
              allergenTags: ['Gluten'],
              preferenceTag: 'Vegan',
            },
          ],
        },
        {
          id: 'slot-rv-3',
          slotName: 'Evening snack',
          timeOffset: '17:00',
          items: [
            {
              id: 'item-rv-3',
              foodGroup: 'Roasted makhana & seasonal fruit',
              householdPortion: '1 handful + 1 fruit',
              allergenTags: [],
              preferenceTag: 'Vegan',
            },
          ],
        },
        {
          id: 'slot-rv-4',
          slotName: 'Dinner',
          timeOffset: '20:00',
          items: [
            {
              id: 'item-rv-4',
              foodGroup: 'Tofu or paneer stir-fry with millet roti',
              householdPortion: '1 medium bowl + 2 rotis',
              allergenTags: ['Milk', 'Soy'],
              preferenceTag: 'Veg',
            },
          ],
        },
      ],
      preferenceVariants: [
        {
          preference: 'Veg',
          summary: 'Balanced vegetable, pulse, and dairy portions suited for light or rest days.',
          slots: [],
        },
      ],
      notes: 'Demo data · Emphasises colourful vegetables, steady hydration, and regular meal rhythm.',
    },
    {
      id: 'tpl-comp-nonveg',
      seriesId: 'series-comp-nonveg',
      name: 'Competition day non-veg',
      dayType: 'Competition',
      preference: 'Non-veg',
      status: 'Approved',
      version: 1,
      authorId: 'user-nutri',
      authorName: 'Nandini Iyer',
      createdAt: `${addDays(todayDate, -18)}T11:00`,
      updatedAt: `${addDays(todayDate, -18)}T16:15`,
      approvedById: 'user-nutri',
      approvedByName: 'Nandini Iyer',
      approvedAt: `${addDays(todayDate, -18)}T16:15`,
      slots: [
        {
          id: 'slot-cnv-1',
          slotName: 'Pre-event main meal',
          timeOffset: '3 hours before match or race',
          items: [
            {
              id: 'item-cnv-1',
              foodGroup: 'Steamed white rice with grilled chicken breast (low spice)',
              householdPortion: '1.5 bowls rice + 1 palm-sized portion chicken',
              allergenTags: [],
              preferenceTag: 'Non-veg',
            },
            {
              id: 'item-cnv-2',
              foodGroup: 'Boiled egg whites',
              householdPortion: '2 egg whites',
              allergenTags: ['Egg'],
              preferenceTag: 'Egg',
            },
          ],
        },
        {
          id: 'slot-cnv-2',
          slotName: 'Top-up before warm-up',
          timeOffset: '45–60 min before competition',
          items: [
            {
              id: 'item-cnv-3',
              foodGroup: 'Ripe banana or diluted fruit juice + sips of water',
              householdPortion: '1 medium banana',
              allergenTags: [],
              preferenceTag: 'Vegan',
            },
          ],
        },
        {
          id: 'slot-cnv-3',
          slotName: 'Post-event recovery',
          timeOffset: 'Within 45 min after finishing',
          items: [
            {
              id: 'item-cnv-4',
              foodGroup: 'Egg & chicken sandwich or rice bowl + electrolyte fluid',
              householdPortion: '1 full sandwich or 1 bowl + 500 ml fluid',
              allergenTags: ['Gluten', 'Egg'],
              preferenceTag: 'Non-veg',
            },
          ],
        },
      ],
      preferenceVariants: [
        {
          preference: 'Non-veg',
          summary: 'Familiar, lower-fibre competition choices tested during training first.',
          slots: [],
        },
      ],
      notes: 'Demo data · Avoid trying unfamiliar dishes on competition day.',
    },
  ];

  // Stage 2: Seeded Published Plan for Ananya Bose (matches Veg + no Peanut allergens)
  const ananyaHardDaySlots = nutritionTemplates[0].slots.map((slot) => ({
    ...slot,
    id: `plan-ananya-${slot.id}`,
    swapNotes:
      slot.slotName === 'Pre-evening snack'
        ? 'Swap: boiled potato with pinch of salt or 1 ripe banana if carrying in kit bag.'
        : undefined,
    items: slot.items.map((item) => ({ ...item, id: `plan-ananya-${item.id}` })),
  }));
  const ananyaRestDaySlots = nutritionTemplates[1].slots.map((slot) => ({
    ...slot,
    id: `plan-ananya-${slot.id}`,
    items: slot.items.map((item) => ({ ...item, id: `plan-ananya-${item.id}` })),
  }));

  const nutritionPlans: NutritionPlan[] = [
    {
      id: 'nutri-plan-ananya-1',
      athleteId: 'ath-ananya',
      sourceType: 'Template',
      sourceTemplateId: 'tpl-hard-veg',
      goal: 'Maintain consistent fuelling across double badminton court days without afternoon fatigue',
      startDate: addDays(todayDate, -9),
      reviewDate: addDays(todayDate, 14),
      suggestedDayType: 'Hard',
      confirmedDayType: 'Hard',
      targetIds: ['nutri-tgt-ananya-1', 'nutri-tgt-ananya-2'],
      dayVersions: [
        { id: 'dv-ananya-hard', dayType: 'Hard', slots: ananyaHardDaySlots },
        { id: 'dv-ananya-rest', dayType: 'Rest or light', slots: ananyaRestDaySlots },
      ],
      hydrationNotes: 'Carry 750 ml water bottle to morning and afternoon sessions; sip between rallies.',
      beforeTrainingNotes: 'Have pre-evening snack 45–60 min before 16:00 hall session.',
      duringTrainingNotes: 'Plain water or light citrus water during breaks on warm court days.',
      afterTrainingNotes: 'Include a milk/curd or legume protein source within 45 min after morning session.',
      competitionNotes: 'Stick to familiar canteen/home rice and dal combinations before matches.',
      instructions: 'Peanut-free preparation only (verified no roasted peanuts or peanut oil).',
      version: 1,
      status: 'Published',
      whatChanged: 'Initial published plan from Hard day veg template with afternoon snack focus.',
      createdById: 'user-nutri',
      createdByName: 'Nandini Iyer',
      createdAt: `${addDays(todayDate, -9)}T11:00`,
      updatedAt: `${addDays(todayDate, -9)}T11:30`,
      publishedById: 'user-nutri',
      publishedByName: 'Nandini Iyer',
      publishedAt: `${addDays(todayDate, -9)}T11:30`,
      versions: [
        {
          version: 1,
          publishedAt: `${addDays(todayDate, -9)}T11:30`,
          publishedById: 'user-nutri',
          publishedByName: 'Nandini Iyer',
          whatChanged: 'Initial published plan from Hard day veg template with afternoon snack focus.',
          goal: 'Maintain consistent fuelling across double badminton court days without afternoon fatigue',
          startDate: addDays(todayDate, -9),
          reviewDate: addDays(todayDate, 14),
          confirmedDayType: 'Hard',
          targetSnapshots: [
            {
              id: 'nutri-tgt-ananya-1',
              name: 'Protein',
              valueOrRange: '1.4 to 1.7',
              unit: 'g/kg/day',
              reason: 'Support recovery across double-session badminton days using vegetarian protein sources.',
            },
            {
              id: 'nutri-tgt-ananya-2',
              name: 'Before training',
              valueOrRange: '1 fruit + 2 wholegrain crackers or toast',
              unit: 'serving',
              reason: 'Bridge the 13:30 lunch to 16:00 court gap without causing stomach heaviness.',
            },
          ],
          dayVersions: [
            { id: 'dv-ananya-hard', dayType: 'Hard', slots: ananyaHardDaySlots },
            { id: 'dv-ananya-rest', dayType: 'Rest or light', slots: ananyaRestDaySlots },
          ],
          hydrationNotes: 'Carry 750 ml water bottle to morning and afternoon sessions; sip between rallies.',
          beforeTrainingNotes: 'Have pre-evening snack 45–60 min before 16:00 hall session.',
          duringTrainingNotes: 'Plain water or light citrus water during breaks on warm court days.',
          afterTrainingNotes: 'Include a milk/curd or legume protein source within 45 min after morning session.',
          competitionNotes: 'Stick to familiar canteen/home rice and dal combinations before matches.',
          instructions: 'Peanut-free preparation only (verified no roasted peanuts or peanut oil).',
        },
      ],
    },
  ];

  // Stage 3: Settings, meal check logs, action cards, follow-ups (Demo data)
  const nutritionAdminSettings: NutritionAdminSettings = {
    coachView: 'Plan and follow-up',
    lateMealEntryHours: 48,
    defaultCoverageLimitPct: 50,
  };

  const nutritionMealLogs: NutritionMealLogEntry[] = [
    // Today - 3 days (Hard)
    {
      id: 'nutri-ml-1',
      athleteId: 'ath-ananya',
      planId: 'nutri-plan-ananya-1',
      planVersion: 1,
      dayType: 'Hard',
      slotId: 'plan-ananya-slot-hv-1',
      slotName: 'Pre-morning session',
      scheduledDate: addDays(todayDate, -3),
      status: 'Had it',
      loggedAt: `${addDays(todayDate, -3)}T06:25`,
    },
    {
      id: 'nutri-ml-2',
      athleteId: 'ath-ananya',
      planId: 'nutri-plan-ananya-1',
      planVersion: 1,
      dayType: 'Hard',
      slotId: 'plan-ananya-slot-hv-2',
      slotName: 'Breakfast',
      scheduledDate: addDays(todayDate, -3),
      status: 'Had it',
      loggedAt: `${addDays(todayDate, -3)}T09:15`,
    },
    {
      id: 'nutri-ml-3',
      athleteId: 'ath-ananya',
      planId: 'nutri-plan-ananya-1',
      planVersion: 1,
      dayType: 'Hard',
      slotId: 'plan-ananya-slot-hv-3',
      slotName: 'Lunch',
      scheduledDate: addDays(todayDate, -3),
      status: 'Had it',
      loggedAt: `${addDays(todayDate, -3)}T13:45`,
    },
    {
      id: 'nutri-ml-4',
      athleteId: 'ath-ananya',
      planId: 'nutri-plan-ananya-1',
      planVersion: 1,
      dayType: 'Hard',
      slotId: 'plan-ananya-slot-hv-4',
      slotName: 'Pre-evening snack',
      scheduledDate: addDays(todayDate, -3),
      status: 'Partly',
      loggedAt: `${addDays(todayDate, -3)}T15:30`,
    },
    {
      id: 'nutri-ml-5',
      athleteId: 'ath-ananya',
      planId: 'nutri-plan-ananya-1',
      planVersion: 1,
      dayType: 'Hard',
      slotId: 'plan-ananya-slot-hv-5',
      slotName: 'Dinner',
      scheduledDate: addDays(todayDate, -3),
      status: 'Had it',
      loggedAt: `${addDays(todayDate, -3)}T20:45`,
    },
    // Today - 2 days (within 48h late entry window; partial coverage)
    {
      id: 'nutri-ml-6',
      athleteId: 'ath-ananya',
      planId: 'nutri-plan-ananya-1',
      planVersion: 1,
      dayType: 'Rest or light',
      slotId: 'plan-ananya-slot-rv-1',
      slotName: 'Breakfast',
      scheduledDate: addDays(todayDate, -2),
      status: 'Had it',
      loggedAt: `${addDays(todayDate, -2)}T09:05`,
    },
    {
      id: 'nutri-ml-7',
      athleteId: 'ath-ananya',
      planId: 'nutri-plan-ananya-1',
      planVersion: 1,
      dayType: 'Rest or light',
      slotId: 'plan-ananya-slot-rv-2',
      slotName: 'Lunch',
      scheduledDate: addDays(todayDate, -2),
      status: 'Partly',
      loggedAt: `${addDays(todayDate, -2)}T13:30`,
    },
    // Today - 1 day (yesterday, within 48h window; evening snack missed)
    {
      id: 'nutri-ml-8',
      athleteId: 'ath-ananya',
      planId: 'nutri-plan-ananya-1',
      planVersion: 1,
      dayType: 'Hard',
      slotId: 'plan-ananya-slot-hv-1',
      slotName: 'Pre-morning session',
      scheduledDate: addDays(todayDate, -1),
      status: 'Had it',
      loggedAt: `${addDays(todayDate, -1)}T06:20`,
    },
    {
      id: 'nutri-ml-9',
      athleteId: 'ath-ananya',
      planId: 'nutri-plan-ananya-1',
      planVersion: 1,
      dayType: 'Hard',
      slotId: 'plan-ananya-slot-hv-2',
      slotName: 'Breakfast',
      scheduledDate: addDays(todayDate, -1),
      status: 'Had it',
      loggedAt: `${addDays(todayDate, -1)}T09:10`,
    },
    {
      id: 'nutri-ml-10',
      athleteId: 'ath-ananya',
      planId: 'nutri-plan-ananya-1',
      planVersion: 1,
      dayType: 'Hard',
      slotId: 'plan-ananya-slot-hv-4',
      slotName: 'Pre-evening snack',
      scheduledDate: addDays(todayDate, -1),
      status: 'Missed',
      loggedAt: `${addDays(todayDate, -1)}T18:10`,
    },
  ];

  const nutritionActionCards: NutritionActionCard[] = [
    {
      id: 'nutri-card-ananya-1',
      title: 'Allow a snack before training',
      targetType: 'Athlete',
      athleteId: 'ath-ananya',
      validFrom: addDays(todayDate, -5),
      validTo: addDays(todayDate, 14),
      createdById: 'user-nutri',
      createdByName: 'Nandini Iyer',
      createdAt: `${addDays(todayDate, -5)}T11:00`,
    },
    {
      id: 'nutri-card-badminton-1',
      title: 'Give a drink break',
      targetType: 'Roster',
      rosterId: 'roster-badminton',
      validFrom: addDays(todayDate, -3),
      validTo: addDays(todayDate, 20),
      createdById: 'user-nutri',
      createdByName: 'Nandini Iyer',
      createdAt: `${addDays(todayDate, -3)}T10:15`,
    },
  ];

  const nutritionFollowUps: Record<string, NutritionFollowUpState> = {
    'ath-ananya': {
      athleteId: 'ath-ananya',
      needsReminder: true,
      updatedByName: 'Nandini Iyer',
      updatedAt: `${addDays(todayDate, -1)}T18:30`,
    },
  };

  return {
    nutritionAssignments,
    nutritionRequests,
    nutritionRosterJoinPrompts,
    nutritionConsents,
    nutritionStarterForms,
    nutritionAccessLog,
    nutritionCheckups,
    nutritionWeightLimits: {}, // "Not set" until Nutritionist types a limit
    nutritionDismissedPrompts: {},
    nutritionTargets,
    nutritionReferenceValues,
    nutritionTemplates,
    nutritionPlans,
    nutritionAdminSettings,
    nutritionMealLogs,
    nutritionActionCards,
    nutritionFollowUps,
    nutritionCoachHides: {},
    nutritionCoachReviewRequests: [],
    nutritionInstructionAcks: [],
  };
}
