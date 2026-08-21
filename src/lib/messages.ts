/**
 * The content ⇄ background protocol.
 *
 * Only the Auto-Liker really needs one: the like budget is per account, not
 * per tab, so three open story viewers have to ask the same authority before
 * any of them clicks. The background serializes those requests; the content
 * scripts never touch the counters themselves.
 */

import type { AutoLikeStats, DenyReason } from '@/src/config/autolike';

export const OPEN_POPUP = 'igfocus:open';
export const AUTOLIKE_CLAIM = 'igfocus:autolike:claim';
export const AUTOLIKE_COMMIT = 'igfocus:autolike:commit';
export const AUTOLIKE_STATS = 'igfocus:autolike:stats';

export interface ClaimMessage {
  type: typeof AUTOLIKE_CLAIM;
}
export interface CommitMessage {
  type: typeof AUTOLIKE_COMMIT;
  /** The token handed out by the matching claim. */
  token: string;
}
export interface StatsMessage {
  type: typeof AUTOLIKE_STATS;
}

export type ClaimReply =
  | { allow: true; token: string; stats: AutoLikeStats }
  | { allow: false; reason: DenyReason; retryAt: number; stats: AutoLikeStats };
