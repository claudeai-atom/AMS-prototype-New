import type {
  Athlete,
  Programme,
  Role,
  Roster,
  SessionType,
  TrainingSession,
  UserPerson,
} from '../types/ams';
import { deriveSessionLifecycle, timeToMinutes } from './utils';

export const STAFF_ROLES: Role[] = [
  'Admin',
  'Coach',
  'S&C Coach',
  'Performance Analyst',
  'Biomechanist',
  'Nutritionist',
  'Medic',
  'Physiotherapist',
  'Psychologist',
  'Team Manager',
];

export function isStaffRole(role: Role): boolean {
  return role !== 'Athlete';
}

export function isPrivateSessionSpec(type: SessionType, _createdByRole?: Role): boolean {
  return type === 'Psychology';
}

export function isSessionPrivate(session: TrainingSession): boolean {
  return session.type === 'Psychology';
}

export function isRehabSession(session: TrainingSession): boolean {
  return (
    session.type === 'Recovery' &&
    (session.createdByRole === 'Medic' || session.createdByRole === 'Physiotherapist')
  );
}

export function isLoadCollectionAllowed(type: SessionType): boolean {
  return type !== 'Psychology' && type !== 'Meeting/Camp Admin';
}

export function isLoadCollectionSwitchable(type: SessionType): boolean {
  return type === 'Assessment/Testing' || type === 'Recovery';
}

export function getDefaultCollectLoad(type: SessionType): boolean {
  if (
    type === 'Training' ||
    type === 'Strength & Conditioning' ||
    type === 'Competition/Match' ||
    type === 'Assessment/Testing'
  ) {
    return true;
  }
  return false;
}

export function isSessionCollectingLoad(session: TrainingSession): boolean {
  if (!isLoadCollectionAllowed(session.type)) return false;
  if (!isLoadCollectionSwitchable(session.type)) return true;
  return session.collectLoad ?? getDefaultCollectLoad(session.type);
}

export function getEligibleSupervisorRoles(
  type: SessionType,
  _isPrivate?: boolean
): Role[] | null {
  if (type === 'Psychology') return ['Psychologist'];
  return null;
}

export function filterEligibleSupervisors(
  users: UserPerson[],
  type: SessionType,
  isPrivate: boolean
): UserPerson[] {
  const staff = users.filter((u) => u.roles.some((r) => isStaffRole(r)));
  const eligibleRoles = getEligibleSupervisorRoles(type, isPrivate);
  if (!eligibleRoles) return staff;
  return staff.filter((u) => u.roles.some((r) => eligibleRoles.includes(r)));
}

export function getPrimarySupervisorIds(session: TrainingSession): string[] {
  if (session.supervisorIds && session.supervisorIds.length > 0) {
    return session.supervisorIds;
  }
  return session.supervisorId ? [session.supervisorId] : [];
}

export function getSessionSupervisorIds(session: TrainingSession): string[] {
  const set = new Set<string>(getPrimarySupervisorIds(session));
  for (const sub of session.substitutes ?? []) {
    set.add(sub.userId);
  }
  return Array.from(set);
}

export function isSupervisorInRole(
  session: TrainingSession,
  userId: string,
  activeRole: Role
): boolean {
  const primaryIds = getPrimarySupervisorIds(session);
  if (primaryIds.includes(userId) && session.supervisorRole === activeRole) {
    return true;
  }
  return Boolean(
    session.substitutes?.some((sub) => sub.userId === userId && sub.role === activeRole)
  );
}

/**
 * Single shared privacy & access function for sessions.
 * Private sessions (Psychology only): visible ONLY to the session's assigned supervisors
 * (in Psychologist role) and the session's athletes. Everyone else (including Admin,
 * coaches, programme owner, and collaborators) gets false and sees ONLY "Unavailable",
 * athlete(s) and time.
 */
export function canViewSessionDetails(
  session: TrainingSession,
  activeUser: UserPerson | undefined,
  activeRole: Role
): boolean {
  if (!isSessionPrivate(session)) return true;
  if (!activeUser) return false;

  if (activeRole === 'Athlete') {
    return Boolean(
      activeUser.athleteId &&
        session.athleteIds.includes(activeUser.athleteId) &&
        !session.attendance[activeUser.athleteId]?.addedInError
    );
  }

  return isSupervisorInRole(session, activeUser.id, activeRole) && activeRole === 'Psychologist';
}

export function isAthleteActiveInSession(
  session: TrainingSession,
  athleteId: string
): boolean {
  return session.athleteIds.includes(athleteId) && !session.attendance[athleteId]?.addedInError;
}

export function getVisibleAthletesInSession(
  session: TrainingSession,
  allAthletes: Athlete[],
  activeUser: UserPerson | undefined,
  activeRole: Role
): Athlete[] {
  if (activeRole === 'Athlete') {
    const myAthId = activeUser?.athleteId;
    if (!myAthId) return [];
    // On private sessions, athletes NEVER see each other; Added-in-error rows are hidden from athletes
    if (isSessionPrivate(session)) {
      return allAthletes.filter(
        (a) => a.id === myAthId && isAthleteActiveInSession(session, a.id)
      );
    }
    return allAthletes.filter(
      (a) => session.athleteIds.includes(a.id) && !session.attendance[a.id]?.addedInError
    );
  }
  return allAthletes.filter((a) => session.athleteIds.includes(a.id));
}

export function canAssignPrivateSupervisor(
  session: TrainingSession,
  activeRole: Role
): boolean {
  return activeRole === 'Admin' && isSessionPrivate(session);
}

export function canMarkSessionAttendance(
  session: TrainingSession,
  activeUser: UserPerson | undefined,
  activeRole: Role,
  demoClock: string
): boolean {
  if (!activeUser || activeRole === 'Athlete') return false;
  const lc = deriveSessionLifecycle(session, demoClock);
  if (lc !== 'Ongoing' && lc !== 'Completed') return false;

  if (isSessionPrivate(session)) {
    return (
      canViewSessionDetails(session, activeUser, activeRole) &&
      isSupervisorInRole(session, activeUser.id, activeRole)
    );
  }

  if (activeRole === 'Admin') return true;
  return isSupervisorInRole(session, activeUser.id, activeRole);
}

export function canManageSessionOutcomeAndNotes(
  session: TrainingSession,
  activeUser: UserPerson | undefined,
  activeRole: Role
): boolean {
  if (!activeUser || activeRole === 'Athlete') return false;
  if (session.explicitState === 'Cancelled') return false;

  if (isSessionPrivate(session)) {
    return (
      canViewSessionDetails(session, activeUser, activeRole) &&
      isSupervisorInRole(session, activeUser.id, activeRole)
    );
  }

  if (activeRole === 'Admin') return true;
  return isSupervisorInRole(session, activeUser.id, activeRole);
}

export function canManageSessionLoad(
  session: TrainingSession,
  activeUser: UserPerson | undefined,
  activeRole: Role
): boolean {
  if (!activeUser || activeRole === 'Athlete') return false;
  if (!isSessionCollectingLoad(session)) return false;

  if (isRehabSession(session)) {
    return (
      (activeRole === 'Medic' || activeRole === 'Physiotherapist') &&
      isSupervisorInRole(session, activeUser.id, activeRole)
    );
  }

  if (activeRole === 'Admin') return true;
  return (
    (activeRole === 'Coach' || activeRole === 'S&C Coach') &&
    isSupervisorInRole(session, activeUser.id, activeRole)
  );
}

export function canEditOrCancelSession(
  session: TrainingSession,
  programme: Programme | undefined,
  activeUser: UserPerson | undefined,
  activeRole: Role,
  demoClock: string
): boolean {
  if (!activeUser || activeRole === 'Athlete') return false;
  const lc = deriveSessionLifecycle(session, demoClock);
  if (lc !== 'Upcoming') return false;

  if (isSessionPrivate(session)) {
    if (!canViewSessionDetails(session, activeUser, activeRole)) return false;
    const isSup = isSupervisorInRole(session, activeUser.id, activeRole);
    const isCreator =
      session.createdById === activeUser.id && session.createdByRole === activeRole;
    return isSup || isCreator;
  }

  if (activeRole === 'Admin') return true;
  const isOwner = Boolean(
    programme && programme.ownerId === activeUser.id && programme.ownerRole === activeRole
  );
  if (isOwner) return true;

  const isCreator =
    session.createdById === activeUser.id && session.createdByRole === activeRole;
  if (isCreator) {
    // Removed collaborators lose access; owner manages their kept sessions
    if (!programme) return true;
    return programme.collaboratorIds.includes(activeUser.id);
  }
  return false;
}

export function canAddSubstitute(
  session: TrainingSession,
  programme: Programme | undefined,
  activeUser: UserPerson | undefined,
  activeRole: Role,
  demoClock: string
): boolean {
  if (!activeUser || activeRole === 'Athlete') return false;
  const lc = deriveSessionLifecycle(session, demoClock);
  if (lc !== 'Ongoing' && lc !== 'Completed') return false;

  if (isSessionPrivate(session)) {
    if (activeRole === 'Admin') return true;
    return (
      canViewSessionDetails(session, activeUser, activeRole) &&
      isSupervisorInRole(session, activeUser.id, activeRole)
    );
  }

  if (activeRole === 'Admin') return true;
  if (programme && programme.ownerId === activeUser.id && programme.ownerRole === activeRole) {
    return true;
  }
  const isCreator =
    session.createdById === activeUser.id && session.createdByRole === activeRole;
  if (isCreator) {
    return !programme || programme.collaboratorIds.includes(activeUser.id);
  }
  return false;
}

export function getProgrammeAthleteIds(
  programme: Programme,
  rosters: Roster[]
): string[] {
  const set = new Set<string>(programme.individualAthleteIds);
  for (const rId of programme.rosterIds) {
    const r = rosters.find((x) => x.id === rId);
    if (r) {
      for (const aId of r.athleteIds) set.add(aId);
    }
  }
  return Array.from(set);
}

export function canViewProgramme(
  programme: Programme,
  rosters: Roster[],
  activeUser: UserPerson | undefined,
  activeRole: Role
): boolean {
  if (!activeUser) return false;

  if (programme.ownerRole === 'Psychologist') {
    if (activeRole === 'Athlete') {
      if (!activeUser.athleteId) return false;
      return getProgrammeAthleteIds(programme, rosters).includes(activeUser.athleteId);
    }
    const isOwner = programme.ownerId === activeUser.id && activeRole === 'Psychologist';
    const isCollaborator = programme.collaboratorIds.includes(activeUser.id);
    return isOwner || isCollaborator;
  }

  if (activeRole === 'Athlete') {
    if (!activeUser.athleteId) return false;
    return getProgrammeAthleteIds(programme, rosters).includes(activeUser.athleteId);
  }
  return true;
}

export function canEditProgramme(
  programme: Programme,
  activeUser: UserPerson | undefined,
  activeRole: Role
): boolean {
  if (!activeUser || activeRole === 'Athlete') return false;
  if (programme.ownerRole === 'Psychologist') {
    return programme.ownerId === activeUser.id && activeRole === 'Psychologist';
  }
  if (activeRole === 'Admin') return true;
  return programme.ownerId === activeUser.id && programme.ownerRole === activeRole;
}

export function canAddSessionToProgramme(
  programme: Programme,
  rosters: Roster[],
  activeUser: UserPerson | undefined,
  activeRole: Role
): boolean {
  if (!activeUser || activeRole === 'Athlete') return false;
  if (programme.status === 'Completed' || programme.status === 'Cancelled') return false;
  if (!canViewProgramme(programme, rosters, activeUser, activeRole)) return false;
  if (canEditProgramme(programme, activeUser, activeRole)) return true;
  return programme.collaboratorIds.includes(activeUser.id);
}

export function isCollaboratorOnlyInProgramme(
  programme: Programme,
  activeUser: UserPerson | undefined,
  activeRole: Role
): boolean {
  if (!activeUser) return false;
  if (canEditProgramme(programme, activeUser, activeRole)) return false;
  return programme.collaboratorIds.includes(activeUser.id);
}

export type StaffCalendarTab = 'assigned' | 'created' | 'involved' | 'organisation';

export function getStaffCalendarTabFlags(
  session: TrainingSession,
  programme: Programme | undefined,
  activeUserId: string,
  activeRole: Role
): {
  assigned: boolean;
  created: boolean;
  involved: boolean;
} {
  if (activeRole === 'Athlete') {
    return { assigned: false, created: false, involved: false };
  }
  const assigned = isSupervisorInRole(session, activeUserId, activeRole);
  const created =
    session.createdById === activeUserId && session.createdByRole === activeRole;
  const involved =
    !assigned &&
    !created &&
    Boolean(
      programme &&
        ((programme.ownerId === activeUserId && programme.ownerRole === activeRole) ||
          programme.collaboratorIds.includes(activeUserId))
    );

  return { assigned, created, involved };
}

export function getPublicSessions(sessions: TrainingSession[]): TrainingSession[] {
  return sessions.filter((s) => !isSessionPrivate(s));
}

export function getAuthorizedPrivateSessions(
  sessions: TrainingSession[],
  activeUser: UserPerson | undefined,
  activeRole: Role
): TrainingSession[] {
  return sessions.filter(
    (s) => isSessionPrivate(s) && canViewSessionDetails(s, activeUser, activeRole)
  );
}

export function countUnmarkedInSession(session: TrainingSession, demoClock: string): number {
  const lc = deriveSessionLifecycle(session, demoClock);
  if (lc === 'Cancelled' || lc === 'Upcoming' || session.outcome === 'Not Conducted') return 0;
  return session.athleteIds.filter((aId) => {
    const rec = session.attendance[aId];
    if (rec?.addedInError) return false;
    return (rec?.status ?? 'Not Marked') === 'Not Marked';
  }).length;
}

export function sessionsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return timeToMinutes(aStart) < timeToMinutes(bEnd) && timeToMinutes(aEnd) > timeToMinutes(bStart);
}

export function formatAthleteNamesCompact(
  athleteIds: string[],
  athletes: Athlete[],
  maxShow = 2
): string {
  const names = athleteIds
    .map((id) => athletes.find((a) => a.id === id)?.name)
    .filter((n): n is string => Boolean(n));
  if (names.length === 0) return 'Athlete';
  if (names.length <= maxShow) return names.join(', ');
  return `${names.slice(0, maxShow).join(', ')} +${names.length - maxShow}`;
}
