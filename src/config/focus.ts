
/*
 * Focus & Screen Time — all of the arithmetic, none of the browser.
 *
 * Time is counted in one place only: the background worker, which owns a
 * single lease at a time so two open Instagram tabs can never both bill the
 * same second. Everything that decides what a number means — which day it
 * belongs to, whether you are over your limit, how long a streak has run —
 * lives here, where it can be tested without a page.
 */

export const FOCUS_MASTER = 'focusTimer';
export const FOCUS_LIMIT = 'focusLimit';
export const FOCUS_ACTION = 'focusAction';
export const FOCUS_COUNTER = 'focusCounter';

export const FOCUS_AVAILABLE = true;

/** How often a page reports in while you are actually looking at it. */
export const TICK_MS = 10_000;
/*
 * The most one report may be worth. A laptop that slept for three hours comes
 * back with one enormous gap, and a background tab throttled to a crawl comes
 * back with a smaller one; neither is time you spent on Instagram.
 */
export const MAX_TICK_MS = 20_000;
/** No key, no pointer, no scroll for this long and you are not here. */
export const IDLE_MS = 60_000;

export const KEEP_DAYS = 60;
export const WEEK_DAYS = 7;
export const SNOOZE_MS = 5 * 60_000;

/** CSS pixels in a metre: 96 to the inch, 39.37 inches to the metre. */
export const PX_PER_M = 96 / 0.0254;

export const LIMIT_CHOICES = ['', '15', '30', '45', '60', '90', '120'] as const;
export const FOCUS_ACTIONS = ['nudge', 'fade', 'curtain'] as const;
export type FocusAction = (typeof FOCUS_ACTIONS)[number];

export interface DayUsage {
  /** Milliseconds with Instagram visible, focused and in front of a live human. */
  ms: number;
  /** CSS pixels scrolled. */
  px: number;
}

export type FocusDays = Record<string, DayUsage>;

export interface FocusState {
  /** The day the snooze bookkeeping below belongs to. */
  day: string;
  snoozeUntil: number;
  snoozes: number;
}

export const EMPTY_DAY: DayUsage = { ms: 0, px: 0 };
export const EMPTY_STATE: FocusState = { day: '', snoozeUntil: 0, snoozes: 0 };
export function dayKey(now: number): string {
  const date = new Date(now);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The local midnight a day key starts at. Days are local, not UTC: a night
 *  spent scrolling belongs to the night you spent it in, wherever you are. */
export function dayStart(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

/** `count` day keys ending at `key`, oldest first. */
export function daysUpTo(key: string, count: number): string[] {
  const end = dayStart(key);
  const keys: string[] = [];
  for (let back = count - 1; back >= 0; back -= 1) {
    const date = new Date(end);
    date.setDate(date.getDate() - back);
    keys.push(dayKey(date.getTime()));
  }
  return keys;
}
export function usageOf(days: FocusDays, key: string): DayUsage {
  const found = days[key];
  if (!found) return EMPTY_DAY;
  return { ms: Math.max(0, found.ms || 0), px: Math.max(0, found.px || 0) };
}

export function addUsage(days: FocusDays, key: string, ms: number, px: number): FocusDays {
  const current = usageOf(days, key);
  return {
    ...days,
    [key]: {
      ms: current.ms + Math.max(0, Math.round(ms)),
      px: current.px + Math.max(0, Math.round(px)),
    },
  };
}

/** Only the newest `keep` days are worth anything to anyone. */
export function trimDays(days: FocusDays, keep = KEEP_DAYS): FocusDays {
  const keys = Object.keys(days).sort();
  if (keys.length <= keep) return days;
  const kept: FocusDays = {};
  for (const key of keys.slice(keys.length - keep)) kept[key] = days[key];
  return kept;
}

export interface DayPoint extends DayUsage {
  key: string;
  today: boolean;
}

/** The chart's data: `count` days ending today, with the empty ones filled in. */
export function recentDays(days: FocusDays, today: string, count = WEEK_DAYS): DayPoint[] {
  return daysUpTo(today, count).map((key) => ({ key, today: key === today, ...usageOf(days, key) }));
}
/**
 * This week against last: the seven days ending today, and the seven before
 * them. `change` is the share by which this week is up or down on last —
 * negative is less — and null while there is no last week to compare with.
 */
export interface WeekComparison {
  thisWeek: number;
  lastWeek: number;
  change: number | null;
}

export function compareWeeks(days: FocusDays, today: string): WeekComparison {
  const fortnight = daysUpTo(today, WEEK_DAYS * 2);
  const sum = (keys: string[]) => keys.reduce((total, key) => total + usageOf(days, key).ms, 0);
  const lastWeek = sum(fortnight.slice(0, WEEK_DAYS));
  const thisWeek = sum(fortnight.slice(WEEK_DAYS));
  const change = lastWeek > 0 ? (thisWeek - lastWeek) / lastWeek : null;
  return { thisWeek, lastWeek, change };
}

/** The last seven days of a per-day count, added up. */
export function weekCount(days: Record<string, number>, today: string): number {
  return daysUpTo(today, WEEK_DAYS).reduce((total, key) => total + (days[key] ?? 0), 0);
}

export function limitMsOf(value: unknown): number {
  const minutes = Number(typeof value === 'string' || typeof value === 'number' ? value : '');
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  return Math.round(minutes) * 60_000;
}

export function actionOf(value: unknown): FocusAction {
  return FOCUS_ACTIONS.includes(value as FocusAction) ? (value as FocusAction) : 'fade';
}

export function overLimit(ms: number, limitMs: number): boolean {
  return limitMs > 0 && ms >= limitMs;
}

export function percentOf(ms: number, limitMs: number): number {
  if (limitMs <= 0) return 0;
  return Math.max(0, Math.min(100, (ms / limitMs) * 100));
}

/**
 * Consecutive days you finished at or under your limit, today included while
 * it still is.
 *
 * A day you never opened Instagram is not a day you kept to your limit, but it
 * is not a day you broke it either: it is skipped, and the run continues
 * through it. Anything else would either hand you a streak for a fortnight's
 * holiday or take one away for it.
 */
export function streakOf(days: FocusDays, today: string, limitMs: number): number {
  if (limitMs <= 0) return 0;
  let run = 0;
  for (const key of daysUpTo(today, KEEP_DAYS).reverse()) {
    const day = days[key];
    if (!day) continue;
    if (day.ms > limitMs) break;
    run += 1;
  }
  return run;
}

export function metresOf(px: number): number {
  return px / PX_PER_M;
}
export interface TickOwner {
  tabId: number;
  at: number;
}

export interface TickResult {
  owner: TickOwner;
  ms: number;
}

/**
 * One lease, one tab, one clock.
 *
 * A tab that reports in while it holds the lease is billed for the wall time
 * since it last reported. A tab that takes the lease from another — you moved
 * windows — starts from zero rather than inheriting a gap it did not spend,
 * and so does one that comes back after a stretch longer than a tick. The
 * result is that the count is always short by up to one tick and never long by
 * anything, which is the only direction an error like this may point.
 */
export function accrueTick(owner: TickOwner | null, tabId: number, now: number): TickResult {
  const held = owner !== null && owner.tabId === tabId;
  const elapsed = held ? now - owner.at : 0;
  const ms = held && elapsed > 0 && elapsed <= MAX_TICK_MS ? elapsed : 0;
  return { owner: { tabId, at: now }, ms };
}
/** Snooze bookkeeping is per day; a new day starts you with a clean one. */
export function stateFor(state: FocusState, today: string): FocusState {
  if (state.day === today) return state;
  return { day: today, snoozeUntil: 0, snoozes: 0 };
}

export function snoozing(state: FocusState, today: string, now: number): boolean {
  const current = stateFor(state, today);
  return current.snoozeUntil > now;
}

export function snooze(state: FocusState, today: string, now: number): FocusState {
  const current = stateFor(state, today);
  return {
    day: today,
    snoozeUntil: Math.max(current.snoozeUntil, now) + SNOOZE_MS,
    snoozes: current.snoozes + 1,
  };
}

/** Whether the page should be interrupted right now. */
export function limitReached(
  ms: number,
  limitMs: number,
  state: FocusState,
  today: string,
  now: number,
): boolean {
  return overLimit(ms, limitMs) && !snoozing(state, today, now);
}
export function splitDuration(ms: number): { hours: number; minutes: number } {
  const total = Math.max(0, Math.floor(ms / 60_000));
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

function unit(lang: string, value: number, name: 'hour' | 'minute', digits = 0): string {
  try {
    return new Intl.NumberFormat(lang, {
      style: 'unit',
      unit: name,
      unitDisplay: 'narrow',
      maximumFractionDigits: digits,
    }).format(value);
  } catch {
    return `${value}${name === 'hour' ? 'h' : 'm'}`;
  }
}

/**
 * "27m", "1h 2m" — in the reader's own numerals and abbreviations, which is a
 * table of translations nobody has to keep up to date.
 */
export function formatDuration(ms: number, lang = 'en'): string {
  const { hours, minutes } = splitDuration(ms);
  if (hours === 0) return unit(lang, minutes, 'minute');
  if (minutes === 0) return unit(lang, hours, 'hour');
  return `${unit(lang, hours, 'hour')} ${unit(lang, minutes, 'minute')}`;
}

export function formatDays(count: number, lang = 'en'): string {
  try {
    return new Intl.NumberFormat(lang, {
      style: 'unit',
      unit: 'day',
      unitDisplay: 'long',
    }).format(count);
  } catch {
    return `${count} d`;
  }
}

export function formatDistance(px: number, lang = 'en'): string {
  const metres = metresOf(px);
  try {
    const kilo = metres >= 1000;
    return new Intl.NumberFormat(lang, {
      style: 'unit',
      unit: kilo ? 'kilometer' : 'meter',
      unitDisplay: 'short',
      maximumFractionDigits: kilo ? 1 : 0,
    }).format(kilo ? metres / 1000 : metres);
  } catch {
    return `${Math.round(metres)} m`;
  }
}

/** The one-letter column headings under the chart, in the reader's calendar. */
export function weekdayLabel(key: string, lang = 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang, { weekday: 'narrow' }).format(dayStart(key));
  } catch {
    return key.slice(-2);
  }
}

export function longDayLabel(key: string, lang = 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'short' }).format(
      dayStart(key),
    );
  } catch {
    return key;
  }
}
