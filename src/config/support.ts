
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
  usd: number;
  note?: string;
}
export const PARTNERS: Partner[] = [
  { handle: 'mota6em', usd: 460, note: 'Built it, then funded it.' },
];
export function formatUsd(usd: number): string {
  return `$${usd.toLocaleString('en-US')}`;
}
export const PARTNER_SEATS = 3;

/**
 * The lowest-numbered seat nobody is sitting in, or null when all of them are
 * taken.
 *
 * The wall says "Claim seat 2" rather than "Donate", so the one number the UI
 * needs is which seat is actually next — and it is a 1-based seat number,
 * because that is what is printed on the seat.
 */
export function openSeat(partners: Partner[] = PARTNERS, seats = PARTNER_SEATS): number | null {
  return partners.length >= seats ? null : partners.length + 1;
}

/** What the top seat cost, for the line that says what taking it would take. */
export function topSeatUsd(partners: Partner[] = PARTNERS): number {
  return partners.reduce((most, partner) => Math.max(most, partner.usd), 0);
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
