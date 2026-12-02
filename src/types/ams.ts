export type Role =
  | 'Admin'
  | 'Coach'
  | 'S&C Coach'
  | 'Athlete'
  | 'Medic'
  | 'Physiotherapist'
  | 'Psychologist'
  | 'Team Manager'
  | 'Performance Analyst'
  | 'Biomechanist'
  | 'Nutritionist';

export type SessionLifecycle = 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';

export type SessionOutcome = 'Conducted' | 'Not Conducted';

export type NotConductedReason =
  | 'Holiday'
  | 'Weather'
  | 'Facility Unavailable'
  | 'Staff Unavailable'
  | 'Other';

export type SessionType =
  | 'Training'
  | 'Strength & Conditioning'
  | 'Recovery'
  | 'Psychology'
  | 'Competition/Match'
  | 'Assessment/Testing'
  | 'Meeting/Camp Admin';

export type AttendanceStatus =
  | 'Present'
  | 'Absent'
  | 'Leave'
  | 'Approved Leave'
  | 'Holiday'
  | 'In-Competition'
  | 'In-Recovery'
  | 'In S&C'
  | 'Unfit'
  | 'Not Marked';

export type AvailabilityStatus = 'Fit' | 'Restricted' | 'Unfit';

export type ReadinessStatus =
  | 'In range'
  | 'Deviating'
  | 'Marked deviation'
  | 'Insufficient data';

export type CaseStatus =
  | 'Awaiting review'
  | 'Under assessment'
  | 'Under treatment'
  | 'Monitoring'
  | 'Closed';

export type CasePriority = 'Urgent' | 'Routine';

export type ReportReasonCategory = 'Injury' | 'Illness' | 'Other';

export type BodyArea =
  | 'Head / Neck'
  | 'Shoulder'
  | 'Upper Back / Chest'
  | 'Elbow / Forearm'
  | 'Wrist / Hand'
  | 'Lower Back / Core'
  | 'Hip / Groin'
  | 'Thigh / Hamstring'
  | 'Knee'
  | 'Lower Leg / Calf'
  | 'Ankle / Foot'
  | 'Illness / Systemic';

export interface AuditEntry {
  id: string;
  timestamp: string; // ISO datetime string from demoClock
  actorId: string;
  actorName: string;
  actorRole: Role;
  field: string;
  oldValue: string;
  newValue: string;
  reason?: string;
}

export interface UserPerson {
  id: string;
  name: string;
  roles: Role[];
  title: string;
  rosterIds?: string[]; // coached or managed rosters
  athleteId?: string;
  onDuty?: boolean; // for Medics
  isPersona?: boolean;
}

export const ROSTER_SPORTS = [
  'Football',
  'Badminton',
  'Athletics',
  'Boxing',
  'Hockey',
  'Swimming',
  'Wrestling',
  'Kabaddi',
  'Weightlifting',
] as const;

export type RosterSport = (typeof ROSTER_SPORTS)[number];
export type Gender = 'Male' | 'Female';

export interface Roster {
  id: string;
  name: string;
  sport: RosterSport;
  gender: Gender;
  coachIds: string[];
  teamManagerIds: string[];
  athleteIds: string[];
  athleteRosterRankingEnabled?: boolean;
}

export interface Venue {
  id: string;
  name: string;
  centre?: string;
  notes?: string;
}

export interface OtherAvailabilityRecord {
  reason: string;
  occurredAt: string;
  reportedAt: string;
  reportedById: string;
  reportedByName: string;
  reportedByRole: Role;
  sourceSessionId?: string;
}

export interface AthleteSportDetail {
  sport: RosterSport;
  position?: string;
  weightClass?: string;
  level?: string;
}

export interface Athlete {
  id: string;
  name: string;
  age: number;
  dateOfBirth: string; // YYYY-MM-DD (full DOB shown only to Admin & own Athlete)
  gender: Gender;
  isMinor: boolean;
  sport: RosterSport;
  mainSport: RosterSport;
  sportDetails: AthleteSportDetail[];
  rosterId: string;
  primaryMedicId: string;
  availability: AvailabilityStatus;
  permittedActivities: string[];
  notAllowedActivities?: string[];
  competitionAllowed?: boolean;
  coachInstruction?: string;
  nextReviewDate?: string; // YYYY-MM-DD
  estimateStart?: string; // YYYY-MM-DD
  estimateEnd?: string; // YYYY-MM-DD
  otherAvailability?: OtherAvailabilityRecord | null;
  returnPeriodStartDate?: string | null; // YYYY-MM-DD
  returnPeriodDays?: number; // default 28
  guardianContact?: string;
  status?: 'Active' | 'Deactivated';
  photoUrl?: string;
}

export interface HooperEntry {
  id: string;
  athleteId: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // YYYY-MM-DDTHH:mm
  sleep: number; // 1-7 (higher is worse)
  stress: number; // 1-7
  fatigue: number; // 1-7
  soreness: number; // 1-7
  sleepHours?: number;
  painOrIllnessFlag?: boolean;
  caseCheckIn?: {
    feeling: 'Better' | 'Same' | 'Worse';
    painScore: number; // 0-10
    note: string;
  };
  audit: AuditEntry[];
}

export interface SubstituteAssignment {
  userId: string;
  role: Role;
  addedById: string;
  addedAt: string;
  reason: string;
}

export interface SessionAttendanceRecord {
  athleteId: string;
  status: AttendanceStatus;
  reason?: string;
  rpe?: number; // 1-10
  minutesOverride?: number;
  isGroupEffort?: boolean;
  markedById?: string;
  markedAt?: string;
  addedAfterStart?: boolean;
  addedAfterStartReason?: string;
  addedInError?: boolean;
  addedInErrorReason?: string;
  late?: boolean;
  leftEarly?: boolean;
  presentNote?: string;
  unfitDerived?: boolean;
  derivedFromCaseId?: string;
}

export interface TrainingSession {
  id: string;
  title: string;
  type: SessionType;
  programmeId: string;
  rosterId: string;
  rosterNameSnapshot?: string;
  athleteIds: string[]; // frozen snapshot when started or active roster list
  snapshotFrozen: boolean;
  availabilitySnapshot: Record<
    string,
    {
      status: AvailabilityStatus;
      permitted: string[];
      notAllowed?: string[];
      competitionAllowed?: boolean;
      coachInstruction?: string;
      reviewOverdue?: boolean;
    }
  >;
  venueId: string;
  supervisorId: string;
  supervisorIds: string[];
  supervisorRole: Role;
  substitutes?: SubstituteAssignment[];
  createdById: string;
  createdByRole: Role;
  isPrivate: boolean;
  collectLoad?: boolean;
  plannedEffort?: number; // 1-10 optional at scheduling
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  explicitState?: 'Cancelled' | 'Completed';
  outcome?: SessionOutcome;
  notConductedReason?: NotConductedReason;
  notConductedNote?: string;
  notes: string;
  attendance: Record<string, SessionAttendanceRecord>;
  isReconstructed?: boolean;
  reconstructedReason?: string;
  nudgeSentAt?: string;
  recurrenceGroupId?: string;
  sessionTests?: SessionTestConfig[];
  audit: AuditEntry[];
}

export interface PerformanceResult {
  id: string;
  athleteId: string;
  date: string; // YYYY-MM-DD
  category: 'Test' | 'Competition' | 'Psychology';
  metricName: string;
  value: number;
  unit: string;
  note?: string;
  isPsychologyTest?: boolean;
}

export interface ProgrammePhase {
  id: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  focus: string;
  color: string;
}

export interface Programme {
  id: string;
  name: string;
  sport: RosterSport;
  status: 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';
  ownerId: string;
  ownerRole: Role;
  collaboratorIds: string[];
  rosterIds: string[];
  individualAthleteIds: string[];
  startDate: string;
  endDate: string;
  schedulePattern: string;
  phases: ProgrammePhase[];
  summary?: string;
  audit: AuditEntry[];
}

export interface ClinicalNote {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: Role;
  createdAt: string;
  signedAt?: string;
  isDraft: boolean;
  enteredInError?: boolean;
  errorReason?: string;
  template: 'SOAP' | 'Progress' | 'Functional';
  subjective?: string;
  objective?: string;
  assessment?: string;
  plan?: string;
  bodyText: string;
  addenda: Array<{
    id: string;
    authorName: string;
    createdAt: string;
    text: string;
  }>;
}

export interface ReturnPlanStage {
  stageNumber: number;
  name: string;
  mappedAvailability: AvailabilityStatus;
  permittedActivities: string[];
  competitionAllowed: boolean;
  criteria: Array<{
    id: string;
    text: string;
    completed: boolean;
    completedBy?: string;
    completedAt?: string;
  }>;
}

export interface StageProposal {
  id: string;
  proposedById: string;
  proposedByName: string;
  proposedAt: string;
  fromStage: number;
  toStage: number;
  rationale: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  decidedBy?: string;
  decidedAt?: string;
  decisionReason?: string;
}

export interface ClinicianConcern {
  id: string;
  recordedById: string;
  recordedByName: string;
  recordedAt: string;
  targetDecision: string;
  note: string;
  acknowledgedByMedic?: boolean;
}

export interface ReturnPlan {
  id: string;
  templateLabel: string;
  currentStageNumber: number;
  stages: ReturnPlanStage[];
  reviewDate: string; // YYYY-MM-DD
  onHold: boolean;
  holdReason?: string;
  stageHistory: Array<{
    id: string;
    date: string;
    action: 'Started' | 'Advanced' | 'Held' | 'Stepped Back' | 'Completed';
    fromStage?: number;
    toStage?: number;
    actorName: string;
    reason: string;
  }>;
  proposals: StageProposal[];
  concerns: ClinicianConcern[];
}

export interface CaseLimits {
  permittedActivities: string[];
  notAllowedActivities: string[];
  competitionAllowed: boolean;
  coachInstruction: string;
}

export interface CaseReportEntry {
  id: string;
  reportedAt: string;
  reportedById: string;
  reportedByName: string;
  reportedByRole: Role;
  reasonCategory: 'Injury' | 'Illness';
  occurredAt: string;
  observation: string;
  warningSigns: string[];
  sourceSessionId?: string;
  sourceSessionIsPrivate?: boolean;
  tookPartInSession?: boolean;
  timeStopped?: string;
}

export interface CaseAffectedAttendance {
  sessionId: string;
  athleteId: string;
  kind: 'UnfitDerived' | 'LeftEarly';
  previousStatus: AttendanceStatus;
  previousMinutes?: number;
}

export type BodyAreaFine =
  | 'Head'
  | 'Neck'
  | 'Shoulder'
  | 'Upper arm'
  | 'Elbow'
  | 'Forearm'
  | 'Wrist'
  | 'Hand'
  | 'Chest'
  | 'Upper back'
  | 'Lower back or pelvis'
  | 'Abdomen'
  | 'Hip or groin'
  | 'Thigh'
  | 'Knee'
  | 'Lower leg'
  | 'Ankle'
  | 'Foot'
  | 'Unspecified';

export type BodySide = 'Left' | 'Right' | 'Both' | 'Midline';

export type InjuryType =
  | 'Muscle'
  | 'Tendon'
  | 'Joint or ligament'
  | 'Fracture'
  | 'Bone stress'
  | 'Cartilage'
  | 'Brain or spinal cord'
  | 'Nerve'
  | 'Bruise'
  | 'Skin wound'
  | 'Other'
  | 'Not yet known';

export type ProblemHistory =
  | 'New'
  | 'Repeat after full recovery'
  | 'Flare-up before full recovery'
  | 'Related later problem'
  | 'Unknown';

export type IllnessBodySystem =
  | 'Cardiovascular'
  | 'Skin'
  | 'Dental'
  | 'Hormonal'
  | 'Digestive'
  | 'Urinary or genital'
  | 'Blood'
  | 'Musculoskeletal'
  | 'Neurological'
  | 'Eye'
  | 'Ear'
  | 'Mental health'
  | 'Respiratory'
  | 'Heat or temperature'
  | 'Multiple'
  | 'Unknown';

export type IllnessLikelyCause =
  | 'Allergic'
  | 'Environmental'
  | 'Immune or inflammatory'
  | 'Infection'
  | 'Growth or tumour'
  | 'Metabolic or nutrition'
  | 'Clotting or bleeding'
  | 'Long-term condition'
  | 'Developmental'
  | 'Drug or poisoning'
  | 'Multiple'
  | 'Not yet known';

export type PainValue = number | 'Not assessed';

export type CaseFileStatus = 'Not started' | 'Draft' | 'Created';

export interface BodyMapPin {
  view: 'front' | 'back';
  x: number; // 0-100 percentage
  y: number; // 0-100 percentage
}

export interface WorkingImpressionRecord {
  text: string;
  authorId: string;
  authorName: string;
  authorRole: Role;
  updatedAt: string;
}

export interface ConfirmedDiagnosisRecord {
  id: string;
  diagnosis: string;
  code?: string;
  authorId: string;
  authorName: string;
  authorRole: Role;
  recordedAt: string;
  reason?: string;
}

export interface CaseInjuryItem {
  id: string;
  number: number;
  isPrimary: boolean;
  bodyArea: BodyAreaFine;
  side: BodySide;
  pin?: BodyMapPin;
  exactLocationNote?: string;
  injuryType: InjuryType;
  onsetDate: string; // YYYY-MM-DD
  onsetTime?: string; // HH:mm
  mainComplaint: string;
  painNow?: PainValue; // undefined while user has not selected anything yet in draft
  history: ProblemHistory;
  relatedCaseId?: string;
  findings?: string;
  workingImpression?: WorkingImpressionRecord;
  confirmedDiagnosis?: ConfirmedDiagnosisRecord;
  confirmedDiagnosisHistory?: ConfirmedDiagnosisRecord[];
  removed?: boolean;
  removedReason?: string;
  removedBy?: string;
  removedAt?: string;
}

export interface CaseIllnessRecord {
  bodySystem: IllnessBodySystem;
  symptoms: string[];
  onsetDate: string; // YYYY-MM-DD
  onsetTime?: string; // HH:mm
  mainComplaint: string;
  history: ProblemHistory;
  relatedCaseId?: string;
  likelyCause: IllnessLikelyCause;
  painNow?: PainValue;
  workingImpression?: WorkingImpressionRecord;
  confirmedDiagnosis?: ConfirmedDiagnosisRecord;
  confirmedDiagnosisHistory?: ConfirmedDiagnosisRecord[];
}

export type AssessmentMechanism = 'Single event' | 'Repeated stress' | 'Both' | 'Unknown';
export type AssessmentSymptomOnset = 'Sudden' | 'Gradual';
export type AssessmentActivity =
  | 'Warm-up'
  | 'Training'
  | 'Competition'
  | 'Conditioning'
  | 'Daily life'
  | 'Other'
  | 'Unknown';
export type AssessmentContactType =
  | 'None'
  | 'Indirect through a person'
  | 'Indirect through an object'
  | 'Direct with a person'
  | 'Direct with an object'
  | 'Unknown';

export interface CaseAssessmentNamedTest {
  id: string;
  name: string;
  affectedResult: string;
  otherResult?: string;
}

export interface CaseAssessment {
  id: string;
  targetType: 'Injury' | 'Illness';
  targetInjuryId?: string;
  assessedAt: string; // ISO datetime
  authorId: string;
  authorName: string;
  authorRole: Role;
  isDraft: boolean;
  signedAt?: string;
  enteredInError?: boolean;
  errorReason?: string;
  addenda: Array<{
    id: string;
    authorName: string;
    createdAt: string;
    text: string;
  }>;
  howItHappened?: {
    mechanism?: AssessmentMechanism;
    symptomOnset?: AssessmentSymptomOnset;
    activity?: AssessmentActivity;
    setting?: string;
  };
  contact?: AssessmentContactType;
  pain?: {
    now?: PainValue;
    atRest?: PainValue;
    duringMovement?: PainValue;
    worst24h?: PainValue;
    painType?: string;
    whatWorsens?: string;
    whatEases?: string;
  };
  athleteAccount?: {
    symptoms?: string;
    dailyAndSportEffect?: string;
    previousTreatment?: string;
  };
  examination?: {
    swelling?: string;
    bruising?: string;
    movementAffected?: string;
    movementOther?: string;
    strengthAffected?: string;
    strengthOther?: string;
    weightBearing?: string;
    functionAffected?: string;
    functionOther?: string;
    namedTests?: CaseAssessmentNamedTest[];
  };
  safety?: {
    warningSigns?: string[];
    allergies?: string;
    relevantMedicines?: string;
    medicalHistory?: string;
  };
  evidenceFileIds?: string[];
  planText?: string;
}

export interface CaseFileRecord {
  status: 'Draft' | 'Created';
  draftStep?: 1 | 2 | 3;
  problemType: 'Injury' | 'Illness';
  problemTypeChangedReason?: string;
  injuries: CaseInjuryItem[];
  illness?: CaseIllnessRecord;
  clinicalSeverityNote?: string;
  assessments: CaseAssessment[];
  createdAt?: string;
  createdById?: string;
  createdByName?: string;
  updatedAt: string;
}

export interface MedicalCase {
  id: string;
  athleteId: string;
  title: string; // Clinical summary (Medic/care team only)
  neutralSummary: string; // Safe wording (no observation, reasonCategory, bodyArea, diagnosis)
  reasonCategory: 'Injury' | 'Illness';
  bodyArea?: BodyArea;
  side?: 'Left' | 'Right' | 'Central' | 'N/A';
  diagnosis?: string;
  priority: CasePriority;
  status: CaseStatus;
  caseAvailability?: AvailabilityStatus; // Availability driven by this case while open
  reportedAt: string; // ISO
  occurredAt: string; // ISO
  reportedById: string;
  reportedByName: string;
  reportedByRole: Role;
  observation: string; // "What did you see or hear?" (Medic/care team only)
  warningSigns: string[]; // Urgent warning-sign checklist ticks
  isHeadKnock?: boolean;
  canTrainToday?: 'No' | 'With limits' | 'Yes';
  onsetWhen?: string;
  onsetHow?: string;
  symptoms: string[];
  redFlags: string[];
  athleteNote: string;
  photoAttached?: {
    filename: string;
    status: 'Pending review' | 'Reviewed';
  };
  assignedMedicId?: string;
  assignedPhysioId?: string;
  careTeamPhysioIds?: string[];
  lastClinicalActionAt: string; // ISO
  nextReviewDate?: string; // YYYY-MM-DD
  estimateStart?: string; // YYYY-MM-DD
  estimateEnd?: string; // YYYY-MM-DD
  limits?: CaseLimits;
  reports?: CaseReportEntry[];
  affectedAttendance?: CaseAffectedAttendance[];
  reportedInError?: boolean;
  reportedInErrorReason?: string;
  reportedInErrorBy?: string;
  reportedInErrorAt?: string;
  athleteRequestedReturn?: boolean;
  athleteRequestedReturnAt?: string;
  athleteNotReadyNote?: string;
  reviewRequestedByCoach?: boolean;
  reviewRequestReason?: string;
  medicalHold: boolean;
  isRecurrence: boolean;
  recurrenceOfCaseId?: string;
  followUpDate?: string; // YYYY-MM-DD
  notes: ClinicalNote[];
  measurements: Array<{
    id: string;
    date: string;
    label: string;
    value: string;
    recordedBy: string;
  }>;
  tasks: Array<{
    id: string;
    text: string;
    assigneeName: string;
    dueDate: string;
    done: boolean;
  }>;
  files: Array<{
    id: string;
    name: string;
    type: string;
    uploadedAt: string;
    status: 'Pending review' | 'Reviewed';
  }>;
  caseFile?: CaseFileRecord;
  athleteReleaseSummary?: string;
  releasedToAthleteAt?: string;
  closedAt?: string;
  daysLost?: number;
  closureOutcome?: string;
  returnPlan?: ReturnPlan;
  audit: AuditEntry[];
}

export interface CoachAcknowledgement {
  id: string;
  athleteId: string;
  date: string; // YYYY-MM-DD
  coachId: string;
  coachName: string;
  note: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  targetUserId?: string;
  targetRole?: Role;
  message: string; // Strictly neutral wording, NEVER any medical or private session detail
  createdAt: string;
  read: boolean;
  linkView?: string;
  sessionId?: string;
  reminderKey?: string;
}

export interface CentreSettings {
  attendanceTargetPct: number;
  needsAttentionPct: number;
  morningCheckTime: string; // "06:30"
  reminderOffsetHours: number; // 2
  closureDates: string[]; // YYYY-MM-DD
  holidays: Array<{ date: string; name: string }>;
  loadPlanLowerPct: number;
  loadPlanUpperPct: number;
  loadPlanRangeUpdatedBy?: string;
  loadPlanRangeUpdatedAt?: string;
}

// =========================
// Sports Science Library (Stage 1)
// =========================

export const LIBRARY_TEST_TYPES = [
  'Time',
  'Distance or height',
  'Count',
  'Load',
  'Score',
  'Rating',
  'Body measure',
] as const;

export type LibraryTestType = (typeof LIBRARY_TEST_TYPES)[number];

export const LIBRARY_TEST_DOMAINS = [
  'Strength & Power',
  'Speed & Agility',
  'Endurance',
  'Flexibility & Mobility',
  'Body composition',
  'Psychology & Cognition',
  'Sport-specific skill',
  'Nutrition & Hydration',
] as const;

export type LibraryTestDomain = (typeof LIBRARY_TEST_DOMAINS)[number];

export type LibraryTestDirection = 'Higher is better' | 'Lower is better' | 'No direction';
export type LibraryCountingRule = 'Best' | 'Last' | 'Average' | 'Median' | 'Sum';
export type LibraryTestOrigin = 'Built-in' | 'Template' | 'Custom';
export type LibraryTestState = 'Draft' | 'Validated' | 'Ready' | 'Disabled';
export type LibraryBodyMeasureMethod =
  | 'DEXA'
  | 'Skinfolds'
  | 'BIA'
  | 'Stadiometer / Scale'
  | 'Tape measure';

export interface LibraryRatingCriterion {
  id: string;
  name: string;
  lowestDesc: string;
  middleDesc: string;
  highestDesc: string;
}

export interface LibraryRatingConfig {
  levels: number; // whole number 3..10
  criteria: LibraryRatingCriterion[]; // 1..20
}

export interface LibraryExtraMeasure {
  id: string;
  name: string;
  unit: string;
  direction: LibraryTestDirection;
  validMin?: number;
  validMax?: number;
  decimals: number;
}

export interface LibraryTest {
  id: string;
  name: string;
  origin: LibraryTestOrigin;
  isTemplate: boolean;
  copiedFromId?: string;
  copiedFromName?: string;
  type: LibraryTestType;
  quality: string; // physical / performance quality (e.g. Lower-body power, Sprint speed)
  domain: LibraryTestDomain;
  sports: RosterSport[]; // empty => all sports / general
  unit: string;
  direction: LibraryTestDirection;
  validMin?: number;
  validMax?: number;
  decimals: 0 | 1 | 2 | 3;
  attempts: number; // 1..20
  systemDefaultAttemptsRule?: boolean;
  countingRule: LibraryCountingRule;
  instructions: string; // e.g. 'Content not yet written' for built-ins
  sourceLabel?: string; // e.g. 'Fit India' for built-in defaults
  methodBrief?: string;
  negAllowed?: boolean;
  minSecEntry?: boolean;
  anthropometryGroup?: 'Body size' | 'Skinfolds' | 'Girths' | 'Breadths';
  bodyMeasureMethod?: LibraryBodyMeasureMethod;
  ratingConfig?: LibraryRatingConfig;
  mainMeasureName?: string;
  extraMeasures: LibraryExtraMeasure[];
  sides: 'None' | 'Left & Right';
  calculationType: 'None' | 'Sum' | 'Waist-to-hip ratio' | 'Fat mass & FFM';
  protocol?: string;
  safety?: string;
  equipment?: string;
  conditions?: string;
  ageMin?: number;
  ageMax?: number;
  state: LibraryTestState;
  enabled: boolean; // used for built-in toggle in Settings
  draftStep?: 1 | 2 | 3 | 4 | 5;
  collaboratorIds: string[];
  validatorId?: string;
  validatedById?: string;
  validatedByName?: string;
  validatedAt?: string;
  selfValidated?: boolean;
  hasResults?: boolean;
  version: number;
  previousVersionId?: string;
  comparableToPrev?: boolean;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  audit: AuditEntry[];
}

export interface LibraryBatteryTestItem {
  testId: string;
  station?: string;
  note?: string;
  eitherOfGroup?: string; // e.g. 'Endurance choice'
}

export interface LibraryBatteryVariant {
  id: string;
  label: string;
  gender: 'Male' | 'Female' | 'Any';
  ageMin: number;
  ageMax: number;
  testIds: string[];
  eitherOfGroup?: string;
}

export interface LibraryBattery {
  id: string;
  name: string;
  origin: 'Built-in' | 'Custom';
  description?: string;
  sports: RosterSport[];
  intendedGroup?: string;
  ageMin?: number;
  ageMax?: number;
  state: 'Draft' | 'Ready';
  inactive?: boolean;
  draftStep?: 1 | 2 | 3 | 4;
  tests: LibraryBatteryTestItem[];
  variants: LibraryBatteryVariant[];
  overallRanking: {
    enabled: boolean;
    weights: Record<string, number>; // testId -> % weight summing to 100
    measureByTest?: Record<string, string>; // testId -> 'main' | 'left' | 'right' | extraMeasureId
  };
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  audit: AuditEntry[];
}

export type BenchmarkForm = 'Cut-off' | 'Bands' | 'Target range';
export type BenchmarkState = 'Draft' | 'In review' | 'Approved';

export interface BenchmarkBand {
  label: string;
  order?: number; // 1 = lowest level
  min?: number;
  max?: number;
  minInclusive?: boolean; // default true
  maxInclusive?: boolean; // default true
}

export interface BenchmarkRow {
  id: string;
  sport: RosterSport | 'All sports';
  event?: string;
  gender: 'Male' | 'Female' | 'Any';
  ageMin: number;
  ageMax: number;
  weightClass?: string;
  level?: string;
  cutoffDirection?: 'At least' | 'At most';
  cutoffValue?: number;
  targetMin?: number;
  targetMax?: number;
  bands?: BenchmarkBand[];
}

export interface LibraryBenchmark {
  id: string;
  name: string;
  testId: string;
  measureKey: string; // 'main' or extraMeasure.id
  criterionId?: string; // for Rating tests (per criterion or 'overall-avg')
  source: string;
  form: BenchmarkForm;
  cutoffDirection?: 'At least' | 'At most';
  state: BenchmarkState;
  isMain: boolean;
  hiddenFromAthletes: boolean;
  effectiveFrom?: string; // YYYY-MM-DD
  effectiveTo?: string; // YYYY-MM-DD
  purpose?: string;
  ageRule?: string;
  draftStep?: 1 | 2 | 3 | 4;
  rows: BenchmarkRow[];
  createdById: string;
  createdByName: string;
  createdAt: string;
  approvedById?: string;
  approvedByName?: string;
  approvedAt?: string;
  updatedAt: string;
  audit: AuditEntry[];
}

export interface LibraryAgeGroup {
  id: string;
  name: string;
  ageMin: number;
  ageMax: number;
}

export interface LibraryUnusualLimit {
  testId: string;
  minLimit?: number;
  maxLimit?: number;
  maxDelta?: number;
  updatedByName: string;
  updatedAt: string;
}

export interface LibraryTypicalError {
  testId: string;
  value: number;
  unit: string;
  source: string;
  updatedByName: string;
  updatedAt: string;
}

export interface LibrarySettings {
  ageGroups: LibraryAgeGroup[];
  unusualLimits: Record<string, LibraryUnusualLimit>;
  typicalErrors: Record<string, LibraryTypicalError>;
  checklistDoneIds: string[];
}

// =========================
// Sports Science Library (Stage 2: Run testing)
// =========================

export type TestingRoundPurpose =
  | 'Baseline'
  | 'Mid-block'
  | 'Pre-camp'
  | 'Camp check'
  | 'Post-injury screen'
  | 'Periodic'
  | 'Other';
export type TestingRoundState = 'Draft' | 'Open' | 'Closed';

export interface TestingRound {
  id: string;
  name: string;
  purpose: TestingRoundPurpose;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  leadId: string;
  leadName: string;
  athleteIds: string[];
  testIds: string[]; // Ready test IDs
  isBaseline: boolean;
  state: TestingRoundState;
  excused: Record<string, string>; // key `${athleteId}::${testId}` -> reason
  closedAt?: string;
  closedById?: string;
  closedByName?: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  audit: AuditEntry[];
}

export interface SessionTestRoundLink {
  roundId?: string;
  removed?: boolean;
  reason?: string;
  removedReason?: string;
}

export interface SessionTestConfig {
  id: string;
  testId: string;
  testVersion?: number;
  batteryId?: string;
  order: number;
  roundLink?: SessionTestRoundLink;
}

export type NotTestedReason =
  | 'Absent'
  | 'Not available to test'
  | 'Declined'
  | 'Pain or discomfort'
  | 'Equipment'
  | 'Time'
  | 'Other';

export const NOT_TESTED_REASONS: NotTestedReason[] = [
  'Absent',
  'Not available to test',
  'Declined',
  'Pain or discomfort',
  'Equipment',
  'Time',
  'Other',
];

export interface ResultTrial {
  trialIndex: number; // 1..N
  value?: number;
  leftValue?: number;
  rightValue?: number;
  minPart?: number;
  secPart?: number;
  invalid?: boolean;
  invalidReason?: string;
}

export type TestResultState = 'Draft' | 'Submitted' | 'Published' | 'Void' | 'Removed';

export interface TestResult {
  id: string;
  sessionId?: string;
  roundId?: string;
  batchId?: string;
  importBatchId?: string;
  origin: 'Session' | 'Imported';
  athleteId: string;
  testId: string;
  testVersion: number;
  state: TestResultState;
  isHeld?: boolean;
  heldReason?: string;
  unusualFlagged?: boolean;
  unusualDecision?: 'Corrected' | 'Kept' | 'Keep value';
  trials: ResultTrial[];
  finalValue?: number;
  leftFinal?: number;
  rightFinal?: number;
  extraMeasureValues?: Record<string, number>;
  ratingCriteriaValues?: Record<string, number>;
  ratingLevel?: number;
  conditions?: Record<string, string>;
  method?: string;
  performedDate?: string; // YYYY-MM-DD
  performedTime?: string; // HH:mm
  endedEarly?: boolean;
  atMaximum?: boolean;
  notTestedReason?: NotTestedReason;
  comment?: string;
  sportUsed?: RosterSport;
  benchmarkIdUsed?: string;
  benchmarkLevel?: string;
  bodyMassSnapshotKg?: number | null;
  bodyMassSnapshotNote?: string;
  supersededById?: string; // set on original when corrected
  correctedFromId?: string;
  correctionReason?: string;
  voidReason?: string;
  restrictedReason?: string;
  restrictedById?: string;
  restrictedByName?: string;
  restrictedAt?: string;
  recordedById: string;
  recordedByName: string;
  recordedAt: string;
  submittedById?: string;
  submittedAt?: string;
  publishedById?: string;
  publishedByName?: string;
  publishedAt?: string;
  audit: AuditEntry[];
}

export interface LateEntryRequest {
  id: string;
  sessionId: string;
  testId: string;
  requestedById: string;
  requestedByName: string;
  requestedAt: string;
  reason: string;
  evidenceNote?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  decidedById?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionReason?: string;
  createdAt?: string;
}

export interface PostWindowCorrectionRequest {
  id: string;
  resultId: string;
  sessionId?: string;
  athleteId?: string;
  testId?: string;
  requestedById: string;
  requestedByName: string;
  requestedAt: string;
  reason: string;
  proposedFinalValue?: number;
  proposedTrials?: ResultTrial[];
  proposedNotTestedReason?: NotTestedReason;
  proposedComment?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  decidedById?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionReason?: string;
  createdAt?: string;
}

export interface ImportBatch {
  id: string;
  importedAt: string;
  importedById: string;
  importedByName: string;
  fileName: string;
  resultIds: string[];
  rowCount?: number;
  undone?: boolean;
  undoneReason?: string;
  undoneAt?: string;
  undoneByName?: string;
}

// ============================================================================
// NUTRITION STAGE 1 TYPES
// ============================================================================

export type NutritionRequestReason =
  | 'Food allergy or intolerance'
  | 'Vegetarian or special diet'
  | 'Low energy or tiredness'
  | 'Competition or travel'
  | 'Injury or recovery'
  | 'Growth'
  | 'Other';

export const NUTRITION_REQUEST_REASONS: NutritionRequestReason[] = [
  'Food allergy or intolerance',
  'Vegetarian or special diet',
  'Low energy or tiredness',
  'Competition or travel',
  'Injury or recovery',
  'Growth',
  'Other',
];

export type NutritionRequestStatus =
  | 'Waiting'
  | 'Assigned'
  | 'Not taken forward'
  | 'Already covered';

export interface NutritionSupportRequest {
  id: string;
  athleteId: string;
  requestedById: string;
  requestedByName: string;
  requestedByRole: 'Athlete' | 'Coach';
  reason: NutritionRequestReason;
  note?: string; // max 200 chars, non-medical
  createdAt: string; // YYYY-MM-DDTHH:mm
  status: NutritionRequestStatus;
  decidedAt?: string;
  decidedById?: string;
  decidedByName?: string;
  notTakenForwardReason?: string;
  assignmentId?: string;
  // When Coach submits a request, Athlete receives a neutral prompt before consent/sharing
  athleteAgreementStatus?: 'Pending' | 'Agreed' | 'Declined';
  athleteAgreementAt?: string;
}

export interface NutritionAssignment {
  id: string;
  targetType: 'Athlete' | 'Roster';
  athleteId?: string; // when targetType === 'Athlete'
  rosterId?: string; // when targetType === 'Roster'
  // Explicit snapshot of covered members for roster assignments so new roster joiners are NOT silently added
  coveredAthleteIds: string[];
  nutritionistId: string;
  assignedById: string;
  assignedByName: string;
  assignedAt: string; // YYYY-MM-DDTHH:mm
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (required)
  endedEarlyAt?: string;
}

export interface NutritionRosterJoinPrompt {
  id: string;
  assignmentId: string;
  rosterId: string;
  athleteId: string;
  createdAt: string;
  status: 'Pending' | 'Added' | 'Not now';
  decidedAt?: string;
  decidedByName?: string;
}

export type NutritionConsentChoice =
  | 'Pending'
  | 'Accepted'
  | 'Not now'
  | 'Withdrawn';

export interface NutritionConsentRecord {
  athleteId: string;
  choice: NutritionConsentChoice;
  // Set when guardian consent is recorded by Admin for an under-18 athlete
  guardianConsent?: {
    date: string; // YYYY-MM-DD
    givenBy: string;
    reference: string;
    recordedById: string;
    recordedByName: string;
    recordedAt: string;
    recordedWhileUnder18: boolean;
  };
  acceptedAt?: string;
  acceptedByUnder18Guardian?: boolean;
  withdrawnAt?: string;
  // If athlete turned 18 after guardian consent, adult re-consent is required
  turned18ReconsentPending?: boolean;
  coachViewEnabled: boolean; // default true in Stage 1 (Stage 3 admin toggle)
}

export type FoodPreferenceOption =
  | 'Veg'
  | 'Egg'
  | 'Non-veg'
  | 'Vegan'
  | 'Jain'
  | 'Other';

export const FOOD_PREFERENCE_OPTIONS: FoodPreferenceOption[] = [
  'Veg',
  'Egg',
  'Non-veg',
  'Vegan',
  'Jain',
  'Other',
];

export type AllergenOption =
  | 'Peanut'
  | 'Tree nut'
  | 'Milk'
  | 'Egg'
  | 'Gluten'
  | 'Soy'
  | 'Fish'
  | 'Shellfish'
  | 'Sesame'
  | 'Other';

export const ALLERGEN_OPTIONS: AllergenOption[] = [
  'Peanut',
  'Tree nut',
  'Milk',
  'Egg',
  'Gluten',
  'Soy',
  'Fish',
  'Shellfish',
  'Sesame',
  'Other',
];

export type AllergySeverity = 'Mild' | 'Moderate' | 'Severe';

export interface NutritionAllergyRow {
  id: string;
  allergen: AllergenOption;
  otherAllergen?: string;
  severity: AllergySeverity;
  note?: string;
}

export interface NutritionSupplementRow {
  id: string;
  what: string;
  whoAdvised: string;
  note?: string;
}

export interface NutritionFieldAttribution {
  enteredById: string;
  enteredByName: string;
  enteredByRole: Role;
  enteredAt: string;
}

export interface NutritionStarterForm {
  athleteId: string;
  status: 'Not started' | 'Draft' | 'Submitted';
  currentStep: number; // 1..6
  lastSavedAt?: string;
  submittedAt?: string;
  // Stage 2 flag: once a Nutrition check-up is opened, athlete edits lock ("Changes go through your nutritionist.")
  checkupOpened: boolean;

  foodPreference?: FoodPreferenceOption;
  foodPreferenceOther?: string;
  foodPreferenceAttr?: NutritionFieldAttribution;

  noKnownAllergies: boolean;
  allergies: NutritionAllergyRow[];
  allergiesAttr?: NutritionFieldAttribution;
  allergiesConfirmed?: {
    confirmedDate: string;
    confirmedById: string;
    confirmedByName: string;
    confirmedAt: string;
  };

  foodsToAvoid: string;
  foodsToAvoidAttr?: NutritionFieldAttribution;

  dailyRoutine: string;
  mealTimes: string;
  routineAttr?: NutritionFieldAttribution;

  noSupplementsTaken: boolean;
  supplements: NutritionSupplementRow[];
  supplementsAttr?: NutritionFieldAttribution;
}

export interface NutritionAccessLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  athleteId?: string;
  action: string;
  timestamp: string;
}

// ============================================================================
// NUTRITION STAGE 2 TYPES
// ============================================================================

export type NutritionCheckupType =
  | 'Intake'
  | 'Follow-up'
  | 'Pre-competition'
  | 'Injury or recovery'
  | 'Annual review';

export const NUTRITION_CHECKUP_TYPES: NutritionCheckupType[] = [
  'Intake',
  'Follow-up',
  'Pre-competition',
  'Injury or recovery',
  'Annual review',
];

export type NutritionReadinessStage =
  | 'Not thinking about it'
  | 'Thinking'
  | 'Ready'
  | 'Doing it';

export const NUTRITION_READINESS_STAGES: NutritionReadinessStage[] = [
  'Not thinking about it',
  'Thinking',
  'Ready',
  'Doing it',
];

export interface NutritionRecallRow {
  id: string;
  time: string;
  whatEaten: string;
  howMuch: string;
}

export interface NutritionCheckupGoal {
  id: string;
  description: string;
  measure: string;
  targetDate: string; // YYYY-MM-DD
}

export interface NutritionProblemStatement {
  what: string;
  becauseOf: string;
  shownBy: string;
}

export interface NutritionCheckup {
  id: string;
  athleteId: string;
  formVersionLabel: 'Check-up form v1';
  versionNumber: number;
  type: NutritionCheckupType;
  status: 'Draft' | 'Submitted';
  currentStep: number; // 1..7 (A Body..Output)
  createdAt: string;
  lastSavedAt: string;
  submittedAt?: string;
  createdById: string;
  createdByName: string;

  // B. Clinical (Nutritionist's own notes; no labs)
  clinical: {
    tiredness: boolean;
    frequentIllness: boolean;
    stomachIssues: boolean;
    appetite: boolean;
    note: string;
  };

  // C. Diet (24-hour recall)
  diet: {
    recallRows: NutritionRecallRow[];
    skippedMeals: string;
    fluids: string;
  };

  // D. Training and recovery
  trainingRecovery: {
    dayTypes: string;
    heatExposure: string;
    fuellingAroundTraining: string;
  };

  // E. Environment
  environment: {
    foodAccess: string;
    whoCooks: string;
    homeOrHostelFood: string;
    cost: string;
    travel: string;
  };

  // F. Behaviour
  behaviour: {
    readinessToChange: NutritionReadinessStage | '';
    concerns: string;
  };

  // Output (no referral field)
  output: {
    findings: string;
    problemStatement: NutritionProblemStatement;
    goals: NutritionCheckupGoal[];
    reviewDate: string; // ordinary date field YYYY-MM-DD
  };
}

export type NutritionReviewPromptType =
  | 'New allergy or conflict'
  | 'Weight change beyond your limit'
  | 'Repeated Missed or no data'
  | 'Athlete reported a concern'
  | 'New injury or Unfit'
  | 'Review date passed';

export interface NutritionWeightLimitSetting {
  athleteId: string;
  maxDeltaKg?: number;
  setByName?: string;
  setAt?: string;
}

export interface NutritionDismissedPrompt {
  key: string;
  dismissedAt: string;
  dismissedByName: string;
}

export type NutritionTargetName =
  | 'Energy'
  | 'Carbohydrate'
  | 'Protein'
  | 'Fat'
  | 'Fluid'
  | 'Before training'
  | 'During training'
  | 'After training'
  | 'Other';

export const NUTRITION_TARGET_NAMES: NutritionTargetName[] = [
  'Energy',
  'Carbohydrate',
  'Protein',
  'Fat',
  'Fluid',
  'Before training',
  'During training',
  'After training',
  'Other',
];

export interface NutritionTarget {
  id: string;
  athleteId: string;
  name: NutritionTargetName;
  customName?: string;
  valueOrRange: string;
  unit: string;
  source: string;
  reason: string; // required
  isWeightLossTarget?: boolean;
  setById: string;
  setByName: string;
  date: string; // YYYY-MM-DD
  reviewDate: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface NutritionReferenceRow {
  id: string;
  nutrient: string;
  rangeText: string;
  notes: string;
}

export interface NutritionReferenceValues {
  version: string;
  sourceLine: string;
  updatedAt: string;
  updatedByName: string;
  rows: NutritionReferenceRow[];
}

export type NutritionDayType =
  | 'Rest or light'
  | 'Moderate'
  | 'Hard'
  | 'Competition'
  | 'Travel';

export const NUTRITION_DAY_TYPES: NutritionDayType[] = [
  'Rest or light',
  'Moderate',
  'Hard',
  'Competition',
  'Travel',
];

export type NutritionTemplatePreference =
  | 'Veg'
  | 'Egg'
  | 'Non-veg'
  | 'Vegan'
  | 'Jain';

export const NUTRITION_TEMPLATE_PREFERENCES: NutritionTemplatePreference[] = [
  'Veg',
  'Egg',
  'Non-veg',
  'Vegan',
  'Jain',
];

export type NutritionTemplateStatus = 'Draft' | 'Approved' | 'Retired';

export interface NutritionMealItem {
  id: string;
  foodGroup: string;
  householdPortion: string;
  allergenTags: AllergenOption[];
  preferenceTag: NutritionTemplatePreference;
  doNotFollow?: boolean;
  doNotFollowReason?: string;
}

export interface NutritionMealSlot {
  id: string;
  slotName: string;
  timeOffset: string;
  items: NutritionMealItem[];
  swapNotes?: string;
}

export interface NutritionTemplatePreferenceVariant {
  preference: NutritionTemplatePreference;
  summary: string;
  slots: NutritionMealSlot[];
}

export interface NutritionTemplate {
  id: string;
  seriesId: string;
  name: string;
  dayType: NutritionDayType;
  preference: NutritionTemplatePreference;
  status: NutritionTemplateStatus;
  version: number;
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  approvedById?: string;
  approvedByName?: string;
  approvedAt?: string;
  retiredById?: string;
  retiredByName?: string;
  retiredAt?: string;
  slots: NutritionMealSlot[];
  preferenceVariants: NutritionTemplatePreferenceVariant[];
  notes: string;
}

export type NutritionPlanStatus = 'Draft' | 'Published' | 'Ended';

export interface NutritionPlanDayVersion {
  id: string;
  dayType: NutritionDayType;
  slots: NutritionMealSlot[];
}

export interface NutritionPlanVersionSnapshot {
  version: number;
  publishedAt: string;
  publishedById: string;
  publishedByName: string;
  whatChanged: string;
  goal: string;
  startDate: string;
  reviewDate: string;
  confirmedDayType?: NutritionDayType;
  targetSnapshots: Array<{
    id: string;
    name: string;
    valueOrRange: string;
    unit: string;
    reason: string;
  }>;
  dayVersions: NutritionPlanDayVersion[];
  hydrationNotes: string;
  beforeTrainingNotes: string;
  duringTrainingNotes: string;
  afterTrainingNotes: string;
  competitionNotes: string;
  instructions: string;
}

export interface NutritionPlan {
  id: string;
  athleteId: string;
  sourceType: 'Template' | 'Copy' | 'Blank';
  sourceTemplateId?: string;
  copiedFromPlanId?: string;
  goal: string;
  startDate: string; // YYYY-MM-DD
  reviewDate: string; // YYYY-MM-DD
  suggestedDayType?: NutritionDayType;
  confirmedDayType?: NutritionDayType;
  targetIds: string[];
  dayVersions: NutritionPlanDayVersion[];
  hydrationNotes: string;
  beforeTrainingNotes: string;
  duringTrainingNotes: string;
  afterTrainingNotes: string;
  competitionNotes: string;
  instructions: string;
  version: number;
  status: NutritionPlanStatus;
  whatChanged: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  publishedById?: string;
  publishedByName?: string;
  publishedAt?: string;
  endedById?: string;
  endedByName?: string;
  endedAt?: string;
  endReason?: string;
  versions: NutritionPlanVersionSnapshot[];
}

// ============================================================================
// NUTRITION STAGE 3 TYPES
// ============================================================================

export type CoachNutritionViewMode = 'Off' | 'Follow-up only' | 'Plan and follow-up';

export interface NutritionAdminSettings {
  coachView: CoachNutritionViewMode; // default 'Plan and follow-up'
  lateMealEntryHours: number; // default 48
  defaultCoverageLimitPct: number; // default 50
}

export type NutritionMealCheckStatus = 'Had it' | 'Partly' | 'Missed';

export interface NutritionMealLogEntry {
  id: string;
  athleteId: string;
  planId: string;
  planVersion: number;
  dayType: NutritionDayType;
  slotId: string;
  slotName: string;
  scheduledDate: string; // YYYY-MM-DD
  status: NutritionMealCheckStatus;
  loggedAt: string; // YYYY-MM-DDTHH:mm
  viaAteAsPlanned?: boolean;
}

export const NUTRITION_ACTION_CARD_PRESETS: string[] = [
  'Give a drink break',
  'Allow a snack before training',
  'Allow water bottle courtside',
  'Give recovery snack window after training',
];

export interface NutritionActionCard {
  id: string;
  title: string;
  targetType: 'Athlete' | 'Roster';
  athleteId?: string;
  rosterId?: string;
  validFrom: string; // YYYY-MM-DD
  validTo: string; // YYYY-MM-DD
  createdById: string;
  createdByName: string;
  createdAt: string;
  doneByCoachId?: string;
  doneByCoachName?: string;
  doneAt?: string;
}

export interface NutritionFollowUpState {
  athleteId: string;
  needsReminder: boolean;
  coverageLimitPct?: number; // overrides Admin defaultCoverageLimitPct when set
  updatedByName?: string;
  updatedAt?: string;
}

export interface NutritionCoachHideRecord {
  athleteId: string;
  hidden: boolean;
  reason: string; // Private to Nutritionist; coach only sees "Not available"
  updatedById: string;
  updatedByName: string;
  updatedAt: string;
}

export interface NutritionCoachReviewRequest {
  id: string;
  athleteId: string;
  coachId: string;
  coachName: string;
  createdAt: string;
  status: 'Waiting' | 'Reviewed';
  reviewedByName?: string;
  reviewedAt?: string;
}

export interface NutritionInstructionAck {
  athleteId: string;
  planId: string;
  version: number;
  instructionKey: string;
  ackedAt: string;
}
