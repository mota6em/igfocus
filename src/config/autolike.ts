/**
 * Story Auto-Liker — the rules, in one place.
 *
 * Everything here is pure: the numbers and the quota arithmetic, with no
 * storage and no DOM. The background worker owns the counters (it's the only
 * context that sees every tab at once) and the content script owns the timing,
 * but both read their limits from this file so the two can never disagree.
 *
 * The point of the caps is not politeness, it's survival: an account that
 * likes at machine speed and machine regularity is the easiest thing in the
 * world to spot. Slow, irregular and incomplete is the whole design.
 */

/**
 * Under patch.
 *
 * The rules below are sound — `npm run check:autolike` still proves the quota
 * arithmetic — but the click path itself is not reliable enough on Instagram's
 * current story player to be shipped on. Until it is, the feature is locked in
 * the popup and the content script does nothing at all: a half-working
 * automation on someone's real account is worse than no automation.
 *
 * Flip this to `true` in the release that fixes the click path, and nothing
 * else needs to change.
 */
export const AUTOLIKE_AVAILABLE = false;

export const AUTOLIKE_MASTER = 'autoLikeStories';
export const AUTOLIKE_RATE = 'autoLikeRate';

/** Randomized think-time before the click. Never zero, never fixed. */
export const DELAY_MIN_MS = 4_000;
export const DELAY_MAX_MS = 8_500;

/** Hard ceilings. Reaching the hourly one parks the feature for a cooldown. */
export const HOURLY_CAP = 25;
export const DAILY_CAP = 120;

export const HOUR_MS = 60 * 60 * 1000;

/**
 * Extra quiet time on top of the remainder of the hour, so the burst doesn't
 * resume the instant the window rolls. Randomized per cooldown.
 */
export const COOLDOWN_EXTRA_MIN_MS = 5 * 60 * 1000;
export const COOLDOWN_EXTRA_MAX_MS = 15 * 60 * 1000;

/**
 * Floor on the gap between two likes. Without it the hourly budget is spent in
 * four minutes of story-tapping, which is both a burst pattern and a waste.
 */
export const MIN_GAP_MS = 25_000;

/** How many stories get liked, as a fraction. One roll per story. */
export const RATE_PRESETS: Record<string, { min: number; max: number }> = {
  cautious: { min: 0.35, max: 0.45 },
  natural: { min: 0.65, max: 0.75 },
  generous: { min: 0.8, max: 0.88 },
};

export const DEFAULT_RATE = 'natural';

/**
 * The like probability isn't a constant either — a session picks a number
 * inside its band and keeps it, so two days of activity don't share the same
 * ratio to three decimal places.
 */
export function rollSessionRate(rate: string, random: () => number = Math.random): number {
  const band = RATE_PRESETS[rate] ?? RATE_PRESETS[DEFAULT_RATE];
  return band.min + random() * (band.max - band.min);
}

export function rollDelay(random: () => number = Math.random): number {
  return Math.round(DELAY_MIN_MS + random() * (DELAY_MAX_MS - DELAY_MIN_MS));
}

/* ── Recognising the heart ────────────────────────────────────────────────
   Instagram localises `aria-label`, so the labels are matched against the
   handful of languages the popup itself ships. An unrecognised locale is a
   no-op rather than a guess: doing nothing is always the safe failure here.
   `UNLIKE` is tested first — several languages build "unlike" out of "like".  */

export const UNLIKE_LABEL =
  /(unlike|ya no me gusta|descurtir|n['’]aime plus|nicht mehr|non mi piace|beğenmekten|не нравится|إلغاء الإعجاب|नापसंद|batal suka|取消赞|取消讚)/i;

export const LIKE_LABEL =
  /^(like|me gusta|curtir|j['’]aime|gefällt mir|mi piace|beğen|нравится|أعجبني|पसंद|suka|赞|讚)$/i;

/** Story headers that mark an ad. Never auto-like a sponsored story. */
export const SPONSORED_LABEL =
  /(sponsored|publicidad|patrocinad|sponsoris|gesponsert|sponsorizzat|sponsorlu|реклама|مُموّل|प्रायोजित|bersponsor|赞助)/i;

/* ── Counters ─────────────────────────────────────────────────────────── */

export interface AutoLikeStats {
  /** Local calendar day, `YYYY-MM-DD`. Rolls the daily counter over. */
  day: string;
  dayCount: number;
  /** Epoch ms the current hour window opened; 0 when no window is open. */
  hourStart: number;
  hourCount: number;
  /** Epoch ms until which the feature is parked. 0 when it isn't. */
  cooldownUntil: number;
  lastLikeAt: number;
  /** Lifetime total, purely for the popup. */
  total: number;
}

export const EMPTY_STATS: AutoLikeStats = {
  day: '',
  dayCount: 0,
  hourStart: 0,
  hourCount: 0,
  cooldownUntil: 0,
  lastLikeAt: 0,
  total: 0,
};

/** Local date key. Deliberately local, not UTC: "today" means the user's today. */
export function dayKey(now: number): string {
  const date = new Date(now);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Ages the counters forward to `now` without granting anything: expired day and
 * hour windows reset here, so every other function can read the numbers as-is.
 */
export function normalizeStats(stats: AutoLikeStats, now: number): AutoLikeStats {
  const next = { ...stats };
  const today = dayKey(now);

  if (next.day !== today) {
    next.day = today;
    next.dayCount = 0;
  }
  if (next.hourStart !== 0 && now - next.hourStart >= HOUR_MS) {
    next.hourStart = 0;
    next.hourCount = 0;
  }
  if (next.cooldownUntil !== 0 && now >= next.cooldownUntil) {
    next.cooldownUntil = 0;
  }
  return next;
}

export type DenyReason = 'cooldown' | 'hourly' | 'daily' | 'spacing';

export type QuotaVerdict =
  | { allow: true; stats: AutoLikeStats }
  | { allow: false; reason: DenyReason; retryAt: number; stats: AutoLikeStats };

/**
 * The single decision point. Returns the aged counters either way, so the
 * caller can persist the rollover even when the answer is no.
 */
export function checkQuota(raw: AutoLikeStats, now: number): QuotaVerdict {
  const stats = normalizeStats(raw, now);

  if (stats.cooldownUntil > now) {
    return { allow: false, reason: 'cooldown', retryAt: stats.cooldownUntil, stats };
  }
  if (stats.dayCount >= DAILY_CAP) {
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    return { allow: false, reason: 'daily', retryAt: midnight.getTime(), stats };
  }
  if (stats.hourCount >= HOURLY_CAP) {
    const retryAt = stats.hourStart + HOUR_MS;
    return { allow: false, reason: 'hourly', retryAt, stats };
  }
  if (stats.lastLikeAt !== 0 && now - stats.lastLikeAt < MIN_GAP_MS) {
    return { allow: false, reason: 'spacing', retryAt: stats.lastLikeAt + MIN_GAP_MS, stats };
  }
  return { allow: true, stats };
}

/**
 * Books one like against the counters. Only ever called after the click has
 * actually gone out, so a like the DOM refused doesn't cost the user budget.
 */
export function recordLike(
  stats: AutoLikeStats,
  now: number,
  random: () => number = Math.random,
): AutoLikeStats {
  const next = normalizeStats(stats, now);
  const hourStart = next.hourStart === 0 ? now : next.hourStart;
  const hourCount = next.hourCount + 1;

  // Hitting the hourly cap parks the feature until the window rolls, plus a
  // random tail — the resumption time is a signal too.
  const extra =
    COOLDOWN_EXTRA_MIN_MS + random() * (COOLDOWN_EXTRA_MAX_MS - COOLDOWN_EXTRA_MIN_MS);
  const cooldownUntil =
    hourCount >= HOURLY_CAP ? hourStart + HOUR_MS + Math.round(extra) : next.cooldownUntil;

  return {
    ...next,
    hourStart,
    hourCount,
    dayCount: next.dayCount + 1,
    total: next.total + 1,
    lastLikeAt: now,
    cooldownUntil,
  };
}
