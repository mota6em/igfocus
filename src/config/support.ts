
export const LINKS = {
  contribute: 'https://github.com/mota6em/igfocus',
  privacy: 'https://motasem.dev/igfocus/privacy',
  /** Where a review is written, per store. The Chrome one is the listing's own id. */
  reviewChrome: 'https://chromewebstore.google.com/detail/pbebpecodjdihghkhpeeokidjjdbhafp/reviews',
  reviewFirefox: 'https://addons.mozilla.org/firefox/addon/igfocus/reviews/',
  reviewEdge: 'https://microsoftedge.microsoft.com/addons/search/igfocus',
  /** The wall, as a file anyone can read: the list below is the ledger. */
  ledger: 'https://github.com/mota6em/igfocus/blob/main/src/config/support.ts',
} as const;

export const IG_HANDLE = 'getigfocus';

/** A week in is when the one request for a review is made at the latest. */
export const REVIEW_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
/** Sooner, right after a run of achievements: two days in and four unlocked. */
export const REVIEW_EARLY_MS = 2 * 24 * 60 * 60 * 1000;
export const REVIEW_EARLY_WINS = 4;

/** Whether the popup should ask for a review: not yet asked, something on, and a week in or a good run. */
export function reviewDue(
  installedAt: number,
  asked: boolean,
  anythingOn: boolean,
  now: number,
  wins = 0,
): boolean {
  if (asked || !anythingOn || installedAt <= 0) return false;
  const age = now - installedAt;
  return age >= REVIEW_AFTER_MS || (age >= REVIEW_EARLY_MS && wins >= REVIEW_EARLY_WINS);
}

/** The store this build was made for decides where the review link goes. */
export function reviewUrl(browserName: string): string {
  if (browserName === 'firefox') return LINKS.reviewFirefox;
  if (browserName === 'edge') return LINKS.reviewEdge;
  return LINKS.reviewChrome;
}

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
  icon: string;
  label: string;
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

export interface Partner {
  handle: string;
  avatar?: string;
  /** Everything they have put in, added up across payments. */
  usd: number;
  /**
   * The day of the first payment note that put them on the wall, as an ISO
   * date. It is what breaks a tie: two people at the same amount keep the
   * order they arrived in, so nobody is bumped by a later payment that only
   * matches theirs.
   */
  since: string;
  note?: string;
}
export const PARTNERS: Partner[] = [
  { handle: 'mota6em', usd: 460, since: '2026-08-20', note: 'Built it, then funded it.' },
];
export function formatUsd(usd: number): string {
  return `$${usd.toLocaleString('en-US')}`;
}
export const PARTNER_SEATS = 3;

/**
 * The wall in the order it is shown: the most given first, and among equal
 * amounts whoever got there first. The handle is the last word only so the
 * order is total — two entries can never swap between renders.
 */
export function rankPartners(partners: Partner[] = PARTNERS): Partner[] {
  return [...partners].sort(
    (a, b) => b.usd - a.usd || a.since.localeCompare(b.since) || a.handle.localeCompare(b.handle),
  );
}

/**
 * The lowest-numbered seat nobody is sitting in, or null when all of them are
 * taken.
 *
 * The wall says "Claim your seat" rather than "Donate", so the one number the
 * UI needs is which seat is actually next — and it is a 1-based seat number,
 * because that is what is printed on the seat.
 */
export function openSeat(partners: Partner[] = PARTNERS, seats = PARTNER_SEATS): number | null {
  return partners.length >= seats ? null : partners.length + 1;
}

/** What the seat at `rank` (1-based) currently holds — 0 when nobody is in it. */
export function seatUsd(partners: Partner[] = PARTNERS, rank = 1): number {
  return rankPartners(partners)[rank - 1]?.usd ?? 0;
}

/** What the top seat cost, for the line that says what taking it would take. */
export function topSeatUsd(partners: Partner[] = PARTNERS): number {
  return seatUsd(partners, 1);
}

/**
 * The price of getting onto a full wall: whatever its last seat holds. On a
 * wall with a seat still open it is 0, because any amount takes an open seat.
 */
export function entryUsd(partners: Partner[] = PARTNERS, seats = PARTNER_SEATS): number {
  return openSeat(partners, seats) === null ? seatUsd(partners, seats) : 0;
}

/** "Aug 2026", in the reader's language, from the ISO date on a seat. */
export function formatSince(since: string, locale: string): string {
  const [year, month] = since.split('-').map(Number);
  const date = new Date(Date.UTC(year, (month || 1) - 1, 1));
  try {
    return new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
  } catch {
    return since.slice(0, 7);
  }
}

/** The version the wall was drawn for, so the popup can say how current it is. */
export function wallVersion(): string {
  try {
    return browser.runtime.getManifest().version;
  } catch {
    return '';
  }
}

export const PARTNER_DIR = '/partners';
export const PARTNER_FILE_TYPES = ['jpg', 'png'] as const;

export function partnerImages(handle: string): string[] {
  const name = normalizeHandle(handle);
  if (!name) return [];
  return PARTNER_FILE_TYPES.map((kind) => `${PARTNER_DIR}/${name}.${kind}`);
}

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
