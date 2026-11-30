import { canViewSessionDetails, getSessionSupervisorIds, isSessionPrivate } from './privacy';
import { addDays, formatDateCompact, parseClock } from './utils';
import type {
  Athlete,
  AvailabilityStatus,
  BodyArea,
  BodyAreaFine,
  BodySide,
  CaseFileStatus,
  CaseInjuryItem,
  CaseLimits,
  CaseStatus,
  IllnessBodySystem,
  IllnessLikelyCause,
  InjuryType,
  MedicalCase,
  ProblemHistory,
  Role,
  Roster,
  TrainingSession,
  UserPerson,
} from '../types/ams';

export const DEMO_THRESHOLDS = {
  label: 'Demo values',
  unclaimedAdminAlertHours: 2,
  ownerNoActionAlertHours: 24,
  adminEscalationAfterHours: 4, // 28h total since lastClinicalActionAt
  physioWithoutMedicFlagHours: 24,
} as const;

export const WARNING_SIGN_OPTIONS = [
  'head knock',
  'fainted',
  'cannot bear weight',
  'chest pain',
  'trouble breathing',
] as const;

export type WarningSignOption = (typeof WARNING_SIGN_OPTIONS)[number];

const AVAILABILITY_RANK: Record<AvailabilityStatus, number> = {
  Fit: 0,
  Restricted: 1,
  Unfit: 2,
};

export function availabilityRank(status: AvailabilityStatus): number {
  return AVAILABILITY_RANK[status];
}

export function moreRestrictiveAvailability(
  a: AvailabilityStatus,
  b: AvailabilityStatus
): AvailabilityStatus {
  return availabilityRank(a) >= availabilityRank(b) ? a : b;
}

export function hoursSince(isoFrom: string, isoTo: string): number {
  const fromMs = new Date(isoFrom).getTime();
  const toMs = new Date(isoTo).getTime();
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return 0;
  return (toMs - fromMs) / (1000 * 60 * 60);
}

export function isSessionSupervisorForRole(
  session: TrainingSession,
  userId: string,
  activeRole: Role
): boolean {
  if (activeRole === 'Admin' || activeRole === 'Athlete') return false;
  if (
    getSessionSupervisorIds(session).includes(userId) &&
    session.supervisorRole === activeRole
  ) {
    return true;
  }
  return Boolean(
    session.substitutes?.some((sub) => sub.userId === userId && sub.role === activeRole)
  );
}

export interface ReportPermissions {
  canReport: boolean;
  canChooseRestricted: boolean;
  reason?: string;
}

export function getReportPermissions(
  athleteId: string,
  activeUserId: string,
  activeRole: Role,
  rosters: Roster[],
  sessions: TrainingSession[],
  contextSession?: TrainingSession
): ReportPermissions {
  if (activeRole === 'Admin' || activeRole === 'Athlete') {
    return {
      canReport: false,
      canChooseRestricted: false,
      reason: `${activeRole} cannot file availability reports.`,
    };
  }

  if (activeRole === 'Medic' || activeRole === 'Physiotherapist') {
    if (contextSession) {
      const rec = contextSession.attendance[athleteId];
      if (!contextSession.athleteIds.includes(athleteId) || rec?.addedInError) {
        return {
          canReport: false,
          canChooseRestricted: false,
          reason: 'Athlete is not active in this session.',
        };
      }
    }
    return {
      canReport: true,
      canChooseRestricted: true,
    };
  }

  // Non-clinical staff: check session supervision first if contextSession provided
  if (contextSession) {
    const rec = contextSession.attendance[athleteId];
    const inSession = contextSession.athleteIds.includes(athleteId) && !rec?.addedInError;
    if (!inSession) {
      return {
        canReport: false,
        canChooseRestricted: false,
        reason: 'Athlete is not active in this session.',
      };
    }
    if (isSessionSupervisorForRole(contextSession, activeUserId, activeRole)) {
      return {
        canReport: true,
        canChooseRestricted: false,
      };
    }
  }

  // Roster Coach or Team Manager (for athletes in their own roster, from roster, profile, or session list)
  if (activeRole === 'Coach') {
    const inOwnRoster = rosters.some(
      (r) => r.coachIds.includes(activeUserId) && r.athleteIds.includes(athleteId)
    );
    if (inOwnRoster) {
      return { canReport: true, canChooseRestricted: false };
    }
  }

  if (activeRole === 'Team Manager') {
    const inOwnRoster = rosters.some(
      (r) => r.teamManagerIds.includes(activeUserId) && r.athleteIds.includes(athleteId)
    );
    if (inOwnRoster) {
      return { canReport: true, canChooseRestricted: false };
    }
  }

  // Check if contextSession was omitted (e.g. direct helper check) and no roster match
  void sessions;
  return {
    canReport: false,
    canChooseRestricted: false,
    reason: 'You can only report athletes in your own roster or a session you supervise.',
  };
}

export function canClearOtherUnfit(
  athlete: Athlete,
  activeUserId: string,
  activeRole: Role,
  rosters: Roster[],
  sessions: TrainingSession[]
): boolean {
  if (!athlete.otherAvailability) return false;
  if (activeRole === 'Medic' || activeRole === 'Admin') return true;
  const orig = athlete.otherAvailability;
  if (orig.reportedById !== activeUserId || orig.reportedByRole !== activeRole) {
    return false;
  }
  const sourceSess = orig.sourceSessionId
    ? sessions.find((s) => s.id === orig.sourceSessionId)
    : undefined;
  const perm = getReportPermissions(
    athlete.id,
    activeUserId,
    activeRole,
    rosters,
    sessions,
    sourceSess
  );
  if (perm.canReport) return true;
  // Also allow if still supervising any session that includes this athlete
  return sessions.some(
    (s) =>
      s.athleteIds.includes(athlete.id) &&
      !s.attendance[athlete.id]?.addedInError &&
      isSessionSupervisorForRole(s, activeUserId, activeRole)
  );
}

export function isInCaseCareTeam(
  c: MedicalCase,
  userId: string,
  role: Role
): boolean {
  if (role === 'Medic') return true;
  if (role === 'Physiotherapist') {
    return (
      c.assignedPhysioId === userId ||
      Boolean(c.careTeamPhysioIds?.includes(userId))
    );
  }
  return false;
}

export function hasCaseOwner(c: MedicalCase): boolean {
  return Boolean(c.assignedMedicId || c.assignedPhysioId);
}

export function getCaseDisplayStage(c: MedicalCase): string {
  if (c.status === 'Awaiting review' && !hasCaseOwner(c)) {
    return 'Unclaimed';
  }
  return c.status;
}

export function isCaseOpen(c: MedicalCase): boolean {
  return c.status !== 'Closed' && !c.reportedInError;
}

export function isCaseMedicNeeded(c: MedicalCase, demoClock: string): boolean {
  if (!isCaseOpen(c)) return false;
  if (c.assignedMedicId) return false;
  if (
    c.priority === 'Urgent' ||
    c.reasonCategory === 'Illness' ||
    Boolean(c.isHeadKnock) ||
    c.warningSigns?.includes('head knock')
  ) {
    return true;
  }
  if (c.assignedPhysioId) {
    return hoursSince(c.reportedAt, demoClock) >= DEMO_THRESHOLDS.physioWithoutMedicFlagHours;
  }
  return false;
}

export function isCaseReviewOverdue(c: MedicalCase, today: string): boolean {
  if (!isCaseOpen(c)) return false;
  return Boolean(c.nextReviewDate && c.nextReviewDate < today);
}

export function getInactionAlerts(c: MedicalCase, demoClock: string): {
  unclaimedAlertAdmin: boolean;
  ownerInactionAlert: boolean;
  adminEscalationAlert: boolean;
  ageHours: number;
  inactionHours: number;
} {
  const ageHours = Math.max(0, hoursSince(c.reportedAt, demoClock));
  const actionRef = c.lastClinicalActionAt || c.reportedAt;
  const inactionHours = Math.max(0, hoursSince(actionRef, demoClock));

  if (!isCaseOpen(c)) {
    return {
      unclaimedAlertAdmin: false,
      ownerInactionAlert: false,
      adminEscalationAlert: false,
      ageHours,
      inactionHours,
    };
  }

  const unclaimed = c.status === 'Awaiting review' && !hasCaseOwner(c);
  const unclaimedAlertAdmin =
    unclaimed &&
    (c.priority === 'Urgent' || ageHours >= DEMO_THRESHOLDS.unclaimedAdminAlertHours);

  const ownedAndActive = hasCaseOwner(c) && (c.status === 'Under assessment' || c.status === 'Under treatment');
  const ownerInactionAlert =
    ownedAndActive && inactionHours >= DEMO_THRESHOLDS.ownerNoActionAlertHours;
  const adminEscalationAlert =
    ownedAndActive &&
    inactionHours >=
      DEMO_THRESHOLDS.ownerNoActionAlertHours + DEMO_THRESHOLDS.adminEscalationAfterHours;

  return {
    unclaimedAlertAdmin,
    ownerInactionAlert,
    adminEscalationAlert,
    ageHours,
    inactionHours,
  };
}

export function canPhysioModifyLimits(
  c: MedicalCase,
  nextAvailability: AvailabilityStatus,
  nextLimits?: CaseLimits
): { allowed: boolean; reason?: string } {
  const currentAvail: AvailabilityStatus =
    c.caseAvailability ??
    (c.status === 'Monitoring' || c.status === 'Closed'
      ? 'Fit'
      : c.limits
      ? 'Restricted'
      : 'Unfit');

  if (nextAvailability === 'Fit') {
    return {
      allowed: false,
      reason: 'Only a Medic can set Fit on an injury or illness case.',
    };
  }

  if (!c.medicalHold) {
    return { allowed: true };
  }

  // Medical hold is ON: Physio cannot ease availability (Unfit -> Restricted)
  if (currentAvail === 'Unfit' && nextAvailability === 'Restricted') {
    return {
      allowed: false,
      reason: 'Medical hold is active. Only a Medic can lift Medical hold or ease availability.',
    };
  }

  // Medical hold is ON: Physio cannot ease limits (add permitted, remove notAllowed, or enable competition)
  if (nextLimits && c.limits) {
    const prevPerm = new Set(c.limits.permittedActivities);
    const addedPermitted = nextLimits.permittedActivities.some((p) => !prevPerm.has(p));
    if (addedPermitted) {
      return {
        allowed: false,
        reason: 'Medical hold is active. You cannot add permitted activities.',
      };
    }
    const nextNotAllowed = new Set(nextLimits.notAllowedActivities);
    const removedNotAllowed = c.limits.notAllowedActivities.some((n) => !nextNotAllowed.has(n));
    if (removedNotAllowed) {
      return {
        allowed: false,
        reason: 'Medical hold is active. You cannot remove not-allowed activities.',
      };
    }
    if (!c.limits.competitionAllowed && nextLimits.competitionAllowed) {
      return {
        allowed: false,
        reason: 'Medical hold is active. You cannot enable competition.',
      };
    }
  }

  return { allowed: true };
}

export function getCaseEffectiveAvailability(c: MedicalCase): AvailabilityStatus {
  if (!isCaseOpen(c)) return 'Fit';
  if (c.status === 'Monitoring') return 'Fit';
  if (c.caseAvailability) return c.caseAvailability;
  if (c.returnPlan) {
    const st = c.returnPlan.stages.find(
      (s) => s.stageNumber === c.returnPlan!.currentStageNumber
    );
    if (st) return st.mappedAvailability;
  }
  if (c.limits && c.limits.permittedActivities.length > 0) return 'Restricted';
  if (c.canTrainToday === 'With limits') return 'Restricted';
  if (c.canTrainToday === 'Yes') return 'Fit';
  return 'Unfit';
}

export function computeEffectiveAthleteState(
  athleteId: string,
  cases: MedicalCase[],
  otherAvailability?: Athlete['otherAvailability']
): {
  availability: AvailabilityStatus;
  permittedActivities: string[];
  notAllowedActivities: string[];
  competitionAllowed?: boolean;
  coachInstruction?: string;
  nextReviewDate?: string;
  estimateStart?: string;
  estimateEnd?: string;
  primaryCase?: MedicalCase;
  hasMedicalUnfit: boolean;
  hasOpenMedicalCase: boolean;
} {
  const openCases = cases.filter((c) => c.athleteId === athleteId && isCaseOpen(c));

  let maxMedicalAvail: AvailabilityStatus = 'Fit';
  let hasMedicalUnfit = false;

  const ranked = openCases
    .map((c) => ({ c, avail: getCaseEffectiveAvailability(c) }))
    .sort((a, b) => {
      const diff = availabilityRank(b.avail) - availabilityRank(a.avail);
      if (diff !== 0) return diff;
      return b.c.reportedAt.localeCompare(a.c.reportedAt);
    });

  for (const item of ranked) {
    maxMedicalAvail = moreRestrictiveAvailability(maxMedicalAvail, item.avail);
    if (item.avail === 'Unfit') hasMedicalUnfit = true;
  }

  let effectiveAvail = maxMedicalAvail;
  if (otherAvailability) {
    effectiveAvail = moreRestrictiveAvailability(effectiveAvail, 'Unfit');
  }

  const primaryCase = ranked[0]?.c;

  // Aggregate limits cleanly when Restricted
  const restrictedCases = ranked
    .filter((r) => r.avail === 'Restricted')
    .map((r) => r.c);

  let permittedActivities: string[] = [];
  let notAllowedActivities: string[] = [];
  let competitionAllowed: boolean | undefined = undefined;
  let coachInstruction: string | undefined = undefined;

  if (effectiveAvail === 'Restricted' && restrictedCases.length > 0) {
    const primaryLimits = restrictedCases[0].limits;
    if (primaryLimits) {
      permittedActivities = [...primaryLimits.permittedActivities];
      notAllowedActivities = [...primaryLimits.notAllowedActivities];
      competitionAllowed = restrictedCases.every(
        (c) => c.limits?.competitionAllowed ?? false
      );
      coachInstruction = restrictedCases
        .map((c) => c.limits?.coachInstruction)
        .filter(Boolean)
        .join(' · ');
    } else if (restrictedCases[0].returnPlan) {
      const st = restrictedCases[0].returnPlan.stages.find(
        (s) => s.stageNumber === restrictedCases[0].returnPlan!.currentStageNumber
      );
      if (st) {
        permittedActivities = [...st.permittedActivities];
        competitionAllowed = st.competitionAllowed;
      }
    }
  }

  const reviewDates = openCases
    .map((c) => c.nextReviewDate || c.followUpDate)
    .filter((d): d is string => Boolean(d))
    .sort();
  const nextReviewDate = reviewDates[0];

  const estimateCase =
    ranked.find((r) => r.c.estimateStart || r.c.estimateEnd)?.c ?? primaryCase;

  return {
    availability: effectiveAvail,
    permittedActivities,
    notAllowedActivities,
    competitionAllowed,
    coachInstruction,
    nextReviewDate,
    estimateStart: estimateCase?.estimateStart,
    estimateEnd: estimateCase?.estimateEnd,
    primaryCase,
    hasMedicalUnfit,
    hasOpenMedicalCase: openCases.length > 0,
  };
}

export function formatOneLineAthleteStatus(
  athlete: Athlete,
  cases: MedicalCase[],
  today: string
): {
  line: string;
  stageLabel?: string;
  reviewLabel?: string;
  isOverdue: boolean;
  primaryCase?: MedicalCase;
  hasLimits: boolean;
} {
  const openCases = cases
    .filter((c) => c.athleteId === athlete.id && isCaseOpen(c))
    .sort((a, b) => {
      const diff =
        availabilityRank(getCaseEffectiveAvailability(b)) -
        availabilityRank(getCaseEffectiveAvailability(a));
      if (diff !== 0) return diff;
      return b.reportedAt.localeCompare(a.reportedAt);
    });

  const primaryCase = openCases[0];
  const nextReview =
    athlete.nextReviewDate || primaryCase?.nextReviewDate || primaryCase?.followUpDate;
  const isOverdue = Boolean(
    openCases.some((c) => isCaseReviewOverdue(c, today)) ||
      (athlete.availability !== 'Fit' && nextReview && nextReview < today)
  );

  const stageLabel = primaryCase
    ? getCaseDisplayStage(primaryCase)
    : athlete.otherAvailability
    ? 'Non-medical'
    : undefined;

  const reviewLabel = nextReview ? `Review ${formatDateCompact(nextReview)}` : undefined;

  const parts: string[] = [athlete.availability];
  if (stageLabel && (athlete.availability !== 'Fit' || primaryCase?.status === 'Monitoring')) {
    parts.push(stageLabel);
  }
  if (reviewLabel && (athlete.availability !== 'Fit' || primaryCase?.status === 'Monitoring')) {
    parts.push(reviewLabel);
  }

  const hasLimits =
    athlete.availability === 'Restricted' ||
    Boolean(
      primaryCase?.limits &&
        (primaryCase.limits.permittedActivities.length > 0 ||
          primaryCase.limits.notAllowedActivities.length > 0 ||
          primaryCase.limits.coachInstruction)
    );

  return {
    line: parts.join(' · '),
    stageLabel,
    reviewLabel,
    isOverdue,
    primaryCase,
    hasLimits,
  };
}

function collapseDateRanges(sortedDates: string[]): string {
  if (sortedDates.length === 0) return '';
  const uniq = Array.from(new Set(sortedDates)).sort();
  const ranges: string[] = [];
  let start = uniq[0];
  let prev = uniq[0];

  for (let i = 1; i < uniq.length; i++) {
    const cur = uniq[i];
    if (addDays(prev, 1) === cur) {
      prev = cur;
    } else {
      ranges.push(
        start === prev
          ? formatDateCompact(start)
          : `${formatDateCompact(start)}–${formatDateCompact(prev)}`
      );
      start = cur;
      prev = cur;
    }
  }
  ranges.push(
    start === prev
      ? formatDateCompact(start)
      : `${formatDateCompact(start)}–${formatDateCompact(prev)}`
  );
  return ranges.join(', ');
}

export function getAthleteWeekAvailabilityBands(
  athlete: Athlete,
  cases: MedicalCase[],
  sessions: TrainingSession[],
  demoClock: string,
  weekStart: string,
  weekEnd: string
): { unfitLabel: string | null; restrictedLabel: string | null } {
  const { date: today } = parseClock(demoClock);
  const cappedEnd = weekEnd < today ? weekEnd : today;
  if (cappedEnd < weekStart) {
    return { unfitLabel: null, restrictedLabel: null };
  }

  const unfitDates = new Set<string>();
  const restrictedDates = new Set<string>();

  const athCases = cases.filter((c) => c.athleteId === athlete.id && !c.reportedInError);

  // Iterate each day in [weekStart, cappedEnd]
  let cur = weekStart;
  while (cur <= cappedEnd) {
    let dayUnfit = false;
    let dayRestricted = false;

    for (const c of athCases) {
      const startD = c.occurredAt.slice(0, 10) || c.reportedAt.slice(0, 10);
      const endD = c.closedAt ? c.closedAt.slice(0, 10) : today;
      if (cur >= startD && cur <= endD) {
        const eff = getCaseEffectiveAvailability(c);
        if (c.status === 'Closed') {
          // Historical closed case during that week
          if (c.canTrainToday === 'No') dayUnfit = true;
          else if (c.canTrainToday === 'With limits') dayRestricted = true;
        } else if (eff === 'Unfit') {
          dayUnfit = true;
        } else if (eff === 'Restricted') {
          dayRestricted = true;
        }
      }
    }

    if (athlete.otherAvailability) {
      const oStart = athlete.otherAvailability.occurredAt.slice(0, 10);
      if (cur >= oStart && cur <= today) {
        dayUnfit = true;
      }
    }

    if (dayUnfit) unfitDates.add(cur);
    else if (dayRestricted) restrictedDates.add(cur);

    cur = addDays(cur, 1);
  }

  // Also inspect session availabilitySnapshots & Unfit attendance in [weekStart, weekEnd]
  for (const s of sessions) {
    if (s.date < weekStart || s.date > weekEnd) continue;
    if (!s.athleteIds.includes(athlete.id)) continue;
    const snap = s.availabilitySnapshot?.[athlete.id]?.status;
    const att = s.attendance?.[athlete.id]?.status;
    if (snap === 'Unfit' || att === 'Unfit') {
      unfitDates.add(s.date);
      restrictedDates.delete(s.date);
    } else if (snap === 'Restricted' && !unfitDates.has(s.date)) {
      restrictedDates.add(s.date);
    }
  }

  const unfitSorted = Array.from(unfitDates).sort();
  const restrictedSorted = Array.from(restrictedDates)
    .filter((d) => !unfitDates.has(d))
    .sort();

  return {
    unfitLabel: unfitSorted.length > 0 ? `Unfit: ${collapseDateRanges(unfitSorted)}` : null,
    restrictedLabel:
      restrictedSorted.length > 0 ? `Restricted: ${collapseDateRanges(restrictedSorted)}` : null,
  };
}

export function formatCaseStageBadgeLabel(status: CaseStatus, hasOwner: boolean): string {
  if (status === 'Awaiting review' && !hasOwner) return 'Unclaimed';
  return status;
}

export const BODY_AREAS_FINE: readonly BodyAreaFine[] = [
  'Head',
  'Neck',
  'Shoulder',
  'Upper arm',
  'Elbow',
  'Forearm',
  'Wrist',
  'Hand',
  'Chest',
  'Upper back',
  'Lower back or pelvis',
  'Abdomen',
  'Hip or groin',
  'Thigh',
  'Knee',
  'Lower leg',
  'Ankle',
  'Foot',
  'Unspecified',
] as const;

export const BODY_SIDES: readonly BodySide[] = ['Left', 'Right', 'Both', 'Midline'] as const;

export const INJURY_TYPES: readonly InjuryType[] = [
  'Muscle',
  'Tendon',
  'Joint or ligament',
  'Fracture',
  'Bone stress',
  'Cartilage',
  'Brain or spinal cord',
  'Nerve',
  'Bruise',
  'Skin wound',
  'Other',
  'Not yet known',
] as const;

export const PROBLEM_HISTORIES: readonly ProblemHistory[] = [
  'New',
  'Repeat after full recovery',
  'Flare-up before full recovery',
  'Related later problem',
  'Unknown',
] as const;

export const ILLNESS_BODY_SYSTEMS: readonly IllnessBodySystem[] = [
  'Cardiovascular',
  'Skin',
  'Dental',
  'Hormonal',
  'Digestive',
  'Urinary or genital',
  'Blood',
  'Musculoskeletal',
  'Neurological',
  'Eye',
  'Ear',
  'Mental health',
  'Respiratory',
  'Heat or temperature',
  'Multiple',
  'Unknown',
] as const;

export const ILLNESS_LIKELY_CAUSES: readonly IllnessLikelyCause[] = [
  'Allergic',
  'Environmental',
  'Immune or inflammatory',
  'Infection',
  'Growth or tumour',
  'Metabolic or nutrition',
  'Clotting or bleeding',
  'Long-term condition',
  'Developmental',
  'Drug or poisoning',
  'Multiple',
  'Not yet known',
] as const;

export const PAIRED_BODY_AREAS: ReadonlySet<BodyAreaFine> = new Set([
  'Shoulder',
  'Upper arm',
  'Elbow',
  'Forearm',
  'Wrist',
  'Hand',
  'Hip or groin',
  'Thigh',
  'Knee',
  'Lower leg',
  'Ankle',
  'Foot',
]);

export function isPairedBodyArea(area?: BodyAreaFine): boolean {
  return Boolean(area && PAIRED_BODY_AREAS.has(area));
}

export function mapFineBodyAreaToLegacy(area: BodyAreaFine): BodyArea {
  switch (area) {
    case 'Head':
    case 'Neck':
      return 'Head / Neck';
    case 'Shoulder':
      return 'Shoulder';
    case 'Upper arm':
    case 'Elbow':
    case 'Forearm':
      return 'Elbow / Forearm';
    case 'Wrist':
    case 'Hand':
      return 'Wrist / Hand';
    case 'Chest':
    case 'Upper back':
      return 'Upper Back / Chest';
    case 'Lower back or pelvis':
    case 'Abdomen':
      return 'Lower Back / Core';
    case 'Hip or groin':
      return 'Hip / Groin';
    case 'Thigh':
      return 'Thigh / Hamstring';
    case 'Knee':
      return 'Knee';
    case 'Lower leg':
      return 'Lower Leg / Calf';
    case 'Ankle':
    case 'Foot':
      return 'Ankle / Foot';
    default:
      return 'Lower Back / Core';
  }
}

export function getCaseFileStatus(c: MedicalCase): CaseFileStatus {
  if (!c.caseFile) return 'Not started';
  return c.caseFile.status;
}

export function canCreateOrEditCaseFile(
  c: MedicalCase,
  activeUserId: string,
  activeRole: Role
): boolean {
  if (c.reportedInError) return false;
  if (!hasCaseOwner(c)) return false;
  return isInCaseCareTeam(c, activeUserId, activeRole);
}

export function getActiveInjuries(c: MedicalCase): CaseInjuryItem[] {
  return (c.caseFile?.injuries ?? []).filter((inj) => !inj.removed);
}

export function getPrimaryInjury(c: MedicalCase): CaseInjuryItem | undefined {
  const active = getActiveInjuries(c);
  return active.find((inj) => inj.isPrimary) ?? active[0];
}

export function getCasePrimaryAreaLabel(c: MedicalCase): string {
  if (c.caseFile?.status === 'Created' || c.caseFile?.status === 'Draft') {
    if (c.caseFile.problemType === 'Illness') {
      return c.caseFile.illness?.bodySystem
        ? `Illness · ${c.caseFile.illness.bodySystem}`
        : 'Illness';
    }
    const primary = getPrimaryInjury(c);
    if (primary) {
      return `${primary.bodyArea} (${primary.side})`;
    }
  }
  if (c.reasonCategory === 'Illness') {
    return 'Illness';
  }
  return c.bodyArea ? `${c.bodyArea}${c.side ? ` (${c.side})` : ''}` : 'Unspecified';
}

export function isCaseFromPsychology(
  c: MedicalCase,
  sessions: TrainingSession[]
): boolean {
  if (c.reportedByRole === 'Psychologist') return true;
  return Boolean(
    c.reports?.some((rep) => {
      if (rep.sourceSessionIsPrivate) return true;
      if (!rep.sourceSessionId) return false;
      const sess = sessions.find((s) => s.id === rep.sourceSessionId);
      return Boolean(sess && isSessionPrivate(sess));
    })
  );
}

export function getVisibleEarlierCasesForClinician(
  athleteId: string,
  excludeCaseId: string,
  cases: MedicalCase[],
  sessions: TrainingSession[],
  activeRole: Role
): MedicalCase[] {
  return cases
    .filter((c) => {
      if (c.athleteId !== athleteId) return false;
      if (c.id === excludeCaseId) return false;
      if (c.reportedInError) return false;
      if (activeRole !== 'Psychologist' && isCaseFromPsychology(c, sessions)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
}

export function getVisibleLinkedSessionsForCase(
  c: MedicalCase,
  sessions: TrainingSession[],
  activeUser: UserPerson | undefined,
  activeRole: Role
): TrainingSession[] {
  const seen = new Set<string>();
  const list: TrainingSession[] = [];
  for (const rep of c.reports ?? []) {
    if (!rep.sourceSessionId || seen.has(rep.sourceSessionId)) continue;
    const sess = sessions.find((s) => s.id === rep.sourceSessionId);
    if (!sess) continue;
    if (isSessionPrivate(sess) && !canViewSessionDetails(sess, activeUser, activeRole)) {
      continue;
    }
    seen.add(sess.id);
    list.push(sess);
  }
  return list;
}

export function getCaseNextAction(
  c: MedicalCase,
  activeUserId: string,
  activeRole: Role,
  today: string
): {
  label: string;
  kind: 'claim' | 'create' | 'resume' | 'overdue' | 'confirm-diagnosis' | 'assess' | 'view-only';
} {
  if (c.reportedInError || c.status === 'Closed') {
    return { label: 'Open Case', kind: 'view-only' };
  }
  if (!hasCaseOwner(c)) {
    return { label: 'Claim', kind: 'claim' };
  }
  if (!isInCaseCareTeam(c, activeUserId, activeRole)) {
    return { label: 'Restricted', kind: 'view-only' };
  }
  const fileStatus = getCaseFileStatus(c);
  if (fileStatus === 'Not started') {
    return { label: 'Create case file', kind: 'create' };
  }
  if (fileStatus === 'Draft') {
    return { label: 'Resume draft', kind: 'resume' };
  }
  if (isCaseReviewOverdue(c, today)) {
    return { label: 'Review overdue', kind: 'overdue' };
  }
  if (activeRole === 'Medic' && c.caseFile) {
    if (c.caseFile.problemType === 'Injury') {
      const primary = getPrimaryInjury(c);
      if (primary?.workingImpression && !primary.confirmedDiagnosis) {
        return { label: 'Medic: confirm diagnosis', kind: 'confirm-diagnosis' };
      }
    } else if (
      c.caseFile.problemType === 'Illness' &&
      c.caseFile.illness?.workingImpression &&
      !c.caseFile.illness.confirmedDiagnosis
    ) {
      return { label: 'Medic: confirm diagnosis', kind: 'confirm-diagnosis' };
    }
  }
  return { label: 'Add assessment', kind: 'assess' };
}

export interface TimeOutSummary {
  hasOnset: boolean;
  onsetDate?: string;
  totalDays: number;
  unfitDays: number;
  restrictedDays: number;
  statusNotRecordedDays: number;
  isSoFar: boolean;
  band: '0' | '1-7' | '8-28' | 'over 28';
  bandLabel: string;
}

export function calculateTimeOut(c: MedicalCase, today: string): TimeOutSummary {
  const fileOnset =
    c.caseFile?.problemType === 'Illness'
      ? c.caseFile.illness?.onsetDate
      : getPrimaryInjury(c)?.onsetDate;
  const onsetDate = fileOnset || (c.occurredAt ? c.occurredAt.slice(0, 10) : undefined);

  if (!onsetDate) {
    return {
      hasOnset: false,
      totalDays: 0,
      unfitDays: 0,
      restrictedDays: 0,
      statusNotRecordedDays: 0,
      isSoFar: isCaseOpen(c) && c.status !== 'Monitoring',
      band: '0',
      bandLabel: '0 days',
    };
  }

  const dayAfterOnset = addDays(onsetDate, 1);
  const reportedDate = c.reportedAt.slice(0, 10);

  // Determine if athlete is Fit again (Monitoring or Closed)
  const isFitAgain = c.status === 'Closed' || c.status === 'Monitoring';
  let fitDate: string | undefined;
  if (isFitAgain) {
    const fitAudit = [...c.audit]
      .reverse()
      .find(
        (a) =>
          (a.field === 'Availability' || a.field === 'Return Plan Stage') &&
          a.newValue.startsWith('Fit')
      );
    fitDate = fitAudit?.timestamp.slice(0, 10) ?? c.closedAt?.slice(0, 10) ?? today;
  }

  const endDay = isFitAgain && fitDate ? addDays(fitDate, -1) : today;
  const isSoFar = !isFitAgain;

  if (endDay < dayAfterOnset) {
    return {
      hasOnset: true,
      onsetDate,
      totalDays: 0,
      unfitDays: 0,
      restrictedDays: 0,
      statusNotRecordedDays: 0,
      isSoFar,
      band: '0',
      bandLabel: '0 days',
    };
  }

  // Build availability transition points sorted ascending by date
  const transitions: Array<{ date: string; status: AvailabilityStatus }> = [];
  const initialAvail: AvailabilityStatus =
    c.canTrainToday === 'With limits'
      ? 'Restricted'
      : c.canTrainToday === 'Yes'
      ? 'Fit'
      : c.caseAvailability ?? 'Unfit';
  transitions.push({ date: reportedDate, status: initialAvail });

  for (const a of c.audit) {
    if (a.field === 'Availability' || a.field === 'Return Plan Stage') {
      const d = a.timestamp.slice(0, 10);
      if (a.newValue.startsWith('Unfit')) transitions.push({ date: d, status: 'Unfit' });
      else if (a.newValue.startsWith('Restricted'))
        transitions.push({ date: d, status: 'Restricted' });
      else if (a.newValue.startsWith('Fit')) transitions.push({ date: d, status: 'Fit' });
    }
  }
  transitions.sort((a, b) => a.date.localeCompare(b.date));

  let unfitDays = 0;
  let restrictedDays = 0;
  let statusNotRecordedDays = 0;

  let cur = dayAfterOnset;
  let guard = 0;
  while (cur <= endDay && guard < 1000) {
    guard++;
    if (cur < reportedDate) {
      statusNotRecordedDays++;
    } else {
      let dayStatus: AvailabilityStatus | undefined;
      for (const t of transitions) {
        if (t.date <= cur) dayStatus = t.status;
      }
      if (!dayStatus) {
        dayStatus = getCaseEffectiveAvailability(c);
      }
      if (dayStatus === 'Unfit') unfitDays++;
      else if (dayStatus === 'Restricted') restrictedDays++;
    }
    cur = addDays(cur, 1);
  }

  const totalDays = unfitDays + restrictedDays;
  const band: TimeOutSummary['band'] =
    totalDays === 0 ? '0' : totalDays <= 7 ? '1-7' : totalDays <= 28 ? '8-28' : 'over 28';
  const bandLabel =
    band === '0'
      ? '0 days'
      : band === '1-7'
      ? '1–7 days'
      : band === '8-28'
      ? '8–28 days'
      : 'Over 28 days';

  return {
    hasOnset: true,
    onsetDate,
    totalDays,
    unfitDays,
    restrictedDays,
    statusNotRecordedDays,
    isSoFar,
    band,
    bandLabel,
  };
}

