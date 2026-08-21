import {
  AUTOLIKE_AVAILABLE,
  AUTOLIKE_MASTER,
  AUTOLIKE_RATE,
  DEFAULT_RATE,
  LIKE_LABEL,
  SPONSORED_LABEL,
  UNLIKE_LABEL,
  rollDelay,
  rollSessionRate,
} from '@/src/config/autolike';
import { enabledItem, settingsItem, withDefaults } from '@/src/lib/storage';
import { AUTOLIKE_CLAIM, AUTOLIKE_COMMIT, type ClaimReply } from '@/src/lib/messages';
import type { Settings } from '@/src/config/features';

/**
 * Story Auto-Liker.
 *
 * Its own content script rather than another branch inside the main one: this
 * is the only part of IGFocus that *acts* on Instagram instead of hiding
 * things, and keeping it separate means the rest of the extension can't
 * accidentally hold it open, or be held open by it.
 *
 * Shape of one story:
 *
 *   story appears → roll the dice (most stories are skipped) → wait 4–8.5s
 *   → ask the background whether the budget allows it → click → tell the
 *   background it happened.
 *
 * Everything is per-story: navigating away, tabbing out, or the user liking it
 * themselves cancels the pending action, and nothing is ever retried. A story
 * that got away is exactly what natural browsing looks like.
 *
 * On `isTrusted`: it cannot be forged from an extension's isolated world, and
 * nothing here pretends otherwise. What the click does emulate is the rest of
 * the sequence a real tap produces — pointer events, a mousedown/mouseup pair,
 * real coordinates a few pixels off the button's centre — which is what
 * React's synthetic handlers actually read.
 */
export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_idle',

  async main() {
    // Under patch: the script loads but never observes, never times anything
    // and never clicks. Bailing here rather than inside `armed()` means a
    // locked feature costs the page nothing at all.
    if (!AUTOLIKE_AVAILABLE) return;

    let enabled = true;
    let settings: Settings = {};

    /** The story currently under consideration, keyed by its URL. */
    let currentKey = '';
    let timer: ReturnType<typeof setTimeout> | null = null;
    /** Stories already decided on, so a re-render never re-rolls the dice. */
    const handled = new Set<string>();

    /** One ratio for the whole session, drawn from the chosen band. */
    let sessionRate = rollSessionRate(DEFAULT_RATE);

    function armed(): boolean {
      return enabled && settings[AUTOLIKE_MASTER] === true;
    }

    /* ── Finding the heart ────────────────────────────────────────────── */

    function storyRoot(): HTMLElement | null {
      if (!location.pathname.startsWith('/stories/')) return null;
      // A story opened from the feed is a dialog; the direct URL renders in main.
      return (
        document.querySelector<HTMLElement>('[role="dialog"] section') ??
        document.querySelector<HTMLElement>('[role="dialog"]') ??
        document.querySelector<HTMLElement>('main')
      );
    }

    interface Heart {
      button: HTMLElement;
      liked: boolean;
    }

    /**
     * The story viewer keeps the neighbouring stories in the DOM, so "the"
     * heart is chosen by position: visible, in the lower half of the viewport,
     * nearest the horizontal centre. That's the active story's action bar.
     */
    function findHeart(root: HTMLElement): Heart | null {
      const centre = window.innerWidth / 2;
      let best: { heart: Heart; distance: number } | null = null;

      for (const svg of root.querySelectorAll<SVGElement>('svg[aria-label]')) {
        const label = svg.getAttribute('aria-label') ?? '';
        const liked = UNLIKE_LABEL.test(label);
        if (!liked && !LIKE_LABEL.test(label.trim())) continue;

        const button = svg.closest<HTMLElement>('[role="button"], button');
        if (!button) continue;

        const rect = button.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.height > 56) continue; // an action icon, not a banner
        if (rect.top < window.innerHeight * 0.4) continue;

        const distance = Math.abs(rect.left + rect.width / 2 - centre);
        if (!best || distance < best.distance) best = { heart: { button, liked }, distance };
      }

      return best?.heart ?? null;
    }

    /**
     * Identity of the story on screen.
     *
     * The URL carries the story id most of the time, but not always — opening
     * a reel from the tray can leave it at `/stories/<user>/` for the whole
     * run, which would make every story after the first look like the same
     * one. The media source is the tiebreaker: it changes on every slide.
     */
    function storyKey(root: HTMLElement): string {
      let widest: HTMLElement | null = null;
      let widestWidth = 0;
      for (const media of root.querySelectorAll<HTMLImageElement | HTMLVideoElement>('img, video')) {
        const rect = media.getBoundingClientRect();
        // Avatars and the tray's thumbnails are small; the story itself isn't.
        if (rect.width < 160 || rect.width <= widestWidth) continue;
        widest = media;
        widestWidth = rect.width;
      }

      const src =
        widest instanceof HTMLVideoElement
          ? widest.currentSrc || widest.src
          : (widest as HTMLImageElement | null)?.currentSrc || '';
      // A video streams through MSE, so its `currentSrc` is a blob: URL that is
      // re-minted on every re-render — as identity it would make one story look
      // like several. Those fall back to the URL alone.
      if (!src || src.startsWith('blob:') || src.startsWith('data:')) return location.pathname;

      let fingerprint = '';
      try {
        // The path alone: Instagram's CDN query string carries per-request
        // signatures that would change identity without the story changing.
        fingerprint = src ? new URL(src, location.href).pathname : '';
      } catch {
        fingerprint = src.slice(0, 120);
      }
      return `${location.pathname}|${fingerprint}`;
    }

    function isSponsored(root: HTMLElement): boolean {
      const header = root.querySelector('header')?.textContent ?? '';
      return SPONSORED_LABEL.test(header);
    }

    /* ── The click ────────────────────────────────────────────────────── */

    function clickLike(button: HTMLElement) {
      const rect = button.getBoundingClientRect();
      // A few pixels off centre, never the same spot twice: a real finger
      // doesn't hit the geometric middle of a 24px icon.
      const x = rect.left + rect.width / 2 + (Math.random() - 0.5) * rect.width * 0.4;
      const y = rect.top + rect.height / 2 + (Math.random() - 0.5) * rect.height * 0.4;

      const base: MouseEventInit & PointerEventInit = {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
        clientX: Math.round(x),
        clientY: Math.round(y),
        screenX: Math.round(window.screenX + x),
        screenY: Math.round(window.screenY + y),
        button: 0,
        buttons: 1,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
      };

      // The full sequence, in the order a browser emits it. React reads
      // pointer and mouse events, not just `click`, and a lone `click` on a
      // pointer-driven control is itself an odd-looking signal.
      button.dispatchEvent(new PointerEvent('pointerover', base));
      button.dispatchEvent(new PointerEvent('pointerenter', { ...base, bubbles: false }));
      button.dispatchEvent(new MouseEvent('mouseover', base));
      button.dispatchEvent(new PointerEvent('pointermove', { ...base, buttons: 0 }));
      button.dispatchEvent(new MouseEvent('mousemove', { ...base, buttons: 0 }));
      button.dispatchEvent(new PointerEvent('pointerdown', base));
      button.dispatchEvent(new MouseEvent('mousedown', base));
      button.focus?.();
      button.dispatchEvent(new PointerEvent('pointerup', { ...base, buttons: 0 }));
      button.dispatchEvent(new MouseEvent('mouseup', { ...base, buttons: 0 }));
      button.dispatchEvent(new MouseEvent('click', { ...base, buttons: 0, detail: 1 }));
    }

    /* ── Per-story flow ───────────────────────────────────────────────── */

    function cancel() {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    }

    function consider() {
      if (!armed()) {
        cancel();
        currentKey = '';
        return;
      }

      const root = storyRoot();
      if (!root) {
        cancel();
        currentKey = '';
        return;
      }

      const key = storyKey(root);
      if (key === currentKey) return;

      // A new story: whatever was scheduled for the previous one is void.
      cancel();
      currentKey = key;
      if (handled.has(key)) return;
      handled.add(key);
      // The set only exists to stop re-rolls inside one viewing session.
      if (handled.size > 400) handled.clear();

      if (isSponsored(root)) return;
      // The dice, before anything is scheduled: most stories end here.
      if (Math.random() > sessionRate) return;

      timer = setTimeout(() => {
        timer = null;
        void attempt(key);
      }, rollDelay());
    }

    async function attempt(key: string) {
      // Everything is re-checked at click time, not at schedule time — four to
      // eight seconds is long enough for all of it to have changed.
      if (!armed()) return;
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return;

      const root = storyRoot();
      if (!root) return;
      // Still the same story it was when this was scheduled, or nothing.
      if (storyKey(root) !== key) return;

      const heart = findHeart(root);
      // Already liked — by the user, or by us on a story that looped round.
      if (!heart || heart.liked) return;

      const reply = (await browser.runtime.sendMessage({ type: AUTOLIKE_CLAIM })) as
        | ClaimReply
        | undefined;
      if (!reply?.allow) return;

      // Between the claim and here is one message round-trip; the story can
      // still have moved on, and a claim that isn't committed costs nothing.
      if (storyKey(root) !== key || !document.hasFocus()) return;

      const stillThere = findHeart(root);
      if (!stillThere || stillThere.liked) return;

      clickLike(stillThere.button);
      await browser.runtime.sendMessage({ type: AUTOLIKE_COMMIT, token: reply.token });
    }

    /* ── Wiring ───────────────────────────────────────────────────────── */

    [enabled, settings] = await Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue().then(withDefaults),
    ]);
    sessionRate = rollSessionRate(String(settings[AUTOLIKE_RATE] ?? DEFAULT_RATE));

    enabledItem.watch((value) => {
      enabled = value;
      consider();
    });
    settingsItem.watch((value) => {
      settings = withDefaults(value);
      sessionRate = rollSessionRate(String(settings[AUTOLIKE_RATE] ?? DEFAULT_RATE));
      consider();
    });

    // Stories advance without a navigation event of their own, so the observer
    // is what actually drives this; the rest is belt and braces.
    let pass: ReturnType<typeof setTimeout> | null = null;
    const schedulePass = () => {
      if (pass !== null) return;
      pass = setTimeout(() => {
        pass = null;
        consider();
      }, 120);
    };

    new MutationObserver(schedulePass).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    window.addEventListener('popstate', schedulePass);
    window.addEventListener('igf:navigate', schedulePass);
    // Tabbing away mid-timeout drops the pending like rather than queueing it.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') cancel();
    });
    window.addEventListener('blur', cancel);

    consider();
  },
});
