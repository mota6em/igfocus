import { storage } from 'wxt/storage';
import { DEFAULT_SETTINGS, type Settings } from '@/src/config/features';
import { EMPTY_STATS, type AutoLikeStats } from '@/src/config/autolike';
import type { LangCode } from './i18n';

export type ThemeName = 'light' | 'dark';
export type { LangCode };

/**
 * MV3 service workers and content scripts are both killed when idle, so every
 * piece of state lives in `chrome.storage.sync` and is re-read on wake.
 */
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

/** Categories the user has collapsed. Purely cosmetic, but worth persisting. */
export const collapsedItem = storage.defineItem<string[]>('sync:collapsed', {
  fallback: [],
});

/**
 * Auto-Liker counters. `local`, not `sync`: a rate limit that syncs across
 * devices would let two browsers spend the same budget twice over, and the
 * numbers are rewritten far too often for sync's write quota anyway.
 */
export const autoLikeStatsItem = storage.defineItem<AutoLikeStats>('local:autoLikeStats', {
  fallback: EMPTY_STATS,
});

/** Fills in defaults for features added after the user last saved. */
export function withDefaults(saved: Settings | null | undefined): Settings {
  return { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
}
