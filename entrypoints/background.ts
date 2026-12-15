import type { DeclarativeNetRequest } from 'wxt/browser';
import { activeGhostSignals, GHOST_SIGNALS } from '@/src/config/ghost';
import {
  IG_APP_ID,
  IG_MOBILE_APP_ID,
  IG_MOBILE_UA,
  avatarFromUser,
  isSafeFilename,
  isSavableUrl,
} from '@/src/config/media';
import {
  checkQuota,
  normalizeStats,
  recordLike,
  type AutoLikeStats,
} from '@/src/config/autolike';
import { isAvatarUrl, normalizeHandle } from '@/src/config/support';
import { accrueTick, addUsage, dayKey, trimDays, usageOf, type TickOwner } from '@/src/config/focus';
import {
  addDaily,
  addTotals,
  COUNTERS,
  cleanCounts,
  compactCount,
  isEmpty,
  newlyUnlocked,
  snapshotOf,
  unlock,
  type AchievementId,
} from '@/src/config/stats';
import { detectLang } from '@/src/lib/i18n';
import { markResult } from '@/src/config/journey';
import { readJourney, updateJourney } from '@/src/lib/journey';
import { DEFAULT_SETTINGS, FEATURES } from '@/src/config/features';
import { byePage, updatePage } from '@/src/config/update';
import { PAUSE_MS } from '@/src/config/quiet-copy';
import {
  announcedItem,
  pausedUntilItem,
  autoLikeStatsItem,
  dailyItem,
  enabledItem,
  firstRunDoneItem,
  focusDaysItem,
  installedAtItem,
  journeyItem,
  langItem,
  partnerAvatarsItem,
  reofferedItem,
  settingsItem,
  totalsItem,
  unlocksItem,
  withDefaults,
} from '@/src/lib/storage';
import {
  AUTOLIKE_CLAIM,
  AUTOLIKE_COMMIT,
  AUTOLIKE_STATS,
  FOCUS_TICK,
  MEDIA_SAVE,
  OPEN_ONBOARDING,
  TOGGLE_PAUSE,
  OPEN_POPUP,
  PARTNER_AVATAR,
  AVATAR_HD,
  STATS_ADD,
  STATS_CHECK,
  type AvatarHdReply,
  type AvatarReply,
  type ClaimReply,
  type FocusTickReply,
  type SaveReply,
  type StatsReply,
} from '@/src/lib/messages';
export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    const type = (message as { type?: string })?.type;
    if (type === OPEN_POPUP) void openSettings().then(() => sendResponse({ ok: true }));
    else if (type === AUTOLIKE_CLAIM) void claim().then(sendResponse);
    else if (type === AUTOLIKE_COMMIT)
      void commit((message as { token?: string }).token ?? '').then(sendResponse);
    else if (type === AUTOLIKE_STATS) void readStats().then(sendResponse);
    else if (type === MEDIA_SAVE)
      void saveMedia(message as { url?: string; filename?: string }).then((reply) => {
        if (reply.ok) void statsAdd({ saved: 1 }, undefined, undefined);
        sendResponse(reply);
      });
    else if (type === PARTNER_AVATAR)
      void partnerAvatar((message as { handle?: string }).handle ?? '').then(sendResponse);
    else if (type === AVATAR_HD)
      void avatarHd((message as { id?: unknown }).id, sender.tab?.url).then(sendResponse);
    else if (type === FOCUS_TICK)
      void focusTick((message as { px?: number }).px ?? 0, sender.tab?.id).then(sendResponse);
    else if (type === STATS_ADD) {
      const { counts, tab } = message as { counts?: unknown; tab?: unknown };
      void statsAdd(counts, sender.tab?.id, tab).then(sendResponse);
    } else if (type === STATS_CHECK) void serialize(() => evaluate()).then((unlocked) => sendResponse({ unlocked }));
    else if (type === OPEN_ONBOARDING)
      void openOnboarding((message as { pick?: string }).pick ?? '').then(() => sendResponse({ ok: true }));
    else sendResponse(undefined);

    return true;
  });

  void syncGhostRules();
  browser.runtime.onInstalled.addListener((details) => {
    void syncGhostRules();
    if (details.reason === 'install') {
      const now = Date.now();
      void installedAtItem.setValue(now);
      void journeyItem.setValue({ v: 1, installedAt: now });
      void welcome();
    }
    if (details.reason === 'update') {
      void browser.storage.local.remove('ghostBlocked');
      // An install from before the journey: rebuilt from its settings and counts, once.
      void readJourney();
      void reoffer();
      void announce(details.previousVersion);
    }
  });
  browser.runtime.onStartup.addListener(() => void syncGhostRules());
  void syncBye();
  browser.commands?.onCommand.addListener((command) => {
    if (command === TOGGLE_PAUSE) void togglePause();
  });
  langItem.watch(() => void syncBye());
  enabledItem.watch(() => void syncGhostRules());
  settingsItem.watch(() => void syncGhostRules());
  browser.tabs.onUpdated.addListener((tabId, info) => {
    if (info.status === 'loading') void clearBadge(tabId);
  });
});

async function clearBadge(tabId: number) {
  const api = (browser.action ?? browser.browserAction) as unknown as BadgeApi | undefined;
  try {
    await api?.setBadgeText({ tabId, text: '' });
  } catch {
  }
}

async function reoffer() {
  const [settings, done] = await Promise.all([
    settingsItem.getValue().then(withDefaults),
    reofferedItem.getValue(),
  ]);
  if (done) return;
  await reofferedItem.setValue(true);
  const untouched = FEATURES.every((feature) => settings[feature.id] === DEFAULT_SETTINGS[feature.id]);
  if (untouched) await firstRunDoneItem.setValue(false);
}

function isDevelopment(): Promise<boolean> {
  return (
    browser.management
      ?.getSelf?.()
      .then((self) => self.installType === 'development')
      .catch(() => false) ?? Promise.resolve(false)
  );
}

async function togglePause() {
  const until = await pausedUntilItem.getValue();
  await pausedUntilItem.setValue(until > Date.now() ? 0 : Date.now() + PAUSE_MS);
}

async function syncBye() {
  const [lang, development] = await Promise.all([langItem.getValue(), isDevelopment()]);
  await browser.runtime.setUninstallURL?.(byePage(lang, browser.runtime.getManifest().version, development)).catch(() => undefined);
}

async function announce(previous: string | undefined) {
  const current = browser.runtime.getManifest().version;
  const [announced, lang, development] = await Promise.all([
    announcedItem.getValue(),
    langItem.getValue(),
    isDevelopment(),
  ]);
  const url = updatePage({ previous, current, announced, lang, development });
  if (!url) return;
  await announcedItem.setValue(current);
  await browser.tabs.create({ url, active: true });
}

async function welcome() {
  const lang = detectLang(browser.i18n.getUILanguage());
  await langItem.setValue(lang);
  await openOnboarding('');
}

async function openOnboarding(pick: string) {
  const hash = /^[a-z]{1,12}$/.test(pick) ? `#${pick}` : '';
  await browser.tabs.create({ url: `${browser.runtime.getURL('/onboarding.html')}${hash}` });
}

async function openSettings() {
  // `action` in MV3; `browserAction` in the MV2 build Firefox gets.
  const action = (browser.action ?? browser.browserAction) as
    | (typeof browser.action & { openPopup?: () => Promise<void> })
    | undefined;
  try {
    if (action?.openPopup) {
      await action.openPopup();
      return;
    }
  } catch {
  }

  await browser.windows.create({
    url: browser.runtime.getURL('/popup.html'),
    type: 'popup',
    width: 420,
    height: 660,
  });
}

async function saveMedia(message: { url?: string; filename?: string }): Promise<SaveReply> {
  const url = message.url ?? '';
  const filename = message.filename ?? '';
  if (!isSavableUrl(url)) return { ok: false, error: 'refused' };
  if (!isSafeFilename(filename)) return { ok: false, error: 'name' };
  // Optional since install; a switch turned on before that change has no grant.
  if (!browser.downloads) return { ok: false, error: 'permission' };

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

const RULE_ID_BASE = 1000;
const RULE_IDS_PER_SIGNAL = 20;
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
    const scope = (): DeclarativeNetRequest.RuleConditionType => ({
      requestDomains: ['instagram.com'],
      initiatorDomains: ['instagram.com'],
      resourceTypes: [...GHOST_RESOURCE_TYPES],
      isUrlFilterCaseSensitive: false,
    });

    for (const filter of signal.urlFilters) {
      if (next >= ids.length) break;
      addRules.push({
        id: ids[next],
        priority: 1,
        action: { type: 'block' },
        condition: { ...scope(), urlFilter: filter.replace(/^\*/, '') },
      });
      next += 1;
    }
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
    await browser.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: ALL_RULE_IDS,
      addRules,
    });
  } catch (error) {
    console.error('[IGFocus] could not update Ghost Mode rules', error);
  }
}

const CLAIM_TTL_MS = 15_000;

let pending: { token: string; at: number } | null = null;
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

/*
 * The whole of the screen-time count runs through here, one report at a time.
 *
 * Every open Instagram tab reports in while you are looking at it, and the
 * lease in `accrueTick` decides which of them is billed for the stretch since
 * the last report. Keeping that decision in the worker rather than in the
 * pages is what makes two tabs cost one minute a minute instead of two, and
 * `serialize` is what keeps two reports that land together from each reading
 * the same total and writing it back twice.
 */
let focusOwner: TickOwner | null = null;

/** Set once the journey has its first result, so ticks stop reading it. */
let journeyResultSeen = false;

function focusTick(px: number, tabId: number | undefined): Promise<FocusTickReply> {
  return serialize(async () => {
    const now = Date.now();
    const today = dayKey(now);
    const scrolled = Number.isFinite(px) ? Math.max(0, Math.min(px, 5_000_000)) : 0;

    const { owner, ms } = accrueTick(focusOwner, tabId ?? -1, now);
    focusOwner = owner;

    let days = await focusDaysItem.getValue();
    if (ms > 0 || scrolled > 0) {
      days = trimDays(addUsage(days, today, ms, scrolled));
      await focusDaysItem.setValue(days);
      // Time mode's result is the minutes it counted: that ends the bridge too.
      if (ms > 0 && !journeyResultSeen) {
        journeyResultSeen = true;
        await updateJourney((journey) => markResult(journey, now));
      }
    }

    if (now - lastEvaluated > 60_000) await evaluate(now);

    const day = usageOf(days, today);
    return { day: today, ms: day.ms, px: day.px };
  });
}

const BADGE_COLOR = '#D62976';
const BADGE_OFF_COLOR = '#8A8A98';

type BadgeApi = {
  setBadgeText: (details: { tabId?: number; text: string }) => Promise<void>;
  setBadgeBackgroundColor: (details: { tabId?: number; color: string }) => Promise<void>;
  setBadgeTextColor?: (details: { tabId?: number; color: string }) => Promise<void>;
};

async function setBadge(tabId: number | undefined, raw: unknown) {
  const api = (browser.action ?? browser.browserAction) as unknown as BadgeApi | undefined;
  if (!api || tabId === undefined || tabId < 0) return;
  const count = typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
  const [enabled, settings] = await Promise.all([
    enabledItem.getValue(),
    settingsItem.getValue().then(withDefaults),
  ]);
  const text = !enabled ? 'OFF' : settings.toolbarBadge === false || count === 0 ? '' : compactCount(count);
  try {
    await api.setBadgeBackgroundColor({ tabId, color: enabled ? BADGE_COLOR : BADGE_OFF_COLOR });
    await api.setBadgeTextColor?.({ tabId, color: '#FFFFFF' });
    await api.setBadgeText({ tabId, text });
  } catch {
  }
}

let lastEvaluated = 0;

async function evaluate(now = Date.now()): Promise<AchievementId[]> {
  lastEvaluated = now;
  const [settings, daily, totals, focus, have] = await Promise.all([
    settingsItem.getValue().then(withDefaults),
    dailyItem.getValue(),
    totalsItem.getValue(),
    focusDaysItem.getValue(),
    unlocksItem.getValue(),
  ]);
  const fresh = newlyUnlocked(snapshotOf(settings, daily, totals, focus, dayKey(now)), have);
  if (fresh.length > 0) await unlocksItem.setValue(unlock(have, fresh, now));
  return fresh;
}

function statsAdd(raw: unknown, tabId: number | undefined, tab: unknown): Promise<StatsReply> {
  return serialize(async () => {
    const counts = cleanCounts(raw);
    let unlocked: AchievementId[] = [];
    if (!isEmpty(counts)) {
      const today = dayKey(Date.now());
      const [daily, totals] = await Promise.all([dailyItem.getValue(), totalsItem.getValue()]);
      await Promise.all([
        dailyItem.setValue(addDaily(daily, today, counts)),
        totalsItem.setValue(addTotals(totals, counts)),
      ]);
      // The first thing IGFocus ever did on the page ends the "open Instagram" bridge.
      if (COUNTERS.some((key) => key !== 'visits' && (counts[key] ?? 0) > 0)) {
        await updateJourney((journey) => markResult(journey, Date.now()));
      }
      unlocked = await evaluate();
    }
    if (tab !== undefined) await setBadge(tabId, tab);
    return { unlocked };
  });
}

const AVATAR_TTL = 10080 * 60 * 1000;
const AVATAR_MISS_TTL = 1440 * 60 * 1000;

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

/*
 * The original profile picture, from the one place Instagram serves it to a
 * signed-in user: its Android app's users/{id}/info. A desktop browser asking
 * the same address is told "useragent mismatch", so this request alone (made
 * by the extension, never by a tab: tabIds -1) goes out as the app would send
 * it. Asked only when someone points at, opens or saves a profile picture and
 * the page itself did not already carry the original; one answer per account
 * per session, misses included, so it never repeats itself.
 */
const AVATAR_RULE_ID = 31_000;
const avatarAnswers = new Map<string, Promise<AvatarHdReply>>();
let avatarRule: Promise<void> | null = null;

function ensureAvatarRule(): Promise<void> {
  avatarRule ??= browser.declarativeNetRequest
    .updateSessionRules({
      removeRuleIds: [AVATAR_RULE_ID],
      addRules: [
        {
          id: AVATAR_RULE_ID,
          priority: 1,
          action: {
            type: 'modifyHeaders',
            requestHeaders: [
              { header: 'user-agent', operation: 'set', value: IG_MOBILE_UA },
              { header: 'x-ig-app-id', operation: 'set', value: IG_MOBILE_APP_ID },
            ],
          },
          condition: {
            requestDomains: ['i.instagram.com'],
            urlFilter: '|https://i.instagram.com/api/v1/users/',
            tabIds: [-1],
            resourceTypes: ['xmlhttprequest'],
          },
        },
      ],
    })
    .catch((error) => {
      avatarRule = null;
      throw error;
    });
  return avatarRule;
}

function avatarHd(rawId: unknown, from: string | undefined): Promise<AvatarHdReply> {
  const id = typeof rawId === 'string' && /^\d{1,25}$/.test(rawId) ? rawId : '';
  if (!id || !from || !/^https:\/\/(www\.)?instagram\.com\//.test(from)) return Promise.resolve(null);
  let answer = avatarAnswers.get(id);
  if (!answer) {
    answer = fetchAvatarHd(id);
    avatarAnswers.set(id, answer);
    if (avatarAnswers.size > 200) avatarAnswers.delete(avatarAnswers.keys().next().value as string);
  }
  return answer;
}

async function fetchAvatarHd(id: string): Promise<AvatarHdReply> {
  try {
    await ensureAvatarRule();
    const response = await fetch(`https://i.instagram.com/api/v1/users/${id}/info/`, {
      credentials: 'include',
    });
    if (!response.ok) return null;
    const best = avatarFromUser(((await response.json()) as { user?: unknown })?.user);
    return best ? { url: best.url, width: best.width } : null;
  } catch {
    return null;
  }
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
