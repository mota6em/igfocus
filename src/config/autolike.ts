export const AUTOLIKE_AVAILABLE = false;

export const AUTOLIKE_MASTER = 'autoLikeStories';
export const AUTOLIKE_RATE = 'autoLikeRate';
export const DELAY_MIN_MS = 4_000;
export const DELAY_MAX_MS = 8_500;
export const HOURLY_CAP = 25;
export const DAILY_CAP = 120;

export const HOUR_MS = 60 * 60 * 1000;
export const COOLDOWN_EXTRA_MIN_MS = 5 * 60 * 1000;
export const COOLDOWN_EXTRA_MAX_MS = 15 * 60 * 1000;
export const MIN_GAP_MS = 25_000;
export const RATE_PRESETS: Record<string, { min: number; max: number }> = {
  cautious: { min: 0.35, max: 0.45 },
  natural: { min: 0.65, max: 0.75 },
  generous: { min: 0.8, max: 0.88 },
};

export const DEFAULT_RATE = 'natural';
export function rollSessionRate(rate: string, random: () => number = Math.random): number {
  const band = RATE_PRESETS[rate] ?? RATE_PRESETS[DEFAULT_RATE];
  return band.min + random() * (band.max - band.min);
}

export function rollDelay(random: () => number = Math.random): number {
  return Math.round(DELAY_MIN_MS + random() * (DELAY_MAX_MS - DELAY_MIN_MS));
}

export const UNLIKE_LABEL =
  /(unlike|ya no me gusta|descurtir|n['’]aime plus|nicht mehr|non mi piace|beğenmekten|не нравится|إلغاء الإعجاب|नापसंद|batal suka|取消赞|取消讚)/i;

export const LIKE_LABEL =
  /^(like|me gusta|curtir|j['’]aime|gefällt mir|mi piace|beğen|нравится|أعجبني|पसंद|suka|赞|讚)$/i;
export const SPONSORED_LABEL =
  /(sponsored|publicidad|patrocinad|sponsoris|gesponsert|sponsorizzat|sponsorlu|реклама|مُموّل|प्रायोजित|bersponsor|赞助)/i;

export interface AutoLikeStats {
  day: string;
  dayCount: number;
  hourStart: number;
  hourCount: number;
  cooldownUntil: number;
  lastLikeAt: number;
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
export function dayKey(now: number): string {
  const date = new Date(now);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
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
export function recordLike(
  stats: AutoLikeStats,
  now: number,
  random: () => number = Math.random,
): AutoLikeStats {
  const next = normalizeStats(stats, now);
  const hourStart = next.hourStart === 0 ? now : next.hourStart;
  const hourCount = next.hourCount + 1;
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
