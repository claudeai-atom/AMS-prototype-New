import { addDays, createSeededRng, formatDurationMins } from '../lib/utils';
import { createLibrarySeedData, type LibrarySeedData } from './librarySeed';
import { createNutritionSeedData, type NutritionSeedSlice } from './nutritionSeed';
import type {
  AppNotification,
  Athlete,
  AthleteSportDetail,
  CentreSettings,
  CoachAcknowledgement,
  HooperEntry,
  MedicalCase,
  PerformanceResult,
  Programme,
  ReturnPlanStage,
  Roster,
  SessionTestConfig,
  SessionType,
  TrainingSession,
  UserPerson,
  Venue,
} from '../types/ams';

export const DEFAULT_DEMO_CLOCK = '2026-11-24T08:45'; // Tuesday 08:45
export const TODAY_DATE = '2026-11-24';

export const RETURN_PLAN_TEMPLATE_STAGES: Omit<ReturnPlanStage, 'criteria'>[] = [
  {
    stageNumber: 1,
    name: 'Rest / Initial care',
    mappedAvailability: 'Unfit',
    permittedActivities: [],
    competitionAllowed: false,
  },
  {
    stageNumber: 2,
    name: 'Modified individual training',
    mappedAvailability: 'Restricted',
    permittedActivities: ['Pool', 'Upper body S&C'],
    competitionAllowed: false,
  },
  {
    stageNumber: 3,
    name: 'Sport-specific individual training',
    mappedAvailability: 'Restricted',
    permittedActivities: ['Linear running', 'Non-contact drills', 'Gym upper body'],
    competitionAllowed: false,
  },
  {
    stageNumber: 4,
    name: 'Controlled team training',
    mappedAvailability: 'Restricted',
    permittedActivities: ['Non-contact team drills', 'Full S&C'],
    competitionAllowed: false,
  },
  {
    stageNumber: 5,
    name: 'Full training',
    mappedAvailability: 'Fit',
    permittedActivities: [],
    competitionAllowed: false,
  },
  {
    stageNumber: 6,
    name: 'Cleared for competition',
    mappedAvailability: 'Fit',
    permittedActivities: [],
    competitionAllowed: true,
  },
];

export function buildTemplateStages(completedUpToStage: number): ReturnPlanStage[] {
  const criteriaByStage: Record<number, string[]> = {
    1: ['Pain-free daily walking', 'Swelling/effusion settled'],
    2: ['Full pain-free range of motion', 'Isometric strength ≥ 80% of contralateral'],
    3: ['Pain-free linear running up to 80% max speed', 'Eccentric strength within 10%'],
    4: ['Completes 2 full non-contact team sessions without next-day reaction', 'Agility & deceleration symmetry'],
    5: ['Full contact / match-intensity training tolerance', 'Clinician clearance check'],
    6: ['Match readiness sign-off by Medic', '28-day return monitoring initiated'],
  };

  return RETURN_PLAN_TEMPLATE_STAGES.map((st) => ({
    ...st,
    criteria: (criteriaByStage[st.stageNumber] || []).map((text, idx) => ({
      id: `crit-${st.stageNumber}-${idx}`,
      text,
      completed: st.stageNumber < completedUpToStage || (st.stageNumber === completedUpToStage && idx === 0),
      completedBy:
        st.stageNumber < completedUpToStage
          ? 'Dr. Meera Rao'
          : st.stageNumber === completedUpToStage && idx === 0
          ? 'Arjun Patel'
          : undefined,
      completedAt:
        st.stageNumber < completedUpToStage || (st.stageNumber === completedUpToStage && idx === 0)
          ? '2026-11-22T15:30'
          : undefined,
    })),
  }));
}

export interface SeedState extends LibrarySeedData, NutritionSeedSlice {
  users: UserPerson[];
  rosters: Roster[];
  venues: Venue[];
  athletes: Athlete[];
  hooperEntries: HooperEntry[];
  programmes: Programme[];
  sessions: TrainingSession[];
  cases: MedicalCase[];
  acknowledgements: CoachAcknowledgement[];
  notifications: AppNotification[];
  settings: CentreSettings;
  performanceResults: PerformanceResult[];
}

export function createSeedData(): SeedState {
  const rng = createSeededRng(20261124);

  const users: UserPerson[] = [
    {
      id: 'user-anil',
      name: 'Anil Verma',
      roles: ['Admin'],
      title: 'High Performance Director',
      isPersona: true,
    },
    {
      id: 'user-ritu',
      name: 'Ritu Sharma',
      roles: ['Coach'],
      title: 'Head Coach · Football',
      rosterIds: ['roster-football'],
      isPersona: true,
    },
    {
      id: 'user-meera',
      name: 'Dr. Meera Rao',
      roles: ['Medic', 'Coach'],
      title: 'Chief Sports Physician & Badminton Coach',
      rosterIds: ['roster-badminton'],
      onDuty: true,
      isPersona: true,
    },
    {
      id: 'user-arjun',
      name: 'Arjun Patel',
      roles: ['Physiotherapist'],
      title: 'Lead Sports Physiotherapist',
      isPersona: true,
    },
    {
      id: 'user-neha',
      name: 'Neha Kapoor',
      roles: ['Team Manager'],
      title: 'Team Operations Manager · Football & Badminton',
      rosterIds: ['roster-football', 'roster-badminton'],
      isPersona: true,
    },
    {
      id: 'user-deepak',
      name: 'Deepak Kulkarni',
      roles: ['Team Manager'],
      title: 'Team Operations Manager · Athletics',
      rosterIds: ['roster-athletics'],
      isPersona: false,
    },
    {
      id: 'user-riya',
      name: 'Riya Menon',
      roles: ['Athlete'],
      title: 'Badminton Squad',
      athleteId: 'ath-riya',
      isPersona: true,
    },
    {
      id: 'user-ananya',
      name: 'Ananya Bose',
      roles: ['Athlete'],
      title: 'Badminton Squad (Senior)',
      athleteId: 'ath-ananya',
      isPersona: true,
    },
    {
      id: 'user-aarav',
      name: 'Aarav Singh',
      roles: ['Athlete'],
      title: 'Football Squad A',
      athleteId: 'ath-aarav',
      isPersona: true,
    },
    {
      id: 'user-vikram',
      name: 'Vikram Desai',
      roles: ['Coach'],
      title: 'Head Coach · Athletics',
      rosterIds: ['roster-athletics'],
      isPersona: false,
    },
    {
      id: 'user-vikram-sc',
      name: 'Vikram Singh',
      roles: ['S&C Coach'],
      title: 'Lead Strength & Conditioning Coach',
      isPersona: true,
    },
    {
      id: 'user-kavya',
      name: 'Dr. Kavya Nair',
      roles: ['Psychologist'],
      title: 'Lead Sports Psychologist',
      isPersona: true,
    },
    {
      id: 'user-siddharth',
      name: 'Dr. Siddharth Nair',
      roles: ['Medic'],
      title: 'Sports Medicine Specialist',
      onDuty: true,
      isPersona: false,
    },
    {
      id: 'user-sameer',
      name: 'Dr. Sameer Khan',
      roles: ['Medic'],
      title: 'Backup Sports Physician',
      onDuty: true,
      isPersona: true,
    },
    {
      id: 'user-priya',
      name: 'Priya Menon',
      roles: ['Physiotherapist'],
      title: 'Rehab Physiotherapist',
      isPersona: true,
    },
    {
      id: 'user-analyst',
      name: 'Siddharth Kulkarni',
      roles: ['Performance Analyst'],
      title: 'Lead Performance Analyst',
      isPersona: true,
    },
    {
      id: 'user-bio',
      name: 'Dr. Rohan Deshmukh',
      roles: ['Biomechanist'],
      title: 'Senior Sports Biomechanist',
      isPersona: true,
    },
    {
      id: 'user-nutri',
      name: 'Nandini Iyer',
      roles: ['Nutritionist'],
      title: 'Performance Nutritionist',
      isPersona: true,
    },
  ];

  const venues: Venue[] = [
    {
      id: 'venue-stadium',
      name: 'Main Stadium',
      centre: 'North Campus',
      notes: 'Floodlit turf pitch · FIFA Pro surface',
    },
    {
      id: 'venue-hall',
      name: 'Indoor Hall',
      centre: 'Central Complex',
      notes: '6 BWF-grade badminton courts & video rig',
    },
    {
      id: 'venue-gym',
      name: 'Gym',
      centre: 'Central Complex',
      notes: '8 Olympic platforms, force plates & velocity trackers',
    },
    {
      id: 'venue-track',
      name: 'Track',
      centre: 'East Field',
      notes: '400m Mondo track with timing gates',
    },
  ];

  // Athletes across rosters (including 10+ Female Badminton in Senior 21-35, 2-sport athlete, and small Weightlifting roster)
  type RawAthlete = Omit<Athlete, 'dateOfBirth' | 'mainSport' | 'sportDetails'> & {
    dateOfBirth?: string;
    mainSport?: Athlete['mainSport'];
    sportDetails?: AthleteSportDetail[];
  };
  const rawAthletes: RawAthlete[] = [
    // Football Squad A (8, Male)
    {
      id: 'ath-aarav',
      name: 'Aarav Singh',
      age: 17,
      dateOfBirth: '2008-11-28',
      gender: 'Male',
      isMinor: true,
      sport: 'Football',
      rosterId: 'roster-football',
      primaryMedicId: 'user-meera',
      availability: 'Restricted',
      permittedActivities: ['Linear running', 'Non-contact drills', 'Gym upper body'],
      guardianContact: 'Rajesh Singh (+91 98201 11420)',
    },
    {
      id: 'ath-rohan',
      name: 'Rohan Nair',
      age: 16,
      gender: 'Male',
      isMinor: true,
      sport: 'Football',
      rosterId: 'roster-football',
      primaryMedicId: 'user-meera',
      availability: 'Unfit',
      permittedActivities: [],
      guardianContact: 'Sunita Nair (+91 98112 33219)',
    },
    {
      id: 'ath-dev',
      name: 'Devansh Kulkarni',
      age: 18,
      gender: 'Male',
      isMinor: false,
      sport: 'Football',
      rosterId: 'roster-football',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-ishaan',
      name: 'Ishaan Verma',
      age: 18,
      gender: 'Male',
      isMinor: false,
      sport: 'Football',
      rosterId: 'roster-football',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-kunal',
      name: 'Kunal Bansal',
      age: 18,
      gender: 'Male',
      isMinor: false,
      sport: 'Football',
      rosterId: 'roster-football',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-yash',
      name: 'Yashvardhan Chauhan',
      age: 18,
      gender: 'Male',
      isMinor: false,
      sport: 'Football',
      rosterId: 'roster-football',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-manav',
      name: 'Manav Malhotra',
      age: 18,
      gender: 'Male',
      isMinor: false,
      sport: 'Football',
      rosterId: 'roster-football',
      primaryMedicId: 'user-meera',
      availability: 'Unfit',
      permittedActivities: [],
    },
    {
      id: 'ath-sarthak',
      name: 'Sarthak Tiwari',
      age: 18,
      gender: 'Male',
      isMinor: false,
      sport: 'Football',
      rosterId: 'roster-football',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
    },

    // Badminton Squad (7, Female)
    {
      id: 'ath-riya',
      name: 'Riya Menon',
      age: 19,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-ananya',
      name: 'Ananya Bose',
      age: 22,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-tarun',
      name: 'Tara Chatterjee',
      age: 24,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-meera',
      availability: 'Restricted',
      permittedActivities: ['Footwork only', 'Lower body S&C'],
    },
    {
      id: 'ath-meenakshi',
      name: 'Meenakshi Iyer',
      age: 21,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
      returnPeriodStartDate: addDays(TODAY_DATE, -9), // Day 10 of 28
      returnPeriodDays: 28,
    },
    {
      id: 'ath-nikhil',
      name: 'Niharika Subramanian',
      age: 23,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-shreya',
      name: 'Shreya Hegde',
      age: 20,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-aditya',
      name: 'Aditi Sen',
      age: 25,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-meera',
      availability: 'Unfit',
      permittedActivities: [],
      otherAvailability: {
        reason: 'University exam & external travel scheduling conflict',
        occurredAt: `${TODAY_DATE}T07:00`,
        reportedAt: `${TODAY_DATE}T07:25`,
        reportedById: 'user-neha',
        reportedByName: 'Neha Kapoor',
        reportedByRole: 'Team Manager',
      },
    },

    // Sprint Group (7, Male)
    {
      id: 'ath-kabir',
      name: 'Kabir Deshmukh',
      age: 21,
      gender: 'Male',
      isMinor: false,
      sport: 'Athletics',
      rosterId: 'roster-athletics',
      primaryMedicId: 'user-meera',
      availability: 'Restricted',
      permittedActivities: ['Pool', 'Upper body'],
    },
    {
      id: 'ath-sanya',
      name: 'Samarth Gupta',
      age: 20,
      gender: 'Male',
      isMinor: false,
      sport: 'Athletics',
      rosterId: 'roster-athletics',
      primaryMedicId: 'user-siddharth',
      availability: 'Unfit',
      permittedActivities: [],
    },
    {
      id: 'ath-pranav',
      name: 'Pranav Joshi',
      age: 19,
      gender: 'Male',
      isMinor: false,
      sport: 'Athletics',
      rosterId: 'roster-athletics',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-vikramaditya',
      name: 'Vikramaditya Rao',
      age: 23,
      gender: 'Male',
      isMinor: false,
      sport: 'Athletics',
      rosterId: 'roster-athletics',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-diya',
      name: 'Devraj Nambiar',
      age: 22,
      gender: 'Male',
      isMinor: false,
      sport: 'Athletics',
      rosterId: 'roster-athletics',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-arjunm',
      name: 'Arjun Mukherjee',
      age: 24,
      gender: 'Male',
      isMinor: false,
      sport: 'Athletics',
      rosterId: 'roster-athletics',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-kavya',
      name: 'Karthik Reddy',
      age: 20,
      gender: 'Male',
      isMinor: false,
      sport: 'Athletics',
      rosterId: 'roster-athletics',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-kiran-deact',
      name: 'Kiran Kulkarni',
      age: 18,
      gender: 'Male',
      isMinor: false,
      sport: 'Football',
      rosterId: 'roster-football',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
      status: 'Deactivated',
    },

    // Additional Badminton Squad Female athletes (so 10 Female athletes are in Senior 21-35 age group on one roster)
    {
      id: 'ath-kavita',
      name: 'Kavita Krishnan',
      age: 21,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-pooja',
      name: 'PoojaDesai',
      age: 22,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-sneha',
      name: 'Sneha Nambiar',
      age: 23,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-tanvi',
      name: 'Tanvi Joshi',
      age: 24,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
    },
    {
      id: 'ath-naina',
      name: 'Naina Chawla',
      age: 22,
      gender: 'Female',
      isMinor: false,
      sport: 'Badminton',
      rosterId: 'roster-badminton',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
    },

    // Small Roster: Weightlifting Squad (3 Male athletes with weight classes)
    {
      id: 'ath-wl-1',
      name: 'Harish Rawat',
      age: 22,
      gender: 'Male',
      isMinor: false,
      sport: 'Weightlifting',
      rosterId: 'roster-weightlifting',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
      sportDetails: [{ sport: 'Weightlifting', weightClass: '67 kg', level: 'National' }],
    },
    {
      id: 'ath-wl-2',
      name: 'Suresh Yadav',
      age: 24,
      gender: 'Male',
      isMinor: false,
      sport: 'Weightlifting',
      rosterId: 'roster-weightlifting',
      primaryMedicId: 'user-siddharth',
      availability: 'Fit',
      permittedActivities: [],
      sportDetails: [{ sport: 'Weightlifting', weightClass: '73 kg', level: 'National' }],
    },
    {
      id: 'ath-wl-3',
      name: 'Manpreet Gill',
      age: 20,
      gender: 'Male',
      isMinor: false,
      sport: 'Weightlifting',
      rosterId: 'roster-weightlifting',
      primaryMedicId: 'user-meera',
      availability: 'Fit',
      permittedActivities: [],
      sportDetails: [{ sport: 'Weightlifting', weightClass: '81 kg', level: 'Senior' }],
    },
  ];

  const FOOTBALL_POSITIONS = ['Forward', 'Midfielder', 'Defender', 'Goalkeeper'];
  const ATHLETICS_EVENTS = ['100m', '200m', '400m'];
  const athletes: Athlete[] = rawAthletes.map((raw, idx) => {
    const cleanName = raw.id === 'ath-pooja' ? 'Pooja Desai' : raw.name;
    const birthYear = 2026 - raw.age;
    const month = ((idx * 3 + 2) % 10) + 1;
    const day = ((idx * 7 + 5) % 26) + 1;
    const dob =
      raw.dateOfBirth ??
      `${birthYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const mainSport = raw.mainSport ?? raw.sport;

    let sportDetails: AthleteSportDetail[];
    if (raw.sportDetails) {
      sportDetails = raw.sportDetails;
    } else if (raw.id === 'ath-shreya') {
      // Two-sport athlete
      sportDetails = [
        { sport: 'Badminton', level: 'Senior National' },
        { sport: 'Athletics', level: 'State 400m' },
      ];
    } else if (raw.sport === 'Football') {
      sportDetails = [
        {
          sport: 'Football',
          position: FOOTBALL_POSITIONS[idx % FOOTBALL_POSITIONS.length],
          level: raw.isMinor ? 'Academy U18' : 'Senior Academy',
        },
      ];
    } else if (raw.sport === 'Badminton') {
      sportDetails = [
        {
          sport: 'Badminton',
          position: idx % 2 === 0 ? 'Singles' : 'Doubles',
          level: 'National Camp',
        },
      ];
    } else {
      sportDetails = [
        {
          sport: raw.sport,
          position: ATHLETICS_EVENTS[idx % ATHLETICS_EVENTS.length],
          level: 'Senior Squad',
        },
      ];
    }

    return {
      ...raw,
      name: cleanName,
      dateOfBirth: dob,
      mainSport,
      sportDetails,
    };
  });

  const rosters: Roster[] = [
    {
      id: 'roster-football',
      name: 'Football Squad A',
      sport: 'Football',
      gender: 'Male',
      coachIds: ['user-ritu'],
      teamManagerIds: ['user-neha'],
      athleteIds: athletes
        .filter((a) => a.rosterId === 'roster-football' && a.status !== 'Deactivated')
        .map((a) => a.id),
    },
    {
      id: 'roster-badminton',
      name: 'Badminton Squad',
      sport: 'Badminton',
      gender: 'Female',
      coachIds: ['user-meera'],
      teamManagerIds: ['user-neha'],
      athleteIds: athletes
        .filter((a) => a.rosterId === 'roster-badminton' && a.status !== 'Deactivated')
        .map((a) => a.id),
      athleteRosterRankingEnabled: true,
    },
    {
      id: 'roster-athletics',
      name: 'Sprint Group',
      sport: 'Athletics',
      gender: 'Male',
      coachIds: ['user-vikram'],
      teamManagerIds: ['user-deepak'],
      athleteIds: athletes
        .filter((a) => a.rosterId === 'roster-athletics' && a.status !== 'Deactivated')
        .map((a) => a.id),
    },
    {
      id: 'roster-weightlifting',
      name: 'Weightlifting Squad',
      sport: 'Weightlifting',
      gender: 'Male',
      coachIds: ['user-vikram-sc'],
      teamManagerIds: ['user-deepak'],
      athleteIds: athletes
        .filter((a) => a.rosterId === 'roster-weightlifting' && a.status !== 'Deactivated')
        .map((a) => a.id),
    },
  ];

  // Seed 28 days of Hooper entries deterministically
  const hooperEntries: HooperEntry[] = [];
  for (const ath of athletes) {
    for (let offset = -28; offset <= 0; offset++) {
      const dateStr = addDays(TODAY_DATE, offset);

      // Special cases for today (offset === 0) and missing patterns:
      // 1. Riya Menon & Aarav Singh: logged daily up to yesterday; NOT logged yet today so demo user can test Morning Check!
      if ((ath.id === 'ath-riya' || ath.id === 'ath-aarav') && offset === 0) {
        continue;
      }
      // 2. Pranav Joshi (D3 Building baseline): only logged last 6 days before today + today
      if (ath.id === 'ath-pranav' && offset < -6) {
        continue;
      }
      // 3. Ishaan Verma (D2 No entry 3+ days): skipped offset -2, -1, 0
      if (ath.id === 'ath-ishaan' && offset >= -2) {
        continue;
      }

      // Deterministic baseline around 2-3 per item (sum 8-12)
      let sleep = 2 + Math.floor(rng() * 2);
      let stress = 2 + Math.floor(rng() * 2);
      let fatigue = 2 + Math.floor(rng() * 2);
      let soreness = 2 + Math.floor(rng() * 2);

      // Occasional mild noise
      if (rng() > 0.78) fatigue = Math.min(5, fatigue + 1);
      if (rng() > 0.8) sleep = Math.min(5, sleep + 1);

      // Shape Deviating / Marked deviation athletes deterministically:
      // Kabir Deshmukh: W2 + W1 today (Deviating)
      if (ath.id === 'ath-kabir' && offset === 0) {
        sleep = 4;
        stress = 3;
        fatigue = 5;
        soreness = 6; // >= 6 triggers W2, sum 18 triggers W1
      }
      // Devansh Kulkarni: W3 (above baseline 3 consecutive days: -2, -1, 0) -> Marked deviation
      if (ath.id === 'ath-dev' && offset >= -2) {
        sleep = 5;
        stress = 4;
        fatigue = 5;
        soreness = 5; // sum 19 vs ~10 baseline
      }
      // Ananya Bose: W1 + W2 today (and L2 load spike below) -> Marked deviation
      if (ath.id === 'ath-ananya' && offset === 0) {
        sleep = 6;
        stress = 4;
        fatigue = 6;
        soreness = 5; // sum 21
      }
      // Samarth Gupta: elevated morning scores today
      if (ath.id === 'ath-sanya' && offset === 0) {
        sleep = 6;
        stress = 5;
        fatigue = 7;
        soreness = 5;
      }

      const sleepHours = Number((6.5 + rng() * 2.2).toFixed(1));

      hooperEntries.push({
        id: `hooper-${ath.id}-${dateStr}`,
        athleteId: ath.id,
        date: dateStr,
        timestamp: `${dateStr}T0${6 + Math.floor(rng() * 2)}:${String(10 + Math.floor(rng() * 45)).padStart(2, '0')}`,
        sleep,
        stress,
        fatigue,
        soreness,
        sleepHours,
        painOrIllnessFlag:
          (ath.id === 'ath-sanya' || ath.id === 'ath-kabir' || ath.id === 'ath-ananya') &&
          offset === 0,
        audit: [],
      });
    }
  }

  // Programmes with sport, ownerRole, collaborators, and phases
  const programmes: Programme[] = [
    {
      id: 'prog-fb-pre',
      name: 'Football Pre-Season Conditioning Block',
      sport: 'Football',
      status: 'Ongoing',
      ownerId: 'user-ritu',
      ownerRole: 'Coach',
      collaboratorIds: ['user-vikram-sc'],
      rosterIds: ['roster-football'],
      individualAthleteIds: [],
      startDate: addDays(TODAY_DATE, -14),
      endDate: addDays(TODAY_DATE, 20),
      schedulePattern: 'Mon–Sat · Morning Pitch & Tue/Thu S&C',
      phases: [
        {
          id: 'phase-fb-1',
          name: 'Aerobic Base & Movement Prep',
          startDate: addDays(TODAY_DATE, -14),
          endDate: addDays(TODAY_DATE, -1),
          focus: 'Build aerobic capacity and eccentric hamstring tolerance',
          color: 'indigo',
        },
        {
          id: 'phase-fb-2',
          name: 'High-Speed Running & Tactical Transitions',
          startDate: TODAY_DATE,
          endDate: addDays(TODAY_DATE, 13),
          focus: 'Progressive pitch density and small-sided tactical games',
          color: 'sky',
        },
        {
          id: 'phase-fb-3',
          name: 'Match Taper & Friendly Series',
          startDate: addDays(TODAY_DATE, 14),
          endDate: addDays(TODAY_DATE, 20),
          focus: 'Sharpness, set-piece execution, recovery',
          color: 'emerald',
        },
      ],
      audit: [],
    },
    {
      id: 'prog-bad-nat',
      name: 'Senior Badminton Super 500 Prep',
      sport: 'Badminton',
      status: 'Ongoing',
      ownerId: 'user-meera',
      ownerRole: 'Coach',
      collaboratorIds: ['user-kavya'],
      rosterIds: ['roster-badminton'],
      individualAthleteIds: [],
      startDate: addDays(TODAY_DATE, -21),
      endDate: addDays(TODAY_DATE, 14),
      schedulePattern: 'Daily Court Blocks + Bi-weekly Force Plate Testing',
      phases: [
        {
          id: 'phase-bad-1',
          name: 'Multi-Shuttle Volume & Footwork',
          startDate: addDays(TODAY_DATE, -21),
          endDate: addDays(TODAY_DATE, -3),
          focus: 'Court coverage endurance and lateral deceleration',
          color: 'amber',
        },
        {
          id: 'phase-bad-2',
          name: 'Tournament Match Play Simulation',
          startDate: addDays(TODAY_DATE, -2),
          endDate: addDays(TODAY_DATE, 14),
          focus: 'Best-of-3 match pacing and tactical serve-receive',
          color: 'indigo',
        },
      ],
      audit: [],
    },
    {
      id: 'prog-ath-ongoing',
      name: 'Athletics In-Season Speed Maintenance',
      sport: 'Athletics',
      status: 'Ongoing',
      ownerId: 'user-vikram',
      ownerRole: 'Coach',
      collaboratorIds: ['user-vikram-sc'],
      rosterIds: ['roster-athletics'],
      individualAthleteIds: [],
      startDate: addDays(TODAY_DATE, -28),
      endDate: addDays(TODAY_DATE, 2),
      schedulePattern: 'Mon / Wed / Fri Track & Tue Recovery',
      phases: [
        {
          id: 'phase-ath-cur-1',
          name: 'Rhythm & Elastic Stiffness',
          startDate: addDays(TODAY_DATE, -28),
          endDate: addDays(TODAY_DATE, 2),
          focus: 'Wicket runs, sub-max flys, and relay transitions',
          color: 'indigo',
        },
      ],
      audit: [],
    },
    {
      id: 'prog-ath-speed',
      name: 'Sprint Mechanics & Acceleration Cycle',
      sport: 'Athletics',
      status: 'Upcoming',
      ownerId: 'user-vikram',
      ownerRole: 'Coach',
      collaboratorIds: [],
      rosterIds: ['roster-athletics'],
      individualAthleteIds: ['ath-aarav'],
      startDate: addDays(TODAY_DATE, 3),
      endDate: addDays(TODAY_DATE, 30),
      schedulePattern: 'Tue / Thu / Sat Track & Gym',
      phases: [
        {
          id: 'phase-ath-1',
          name: 'Block Starts & 0–30m Drive',
          startDate: addDays(TODAY_DATE, 3),
          endDate: addDays(TODAY_DATE, 16),
          focus: 'Horizontal force production and shin-angle projection',
          color: 'indigo',
        },
        {
          id: 'phase-ath-2',
          name: 'Max Velocity Flying 20s',
          startDate: addDays(TODAY_DATE, 17),
          endDate: addDays(TODAY_DATE, 30),
          focus: 'Upright posture mechanics and elastic stiffness',
          color: 'teal',
        },
      ],
      audit: [],
    },
    {
      id: 'prog-sc-power',
      name: 'Explosive Force & Velocity Conditioning',
      sport: 'Athletics',
      status: 'Ongoing',
      ownerId: 'user-vikram-sc',
      ownerRole: 'S&C Coach',
      collaboratorIds: ['user-vikram'],
      rosterIds: ['roster-athletics'],
      individualAthleteIds: ['ath-aarav'],
      startDate: addDays(TODAY_DATE, -7),
      endDate: addDays(TODAY_DATE, 21),
      schedulePattern: 'Tue / Thu Gym Force-Velocity Blocks',
      phases: [
        {
          id: 'phase-sc-1',
          name: 'Maximal Strength & Ballistic Transfer',
          startDate: addDays(TODAY_DATE, -7),
          endDate: addDays(TODAY_DATE, 21),
          focus: 'Trap bar VBT, Nordic eccentrics, and plyometrics',
          color: 'amber',
        },
      ],
      audit: [],
    },
    {
      id: 'prog-physio-rehab',
      name: 'Return-to-Play Eccentric Rehabilitation',
      sport: 'Football',
      status: 'Ongoing',
      ownerId: 'user-arjun',
      ownerRole: 'Physiotherapist',
      collaboratorIds: ['user-meera'],
      rosterIds: [],
      individualAthleteIds: ['ath-aarav', 'ath-tarun'],
      startDate: addDays(TODAY_DATE, -10),
      endDate: addDays(TODAY_DATE, 18),
      schedulePattern: '1-on-1 Rehab & Load Symmetry Checks',
      phases: [
        {
          id: 'phase-phys-1',
          name: 'Eccentric Tissue Tolerance & Return Progression',
          startDate: addDays(TODAY_DATE, -10),
          endDate: addDays(TODAY_DATE, 18),
          focus: 'Isometric & eccentric loading milestones',
          color: 'emerald',
        },
      ],
      audit: [],
    },
    {
      id: 'prog-psych-mindset',
      name: 'Competition Focus & Performance Mindset',
      sport: 'Badminton',
      status: 'Ongoing',
      ownerId: 'user-kavya',
      ownerRole: 'Psychologist',
      collaboratorIds: [],
      rosterIds: [],
      individualAthleteIds: ['ath-riya', 'ath-aarav'],
      startDate: addDays(TODAY_DATE, -7),
      endDate: addDays(TODAY_DATE, 28),
      schedulePattern: 'Confidential 1-on-1 Performance Psychology',
      phases: [
        {
          id: 'phase-psy-1',
          name: 'Arousal Regulation & Pre-Point Routines',
          startDate: addDays(TODAY_DATE, -7),
          endDate: addDays(TODAY_DATE, 28),
          focus: 'Between-point reset cues and confidence anchoring',
          color: 'violet',
        },
      ],
      audit: [],
    },
    {
      id: 'prog-winter-base',
      name: 'Centre Autumn Assessment Block',
      sport: 'Football',
      status: 'Completed',
      ownerId: 'user-anil',
      ownerRole: 'Admin',
      collaboratorIds: [],
      rosterIds: ['roster-football', 'roster-badminton', 'roster-athletics'],
      individualAthleteIds: [],
      startDate: addDays(TODAY_DATE, -42),
      endDate: addDays(TODAY_DATE, -15),
      schedulePattern: 'Completed baseline testing across all rosters',
      phases: [
        {
          id: 'phase-aut-1',
          name: 'Baseline Screening & Force Plate Audit',
          startDate: addDays(TODAY_DATE, -42),
          endDate: addDays(TODAY_DATE, -15),
          focus: 'CMJ, IMTP, Yo-Yo IR1 and functional movement screen',
          color: 'slate',
        },
      ],
      summary: '96% testing completion across 22 athletes. Baseline values stored for seasonal comparison.',
      audit: [],
    },
  ];

  // Build 28 days of historical sessions + current week sessions!
  const sessions: TrainingSession[] = [];

  const createHistoricalSession = (
    id: string,
    title: string,
    type: SessionType,
    roster: Roster,
    venueId: string,
    supervisorId: string,
    date: string,
    startTime: string,
    endTime: string,
    programmeId: string,
    options?: {
      explicitState?: 'Cancelled' | 'Completed';
      outcome?: 'Conducted' | 'Not Conducted';
      notConductedReason?: 'Holiday' | 'Weather' | 'Facility Unavailable' | 'Staff Unavailable' | 'Other';
      notConductedNote?: string;
      leaveMissingOnLast?: boolean;
      rpeBoost?: number;
      rpeDip?: number;
      athleteIdsOverride?: string[];
      supervisorIdsOverride?: string[];
      supervisorRole?: TrainingSession['supervisorRole'];
      createdById?: string;
      createdByRole?: TrainingSession['createdByRole'];
      isPrivate?: boolean;
      collectLoad?: boolean;
      plannedEffort?: number;
      substitutes?: TrainingSession['substitutes'];
      sessionTests?: SessionTestConfig[];
    }
  ) => {
    const mins = formatDurationMins(startTime, endTime);
    const attendance: TrainingSession['attendance'] = {};
    const availabilitySnapshot: TrainingSession['availabilitySnapshot'] = {};
    const isPast = date < TODAY_DATE || (date === TODAY_DATE && endTime <= '08:45');
    const targetAthleteIds = options?.athleteIdsOverride ?? roster.athleteIds;
    const supervisorIds = options?.supervisorIdsOverride ?? (supervisorId ? [supervisorId] : []);
    const primarySupId = supervisorIds[0] ?? '';
    const supUser = users.find((u) => u.id === primarySupId);
    const supervisorRole =
      options?.supervisorRole ??
      (supUser?.roles[0] ?? 'Coach');
    const createdById = options?.createdById ?? primarySupId;
    const createdByRole = options?.createdByRole ?? supervisorRole;
    const isPrivate = options?.isPrivate ?? (type === 'Psychology');
    const collectLoad =
      type === 'Psychology' || type === 'Meeting/Camp Admin'
        ? false
        : options?.collectLoad ??
          (type === 'Training' ||
            type === 'Strength & Conditioning' ||
            type === 'Competition/Match' ||
            type === 'Assessment/Testing');
    const plannedEffort = collectLoad
      ? options?.plannedEffort ??
        (type === 'Competition/Match'
          ? 8
          : type === 'Strength & Conditioning'
          ? 7
          : type === 'Assessment/Testing'
          ? 5
          : type === 'Recovery'
          ? 4
          : 6)
      : undefined;

    for (let idx = 0; idx < targetAthleteIds.length; idx++) {
      const athId = targetAthleteIds[idx];
      const ath = athletes.find((a) => a.id === athId)!;
      availabilitySnapshot[athId] = {
        status: ath.availability,
        permitted: [...ath.permittedActivities],
      };

      if (options?.explicitState === 'Cancelled' || options?.outcome === 'Not Conducted') {
        attendance[athId] = { athleteId: athId, status: 'Not Marked' };
        continue;
      }

      if (!isPast) {
        attendance[athId] = { athleteId: athId, status: 'Not Marked' };
        continue;
      }

      // Leave some Not Marked on Monday/today morning completed session
      if (options?.leaveMissingOnLast && idx >= targetAthleteIds.length - 3) {
        attendance[athId] = { athleteId: athId, status: 'Not Marked' };
        continue;
      }

      // Special attendance outcomes for richness
      if (ath.availability === 'Unfit' && !ath.otherAvailability && date >= addDays(TODAY_DATE, -1)) {
        attendance[athId] = {
          athleteId: athId,
          status: 'Unfit',
          unfitDerived: true,
          reason: 'Unfit (derived)',
          markedById: primarySupId,
          markedAt: `${date}T${endTime}`,
        };
        continue;
      }

      // Seed specific Absent / Leave / Approved Leave / In S&C
      const roll = rng();
      let status: TrainingSession['attendance'][string]['status'] = 'Present';
      let reason: string | undefined;

      if (ath.id === 'ath-ishaan' && date >= addDays(TODAY_DATE, -3) && date < TODAY_DATE) {
        status = 'Absent';
        reason = 'Did not report to morning pitch check-in';
      } else if (ath.id === 'ath-yash' && date === addDays(TODAY_DATE, -1)) {
        status = 'Leave';
        reason = 'University exam — awaiting Approved Leave conversion';
      } else if (ath.id === 'ath-shreya' && date === addDays(TODAY_DATE, -1)) {
        status = 'Leave';
        reason = 'Family travel request';
      } else if (ath.id === 'ath-nikhil' && date === addDays(TODAY_DATE, -2)) {
        status = 'Approved Leave';
        reason = 'National camp documentation verified';
      } else if (roll < 0.04) {
        status = 'Absent';
        reason = 'Unexcused absence';
      } else if (roll < 0.07) {
        status = 'In S&C';
        reason = 'Modified gym progression';
      }

      let rpe: number | undefined;
      if (status === 'Present' && !isPrivate && collectLoad) {
        // Leave some Staff-rated Load missing on today's & recent sessions so coverage & reminders show authentically
        if (
          (date === TODAY_DATE && idx % 2 === 0) ||
          (date === addDays(TODAY_DATE, -2) && idx === 1)
        ) {
          rpe = undefined;
        } else {
          let baseRpe = type === 'Recovery' ? 4 : type === 'Competition/Match' ? 8 : 6;
          if (options?.rpeBoost && date >= addDays(TODAY_DATE, -6)) baseRpe = Math.min(10, baseRpe + options.rpeBoost);
          if (options?.rpeDip && date >= addDays(TODAY_DATE, -6)) baseRpe = Math.max(2, baseRpe - options.rpeDip);
          rpe = Math.max(1, Math.min(10, baseRpe + Math.floor(rng() * 2) - 1));
        }
      }

      attendance[athId] = {
        athleteId: athId,
        status,
        reason,
        rpe,
        minutesOverride: rpe ? mins : undefined,
        markedById: primarySupId,
        markedAt: `${date}T${endTime}`,
      };
    }

    sessions.push({
      id,
      title,
      type,
      programmeId,
      rosterId: roster.id,
      rosterNameSnapshot: roster.name,
      athleteIds: [...targetAthleteIds],
      snapshotFrozen: isPast || (date === TODAY_DATE && startTime <= '08:45'),
      availabilitySnapshot,
      venueId,
      supervisorId: primarySupId,
      supervisorIds,
      supervisorRole,
      substitutes: options?.substitutes,
      createdById,
      createdByRole,
      isPrivate,
      collectLoad,
      plannedEffort,
      date,
      startTime,
      endTime,
      explicitState: options?.explicitState,
      outcome: options?.outcome ?? (isPast && options?.explicitState !== 'Cancelled' ? 'Conducted' : undefined),
      notConductedReason: options?.notConductedReason,
      notConductedNote: options?.notConductedNote,
      notes: isPast ? 'Session completed as planned. Key tactical cues logged.' : '',
      attendance,
      sessionTests: options?.sessionTests,
      audit: [],
    });
  };

  const fbRoster = rosters[0];
  const badRoster = rosters[1];
  const athRoster = rosters[2];

  // Historical sessions over past 27 days (Mon-Sat cadence) so load/ACWR & attendance trends compute authentically
  for (let d = -27; d <= -1; d++) {
    const dateStr = addDays(TODAY_DATE, d);
    const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
    if (dow === 0) continue; // Sunday rest

    // Football daily pitch + Tue/Thu Gym (by collaborator Vikram Singh S&C Coach)
    createHistoricalSession(
      `sess-hist-fb-${dateStr}`,
      dow === 6 ? 'Squad A Match Simulation' : 'Football Tactical Pitch Session',
      dow === 6 ? 'Competition/Match' : 'Training',
      fbRoster,
      'venue-stadium',
      'user-ritu',
      dateStr,
      '06:30',
      '08:00',
      'prog-fb-pre',
      {
        rpeBoost: 3, // High acute week for Football (Devansh Kulkarni triggers L1/L2!)
        leaveMissingOnLast: d === -1, // Monday session has 3 Not Marked leftovers!
        supervisorRole: 'Coach',
        createdById: 'user-ritu',
        createdByRole: 'Coach',
      }
    );

    if (dow === 2 || dow === 4) {
      createHistoricalSession(
        `sess-hist-fb-sc-${dateStr}`,
        'Football Lower-Body Power & Eccentrics',
        'Strength & Conditioning',
        fbRoster,
        'venue-gym',
        'user-vikram-sc',
        dateStr,
        '16:00',
        '17:15',
        'prog-fb-pre',
        {
          rpeBoost: 3,
          supervisorRole: 'S&C Coach',
          createdById: 'user-vikram-sc',
          createdByRole: 'S&C Coach',
        }
      );
    }

    // Badminton daily court (supervised by Dr. Meera Rao in Coach role)
    createHistoricalSession(
      `sess-hist-bad-${dateStr}`,
      dow === 5 ? 'Badminton Video & Tactical Review' : 'Badminton Multi-Shuttle & Footwork',
      dow === 5 ? 'Assessment/Testing' : 'Training',
      badRoster,
      'venue-hall',
      'user-meera',
      dateStr,
      '08:15',
      '09:45',
      'prog-bad-nat',
      {
        rpeBoost: 2,
        leaveMissingOnLast: d === -1,
        supervisorRole: 'Coach',
        createdById: 'user-meera',
        createdByRole: 'Coach',
      }
    );

    // Athletics Mon/Wed/Fri Track
    if (dow === 1 || dow === 3 || dow === 5) {
      createHistoricalSession(
        `sess-hist-ath-${dateStr}`,
        d === -4 ? 'Track Acceleration Timing (Cancelled - Rain)' : 'Sprint Mechanics & Block Starts',
        'Training',
        athRoster,
        'venue-track',
        'user-vikram',
        dateStr,
        '10:00',
        '11:30',
        'prog-ath-ongoing',
        d === -4
          ? {
              outcome: 'Not Conducted',
              notConductedReason: 'Weather',
              notConductedNote: 'Standing water on lanes 1–4 following morning storm.',
              supervisorRole: 'Coach',
            }
          : d === -1
          ? {
              // Exclude Pranav from Monday planned Track session so his current week shows
              // "No planned sessions to compare" alongside his addedAfterStart load outside comparison.
              athleteIdsOverride: athRoster.athleteIds.filter((id) => id !== 'ath-pranav'),
              supervisorRole: 'Coach',
            }
          : d === -13
          ? {
              supervisorRole: 'Coach',
              sessionTests: [
                {
                  id: 'st-oct-ath-50m',
                  testId: 'test-org-50m',
                  order: 0,
                  roundLink: { roundId: 'round-oct-base' },
                },
              ],
            }
          : { supervisorRole: 'Coach' }
      );
    }
  }

  // TODAY (Tuesday 2026-11-24, clock = 08:45) & REST OF WEEK (Wed–Sat)
  // 1. Completed earlier today (06:30-08:00) with Not Marked leftovers + Missing load + Substitute + Added after start + Late!
  createHistoricalSession(
    'sess-tue-fb-am',
    'Football Morning Pitch & Set Pieces',
    'Training',
    fbRoster,
    'venue-stadium',
    'user-ritu',
    TODAY_DATE,
    '06:30',
    '08:00',
    'prog-fb-pre',
    {
      leaveMissingOnLast: true,
      supervisorRole: 'Coach',
      createdById: 'user-ritu',
      createdByRole: 'Coach',
      substitutes: [
        {
          userId: 'user-vikram',
          role: 'Coach',
          addedById: 'user-anil',
          addedAt: `${TODAY_DATE}T06:20`,
          reason: 'Covering pitch warm-up block',
        },
      ],
    }
  );
  // Decorate sess-tue-fb-am with 1 Late athlete (ath-dev) and 1 Added after start athlete (ath-pranav), plus 1 Added in error yesterday (ath-sarthak)
  const tueFbAm = sessions.find((s) => s.id === 'sess-tue-fb-am');
  if (tueFbAm) {
    tueFbAm.attendance['ath-dev'] = {
      ...tueFbAm.attendance['ath-dev'],
      athleteId: 'ath-dev',
      status: 'Present',
      late: true,
      rpe: 8,
      minutesOverride: 90,
      presentNote: 'Arrived 8 min after warm-up start',
      markedById: 'user-ritu',
      markedAt: `${TODAY_DATE}T08:00`,
    };
    if (tueFbAm.attendance['ath-ishaan']) {
      tueFbAm.attendance['ath-ishaan'] = {
        ...tueFbAm.attendance['ath-ishaan'],
        athleteId: 'ath-ishaan',
        status: 'Present',
        rpe: 5,
        minutesOverride: 90,
        markedById: 'user-ritu',
        markedAt: `${TODAY_DATE}T08:00`,
      };
    }
    if (tueFbAm.attendance['ath-kunal']) {
      tueFbAm.attendance['ath-kunal'] = {
        ...tueFbAm.attendance['ath-kunal'],
        athleteId: 'ath-kunal',
        status: 'Present',
        leftEarly: true,
        rpe: 6,
        minutesOverride: 55,
        presentNote: 'Left session early at 07:25',
        markedById: 'user-ritu',
        markedAt: `${TODAY_DATE}T07:30`,
      };
    }
    const pranav = athletes.find((a) => a.id === 'ath-pranav');
    if (pranav) {
      tueFbAm.athleteIds.push('ath-pranav');
      tueFbAm.availabilitySnapshot['ath-pranav'] = {
        status: pranav.availability,
        permitted: [...pranav.permittedActivities],
      };
      tueFbAm.attendance['ath-pranav'] = {
        athleteId: 'ath-pranav',
        status: 'Present',
        addedAfterStart: true,
        addedAfterStartReason: 'Joined pitch session for extra sprint transfer block',
        rpe: 6,
        minutesOverride: 75,
        markedById: 'user-ritu',
        markedAt: `${TODAY_DATE}T08:05`,
      };
    }
  }
  const yestFb = sessions.find((s) => s.id === `sess-hist-fb-${addDays(TODAY_DATE, -1)}`);
  if (yestFb) {
    if (yestFb.attendance['ath-dev']) {
      yestFb.attendance['ath-dev'] = {
        ...yestFb.attendance['ath-dev'],
        status: 'Present',
        rpe: 9,
        minutesOverride: 90,
        isGroupEffort: true,
      };
    }
    if (yestFb.attendance['ath-kunal']) {
      yestFb.attendance['ath-kunal'] = {
        ...yestFb.attendance['ath-kunal'],
        status: 'Present',
        rpe: 7,
        minutesOverride: 90,
      };
    }
    if (yestFb.attendance['ath-sarthak']) {
      yestFb.attendance['ath-sarthak'] = {
        ...yestFb.attendance['ath-sarthak'],
        addedInError: true,
        addedInErrorReason: 'Added to wrong morning group',
        rpe: undefined,
        minutesOverride: undefined,
      };
    }
  }

  // Athletics Monday extra overtime effort for Karthik Reddy (>200% pinned needle example)
  const yestAth = sessions.find((s) => s.id === `sess-hist-ath-${addDays(TODAY_DATE, -1)}`);
  if (yestAth && yestAth.attendance['ath-kavya']) {
    yestAth.attendance['ath-kavya'] = {
      ...yestAth.attendance['ath-kavya'],
      status: 'Present',
      rpe: 10,
      minutesOverride: 135,
      presentNote: 'Extended sprint endurance volume block',
    };
  }

  // Football Monday un-planned Recovery block for Devansh (shows actual load outside comparison alongside Above plan)
  createHistoricalSession(
    'sess-mon-fb-extra',
    'Pitch Mobility & Unplanned Flushes',
    'Recovery',
    fbRoster,
    'venue-stadium',
    'user-ritu',
    addDays(TODAY_DATE, -1),
    '15:00',
    '15:30',
    'prog-fb-pre',
    {
      athleteIdsOverride: ['ath-dev'],
      supervisorRole: 'Coach',
      createdById: 'user-ritu',
      createdByRole: 'Coach',
      collectLoad: true,
    }
  );
  const monFbExtra = sessions.find((s) => s.id === 'sess-mon-fb-extra');
  if (monFbExtra) {
    monFbExtra.plannedEffort = undefined;
    monFbExtra.attendance['ath-dev'] = {
      athleteId: 'ath-dev',
      status: 'Present',
      rpe: 4,
      minutesOverride: 30,
      markedById: 'user-ritu',
      markedAt: `${addDays(TODAY_DATE, -1)}T15:30`,
    };
  }

  // Badminton current-week sessions yielding an exact 1,800 actual / 2,000 planned (90% On plan) for Riya Menon
  createHistoricalSession(
    'sess-mon-bad-test',
    'Badminton Footwork Repeatability Screen',
    'Assessment/Testing',
    badRoster,
    'venue-hall',
    'user-meera',
    addDays(TODAY_DATE, -1),
    '14:00',
    '15:00',
    'prog-bad-nat',
    {
      athleteIdsOverride: ['ath-riya', 'ath-ananya', 'ath-meenakshi'],
      supervisorRole: 'Coach',
      createdById: 'user-meera',
      createdByRole: 'Coach',
      collectLoad: true,
      plannedEffort: 6,
      sessionTests: [
        { id: 'st-bad-fw', testId: 'test-org-footwork-rating', order: 0 },
      ],
    }
  );
  createHistoricalSession(
    'sess-mon-bad-sc',
    'Badminton Court Power & Lower-Limb Force',
    'Strength & Conditioning',
    badRoster,
    'venue-gym',
    'user-meera',
    addDays(TODAY_DATE, -1),
    '16:00',
    '17:40',
    'prog-bad-nat',
    {
      athleteIdsOverride: ['ath-riya', 'ath-ananya', 'ath-meenakshi'],
      supervisorRole: 'Coach',
      createdById: 'user-meera',
      createdByRole: 'Coach',
      collectLoad: true,
      plannedEffort: 6,
    }
  );
  createHistoricalSession(
    'sess-tue-bad-am-sc',
    'Badminton Morning Strength & Trunk Capacity',
    'Strength & Conditioning',
    badRoster,
    'venue-gym',
    'user-meera',
    TODAY_DATE,
    '06:20',
    '08:00',
    'prog-bad-nat',
    {
      athleteIdsOverride: ['ath-riya', 'ath-ananya', 'ath-meenakshi'],
      supervisorRole: 'Coach',
      createdById: 'user-meera',
      createdByRole: 'Coach',
      collectLoad: true,
      plannedEffort: 5,
    }
  );

  const setBadCurrentLoad = (
    sessionId: string,
    athleteId: string,
    rpe: number,
    mins: number,
    isGroupEffort = false
  ) => {
    const sess = sessions.find((s) => s.id === sessionId);
    if (!sess || !sess.attendance[athleteId]) return;
    sess.attendance[athleteId] = {
      ...sess.attendance[athleteId],
      status: 'Present',
      rpe,
      minutesOverride: mins,
      isGroupEffort: isGroupEffort || undefined,
    };
  };

  // Riya Menon: 540 + 360 + 500 + 400 = 1,800 AU actual / 2,000 AU planned (90% On plan)
  const monBadId = `sess-hist-bad-${addDays(TODAY_DATE, -1)}`;
  setBadCurrentLoad(monBadId, 'ath-riya', 6, 90);
  setBadCurrentLoad('sess-mon-bad-test', 'ath-riya', 6, 60);
  setBadCurrentLoad('sess-mon-bad-sc', 'ath-riya', 5, 100);
  setBadCurrentLoad('sess-tue-bad-am-sc', 'ath-riya', 4, 100);

  // Ananya Bose: 540 + 360 + 600 + 500 = 2,000 AU actual / 2,000 AU planned (100% On plan)
  setBadCurrentLoad(monBadId, 'ath-ananya', 6, 90, true);
  setBadCurrentLoad('sess-mon-bad-test', 'ath-ananya', 6, 60);
  setBadCurrentLoad('sess-mon-bad-sc', 'ath-ananya', 6, 100);
  setBadCurrentLoad('sess-tue-bad-am-sc', 'ath-ananya', 5, 100);

  // Meenakshi Iyer: 450 + 300 + 500 + 500 = 1,750 AU actual / 2,000 AU planned (88% On plan)
  setBadCurrentLoad(monBadId, 'ath-meenakshi', 5, 90);
  setBadCurrentLoad('sess-mon-bad-test', 'ath-meenakshi', 5, 60);
  setBadCurrentLoad('sess-mon-bad-sc', 'ath-meenakshi', 5, 100);
  setBadCurrentLoad('sess-tue-bad-am-sc', 'ath-meenakshi', 5, 100);

  // Completed visible Rehab session yesterday (15:00-15:45) with Staff-rated Load enabled
  createHistoricalSession(
    'sess-mon-physio-rehab',
    'Hamstring Isometric & NordBord Progression',
    'Recovery',
    fbRoster,
    'venue-gym',
    'user-arjun',
    addDays(TODAY_DATE, -1),
    '15:00',
    '15:45',
    'prog-physio-rehab',
    {
      athleteIdsOverride: ['ath-aarav'],
      supervisorRole: 'Physiotherapist',
      createdById: 'user-arjun',
      createdByRole: 'Physiotherapist',
      isPrivate: false,
      collectLoad: true,
      plannedEffort: 4,
    }
  );

  // Stage 2 Combine Testing Sessions (October Baseline + Today's 24-Athlete Baseline Combine)
  const active24Ids = athletes.filter((a) => a.status !== 'Deactivated').slice(0, 24).map((a) => a.id);

  createHistoricalSession(
    'sess-oct-combine',
    'October Centre Baseline Combine',
    'Assessment/Testing',
    fbRoster,
    'venue-track',
    'user-analyst',
    addDays(TODAY_DATE, -14),
    '08:00',
    '09:30',
    'prog-fb-pre',
    {
      athleteIdsOverride: active24Ids,
      supervisorIdsOverride: ['user-analyst', 'user-bio'],
      supervisorRole: 'Performance Analyst',
      createdById: 'user-anil',
      createdByRole: 'Admin',
      collectLoad: false,
      sessionTests: [
        { id: 'st-oct-cmj', testId: 'test-org-cmj', order: 0, roundLink: { roundId: 'round-oct-base' } },
        { id: 'st-oct-50m', testId: 'test-org-50m', order: 1, roundLink: { roundId: 'round-oct-base' } },
        { id: 'st-oct-bm', testId: 'test-org-bodymass', order: 2, roundLink: { roundId: 'round-oct-base' } },
      ],
    }
  );

  createHistoricalSession(
    'sess-tue-combine',
    'November Centre Testing Combine',
    'Assessment/Testing',
    fbRoster,
    'venue-track',
    'user-analyst',
    TODAY_DATE,
    '07:00',
    '08:30',
    'prog-fb-pre',
    {
      athleteIdsOverride: active24Ids,
      supervisorIdsOverride: ['user-analyst', 'user-bio'],
      supervisorRole: 'Performance Analyst',
      createdById: 'user-anil',
      createdByRole: 'Admin',
      collectLoad: false,
      sessionTests: [
        { id: 'st-tue-cmj', testId: 'test-org-cmj', order: 0, roundLink: { roundId: 'round-nov-baseline' } },
        { id: 'st-tue-sr', testId: 'test-org-sit-reach', order: 1, roundLink: { roundId: 'round-nov-baseline' } },
        { id: 'st-tue-50m', testId: 'test-org-50m', order: 2, roundLink: { roundId: 'round-nov-baseline' } },
      ],
    }
  );
  const tueCombineSess = sessions.find((s) => s.id === 'sess-tue-combine');
  if (tueCombineSess) {
    active24Ids.forEach((aid) => {
      if (aid === 'ath-aditya') {
        tueCombineSess.attendance[aid] = {
          athleteId: aid,
          status: 'Approved Leave',
          reason: 'Away on external university schedule',
          markedById: 'user-analyst',
          markedAt: `${TODAY_DATE}T07:05`,
        };
      } else {
        tueCombineSess.attendance[aid] = {
          athleteId: aid,
          status: 'Present',
          markedById: 'user-analyst',
          markedAt: `${TODAY_DATE}T07:05`,
        };
      }
    });
  }

  // 2. ONGOING right now (08:15-09:45) at Indoor Hall! (Riya Menon is here -> overlaps private Psych at 09:00!)
  createHistoricalSession(
    'sess-tue-bad-ongoing',
    'Badminton Court Density & Serve-Receive',
    'Training',
    badRoster,
    'venue-hall',
    'user-meera',
    TODAY_DATE,
    '08:15',
    '09:45',
    'prog-bad-nat',
    {
      supervisorRole: 'Coach',
      createdById: 'user-meera',
      createdByRole: 'Coach',
    }
  );

  // 3. ONGOING right now (08:30-09:30) at Track (Athletics)
  createHistoricalSession(
    'sess-tue-ath-ongoing',
    'Sprint Force-Velocity & Recovery Jog',
    'Recovery',
    athRoster,
    'venue-track',
    'user-vikram',
    TODAY_DATE,
    '08:30',
    '09:30',
    'prog-ath-ongoing',
    {
      supervisorRole: 'Coach',
      createdById: 'user-vikram',
      createdByRole: 'Coach',
    }
  );

  // 4. PRIVATE PSYCHOLOGY SESSION TODAY (09:00-09:45) — overlaps Riya Menon's 08:15-09:45 Badminton session!
  // Only Dr. Kavya Nair (Psychologist) and Riya Menon (Athlete) see details; everyone else sees "Unavailable" lock block.
  createHistoricalSession(
    'sess-tue-psych-riya',
    'Pre-Tournament Anxiety Reset & Imagery',
    'Psychology',
    badRoster,
    'venue-hall',
    'user-kavya',
    TODAY_DATE,
    '09:00',
    '09:45',
    'prog-psych-mindset',
    {
      athleteIdsOverride: ['ath-riya'],
      supervisorRole: 'Psychologist',
      createdById: 'user-kavya',
      createdByRole: 'Psychologist',
      isPrivate: true,
      collectLoad: false,
    }
  );

  // 5. VISIBLE REHAB SESSION TODAY (10:15-11:00) — Recovery created by Physio Arjun Patel with load collection ON (NOT private!)
  createHistoricalSession(
    'sess-tue-physio-rehab',
    'Hamstring Eccentric Tolerance & NordBord Check',
    'Recovery',
    fbRoster,
    'venue-gym',
    'user-arjun',
    TODAY_DATE,
    '10:15',
    '11:00',
    'prog-physio-rehab',
    {
      athleteIdsOverride: ['ath-aarav'],
      supervisorRole: 'Physiotherapist',
      createdById: 'user-arjun',
      createdByRole: 'Physiotherapist',
      isPrivate: false,
      collectLoad: true,
      plannedEffort: 4,
    }
  );

  // 6. UPCOMING today (11:00-12:00) — Meeting/Camp Admin (Created & supervised by Neha in Ritu's prog-fb-pre -> Ritu sees in "Involved" tab!)
  createHistoricalSession(
    'sess-tue-meeting',
    'Mid-Cycle Nutrition & Travel Briefing',
    'Meeting/Camp Admin',
    fbRoster,
    'venue-hall',
    'user-neha',
    TODAY_DATE,
    '11:00',
    '12:00',
    'prog-fb-pre',
    {
      supervisorRole: 'Team Manager',
      createdById: 'user-neha',
      createdByRole: 'Team Manager',
    }
  );

  // 7. UPCOMING today (11:30-12:30) — S&C Coach own programme session (Vikram Singh)
  createHistoricalSession(
    'sess-tue-sc-power',
    'Sprint Power & Force Plate Profiling',
    'Strength & Conditioning',
    athRoster,
    'venue-gym',
    'user-vikram-sc',
    TODAY_DATE,
    '11:30',
    '12:30',
    'prog-sc-power',
    {
      athleteIdsOverride: [...athRoster.athleteIds, 'ath-aarav'],
      supervisorRole: 'S&C Coach',
      createdById: 'user-vikram-sc',
      createdByRole: 'S&C Coach',
    }
  );

  // 8. UPCOMING today (16:00-17:15) — Collaborator session by S&C Coach Vikram Singh in Ritu's prog-fb-pre!
  // SHARED VENUE CLASH at Gym with Athletics 16:30-17:45!
  createHistoricalSession(
    'sess-tue-fb-gym',
    'Football Squad A Olympic Lift & Force Plate',
    'Strength & Conditioning',
    fbRoster,
    'venue-gym',
    'user-vikram-sc',
    TODAY_DATE,
    '16:00',
    '17:15',
    'prog-fb-pre',
    {
      supervisorRole: 'S&C Coach',
      createdById: 'user-vikram-sc',
      createdByRole: 'S&C Coach',
    }
  );
  createHistoricalSession(
    'sess-tue-ath-gym-clash',
    'Athletics Sprint Power & Plyometrics',
    'Strength & Conditioning',
    athRoster,
    'venue-gym',
    'user-vikram',
    TODAY_DATE,
    '16:30',
    '17:45',
    'prog-ath-ongoing',
    {
      supervisorRole: 'Coach',
      createdById: 'user-vikram',
      createdByRole: 'Coach',
    }
  );

  // 9. UPCOMING today (17:30-18:45) — Badminton Recovery (Coach role -> public Recovery!)
  createHistoricalSession(
    'sess-tue-bad-rec',
    'Badminton Contrast Pool & Mobility',
    'Recovery',
    badRoster,
    'venue-hall',
    'user-meera',
    TODAY_DATE,
    '17:30',
    '18:45',
    'prog-bad-nat',
    {
      supervisorRole: 'Coach',
      createdById: 'user-meera',
      createdByRole: 'Coach',
    }
  );

  // 10. CANCELLED session today (14:00-15:00)
  createHistoricalSession(
    'sess-tue-cancelled',
    'Athletics Video Kinematics Review',
    'Assessment/Testing',
    athRoster,
    'venue-hall',
    'user-vikram',
    TODAY_DATE,
    '14:00',
    '15:00',
    'prog-ath-ongoing',
    { explicitState: 'Cancelled', supervisorRole: 'Coach' }
  );

  // 11. Wednesday -> Saturday upcoming sessions
  const wed = addDays(TODAY_DATE, 1);
  const thu = addDays(TODAY_DATE, 2);
  const fri = addDays(TODAY_DATE, 3);
  const sat = addDays(TODAY_DATE, 4);

  // Created by Admin (Anil Verma), supervised by Ritu Sharma -> populates Ritu's "Assigned to me" ONLY (and Anil's "Created by me" ONLY)
  createHistoricalSession(
    'sess-wed-fb',
    'Football Recovery & Video',
    'Recovery',
    fbRoster,
    'venue-stadium',
    'user-ritu',
    wed,
    '07:00',
    '08:15',
    'prog-fb-pre',
    {
      supervisorRole: 'Coach',
      createdById: 'user-anil',
      createdByRole: 'Admin',
    }
  );
  createHistoricalSession(
    'sess-wed-bad',
    'Badminton Match Play Lab',
    'Competition/Match',
    badRoster,
    'venue-hall',
    'user-meera',
    wed,
    '09:00',
    '11:00',
    'prog-bad-nat',
    { supervisorRole: 'Coach' }
  );
  createHistoricalSession(
    'sess-wed-ath',
    'Track 60m Electronic Splits',
    'Assessment/Testing',
    athRoster,
    'venue-track',
    'user-vikram',
    wed,
    '16:00',
    '17:30',
    'prog-ath-ongoing',
    {
      supervisorRole: 'Coach',
      sessionTests: [
        { id: 'st-wed-50m', testId: 'test-org-50m', order: 0, roundLink: { roundId: 'round-nov-baseline' } },
      ],
    }
  );

  // Visible Physio rehab session tomorrow (NOT private — Rehab is visible!)
  createHistoricalSession(
    'sess-wed-physio-rehab',
    'Shoulder Scapular Control Re-Evaluation',
    'Recovery',
    badRoster,
    'venue-gym',
    'user-arjun',
    wed,
    '14:00',
    '14:45',
    'prog-physio-rehab',
    {
      athleteIdsOverride: ['ath-tarun'],
      supervisorRole: 'Physiotherapist',
      createdById: 'user-arjun',
      createdByRole: 'Physiotherapist',
      isPrivate: false,
      collectLoad: true,
      plannedEffort: 4,
    }
  );

  createHistoricalSession(
    'sess-wed-bad-test',
    'Badminton Court Power & Flexibility Testing',
    'Assessment/Testing',
    badRoster,
    'venue-hall',
    'user-meera',
    wed,
    '11:15',
    '12:30',
    'prog-bad-nat',
    {
      supervisorRole: 'Coach',
      collectLoad: false,
      sessionTests: [
        { id: 'st-wed-bad-cmj', testId: 'test-org-cmj', order: 0, roundLink: { roundId: 'round-nov-baseline' } },
        { id: 'st-wed-bad-sr', testId: 'test-org-sit-reach', order: 1, roundLink: { roundId: 'round-nov-baseline' } },
        { id: 'st-wed-bad-fw', testId: 'test-org-footwork-rating', order: 2 },
      ],
    }
  );

  // Created by Ritu Sharma, supervised by Vikram Singh (S&C Coach) -> Ritu sees in "Created by me" only; Vikram Singh sees in "Assigned to me" only
  createHistoricalSession(
    'sess-thu-fb-sc-collab',
    'Football Match-Prep Power & Deceleration',
    'Strength & Conditioning',
    fbRoster,
    'venue-gym',
    'user-vikram-sc',
    thu,
    '15:30',
    '16:45',
    'prog-fb-pre',
    {
      supervisorRole: 'S&C Coach',
      createdById: 'user-ritu',
      createdByRole: 'Coach',
    }
  );
  createHistoricalSession(
    'sess-thu-fb-testing',
    'Football Squad A Speed & Battery Check',
    'Assessment/Testing',
    fbRoster,
    'venue-track',
    'user-analyst',
    thu,
    '09:00',
    '10:15',
    'prog-fb-pre',
    {
      supervisorRole: 'Performance Analyst',
      collectLoad: false,
      sessionTests: [
        { id: 'st-thu-fb-cmj', testId: 'test-org-cmj', order: 0, batteryId: 'bat-org-speed-power', roundLink: { roundId: 'round-nov-baseline' } },
        { id: 'st-thu-fb-50m', testId: 'test-org-50m', order: 1, batteryId: 'bat-org-speed-power', roundLink: { roundId: 'round-nov-baseline' } },
        { id: 'st-thu-fb-yoyo', testId: 'test-org-yoyo', order: 2, batteryId: 'bat-org-speed-power' },
      ],
    }
  );

  createHistoricalSession(
    'sess-thu-fb',
    'Football Tactical Press Drills',
    'Training',
    fbRoster,
    'venue-stadium',
    'user-ritu',
    thu,
    '06:30',
    '08:00',
    'prog-fb-pre',
    { supervisorRole: 'Coach' }
  );
  createHistoricalSession(
    'sess-thu-bad',
    'Badminton Strength & Core',
    'Strength & Conditioning',
    badRoster,
    'venue-gym',
    'user-meera',
    thu,
    '15:30',
    '16:45',
    'prog-bad-nat',
    { supervisorRole: 'Coach' }
  );

  createHistoricalSession(
    'sess-fri-fb',
    'Football Matchday -1 Activation',
    'Training',
    fbRoster,
    'venue-stadium',
    'user-ritu',
    fri,
    '08:00',
    '09:15',
    'prog-fb-pre',
    { supervisorRole: 'Coach' }
  );
  createHistoricalSession(
    'sess-fri-ath',
    'Athletics Relay Exchanges',
    'Training',
    athRoster,
    'venue-track',
    'user-vikram',
    fri,
    '16:30',
    '18:00',
    'prog-ath-speed',
    { supervisorRole: 'Coach' }
  );

  createHistoricalSession(
    'sess-sat-fb',
    'Friendly Fixture vs Regional Academy',
    'Competition/Match',
    fbRoster,
    'venue-stadium',
    'user-ritu',
    sat,
    '09:00',
    '11:00',
    'prog-fb-pre',
    { supervisorRole: 'Coach' }
  );
  createHistoricalSession(
    'sess-sat-bad',
    'Badminton Ranking Ladder Matches',
    'Competition/Match',
    badRoster,
    'venue-hall',
    'user-meera',
    sat,
    '10:00',
    '12:30',
    'prog-bad-nat',
    { supervisorRole: 'Coach' }
  );

  // Seed Medical Cases covering every required injury-journey + case-file scenario
  const cases: MedicalCase[] = [
    // 1. Aarav Singh: Created injury file with 2 injuries (#1 Primary Thigh confirmed by Dr. Meera Rao, #2 Secondary Hip or groin working impression by Arjun Patel) & 3 signed assessments
    {
      id: 'case-aarav',
      athleteId: 'ath-aarav',
      title: 'Right Proximal Hamstring Grade 1b Strain',
      neutralSummary: 'Modified training limits active',
      reasonCategory: 'Injury',
      bodyArea: 'Thigh / Hamstring',
      side: 'Right',
      diagnosis: 'Grade 1b proximal biceps femoris strain',
      priority: 'Routine',
      status: 'Under treatment',
      caseAvailability: 'Restricted',
      reportedAt: `${addDays(TODAY_DATE, -14)}T07:45`,
      occurredAt: `${addDays(TODAY_DATE, -14)}T07:30`,
      reportedById: 'user-ritu',
      reportedByName: 'Ritu Sharma',
      reportedByRole: 'Coach',
      observation: 'Felt sudden tightness in posterior right thigh during sprint acceleration drill.',
      warningSigns: [],
      canTrainToday: 'With limits',
      onsetWhen: '14 days ago during sprint acceleration drill',
      onsetHow: 'Sudden tightness felt mid-stride at 85% sprint effort',
      symptoms: ['Localized tightness', 'Pain on stretch'],
      redFlags: [],
      athleteNote: 'Feels stable during straight-line runs up to 75%, mild pull on deep deceleration.',
      assignedMedicId: 'user-meera',
      assignedPhysioId: 'user-arjun',
      careTeamPhysioIds: ['user-arjun'],
      lastClinicalActionAt: `${addDays(TODAY_DATE, -2)}T16:18`,
      nextReviewDate: addDays(TODAY_DATE, 3),
      estimateStart: addDays(TODAY_DATE, 5),
      estimateEnd: addDays(TODAY_DATE, 10),
      limits: {
        permittedActivities: ['Linear running', 'Non-contact drills', 'Gym upper body'],
        notAllowedActivities: ['Full contact', 'Max sprint deceleration', 'Match play'],
        competitionAllowed: false,
        coachInstruction: 'Linear pitch volume up to 80% max speed; no sudden cutting or tackles.',
      },
      reports: [
        {
          id: 'rep-aarav-1',
          reportedAt: `${addDays(TODAY_DATE, -14)}T07:45`,
          reportedById: 'user-ritu',
          reportedByName: 'Ritu Sharma',
          reportedByRole: 'Coach',
          reasonCategory: 'Injury',
          occurredAt: `${addDays(TODAY_DATE, -14)}T07:30`,
          observation: 'Felt sudden tightness in posterior right thigh during sprint acceleration drill.',
          warningSigns: [],
        },
      ],
      affectedAttendance: [],
      reviewRequestedByCoach: true,
      reviewRequestReason: 'Ritu Sharma requested clearance review ahead of Saturday friendly match.',
      medicalHold: false,
      isRecurrence: false,
      followUpDate: addDays(TODAY_DATE, 3),
      notes: [
        {
          id: 'note-aarav-1',
          authorId: 'user-meera',
          authorName: 'Dr. Meera Rao',
          authorRole: 'Medic',
          createdAt: `${addDays(TODAY_DATE, -14)}T10:15`,
          signedAt: `${addDays(TODAY_DATE, -14)}T10:22`,
          isDraft: false,
          template: 'SOAP',
          subjective: 'Acute onset posterior right thigh tightness during acceleration. No audible pop.',
          objective: 'Tenderness 4cm distal to ischial tuberosity; Askling H-test positive on end-range.',
          assessment: 'Grade 1b biceps femoris strain. Initial Medical Hold & 6-stage Return Plan initiated.',
          plan: 'Rest 48h then progress isometric -> eccentric loading with Arjun Patel.',
          bodyText: 'Initial clinical diagnosis & Return Plan initiated.',
          addenda: [],
        },
        {
          id: 'note-aarav-2',
          authorId: 'user-arjun',
          authorName: 'Arjun Patel',
          authorRole: 'Physiotherapist',
          createdAt: `${addDays(TODAY_DATE, -2)}T16:10`,
          signedAt: `${addDays(TODAY_DATE, -2)}T16:18`,
          isDraft: false,
          template: 'Functional',
          bodyText: 'Nordic eccentric torque 91% of left leg. Cleared 80% linear sprint exposures without next-day soreness.',
          addenda: [],
        },
      ],
      measurements: [
        { id: 'm-1', date: addDays(TODAY_DATE, -10), label: 'Prone Knee Flexion Isometric', value: '245 N (78% L)', recordedBy: 'Arjun Patel' },
        { id: 'm-2', date: addDays(TODAY_DATE, -2), label: 'NordBord Eccentric Peak', value: '318 N (91% L)', recordedBy: 'Arjun Patel' },
      ],
      tasks: [
        { id: 't-1', text: 'Verify 90% sprint deceleration symmetry on pitch', assigneeName: 'Arjun Patel', dueDate: TODAY_DATE, done: true },
        { id: 't-2', text: 'Medic decision on Stage 4 advancement proposal', assigneeName: 'Dr. Meera Rao', dueDate: TODAY_DATE, done: false },
      ],
      files: [
        { id: 'f-1', name: 'USG_Hamstring_Baseline.pdf', type: 'Ultrasound Report', uploadedAt: addDays(TODAY_DATE, -13), status: 'Reviewed' },
      ],
      caseFile: {
        status: 'Created',
        problemType: 'Injury',
        clinicalSeverityNote: 'Moderate acute hamstring strain with secondary hip flexor overload; steady eccentric recovery.',
        createdAt: `${addDays(TODAY_DATE, -14)}T10:15`,
        createdById: 'user-meera',
        createdByName: 'Dr. Meera Rao',
        updatedAt: `${addDays(TODAY_DATE, -2)}T16:18`,
        injuries: [
          {
            id: 'inj-aarav-1',
            number: 1,
            isPrimary: true,
            bodyArea: 'Thigh',
            side: 'Right',
            pin: { view: 'back', x: 58, y: 54 },
            exactLocationNote: 'Proximal biceps femoris, 4cm distal to ischial tuberosity',
            injuryType: 'Muscle',
            onsetDate: addDays(TODAY_DATE, -14),
            onsetTime: '07:30',
            mainComplaint: 'Sharp posterior thigh tightness during sprint acceleration',
            painNow: 2,
            history: 'New',
            findings: 'Localized palpation tenderness; ultrasound shows Grade 1b myofascial tear.',
            workingImpression: {
              text: 'Acute proximal hamstring strain (biceps femoris)',
              authorId: 'user-arjun',
              authorName: 'Arjun Patel',
              authorRole: 'Physiotherapist',
              updatedAt: `${addDays(TODAY_DATE, -14)}T09:10`,
            },
            confirmedDiagnosis: {
              id: 'diag-aarav-1',
              diagnosis: 'Grade 1b proximal biceps femoris strain',
              code: 'OSICS TM1B',
              authorId: 'user-meera',
              authorName: 'Dr. Meera Rao',
              authorRole: 'Medic',
              recordedAt: `${addDays(TODAY_DATE, -13)}T11:00`,
              reason: 'Confirmed via ultrasound imaging',
            },
            confirmedDiagnosisHistory: [],
          },
          {
            id: 'inj-aarav-2',
            number: 2,
            isPrimary: false,
            bodyArea: 'Hip or groin',
            side: 'Right',
            pin: { view: 'front', x: 42, y: 46 },
            exactLocationNote: 'Anterior iliopsoas / rectus femoris tendon origin',
            injuryType: 'Tendon',
            onsetDate: addDays(TODAY_DATE, -10),
            mainComplaint: 'Compensatory anterior hip tightness during swing phase',
            painNow: 2,
            history: 'Related later problem',
            findings: 'Mild tenderness at AIIS; improves after warm-up.',
            workingImpression: {
              text: 'Secondary hip flexor overload secondary to altered gait',
              authorId: 'user-arjun',
              authorName: 'Arjun Patel',
              authorRole: 'Physiotherapist',
              updatedAt: `${addDays(TODAY_DATE, -7)}T15:20`,
            },
          },
        ],
        assessments: [
          {
            id: 'ass-aarav-1',
            targetType: 'Injury',
            targetInjuryId: 'inj-aarav-1',
            assessedAt: `${addDays(TODAY_DATE, -14)}T10:15`,
            authorId: 'user-meera',
            authorName: 'Dr. Meera Rao',
            authorRole: 'Medic',
            isDraft: false,
            signedAt: `${addDays(TODAY_DATE, -14)}T10:22`,
            addenda: [],
            howItHappened: {
              mechanism: 'Single event',
              symptomOnset: 'Sudden',
              activity: 'Training',
              setting: 'Turf pitch sprint acceleration drill',
            },
            contact: 'None',
            pain: {
              now: 7,
              atRest: 3,
              duringMovement: 7,
              worst24h: 8,
              painType: 'Sharp',
              whatWorsens: 'Active knee flexion against resistance & terminal hip flexion',
              whatEases: 'Offloading & supine knee-bent rest',
            },
            athleteAccount: {
              symptoms: 'Felt sudden pull mid-stride at ~85% effort; stopped immediately.',
              dailyAndSportEffect: 'Unable to stride out or decelerate.',
              previousTreatment: 'Immediate ice & compression wrap on pitch.',
            },
            examination: {
              swelling: 'Mild focal fullness',
              bruising: 'None visible',
              movementAffected: 'SLR 62 deg (pain end-range)',
              movementOther: 'SLR 88 deg',
              strengthAffected: 'Prone 15 deg knee flexion 3/5 (pain-limited)',
              strengthOther: 'Prone 15 deg knee flexion 5/5',
              weightBearing: 'Walks with shortened stride',
              functionAffected: 'Unable to jog',
              functionOther: 'Full',
              namedTests: [
                {
                  id: 'nt-aarav-1',
                  name: 'Askling H-test',
                  affectedResult: 'Positive (apprehension & pain)',
                  otherResult: 'Negative',
                },
              ],
            },
            safety: {
              warningSigns: [],
              allergies: 'None known',
              relevantMedicines: 'Paracetamol 1g PRN',
              medicalHistory: 'No prior right hamstring tear',
            },
            evidenceFileIds: ['f-1'],
            planText: 'Relative rest 48h, US scan tomorrow, commence isometric bridge holds when pain <3/10.',
          },
          {
            id: 'ass-aarav-2',
            targetType: 'Injury',
            targetInjuryId: 'inj-aarav-1',
            assessedAt: `${addDays(TODAY_DATE, -7)}T15:10`,
            authorId: 'user-arjun',
            authorName: 'Arjun Patel',
            authorRole: 'Physiotherapist',
            isDraft: false,
            signedAt: `${addDays(TODAY_DATE, -7)}T15:20`,
            addenda: [],
            pain: {
              now: 4,
              atRest: 0,
              duringMovement: 4,
              worst24h: 4,
              painType: 'Tight ache',
              whatWorsens: 'End-range eccentric lengthening',
              whatEases: 'Submaximal tempo cycling',
            },
            examination: {
              swelling: 'Resolved',
              bruising: 'None',
              movementAffected: 'SLR 78 deg',
              movementOther: 'SLR 88 deg',
              strengthAffected: '245 N isometric (78% L)',
              strengthOther: '314 N isometric',
              weightBearing: 'Normal gait',
              functionAffected: 'Jogging at 60% pain-free',
              functionOther: 'Full',
              namedTests: [
                {
                  id: 'nt-aarav-2',
                  name: 'MHFAKE test',
                  affectedResult: 'Mild tightness at end-range',
                  otherResult: 'Negative',
                },
              ],
            },
            planText: 'Progress to Stage 3 linear running up to 75% and eccentric slider progressions.',
          },
          {
            id: 'ass-aarav-3',
            targetType: 'Injury',
            targetInjuryId: 'inj-aarav-1',
            assessedAt: `${addDays(TODAY_DATE, -2)}T16:10`,
            authorId: 'user-arjun',
            authorName: 'Arjun Patel',
            authorRole: 'Physiotherapist',
            isDraft: false,
            signedAt: `${addDays(TODAY_DATE, -2)}T16:18`,
            addenda: [],
            pain: {
              now: 2,
              atRest: 0,
              duringMovement: 2,
              worst24h: 2,
              painType: 'Mild post-session fatigue',
              whatWorsens: 'High-speed deceleration above 85%',
              whatEases: 'Warm-up mobility',
            },
            examination: {
              swelling: 'None',
              bruising: 'None',
              movementAffected: 'SLR 86 deg (symmetric)',
              movementOther: 'SLR 88 deg',
              strengthAffected: 'NordBord 318 N (91% L)',
              strengthOther: 'NordBord 349 N',
              weightBearing: 'Full symmetric',
              functionAffected: 'Linear sprint 80% pain-free',
              functionOther: 'Full',
              namedTests: [
                {
                  id: 'nt-aarav-3',
                  name: 'Askling H-test',
                  affectedResult: 'Negative (no apprehension)',
                  otherResult: 'Negative',
                },
              ],
            },
            planText: 'Propose Stage 4 advancement to Medic once pitch deceleration symmetry verified.',
          },
        ],
      },
      athleteReleaseSummary: 'Hamstring recovery is progressing well. Continue straight-line pitch runs and upper-body gym work; avoid sudden sprints or tackles until next review.',
      releasedToAthleteAt: `${addDays(TODAY_DATE, -5)}T17:00`,
      returnPlan: {
        id: 'rp-aarav',
        templateLabel: 'Example, review before use',
        currentStageNumber: 3,
        stages: buildTemplateStages(3),
        reviewDate: TODAY_DATE,
        onHold: false,
        stageHistory: [
          {
            id: 'sh-1',
            date: `${addDays(TODAY_DATE, -14)}T10:25`,
            action: 'Started',
            toStage: 1,
            actorName: 'Dr. Meera Rao',
            reason: 'Acute hamstring protection phase',
          },
          {
            id: 'sh-2',
            date: `${addDays(TODAY_DATE, -11)}T14:00`,
            action: 'Advanced',
            fromStage: 1,
            toStage: 2,
            actorName: 'Dr. Meera Rao',
            reason: 'Pain-free walking & full ROM achieved',
          },
          {
            id: 'sh-3',
            date: `${addDays(TODAY_DATE, -6)}T11:30`,
            action: 'Advanced',
            fromStage: 2,
            toStage: 3,
            actorName: 'Dr. Meera Rao',
            reason: 'Isometrics > 80% contralateral',
          },
        ],
        proposals: [
          {
            id: 'prop-aarav-1',
            proposedById: 'user-arjun',
            proposedByName: 'Arjun Patel',
            proposedAt: `${addDays(TODAY_DATE, -1)}T17:15`,
            fromStage: 3,
            toStage: 4,
            rationale: 'NordBord symmetry reached 91% and 80% linear running completed pain-free.',
            status: 'Pending',
          },
        ],
        concerns: [
          {
            id: 'conc-aarav-1',
            recordedById: 'user-arjun',
            recordedByName: 'Arjun Patel',
            recordedAt: `${addDays(TODAY_DATE, -3)}T09:40`,
            targetDecision: 'Stage 3 Hold extension (19 Nov)',
            note: 'Athlete showed rapid eccentric recovery; extending Stage 3 another week may delay match-tempo exposure unnecessarily.',
            acknowledgedByMedic: false,
          },
        ],
      },
      audit: [
        {
          id: 'aud-aarav-1',
          timestamp: `${addDays(TODAY_DATE, -14)}T10:25`,
          actorId: 'user-meera',
          actorName: 'Dr. Meera Rao',
          actorRole: 'Medic',
          field: 'Return Plan',
          oldValue: 'None',
          newValue: 'Stage 1 · Rest / Initial care',
          reason: 'Initial clinical evaluation',
        },
      ],
    },

    // 2. Unclaimed Urgent Injury Case (Rohan Nair, 16, minor) -> Case file: Not started -> must Claim first
    {
      id: 'case-rohan',
      athleteId: 'ath-rohan',
      title: 'Acute Left Lateral Ankle Inversion Sprain',
      neutralSummary: 'Unavailable pending review',
      reasonCategory: 'Injury',
      bodyArea: 'Ankle / Foot',
      side: 'Left',
      priority: 'Urgent',
      status: 'Awaiting review',
      caseAvailability: 'Unfit',
      reportedAt: `${TODAY_DATE}T07:40`,
      occurredAt: `${TODAY_DATE}T07:35`,
      reportedById: 'user-ritu',
      reportedByName: 'Ritu Sharma',
      reportedByRole: 'Coach',
      observation: 'Landed awkwardly on edge of turf during warm-up and could not put weight on left foot.',
      warningSigns: ['cannot bear weight'],
      canTrainToday: 'No',
      onsetWhen: 'This morning (07:35) during morning pitch warm-up',
      onsetHow: 'Landed awkwardly on edge of turf while contesting aerial ball',
      symptoms: ['Swelling', 'Unable to bear full weight', 'Sharp lateral pain'],
      redFlags: ['cannot bear weight'],
      athleteNote: '',
      lastClinicalActionAt: `${TODAY_DATE}T07:40`,
      reports: [
        {
          id: 'rep-rohan-1',
          reportedAt: `${TODAY_DATE}T07:40`,
          reportedById: 'user-ritu',
          reportedByName: 'Ritu Sharma',
          reportedByRole: 'Coach',
          reasonCategory: 'Injury',
          occurredAt: `${TODAY_DATE}T07:35`,
          observation: 'Landed awkwardly on edge of turf during warm-up and could not put weight on left foot.',
          warningSigns: ['cannot bear weight'],
          sourceSessionId: 'sess-tue-fb-am',
          tookPartInSession: false,
        },
      ],
      affectedAttendance: [
        {
          sessionId: 'sess-tue-fb-am',
          athleteId: 'ath-rohan',
          kind: 'UnfitDerived',
          previousStatus: 'Not Marked',
        },
      ],
      medicalHold: false,
      isRecurrence: false,
      followUpDate: TODAY_DATE,
      notes: [],
      measurements: [],
      tasks: [],
      files: [],
      audit: [
        {
          id: 'aud-rohan-1',
          timestamp: `${TODAY_DATE}T07:40`,
          actorId: 'user-ritu',
          actorName: 'Ritu Sharma',
          actorRole: 'Coach',
          field: 'Availability',
          oldValue: 'Fit',
          newValue: 'Unfit',
          reason: 'Submitted for clinical review',
        },
      ],
    },

    // 3. Claimed case with NO case file yet + Medic needed (Kabir Deshmukh, Physio-owned >24h)
    {
      id: 'case-kabir',
      athleteId: 'ath-kabir',
      title: 'Bilateral Calf Overload',
      neutralSummary: 'Restricted availability with set limits',
      reasonCategory: 'Injury',
      bodyArea: 'Lower Leg / Calf',
      side: 'N/A',
      priority: 'Routine',
      status: 'Under treatment',
      caseAvailability: 'Restricted',
      reportedAt: `${addDays(TODAY_DATE, -2)}T11:20`,
      occurredAt: `${addDays(TODAY_DATE, -2)}T10:50`,
      reportedById: 'user-vikram',
      reportedByName: 'Vikram Desai',
      reportedByRole: 'Coach',
      observation: 'Stopped after third tempo 150m run reporting tight calves in both legs.',
      warningSigns: [],
      canTrainToday: 'With limits',
      onsetWhen: '2 days ago post-track session',
      onsetHow: 'Gradual tightness during tempo 150m runs',
      symptoms: ['Muscle tightness'],
      redFlags: [],
      athleteNote: '',
      assignedPhysioId: 'user-arjun',
      careTeamPhysioIds: ['user-arjun'],
      lastClinicalActionAt: `${addDays(TODAY_DATE, -1)}T10:00`,
      nextReviewDate: addDays(TODAY_DATE, 2),
      limits: {
        permittedActivities: ['Pool', 'Upper body'],
        notAllowedActivities: ['Track sprints', 'Plyometrics'],
        competitionAllowed: false,
        coachInstruction: 'Off track spikes; pool conditioning and upper-body strength only.',
      },
      reports: [
        {
          id: 'rep-kabir-1',
          reportedAt: `${addDays(TODAY_DATE, -2)}T11:20`,
          reportedById: 'user-vikram',
          reportedByName: 'Vikram Desai',
          reportedByRole: 'Coach',
          reasonCategory: 'Injury',
          occurredAt: `${addDays(TODAY_DATE, -2)}T10:50`,
          observation: 'Stopped after third tempo 150m run reporting tight calves in both legs.',
          warningSigns: [],
        },
      ],
      affectedAttendance: [],
      medicalHold: false,
      isRecurrence: false,
      notes: [],
      measurements: [],
      tasks: [],
      files: [],
      audit: [
        {
          id: 'aud-kabir-1',
          timestamp: `${addDays(TODAY_DATE, -2)}T11:20`,
          actorId: 'user-vikram',
          actorName: 'Vikram Desai',
          actorRole: 'Coach',
          field: 'Availability',
          oldValue: 'Fit',
          newValue: 'Restricted',
          reason: 'Reported bilateral calf tightness',
        },
      ],
    },

    // 4. Repeat injury with earlier case (Tara Chatterjee, Right Shoulder Tendon, Review overdue yesterday)
    {
      id: 'case-tarun',
      athleteId: 'ath-tarun',
      title: 'Right Rotator Cuff Overload (Recurrence)',
      neutralSummary: 'Modified overhead activity',
      reasonCategory: 'Injury',
      bodyArea: 'Shoulder',
      side: 'Right',
      diagnosis: 'Subacromial rotator cuff overload',
      priority: 'Routine',
      status: 'Under treatment',
      caseAvailability: 'Restricted',
      reportedAt: `${addDays(TODAY_DATE, -4)}T09:30`,
      occurredAt: `${addDays(TODAY_DATE, -4)}T09:00`,
      reportedById: 'user-meera',
      reportedByName: 'Dr. Meera Rao',
      reportedByRole: 'Medic',
      observation: 'Painful arc above shoulder height during morning multi-shuttle overhead feeds.',
      warningSigns: [],
      canTrainToday: 'With limits',
      onsetWhen: '4 days ago after high-volume overhead smash block',
      onsetHow: 'Gradual anterior shoulder ache',
      symptoms: ['Overhead pain', 'Morning stiffness'],
      redFlags: [],
      athleteNote: '',
      assignedMedicId: 'user-meera',
      assignedPhysioId: 'user-arjun',
      careTeamPhysioIds: ['user-arjun'],
      lastClinicalActionAt: `${addDays(TODAY_DATE, -3)}T14:00`,
      nextReviewDate: addDays(TODAY_DATE, -1), // Overdue yesterday!
      limits: {
        permittedActivities: ['Footwork only', 'Lower body S&C'],
        notAllowedActivities: ['Overhead smashes', 'Heavy upper push'],
        competitionAllowed: false,
        coachInstruction: 'Shadow footwork and lower-body S&C only; no overhead strokes.',
      },
      reports: [
        {
          id: 'rep-tarun-1',
          reportedAt: `${addDays(TODAY_DATE, -4)}T09:30`,
          reportedById: 'user-meera',
          reportedByName: 'Dr. Meera Rao',
          reportedByRole: 'Medic',
          reasonCategory: 'Injury',
          occurredAt: `${addDays(TODAY_DATE, -4)}T09:00`,
          observation: 'Painful arc above shoulder height during morning multi-shuttle overhead feeds.',
          warningSigns: [],
        },
      ],
      affectedAttendance: [],
      medicalHold: false,
      isRecurrence: true,
      recurrenceOfCaseId: 'case-tarun-prev',
      followUpDate: addDays(TODAY_DATE, -1),
      notes: [
        {
          id: 'note-tarun-1',
          authorId: 'user-meera',
          authorName: 'Dr. Meera Rao',
          authorRole: 'Medic',
          createdAt: `${addDays(TODAY_DATE, -4)}T12:00`,
          signedAt: `${addDays(TODAY_DATE, -4)}T12:08`,
          isDraft: false,
          template: 'SOAP',
          subjective: 'Recurrent right posterior-superior shoulder ache 48 days post prior case closure.',
          objective: 'Painful arc 90–120 deg; external rotation strength 4/5.',
          assessment: 'Recurrence flagged (same body area < 90 days). Restricted from overhead smashes.',
          plan: 'Footwork and lower body S&C only; scapular upward rotation rehab with Physio.',
          bodyText: 'Recurrent shoulder case initiated.',
          addenda: [],
        },
      ],
      measurements: [],
      tasks: [],
      files: [
        { id: 'f-tarun-1', name: 'Shoulder_ROM_Photo.jpg', type: 'Image', uploadedAt: TODAY_DATE, status: 'Pending review' },
      ],
      caseFile: {
        status: 'Created',
        problemType: 'Injury',
        clinicalSeverityNote: 'Recurrent overhead cuff overload within 90 days of prior episode; load control required.',
        createdAt: `${addDays(TODAY_DATE, -4)}T12:00`,
        createdById: 'user-meera',
        createdByName: 'Dr. Meera Rao',
        updatedAt: `${addDays(TODAY_DATE, -3)}T14:00`,
        injuries: [
          {
            id: 'inj-tarun-1',
            number: 1,
            isPrimary: true,
            bodyArea: 'Shoulder',
            side: 'Right',
            pin: { view: 'front', x: 34, y: 24 },
            exactLocationNote: 'Anterior-superior subacromial space',
            injuryType: 'Tendon',
            onsetDate: addDays(TODAY_DATE, -4),
            onsetTime: '09:00',
            mainComplaint: 'Painful arc on overhead smash follow-through',
            painNow: 4,
            history: 'Repeat after full recovery',
            relatedCaseId: 'case-tarun-prev',
            findings: 'Painful arc 90–120 deg; empty-can mild ache.',
            workingImpression: {
              text: 'Recurrent supraspinatus / subacromial overload',
              authorId: 'user-arjun',
              authorName: 'Arjun Patel',
              authorRole: 'Physiotherapist',
              updatedAt: `${addDays(TODAY_DATE, -4)}T11:15`,
            },
            confirmedDiagnosis: {
              id: 'diag-tarun-1',
              diagnosis: 'Subacromial rotator cuff overload',
              code: 'OSICS SR1',
              authorId: 'user-meera',
              authorName: 'Dr. Meera Rao',
              authorRole: 'Medic',
              recordedAt: `${addDays(TODAY_DATE, -4)}T12:08`,
              reason: 'Confirmed clinical diagnosis on repeat episode',
            },
            confirmedDiagnosisHistory: [],
          },
        ],
        assessments: [
          {
            id: 'ass-tarun-1',
            targetType: 'Injury',
            targetInjuryId: 'inj-tarun-1',
            assessedAt: `${addDays(TODAY_DATE, -4)}T12:00`,
            authorId: 'user-meera',
            authorName: 'Dr. Meera Rao',
            authorRole: 'Medic',
            isDraft: false,
            signedAt: `${addDays(TODAY_DATE, -4)}T12:08`,
            addenda: [],
            howItHappened: {
              mechanism: 'Repeated stress',
              symptomOnset: 'Gradual',
              activity: 'Training',
              setting: 'Multi-shuttle overhead feed block',
            },
            contact: 'None',
            pain: {
              now: 4,
              atRest: 1,
              duringMovement: 5,
              worst24h: 6,
            },
            examination: {
              movementAffected: 'Painful arc 90–120 deg',
              movementOther: 'Full pain-free',
              strengthAffected: 'ER 4/5',
              strengthOther: 'ER 5/5',
            },
            planText: 'Restrict overhead strokes; start scapular upward rotation & isometric ER work.',
          },
        ],
      },
      audit: [
        {
          id: 'aud-tarun-1',
          timestamp: `${addDays(TODAY_DATE, -4)}T09:30`,
          actorId: 'user-meera',
          actorName: 'Dr. Meera Rao',
          actorRole: 'Medic',
          field: 'Availability',
          oldValue: 'Fit',
          newValue: 'Restricted',
          reason: 'Recurrent right shoulder overload',
        },
      ],
    },

    // 5. Prior Closed Case for Tara (48 days ago — linked from case-tarun)
    {
      id: 'case-tarun-prev',
      athleteId: 'ath-tarun',
      title: 'Right Shoulder Impingement (Prior Episode)',
      neutralSummary: 'Closed historical case',
      reasonCategory: 'Injury',
      bodyArea: 'Shoulder',
      side: 'Right',
      diagnosis: 'Right subacromial impingement',
      priority: 'Routine',
      status: 'Closed',
      caseAvailability: 'Fit',
      reportedAt: `${addDays(TODAY_DATE, -62)}T10:00`,
      occurredAt: `${addDays(TODAY_DATE, -62)}T09:45`,
      reportedById: 'user-meera',
      reportedByName: 'Dr. Meera Rao',
      reportedByRole: 'Medic',
      observation: 'Gradual anterior shoulder irritation during ranking tournament.',
      warningSigns: [],
      canTrainToday: 'With limits',
      onsetWhen: '62 days ago',
      onsetHow: 'Overload during national ranking event',
      symptoms: ['Overhead pain'],
      redFlags: [],
      athleteNote: '',
      assignedMedicId: 'user-meera',
      lastClinicalActionAt: `${addDays(TODAY_DATE, -48)}T16:00`,
      medicalHold: false,
      isRecurrence: false,
      closedAt: `${addDays(TODAY_DATE, -48)}T16:00`,
      daysLost: 11,
      closureOutcome: 'Returned to full overhead training',
      notes: [],
      measurements: [],
      tasks: [],
      files: [],
      caseFile: {
        status: 'Created',
        problemType: 'Injury',
        createdAt: `${addDays(TODAY_DATE, -62)}T11:00`,
        createdById: 'user-meera',
        createdByName: 'Dr. Meera Rao',
        updatedAt: `${addDays(TODAY_DATE, -48)}T16:00`,
        injuries: [
          {
            id: 'inj-tarun-prev-1',
            number: 1,
            isPrimary: true,
            bodyArea: 'Shoulder',
            side: 'Right',
            injuryType: 'Tendon',
            onsetDate: addDays(TODAY_DATE, -62),
            mainComplaint: 'Anterior shoulder pain on overhead clear',
            painNow: 0,
            history: 'New',
            confirmedDiagnosis: {
              id: 'diag-tarun-prev-1',
              diagnosis: 'Right subacromial impingement',
              authorId: 'user-meera',
              authorName: 'Dr. Meera Rao',
              authorRole: 'Medic',
              recordedAt: `${addDays(TODAY_DATE, -60)}T10:00`,
            },
          },
        ],
        assessments: [],
      },
      audit: [
        {
          id: 'aud-tarun-prev-1',
          timestamp: `${addDays(TODAY_DATE, -62)}T10:00`,
          actorId: 'user-meera',
          actorName: 'Dr. Meera Rao',
          actorRole: 'Medic',
          field: 'Availability',
          oldValue: 'Fit',
          newValue: 'Restricted',
          reason: 'Shoulder irritation',
        },
        {
          id: 'aud-tarun-prev-2',
          timestamp: `${addDays(TODAY_DATE, -48)}T16:00`,
          actorId: 'user-meera',
          actorName: 'Dr. Meera Rao',
          actorRole: 'Medic',
          field: 'Availability',
          oldValue: 'Restricted',
          newValue: 'Fit · Closed',
          reason: 'Returned to full overhead training',
        },
      ],
    },

    // 6. Unclaimed Illness Report >2h old (Samarth Gupta -> Medic needed & Admin 2h alert)
    {
      id: 'case-sanya',
      athleteId: 'ath-sanya',
      title: 'Acute Systemic Fatigue Report',
      neutralSummary: 'Unavailable pending review',
      reasonCategory: 'Illness',
      bodyArea: 'Illness / Systemic',
      side: 'N/A',
      priority: 'Routine',
      status: 'Awaiting review',
      caseAvailability: 'Unfit',
      reportedAt: `${TODAY_DATE}T06:15`,
      occurredAt: `${TODAY_DATE}T06:00`,
      reportedById: 'user-vikram',
      reportedByName: 'Vikram Desai',
      reportedByRole: 'Coach',
      observation: 'Athlete arrived looking flushed with sore throat and low energy before warm-up.',
      warningSigns: [],
      canTrainToday: 'No',
      onsetWhen: 'This morning prior to track check-in',
      onsetHow: 'Reported feverish and sore throat to coach before session',
      symptoms: ['Feverish', 'Sore throat', 'Fatigue'],
      redFlags: [],
      athleteNote: '',
      lastClinicalActionAt: `${TODAY_DATE}T06:15`,
      reports: [
        {
          id: 'rep-sanya-1',
          reportedAt: `${TODAY_DATE}T06:15`,
          reportedById: 'user-vikram',
          reportedByName: 'Vikram Desai',
          reportedByRole: 'Coach',
          reasonCategory: 'Illness',
          occurredAt: `${TODAY_DATE}T06:00`,
          observation: 'Athlete arrived looking flushed with sore throat and low energy before warm-up.',
          warningSigns: [],
        },
      ],
      affectedAttendance: [],
      medicalHold: false,
      isRecurrence: false,
      files: [],
      notes: [],
      measurements: [],
      tasks: [],
      audit: [
        {
          id: 'aud-sanya-1',
          timestamp: `${TODAY_DATE}T06:15`,
          actorId: 'user-vikram',
          actorName: 'Vikram Desai',
          actorRole: 'Coach',
          field: 'Availability',
          oldValue: 'Fit',
          newValue: 'Unfit',
          reason: 'Systemic fatigue and sore throat',
        },
      ],
    },

    // 7. Saved Case File Draft + Active Medical Hold (Manav Malhotra)
    {
      id: 'case-manav-hold',
      athleteId: 'ath-manav',
      title: 'Concussion Protocol — Medical Hold Active',
      neutralSummary: 'Unavailable · Medical Hold active',
      reasonCategory: 'Injury',
      bodyArea: 'Head / Neck',
      side: 'Central',
      priority: 'Urgent',
      status: 'Under treatment',
      caseAvailability: 'Unfit',
      reportedAt: `${addDays(TODAY_DATE, -3)}T17:10`,
      occurredAt: `${addDays(TODAY_DATE, -3)}T16:45`,
      reportedById: 'user-meera',
      reportedByName: 'Dr. Meera Rao',
      reportedByRole: 'Medic',
      observation: 'Head knock during aerial challenge; mild dizziness reported on sideline.',
      warningSigns: ['head knock'],
      isHeadKnock: true,
      assignedMedicId: 'user-meera',
      assignedPhysioId: 'user-arjun',
      careTeamPhysioIds: ['user-arjun'],
      lastClinicalActionAt: `${addDays(TODAY_DATE, -1)}T11:30`,
      nextReviewDate: addDays(TODAY_DATE, 2),
      estimateStart: addDays(TODAY_DATE, 4),
      estimateEnd: addDays(TODAY_DATE, 9),
      medicalHold: true,
      isRecurrence: false,
      reports: [
        {
          id: 'rep-manav-1',
          reportedAt: `${addDays(TODAY_DATE, -3)}T17:10`,
          reportedById: 'user-meera',
          reportedByName: 'Dr. Meera Rao',
          reportedByRole: 'Medic',
          reasonCategory: 'Injury',
          occurredAt: `${addDays(TODAY_DATE, -3)}T16:45`,
          observation: 'Head knock during aerial challenge; mild dizziness reported on sideline.',
          warningSigns: ['head knock'],
        },
      ],
      affectedAttendance: [],
      notes: [
        {
          id: 'note-manav-1',
          authorId: 'user-meera',
          authorName: 'Dr. Meera Rao',
          authorRole: 'Medic',
          createdAt: `${addDays(TODAY_DATE, -3)}T17:30`,
          signedAt: `${addDays(TODAY_DATE, -3)}T17:40`,
          isDraft: false,
          template: 'SOAP',
          subjective: 'Aerial collision; transient dizziness, zero LOC.',
          objective: 'SCAT6 symptom score 14/132; cervical ROM full.',
          assessment: 'Graduated concussion hold; Physio cannot ease availability until Medic lifts hold.',
          plan: 'Complete cognitive & physical rest 48h, then re-evaluate.',
          bodyText: 'Medical hold enforced.',
          addenda: [],
        },
      ],
      measurements: [],
      tasks: [],
      files: [],
      symptoms: [],
      redFlags: ['head knock'],
      athleteNote: '',
      caseFile: {
        status: 'Draft',
        draftStep: 2,
        problemType: 'Injury',
        updatedAt: `${addDays(TODAY_DATE, -1)}T11:30`,
        injuries: [
          {
            id: 'inj-manav-draft-1',
            number: 1,
            isPrimary: true,
            bodyArea: 'Head',
            side: 'Midline',
            injuryType: 'Brain or spinal cord',
            onsetDate: addDays(TODAY_DATE, -3),
            onsetTime: '16:45',
            mainComplaint: 'Post-collision dizziness and mild headache',
            painNow: 'Not assessed',
            history: 'New',
          },
        ],
        assessments: [],
      },
      audit: [
        {
          id: 'aud-manav-1',
          timestamp: `${addDays(TODAY_DATE, -3)}T17:10`,
          actorId: 'user-meera',
          actorName: 'Dr. Meera Rao',
          actorRole: 'Medic',
          field: 'Availability',
          oldValue: 'Fit',
          newValue: 'Unfit',
          reason: 'Head knock concussion protocol',
        },
      ],
    },

    // 8. Physio impression awaiting Medic diagnosis (Arjun Mukherjee — Knee Right Tendon)
    {
      id: 'case-arjunm',
      athleteId: 'ath-arjunm',
      title: 'Right Patellar Tendon Reactive Pain',
      neutralSummary: 'Restricted availability with set limits',
      reasonCategory: 'Injury',
      bodyArea: 'Knee',
      side: 'Right',
      priority: 'Routine',
      status: 'Under treatment',
      caseAvailability: 'Restricted',
      reportedAt: `${addDays(TODAY_DATE, -3)}T15:30`,
      occurredAt: `${addDays(TODAY_DATE, -3)}T15:00`,
      reportedById: 'user-arjun',
      reportedByName: 'Arjun Patel',
      reportedByRole: 'Physiotherapist',
      observation: 'Localized inferior pole patellar tenderness after plyometric hurdle hops.',
      warningSigns: [],
      canTrainToday: 'With limits',
      onsetWhen: '3 days ago during plyometric hurdle session',
      onsetHow: 'Gradual anterior knee sting on landing',
      symptoms: ['Inferior patellar tenderness'],
      redFlags: [],
      athleteNote: '',
      assignedPhysioId: 'user-arjun',
      careTeamPhysioIds: ['user-arjun'],
      lastClinicalActionAt: `${addDays(TODAY_DATE, -1)}T14:20`,
      nextReviewDate: addDays(TODAY_DATE, 2),
      limits: {
        permittedActivities: ['Stationary bike', 'Isometric leg extension', 'Upper body S&C'],
        notAllowedActivities: ['Jumping / plyometrics', 'Deep weighted squats'],
        competitionAllowed: false,
        coachInstruction: 'No hurdle hops or max sprints; keep straight-leg strength and bike conditioning.',
      },
      reports: [
        {
          id: 'rep-arjunm-1',
          reportedAt: `${addDays(TODAY_DATE, -3)}T15:30`,
          reportedById: 'user-arjun',
          reportedByName: 'Arjun Patel',
          reportedByRole: 'Physiotherapist',
          reasonCategory: 'Injury',
          occurredAt: `${addDays(TODAY_DATE, -3)}T15:00`,
          observation: 'Localized inferior pole patellar tenderness after plyometric hurdle hops.',
          warningSigns: [],
        },
      ],
      affectedAttendance: [],
      medicalHold: false,
      isRecurrence: false,
      followUpDate: addDays(TODAY_DATE, 2),
      notes: [],
      measurements: [],
      tasks: [],
      files: [],
      caseFile: {
        status: 'Created',
        problemType: 'Injury',
        clinicalSeverityNote: 'Low-to-moderate reactive tendon pain; awaiting Medic diagnostic confirmation.',
        createdAt: `${addDays(TODAY_DATE, -2)}T10:00`,
        createdById: 'user-arjun',
        createdByName: 'Arjun Patel',
        updatedAt: `${addDays(TODAY_DATE, -1)}T14:20`,
        injuries: [
          {
            id: 'inj-arjunm-1',
            number: 1,
            isPrimary: true,
            bodyArea: 'Knee',
            side: 'Right',
            pin: { view: 'front', x: 43, y: 72 },
            exactLocationNote: 'Inferior pole of right patella',
            injuryType: 'Tendon',
            onsetDate: addDays(TODAY_DATE, -3),
            onsetTime: '15:00',
            mainComplaint: 'Anterior knee load pain on single-leg deceleration',
            painNow: 4,
            history: 'New',
            findings: 'Focal tendon tenderness; decline squat reproduces 4/10 pain.',
            workingImpression: {
              text: 'Reactive patellar tendinopathy',
              authorId: 'user-arjun',
              authorName: 'Arjun Patel',
              authorRole: 'Physiotherapist',
              updatedAt: `${addDays(TODAY_DATE, -2)}T10:00`,
            },
          },
        ],
        assessments: [
          {
            id: 'ass-arjunm-1',
            targetType: 'Injury',
            targetInjuryId: 'inj-arjunm-1',
            assessedAt: `${addDays(TODAY_DATE, -2)}T10:00`,
            authorId: 'user-arjun',
            authorName: 'Arjun Patel',
            authorRole: 'Physiotherapist',
            isDraft: false,
            signedAt: `${addDays(TODAY_DATE, -2)}T10:12`,
            addenda: [],
            howItHappened: {
              mechanism: 'Repeated stress',
              symptomOnset: 'Gradual',
              activity: 'Conditioning',
              setting: 'Track plyometric hurdle hops',
            },
            contact: 'None',
            pain: {
              now: 4,
              atRest: 0,
              duringMovement: 4,
              worst24h: 5,
            },
            examination: {
              swelling: 'None',
              bruising: 'None',
              movementAffected: 'Full ROM; ache end flexion',
              movementOther: 'Full pain-free',
              strengthAffected: 'Isometric 60 deg pain-relieving',
              strengthOther: 'Full',
              namedTests: [
                {
                  id: 'nt-arjunm-1',
                  name: 'Single-leg decline squat',
                  affectedResult: '4/10 inferior pole pain',
                  otherResult: '0/10',
                },
              ],
            },
            planText: 'Spanish squats / heavy isometric knee extension 4x45s; flag for Medic diagnostic confirmation.',
          },
        ],
      },
      audit: [
        {
          id: 'aud-arjunm-1',
          timestamp: `${addDays(TODAY_DATE, -3)}T15:30`,
          actorId: 'user-arjun',
          actorName: 'Arjun Patel',
          actorRole: 'Physiotherapist',
          field: 'Availability',
          oldValue: 'Fit',
          newValue: 'Restricted',
          reason: 'Reactive anterior knee pain',
        },
      ],
    },

    // 9. Created Illness Case File (Devraj Nambiar — Respiratory illness, NO body map)
    {
      id: 'case-diya',
      athleteId: 'ath-diya',
      title: 'Upper Respiratory Viral Illness',
      neutralSummary: 'Unavailable · Medical recovery',
      reasonCategory: 'Illness',
      bodyArea: 'Illness / Systemic',
      side: 'N/A',
      priority: 'Routine',
      status: 'Under assessment',
      caseAvailability: 'Unfit',
      reportedAt: `${addDays(TODAY_DATE, -1)}T08:15`,
      occurredAt: `${addDays(TODAY_DATE, -1)}T06:30`,
      reportedById: 'user-vikram',
      reportedByName: 'Vikram Desai',
      reportedByRole: 'Coach',
      observation: 'Persistent dry cough, sore throat, and mild feverish chills at morning check-in.',
      warningSigns: [],
      canTrainToday: 'No',
      onsetWhen: 'Yesterday morning',
      onsetHow: 'Woke with sore throat and dry cough',
      symptoms: ['Sore throat', 'Dry cough', 'Mild fever'],
      redFlags: [],
      athleteNote: '',
      assignedMedicId: 'user-sameer',
      lastClinicalActionAt: `${addDays(TODAY_DATE, -1)}T11:45`,
      nextReviewDate: addDays(TODAY_DATE, 1),
      reports: [
        {
          id: 'rep-diya-1',
          reportedAt: `${addDays(TODAY_DATE, -1)}T08:15`,
          reportedById: 'user-vikram',
          reportedByName: 'Vikram Desai',
          reportedByRole: 'Coach',
          reasonCategory: 'Illness',
          occurredAt: `${addDays(TODAY_DATE, -1)}T06:30`,
          observation: 'Persistent dry cough, sore throat, and mild feverish chills at morning check-in.',
          warningSigns: [],
        },
      ],
      affectedAttendance: [],
      medicalHold: false,
      isRecurrence: false,
      followUpDate: addDays(TODAY_DATE, 1),
      notes: [],
      measurements: [],
      tasks: [],
      files: [],
      caseFile: {
        status: 'Created',
        problemType: 'Illness',
        clinicalSeverityNote: 'Uncomplicated viral URTI; isolate from indoor gym until afebrile 24h.',
        createdAt: `${addDays(TODAY_DATE, -1)}T11:45`,
        createdById: 'user-sameer',
        createdByName: 'Dr. Sameer Khan',
        updatedAt: `${addDays(TODAY_DATE, -1)}T11:45`,
        injuries: [],
        illness: {
          bodySystem: 'Respiratory',
          symptoms: ['Sore throat', 'Dry cough', 'Mild fever'],
          onsetDate: addDays(TODAY_DATE, -1),
          onsetTime: '06:30',
          mainComplaint: 'Sore throat, dry cough, and fatigue limiting exertion',
          history: 'New',
          likelyCause: 'Infection',
          painNow: 'Not assessed',
          workingImpression: {
            text: 'Acute viral upper respiratory tract infection',
            authorId: 'user-sameer',
            authorName: 'Dr. Sameer Khan',
            authorRole: 'Medic',
            updatedAt: `${addDays(TODAY_DATE, -1)}T11:45`,
          },
        },
        assessments: [
          {
            id: 'ass-diya-1',
            targetType: 'Illness',
            assessedAt: `${addDays(TODAY_DATE, -1)}T11:45`,
            authorId: 'user-sameer',
            authorName: 'Dr. Sameer Khan',
            authorRole: 'Medic',
            isDraft: false,
            signedAt: `${addDays(TODAY_DATE, -1)}T11:52`,
            addenda: [],
            athleteAccount: {
              symptoms: 'Scratchy throat, dry cough, restless sleep.',
              dailyAndSportEffect: 'Fatigued walking stairs; no chest pain or shortness of breath at rest.',
            },
            safety: {
              warningSigns: [],
              allergies: 'None known',
              relevantMedicines: 'Hydration & paracetamol PRN',
            },
            planText: 'Complete rest from training, monitor temperature twice daily, review tomorrow morning.',
          },
        ],
      },
      audit: [
        {
          id: 'aud-diya-1',
          timestamp: `${addDays(TODAY_DATE, -1)}T08:15`,
          actorId: 'user-vikram',
          actorName: 'Vikram Desai',
          actorRole: 'Coach',
          field: 'Availability',
          oldValue: 'Fit',
          newValue: 'Unfit',
          reason: 'Reported respiratory symptoms',
        },
      ],
    },

    // 10. Monitoring Case in 28-day Return Period (Meenakshi Iyer)
    {
      id: 'case-meenakshi',
      athleteId: 'ath-meenakshi',
      title: 'Left Patellar Tendinopathy (Monitoring)',
      neutralSummary: 'Fit · Monitoring period active',
      reasonCategory: 'Injury',
      bodyArea: 'Knee',
      side: 'Left',
      diagnosis: 'Left patellar tendinopathy (resolved)',
      priority: 'Routine',
      status: 'Monitoring',
      caseAvailability: 'Fit',
      reportedAt: `${addDays(TODAY_DATE, -29)}T09:00`,
      occurredAt: `${addDays(TODAY_DATE, -29)}T08:30`,
      reportedById: 'user-siddharth',
      reportedByName: 'Dr. Siddharth Nair',
      reportedByRole: 'Medic',
      observation: 'Anterior knee discomfort during lunge decelerations.',
      warningSigns: [],
      canTrainToday: 'Yes',
      onsetWhen: '29 days ago',
      onsetHow: 'Gradual anterior knee load',
      symptoms: ['Anterior knee soreness'],
      redFlags: [],
      athleteNote: '',
      assignedMedicId: 'user-siddharth',
      assignedPhysioId: 'user-arjun',
      careTeamPhysioIds: ['user-arjun'],
      lastClinicalActionAt: `${addDays(TODAY_DATE, -9)}T14:00`,
      nextReviewDate: addDays(TODAY_DATE, 5),
      medicalHold: false,
      isRecurrence: false,
      followUpDate: addDays(TODAY_DATE, 5),
      notes: [],
      measurements: [],
      tasks: [],
      files: [],
      caseFile: {
        status: 'Created',
        problemType: 'Injury',
        createdAt: `${addDays(TODAY_DATE, -28)}T10:00`,
        createdById: 'user-siddharth',
        createdByName: 'Dr. Siddharth Nair',
        updatedAt: `${addDays(TODAY_DATE, -9)}T14:00`,
        injuries: [
          {
            id: 'inj-meenakshi-1',
            number: 1,
            isPrimary: true,
            bodyArea: 'Knee',
            side: 'Left',
            injuryType: 'Tendon',
            onsetDate: addDays(TODAY_DATE, -29),
            mainComplaint: 'Anterior knee soreness during deep lunges',
            painNow: 0,
            history: 'New',
            confirmedDiagnosis: {
              id: 'diag-meenakshi-1',
              diagnosis: 'Left patellar tendinopathy (resolved)',
              authorId: 'user-siddharth',
              authorName: 'Dr. Siddharth Nair',
              authorRole: 'Medic',
              recordedAt: `${addDays(TODAY_DATE, -27)}T10:00`,
            },
          },
        ],
        assessments: [],
      },
      audit: [
        {
          id: 'aud-meenakshi-1',
          timestamp: `${addDays(TODAY_DATE, -29)}T09:00`,
          actorId: 'user-siddharth',
          actorName: 'Dr. Siddharth Nair',
          actorRole: 'Medic',
          field: 'Availability',
          oldValue: 'Fit',
          newValue: 'Restricted',
          reason: 'Anterior knee load management',
        },
        {
          id: 'aud-meenakshi-2',
          timestamp: `${addDays(TODAY_DATE, -9)}T14:00`,
          actorId: 'user-siddharth',
          actorName: 'Dr. Siddharth Nair',
          actorRole: 'Medic',
          field: 'Availability',
          oldValue: 'Restricted',
          newValue: 'Fit · Monitoring',
          reason: 'Full lunge load pain-free',
        },
      ],
    },

    // 11. Closed Case (Vikramaditya Rao)
    {
      id: 'case-closed',
      athleteId: 'ath-vikramaditya',
      title: 'Left Adductor Strain (Closed)',
      neutralSummary: 'Closed case',
      reasonCategory: 'Injury',
      bodyArea: 'Hip / Groin',
      side: 'Left',
      diagnosis: 'Left adductor longus Grade 1 strain',
      priority: 'Routine',
      status: 'Closed',
      caseAvailability: 'Fit',
      reportedAt: `${addDays(TODAY_DATE, -40)}T08:30`,
      occurredAt: `${addDays(TODAY_DATE, -40)}T08:15`,
      reportedById: 'user-vikram',
      reportedByName: 'Vikram Desai',
      reportedByRole: 'Coach',
      observation: 'Left groin tightness after slip on starting blocks.',
      warningSigns: [],
      canTrainToday: 'Yes',
      onsetWhen: '40 days ago',
      onsetHow: 'Block acceleration slip',
      symptoms: ['Groin tightness'],
      redFlags: [],
      athleteNote: '',
      assignedMedicId: 'user-siddharth',
      assignedPhysioId: 'user-arjun',
      careTeamPhysioIds: ['user-arjun'],
      lastClinicalActionAt: `${addDays(TODAY_DATE, -26)}T17:00`,
      medicalHold: false,
      isRecurrence: false,
      closedAt: `${addDays(TODAY_DATE, -26)}T17:00`,
      daysLost: 14,
      closureOutcome: 'Returned to full sprinting without restriction',
      notes: [],
      measurements: [],
      tasks: [],
      files: [],
      caseFile: {
        status: 'Created',
        problemType: 'Injury',
        createdAt: `${addDays(TODAY_DATE, -39)}T09:00`,
        createdById: 'user-siddharth',
        createdByName: 'Dr. Siddharth Nair',
        updatedAt: `${addDays(TODAY_DATE, -26)}T17:00`,
        injuries: [
          {
            id: 'inj-closed-1',
            number: 1,
            isPrimary: true,
            bodyArea: 'Hip or groin',
            side: 'Left',
            injuryType: 'Muscle',
            onsetDate: addDays(TODAY_DATE, -40),
            mainComplaint: 'Acute left adductor tightness from starting block slip',
            painNow: 0,
            history: 'New',
            confirmedDiagnosis: {
              id: 'diag-closed-1',
              diagnosis: 'Left adductor longus Grade 1 strain',
              authorId: 'user-siddharth',
              authorName: 'Dr. Siddharth Nair',
              authorRole: 'Medic',
              recordedAt: `${addDays(TODAY_DATE, -39)}T09:00`,
            },
          },
        ],
        assessments: [],
      },
      audit: [
        {
          id: 'aud-closed-1',
          timestamp: `${addDays(TODAY_DATE, -40)}T08:30`,
          actorId: 'user-vikram',
          actorName: 'Vikram Desai',
          actorRole: 'Coach',
          field: 'Availability',
          oldValue: 'Fit',
          newValue: 'Unfit',
          reason: 'Block slip groin pain',
        },
        {
          id: 'aud-closed-2',
          timestamp: `${addDays(TODAY_DATE, -26)}T17:00`,
          actorId: 'user-siddharth',
          actorName: 'Dr. Siddharth Nair',
          actorRole: 'Medic',
          field: 'Availability',
          oldValue: 'Unfit',
          newValue: 'Fit · Closed',
          reason: 'Returned to full sprinting without restriction',
        },
      ],
    },
  ];

  const acknowledgements: CoachAcknowledgement[] = [
    {
      id: 'ack-1',
      athleteId: 'ath-ananya',
      date: addDays(TODAY_DATE, -1),
      coachId: 'user-meera',
      coachName: 'Dr. Meera Rao',
      note: 'Discussed sleep debt from late flight; reduced afternoon multi-shuttle reps.',
      createdAt: `${addDays(TODAY_DATE, -1)}T10:15`,
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'notif-1',
      targetUserId: 'user-aarav',
      message: 'Your training status has been updated to Restricted with updated limits.',
      createdAt: `${addDays(TODAY_DATE, -5)}T17:05`,
      read: false,
    },
    {
      id: 'notif-2',
      targetUserId: 'user-ritu',
      message: 'Session attendance reminder: unmarked athletes remain on Football Morning Pitch.',
      createdAt: `${TODAY_DATE}T08:10`,
      read: false,
    },
    {
      id: 'notif-3',
      targetRole: 'Medic',
      message: 'New Urgent case reported for Rohan Nair awaiting review.',
      createdAt: `${TODAY_DATE}T07:41`,
      read: false,
    },
    {
      id: 'notif-4',
      targetRole: 'Team Manager',
      message: 'Shared venue notice: Gym has overlapping sessions today at 16:30.',
      createdAt: `${TODAY_DATE}T08:00`,
      read: false,
    },
  ];

  const performanceResults: PerformanceResult[] = [
    // Riya Menon (Badminton): Test + Competition + Psychology test
    { id: 'perf-1', athleteId: 'ath-riya', date: addDays(TODAY_DATE, -25), category: 'Test', metricName: 'CMJ Height', value: 38.4, unit: 'cm', note: 'Force plate baseline' },
    { id: 'perf-2', athleteId: 'ath-riya', date: addDays(TODAY_DATE, -12), category: 'Test', metricName: 'CMJ Height', value: 39.8, unit: 'cm', note: 'Mid-block re-test' },
    { id: 'perf-3', athleteId: 'ath-riya', date: addDays(TODAY_DATE, -3), category: 'Test', metricName: 'CMJ Height', value: 41.2, unit: 'cm', note: 'Personal best' },
    { id: 'perf-4', athleteId: 'ath-riya', date: addDays(TODAY_DATE, -8), category: 'Competition', metricName: 'National Ranking Win Rate', value: 78, unit: '%', note: 'Quarterfinal finish' },
    { id: 'perf-5', athleteId: 'ath-riya', date: addDays(TODAY_DATE, -4), category: 'Psychology', metricName: 'CSAI-2R Cognitive Confidence', value: 31, unit: 'pts', note: 'Pre-event self-confidence subscale', isPsychologyTest: true },
    // Aarav Singh (Football): Test + Psychology test
    { id: 'perf-6', athleteId: 'ath-aarav', date: addDays(TODAY_DATE, -24), category: 'Test', metricName: 'Yo-Yo IR1 Distance', value: 1840, unit: 'm', note: 'Pre-injury baseline' },
    { id: 'perf-7', athleteId: 'ath-aarav', date: addDays(TODAY_DATE, -10), category: 'Test', metricName: 'IMTP Peak Force', value: 2680, unit: 'N', note: 'Lower-body isometric check' },
    { id: 'perf-8', athleteId: 'ath-aarav', date: addDays(TODAY_DATE, -2), category: 'Test', metricName: 'IMTP Peak Force', value: 2810, unit: 'N', note: 'Asymmetry reduced to 6%' },
    { id: 'perf-9', athleteId: 'ath-aarav', date: addDays(TODAY_DATE, -5), category: 'Psychology', metricName: 'ACL-RSI Return Confidence', value: 74, unit: '%', note: 'Return-to-play readiness check', isPsychologyTest: true },
    // Devansh Kulkarni (Football)
    { id: 'perf-10', athleteId: 'ath-dev', date: addDays(TODAY_DATE, -20), category: 'Test', metricName: 'Yo-Yo IR1 Distance', value: 1960, unit: 'm' },
    { id: 'perf-11', athleteId: 'ath-dev', date: addDays(TODAY_DATE, -6), category: 'Test', metricName: 'Yo-Yo IR1 Distance', value: 2040, unit: 'm', note: 'Squad highest' },
    { id: 'perf-12', athleteId: 'ath-dev', date: addDays(TODAY_DATE, -14), category: 'Competition', metricName: 'Regional Friendly Minutes', value: 85, unit: 'min' },
    // Ananya Bose (Badminton)
    { id: 'perf-13', athleteId: 'ath-ananya', date: addDays(TODAY_DATE, -21), category: 'Test', metricName: 'Badminton Agility 5-0-5', value: 2.34, unit: 's' },
    { id: 'perf-14', athleteId: 'ath-ananya', date: addDays(TODAY_DATE, -5), category: 'Test', metricName: 'Badminton Agility 5-0-5', value: 2.28, unit: 's' },
    // Vikramaditya Rao & Kabir Deshmukh (Athletics)
    { id: 'perf-15', athleteId: 'ath-vikramaditya', date: addDays(TODAY_DATE, -22), category: 'Test', metricName: '30m Flying Sprint', value: 2.94, unit: 's' },
    { id: 'perf-16', athleteId: 'ath-vikramaditya', date: addDays(TODAY_DATE, -7), category: 'Test', metricName: '30m Flying Sprint', value: 2.89, unit: 's' },
    { id: 'perf-17', athleteId: 'ath-vikramaditya', date: addDays(TODAY_DATE, -11), category: 'Competition', metricName: 'State 100m Final', value: 10.48, unit: 's', note: '2nd place' },
    { id: 'perf-18', athleteId: 'ath-kabir', date: addDays(TODAY_DATE, -18), category: 'Test', metricName: '30m Flying Sprint', value: 3.02, unit: 's' },
  ];

  const settings: CentreSettings = {
    attendanceTargetPct: 85,
    needsAttentionPct: 75,
    morningCheckTime: '06:30',
    reminderOffsetHours: 2,
    closureDates: [],
    holidays: [
      { date: addDays(TODAY_DATE, 10), name: 'Centre Maintenance & Staff Development Day' },
    ],
    loadPlanLowerPct: 80,
    loadPlanUpperPct: 120,
  };

  const librarySeed = createLibrarySeedData(athletes, TODAY_DATE);
  const nutritionSeed = createNutritionSeedData(TODAY_DATE);

  return {
    users,
    rosters,
    venues,
    athletes,
    hooperEntries,
    programmes,
    sessions,
    cases,
    acknowledgements,
    notifications,
    settings,
    performanceResults,
    ...librarySeed,
    ...nutritionSeed,
  };
}
