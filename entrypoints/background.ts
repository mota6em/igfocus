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
  accrueTick,
  addUsage,
  dayKey,
  daysUpTo,
  trimDays,
  usageOf,
  type TickOwner,
} from '@/src/config/focus';
import { detectLang } from '@/src/lib/i18n';
import {
  autoLikeStatsItem,
  enabledItem,
  focusDaysItem,
  ghostBlockedItem,
  installedAtItem,
  langItem,
  partnerAvatarsItem,
  settingsItem,
  withDefaults,
} from '@/src/lib/storage';
import {
  AUTOLIKE_CLAIM,
  AUTOLIKE_COMMIT,
  AUTOLIKE_STATS,
  FOCUS_TICK,
  GHOST_COUNT,
  MEDIA_SAVE,
  OPEN_POPUP,
  PARTNER_AVATAR,
  type AvatarReply,
  type ClaimReply,
  type FocusTickReply,
  type SaveReply,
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
      void saveMedia(message as { url?: string; filename?: string }).then(sendResponse);
    else if (type === PARTNER_AVATAR)
      void partnerAvatar((message as { handle?: string }).handle ?? '').then(sendResponse);
    else if (type === FOCUS_TICK)
      void focusTick((message as { px?: number }).px ?? 0, sender.tab?.id).then(sendResponse);
    else if (type === GHOST_COUNT)
      void ghostCount((message as { n?: number }).n ?? 0).then(sendResponse);
    else sendResponse(undefined);

    return true;
  });

  void syncGhostRules();
  browser.runtime.onInstalled.addListener((details) => {
    void syncGhostRules();
    if (details.reason === 'install') {
      void installedAtItem.setValue(Date.now());
      void welcome();
    }
  });
  browser.runtime.onStartup.addListener(() => void syncGhostRules());
  enabledItem.watch(() => void syncGhostRules());
  settingsItem.watch(() => void syncGhostRules());
});

const WELCOME_URL = 'https://motasem.dev/igfocus/welcome';

async function welcome() {
  const lang = detectLang(browser.i18n.getUILanguage());
  await langItem.setValue(lang);
  await browser.tabs.create({ url: `${WELCOME_URL}?lang=${lang}` });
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
    }

    const day = usageOf(days, today);
    return { day: today, ms: day.ms, px: day.px };
  });
}

/*
 * Receipts stopped, added to today's total. Sixty days are kept, like the
 * minutes, and the popup sums the last seven. Each report is capped so a page
 * posting to its own window cannot write a headline into the popup.
 */
const GHOST_KEEP_DAYS = 60;
const GHOST_REPORT_CAP = 200;

function ghostCount(raw: number): Promise<{ today: number }> {
  return serialize(async () => {
    const n = Number.isFinite(raw) ? Math.min(Math.max(0, Math.floor(raw)), GHOST_REPORT_CAP) : 0;
    const today = dayKey(Date.now());
    const days = await ghostBlockedItem.getValue();
    if (n > 0) {
      const next: Record<string, number> = {};
      const keep = new Set(daysUpTo(today, GHOST_KEEP_DAYS));
      for (const [day, count] of Object.entries(days)) {
        if (keep.has(day)) next[day] = count;
      }
      next[today] = (next[today] ?? 0) + n;
      await ghostBlockedItem.setValue(next);
      return { today: next[today] };
    }
    return { today: days[today] ?? 0 };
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
