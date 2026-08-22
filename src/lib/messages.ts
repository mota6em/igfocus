/**
 * The content ⇄ background protocol.
 *
 * Two things need one. The Auto-Liker, because the like budget is per account
 * rather than per tab, so three open story viewers have to ask the same
 * authority before any of them clicks. And the downloader, because saving a
 * file is a privileged act: `chrome.downloads` exists only in the background,
 * and a content script that tried to do it itself would be asking the page's
 * own origin to fetch its own CDN.
 */

import type { AutoLikeStats, DenyReason } from '@/src/config/autolike';

export const OPEN_POPUP = 'igfocus:open';
export const AUTOLIKE_CLAIM = 'igfocus:autolike:claim';
export const AUTOLIKE_COMMIT = 'igfocus:autolike:commit';
export const AUTOLIKE_STATS = 'igfocus:autolike:stats';
export const MEDIA_SAVE = 'igfocus:media:save';
export const PARTNER_AVATAR = 'igfocus:partner:avatar';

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

export interface SaveMessage {
  type: typeof MEDIA_SAVE;
  url: string;
  /** Relative to the download folder, subfolders allowed. */
  filename: string;
}

export interface AvatarMessage {
  type: typeof PARTNER_AVATAR;
  handle: string;
}

export type AvatarReply = { url: string | null };

export type SaveReply = { ok: true; id: number } | { ok: false; error: string };

export type ClaimReply =
  | { allow: true; token: string; stats: AutoLikeStats }
  | { allow: false; reason: DenyReason; retryAt: number; stats: AutoLikeStats };
