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

    /**
     * Comment wording in the languages the popup already speaks, so the
     * "view all N comments" line and the comment button can be found by what
     * they say rather than by a class name that rotates weekly.
     */
    const COMMENT_TEXT =
      /comment|comentario|comentário|commentaire|kommentar|commento|commenti|yorum|коммент|تعليق|टिप्पण|komentar|评论/i;

    /* Marker classes are recomputed from scratch on every pass rather than
       added once and trusted. Instagram reuses the same DOM nodes across SPA
       navigations, and a node that was a comment list on the feed is a photo
       grid on a profile a moment later — which is how "hide comments" ended up
       hiding the profile grid. Setting a mark also has to leave the element
       that already carries it alone, so nothing flickers back into view for a
       frame while the pass runs. */

    function setMarks(name: string, targets: Set<Element>) {
      for (const el of document.querySelectorAll(`.${name}`)) {
        if (!targets.has(el)) el.classList.remove(name);
      }
      for (const el of targets) el.classList.add(name);
    }

    function setMark(name: string, target: Element | null) {
      setMarks(name, target ? new Set([target]) : new Set());
    }

    /** True for a container that holds feed posts — never a tray, never a rail. */
    function holdsFeed(el: Element): boolean {
      return el.querySelector('article, [role="feed"]') !== null;
    }

    /** True for a container so large that hiding it would take the page with it. */
    function holdsPage(el: Element): boolean {
      return el.querySelector('main, [role="navigation"]') !== null;
    }

    /**
     * One post, as opposed to a grid of them.
     *
     * A profile's photo grid is an <article> too, and it carries a dozen post
     * links; a single post carries its own permalink a couple of times over.
     * Everything that reasons about "a post" has to ask this first, or the
     * grid gets treated as one enormous post and disappears whole.
     */
    const PERMALINK = /\/(?:p|reel|tv)\/([^/?#]+)/;

    function postCodes(el: Element): Set<string> {
      const codes = new Set<string>();
      for (const link of el.querySelectorAll('a[href*="/p/"], a[href*="/reel/"], a[href*="/tv/"]')) {
        const code = link.getAttribute('href')?.match(PERMALINK)?.[1];
        if (code) codes.add(code);
      }
      return codes;
    }

    function isSinglePost(el: HTMLElement): boolean {
      if (el.querySelector('article')) return false;
      if (!el.querySelector('header')) return false;
      return postCodes(el).size <= 1;
    }

    function markPosts() {
      const marks = new Set<Element>();
      for (const article of document.querySelectorAll<HTMLElement>('article')) {
        if (isSinglePost(article)) marks.add(article);
      }
      setMarks('igf-post', marks);
    }

    function feedPosts(): HTMLElement[] {
      return Array.from(document.querySelectorAll<HTMLElement>('main article')).filter(
        isSinglePost,
      );
    }

    function markSuggestedPosts() {
      const marks = new Set<Element>();
      if (enabled && settings.disableRecommendations === true) {
        for (const article of feedPosts()) {
          const header = article.querySelector('header')?.textContent ?? '';
          if (SUGGESTED_TEXT.test(header)) marks.add(article);
        }
      }
      setMarks('igf-suggested-post', marks);
    }

    /**
     * The account-suggestion rail lives outside <main>, beside the feed. It's
     * identified by its heading text, then walked up to the section that owns it.
     */
    function markSuggestedRail() {
      const marks = new Set<Element>();
      if (!enabled || settings.hideSuggestedRail !== true) {
        setMarks('igf-suggested-rail', marks);
        return;
      }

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
        // Six steps is enough to reach an ancestor of <main> on some layouts,
        // and hiding that hides the page.
        if (node && !holdsPage(node) && !holdsFeed(node)) marks.add(node);
      }
      setMarks('igf-suggested-rail', marks);
    }

    /**
     * Hiding `main article` leaves Instagram's loading skeleton shimmering in
     * the gap, so the whole feed column goes instead — unless the story tray
     * happens to live inside it, in which case the narrower rules apply.
     */
    function markFeedColumn() {
      if (!enabled || settings.disableFeed !== true || location.pathname !== '/') {
        setMark('igf-feed-column', null);
        return;
      }
      const main = document.querySelector('main');
      if (!main) return;
      const articles = Array.from(main.querySelectorAll('article'));
      if (articles.length === 0) return;

      let node: HTMLElement | null = articles[0].parentElement;
      while (node && !articles.every((article) => node!.contains(article))) {
        node = node.parentElement;
      }
      if (!node || node === main || holdsPage(node) || node.querySelector('canvas')) return;
      setMark('igf-feed-column', node);
    }

    function markReels() {
      const marks = new Set<Element>();
      if (enabled && settings.disableReels === true) {
        for (const article of feedPosts()) {
          if (article.querySelector('a[href*="/reel/"]')) marks.add(article);
        }
      }
      setMarks('igf-reel', marks);
    }

    /**
     * Instagram draws story rings on <canvas>, so the tray is the smallest
     * ancestor holding all of them — climbed up until one more step would
     * swallow a post. Home only: that's the only page the bar exists on, and
     * story rings elsewhere (the inbox) live next to content worth keeping.
     *
     * The climb runs before the feed has painted, though, and back when the
     * result was tagged once and kept, "no article inside" was true of the
     * column the feed was about to arrive in — so hiding the tray hid the
     * feed with it. Recomputing every pass is what fixes that: the moment the
     * first post renders, the mark moves off that container by itself.
     */
    function trayParts(main: Element): Element[] {
      const links = Array.from(main.querySelectorAll('a[href^="/stories/"]'));
      if (links.length > 0) return links;
      return Array.from(main.querySelectorAll('canvas'));
    }

    function markStoryTray() {
      const wanted =
        settings.hideStoriesHome === true || settings.disableStoriesEverywhere === true;
      if (!enabled || !wanted || location.pathname !== '/') {
        setMarks('igf-story-tray', new Set());
        return;
      }

      const main = document.querySelector('main');
      if (!main) return;
      const parts = trayParts(main);
      if (parts.length === 0) return;

      let node: HTMLElement | null = parts[0].parentElement;
      while (node && !parts.every((part) => node!.contains(part))) {
        node = node.parentElement;
      }
      if (!node || node === main) return;

      while (
        node.parentElement &&
        node.parentElement !== main &&
        !holdsFeed(node.parentElement)
      ) {
        node = node.parentElement;
      }

      // Never tag a container that also holds the feed, and never one the
      // size of the page: a tray is a strip, so anything taller than the
      // viewport is something else that hasn't finished rendering.
      if (holdsFeed(node) || holdsPage(node)) return;
      const height = node.getBoundingClientRect().height;
      if (height > window.innerHeight * 0.9) return;

      const marks = new Set<Element>([node]);
      for (const sibling of [node.previousElementSibling, node.nextElementSibling]) {
        if (sibling && isSpacer(sibling)) marks.add(sibling);
      }
      setMarks('igf-story-tray', marks);
    }

    function isSpacer(el: Element): boolean {
      if (el.querySelector('a, img, video, canvas, article, button, svg')) return false;
      return (el.textContent ?? '').trim().length === 0;
    }

    function markStoryRings() {
      const rings = new Set<Element>();
      const links = new Set<Element>();
      if (enabled && settings.disableStoriesEverywhere === true) {
        for (const canvas of document.querySelectorAll('canvas')) {
          const box = canvas.parentElement;
          if (box?.querySelector('img') || box?.parentElement?.querySelector('img')) {
            rings.add(canvas);
          }
        }
        for (const link of document.querySelectorAll('a[href^="/stories/"]')) links.add(link);
      }
      setMarks('igf-story-ring', rings);
      setMarks('igf-story-link', links);
    }

    function isBadgeColor(el: Element): boolean {
      const paint = getComputedStyle(el).backgroundColor;
      const rgb = paint.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!rgb) return false;
      const [red, green, blue] = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
      if (rgb[4] !== undefined && Number(rgb[4]) === 0) return false;
      return red > 150 && green < 110 && blue < 110;
    }

    function markUnreadBadges() {
      const marks = new Set<Element>();
      const wanted =
        enabled &&
        (settings.grayNewMessages === true || settings.disableNewMessages === true);
      if (!wanted) {
        setMarks('igf-unread', marks);
        return;
      }

      const links = document.querySelectorAll<HTMLElement>(
        'nav a, nav div[role="button"], [role="navigation"] a, a[href^="/direct/"], a[href^="/notifications"]',
      );
      for (const link of links) {
        for (const node of link.querySelectorAll<HTMLElement>('span, div')) {
          const text = node.textContent?.trim() ?? '';
          const looksLikeCount = text.length > 0 && text.length <= 3 && /^\d+\+?$/.test(text);
          const looksLikeDot = text.length === 0 && node.childElementCount === 0;
          if (!looksLikeCount && !looksLikeDot) continue;

          const box = node.getBoundingClientRect();
          if (box.width > 44 || box.height > 44) continue;

          if (looksLikeCount) {
            const pill = node.parentElement;
            const wrapped =
              pill && pill !== link && (pill.textContent?.trim() ?? '') === text && isBadgeColor(pill)
                ? pill
                : node;
            marks.add(wrapped);
            continue;
          }
          if (isBadgeColor(node)) marks.add(node);
        }
      }
      setMarks('igf-unread', marks);
    }

    /**
     * Comments, all of them: the thread, the "view all 214 comments" line, the
     * count under the post, the comment button in the action bar and the
     * composer. Hiding only the thread left the post still announcing how much
     * conversation you were missing, which is most of what the feature is for.
     *
     * Carousels are <ul> elements too, so a list only counts as comments when
     * it carries text and no media of its own — and only inside a single post,
     * never inside a profile grid.
     */
    function markComments() {
      const lists = new Set<Element>();
      const actions = new Set<Element>();

      if (enabled && settings.disableComments === true) {
        for (const article of document.querySelectorAll<HTMLElement>('article')) {
          if (!isSinglePost(article)) continue;

          for (const list of article.querySelectorAll<HTMLElement>('ul')) {
            const carriesMedia =
              list.querySelector('video, canvas') !== null ||
              list.querySelector('a[href*="/p/"], a[href*="/reel/"]') !== null ||
              Array.from(list.querySelectorAll('img')).some((img) => img.offsetWidth > 120);
            // A carousel is images and nothing else; a comment thread is text.
            const carriesText = (list.textContent ?? '').trim().length > 8;
            if (carriesText && !carriesMedia) lists.add(list);
          }

          for (const icon of article.querySelectorAll<HTMLElement>('svg[aria-label]')) {
            if (!COMMENT_TEXT.test(icon.getAttribute('aria-label') ?? '')) continue;
            const button = icon.closest('button, [role="button"], a');
            if (button) actions.add(button);
          }

          for (const leaf of article.querySelectorAll<HTMLElement>('span, div, a')) {
            if (leaf.childElementCount > 0) continue;
            const text = leaf.textContent?.trim() ?? '';
            if (text.length === 0 || text.length > 48) continue;
            if (!COMMENT_TEXT.test(text)) continue;
            // The clickable row, or the line itself when it isn't one.
            actions.add(leaf.closest('a, button, [role="button"]') ?? leaf);
          }
        }
      }

      setMarks('igf-comments', lists);
      setMarks('igf-comment-action', actions);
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

    function blockStoryOpeners() {
      document.addEventListener(
        'click',
        (event) => {
          if (!enabled || settings.disableStoriesEverywhere !== true) return;
          const target = event.target as Element | null;
          if (!target?.closest) return;
          if (
            target.closest('a[href^="/stories/"], .igf-story-link, .igf-story-ring') === null
          ) {
            return;
          }
          event.preventDefault();
          event.stopPropagation();
        },
        true,
      );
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
      markPosts();
      markFeedColumn();
      markSuggestedPosts();
      markSuggestedRail();
      markReels();
      markStoryTray();
      markStoryRings();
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
    blockStoryOpeners();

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
