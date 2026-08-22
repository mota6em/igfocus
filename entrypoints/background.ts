import type { DeclarativeNetRequest } from 'wxt/browser';
import { activeGhostSignals, GHOST_SIGNALS } from '@/src/config/ghost';
import { isSafeFilename, isSavableUrl } from '@/src/config/media';
import {
  checkQuota,
  normalizeStats,
  recordLike,
  type AutoLikeStats,
} from '@/src/config/autolike';
import { isAvatarUrl, normalizeHandle } from '@/src/config/support';
import {
  autoLikeStatsItem,
  enabledItem,
  partnerAvatarsItem,
  settingsItem,
  withDefaults,
} from '@/src/lib/storage';
import {
  AUTOLIKE_CLAIM,
  AUTOLIKE_COMMIT,
  AUTOLIKE_STATS,
  MEDIA_SAVE,
  OPEN_POPUP,
  PARTNER_AVATAR,
  type AvatarReply,
  type ClaimReply,
  type SaveReply,
} from '@/src/lib/messages';

/**
 * Three jobs:
 *
 * 1. The sidebar row injected into Instagram can't open the toolbar popup
 *    itself, so it asks the background to do it.
 * 2. Ghost Mode's network rules. declarativeNetRequest is the only blocker
 *    that survives a sleeping service worker — the rules live in the browser,
 *    not in this script, so what they cover has to be re-stated whenever the
 *    settings change rather than checked per request.
 * 3. The Auto-Liker's budget. Every tab asks here before it clicks, because
 *    the limit belongs to the account and a tab only knows about itself.
 * 4. Saving media. `chrome.downloads` is background-only, and it is also the
 *    one way to pull a file off Instagram's CDN without the extension needing
 *    read access to the CDN itself — the browser fetches it, not us.
 */
export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const type = (message as { type?: string })?.type;

    // Every branch answers, and the listener always keeps the channel open for
    // it: a sender left waiting on a reply that never comes is a hung await on
    // the other side, which for the Auto-Liker means a story silently skipped.
    if (type === OPEN_POPUP) void openSettings().then(() => sendResponse({ ok: true }));
    else if (type === AUTOLIKE_CLAIM) void claim().then(sendResponse);
    else if (type === AUTOLIKE_COMMIT)
      void commit((message as { token?: string }).token ?? '').then(sendResponse);
    else if (type === AUTOLIKE_STATS) void readStats().then(sendResponse);
    else if (type === MEDIA_SAVE)
      void saveMedia(message as { url?: string; filename?: string }).then(sendResponse);
    else if (type === PARTNER_AVATAR)
      void partnerAvatar((message as { handle?: string }).handle ?? '').then(sendResponse);
    else sendResponse(undefined);

    return true;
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
    width: 740,
    height: 660,
  });
}

/* ── Saving media ────────────────────────────────────────────────────────
   `conflictAction: 'uniquify'` rather than overwrite: two stories a minute
   apart can carry the same media id, and losing the first one to the second
   is not what "save all" was asked to do.                                   */

async function saveMedia(message: { url?: string; filename?: string }): Promise<SaveReply> {
  const url = message.url ?? '';
  const filename = message.filename ?? '';
  // Instagram's own hosts, and a name that stays inside the folder it claims
  // to be in. Both are asserted by `npm run check:media`.
  if (!isSavableUrl(url)) return { ok: false, error: 'refused' };
  if (!isSafeFilename(filename)) return { ok: false, error: 'name' };

  try {
    const id = await browser.downloads.download({
      url,
      filename,
      conflictAction: 'uniquify',
      saveAs: false,
    });
    return { ok: true, id };
  } catch (error) {
    return { ok: false, error: String(error) };
  }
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
    let next = 0;

    // Both ends scoped to Instagram: without this the same path on another
    // site would match, and the extension has no business there.
    const scope = (): DeclarativeNetRequest.RuleConditionType => ({
      requestDomains: ['instagram.com'],
      initiatorDomains: ['instagram.com'],
      resourceTypes: [...GHOST_RESOURCE_TYPES],
      isUrlFilterCaseSensitive: false,
    });

    for (const filter of signal.urlFilters) {
      if (next >= ids.length) break;
      // A urlFilter already matches as a substring, so the leading wildcard
      // the interceptor's regexes need is only noise to Chrome — and `*` at
      // the start is close enough to the `|` anchor to be worth not risking.
      addRules.push({
        id: ids[next],
        priority: 1,
        action: { type: 'block' },
        condition: { ...scope(), urlFilter: filter.replace(/^\*/, '') },
      });
      next += 1;
    }

    // The receipts that can only be told apart by their query string. This is
    // also the one place a request from inside Instagram's SharedWorker can be
    // stopped without being able to read its body.
    for (const pattern of signal.urlPatterns ?? []) {
      if (next >= ids.length) break;
      addRules.push({
        id: ids[next],
        priority: 1,
        action: { type: 'block' },
        condition: { ...scope(), regexFilter: pattern.source },
      });
      next += 1;
    }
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


/* ── Auto-Liker budget ───────────────────────────────────────────────────
   Claim, then commit. A claim asks "may I like something right now"; the
   commit is sent only once the click has actually gone into the page, so a
   story that turned out to be liked already, or a heart that vanished
   mid-timeout, costs the user nothing.

   Two open story viewers would otherwise both pass the same check in the same
   millisecond, so a claim is exclusive: one outstanding at a time, and it
   expires by itself if its tab is closed before committing.                */

const CLAIM_TTL_MS = 15_000;

let pending: { token: string; at: number } | null = null;

/** Read-modify-write on storage is not atomic, so every path shares one chain. */
let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
}

function claim(): Promise<ClaimReply> {
  return serialize(async () => {
    const now = Date.now();

    if (pending && now - pending.at < CLAIM_TTL_MS) {
      const stats = normalizeStats(await autoLikeStatsItem.getValue(), now);
      return {
        allow: false,
        reason: 'spacing',
        retryAt: pending.at + CLAIM_TTL_MS,
        stats,
      } satisfies ClaimReply;
    }

    const verdict = checkQuota(await autoLikeStatsItem.getValue(), now);
    // Persist the rollover either way: a denial is also where an expired day
    // or hour window gets written back.
    await autoLikeStatsItem.setValue(verdict.stats);

    if (!verdict.allow) {
      pending = null;
      return verdict satisfies ClaimReply;
    }

    const token = `${now}-${Math.random().toString(36).slice(2, 10)}`;
    pending = { token, at: now };
    return { allow: true, token, stats: verdict.stats } satisfies ClaimReply;
  });
}

function commit(token: string): Promise<{ stats: AutoLikeStats }> {
  return serialize(async () => {
    const now = Date.now();
    if (!pending || pending.token !== token) {
      // A stale or duplicated commit. Never let it spend budget.
      return { stats: normalizeStats(await autoLikeStatsItem.getValue(), now) };
    }
    pending = null;
    const stats = recordLike(await autoLikeStatsItem.getValue(), now);
    await autoLikeStatsItem.setValue(stats);
    return { stats };
  });
}

function readStats(): Promise<{ stats: AutoLikeStats }> {
  return serialize(async () => {
    const now = Date.now();
    const stats = normalizeStats(await autoLikeStatsItem.getValue(), now);
    return { stats };
  });
}

const AVATAR_TTL = 10080 * 60 * 1000;
const AVATAR_MISS_TTL = 1440 * 60 * 1000;
const IG_APP_ID = '936619743392459';

async function partnerAvatar(rawHandle: string): Promise<AvatarReply> {
  const handle = normalizeHandle(rawHandle);
  if (!handle) return { url: null };

  const cache = await partnerAvatarsItem.getValue();
  const entry = cache[handle];
  if (entry && Date.now() - entry.at < (entry.url ? AVATAR_TTL : AVATAR_MISS_TTL)) {
    return { url: entry.url };
  }

  const url = await fetchAvatar(handle);
  await partnerAvatarsItem.setValue({ ...cache, [handle]: { url, at: Date.now() } });
  return { url };
}

async function fetchAvatar(handle: string): Promise<string | null> {
  try {
    const response = await fetch(
      `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(handle)}`,
      { headers: { 'x-ig-app-id': IG_APP_ID }, credentials: 'include' },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as {
      data?: { user?: { profile_pic_url_hd?: string; profile_pic_url?: string } };
    };
    const user = body?.data?.user;
    const found = user?.profile_pic_url_hd || user?.profile_pic_url || '';
    return found && isAvatarUrl(found) ? found : null;
  } catch {
    return null;
  }
}
