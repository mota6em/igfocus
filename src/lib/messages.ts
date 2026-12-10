
import type { AutoLikeStats, DenyReason } from '@/src/config/autolike';
import type { AchievementId, Counts } from '@/src/config/stats';

export const OPEN_POPUP = 'igfocus:open';
export const AUTOLIKE_CLAIM = 'igfocus:autolike:claim';
export const AUTOLIKE_COMMIT = 'igfocus:autolike:commit';
export const AUTOLIKE_STATS = 'igfocus:autolike:stats';
export const MEDIA_SAVE = 'igfocus:media:save';
export const PARTNER_AVATAR = 'igfocus:partner:avatar';
export const AVATAR_HD = 'igfocus:avatar:hd';
export const FOCUS_TICK = 'igfocus:focus:tick';
export const STATS_ADD = 'igfocus:stats:add';
export const STATS_CHECK = 'igfocus:stats:check';
export const OPEN_ONBOARDING = 'igfocus:onboarding';
export const TOGGLE_PAUSE = 'toggle-pause';

export interface ClaimMessage {
  type: typeof AUTOLIKE_CLAIM;
}
export interface CommitMessage {
  type: typeof AUTOLIKE_COMMIT;
  token: string;
}
export interface StatsMessage {
  type: typeof AUTOLIKE_STATS;
}

export interface SaveMessage {
  type: typeof MEDIA_SAVE;
  url: string;
  filename: string;
}

export interface AvatarMessage {
  type: typeof PARTNER_AVATAR;
  handle: string;
}

export interface FocusTickMessage {
  type: typeof FOCUS_TICK;
  /** CSS pixels scrolled since this tab last reported in. */
  px: number;
}

export interface StatsAddMessage {
  type: typeof STATS_ADD;
  counts: Counts;
  tab?: number;
}

export type StatsReply = { unlocked: AchievementId[] };

/** Today's running totals, as the one place that keeps them sees it. */
export type FocusTickReply = { day: string; ms: number; px: number };

export type AvatarReply = { url: string | null };

/** The original profile picture for an account id, if Instagram's app API gave it. */
export type AvatarHdReply = { url: string; width: number } | null;

export type SaveReply = { ok: true; id: number } | { ok: false; error: string };

export type ClaimReply =
  | { allow: true; token: string; stats: AutoLikeStats }
  | { allow: false; reason: DenyReason; retryAt: number; stats: AutoLikeStats };
