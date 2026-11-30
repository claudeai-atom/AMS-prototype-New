export type Role =
  | 'Admin'
  | 'Coach'
  | 'S&C Coach'
  | 'Athlete'
  | 'Medic'
  | 'Physiotherapist'
  | 'Psychologist'
  | 'Team Manager';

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

export interface Athlete {
  id: string;
  name: string;
  age: number;
  gender: Gender;
  isMinor: boolean;
  sport: RosterSport;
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
