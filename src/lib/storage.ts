import { storage } from 'wxt/storage';
import { CATEGORIES, DEFAULT_SETTINGS, type Settings } from '@/src/config/features';
import { EMPTY_STATS, type AutoLikeStats } from '@/src/config/autolike';
import { EMPTY_STATE, type FocusDays, type FocusState } from '@/src/config/focus';
import type { UnsendRecord } from '@/src/config/unsend';
import type { LangCode } from './i18n';

export type ThemeName = 'light' | 'dark';
export type { LangCode };
export const enabledItem = storage.defineItem<boolean>('sync:enabled', {
  fallback: true,
});

export const settingsItem = storage.defineItem<Settings>('sync:settings', {
  fallback: DEFAULT_SETTINGS,
});

export const themeItem = storage.defineItem<ThemeName>('sync:theme', {
  fallback: 'light',
});

export const langItem = storage.defineItem<LangCode>('sync:lang', {
  fallback: 'en',
});
// Every card starts closed, so a first-time popup reads as a short list of names.
export const collapsedItem = storage.defineItem<string[]>('sync:collapsed', {
  fallback: CATEGORIES.map((category) => category.id),
});
/** Whether the line explaining the shut cards has been read and dismissed. */
export const hintSeenItem = storage.defineItem<boolean>('sync:hintSeen', {
  fallback: false,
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
