import type { DeclarativeNetRequest } from 'wxt/browser';
import { activeGhostSignals, GHOST_SIGNALS } from '@/src/config/ghost';
import { enabledItem, settingsItem, withDefaults } from '@/src/lib/storage';

/**
 * Two jobs:
 *
 * 1. The sidebar row injected into Instagram can't open the toolbar popup
 *    itself, so it asks the background to do it.
 * 2. Ghost Mode's network rules. declarativeNetRequest is the only blocker
 *    that survives a sleeping service worker — the rules live in the browser,
 *    not in this script, so what they cover has to be re-stated whenever the
 *    settings change rather than checked per request.
 */
export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: unknown) => {
    if ((message as { type?: string })?.type !== 'igfocus:open') return;
    void openSettings();
  });

  void syncGhostRules();
  browser.runtime.onInstalled.addListener(() => void syncGhostRules());
  browser.runtime.onStartup.addListener(() => void syncGhostRules());
  enabledItem.watch(() => void syncGhostRules());
  settingsItem.watch(() => void syncGhostRules());
});

async function openSettings() {
  // openPopup() is Chrome 127+ and needs a user gesture it may not have
  // inherited through the message hop, so a real window is the fallback.
  const action = browser.action as typeof browser.action & {
    openPopup?: () => Promise<void>;
  };
  try {
    if (action.openPopup) {
      await action.openPopup();
      return;
    }
  } catch {
    // fall through
  }

  await browser.windows.create({
    url: browser.runtime.getURL('/popup.html'),
    type: 'popup',
    width: 400,
    height: 620,
  });
}

/* ── Ghost Mode rules ────────────────────────────────────────────────────
   Ids are derived from the signal's position rather than allocated, so the
   same toggle always owns the same ids and a stale rule can never outlive
   the feature that created it.                                            */

const RULE_ID_BASE = 1000;
const RULE_IDS_PER_SIGNAL = 20;

/** sendBeacon lands as `ping`; `other` catches the transports Chrome won't name. */
const GHOST_RESOURCE_TYPES = ['xmlhttprequest', 'ping', 'other'] as const;

function ruleIdsFor(signalIndex: number): number[] {
  const start = RULE_ID_BASE + signalIndex * RULE_IDS_PER_SIGNAL;
  return Array.from({ length: RULE_IDS_PER_SIGNAL }, (_, offset) => start + offset);
}

const ALL_RULE_IDS = GHOST_SIGNALS.flatMap((_, index) => ruleIdsFor(index));

async function syncGhostRules() {
  const [enabled, settings] = await Promise.all([
    enabledItem.getValue(),
    settingsItem.getValue().then(withDefaults),
  ]);

  const active = new Set(activeGhostSignals(enabled, settings).map((signal) => signal.id));
  const addRules: DeclarativeNetRequest.Rule[] = [];

  GHOST_SIGNALS.forEach((signal, signalIndex) => {
    if (!active.has(signal.id)) return;
    const ids = ruleIdsFor(signalIndex);
    signal.urlFilters.forEach((filter, filterIndex) => {
      if (filterIndex >= ids.length) return;
      // A urlFilter already matches as a substring, so the leading wildcard
      // the interceptor's regexes need is only noise to Chrome — and `*` at
      // the start is close enough to the `|` anchor to be worth not risking.
      const urlFilter = filter.replace(/^\*/, '');
      addRules.push({
        id: ids[filterIndex],
        priority: 1,
        action: { type: 'block' },
        condition: {
          urlFilter,
          // Both ends scoped to Instagram: without this the same path on
          // another site would match, and the extension has no business there.
          requestDomains: ['instagram.com'],
          initiatorDomains: ['instagram.com'],
          resourceTypes: [...GHOST_RESOURCE_TYPES],
        },
      });
    });
  });

  try {
    // Removing every id we own, always, is what makes this idempotent: the
    // browser keeps dynamic rules across restarts and updates.
    await browser.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: ALL_RULE_IDS,
      addRules,
    });
  } catch (error) {
    console.error('[IGFocus] could not update Ghost Mode rules', error);
  }
}
