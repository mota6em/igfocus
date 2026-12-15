import type { Health } from '@/src/config/health';
import { storage } from 'wxt/storage';
import { DEFAULT_SETTINGS, type Settings } from '@/src/config/features';
import { SECTIONS } from '@/src/config/sections';
import { EMPTY_STATS, type AutoLikeStats } from '@/src/config/autolike';
import { EMPTY_STATE, type FocusDays, type FocusState } from '@/src/config/focus';
import type { UnsendRecord } from '@/src/config/unsend';
import { EMPTY_TOTALS, type Daily, type Totals, type Unlocks } from '@/src/config/stats';
import type { LangCode } from './i18n';
import type { Journey } from '@/src/config/journey';

export type ThemeName = 'light' | 'dark';
export type { LangCode };
export const enabledItem = storage.defineItem<boolean>('sync:enabled', {
  fallback: true,
});

export const settingsItem = storage.defineItem<Settings>('sync:settings', {
  fallback: DEFAULT_SETTINGS,
});

export const themeItem = storage.defineItem<ThemeName>('sync:theme', {
  fallback: 'dark',
});

export const langItem = storage.defineItem<LangCode>('sync:lang', {
  fallback: 'en',
});
// Every section starts shut, so a first-time popup is the three modes and a
// short list of headings rather than thirty-seven switches.
export const collapsedItem = storage.defineItem<string[]>('sync:collapsedSections', {
  fallback: SECTIONS.map((section) => section.id),
});
/*
 * "Pause hiding for 15 minutes": the moment the pause ends, as a timestamp,
 * or 0. Local rather than synced, because a pause is about the tab in front
 * of you right now. Only the hiding half of the product honours it — Ghost
 * Mode and the timer carry on, which is the whole point of calling it a pause
 * rather than switching off.
 */
export const pausedUntilItem = storage.defineItem<number>('local:pausedUntil', {
  fallback: 0,
});
/*
 * The card on Instagram that offers Quiet mode the first time the site is
 * opened after install. Set once it has been answered either way, or the
 * moment anything is switched on from the popup instead.
 */
export const firstRunDoneItem = storage.defineItem<boolean>('local:firstRunDone', {
  fallback: false,
});
/** When the extension was installed, so the popup knows when a week has passed. */
export const installedAtItem = storage.defineItem<number>('local:installedAt', {
  fallback: 0,
});
/** Whether the one request for a store review has been shown and answered. */
export const reviewAskedItem = storage.defineItem<boolean>('local:reviewAsked', {
  fallback: false,
});
export const dailyItem = storage.defineItem<Daily>('local:daily', {
  fallback: {},
});
export const totalsItem = storage.defineItem<Totals>('local:totals', {
  fallback: EMPTY_TOTALS,
});
export const unlocksItem = storage.defineItem<Unlocks>('local:achievements', {
  fallback: {},
});
export const recapWeekItem = storage.defineItem<string>('local:recapWeek', {
  fallback: '',
});
export const streakNotedItem = storage.defineItem<string>('local:streakNoted', {
  fallback: '',
});
export const pinHintDismissedItem = storage.defineItem<boolean>('local:pinHintDismissed', {
  fallback: false,
});
export const reofferedItem = storage.defineItem<boolean>('local:reoffered', {
  fallback: false,
});
/*
 * The journey (src/config/journey.ts): a few timestamps about this install —
 * set up, first switch, first result, welcomed back. Local only, never
 * synced: it describes this browser, and nobody else needs it.
 */
export const journeyItem = storage.defineItem<Journey | null>('local:journey', {
  fallback: null,
});
/** The last release whose what's-new page was opened (src/config/update.ts). */
export const announcedItem = storage.defineItem<string>('local:announced', {
  fallback: '',
});

/** The speed the video bar was last set to, kept for every video after it. */
export const videoRateItem = storage.defineItem<number>('local:videoRate', {
  fallback: 1,
});

/** Switches whose page no longer matches them (src/config/health.ts). */
export const healthItem = storage.defineItem<Health>('local:health', { fallback: {} });
/** Health warnings waved away, as feature → the version it was waved away on. */
export const healthDismissedItem = storage.defineItem<Record<string, string>>('local:healthDismissed', {
  fallback: {},
});
export const autoLikeStatsItem = storage.defineItem<AutoLikeStats>('local:autoLikeStats', {
  fallback: EMPTY_STATS,
});
export const unsendLogItem = storage.defineItem<UnsendRecord[]>('local:unsendLog', {
  fallback: [],
});
/*
 * Screen time never leaves this browser and never leaves `local:` — the point
 * of the feature is a number only you can see, and a synced one would be a
 * number on someone else's machine too.
 */
export const focusDaysItem = storage.defineItem<FocusDays>('local:focusDays', {
  fallback: {},
});
export const focusStateItem = storage.defineItem<FocusState>('local:focusState', {
  fallback: EMPTY_STATE,
});

export interface AvatarEntry {
  url: string | null;
  at: number;
}

export const partnerAvatarsItem = storage.defineItem<Record<string, AvatarEntry>>(
  'local:partnerAvatars',
  { fallback: {} },
);

export interface DmDraft {
  handle: string;
  text: string;
  at: number;
}

export const dmDraftItem = storage.defineItem<DmDraft | null>('local:dmDraft', {
  fallback: null,
});

export function withDefaults(saved: Settings | null | undefined): Settings {
  return { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
}
