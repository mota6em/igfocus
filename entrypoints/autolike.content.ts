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
export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_idle',

  async main() {
    if (!AUTOLIKE_AVAILABLE) return;

    let enabled = true;
    let settings: Settings = {};
    let currentKey = '';
    let timer: ReturnType<typeof setTimeout> | null = null;
    const handled = new Set<string>();
    let sessionRate = rollSessionRate(DEFAULT_RATE);

    function armed(): boolean {
      return enabled && settings[AUTOLIKE_MASTER] === true;
    }

    function storyRoot(): HTMLElement | null {
      if (!location.pathname.startsWith('/stories/')) return null;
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
        if (rect.height > 56) continue;
        if (rect.top < window.innerHeight * 0.4) continue;

        const distance = Math.abs(rect.left + rect.width / 2 - centre);
        if (!best || distance < best.distance) best = { heart: { button, liked }, distance };
      }

      return best?.heart ?? null;
    }
    function storyKey(root: HTMLElement): string {
      let widest: HTMLElement | null = null;
      let widestWidth = 0;
      for (const media of root.querySelectorAll<HTMLImageElement | HTMLVideoElement>('img, video')) {
        const rect = media.getBoundingClientRect();
        if (rect.width < 160 || rect.width <= widestWidth) continue;
        widest = media;
        widestWidth = rect.width;
      }

      const src =
        widest instanceof HTMLVideoElement
          ? widest.currentSrc || widest.src
          : (widest as HTMLImageElement | null)?.currentSrc || '';
      if (!src || src.startsWith('blob:') || src.startsWith('data:')) return location.pathname;

      let fingerprint = '';
      try {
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

    function clickLike(button: HTMLElement) {
      const rect = button.getBoundingClientRect();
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
      cancel();
      currentKey = key;
      if (handled.has(key)) return;
      handled.add(key);
      if (handled.size > 400) handled.clear();

      if (isSponsored(root)) return;
      if (Math.random() > sessionRate) return;

      timer = setTimeout(() => {
        timer = null;
        void attempt(key);
      }, rollDelay());
    }

    async function attempt(key: string) {
      if (!armed()) return;
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return;

      const root = storyRoot();
      if (!root) return;
      if (storyKey(root) !== key) return;

      const heart = findHeart(root);
      if (!heart || heart.liked) return;

      const reply = (await browser.runtime.sendMessage({ type: AUTOLIKE_CLAIM })) as
        | ClaimReply
        | undefined;
      if (!reply?.allow) return;
      if (storyKey(root) !== key || !document.hasFocus()) return;

      const stillThere = findHeart(root);
      if (!stillThere || stillThere.liked) return;

      clickLike(stillThere.button);
      await browser.runtime.sendMessage({ type: AUTOLIKE_COMMIT, token: reply.token });
    }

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
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') cancel();
    });
    window.addEventListener('blur', cancel);

    consider();
  },
});
