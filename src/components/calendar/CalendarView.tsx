import {
  Ban,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Lock,
  Search,
  Stethoscope,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  canAssignPrivateSupervisor,
  canEditOrCancelSession,
  canViewProgramme,
  canViewSessionDetails,
  countUnmarkedInSession,
  formatAthleteNamesCompact,
  getStaffCalendarTabFlags,
  isSessionPrivate,
  type StaffCalendarTab,
} from '../../lib/privacy';
import { isInCaseCareTeam } from '../../lib/caseRules';
import {
  addDays,
  cn,
  deriveSessionLifecycle,
  formatDateCompact,
  getDayOfWeekIndex,
  getWeekStartMonday,
  minutesToTime,
  parseClock,
  timeToMinutes,
} from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { SessionType, TrainingSession } from '../../types/ams';
import { ScheduleSessionModal } from '../sessions/ScheduleSessionModal';
import { Button } from '../ui/button';
import { SESSION_TYPE_COLORS } from '../ui/status-badge';
import { SessionDrawer } from './SessionDrawer';
import { TodayRail } from './TodayRail';

type CalendarMode = 'Day' | 'Work week' | 'Week' | 'Month' | 'Agenda';

const BASE_SESSION_TYPES: SessionType[] = [
  'Training',
  'Strength & Conditioning',
  'Recovery',
  'Competition/Match',
  'Assessment/Testing',
  'Meeting/Camp Admin',
];

const STAFF_TABS: Array<{ id: StaffCalendarTab; label: string }> = [
  { id: 'assigned', label: 'Assigned to me' },
  { id: 'created', label: 'Created by me' },
  { id: 'involved', label: 'Involved' },
  { id: 'organisation', label: 'Organisation' },
];

const START_HOUR = 6;
const END_HOUR = 21; // 06:00 to 21:00
const HOUR_HEIGHT = 48; // px per hour

interface PositionedSession {
  session: TrainingSession;
  col: number;
  totalCols: number;
  topPx: number;
  heightPx: number;
}

function layoutDaySessions(daySessions: TrainingSession[]): PositionedSession[] {
  const sorted = [...daySessions].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const items = sorted.map((s) => {
    const startM = Math.max(START_HOUR * 60, timeToMinutes(s.startTime));
    const endM = Math.min(END_HOUR * 60, Math.max(startM + 30, timeToMinutes(s.endTime)));
    return {
      session: s,
      startM,
      endM,
      col: 0,
      totalCols: 1,
    };
  });

  for (let i = 0; i < items.length; i++) {
    const overlapping = items.filter(
      (other) => other.startM < items[i].endM && other.endM > items[i].startM
    );
    const usedCols = new Set<number>();
    for (const o of overlapping) {
      if (o === items[i]) break;
      usedCols.add(o.col);
    }
    let col = 0;
    while (usedCols.has(col)) col++;
    items[i].col = col;
  }

  for (let i = 0; i < items.length; i++) {
    const overlapping = items.filter(
      (other) => other.startM < items[i].endM && other.endM > items[i].startM
    );
    const maxCol = Math.max(...overlapping.map((o) => o.col));
    for (const o of overlapping) {
      o.totalCols = Math.max(o.totalCols, maxCol + 1);
    }
  }

  return items.map((it) => ({
    session: it.session,
    col: it.col,
    totalCols: it.totalCols,
    topPx: ((it.startM - START_HOUR * 60) / 60) * HOUR_HEIGHT,
    heightPx: Math.max(28, ((it.endM - it.startM) / 60) * HOUR_HEIGHT),
  }));
}

export function CalendarView() {
  const {
    demoClock,
    activeRole,
    activeUserId,
    users,
    sessions,
    rosters,
    venues,
    programmes,
    athletes,
    cases,
    openProgramme,
    openCase,
  } = useAmsStore();

  const { date: todayDate, minutes: nowMinutes } = parseClock(demoClock);
  const activeUser = users.find((u) => u.id === activeUserId)!;

  const [mode, setMode] = useState<CalendarMode>('Work week');
  const [anchorDate, setAnchorDate] = useState<string>(todayDate);
  const [staffTab, setStaffTab] = useState<StaffCalendarTab>('assigned');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRosters, setSelectedRosters] = useState<string[]>([]);
  const [selectedVenues, setSelectedVenues] = useState<string[]>([]);
  const [selectedProgrammes, setSelectedProgrammes] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<SessionType[]>([]);
  const [phasesExpanded, setPhasesExpanded] = useState(true);

  const [drawerSessionId, setDrawerSessionId] = useState<string | null>(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [prefillSlot, setPrefillSlot] = useState<{
    date: string;
    startTime: string;
    endTime: string;
  } | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<{
    session: TrainingSession;
    newDate: string;
    newStartTime: string;
    newEndTime: string;
  } | null>(null);

  const [dragSlot, setDragSlot] = useState<{
    date: string;
    startHour: number;
    endHour: number;
  } | null>(null);
  const [draggingSession, setDraggingSession] = useState<TrainingSession | null>(null);

  const isAthlete = activeRole === 'Athlete';
  const canSchedule = !isAthlete;
  const isClinical = activeRole === 'Medic' || activeRole === 'Physiotherapist';

  const filterSessionTypes: SessionType[] = useMemo(() => {
    if (activeRole === 'Psychologist') return [...BASE_SESSION_TYPES, 'Psychology'];
    return BASE_SESSION_TYPES;
  }, [activeRole]);

  const visibleProgrammes = useMemo(
    () => programmes.filter((p) => canViewProgramme(p, rosters, activeUser, activeRole)),
    [programmes, rosters, activeUser, activeRole]
  );

  const visibleDates = useMemo(() => {
    if (mode === 'Day') return [anchorDate];
    if (mode === 'Work week') {
      const mon = getWeekStartMonday(anchorDate);
      return [0, 1, 2, 3, 4, 5].map((i) => addDays(mon, i));
    }
    if (mode === 'Week') {
      const mon = getWeekStartMonday(anchorDate);
      return [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(mon, i));
    }
    const [y, m] = anchorDate.split('-').map(Number);
    const first = `${y}-${String(m).padStart(2, '0')}-01`;
    const firstDow = getDayOfWeekIndex(first);
    const gridStart = addDays(first, firstDow === 0 ? -6 : 1 - firstDow);
    return Array.from({ length: 35 }, (_, i) => addDays(gridStart, i));
  }, [mode, anchorDate]);

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      const prog = programmes.find((p) => p.id === s.programmeId);
      const canSeeDetails = canViewSessionDetails(s, activeUser, activeRole);

      if (isAthlete) {
        if (
          !activeUser.athleteId ||
          !s.athleteIds.includes(activeUser.athleteId) ||
          s.attendance[activeUser.athleteId]?.addedInError
        ) {
          return false;
        }
      } else {
        const flags = getStaffCalendarTabFlags(s, prog, activeUserId, activeRole);
        if (staffTab === 'assigned' && !flags.assigned) return false;
        if (staffTab === 'created' && !flags.created) return false;
        if (staffTab === 'involved' && !flags.involved) return false;
        // 'organisation' includes all sessions (private unauthorized rendered locked)
      }

      // Never allow filters on hidden metadata to expose locked private sessions
      if (!canSeeDetails) {
        if (
          selectedRosters.length > 0 ||
          selectedVenues.length > 0 ||
          selectedProgrammes.length > 0 ||
          selectedTypes.length > 0
        ) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const athText = formatAthleteNamesCompact(s.athleteIds, athletes, 10).toLowerCase();
          if (!'unavailable'.includes(q) && !athText.includes(q)) return false;
        }
        return true;
      }

      if (selectedRosters.length > 0 && !selectedRosters.includes(s.rosterId)) return false;
      if (selectedVenues.length > 0 && !selectedVenues.includes(s.venueId)) return false;
      if (selectedProgrammes.length > 0 && !selectedProgrammes.includes(s.programmeId)) {
        return false;
      }
      if (selectedTypes.length > 0 && !selectedTypes.includes(s.type)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const rName = (
          rosters.find((r) => r.id === s.rosterId)?.name ??
          s.rosterNameSnapshot ??
          ''
        ).toLowerCase();
        const vName = venues.find((v) => v.id === s.venueId)?.name.toLowerCase() ?? '';
        const athText = formatAthleteNamesCompact(s.athleteIds, athletes, 10).toLowerCase();
        if (
          !s.title.toLowerCase().includes(q) &&
          !rName.includes(q) &&
          !vName.includes(q) &&
          !athText.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    sessions,
    programmes,
    activeUser,
    activeRole,
    isAthlete,
    staffTab,
    activeUserId,
    selectedRosters,
    selectedVenues,
    selectedProgrammes,
    selectedTypes,
    searchQuery,
    rosters,
    venues,
    athletes,
  ]);

  // Shared venue detection map (exclude private sessions so hidden venues are never leaked)
  const sharedVenueIds = useMemo(() => {
    const shared = new Set<string>();
    const visibleForVenue = sessions.filter((s) => !isSessionPrivate(s));
    for (let i = 0; i < visibleForVenue.length; i++) {
      const a = visibleForVenue[i];
      if (a.explicitState === 'Cancelled' || a.outcome === 'Not Conducted') continue;
      for (let j = i + 1; j < visibleForVenue.length; j++) {
        const b = visibleForVenue[j];
        if (b.explicitState === 'Cancelled' || b.outcome === 'Not Conducted') continue;
        if (a.date === b.date && a.venueId === b.venueId) {
          if (a.startTime < b.endTime && a.endTime > b.startTime) {
            shared.add(a.id);
            shared.add(b.id);
          }
        }
      }
    }
    return shared;
  }, [sessions]);

  const overlayEventsByDate = useMemo(() => {
    const map = new Map<string, Array<{ id: string; caseId: string; label: string; kind: string }>>();
    for (const c of cases) {
      if (c.status === 'Closed' || c.reportedInError) continue;
      if (isAthlete && c.athleteId !== activeUser.athleteId) continue;
      if (!isClinical && !isAthlete) continue;
      if (isClinical && !isInCaseCareTeam(c, activeUserId, activeRole)) continue;
      const ath = athletes.find((a) => a.id === c.athleteId);
      const reviewDate = c.nextReviewDate || c.followUpDate;
      if (reviewDate) {
        const arr = map.get(reviewDate) ?? [];
        arr.push({
          id: `fu-${c.id}`,
          caseId: c.id,
          label: isAthlete ? 'Follow-up check' : `Follow-up: ${ath?.name ?? 'Athlete'}`,
          kind: 'Follow-up',
        });
        map.set(reviewDate, arr);
      }
      if (c.returnPlan?.reviewDate) {
        const arr = map.get(c.returnPlan.reviewDate) ?? [];
        arr.push({
          id: `rp-${c.id}`,
          caseId: c.id,
          label: isAthlete
            ? `Return Plan Stage ${c.returnPlan.currentStageNumber} review`
            : `RP Review (Stg ${c.returnPlan.currentStageNumber}): ${ath?.name ?? 'Athlete'}`,
          kind: 'Return Plan Review',
        });
        map.set(c.returnPlan.reviewDate, arr);
      }
    }
    return map;
  }, [cases, isAthlete, isClinical, activeUser.athleteId, activeUserId, activeRole, athletes]);

  const navigateStep = (dir: -1 | 1) => {
    if (mode === 'Day') setAnchorDate(addDays(anchorDate, dir));
    else if (mode === 'Work week' || mode === 'Week') setAnchorDate(addDays(anchorDate, dir * 7));
    else setAnchorDate(addDays(anchorDate, dir * 28));
  };

  const toggleItem = <T extends string>(arr: T[], setArr: (v: T[]) => void, item: T) => {
    setArr(arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item]);
  };

  const miniMonthDates = useMemo(() => {
    const [y, m] = anchorDate.split('-').map(Number);
    const first = `${y}-${String(m).padStart(2, '0')}-01`;
    const firstDow = getDayOfWeekIndex(first);
    const start = addDays(first, firstDow === 0 ? -6 : 1 - firstDow);
    return Array.from({ length: 35 }, (_, i) => addDays(start, i));
  }, [anchorDate]);

  const nowLineTopPx =
    nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60
      ? ((nowMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT
      : null;

  const activeMonthLabel = useMemo(() => {
    const [y, m] = anchorDate.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }, [anchorDate]);

  const openSessionClick = (session: TrainingSession) => {
    const canSee = canViewSessionDetails(session, activeUser, activeRole);
    const canAssign = canAssignPrivateSupervisor(session, activeRole);
    if (!canSee && !canAssign) return; // Locked private session cannot be opened
    setDrawerSessionId(session.id);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[210px_1fr_270px] items-start">
        {/* Left Filter & Mini-Month Column */}
        <aside className="hidden lg:block space-y-4 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {activeMonthLabel}
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  onClick={() => setAnchorDate(addDays(anchorDate, -28))}
                  className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setAnchorDate(addDays(anchorDate, 28))}
                  className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 text-center text-[10px] font-medium text-slate-400 mb-1">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                <div key={i}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] font-mono tabular-nums">
              {miniMonthDates.map((d) => {
                const isToday = d === todayDate;
                const isSelected = d === anchorDate;
                const sameMonth = d.slice(0, 7) === anchorDate.slice(0, 7);
                return (
                  <button
                    key={d}
                    onClick={() => setAnchorDate(d)}
                    className={cn(
                      'h-6 w-6 mx-auto rounded-md flex items-center justify-center cursor-pointer',
                      isToday && 'bg-indigo-600 text-white font-semibold',
                      !isToday &&
                        isSelected &&
                        'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200',
                      !isToday &&
                        !isSelected &&
                        (sameMonth
                          ? 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                          : 'text-slate-400')
                    )}
                  >
                    {Number(d.slice(8, 10))}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-3 dark:border-slate-800">
            {!isAthlete && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Roster
                </div>
                {rosters.map((r) => (
                  <label
                    key={r.id}
                    className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedRosters.includes(r.id)}
                      onChange={() => toggleItem(selectedRosters, setSelectedRosters, r.id)}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span className="truncate">{r.name}</span>
                  </label>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Venue
              </div>
              {venues.map((v) => (
                <label
                  key={v.id}
                  className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedVenues.includes(v.id)}
                    onChange={() => toggleItem(selectedVenues, setSelectedVenues, v.id)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span className="truncate">{v.name}</span>
                </label>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Programme
              </div>
              {visibleProgrammes.map((p) => (
                <label
                  key={p.id}
                  className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedProgrammes.includes(p.id)}
                    onChange={() => toggleItem(selectedProgrammes, setSelectedProgrammes, p.id)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span className="truncate">{p.name}</span>
                </label>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Session Type
              </div>
              {filterSessionTypes.map((t) => (
                <label
                  key={t}
                  className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedTypes.includes(t)}
                    onChange={() => toggleItem(selectedTypes, setSelectedTypes, t)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span className={cn('h-2 w-2 rounded-full shrink-0', SESSION_TYPE_COLORS[t].dot)} />
                  <span className="truncate">{t}</span>
                </label>
              ))}
            </div>
          </div>
        </aside>

        {/* Center Main Calendar Grid */}
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
          {/* Staff Session View Tabs */}
          {!isAthlete && (
            <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50/70 px-4 py-2 dark:border-slate-800 dark:bg-slate-800/40">
              {STAFF_TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setStaffTab(t.id)}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                    staffTab === t.id
                      ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-900 dark:text-indigo-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setAnchorDate(todayDate)}>
                Today
              </Button>
              <div className="flex items-center">
                <button
                  onClick={() => navigateStep(-1)}
                  className="rounded-md p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Previous"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  onClick={() => navigateStep(1)}
                  className="rounded-md p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Next"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {activeMonthLabel}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter sessions..."
                  className="h-8 w-36 sm:w-44 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {(['Day', 'Work week', 'Week', 'Month', 'Agenda'] as CalendarMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={cn(
                      'rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer',
                      mode === m
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {canSchedule && (
                <Button
                  size="sm"
                  onClick={() => {
                    setRescheduleTarget(null);
                    setPrefillSlot({ date: anchorDate, startTime: '10:00', endTime: '11:30' });
                    setScheduleModalOpen(true);
                  }}
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Schedule
                </Button>
              )}
            </div>
          </div>

          {/* Collapsible Programme Phase Bands */}
          {!isAthlete && (
            <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-2 dark:border-slate-800 dark:bg-slate-800/30">
              <button
                onClick={() => setPhasesExpanded((x) => !x)}
                className="flex w-full items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
              >
                <span>
                  Programme Phase Bands (
                  {visibleProgrammes.filter((p) => p.status !== 'Completed' && p.status !== 'Cancelled').length} active)
                </span>
                {phasesExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {phasesExpanded && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {visibleProgrammes
                    .filter((p) => p.status !== 'Completed' && p.status !== 'Cancelled')
                    .map((p) => {
                      const currentPhase =
                        p.phases.find((ph) => anchorDate >= ph.startDate && anchorDate <= ph.endDate) ??
                        p.phases[0];
                      return (
                        <button
                          key={p.id}
                          onClick={() => openProgramme(p.id)}
                          className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-left text-xs hover:bg-indigo-100/70 dark:border-indigo-800/70 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 cursor-pointer"
                        >
                          <span className="font-semibold text-indigo-900 dark:text-indigo-200">
                            {p.name}
                          </span>
                          {currentPhase && (
                            <span className="text-[11px] text-indigo-700 dark:text-indigo-300">
                              · {currentPhase.name} ({currentPhase.startDate.slice(5)}–{currentPhase.endDate.slice(5)})
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* Calendar Views */}
          {mode === 'Agenda' ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleDates.slice(0, 14).map((d) => {
                const dayList = filteredSessions
                  .filter((s) => s.date === d)
                  .sort((a, b) => a.startTime.localeCompare(b.startTime));
                const overlays = overlayEventsByDate.get(d) ?? [];
                if (dayList.length === 0 && overlays.length === 0) return null;
                return (
                  <div key={d} className="p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>{formatDateCompact(d)}</span>
                      <span className="font-mono text-slate-400">{d}</span>
                      {d === todayDate && (
                        <span className="text-indigo-600 dark:text-indigo-400">· Today</span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {dayList.map((s) => {
                        const canSee = canViewSessionDetails(s, activeUser, activeRole);
                        const canAssign = canAssignPrivateSupervisor(s, activeRole);
                        if (!canSee) {
                          const athSummary = formatAthleteNamesCompact(s.athleteIds, athletes);
                          return (
                            <div
                              key={s.id}
                              onClick={canAssign ? () => openSessionClick(s) : undefined}
                              className={cn(
                                'flex w-full items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-left text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300',
                                canAssign && 'cursor-pointer hover:bg-slate-200/70'
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                                <div className="min-w-0">
                                  <div className="font-semibold">Unavailable</div>
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {athSummary}
                                    {canAssign ? ' · Needs supervisor assignment' : ''}
                                  </div>
                                </div>
                              </div>
                              <span className="font-mono tabular-nums shrink-0">
                                {s.startTime}–{s.endTime}
                              </span>
                            </div>
                          );
                        }

                        const lc = deriveSessionLifecycle(s, demoClock);
                        const venue = venues.find((v) => v.id === s.venueId);
                        const roster = rosters.find((r) => r.id === s.rosterId);
                        const prog = programmes.find((p) => p.id === s.programmeId);
                        const flags = getStaffCalendarTabFlags(s, prog, activeUserId, activeRole);
                        const unmarked = countUnmarkedInSession(s, demoClock);

                        return (
                          <button
                            key={s.id}
                            onClick={() => openSessionClick(s)}
                            className={cn(
                              'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-xs transition-colors hover:brightness-95 cursor-pointer',
                              SESSION_TYPE_COLORS[s.type].block,
                              s.outcome === 'Not Conducted' && 'hatched-not-conducted',
                              lc === 'Cancelled' && 'opacity-70'
                            )}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {isSessionPrivate(s) && <Lock className="h-3 w-3 shrink-0" />}
                                <span className={cn('font-semibold truncate', lc === 'Cancelled' && 'line-through')}>
                                  {s.title}
                                </span>
                                {!isAthlete && flags.assigned && flags.created && (
                                  <span className="rounded bg-white/70 px-1.5 py-0.5 text-[10px] font-medium dark:bg-slate-900/60">
                                    Assigned + Created
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] opacity-80">
                                {roster?.name ?? s.rosterNameSnapshot ?? formatAthleteNamesCompact(s.athleteIds, athletes)} · {venue?.name}
                                {sharedVenueIds.has(s.id) ? ' · Shared venue' : ''}
                                {unmarked > 0 ? ` · ${unmarked} unmarked` : ''}
                              </div>
                            </div>
                            <span className="font-mono tabular-nums shrink-0">
                              {s.startTime}–{s.endTime}
                            </span>
                          </button>
                        );
                      })}
                      {overlays.map((ov) => (
                        <button
                          key={ov.id}
                          onClick={() => (isClinical ? openCase(ov.caseId) : undefined)}
                          className="flex w-full items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-1.5 text-xs text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-300 cursor-pointer"
                        >
                          <Stethoscope className="h-3.5 w-3.5" />
                          <span>{ov.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : mode === 'Month' ? (
            <div className="grid grid-cols-7 border-t border-slate-100 dark:border-slate-800">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div
                  key={d}
                  className="border-b border-r border-slate-100 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  {d}
                </div>
              ))}
              {visibleDates.map((d) => {
                const dayList = filteredSessions.filter((s) => s.date === d);
                const overlays = overlayEventsByDate.get(d) ?? [];
                return (
                  <div
                    key={d}
                    className={cn(
                      'min-h-[104px] border-b border-r border-slate-100 p-1.5 text-xs dark:border-slate-800',
                      d === todayDate && 'bg-indigo-50/30 dark:bg-indigo-950/20'
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span
                        className={
                          d === todayDate
                            ? 'font-bold text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-500'
                        }
                      >
                        {Number(d.slice(8, 10))}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {dayList.slice(0, 3).map((s) => {
                        const canSee = canViewSessionDetails(s, activeUser, activeRole);
                        const canAssign = canAssignPrivateSupervisor(s, activeRole);
                        if (!canSee) {
                          return (
                            <div
                              key={s.id}
                              onClick={canAssign ? () => openSessionClick(s) : undefined}
                              className={cn(
                                'flex items-center gap-1 w-full truncate rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-left text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
                                canAssign && 'cursor-pointer'
                              )}
                            >
                              <Lock className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">
                                {s.startTime} Unavailable · {formatAthleteNamesCompact(s.athleteIds, athletes, 1)}
                              </span>
                            </div>
                          );
                        }
                        return (
                          <button
                            key={s.id}
                            onClick={() => openSessionClick(s)}
                            className={cn(
                              'block w-full truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-medium cursor-pointer',
                              SESSION_TYPE_COLORS[s.type].block,
                              deriveSessionLifecycle(s, demoClock) === 'Cancelled' &&
                                'line-through opacity-60'
                            )}
                          >
                            {s.startTime} {s.title}
                          </button>
                        );
                      })}
                      {overlays.slice(0, 1).map((ov) => (
                        <div
                          key={ov.id}
                          className="truncate rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
                        >
                          {ov.label}
                        </div>
                      ))}
                      {dayList.length > 3 && (
                        <div className="text-[10px] text-slate-400">+{dayList.length - 3} more</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Day / Work week / Week Time Grid (06:00 - 21:00) */
            <div className="overflow-x-auto">
              <div className="min-w-[640px]">
                {/* Day Headers */}
                <div
                  className="grid border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/40"
                  style={{ gridTemplateColumns: `56px repeat(${visibleDates.length}, minmax(0, 1fr))` }}
                >
                  <div className="p-2 text-[10px] font-mono text-slate-400">IST</div>
                  {visibleDates.map((d) => {
                    const isToday = d === todayDate;
                    const overlays = overlayEventsByDate.get(d) ?? [];
                    return (
                      <div
                        key={d}
                        className={cn(
                          'border-l border-slate-200 px-2 py-2 text-xs dark:border-slate-800',
                          isToday && 'bg-indigo-50/50 dark:bg-indigo-950/30'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={cn(
                              'font-semibold',
                              isToday && 'text-indigo-600 dark:text-indigo-400'
                            )}
                          >
                            {formatDateCompact(d)}
                          </span>
                          {isToday && (
                            <span className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400">
                              Today
                            </span>
                          )}
                        </div>
                        {overlays.length > 0 && (
                          <div className="mt-1 space-y-0.5">
                            {overlays.map((ov) => (
                              <button
                                key={ov.id}
                                onClick={() => (isClinical ? openCase(ov.caseId) : undefined)}
                                className="flex w-full items-center gap-1 truncate rounded bg-indigo-100/80 px-1.5 py-0.5 text-[10px] font-medium text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200 cursor-pointer"
                              >
                                <Stethoscope className="h-2.5 w-2.5 shrink-0" />
                                <span className="truncate">{ov.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Time Rows */}
                <div
                  className="relative grid select-none"
                  style={{ gridTemplateColumns: `56px repeat(${visibleDates.length}, minmax(0, 1fr))` }}
                  onMouseUp={() => {
                    if (dragSlot && canSchedule) {
                      const sH = Math.min(dragSlot.startHour, dragSlot.endHour);
                      const eH = Math.max(dragSlot.startHour, dragSlot.endHour) + 1;
                      setRescheduleTarget(null);
                      setPrefillSlot({
                        date: dragSlot.date,
                        startTime: minutesToTime(sH * 60),
                        endTime: minutesToTime(eH * 60),
                      });
                      setScheduleModalOpen(true);
                    }
                    setDragSlot(null);
                  }}
                >
                  {/* Hour Labels */}
                  <div className="relative" style={{ height: (END_HOUR - START_HOUR) * HOUR_HEIGHT }}>
                    {Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i).map((hr) => (
                      <div
                        key={hr}
                        className="border-b border-slate-100 pr-2 text-right font-mono text-[10px] text-slate-400 tabular-nums dark:border-slate-800/70"
                        style={{ height: HOUR_HEIGHT }}
                      >
                        <span className="-top-2 relative">{String(hr).padStart(2, '0')}:00</span>
                      </div>
                    ))}
                  </div>

                  {/* Day Columns */}
                  {visibleDates.map((d) => {
                    const positioned = layoutDaySessions(filteredSessions.filter((s) => s.date === d));
                    const isToday = d === todayDate;
                    return (
                      <div
                        key={d}
                        className={cn(
                          'relative border-l border-slate-200 dark:border-slate-800',
                          isToday && 'bg-indigo-50/15 dark:bg-indigo-950/10'
                        )}
                        style={{ height: (END_HOUR - START_HOUR) * HOUR_HEIGHT }}
                      >
                        {Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i).map(
                          (hr) => {
                            const isDragSelected =
                              dragSlot &&
                              dragSlot.date === d &&
                              hr >= Math.min(dragSlot.startHour, dragSlot.endHour) &&
                              hr <= Math.max(dragSlot.startHour, dragSlot.endHour);
                            return (
                              <div
                                key={hr}
                                onMouseDown={() => {
                                  if (!canSchedule) return;
                                  setDragSlot({ date: d, startHour: hr, endHour: hr });
                                }}
                                onMouseEnter={() => {
                                  if (!canSchedule || !dragSlot || dragSlot.date !== d) return;
                                  setDragSlot({ ...dragSlot, endHour: hr });
                                }}
                                onDragOver={(e) => {
                                  if (canSchedule && draggingSession) e.preventDefault();
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  if (!canSchedule || !draggingSession) return;
                                  const dur =
                                    timeToMinutes(draggingSession.endTime) -
                                    timeToMinutes(draggingSession.startTime);
                                  const newStart = minutesToTime(hr * 60);
                                  const newEnd = minutesToTime(hr * 60 + dur);
                                  setPrefillSlot(null);
                                  setRescheduleTarget({
                                    session: draggingSession,
                                    newDate: d,
                                    newStartTime: newStart,
                                    newEndTime: newEnd,
                                  });
                                  setScheduleModalOpen(true);
                                  setDraggingSession(null);
                                }}
                                className={cn(
                                  'border-b border-slate-100 dark:border-slate-800/70 transition-colors',
                                  canSchedule && 'hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20',
                                  isDragSelected && 'bg-indigo-100/70 dark:bg-indigo-900/40'
                                )}
                                style={{ height: HOUR_HEIGHT }}
                              />
                            );
                          }
                        )}

                        {isToday && nowLineTopPx !== null && (
                          <div
                            className="pointer-events-none absolute left-0 right-0 z-20 flex items-center"
                            style={{ top: nowLineTopPx }}
                          >
                            <span className="h-2 w-2 -ml-1 rounded-full bg-rose-600" />
                            <div className="h-[1.5px] flex-1 bg-rose-600" />
                          </div>
                        )}

                        {positioned.map(({ session, col, totalCols, topPx, heightPx }) => {
                          const canSee = canViewSessionDetails(session, activeUser, activeRole);
                          const canAssign = canAssignPrivateSupervisor(session, activeRole);

                          if (!canSee) {
                            const athSummary = formatAthleteNamesCompact(session.athleteIds, athletes, 1);
                            return (
                              <div
                                key={session.id}
                                onClick={
                                  canAssign
                                    ? (e) => {
                                        e.stopPropagation();
                                        openSessionClick(session);
                                      }
                                    : undefined
                                }
                                style={{
                                  top: topPx + 1,
                                  height: heightPx - 2,
                                  left: `calc(${(col / totalCols) * 100}% + 2px)`,
                                  width: `calc(${(1 / totalCols) * 100}% - 4px)`,
                                }}
                                className={cn(
                                  'absolute z-10 overflow-hidden rounded-lg border border-slate-300 bg-slate-100 px-2 py-1 text-left text-[11px] leading-tight text-slate-700 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-300',
                                  canAssign ? 'cursor-pointer hover:bg-slate-200/80' : 'cursor-default'
                                )}
                              >
                                <div className="flex items-center gap-1 font-semibold truncate">
                                  <Lock className="h-3 w-3 shrink-0 text-slate-500" />
                                  <span className="truncate">Unavailable</span>
                                </div>
                                <div className="truncate text-[10px] text-slate-500 font-mono tabular-nums">
                                  {session.startTime}–{session.endTime} · {athSummary}
                                </div>
                                {canAssign && heightPx >= 44 && (
                                  <div className="mt-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-400 truncate">
                                    Assign supervisor
                                  </div>
                                )}
                              </div>
                            );
                          }

                          const lc = deriveSessionLifecycle(session, demoClock);
                          const prog = programmes.find((p) => p.id === session.programmeId);
                          const flags = getStaffCalendarTabFlags(
                            session,
                            prog,
                            activeUserId,
                            activeRole
                          );
                          const isShared = sharedVenueIds.has(session.id);
                          const unmarked = countUnmarkedInSession(session, demoClock);
                          const restrictedOrUnfit = session.athleteIds.filter((aid) => {
                            const ath = athletes.find((a) => a.id === aid);
                            return (
                              ath && (ath.availability === 'Restricted' || ath.availability === 'Unfit')
                            );
                          }).length;
                          const venue = venues.find((v) => v.id === session.venueId);
                          const isDraggable = canEditOrCancelSession(
                            session,
                            prog,
                            activeUser,
                            activeRole,
                            demoClock
                          );

                          return (
                            <div
                              key={session.id}
                              draggable={isDraggable}
                              onDragStart={() => {
                                if (isDraggable) setDraggingSession(session);
                              }}
                              onDragEnd={() => setDraggingSession(null)}
                              onClick={(e) => {
                                e.stopPropagation();
                                openSessionClick(session);
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  openSessionClick(session);
                                }
                              }}
                              style={{
                                top: topPx + 1,
                                height: heightPx - 2,
                                left: `calc(${(col / totalCols) * 100}% + 2px)`,
                                width: `calc(${(1 / totalCols) * 100}% - 4px)`,
                              }}
                              className={cn(
                                'absolute z-10 overflow-hidden rounded-lg border px-2 py-1 text-left text-[11px] leading-tight transition-shadow hover:shadow-sm cursor-pointer',
                                SESSION_TYPE_COLORS[session.type].block,
                                lc === 'Ongoing' && 'ring-1 ring-indigo-500',
                                lc === 'Completed' && 'opacity-75',
                                lc === 'Cancelled' && 'opacity-60',
                                session.outcome === 'Not Conducted' && 'hatched-not-conducted'
                              )}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={cn(
                                    'font-semibold truncate flex items-center gap-1',
                                    lc === 'Cancelled' && 'line-through'
                                  )}
                                >
                                  {isSessionPrivate(session) && <Lock className="h-2.5 w-2.5 shrink-0" />}
                                  <span className="truncate">{session.title}</span>
                                </span>
                                {lc === 'Ongoing' && (
                                  <span
                                    className="h-2 w-2 rounded-full bg-indigo-600 animate-pulse shrink-0"
                                    title="Ongoing"
                                  />
                                )}
                                {lc === 'Completed' && session.outcome !== 'Not Conducted' && (
                                  <Check className="h-3 w-3 shrink-0 opacity-75" />
                                )}
                                {session.outcome === 'Not Conducted' && (
                                  <Ban className="h-3 w-3 shrink-0 opacity-75" />
                                )}
                              </div>
                              <div className="truncate text-[10px] opacity-80 font-mono tabular-nums">
                                {session.startTime}–{session.endTime} · {venue?.name}
                              </div>
                              {heightPx >= 46 && (
                                <div className="mt-0.5 flex flex-wrap gap-x-1.5 text-[10px] font-medium opacity-90">
                                  {!isAthlete && flags.assigned && flags.created && (
                                    <span className="rounded bg-white/70 px-1 text-[9px] dark:bg-slate-900/60">
                                      Assigned · Created
                                    </span>
                                  )}
                                  {isShared && (
                                    <span className="text-amber-800 dark:text-amber-300">Shared venue</span>
                                  )}
                                  {unmarked > 0 && (
                                    <span className="text-rose-700 dark:text-rose-300">
                                      {unmarked} unmarked
                                    </span>
                                  )}
                                  {!isAthlete && restrictedOrUnfit > 0 && (
                                    <span>{restrictedOrUnfit} mod/unfit</span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {canSchedule && (
            <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-400">
              Tip: Click-drag empty hourly slots to schedule a new session, or drag an editable Upcoming session to reschedule.
            </div>
          )}
        </section>

        {/* Right-Hand Today Rail */}
        <aside>
          <TodayRail />
        </aside>
      </div>

      <SessionDrawer sessionId={drawerSessionId} onClose={() => setDrawerSessionId(null)} />

      {scheduleModalOpen && (
        <ScheduleSessionModal
          open={scheduleModalOpen}
          onOpenChange={setScheduleModalOpen}
          initialDate={prefillSlot?.date}
          initialStartTime={prefillSlot?.startTime}
          initialEndTime={prefillSlot?.endTime}
          rescheduleTarget={rescheduleTarget}
        />
      )}
    </div>
  );
}
