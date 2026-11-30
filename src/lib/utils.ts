import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { SessionLifecycle, TrainingSession } from '../types/ams';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Deterministic seeded PRNG (mulberry32)
export function createSeededRng(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseClock(demoClock: string): { date: string; time: string; minutes: number } {
  const [date, timeRaw] = demoClock.split('T');
  const time = (timeRaw || '08:45').slice(0, 5);
  return { date, time, minutes: timeToMinutes(time) };
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function diffDays(dateA: string, dateB: string): number {
  const [ya, ma, da] = dateA.split('-').map(Number);
  const [yb, mb, db] = dateB.split('-').map(Number);
  const a = Date.UTC(ya, ma - 1, da);
  const b = Date.UTC(yb, mb - 1, db);
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function getDayOfWeekIndex(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  // 0 = Sun, 1 = Mon, ... 6 = Sat
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function getWeekStartMonday(dateStr: string): string {
  const dow = getDayOfWeekIndex(dateStr);
  const offset = dow === 0 ? -6 : 1 - dow;
  return addDays(dateStr, offset);
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function formatDateCompact(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function formatDate(dateStr: string): string {
  return formatShortDate(dateStr);
}

export function deriveSessionLifecycle(
  session: TrainingSession,
  demoClock: string
): SessionLifecycle {
  if (session.explicitState === 'Cancelled') return 'Cancelled';
  if (session.explicitState === 'Completed' || session.outcome === 'Not Conducted') {
    return 'Completed';
  }
  const { date: nowDate, minutes: nowMins } = parseClock(demoClock);
  if (session.date < nowDate) return 'Completed';
  if (session.date > nowDate) return 'Upcoming';
  const start = timeToMinutes(session.startTime);
  const end = timeToMinutes(session.endTime);
  if (nowMins >= end) return 'Completed';
  if (nowMins >= start && nowMins < end) return 'Ongoing';
  return 'Upcoming';
}

export function formatDurationMins(startTime: string, endTime: string): number {
  return Math.max(15, timeToMinutes(endTime) - timeToMinutes(startTime));
}
