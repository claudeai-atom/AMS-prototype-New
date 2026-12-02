import { create } from 'zustand';
import {
  buildTemplateStages,
  createSeedData,
  DEFAULT_DEMO_CLOCK,
  type SeedState,
} from '../data/seed';
import {
  canAddSubstitute,
  canAssignPrivateSupervisor,
  canEditOrCancelSession,
  canEditProgramme,
  canManageSessionLoad,
  canMarkSessionAttendance,
  canViewSessionDetails,
  countUnmarkedInSession,
  getDefaultCollectLoad,
  getEligibleSupervisorRoles,
  getProgrammeAthleteIds,
  getSessionSupervisorIds,
  isLoadCollectionAllowed,
  isLoadCollectionSwitchable,
  isPrivateSessionSpec,
  isRehabSession,
  isSessionCollectingLoad,
  isSessionPrivate,
  isSupervisorInRole,
  sessionsOverlap,
} from '../lib/privacy';
import {
  canClearOtherUnfit,
  canCreateOrEditCaseFile,
  canPhysioModifyLimits,
  computeEffectiveAthleteState,
  getInactionAlerts,
  getPrimaryInjury,
  getReportPermissions,
  hasCaseOwner,
  isCaseMedicNeeded,
  isCaseOpen,
  isInCaseCareTeam,
  mapFineBodyAreaToLegacy,
  moreRestrictiveAvailability,
} from '../lib/caseRules';
import {
  addDays,
  deriveSessionLifecycle,
  diffDays,
  formatDurationMins,
  parseClock,
  timeToMinutes,
} from '../lib/utils';
import {
  canApproveBenchmarks,
  canCreateLibraryAssets,
  canEditTest,
  canImportLibrary,
  canManageLibrarySettings,
  canManageRounds,
  canPublishRound,
  canRecordTestResult,
  canValidateTest,
  canViewLibrary,
  checkResultUnusual,
  computeBodyMassSnapshot,
  computeFinalValuesFromResult,
  evaluateResultAgainstBenchmark,
  getDefaultBenchmarkForTest,
  getEffectiveSessionTestRoundId,
  isResultReadyToPublish,
  isResultWithinEditWindow,
  isTestUsableInRoundOrBattery,
  isValidPerformedTimeInSession,
  isWithinRecordingWindow,
  resolveAthleteSportForResult,
  resolveAutoRoundLink,
  validateAgeGroups,
  validateBatteryDraft,
  validateBenchmarkDraft,
  validateTestDraft,
  validateValueAgainstTestBounds,
  type PastImportParsedRow,
  type SessionUploadRowResult,
} from '../lib/libraryRules';
import {
  applyAllergyRecheckToPlans,
  canCoachSeeAthleteForRequest,
  canRoleApproveOrRetireTemplate,
  canRoleEditTemplates,
  clonePlanWithoutPersonalData,
  cloneSlotsForDraft,
  containsSensitiveNutritionTerms,
  evaluatePlanPublishChecks,
  getActiveAssignmentsForAthlete,
  getAgeOnDate,
  getAssignmentStatus,
  getAthleteConsentStatus,
  getCoachCooldownDaysRemaining,
  getOpenRequestForAthlete,
  getPublishedPlanForAthlete,
  getSlotsForDayType,
  isSlotAllDoNotFollow,
  isTargetAllowedForAthlete,
  isUnder18OnDate,
  isWithinLateEntryWindow,
  suggestDayTypeFromCalendar,
  validateCheckupForSubmit,
  validateStarterFormForSubmit,
} from '../lib/nutritionRules';
import type {
  AllergySeverity,
  AppNotification,
  Athlete,
  AttendanceStatus,
  AuditEntry,
  AvailabilityStatus,
  BodyAreaFine,
  BodyMapPin,
  BodySide,
  CaseAssessment,
  CaseFileRecord,
  CaseIllnessRecord,
  CaseInjuryItem,
  CaseLimits,
  CasePriority,
  CaseReportEntry,
  CentreSettings,
  ClinicalNote,
  ConfirmedDiagnosisRecord,
  Gender,
  HooperEntry,
  ImportBatch,
  InjuryType,
  LateEntryRequest,
  LibraryAgeGroup,
  LibraryBattery,
  LibraryBenchmark,
  LibraryTest,
  MedicalCase,
  NotConductedReason,
  NotTestedReason,
  NutritionAccessLogEntry,
  NutritionActionCard,
  NutritionAdminSettings,
  NutritionAssignment,
  NutritionCheckup,
  NutritionCheckupType,
  NutritionCoachReviewRequest,
  NutritionConsentRecord,
  NutritionDayType,
  NutritionFieldAttribution,
  NutritionMealCheckStatus,
  NutritionMealLogEntry,
  NutritionPlan,
  NutritionReferenceRow,
  NutritionRequestReason,
  NutritionRosterJoinPrompt,
  NutritionStarterForm,
  NutritionSupportRequest,
  NutritionTarget,
  NutritionTemplate,
  NutritionTemplatePreference,
  NutritionTemplatePreferenceVariant,
  NutritionMealSlot,
  PainValue,
  PostWindowCorrectionRequest,
  ProblemHistory,
  Programme,
  ReportReasonCategory,
  ResultTrial,
  Role,
  Roster,
  RosterSport,
  SessionTestConfig,
  SessionType,
  TestingRound,
  TestingRoundPurpose,
  TestResult,
  TrainingSession,
} from '../types/ams';

export type NavSection =
  | 'calendar'
  | 'dashboard'
  | 'athletes'
  | 'programmes'
  | 'rosters'
  | 'venues'
  | 'readiness'
  | 'rpe'
  | 'morning-check'
  | 'my-schedule'
  | 'my-log'
  | 'my-status'
  | 'inbox'
  | 'cases'
  | 'session-detail'
  | 'athlete-profile'
  | 'library-overview'
  | 'library-tests'
  | 'library-batteries'
  | 'library-benchmarks'
  | 'library-rounds'
  | 'library-results'
  | 'library-rankings'
  | 'library-settings'
  | 'my-tests'
  | 'my-results'
  | 'my-rosters'
  | 'nutrition-admin'
  | 'nutrition-queue'
  | 'nutrition'
  | 'my-nutrition'
  | 'access-denied';

export interface LibraryResultsContext {
  tab: 'to-record' | 'to-publish' | 'requests' | 'all' | 'import';
  sessionId?: string;
  testId?: string;
  entryMode?: 'list' | 'entry';
}

export interface LibraryRouteFilters {
  testsTab: 'Built-in' | 'Templates' | 'Organisation' | 'My drafts';
  testsSearch: string;
  testsDomain: string;
  testsSport: string;
  testsType: string;
  testsState: string;
  batteriesTab: 'All' | 'Built-in' | 'Organisation' | 'Drafts';
  batteriesSearch: string;
  benchmarksTab: 'All' | 'Main' | 'In review' | 'Drafts';
  benchmarksSearch: string;
  benchmarksForm: string;
}

export interface LibraryBuilderContext {
  mode:
    | 'none'
    | 'test-create'
    | 'test-edit'
    | 'battery-create'
    | 'battery-edit'
    | 'benchmark-create'
    | 'benchmark-edit';
  editingId?: string;
  step?: number;
}

export const DEFAULT_LIBRARY_FILTERS: LibraryRouteFilters = {
  testsTab: 'Organisation',
  testsSearch: '',
  testsDomain: 'ALL',
  testsSport: 'ALL',
  testsType: 'ALL',
  testsState: 'ALL',
  batteriesTab: 'All',
  batteriesSearch: '',
  benchmarksTab: 'All',
  benchmarksSearch: '',
  benchmarksForm: 'ALL',
};

interface UndoSnapshot {
  label: string;
  data: SeedState & { deletedProgrammeAudits: AuditEntry[] };
}

export interface AmsStore extends SeedState {
  demoClock: string;
  activeUserId: string;
  activeRole: Role;
  activeNav: NavSection;
  selectedSessionId: string | null;
  selectedLoadSessionId: string | null;
  selectedAthleteId: string | null;
  selectedProgrammeId: string | null;
  selectedCaseId: string | null;
  darkMode: boolean;
  simulatedViewState: 'ready' | 'loading' | 'error';
  lastUndo: UndoSnapshot | null;
  deletedProgrammeAudits: AuditEntry[];
  libraryReturnTarget: { nav: NavSection; label: string } | null;
  libraryRouteFilters: LibraryRouteFilters;
  libraryBuilderContext: LibraryBuilderContext;
  libraryResultsContext: LibraryResultsContext;
  librarySaveStatus: { state: 'idle' | 'saving' | 'saved' | 'error'; timeLabel?: string };
  simulatedFailNextResultSave: boolean;
  athleteProfileInitialTab: string;
  athleteTestBaselines: Record<string, string>;
  rankingContext: { rosterId?: string; testId?: string; batteryId?: string } | null;
  benchmarkPreTestId: string | null;

  // Navigation & Shell
  setNav: (nav: NavSection) => void;
  openLibrarySection: (
    nav:
      | 'library-overview'
      | 'library-tests'
      | 'library-batteries'
      | 'library-benchmarks'
      | 'library-rounds'
      | 'library-results'
      | 'library-rankings'
      | 'library-settings',
    returnTarget?: { nav: NavSection; label: string } | null
  ) => void;
  openLibraryRankings: (ctx?: { rosterId?: string; testId?: string; batteryId?: string }) => void;
  openBenchmarkBuilderForTest: (testId: string) => void;
  openLibraryResults: (partial: Partial<LibraryResultsContext>) => void;
  setLibraryRouteFilters: (partial: Partial<LibraryRouteFilters>) => void;
  setLibraryBuilderContext: (ctx: LibraryBuilderContext) => void;
  setLibrarySaveStatus: (status: {
    state: 'idle' | 'saving' | 'saved' | 'error';
    timeLabel?: string;
  }) => void;
  triggerFailNextResultSave: () => void;
  openSession: (sessionId: string) => void;
  openSessionLoad: (sessionId: string) => void;
  openAthleteProfile: (athleteId: string, initialTab?: string) => void;
  openProgramme: (programmeId: string) => void;
  openCase: (caseId: string) => void;
  toggleDarkMode: () => void;
  setSimulatedViewState: (mode: 'ready' | 'loading' | 'error') => void;

  // Demo Controls & Persona
  switchPersona: (userId: string) => void;
  switchRole: (role: Role) => void;
  setDemoClock: (clockIso: string) => void;
  resetDemoData: () => void;
  undoLastAction: () => void;
  simulateEvent: (type: 'hooper' | 'medic-off-duty' | 'load-spike') => string;

  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Settings, Rosters, Venues, Programmes
  updateSettings: (partial: Partial<CentreSettings>) => void;
  updateLoadPlanRanges: (lowerPct: number, upperPct: number) => boolean;
  createRoster: (input: {
    name: string;
    sport: RosterSport;
    gender: Gender;
    coachIds: string[];
    teamManagerId: string;
    athleteIds?: string[];
  }) => string;
  updateRoster: (
    rosterId: string,
    partial: {
      name?: string;
      sport?: RosterSport;
      gender?: Gender;
      coachIds?: string[];
      teamManagerIds?: string[];
      athleteIds?: string[];
    }
  ) => void;
  updateRosterMembers: (rosterId: string, athleteIds: string[]) => void;
  deleteRoster: (rosterId: string) => void;
  createVenue: (input: { name: string; centre?: string; notes?: string }) => void;
  updateVenue: (venueId: string, partial: { name?: string; centre?: string; notes?: string }) => void;
  createProgramme: (
    input: Omit<Programme, 'id' | 'audit' | 'ownerId' | 'ownerRole' | 'collaboratorIds'> & {
      collaboratorIds?: string[];
    }
  ) => string;
  updateProgramme: (id: string, partial: Partial<Programme>, reason: string) => void;
  manageProgrammeCollaborators: (
    programmeId: string,
    collaboratorIds: string[],
    reason: string
  ) => void;
  manageProgrammeParticipants: (
    programmeId: string,
    rosterIds: string[],
    individualAthleteIds: string[],
    reason: string
  ) => void;
  cancelProgramme: (programmeId: string, reason: string) => void;
  deleteProgramme: (programmeId: string, reason: string) => void;

  // Sessions & Attendance
  scheduleSession: (input: {
    title: string;
    type: SessionType;
    programmeId: string;
    rosterId: string;
    athleteIds?: string[];
    venueId: string;
    supervisorIds: string[];
    supervisorRole: Role;
    date: string;
    startTime: string;
    endTime: string;
    notes?: string;
    collectLoad?: boolean;
    plannedEffort?: number;
    recurringWeeks?: number;
    reconstructedReason?: string;
    sessionTests?: SessionTestConfig[];
  }) => string;
  editSession: (
    sessionId: string,
    partial: {
      title?: string;
      type?: SessionType;
      venueId?: string;
      supervisorIds?: string[];
      supervisorRole?: Role;
      athleteIds?: string[];
      date?: string;
      startTime?: string;
      endTime?: string;
      notes?: string;
      collectLoad?: boolean;
      plannedEffort?: number | null;
      sessionTests?: SessionTestConfig[];
    },
    reason: string
  ) => void;
  rescheduleSession: (
    sessionId: string,
    newDate: string,
    newStartTime: string,
    newEndTime: string,
    scope: 'this' | 'following',
    reason: string
  ) => void;
  assignPrivateSupervisor: (
    sessionId: string,
    supervisorId: string,
    supervisorRole: Role,
    reason?: string
  ) => void;
  addSubstituteSupervisor: (
    sessionId: string,
    userId: string,
    role: Role,
    reason: string
  ) => boolean;
  addAthleteAfterStart: (sessionId: string, athleteId: string, reason: string) => boolean;
  toggleAthleteAddedInError: (sessionId: string, athleteId: string, reason: string) => void;
  updatePresentAttributes: (
    sessionId: string,
    athleteId: string,
    attrs: { late?: boolean; leftEarly?: boolean; presentNote?: string }
  ) => void;
  toggleSessionCollectLoad: (sessionId: string, collectLoad: boolean) => void;
  markAttendance: (
    sessionId: string,
    athleteId: string,
    status: AttendanceStatus,
    reason?: string
  ) => void;
  markAllPresent: (sessionId: string) => void;
  updateSessionRpe: (
    sessionId: string,
    entries: Array<{
      athleteId: string;
      rpe?: number;
      minutesOverride?: number;
      isGroupEffort?: boolean;
    }>
  ) => void;
  setSessionNotConducted: (
    sessionId: string,
    reason: NotConductedReason,
    note: string
  ) => void;
  cancelSession: (sessionId: string, reason: string) => void;
  deleteSession: (sessionId: string, reason: string) => void;
  stopSessionSeries: (sessionId: string, reason: string) => void;
  updateSessionNotes: (sessionId: string, notes: string) => void;
  nudgeSupervisor: (sessionId: string) => void;
  approveLeaveRecord: (sessionId: string, athleteId: string) => void;
  recordLeaveForAthlete: (athleteId: string, date: string, reason: string) => void;

  // Hooper & Readiness
  submitHooperCheck: (input: {
    athleteId: string;
    sleep: number;
    stress: number;
    fatigue: number;
    soreness: number;
    sleepHours?: number;
    painOrIllnessFlag?: boolean;
    caseCheckIn?: HooperEntry['caseCheckIn'];
  }) => void;
  acknowledgeAthleteReadiness: (athleteId: string, note: string) => void;

  // Medical, Cases, Return Plans & Physio
  markAthleteAvailabilityStatus: (input: {
    athleteId: string;
    availability: 'Unfit' | 'Restricted';
    reasonCategory: ReportReasonCategory;
    occurredAt: string;
    observation: string;
    warningSigns: string[];
    sourceSessionId?: string;
    tookPartInSession?: boolean;
    timeStopped?: string;
    existingCaseChoice?: 'same' | 'different' | 'not_sure';
    limits?: CaseLimits;
    nextReviewDate?: string;
    estimateStart?: string;
    estimateEnd?: string;
  }) => string | null;
  clearOtherUnfit: (athleteId: string, reason: string) => { ok: boolean; error?: string };
  requestMedicalReview: (athleteId: string, reason: string) => void;
  toggleOnDuty: (medicId: string) => void;
  setPrimaryMedic: (athleteId: string, medicId: string) => void;
  claimCase: (caseId: string) => void;
  assignClinicianToCase: (
    caseId: string,
    clinicianId: string,
    clinicianRole: 'Medic' | 'Physiotherapist',
    reason: string
  ) => void;
  advanceCaseStageToTreatment: (caseId: string) => void;
  manageCareTeamPhysios: (caseId: string, physioIds: string[]) => void;
  toggleMedicalHold: (caseId: string, hold: boolean, reason: string) => void;
  updateCaseAvailability: (
    caseId: string,
    availability: AvailabilityStatus,
    options: {
      permittedActivities?: string[];
      notAllowedActivities?: string[];
      competitionAllowed?: boolean;
      coachInstruction?: string;
      nextReviewDate?: string;
      estimateStart?: string;
      estimateEnd?: string;
      setMonitoringWhenFit?: boolean;
      reason: string;
    }
  ) => { ok: boolean; error?: string };
  markCaseReportedInError: (
    caseId: string,
    reason: string,
    resetAffectedAttendance: boolean
  ) => { ok: boolean; error?: string };
  addClinicalNote: (
    caseId: string,
    note: Omit<ClinicalNote, 'id' | 'authorId' | 'authorName' | 'authorRole' | 'createdAt' | 'addenda'>
  ) => void;
  addNoteAddendum: (caseId: string, noteId: string, text: string) => void;
  markNoteEnteredInError: (caseId: string, noteId: string, reason: string) => void;
  addMeasurement: (caseId: string, label: string, value: string) => void;
  toggleTask: (caseId: string, taskId: string) => void;
  markFileReviewed: (caseId: string, fileId: string) => void;
  releaseToAthlete: (caseId: string, summary: string) => void;
  closeCase: (caseId: string, outcome: string, startReturnPeriod: boolean) => void;
  reopenCase: (caseId: string, reason: string) => void;

  // Case File, Multi-Injury, Assessments & Diagnosis
  saveCaseFileDraft: (
    caseId: string,
    draft: Omit<CaseFileRecord, 'status' | 'assessments' | 'updatedAt'> & {
      draftStep?: 1 | 2 | 3;
    }
  ) => { ok: boolean; error?: string };
  createCaseFile: (
    caseId: string,
    input: {
      problemType: 'Injury' | 'Illness';
      problemTypeChangedReason?: string;
      injuries: CaseInjuryItem[];
      illness?: CaseIllnessRecord;
      clinicalSeverityNote?: string;
    }
  ) => { ok: boolean; error?: string };
  addInjuryToCaseFile: (
    caseId: string,
    injury: {
      bodyArea: BodyAreaFine;
      side: BodySide;
      pin?: BodyMapPin;
      exactLocationNote?: string;
      injuryType: InjuryType;
      onsetDate: string;
      onsetTime?: string;
      mainComplaint: string;
      painNow?: PainValue;
      history: ProblemHistory;
      relatedCaseId?: string;
      findings?: string;
      markAsPrimary?: boolean;
      primaryChangeReason?: string;
    }
  ) => { ok: boolean; error?: string; injuryId?: string };
  updateCaseInjury: (
    caseId: string,
    injuryId: string,
    partial: Partial<CaseInjuryItem>
  ) => { ok: boolean; error?: string };
  setPrimaryCaseInjury: (
    caseId: string,
    injuryId: string,
    reason: string
  ) => { ok: boolean; error?: string };
  removeCaseInjury: (
    caseId: string,
    injuryId: string,
    reason: string
  ) => { ok: boolean; error?: string };
  updateCaseFileIllness: (
    caseId: string,
    partial: Partial<CaseIllnessRecord>
  ) => { ok: boolean; error?: string };
  updateClinicalSeverityNote: (
    caseId: string,
    note: string
  ) => { ok: boolean; error?: string };
  saveWorkingImpression: (
    caseId: string,
    targetType: 'Injury' | 'Illness',
    targetInjuryId: string | undefined,
    text: string
  ) => { ok: boolean; error?: string };
  recordConfirmedDiagnosis: (
    caseId: string,
    targetType: 'Injury' | 'Illness',
    targetInjuryId: string | undefined,
    diagnosis: string,
    code?: string,
    reason?: string
  ) => { ok: boolean; error?: string };
  saveCaseAssessment: (
    caseId: string,
    assessment: Omit<
      CaseAssessment,
      'id' | 'authorId' | 'authorName' | 'authorRole' | 'addenda' | 'signedAt'
    > & { id?: string }
  ) => { ok: boolean; error?: string; assessmentId?: string };
  addAssessmentAddendum: (
    caseId: string,
    assessmentId: string,
    text: string
  ) => { ok: boolean; error?: string };
  markAssessmentEnteredInError: (
    caseId: string,
    assessmentId: string,
    reason: string
  ) => { ok: boolean; error?: string };
  addCaseEvidenceFile: (
    caseId: string,
    name: string,
    type: string
  ) => { ok: boolean; error?: string; fileId?: string };

  // Return Plan
  initiateReturnPlan: (caseId: string, reviewDate: string) => void;
  toggleCriterion: (caseId: string, stageNumber: number, criterionId: string) => void;
  advanceOrChangeStage: (
    caseId: string,
    action: 'Advanced' | 'Held' | 'Stepped Back',
    targetStageNumber: number,
    reason: string
  ) => void;
  proposeStageChange: (caseId: string, toStage: number, rationale: string) => void;
  decideStageProposal: (caseId: string, proposalId: string, approve: boolean, reason: string) => void;
  recordConcern: (caseId: string, targetDecision: string, note: string) => void;

  // Athlete Return Actions
  athleteAskToReturn: (caseId: string) => void;
  athleteNotReady: (caseId: string, note: string) => void;

  // Sports Science Library (Stage 1)
  saveTestDraft: (
    draft: Partial<LibraryTest>,
    editingId?: string,
    step?: 1 | 2 | 3 | 4 | 5
  ) => { ok: boolean; testId?: string; error?: string };
  copyLibraryTest: (
    sourceId: string,
    newName?: string
  ) => { ok: boolean; testId?: string; error?: string };
  saveValidatedTestEdit: (
    testId: string,
    partial: Partial<LibraryTest>,
    reason?: string
  ) => { ok: boolean; clearedValidation?: boolean; error?: string };
  validateLibraryTest: (testId: string) => { ok: boolean; error?: string };
  markTestReady: (testId: string) => { ok: boolean; error?: string };
  toggleTestDisabled: (
    testId: string,
    enabled: boolean,
    reason: string
  ) => { ok: boolean; error?: string };
  updateTestSportTags: (testId: string, sports: RosterSport[]) => { ok: boolean; error?: string };
  createNewTestVersion: (
    testId: string,
    comparableToPrev: boolean,
    reason: string
  ) => { ok: boolean; testId?: string; error?: string };

  saveBatteryDraft: (
    draft: Partial<LibraryBattery>,
    editingId?: string,
    step?: 1 | 2 | 3 | 4,
    keepReadyState?: boolean
  ) => { ok: boolean; batteryId?: string; error?: string };
  publishBattery: (
    draft: Partial<LibraryBattery>,
    editingId?: string
  ) => { ok: boolean; batteryId?: string; error?: string };
  copyLibraryBattery: (sourceId: string) => { ok: boolean; batteryId?: string; error?: string };
  toggleBatteryInactive: (
    batteryId: string,
    inactive: boolean
  ) => { ok: boolean; error?: string };
  setAthleteTestBaseline: (
    athleteId: string,
    testId: string,
    resultId: string
  ) => { ok: boolean; error?: string };
  clearAthleteTestBaseline: (
    athleteId: string,
    testId: string
  ) => { ok: boolean; error?: string };
  setRosterAthleteRanking: (
    rosterId: string,
    enabled: boolean
  ) => { ok: boolean; error?: string };

  saveBenchmarkDraft: (
    draft: Partial<LibraryBenchmark>,
    editingId?: string,
    step?: 1 | 2 | 3 | 4
  ) => { ok: boolean; benchmarkId?: string; error?: string };
  submitBenchmarkForReview: (benchmarkId: string) => { ok: boolean; error?: string };
  approveBenchmark: (
    benchmarkId: string,
    makeMain: boolean
  ) => { ok: boolean; error?: string };
  rejectBenchmark: (
    benchmarkId: string,
    reason: string
  ) => { ok: boolean; error?: string };
  setBenchmarkMain: (benchmarkId: string) => { ok: boolean; error?: string };
  toggleBenchmarkAthleteVisibility: (
    benchmarkId: string,
    hiddenFromAthletes: boolean
  ) => { ok: boolean; error?: string };

  setTestUnusualLimit: (
    testId: string,
    minLimit: number | undefined,
    maxLimit: number | undefined,
    maxDelta?: number | undefined
  ) => { ok: boolean; error?: string };
  setTestTypicalError: (
    testId: string,
    value: number,
    unit: string,
    source: string
  ) => { ok: boolean; error?: string };
  saveLibraryAgeGroups: (groups: LibraryAgeGroup[]) => { ok: boolean; error?: string };
  toggleAdminChecklistItem: (itemId: string) => void;

  // Sports Science Library (Stage 2: Rounds, Session Tests, Results, Requests & Imports)
  createTestingRound: (input: {
    name: string;
    purpose: TestingRoundPurpose;
    isBaseline: boolean;
    startDate: string;
    endDate: string;
    leadId: string;
    athleteIds: string[];
    testIds: string[];
    openImmediately?: boolean;
  }) => { ok: boolean; roundId?: string; error?: string };
  updateTestingRound: (
    roundId: string,
    partial: Partial<
      Pick<TestingRound, 'name' | 'purpose' | 'isBaseline' | 'startDate' | 'endDate' | 'leadId' | 'athleteIds' | 'testIds' | 'state'>
    >,
    reason?: string
  ) => { ok: boolean; error?: string };
  closeTestingRound: (roundId: string, reason: string) => { ok: boolean; error?: string };
  setRoundExcused: (
    roundId: string,
    athleteId: string,
    testId: string,
    excused: boolean,
    reason?: string
  ) => { ok: boolean; error?: string };

  updateSessionTests: (
    sessionId: string,
    sessionTests: SessionTestConfig[],
    reason?: string
  ) => { ok: boolean; error?: string };
  addSessionTest: (sessionId: string, testId: string) => { ok: boolean; error?: string };
  addSessionBattery: (sessionId: string, batteryId: string) => { ok: boolean; error?: string };
  fillSessionTestsFromRound: (sessionId: string, roundId: string) => { ok: boolean; addedCount?: number; error?: string };
  setSessionTestRoundLink: (
    sessionId: string,
    configId: string,
    roundId: string | undefined,
    reason?: string
  ) => { ok: boolean; error?: string };

  saveTestResultDraft: (input: {
    sessionId: string;
    testId: string;
    athleteId: string;
    trials: ResultTrial[];
    ratingLevel?: number;
    ratingCriteriaValues?: Record<string, number>;
    extraMeasureValues?: Record<string, number>;
    method?: string;
    conditions?: Record<string, string>;
    endedEarly?: boolean;
    atMaximum?: boolean;
    performedTime?: string;
    comment?: string;
    notTestedReason?: NotTestedReason;
    submitImmediately?: boolean;
    unusualKeepConfirmed?: boolean;
  }) => { ok: boolean; result?: TestResult; isUnusual?: boolean; error?: string };
  markAbsentAthletesNotTested: (
    sessionId: string,
    testId: string
  ) => { ok: boolean; count?: number; error?: string };
  saveSessionUploadDrafts: (
    sessionId: string,
    rows: SessionUploadRowResult[]
  ) => { ok: boolean; savedCount?: number; error?: string };
  submitSessionResults: (
    sessionId: string,
    testId?: string
  ) => { ok: boolean; submittedCount?: number; heldCount?: number; error?: string };
  resolveUnusualResult: (
    resultId: string,
    decision: 'Keep value' | 'Corrected',
    updatedTrials?: ResultTrial[],
    updatedRatingLevel?: number,
    updatedRatingCriteriaValues?: Record<string, number>
  ) => { ok: boolean; error?: string };

  publishResults: (input: {
    resultIds: string[];
    benchmarkOverrides?: Record<string, string>;
    sportOverrides?: Record<string, RosterSport>;
  }) => { ok: boolean; publishedCount?: number; error?: string };
  correctPublishedResult: (
    resultId: string,
    input: {
      trials: ResultTrial[];
      ratingLevel?: number;
      ratingCriteriaValues?: Record<string, number>;
      comment?: string;
    },
    reason: string
  ) => { ok: boolean; newResultId?: string; error?: string };
  voidPublishedResult: (resultId: string, reason: string) => { ok: boolean; error?: string };
  removeAndRestrictResult: (resultId: string, reason: string) => { ok: boolean; error?: string };
  restoreRestrictedResult: (resultId: string, reason: string) => { ok: boolean; error?: string };

  requestLateEntry: (
    sessionId: string,
    testId: string,
    reason: string
  ) => { ok: boolean; requestId?: string; error?: string };
  decideLateEntryRequest: (
    requestId: string,
    approve: boolean,
    reason: string
  ) => { ok: boolean; error?: string };
  requestPostWindowCorrection: (
    resultId: string,
    proposedTrials: ResultTrial[],
    proposedFinalValue: number | undefined,
    reason: string
  ) => { ok: boolean; requestId?: string; error?: string };
  decidePostWindowCorrection: (
    requestId: string,
    approve: boolean,
    reason: string
  ) => { ok: boolean; error?: string };

  publishImportedResultsBatch: (
    fileName: string,
    rows: PastImportParsedRow[]
  ) => { ok: boolean; batchId?: string; count?: number; error?: string };
  undoImportBatch: (batchId: string, reason: string) => { ok: boolean; error?: string };
  applyBenchmarkRecheck: (
    testId: string,
    benchmarkId: string,
    resultIds: string[]
  ) => { ok: boolean; updatedCount?: number; error?: string };

  // Nutrition Stage 1
  recordNutritionAccess: (action: string, athleteId?: string) => void;
  assignNutritionist: (input: {
    targetType: 'Athlete' | 'Roster';
    athleteId?: string;
    rosterId?: string;
    nutritionistId: string;
    endDate: string;
    fromRequestId?: string;
  }) => { ok: boolean; assignmentId?: string; error?: string };
  respondRosterNutritionPrompt: (
    promptId: string,
    decision: 'Added' | 'Not now'
  ) => { ok: boolean; error?: string };
  submitNutritionRequest: (input: {
    athleteId: string;
    reason: NutritionRequestReason;
    note?: string;
  }) => { ok: boolean; requestId?: string; error?: string };
  decideNutritionRequest: (
    requestId: string,
    decision: 'Not taken forward' | 'Already covered',
    reason?: string
  ) => { ok: boolean; error?: string };
  respondCoachNutritionNotice: (
    requestId: string,
    decision: 'Agreed' | 'Declined'
  ) => { ok: boolean; error?: string };
  acceptNutritionConsent: (athleteId: string) => { ok: boolean; error?: string };
  declineNutritionConsent: (athleteId: string) => { ok: boolean; error?: string };
  withdrawNutritionConsent: (athleteId: string) => { ok: boolean; error?: string };
  recordGuardianNutritionConsent: (input: {
    athleteId: string;
    date: string;
    givenBy: string;
    reference: string;
  }) => { ok: boolean; error?: string };
  saveNutritionStarterDraft: (
    athleteId: string,
    patch: Partial<NutritionStarterForm>,
    changedSection?:
      | 'foodPreference'
      | 'allergies'
      | 'foodsToAvoid'
      | 'routine'
      | 'supplements'
  ) => { ok: boolean; error?: string };
  submitNutritionStarterForm: (athleteId: string) => { ok: boolean; error?: string };
  confirmNutritionAllergies: (athleteId: string) => { ok: boolean; error?: string };
  // Nutrition Stage 2 Actions
  startNutritionCheckup: (
    athleteId: string,
    type: NutritionCheckupType
  ) => { ok: boolean; checkupId?: string; error?: string };
  saveNutritionCheckupDraft: (
    checkupId: string,
    patch: Partial<NutritionCheckup>
  ) => { ok: boolean; error?: string };
  submitNutritionCheckup: (checkupId: string) => { ok: boolean; error?: string };
  setNutritionWeightLimit: (
    athleteId: string,
    maxDeltaKg?: number
  ) => { ok: boolean; error?: string };
  dismissNutritionReviewPrompt: (key: string) => { ok: boolean; error?: string };
  saveNutritionTarget: (
    athleteId: string,
    input: Omit<
      NutritionTarget,
      'id' | 'athleteId' | 'setById' | 'setByName' | 'createdAt' | 'updatedAt'
    >,
    existingTargetId?: string
  ) => { ok: boolean; targetId?: string; error?: string };
  deleteNutritionTarget: (targetId: string) => { ok: boolean; error?: string };
  updateNutritionReferenceValues: (input: {
    version: string;
    sourceLine: string;
    rows: NutritionReferenceRow[];
  }) => { ok: boolean; error?: string };
  saveNutritionTemplate: (input: {
    id?: string;
    name: string;
    dayType: NutritionDayType;
    preference: NutritionTemplatePreference;
    slots: NutritionMealSlot[];
    preferenceVariants: NutritionTemplatePreferenceVariant[];
    notes: string;
  }) => { ok: boolean; templateId?: string; error?: string };
  createNewVersionFromApprovedTemplate: (
    templateId: string
  ) => { ok: boolean; templateId?: string; error?: string };
  approveNutritionTemplate: (templateId: string) => { ok: boolean; error?: string };
  retireNutritionTemplate: (templateId: string) => { ok: boolean; error?: string };
  createNutritionPlan: (input: {
    athleteId: string;
    sourceType: 'Template' | 'Copy' | 'Blank';
    sourceTemplateId?: string;
    copiedFromPlanId?: string;
  }) => { ok: boolean; planId?: string; error?: string };
  createNewPlanVersionDraft: (
    planId: string
  ) => { ok: boolean; planId?: string; error?: string };
  saveNutritionPlanDraft: (
    planId: string,
    patch: Partial<NutritionPlan>
  ) => { ok: boolean; error?: string };
  confirmPlanDayType: (
    planId: string,
    dayType: NutritionDayType
  ) => { ok: boolean; error?: string };
  publishNutritionPlan: (
    planId: string,
    whatChanged: string
  ) => { ok: boolean; error?: string };
  endNutritionPlan: (
    planId: string,
    reason: string
  ) => { ok: boolean; error?: string };
  // Nutrition Stage 3 Actions
  updateNutritionAdminSettings: (
    patch: Partial<NutritionAdminSettings>
  ) => { ok: boolean; error?: string };
  logAthleteMealCheck: (input: {
    athleteId: string;
    planId: string;
    slotId: string;
    slotName: string;
    dayType: NutritionDayType;
    scheduledDate: string;
    status: NutritionMealCheckStatus;
  }) => { ok: boolean; error?: string };
  ateAsPlannedToday: (athleteId: string) => {
    ok: boolean;
    addedOrUpdatedIds?: string[];
    previousSnapshot?: NutritionMealLogEntry[];
    error?: string;
  };
  undoAteAsPlanned: (previousSnapshot: NutritionMealLogEntry[]) => void;
  acknowledgePlanInstruction: (
    athleteId: string,
    planId: string,
    version: number,
    instructionKey: string
  ) => { ok: boolean; error?: string };
  createNutritionActionCard: (input: {
    title: string;
    targetType: 'Athlete' | 'Roster';
    athleteId?: string;
    rosterId?: string;
    validFrom: string;
    validTo: string;
  }) => { ok: boolean; cardId?: string; error?: string };
  markActionCardDone: (cardId: string) => { ok: boolean; error?: string };
  setAthleteNeedsReminder: (
    athleteId: string,
    needsReminder: boolean
  ) => { ok: boolean; error?: string };
  setAthleteCoverageLimit: (
    athleteId: string,
    coverageLimitPct?: number
  ) => { ok: boolean; error?: string };
  setAthleteHiddenFromCoach: (
    athleteId: string,
    hidden: boolean,
    reason: string
  ) => { ok: boolean; error?: string };
  coachAskNutritionistToReview: (
    athleteId: string
  ) => { ok: boolean; error?: string };
  markCoachReviewRequestReviewed: (
    requestId: string
  ) => { ok: boolean; error?: string };
}

const uid = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36)}`;

function makeAudit(
  state: Pick<AmsStore, 'demoClock' | 'activeUserId' | 'activeRole' | 'users'>,
  field: string,
  oldValue: string,
  newValue: string,
  reason?: string
): AuditEntry {
  const actor = state.users.find((u) => u.id === state.activeUserId);
  return {
    id: uid('aud'),
    timestamp: state.demoClock,
    actorId: state.activeUserId,
    actorName: actor?.name ?? 'System',
    actorRole: state.activeRole,
    field,
    oldValue,
    newValue,
    reason,
  };
}

function benchmarksOverlapAthleteGroup(a: LibraryBenchmark, b: LibraryBenchmark): boolean {
  if (a.rows.length === 0 || b.rows.length === 0) return true;
  return a.rows.some((ra) =>
    b.rows.some((rb) => {
      const sportMatch =
        ra.sport === 'All sports' || rb.sport === 'All sports' || ra.sport === rb.sport;
      const genderMatch =
        ra.gender === 'Any' || rb.gender === 'Any' || ra.gender === rb.gender;
      const ageMatch = ra.ageMin <= rb.ageMax && rb.ageMin <= ra.ageMax;
      const weightMatch =
        !ra.weightClass ||
        !rb.weightClass ||
        ra.weightClass.trim().toLowerCase() === rb.weightClass.trim().toLowerCase();
      const eventMatch =
        !ra.event ||
        !rb.event ||
        ra.event.trim().toLowerCase() === rb.event.trim().toLowerCase();
      const levelMatch =
        !ra.level ||
        !rb.level ||
        ra.level.trim().toLowerCase() === rb.level.trim().toLowerCase();
      return sportMatch && genderMatch && ageMatch && weightMatch && eventMatch && levelMatch;
    })
  );
}

function captureSnapshot(state: AmsStore, label: string): UndoSnapshot {
  return {
    label,
    data: {
      users: state.users,
      rosters: state.rosters,
      venues: state.venues,
      athletes: state.athletes,
      hooperEntries: state.hooperEntries,
      programmes: state.programmes,
      sessions: state.sessions,
      cases: state.cases,
      acknowledgements: state.acknowledgements,
      notifications: state.notifications,
      performanceResults: state.performanceResults,
      settings: state.settings,
      libraryTests: state.libraryTests,
      libraryBatteries: state.libraryBatteries,
      libraryBenchmarks: state.libraryBenchmarks,
      librarySettings: state.librarySettings,
      testingRounds: state.testingRounds,
      testResults: state.testResults,
      lateEntryRequests: state.lateEntryRequests,
      correctionRequests: state.correctionRequests,
      importBatches: state.importBatches,
      nutritionAssignments: state.nutritionAssignments,
      nutritionRequests: state.nutritionRequests,
      nutritionRosterJoinPrompts: state.nutritionRosterJoinPrompts,
      nutritionConsents: state.nutritionConsents,
      nutritionStarterForms: state.nutritionStarterForms,
      nutritionAccessLog: state.nutritionAccessLog,
      nutritionCheckups: state.nutritionCheckups,
      nutritionWeightLimits: state.nutritionWeightLimits,
      nutritionDismissedPrompts: state.nutritionDismissedPrompts,
      nutritionTargets: state.nutritionTargets,
      nutritionReferenceValues: state.nutritionReferenceValues,
      nutritionTemplates: state.nutritionTemplates,
      nutritionPlans: state.nutritionPlans,
      nutritionAdminSettings: state.nutritionAdminSettings,
      nutritionMealLogs: state.nutritionMealLogs,
      nutritionActionCards: state.nutritionActionCards,
      nutritionFollowUps: state.nutritionFollowUps,
      nutritionCoachHides: state.nutritionCoachHides,
      nutritionCoachReviewRequests: state.nutritionCoachReviewRequests,
      nutritionInstructionAcks: state.nutritionInstructionAcks,
      deletedProgrammeAudits: state.deletedProgrammeAudits,
    },
  };
}

/**
 * Evaluates 30-min post-session and next-morning reminders for Not Marked attendance.
 * Never leaks private session titles or types in notification messages.
 */
function buildAttendanceReminders(
  sessions: TrainingSession[],
  existingNotifications: AppNotification[],
  demoClock: string,
  users: SeedState['users'] = []
): AppNotification[] {
  const { date: today, minutes: nowMins } = parseClock(demoClock);
  const existingKeys = new Set(
    existingNotifications.map((n) => n.reminderKey).filter((k): k is string => Boolean(k))
  );
  const added: AppNotification[] = [];

  for (const sess of sessions) {
    if (sess.explicitState === 'Cancelled' || sess.outcome === 'Not Conducted') continue;
    const endMins = timeToMinutes(sess.endTime);
    const pastThirtyMin =
      (sess.date === today && nowMins >= endMins + 30) || sess.date < today;
    const nextMorning =
      sess.date < today && diffDays(sess.date, today) >= 1 && nowMins >= timeToMinutes('08:00');
    const supIds = getSessionSupervisorIds(sess);
    const priv = isSessionPrivate(sess);

    // 1. Unmarked attendance reminders
    const unmarked = countUnmarkedInSession(sess, demoClock);
    if (unmarked > 0 && supIds.length > 0) {
      for (const supId of supIds) {
        if (pastThirtyMin) {
          const key30 = `rem-30m-${sess.id}-${supId}`;
          if (!existingKeys.has(key30)) {
            existingKeys.add(key30);
            added.push({
              id: uid('notif'),
              targetUserId: supId,
              targetRole: sess.supervisorRole,
              sessionId: sess.id,
              reminderKey: key30,
              message: priv
                ? 'Attendance reminder: unmarked attendance on a private session (30 min post-session).'
                : `Attendance reminder: ${unmarked} athlete(s) remain unmarked 30 min after "${sess.title}".`,
              createdAt: demoClock,
              read: false,
            });
          }
        }
        if (nextMorning) {
          const keyAm = `rem-am-${sess.id}-${supId}`;
          if (!existingKeys.has(keyAm)) {
            existingKeys.add(keyAm);
            added.push({
              id: uid('notif'),
              targetUserId: supId,
              targetRole: sess.supervisorRole,
              sessionId: sess.id,
              reminderKey: keyAm,
              message: priv
                ? 'Morning reminder: unmarked attendance on a recent private session.'
                : `Morning reminder: ${unmarked} athlete(s) remain unmarked on "${sess.title}" (${sess.date}).`,
              createdAt: demoClock,
              read: false,
            });
          }
        }
      }
    }

    // 2. Staff-rated load reminders (30 min after end & next morning)
    const lc = deriveSessionLifecycle(sess, demoClock);
    if (lc === 'Completed' && !priv && isSessionCollectingLoad(sess)) {
      const missingLoadCount = sess.athleteIds.filter((aId) => {
        const rec = sess.attendance[aId];
        return rec && !rec.addedInError && rec.status === 'Present' && typeof rec.rpe !== 'number';
      }).length;

      if (missingLoadCount > 0) {
        const eligibleTargets: Array<{ userId: string; role: Role }> = [];
        for (const u of users) {
          for (const r of u.roles) {
            if (isRehabSession(sess)) {
              if ((r === 'Medic' || r === 'Physiotherapist') && isSupervisorInRole(sess, u.id, r)) {
                eligibleTargets.push({ userId: u.id, role: r });
              }
            } else {
              if ((r === 'Coach' || r === 'S&C Coach') && isSupervisorInRole(sess, u.id, r)) {
                eligibleTargets.push({ userId: u.id, role: r });
              }
            }
          }
        }
        if (!isRehabSession(sess) && eligibleTargets.length === 0) {
          for (const u of users) {
            if (u.roles.includes('Admin')) {
              eligibleTargets.push({ userId: u.id, role: 'Admin' });
            }
          }
        }

        for (const t of eligibleTargets) {
          if (pastThirtyMin) {
            const key30 = `rem-load-30m-${sess.id}-${t.userId}-${t.role}`;
            if (!existingKeys.has(key30)) {
              existingKeys.add(key30);
              added.push({
                id: uid('notif'),
                targetUserId: t.userId,
                targetRole: t.role,
                sessionId: sess.id,
                reminderKey: key30,
                message: `Staff-rated load reminder: ${missingLoadCount} Present athlete(s) missing effort rating on "${sess.title}".`,
                createdAt: demoClock,
                read: false,
              });
            }
          }
          if (nextMorning) {
            const keyAm = `rem-load-am-${sess.id}-${t.userId}-${t.role}`;
            if (!existingKeys.has(keyAm)) {
              existingKeys.add(keyAm);
              added.push({
                id: uid('notif'),
                targetUserId: t.userId,
                targetRole: t.role,
                sessionId: sess.id,
                reminderKey: keyAm,
                message: `Morning load reminder: ${missingLoadCount} Present athlete(s) still missing effort rating on "${sess.title}" (${sess.date}).`,
                createdAt: demoClock,
                read: false,
              });
            }
          }
        }
      }
    }
  }

  return added.length > 0 ? [...added, ...existingNotifications] : existingNotifications;
}

function buildCaseInactionNotifications(
  cases: MedicalCase[],
  athletes: Athlete[],
  existingNotifications: AppNotification[],
  demoClock: string
): AppNotification[] {
  const existingKeys = new Set(
    existingNotifications.map((n) => n.reminderKey).filter(Boolean) as string[]
  );
  const added: AppNotification[] = [];

  for (const c of cases) {
    if (!isCaseOpen(c)) continue;
    const ath = athletes.find((a) => a.id === c.athleteId);
    const athName = ath?.name ?? 'Athlete';
    const alerts = getInactionAlerts(c, demoClock);

    if (alerts.unclaimedAlertAdmin) {
      const key = `case-unclaimed-admin-${c.id}-${c.priority}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        added.push({
          id: uid('notif'),
          targetRole: 'Admin',
          reminderKey: key,
          message:
            c.priority === 'Urgent'
              ? `Urgent unclaimed report for ${athName} requires assignment.`
              : `Unclaimed report for ${athName} has waited over 2h without an owner.`,
          createdAt: demoClock,
          read: false,
          linkView: 'dashboard',
        });
      }
    }

    if (isCaseMedicNeeded(c, demoClock)) {
      const key = `case-medic-needed-${c.id}-${c.assignedPhysioId ? '24h' : 'init'}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        added.push({
          id: uid('notif'),
          targetRole: 'Medic',
          reminderKey: key,
          message:
            c.priority === 'Urgent'
              ? `Medic needed: Urgent case for ${athName}.`
              : `Medic needed: Case for ${athName} requires Medic review.`,
          createdAt: demoClock,
          read: false,
          linkView: 'cases',
        });
      }
    }

    const ownerId = c.assignedMedicId || c.assignedPhysioId;
    if (alerts.ownerInactionAlert && ownerId) {
      const key = `case-owner-inaction-${c.id}-${c.lastClinicalActionAt}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        added.push({
          id: uid('notif'),
          targetUserId: ownerId,
          reminderKey: key,
          message: `Case for ${athName} has had no clinical action for over 24h.`,
          createdAt: demoClock,
          read: false,
          linkView: 'cases',
        });
      }
    }

    if (alerts.adminEscalationAlert) {
      const key = `case-admin-escalation-${c.id}-${c.lastClinicalActionAt}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        added.push({
          id: uid('notif'),
          targetRole: 'Admin',
          reminderKey: key,
          message: `Case for ${athName} has had no clinical action for 28h — reassignment available.`,
          createdAt: demoClock,
          read: false,
          linkView: 'dashboard',
        });
      }
    }
  }

  return added.length > 0 ? [...added, ...existingNotifications] : existingNotifications;
}

function syncAthleteFromCases(ath: Athlete, cases: MedicalCase[]): Athlete {
  const eff = computeEffectiveAthleteState(ath.id, cases, ath.otherAvailability);
  return {
    ...ath,
    availability: eff.availability,
    permittedActivities: eff.permittedActivities,
    notAllowedActivities: eff.notAllowedActivities,
    competitionAllowed: eff.competitionAllowed,
    coachInstruction: eff.coachInstruction,
    nextReviewDate: eff.nextReviewDate,
    estimateStart: eff.estimateStart,
    estimateEnd: eff.estimateEnd,
  };
}

function syncSessionsOnClockAdvance(
  sessions: TrainingSession[],
  athletes: Athlete[],
  cases: MedicalCase[],
  demoClock: string
): { sessions: TrainingSession[]; cases: MedicalCase[] } {
  const { date: today } = parseClock(demoClock);
  let nextCases = cases;

  const nextSessions = sessions.map((sess) => {
    if (
      sess.explicitState === 'Cancelled' ||
      sess.outcome === 'Not Conducted' ||
      sess.explicitState === 'Completed'
    ) {
      return sess;
    }
    const sessStartIso = `${sess.date}T${sess.startTime}`;
    if (sessStartIso <= demoClock && !sess.snapshotFrozen) {
      const nextSnap = { ...sess.availabilitySnapshot };
      const nextAtt = { ...sess.attendance };
      for (const aid of sess.athleteIds) {
        const ath = athletes.find((a) => a.id === aid);
        if (!ath) continue;
        const eff = computeEffectiveAthleteState(aid, nextCases, ath.otherAvailability);
        nextSnap[aid] = {
          status: eff.availability,
          permitted: [...eff.permittedActivities],
          notAllowed: [...eff.notAllowedActivities],
          competitionAllowed: eff.competitionAllowed,
          coachInstruction: eff.coachInstruction,
          reviewOverdue: Boolean(eff.nextReviewDate && eff.nextReviewDate < today),
        };
        const curAtt = nextAtt[aid];
        if (
          eff.hasMedicalUnfit &&
          eff.primaryCase &&
          (!curAtt || curAtt.status === 'Not Marked') &&
          !curAtt?.addedInError
        ) {
          const prevStatus = curAtt?.status ?? 'Not Marked';
          nextAtt[aid] = {
            ...curAtt,
            athleteId: aid,
            status: 'Unfit',
            unfitDerived: true,
            derivedFromCaseId: eff.primaryCase.id,
            reason: 'Unfit (derived)',
          };
          const primaryId = eff.primaryCase.id;
          nextCases = nextCases.map((c) =>
            c.id === primaryId
              ? {
                  ...c,
                  affectedAttendance: [
                    ...(c.affectedAttendance ?? []),
                    {
                      sessionId: sess.id,
                      athleteId: aid,
                      kind: 'UnfitDerived',
                      previousStatus: prevStatus,
                    },
                  ],
                }
              : c
          );
        }
      }
      return {
        ...sess,
        snapshotFrozen: true,
        availabilitySnapshot: nextSnap,
        attendance: nextAtt,
      };
    }
    return sess;
  });

  return { sessions: nextSessions, cases: nextCases };
}

function updateUpcomingSessionSnapshotsForAthlete(
  sessions: TrainingSession[],
  athlete: Athlete,
  cases: MedicalCase[],
  demoClock: string,
  excludeSessionId?: string
): TrainingSession[] {
  const { date: today } = parseClock(demoClock);
  const eff = computeEffectiveAthleteState(athlete.id, cases, athlete.otherAvailability);
  return sessions.map((sess) => {
    if (sess.id === excludeSessionId) return sess;
    if (
      sess.explicitState === 'Cancelled' ||
      sess.outcome === 'Not Conducted' ||
      sess.snapshotFrozen
    ) {
      return sess;
    }
    const sessStartIso = `${sess.date}T${sess.startTime}`;
    if (sessStartIso <= demoClock) return sess;
    if (!sess.athleteIds.includes(athlete.id)) return sess;
    return {
      ...sess,
      availabilitySnapshot: {
        ...sess.availabilitySnapshot,
        [athlete.id]: {
          status: eff.availability,
          permitted: [...eff.permittedActivities],
          notAllowed: [...eff.notAllowedActivities],
          competitionAllowed: eff.competitionAllowed,
          coachInstruction: eff.coachInstruction,
          reviewOverdue: Boolean(eff.nextReviewDate && eff.nextReviewDate < today),
        },
      },
    };
  });
}

const initialSeed = createSeedData();
const initialSyncedAthletes = initialSeed.athletes.map((a) =>
  syncAthleteFromCases(a, initialSeed.cases)
);
const initialSyncedStart = syncSessionsOnClockAdvance(
  initialSeed.sessions,
  initialSyncedAthletes,
  initialSeed.cases,
  DEFAULT_DEMO_CLOCK
);
const initialWithReminders = buildAttendanceReminders(
  initialSyncedStart.sessions,
  initialSeed.notifications,
  DEFAULT_DEMO_CLOCK,
  initialSeed.users
);
const initialNotifications = buildCaseInactionNotifications(
  initialSyncedStart.cases,
  initialSyncedAthletes,
  initialWithReminders,
  DEFAULT_DEMO_CLOCK
);

export const useAmsStore = create<AmsStore>((set, get) => ({
  ...initialSeed,
  athletes: initialSyncedAthletes,
  sessions: initialSyncedStart.sessions,
  cases: initialSyncedStart.cases,
  notifications: initialNotifications,
  demoClock: DEFAULT_DEMO_CLOCK,
  activeUserId: 'user-anil',
  activeRole: 'Admin',
  activeNav: 'calendar',
  selectedSessionId: null,
  selectedLoadSessionId: null,
  selectedAthleteId: null,
  selectedProgrammeId: null,
  selectedCaseId: null,
  darkMode: false,
  simulatedViewState: 'ready',
  lastUndo: null,
  deletedProgrammeAudits: [],
  libraryReturnTarget: null,
  libraryRouteFilters: { ...DEFAULT_LIBRARY_FILTERS },
  libraryBuilderContext: { mode: 'none' },
  libraryResultsContext: { tab: 'to-record', entryMode: 'list' },
  librarySaveStatus: { state: 'idle' },
  simulatedFailNextResultSave: false,
  athleteProfileInitialTab: 'overview',
  athleteTestBaselines: {},
  rankingContext: null,
  benchmarkPreTestId: null,

  setNav: (nav) => set({ activeNav: nav }),

  openLibrarySection: (nav, returnTarget) =>
    set((s) => ({
      activeNav: nav,
      libraryBuilderContext: { mode: 'none' },
      benchmarkPreTestId: null,
      libraryResultsContext:
        nav === 'library-results'
          ? { tab: s.libraryResultsContext.tab, entryMode: 'list' }
          : s.libraryResultsContext,
      libraryReturnTarget:
        returnTarget !== undefined ? returnTarget : s.libraryReturnTarget,
    })),

  openLibraryRankings: (ctx) =>
    set({
      activeNav: 'library-rankings',
      libraryBuilderContext: { mode: 'none' },
      rankingContext: ctx ?? null,
    }),

  openBenchmarkBuilderForTest: (testId) =>
    set((s) => ({
      activeNav: 'library-benchmarks',
      benchmarkPreTestId: testId,
      libraryBuilderContext: { mode: 'benchmark-create', step: 1 },
      libraryRouteFilters: { ...s.libraryRouteFilters, benchmarksTab: 'All' },
    })),

  openLibraryResults: (partial) =>
    set((s) => ({
      activeNav: 'library-results',
      libraryBuilderContext: { mode: 'none' },
      libraryResultsContext: {
        ...s.libraryResultsContext,
        ...partial,
      },
    })),

  setLibraryRouteFilters: (partial) =>
    set((s) => ({
      libraryRouteFilters: { ...s.libraryRouteFilters, ...partial },
    })),

  setLibraryBuilderContext: (ctx) => set({ libraryBuilderContext: ctx }),

  setLibrarySaveStatus: (status) => set({ librarySaveStatus: status }),

  triggerFailNextResultSave: () => set({ simulatedFailNextResultSave: true }),

  openSession: (sessionId) =>
    set({ selectedSessionId: sessionId, activeNav: 'session-detail' }),

  openSessionLoad: (sessionId) =>
    set({ selectedLoadSessionId: sessionId, activeNav: 'rpe' }),

  openAthleteProfile: (athleteId, initialTab) =>
    set({
      selectedAthleteId: athleteId,
      athleteProfileInitialTab: initialTab ?? 'overview',
      activeNav: 'athlete-profile',
    }),

  openProgramme: (programmeId) =>
    set({ selectedProgrammeId: programmeId, activeNav: 'programmes' }),

  openCase: (caseId) => {
    const state = get();
    const role = state.activeRole;
    const targetCase = state.cases.find((c) => c.id === caseId);
    if (
      (role !== 'Medic' && role !== 'Physiotherapist') ||
      (targetCase && !isInCaseCareTeam(targetCase, state.activeUserId, role) && hasCaseOwner(targetCase))
    ) {
      set({ selectedCaseId: caseId, activeNav: 'access-denied' });
      return;
    }
    set({ selectedCaseId: caseId, activeNav: 'cases' });
  },

  toggleDarkMode: () =>
    set((state) => {
      const next = !state.darkMode;
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next);
      }
      return { darkMode: next };
    }),

  setSimulatedViewState: (mode) => set({ simulatedViewState: mode }),

  switchPersona: (userId) =>
    set((state) => {
      const user = state.users.find((u) => u.id === userId);
      if (!user) return state;
      const nextRole = user.roles[0];
      return {
        activeUserId: userId,
        activeRole: nextRole,
        activeNav: 'calendar',
        selectedCaseId: null,
        selectedSessionId: null,
        selectedProgrammeId: null,
        selectedAthleteId: user.athleteId ?? null,
        libraryBuilderContext: { mode: 'none' },
        libraryReturnTarget: null,
      };
    }),

  switchRole: (role) =>
    set((state) => {
      const user = state.users.find((u) => u.id === state.activeUserId);
      if (!user || !user.roles.includes(role)) return state;
      const isClinical = role === 'Medic' || role === 'Physiotherapist';
      return {
        activeRole: role,
        activeNav: 'calendar',
        selectedCaseId: isClinical ? state.selectedCaseId : null,
        selectedSessionId: null,
        selectedProgrammeId: null,
        libraryBuilderContext: { mode: 'none' },
        libraryReturnTarget: null,
      };
    }),

  setDemoClock: (clockIso) =>
    set((state) => {
      const synced = syncSessionsOnClockAdvance(
        state.sessions,
        state.athletes,
        state.cases,
        clockIso
      );
      const withAttReminders = buildAttendanceReminders(
        synced.sessions,
        state.notifications,
        clockIso,
        state.users
      );
      const withCaseAlerts = buildCaseInactionNotifications(
        synced.cases,
        state.athletes,
        withAttReminders,
        clockIso
      );
      const nextToday = clockIso.slice(0, 10);
      const updatedConsents: Record<string, NutritionConsentRecord> = { ...state.nutritionConsents };
      for (const ath of state.athletes) {
        const rec = updatedConsents[ath.id];
        if (
          rec &&
          rec.choice === 'Accepted' &&
          rec.acceptedByUnder18Guardian &&
          getAgeOnDate(ath.dateOfBirth, nextToday) >= 18
        ) {
          updatedConsents[ath.id] = {
            ...rec,
            choice: 'Pending',
            turned18ReconsentPending: true,
          };
        }
      }

      // Strictly neutral "Review date passed" notifications for Nutritionist when plan/check-up reviewDate < nextToday
      const existingKeys = new Set(
        withCaseAlerts.map((n) => n.reminderKey).filter((k): k is string => Boolean(k))
      );
      const reviewNotifs: AppNotification[] = [];
      for (const ath of state.athletes) {
        if (ath.status === 'Deactivated') continue;
        const activeAssign = getActiveAssignmentsForAthlete(
          ath,
          state.nutritionAssignments,
          state.rosters,
          nextToday
        )[0];
        if (!activeAssign) continue;
        const consent = getAthleteConsentStatus(ath, updatedConsents, nextToday);
        if (!consent.hasActiveConsent) continue;

        const pubPlan = getPublishedPlanForAthlete(ath.id, state.nutritionPlans);
        if (pubPlan?.reviewDate && pubPlan.reviewDate < nextToday) {
          const rKey = `nutri-rev-plan-${pubPlan.id}-${pubPlan.reviewDate}`;
          if (!existingKeys.has(rKey)) {
            existingKeys.add(rKey);
            reviewNotifs.push({
              id: uid('notif'),
              targetUserId: activeAssign.nutritionistId,
              targetRole: 'Nutritionist',
              reminderKey: rKey,
              message: 'Review date passed',
              createdAt: clockIso,
              read: false,
              linkView: 'nutrition-queue',
            });
          }
        }
      }

      return {
        demoClock: clockIso,
        sessions: synced.sessions,
        cases: synced.cases,
        notifications:
          reviewNotifs.length > 0 ? [...reviewNotifs, ...withCaseAlerts] : withCaseAlerts,
        nutritionConsents: updatedConsents,
      };
    }),

  resetDemoData: () => {
    const fresh = createSeedData();
    const syncedAthletes = fresh.athletes.map((a) =>
      syncAthleteFromCases(a, fresh.cases)
    );
    const syncedStart = syncSessionsOnClockAdvance(
      fresh.sessions,
      syncedAthletes,
      fresh.cases,
      DEFAULT_DEMO_CLOCK
    );
    const withAtt = buildAttendanceReminders(
      syncedStart.sessions,
      fresh.notifications,
      DEFAULT_DEMO_CLOCK,
      fresh.users
    );
    const withAll = buildCaseInactionNotifications(
      syncedStart.cases,
      syncedAthletes,
      withAtt,
      DEFAULT_DEMO_CLOCK
    );
    set({
      ...fresh,
      athletes: syncedAthletes,
      sessions: syncedStart.sessions,
      cases: syncedStart.cases,
      notifications: withAll,
      demoClock: DEFAULT_DEMO_CLOCK,
      activeUserId: 'user-anil',
      activeRole: 'Admin',
      activeNav: 'calendar',
      selectedSessionId: null,
      selectedLoadSessionId: null,
      selectedAthleteId: null,
      selectedProgrammeId: null,
      selectedCaseId: null,
      simulatedViewState: 'ready',
      lastUndo: null,
      deletedProgrammeAudits: [],
      libraryReturnTarget: null,
      libraryRouteFilters: { ...DEFAULT_LIBRARY_FILTERS },
      libraryBuilderContext: { mode: 'none' },
      libraryResultsContext: { tab: 'to-record', entryMode: 'list' },
      librarySaveStatus: { state: 'idle' },
      simulatedFailNextResultSave: false,
      athleteProfileInitialTab: 'overview',
      athleteTestBaselines: {},
      rankingContext: null,
      benchmarkPreTestId: null,
    });
  },

  undoLastAction: () =>
    set((state) => {
      if (!state.lastUndo) return state;
      return {
        ...state.lastUndo.data,
        lastUndo: null,
      };
    }),

  simulateEvent: (type) => {
    const state = get();
    const { date: today } = parseClock(state.demoClock);
    if (type === 'hooper') {
      const existing = state.hooperEntries.find(
        (h) => h.athleteId === 'ath-riya' && h.date === today
      );
      if (!existing) {
        get().submitHooperCheck({
          athleteId: 'ath-riya',
          sleep: 2,
          stress: 2,
          fatigue: 2,
          soreness: 2,
          sleepHours: 8.0,
          painOrIllnessFlag: false,
        });
      }
      return 'Riya Menon submitted today’s Morning Check (Hooper 8).';
    }
    if (type === 'medic-off-duty') {
      set((s) => ({
        users: s.users.map((u) =>
          u.id === 'user-meera' ? { ...u, onDuty: false } : u
        ),
        notifications: [
          {
            id: uid('notif'),
            targetRole: 'Admin',
            message: 'On-duty medical roster updated: Dr. Meera Rao is now off duty.',
            createdAt: s.demoClock,
            read: false,
          },
          ...s.notifications,
        ],
      }));
      return 'Dr. Meera Rao toggled Off Duty.';
    }
    set((s) => ({
      sessions: s.sessions.map((sess) => {
        if (sess.date === today && sess.rosterId === 'roster-badminton' && !isSessionPrivate(sess)) {
          const rec = sess.attendance['ath-nikhil'];
          if (rec) {
            return {
              ...sess,
              attendance: {
                ...sess.attendance,
                'ath-nikhil': {
                  ...rec,
                  status: 'Present',
                  rpe: 10,
                  minutesOverride: 150,
                },
              },
            };
          }
        }
        return sess;
      }),
    }));
    return 'Recorded high session RPE load spike (1500 AU) for Niharika Subramanian.';
  },

  markNotificationRead: (id) =>
    set((s) => ({
      notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    })),

  markAllNotificationsRead: () =>
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
    })),

  updateSettings: (partial) =>
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Update centre settings'),
      settings: { ...s.settings, ...partial },
    })),

  updateLoadPlanRanges: (lowerPct, upperPct) => {
    const s = get();
    if (s.activeRole !== 'Admin') return false;
    if (
      !Number.isFinite(lowerPct) ||
      !Number.isFinite(upperPct) ||
      lowerPct <= 0 ||
      lowerPct >= 100 ||
      upperPct <= 100 ||
      upperPct > 200
    ) {
      return false;
    }
    const actor = s.users.find((u) => u.id === s.activeUserId);
    const roundedLower = Math.round(lowerPct);
    const roundedUpper = Math.round(upperPct);
    set((prev) => ({
      lastUndo: captureSnapshot(prev, 'Update Weekly load vs plan ranges'),
      settings: {
        ...prev.settings,
        loadPlanLowerPct: roundedLower,
        loadPlanUpperPct: roundedUpper,
        loadPlanRangeUpdatedBy: actor?.name ?? 'Admin',
        loadPlanRangeUpdatedAt: prev.demoClock,
      },
    }));
    return true;
  },

  createRoster: (input) => {
    const id = uid('roster');
    const memberIds = input.athleteIds ?? [];
    set((s) => {
      const newRoster: Roster = {
        id,
        name: input.name,
        sport: input.sport,
        gender: input.gender,
        coachIds: input.coachIds,
        teamManagerIds: [input.teamManagerId],
        athleteIds: memberIds,
      };
      return {
        lastUndo: captureSnapshot(s, `Create roster ${input.name}`),
        rosters: [...s.rosters, newRoster],
        athletes: s.athletes.map((a) =>
          memberIds.includes(a.id) ? { ...a, rosterId: id } : a
        ),
      };
    });
    return id;
  },

  updateRoster: (rosterId, partial) =>
    set((s) => {
      const existing = s.rosters.find((r) => r.id === rosterId);
      if (!existing) return s;
      const nextMemberIds = partial.athleteIds ?? existing.athleteIds;
      const prevSet = new Set(existing.athleteIds);
      const nextSet = new Set(nextMemberIds);
      const addedIds = nextMemberIds.filter((id) => !prevSet.has(id));
      const removedIds = existing.athleteIds.filter((id) => !nextSet.has(id));
      const { date: today } = parseClock(s.demoClock);

      const activeRosterAssignments = s.nutritionAssignments.filter(
        (a) =>
          a.targetType === 'Roster' &&
          a.rosterId === rosterId &&
          getAssignmentStatus(a, today) !== 'Ended'
      );

      let nextPrompts = [...s.nutritionRosterJoinPrompts];
      if (activeRosterAssignments.length > 0 && addedIds.length > 0) {
        for (const assign of activeRosterAssignments) {
          for (const aid of addedIds) {
            if (assign.coveredAthleteIds.includes(aid)) continue;
            const existsPending = nextPrompts.some(
              (p) =>
                p.assignmentId === assign.id &&
                p.athleteId === aid &&
                p.status === 'Pending'
            );
            if (!existsPending) {
              nextPrompts = [
                {
                  id: uid('nutri-join'),
                  assignmentId: assign.id,
                  rosterId,
                  athleteId: aid,
                  createdAt: s.demoClock,
                  status: 'Pending',
                },
                ...nextPrompts,
              ];
            }
          }
        }
      }

      if (removedIds.length > 0) {
        nextPrompts = nextPrompts.map((p) =>
          p.rosterId === rosterId && removedIds.includes(p.athleteId) && p.status === 'Pending'
            ? { ...p, status: 'Not now', decidedAt: s.demoClock, decidedByName: 'System' }
            : p
        );
      }

      const nextAssignments =
        removedIds.length > 0
          ? s.nutritionAssignments.map((a) =>
              a.targetType === 'Roster' && a.rosterId === rosterId
                ? {
                    ...a,
                    coveredAthleteIds: a.coveredAthleteIds.filter(
                      (id) => !removedIds.includes(id)
                    ),
                  }
                : a
            )
          : s.nutritionAssignments;

      return {
        lastUndo: captureSnapshot(s, `Update roster ${partial.name ?? existing.name}`),
        rosters: s.rosters.map((r) =>
          r.id === rosterId
            ? {
                ...r,
                ...partial,
                athleteIds: nextMemberIds,
              }
            : r
        ),
        athletes: s.athletes.map((a) => {
          if (nextMemberIds.includes(a.id)) return { ...a, rosterId };
          if (a.rosterId === rosterId) return { ...a, rosterId: '' };
          return a;
        }),
        nutritionAssignments: nextAssignments,
        nutritionRosterJoinPrompts: nextPrompts,
      };
    }),

  updateRosterMembers: (rosterId, athleteIds) => {
    get().updateRoster(rosterId, { athleteIds });
  },

  deleteRoster: (rosterId) =>
    set((s) => {
      const target = s.rosters.find((r) => r.id === rosterId);
      if (!target) return s;
      return {
        lastUndo: captureSnapshot(s, `Delete roster ${target.name}`),
        rosters: s.rosters.filter((r) => r.id !== rosterId),
        programmes: s.programmes.map((p) => ({
          ...p,
          rosterIds: p.rosterIds.filter((rid) => rid !== rosterId),
        })),
        athletes: s.athletes.map((a) =>
          a.rosterId === rosterId ? { ...a, rosterId: '' } : a
        ),
        sessions: s.sessions.map((sess) => {
          if (sess.rosterId !== rosterId) return sess;
          const lc = deriveSessionLifecycle(sess, s.demoClock);
          if (lc === 'Upcoming') {
            return {
              ...sess,
              rosterId: '',
              rosterNameSnapshot: undefined,
              audit: [
                ...sess.audit,
                makeAudit(s, 'Roster Assignment', target.name, 'Removed', 'Roster deleted'),
              ],
            };
          }
          return {
            ...sess,
            rosterId: '',
            rosterNameSnapshot: sess.rosterNameSnapshot ?? target.name,
          };
        }),
      };
    }),

  createVenue: (input) =>
    set((s) => ({
      lastUndo: captureSnapshot(s, `Create venue ${input.name}`),
      venues: [
        ...s.venues,
        {
          id: uid('venue'),
          name: input.name,
          centre: input.centre?.trim() || undefined,
          notes: input.notes?.trim() || undefined,
        },
      ],
    })),

  updateVenue: (venueId, partial) =>
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Update venue'),
      venues: s.venues.map((v) =>
        v.id === venueId
          ? {
              ...v,
              name: partial.name !== undefined ? partial.name.trim() : v.name,
              centre: partial.centre !== undefined ? partial.centre.trim() || undefined : v.centre,
              notes: partial.notes !== undefined ? partial.notes.trim() || undefined : v.notes,
            }
          : v
      ),
    })),

  createProgramme: (input) => {
    const state = get();
    if (state.activeRole === 'Athlete') return '';
    const { date: today } = parseClock(state.demoClock);
    if (input.endDate < input.startDate || input.endDate < today) {
      return '';
    }
    const nameKey = input.name.trim().toLowerCase();
    const duplicate = state.programmes.some(
      (p) =>
        p.sport === input.sport &&
        p.status !== 'Cancelled' &&
        p.name.trim().toLowerCase() === nameKey
    );
    if (duplicate) return '';

    const id = uid('prog');
    const derivedStatus: Programme['status'] =
      input.startDate > today ? 'Upcoming' : 'Ongoing';
    set((s) => ({
      lastUndo: captureSnapshot(s, `Create programme ${input.name}`),
      programmes: [
        ...s.programmes,
        {
          ...input,
          name: input.name.trim(),
          id,
          status: input.status ?? derivedStatus,
          ownerId: s.activeUserId,
          ownerRole: s.activeRole,
          collaboratorIds: input.collaboratorIds ?? [],
          audit: [makeAudit(s, 'Programme', 'None', `Created (${derivedStatus})`)],
        },
      ],
    }));
    return id;
  },

  updateProgramme: (id, partial, reason) =>
    set((s) => {
      const target = s.programmes.find((p) => p.id === id);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      if (!target || !canEditProgramme(target, actor, s.activeRole)) return s;
      if (target.status === 'Completed' || target.status === 'Cancelled') return s;

      if (partial.endDate && partial.startDate && partial.endDate < partial.startDate) {
        return s;
      }

      if (target.status === 'Ongoing' && partial.endDate && partial.endDate < target.endDate) {
        // Ongoing: shorten endDate only to the last session with attendance marked or Not Conducted
        const progSessions = s.sessions.filter((sess) => sess.programmeId === id);
        let latestLockedDate: string | null = null;
        for (const sess of progSessions) {
          const hasAttendanceMarked = Object.values(sess.attendance).some(
            (r) => r.status !== 'Not Marked'
          );
          if (hasAttendanceMarked || sess.outcome === 'Not Conducted') {
            if (!latestLockedDate || sess.date > latestLockedDate) {
              latestLockedDate = sess.date;
            }
          }
        }
        if (latestLockedDate && partial.endDate < latestLockedDate) {
          return s;
        }
      }

      return {
        lastUndo: captureSnapshot(s, 'Update programme'),
        programmes: s.programmes.map((p) =>
          p.id === id
            ? {
                ...p,
                ...partial,
                audit: [
                  ...p.audit,
                  makeAudit(s, 'Programme', p.status, partial.status ?? 'Updated', reason),
                ],
              }
            : p
        ),
      };
    }),

  manageProgrammeCollaborators: (programmeId, collaboratorIds, reason) =>
    set((s) => {
      const target = s.programmes.find((p) => p.id === programmeId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      if (!target || !canEditProgramme(target, actor, s.activeRole)) return s;
      if (target.status === 'Completed' || target.status === 'Cancelled') return s;
      // Removing a collaborator keeps all their sessions (managed by the owner)
      return {
        lastUndo: captureSnapshot(s, 'Update programme collaborators'),
        programmes: s.programmes.map((p) =>
          p.id === programmeId
            ? {
                ...p,
                collaboratorIds,
                audit: [
                  ...p.audit,
                  makeAudit(
                    s,
                    'Collaborators',
                    `${p.collaboratorIds.length} staff`,
                    `${collaboratorIds.length} staff`,
                    reason
                  ),
                ],
              }
            : p
        ),
      };
    }),

  manageProgrammeParticipants: (programmeId, rosterIds, individualAthleteIds, reason) =>
    set((s) => {
      const target = s.programmes.find((p) => p.id === programmeId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      if (!target || !canEditProgramme(target, actor, s.activeRole)) return s;
      if (target.status === 'Completed' || target.status === 'Cancelled') return s;

      const oldPool = new Set(getProgrammeAthleteIds(target, s.rosters));
      const updatedProg: Programme = { ...target, rosterIds, individualAthleteIds };
      const newPool = new Set(getProgrammeAthleteIds(updatedProg, s.rosters));

      const removedAthletes = new Set([...oldPool].filter((id) => !newPool.has(id)));
      const addedAthletes = [...newPool].filter((id) => !oldPool.has(id));

      // Upcoming sessions sync: removed athletes drop from Upcoming sessions only;
      // added athletes join from the next Upcoming non-private session onward.
      const upcomingIdsSorted = s.sessions
        .filter(
          (sess) =>
            sess.programmeId === programmeId &&
            deriveSessionLifecycle(sess, s.demoClock) === 'Upcoming' &&
            !isSessionPrivate(sess)
        )
        .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
        .map((sess) => sess.id);

      const nextSessions = s.sessions.map((sess) => {
        if (sess.programmeId !== programmeId) return sess;
        const lc = deriveSessionLifecycle(sess, s.demoClock);
        if (lc !== 'Upcoming') return sess;

        let nextIds = sess.athleteIds.filter((aid) => !removedAthletes.has(aid));
        if (upcomingIdsSorted.includes(sess.id) && addedAthletes.length > 0) {
          const merged = new Set(nextIds);
          for (const aid of addedAthletes) merged.add(aid);
          nextIds = Array.from(merged);
        }

        const nextAttendance: TrainingSession['attendance'] = {};
        const nextSnap: TrainingSession['availabilitySnapshot'] = {};
        for (const aid of nextIds) {
          const ath = s.athletes.find((a) => a.id === aid);
          nextAttendance[aid] = sess.attendance[aid] ?? {
            athleteId: aid,
            status: 'Not Marked',
          };
          nextSnap[aid] = sess.availabilitySnapshot[aid] ?? {
            status: ath?.availability ?? 'Fit',
            permitted: ath?.permittedActivities ?? [],
          };
        }

        return {
          ...sess,
          athleteIds: nextIds,
          attendance: nextAttendance,
          availabilitySnapshot: nextSnap,
          audit: [
            ...sess.audit,
            makeAudit(
              s,
              'Programme Participant Sync',
              `${sess.athleteIds.length} athletes`,
              `${nextIds.length} athletes`,
              reason
            ),
          ],
        };
      });

      return {
        lastUndo: captureSnapshot(s, 'Update programme participants'),
        programmes: s.programmes.map((p) =>
          p.id === programmeId
            ? {
                ...p,
                rosterIds,
                individualAthleteIds,
                audit: [
                  ...p.audit,
                  makeAudit(
                    s,
                    'Participants',
                    `${oldPool.size} athletes`,
                    `${newPool.size} athletes`,
                    reason
                  ),
                ],
              }
            : p
        ),
        sessions: nextSessions,
      };
    }),

  cancelProgramme: (programmeId, reason) =>
    set((s) => {
      const target = s.programmes.find((p) => p.id === programmeId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      if (!target || target.status !== 'Upcoming') return s;
      if (!canEditProgramme(target, actor, s.activeRole)) return s;

      return {
        lastUndo: captureSnapshot(s, `Cancel programme ${target.name}`),
        programmes: s.programmes.map((p) =>
          p.id === programmeId
            ? {
                ...p,
                status: 'Cancelled',
                audit: [...p.audit, makeAudit(s, 'Programme Status', 'Upcoming', 'Cancelled', reason)],
              }
            : p
        ),
        sessions: s.sessions.map((sess) => {
          if (sess.programmeId !== programmeId) return sess;
          if (deriveSessionLifecycle(sess, s.demoClock) !== 'Upcoming') return sess;
          return {
            ...sess,
            explicitState: 'Cancelled',
            audit: [
              ...sess.audit,
              makeAudit(s, 'Lifecycle', 'Upcoming', 'Cancelled', `Programme cancelled: ${reason}`),
            ],
          };
        }),
      };
    }),

  deleteProgramme: (programmeId, reason) =>
    set((s) => {
      const target = s.programmes.find((p) => p.id === programmeId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      if (!target || target.status !== 'Upcoming') return s;
      if (!canEditProgramme(target, actor, s.activeRole)) return s;

      const auditEntry = makeAudit(
        s,
        'Programme Deleted',
        `${target.name} (${target.sport})`,
        'Deleted permanently',
        reason
      );

      return {
        lastUndo: captureSnapshot(s, `Delete programme ${target.name}`),
        programmes: s.programmes.filter((p) => p.id !== programmeId),
        sessions: s.sessions.filter(
          (sess) =>
            !(
              sess.programmeId === programmeId &&
              deriveSessionLifecycle(sess, s.demoClock) === 'Upcoming'
            )
        ),
        selectedProgrammeId:
          s.selectedProgrammeId === programmeId ? null : s.selectedProgrammeId,
        deletedProgrammeAudits: [auditEntry, ...s.deletedProgrammeAudits],
      };
    }),

  scheduleSession: (input) => {
    const state = get();
    if (state.activeRole === 'Athlete') return '';
    if (input.type === 'Psychology' && state.activeRole !== 'Psychologist') return '';

    const prog = state.programmes.find((p) => p.id === input.programmeId);
    if (!prog) return '';

    const isPriv = isPrivateSessionSpec(input.type, state.activeRole);
    const eligibleRoles = getEligibleSupervisorRoles(input.type, isPriv);
    if (eligibleRoles && input.supervisorIds.length > 0 && !eligibleRoles.includes(input.supervisorRole)) {
      return '';
    }

    const weeks = input.recurringWeeks && input.recurringWeeks > 1 ? input.recurringWeeks : 1;
    const isOwnerOrAdmin =
      state.activeRole === 'Admin' ||
      (prog.ownerId === state.activeUserId && prog.ownerRole === state.activeRole);
    const allowNonParticipants = weeks === 1 && isOwnerOrAdmin;

    const roster = state.rosters.find((r) => r.id === input.rosterId);
    const progAthletePool = getProgrammeAthleteIds(prog, state.rosters);
    const activeAthleteIdsSet = new Set(
      state.athletes.filter((a) => a.status !== 'Deactivated').map((a) => a.id)
    );
    const athIds =
      input.athleteIds && input.athleteIds.length > 0
        ? input.athleteIds.filter(
            (id) => activeAthleteIdsSet.has(id) && (allowNonParticipants || progAthletePool.includes(id))
          )
        : roster
        ? roster.athleteIds.filter((id) => activeAthleteIdsSet.has(id) && progAthletePool.includes(id))
        : progAthletePool.filter((id) => activeAthleteIdsSet.has(id));

    const collectLoad = !isLoadCollectionAllowed(input.type)
      ? false
      : isLoadCollectionSwitchable(input.type)
      ? input.collectLoad ?? getDefaultCollectLoad(input.type)
      : true;

    const canPlanOnThis =
      collectLoad &&
      (input.type === 'Recovery' &&
      (state.activeRole === 'Medic' || state.activeRole === 'Physiotherapist')
        ? input.supervisorIds.includes(state.activeUserId)
        : state.activeRole === 'Admin' ||
          ((state.activeRole === 'Coach' || state.activeRole === 'S&C Coach') &&
            input.supervisorIds.includes(state.activeUserId)));

    const plannedEffort =
      canPlanOnThis &&
      typeof input.plannedEffort === 'number' &&
      input.plannedEffort >= 1 &&
      input.plannedEffort <= 10
        ? Math.round(input.plannedEffort)
        : undefined;

    const recurrenceGroupId = weeks > 1 ? uid('recgrp') : undefined;
    const createdIds: string[] = [];
    const newSessions: TrainingSession[] = [];
    const newNotifs: AppNotification[] = [];

    for (let w = 0; w < weeks; w++) {
      const dateStr = addDays(input.date, w * 7);
      const id = uid('sess');
      createdIds.push(id);
      const attendance: TrainingSession['attendance'] = {};
      const availabilitySnapshot: TrainingSession['availabilitySnapshot'] = {};
      for (const aid of athIds) {
        const ath = state.athletes.find((a) => a.id === aid);
        const eff = computeEffectiveAthleteState(aid, state.cases, ath?.otherAvailability);
        const startsAtOrBeforeNow = `${dateStr}T${input.startTime}` <= state.demoClock;
        const autoUnfit = startsAtOrBeforeNow && eff.hasMedicalUnfit && Boolean(eff.primaryCase);
        attendance[aid] = autoUnfit
          ? {
              athleteId: aid,
              status: 'Unfit',
              unfitDerived: true,
              derivedFromCaseId: eff.primaryCase!.id,
              reason: 'Unfit (derived)',
            }
          : { athleteId: aid, status: 'Not Marked' };
        availabilitySnapshot[aid] = {
          status: eff.availability,
          permitted: [...eff.permittedActivities],
          notAllowed: [...eff.notAllowedActivities],
          competitionAllowed: eff.competitionAllowed,
          coachInstruction: eff.coachInstruction,
        };
      }
      const baseSession: TrainingSession = {
        id,
        title: input.title,
        type: input.type,
        programmeId: input.programmeId,
        rosterId: input.rosterId,
        rosterNameSnapshot: roster?.name ?? prog.name,
        athleteIds: athIds,
        snapshotFrozen: false,
        availabilitySnapshot,
        venueId: input.venueId,
        supervisorId: input.supervisorIds[0] ?? '',
        supervisorIds: [...input.supervisorIds],
        supervisorRole: input.supervisorRole,
        createdById: state.activeUserId,
        createdByRole: state.activeRole,
        isPrivate: isPriv,
        collectLoad,
        plannedEffort,
        date: dateStr,
        startTime: input.startTime,
        endTime: input.endTime,
        notes: input.notes ?? '',
        attendance,
        isReconstructed: Boolean(input.reconstructedReason),
        reconstructedReason: input.reconstructedReason,
        recurrenceGroupId,
        audit: [
          makeAudit(
            state,
            'Session Scheduled',
            'None',
            `${dateStr} ${input.startTime}–${input.endTime}`,
            input.reconstructedReason
          ),
        ],
      };
      if (
        input.sessionTests &&
        input.sessionTests.length > 0 &&
        !isPriv &&
        !isRehabSession(baseSession)
      ) {
        baseSession.sessionTests = input.sessionTests.map((st, idx) => {
          const t = state.libraryTests.find((x) => x.id === st.testId);
          return {
            ...st,
            order: idx,
            roundLink: t
              ? resolveAutoRoundLink(baseSession, t, state.testingRounds, st.roundLink)
              : st.roundLink,
          };
        });
      }
      newSessions.push(baseSession);

      if (isPriv && w === 0) {
        for (const supId of input.supervisorIds) {
          if (supId !== state.activeUserId) {
            newNotifs.push({
              id: uid('notif'),
              targetUserId: supId,
              targetRole: input.supervisorRole,
              sessionId: id,
              message: `New private session scheduled (${dateStr} ${input.startTime}).`,
              createdAt: state.demoClock,
              read: false,
            });
          }
        }
        for (const aid of athIds) {
          const athUser = state.users.find((u) => u.athleteId === aid);
          if (athUser) {
            newNotifs.push({
              id: uid('notif'),
              targetUserId: athUser.id,
              targetRole: 'Athlete',
              sessionId: id,
              message: `New private session scheduled (${dateStr} ${input.startTime}).`,
              createdAt: state.demoClock,
              read: false,
            });
          }
        }
      }
    }

    set((s) => ({
      lastUndo: captureSnapshot(s, `Schedule ${input.title}`),
      sessions: [...s.sessions, ...newSessions],
      notifications: newNotifs.length > 0 ? [...newNotifs, ...s.notifications] : s.notifications,
    }));

    return createdIds[0];
  },

  editSession: (sessionId, partial, reason) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      const prog = s.programmes.find((p) => p.id === target?.programmeId);
      if (!target || !canEditOrCancelSession(target, prog, actor, s.activeRole, s.demoClock)) {
        return s;
      }
      // Cannot change a session to or from Psychology
      if (
        partial.type &&
        partial.type !== target.type &&
        (target.type === 'Psychology' || partial.type === 'Psychology')
      ) {
        return s;
      }

      const nextType = partial.type ?? target.type;
      const nextIsPriv = nextType === 'Psychology';
      const nextSupIds = partial.supervisorIds ?? target.supervisorIds;
      const nextSupRole = partial.supervisorRole ?? target.supervisorRole;

      const nextCollectLoad = !isLoadCollectionAllowed(nextType)
        ? false
        : isLoadCollectionSwitchable(nextType)
        ? partial.collectLoad ?? target.collectLoad ?? getDefaultCollectLoad(nextType)
        : true;

      let nextPlannedEffort = target.plannedEffort;
      if (!nextCollectLoad) {
        nextPlannedEffort = undefined;
      } else if (partial.plannedEffort !== undefined) {
        nextPlannedEffort =
          partial.plannedEffort === null
            ? undefined
            : Math.max(1, Math.min(10, Math.round(partial.plannedEffort)));
      }

      const progAthletePool = prog ? getProgrammeAthleteIds(prog, s.rosters) : target.athleteIds;
      const isOwnerOrAdmin =
        s.activeRole === 'Admin' ||
        Boolean(prog && prog.ownerId === s.activeUserId && prog.ownerRole === s.activeRole);
      const allowNonParticipants = !target.recurrenceGroupId && isOwnerOrAdmin;
      const rawAthIds = partial.athleteIds ?? target.athleteIds;
      const nextAthIds = allowNonParticipants
        ? rawAthIds
        : rawAthIds.filter((id) => progAthletePool.includes(id) || target.athleteIds.includes(id));

      const nextAttendance = { ...target.attendance };
      const nextSnap = { ...target.availabilitySnapshot };
      for (const aid of nextAthIds) {
        const ath = s.athletes.find((a) => a.id === aid);
        if (!nextAttendance[aid]) nextAttendance[aid] = { athleteId: aid, status: 'Not Marked' };
        if (!nextSnap[aid]) {
          nextSnap[aid] = {
            status: ath?.availability ?? 'Fit',
            permitted: ath?.permittedActivities ?? [],
          };
        }
      }

      return {
        lastUndo: captureSnapshot(s, `Edit ${target.title}`),
        sessions: s.sessions.map((sess) => {
          if (sess.id !== sessionId) return sess;
          const updatedSess: TrainingSession = {
            ...sess,
            title: partial.title ?? sess.title,
            type: nextType,
            isPrivate: nextIsPriv,
            collectLoad: nextCollectLoad,
            plannedEffort: nextPlannedEffort,
            venueId: partial.venueId ?? sess.venueId,
            supervisorIds: nextSupIds,
            supervisorId: nextSupIds[0] ?? '',
            supervisorRole: nextSupRole,
            athleteIds: nextAthIds,
            attendance: nextAttendance,
            availabilitySnapshot: nextSnap,
            date: partial.date ?? sess.date,
            startTime: partial.startTime ?? sess.startTime,
            endTime: partial.endTime ?? sess.endTime,
            notes: partial.notes ?? sess.notes,
            audit: [
              ...sess.audit,
              makeAudit(s, 'Session Edited', sess.title, partial.title ?? 'Updated', reason),
            ],
          };
          if (partial.sessionTests !== undefined) {
            if (nextIsPriv || isRehabSession(updatedSess)) {
              updatedSess.sessionTests = undefined;
            } else {
              updatedSess.sessionTests = partial.sessionTests.map((st, idx) => {
                const t = s.libraryTests.find((x) => x.id === st.testId);
                return {
                  ...st,
                  order: idx,
                  roundLink: t
                    ? resolveAutoRoundLink(updatedSess, t, s.testingRounds, st.roundLink)
                    : st.roundLink,
                };
              });
            }
          }
          return updatedSess;
        }),
      };
    }),

  rescheduleSession: (sessionId, newDate, newStartTime, newEndTime, scope, reason) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      const prog = s.programmes.find((p) => p.id === target?.programmeId);
      if (!target || !canEditOrCancelSession(target, prog, actor, s.activeRole, s.demoClock)) {
        return s;
      }
      const dayDelta = diffDays(target.date, newDate);
      return {
        lastUndo: captureSnapshot(s, `Reschedule ${target.title}`),
        sessions: s.sessions.map((sess) => {
          const isMatch =
            sess.id === sessionId ||
            (scope === 'following' &&
              target.recurrenceGroupId &&
              sess.recurrenceGroupId === target.recurrenceGroupId &&
              sess.date >= target.date &&
              deriveSessionLifecycle(sess, s.demoClock) === 'Upcoming');
          if (!isMatch) return sess;
          const updatedDate = sess.id === sessionId ? newDate : addDays(sess.date, dayDelta);
          return {
            ...sess,
            date: updatedDate,
            startTime: newStartTime,
            endTime: newEndTime,
            audit: [
              ...sess.audit,
              makeAudit(
                s,
                'Schedule',
                `${sess.date} ${sess.startTime}–${sess.endTime}`,
                `${updatedDate} ${newStartTime}–${newEndTime}`,
                reason
              ),
            ],
          };
        }),
      };
    }),

  assignPrivateSupervisor: (sessionId, supervisorId, supervisorRole, reason) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      if (!target || !canAssignPrivateSupervisor(target, s.activeRole)) return s;
      if (supervisorId === s.activeUserId) return s; // Admin cannot assign themselves
      if (supervisorRole !== 'Psychologist') return s;
      const sup = s.users.find((u) => u.id === supervisorId);
      if (!sup || !sup.roles.includes('Psychologist')) return s;

      // Double-booking check across ALL roles
      const clash = s.sessions.some(
        (other) =>
          other.id !== sessionId &&
          other.explicitState !== 'Cancelled' &&
          other.date === target.date &&
          getSessionSupervisorIds(other).includes(supervisorId) &&
          sessionsOverlap(target.startTime, target.endTime, other.startTime, other.endTime)
      );
      if (clash) return s;

      const existingIds = getSessionSupervisorIds(target);
      const nextIds = existingIds.includes(supervisorId)
        ? existingIds
        : [...existingIds, supervisorId];

      return {
        lastUndo: captureSnapshot(s, 'Assign Psychologist supervisor'),
        sessions: s.sessions.map((sess) =>
          sess.id === sessionId
            ? {
                ...sess,
                supervisorId: sess.supervisorId || supervisorId,
                supervisorIds: nextIds,
                supervisorRole: 'Psychologist',
                audit: [
                  ...sess.audit,
                  makeAudit(
                    s,
                    'Supervisor Assignment',
                    existingIds.length === 0 ? 'Unassigned' : `${existingIds.length} assigned`,
                    'Psychologist assigned',
                    reason || 'Assigned by Admin'
                  ),
                ],
              }
            : sess
        ),
        notifications: [
          {
            id: uid('notif'),
            targetUserId: supervisorId,
            targetRole: 'Psychologist',
            sessionId,
            message: `You have been assigned to a private session (${target.date} ${target.startTime}).`,
            createdAt: s.demoClock,
            read: false,
          },
          ...s.notifications,
        ],
      };
    }),

  addSubstituteSupervisor: (sessionId, userId, role, reason) => {
    const state = get();
    const target = state.sessions.find((x) => x.id === sessionId);
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const prog = state.programmes.find((p) => p.id === target?.programmeId);
    if (!target || !canAddSubstitute(target, prog, actor, state.activeRole, state.demoClock)) {
      return false;
    }
    if (isSessionPrivate(target)) {
      if (role !== 'Psychologist') return false;
      if (state.activeRole === 'Admin' && userId === state.activeUserId) return false;
    }
    const subUser = state.users.find((u) => u.id === userId);
    if (!subUser || !subUser.roles.includes(role)) return false;
    if (getSessionSupervisorIds(target).includes(userId)) return false;

    const clash = state.sessions.some(
      (other) =>
        other.id !== sessionId &&
        other.explicitState !== 'Cancelled' &&
        other.date === target.date &&
        getSessionSupervisorIds(other).includes(userId) &&
        sessionsOverlap(target.startTime, target.endTime, other.startTime, other.endTime)
    );
    if (clash) return false;

    const priv = isSessionPrivate(target);
    set((s) => ({
      lastUndo: captureSnapshot(s, `Add substitute (${subUser.name})`),
      sessions: s.sessions.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              substitutes: [
                ...(sess.substitutes ?? []),
                {
                  userId,
                  role,
                  addedById: s.activeUserId,
                  addedAt: s.demoClock,
                  reason,
                },
              ],
              audit: [
                ...sess.audit,
                makeAudit(
                  s,
                  'Substitute Supervisor',
                  'Primary supervisor(s) kept',
                  priv ? `Substitute assigned (${role})` : `${subUser.name} (${role})`,
                  reason
                ),
              ],
            }
          : sess
      ),
      notifications: [
        {
          id: uid('notif'),
          targetUserId: userId,
          targetRole: role,
          sessionId,
          message: priv
            ? `You have been added as a substitute supervisor on a private session (${target.date} ${target.startTime}).`
            : `You have been added as a substitute supervisor on "${target.title}" (${target.date} ${target.startTime}).`,
          createdAt: s.demoClock,
          read: false,
        },
        ...s.notifications,
      ],
    }));
    return true;
  },

  addAthleteAfterStart: (sessionId, athleteId, reason) => {
    const state = get();
    const target = state.sessions.find((x) => x.id === sessionId);
    const actor = state.users.find((u) => u.id === state.activeUserId);
    if (!target) return false;
    const lc = deriveSessionLifecycle(target, state.demoClock);
    if (lc !== 'Ongoing' && lc !== 'Completed') return false;

    const allowed = isSessionPrivate(target)
      ? canViewSessionDetails(target, actor, state.activeRole) &&
        isSupervisorInRole(target, state.activeUserId, state.activeRole)
      : state.activeRole === 'Admin' ||
        isSupervisorInRole(target, state.activeUserId, state.activeRole);
    if (!allowed) return false;

    const ath = state.athletes.find((a) => a.id === athleteId && a.status !== 'Deactivated');
    if (!ath || target.athleteIds.includes(athleteId)) return false;

    set((s) => ({
      lastUndo: captureSnapshot(s, `Add ${ath.name} after start`),
      sessions: s.sessions.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              snapshotFrozen: true,
              athleteIds: [...sess.athleteIds, athleteId],
              availabilitySnapshot: {
                ...sess.availabilitySnapshot,
                [athleteId]: {
                  status: ath.availability,
                  permitted: [...ath.permittedActivities],
                },
              },
              attendance: {
                ...sess.attendance,
                [athleteId]: {
                  athleteId,
                  status: 'Not Marked',
                  addedAfterStart: true,
                  addedAfterStartReason: reason,
                },
              },
              audit: [
                ...sess.audit,
                makeAudit(
                  s,
                  `Athlete Added After Start (${ath.name})`,
                  'Not listed',
                  'Added after start',
                  reason
                ),
              ],
            }
          : sess
      ),
    }));
    return true;
  },

  toggleAthleteAddedInError: (sessionId, athleteId, reason) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      if (!target || !canMarkSessionAttendance(target, actor, s.activeRole, s.demoClock)) {
        return s;
      }
      const cur = target.attendance[athleteId];
      if (!cur) return s;
      const nextErr = !cur.addedInError;
      const ath = s.athletes.find((a) => a.id === athleteId);

      const nextSessions = s.sessions.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              attendance: {
                ...sess.attendance,
                [athleteId]: {
                  ...cur,
                  addedInError: nextErr,
                  addedInErrorReason: nextErr ? reason : undefined,
                  ...(nextErr
                    ? {
                        rpe: undefined,
                        minutesOverride: undefined,
                        isGroupEffort: undefined,
                        late: undefined,
                        leftEarly: undefined,
                        presentNote: undefined,
                      }
                    : {}),
                },
              },
              audit: [
                ...sess.audit,
                makeAudit(
                  s,
                  `Attendance Record (${ath?.name ?? athleteId})`,
                  nextErr ? 'Active' : 'Added in error',
                  nextErr ? 'Added in error' : 'Restored',
                  reason
                ),
              ],
            }
          : sess
      );

      return {
        lastUndo: captureSnapshot(s, nextErr ? 'Flag Added in error' : 'Restore athlete record'),
        sessions: nextSessions,
      };
    }),

  updatePresentAttributes: (sessionId, athleteId, attrs) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      if (!target || !canMarkSessionAttendance(target, actor, s.activeRole, s.demoClock)) {
        return s;
      }
      const cur = target.attendance[athleteId];
      if (!cur || cur.status !== 'Present' || cur.addedInError) return s;
      const ath = s.athletes.find((a) => a.id === athleteId);
      const tags = [attrs.late ? 'Late' : null, attrs.leftEarly ? 'Left early' : null].filter(Boolean);
      return {
        lastUndo: captureSnapshot(s, 'Update attendance labels'),
        sessions: s.sessions.map((sess) =>
          sess.id === sessionId
            ? {
                ...sess,
                attendance: {
                  ...sess.attendance,
                  [athleteId]: {
                    ...cur,
                    late: attrs.late,
                    leftEarly: attrs.leftEarly,
                    presentNote: attrs.presentNote?.trim() || undefined,
                  },
                },
                audit: [
                  ...sess.audit,
                  makeAudit(
                    s,
                    `Present Labels (${ath?.name ?? athleteId})`,
                    `${cur.late ? 'Late ' : ''}${cur.leftEarly ? 'Left early' : ''}`.trim() || 'None',
                    tags.join(', ') || 'None',
                    attrs.presentNote?.trim() || undefined
                  ),
                ],
              }
            : sess
        ),
      };
    }),

  toggleSessionCollectLoad: (sessionId, collectLoad) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      const prog = s.programmes.find((p) => p.id === target?.programmeId);
      if (!target || !isLoadCollectionSwitchable(target.type)) return s;
      const canToggle =
        canEditOrCancelSession(target, prog, actor, s.activeRole, s.demoClock) ||
        canManageSessionLoad(target, actor, s.activeRole) ||
        (isRehabSession(target) && isSupervisorInRole(target, s.activeUserId, s.activeRole));
      if (!canToggle) return s;

      return {
        lastUndo: captureSnapshot(s, collectLoad ? 'Enable Staff-rated load' : 'Disable Staff-rated load'),
        sessions: s.sessions.map((sess) =>
          sess.id === sessionId
            ? {
                ...sess,
                collectLoad,
                plannedEffort: collectLoad ? sess.plannedEffort : undefined,
                audit: [
                  ...sess.audit,
                  makeAudit(
                    s,
                    'Staff-rated load collection',
                    isSessionCollectingLoad(sess) ? 'On' : 'Off',
                    collectLoad ? 'On' : 'Off'
                  ),
                ],
              }
            : sess
        ),
      };
    }),

  markAttendance: (sessionId, athleteId, status, reason) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      if (!target || !canMarkSessionAttendance(target, actor, s.activeRole, s.demoClock)) {
        return s;
      }
      const cur = target.attendance[athleteId];
      if (cur?.addedInError) return s;
      const oldStatus = cur?.status ?? 'Not Marked';
      const clearingPresentExtras = status !== 'Present';

      const nextSessions = s.sessions.map((sess) => {
        if (sess.id !== sessionId) return sess;
        const ath = s.athletes.find((a) => a.id === athleteId);
        return {
          ...sess,
          snapshotFrozen: true,
          attendance: {
            ...sess.attendance,
            [athleteId]: {
              ...sess.attendance[athleteId],
              athleteId,
              status,
              reason,
              markedById: s.activeUserId,
              markedAt: s.demoClock,
              ...(clearingPresentExtras
                ? {
                    rpe: undefined,
                    minutesOverride: undefined,
                    isGroupEffort: undefined,
                    late: undefined,
                    leftEarly: undefined,
                    presentNote: undefined,
                  }
                : {}),
            },
          },
          audit: [
            ...sess.audit,
            makeAudit(
              s,
              `Attendance (${ath?.name ?? athleteId})`,
              oldStatus,
              status,
              reason
            ),
          ],
        };
      });

      return {
        lastUndo: captureSnapshot(s, `Attendance -> ${status}`),
        sessions: nextSessions,
        notifications: buildAttendanceReminders(nextSessions, s.notifications, s.demoClock, s.users),
      };
    }),

  markAllPresent: (sessionId) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      if (!target || !canMarkSessionAttendance(target, actor, s.activeRole, s.demoClock)) {
        return s;
      }
      const nextAtt = { ...target.attendance };
      let changedCount = 0;
      for (const athId of target.athleteIds) {
        if (nextAtt[athId]?.addedInError) continue;
        const curStatus = nextAtt[athId]?.status ?? 'Not Marked';
        // Rule: Mark all Present changes ONLY Not Marked rows
        if (curStatus !== 'Not Marked') continue;
        changedCount++;
        const ath = s.athletes.find((a) => a.id === athId);
        const eff = computeEffectiveAthleteState(athId, s.cases, ath?.otherAvailability);
        if (eff.hasMedicalUnfit && eff.primaryCase) {
          nextAtt[athId] = {
            ...nextAtt[athId],
            athleteId: athId,
            status: 'Unfit',
            unfitDerived: true,
            derivedFromCaseId: eff.primaryCase.id,
            reason: 'Unfit (derived)',
            markedById: s.activeUserId,
            markedAt: s.demoClock,
          };
        } else {
          nextAtt[athId] = {
            ...nextAtt[athId],
            athleteId: athId,
            status: 'Present',
            markedById: s.activeUserId,
            markedAt: s.demoClock,
          };
        }
      }
      if (changedCount === 0) return s;
      const nextSessions = s.sessions.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              snapshotFrozen: true,
              attendance: nextAtt,
              audit: [
                ...sess.audit,
                makeAudit(
                  s,
                  'Bulk Attendance',
                  `${changedCount} Not Marked`,
                  'Not Marked rows updated'
                ),
              ],
            }
          : sess
      );
      return {
        lastUndo: captureSnapshot(s, 'Mark all Present'),
        sessions: nextSessions,
        notifications: buildAttendanceReminders(nextSessions, s.notifications, s.demoClock, s.users),
      };
    }),

  updateSessionRpe: (sessionId, entries) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      if (!target || !canManageSessionLoad(target, actor, s.activeRole)) return s;
      if (
        deriveSessionLifecycle(target, s.demoClock) !== 'Completed' ||
        target.outcome === 'Not Conducted'
      ) {
        return s;
      }

      const nextAtt = { ...target.attendance };
      const scheduledMins = formatDurationMins(target.startTime, target.endTime);
      const newAudits: AuditEntry[] = [];

      for (const item of entries) {
        const cur = nextAtt[item.athleteId];
        if (!cur || cur.status !== 'Present' || cur.addedInError) continue;

        const nextRpe =
          typeof item.rpe === 'number'
            ? Math.max(1, Math.min(10, Math.round(item.rpe)))
            : undefined;
        const clampedMins =
          nextRpe !== undefined
            ? Math.max(1, Math.min(scheduledMins, Math.round(item.minutesOverride ?? cur.minutesOverride ?? scheduledMins)))
            : undefined;
        const nextGroup = nextRpe !== undefined ? item.isGroupEffort ?? cur.isGroupEffort : undefined;

        const oldRpe = cur.rpe;
        const oldMins = cur.minutesOverride ?? (oldRpe ? scheduledMins : undefined);

        if (oldRpe !== nextRpe || oldMins !== clampedMins || cur.isGroupEffort !== nextGroup) {
          const ath = s.athletes.find((a) => a.id === item.athleteId);
          newAudits.push(
            makeAudit(
              s,
              `Staff-rated load (${ath?.name ?? item.athleteId})`,
              oldRpe ? `Effort ${oldRpe} × ${oldMins}m (${oldRpe * (oldMins ?? scheduledMins)} AU)` : 'Unrated',
              nextRpe
                ? `Effort ${nextRpe} × ${clampedMins}m (${nextRpe * (clampedMins ?? scheduledMins)} AU)${nextGroup ? ' [Group]' : ''}`
                : 'Cleared'
            )
          );
        }

        nextAtt[item.athleteId] = {
          ...cur,
          rpe: nextRpe,
          minutesOverride: clampedMins,
          isGroupEffort: nextGroup,
        };
      }

      if (newAudits.length === 0) return s;

      const nextSessions = s.sessions.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              attendance: nextAtt,
              audit: [...sess.audit, ...newAudits],
            }
          : sess
      );

      return {
        lastUndo: captureSnapshot(s, 'Update Staff-rated load'),
        sessions: nextSessions,
      };
    }),

  setSessionNotConducted: (sessionId, reason, note) =>
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Mark session Not Conducted'),
      sessions: s.sessions.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              explicitState: 'Completed',
              outcome: 'Not Conducted',
              notConductedReason: reason,
              notConductedNote: note,
              audit: [
                ...sess.audit,
                makeAudit(
                  s,
                  'Session Outcome',
                  sess.outcome ?? 'Pending',
                  `Not Conducted (${reason})`,
                  note
                ),
              ],
            }
          : sess
      ),
    })),

  cancelSession: (sessionId, reason) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      const prog = s.programmes.find((p) => p.id === target?.programmeId);
      if (!target || !canEditOrCancelSession(target, prog, actor, s.activeRole, s.demoClock)) {
        return s;
      }
      return {
        lastUndo: captureSnapshot(s, 'Cancel session'),
        sessions: s.sessions.map((sess) =>
          sess.id === sessionId
            ? {
                ...sess,
                explicitState: 'Cancelled',
                audit: [
                  ...sess.audit,
                  makeAudit(s, 'Lifecycle', 'Upcoming', 'Cancelled', reason),
                ],
              }
            : sess
        ),
      };
    }),

  deleteSession: (sessionId, reason) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      const prog = s.programmes.find((p) => p.id === target?.programmeId);
      if (!target || !canEditOrCancelSession(target, prog, actor, s.activeRole, s.demoClock)) {
        return s;
      }
      return {
        lastUndo: captureSnapshot(s, 'Delete session'),
        sessions: s.sessions.filter((sess) => sess.id !== sessionId),
        selectedSessionId: s.selectedSessionId === sessionId ? null : s.selectedSessionId,
        deletedProgrammeAudits: [
          makeAudit(
            s,
            'Session Deleted',
            target.isPrivate ? 'Private session' : target.title,
            'Deleted',
            reason
          ),
          ...s.deletedProgrammeAudits,
        ],
      };
    }),

  stopSessionSeries: (sessionId, reason) =>
    set((s) => {
      const target = s.sessions.find((x) => x.id === sessionId);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      const prog = s.programmes.find((p) => p.id === target?.programmeId);
      if (!target || !target.recurrenceGroupId) return s;
      if (!canEditOrCancelSession(target, prog, actor, s.activeRole, s.demoClock)) return s;

      const groupId = target.recurrenceGroupId;
      // Stopping a series keeps existing sessions (never deletes past/ongoing/existing up to this session)
      // and cancels/stops future recurring generation beyond this session while retaining all existing sessions.
      return {
        lastUndo: captureSnapshot(s, 'Stop recurring series'),
        sessions: s.sessions
          .filter(
            (sess) =>
              !(
                sess.recurrenceGroupId === groupId &&
                sess.date > target.date &&
                deriveSessionLifecycle(sess, s.demoClock) === 'Upcoming'
              )
          )
          .map((sess) =>
            sess.recurrenceGroupId === groupId
              ? {
                  ...sess,
                  recurrenceGroupId: undefined,
                  audit: [
                    ...sess.audit,
                    makeAudit(
                      s,
                      'Recurring Series',
                      'Active series',
                      'Series stopped (existing session kept)',
                      reason
                    ),
                  ],
                }
              : sess
          ),
      };
    }),

  updateSessionNotes: (sessionId, notes) =>
    set((s) => ({
      sessions: s.sessions.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              notes,
              audit: [
                ...sess.audit,
                makeAudit(s, 'Session Notes', 'Previous notes', 'Updated notes'),
              ],
            }
          : sess
      ),
    })),

  nudgeSupervisor: (sessionId) =>
    set((s) => {
      const sess = s.sessions.find((x) => x.id === sessionId);
      if (!sess || isSessionPrivate(sess)) return s;
      const supIds = getSessionSupervisorIds(sess);
      const targetUserId = supIds[0];
      if (!targetUserId) return s;
      const notif: AppNotification = {
        id: uid('notif'),
        targetUserId,
        targetRole: sess.supervisorRole,
        sessionId: sess.id,
        message: `Reminder from Admin: Please complete attendance marking for "${sess.title}" (${sess.date}).`,
        createdAt: s.demoClock,
        read: false,
      };
      return {
        sessions: s.sessions.map((x) =>
          x.id === sessionId ? { ...x, nudgeSentAt: s.demoClock } : x
        ),
        notifications: [notif, ...s.notifications],
      };
    }),

  approveLeaveRecord: (sessionId, athleteId) =>
    set((s) => {
      if (s.activeRole !== 'Admin') return s;
      const sess = s.sessions.find((x) => x.id === sessionId);
      if (!sess || isSessionPrivate(sess)) return s;
      const ath = s.athletes.find((a) => a.id === athleteId);
      return {
        lastUndo: captureSnapshot(s, 'Approve Leave'),
        sessions: s.sessions.map((x) =>
          x.id === sessionId
            ? {
                ...x,
                attendance: {
                  ...x.attendance,
                  [athleteId]: {
                    ...x.attendance[athleteId],
                    status: 'Approved Leave',
                    markedById: s.activeUserId,
                    markedAt: s.demoClock,
                  },
                },
                audit: [
                  ...x.audit,
                  makeAudit(
                    s,
                    `Leave Approval (${ath?.name ?? athleteId})`,
                    'Leave',
                    'Approved Leave',
                    'Converted by Admin'
                  ),
                ],
              }
            : x
        ),
      };
    }),

  recordLeaveForAthlete: (athleteId, date, reason) =>
    set((s) => {
      if (s.activeRole !== 'Admin' && s.activeRole !== 'Coach') return s;
      const ath = s.athletes.find((a) => a.id === athleteId);
      return {
        lastUndo: captureSnapshot(s, `Record Leave for ${ath?.name ?? 'athlete'}`),
        sessions: s.sessions.map((sess) => {
          // Rule: Recording leave NEVER affects or lists private sessions
          if (isSessionPrivate(sess)) return sess;
          if (
            sess.date === date &&
            sess.athleteIds.includes(athleteId) &&
            !sess.attendance[athleteId]?.addedInError
          ) {
            const prev = sess.attendance[athleteId]?.status ?? 'Not Marked';
            return {
              ...sess,
              attendance: {
                ...sess.attendance,
                [athleteId]: {
                  ...sess.attendance[athleteId],
                  athleteId,
                  status: 'Leave',
                  reason,
                  markedById: s.activeUserId,
                  markedAt: s.demoClock,
                  rpe: undefined,
                  minutesOverride: undefined,
                  isGroupEffort: undefined,
                  late: undefined,
                  leftEarly: undefined,
                  presentNote: undefined,
                },
              },
              audit: [
                ...sess.audit,
                makeAudit(s, `Attendance (${ath?.name ?? athleteId})`, prev, 'Leave', reason),
              ],
            };
          }
          return sess;
        }),
      };
    }),

  submitHooperCheck: (input) =>
    set((s) => {
      const { date } = parseClock(s.demoClock);
      const existing = s.hooperEntries.find(
        (h) => h.athleteId === input.athleteId && h.date === date
      );

      const newEntry: HooperEntry = {
        id: existing?.id ?? uid('hooper'),
        athleteId: input.athleteId,
        date,
        timestamp: s.demoClock,
        sleep: input.sleep,
        stress: input.stress,
        fatigue: input.fatigue,
        soreness: input.soreness,
        sleepHours: input.sleepHours,
        painOrIllnessFlag: input.painOrIllnessFlag,
        caseCheckIn: input.caseCheckIn,
        audit: [
          ...(existing?.audit ?? []),
          makeAudit(
            s,
            'Morning Check',
            existing
              ? `${existing.sleep + existing.stress + existing.fatigue + existing.soreness}`
              : 'Not logged',
            `${input.sleep + input.stress + input.fatigue + input.soreness}`
          ),
        ],
      };

      return {
        lastUndo: captureSnapshot(s, 'Submit Morning Check'),
        hooperEntries: existing
          ? s.hooperEntries.map((h) => (h.id === existing.id ? newEntry : h))
          : [...s.hooperEntries, newEntry],
      };
    }),

  acknowledgeAthleteReadiness: (athleteId, note) =>
    set((s) => {
      const { date } = parseClock(s.demoClock);
      const actor = s.users.find((u) => u.id === s.activeUserId);
      return {
        lastUndo: captureSnapshot(s, 'Acknowledge athlete'),
        acknowledgements: [
          ...s.acknowledgements,
          {
            id: uid('ack'),
            athleteId,
            date,
            coachId: s.activeUserId,
            coachName: actor?.name ?? 'Coach',
            note,
            createdAt: s.demoClock,
          },
        ],
      };
    }),

  markAthleteAvailabilityStatus: (input) => {
    const state = get();
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const ath = state.athletes.find((a) => a.id === input.athleteId);
    if (!ath) return null;

    const contextSession = input.sourceSessionId
      ? state.sessions.find((s) => s.id === input.sourceSessionId)
      : undefined;

    const perm = getReportPermissions(
      input.athleteId,
      state.activeUserId,
      state.activeRole,
      state.rosters,
      state.sessions,
      contextSession
    );
    if (!perm.canReport) return null;

    const requestedAvail: AvailabilityStatus = perm.canChooseRestricted
      ? input.availability
      : 'Unfit';

    const { date: today, time: nowTime } = parseClock(state.demoClock);
    const isMedicActor = state.activeRole === 'Medic';
    const isPhysioActor = state.activeRole === 'Physiotherapist';
    const isClinicalActor = isMedicActor || isPhysioActor;

    // 1. Handle non-medical 'Other' reason (creates NO medical case)
    if (input.reasonCategory === 'Other') {
      const nextAthletes = state.athletes.map((a) => {
        if (a.id !== input.athleteId) return a;
        const withOther: Athlete = {
          ...a,
          otherAvailability: {
            reason: input.observation.trim() || 'Non-medical unavailability',
            occurredAt: input.occurredAt || state.demoClock,
            reportedAt: state.demoClock,
            reportedById: state.activeUserId,
            reportedByName: actor?.name ?? state.activeRole,
            reportedByRole: state.activeRole,
            sourceSessionId: input.sourceSessionId,
          },
        };
        return syncAthleteFromCases(withOther, state.cases);
      });

      const updatedAth = nextAthletes.find((a) => a.id === input.athleteId)!;
      let nextSessions = state.sessions;

      if (contextSession) {
        const scheduledMins = formatDurationMins(contextSession.startTime, contextSession.endTime);
        const startM = timeToMinutes(contextSession.startTime);
        const endM = timeToMinutes(contextSession.endTime);
        const stopM = input.timeStopped
          ? Math.max(startM + 1, Math.min(endM, timeToMinutes(input.timeStopped)))
          : Math.max(startM + 1, Math.min(endM, timeToMinutes(nowTime)));
        const leftEarlyMins = Math.max(1, Math.min(scheduledMins, stopM - startM));

        nextSessions = nextSessions.map((sess) => {
          if (sess.id !== contextSession.id) return sess;
          const prevRec = sess.attendance[input.athleteId] ?? {
            athleteId: input.athleteId,
            status: 'Not Marked' as AttendanceStatus,
          };
          return {
            ...sess,
            snapshotFrozen: true,
            availabilitySnapshot: {
              ...sess.availabilitySnapshot,
              [input.athleteId]: {
                status: updatedAth.availability,
                permitted: [...updatedAth.permittedActivities],
                notAllowed: [...(updatedAth.notAllowedActivities ?? [])],
                competitionAllowed: updatedAth.competitionAllowed,
                coachInstruction: updatedAth.coachInstruction,
              },
            },
            attendance:
              input.tookPartInSession === true
                ? {
                    ...sess.attendance,
                    [input.athleteId]: {
                      ...prevRec,
                      athleteId: input.athleteId,
                      status: 'Present' as AttendanceStatus,
                      leftEarly: true,
                      minutesOverride: leftEarlyMins,
                      markedById: state.activeUserId,
                      markedAt: state.demoClock,
                    },
                  }
                : sess.attendance,
          };
        });
      }

      // Update future unstarted session snapshots (do NOT auto-excuse 'Other')
      nextSessions = updateUpcomingSessionSnapshotsForAthlete(
        nextSessions,
        updatedAth,
        state.cases,
        state.demoClock,
        contextSession?.id
      );

      set((s) => ({
        lastUndo: captureSnapshot(s, `Mark ${ath.name} Unfit`),
        athletes: nextAthletes,
        sessions: nextSessions,
      }));
      return 'other-updated';
    }

    // 2. Handle Injury or Illness -> open existing case or create new MedicalCase
    const cleanWarnings = input.warningSigns.filter(Boolean);
    const isUrgent = cleanWarnings.length > 0;
    const isHeadKnock = cleanWarnings.includes('head knock');

    const reportEntry: CaseReportEntry = {
      id: uid('rep'),
      reportedAt: state.demoClock,
      reportedById: state.activeUserId,
      reportedByName: actor?.name ?? state.activeRole,
      reportedByRole: state.activeRole,
      reasonCategory: input.reasonCategory,
      occurredAt: input.occurredAt || state.demoClock,
      observation: input.observation.trim(),
      warningSigns: cleanWarnings,
      sourceSessionId: contextSession?.id,
      sourceSessionIsPrivate: contextSession ? isSessionPrivate(contextSession) : undefined,
      tookPartInSession: contextSession ? input.tookPartInSession : undefined,
      timeStopped:
        contextSession && input.tookPartInSession ? input.timeStopped : undefined,
    };

    const openCases = state.cases
      .filter((c) => c.athleteId === input.athleteId && isCaseOpen(c))
      .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));

    const appendToExisting =
      openCases.length > 0 &&
      (input.existingCaseChoice === 'same' || input.existingCaseChoice === 'not_sure');

    let targetCaseId: string;
    let nextCases: MedicalCase[];

    if (appendToExisting) {
      const existing = openCases[0];
      targetCaseId = existing.id;
      const existingAvail = existing.caseAvailability ?? 'Unfit';
      const stricterAvail = moreRestrictiveAvailability(existingAvail, requestedAvail);
      const nextLimits =
        stricterAvail === 'Restricted'
          ? existing.limits ?? input.limits
          : undefined;

      nextCases = state.cases.map((c) => {
        if (c.id !== existing.id) return c;
        return {
          ...c,
          priority: isUrgent ? 'Urgent' : c.priority,
          isHeadKnock: c.isHeadKnock || isHeadKnock,
          caseAvailability: stricterAvail,
          limits: nextLimits,
          nextReviewDate: c.nextReviewDate ?? input.nextReviewDate,
          estimateStart: c.estimateStart ?? input.estimateStart,
          estimateEnd: c.estimateEnd ?? input.estimateEnd,
          warningSigns: Array.from(new Set([...(c.warningSigns ?? []), ...cleanWarnings])),
          reports: [...(c.reports ?? []), reportEntry],
          lastClinicalActionAt: isClinicalActor ? state.demoClock : c.lastClinicalActionAt,
          audit: [
            ...c.audit,
            makeAudit(
              state,
              'Availability',
              existingAvail,
              stricterAvail,
              'Additional report linked to existing case'
            ),
          ],
        };
      });
    } else {
      targetCaseId = uid('case');
      const initialLimits =
        requestedAvail === 'Restricted'
          ? input.limits ?? {
              permittedActivities: ['Modified drills'],
              notAllowedActivities: ['Full contact'],
              competitionAllowed: false,
              coachInstruction: 'Follow modified limits',
            }
          : undefined;

      const newCase: MedicalCase = {
        id: targetCaseId,
        athleteId: input.athleteId,
        title: `${input.reasonCategory} Report · ${ath.name}`,
        neutralSummary:
          requestedAvail === 'Unfit'
            ? 'Unavailable pending clinical review'
            : 'Restricted availability with set limits',
        reasonCategory: input.reasonCategory,
        priority: isUrgent ? 'Urgent' : 'Routine',
        status: isClinicalActor ? 'Under assessment' : 'Awaiting review',
        caseAvailability: requestedAvail,
        reportedAt: state.demoClock,
        occurredAt: input.occurredAt || state.demoClock,
        reportedById: state.activeUserId,
        reportedByName: actor?.name ?? state.activeRole,
        reportedByRole: state.activeRole,
        observation: input.observation.trim(),
        warningSigns: cleanWarnings,
        isHeadKnock,
        canTrainToday: requestedAvail === 'Unfit' ? 'No' : 'With limits',
        onsetWhen: input.occurredAt || state.demoClock,
        onsetHow: 'Reported via AMS',
        symptoms: [],
        redFlags: cleanWarnings,
        athleteNote: '',
        assignedMedicId: isMedicActor ? state.activeUserId : undefined,
        assignedPhysioId: isPhysioActor ? state.activeUserId : undefined,
        careTeamPhysioIds: isPhysioActor ? [state.activeUserId] : [],
        lastClinicalActionAt: state.demoClock,
        nextReviewDate: input.nextReviewDate,
        estimateStart: input.estimateStart,
        estimateEnd: input.estimateEnd,
        limits: initialLimits,
        reports: [reportEntry],
        affectedAttendance: [],
        medicalHold: false,
        isRecurrence: false,
        followUpDate: input.nextReviewDate ?? today,
        notes: [],
        measurements: [],
        tasks: [],
        files: [],
        audit: [
          makeAudit(
            state,
            'Availability',
            ath.availability,
            requestedAvail,
            isClinicalActor ? 'Clinical status report' : 'Submitted for review'
          ),
        ],
      };
      nextCases = [newCase, ...state.cases];
    }

    const nextAthletes = state.athletes.map((a) =>
      a.id === input.athleteId ? syncAthleteFromCases(a, nextCases) : a
    );
    const updatedAth = nextAthletes.find((a) => a.id === input.athleteId)!;
    const effAfter = computeEffectiveAthleteState(
      input.athleteId,
      nextCases,
      updatedAth.otherAvailability
    );

    let nextSessions = state.sessions;

    // Update current session if reported from a session
    if (contextSession) {
      const scheduledMins = formatDurationMins(contextSession.startTime, contextSession.endTime);
      const startM = timeToMinutes(contextSession.startTime);
      const endM = timeToMinutes(contextSession.endTime);
      const stopM = input.timeStopped
        ? Math.max(startM + 1, Math.min(endM, timeToMinutes(input.timeStopped)))
        : Math.max(startM + 1, Math.min(endM, timeToMinutes(nowTime)));
      const leftEarlyMins = Math.max(1, Math.min(scheduledMins, stopM - startM));

      const prevRec = contextSession.attendance[input.athleteId] ?? {
        athleteId: input.athleteId,
        status: 'Not Marked' as AttendanceStatus,
      };
      const tookPart = input.tookPartInSession === true;

      nextSessions = nextSessions.map((sess) => {
        if (sess.id !== contextSession.id) return sess;
        return {
          ...sess,
          snapshotFrozen: true,
          availabilitySnapshot: {
            ...sess.availabilitySnapshot,
            [input.athleteId]: {
              status: updatedAth.availability,
              permitted: [...updatedAth.permittedActivities],
              notAllowed: [...(updatedAth.notAllowedActivities ?? [])],
              competitionAllowed: updatedAth.competitionAllowed,
              coachInstruction: updatedAth.coachInstruction,
            },
          },
          attendance: {
            ...sess.attendance,
            [input.athleteId]: tookPart
              ? {
                  ...prevRec,
                  athleteId: input.athleteId,
                  status: 'Present' as AttendanceStatus,
                  leftEarly: true,
                  minutesOverride: leftEarlyMins,
                  markedById: state.activeUserId,
                  markedAt: state.demoClock,
                }
              : {
                  ...prevRec,
                  athleteId: input.athleteId,
                  status: 'Unfit' as AttendanceStatus,
                  unfitDerived: true,
                  derivedFromCaseId: targetCaseId,
                  reason: 'Unfit (derived)',
                  markedById: state.activeUserId,
                  markedAt: state.demoClock,
                },
          },
        };
      });

      nextCases = nextCases.map((c) =>
        c.id === targetCaseId
          ? {
              ...c,
              affectedAttendance: [
                ...(c.affectedAttendance ?? []),
                {
                  sessionId: contextSession.id,
                  athleteId: input.athleteId,
                  kind: tookPart ? 'LeftEarly' : 'UnfitDerived',
                  previousStatus: prevRec.status,
                  previousMinutes: prevRec.minutesOverride,
                },
              ],
            }
          : c
      );
    }

    // Update snapshots for future unstarted sessions (never rewrite past sessions)
    nextSessions = updateUpcomingSessionSnapshotsForAthlete(
      nextSessions,
      updatedAth,
      nextCases,
      state.demoClock,
      contextSession?.id
    );

    const athUser = state.users.find((u) => u.athleteId === input.athleteId);
    const addedNotifications: AppNotification[] = [
      {
        id: uid('notif'),
        targetUserId: athUser?.id ?? input.athleteId,
        message: 'Your training status has been updated.',
        createdAt: state.demoClock,
        read: false,
      },
    ];

    const needsImmediateMedicAlert =
      !isMedicActor &&
      (isUrgent || input.reasonCategory === 'Illness' || isHeadKnock || !isPhysioActor);

    if (needsImmediateMedicAlert) {
      addedNotifications.push({
        id: uid('notif'),
        targetRole: 'Medic',
        message: isUrgent
          ? `Urgent availability report for ${ath.name} awaiting review.`
          : `New availability report for ${ath.name} awaiting review.`,
        createdAt: state.demoClock,
        read: false,
        linkView: 'cases',
      });
    }

    if (isUrgent && !isClinicalActor) {
      addedNotifications.push({
        id: uid('notif'),
        targetRole: 'Admin',
        reminderKey: `case-unclaimed-admin-${targetCaseId}-Urgent`,
        message: `Urgent unclaimed report for ${ath.name} requires assignment.`,
        createdAt: state.demoClock,
        read: false,
        linkView: 'dashboard',
      });
    }

    const nextNotifications = buildCaseInactionNotifications(
      nextCases,
      nextAthletes,
      [...addedNotifications, ...state.notifications],
      state.demoClock
    );

    set((s) => ({
      lastUndo: captureSnapshot(s, `Mark ${ath.name} ${effAfter.availability}`),
      cases: nextCases,
      athletes: nextAthletes,
      sessions: nextSessions,
      notifications: nextNotifications,
    }));

    return targetCaseId;
  },

  clearOtherUnfit: (athleteId, reason) => {
    const state = get();
    const ath = state.athletes.find((a) => a.id === athleteId);
    if (!ath || !ath.otherAvailability) {
      return { ok: false, error: 'No non-medical unavailability record found.' };
    }
    if (!canClearOtherUnfit(ath, state.activeUserId, state.activeRole, state.rosters, state.sessions)) {
      return { ok: false, error: 'You are not permitted to clear this status.' };
    }
    if (!reason.trim()) {
      return { ok: false, error: 'A reason is required.' };
    }

    const nextAthletes = state.athletes.map((a) => {
      if (a.id !== athleteId) return a;
      const cleared: Athlete = { ...a, otherAvailability: null };
      return syncAthleteFromCases(cleared, state.cases);
    });
    const updatedAth = nextAthletes.find((a) => a.id === athleteId)!;
    const nextSessions = updateUpcomingSessionSnapshotsForAthlete(
      state.sessions,
      updatedAth,
      state.cases,
      state.demoClock
    );

    set((s) => ({
      lastUndo: captureSnapshot(s, `Clear Other status (${ath.name})`),
      athletes: nextAthletes,
      sessions: nextSessions,
    }));

    return { ok: true };
  },

  requestMedicalReview: (athleteId, reason) =>
    set((s) => {
      const ath = s.athletes.find((a) => a.id === athleteId);
      const openCase = s.cases.find((c) => c.athleteId === athleteId && isCaseOpen(c));
      const notif: AppNotification = {
        id: uid('notif'),
        targetRole: 'Medic',
        message: `Coach review requested for ${ath?.name ?? 'athlete'}.`,
        createdAt: s.demoClock,
        read: false,
      };
      return {
        lastUndo: captureSnapshot(s, 'Request medical review'),
        cases: openCase
          ? s.cases.map((c) =>
              c.id === openCase.id
                ? {
                    ...c,
                    reviewRequestedByCoach: true,
                    reviewRequestReason: reason,
                    audit: [
                      ...c.audit,
                      makeAudit(s, 'Review Request', 'None', 'Requested', reason),
                    ],
                  }
                : c
            )
          : s.cases,
        notifications: [notif, ...s.notifications],
      };
    }),

  toggleOnDuty: (medicId) =>
    set((s) => ({
      users: s.users.map((u) =>
        u.id === medicId ? { ...u, onDuty: !u.onDuty } : u
      ),
    })),

  setPrimaryMedic: (athleteId, medicId) =>
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Set primary Medic'),
      athletes: s.athletes.map((a) =>
        a.id === athleteId ? { ...a, primaryMedicId: medicId } : a
      ),
    })),

  claimCase: (caseId) =>
    set((s) => {
      if (s.activeRole !== 'Medic' && s.activeRole !== 'Physiotherapist') return s;
      const actor = s.users.find((u) => u.id === s.activeUserId);
      const target = s.cases.find((c) => c.id === caseId);
      if (!target) return s;
      const athUser = s.users.find((u) => u.athleteId === target.athleteId);
      const isMedic = s.activeRole === 'Medic';

      const nextCases = s.cases.map((c) => {
        if (c.id !== caseId) return c;
        const nextCarePhysios = !isMedic
          ? Array.from(new Set([...(c.careTeamPhysioIds ?? []), s.activeUserId]))
          : c.careTeamPhysioIds;
        return {
          ...c,
          status: c.status === 'Awaiting review' ? ('Under assessment' as const) : c.status,
          assignedMedicId: isMedic ? s.activeUserId : c.assignedMedicId,
          assignedPhysioId: !isMedic ? s.activeUserId : c.assignedPhysioId,
          careTeamPhysioIds: nextCarePhysios,
          lastClinicalActionAt: s.demoClock,
          audit: [
            ...c.audit,
            makeAudit(
              s,
              'Case Claimed',
              c.status,
              `Under assessment (${actor?.name ?? s.activeRole})`
            ),
          ],
        };
      });

      return {
        lastUndo: captureSnapshot(s, 'Claim case'),
        cases: nextCases,
        notifications: [
          {
            id: uid('notif'),
            targetUserId: athUser?.id ?? target.athleteId,
            message: `${actor?.name ?? 'Care team'} is looking after you.`,
            createdAt: s.demoClock,
            read: false,
            linkView: 'my-status',
          },
          ...s.notifications,
        ],
      };
    }),

  assignClinicianToCase: (caseId, clinicianId, clinicianRole, reason) =>
    set((s) => {
      if (s.activeRole !== 'Admin') return s;
      const target = s.cases.find((c) => c.id === caseId);
      const clinician = s.users.find((u) => u.id === clinicianId);
      if (!target || !clinician || !clinician.roles.includes(clinicianRole)) return s;
      const ath = s.athletes.find((a) => a.id === target.athleteId);
      const athUser = s.users.find((u) => u.athleteId === target.athleteId);

      const nextCases = s.cases.map((c) => {
        if (c.id !== caseId) return c;
        const nextPhysios =
          clinicianRole === 'Physiotherapist'
            ? Array.from(new Set([...(c.careTeamPhysioIds ?? []), clinicianId]))
            : c.careTeamPhysioIds;
        return {
          ...c,
          status: c.status === 'Awaiting review' ? ('Under assessment' as const) : c.status,
          assignedMedicId: clinicianRole === 'Medic' ? clinicianId : c.assignedMedicId,
          assignedPhysioId:
            clinicianRole === 'Physiotherapist' ? clinicianId : c.assignedPhysioId,
          careTeamPhysioIds: nextPhysios,
          lastClinicalActionAt: s.demoClock,
          audit: [
            ...c.audit,
            makeAudit(
              s,
              `Assigned ${clinicianRole}`,
              'Owner update',
              clinician.name,
              reason
            ),
          ],
        };
      });

      return {
        lastUndo: captureSnapshot(s, `Assign ${clinicianRole}`),
        cases: nextCases,
        notifications: [
          {
            id: uid('notif'),
            targetUserId: clinicianId,
            targetRole: clinicianRole,
            message: `Case assigned for ${ath?.name ?? 'athlete'}.`,
            createdAt: s.demoClock,
            read: false,
            linkView: 'cases',
          },
          {
            id: uid('notif'),
            targetUserId: athUser?.id ?? target.athleteId,
            message: `${clinician.name} is looking after you.`,
            createdAt: s.demoClock,
            read: false,
            linkView: 'my-status',
          },
          ...s.notifications,
        ],
      };
    }),

  advanceCaseStageToTreatment: (caseId) =>
    set((s) => {
      const target = s.cases.find((c) => c.id === caseId);
      if (!target) return s;
      const isOwner =
        target.assignedMedicId === s.activeUserId ||
        target.assignedPhysioId === s.activeUserId;
      if (s.activeRole !== 'Medic' && !isOwner) return s;
      if (target.status !== 'Under assessment') return s;

      return {
        lastUndo: captureSnapshot(s, 'Move stage to Under treatment'),
        cases: s.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                status: 'Under treatment',
                lastClinicalActionAt: s.demoClock,
                audit: [
                  ...c.audit,
                  makeAudit(s, 'Case Stage', c.status, 'Under treatment'),
                ],
              }
            : c
        ),
      };
    }),

  manageCareTeamPhysios: (caseId, physioIds) =>
    set((s) => {
      const target = s.cases.find((c) => c.id === caseId);
      if (!target) return s;
      const isMedic = s.activeRole === 'Medic';
      if (!isMedic && target.assignedPhysioId !== s.activeUserId) return s;
      const nextCare = isMedic
        ? Array.from(new Set(physioIds))
        : target.assignedPhysioId
        ? Array.from(new Set([target.assignedPhysioId, ...physioIds]))
        : Array.from(new Set(physioIds));
      const nextAssignedPhysio =
        isMedic && target.assignedPhysioId && !nextCare.includes(target.assignedPhysioId)
          ? nextCare[0]
          : target.assignedPhysioId;
      return {
        lastUndo: captureSnapshot(s, 'Update care team'),
        cases: s.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                assignedPhysioId: nextAssignedPhysio,
                careTeamPhysioIds: nextCare,
                lastClinicalActionAt: s.demoClock,
                audit: [
                  ...c.audit,
                  makeAudit(s, 'Care Team', 'Updated', `${nextCare.length} physio(s)`),
                ],
              }
            : c
        ),
      };
    }),

  toggleMedicalHold: (caseId, hold, reason) =>
    set((s) => {
      if (s.activeRole !== 'Medic') return s;
      const target = s.cases.find((c) => c.id === caseId);
      if (!target) return s;

      const nextCases = s.cases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              medicalHold: hold,
              caseAvailability: hold ? ('Unfit' as AvailabilityStatus) : c.caseAvailability,
              lastClinicalActionAt: s.demoClock,
              audit: [
                ...c.audit,
                makeAudit(s, 'Medical Hold', c.medicalHold ? 'On' : 'Off', hold ? 'On' : 'Off', reason),
              ],
            }
          : c
      );

      const nextAthletes = s.athletes.map((a) =>
        a.id === target.athleteId ? syncAthleteFromCases(a, nextCases) : a
      );
      const updatedAth = nextAthletes.find((a) => a.id === target.athleteId)!;
      const nextSessions = updateUpcomingSessionSnapshotsForAthlete(
        s.sessions,
        updatedAth,
        nextCases,
        s.demoClock
      );

      return {
        lastUndo: captureSnapshot(s, hold ? 'Enable Medical Hold' : 'Lift Medical Hold'),
        cases: nextCases,
        athletes: nextAthletes,
        sessions: nextSessions,
      };
    }),

  updateCaseAvailability: (caseId, availability, options) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target) return { ok: false, error: 'Case not found.' };
    if (!isInCaseCareTeam(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Only the Medic or care team Physio can update availability.' };
    }
    const isMedic = state.activeRole === 'Medic';
    if (availability === 'Fit' && !isMedic) {
      return { ok: false, error: 'Only a Medic can set Fit on an injury or illness case.' };
    }

    const nextLimits: CaseLimits | undefined =
      availability === 'Restricted'
        ? {
            permittedActivities: options.permittedActivities ?? [],
            notAllowedActivities: options.notAllowedActivities ?? [],
            competitionAllowed: Boolean(options.competitionAllowed),
            coachInstruction: (options.coachInstruction ?? '').trim(),
          }
        : undefined;

    if (availability === 'Restricted') {
      if (
        !nextLimits ||
        nextLimits.permittedActivities.length === 0 ||
        nextLimits.notAllowedActivities.length === 0 ||
        !nextLimits.coachInstruction ||
        !options.nextReviewDate
      ) {
        return {
          ok: false,
          error:
            'Restricted requires allowed activities, not-allowed activities, competition decision, coach instruction, and next review date.',
        };
      }
    }

    if (!isMedic) {
      const check = canPhysioModifyLimits(target, availability, nextLimits);
      if (!check.allowed) {
        return { ok: false, error: check.reason };
      }
    }

    if (availability === 'Fit' && options.setMonitoringWhenFit && !options.nextReviewDate) {
      return { ok: false, error: 'Next review date is required for Monitoring.' };
    }

    const { date: today } = parseClock(state.demoClock);
    const ath = state.athletes.find((a) => a.id === target.athleteId);
    const athUser = state.users.find((u) => u.athleteId === target.athleteId);

    const nextStatus =
      availability === 'Fit'
        ? options.setMonitoringWhenFit
          ? ('Monitoring' as const)
          : ('Closed' as const)
        : target.status === 'Awaiting review' || target.status === 'Monitoring' || target.status === 'Closed'
        ? ('Under assessment' as const)
        : target.status;

    const daysLost =
      nextStatus === 'Closed' ? Math.max(0, diffDays(target.reportedAt.slice(0, 10), today)) : target.daysLost;

    const nextCases = state.cases.map((c) => {
      if (c.id !== caseId) return c;
      return {
        ...c,
        status: nextStatus,
        caseAvailability: availability,
        limits: availability === 'Restricted' ? nextLimits : undefined,
        nextReviewDate: options.nextReviewDate ?? (nextStatus === 'Closed' ? undefined : c.nextReviewDate),
        estimateStart: options.estimateStart !== undefined ? options.estimateStart : c.estimateStart,
        estimateEnd: options.estimateEnd !== undefined ? options.estimateEnd : c.estimateEnd,
        medicalHold: availability === 'Fit' ? false : c.medicalHold,
        closedAt: nextStatus === 'Closed' ? state.demoClock : undefined,
        daysLost,
        closureOutcome:
          nextStatus === 'Closed' ? options.reason || 'Cleared to Fit' : c.closureOutcome,
        lastClinicalActionAt: state.demoClock,
        audit: [
          ...c.audit,
          makeAudit(
            state,
            'Availability',
            ath?.availability ?? 'Unknown',
            `${availability} · ${nextStatus}`,
            options.reason
          ),
        ],
      };
    });

    const nextAthletes = state.athletes.map((a) => {
      if (a.id !== target.athleteId) return a;
      const synced = syncAthleteFromCases(a, nextCases);
      return {
        ...synced,
        returnPeriodStartDate:
          availability === 'Fit' && isMedic
            ? a.returnPeriodStartDate ?? today
            : a.returnPeriodStartDate,
        returnPeriodDays: availability === 'Fit' && isMedic ? 28 : a.returnPeriodDays,
      };
    });

    const updatedAth = nextAthletes.find((a) => a.id === target.athleteId)!;
    const nextSessions = updateUpcomingSessionSnapshotsForAthlete(
      state.sessions,
      updatedAth,
      nextCases,
      state.demoClock
    );

    set((s) => ({
      lastUndo: captureSnapshot(s, `Set ${ath?.name ?? 'athlete'} ${updatedAth.availability}`),
      cases: nextCases,
      athletes: nextAthletes,
      sessions: nextSessions,
      notifications: [
        {
          id: uid('notif'),
          targetUserId: athUser?.id ?? target.athleteId,
          message: `Your training status has been updated (${updatedAth.availability}).`,
          createdAt: state.demoClock,
          read: false,
          linkView: 'my-status',
        },
        ...s.notifications,
      ],
    }));

    return { ok: true };
  },

  markCaseReportedInError: (caseId, reason, resetAffectedAttendance) => {
    const state = get();
    if (state.activeRole !== 'Medic') {
      return { ok: false, error: 'Only a Medic can mark a case Reported in error.' };
    }
    const target = state.cases.find((c) => c.id === caseId);
    if (!target) return { ok: false, error: 'Case not found.' };
    if (!hasCaseOwner(target)) {
      return { ok: false, error: 'Claim or assign the case before marking it Reported in error.' };
    }
    if (!reason.trim()) {
      return { ok: false, error: 'A reason is required.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);

    const nextCases = state.cases.map((c) =>
      c.id === caseId
        ? {
            ...c,
            status: 'Closed' as const,
            medicalHold: false,
            reportedInError: true,
            reportedInErrorReason: reason.trim(),
            reportedInErrorBy: actor?.name ?? 'Medic',
            reportedInErrorAt: state.demoClock,
            closedAt: state.demoClock,
            lastClinicalActionAt: state.demoClock,
            audit: [
              ...c.audit,
              makeAudit(state, 'Reported in error', c.status, 'Closed (Reported in error)', reason.trim()),
            ],
          }
        : c
    );

    const nextAthletes = state.athletes.map((a) =>
      a.id === target.athleteId ? syncAthleteFromCases(a, nextCases) : a
    );
    const updatedAth = nextAthletes.find((a) => a.id === target.athleteId)!;

    let nextSessions = state.sessions;
    if (resetAffectedAttendance) {
      const affectedPairs = new Set(
        (target.affectedAttendance ?? []).map((x) => `${x.sessionId}::${x.athleteId}`)
      );
      nextSessions = nextSessions.map((sess) => {
        const curRec = sess.attendance[target.athleteId];
        const isAffected =
          affectedPairs.has(`${sess.id}::${target.athleteId}`) ||
          curRec?.derivedFromCaseId === caseId;
        if (!isAffected || !curRec) return sess;
        return {
          ...sess,
          attendance: {
            ...sess.attendance,
            [target.athleteId]: {
              athleteId: target.athleteId,
              status: 'Not Marked',
            },
          },
          audit: [
            ...sess.audit,
            makeAudit(
              state,
              `Attendance Reset (${updatedAth.name})`,
              curRec.status,
              'Not Marked',
              'Case marked Reported in error'
            ),
          ],
        };
      });
    }

    nextSessions = updateUpcomingSessionSnapshotsForAthlete(
      nextSessions,
      updatedAth,
      nextCases,
      state.demoClock
    );

    set((s) => ({
      lastUndo: captureSnapshot(s, 'Mark case Reported in error'),
      cases: nextCases,
      athletes: nextAthletes,
      sessions: nextSessions,
    }));

    return { ok: true };
  },

  addClinicalNote: (caseId, noteInput) =>
    set((s) => {
      const actor = s.users.find((u) => u.id === s.activeUserId);
      const note: ClinicalNote = {
        ...noteInput,
        id: uid('note'),
        authorId: s.activeUserId,
        authorName: actor?.name ?? 'Clinician',
        authorRole: s.activeRole,
        createdAt: s.demoClock,
        signedAt: noteInput.isDraft ? undefined : s.demoClock,
        addenda: [],
      };
      return {
        lastUndo: captureSnapshot(s, noteInput.isDraft ? 'Save draft note' : 'Sign clinical note'),
        cases: s.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                lastClinicalActionAt: s.demoClock,
                notes: [note, ...c.notes],
                audit: [
                  ...c.audit,
                  makeAudit(
                    s,
                    'Clinical Note',
                    'None',
                    noteInput.isDraft ? 'Draft saved' : 'Signed clinical note'
                  ),
                ],
              }
            : c
        ),
      };
    }),

  addNoteAddendum: (caseId, noteId, text) =>
    set((s) => {
      const actor = s.users.find((u) => u.id === s.activeUserId);
      return {
        lastUndo: captureSnapshot(s, 'Add note addendum'),
        cases: s.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                lastClinicalActionAt: s.demoClock,
                notes: c.notes.map((n) =>
                  n.id === noteId
                    ? {
                        ...n,
                        addenda: [
                          ...n.addenda,
                          {
                            id: uid('add'),
                            authorName: actor?.name ?? 'Clinician',
                            createdAt: s.demoClock,
                            text,
                          },
                        ],
                      }
                    : n
                ),
                audit: [
                  ...c.audit,
                  makeAudit(s, 'Clinical Note Addendum', 'Signed note', 'Addendum appended', text),
                ],
              }
            : c
        ),
      };
    }),

  markNoteEnteredInError: (caseId, noteId, reason) =>
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Mark note entered in error'),
      cases: s.cases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              notes: c.notes.map((n) =>
                n.id === noteId ? { ...n, enteredInError: true, errorReason: reason } : n
              ),
              audit: [
                ...c.audit,
                makeAudit(s, 'Clinical Note', 'Active', 'Entered in error', reason),
              ],
            }
          : c
      ),
    })),

  addMeasurement: (caseId, label, value) =>
    set((s) => {
      const actor = s.users.find((u) => u.id === s.activeUserId);
      const { date } = parseClock(s.demoClock);
      return {
        cases: s.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                lastClinicalActionAt: s.demoClock,
                measurements: [
                  ...c.measurements,
                  { id: uid('meas'), date, label, value, recordedBy: actor?.name ?? 'Clinician' },
                ],
              }
            : c
        ),
      };
    }),

  toggleTask: (caseId, taskId) =>
    set((s) => ({
      cases: s.cases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              tasks: c.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)),
            }
          : c
      ),
    })),

  markFileReviewed: (caseId, fileId) =>
    set((s) => ({
      cases: s.cases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              files: c.files.map((f) =>
                f.id === fileId ? { ...f, status: 'Reviewed' } : f
              ),
            }
          : c
      ),
    })),

  releaseToAthlete: (caseId, summary) =>
    set((s) => {
      const target = s.cases.find((c) => c.id === caseId);
      const athUser = s.users.find((u) => u.athleteId === target?.athleteId);
      return {
        lastUndo: captureSnapshot(s, 'Release summary to athlete'),
        cases: s.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                lastClinicalActionAt: s.demoClock,
                athleteReleaseSummary: summary,
                releasedToAthleteAt: s.demoClock,
                audit: [
                  ...c.audit,
                  makeAudit(s, 'Athlete Summary', 'Internal', 'Released plain-language summary'),
                ],
              }
            : c
        ),
        notifications: [
          {
            id: uid('notif'),
            targetUserId: athUser?.id ?? target?.athleteId,
            message: 'Your care summary has been updated in My Status.',
            createdAt: s.demoClock,
            read: false,
          },
          ...s.notifications,
        ],
      };
    }),

  closeCase: (caseId, outcome, startReturnPeriod) =>
    set((s) => {
      if (s.activeRole !== 'Medic') return s;
      const target = s.cases.find((c) => c.id === caseId);
      if (!target) return s;
      const { date: today } = parseClock(s.demoClock);
      const daysLost = Math.max(0, diffDays(target.reportedAt.slice(0, 10), today));
      const nextCases = s.cases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              status: 'Closed' as const,
              caseAvailability: 'Fit' as AvailabilityStatus,
              medicalHold: false,
              closedAt: s.demoClock,
              daysLost,
              closureOutcome: outcome,
              lastClinicalActionAt: s.demoClock,
              audit: [
                ...c.audit,
                makeAudit(s, 'Case Closed', c.status, `Closed (${daysLost} days lost)`, outcome),
              ],
            }
          : c
      );
      const nextAthletes = s.athletes.map((a) => {
        if (a.id !== target.athleteId) return a;
        const synced = syncAthleteFromCases(a, nextCases);
        return {
          ...synced,
          returnPeriodStartDate: startReturnPeriod ? today : a.returnPeriodStartDate,
          returnPeriodDays: startReturnPeriod ? 28 : a.returnPeriodDays,
        };
      });
      const updatedAth = nextAthletes.find((a) => a.id === target.athleteId)!;
      const nextSessions = updateUpcomingSessionSnapshotsForAthlete(
        s.sessions,
        updatedAth,
        nextCases,
        s.demoClock
      );
      return {
        lastUndo: captureSnapshot(s, 'Close case'),
        cases: nextCases,
        athletes: nextAthletes,
        sessions: nextSessions,
      };
    }),

  reopenCase: (caseId, reason) =>
    set((s) => {
      const target = s.cases.find((c) => c.id === caseId);
      if (!target) return s;
      const nextCases = s.cases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              status: 'Under assessment' as const,
              caseAvailability: 'Unfit' as AvailabilityStatus,
              closedAt: undefined,
              reportedInError: false,
              lastClinicalActionAt: s.demoClock,
              audit: [
                ...c.audit,
                makeAudit(s, 'Case Status', 'Closed', 'Under assessment', reason),
              ],
            }
          : c
      );
      const nextAthletes = s.athletes.map((a) =>
        a.id === target.athleteId ? syncAthleteFromCases(a, nextCases) : a
      );
      const updatedAth = nextAthletes.find((a) => a.id === target.athleteId)!;
      const nextSessions = updateUpcomingSessionSnapshotsForAthlete(
        s.sessions,
        updatedAth,
        nextCases,
        s.demoClock
      );
      return {
        lastUndo: captureSnapshot(s, 'Reopen case'),
        cases: nextCases,
        athletes: nextAthletes,
        sessions: nextSessions,
      };
    }),

  saveCaseFileDraft: (caseId, draft) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target) return { ok: false, error: 'Case not found.' };
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Claim or join the care team before saving a case file draft.' };
    }
    const existingAssessments = target.caseFile?.assessments ?? [];
    const nextFile: CaseFileRecord = {
      status: target.caseFile?.status === 'Created' ? 'Created' : 'Draft',
      draftStep: draft.draftStep ?? target.caseFile?.draftStep ?? 1,
      problemType: draft.problemType,
      problemTypeChangedReason: draft.problemTypeChangedReason,
      injuries: draft.injuries,
      illness: draft.illness,
      clinicalSeverityNote: draft.clinicalSeverityNote ?? target.caseFile?.clinicalSeverityNote,
      assessments: existingAssessments,
      createdAt: target.caseFile?.createdAt,
      createdById: target.caseFile?.createdById,
      createdByName: target.caseFile?.createdByName,
      updatedAt: state.demoClock,
    };

    set((s) => ({
      cases: s.cases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              lastClinicalActionAt: state.demoClock,
              caseFile: nextFile,
            }
          : c
      ),
    }));
    return { ok: true };
  },

  createCaseFile: (caseId, input) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target) return { ok: false, error: 'Case not found.' };
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Only the Medic or care-team Physio on a claimed case can create its case file.' };
    }

    if (
      input.problemType !== target.reasonCategory &&
      !input.problemTypeChangedReason?.trim()
    ) {
      return { ok: false, error: 'Please provide a reason for changing the problem type.' };
    }

    const actor = state.users.find((u) => u.id === state.activeUserId);

    if (input.problemType === 'Injury') {
      const activeInjs = input.injuries.filter((i) => !i.removed);
      if (activeInjs.length === 0) {
        return { ok: false, error: 'At least one injury is required.' };
      }
      for (const inj of activeInjs) {
        if (!inj.bodyArea || !inj.side || !inj.injuryType || !inj.onsetDate || !inj.mainComplaint.trim() || !inj.history) {
          return { ok: false, error: 'Complete body area, side, injury type, onset date, main complaint, and history for each injury.' };
        }
      }
      const primaryIdx = activeInjs.findIndex((i) => i.isPrimary);
      const normalizedActive: CaseInjuryItem[] = activeInjs.map((inj, idx) => ({
        ...inj,
        number: idx + 1,
        isPrimary: primaryIdx >= 0 ? idx === primaryIdx : idx === 0,
        painNow: inj.painNow !== undefined ? inj.painNow : 'Not assessed',
      }));
      const removedInjs = input.injuries.filter((i) => i.removed);
      const allInjs = [...normalizedActive, ...removedInjs];
      const primary = normalizedActive.find((i) => i.isPrimary) ?? normalizedActive[0];
      const isRecurrence =
        primary.history === 'Repeat after full recovery' ||
        primary.history === 'Flare-up before full recovery';

      const prevStatus = target.caseFile?.status ?? 'Not started';
      const nextFile: CaseFileRecord = {
        status: 'Created',
        problemType: 'Injury',
        problemTypeChangedReason: input.problemTypeChangedReason?.trim(),
        injuries: allInjs,
        illness: undefined,
        clinicalSeverityNote: input.clinicalSeverityNote?.trim(),
        assessments: target.caseFile?.assessments ?? [],
        createdAt: target.caseFile?.createdAt ?? state.demoClock,
        createdById: target.caseFile?.createdById ?? state.activeUserId,
        createdByName: target.caseFile?.createdByName ?? actor?.name ?? state.activeRole,
        updatedAt: state.demoClock,
      };

      const sidePrefix = primary.side === 'Midline' ? '' : `${primary.side} `;
      const nextTitle = `${sidePrefix}${primary.bodyArea} · ${primary.injuryType}`;

      set((s) => ({
        lastUndo: captureSnapshot(s, 'Create case file'),
        cases: s.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                reasonCategory: 'Injury',
                bodyArea: mapFineBodyAreaToLegacy(primary.bodyArea),
                side:
                  primary.side === 'Midline'
                    ? 'Central'
                    : primary.side === 'Both'
                    ? 'N/A'
                    : primary.side,
                title: nextTitle,
                occurredAt: primary.onsetTime
                  ? `${primary.onsetDate}T${primary.onsetTime}`
                  : `${primary.onsetDate}T${c.occurredAt.slice(11, 16) || '08:00'}`,
                isRecurrence: c.isRecurrence || isRecurrence,
                recurrenceOfCaseId: primary.relatedCaseId ?? c.recurrenceOfCaseId,
                lastClinicalActionAt: state.demoClock,
                caseFile: nextFile,
                audit: [
                  ...c.audit,
                  makeAudit(
                    s,
                    'Case File',
                    prevStatus,
                    `Created (Injury · ${normalizedActive.length} item${normalizedActive.length > 1 ? 's' : ''})`,
                    input.problemTypeChangedReason?.trim()
                  ),
                ],
              }
            : c
        ),
      }));
      return { ok: true };
    }

    // Illness case file (NO body map or injury fields)
    const ill = input.illness;
    if (!ill || !ill.bodySystem || !ill.onsetDate || !ill.mainComplaint.trim() || !ill.history) {
      return { ok: false, error: 'Complete body system, onset date, main complaint, and history for the illness file.' };
    }
    const isRecurrence =
      ill.history === 'Repeat after full recovery' ||
      ill.history === 'Flare-up before full recovery';
    const prevStatus = target.caseFile?.status ?? 'Not started';
    const nextFile: CaseFileRecord = {
      status: 'Created',
      problemType: 'Illness',
      problemTypeChangedReason: input.problemTypeChangedReason?.trim(),
      injuries: [],
      illness: {
        ...ill,
        mainComplaint: ill.mainComplaint.trim(),
        likelyCause: ill.likelyCause || 'Not yet known',
        painNow: ill.painNow !== undefined ? ill.painNow : 'Not assessed',
      },
      clinicalSeverityNote: input.clinicalSeverityNote?.trim(),
      assessments: target.caseFile?.assessments ?? [],
      createdAt: target.caseFile?.createdAt ?? state.demoClock,
      createdById: target.caseFile?.createdById ?? state.activeUserId,
      createdByName: target.caseFile?.createdByName ?? actor?.name ?? state.activeRole,
      updatedAt: state.demoClock,
    };

    set((s) => ({
      lastUndo: captureSnapshot(s, 'Create illness case file'),
      cases: s.cases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              reasonCategory: 'Illness',
              bodyArea: 'Illness / Systemic',
              side: 'N/A',
              title: `${ill.bodySystem} Illness`,
              occurredAt: ill.onsetTime
                ? `${ill.onsetDate}T${ill.onsetTime}`
                : `${ill.onsetDate}T${c.occurredAt.slice(11, 16) || '08:00'}`,
              isRecurrence: c.isRecurrence || isRecurrence,
              recurrenceOfCaseId: ill.relatedCaseId ?? c.recurrenceOfCaseId,
              lastClinicalActionAt: state.demoClock,
              caseFile: nextFile,
              audit: [
                ...c.audit,
                makeAudit(
                  s,
                  'Case File',
                  prevStatus,
                  `Created (Illness · ${ill.bodySystem})`,
                  input.problemTypeChangedReason?.trim()
                ),
              ],
            }
          : c
      ),
    }));
    return { ok: true };
  },

  addInjuryToCaseFile: (caseId, injury) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target || !target.caseFile || target.caseFile.problemType !== 'Injury') {
      return { ok: false, error: 'An injury case file is required first.' };
    }
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'You are not in this case care team.' };
    }
    if (!injury.mainComplaint.trim() || !injury.onsetDate) {
      return { ok: false, error: 'Onset date and main complaint are required.' };
    }
    if (injury.markAsPrimary && !injury.primaryChangeReason?.trim()) {
      return { ok: false, error: 'Please provide a reason to switch the Primary injury.' };
    }

    const active = target.caseFile.injuries.filter((i) => !i.removed);
    const nextNum = Math.max(0, ...target.caseFile.injuries.map((i) => i.number)) + 1;
    const newId = uid('inj');
    const newItem: CaseInjuryItem = {
      id: newId,
      number: nextNum,
      isPrimary: Boolean(injury.markAsPrimary) || active.length === 0,
      bodyArea: injury.bodyArea,
      side: injury.side,
      pin: injury.pin,
      exactLocationNote: injury.exactLocationNote?.trim(),
      injuryType: injury.injuryType,
      onsetDate: injury.onsetDate,
      onsetTime: injury.onsetTime,
      mainComplaint: injury.mainComplaint.trim(),
      painNow: injury.painNow !== undefined ? injury.painNow : 'Not assessed',
      history: injury.history,
      relatedCaseId: injury.relatedCaseId,
      findings: injury.findings?.trim(),
    };

    const nextInjuries = [
      ...target.caseFile.injuries.map((i) =>
        injury.markAsPrimary ? { ...i, isPrimary: false } : i
      ),
      newItem,
    ];

    set((s) => ({
      lastUndo: captureSnapshot(s, 'Add injury to case file'),
      cases: s.cases.map((c) =>
        c.id === caseId && c.caseFile
          ? {
              ...c,
              bodyArea: newItem.isPrimary ? mapFineBodyAreaToLegacy(newItem.bodyArea) : c.bodyArea,
              side: newItem.isPrimary
                ? newItem.side === 'Midline'
                  ? 'Central'
                  : newItem.side === 'Both'
                  ? 'N/A'
                  : newItem.side
                : c.side,
              lastClinicalActionAt: state.demoClock,
              caseFile: {
                ...c.caseFile,
                injuries: nextInjuries,
                updatedAt: state.demoClock,
              },
              audit: [
                ...c.audit,
                makeAudit(
                  s,
                  'Case File Injury',
                  `${active.length} active`,
                  `Added #${nextNum} ${newItem.side} ${newItem.bodyArea}`,
                  injury.primaryChangeReason?.trim()
                ),
              ],
            }
          : c
      ),
    }));
    return { ok: true, injuryId: newId };
  },

  updateCaseInjury: (caseId, injuryId, partial) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target?.caseFile) return { ok: false, error: 'Case file not found.' };
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Not authorized.' };
    }
    const nextInjuries = target.caseFile.injuries.map((inj) =>
      inj.id === injuryId ? { ...inj, ...partial } : inj
    );
    const primary = nextInjuries.find((i) => !i.removed && i.isPrimary) ?? nextInjuries.find((i) => !i.removed);

    set((s) => ({
      cases: s.cases.map((c) =>
        c.id === caseId && c.caseFile
          ? {
              ...c,
              bodyArea: primary ? mapFineBodyAreaToLegacy(primary.bodyArea) : c.bodyArea,
              lastClinicalActionAt: state.demoClock,
              caseFile: {
                ...c.caseFile,
                injuries: nextInjuries,
                updatedAt: state.demoClock,
              },
            }
          : c
      ),
    }));
    return { ok: true };
  },

  setPrimaryCaseInjury: (caseId, injuryId, reason) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target?.caseFile) return { ok: false, error: 'Case file not found.' };
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Not authorized.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Reason is required to change Primary injury.' };
    const nextTarget = target.caseFile.injuries.find((i) => i.id === injuryId && !i.removed);
    if (!nextTarget) return { ok: false, error: 'Injury not found.' };
    const prevPrimary = getPrimaryInjury(target);

    const nextInjuries = target.caseFile.injuries.map((inj) => ({
      ...inj,
      isPrimary: inj.id === injuryId && !inj.removed,
    }));

    set((s) => ({
      lastUndo: captureSnapshot(s, 'Change Primary injury'),
      cases: s.cases.map((c) =>
        c.id === caseId && c.caseFile
          ? {
              ...c,
              bodyArea: mapFineBodyAreaToLegacy(nextTarget.bodyArea),
              side:
                nextTarget.side === 'Midline'
                  ? 'Central'
                  : nextTarget.side === 'Both'
                  ? 'N/A'
                  : nextTarget.side,
              diagnosis: nextTarget.confirmedDiagnosis?.diagnosis ?? c.diagnosis,
              lastClinicalActionAt: state.demoClock,
              caseFile: {
                ...c.caseFile,
                injuries: nextInjuries,
                updatedAt: state.demoClock,
              },
              audit: [
                ...c.audit,
                makeAudit(
                  s,
                  'Primary Injury',
                  prevPrimary ? `#${prevPrimary.number} ${prevPrimary.bodyArea}` : 'None',
                  `#${nextTarget.number} ${nextTarget.bodyArea}`,
                  reason.trim()
                ),
              ],
            }
          : c
      ),
    }));
    return { ok: true };
  },

  removeCaseInjury: (caseId, injuryId, reason) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target?.caseFile) return { ok: false, error: 'Case file not found.' };
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Not authorized.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Reason is required to remove an injury.' };
    const active = target.caseFile.injuries.filter((i) => !i.removed);
    if (active.length <= 1) {
      return { ok: false, error: 'At least one active injury must remain in the case file.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const removing = active.find((i) => i.id === injuryId);
    if (!removing) return { ok: false, error: 'Injury not found.' };

    const remaining = active.filter((i) => i.id !== injuryId);
    const nextPrimaryId = removing.isPrimary ? remaining[0].id : undefined;
    const nextInjuries = target.caseFile.injuries.map((inj) => {
      if (inj.id === injuryId) {
        return {
          ...inj,
          isPrimary: false,
          removed: true,
          removedReason: reason.trim(),
          removedBy: actor?.name ?? state.activeRole,
          removedAt: state.demoClock,
        };
      }
      if (nextPrimaryId && inj.id === nextPrimaryId) {
        return { ...inj, isPrimary: true };
      }
      return inj;
    });
    const newPrimary = nextInjuries.find((i) => !i.removed && i.isPrimary) ?? remaining[0];

    set((s) => ({
      lastUndo: captureSnapshot(s, 'Remove injury from case file'),
      cases: s.cases.map((c) =>
        c.id === caseId && c.caseFile
          ? {
              ...c,
              bodyArea: mapFineBodyAreaToLegacy(newPrimary.bodyArea),
              lastClinicalActionAt: state.demoClock,
              caseFile: {
                ...c.caseFile,
                injuries: nextInjuries,
                updatedAt: state.demoClock,
              },
              audit: [
                ...c.audit,
                makeAudit(
                  s,
                  'Case File Injury',
                  `#${removing.number} ${removing.bodyArea}`,
                  'Removed',
                  reason.trim()
                ),
              ],
            }
          : c
      ),
    }));
    return { ok: true };
  },

  updateCaseFileIllness: (caseId, partial) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target?.caseFile?.illness) return { ok: false, error: 'Illness record not found.' };
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Not authorized.' };
    }
    const nextIllness: CaseIllnessRecord = { ...target.caseFile.illness, ...partial };
    set((s) => ({
      cases: s.cases.map((c) =>
        c.id === caseId && c.caseFile
          ? {
              ...c,
              title: `${nextIllness.bodySystem} Illness`,
              lastClinicalActionAt: state.demoClock,
              caseFile: {
                ...c.caseFile,
                illness: nextIllness,
                updatedAt: state.demoClock,
              },
              audit: [
                ...c.audit,
                makeAudit(s, 'Illness Details', 'Updated', nextIllness.bodySystem),
              ],
            }
          : c
      ),
    }));
    return { ok: true };
  },

  updateClinicalSeverityNote: (caseId, note) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target?.caseFile) return { ok: false, error: 'Case file not found.' };
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Not authorized.' };
    }
    set((s) => ({
      cases: s.cases.map((c) =>
        c.id === caseId && c.caseFile
          ? {
              ...c,
              lastClinicalActionAt: state.demoClock,
              caseFile: {
                ...c.caseFile,
                clinicalSeverityNote: note.trim(),
                updatedAt: state.demoClock,
              },
            }
          : c
      ),
    }));
    return { ok: true };
  },

  saveWorkingImpression: (caseId, targetType, targetInjuryId, text) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target?.caseFile) return { ok: false, error: 'Create the case file first.' };
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Only the Medic or care-team Physio can record a working impression.' };
    }
    if (!text.trim()) return { ok: false, error: 'Working impression cannot be empty.' };
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const rec = {
      text: text.trim(),
      authorId: state.activeUserId,
      authorName: actor?.name ?? state.activeRole,
      authorRole: state.activeRole,
      updatedAt: state.demoClock,
    };

    if (targetType === 'Injury') {
      const inj = target.caseFile.injuries.find((i) => i.id === targetInjuryId && !i.removed);
      if (!inj) return { ok: false, error: 'Target injury not found.' };
      const oldVal = inj.workingImpression?.text ?? 'None';
      set((s) => ({
        lastUndo: captureSnapshot(s, 'Save working impression'),
        cases: s.cases.map((c) =>
          c.id === caseId && c.caseFile
            ? {
                ...c,
                lastClinicalActionAt: state.demoClock,
                caseFile: {
                  ...c.caseFile,
                  updatedAt: state.demoClock,
                  injuries: c.caseFile.injuries.map((i) =>
                    i.id === targetInjuryId ? { ...i, workingImpression: rec } : i
                  ),
                },
                audit: [
                  ...c.audit,
                  makeAudit(
                    s,
                    `Working Impression (#${inj.number})`,
                    oldVal,
                    rec.text
                  ),
                ],
              }
            : c
        ),
      }));
      return { ok: true };
    }

    if (!target.caseFile.illness) return { ok: false, error: 'Illness record not found.' };
    const oldVal = target.caseFile.illness.workingImpression?.text ?? 'None';
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Save working impression'),
      cases: s.cases.map((c) =>
        c.id === caseId && c.caseFile?.illness
          ? {
              ...c,
              lastClinicalActionAt: state.demoClock,
              caseFile: {
                ...c.caseFile,
                updatedAt: state.demoClock,
                illness: { ...c.caseFile.illness, workingImpression: rec },
              },
              audit: [
                ...c.audit,
                makeAudit(s, 'Working Impression (Illness)', oldVal, rec.text),
              ],
            }
          : c
      ),
    }));
    return { ok: true };
  },

  recordConfirmedDiagnosis: (caseId, targetType, targetInjuryId, diagnosis, code, reason) => {
    const state = get();
    if (state.activeRole !== 'Medic') {
      return { ok: false, error: 'Only a Medic can record or update a confirmed diagnosis.' };
    }
    const target = state.cases.find((c) => c.id === caseId);
    if (!target?.caseFile) return { ok: false, error: 'Create the case file first.' };
    if (!diagnosis.trim()) return { ok: false, error: 'Diagnosis text is required.' };
    const actor = state.users.find((u) => u.id === state.activeUserId);

    if (targetType === 'Injury') {
      const inj = target.caseFile.injuries.find((i) => i.id === targetInjuryId && !i.removed);
      if (!inj) return { ok: false, error: 'Target injury not found.' };
      if (inj.confirmedDiagnosis && !reason?.trim()) {
        return { ok: false, error: 'A reason is required when updating an existing confirmed diagnosis.' };
      }
      const nextDiag: ConfirmedDiagnosisRecord = {
        id: uid('diag'),
        diagnosis: diagnosis.trim(),
        code: code?.trim() ? code.trim() : undefined,
        authorId: state.activeUserId,
        authorName: actor?.name ?? 'Medic',
        authorRole: state.activeRole,
        recordedAt: state.demoClock,
        reason: reason?.trim() || undefined,
      };
      const prevHist = inj.confirmedDiagnosis
        ? [inj.confirmedDiagnosis, ...(inj.confirmedDiagnosisHistory ?? [])]
        : inj.confirmedDiagnosisHistory ?? [];

      set((s) => ({
        lastUndo: captureSnapshot(s, 'Record confirmed diagnosis'),
        cases: s.cases.map((c) =>
          c.id === caseId && c.caseFile
            ? {
                ...c,
                diagnosis: inj.isPrimary ? nextDiag.diagnosis : c.diagnosis,
                lastClinicalActionAt: state.demoClock,
                caseFile: {
                  ...c.caseFile,
                  updatedAt: state.demoClock,
                  injuries: c.caseFile.injuries.map((i) =>
                    i.id === targetInjuryId
                      ? {
                          ...i,
                          confirmedDiagnosis: nextDiag,
                          confirmedDiagnosisHistory: prevHist,
                        }
                      : i
                  ),
                },
                audit: [
                  ...c.audit,
                  makeAudit(
                    s,
                    `Confirmed Diagnosis (#${inj.number})`,
                    inj.confirmedDiagnosis?.diagnosis ?? 'None',
                    nextDiag.diagnosis,
                    reason?.trim()
                  ),
                ],
              }
            : c
        ),
      }));
      return { ok: true };
    }

    if (!target.caseFile.illness) return { ok: false, error: 'Illness record not found.' };
    const prevDiag = target.caseFile.illness.confirmedDiagnosis;
    if (prevDiag && !reason?.trim()) {
      return { ok: false, error: 'A reason is required when updating an existing confirmed diagnosis.' };
    }
    const nextDiag: ConfirmedDiagnosisRecord = {
      id: uid('diag'),
      diagnosis: diagnosis.trim(),
      code: code?.trim() ? code.trim() : undefined,
      authorId: state.activeUserId,
      authorName: actor?.name ?? 'Medic',
      authorRole: state.activeRole,
      recordedAt: state.demoClock,
      reason: reason?.trim() || undefined,
    };
    const prevHist = prevDiag
      ? [prevDiag, ...(target.caseFile.illness.confirmedDiagnosisHistory ?? [])]
      : target.caseFile.illness.confirmedDiagnosisHistory ?? [];

    set((s) => ({
      lastUndo: captureSnapshot(s, 'Record confirmed diagnosis'),
      cases: s.cases.map((c) =>
        c.id === caseId && c.caseFile?.illness
          ? {
              ...c,
              diagnosis: nextDiag.diagnosis,
              lastClinicalActionAt: state.demoClock,
              caseFile: {
                ...c.caseFile,
                updatedAt: state.demoClock,
                illness: {
                  ...c.caseFile.illness,
                  confirmedDiagnosis: nextDiag,
                  confirmedDiagnosisHistory: prevHist,
                },
              },
              audit: [
                ...c.audit,
                makeAudit(
                  s,
                  'Confirmed Diagnosis (Illness)',
                  prevDiag?.diagnosis ?? 'None',
                  nextDiag.diagnosis,
                  reason?.trim()
                ),
              ],
            }
          : c
      ),
    }));
    return { ok: true };
  },

  saveCaseAssessment: (caseId, input) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target?.caseFile) return { ok: false, error: 'Create the case file before adding assessments.' };
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Not authorized.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);

    if (input.id) {
      const existing = target.caseFile.assessments.find((a) => a.id === input.id);
      if (!existing) return { ok: false, error: 'Assessment entry not found.' };
      if (existing.enteredInError) {
        return { ok: false, error: 'Entered-in-error assessments cannot be modified.' };
      }
      const within15m =
        !existing.isDraft &&
        existing.signedAt &&
        Math.abs(new Date(state.demoClock).getTime() - new Date(existing.signedAt).getTime()) <=
          15 * 60 * 1000;
      if (!existing.isDraft && !within15m) {
        return {
          ok: false,
          error: 'Signed assessments past the 15-minute edit window are locked. Add an addendum instead.',
        };
      }
      const updated: CaseAssessment = {
        ...existing,
        ...input,
        id: existing.id,
        authorId: existing.authorId,
        authorName: existing.authorName,
        authorRole: existing.authorRole,
        addenda: existing.addenda,
        signedAt: input.isDraft ? undefined : existing.signedAt ?? state.demoClock,
      };
      set((s) => ({
        lastUndo: captureSnapshot(s, input.isDraft ? 'Update draft assessment' : 'Update assessment'),
        cases: s.cases.map((c) =>
          c.id === caseId && c.caseFile
            ? {
                ...c,
                lastClinicalActionAt: state.demoClock,
                caseFile: {
                  ...c.caseFile,
                  updatedAt: state.demoClock,
                  assessments: c.caseFile.assessments.map((a) =>
                    a.id === existing.id ? updated : a
                  ),
                },
                audit: [
                  ...c.audit,
                  makeAudit(
                    s,
                    'Assessment',
                    existing.isDraft ? 'Draft' : 'Signed (within 15m)',
                    input.isDraft ? 'Draft updated' : 'Signed'
                  ),
                ],
              }
            : c
        ),
      }));
      return { ok: true, assessmentId: existing.id };
    }

    const newId = uid('ass');
    const created: CaseAssessment = {
      ...input,
      id: newId,
      assessedAt: input.assessedAt || state.demoClock,
      authorId: state.activeUserId,
      authorName: actor?.name ?? state.activeRole,
      authorRole: state.activeRole,
      signedAt: input.isDraft ? undefined : state.demoClock,
      addenda: [],
    };

    set((s) => ({
      lastUndo: captureSnapshot(s, input.isDraft ? 'Save draft assessment' : 'Sign assessment'),
      cases: s.cases.map((c) =>
        c.id === caseId && c.caseFile
          ? {
              ...c,
              lastClinicalActionAt: state.demoClock,
              caseFile: {
                ...c.caseFile,
                updatedAt: state.demoClock,
                assessments: [...c.caseFile.assessments, created],
              },
              audit: [
                ...c.audit,
                makeAudit(
                  s,
                  'Assessment',
                  'New entry',
                  input.isDraft ? 'Draft saved' : 'Signed assessment'
                ),
              ],
            }
          : c
      ),
    }));
    return { ok: true, assessmentId: newId };
  },

  addAssessmentAddendum: (caseId, assessmentId, text) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target?.caseFile) return { ok: false, error: 'Case file not found.' };
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Not authorized.' };
    }
    if (!text.trim()) return { ok: false, error: 'Addendum text is required.' };
    const actor = state.users.find((u) => u.id === state.activeUserId);

    set((s) => ({
      lastUndo: captureSnapshot(s, 'Add assessment addendum'),
      cases: s.cases.map((c) =>
        c.id === caseId && c.caseFile
          ? {
              ...c,
              lastClinicalActionAt: state.demoClock,
              caseFile: {
                ...c.caseFile,
                updatedAt: state.demoClock,
                assessments: c.caseFile.assessments.map((a) =>
                  a.id === assessmentId
                    ? {
                        ...a,
                        addenda: [
                          ...a.addenda,
                          {
                            id: uid('aadd'),
                            authorName: actor?.name ?? state.activeRole,
                            createdAt: state.demoClock,
                            text: text.trim(),
                          },
                        ],
                      }
                    : a
                ),
              },
              audit: [
                ...c.audit,
                makeAudit(s, 'Assessment Addendum', 'Signed', 'Addendum appended', text.trim()),
              ],
            }
          : c
      ),
    }));
    return { ok: true };
  },

  markAssessmentEnteredInError: (caseId, assessmentId, reason) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target?.caseFile) return { ok: false, error: 'Case file not found.' };
    if (!canCreateOrEditCaseFile(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Not authorized.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Reason is required.' };

    set((s) => ({
      lastUndo: captureSnapshot(s, 'Mark assessment entered in error'),
      cases: s.cases.map((c) =>
        c.id === caseId && c.caseFile
          ? {
              ...c,
              lastClinicalActionAt: state.demoClock,
              caseFile: {
                ...c.caseFile,
                updatedAt: state.demoClock,
                assessments: c.caseFile.assessments.map((a) =>
                  a.id === assessmentId
                    ? { ...a, enteredInError: true, errorReason: reason.trim() }
                    : a
                ),
              },
              audit: [
                ...c.audit,
                makeAudit(s, 'Assessment', 'Active', 'Entered in error', reason.trim()),
              ],
            }
          : c
      ),
    }));
    return { ok: true };
  },

  addCaseEvidenceFile: (caseId, name, type) => {
    const state = get();
    const target = state.cases.find((c) => c.id === caseId);
    if (!target) return { ok: false, error: 'Case not found.' };
    if (!isInCaseCareTeam(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'Not authorized.' };
    }
    if (!name.trim()) return { ok: false, error: 'File name is required.' };
    const { date: today } = parseClock(state.demoClock);
    const fileId = uid('file');

    set((s) => ({
      cases: s.cases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              lastClinicalActionAt: state.demoClock,
              files: [
                ...c.files,
                {
                  id: fileId,
                  name: name.trim(),
                  type: type.trim() || 'Clinical Attachment',
                  uploadedAt: today,
                  status: 'Pending review',
                },
              ],
              audit: [
                ...c.audit,
                makeAudit(s, 'Case File Attachment', 'None', name.trim()),
              ],
            }
          : c
      ),
    }));
    return { ok: true, fileId };
  },

  initiateReturnPlan: (caseId, reviewDate) =>
    set((s) => {
      if (s.activeRole !== 'Medic') return s;
      const actor = s.users.find((u) => u.id === s.activeUserId);
      return {
        lastUndo: captureSnapshot(s, 'Initiate Return Plan'),
        cases: s.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                status: 'Under treatment',
                lastClinicalActionAt: s.demoClock,
                returnPlan: {
                  id: uid('rp'),
                  templateLabel: 'Example, review before use',
                  currentStageNumber: 1,
                  stages: buildTemplateStages(1),
                  reviewDate,
                  onHold: false,
                  stageHistory: [
                    {
                      id: uid('sh'),
                      date: s.demoClock,
                      action: 'Started',
                      toStage: 1,
                      actorName: actor?.name ?? 'Medic',
                      reason: 'Return Plan initiated from template',
                    },
                  ],
                  proposals: [],
                  concerns: [],
                },
                audit: [
                  ...c.audit,
                  makeAudit(s, 'Return Plan', 'None', 'Initiated Stage 1'),
                ],
              }
            : c
        ),
      };
    }),

  toggleCriterion: (caseId, stageNumber, criterionId) =>
    set((s) => {
      const actor = s.users.find((u) => u.id === s.activeUserId);
      return {
        cases: s.cases.map((c) => {
          if (c.id !== caseId || !c.returnPlan) return c;
          return {
            ...c,
            returnPlan: {
              ...c.returnPlan,
              stages: c.returnPlan.stages.map((st) =>
                st.stageNumber === stageNumber
                  ? {
                      ...st,
                      criteria: st.criteria.map((cr) =>
                        cr.id === criterionId
                          ? {
                              ...cr,
                              completed: !cr.completed,
                              completedBy: !cr.completed ? actor?.name : undefined,
                              completedAt: !cr.completed ? s.demoClock : undefined,
                            }
                          : cr
                      ),
                    }
                  : st
              ),
            },
          };
        }),
      };
    }),

  advanceOrChangeStage: (caseId, action, targetStageNumber, reason) =>
    set((s) => {
      if (s.activeRole !== 'Medic') return s;
      const target = s.cases.find((c) => c.id === caseId);
      if (!target?.returnPlan) return s;
      const actor = s.users.find((u) => u.id === s.activeUserId);
      const fromStage = target.returnPlan.currentStageNumber;
      const newStageObj = target.returnPlan.stages.find(
        (st) => st.stageNumber === targetStageNumber
      );
      if (!newStageObj) return s;

      const { date: today } = parseClock(s.demoClock);
      const isClearingToFit = newStageObj.mappedAvailability === 'Fit';
      const athUser = s.users.find((u) => u.athleteId === target.athleteId);

      const nextCases = s.cases.map((c) => {
        if (c.id !== caseId || !c.returnPlan) return c;
        return {
          ...c,
          status: isClearingToFit ? ('Monitoring' as const) : ('Under treatment' as const),
          caseAvailability: newStageObj.mappedAvailability,
          nextReviewDate: c.nextReviewDate ?? c.returnPlan.reviewDate,
          limits:
            newStageObj.mappedAvailability === 'Restricted'
              ? {
                  permittedActivities: [...newStageObj.permittedActivities],
                  notAllowedActivities: c.limits?.notAllowedActivities ?? ['Full contact'],
                  competitionAllowed: newStageObj.competitionAllowed,
                  coachInstruction:
                    c.limits?.coachInstruction || `Return Plan Stage ${targetStageNumber}`,
                }
              : undefined,
          medicalHold: newStageObj.mappedAvailability === 'Unfit' ? true : false,
          lastClinicalActionAt: s.demoClock,
          returnPlan: {
            ...c.returnPlan,
            currentStageNumber: targetStageNumber,
            onHold: action === 'Held',
            holdReason: action === 'Held' ? reason : undefined,
            stageHistory: [
              ...c.returnPlan.stageHistory,
              {
                id: uid('sh'),
                date: s.demoClock,
                action,
                fromStage,
                toStage: targetStageNumber,
                actorName: actor?.name ?? 'Medic',
                reason,
              },
            ],
          },
          audit: [
            ...c.audit,
            makeAudit(
              s,
              'Return Plan Stage',
              `Stage ${fromStage}`,
              `${action} -> Stage ${targetStageNumber} (${newStageObj.name})`,
              reason
            ),
          ],
        };
      });

      const nextAthletes = s.athletes.map((a) => {
        if (a.id !== target.athleteId) return a;
        const synced = syncAthleteFromCases(a, nextCases);
        return {
          ...synced,
          returnPeriodStartDate:
            targetStageNumber >= 5 ? a.returnPeriodStartDate ?? today : a.returnPeriodStartDate,
          returnPeriodDays: targetStageNumber >= 5 ? 28 : a.returnPeriodDays,
        };
      });

      const updatedAth = nextAthletes.find((a) => a.id === target.athleteId)!;
      const nextSessions = updateUpcomingSessionSnapshotsForAthlete(
        s.sessions,
        updatedAth,
        nextCases,
        s.demoClock
      );

      return {
        lastUndo: captureSnapshot(s, `Return Plan ${action}`),
        cases: nextCases,
        athletes: nextAthletes,
        sessions: nextSessions,
        notifications: [
          {
            id: uid('notif'),
            targetUserId: athUser?.id ?? target.athleteId,
            message: `Your training status has been updated (${updatedAth.availability}).`,
            createdAt: s.demoClock,
            read: false,
            linkView: 'my-status',
          },
          ...s.notifications,
        ],
      };
    }),

  proposeStageChange: (caseId, toStage, rationale) =>
    set((s) => {
      const target = s.cases.find((c) => c.id === caseId);
      if (!target?.returnPlan) return s;
      const actor = s.users.find((u) => u.id === s.activeUserId);
      return {
        lastUndo: captureSnapshot(s, 'Propose stage change'),
        cases: s.cases.map((c) =>
          c.id === caseId && c.returnPlan
            ? {
                ...c,
                returnPlan: {
                  ...c.returnPlan,
                  proposals: [
                    ...c.returnPlan.proposals,
                    {
                      id: uid('prop'),
                      proposedById: s.activeUserId,
                      proposedByName: actor?.name ?? 'Physiotherapist',
                      proposedAt: s.demoClock,
                      fromStage: c.returnPlan.currentStageNumber,
                      toStage,
                      rationale,
                      status: 'Pending',
                    },
                  ],
                },
                audit: [
                  ...c.audit,
                  makeAudit(
                    s,
                    'Stage Proposal',
                    `Stage ${c.returnPlan.currentStageNumber}`,
                    `Proposed Stage ${toStage} by ${actor?.name ?? 'Physiotherapist'}`,
                    rationale
                  ),
                ],
              }
            : c
        ),
        notifications: [
          {
            id: uid('notif'),
            targetRole: 'Medic',
            message: `Return Plan stage proposal submitted by ${actor?.name ?? 'Physiotherapist'}.`,
            createdAt: s.demoClock,
            read: false,
          },
          ...s.notifications,
        ],
      };
    }),

  decideStageProposal: (caseId, proposalId, approve, reason) => {
    const state = get();
    if (state.activeRole !== 'Medic') return;
    const target = state.cases.find((c) => c.id === caseId);
    const prop = target?.returnPlan?.proposals.find((p) => p.id === proposalId);
    if (!target || !prop) return;

    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      cases: s.cases.map((c) =>
        c.id === caseId && c.returnPlan
          ? {
              ...c,
              returnPlan: {
                ...c.returnPlan,
                proposals: c.returnPlan.proposals.map((p) =>
                  p.id === proposalId
                    ? {
                        ...p,
                        status: approve ? 'Approved' : 'Rejected',
                        decidedBy: actor?.name ?? 'Medic',
                        decidedAt: s.demoClock,
                        decisionReason: reason,
                      }
                    : p
                ),
              },
            }
          : c
      ),
    }));

    if (approve) {
      get().advanceOrChangeStage(caseId, 'Advanced', prop.toStage, reason);
    }
  },

  recordConcern: (caseId, targetDecision, note) =>
    set((s) => {
      const actor = s.users.find((u) => u.id === s.activeUserId);
      return {
        lastUndo: captureSnapshot(s, 'Record concern'),
        cases: s.cases.map((c) =>
          c.id === caseId && c.returnPlan
            ? {
                ...c,
                returnPlan: {
                  ...c.returnPlan,
                  concerns: [
                    ...c.returnPlan.concerns,
                    {
                      id: uid('conc'),
                      recordedById: s.activeUserId,
                      recordedByName: actor?.name ?? 'Physiotherapist',
                      recordedAt: s.demoClock,
                      targetDecision,
                      note,
                      acknowledgedByMedic: false,
                    },
                  ],
                },
                audit: [
                  ...c.audit,
                  makeAudit(s, 'Clinician Concern', targetDecision, 'Concern recorded', note),
                ],
              }
            : c
        ),
        notifications: [
          {
            id: uid('notif'),
            targetRole: 'Medic',
            message: `Clinical team concern recorded by ${actor?.name ?? 'Physiotherapist'}.`,
            createdAt: s.demoClock,
            read: false,
          },
          ...s.notifications,
        ],
      };
    }),

  athleteAskToReturn: (caseId) =>
    set((s) => {
      const actor = s.users.find((u) => u.id === s.activeUserId);
      return {
        lastUndo: captureSnapshot(s, 'Ask to return'),
        cases: s.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                athleteRequestedReturn: true,
                athleteRequestedReturnAt: s.demoClock,
                audit: [
                  ...c.audit,
                  makeAudit(s, 'Athlete Action', 'In care', 'Asked to return'),
                ],
              }
            : c
        ),
        notifications: [
          {
            id: uid('notif'),
            targetRole: 'Medic',
            message: `${actor?.name ?? 'An athlete'} submitted a return check request.`,
            createdAt: s.demoClock,
            read: false,
          },
          ...s.notifications,
        ],
      };
    }),

  athleteNotReady: (caseId, note) =>
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Report not ready'),
      cases: s.cases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              athleteNotReadyNote: note,
              athleteRequestedReturn: false,
              audit: [
                ...c.audit,
                makeAudit(s, 'Athlete Action', 'Active', 'Athlete indicated not ready', note),
              ],
            }
          : c
      ),
      notifications: [
        {
          id: uid('notif'),
          targetRole: 'Medic',
          message: 'An athlete logged a follow-up update indicating they are not ready to progress.',
          createdAt: s.demoClock,
          read: false,
        },
        ...s.notifications,
      ],
    })),

  // ==========================================
  // Sports Science Library (Stage 1) Actions
  // ==========================================

  saveTestDraft: (draft, editingId, step) => {
    const state = get();
    if (!canCreateLibraryAssets(state.activeRole)) {
      return { ok: false, error: 'Your active role cannot create or edit tests.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const now = state.demoClock;

    if (editingId) {
      const existing = state.libraryTests.find((t) => t.id === editingId);
      if (!existing) return { ok: false, error: 'Test not found.' };
      if (!canEditTest(existing, state.activeUserId, state.activeRole)) {
        return { ok: false, error: 'You do not have permission to edit this test.' };
      }
      const next: LibraryTest = {
        ...existing,
        ...draft,
        origin: 'Custom',
        isTemplate: false,
        state: 'Draft',
        draftStep: step ?? existing.draftStep ?? 1,
        updatedAt: now,
        audit: [
          ...existing.audit,
          makeAudit(state, 'Test Draft', existing.state, 'Draft updated'),
        ],
      };
      set((s) => ({
        libraryTests: s.libraryTests.map((t) => (t.id === editingId ? next : t)),
        librarySaveStatus: { state: 'saved', timeLabel: now.slice(11, 16) },
      }));
      return { ok: true, testId: editingId };
    }

    const newId = uid('test');
    const created: LibraryTest = {
      id: newId,
      name: (draft.name ?? 'Untitled Draft Test').trim() || 'Untitled Draft Test',
      origin: 'Custom',
      isTemplate: false,
      copiedFromId: draft.copiedFromId,
      copiedFromName: draft.copiedFromName,
      type: draft.type ?? 'Distance or height',
      quality: draft.quality ?? '',
      domain: draft.domain ?? 'Strength & Power',
      sports: draft.sports ?? [],
      unit: draft.unit ?? 'cm',
      direction: draft.direction ?? 'Higher is better',
      validMin: draft.validMin,
      validMax: draft.validMax,
      decimals: (draft.decimals ?? 1) as 0 | 1 | 2 | 3,
      attempts: draft.attempts ?? 3,
      countingRule: draft.countingRule ?? 'Best',
      instructions: draft.instructions ?? '',
      bodyMeasureMethod: draft.bodyMeasureMethod,
      anthropometryGroup: draft.anthropometryGroup,
      negAllowed: draft.negAllowed,
      minSecEntry: draft.minSecEntry,
      ratingConfig: draft.ratingConfig,
      mainMeasureName: draft.mainMeasureName,
      extraMeasures: draft.extraMeasures ?? [],
      sides: draft.sides ?? 'None',
      calculationType: draft.calculationType ?? 'None',
      protocol: draft.protocol,
      safety: draft.safety,
      equipment: draft.equipment,
      conditions: draft.conditions,
      ageMin: draft.ageMin,
      ageMax: draft.ageMax,
      state: 'Draft',
      enabled: true,
      draftStep: step ?? 1,
      collaboratorIds: draft.collaboratorIds ?? [],
      validatorId: draft.validatorId,
      version: 1,
      createdById: state.activeUserId,
      createdByName: actor?.name ?? 'Staff',
      createdAt: now,
      updatedAt: now,
      audit: [makeAudit(state, 'Test', 'None', 'Draft created')],
    };

    set((s) => ({
      libraryTests: [created, ...s.libraryTests],
      libraryRouteFilters: { ...s.libraryRouteFilters, testsTab: 'Organisation' },
      librarySaveStatus: { state: 'saved', timeLabel: now.slice(11, 16) },
    }));
    return { ok: true, testId: newId };
  },

  copyLibraryTest: (sourceId, newName) => {
    const state = get();
    if (!canCreateLibraryAssets(state.activeRole)) {
      return { ok: false, error: 'Your active role cannot copy tests.' };
    }
    const src = state.libraryTests.find((t) => t.id === sourceId);
    if (!src) return { ok: false, error: 'Source test not found.' };
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const now = state.demoClock;

    const baseName =
      newName?.trim() ||
      `${src.name.replace(/\s*\(Template\)\s*$/i, '')} (Copy)`;
    let uniqueName = baseName;
    let counter = 2;
    while (
      state.libraryTests.some(
        (t) => t.name.trim().toLowerCase() === uniqueName.toLowerCase()
      )
    ) {
      uniqueName = `${baseName} ${counter++}`;
    }

    const newId = uid('test');
    const copied: LibraryTest = {
      ...src,
      id: newId,
      name: uniqueName,
      origin: 'Custom',
      isTemplate: false,
      copiedFromId: src.id,
      copiedFromName: src.name,
      instructions:
        src.instructions === 'Content not yet written' ? '' : src.instructions,
      state: 'Draft',
      enabled: true,
      draftStep: 1,
      collaboratorIds: [state.activeUserId],
      validatorId: undefined,
      validatedById: undefined,
      validatedByName: undefined,
      validatedAt: undefined,
      selfValidated: false,
      hasResults: false,
      version: 1,
      previousVersionId: undefined,
      comparableToPrev: undefined,
      createdById: state.activeUserId,
      createdByName: actor?.name ?? 'Staff',
      createdAt: now,
      updatedAt: now,
      audit: [
        makeAudit(state, 'Test', src.name, `Copied from ${src.name} as Draft`),
      ],
    };

    set((s) => ({
      libraryTests: [copied, ...s.libraryTests],
      libraryRouteFilters: { ...s.libraryRouteFilters, testsTab: 'Organisation' },
    }));
    return { ok: true, testId: newId };
  },

  saveValidatedTestEdit: (testId, partial, reason) => {
    const state = get();
    const existing = state.libraryTests.find((t) => t.id === testId);
    if (!existing) return { ok: false, error: 'Test not found.' };
    if (!canEditTest(existing, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'You do not have permission to edit this test.' };
    }

    const keyChanged =
      (partial.type !== undefined && partial.type !== existing.type) ||
      (partial.unit !== undefined && partial.unit !== existing.unit) ||
      (partial.direction !== undefined && partial.direction !== existing.direction) ||
      (partial.decimals !== undefined && partial.decimals !== existing.decimals) ||
      (partial.attempts !== undefined && partial.attempts !== existing.attempts) ||
      (partial.countingRule !== undefined && partial.countingRule !== existing.countingRule) ||
      (partial.sides !== undefined && partial.sides !== existing.sides) ||
      (partial.calculationType !== undefined &&
        partial.calculationType !== existing.calculationType);

    if (existing.hasResults && keyChanged) {
      return {
        ok: false,
        error:
          'This test already has recorded results. Start a new version to change measurement settings.',
      };
    }

    const merged: LibraryTest = {
      ...existing,
      ...partial,
      updatedAt: state.demoClock,
    };

    const errs = validateTestDraft(merged, state.libraryTests, testId);
    if (errs.length > 0) {
      return { ok: false, error: errs[0].message };
    }

    const shouldClearValidation =
      keyChanged && (existing.state === 'Validated' || existing.state === 'Ready');

    const updated: LibraryTest = {
      ...merged,
      state: shouldClearValidation ? 'Draft' : existing.state,
      validatedById: shouldClearValidation ? undefined : existing.validatedById,
      validatedByName: shouldClearValidation ? undefined : existing.validatedByName,
      validatedAt: shouldClearValidation ? undefined : existing.validatedAt,
      selfValidated: shouldClearValidation ? false : existing.selfValidated,
      draftStep: shouldClearValidation ? 4 : existing.draftStep,
      audit: [
        ...existing.audit,
        makeAudit(
          state,
          shouldClearValidation ? 'Validation Cleared' : 'Test Updated',
          existing.state,
          shouldClearValidation ? 'Draft (key settings edited)' : existing.state,
          reason
        ),
      ],
    };

    set((s) => ({
      libraryTests: s.libraryTests.map((t) => (t.id === testId ? updated : t)),
    }));
    return { ok: true, clearedValidation: shouldClearValidation };
  },

  validateLibraryTest: (testId) => {
    const state = get();
    const target = state.libraryTests.find((t) => t.id === testId);
    if (!target) return { ok: false, error: 'Test not found.' };
    if (target.isTemplate || target.origin === 'Built-in') {
      return {
        ok: false,
        error: 'Templates and Built-in tests cannot be validated directly; copy existing first.',
      };
    }
    if (!canValidateTest(target, state.activeUserId, state.activeRole)) {
      return { ok: false, error: 'You are not allowed to validate this test.' };
    }
    const errs = validateTestDraft(target, state.libraryTests, testId);
    if (errs.length > 0) {
      return { ok: false, error: errs[0].message };
    }
    if (!target.instructions.trim() || target.instructions === 'Content not yet written') {
      return {
        ok: false,
        error: 'Complete the test instructions before validating.',
      };
    }

    const actor = state.users.find((u) => u.id === state.activeUserId);
    const selfVal = target.createdById === state.activeUserId;

    set((s) => ({
      libraryTests: s.libraryTests.map((t) =>
        t.id === testId
          ? {
              ...t,
              state: 'Validated',
              validatedById: state.activeUserId,
              validatedByName: actor?.name ?? 'Staff',
              validatedAt: state.demoClock,
              selfValidated: selfVal,
              draftStep: 5,
              updatedAt: state.demoClock,
              audit: [
                ...t.audit,
                makeAudit(
                  state,
                  'Validation',
                  t.state,
                  selfVal ? 'Validated by creator' : 'Validated'
                ),
              ],
            }
          : t
      ),
    }));
    return { ok: true };
  },

  markTestReady: (testId) => {
    const state = get();
    const target = state.libraryTests.find((t) => t.id === testId);
    if (!target) return { ok: false, error: 'Test not found.' };
    if (target.isTemplate) {
      return { ok: false, error: 'A template cannot be marked Ready until copied and validated.' };
    }
    if (target.state !== 'Validated') {
      return { ok: false, error: 'Validate this test before marking it Ready.' };
    }
    if (!canEditTest(target, state.activeUserId, state.activeRole) && !canManageLibrarySettings(state.activeRole)) {
      return { ok: false, error: 'Only the creator, a collaborator, or Admin can mark this test Ready.' };
    }

    set((s) => ({
      libraryTests: s.libraryTests.map((t) =>
        t.id === testId
          ? {
              ...t,
              state: 'Ready',
              draftStep: undefined,
              updatedAt: state.demoClock,
              audit: [...t.audit, makeAudit(state, 'State', t.state, 'Ready')],
            }
          : t
      ),
    }));
    return { ok: true };
  },

  toggleTestDisabled: (testId, enabled, reason) => {
    const state = get();
    if (!canManageLibrarySettings(state.activeRole)) {
      return { ok: false, error: 'Admin only.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a reason of at least 5 characters.' };
    }
    set((s) => ({
      libraryTests: s.libraryTests.map((t) => {
        if (t.id !== testId) return t;
        const nextState = enabled
          ? t.origin === 'Built-in'
            ? 'Ready'
            : t.validatedById
            ? 'Ready'
            : 'Draft'
          : 'Disabled';
        return {
          ...t,
          enabled,
          state: nextState,
          updatedAt: state.demoClock,
          audit: [
            ...t.audit,
            makeAudit(
              state,
              'Availability',
              t.enabled ? 'Enabled' : 'Disabled',
              enabled ? 'Enabled' : 'Disabled',
              reason.trim()
            ),
          ],
        };
      }),
    }));
    return { ok: true };
  },

  updateTestSportTags: (testId, sports) => {
    const state = get();
    if (!canManageLibrarySettings(state.activeRole)) {
      return { ok: false, error: 'Admin only.' };
    }
    set((s) => ({
      libraryTests: s.libraryTests.map((t) =>
        t.id === testId
          ? {
              ...t,
              sports,
              updatedAt: state.demoClock,
              audit: [
                ...t.audit,
                makeAudit(state, 'Sports', t.sports.join(', ') || 'All', sports.join(', ') || 'All'),
              ],
            }
          : t
      ),
    }));
    return { ok: true };
  },

  createNewTestVersion: (testId, comparableToPrev, reason) => {
    const state = get();
    if (!canCreateLibraryAssets(state.activeRole)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const prev = state.libraryTests.find((t) => t.id === testId);
    if (!prev) return { ok: false, error: 'Original test not found.' };
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a reason of at least 5 characters.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const newId = uid('test');
    const nextVer: LibraryTest = {
      ...prev,
      id: newId,
      name: `${prev.name.replace(/\s+v\d+$/i, '')} v${prev.version + 1}`,
      origin: 'Custom',
      isTemplate: false,
      state: 'Draft',
      draftStep: 2,
      version: prev.version + 1,
      previousVersionId: prev.id,
      comparableToPrev,
      hasResults: false,
      validatedById: undefined,
      validatedByName: undefined,
      validatedAt: undefined,
      selfValidated: false,
      createdById: state.activeUserId,
      createdByName: actor?.name ?? 'Staff',
      createdAt: state.demoClock,
      updatedAt: state.demoClock,
      audit: [
        makeAudit(
          state,
          'Version',
          `v${prev.version}`,
          `v${prev.version + 1} (${comparableToPrev ? 'Comparable' : 'Not comparable'})`,
          reason.trim()
        ),
      ],
    };

    set((s) => ({
      libraryTests: [nextVer, ...s.libraryTests],
    }));
    return { ok: true, testId: newId };
  },

  saveBatteryDraft: (draft, editingId, step, keepReadyState) => {
    const state = get();
    if (!canCreateLibraryAssets(state.activeRole)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const now = state.demoClock;

    if (editingId) {
      const existing = state.libraryBatteries.find((b) => b.id === editingId);
      if (!existing) return { ok: false, error: 'Battery not found.' };
      if (existing.origin === 'Built-in') {
        return { ok: false, error: 'Built-in batteries are read-only; copy existing first.' };
      }
      const nextState =
        keepReadyState && existing.state === 'Ready' ? 'Ready' : 'Draft';
      const next: LibraryBattery = {
        ...existing,
        ...draft,
        origin: 'Custom',
        state: nextState,
        draftStep: nextState === 'Ready' ? undefined : step ?? existing.draftStep ?? 1,
        updatedAt: now,
        audit: [
          ...existing.audit,
          makeAudit(
            state,
            'Battery',
            existing.state,
            nextState === 'Ready' ? 'Ready updated' : 'Draft saved'
          ),
        ],
      };
      set((s) => ({
        libraryBatteries: s.libraryBatteries.map((b) => (b.id === editingId ? next : b)),
        librarySaveStatus: { state: 'saved', timeLabel: now.slice(11, 16) },
      }));
      return { ok: true, batteryId: editingId };
    }

    const newId = uid('bat');
    const created: LibraryBattery = {
      id: newId,
      name: (draft.name ?? 'Untitled Battery').trim() || 'Untitled Battery',
      origin: 'Custom',
      description: draft.description,
      intendedGroup: draft.intendedGroup,
      sports: draft.sports ?? [],
      ageMin: draft.ageMin,
      ageMax: draft.ageMax,
      state: 'Draft',
      inactive: false,
      draftStep: step ?? 1,
      tests: draft.tests ?? [],
      variants: draft.variants ?? [],
      overallRanking: draft.overallRanking ?? { enabled: false, weights: {} },
      createdById: state.activeUserId,
      createdByName: actor?.name ?? 'Staff',
      createdAt: now,
      updatedAt: now,
      audit: [makeAudit(state, 'Battery', 'None', 'Draft created')],
    };

    set((s) => ({
      libraryBatteries: [created, ...s.libraryBatteries],
      libraryRouteFilters: { ...s.libraryRouteFilters, batteriesTab: 'Organisation' },
      librarySaveStatus: { state: 'saved', timeLabel: now.slice(11, 16) },
    }));
    return { ok: true, batteryId: newId };
  },

  publishBattery: (draft, editingId) => {
    const state = get();
    if (!canCreateLibraryAssets(state.activeRole)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const errs = validateBatteryDraft(
      draft,
      state.libraryTests,
      state.libraryBatteries,
      state.librarySettings,
      editingId
    );
    if (errs.length > 0) {
      return { ok: false, error: errs[0].message };
    }
    const saved = get().saveBatteryDraft(draft, editingId, 4, true);
    if (!saved.ok || !saved.batteryId) return saved;
    const bid = saved.batteryId;

    set((s) => ({
      libraryBatteries: s.libraryBatteries.map((b) =>
        b.id === bid
          ? {
              ...b,
              state: 'Ready',
              draftStep: undefined,
              updatedAt: state.demoClock,
              audit: [...b.audit, makeAudit(state, 'State', b.state, 'Ready')],
            }
          : b
      ),
      libraryRouteFilters: { ...s.libraryRouteFilters, batteriesTab: 'Organisation' },
    }));
    return { ok: true, batteryId: bid };
  },

  copyLibraryBattery: (sourceId) => {
    const state = get();
    if (!canCreateLibraryAssets(state.activeRole)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const src = state.libraryBatteries.find((b) => b.id === sourceId);
    if (!src) return { ok: false, error: 'Source battery not found.' };
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const baseName = `${src.name} (Copy)`;
    let uniqueName = baseName;
    let c = 2;
    while (
      state.libraryBatteries.some(
        (b) => b.name.trim().toLowerCase() === uniqueName.toLowerCase()
      )
    ) {
      uniqueName = `${baseName} ${c++}`;
    }
    const newId = uid('bat');
    const copied: LibraryBattery = {
      ...src,
      id: newId,
      name: uniqueName,
      origin: 'Custom',
      state: 'Draft',
      inactive: false,
      draftStep: 1,
      createdById: state.activeUserId,
      createdByName: actor?.name ?? 'Staff',
      createdAt: state.demoClock,
      updatedAt: state.demoClock,
      audit: [makeAudit(state, 'Battery', src.name, `Copied from ${src.name}`)],
    };
    set((s) => ({
      libraryBatteries: [copied, ...s.libraryBatteries],
      libraryRouteFilters: { ...s.libraryRouteFilters, batteriesTab: 'Organisation' },
    }));
    return { ok: true, batteryId: newId };
  },

  toggleBatteryInactive: (batteryId, inactive) => {
    const state = get();
    if (!canCreateLibraryAssets(state.activeRole)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const target = state.libraryBatteries.find((b) => b.id === batteryId);
    if (!target) return { ok: false, error: 'Battery not found.' };
    if (target.origin === 'Built-in') {
      return { ok: false, error: 'Built-in batteries cannot be made inactive here.' };
    }
    set((s) => ({
      libraryBatteries: s.libraryBatteries.map((b) =>
        b.id === batteryId
          ? {
              ...b,
              inactive,
              updatedAt: s.demoClock,
              audit: [
                ...b.audit,
                makeAudit(
                  s,
                  'Battery status',
                  b.inactive ? 'Inactive' : 'Active',
                  inactive ? 'Inactive' : 'Active'
                ),
              ],
            }
          : b
      ),
    }));
    return { ok: true };
  },

  setAthleteTestBaseline: (athleteId, testId, resultId) => {
    const state = get();
    const allowed =
      state.activeRole === 'Admin' ||
      state.activeRole === 'Coach' ||
      state.activeRole === 'S&C Coach';
    if (!allowed) {
      return { ok: false, error: 'Only Admin, Coach, or S&C Coach can set a comparison baseline.' };
    }
    const key = `${athleteId}::${testId}`;
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Set baseline result'),
      athleteTestBaselines: { ...s.athleteTestBaselines, [key]: resultId },
    }));
    return { ok: true };
  },

  clearAthleteTestBaseline: (athleteId, testId) => {
    const state = get();
    const allowed =
      state.activeRole === 'Admin' ||
      state.activeRole === 'Coach' ||
      state.activeRole === 'S&C Coach';
    if (!allowed) {
      return { ok: false, error: 'Permission denied.' };
    }
    const key = `${athleteId}::${testId}`;
    set((s) => {
      const next = { ...s.athleteTestBaselines };
      delete next[key];
      return {
        lastUndo: captureSnapshot(s, 'Reset comparison baseline'),
        athleteTestBaselines: next,
      };
    });
    return { ok: true };
  },

  setRosterAthleteRanking: (rosterId, enabled) => {
    const state = get();
    if (state.activeRole !== 'Admin') {
      return { ok: false, error: 'Only an Admin can turn athlete roster rankings on or off.' };
    }
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Toggle athlete roster rankings'),
      rosters: s.rosters.map((r) =>
        r.id === rosterId ? { ...r, athleteRosterRankingEnabled: enabled } : r
      ),
    }));
    return { ok: true };
  },

  saveBenchmarkDraft: (draft, editingId, step) => {
    const state = get();
    if (!canCreateLibraryAssets(state.activeRole)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const now = state.demoClock;

    if (editingId) {
      const existing = state.libraryBenchmarks.find((b) => b.id === editingId);
      if (!existing) return { ok: false, error: 'Benchmark not found.' };
      if (existing.state === 'Approved' && !canApproveBenchmarks(state.activeRole)) {
        return { ok: false, error: 'Only an Admin can modify an Approved benchmark.' };
      }
      const next: LibraryBenchmark = {
        ...existing,
        ...draft,
        state: 'Draft',
        isMain: false,
        draftStep: step ?? existing.draftStep ?? 1,
        updatedAt: now,
        audit: [...existing.audit, makeAudit(state, 'Benchmark', existing.state, 'Draft saved')],
      };
      set((s) => ({
        libraryBenchmarks: s.libraryBenchmarks.map((b) => (b.id === editingId ? next : b)),
        librarySaveStatus: { state: 'saved', timeLabel: now.slice(11, 16) },
      }));
      return { ok: true, benchmarkId: editingId };
    }

    const newId = uid('bm');
    const created: LibraryBenchmark = {
      id: newId,
      name: (draft.name ?? 'Untitled Benchmark').trim(),
      testId: draft.testId ?? '',
      measureKey: draft.measureKey ?? 'main',
      criterionId: draft.criterionId,
      source: draft.source ?? '',
      purpose: draft.purpose,
      ageRule: draft.ageRule,
      form: draft.form ?? 'Bands',
      cutoffDirection: draft.cutoffDirection,
      state: 'Draft',
      isMain: false,
      hiddenFromAthletes: draft.hiddenFromAthletes ?? false,
      effectiveFrom: draft.effectiveFrom,
      effectiveTo: draft.effectiveTo,
      draftStep: step ?? 1,
      rows: draft.rows ?? [],
      createdById: state.activeUserId,
      createdByName: actor?.name ?? 'Staff',
      createdAt: now,
      updatedAt: now,
      audit: [makeAudit(state, 'Benchmark', 'None', 'Draft created')],
    };

    set((s) => ({
      libraryBenchmarks: [created, ...s.libraryBenchmarks],
      libraryRouteFilters: { ...s.libraryRouteFilters, benchmarksTab: 'All' },
      librarySaveStatus: { state: 'saved', timeLabel: now.slice(11, 16) },
    }));
    return { ok: true, benchmarkId: newId };
  },

  submitBenchmarkForReview: (benchmarkId) => {
    const state = get();
    const target = state.libraryBenchmarks.find((b) => b.id === benchmarkId);
    if (!target) return { ok: false, error: 'Benchmark not found.' };
    const { date: today } = parseClock(state.demoClock);
    const targetTest = state.libraryTests.find((t) => t.id === target.testId);
    const { errors } = validateBenchmarkDraft(
      target,
      state.libraryBenchmarks,
      today,
      benchmarkId,
      targetTest
    );
    if (errors.length > 0) {
      return { ok: false, error: errors[0].message };
    }
    set((s) => ({
      libraryBenchmarks: s.libraryBenchmarks.map((b) =>
        b.id === benchmarkId
          ? {
              ...b,
              state: 'In review',
              draftStep: undefined,
              updatedAt: state.demoClock,
              audit: [...b.audit, makeAudit(state, 'State', b.state, 'In review')],
            }
          : b
      ),
    }));
    return { ok: true };
  },

  approveBenchmark: (benchmarkId, makeMain) => {
    const state = get();
    if (!canApproveBenchmarks(state.activeRole)) {
      return { ok: false, error: 'Only an Admin can approve benchmarks.' };
    }
    const target = state.libraryBenchmarks.find((b) => b.id === benchmarkId);
    if (!target) return { ok: false, error: 'Benchmark not found.' };
    const { date: today } = parseClock(state.demoClock);
    const targetTest = state.libraryTests.find((t) => t.id === target.testId);
    const { errors } = validateBenchmarkDraft(
      target,
      state.libraryBenchmarks,
      today,
      benchmarkId,
      targetTest
    );
    if (errors.length > 0) {
      return { ok: false, error: errors[0].message };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      libraryBenchmarks: s.libraryBenchmarks.map((b) => {
        if (b.id === benchmarkId) {
          return {
            ...b,
            state: 'Approved',
            isMain: makeMain,
            approvedById: state.activeUserId,
            approvedByName: actor?.name ?? 'Admin',
            approvedAt: state.demoClock,
            updatedAt: state.demoClock,
            audit: [
              ...b.audit,
              makeAudit(
                state,
                'Approval',
                b.state,
                makeMain ? 'Approved (Main)' : 'Approved (Reference)'
              ),
            ],
          };
        }
        if (
          makeMain &&
          b.testId === target.testId &&
          b.measureKey === target.measureKey &&
          (b.criterionId ?? '') === (target.criterionId ?? '') &&
          b.isMain &&
          benchmarksOverlapAthleteGroup(b, target)
        ) {
          return { ...b, isMain: false };
        }
        return b;
      }),
    }));
    return { ok: true };
  },

  rejectBenchmark: (benchmarkId, reason) => {
    const state = get();
    if (!canApproveBenchmarks(state.activeRole)) {
      return { ok: false, error: 'Only an Admin can reject benchmarks.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a reason of at least 5 characters.' };
    }
    set((s) => ({
      libraryBenchmarks: s.libraryBenchmarks.map((b) =>
        b.id === benchmarkId
          ? {
              ...b,
              state: 'Draft',
              isMain: false,
              draftStep: 3,
              updatedAt: state.demoClock,
              audit: [
                ...b.audit,
                makeAudit(state, 'Review', b.state, 'Returned to Draft', reason.trim()),
              ],
            }
          : b
      ),
    }));
    return { ok: true };
  },

  setBenchmarkMain: (benchmarkId) => {
    const state = get();
    if (!canApproveBenchmarks(state.activeRole)) {
      return { ok: false, error: 'Admin only.' };
    }
    const target = state.libraryBenchmarks.find((b) => b.id === benchmarkId);
    if (!target || target.state !== 'Approved') {
      return { ok: false, error: 'Only Approved benchmarks can be set as Main.' };
    }
    set((s) => ({
      libraryBenchmarks: s.libraryBenchmarks.map((b) => {
        if (b.id === benchmarkId) {
          return {
            ...b,
            isMain: true,
            updatedAt: state.demoClock,
            audit: [...b.audit, makeAudit(state, 'Main benchmark', 'Reference', 'Main')],
          };
        }
        if (
          b.testId === target.testId &&
          b.measureKey === target.measureKey &&
          (b.criterionId ?? '') === (target.criterionId ?? '') &&
          b.isMain &&
          benchmarksOverlapAthleteGroup(b, target)
        ) {
          return { ...b, isMain: false };
        }
        return b;
      }),
    }));
    return { ok: true };
  },

  toggleBenchmarkAthleteVisibility: (benchmarkId, hiddenFromAthletes) => {
    const state = get();
    if (!canApproveBenchmarks(state.activeRole)) {
      return { ok: false, error: 'Admin only.' };
    }
    set((s) => ({
      libraryBenchmarks: s.libraryBenchmarks.map((b) =>
        b.id === benchmarkId
          ? {
              ...b,
              hiddenFromAthletes,
              updatedAt: state.demoClock,
              audit: [
                ...b.audit,
                makeAudit(
                  state,
                  'Athlete visibility',
                  b.hiddenFromAthletes ? 'Hidden' : 'Visible',
                  hiddenFromAthletes ? 'Hidden' : 'Visible'
                ),
              ],
            }
          : b
      ),
    }));
    return { ok: true };
  },

  setTestUnusualLimit: (testId, minLimit, maxLimit, maxDelta) => {
    const state = get();
    if (!canManageLibrarySettings(state.activeRole)) {
      return { ok: false, error: 'Admin only.' };
    }
    if (
      minLimit !== undefined &&
      maxLimit !== undefined &&
      minLimit >= maxLimit
    ) {
      return { ok: false, error: 'Minimum limit must be less than maximum limit.' };
    }
    if (maxDelta !== undefined && (!Number.isFinite(maxDelta) || maxDelta <= 0)) {
      return { ok: false, error: 'Max change must be greater than 0.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => {
      const nextLimits = { ...s.librarySettings.unusualLimits };
      if (minLimit === undefined && maxLimit === undefined && maxDelta === undefined) {
        delete nextLimits[testId];
      } else {
        nextLimits[testId] = {
          testId,
          minLimit,
          maxLimit,
          maxDelta,
          updatedByName: actor?.name ?? 'Admin',
          updatedAt: state.demoClock,
        };
      }
      return {
        librarySettings: {
          ...s.librarySettings,
          unusualLimits: nextLimits,
        },
      };
    });
    return { ok: true };
  },

  setTestTypicalError: (testId, value, unit, source) => {
    const state = get();
    if (!canManageLibrarySettings(state.activeRole)) {
      return { ok: false, error: 'Admin only.' };
    }
    if (!Number.isFinite(value) || value < 0) {
      return { ok: false, error: 'Enter a valid non-negative typical error.' };
    }
    if (!source.trim()) {
      return { ok: false, error: 'Source is required for typical error.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      librarySettings: {
        ...s.librarySettings,
        typicalErrors: {
          ...s.librarySettings.typicalErrors,
          [testId]: {
            testId,
            value,
            unit: unit.trim(),
            source: source.trim(),
            updatedByName: actor?.name ?? 'Admin',
            updatedAt: state.demoClock,
          },
        },
      },
    }));
    return { ok: true };
  },

  saveLibraryAgeGroups: (groups) => {
    const state = get();
    if (!canManageLibrarySettings(state.activeRole)) {
      return { ok: false, error: 'Admin only.' };
    }
    const errs = validateAgeGroups(groups);
    if (errs.length > 0) {
      return { ok: false, error: errs[0].message };
    }
    set((s) => ({
      librarySettings: {
        ...s.librarySettings,
        ageGroups: [...groups].sort((a, b) => a.ageMin - b.ageMin),
      },
    }));
    return { ok: true };
  },

  toggleAdminChecklistItem: (itemId) =>
    set((s) => {
      const exists = s.librarySettings.checklistDoneIds.includes(itemId);
      return {
        librarySettings: {
          ...s.librarySettings,
          checklistDoneIds: exists
            ? s.librarySettings.checklistDoneIds.filter((id) => id !== itemId)
            : [...s.librarySettings.checklistDoneIds, itemId],
        },
      };
    }),

  // ==========================================
  // Stage 2: Testing Rounds, Session Tests, Results, Requests & Imports
  // ==========================================

  createTestingRound: (input) => {
    const state = get();
    if (!canManageRounds(state.activeRole)) {
      return { ok: false, error: 'You do not have permission to create testing rounds.' };
    }
    const name = input.name.trim();
    if (name.length < 3 || name.length > 100) {
      return { ok: false, error: 'Round name must be between 3 and 100 characters.' };
    }
    if (!input.startDate || !input.endDate || input.startDate > input.endDate) {
      return { ok: false, error: 'End date must be on or after start date.' };
    }
    if (input.athleteIds.length === 0) {
      return { ok: false, error: 'Select at least one athlete for the testing round.' };
    }
    const validTestIds = input.testIds.filter((tid) => {
      const t = state.libraryTests.find((x) => x.id === tid);
      return t ? isTestUsableInRoundOrBattery(t) : false;
    });
    if (validTestIds.length === 0) {
      return { ok: false, error: 'Select at least one Ready test.' };
    }

    const actor = state.users.find((u) => u.id === state.activeUserId);
    const lead = state.users.find((u) => u.id === input.leadId) ?? actor;
    const roundId = uid('round');
    const newRound: TestingRound = {
      id: roundId,
      name,
      purpose: input.purpose,
      isBaseline: input.isBaseline,
      state: input.openImmediately ? 'Open' : 'Draft',
      startDate: input.startDate,
      endDate: input.endDate,
      leadId: lead?.id ?? state.activeUserId,
      leadName: lead?.name ?? 'Staff',
      athleteIds: [...new Set(input.athleteIds)],
      testIds: [...new Set(validTestIds)],
      excused: {},
      createdById: state.activeUserId,
      createdByName: actor?.name ?? 'Staff',
      createdAt: state.demoClock,
      updatedAt: state.demoClock,
      audit: [makeAudit(state, 'Round Created', 'None', input.openImmediately ? 'Open' : 'Draft')],
    };

    const nextRounds = [newRound, ...state.testingRounds];
    // Re-evaluate auto round links on non-closed matching sessions without existing override/removal
    const nextSessions = state.sessions.map((sess) => {
      if (!sess.sessionTests || sess.sessionTests.length === 0) return sess;
      if (sess.date < newRound.startDate || sess.date > newRound.endDate) return sess;
      let changed = false;
      const updatedTests = sess.sessionTests.map((st) => {
        if (st.roundLink?.roundId || st.roundLink?.removed) return st;
        const t = state.libraryTests.find((x) => x.id === st.testId);
        if (!t) return st;
        const resolved = resolveAutoRoundLink(sess, t, nextRounds, st.roundLink);
        if (resolved?.roundId) {
          changed = true;
          return { ...st, roundLink: resolved };
        }
        return st;
      });
      return changed ? { ...sess, sessionTests: updatedTests } : sess;
    });

    set({
      lastUndo: captureSnapshot(state, `Create round ${name}`),
      testingRounds: nextRounds,
      sessions: nextSessions,
    });
    return { ok: true, roundId };
  },

  updateTestingRound: (roundId, partial, reason) => {
    const state = get();
    if (!canManageRounds(state.activeRole)) {
      return { ok: false, error: 'You do not have permission to edit testing rounds.' };
    }
    const existing = state.testingRounds.find((r) => r.id === roundId);
    if (!existing) return { ok: false, error: 'Testing round not found.' };
    if (existing.state === 'Closed') {
      return { ok: false, error: 'Closed testing rounds cannot be edited.' };
    }
    const structuralEdit =
      partial.name !== undefined ||
      partial.startDate !== undefined ||
      partial.endDate !== undefined ||
      partial.athleteIds !== undefined ||
      partial.testIds !== undefined ||
      partial.purpose !== undefined ||
      partial.isBaseline !== undefined;
    if (existing.state === 'Open' && structuralEdit && (!reason || reason.trim().length < 5)) {
      return { ok: false, error: 'Enter a reason (at least 5 characters) when editing an Open round.' };
    }
    const nextStart = partial.startDate ?? existing.startDate;
    const nextEnd = partial.endDate ?? existing.endDate;
    if (nextStart > nextEnd) {
      return { ok: false, error: 'End date must be on or after start date.' };
    }
    const leadUser = partial.leadId ? state.users.find((u) => u.id === partial.leadId) : undefined;
    const nextTests = partial.testIds
      ? partial.testIds.filter((tid) => {
          const t = state.libraryTests.find((x) => x.id === tid);
          return t ? isTestUsableInRoundOrBattery(t) : false;
        })
      : existing.testIds;
    if (nextTests.length === 0) {
      return { ok: false, error: 'Round must keep at least one Ready test.' };
    }

    const updatedRound: TestingRound = {
      ...existing,
      ...partial,
      testIds: nextTests,
      leadName: leadUser ? leadUser.name : existing.leadName,
      updatedAt: state.demoClock,
      audit: [
        ...existing.audit,
        makeAudit(
          state,
          partial.state && partial.state !== existing.state ? 'Round State' : 'Round Edited',
          existing.state,
          partial.state ?? 'Updated',
          reason?.trim()
        ),
      ],
    };

    const nextRounds = state.testingRounds.map((r) => (r.id === roundId ? updatedRound : r));
    const nextSessions =
      updatedRound.state === 'Open'
        ? state.sessions.map((sess) => {
            if (!sess.sessionTests || sess.sessionTests.length === 0) return sess;
            let changed = false;
            const stList = sess.sessionTests.map((st) => {
              if (st.roundLink?.roundId || st.roundLink?.removed) return st;
              const t = state.libraryTests.find((x) => x.id === st.testId);
              if (!t) return st;
              const resolved = resolveAutoRoundLink(sess, t, nextRounds, st.roundLink);
              if (resolved?.roundId) {
                changed = true;
                return { ...st, roundLink: resolved };
              }
              return st;
            });
            return changed ? { ...sess, sessionTests: stList } : sess;
          })
        : state.sessions;

    set({
      lastUndo: captureSnapshot(state, `Edit round ${existing.name}`),
      testingRounds: nextRounds,
      sessions: nextSessions,
    });
    return { ok: true };
  },

  closeTestingRound: (roundId, reason) => {
    const state = get();
    if (!canManageRounds(state.activeRole)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const existing = state.testingRounds.find((r) => r.id === roundId);
    if (!existing) return { ok: false, error: 'Testing round not found.' };
    if (existing.state === 'Closed') return { ok: false, error: 'Round is already closed.' };
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a closing reason of at least 5 characters.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      lastUndo: captureSnapshot(s, `Close round ${existing.name}`),
      testingRounds: s.testingRounds.map((r) =>
        r.id === roundId
          ? {
              ...r,
              state: 'Closed',
              closedAt: s.demoClock,
              closedById: s.activeUserId,
              closedByName: actor?.name ?? 'Staff',
              updatedAt: s.demoClock,
              audit: [
                ...r.audit,
                makeAudit(s, 'Round State', r.state, 'Closed', reason.trim()),
              ],
            }
          : r
      ),
    }));
    return { ok: true };
  },

  setRoundExcused: (roundId, athleteId, testId, excused, reason) => {
    const state = get();
    if (!canManageRounds(state.activeRole)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const round = state.testingRounds.find((r) => r.id === roundId);
    if (!round) return { ok: false, error: 'Testing round not found.' };
    if (round.state === 'Closed') {
      return { ok: false, error: 'Closed testing rounds cannot be changed.' };
    }
    if (excused && (!reason || reason.trim().length < 5)) {
      return { ok: false, error: 'Enter an excuse reason of at least 5 characters.' };
    }
    const key = `${athleteId}::${testId}`;
    set((s) => ({
      testingRounds: s.testingRounds.map((r) => {
        if (r.id !== roundId) return r;
        const nextExcused = { ...r.excused };
        if (excused) {
          nextExcused[key] = reason!.trim();
        } else {
          delete nextExcused[key];
        }
        return {
          ...r,
          excused: nextExcused,
          updatedAt: s.demoClock,
          audit: [
            ...r.audit,
            makeAudit(
              s,
              'Round Excused',
              excused ? 'Active' : 'Excused',
              excused ? 'Excused' : 'Active',
              reason?.trim()
            ),
          ],
        };
      }),
    }));
    return { ok: true };
  },

  updateSessionTests: (sessionId, sessionTests, reason) => {
    const state = get();
    if (state.activeRole === 'Athlete') {
      return { ok: false, error: 'Athletes cannot edit session tests.' };
    }
    const sess = state.sessions.find((x) => x.id === sessionId);
    if (!sess) return { ok: false, error: 'Session not found.' };
    if (isSessionPrivate(sess) || sess.type === 'Psychology' || isRehabSession(sess)) {
      return {
        ok: false,
        error: 'For performance assessment only, not rehab or return-to-play testing.',
      };
    }
    const normalized: SessionTestConfig[] = [];
    const seenTestIds = new Set<string>();
    sessionTests.forEach((st) => {
      if (seenTestIds.has(st.testId)) return;
      const t = state.libraryTests.find((x) => x.id === st.testId);
      if (!t || !isTestUsableInRoundOrBattery(t)) return;
      seenTestIds.add(st.testId);
      normalized.push({
        ...st,
        order: normalized.length,
        roundLink: resolveAutoRoundLink(sess, t, state.testingRounds, st.roundLink),
      });
    });

    set((s) => ({
      lastUndo: captureSnapshot(s, `Update tests for ${sess.title}`),
      sessions: s.sessions.map((x) =>
        x.id === sessionId
          ? {
              ...x,
              sessionTests: normalized,
              audit: [
                ...x.audit,
                makeAudit(
                  s,
                  'Session Tests',
                  `${x.sessionTests?.length ?? 0} test(s)`,
                  `${normalized.length} test(s)`,
                  reason
                ),
              ],
            }
          : x
      ),
    }));
    return { ok: true };
  },

  addSessionTest: (sessionId, testId) => {
    const state = get();
    const sess = state.sessions.find((x) => x.id === sessionId);
    if (!sess) return { ok: false, error: 'Session not found.' };
    const test = state.libraryTests.find((t) => t.id === testId);
    if (!test || !isTestUsableInRoundOrBattery(test)) {
      return { ok: false, error: 'Only Ready, enabled tests can be attached to a session.' };
    }
    const current = sess.sessionTests ?? [];
    if (current.some((st) => st.testId === testId)) {
      return { ok: false, error: `"${test.name}" is already attached to this session.` };
    }
    const next: SessionTestConfig[] = [
      ...current,
      {
        id: uid('st'),
        testId,
        order: current.length,
        roundLink: resolveAutoRoundLink(sess, test, state.testingRounds),
      },
    ];
    return get().updateSessionTests(sessionId, next, `Added ${test.name}`);
  },

  addSessionBattery: (sessionId, batteryId) => {
    const state = get();
    const sess = state.sessions.find((x) => x.id === sessionId);
    if (!sess) return { ok: false, error: 'Session not found.' };
    const bat = state.libraryBatteries.find((b) => b.id === batteryId && b.state === 'Ready');
    if (!bat) return { ok: false, error: 'Ready battery not found.' };
    const current = sess.sessionTests ?? [];
    const existingIds = new Set(current.map((c) => c.testId));
    const added: SessionTestConfig[] = [...current];
    for (const item of bat.tests) {
      if (existingIds.has(item.testId)) continue;
      const test = state.libraryTests.find((t) => t.id === item.testId);
      if (!test || !isTestUsableInRoundOrBattery(test)) continue;
      existingIds.add(item.testId);
      added.push({
        id: uid('st'),
        testId: item.testId,
        batteryId: bat.id,
        order: added.length,
        roundLink: resolveAutoRoundLink(sess, test, state.testingRounds),
      });
    }
    if (added.length === current.length) {
      return { ok: false, error: 'All Ready tests in this battery are already attached.' };
    }
    return get().updateSessionTests(sessionId, added, `Added battery ${bat.name}`);
  },

  fillSessionTestsFromRound: (sessionId, roundId) => {
    const state = get();
    const sess = state.sessions.find((x) => x.id === sessionId);
    if (!sess) return { ok: false, error: 'Session not found.' };
    const round = state.testingRounds.find((r) => r.id === roundId);
    if (!round) return { ok: false, error: 'Testing round not found.' };
    const current = sess.sessionTests ?? [];
    const mapByTest = new Map<string, SessionTestConfig>();
    current.forEach((st) => mapByTest.set(st.testId, st));
    let addedCount = 0;
    for (const tid of round.testIds) {
      const test = state.libraryTests.find((t) => t.id === tid);
      if (!test || !isTestUsableInRoundOrBattery(test)) continue;
      if (!mapByTest.has(tid)) {
        addedCount++;
        mapByTest.set(tid, {
          id: uid('st'),
          testId: tid,
          order: mapByTest.size,
          roundLink: { roundId },
        });
      }
    }
    const res = get().updateSessionTests(
      sessionId,
      Array.from(mapByTest.values()),
      `Fill from round: ${round.name}`
    );
    return res.ok ? { ok: true, addedCount } : res;
  },

  setSessionTestRoundLink: (sessionId, configId, roundId, reason) => {
    const state = get();
    const sess = state.sessions.find((x) => x.id === sessionId);
    if (!sess || !sess.sessionTests) return { ok: false, error: 'Session test not found.' };
    const targetCfg = sess.sessionTests.find((st) => st.id === configId);
    if (!targetCfg) return { ok: false, error: 'Session test not found.' };
    if (!roundId && (!reason || reason.trim().length < 5)) {
      return { ok: false, error: 'Enter a reason (at least 5 characters) to remove the round link.' };
    }
    const nextTests = sess.sessionTests.map((st) =>
      st.id === configId
        ? {
            ...st,
            roundLink: roundId
              ? { roundId }
              : { removed: true, removedReason: reason?.trim() },
          }
        : st
    );
    const nextResults = state.testResults.map((r) =>
      r.sessionId === sessionId &&
      r.testId === targetCfg.testId &&
      r.state !== 'Published' &&
      r.state !== 'Void' &&
      r.state !== 'Removed'
        ? { ...r, roundId }
        : r
    );
    set((s) => ({
      sessions: s.sessions.map((x) =>
        x.id === sessionId
          ? {
              ...x,
              sessionTests: nextTests,
              audit: [
                ...x.audit,
                makeAudit(
                  s,
                  'Round Link',
                  targetCfg.roundLink?.roundId ?? 'None',
                  roundId ?? 'Removed',
                  reason?.trim()
                ),
              ],
            }
          : x
      ),
      testResults: nextResults,
    }));
    return { ok: true };
  },

  saveTestResultDraft: (input) => {
    const state = get();
    if (state.simulatedFailNextResultSave) {
      set({
        simulatedFailNextResultSave: false,
        librarySaveStatus: { state: 'error' },
      });
      return {
        ok: false,
        error: 'Could not save result. Check your connection and retry.',
      };
    }

    if (!canRecordTestResult(state.activeRole)) {
      return { ok: false, error: 'Your active role cannot record test results.' };
    }
    const sess = state.sessions.find((x) => x.id === input.sessionId);
    if (!sess) return { ok: false, error: 'Session not found.' };
    if (!isWithinRecordingWindow(sess, state.demoClock, state.lateEntryRequests, input.testId)) {
      return {
        ok: false,
        error: 'The 7-day recording window has closed for this session. Request late entry.',
      };
    }
    const test = state.libraryTests.find((t) => t.id === input.testId);
    if (!test) return { ok: false, error: 'Test not found.' };
    if (input.performedTime && !isValidPerformedTimeInSession(input.performedTime, sess)) {
      return {
        ok: false,
        error: `Performed time must be within session hours (${sess.startTime}–${sess.endTime}).`,
      };
    }

    const existing = state.testResults.find(
      (r) =>
        r.sessionId === input.sessionId &&
        r.testId === input.testId &&
        r.athleteId === input.athleteId &&
        r.state !== 'Void' &&
        r.state !== 'Removed' &&
        !r.supersededById
    );
    if (existing && existing.state === 'Published') {
      return {
        ok: false,
        error: 'Published results cannot be overwritten directly. Use Correct or Void instead.',
      };
    }

    // Validate numeric trial bounds
    if (!input.notTestedReason) {
      for (const tr of input.trials) {
        if (test.sides === 'Left & Right') {
          const errL = validateValueAgainstTestBounds(tr.leftValue, test);
          if (errL) return { ok: false, error: errL };
          const errR = validateValueAgainstTestBounds(tr.rightValue, test);
          if (errR) return { ok: false, error: errR };
        } else {
          const err = validateValueAgainstTestBounds(tr.value, test);
          if (err) return { ok: false, error: err };
        }
      }
    }

    const computed = input.notTestedReason
      ? {}
      : computeFinalValuesFromResult(
          input.trials,
          test,
          input.ratingCriteriaValues,
          input.ratingLevel
        );

    const unusual =
      !input.notTestedReason &&
      (checkResultUnusual({
        value: computed.finalValue,
        athleteId: input.athleteId,
        testId: input.testId,
        settings: state.librarySettings,
        testResults: state.testResults,
        excludeResultId: existing?.id,
      }).isUnusual ||
        (computed.leftFinal !== undefined &&
          checkResultUnusual({
            value: computed.leftFinal,
            athleteId: input.athleteId,
            testId: input.testId,
            settings: state.librarySettings,
            testResults: state.testResults,
            excludeResultId: existing?.id,
          }).isUnusual) ||
        (computed.rightFinal !== undefined &&
          checkResultUnusual({
            value: computed.rightFinal,
            athleteId: input.athleteId,
            testId: input.testId,
            settings: state.librarySettings,
            testResults: state.testResults,
            excludeResultId: existing?.id,
          }).isUnusual));

    const actor = state.users.find((u) => u.id === state.activeUserId);
    const ath = state.athletes.find((a) => a.id === input.athleteId);
    const sessionTestCfg = sess.sessionTests?.find((st) => st.testId === input.testId);
    const resolvedRoundId = sessionTestCfg
      ? getEffectiveSessionTestRoundId(sessionTestCfg, sess, test, state.testingRounds)
      : undefined;

    const isHeld = Boolean(unusual && !input.unusualKeepConfirmed);
    const nextState: TestResult['state'] =
      input.submitImmediately && !isHeld ? 'Submitted' : existing?.state === 'Submitted' && !isHeld ? 'Submitted' : 'Draft';

    const record: TestResult = {
      id: existing?.id ?? uid('res'),
      origin: 'Session',
      sessionId: input.sessionId,
      roundId: resolvedRoundId ?? existing?.roundId,
      testId: input.testId,
      testVersion: existing?.testVersion ?? test.version,
      athleteId: input.athleteId,
      state: nextState,
      trials: input.notTestedReason ? [] : input.trials,
      ratingLevel: input.notTestedReason ? undefined : input.ratingLevel,
      ratingCriteriaValues: input.notTestedReason ? undefined : input.ratingCriteriaValues,
      extraMeasureValues: input.notTestedReason ? undefined : input.extraMeasureValues,
      finalValue: computed.finalValue,
      leftFinal: computed.leftFinal,
      rightFinal: computed.rightFinal,
      notTestedReason: input.notTestedReason,
      method: input.method,
      conditions: input.conditions,
      endedEarly: input.endedEarly,
      atMaximum: input.atMaximum,
      performedDate: sess.date,
      performedTime: input.performedTime ?? existing?.performedTime ?? sess.startTime,
      comment: input.comment,
      recordedById: state.activeUserId,
      recordedByName: actor?.name ?? 'Staff',
      recordedAt: state.demoClock,
      unusualFlagged: unusual,
      unusualDecision: unusual && input.unusualKeepConfirmed ? 'Keep value' : undefined,
      isHeld,
      sportUsed:
        existing?.sportUsed ??
        (ath ? resolveAthleteSportForResult(ath, sess, state.rosters) : undefined),
      audit: [
        ...(existing?.audit ?? []),
        makeAudit(
          state,
          existing ? 'Result Updated' : 'Result Recorded',
          existing?.finalValue !== undefined ? String(existing.finalValue) : 'Empty',
          input.notTestedReason ?? (computed.finalValue !== undefined ? String(computed.finalValue) : 'Draft')
        ),
      ],
    };

    const { time } = parseClock(state.demoClock);
    set((s) => ({
      testResults: existing
        ? s.testResults.map((r) => (r.id === existing.id ? record : r))
        : [...s.testResults, record],
      libraryTests: s.libraryTests.map((t) =>
        t.id === test.id && !t.hasResults ? { ...t, hasResults: true } : t
      ),
      librarySaveStatus: { state: 'saved', timeLabel: time },
    }));

    return { ok: true, result: record, isUnusual: unusual };
  },

  markAbsentAthletesNotTested: (sessionId, testId) => {
    const state = get();
    if (!canRecordTestResult(state.activeRole)) {
      return { ok: false, error: 'Your role cannot record test results.' };
    }
    const sess = state.sessions.find((x) => x.id === sessionId);
    if (!sess) return { ok: false, error: 'Session not found.' };
    if (!isWithinRecordingWindow(sess, state.demoClock, state.lateEntryRequests, testId)) {
      return { ok: false, error: 'Recording window has closed for this session.' };
    }
    let count = 0;
    for (const aid of sess.athleteIds) {
      const att = sess.attendance[aid]?.status;
      let reason: NotTestedReason | undefined;
      if (att === 'Absent') reason = 'Absent';
      else if (att === 'Leave' || att === 'Approved Leave' || att === 'Unfit') {
        reason = 'Not available to test';
      }
      if (!reason) continue;

      const existing = state.testResults.find(
        (r) =>
          r.sessionId === sessionId &&
          r.testId === testId &&
          r.athleteId === aid &&
          r.state !== 'Void' &&
          r.state !== 'Removed' &&
          !r.supersededById
      );
      if (existing) continue;
      const res = get().saveTestResultDraft({
        sessionId,
        testId,
        athleteId: aid,
        trials: [],
        notTestedReason: reason,
      });
      if (res.ok) count++;
    }
    return { ok: true, count };
  },

  saveSessionUploadDrafts: (sessionId, rows) => {
    const state = get();
    if (!canRecordTestResult(state.activeRole)) {
      return { ok: false, error: 'Your role cannot record test results.' };
    }
    const sess = state.sessions.find((x) => x.id === sessionId);
    if (!sess) return { ok: false, error: 'Session not found.' };
    const validRows = rows.filter((r) => r.status !== 'Error');
    if (validRows.length === 0) {
      return { ok: false, error: 'No valid rows selected to save.' };
    }

    const actor = state.users.find((u) => u.id === state.activeUserId);
    let nextResults = [...state.testResults];
    const touchedTestIds = new Set<string>();
    let savedCount = 0;

    for (const row of validRows) {
      if (!isWithinRecordingWindow(sess, state.demoClock, state.lateEntryRequests, row.testId)) {
        continue;
      }
      const test = state.libraryTests.find((t) => t.id === row.testId);
      if (!test) continue;
      const existing = nextResults.find(
        (r) =>
          r.sessionId === sessionId &&
          r.testId === row.testId &&
          r.athleteId === row.athleteId &&
          r.state !== 'Void' &&
          r.state !== 'Removed' &&
          !r.supersededById
      );
      // Upload NEVER overwrites a Published result
      if (existing && existing.state === 'Published') continue;

      const ath = state.athletes.find((a) => a.id === row.athleteId);
      const stCfg = sess.sessionTests?.find((st) => st.testId === row.testId);
      const roundId = stCfg
        ? getEffectiveSessionTestRoundId(stCfg, sess, test, state.testingRounds)
        : undefined;

      const draftRecord: TestResult = {
        id: existing?.id ?? uid('res'),
        origin: 'Session',
        sessionId,
        roundId,
        testId: row.testId,
        testVersion: test.version,
        athleteId: row.athleteId,
        state: 'Draft', // Upload ALWAYS saves Drafts only
        trials: row.notTestedReason ? [] : row.trials,
        finalValue: row.finalValue,
        leftFinal: row.leftFinal,
        rightFinal: row.rightFinal,
        notTestedReason: row.notTestedReason,
        method: row.method,
        conditions: row.conditions,
        endedEarly: row.endedEarly,
        atMaximum: row.atMaximum,
        performedDate: sess.date,
        performedTime: row.performedTime ?? sess.startTime,
        comment: row.comment,
        recordedById: state.activeUserId,
        recordedByName: actor?.name ?? 'Staff',
        recordedAt: state.demoClock,
        unusualFlagged: Boolean(row.unusualFlagged),
        isHeld: Boolean(row.unusualFlagged),
        sportUsed: ath ? resolveAthleteSportForResult(ath, sess, state.rosters) : undefined,
        audit: [
          ...(existing?.audit ?? []),
          makeAudit(
            state,
            'Session Upload Draft',
            existing?.finalValue !== undefined ? String(existing.finalValue) : 'Empty',
            row.notTestedReason ?? String(row.finalValue ?? 'Draft')
          ),
        ],
      };

      if (existing) {
        nextResults = nextResults.map((r) => (r.id === existing.id ? draftRecord : r));
      } else {
        nextResults.push(draftRecord);
      }
      touchedTestIds.add(test.id);
      savedCount++;
    }

    const { time } = parseClock(state.demoClock);
    set((s) => ({
      lastUndo: captureSnapshot(s, `Save ${savedCount} uploaded draft(s)`),
      testResults: nextResults,
      libraryTests: s.libraryTests.map((t) =>
        touchedTestIds.has(t.id) ? { ...t, hasResults: true } : t
      ),
      librarySaveStatus: { state: 'saved', timeLabel: time },
    }));
    return { ok: true, savedCount };
  },

  submitSessionResults: (sessionId, testId) => {
    const state = get();
    if (!canRecordTestResult(state.activeRole)) {
      return { ok: false, error: 'Permission denied.' };
    }
    let submittedCount = 0;
    let heldCount = 0;
    const nextResults = state.testResults.map((r) => {
      if (r.sessionId !== sessionId) return r;
      if (testId && r.testId !== testId) return r;
      if (r.state !== 'Draft') return r;
      if (r.isHeld) {
        heldCount++;
        return {
          ...r,
          state: 'Submitted' as const,
          audit: [...r.audit, makeAudit(state, 'State', 'Draft', 'Submitted (Held for check)')],
        };
      }
      submittedCount++;
      return {
        ...r,
        state: 'Submitted' as const,
        audit: [...r.audit, makeAudit(state, 'State', 'Draft', 'Submitted')],
      };
    });
    set({
      lastUndo: captureSnapshot(state, 'Submit session results'),
      testResults: nextResults,
    });
    return { ok: true, submittedCount, heldCount };
  },

  resolveUnusualResult: (
    resultId,
    decision,
    updatedTrials,
    updatedRatingLevel,
    updatedRatingCriteriaValues
  ) => {
    const state = get();
    if (!canRecordTestResult(state.activeRole) && !canPublishRound(state.activeRole)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const target = state.testResults.find((r) => r.id === resultId);
    if (!target) return { ok: false, error: 'Result not found.' };
    if (target.state === 'Published') {
      return { ok: false, error: 'Published results must be corrected via Correct.' };
    }
    const test = state.libraryTests.find((t) => t.id === target.testId);
    if (!test) return { ok: false, error: 'Test not found.' };

    if (decision === 'Keep value') {
      set((s) => ({
        testResults: s.testResults.map((r) =>
          r.id === resultId
            ? {
                ...r,
                isHeld: false,
                unusualDecision: 'Keep value',
                audit: [
                  ...r.audit,
                  makeAudit(s, 'Unusual check', 'Held', 'Keep value confirmed'),
                ],
              }
            : r
        ),
      }));
      return { ok: true };
    }

    const trials = updatedTrials ?? target.trials;
    for (const tr of trials) {
      if (test.sides === 'Left & Right') {
        const eL = validateValueAgainstTestBounds(tr.leftValue, test);
        if (eL) return { ok: false, error: eL };
        const eR = validateValueAgainstTestBounds(tr.rightValue, test);
        if (eR) return { ok: false, error: eR };
      } else {
        const e = validateValueAgainstTestBounds(tr.value, test);
        if (e) return { ok: false, error: e };
      }
    }
    const computed = computeFinalValuesFromResult(
      trials,
      test,
      updatedRatingCriteriaValues ?? target.ratingCriteriaValues,
      updatedRatingLevel ?? target.ratingLevel
    );
    const stillUnusual = checkResultUnusual({
      value: computed.finalValue,
      athleteId: target.athleteId,
      testId: target.testId,
      settings: state.librarySettings,
      testResults: state.testResults,
      excludeResultId: resultId,
    }).isUnusual;

    set((s) => ({
      testResults: s.testResults.map((r) =>
        r.id === resultId
          ? {
              ...r,
              trials,
              ratingLevel: updatedRatingLevel ?? r.ratingLevel,
              ratingCriteriaValues: updatedRatingCriteriaValues ?? r.ratingCriteriaValues,
              finalValue: computed.finalValue,
              leftFinal: computed.leftFinal,
              rightFinal: computed.rightFinal,
              unusualFlagged: stillUnusual,
              unusualDecision: stillUnusual ? undefined : 'Corrected',
              isHeld: stillUnusual,
              audit: [
                ...r.audit,
                makeAudit(
                  s,
                  'Unusual value corrected',
                  String(r.finalValue ?? ''),
                  String(computed.finalValue ?? '')
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true };
  },

  publishResults: ({ resultIds, benchmarkOverrides = {}, sportOverrides = {} }) => {
    const state = get();
    if (!canPublishRound(state.activeRole)) {
      return { ok: false, error: 'Your active role cannot publish test results.' };
    }
    const idSet = new Set(resultIds);
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const { date: today } = parseClock(state.demoClock);
    const notifiedAthleteIds = new Set<string>();
    let publishedCount = 0;

    const nextResults = state.testResults.map((r) => {
      if (!idSet.has(r.id)) return r;
      const test = state.libraryTests.find((t) => t.id === r.testId);
      if (!test || !isResultReadyToPublish(r, test)) return r;
      const ath = state.athletes.find((a) => a.id === r.athleteId);
      if (!ath) return r;
      const sess = r.sessionId ? state.sessions.find((s) => s.id === r.sessionId) : undefined;
      const sportUsed =
        sportOverrides[r.id] ?? r.sportUsed ?? resolveAthleteSportForResult(ath, sess, state.rosters);

      const bmId = benchmarkOverrides[r.id];
      const benchmark = bmId
        ? state.libraryBenchmarks.find((b) => b.id === bmId && b.state === 'Approved')
        : getDefaultBenchmarkForTest(test.id, state.libraryBenchmarks);

      const evalRes = r.notTestedReason
        ? { level: 'Not tested', benchmarkIdUsed: undefined }
        : evaluateResultAgainstBenchmark({
            finalValue: r.finalValue,
            athlete: ath,
            sport: sportUsed,
            benchmark,
            test,
          });

      const refDate = r.performedDate ?? today;
      const bmSnap = computeBodyMassSnapshot({
        athleteId: ath.id,
        referenceDate: refDate,
        testResults: state.testResults,
        libraryTests: state.libraryTests,
      });

      notifiedAthleteIds.add(ath.id);
      publishedCount++;

      return {
        ...r,
        state: 'Published' as const,
        publishedById: state.activeUserId,
        publishedByName: actor?.name ?? 'Staff',
        publishedAt: state.demoClock,
        sportUsed,
        benchmarkIdUsed: evalRes.benchmarkIdUsed,
        benchmarkLevel: evalRes.level,
        bodyMassSnapshotKg: bmSnap.kg ?? undefined,
        bodyMassSnapshotNote: bmSnap.note,
        audit: [
          ...r.audit,
          makeAudit(state, 'Result Published', r.state, 'Published'),
        ],
      };
    });

    if (publishedCount === 0) {
      return {
        ok: false,
        error: 'No ready, unheld Submitted results were selected to publish.',
      };
    }

    // One neutral notification per affected athlete (no numbers, no reasons)
    const newNotifs: AppNotification[] = [];
    for (const athId of notifiedAthleteIds) {
      const athUser = state.users.find((u) => u.athleteId === athId);
      if (athUser) {
        newNotifs.push({
          id: uid('notif'),
          targetUserId: athUser.id,
          targetRole: 'Athlete',
          message: 'New test result published in Sports Science Library.',
          createdAt: state.demoClock,
          read: false,
        });
      }
    }

    set((s) => ({
      lastUndo: captureSnapshot(s, `Publish ${publishedCount} result(s)`),
      testResults: nextResults,
      notifications: newNotifs.length > 0 ? [...newNotifs, ...s.notifications] : s.notifications,
    }));

    return { ok: true, publishedCount };
  },

  correctPublishedResult: (resultId, input, reason) => {
    const state = get();
    if (!canPublishRound(state.activeRole)) {
      return { ok: false, error: 'Your role cannot correct published results.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a correction reason of at least 5 characters.' };
    }
    const orig = state.testResults.find((r) => r.id === resultId);
    if (!orig || orig.state !== 'Published' || orig.supersededById) {
      return { ok: false, error: 'Only an active Published result can be corrected.' };
    }
    if (
      !isResultWithinEditWindow(orig, state.sessions, state.demoClock, state.lateEntryRequests)
    ) {
      return {
        ok: false,
        error: 'The 7-day window has closed. Request a post-window correction from Admin.',
      };
    }
    const test = state.libraryTests.find((t) => t.id === orig.testId);
    const ath = state.athletes.find((a) => a.id === orig.athleteId);
    if (!test || !ath) return { ok: false, error: 'Test or athlete not found.' };

    for (const tr of input.trials) {
      if (test.sides === 'Left & Right') {
        const eL = validateValueAgainstTestBounds(tr.leftValue, test);
        if (eL) return { ok: false, error: eL };
        const eR = validateValueAgainstTestBounds(tr.rightValue, test);
        if (eR) return { ok: false, error: eR };
      } else {
        const e = validateValueAgainstTestBounds(tr.value, test);
        if (e) return { ok: false, error: e };
      }
    }

    const computed = computeFinalValuesFromResult(
      input.trials,
      test,
      input.ratingCriteriaValues,
      input.ratingLevel
    );
    const bm = orig.benchmarkIdUsed
      ? state.libraryBenchmarks.find((b) => b.id === orig.benchmarkIdUsed)
      : getDefaultBenchmarkForTest(test.id, state.libraryBenchmarks);
    const sport = orig.sportUsed ?? ath.mainSport;
    const evalRes = evaluateResultAgainstBenchmark({
      finalValue: computed.finalValue,
      athlete: ath,
      sport,
      benchmark: bm,
      test,
    });
    const bmSnap = computeBodyMassSnapshot({
      athleteId: ath.id,
      referenceDate: orig.performedDate ?? parseClock(state.demoClock).date,
      testResults: state.testResults,
      libraryTests: state.libraryTests,
    });

    const actor = state.users.find((u) => u.id === state.activeUserId);
    const newId = uid('res');
    const newVersion: TestResult = {
      ...orig,
      id: newId,
      trials: input.trials,
      ratingLevel: input.ratingLevel,
      ratingCriteriaValues: input.ratingCriteriaValues,
      finalValue: computed.finalValue,
      leftFinal: computed.leftFinal,
      rightFinal: computed.rightFinal,
      comment: input.comment ?? orig.comment,
      correctedFromId: orig.id,
      supersededById: undefined,
      correctionReason: reason.trim(),
      publishedById: state.activeUserId,
      publishedByName: actor?.name ?? 'Staff',
      publishedAt: state.demoClock,
      benchmarkIdUsed: evalRes.benchmarkIdUsed,
      benchmarkLevel: evalRes.level,
      bodyMassSnapshotKg: bmSnap.kg ?? undefined,
      bodyMassSnapshotNote: bmSnap.note,
      audit: [
        makeAudit(
          state,
          'Published Correction',
          String(orig.finalValue ?? ''),
          String(computed.finalValue ?? ''),
          reason.trim()
        ),
      ],
    };

    // Original stays immutable with supersededById pointing to newVersion
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Correct published result'),
      testResults: [
        ...s.testResults.map((r) =>
          r.id === orig.id ? { ...r, supersededById: newId } : r
        ),
        newVersion,
      ],
    }));
    return { ok: true, newResultId: newId };
  },

  voidPublishedResult: (resultId, reason) => {
    const state = get();
    if (!canPublishRound(state.activeRole)) {
      return { ok: false, error: 'Permission denied.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a void reason of at least 5 characters.' };
    }
    const orig = state.testResults.find((r) => r.id === resultId);
    if (!orig || orig.state !== 'Published' || orig.supersededById) {
      return { ok: false, error: 'Only an active Published result can be voided.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Void published result'),
      testResults: s.testResults.map((r) =>
        r.id === resultId
          ? {
              ...r,
              state: 'Void',
              voidReason: reason.trim(),
              voidedById: s.activeUserId,
              voidedByName: actor?.name ?? 'Staff',
              voidedAt: s.demoClock,
              audit: [
                ...r.audit,
                makeAudit(s, 'Result State', 'Published', 'Void', reason.trim()),
              ],
            }
          : r
      ),
    }));
    return { ok: true };
  },

  removeAndRestrictResult: (resultId, reason) => {
    const state = get();
    if (!canManageLibrarySettings(state.activeRole)) {
      return { ok: false, error: 'Only an Admin can remove and restrict a result.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a restriction reason of at least 5 characters.' };
    }
    const orig = state.testResults.find((r) => r.id === resultId);
    if (!orig || orig.state === 'Removed') {
      return { ok: false, error: 'Result not found or already restricted.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Remove and restrict result'),
      testResults: s.testResults.map((r) =>
        r.id === resultId
          ? {
              ...r,
              state: 'Removed',
              restrictedReason: reason.trim(),
              restrictedById: s.activeUserId,
              restrictedByName: actor?.name ?? 'Admin',
              restrictedAt: s.demoClock,
              audit: [
                ...r.audit,
                makeAudit(s, 'Restricted', orig.state, 'Removed', reason.trim()),
              ],
            }
          : r
      ),
    }));
    return { ok: true };
  },

  restoreRestrictedResult: (resultId, reason) => {
    const state = get();
    if (!canManageLibrarySettings(state.activeRole)) {
      return { ok: false, error: 'Only an Admin can restore restricted records.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a restoration reason of at least 5 characters.' };
    }
    const target = state.testResults.find((r) => r.id === resultId && r.state === 'Removed');
    if (!target) return { ok: false, error: 'Restricted record not found.' };
    set((s) => ({
      lastUndo: captureSnapshot(s, 'Restore restricted record'),
      testResults: s.testResults.map((r) =>
        r.id === resultId
          ? {
              ...r,
              state: 'Published',
              audit: [
                ...r.audit,
                makeAudit(s, 'Restored', 'Removed', 'Published', reason.trim()),
              ],
            }
          : r
      ),
    }));
    return { ok: true };
  },

  requestLateEntry: (sessionId, testId, reason) => {
    const state = get();
    if (!canRecordTestResult(state.activeRole)) {
      return { ok: false, error: 'Your role cannot request late entry.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a reason of at least 5 characters.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const requestId = uid('late-req');
    const req: LateEntryRequest = {
      id: requestId,
      sessionId,
      testId,
      requestedById: state.activeUserId,
      requestedByName: actor?.name ?? 'Staff',
      requestedAt: state.demoClock,
      reason: reason.trim(),
      status: 'Pending',
    };
    const notif: AppNotification = {
      id: uid('notif'),
      targetRole: 'Admin',
      sessionId,
      message: `Late entry request submitted for testing session.`,
      createdAt: state.demoClock,
      read: false,
    };
    set((s) => ({
      lateEntryRequests: [req, ...s.lateEntryRequests],
      notifications: [notif, ...s.notifications],
    }));
    return { ok: true, requestId };
  },

  decideLateEntryRequest: (requestId, approve, reason) => {
    const state = get();
    if (!canManageLibrarySettings(state.activeRole)) {
      return { ok: false, error: 'Only an Admin can decide late entry requests.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a decision reason of at least 5 characters.' };
    }
    const req = state.lateEntryRequests.find((r) => r.id === requestId);
    if (!req || req.status !== 'Pending') {
      return { ok: false, error: 'Pending late entry request not found.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      lateEntryRequests: s.lateEntryRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: approve ? 'Approved' : 'Rejected',
              decidedById: s.activeUserId,
              decidedByName: actor?.name ?? 'Admin',
              decidedAt: s.demoClock,
              decisionReason: reason.trim(),
            }
          : r
      ),
      notifications: [
        {
          id: uid('notif'),
          targetUserId: req.requestedById,
          sessionId: req.sessionId,
          message: approve
            ? 'Your late entry request was approved.'
            : 'Your late entry request was rejected.',
          createdAt: s.demoClock,
          read: false,
        },
        ...s.notifications,
      ],
    }));
    return { ok: true };
  },

  requestPostWindowCorrection: (resultId, proposedTrials, proposedFinalValue, reason) => {
    const state = get();
    if (!canRecordTestResult(state.activeRole) && !canPublishRound(state.activeRole)) {
      return { ok: false, error: 'Your role cannot request a correction.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a correction reason of at least 5 characters.' };
    }
    const res = state.testResults.find((r) => r.id === resultId);
    if (!res || res.state !== 'Published') {
      return { ok: false, error: 'Only Published results can be corrected.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const requestId = uid('corr-req');
    const req: PostWindowCorrectionRequest = {
      id: requestId,
      resultId,
      requestedById: state.activeUserId,
      requestedByName: actor?.name ?? 'Staff',
      requestedAt: state.demoClock,
      reason: reason.trim(),
      proposedTrials,
      proposedFinalValue,
      status: 'Pending',
    };
    set((s) => ({
      correctionRequests: [req, ...s.correctionRequests],
      notifications: [
        {
          id: uid('notif'),
          targetRole: 'Admin',
          message: 'Post-window result correction request awaiting Admin review.',
          createdAt: s.demoClock,
          read: false,
        },
        ...s.notifications,
      ],
    }));
    return { ok: true, requestId };
  },

  decidePostWindowCorrection: (requestId, approve, reason) => {
    const state = get();
    if (!canManageLibrarySettings(state.activeRole)) {
      return { ok: false, error: 'Only an Admin can approve post-window corrections.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a decision reason of at least 5 characters.' };
    }
    const req = state.correctionRequests.find((r) => r.id === requestId);
    if (!req || req.status !== 'Pending') {
      return { ok: false, error: 'Pending correction request not found.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    let nextResults = state.testResults;

    if (approve) {
      const orig = state.testResults.find((r) => r.id === req.resultId);
      if (orig && orig.state === 'Published' && !orig.supersededById) {
        const test = state.libraryTests.find((t) => t.id === orig.testId);
        const ath = state.athletes.find((a) => a.id === orig.athleteId);
        const propTrials = req.proposedTrials ?? orig.trials;
        const computed = test
          ? computeFinalValuesFromResult(propTrials, test)
          : { finalValue: req.proposedFinalValue };
        const finalVal = req.proposedFinalValue ?? computed.finalValue;
        const bm = orig.benchmarkIdUsed
          ? state.libraryBenchmarks.find((b) => b.id === orig.benchmarkIdUsed)
          : test
          ? getDefaultBenchmarkForTest(test.id, state.libraryBenchmarks)
          : undefined;
        const evalRes =
          ath && test
            ? evaluateResultAgainstBenchmark({
                finalValue: finalVal,
                athlete: ath,
                sport: orig.sportUsed ?? ath.mainSport,
                benchmark: bm,
                test,
              })
            : { level: orig.benchmarkLevel, benchmarkIdUsed: orig.benchmarkIdUsed };

        const newId = uid('res');
        const newVersion: TestResult = {
          ...orig,
          id: newId,
          trials: propTrials,
          finalValue: finalVal,
          leftFinal: computed.leftFinal,
          rightFinal: computed.rightFinal,
          correctedFromId: orig.id,
          supersededById: undefined,
          correctionReason: `${req.reason} (Admin approved: ${reason.trim()})`,
          publishedById: state.activeUserId,
          publishedByName: actor?.name ?? 'Admin',
          publishedAt: state.demoClock,
          benchmarkIdUsed: evalRes.benchmarkIdUsed,
          benchmarkLevel: evalRes.level,
          audit: [
            makeAudit(
              state,
              'Post-Window Correction Approved',
              String(orig.finalValue ?? ''),
              String(finalVal ?? ''),
              reason.trim()
            ),
          ],
        };
        nextResults = [
          ...state.testResults.map((r) =>
            r.id === orig.id ? { ...r, supersededById: newId } : r
          ),
          newVersion,
        ];
      }
    }

    set((s) => ({
      lastUndo: captureSnapshot(s, 'Decide post-window correction'),
      testResults: nextResults,
      correctionRequests: s.correctionRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: approve ? 'Approved' : 'Rejected',
              decidedById: s.activeUserId,
              decidedByName: actor?.name ?? 'Admin',
              decidedAt: s.demoClock,
              decisionReason: reason.trim(),
            }
          : r
      ),
      notifications: [
        {
          id: uid('notif'),
          targetUserId: req.requestedById,
          message: approve
            ? 'Your post-window correction request was approved.'
            : 'Your post-window correction request was rejected.',
          createdAt: s.demoClock,
          read: false,
        },
        ...s.notifications,
      ],
    }));
    return { ok: true };
  },

  publishImportedResultsBatch: (fileName, rows) => {
    const state = get();
    if (!canImportLibrary(state.activeRole)) {
      return { ok: false, error: 'Only an Admin can import past results.' };
    }
    const eligible = rows.filter(
      (r) =>
        r.status !== 'Skipped' &&
        r.mappedTestId &&
        r.value !== undefined &&
        Number.isFinite(r.value)
    );
    if (eligible.length === 0) {
      return { ok: false, error: 'No eligible rows to import.' };
    }

    const actor = state.users.find((u) => u.id === state.activeUserId);
    const batchId = uid('batch');
    const createdResults: TestResult[] = [];
    const touchedTestIds = new Set<string>();

    for (const row of eligible) {
      const test = state.libraryTests.find((t) => t.id === row.mappedTestId);
      const ath = state.athletes.find((a) => a.id === row.athleteId);
      if (!test || !ath) continue;

      const bm = getDefaultBenchmarkForTest(test.id, state.libraryBenchmarks);
      const sportUsed = row.sport ?? ath.mainSport;
      const evalRes = evaluateResultAgainstBenchmark({
        finalValue: row.value,
        athlete: ath,
        sport: sportUsed,
        benchmark: bm,
        test,
      });

      const resId = uid('res-imp');
      touchedTestIds.add(test.id);
      createdResults.push({
        id: resId,
        origin: 'Imported',
        importBatchId: batchId,
        testId: test.id,
        testVersion: test.version,
        athleteId: ath.id,
        state: 'Published',
        trials: [{ trialIndex: 1, value: row.value }],
        finalValue: row.value,
        performedDate: row.performedDate,
        comment: row.comment,
        recordedById: state.activeUserId,
        recordedByName: actor?.name ?? 'Admin',
        recordedAt: state.demoClock,
        publishedById: state.activeUserId,
        publishedByName: actor?.name ?? 'Admin',
        publishedAt: state.demoClock,
        sportUsed,
        benchmarkIdUsed: evalRes.benchmarkIdUsed,
        benchmarkLevel: evalRes.level,
        audit: [
          makeAudit(
            state,
            'Past Result Imported',
            'None',
            `${row.value} ${test.unit}`,
            `Imported from ${fileName}`
          ),
        ],
      });
    }

    const batch: ImportBatch = {
      id: batchId,
      fileName,
      importedById: state.activeUserId,
      importedByName: actor?.name ?? 'Admin',
      importedAt: state.demoClock,
      resultIds: createdResults.map((r) => r.id),
      rowCount: createdResults.length,
      undone: false,
    };

    set((s) => ({
      lastUndo: captureSnapshot(s, `Import ${createdResults.length} past result(s)`),
      testResults: [...s.testResults, ...createdResults],
      importBatches: [batch, ...s.importBatches],
      libraryTests: s.libraryTests.map((t) =>
        touchedTestIds.has(t.id) ? { ...t, hasResults: true } : t
      ),
    }));
    return { ok: true, batchId, count: createdResults.length };
  },

  undoImportBatch: (batchId, reason) => {
    const state = get();
    if (!canImportLibrary(state.activeRole)) {
      return { ok: false, error: 'Only an Admin can undo an import batch.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'Enter a reason of at least 5 characters.' };
    }
    const batch = state.importBatches.find((b) => b.id === batchId);
    if (!batch || batch.undone) {
      return { ok: false, error: 'Import batch not found or already undone.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const idSet = new Set(batch.resultIds);
    set((s) => ({
      lastUndo: captureSnapshot(s, `Undo import ${batch.fileName}`),
      importBatches: s.importBatches.map((b) =>
        b.id === batchId
          ? {
              ...b,
              undone: true,
              undoneAt: s.demoClock,
              undoneByName: actor?.name ?? 'Admin',
              undoReason: reason.trim(),
            }
          : b
      ),
      testResults: s.testResults.map((r) =>
        idSet.has(r.id)
          ? {
              ...r,
              state: 'Void',
              voidReason: `Import batch undone: ${reason.trim()}`,
              voidedById: s.activeUserId,
              voidedByName: actor?.name ?? 'Admin',
              voidedAt: s.demoClock,
              audit: [
                ...r.audit,
                makeAudit(s, 'Import Undone', 'Published', 'Void', reason.trim()),
              ],
            }
          : r
      ),
    }));
    return { ok: true };
  },

  applyBenchmarkRecheck: (testId, benchmarkId, resultIds) => {
    const state = get();
    if (!canManageLibrarySettings(state.activeRole)) {
      return { ok: false, error: 'Only an Admin can re-check past results.' };
    }
    const test = state.libraryTests.find((t) => t.id === testId);
    const benchmark = state.libraryBenchmarks.find(
      (b) => b.id === benchmarkId && b.testId === testId && b.state === 'Approved'
    );
    if (!test || !benchmark) {
      return { ok: false, error: 'Select an Approved benchmark for this test.' };
    }
    const idSet = new Set(resultIds);
    let updatedCount = 0;

    const nextResults = state.testResults.map((r) => {
      if (!idSet.has(r.id)) return r;
      if (r.state !== 'Published' || r.supersededById || r.notTestedReason) return r;
      const ath = state.athletes.find((a) => a.id === r.athleteId);
      if (!ath) return r;
      const evalRes = evaluateResultAgainstBenchmark({
        finalValue: r.finalValue,
        athlete: ath,
        sport: r.sportUsed ?? ath.mainSport,
        benchmark,
        test,
      });
      updatedCount++;
      return {
        ...r,
        benchmarkIdUsed: evalRes.benchmarkIdUsed,
        benchmarkLevel: evalRes.level,
        audit: [
          ...r.audit,
          makeAudit(
            state,
            'Re-check Past Results',
            r.benchmarkLevel ?? 'None',
            `${evalRes.level} (${benchmark.name})`
          ),
        ],
      };
    });

    set({
      lastUndo: captureSnapshot(state, `Re-check ${updatedCount} past results`),
      testResults: nextResults,
    });
    return { ok: true, updatedCount };
  },

  // ============================================================================
  // NUTRITION STAGE 1 ACTIONS
  // ============================================================================

  recordNutritionAccess: (action, athleteId) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist' && state.activeRole !== 'Coach') return;
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const entry: NutritionAccessLogEntry = {
      id: uid('nutri-log'),
      actorId: state.activeUserId,
      actorName: actor?.name ?? state.activeRole,
      actorRole: state.activeRole,
      athleteId,
      action,
      timestamp: state.demoClock,
    };
    set((s) => ({
      nutritionAccessLog: [entry, ...s.nutritionAccessLog].slice(0, 200),
    }));
  },

  assignNutritionist: (input) => {
    const state = get();
    if (state.activeRole !== 'Admin') {
      return { ok: false, error: 'Only an Admin can assign a Nutritionist.' };
    }
    if (!input.endDate) {
      return { ok: false, error: 'End date is required.' };
    }
    const { date: today } = parseClock(state.demoClock);
    if (input.endDate < today) {
      return { ok: false, error: 'End date must be today or in the future.' };
    }
    const nutritionist = state.users.find(
      (u) => u.id === input.nutritionistId && u.roles.includes('Nutritionist')
    );
    if (!nutritionist) {
      return { ok: false, error: 'Select a valid Nutritionist.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    let coveredAthleteIds: string[] = [];
    if (input.targetType === 'Athlete') {
      if (!input.athleteId) return { ok: false, error: 'Select an athlete.' };
      coveredAthleteIds = [input.athleteId];
    } else {
      const roster = state.rosters.find((r) => r.id === input.rosterId);
      if (!roster) return { ok: false, error: 'Select a roster.' };
      coveredAthleteIds = state.athletes
        .filter(
          (a) =>
            a.status !== 'Deactivated' &&
            (a.rosterId === roster.id || roster.athleteIds.includes(a.id))
        )
        .map((a) => a.id);
    }

    const assignmentId = uid('nutri-assign');
    const newAssignment: NutritionAssignment = {
      id: assignmentId,
      targetType: input.targetType,
      athleteId: input.targetType === 'Athlete' ? input.athleteId : undefined,
      rosterId: input.targetType === 'Roster' ? input.rosterId : undefined,
      coveredAthleteIds,
      nutritionistId: nutritionist.id,
      assignedById: state.activeUserId,
      assignedByName: actor?.name ?? 'Admin',
      assignedAt: state.demoClock,
      startDate: today,
      endDate: input.endDate,
    };

    // Ensure consent record exists as Pending (guardian pending if < 18) for covered athletes
    const nextConsents: Record<string, NutritionConsentRecord> = {
      ...state.nutritionConsents,
    };
    for (const aid of coveredAthleteIds) {
      if (!nextConsents[aid]) {
        nextConsents[aid] = {
          athleteId: aid,
          choice: 'Pending',
          coachViewEnabled: true,
        };
      }
    }

    set((s) => ({
      lastUndo: captureSnapshot(s, 'Assign Nutritionist'),
      nutritionAssignments: [newAssignment, ...s.nutritionAssignments],
      nutritionConsents: nextConsents,
      nutritionRequests: input.fromRequestId
        ? s.nutritionRequests.map((r) =>
            r.id === input.fromRequestId
              ? {
                  ...r,
                  status: 'Assigned',
                  decidedAt: s.demoClock,
                  decidedById: s.activeUserId,
                  decidedByName: actor?.name ?? 'Admin',
                  assignmentId,
                }
              : r
          )
        : s.nutritionRequests,
    }));
    return { ok: true, assignmentId };
  },

  respondRosterNutritionPrompt: (promptId, decision) => {
    const state = get();
    if (state.activeRole !== 'Admin') {
      return { ok: false, error: 'Only an Admin can respond to roster assignment prompts.' };
    }
    const prompt = state.nutritionRosterJoinPrompts.find((p) => p.id === promptId);
    if (!prompt || prompt.status !== 'Pending') {
      return { ok: false, error: 'Prompt is no longer pending.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);

    const nextConsents = { ...state.nutritionConsents };
    if (decision === 'Added' && !nextConsents[prompt.athleteId]) {
      nextConsents[prompt.athleteId] = {
        athleteId: prompt.athleteId,
        choice: 'Pending',
        coachViewEnabled: true,
      };
    }

    set((s) => ({
      nutritionRosterJoinPrompts: s.nutritionRosterJoinPrompts.map((p) =>
        p.id === promptId
          ? {
              ...p,
              status: decision,
              decidedAt: s.demoClock,
              decidedByName: actor?.name ?? 'Admin',
            }
          : p
      ),
      nutritionAssignments:
        decision === 'Added'
          ? s.nutritionAssignments.map((a) =>
              a.id === prompt.assignmentId &&
              !a.coveredAthleteIds.includes(prompt.athleteId)
                ? {
                    ...a,
                    coveredAthleteIds: [...a.coveredAthleteIds, prompt.athleteId],
                  }
                : a
            )
          : s.nutritionAssignments,
      nutritionConsents: nextConsents,
    }));
    return { ok: true };
  },

  submitNutritionRequest: (input) => {
    const state = get();
    if (state.activeRole !== 'Athlete' && state.activeRole !== 'Coach') {
      return { ok: false, error: 'Only an Athlete or Coach can submit this request.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    if (state.activeRole === 'Athlete' && actor?.athleteId !== input.athleteId) {
      return { ok: false, error: 'Athletes can only request support for themselves.' };
    }
    const ath = state.athletes.find((a) => a.id === input.athleteId);
    if (!ath) return { ok: false, error: 'Athlete not found.' };

    if (
      state.activeRole === 'Coach' &&
      !canCoachSeeAthleteForRequest(ath, state.activeUserId, state.rosters)
    ) {
      return { ok: false, error: 'You can only request support for athletes on your rosters.' };
    }

    const { date: today } = parseClock(state.demoClock);
    // Check if Nutritionist is already assigned
    const alreadyAssigned = state.nutritionAssignments.some((a) => {
      if (getAssignmentStatus(a, today) === 'Ended') return false;
      if (a.targetType === 'Athlete') return a.athleteId === ath.id;
      return Boolean(
        a.rosterId &&
          a.coveredAthleteIds.includes(ath.id) &&
          (ath.rosterId === a.rosterId ||
            state.rosters.find((r) => r.id === a.rosterId)?.athleteIds.includes(ath.id))
      );
    });
    if (alreadyAssigned) {
      return { ok: false, error: 'A Nutritionist is already assigned for this athlete.' };
    }

    if (getOpenRequestForAthlete(ath.id, state.nutritionRequests)) {
      return { ok: false, error: 'A request is already open for this athlete.' };
    }

    if (state.activeRole === 'Coach') {
      const cooldown = getCoachCooldownDaysRemaining(ath.id, state.nutritionRequests, today);
      if (cooldown > 0) {
        return {
          ok: false,
          error: `A previous request was declined. You can re-send after ${cooldown} more day(s).`,
        };
      }
    }

    const trimmedNote = (input.note ?? '').trim();
    if (trimmedNote.length > 200) {
      return { ok: false, error: 'Note must be 200 characters or fewer.' };
    }

    const requestId = uid('nutri-req');
    const newReq: NutritionSupportRequest = {
      id: requestId,
      athleteId: ath.id,
      requestedById: state.activeUserId,
      requestedByName: actor?.name ?? state.activeRole,
      requestedByRole: state.activeRole,
      reason: input.reason,
      note: trimmedNote || undefined,
      createdAt: state.demoClock,
      status: 'Waiting',
      athleteAgreementStatus:
        state.activeRole === 'Coach' ? 'Pending' : undefined,
    };

    const athleteUser = state.users.find((u) => u.athleteId === ath.id);
    const neutralNotif: AppNotification | null =
      state.activeRole === 'Coach' && athleteUser
        ? {
            id: uid('notif'),
            targetUserId: athleteUser.id,
            message: 'Your coach sent a support notice. Open your portal to review.',
            createdAt: state.demoClock,
            read: false,
          }
        : null;

    const accessEntry: NutritionAccessLogEntry | null =
      state.activeRole === 'Coach'
        ? {
            id: uid('nutri-log'),
            actorId: state.activeUserId,
            actorName: actor?.name ?? 'Coach',
            actorRole: 'Coach',
            athleteId: ath.id,
            action: 'Submitted nutrition support request',
            timestamp: state.demoClock,
          }
        : null;

    set((s) => ({
      nutritionRequests: [...s.nutritionRequests, newReq],
      notifications: neutralNotif ? [neutralNotif, ...s.notifications] : s.notifications,
      nutritionAccessLog: accessEntry
        ? [accessEntry, ...s.nutritionAccessLog].slice(0, 200)
        : s.nutritionAccessLog,
    }));
    return { ok: true, requestId };
  },

  decideNutritionRequest: (requestId, decision, reason) => {
    const state = get();
    if (state.activeRole !== 'Admin') {
      return { ok: false, error: 'Only an Admin can decide requests.' };
    }
    const req = state.nutritionRequests.find((r) => r.id === requestId);
    if (!req || req.status !== 'Waiting') {
      return { ok: false, error: 'Request is no longer waiting.' };
    }
    if (decision === 'Not taken forward' && !reason?.trim()) {
      return { ok: false, error: 'Enter a short reason.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);

    set((s) => ({
      nutritionRequests: s.nutritionRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: decision,
              decidedAt: s.demoClock,
              decidedById: s.activeUserId,
              decidedByName: actor?.name ?? 'Admin',
              notTakenForwardReason:
                decision === 'Not taken forward' ? reason!.trim() : undefined,
            }
          : r
      ),
    }));
    return { ok: true };
  },

  respondCoachNutritionNotice: (requestId, decision) => {
    const state = get();
    if (state.activeRole !== 'Athlete') {
      return { ok: false, error: 'Only the athlete can respond to this notice.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const req = state.nutritionRequests.find((r) => r.id === requestId);
    if (!req || req.athleteId !== actor?.athleteId) {
      return { ok: false, error: 'Request not found for your account.' };
    }

    set((s) => ({
      nutritionRequests: s.nutritionRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              athleteAgreementStatus: decision,
              athleteAgreementAt: s.demoClock,
              ...(decision === 'Declined' && r.status === 'Waiting'
                ? {
                    status: 'Not taken forward' as const,
                    decidedAt: s.demoClock,
                    decidedById: s.activeUserId,
                    decidedByName: actor?.name ?? 'Athlete',
                    notTakenForwardReason: 'Athlete chose Not now',
                  }
                : {}),
            }
          : r
      ),
    }));
    return { ok: true };
  },

  acceptNutritionConsent: (athleteId) => {
    const state = get();
    if (state.activeRole !== 'Athlete') {
      return { ok: false, error: 'Only the athlete can accept consent here.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    if (actor?.athleteId !== athleteId) {
      return { ok: false, error: 'You can only accept consent for your own profile.' };
    }
    const ath = state.athletes.find((a) => a.id === athleteId);
    if (!ath) return { ok: false, error: 'Athlete not found.' };
    const { date: today } = parseClock(state.demoClock);
    if (isUnder18OnDate(ath, today)) {
      return {
        ok: false,
        error: 'Waiting for guardian consent recorded by your centre.',
      };
    }

    set((s) => ({
      nutritionConsents: {
        ...s.nutritionConsents,
        [athleteId]: {
          ...(s.nutritionConsents[athleteId] ?? {
            athleteId,
            coachViewEnabled: true,
          }),
          athleteId,
          choice: 'Accepted',
          acceptedAt: s.demoClock,
          acceptedByUnder18Guardian: false,
          turned18ReconsentPending: false,
          withdrawnAt: undefined,
        },
      },
    }));
    return { ok: true };
  },

  declineNutritionConsent: (athleteId) => {
    const state = get();
    if (state.activeRole !== 'Athlete') {
      return { ok: false, error: 'Only the athlete can respond here.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    if (actor?.athleteId !== athleteId) {
      return { ok: false, error: 'You can only update your own consent.' };
    }
    set((s) => ({
      nutritionConsents: {
        ...s.nutritionConsents,
        [athleteId]: {
          ...(s.nutritionConsents[athleteId] ?? {
            athleteId,
            coachViewEnabled: true,
          }),
          athleteId,
          choice: 'Not now',
        },
      },
    }));
    return { ok: true };
  },

  withdrawNutritionConsent: (athleteId) => {
    const state = get();
    if (state.activeRole !== 'Athlete') {
      return { ok: false, error: 'Only the athlete can withdraw consent.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    if (actor?.athleteId !== athleteId) {
      return { ok: false, error: 'You can only withdraw your own consent.' };
    }
    set((s) => ({
      nutritionConsents: {
        ...s.nutritionConsents,
        [athleteId]: {
          ...(s.nutritionConsents[athleteId] ?? {
            athleteId,
            coachViewEnabled: true,
          }),
          athleteId,
          choice: 'Withdrawn',
          withdrawnAt: s.demoClock,
          coachViewEnabled: false,
        },
      },
    }));
    return { ok: true };
  },

  recordGuardianNutritionConsent: (input) => {
    const state = get();
    if (state.activeRole !== 'Admin') {
      return { ok: false, error: 'Only an Admin can record guardian consent.' };
    }
    const ath = state.athletes.find((a) => a.id === input.athleteId);
    if (!ath) return { ok: false, error: 'Athlete not found.' };
    const { date: today } = parseClock(state.demoClock);
    if (!isUnder18OnDate(ath, today)) {
      return {
        ok: false,
        error: 'Athlete is 18 or over and must review and accept directly.',
      };
    }
    if (!input.date.trim() || !input.givenBy.trim() || !input.reference.trim()) {
      return { ok: false, error: 'Date, who gave it, and reference are all required.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      nutritionConsents: {
        ...s.nutritionConsents,
        [input.athleteId]: {
          athleteId: input.athleteId,
          choice: 'Accepted',
          acceptedAt: s.demoClock,
          acceptedByUnder18Guardian: true,
          turned18ReconsentPending: false,
          coachViewEnabled: true,
          guardianConsent: {
            date: input.date.trim(),
            givenBy: input.givenBy.trim(),
            reference: input.reference.trim(),
            recordedById: s.activeUserId,
            recordedByName: actor?.name ?? 'Admin',
            recordedAt: s.demoClock,
            recordedWhileUnder18: true,
          },
        },
      },
    }));
    return { ok: true };
  },

  saveNutritionStarterDraft: (athleteId, patch, changedSection) => {
    const state = get();
    if (state.activeRole !== 'Athlete' && state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Not allowed to edit starter form.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    if (state.activeRole === 'Athlete' && actor?.athleteId !== athleteId) {
      return { ok: false, error: 'Athletes can only edit their own starter form.' };
    }
    const existing: NutritionStarterForm = state.nutritionStarterForms[athleteId] ?? {
      athleteId,
      status: 'Not started',
      currentStep: 1,
      checkupOpened: false,
      noKnownAllergies: false,
      allergies: [],
      foodsToAvoid: '',
      dailyRoutine: '',
      mealTimes: '',
      noSupplementsTaken: false,
      supplements: [],
    };
    if (existing.checkupOpened && state.activeRole === 'Athlete') {
      return { ok: false, error: 'Changes go through your nutritionist.' };
    }

    const attr: NutritionFieldAttribution = {
      enteredById: state.activeUserId,
      enteredByName: actor?.name ?? state.activeRole,
      enteredByRole: state.activeRole,
      enteredAt: state.demoClock,
    };

    const nextForm: NutritionStarterForm = {
      ...existing,
      ...patch,
      athleteId,
      status: existing.status === 'Submitted' ? 'Submitted' : 'Draft',
      lastSavedAt: state.demoClock,
      ...(changedSection === 'foodPreference' ? { foodPreferenceAttr: attr } : {}),
      ...(changedSection === 'allergies'
        ? {
            allergiesAttr: attr,
            // If allergies changed, clear prior confirmation so Nutritionist re-confirms
            allergiesConfirmed: undefined,
          }
        : {}),
      ...(changedSection === 'foodsToAvoid' ? { foodsToAvoidAttr: attr } : {}),
      ...(changedSection === 'routine' ? { routineAttr: attr } : {}),
      ...(changedSection === 'supplements' ? { supplementsAttr: attr } : {}),
    };

    set((s) => {
      const recheck =
        changedSection === 'allergies'
          ? applyAllergyRecheckToPlans(athleteId, nextForm, s.nutritionPlans)
          : { updatedPlans: s.nutritionPlans, newlyFlaggedCount: 0 };
      const athleteUser = s.users.find((u) => u.athleteId === athleteId);
      const extraNotif: AppNotification[] =
        recheck.newlyFlaggedCount > 0 && athleteUser
          ? [
              {
                id: uid('notif'),
                targetUserId: athleteUser.id,
                targetRole: 'Athlete',
                message: 'Your plan was updated',
                createdAt: s.demoClock,
                read: false,
                linkView: 'my-nutrition',
              },
            ]
          : [];
      return {
        nutritionStarterForms: {
          ...s.nutritionStarterForms,
          [athleteId]: nextForm,
        },
        nutritionPlans: recheck.updatedPlans,
        notifications:
          extraNotif.length > 0 ? [...extraNotif, ...s.notifications] : s.notifications,
      };
    });
    return { ok: true };
  },

  submitNutritionStarterForm: (athleteId) => {
    const state = get();
    if (state.activeRole !== 'Athlete' && state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Not allowed to submit starter form.' };
    }
    const form = state.nutritionStarterForms[athleteId];
    if (!form) {
      return { ok: false, error: 'Complete the starter form steps before submitting.' };
    }
    if (form.checkupOpened && state.activeRole === 'Athlete') {
      return { ok: false, error: 'Changes go through your nutritionist.' };
    }
    const errors = validateStarterFormForSubmit(form);
    if (errors.length > 0) {
      return { ok: false, error: errors[0].message };
    }
    set((s) => {
      const submittedForm: NutritionStarterForm = {
        ...form,
        status: 'Submitted',
        currentStep: 6,
        lastSavedAt: s.demoClock,
        submittedAt: s.demoClock,
      };
      const recheck = applyAllergyRecheckToPlans(
        athleteId,
        submittedForm,
        s.nutritionPlans
      );
      const athleteUser = s.users.find((u) => u.athleteId === athleteId);
      const extraNotif: AppNotification[] =
        recheck.newlyFlaggedCount > 0 && athleteUser
          ? [
              {
                id: uid('notif'),
                targetUserId: athleteUser.id,
                targetRole: 'Athlete',
                message: 'Your plan was updated',
                createdAt: s.demoClock,
                read: false,
                linkView: 'my-nutrition',
              },
            ]
          : [];
      return {
        nutritionStarterForms: {
          ...s.nutritionStarterForms,
          [athleteId]: submittedForm,
        },
        nutritionPlans: recheck.updatedPlans,
        notifications:
          extraNotif.length > 0 ? [...extraNotif, ...s.notifications] : s.notifications,
      };
    });
    return { ok: true };
  },

  confirmNutritionAllergies: (athleteId) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can confirm allergies.' };
    }
    const form = state.nutritionStarterForms[athleteId];
    if (!form) {
      return { ok: false, error: 'Starter form has not been completed yet.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const { date: today } = parseClock(state.demoClock);
    const accessEntry: NutritionAccessLogEntry = {
      id: uid('nutri-log'),
      actorId: state.activeUserId,
      actorName: actor?.name ?? 'Nutritionist',
      actorRole: 'Nutritionist',
      athleteId,
      action: 'Confirmed allergies on nutrition profile',
      timestamp: state.demoClock,
    };
    set((s) => {
      const confirmedForm: NutritionStarterForm = {
        ...form,
        allergiesConfirmed: {
          confirmedDate: today,
          confirmedById: state.activeUserId,
          confirmedByName: actor?.name ?? 'Nutritionist',
          confirmedAt: state.demoClock,
        },
      };
      const recheck = applyAllergyRecheckToPlans(
        athleteId,
        confirmedForm,
        s.nutritionPlans
      );
      const athleteUser = s.users.find((u) => u.athleteId === athleteId);
      const extraNotif: AppNotification[] =
        recheck.newlyFlaggedCount > 0 && athleteUser
          ? [
              {
                id: uid('notif'),
                targetUserId: athleteUser.id,
                targetRole: 'Athlete',
                message: 'Your plan was updated',
                createdAt: s.demoClock,
                read: false,
                linkView: 'my-nutrition',
              },
            ]
          : [];
      return {
        nutritionStarterForms: {
          ...s.nutritionStarterForms,
          [athleteId]: confirmedForm,
        },
        nutritionPlans: recheck.updatedPlans,
        nutritionAccessLog: [accessEntry, ...s.nutritionAccessLog].slice(0, 200),
        notifications:
          extraNotif.length > 0 ? [...extraNotif, ...s.notifications] : s.notifications,
      };
    });
    return { ok: true };
  },

  // ============================================================================
  // NUTRITION STAGE 2 ACTIONS
  // ============================================================================

  startNutritionCheckup: (athleteId, type) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can start a nutrition check-up.' };
    }
    const existingForAthlete = state.nutritionCheckups.filter((c) => c.athleteId === athleteId);
    const existingDraft = existingForAthlete.find((c) => c.status === 'Draft');
    const actor = state.users.find((u) => u.id === state.activeUserId);

    const existingStarter: NutritionStarterForm = state.nutritionStarterForms[athleteId] ?? {
      athleteId,
      status: 'Not started',
      currentStep: 1,
      checkupOpened: true,
      noKnownAllergies: false,
      allergies: [],
      foodsToAvoid: '',
      dailyRoutine: '',
      mealTimes: '',
      noSupplementsTaken: false,
      supplements: [],
    };

    if (existingDraft) {
      set((s) => ({
        nutritionStarterForms: {
          ...s.nutritionStarterForms,
          [athleteId]: { ...existingStarter, checkupOpened: true },
        },
      }));
      return { ok: true, checkupId: existingDraft.id };
    }

    const { date: today } = parseClock(state.demoClock);
    const nextVersionNumber =
      existingForAthlete.reduce((m, c) => Math.max(m, c.versionNumber), 0) + 1;
    const checkupId = uid('nutri-chk');

    const newCheckup: NutritionCheckup = {
      id: checkupId,
      athleteId,
      formVersionLabel: 'Check-up form v1',
      versionNumber: nextVersionNumber,
      type,
      status: 'Draft',
      currentStep: 1,
      createdAt: state.demoClock,
      lastSavedAt: state.demoClock,
      createdById: state.activeUserId,
      createdByName: actor?.name ?? 'Nutritionist',
      clinical: {
        tiredness: false,
        frequentIllness: false,
        stomachIssues: false,
        appetite: false,
        note: '',
      },
      diet: {
        recallRows: [{ id: uid('rec'), time: '', whatEaten: '', howMuch: '' }],
        skippedMeals: '',
        fluids: '',
      },
      trainingRecovery: {
        dayTypes: '',
        heatExposure: '',
        fuellingAroundTraining: '',
      },
      environment: {
        foodAccess: '',
        whoCooks: '',
        homeOrHostelFood: '',
        cost: '',
        travel: '',
      },
      behaviour: {
        readinessToChange: '',
        concerns: '',
      },
      output: {
        findings: '',
        problemStatement: { what: '', becauseOf: '', shownBy: '' },
        goals: [],
        reviewDate: addDays(today, 21),
      },
    };

    const accessEntry: NutritionAccessLogEntry = {
      id: uid('nutri-log'),
      actorId: state.activeUserId,
      actorName: actor?.name ?? 'Nutritionist',
      actorRole: 'Nutritionist',
      athleteId,
      action: `Started Nutrition check-up (${type})`,
      timestamp: state.demoClock,
    };

    set((s) => ({
      nutritionCheckups: [newCheckup, ...s.nutritionCheckups],
      nutritionStarterForms: {
        ...s.nutritionStarterForms,
        [athleteId]: { ...existingStarter, checkupOpened: true },
      },
      nutritionAccessLog: [accessEntry, ...s.nutritionAccessLog].slice(0, 200),
    }));
    return { ok: true, checkupId };
  },

  saveNutritionCheckupDraft: (checkupId, patch) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can edit a check-up.' };
    }
    const existing = state.nutritionCheckups.find((c) => c.id === checkupId);
    if (!existing) return { ok: false, error: 'Check-up not found.' };
    if (existing.status === 'Submitted') {
      return { ok: false, error: 'Submitted check-ups are read-only.' };
    }

    set((s) => ({
      nutritionCheckups: s.nutritionCheckups.map((c) =>
        c.id === checkupId
          ? { ...c, ...patch, lastSavedAt: s.demoClock }
          : c
      ),
    }));
    return { ok: true };
  },

  submitNutritionCheckup: (checkupId) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can submit a check-up.' };
    }
    const existing = state.nutritionCheckups.find((c) => c.id === checkupId);
    if (!existing) return { ok: false, error: 'Check-up not found.' };
    if (existing.status === 'Submitted') {
      return { ok: false, error: 'This check-up is already submitted.' };
    }
    const errors = validateCheckupForSubmit(existing);
    if (errors.length > 0) {
      return { ok: false, error: errors[0].message };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const accessEntry: NutritionAccessLogEntry = {
      id: uid('nutri-log'),
      actorId: state.activeUserId,
      actorName: actor?.name ?? 'Nutritionist',
      actorRole: 'Nutritionist',
      athleteId: existing.athleteId,
      action: `Submitted Nutrition check-up (${existing.formVersionLabel} #${existing.versionNumber})`,
      timestamp: state.demoClock,
    };
    set((s) => ({
      nutritionCheckups: s.nutritionCheckups.map((c) =>
        c.id === checkupId
          ? {
              ...c,
              status: 'Submitted',
              currentStep: 7,
              lastSavedAt: s.demoClock,
              submittedAt: s.demoClock,
            }
          : c
      ),
      nutritionAccessLog: [accessEntry, ...s.nutritionAccessLog].slice(0, 200),
    }));
    return { ok: true };
  },

  setNutritionWeightLimit: (athleteId, maxDeltaKg) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can set weight change limits.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => {
      const next = { ...s.nutritionWeightLimits };
      if (maxDeltaKg === undefined || Number.isNaN(maxDeltaKg) || maxDeltaKg <= 0) {
        delete next[athleteId];
      } else {
        next[athleteId] = {
          athleteId,
          maxDeltaKg,
          setByName: actor?.name ?? 'Nutritionist',
          setAt: s.demoClock,
        };
      }
      return { nutritionWeightLimits: next };
    });
    return { ok: true };
  },

  dismissNutritionReviewPrompt: (key) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can dismiss review prompts.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      nutritionDismissedPrompts: {
        ...s.nutritionDismissedPrompts,
        [key]: {
          key,
          dismissedAt: s.demoClock,
          dismissedByName: actor?.name ?? 'Nutritionist',
        },
      },
    }));
    return { ok: true };
  },

  saveNutritionTarget: (athleteId, input, existingTargetId) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can save nutrition targets.' };
    }
    const athlete = state.athletes.find((a) => a.id === athleteId);
    if (!athlete) return { ok: false, error: 'Athlete not found.' };
    const { date: today } = parseClock(state.demoClock);

    if (!input.valueOrRange.trim()) {
      return { ok: false, error: 'Enter a target value or range.' };
    }
    if (!input.reason.trim()) {
      return { ok: false, error: 'A reason is required for every target.' };
    }
    const allowedCheck = isTargetAllowedForAthlete(input, athlete, today);
    if (!allowedCheck.allowed) {
      return { ok: false, error: allowedCheck.message };
    }

    const actor = state.users.find((u) => u.id === state.activeUserId);
    if (existingTargetId) {
      set((s) => ({
        nutritionTargets: s.nutritionTargets.map((t) =>
          t.id === existingTargetId
            ? {
                ...t,
                ...input,
                setById: s.activeUserId,
                setByName: actor?.name ?? 'Nutritionist',
                updatedAt: s.demoClock,
              }
            : t
        ),
      }));
      return { ok: true, targetId: existingTargetId };
    }

    const targetId = uid('nutri-tgt');
    const created: NutritionTarget = {
      id: targetId,
      athleteId,
      ...input,
      setById: state.activeUserId,
      setByName: actor?.name ?? 'Nutritionist',
      createdAt: state.demoClock,
      updatedAt: state.demoClock,
    };
    set((s) => ({
      nutritionTargets: [...s.nutritionTargets, created],
    }));
    return { ok: true, targetId };
  },

  deleteNutritionTarget: (targetId) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can remove targets.' };
    }
    set((s) => ({
      nutritionTargets: s.nutritionTargets.filter((t) => t.id !== targetId),
      nutritionPlans: s.nutritionPlans.map((p) =>
        p.status === 'Draft' && p.targetIds.includes(targetId)
          ? { ...p, targetIds: p.targetIds.filter((id) => id !== targetId) }
          : p
      ),
    }));
    return { ok: true };
  },

  updateNutritionReferenceValues: (input) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can edit reference values.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      nutritionReferenceValues: {
        version: input.version.trim() || s.nutritionReferenceValues.version,
        sourceLine: input.sourceLine.trim() || s.nutritionReferenceValues.sourceLine,
        rows: input.rows,
        updatedAt: s.demoClock,
        updatedByName: actor?.name ?? 'Nutritionist',
      },
    }));
    return { ok: true };
  },

  saveNutritionTemplate: (input) => {
    const state = get();
    if (!canRoleEditTemplates(state.activeRole)) {
      return { ok: false, error: 'Only a Nutritionist can create or edit templates.' };
    }
    if (!input.name.trim()) {
      return { ok: false, error: 'Template name is required.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);

    if (input.id) {
      const existing = state.nutritionTemplates.find((t) => t.id === input.id);
      if (!existing) return { ok: false, error: 'Template not found.' };
      if (existing.status === 'Retired') {
        return { ok: false, error: 'Retired templates cannot be edited.' };
      }
      if (existing.status === 'Approved') {
        // Editing an Approved template creates a new Draft version; published plans do not change
        const maxVer = state.nutritionTemplates
          .filter((t) => t.seriesId === existing.seriesId)
          .reduce((m, t) => Math.max(m, t.version), existing.version);
        const newId = uid('tpl');
        const nextTemplate: NutritionTemplate = {
          id: newId,
          seriesId: existing.seriesId,
          name: input.name.trim(),
          dayType: input.dayType,
          preference: input.preference,
          status: 'Draft',
          version: maxVer + 1,
          authorId: state.activeUserId,
          authorName: actor?.name ?? 'Nutritionist',
          createdAt: state.demoClock,
          updatedAt: state.demoClock,
          slots: input.slots,
          preferenceVariants: input.preferenceVariants,
          notes: input.notes,
        };
        set((s) => ({
          nutritionTemplates: [nextTemplate, ...s.nutritionTemplates],
        }));
        return { ok: true, templateId: newId };
      }

      set((s) => ({
        nutritionTemplates: s.nutritionTemplates.map((t) =>
          t.id === input.id
            ? {
                ...t,
                name: input.name.trim(),
                dayType: input.dayType,
                preference: input.preference,
                slots: input.slots,
                preferenceVariants: input.preferenceVariants,
                notes: input.notes,
                updatedAt: s.demoClock,
              }
            : t
        ),
      }));
      return { ok: true, templateId: input.id };
    }

    const templateId = uid('tpl');
    const created: NutritionTemplate = {
      id: templateId,
      seriesId: uid('series'),
      name: input.name.trim(),
      dayType: input.dayType,
      preference: input.preference,
      status: 'Draft',
      version: 1,
      authorId: state.activeUserId,
      authorName: actor?.name ?? 'Nutritionist',
      createdAt: state.demoClock,
      updatedAt: state.demoClock,
      slots: input.slots,
      preferenceVariants: input.preferenceVariants,
      notes: input.notes,
    };
    set((s) => ({
      nutritionTemplates: [created, ...s.nutritionTemplates],
    }));
    return { ok: true, templateId };
  },

  createNewVersionFromApprovedTemplate: (templateId) => {
    const state = get();
    if (!canRoleEditTemplates(state.activeRole)) {
      return { ok: false, error: 'Only a Nutritionist can create a new template version.' };
    }
    const existing = state.nutritionTemplates.find((t) => t.id === templateId);
    if (!existing) return { ok: false, error: 'Template not found.' };
    const maxVer = state.nutritionTemplates
      .filter((t) => t.seriesId === existing.seriesId)
      .reduce((m, t) => Math.max(m, t.version), existing.version);
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const newId = uid('tpl');
    const nextTemplate: NutritionTemplate = {
      id: newId,
      seriesId: existing.seriesId,
      name: existing.name,
      dayType: existing.dayType,
      preference: existing.preference,
      status: 'Draft',
      version: maxVer + 1,
      authorId: state.activeUserId,
      authorName: actor?.name ?? 'Nutritionist',
      createdAt: state.demoClock,
      updatedAt: state.demoClock,
      slots: cloneSlotsForDraft(existing.slots, true),
      preferenceVariants: existing.preferenceVariants.map((pv) => ({
        ...pv,
        slots: cloneSlotsForDraft(pv.slots, true),
      })),
      notes: existing.notes,
    };
    set((s) => ({
      nutritionTemplates: [nextTemplate, ...s.nutritionTemplates],
    }));
    return { ok: true, templateId: newId };
  },

  approveNutritionTemplate: (templateId) => {
    const state = get();
    if (!canRoleApproveOrRetireTemplate(state.activeRole)) {
      return { ok: false, error: 'Only Admin or Nutritionist can approve templates.' };
    }
    const existing = state.nutritionTemplates.find((t) => t.id === templateId);
    if (!existing) return { ok: false, error: 'Template not found.' };
    if (existing.status !== 'Draft') {
      return { ok: false, error: 'Only Draft templates can be approved.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      nutritionTemplates: s.nutritionTemplates.map((t) =>
        t.id === templateId
          ? {
              ...t,
              status: 'Approved',
              approvedById: s.activeUserId,
              approvedByName: actor?.name ?? s.activeRole,
              approvedAt: s.demoClock,
              updatedAt: s.demoClock,
            }
          : t
      ),
    }));
    return { ok: true };
  },

  retireNutritionTemplate: (templateId) => {
    const state = get();
    if (!canRoleApproveOrRetireTemplate(state.activeRole)) {
      return { ok: false, error: 'Only Admin or Nutritionist can retire templates.' };
    }
    const existing = state.nutritionTemplates.find((t) => t.id === templateId);
    if (!existing) return { ok: false, error: 'Template not found.' };
    if (existing.status === 'Retired') {
      return { ok: false, error: 'Template is already retired.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      nutritionTemplates: s.nutritionTemplates.map((t) =>
        t.id === templateId
          ? {
              ...t,
              status: 'Retired',
              retiredById: s.activeUserId,
              retiredByName: actor?.name ?? s.activeRole,
              retiredAt: s.demoClock,
              updatedAt: s.demoClock,
            }
          : t
      ),
    }));
    return { ok: true };
  },

  createNutritionPlan: (input) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can create nutrition plans.' };
    }
    const ath = state.athletes.find((a) => a.id === input.athleteId);
    if (!ath) return { ok: false, error: 'Athlete not found.' };
    const { date: today } = parseClock(state.demoClock);
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const suggestedDay = suggestDayTypeFromCalendar(ath.id, state.sessions, today);
    const athleteTargets = state.nutritionTargets
      .filter((t) => t.athleteId === ath.id)
      .map((t) => t.id);

    const planId = uid('nutri-plan');
    let newPlan: NutritionPlan;

    if (input.sourceType === 'Copy' && input.copiedFromPlanId) {
      const source = state.nutritionPlans.find((p) => p.id === input.copiedFromPlanId);
      if (!source) return { ok: false, error: 'Source plan not found.' };
      const sourceAth = state.athletes.find((a) => a.id === source.athleteId);
      const stripped = clonePlanWithoutPersonalData({
        sourcePlan: source,
        sourceAthleteName: sourceAth?.name,
        targetAthleteId: ath.id,
        authorId: state.activeUserId,
        authorName: actor?.name ?? 'Nutritionist',
        nowClock: state.demoClock,
        suggestedDayType: suggestedDay,
      });
      newPlan = {
        id: planId,
        ...stripped,
        targetIds: athleteTargets,
      };
    } else if (input.sourceType === 'Template' && input.sourceTemplateId) {
      const tpl = state.nutritionTemplates.find(
        (t) => t.id === input.sourceTemplateId && t.status === 'Approved'
      );
      if (!tpl) return { ok: false, error: 'Select an Approved template.' };
      newPlan = {
        id: planId,
        athleteId: ath.id,
        sourceType: 'Template',
        sourceTemplateId: tpl.id,
        goal: '',
        startDate: today,
        reviewDate: addDays(today, 21),
        suggestedDayType: suggestedDay,
        confirmedDayType: undefined,
        targetIds: athleteTargets,
        dayVersions: [
          {
            id: uid('dv'),
            dayType: tpl.dayType,
            slots: cloneSlotsForDraft(tpl.slots, true),
          },
        ],
        hydrationNotes: '',
        beforeTrainingNotes: '',
        duringTrainingNotes: '',
        afterTrainingNotes: '',
        competitionNotes: '',
        instructions: '',
        version: 1,
        status: 'Draft',
        whatChanged: '',
        createdById: state.activeUserId,
        createdByName: actor?.name ?? 'Nutritionist',
        createdAt: state.demoClock,
        updatedAt: state.demoClock,
        versions: [],
      };
    } else {
      newPlan = {
        id: planId,
        athleteId: ath.id,
        sourceType: 'Blank',
        goal: '',
        startDate: today,
        reviewDate: addDays(today, 21),
        suggestedDayType: suggestedDay,
        confirmedDayType: undefined,
        targetIds: athleteTargets,
        dayVersions: [
          {
            id: uid('dv'),
            dayType: suggestedDay,
            slots: [
              {
                id: uid('slot'),
                slotName: 'Breakfast',
                timeOffset: '08:00',
                items: [],
              },
            ],
          },
        ],
        hydrationNotes: '',
        beforeTrainingNotes: '',
        duringTrainingNotes: '',
        afterTrainingNotes: '',
        competitionNotes: '',
        instructions: '',
        version: 1,
        status: 'Draft',
        whatChanged: '',
        createdById: state.activeUserId,
        createdByName: actor?.name ?? 'Nutritionist',
        createdAt: state.demoClock,
        updatedAt: state.demoClock,
        versions: [],
      };
    }

    set((s) => ({
      nutritionPlans: [newPlan, ...s.nutritionPlans],
    }));
    return { ok: true, planId };
  },

  createNewPlanVersionDraft: (planId) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can revise a plan.' };
    }
    const existing = state.nutritionPlans.find((p) => p.id === planId);
    if (!existing) return { ok: false, error: 'Plan not found.' };
    const existingDraft = state.nutritionPlans.find(
      (p) => p.athleteId === existing.athleteId && p.status === 'Draft'
    );
    if (existingDraft) {
      return { ok: true, planId: existingDraft.id };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const { date: today } = parseClock(state.demoClock);
    const newId = uid('nutri-plan');
    const draftCopy: NutritionPlan = {
      ...existing,
      id: newId,
      version: existing.version + 1,
      status: 'Draft',
      whatChanged: '',
      suggestedDayType: suggestDayTypeFromCalendar(existing.athleteId, state.sessions, today),
      dayVersions: existing.dayVersions.map((dv) => ({
        ...dv,
        id: uid('dv'),
        slots: cloneSlotsForDraft(dv.slots, true),
      })),
      createdById: state.activeUserId,
      createdByName: actor?.name ?? 'Nutritionist',
      createdAt: state.demoClock,
      updatedAt: state.demoClock,
      publishedById: undefined,
      publishedByName: undefined,
      publishedAt: undefined,
      endedById: undefined,
      endedByName: undefined,
      endedAt: undefined,
      endReason: undefined,
    };
    set((s) => ({
      nutritionPlans: [draftCopy, ...s.nutritionPlans],
    }));
    return { ok: true, planId: newId };
  },

  saveNutritionPlanDraft: (planId, patch) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can edit plans.' };
    }
    const existing = state.nutritionPlans.find((p) => p.id === planId);
    if (!existing) return { ok: false, error: 'Plan not found.' };
    if (existing.status !== 'Draft') {
      return { ok: false, error: 'Only Draft plans can be edited directly. Create a new version to revise.' };
    }
    set((s) => ({
      nutritionPlans: s.nutritionPlans.map((p) =>
        p.id === planId ? { ...p, ...patch, updatedAt: s.demoClock } : p
      ),
    }));
    return { ok: true };
  },

  confirmPlanDayType: (planId, dayType) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can confirm day type.' };
    }
    const existing = state.nutritionPlans.find((p) => p.id === planId);
    if (!existing) return { ok: false, error: 'Plan not found.' };
    set((s) => ({
      nutritionPlans: s.nutritionPlans.map((p) =>
        p.id === planId
          ? { ...p, confirmedDayType: dayType, updatedAt: s.demoClock }
          : p
      ),
    }));
    return { ok: true };
  },

  publishNutritionPlan: (planId, whatChanged) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can publish plans.' };
    }
    const plan = state.nutritionPlans.find((p) => p.id === planId);
    if (!plan) return { ok: false, error: 'Plan not found.' };
    if (plan.status !== 'Draft') {
      return { ok: false, error: 'Only Draft plans can be published.' };
    }
    const athlete = state.athletes.find((a) => a.id === plan.athleteId);
    if (!athlete) return { ok: false, error: 'Athlete not found.' };

    const { date: today } = parseClock(state.demoClock);
    const consentState = getAthleteConsentStatus(athlete, state.nutritionConsents, today);
    const starterForm = state.nutritionStarterForms[athlete.id];
    const athleteTargets = state.nutritionTargets.filter((t) => t.athleteId === athlete.id);

    const checkResult = evaluatePlanPublishChecks({
      plan,
      starterForm,
      athleteTargets,
      athlete,
      today,
      consentState,
    });

    if (!checkResult.allPassed) {
      return {
        ok: false,
        error: checkResult.firstBlockingReason ?? 'Complete all Check before publishing items.',
      };
    }

    const actor = state.users.find((u) => u.id === state.activeUserId);
    const linkedTargets = athleteTargets.filter((t) => plan.targetIds.includes(t.id));
    const snapshotTargets = (linkedTargets.length > 0 ? linkedTargets : athleteTargets).map((t) => ({
      id: t.id,
      name: t.name === 'Other' && t.customName ? t.customName : t.name,
      valueOrRange: t.valueOrRange,
      unit: t.unit,
      reason: t.reason,
    }));

    const changeNote =
      whatChanged.trim() || plan.whatChanged.trim() || `Published plan v${plan.version}.`;

    const snapshot = {
      version: plan.version,
      publishedAt: state.demoClock,
      publishedById: state.activeUserId,
      publishedByName: actor?.name ?? 'Nutritionist',
      whatChanged: changeNote,
      goal: plan.goal,
      startDate: plan.startDate,
      reviewDate: plan.reviewDate,
      confirmedDayType: plan.confirmedDayType,
      targetSnapshots: snapshotTargets,
      dayVersions: plan.dayVersions,
      hydrationNotes: plan.hydrationNotes,
      beforeTrainingNotes: plan.beforeTrainingNotes,
      duringTrainingNotes: plan.duringTrainingNotes,
      afterTrainingNotes: plan.afterTrainingNotes,
      competitionNotes: plan.competitionNotes,
      instructions: plan.instructions,
    };

    const accessEntry: NutritionAccessLogEntry = {
      id: uid('nutri-log'),
      actorId: state.activeUserId,
      actorName: actor?.name ?? 'Nutritionist',
      actorRole: 'Nutritionist',
      athleteId: athlete.id,
      action: `Published nutrition plan v${plan.version}`,
      timestamp: state.demoClock,
    };

    set((s) => {
      const athleteUser = s.users.find((u) => u.athleteId === athlete.id);
      const planNotif: AppNotification[] = athleteUser
        ? [
            {
              id: uid('notif'),
              targetUserId: athleteUser.id,
              targetRole: 'Athlete',
              message: 'Your plan was updated',
              createdAt: s.demoClock,
              read: false,
              linkView: 'my-nutrition',
            },
          ]
        : [];
      return {
        nutritionPlans: s.nutritionPlans.map((p) => {
          if (p.id === planId) {
            return {
              ...p,
              status: 'Published',
              whatChanged: changeNote,
              publishedById: s.activeUserId,
              publishedByName: actor?.name ?? 'Nutritionist',
              publishedAt: s.demoClock,
              updatedAt: s.demoClock,
              versions: [...p.versions, snapshot],
            };
          }
          // Supersede earlier Published plan for the same athlete
          if (p.athleteId === athlete.id && p.status === 'Published') {
            return {
              ...p,
              status: 'Ended',
              endedById: s.activeUserId,
              endedByName: actor?.name ?? 'Nutritionist',
              endedAt: s.demoClock,
              endReason: `Superseded by v${plan.version}`,
            };
          }
          return p;
        }),
        nutritionAccessLog: [accessEntry, ...s.nutritionAccessLog].slice(0, 200),
        notifications:
          planNotif.length > 0 ? [...planNotif, ...s.notifications] : s.notifications,
      };
    });
    return { ok: true };
  },

  endNutritionPlan: (planId, reason) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can end a plan.' };
    }
    if (!reason.trim()) {
      return { ok: false, error: 'Enter a short reason to end the plan.' };
    }
    const existing = state.nutritionPlans.find((p) => p.id === planId);
    if (!existing) return { ok: false, error: 'Plan not found.' };
    if (existing.status === 'Ended') {
      return { ok: false, error: 'Plan is already ended.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    const accessEntry: NutritionAccessLogEntry = {
      id: uid('nutri-log'),
      actorId: state.activeUserId,
      actorName: actor?.name ?? 'Nutritionist',
      actorRole: 'Nutritionist',
      athleteId: existing.athleteId,
      action: `Ended nutrition plan v${existing.version}`,
      timestamp: state.demoClock,
    };
    set((s) => ({
      nutritionPlans: s.nutritionPlans.map((p) =>
        p.id === planId
          ? {
              ...p,
              status: 'Ended',
              endedById: s.activeUserId,
              endedByName: actor?.name ?? 'Nutritionist',
              endedAt: s.demoClock,
              endReason: reason.trim(),
              updatedAt: s.demoClock,
            }
          : p
      ),
      nutritionAccessLog: [accessEntry, ...s.nutritionAccessLog].slice(0, 200),
    }));
    return { ok: true };
  },

  // ============================================================================
  // NUTRITION STAGE 3 ACTIONS
  // ============================================================================

  updateNutritionAdminSettings: (patch) => {
    const state = get();
    if (state.activeRole !== 'Admin') {
      return { ok: false, error: 'Only Admin can update nutrition settings.' };
    }
    const nextHours =
      patch.lateMealEntryHours !== undefined
        ? Math.max(0, Math.min(168, Math.round(patch.lateMealEntryHours)))
        : state.nutritionAdminSettings.lateMealEntryHours;
    const nextLimit =
      patch.defaultCoverageLimitPct !== undefined
        ? Math.max(0, Math.min(100, Math.round(patch.defaultCoverageLimitPct)))
        : state.nutritionAdminSettings.defaultCoverageLimitPct;
    const nextCoachView = patch.coachView ?? state.nutritionAdminSettings.coachView;

    set({
      nutritionAdminSettings: {
        coachView: nextCoachView,
        lateMealEntryHours: nextHours,
        defaultCoverageLimitPct: nextLimit,
      },
    });
    return { ok: true };
  },

  logAthleteMealCheck: (input) => {
    const state = get();
    if (state.activeRole !== 'Athlete') {
      return { ok: false, error: 'Only the athlete can check off meals here.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    if (actor?.athleteId !== input.athleteId) {
      return { ok: false, error: 'You can only check off your own meals.' };
    }
    const { date: today } = parseClock(state.demoClock);
    if (
      !isWithinLateEntryWindow(
        input.scheduledDate,
        today,
        state.nutritionAdminSettings.lateMealEntryHours
      )
    ) {
      return {
        ok: false,
        error: `Meal logging is only open for the previous ${state.nutritionAdminSettings.lateMealEntryHours} hours.`,
      };
    }

    const plan = state.nutritionPlans.find((p) => p.id === input.planId);
    if (!plan) return { ok: false, error: 'Plan not found.' };
    const slot = getSlotsForDayType(plan, input.dayType).find((s) => s.id === input.slotId);
    if (slot && isSlotAllDoNotFollow(slot)) {
      return { ok: false, error: 'Your nutritionist is updating this meal.' };
    }

    set((s) => {
      const existingIdx = s.nutritionMealLogs.findIndex(
        (l) =>
          l.athleteId === input.athleteId &&
          l.scheduledDate === input.scheduledDate &&
          (l.slotId === input.slotId || l.slotName === input.slotName)
      );
      const nextEntry: NutritionMealLogEntry = {
        id: existingIdx >= 0 ? s.nutritionMealLogs[existingIdx].id : uid('nutri-ml'),
        athleteId: input.athleteId,
        planId: input.planId,
        planVersion: plan.version,
        dayType: input.dayType,
        slotId: input.slotId,
        slotName: input.slotName,
        scheduledDate: input.scheduledDate,
        status: input.status,
        loggedAt: s.demoClock,
        viaAteAsPlanned: false,
      };
      if (existingIdx >= 0) {
        const next = [...s.nutritionMealLogs];
        next[existingIdx] = nextEntry;
        return { nutritionMealLogs: next };
      }
      return { nutritionMealLogs: [...s.nutritionMealLogs, nextEntry] };
    });
    return { ok: true };
  },

  ateAsPlannedToday: (athleteId) => {
    const state = get();
    if (state.activeRole !== 'Athlete') {
      return { ok: false, error: 'Only the athlete can log today’s meals.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    if (actor?.athleteId !== athleteId) {
      return { ok: false, error: 'You can only check off your own meals.' };
    }
    const plan = getPublishedPlanForAthlete(athleteId, state.nutritionPlans);
    if (!plan) return { ok: false, error: 'Plan being prepared.' };

    const { date: today } = parseClock(state.demoClock);
    const dayType =
      plan.confirmedDayType ??
      plan.suggestedDayType ??
      suggestDayTypeFromCalendar(athleteId, state.sessions, today);
    const activeSlots = getSlotsForDayType(plan, dayType).filter(
      (s) => !isSlotAllDoNotFollow(s)
    );
    if (activeSlots.length === 0) {
      return { ok: false, error: 'No active meals on today’s plan.' };
    }

    const previousSnapshot = state.nutritionMealLogs.filter(
      (l) => l.athleteId === athleteId && l.scheduledDate === today
    );

    const addedOrUpdatedIds: string[] = [];
    set((s) => {
      const remaining = s.nutritionMealLogs.filter(
        (l) => !(l.athleteId === athleteId && l.scheduledDate === today)
      );
      const created: NutritionMealLogEntry[] = activeSlots.map((slot) => {
        const id = uid('nutri-ml');
        addedOrUpdatedIds.push(id);
        return {
          id,
          athleteId,
          planId: plan.id,
          planVersion: plan.version,
          dayType,
          slotId: slot.id,
          slotName: slot.slotName,
          scheduledDate: today,
          status: 'Had it',
          loggedAt: s.demoClock,
          viaAteAsPlanned: true,
        };
      });
      return { nutritionMealLogs: [...remaining, ...created] };
    });

    return { ok: true, addedOrUpdatedIds, previousSnapshot };
  },

  undoAteAsPlanned: (previousSnapshot) =>
    set((s) => {
      const actor = s.users.find((u) => u.id === s.activeUserId);
      const athleteId = actor?.athleteId;
      if (!athleteId) return s;
      const { date: today } = parseClock(s.demoClock);
      const remaining = s.nutritionMealLogs.filter(
        (l) => !(l.athleteId === athleteId && l.scheduledDate === today)
      );
      return {
        nutritionMealLogs: [...remaining, ...previousSnapshot],
      };
    }),

  acknowledgePlanInstruction: (athleteId, planId, version, instructionKey) => {
    const state = get();
    if (state.activeRole !== 'Athlete') {
      return { ok: false, error: 'Only the athlete can acknowledge instructions.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    if (actor?.athleteId !== athleteId) {
      return { ok: false, error: 'You can only acknowledge your own instructions.' };
    }
    const already = state.nutritionInstructionAcks.some(
      (a) =>
        a.athleteId === athleteId &&
        a.planId === planId &&
        a.version === version &&
        a.instructionKey === instructionKey
    );
    if (already) return { ok: true };
    set((s) => ({
      nutritionInstructionAcks: [
        ...s.nutritionInstructionAcks,
        {
          athleteId,
          planId,
          version,
          instructionKey,
          ackedAt: s.demoClock,
        },
      ],
    }));
    return { ok: true };
  },

  createNutritionActionCard: (input) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can create action cards.' };
    }
    const trimmedTitle = input.title.trim();
    if (!trimmedTitle) {
      return { ok: false, error: 'Enter a short action card title.' };
    }
    if (containsSensitiveNutritionTerms(trimmedTitle)) {
      return {
        ok: false,
        error: 'Action cards must not include allergy, medical, or weight details.',
      };
    }
    if (!input.validFrom || !input.validTo || input.validTo < input.validFrom) {
      return { ok: false, error: 'Select valid from and to dates.' };
    }
    if (input.targetType === 'Athlete' && !input.athleteId) {
      return { ok: false, error: 'Select an athlete.' };
    }
    if (input.targetType === 'Roster' && !input.rosterId) {
      return { ok: false, error: 'Select a roster.' };
    }

    const actor = state.users.find((u) => u.id === state.activeUserId);
    const cardId = uid('nutri-card');
    const card: NutritionActionCard = {
      id: cardId,
      title: trimmedTitle,
      targetType: input.targetType,
      athleteId: input.targetType === 'Athlete' ? input.athleteId : undefined,
      rosterId: input.targetType === 'Roster' ? input.rosterId : undefined,
      validFrom: input.validFrom,
      validTo: input.validTo,
      createdById: state.activeUserId,
      createdByName: actor?.name ?? 'Nutritionist',
      createdAt: state.demoClock,
    };

    // Build strictly neutral notifications for affected athletes and coach(es)
    const { date: today } = parseClock(state.demoClock);
    const affectedAthletes =
      input.targetType === 'Athlete'
        ? state.athletes.filter((a) => a.id === input.athleteId)
        : state.athletes.filter(
            (a) =>
              a.status !== 'Deactivated' &&
              (a.rosterId === input.rosterId ||
                state.rosters
                  .find((r) => r.id === input.rosterId)
                  ?.athleteIds.includes(a.id))
          );

    const newNotifs: AppNotification[] = [];
    for (const ath of affectedAthletes) {
      const athUser = state.users.find((u) => u.athleteId === ath.id);
      if (athUser) {
        newNotifs.push({
          id: uid('notif'),
          targetUserId: athUser.id,
          targetRole: 'Athlete',
          message: 'Action card from the nutritionist',
          createdAt: state.demoClock,
          read: false,
          linkView: 'my-nutrition',
        });
      }
    }

    if (state.nutritionAdminSettings.coachView !== 'Off') {
      const targetRosterIds = new Set<string>(
        input.targetType === 'Roster' && input.rosterId
          ? [input.rosterId]
          : affectedAthletes.map((a) => a.rosterId)
      );
      const notifiedCoachIds = new Set<string>();
      for (const r of state.rosters) {
        if (!targetRosterIds.has(r.id)) continue;
        for (const cid of r.coachIds) {
          if (notifiedCoachIds.has(cid)) continue;
          // Only notify coach if at least one consented non-hidden assigned athlete is in the target
          const hasVisible = affectedAthletes.some((ath) => {
            if (ath.rosterId !== r.id && !r.athleteIds.includes(ath.id)) return false;
            if (state.nutritionCoachHides[ath.id]?.hidden) return false;
            const hasAssign =
              getActiveAssignmentsForAthlete(ath, state.nutritionAssignments, state.rosters, today)
                .length > 0;
            const consent = getAthleteConsentStatus(ath, state.nutritionConsents, today);
            return hasAssign && consent.hasActiveConsent;
          });
          if (hasVisible) {
            notifiedCoachIds.add(cid);
            newNotifs.push({
              id: uid('notif'),
              targetUserId: cid,
              targetRole: 'Coach',
              message: 'Action card from the nutritionist',
              createdAt: state.demoClock,
              read: false,
              linkView: 'dashboard',
            });
          }
        }
      }
    }

    set((s) => ({
      nutritionActionCards: [card, ...s.nutritionActionCards],
      notifications:
        newNotifs.length > 0 ? [...newNotifs, ...s.notifications] : s.notifications,
    }));
    return { ok: true, cardId };
  },

  markActionCardDone: (cardId) => {
    const state = get();
    if (state.activeRole !== 'Coach') {
      return { ok: false, error: 'Only a Coach can mark an action card done.' };
    }
    const card = state.nutritionActionCards.find((c) => c.id === cardId);
    if (!card) return { ok: false, error: 'Action card not found.' };
    if (state.nutritionAdminSettings.coachView === 'Off') {
      return { ok: false, error: 'Not available.' };
    }

    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      nutritionActionCards: s.nutritionActionCards.map((c) =>
        c.id === cardId
          ? {
              ...c,
              doneByCoachId: s.activeUserId,
              doneByCoachName: actor?.name ?? 'Coach',
              doneAt: s.demoClock,
            }
          : c
      ),
    }));
    return { ok: true };
  },

  setAthleteNeedsReminder: (athleteId, needsReminder) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can set Needs a reminder.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      nutritionFollowUps: {
        ...s.nutritionFollowUps,
        [athleteId]: {
          ...s.nutritionFollowUps[athleteId],
          athleteId,
          needsReminder,
          updatedByName: actor?.name ?? 'Nutritionist',
          updatedAt: s.demoClock,
        },
      },
    }));
    return { ok: true };
  },

  setAthleteCoverageLimit: (athleteId, coverageLimitPct) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can set coverage limits.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      nutritionFollowUps: {
        ...s.nutritionFollowUps,
        [athleteId]: {
          ...s.nutritionFollowUps[athleteId],
          athleteId,
          needsReminder: s.nutritionFollowUps[athleteId]?.needsReminder ?? false,
          coverageLimitPct:
            coverageLimitPct === undefined
              ? undefined
              : Math.max(0, Math.min(100, Math.round(coverageLimitPct))),
          updatedByName: actor?.name ?? 'Nutritionist',
          updatedAt: s.demoClock,
        },
      },
    }));
    return { ok: true };
  },

  setAthleteHiddenFromCoach: (athleteId, hidden, reason) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can change coach visibility.' };
    }
    if (hidden && !reason.trim()) {
      return { ok: false, error: 'Enter a private reason for hiding from coach.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      nutritionCoachHides: {
        ...s.nutritionCoachHides,
        [athleteId]: {
          athleteId,
          hidden,
          reason: hidden ? reason.trim() : '',
          updatedById: s.activeUserId,
          updatedByName: actor?.name ?? 'Nutritionist',
          updatedAt: s.demoClock,
        },
      },
    }));
    return { ok: true };
  },

  coachAskNutritionistToReview: (athleteId) => {
    const state = get();
    if (state.activeRole !== 'Coach') {
      return { ok: false, error: 'Only a Coach can send a review item.' };
    }
    if (state.nutritionAdminSettings.coachView === 'Off') {
      return { ok: false, error: 'Coach view is off.' };
    }
    const athlete = state.athletes.find((a) => a.id === athleteId);
    if (!athlete || !canCoachSeeAthleteForRequest(athlete, state.activeUserId, state.rosters)) {
      return { ok: false, error: 'You can only ask about athletes on your roster.' };
    }
    const existingOpen = state.nutritionCoachReviewRequests.find(
      (r) => r.athleteId === athleteId && r.status === 'Waiting'
    );
    if (existingOpen) {
      return { ok: false, error: 'A review request is already waiting.' };
    }

    const actor = state.users.find((u) => u.id === state.activeUserId);
    const { date: today } = parseClock(state.demoClock);
    const activeAssign = getActiveAssignmentsForAthlete(
      athlete,
      state.nutritionAssignments,
      state.rosters,
      today
    )[0];

    const req: NutritionCoachReviewRequest = {
      id: uid('nutri-crev'),
      athleteId,
      coachId: state.activeUserId,
      coachName: actor?.name ?? 'Coach',
      createdAt: state.demoClock,
      status: 'Waiting',
    };

    const accessEntry: NutritionAccessLogEntry = {
      id: uid('nutri-log'),
      actorId: state.activeUserId,
      actorName: actor?.name ?? 'Coach',
      actorRole: 'Coach',
      athleteId,
      action: 'Asked nutritionist to review',
      timestamp: state.demoClock,
    };

    const notif: AppNotification[] = activeAssign
      ? [
          {
            id: uid('notif'),
            targetUserId: activeAssign.nutritionistId,
            targetRole: 'Nutritionist',
            message: 'Coach asked for a nutrition review',
            createdAt: state.demoClock,
            read: false,
            linkView: 'nutrition-queue',
          },
        ]
      : [];

    set((s) => ({
      nutritionCoachReviewRequests: [req, ...s.nutritionCoachReviewRequests],
      nutritionAccessLog: [accessEntry, ...s.nutritionAccessLog].slice(0, 200),
      notifications: notif.length > 0 ? [...notif, ...s.notifications] : s.notifications,
    }));
    return { ok: true };
  },

  markCoachReviewRequestReviewed: (requestId) => {
    const state = get();
    if (state.activeRole !== 'Nutritionist') {
      return { ok: false, error: 'Only a Nutritionist can mark this reviewed.' };
    }
    const actor = state.users.find((u) => u.id === state.activeUserId);
    set((s) => ({
      nutritionCoachReviewRequests: s.nutritionCoachReviewRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'Reviewed',
              reviewedByName: actor?.name ?? 'Nutritionist',
              reviewedAt: s.demoClock,
            }
          : r
      ),
    }));
    return { ok: true };
  },
}));

