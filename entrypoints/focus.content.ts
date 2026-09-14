import { enabledItem, focusStateItem, langItem, settingsItem, withDefaults } from '@/src/lib/storage';
import {
  EMPTY_STATE,
  FOCUS_ACTION,
  FOCUS_COUNTER,
  FOCUS_LIMIT,
  FOCUS_MASTER,
  IDLE_MS,
  MAX_TICK_MS,
  TICK_MS,
  actionOf,
  dayKey,
  formatDuration,
  limitMsOf,
  limitReached,
  snooze,
  stateFor,
  type FocusAction,
  type FocusState,
} from '@/src/config/focus';
import { fill, pageCopy, pageDir } from '@/src/config/focus-copy';
import { FOCUS_TICK, OPEN_POPUP, type FocusTickReply } from '@/src/lib/messages';
import type { Settings } from '@/src/config/features';
import type { LangCode } from '@/src/lib/i18n';

/*
 * The page half of Focus & Screen Time.
 *
 * It reports in every ten seconds while you are actually here — tab visible,
 * window focused, something moved in the last minute — and the worker decides
 * what that report is worth. Nothing is counted from a tab you left open on
 * another desktop, and nothing at all is counted with the switch off.
 *
 * It also owns the two things you can see: the little clock in the corner, and
 * whatever you asked to happen when you reach your limit.
 */

const CLOCK_MS = 1000;
/** A scroll longer than this is Instagram jumping, not you scrolling. */
const MAX_SCROLL_STEP = 4000;

const BADGE_ID = 'igf-focus-badge';
const VEIL_ID = 'igf-focus-veil';

const FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "Helvetica Neue", Arial, sans-serif';
const INK = '#f4f4f8';
const PANEL = '#131318';
const ACCENT = '#a772ff';
const WARN = '#fb7185';

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_idle',

  async main() {
    if (window.top !== window.self) return;

    let enabled = true;
    let settings: Settings = {};
    let lang: LangCode = 'en';
    let state: FocusState = EMPTY_STATE;

    /** Today's total as the worker last confirmed it. */
    let countedMs = 0;
    let countedDay = '';
    /** What has gone by here since that confirmation. */
    let localMs = 0;
    let pendingPx = 0;

    let lastInput = Date.now();
    let lastSeen = Date.now();
    let lastReport = 0;
    let reporting = false;
    let clock: ReturnType<typeof setInterval> | null = null;

    function armed(): boolean {
      return enabled && settings[FOCUS_MASTER] === true;
    }

    function here(): boolean {
      return (
        document.visibilityState === 'visible' &&
        document.hasFocus() &&
        Date.now() - lastInput < IDLE_MS
      );
    }

    function todayMs(): number {
      return countedMs + localMs;
    }

    function limitMs(): number {
      return limitMsOf(settings[FOCUS_LIMIT]);
    }

    function action(): FocusAction {
      return actionOf(settings[FOCUS_ACTION]);
    }
    function noteInput() {
      lastInput = Date.now();
    }

    for (const event of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const) {
      window.addEventListener(event, noteInput, { capture: true, passive: true });
    }
    window.addEventListener('focus', noteInput);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') noteInput();
    });

    /*
     * The odometer. Instagram scrolls the window on the feed and an inner
     * container in the viewers, so both are counted — the capture phase is the
     * only way to hear a scroll on an element, since those do not bubble.
     */
    const scrollTops = new WeakMap<Element, number>();
    let windowY = window.scrollY;

    function addScroll(delta: number) {
      if (!Number.isFinite(delta) || delta <= 0 || delta > MAX_SCROLL_STEP) return;
      pendingPx += delta;
      noteInput();
    }

    document.addEventListener(
      'scroll',
      (event) => {
        const target = event.target;
        if (target === document || target === document.documentElement || target === document.body) {
          const y = window.scrollY;
          addScroll(Math.abs(y - windowY));
          windowY = y;
          return;
        }
        if (!(target instanceof Element)) return;
        const top = target.scrollTop;
        const previous = scrollTops.get(target);
        scrollTops.set(target, top);
        if (previous !== undefined) addScroll(Math.abs(top - previous));
      },
      { capture: true, passive: true },
    );
    async function report() {
      if (reporting) return;
      reporting = true;
      const sending = pendingPx;
      try {
        const reply = (await browser.runtime.sendMessage({
          type: FOCUS_TICK,
          px: sending,
        })) as FocusTickReply | undefined;

        if (reply && typeof reply.ms === 'number') {
          countedMs = reply.ms;
          countedDay = reply.day;
          localMs = 0;
          pendingPx = Math.max(0, pendingPx - sending);
        }
      } catch {
        // The worker was asleep, or the extension was reloaded under us. The
        // pixels stay pending and the next report carries them.
      }
      reporting = false;
    }

    function tick() {
      const now = Date.now();
      const gap = now - lastSeen;
      lastSeen = now;

      if (!armed()) {
        unmountBadge();
        unmountVeil();
        return;
      }

      const today = dayKey(now);
      if (countedDay !== '' && countedDay !== today) {
        // Midnight, mid-session. Start the new day at nothing rather than
        // showing yesterday's total until the next report lands.
        countedMs = 0;
        countedDay = today;
      }

      if (here() && gap > 0 && gap <= MAX_TICK_MS) localMs += gap;
      if (here() && now - lastReport >= TICK_MS) {
        lastReport = now;
        void report();
      }

      render(now, today);
    }
    function mount(node: HTMLElement) {
      const root = document.body ?? document.documentElement;
      if (node.parentElement !== root) root.appendChild(node);
    }

    let badge: HTMLButtonElement | null = null;
    let badgeOver: boolean | null = null;
    let badgeText = '';

    function unmountBadge() {
      badge?.remove();
      badge = null;
      badgeOver = null;
      badgeText = '';
    }

    /*
     * The clock is there when asked for — and, whatever was asked, once the
     * limit is reached and the page has been drained of colour. A grey
     * Instagram with nothing on it to say why reads as a broken site; the
     * red clock is the why. The curtain explains itself and needs no help.
     */
    function renderBadge(over: boolean) {
      const wanted = settings[FOCUS_COUNTER] === true || (over && action() === 'fade');
      if (!wanted) {
        unmountBadge();
        return;
      }

      const text = formatDuration(todayMs(), lang);
      // This runs once a second for as long as Instagram is open, so it does
      // as little as a second's worth of change requires: the styles are
      // rewritten when the colour changes and never otherwise.
      if (badge && badgeOver === over && badgeText === text && badge.isConnected) return;

      if (!badge) {
        badge = document.createElement('button');
        badge.id = BADGE_ID;
        badge.type = 'button';
        badge.addEventListener('click', () => {
          void browser.runtime.sendMessage({ type: OPEN_POPUP });
        });
      }

      badge.dir = pageDir(lang);
      badge.title = pageCopy(lang).badge;
      badge.setAttribute('aria-label', pageCopy(lang).badge);
      badge.textContent = text;
      badgeText = text;
      badgeOver = over;
      badge.style.cssText = [
        'position:fixed',
        'bottom:16px',
        'inset-inline-start:16px',
        'z-index:2147483645',
        'margin:0',
        `padding:6px 11px`,
        'border:1px solid rgba(255,255,255,0.14)',
        'border-radius:999px',
        `background:${PANEL}`,
        `color:${over ? WARN : INK}`,
        `font:600 12px/1 ${FONT}`,
        'letter-spacing:0.01em',
        'cursor:pointer',
        'box-shadow:0 6px 18px rgba(0,0,0,0.28)',
        'opacity:0.9',
        'transition:opacity 150ms ease-out',
      ].join(';');

      mount(badge);
    }
    let veil: HTMLDivElement | null = null;
    let veilMode: FocusAction | null = null;
    let spentLine: HTMLParagraphElement | null = null;
    let extendedLine: HTMLParagraphElement | null = null;

    function unmountVeil() {
      veil?.remove();
      veil = null;
      veilMode = null;
      spentLine = null;
      extendedLine = null;
    }

    /*
     * Fading is a veil the pointer goes straight through: the page keeps
     * working, it just stops being worth looking at. It is a fixed overlay
     * rather than a filter on the page, because a filter on <html> would give
     * every fixed element on Instagram a new containing block and move half
     * the site.
     */
    function buildFade(): HTMLDivElement {
      const node = document.createElement('div');
      node.id = VEIL_ID;
      node.setAttribute('aria-hidden', 'true');
      node.style.cssText = [
        'position:fixed',
        'inset:0',
        'z-index:2147483644',
        'pointer-events:none',
        'backdrop-filter:grayscale(1) brightness(0.82)',
        '-webkit-backdrop-filter:grayscale(1) brightness(0.82)',
        'background:transparent',
      ].join(';');
      return node;
    }

    function button(label: string, primary: boolean): HTMLButtonElement {
      const node = document.createElement('button');
      node.type = 'button';
      node.textContent = label;
      node.style.cssText = [
        'appearance:none',
        'margin:0',
        'padding:9px 14px',
        'border-radius:10px',
        `border:1px solid ${primary ? ACCENT : 'rgba(255,255,255,0.18)'}`,
        `background:${primary ? ACCENT : 'transparent'}`,
        `color:${primary ? '#121217' : INK}`,
        `font:600 13px/1.2 ${FONT}`,
        'cursor:pointer',
      ].join(';');
      return node;
    }

    function buildCurtain(): HTMLDivElement {
      const copy = pageCopy(lang);
      const node = document.createElement('div');
      node.id = VEIL_ID;
      node.setAttribute('role', 'dialog');
      node.setAttribute('aria-modal', 'true');
      node.setAttribute('aria-label', copy.title);
      node.dir = pageDir(lang);
      node.style.cssText = [
        'position:fixed',
        'inset:0',
        'z-index:2147483646',
        'display:flex',
        'align-items:center',
        'justify-content:center',
        'padding:24px',
        'background:rgba(6,6,9,0.74)',
        'backdrop-filter:blur(7px) grayscale(1)',
        '-webkit-backdrop-filter:blur(7px) grayscale(1)',
      ].join(';');

      const panel = document.createElement('div');
      panel.style.cssText = [
        'box-sizing:border-box',
        'width:min(380px,100%)',
        'margin:0',
        'padding:26px 24px 20px',
        'border:1px solid rgba(255,255,255,0.10)',
        'border-radius:18px',
        `background:${PANEL}`,
        `color:${INK}`,
        `font:400 13px/1.55 ${FONT}`,
        'text-align:center',
        'box-shadow:0 24px 60px rgba(0,0,0,0.55)',
      ].join(';');

      const mark = document.createElement('div');
      mark.style.cssText = `margin:0 0 12px;color:${ACCENT}`;
      mark.innerHTML = `
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.6" />
          <path d="M6.6 12c1.9-2.7 3.7-4 5.4-4s3.5 1.3 5.4 4c-1.9 2.7-3.7 4-5.4 4s-3.5-1.3-5.4-4Z" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
        </svg>`;

      const title = document.createElement('h2');
      title.textContent = fill(copy.title, { limit: formatDuration(limitMs(), lang) });
      title.style.cssText = `margin:0 0 8px;font:600 17px/1.3 ${FONT};color:${INK};letter-spacing:-0.01em`;

      const body = document.createElement('p');
      body.textContent = copy.body;
      body.style.cssText = 'margin:0 0 4px;color:rgba(244,244,248,0.72)';

      spentLine = document.createElement('p');
      spentLine.style.cssText = 'margin:0 0 18px;color:rgba(244,244,248,0.72)';

      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap';

      const more = button(copy.more, true);
      more.addEventListener('click', () => void extend());

      const leave = button(copy.leave, false);
      leave.addEventListener('click', () => {
        location.href = 'about:blank';
      });

      extendedLine = document.createElement('p');
      extendedLine.style.cssText =
        'margin:14px 0 0;font-size:11px;color:rgba(244,244,248,0.45)';

      row.append(more, leave);
      panel.append(mark, title, body, spentLine, row, extendedLine);
      node.append(panel);
      return node;
    }

    async function extend() {
      const now = Date.now();
      state = snooze(state, dayKey(now), now);
      await focusStateItem.setValue(state);
      unmountVeil();
    }
    function render(now: number, today: string) {
      const limit = limitMs();
      const stopped = limitReached(todayMs(), limit, state, today, now);

      renderBadge(stopped);

      const mode = action();
      if (!stopped || mode === 'nudge') {
        unmountVeil();
        return;
      }

      if (veilMode !== mode) {
        unmountVeil();
        veil = mode === 'curtain' ? buildCurtain() : buildFade();
        veilMode = mode;
      }

      if (spentLine) {
        spentLine.textContent = fill(pageCopy(lang).spent, {
          time: formatDuration(todayMs(), lang),
        });
      }
      if (extendedLine) {
        const count = stateFor(state, today).snoozes;
        extendedLine.textContent = count > 0 ? fill(pageCopy(lang).extended, { n: count }) : '';
      }

      // Instagram rebuilds whole branches of the page as you navigate it; if
      // ours went with one, it goes back.
      if (veil) mount(veil);
    }

    function start() {
      if (clock !== null) return;
      lastSeen = Date.now();
      clock = setInterval(tick, CLOCK_MS);
    }

    function stop() {
      if (clock !== null) clearInterval(clock);
      clock = null;
      unmountBadge();
      unmountVeil();
    }

    function sync() {
      if (armed()) start();
      else stop();
    }
    [enabled, settings, lang, state] = await Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue().then(withDefaults),
      langItem.getValue(),
      focusStateItem.getValue(),
    ]);

    sync();

    enabledItem.watch((value) => {
      enabled = value;
      sync();
    });
    settingsItem.watch((value) => {
      settings = withDefaults(value);
      // The action or the counter may have changed under us; rebuild on the
      // next tick rather than leaving the old one on screen.
      veilMode = null;
      sync();
    });
    langItem.watch((value) => {
      lang = value;
      veilMode = null;
    });
    focusStateItem.watch((value) => {
      // Five more minutes taken in one tab is five more minutes in all of them.
      state = value ?? EMPTY_STATE;
    });
  },
});
