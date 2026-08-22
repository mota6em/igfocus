/**
 * Where IGFocus points people: the project, its author, and the three ways to
 * put money behind it.
 *
 * The donation handle is the same everywhere on purpose — `@mota6em` is easier
 * to remember than three different destinations, and someone who bounces off
 * one wallet can try the next without going back to the popup.
 */

export const LINKS = {
  contribute: 'https://github.com/igfocus/igfocus',
} as const;

export const IG_HANDLE = 'getigfocus';

export const DM_TOPICS = ['support', 'request', 'contact'] as const;

export type DmTopic = (typeof DM_TOPICS)[number];

export const DM_DRAFT_TTL = 180 * 1000;

export function normalizeHandle(handle: string): string {
  return handle
    .trim()
    .replace(/^@/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');
}

export function dmUrl(handle: string = IG_HANDLE): string {
  return `https://ig.me/m/${handle}`;
}

export function dmStarterKey(topic: string): string {
  return `dmStart${topic[0].toUpperCase()}${topic.slice(1)}`;
}

export interface DonationMethod {
  id: string;
  /** Key into the icon map in `src/components/Icons.tsx`. */
  icon: string;
  label: string;
  /** The handle or destination, shown under the label. */
  handle: string;
  url: string;
}

export const DONATION_METHODS: DonationMethod[] = [
  {
    id: 'paypal',
    icon: 'paypal',
    label: 'PayPal',
    handle: '@mota6em',
    url: 'https://paypal.me/mota6em',
  },
  {
    id: 'revolut',
    icon: 'revolut',
    label: 'Revolut',
    handle: '@mota6em',
    url: 'https://revolut.me/mota6em',
  },
  {
    id: 'kofi',
    icon: 'kofi',
    label: 'Ko-fi',
    handle: 'ko-fi.com/mota6em',
    url: 'https://ko-fi.com/mota6em',
  },
];

/* ── شركاء IGFocus ────────────────────────────────────────────────────────
   The three biggest supporters, by Instagram handle — donors put their @ in
   the payment note and it goes on the board.

   This list is filled in by hand on release. Nothing here is ever generated,
   and no placeholder name is ever shown as if it were a real person: an empty
   throne does more work than an invented occupant anyway.                     */

export interface Partner {
  /** Instagram handle, without the `@`. */
  handle: string;
  /** A picture bundled with the extension, when the CDN cannot be asked. */
  avatar?: string;
  /** Lifetime total put behind the project, in whole USD. Sorts the board. */
  usd: number;
  /** Optional one-liner the donor sent along. Kept short by the layout. */
  note?: string;
}

/**
 * Ordered by `usd`, largest first. Seats nobody has claimed stay empty rather
 * than being padded out — see the note above.
 */
export const PARTNERS: Partner[] = [
  { handle: 'mota6em', usd: 460, note: 'Built it, then funded it.' },
];

/** `$460`, not `$460.00` — the board has one line per seat and no room. */
export function formatUsd(usd: number): string {
  return `$${usd.toLocaleString('en-US')}`;
}

/** Always three seats on the board, occupied or not. */
export const PARTNER_SEATS = 3;

export function partnerUrl(handle: string): string {
  return `https://www.instagram.com/${handle}/`;
}

export function partnerInitial(handle: string): string {
  return (handle.match(/[\p{L}\p{N}]/u)?.[0] ?? '@').toUpperCase();
}

const AVATAR_HOST = /(^|\.)(cdninstagram\.com|fbcdn\.net)$/i;

export function isAvatarUrl(url: string): boolean {
  if (url.startsWith('/')) return !url.startsWith('//');
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && AVATAR_HOST.test(parsed.hostname);
  } catch {
    return false;
  }
}
