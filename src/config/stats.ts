import {
  FOCUS_LIMIT,
  FOCUS_MASTER,
  KEEP_DAYS,
  WEEK_DAYS,
  compareWeeks,
  daysUpTo,
  limitMsOf,
  usageOf,
  type FocusDays,
} from './focus';
import { activeModes } from './modes';
import type { Settings } from './features';

export const COUNTERS = ['hidden', 'story', 'dm', 'typing', 'live', 'saved', 'visits'] as const;
export type Counter = (typeof COUNTERS)[number];
export type Counts = Partial<Record<Counter, number>>;
export type Daily = Record<string, Counts>;
export type Totals = Record<Counter, number>;

export const EMPTY_TOTALS: Totals = { hidden: 0, story: 0, dm: 0, typing: 0, live: 0, saved: 0, visits: 0 };

export const GHOST_KINDS: Record<string, Counter> = {
  blockStorySeen: 'story',
  blockDmSeen: 'dm',
  blockTyping: 'typing',
  blockLiveJoin: 'live',
};

export const REPORT_CAP = 500;

export function cleanCounts(raw: unknown, cap = REPORT_CAP): Counts {
  const out: Counts = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const key of COUNTERS) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const n = Math.min(Math.max(0, Math.floor(value)), cap);
    if (n > 0) out[key] = n;
  }
  return out;
}

export function isEmpty(counts: Counts): boolean {
  return COUNTERS.every((key) => !counts[key]);
}

export function addDaily(daily: Daily, day: string, counts: Counts, keep = KEEP_DAYS): Daily {
  const current = daily[day] ?? {};
  const merged: Counts = { ...current };
  for (const key of COUNTERS) {
    if (counts[key]) merged[key] = (current[key] ?? 0) + (counts[key] ?? 0);
  }
  const next: Daily = { ...daily, [day]: merged };
  const keys = Object.keys(next).sort();
  if (keys.length <= keep) return next;
  const kept: Daily = {};
  for (const key of keys.slice(keys.length - keep)) kept[key] = next[key];
  return kept;
}

export function addTotals(totals: Partial<Totals> | null | undefined, counts: Counts): Totals {
  const next = { ...EMPTY_TOTALS, ...(totals ?? {}) };
  for (const key of COUNTERS) next[key] += counts[key] ?? 0;
  return next;
}

export function sumDays(daily: Daily, keys: string[]): Totals {
  const sum = { ...EMPTY_TOTALS };
  for (const key of keys) {
    const day = daily[key];
    if (!day) continue;
    for (const counter of COUNTERS) sum[counter] += day[counter] ?? 0;
  }
  return sum;
}

export function receipts(counts: Partial<Totals>): number {
  return (counts.story ?? 0) + (counts.dm ?? 0) + (counts.live ?? 0);
}

export function blockedOnPage(counts: Partial<Totals>): number {
  return (counts.hidden ?? 0) + receipts(counts);
}

export function activeOn(daily: Daily, focus: FocusDays, key: string): boolean {
  const day = daily[key];
  if (day && COUNTERS.some((counter) => (day[counter] ?? 0) > 0)) return true;
  return usageOf(focus, key).ms > 0;
}

export function streakOn(daily: Daily, focus: FocusDays, today: string): number {
  const keys = daysUpTo(today, KEEP_DAYS).reverse();
  const start = activeOn(daily, focus, keys[0]) ? 0 : 1;
  let run = 0;
  for (const key of keys.slice(start)) {
    if (!activeOn(daily, focus, key)) break;
    run += 1;
  }
  return run;
}

export function bestStreak(daily: Daily, focus: FocusDays, today: string): number {
  let best = 0;
  let run = 0;
  for (const key of daysUpTo(today, KEEP_DAYS)) {
    run = activeOn(daily, focus, key) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export function daysUnderLimit(focus: FocusDays, today: string, limitMs: number): number {
  if (limitMs <= 0) return 0;
  return daysUpTo(today, KEEP_DAYS)
    .filter((key) => key !== today)
    .filter((key) => {
      const ms = usageOf(focus, key).ms;
      return ms > 0 && ms <= limitMs;
    }).length;
}

export function lessThanLastWeek(focus: FocusDays, today: string): boolean {
  const { thisWeek, lastWeek, change } = compareWeeks(focus, today);
  return change !== null && change <= -0.05 && lastWeek >= 30 * 60_000 && thisWeek > 0;
}

export function weekKey(today: string): string {
  return daysUpTo(today, WEEK_DAYS)[0];
}

export interface Snapshot {
  totals: Totals;
  bestStreak: number;
  modesOn: number;
  daysUnderLimit: number;
  lessThanLastWeek: boolean;
}

export function snapshotOf(
  settings: Settings,
  daily: Daily,
  totals: Partial<Totals> | null | undefined,
  focus: FocusDays,
  today: string,
): Snapshot {
  const timing = settings[FOCUS_MASTER] === true;
  return {
    totals: { ...EMPTY_TOTALS, ...(totals ?? {}) },
    bestStreak: bestStreak(daily, focus, today),
    modesOn: activeModes(settings).length,
    daysUnderLimit: timing ? daysUnderLimit(focus, today, limitMsOf(settings[FOCUS_LIMIT])) : 0,
    lessThanLastWeek: timing && lessThanLastWeek(focus, today),
  };
}

export type AchievementId =
  | 'hide1'
  | 'hide100'
  | 'hide1000'
  | 'ghost1'
  | 'ghost50'
  | 'ghost500'
  | 'save1'
  | 'save25'
  | 'save250'
  | 'streak3'
  | 'streak7'
  | 'streak30'
  | 'allModes'
  | 'underLimit'
  | 'lessWeek';

export interface Achievement {
  id: AchievementId;
  emoji: string;
  goal: number;
  metric: (snapshot: Snapshot) => number;
}

const hidden = (s: Snapshot) => s.totals.hidden;
const ghost = (s: Snapshot) => receipts(s.totals);
const saved = (s: Snapshot) => s.totals.saved;
const streak = (s: Snapshot) => s.bestStreak;

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'hide1', emoji: '🙈', goal: 1, metric: hidden },
  { id: 'ghost1', emoji: '👻', goal: 1, metric: ghost },
  { id: 'save1', emoji: '📥', goal: 1, metric: saved },
  { id: 'streak3', emoji: '🔥', goal: 3, metric: streak },
  { id: 'allModes', emoji: '🌈', goal: 4, metric: (s) => s.modesOn },
  { id: 'hide100', emoji: '🧘', goal: 100, metric: hidden },
  { id: 'ghost50', emoji: '🕶️', goal: 50, metric: ghost },
  { id: 'save25', emoji: '🗂️', goal: 25, metric: saved },
  { id: 'streak7', emoji: '⚡', goal: 7, metric: streak },
  { id: 'underLimit', emoji: '🎯', goal: 1, metric: (s) => s.daysUnderLimit },
  { id: 'lessWeek', emoji: '📉', goal: 1, metric: (s) => (s.lessThanLastWeek ? 1 : 0) },
  { id: 'hide1000', emoji: '🏔️', goal: 1000, metric: hidden },
  { id: 'ghost500', emoji: '🌫️', goal: 500, metric: ghost },
  { id: 'save250', emoji: '🏛️', goal: 250, metric: saved },
  { id: 'streak30', emoji: '👑', goal: 30, metric: streak },
];

export const ACHIEVEMENT_BY_ID = Object.fromEntries(
  ACHIEVEMENTS.map((achievement) => [achievement.id, achievement]),
) as Record<AchievementId, Achievement>;

export interface Unlock {
  at: number;
  seen?: boolean;
}

export type Unlocks = Partial<Record<AchievementId, Unlock>>;

export function progressOf(achievement: Achievement, snapshot: Snapshot): number {
  return Math.max(0, Math.min(1, achievement.metric(snapshot) / achievement.goal));
}

export function newlyUnlocked(snapshot: Snapshot, have: Unlocks): AchievementId[] {
  return ACHIEVEMENTS.filter(
    (achievement) => !have[achievement.id] && achievement.metric(snapshot) >= achievement.goal,
  ).map((achievement) => achievement.id);
}

export function unlock(have: Unlocks, ids: AchievementId[], at: number): Unlocks {
  const next: Unlocks = { ...have };
  for (const id of ids) next[id] = { at };
  return next;
}

export function nextGoals(snapshot: Snapshot, have: Unlocks, count = 3): Achievement[] {
  return ACHIEVEMENTS.filter((achievement) => !have[achievement.id])
    .map((achievement) => ({ achievement, progress: progressOf(achievement, snapshot) }))
    .filter(({ progress }) => progress < 1)
    .sort((a, b) => b.progress - a.progress)
    .slice(0, count)
    .map(({ achievement }) => achievement);
}

export function compactCount(n: number): string {
  if (n < 1000) return String(Math.max(0, Math.floor(n)));
  if (n < 10_000) return `${Math.floor(n / 100) / 10}k`.replace('.0k', 'k');
  if (n < 1_000_000) return `${Math.floor(n / 1000)}k`;
  return `${Math.floor(n / 100_000) / 10}M`;
}
