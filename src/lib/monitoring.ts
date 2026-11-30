import type {
  Athlete,
  AttendanceStatus,
  HooperEntry,
  ReadinessStatus,
  SessionType,
  TrainingSession,
} from '../types/ams';
import { isSessionCollectingLoad, isSessionPrivate } from './privacy';
import {
  addDays,
  deriveSessionLifecycle,
  diffDays,
  formatDateCompact,
  formatDurationMins,
  getWeekStartMonday,
  parseClock,
} from './utils';

export const EXCUSED_ATTENDANCE: AttendanceStatus[] = [
  'Holiday',
  'In-Competition',
  'In-Recovery',
  'In S&C',
  'Approved Leave',
  'Unfit',
];

export const MISSED_ATTENDANCE: AttendanceStatus[] = ['Absent', 'Leave'];

export interface AttendanceMetrics {
  present: number;
  excused: number;
  missed: number;
  notMarked: number;
  attendancePct: number | null;
  engagementPct: number | null;
}

export function computeAttendanceMetrics(statuses: AttendanceStatus[]): AttendanceMetrics {
  let present = 0;
  let excused = 0;
  let missed = 0;
  let notMarked = 0;

  for (const s of statuses) {
    if (s === 'Present') present++;
    else if (EXCUSED_ATTENDANCE.includes(s)) excused++;
    else if (MISSED_ATTENDANCE.includes(s)) missed++;
    else notMarked++;
  }

  const attDenom = present + missed;
  const engDenom = present + excused + missed;

  return {
    present,
    excused,
    missed,
    notMarked,
    attendancePct: attDenom > 0 ? Math.round((present / attDenom) * 100) : null,
    engagementPct: engDenom > 0 ? Math.round(((present + excused) / engDenom) * 100) : null,
  };
}

export function hooperIndex(entry: Pick<HooperEntry, 'sleep' | 'stress' | 'fatigue' | 'soreness'>): number {
  return entry.sleep + entry.stress + entry.fatigue + entry.soreness;
}

export interface MonitoringRuleResult {
  code: 'W1' | 'W2' | 'W3' | 'L1' | 'L2' | 'L3' | 'D1' | 'D2' | 'D3';
  group: 'W' | 'L' | 'D';
  label: string;
  detail: string;
}

export interface AthleteMonitoringSummary {
  athleteId: string;
  todayEntry: HooperEntry | null;
  todayIndex: number | null;
  baselineMean: number | null;
  baselineSd: number | null;
  baselineCount: number;
  baselineLabel: string;
  deltaVsBaseline: number | null;
  sparkline14d: Array<{ date: string; index: number | null }>;
  weeklyLoad: number;
  prevWeeklyLoad: number;
  chronicWeeklyAvg: number;
  acwr: number | null;
  rpeCompletionPct: number;
  loadIncomplete: boolean;
  inReturnPeriod: boolean;
  returnPeriodDay: number | null;
  statusVsBaseline: ReadinessStatus;
  rulesFired: MonitoringRuleResult[];
  notLoggedYetBeforeCutoff: boolean;
}

export function isDateInReturnPeriod(athlete: Athlete, dateStr: string): boolean {
  if (!athlete.returnPeriodStartDate) return false;
  const days = athlete.returnPeriodDays ?? 28;
  const diff = diffDays(athlete.returnPeriodStartDate, dateStr);
  return diff >= 0 && diff < days;
}

export function computeAthleteMonitoring(
  athlete: Athlete,
  allHooper: HooperEntry[],
  allSessions: TrainingSession[],
  demoClock: string,
  unfitDatesByAthlete?: Set<string>
): AthleteMonitoringSummary {
  const { date: today, time: nowTime } = parseClock(demoClock);
  const athleteEntries = allHooper
    .filter((h) => h.athleteId === athlete.id && h.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));

  const byDate = new Map<string, HooperEntry>();
  for (const e of athleteEntries) {
    byDate.set(e.date, e);
  }

  const todayEntry = byDate.get(today) ?? null;
  const todayIndex = todayEntry ? hooperIndex(todayEntry) : null;

  // Baseline = last 28 days before today (excluding today, Unfit days, and Return period days)
  const baselineStart = addDays(today, -28);
  const validBaselineValues: number[] = [];
  for (const e of athleteEntries) {
    if (e.date >= baselineStart && e.date < today) {
      if (isDateInReturnPeriod(athlete, e.date)) continue;
      if (unfitDatesByAthlete?.has(e.date)) continue;
      validBaselineValues.push(hooperIndex(e));
    }
  }

  const baselineCount = validBaselineValues.length;
  let baselineMean: number | null = null;
  let baselineSd: number | null = null;
  let baselineLabel = 'Building baseline';

  if (baselineCount >= 10) {
    const sum = validBaselineValues.reduce((acc, v) => acc + v, 0);
    baselineMean = sum / baselineCount;
    const variance =
      validBaselineValues.reduce((acc, v) => acc + Math.pow(v - baselineMean!, 2), 0) /
      baselineCount;
    baselineSd = Math.sqrt(variance);
    baselineLabel = `${baselineMean.toFixed(1)} ± ${baselineSd.toFixed(1)}`;
  }

  const deltaVsBaseline =
    todayIndex !== null && baselineMean !== null
      ? Number((todayIndex - baselineMean).toFixed(1))
      : null;

  // 14-day sparkline ending today
  const sparkline14d: Array<{ date: string; index: number | null }> = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDays(today, -i);
    const e = byDate.get(d);
    sparkline14d.push({ date: d, index: e ? hooperIndex(e) : null });
  }

  // Compute load metrics (last 28 days up to today)
  const loadStart28 = addDays(today, -27);
  const loadStart14 = addDays(today, -13);
  const loadStart7 = addDays(today, -6);
  const prevWeekStart = addDays(today, -13);
  const prevWeekEnd = addDays(today, -7);

  let weeklyLoad = 0;
  let prevWeeklyLoad = 0;
  let total28Load = 0;
  let presentCount14 = 0;
  let rpeFilled14 = 0;
  let earliestSessionDate: string | null = null;

  for (const sess of allSessions) {
    if (isSessionPrivate(sess) || !isSessionCollectingLoad(sess)) continue;
    if (sess.date > today) continue;
    if (sess.explicitState === 'Cancelled' || sess.outcome === 'Not Conducted') continue;
    const rec = sess.attendance[athlete.id];
    if (!rec || rec.addedInError) continue;

    if (!earliestSessionDate || sess.date < earliestSessionDate) {
      earliestSessionDate = sess.date;
    }

    if (rec.status === 'Present') {
      const mins = rec.minutesOverride ?? formatDurationMins(sess.startTime, sess.endTime);
      const load = rec.rpe ? rec.rpe * mins : 0;

      if (sess.date >= loadStart14 && sess.date <= today) {
        presentCount14++;
        if (typeof rec.rpe === 'number') rpeFilled14++;
      }

      if (sess.date >= loadStart28 && sess.date <= today) {
        total28Load += load;
      }
      if (sess.date >= loadStart7 && sess.date <= today) {
        weeklyLoad += load;
      }
      if (sess.date >= prevWeekStart && sess.date <= prevWeekEnd) {
        prevWeeklyLoad += load;
      }
    }
  }

  const chronicWeeklyAvg = Math.round(total28Load / 4);
  const rpeCompletionPct =
    presentCount14 > 0 ? Math.round((rpeFilled14 / presentCount14) * 100) : 0;
  const daysOfData = earliestSessionDate ? diffDays(earliestSessionDate, today) + 1 : 0;
  const loadIncomplete = rpeCompletionPct < 70 || daysOfData < 14 || chronicWeeklyAvg === 0;
  const acwr =
    !loadIncomplete && chronicWeeklyAvg > 0
      ? Number((weeklyLoad / chronicWeeklyAvg).toFixed(2))
      : null;

  const inReturnPeriod = isDateInReturnPeriod(athlete, today);
  const returnPeriodDay =
    inReturnPeriod && athlete.returnPeriodStartDate
      ? diffDays(athlete.returnPeriodStartDate, today) + 1
      : null;

  // Evaluate rules
  const rulesFired: MonitoringRuleResult[] = [];
  let notLoggedYetBeforeCutoff = false;

  // D rules
  if (baselineCount < 10) {
    rulesFired.push({
      code: 'D3',
      group: 'D',
      label: 'Building baseline',
      detail: `${baselineCount}/10 baseline entries recorded in last 28 days`,
    });
  }

  if (!todayEntry) {
    // Check last 3 days (today, today-1, today-2)
    const d1 = byDate.get(addDays(today, -1));
    const d2 = byDate.get(addDays(today, -2));
    if (!d1 && !d2) {
      rulesFired.push({
        code: 'D2',
        group: 'D',
        label: 'No entry 3+ days',
        detail: 'No morning check logged for 3 or more consecutive days',
      });
    } else if (nowTime >= '10:00') {
      rulesFired.push({
        code: 'D1',
        group: 'D',
        label: 'Not logged by 10:00',
        detail: `Morning check not submitted by 10:00 cut-off (current time ${nowTime})`,
      });
    } else {
      notLoggedYetBeforeCutoff = true;
    }
  }

  // W rules (only if todayEntry and baselineMean !== null)
  if (todayEntry && todayIndex !== null && baselineMean !== null) {
    const threshold =
      baselineSd !== null && baselineSd > 0 ? baselineMean + baselineSd : baselineMean + 3;
    if (todayIndex >= threshold) {
      rulesFired.push({
        code: 'W1',
        group: 'W',
        label: 'Index ≥ 1 SD above baseline',
        detail: `Hooper ${todayIndex} vs baseline ${baselineMean.toFixed(1)} (threshold ${threshold.toFixed(1)})`,
      });
    }

    const highItems: string[] = [];
    if (todayEntry.sleep >= 6) highItems.push(`Sleep ${todayEntry.sleep}/7`);
    if (todayEntry.stress >= 6) highItems.push(`Stress ${todayEntry.stress}/7`);
    if (todayEntry.fatigue >= 6) highItems.push(`Fatigue ${todayEntry.fatigue}/7`);
    if (todayEntry.soreness >= 6) highItems.push(`Soreness ${todayEntry.soreness}/7`);
    if (highItems.length > 0) {
      rulesFired.push({
        code: 'W2',
        group: 'W',
        label: 'Item rated 6 or 7',
        detail: `High score reported: ${highItems.join(', ')}`,
      });
    }

    // W3: above baseline 3 consecutive days ending today
    const y1 = byDate.get(addDays(today, -1));
    const y2 = byDate.get(addDays(today, -2));
    if (
      y1 &&
      y2 &&
      todayIndex > baselineMean &&
      hooperIndex(y1) > baselineMean &&
      hooperIndex(y2) > baselineMean
    ) {
      rulesFired.push({
        code: 'W3',
        group: 'W',
        label: 'Above baseline 3+ days',
        detail: `3 consecutive days above ${baselineMean.toFixed(1)} (${hooperIndex(y2)} → ${hooperIndex(y1)} → ${todayIndex})`,
      });
    }
  }

  // L rules (suppressed if loadIncomplete)
  if (!loadIncomplete) {
    if (
      prevWeeklyLoad > 0 &&
      weeklyLoad >= prevWeeklyLoad * 1.3 &&
      weeklyLoad > chronicWeeklyAvg
    ) {
      rulesFired.push({
        code: 'L1',
        group: 'L',
        label: 'Weekly load +30%',
        detail: `Weekly load ${weeklyLoad} AU is ≥30% above last week (${prevWeeklyLoad} AU) and 28-day avg (${chronicWeeklyAvg} AU)`,
      });
    }
    if (acwr !== null && (acwr > 1.5 || acwr < 0.8)) {
      rulesFired.push({
        code: 'L2',
        group: 'L',
        label: 'Load change',
        detail: `ACWR ${acwr.toFixed(2)} is outside 0.80–1.50 range (${weeklyLoad} / ${chronicWeeklyAvg} AU)`,
      });
    }
    if (chronicWeeklyAvg > 0 && weeklyLoad <= chronicWeeklyAvg * 0.6) {
      rulesFired.push({
        code: 'L3',
        group: 'L',
        label: 'Weekly load -40%',
        detail: `Weekly load ${weeklyLoad} AU is ≥40% below usual weekly average (${chronicWeeklyAvg} AU)`,
      });
    }
  }

  // Derive Status vs baseline
  const hasD = rulesFired.some((r) => r.group === 'D');
  const hasW = rulesFired.some((r) => r.group === 'W');
  const hasL = rulesFired.some((r) => r.group === 'L');
  const hasW3 = rulesFired.some((r) => r.code === 'W3');

  let statusVsBaseline: ReadinessStatus = 'In range';
  if (hasD) {
    statusVsBaseline = 'Insufficient data';
  } else if ((hasW && hasL) || hasW3) {
    statusVsBaseline = 'Marked deviation';
  } else if (hasW || hasL) {
    statusVsBaseline = 'Deviating';
  }

  return {
    athleteId: athlete.id,
    todayEntry,
    todayIndex,
    baselineMean,
    baselineSd,
    baselineCount,
    baselineLabel,
    deltaVsBaseline,
    sparkline14d,
    weeklyLoad,
    prevWeeklyLoad,
    chronicWeeklyAvg,
    acwr,
    rpeCompletionPct,
    loadIncomplete,
    inReturnPeriod,
    returnPeriodDay,
    statusVsBaseline,
    rulesFired,
    notLoggedYetBeforeCutoff,
  };
}

export interface AthleteLoadSessionRow {
  sessionId: string;
  date: string;
  title: string;
  type: SessionType;
  scheduledMins: number;
  plannedEffort?: number;
  plannedLoad: number | null;
  actualEffort?: number;
  actualMins?: number;
  actualLoad: number | null;
  missingRating: boolean;
}

export interface AthleteLoadMetrics {
  weeklyActualLoad: number;
  weeklyPlannedLoad: number;
  weeklyRatedCount: number;
  weeklyRatableCount: number;
  weeklyIncomplete: boolean;
  weeklyCoverageLabel: string;
  total28ActualLoad: number;
  total28PlannedLoad: number;
  total28RatedCount: number;
  total28RatableCount: number;
  total28Incomplete: boolean;
  total28CoverageLabel: string;
  dailyBars: Array<{
    date: string;
    label: string;
    Planned: number;
    Actual: number;
    hasMissing: boolean;
  }>;
  weeklyBars: Array<{
    week: string;
    Planned: number;
    Actual: number;
    ratedCount: number;
    ratableCount: number;
    incomplete: boolean;
  }>;
  bySessionType: Array<{
    type: SessionType;
    actualLoad: number;
    plannedLoad: number;
    ratedCount: number;
    ratableCount: number;
  }>;
  sessionRows: AthleteLoadSessionRow[];
}

export function computeAthleteLoadMetrics(
  athleteId: string,
  allSessions: TrainingSession[],
  demoClock: string
): AthleteLoadMetrics {
  const { date: today, time: nowTime } = parseClock(demoClock);
  const start28 = addDays(today, -27);
  const start14 = addDays(today, -13);
  const start7 = addDays(today, -6);

  const isCompletedConducted = (s: TrainingSession) => {
    if (s.explicitState === 'Cancelled' || s.outcome === 'Not Conducted') return false;
    if (s.explicitState === 'Completed') return true;
    if (s.date < today) return true;
    if (s.date === today && s.endTime <= nowTime) return true;
    return false;
  };

  let weeklyActualLoad = 0;
  let weeklyPlannedLoad = 0;
  let weeklyRatedCount = 0;
  let weeklyRatableCount = 0;

  let total28ActualLoad = 0;
  let total28PlannedLoad = 0;
  let total28RatedCount = 0;
  let total28RatableCount = 0;

  const dailyMap = new Map<string, { Planned: number; Actual: number; hasMissing: boolean }>();
  for (let i = 13; i >= 0; i--) {
    const d = addDays(today, -i);
    dailyMap.set(d, { Planned: 0, Actual: 0, hasMissing: false });
  }

  const weekBuckets = [
    { label: 'Wk -3', start: addDays(today, -27), end: addDays(today, -21), Planned: 0, Actual: 0, ratedCount: 0, ratableCount: 0 },
    { label: 'Wk -2', start: addDays(today, -20), end: addDays(today, -14), Planned: 0, Actual: 0, ratedCount: 0, ratableCount: 0 },
    { label: 'Prev Wk', start: addDays(today, -13), end: addDays(today, -7), Planned: 0, Actual: 0, ratedCount: 0, ratableCount: 0 },
    { label: 'This Wk', start: addDays(today, -6), end: today, Planned: 0, Actual: 0, ratedCount: 0, ratableCount: 0 },
  ];

  const byTypeMap = new Map<
    SessionType,
    { actualLoad: number; plannedLoad: number; ratedCount: number; ratableCount: number }
  >();
  const sessionRows: AthleteLoadSessionRow[] = [];

  for (const sess of allSessions) {
    if (isSessionPrivate(sess) || !isSessionCollectingLoad(sess)) continue;
    if (sess.explicitState === 'Cancelled' || sess.outcome === 'Not Conducted') continue;
    if (sess.date < start28 || sess.date > today) continue;
    if (!sess.athleteIds.includes(athleteId)) continue;
    const rec = sess.attendance[athleteId];
    if (rec?.addedInError) continue;

    const scheduledMins = formatDurationMins(sess.startTime, sess.endTime);
    const plannedLoad =
      typeof sess.plannedEffort === 'number' ? sess.plannedEffort * scheduledMins : null;

    const completed = isCompletedConducted(sess);
    const isPresent = rec?.status === 'Present';
    const ratable = completed && isPresent;
    const hasRating = ratable && typeof rec?.rpe === 'number';
    const actualMins = hasRating ? rec.minutesOverride ?? scheduledMins : undefined;
    const actualLoad = hasRating && rec.rpe && actualMins ? rec.rpe * actualMins : null;
    const missingRating = ratable && !hasRating;

    if (plannedLoad !== null) {
      total28PlannedLoad += plannedLoad;
      if (sess.date >= start7) weeklyPlannedLoad += plannedLoad;
    }

    if (ratable) {
      total28RatableCount++;
      if (sess.date >= start7) weeklyRatableCount++;
    }
    if (hasRating && actualLoad !== null) {
      total28RatedCount++;
      total28ActualLoad += actualLoad;
      if (sess.date >= start7) {
        weeklyRatedCount++;
        weeklyActualLoad += actualLoad;
      }
    }

    if (sess.date >= start14) {
      const dm = dailyMap.get(sess.date);
      if (dm) {
        if (plannedLoad !== null) dm.Planned += plannedLoad;
        if (actualLoad !== null) dm.Actual += actualLoad;
        if (missingRating) dm.hasMissing = true;
      }
    }

    for (const wb of weekBuckets) {
      if (sess.date >= wb.start && sess.date <= wb.end) {
        if (plannedLoad !== null) wb.Planned += plannedLoad;
        if (actualLoad !== null) wb.Actual += actualLoad;
        if (ratable) wb.ratableCount++;
        if (hasRating) wb.ratedCount++;
      }
    }

    const typeAgg = byTypeMap.get(sess.type) ?? {
      actualLoad: 0,
      plannedLoad: 0,
      ratedCount: 0,
      ratableCount: 0,
    };
    if (plannedLoad !== null) typeAgg.plannedLoad += plannedLoad;
    if (ratable) typeAgg.ratableCount++;
    if (hasRating && actualLoad !== null) {
      typeAgg.ratedCount++;
      typeAgg.actualLoad += actualLoad;
    }
    byTypeMap.set(sess.type, typeAgg);

    if (ratable || plannedLoad !== null) {
      sessionRows.push({
        sessionId: sess.id,
        date: sess.date,
        title: sess.title,
        type: sess.type,
        scheduledMins,
        plannedEffort: sess.plannedEffort,
        plannedLoad,
        actualEffort: rec?.rpe,
        actualMins,
        actualLoad,
        missingRating,
      });
    }
  }

  sessionRows.sort((a, b) => b.date.localeCompare(a.date));

  const dailyBars = Array.from(dailyMap.entries()).map(([date, val]) => ({
    date,
    label: formatDateCompact(date),
    Planned: val.Planned,
    Actual: val.Actual,
    hasMissing: val.hasMissing,
  }));

  const weeklyBars = weekBuckets.map((wb) => ({
    week: wb.label,
    Planned: wb.Planned,
    Actual: wb.Actual,
    ratedCount: wb.ratedCount,
    ratableCount: wb.ratableCount,
    incomplete: wb.ratableCount > wb.ratedCount,
  }));

  const bySessionType = Array.from(byTypeMap.entries()).map(([type, val]) => ({
    type,
    ...val,
  }));

  return {
    weeklyActualLoad,
    weeklyPlannedLoad,
    weeklyRatedCount,
    weeklyRatableCount,
    weeklyIncomplete: weeklyRatableCount > weeklyRatedCount,
    weeklyCoverageLabel: `${weeklyRatedCount} of ${weeklyRatableCount} sessions rated`,
    total28ActualLoad,
    total28PlannedLoad,
    total28RatedCount,
    total28RatableCount,
    total28Incomplete: total28RatableCount > total28RatedCount,
    total28CoverageLabel: `${total28RatedCount} of ${total28RatableCount} sessions rated`,
    dailyBars,
    weeklyBars,
    bySessionType,
    sessionRows,
  };
}

export type WeeklyLoadZone = 'Below plan' | 'On plan' | 'Above plan';

export type WeeklyLoadStatus = 'ready' | 'incomplete' | 'none';

export interface WeeklyLoadWeekOption {
  weekStart: string;
  weekEnd: string;
  label: string;
  rangeLabel: string;
  isCurrentWeek: boolean;
}

export interface WeeklyLoadVsPlanResult {
  weekStart: string;
  weekEnd: string;
  isCurrentWeek: boolean;
  status: WeeklyLoadStatus;
  plannedLoad: number;
  actualLoad: number;
  rawPct: number | null;
  displayPct: number | null;
  zone: WeeklyLoadZone | null;
  comparedCount: number;
  endedLoadSessionCount: number;
  actualLoadOutsideComparison: number;
  missedCount: number;
  excusedCount: number;
  outstandingCount: number;
  includesGroupApplied: boolean;
  lowerLimit: number;
  upperLimit: number;
}

export function getWeeklyLoadWeekOptions(demoClock: string, count = 5): WeeklyLoadWeekOption[] {
  const { date: today } = parseClock(demoClock);
  const currentMonday = getWeekStartMonday(today);
  const options: WeeklyLoadWeekOption[] = [];

  for (let i = 0; i < count; i++) {
    const weekStart = addDays(currentMonday, -7 * i);
    const weekEnd = addDays(weekStart, 6);
    const rangeLabel = `${formatDateCompact(weekStart)} – ${formatDateCompact(weekEnd)}`;
    const isCurrentWeek = i === 0;
    options.push({
      weekStart,
      weekEnd,
      rangeLabel,
      isCurrentWeek,
      label: isCurrentWeek ? `So far · ${rangeLabel}` : rangeLabel,
    });
  }

  return options;
}

export function computeWeeklyLoadVsPlan(
  athleteId: string,
  allSessions: TrainingSession[],
  demoClock: string,
  weekStart: string,
  lowerLimit = 80,
  upperLimit = 120
): WeeklyLoadVsPlanResult {
  const { date: today } = parseClock(demoClock);
  const currentMonday = getWeekStartMonday(today);
  const weekEnd = addDays(weekStart, 6);
  const isCurrentWeek = weekStart === currentMonday;

  let plannedLoad = 0;
  let actualLoad = 0;
  let comparedCount = 0;
  let endedLoadSessionCount = 0;
  let actualLoadOutsideComparison = 0;
  let missedCount = 0;
  let excusedCount = 0;
  let outstandingCount = 0;
  let includesGroupApplied = false;

  for (const sess of allSessions) {
    if (isSessionPrivate(sess)) continue;
    if (sess.date < weekStart || sess.date > weekEnd) continue;
    if (sess.explicitState === 'Cancelled' || sess.outcome === 'Not Conducted') continue;
    if (deriveSessionLifecycle(sess, demoClock) !== 'Completed') continue;
    if (!isSessionCollectingLoad(sess)) continue;
    if (!sess.athleteIds.includes(athleteId)) continue;

    const rec = sess.attendance[athleteId];
    if (rec?.addedInError) continue;

    endedLoadSessionCount++;

    const scheduledMins = formatDurationMins(sess.startTime, sess.endTime);
    const hasPlannedEffort = typeof sess.plannedEffort === 'number' && sess.plannedEffort > 0;
    const onListAtStart = !rec?.addedAfterStart;
    const isCompared = hasPlannedEffort && onListAtStart;

    if (isCompared) {
      comparedCount++;
      plannedLoad += sess.plannedEffort! * scheduledMins;

      const attStatus: AttendanceStatus = rec?.status ?? 'Not Marked';
      if (attStatus === 'Present') {
        if (typeof rec?.rpe === 'number') {
          const actualMins = rec.minutesOverride ?? scheduledMins;
          actualLoad += rec.rpe * actualMins;
          if (rec.isGroupEffort) includesGroupApplied = true;
        } else {
          outstandingCount++;
        }
      } else if (MISSED_ATTENDANCE.includes(attStatus)) {
        missedCount++;
      } else if (EXCUSED_ATTENDANCE.includes(attStatus)) {
        excusedCount++;
      } else {
        outstandingCount++;
      }
    } else if (rec?.status === 'Present' && typeof rec.rpe === 'number') {
      const actualMins = rec.minutesOverride ?? scheduledMins;
      actualLoadOutsideComparison += rec.rpe * actualMins;
      if (rec.isGroupEffort) includesGroupApplied = true;
    }
  }

  let status: WeeklyLoadStatus = 'ready';
  let rawPct: number | null = null;
  let displayPct: number | null = null;
  let zone: WeeklyLoadZone | null = null;

  if (comparedCount === 0 || plannedLoad <= 0) {
    status = 'none';
  } else if (outstandingCount > 0) {
    status = 'incomplete';
  } else {
    rawPct = (actualLoad / plannedLoad) * 100;
    displayPct = Math.round(rawPct);
    if (rawPct < lowerLimit) zone = 'Below plan';
    else if (rawPct <= upperLimit) zone = 'On plan';
    else zone = 'Above plan';
  }

  return {
    weekStart,
    weekEnd,
    isCurrentWeek,
    status,
    plannedLoad,
    actualLoad,
    rawPct,
    displayPct,
    zone,
    comparedCount,
    endedLoadSessionCount,
    actualLoadOutsideComparison,
    missedCount,
    excusedCount,
    outstandingCount,
    includesGroupApplied,
    lowerLimit,
    upperLimit,
  };
}

