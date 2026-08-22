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
});

function item(key) {
  const listeners = new Set();
  const api = {
    getValue: async () => state[key],
    setValue: async (value) => {
      state[key] = value;
      listeners.forEach((fn) => fn(value));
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

// The handle the harness drives the page through.
globalThis.__igfStorage = {
  enabledItem,
  settingsItem,
  langItem,
  dmDraftItem,
  partnerAvatarsItem,
  unsendLogItem,
  state,
};

export function withDefaults(saved) {
  return { ...(saved ?? {}) };
}
