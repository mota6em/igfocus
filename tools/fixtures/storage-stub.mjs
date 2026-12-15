/*
 * A stand-in for `src/lib/storage.ts`, so the media UI can be booted into a
 * jsdom page without a browser's storage behind it.
 *
 * The state is read from the page's own global, because the bundle under test
 * carries its own copy of this module — the harness and the code being tested
 * are not the same instance, and the only thing they share is the window. The
 * watchers are real: the UI depends on them to notice a switch thrown while a
 * page is open, and that is a thing worth testing.
 */

const state = (globalThis.__igfState ??= {
  enabled: true,
  settings: {},
  lang: 'en',
  dmDraft: null,
  partnerAvatars: {},
  unsendLog: [],
  focusDays: {},
  focusState: { day: '', snoozeUntil: 0, snoozes: 0 },
  pausedUntil: 0,
  firstRunDone: true,
  daily: {},
  recapWeek: '',
  achievements: {},
  videoRate: 1,
  health: {},
  healthDismissed: {},
  reoffered: true,
  installedAt: 0,
  journey: null,
  totals: {},
  streakNoted: '',
});

function item(key, empty) {
  const listeners = new Set();
  const api = {
    getValue: async () => state[key],
    setValue: async (value) => {
      state[key] = value;
      listeners.forEach((fn) => fn(value));
    },
    removeValue: async () => {
      state[key] = empty;
      listeners.forEach((fn) => fn(empty));
    },
    watch: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return api;
}

export const enabledItem = item('enabled');
export const settingsItem = item('settings');
export const langItem = item('lang');
export const dmDraftItem = item('dmDraft');
export const partnerAvatarsItem = item('partnerAvatars');
export const unsendLogItem = item('unsendLog');
export const focusDaysItem = item('focusDays', {});
export const focusStateItem = item('focusState', { day: '', snoozeUntil: 0, snoozes: 0 });
export const pausedUntilItem = item('pausedUntil', 0);
export const firstRunDoneItem = item('firstRunDone', false);
export const dailyItem = item('daily', {});
export const totalsItem = item('totals', {});
export const unlocksItem = item('achievements', {});
export const recapWeekItem = item('recapWeek', '');
export const streakNotedItem = item('streakNoted', '');
export const videoRateItem = item('videoRate', 1);
export const healthItem = item('health', {});
export const healthDismissedItem = item('healthDismissed', {});
export const reofferedItem = item('reoffered', false);
export const installedAtItem = item('installedAt', 0);
export const journeyItem = item('journey', null);

// The handle the harness drives the page through.
globalThis.__igfStorage = {
  enabledItem,
  videoRateItem,
  healthItem,
  healthDismissedItem,
  settingsItem,
  langItem,
  dmDraftItem,
  partnerAvatarsItem,
  unsendLogItem,
  focusDaysItem,
  focusStateItem,
  pausedUntilItem,
  firstRunDoneItem,
  dailyItem,
  totalsItem,
  unlocksItem,
  recapWeekItem,
  streakNotedItem,
  state,
};

export function withDefaults(saved) {
  return { ...(saved ?? {}) };
}
