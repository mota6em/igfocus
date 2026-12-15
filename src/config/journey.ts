import { daysUpTo } from './focus';
import { COUNTERS, type Daily } from './stats';

/*
 * The journey: a handful of timestamps about this one install, kept in this
 * browser and nowhere else.
 *
 * IGFocus has no server and sends nothing anywhere, so it cannot know how
 * many people come back. What it can know is where *this* person is — has
 * anything been switched on, has it done anything yet, how long since they
 * were last here — and that is enough to show the right thing at the right
 * moment: the one-click suggestion before anything is on, the "open
 * Instagram" bridge before the first result, a welcome back after a gap.
 *
 * Every field is a time or a day key, never a page, a handle, a message or a
 * count of anything on Instagram. Nothing here is synced, uploaded or read by
 * anyone but the extension itself. docs/LOCAL-METRICS.md is the full list.
 */

export type OnFrom = 'onboarding' | 'popup' | 'suggest' | 'page' | 'unknown';

export interface Journey {
  /** Schema version, so a later release can migrate rather than guess. */
  v: 1;
  installedAt: number;
  /** The onboarding page was answered (or skipped). */
  onboardedAt?: number;
  /** The first time anything was switched on, and from where. */
  firstOnAt?: number;
  firstOnFrom?: OnFrom;
  /** The first time IGFocus did something on Instagram (hid, blocked, saved). */
  firstResultAt?: number;
  /** The one time-based re-offer of the first-visit card, if it has happened. */
  reofferedAt?: number;
  /** The last day a welcome-back note was shown. */
  welcomedDay?: string;
}

/** How long a person must have been away before they are welcomed back. */
export const AWAY_DAYS = 3;
/** How long after setup a still-untouched install sees the first-visit card once more. */
export const REOFFER_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * The journey as stored, or one rebuilt for an install that predates it.
 *
 * An existing user has no journey yet. What they have done is still on the
 * machine — the settings, the daily counts — so the rebuild reads that rather
 * than treating them as new: anything on means they were set up, any count
 * means IGFocus has already shown them a result. Nothing is re-asked.
 */
export function migrate(
  raw: unknown,
  { installedAt, anyOn, anyResult, firstRunDone, now }: {
    installedAt: number;
    anyOn: boolean;
    anyResult: boolean;
    firstRunDone: boolean;
    now: number;
  },
): Journey {
  if (isJourney(raw)) return raw;
  const since = installedAt > 0 && installedAt <= now ? installedAt : now;
  const journey: Journey = { v: 1, installedAt: since };
  if (anyOn || firstRunDone) journey.onboardedAt = since;
  if (anyOn) {
    journey.firstOnAt = since;
    journey.firstOnFrom = 'unknown';
  }
  if (anyResult) journey.firstResultAt = since;
  return journey;
}

function isJourney(raw: unknown): raw is Journey {
  return Boolean(raw) && typeof raw === 'object' && (raw as Journey).v === 1 && typeof (raw as Journey).installedAt === 'number';
}

/** Something was switched on. Only the first time is written. */
export function markOn(journey: Journey, from: OnFrom, now: number): Journey {
  if (journey.firstOnAt) return journey;
  return { ...journey, firstOnAt: now, firstOnFrom: from, onboardedAt: journey.onboardedAt ?? now };
}

/** IGFocus did something on the page. Only the first time is written. */
export function markResult(journey: Journey, now: number): Journey {
  if (journey.firstResultAt) return journey;
  return { ...journey, firstResultAt: now };
}

export function markOnboarded(journey: Journey, now: number): Journey {
  if (journey.onboardedAt) return journey;
  return { ...journey, onboardedAt: now };
}

/**
 * Switched on, but nothing to show for it yet: the moment to point at
 * Instagram, because the result is there and not in the popup.
 */
export function awaitingResult(journey: Journey | null, anyOn: boolean): boolean {
  return anyOn && !journey?.firstResultAt;
}

/** The most recent day before `today` on which IGFocus counted anything, or ''. */
export function lastActiveBefore(daily: Daily, today: string): string {
  const days = Object.keys(daily)
    .filter((day) => day < today)
    .filter((day) => COUNTERS.some((counter) => (daily[day]?.[counter] ?? 0) > 0))
    .sort();
  return days.at(-1) ?? '';
}

/** Whole days between two day keys (YYYY-MM-DD), or 0. */
export function daysBetween(from: string, to: string): number {
  if (!from || !to || from >= to) return 0;
  // daysUpTo walks back from `to`; the index of `from` in that walk is the gap.
  const walk = daysUpTo(to, 400);
  const at = walk.indexOf(from);
  return at < 0 ? 400 : walk.length - 1 - at;
}

/**
 * Welcome back, once, on the first visit after a gap of AWAY_DAYS or more —
 * only for someone who had been using IGFocus, and never twice in one day.
 */
export function welcomeBack(journey: Journey | null, daily: Daily, today: string): number {
  if (!journey?.firstResultAt || journey.welcomedDay === today) return 0;
  const last = lastActiveBefore(daily, today);
  if (!last) return 0;
  const away = daysBetween(last, today);
  return away >= AWAY_DAYS ? away : 0;
}

/**
 * The first-visit card comes back exactly once for an install that was set
 * up — or waved through — and still has nothing on after REOFFER_MS.
 */
export function shouldReoffer(journey: Journey | null, anyOn: boolean, now: number): boolean {
  if (!journey || anyOn || journey.reofferedAt) return false;
  const since = journey.onboardedAt ?? journey.installedAt;
  return now - since >= REOFFER_MS;
}
