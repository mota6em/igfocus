import './style.css';
import { enabledItem, langItem, settingsItem, withDefaults } from '@/src/lib/storage';
import { activeGhostSignals } from '@/src/config/ghost';
import { FEATURES, RELOAD_ON_ENABLE, type Settings } from '@/src/config/features';

const TAB_TITLE = 'IGFocus';

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_start',
  cssInjectionMode: 'manifest',
  // Ghost Mode's page-world half runs in every frame, because Instagram can
  // reach an unpatched `fetch` through one. This side has to be there too or
  // those frames would never learn which signals are armed — see
  // `runGhostBridge` below, which is all a subframe runs.
  allFrames: true,
  matchOriginAsFallback: true,

  async main() {
    // Everything below this point is the top document's job: one nav button,
    // one set of classes on one <html>, one redirect.
    if (window.top !== window.self) {
      await runGhostBridge();
      return;
    }

    const root = document.documentElement;
    let settings: Settings = {};
    let enabled = true;
    /** The last title Instagram set, so turning the rename off can put it back. */
    let siteTitle = '';

    /* ── Applying state ────────────────────────────────────────────────
       Everything the extension does is expressed as a class on <html>
       plus two CSS custom properties. The heavy lifting lives in
       style.css; JS only exists for the things a selector can't reach
       (matching on text, stripping media sources, redirects).          */

    function applyClasses() {
      root.classList.toggle('igf-on', enabled);

      for (const feature of FEATURES) {
        if (feature.type !== 'toggle') continue;
        // Ghost Mode acts on the network rather than the DOM, and a class on
        // <html> would tell the page precisely which receipts are being
        // blocked — which is the one thing this feature exists to withhold.
        if (feature.category === 'privacy') continue;
        root.classList.toggle(`igf-${feature.id}`, enabled && settings[feature.id] === true);
      }

      const font = enabled ? String(settings.fontOverride ?? '') : '';
      root.classList.toggle('igf-fontOverride', Boolean(font));
      root.style.setProperty('--igf-font', font || '');

      const accent = enabled ? String(settings.accentColor ?? '') : '';
      root.classList.toggle('igf-accentColor', Boolean(accent));
      root.style.setProperty('--igf-accent', accent || '');
      root.style.setProperty('--igf-accent-triplet', accent ? hexToTriplet(accent) : '');

      applyPageClass();
    }

    function applyPageClass() {
      const path = location.pathname;
      root.classList.toggle('igf-page-home', path === '/');
      root.classList.toggle('igf-page-explore', path.startsWith('/explore'));
      root.classList.toggle('igf-page-reels', path.startsWith('/reels'));
      root.classList.toggle('igf-page-direct', path.startsWith('/direct'));
    }

    function applyTitle() {
      if (document.title !== TAB_TITLE) siteTitle = document.title;
      const wanted = enabled && settings.renameTab === true;
      if (wanted && document.title !== TAB_TITLE) document.title = TAB_TITLE;
      if (!wanted && document.title === TAB_TITLE && siteTitle) document.title = siteTitle;
    }

    /* ── Text- and content-based marking ───────────────────────────────
       Instagram's class names are generated and change without warning,
       so anything a stable selector can't express is matched on visible
       text, shape or hrefs, then tagged with an `igf-*` class for CSS.  */

    const SUGGESTED_TEXT =
      /suggested for you|suggestions for you|sugerencias para ti|sugestões para você|vorschläge für dich|suggestions pour vous/i;

    function markSuggestedPosts() {
      if (!enabled || settings.disableRecommendations !== true) return;
      for (const article of document.querySelectorAll<HTMLElement>('main article')) {
        const header = article.querySelector('header')?.textContent ?? '';
        article.classList.toggle('igf-suggested-post', SUGGESTED_TEXT.test(header));
      }
    }

    /**
     * The account-suggestion rail lives outside <main>, beside the feed. It's
     * identified by its heading text, then walked up to the section that owns it.
     */
    function markSuggestedRail() {
      if (!enabled || settings.hideSuggestedRail !== true) return;
      const main = document.querySelector('main');
      for (const span of document.querySelectorAll<HTMLElement>('span, h1, h2, h3, div')) {
        if (span.childElementCount > 0) continue;
        if (!SUGGESTED_TEXT.test(span.textContent ?? '')) continue;
        if (main?.contains(span)) continue; // that's a feed post, handled above
        // Climb to the block that holds both the heading and the account list.
        let node: HTMLElement | null = span;
        for (let depth = 0; node?.parentElement && depth < 6; depth += 1) {
          if (node.querySelector('a[href^="/"] img') && node.querySelectorAll('a').length > 2) break;
          node = node.parentElement;
        }
        node?.classList.add('igf-suggested-rail');
      }
    }

    /**
     * Hiding `main article` leaves Instagram's loading skeleton shimmering in
     * the gap, so the whole feed column goes instead — unless the story tray
     * happens to live inside it, in which case the narrower rules apply.
     */
    function markFeedColumn() {
      if (!enabled || settings.disableFeed !== true || location.pathname !== '/') return;
      const main = document.querySelector('main');
      if (!main) return;
      const articles = Array.from(main.querySelectorAll('article'));
      if (articles.length === 0) return;

      let node: HTMLElement | null = articles[0].parentElement;
      while (node && !articles.every((article) => node!.contains(article))) {
        node = node.parentElement;
      }
      if (!node || node === main || node.querySelector('canvas')) return;
      node.classList.add('igf-feed-column');
    }

    function markReels() {
      if (!enabled || settings.disableReels !== true) return;
      for (const article of document.querySelectorAll<HTMLElement>('main article')) {
        if (article.querySelector('a[href*="/reel/"]')) article.classList.add('igf-reel');
      }
    }

    /**
     * Instagram draws story rings on <canvas>, so the tray is the smallest
     * ancestor holding all of them — climbed up until one more step would
     * swallow a post. Home only: that's the only page the bar exists on, and
     * story rings elsewhere (the inbox) live next to content worth keeping.
     */
    function markStoryTray() {
      const wanted =
        settings.hideStoriesHome === true || settings.disableStoriesEverywhere === true;
      if (!enabled || !wanted || location.pathname !== '/') return;

      const main = document.querySelector('main');
      if (!main) return;
      const canvases = Array.from(main.querySelectorAll('canvas'));
      if (canvases.length === 0) return;

      let node: HTMLElement | null = canvases[0].parentElement;
      while (node && !canvases.every((canvas) => node!.contains(canvas))) {
        node = node.parentElement;
      }
      if (!node) return;

      while (
        node.parentElement &&
        node.parentElement !== main &&
        !node.parentElement.querySelector('article')
      ) {
        node = node.parentElement;
      }

      // Never tag a container that also holds the feed.
      if (!node.querySelector('article')) node.classList.add('igf-story-tray');
    }

    /** Unread badges: a small element whose entire text is a number, inside a nav link. */
    function markUnreadBadges() {
      const wanted =
        settings.grayNewMessages === true || settings.disableNewMessages === true;
      if (!enabled || !wanted) return;
      const links = document.querySelectorAll<HTMLElement>(
        'nav a, [role="navigation"] a, a[href^="/direct/"], a[href^="/notifications"]',
      );
      for (const link of links) {
        for (const span of link.querySelectorAll<HTMLElement>('span, div')) {
          if (span.children.length > 0) continue;
          const text = span.textContent?.trim() ?? '';
          if (text.length > 0 && text.length <= 3 && /^\d+\+?$/.test(text)) {
            span.classList.add('igf-unread');
          }
        }
      }
    }

    /**
     * Carousels are <ul> elements too, so hiding every list inside a post takes
     * the photo with it. A comment list is the one that carries no media of its
     * own — avatars are small, post media is not.
     */
    function markComments() {
      if (!enabled || settings.disableComments !== true) return;
      for (const article of document.querySelectorAll<HTMLElement>('article')) {
        for (const list of article.querySelectorAll<HTMLElement>('ul')) {
          const carriesMedia =
            list.querySelector('video, canvas') !== null ||
            Array.from(list.querySelectorAll('img')).some((img) => img.offsetWidth > 120);
          list.classList.toggle('igf-comments', !carriesMedia);
        }
      }
    }

    /* ── Media blocking ────────────────────────────────────────────────
       Stripping sources is the only way to actually stop the download, so
       the original values are parked on the element and put back when the
       toggle goes off — otherwise turning a feature off would need a
       reload to undo.                                                    */

    let videoNeedsReload = false;

    function applyMedia() {
      const blockImages = enabled && settings.blockImages === true;
      const blockVideos = enabled && settings.blockVideos === true;

      for (const img of document.querySelectorAll('img')) {
        if (blockImages) {
          if (img.dataset.igfSrc === undefined && (img.src || img.srcset)) {
            img.dataset.igfSrc = img.src;
            img.dataset.igfSrcset = img.srcset;
            img.removeAttribute('srcset');
            img.removeAttribute('src');
          }
        } else if (img.dataset.igfSrc !== undefined) {
          if (img.dataset.igfSrc) img.src = img.dataset.igfSrc;
          if (img.dataset.igfSrcset) img.srcset = img.dataset.igfSrcset;
          delete img.dataset.igfSrc;
          delete img.dataset.igfSrcset;
        }
      }

      for (const video of document.querySelectorAll('video')) {
        if (blockVideos) {
          if (!video.paused) video.pause();
          const src = video.currentSrc || video.src;
          if (video.dataset.igfSrc === undefined && src) {
            video.dataset.igfSrc = src;
            video.removeAttribute('src');
            video.querySelectorAll('source').forEach((source) => source.remove());
            video.load();
          }
        } else if (video.dataset.igfSrc !== undefined) {
          // Instagram streams through MSE, so a blob: URL dies with its
          // MediaSource and can only come back on a fresh load.
          if (video.dataset.igfSrc.startsWith('blob:')) videoNeedsReload = true;
          else video.src = video.dataset.igfSrc;
          delete video.dataset.igfSrc;
        }
      }
    }

    /* ── The in-page entry point ───────────────────────────────────────
       A row in Instagram's own sidebar, under the profile item, so the
       settings are reachable without going hunting in the toolbar.      */

    function mountNavButton() {
      if (!enabled || document.querySelector('.igf-nav-item')) return;

      const home = document.querySelector<HTMLElement>(
        'div[role="navigation"] a[href="/"], nav a[href="/"]',
      );
      if (!home) return;

      // Climb to the row, then take its parent: the column of nav rows.
      let row: HTMLElement = home;
      while (row.parentElement && row.parentElement.childElementCount < 3) {
        row = row.parentElement;
      }
      const list = row.parentElement;
      if (!list) return;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'igf-nav-item';
      button.title = TAB_TITLE;
      button.setAttribute('aria-label', TAB_TITLE);
      button.innerHTML = `
        <span class="igf-nav-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
               stroke-linecap="round" stroke-linejoin="round">
            <rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.6" />
            <path d="M6.6 12c1.9-2.7 3.7-4 5.4-4s3.5 1.3 5.4 4c-1.9 2.7-3.7 4-5.4 4s-3.5-1.3-5.4-4Z" />
            <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
            <circle cx="17.4" cy="6.6" r="1.05" fill="currentColor" stroke="none" />
          </svg>
        </span>
        <span class="igf-nav-label">${TAB_TITLE}</span>
      `;
      button.addEventListener('click', () => {
        void browser.runtime.sendMessage({ type: 'igfocus:open' });
      });

      list.appendChild(button);
      syncNavWidth(list);
    }

    /** Instagram collapses the sidebar to icons on narrow viewports; follow it. */
    function syncNavWidth(list: Element) {
      const compact = list.getBoundingClientRect().width < 140;
      list.querySelector('.igf-nav-item')?.classList.toggle('igf-nav-compact', compact);
    }

    function redirectIfNeeded(onNavigation: boolean) {
      if (!enabled) return;
      // Only on a cold load — otherwise you could never navigate home by hand.
      if (!onNavigation && settings.jumpToDirect === true && location.pathname === '/') {
        location.replace('/direct/inbox/');
        return;
      }
      if (settings.disableStoriesEverywhere === true && location.pathname.startsWith('/stories/')) {
        location.replace('/');
      }
    }

    /* ── Scheduling ────────────────────────────────────────────────────
       A timeout rather than requestAnimationFrame: rAF is throttled to a
       standstill in a background tab, which is exactly where a settings
       change lands when you're looking at the popup instead of the page.
       That was the "sometimes I have to reload" case.                    */

    let scanTimer: ReturnType<typeof setTimeout> | null = null;

    function scan() {
      if (scanTimer !== null) return;
      scanTimer = setTimeout(() => {
        scanTimer = null;
        runPasses();
      }, 16);
    }

    function runPasses() {
      markFeedColumn();
      markSuggestedPosts();
      markSuggestedRail();
      markReels();
      markStoryTray();
      markUnreadBadges();
      markComments();
      applyMedia();
      mountNavButton();
      applyTitle();
    }

    /* ── SPA navigation ────────────────────────────────────────────────
       Instagram never reloads, so page-scoped rules have to re-apply on
       history changes as well as on DOM mutations.                      */

    function onNavigate() {
      applyPageClass();
      redirectIfNeeded(true);
      runPasses();
    }

    function patchHistory() {
      for (const method of ['pushState', 'replaceState'] as const) {
        const original = history[method];
        history[method] = function patched(this: History, ...args: Parameters<History['pushState']>) {
          const result = original.apply(this, args);
          window.dispatchEvent(new Event('igf:navigate'));
          return result;
        };
      }
      window.addEventListener('popstate', onNavigate);
      window.addEventListener('igf:navigate', onNavigate);
    }

    /* ── Ghost Mode bridge ─────────────────────────────────────────────
       The page-world half of Ghost Mode (`entrypoints/ghost.content.ts`)
       has Instagram's `fetch` but not storage, so which signals are armed
       has to be posted across — on boot, on every settings change, and
       again whenever that side announces itself, since the two scripts
       start in no particular order.                                      */

    /**
     * Not until storage has been read.
     *
     * The page-world half treats the first config message as the truth and
     * stops holding requests once it arrives, so answering its `ready` ping
     * with the empty defaults — which is what this did before `await` had
     * resolved — disarmed it at exactly the moment it was meant to be armed.
     */
    let settingsLoaded = false;

    function broadcastGhost() {
      if (!settingsLoaded) return;
      window.postMessage(
        {
          source: 'igfocus:ghost:config',
          signals: activeGhostSignals(enabled, settings).map((signal) => signal.id),
        },
        '*',
      );
    }

    window.addEventListener('message', (event) => {
      if (event.source !== window) return;
      if ((event.data as { source?: string } | null)?.source !== 'igfocus:ghost:ready') return;
      broadcastGhost();
    });

    /* ── Boot ──────────────────────────────────────────────────────────── */

    [enabled, settings] = await Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue().then(withDefaults),
    ]);
    settingsLoaded = true;

    applyClasses();
    broadcastGhost();
    redirectIfNeeded(false);
    patchHistory();

    new MutationObserver(scan).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    window.addEventListener('resize', () => {
      const item = document.querySelector('.igf-nav-item');
      if (item?.parentElement) syncNavWidth(item.parentElement);
    });
    scan();

    /* Settings changes apply immediately, in both directions. Marker classes
       are recomputed rather than cached, so turning something back on doesn't
       depend on Instagram happening to re-render. */

    function onSettingsChanged() {
      applyClasses();
      broadcastGhost();
      runPasses();
      if (videoNeedsReload) location.reload();
    }

    enabledItem.watch((value) => {
      enabled = value;
      if (!enabled) document.querySelector('.igf-nav-item')?.remove();
      onSettingsChanged();
    });

    settingsItem.watch((value) => {
      const next = withDefaults(value);
      // A feature that decides something at load time can't be talked into it
      // afterwards: "jump to Direct" has already missed its moment, and the
      // story tray has already painted. Those switches reload instead.
      const reload =
        enabled &&
        RELOAD_ON_ENABLE.some((id) => settings[id] !== true && next[id] === true);
      settings = next;
      onSettingsChanged();
      if (reload) location.reload();
    });

    // Read once so the sidebar button can be localised later without a refactor.
    void langItem;
  },
});

function hexToTriplet(hex: string): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const value = Number.parseInt(full, 16);
  if (Number.isNaN(value) || full.length !== 6) return '';
  return `${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}`;
}

/**
 * The Ghost Mode bridge on its own, for frames that need nothing else.
 *
 * Instagram nests same-origin frames, and a frame comes with a `fetch` that
 * has never been patched — so the page-world script runs in all of them. It
 * can't read storage, so this has to be there to answer it; without it a
 * subframe would sit disarmed while every request in it waited out the grace
 * period.
 */
async function runGhostBridge() {
  let enabled = true;
  let settings: Settings = {};
  let loaded = false;

  function broadcast() {
    if (!loaded) return;
    window.postMessage(
      {
        source: 'igfocus:ghost:config',
        signals: activeGhostSignals(enabled, settings).map((signal) => signal.id),
      },
      '*',
    );
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if ((event.data as { source?: string } | null)?.source !== 'igfocus:ghost:ready') return;
    broadcast();
  });

  [enabled, settings] = await Promise.all([
    enabledItem.getValue(),
    settingsItem.getValue().then(withDefaults),
  ]);
  loaded = true;
  broadcast();

  enabledItem.watch((value) => {
    enabled = value;
    broadcast();
  });
  settingsItem.watch((value) => {
    settings = withDefaults(value);
    broadcast();
  });
}
