import './style.css';
import {
  enabledItem,
  firstRunDoneItem,
  langItem,
  pausedUntilItem,
  settingsItem,
  withDefaults,
} from '@/src/lib/storage';
import { GHOST_BLOCKED, GHOST_CONFIG, GHOST_READY, activeGhostSignals } from '@/src/config/ghost';
import { DEFAULT_SETTINGS, FEATURES, RELOAD_ON_ENABLE, type Settings } from '@/src/config/features';
import { MODE_BY_ID, setMode } from '@/src/config/modes';
import {
  HARVEST_CONFIG,
  HARVEST_READY,
  SAME_ORIGIN,
  pageNonce,
  type HarvestKind,
} from '@/src/config/harvest';
import { MEDIA_AUDIO, MEDIA_BATCH, MEDIA_DOWNLOAD } from '@/src/config/media';
import { EXPORT_AVAILABLE, EXPORT_MASTER } from '@/src/config/chat';
import { PAUSE_MS, quietCopy, quietText, type QuietPage } from '@/src/config/quiet-copy';
import { GHOST_COUNT, OPEN_POPUP } from '@/src/lib/messages';
import type { LangCode } from '@/src/lib/i18n';

const TAB_TITLE = 'IGFocus';

/** The logomark, as `src/components/Logo.tsx` draws it, for the cards. */
const MARK_SVG = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
       stroke-linecap="round" stroke-linejoin="round">
    <rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.6" />
    <path d="M6.6 12c1.9-2.7 3.7-4 5.4-4s3.5 1.3 5.4 4c-1.9 2.7-3.7 4-5.4 4s-3.5-1.3-5.4-4Z" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
  </svg>`;

/*
 * One value per frame, per load, shared by both page-world scripts. Neither of
 * them accepts a config that arrives without it, so the page cannot arm the
 * harvester or disarm Ghost Mode by posting a message of its own.
 */
const NONCE = pageNonce();

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_start',
  cssInjectionMode: 'manifest',
  allFrames: true,
  matchOriginAsFallback: true,

  async main() {
    if (window.top !== window.self) {
      await runGhostBridge();
      return;
    }

    const root = document.documentElement;
    let settings: Settings = {};
    let enabled = true;
    let lang: LangCode = 'en';
    let pausedUntil = 0;
    let pauseTimer: ReturnType<typeof setTimeout> | null = null;
    let firstRunDone = true;
    let siteTitle = '';

    /*
     * Whether the hiding half of the product is on right now. A pause is a
     * quarter of an hour of Instagram exactly as Instagram made it — the
     * classes come off and the redirects stand down — while Ghost Mode, the
     * timer and the save buttons carry on, because none of those is the
     * thing a person pausing wants back.
     */
    function paused(): boolean {
      return pausedUntil > Date.now();
    }
    function active(): boolean {
      return enabled && !paused();
    }

    function applyClasses() {
      const on = active();
      root.classList.toggle('igf-on', on);

      for (const feature of FEATURES) {
        if (feature.type !== 'toggle') continue;
        if (feature.category === 'privacy') continue;
        root.classList.toggle(`igf-${feature.id}`, on && settings[feature.id] === true);
      }

      const font = on ? String(settings.fontOverride ?? '') : '';
      root.classList.toggle('igf-fontOverride', Boolean(font));
      root.style.setProperty('--igf-font', font || '');

      const accent = on ? String(settings.accentColor ?? '') : '';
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
      const wanted = active() && settings.renameTab === true;
      if (wanted && document.title !== TAB_TITLE) document.title = TAB_TITLE;
      if (!wanted && document.title === TAB_TITLE && siteTitle) document.title = siteTitle;
    }

    const SUGGESTED_TEXT =
      /suggested for you|suggestions for you|sugerencias para ti|sugestões para você|vorschläge für dich|suggestions pour vous/i;
    const COMMENT_TEXT =
      /comment|comentario|comentário|commentaire|kommentar|commento|commenti|yorum|коммент|تعليق|टिप्पण|komentar|评论/i;

    function setMarks(name: string, targets: Set<Element>) {
      for (const el of document.querySelectorAll(`.${name}`)) {
        if (!targets.has(el)) el.classList.remove(name);
      }
      for (const el of targets) el.classList.add(name);
    }

    function setMark(name: string, target: Element | null) {
      setMarks(name, target ? new Set([target]) : new Set());
    }
    function holdsFeed(el: Element): boolean {
      return el.querySelector('article, [role="feed"]') !== null;
    }
    function holdsPage(el: Element): boolean {
      return el.querySelector('main, [role="navigation"]') !== null;
    }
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
      if (active() && settings.disableRecommendations === true) {
        for (const article of feedPosts()) {
          const header = article.querySelector('header')?.textContent ?? '';
          if (SUGGESTED_TEXT.test(header)) marks.add(article);
        }
      }
      setMarks('igf-suggested-post', marks);
    }
    function markSuggestedRail() {
      const marks = new Set<Element>();
      if (!active() || settings.hideSuggestedRail !== true) {
        setMarks('igf-suggested-rail', marks);
        return;
      }

      const main = document.querySelector('main');
      for (const span of document.querySelectorAll<HTMLElement>('span, h1, h2, h3, div')) {
        if (span.childElementCount > 0) continue;
        if (!SUGGESTED_TEXT.test(span.textContent ?? '')) continue;
        if (main?.contains(span)) continue;
        let node: HTMLElement | null = span;
        for (let depth = 0; node?.parentElement && depth < 6; depth += 1) {
          if (node.querySelector('a[href^="/"] img') && node.querySelectorAll('a').length > 2) break;
          node = node.parentElement;
        }
        if (node && !holdsPage(node) && !holdsFeed(node)) marks.add(node);
      }
      setMarks('igf-suggested-rail', marks);
    }
    function markFeedColumn() {
      if (!active() || settings.disableFeed !== true || location.pathname !== '/') {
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
      if (active() && settings.disableReels === true) {
        for (const article of feedPosts()) {
          if (article.querySelector('a[href*="/reel/"]')) marks.add(article);
        }
      }
      setMarks('igf-reel', marks);
    }
    function trayParts(main: Element): Element[] {
      const feed = main.querySelector('article');
      const early = (el: Element) =>
        el.closest('article') === null &&
        (!feed || (el.compareDocumentPosition(feed) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);

      const links = Array.from(main.querySelectorAll('a[href^="/stories/"]')).filter(early);
      if (links.length > 0) return links;

      const rings = Array.from(main.querySelectorAll('canvas')).filter(early);
      if (rings.length > 0) return rings;

      const tiles = Array.from(main.querySelectorAll('div[role="button"], li')).filter(
        (el) => early(el) && el.querySelector('img') !== null,
      );
      return tiles.length >= 3 ? tiles : [];
    }

    function markStoryTray() {
      const wanted =
        settings.hideStoriesHome === true || settings.disableStoriesEverywhere === true;
      if (!active() || !wanted || location.pathname !== '/') {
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
      const boxes = new Set<Element>();
      const links = new Set<Element>();

      const hiding = active() && settings.disableStoriesEverywhere === true;
      const squaring = active() && settings.squareCorners === true;

      if (hiding || squaring) {
        for (const canvas of document.querySelectorAll('canvas')) {
          const box = canvas.parentElement;
          if (!box) continue;
          if (box.querySelector('img')) {
            rings.add(canvas);
            boxes.add(box);
          } else if (box.parentElement?.querySelector('img')) {
            rings.add(canvas);
            boxes.add(box.parentElement);
          }
        }
      }
      if (hiding) {
        for (const link of document.querySelectorAll('a[href^="/stories/"]')) links.add(link);
      }

      setMarks('igf-story-ring', rings);
      setMarks('igf-story-box', squaring && !hiding ? boxes : new Set());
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
        active() &&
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
    function markComments() {
      const lists = new Set<Element>();
      const actions = new Set<Element>();

      if (active() && settings.disableComments === true) {
        for (const article of document.querySelectorAll<HTMLElement>('article')) {
          if (!isSinglePost(article)) continue;

          for (const list of article.querySelectorAll<HTMLElement>('ul')) {
            const carriesMedia =
              list.querySelector('video, canvas') !== null ||
              list.querySelector('a[href*="/p/"], a[href*="/reel/"]') !== null ||
              Array.from(list.querySelectorAll('img')).some((img) => img.offsetWidth > 120);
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
            actions.add(leaf.closest('a, button, [role="button"]') ?? leaf);
          }
        }
      }

      setMarks('igf-comments', lists);
      setMarks('igf-comment-action', actions);
    }

    let videoNeedsReload = false;

    function applyMedia() {
      const blockImages = active() && settings.blockImages === true;
      const blockVideos = active() && settings.blockVideos === true;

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
          if (video.dataset.igfSrc.startsWith('blob:')) videoNeedsReload = true;
          else video.src = video.dataset.igfSrc;
          delete video.dataset.igfSrc;
        }
      }
    }

    function mountNavButton() {
      if (!enabled || document.querySelector('.igf-nav-item')) return;

      const home = document.querySelector<HTMLElement>(
        'div[role="navigation"] a[href="/"], nav a[href="/"]',
      );
      if (!home) return;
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
    function syncNavWidth(list: Element) {
      const compact = list.getBoundingClientRect().width < 140;
      list.querySelector('.igf-nav-item')?.classList.toggle('igf-nav-compact', compact);
    }

    function blockStoryOpeners() {
      document.addEventListener(
        'click',
        (event) => {
          if (!active() || settings.disableStoriesEverywhere !== true) return;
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
      if (!active()) return;
      if (!onNavigation && settings.jumpToDirect === true && location.pathname === '/') {
        location.replace('/direct/inbox/');
        return;
      }
      if (settings.disableStoriesEverywhere === true && location.pathname.startsWith('/stories/')) {
        location.replace('/');
      }
    }

    let scanTimer: ReturnType<typeof setTimeout> | null = null;

    function scan() {
      if (scanTimer !== null) return;
      scanTimer = setTimeout(() => {
        scanTimer = null;
        runPasses();
      }, 16);
    }

    /*
     * The card that stands where a hidden page was.
     *
     * Three switches take a whole page away — the feed on the home page,
     * Explore, Reels — and each used to leave nothing behind, which looks
     * exactly like Instagram failing to load. This says what is hidden, that
     * they chose it, what still works, and offers the one thing a person
     * standing in front of a blank page might want: everything back, for a
     * quarter of an hour, without touching a setting.
     *
     * It is fixed rather than placed in Instagram's tree, because the tree
     * under a hidden page is rebuilt constantly and a card inside it would
     * go with it; it is centred over <main> by measurement so it sits where
     * the page was, not over the sidebar. On Explore and Reels the whole of
     * <main> is `visibility: hidden`, which a child cannot escape and a
     * sibling on <body> does not inherit.
     */
    const QUIET_ID = 'igf-quiet';
    type CardKind = QuietPage | 'first';
    let quiet: HTMLElement | null = null;
    let quietPageShown: CardKind | null = null;

    function quietPage(): QuietPage | null {
      if (!active()) return null;
      const path = location.pathname;
      if (path === '/' && settings.disableFeed === true) return 'feed';
      if (path.startsWith('/explore') && settings.disableExplore === true) return 'explore';
      if (path.startsWith('/reels') && settings.disableReels === true) return 'reels';
      return null;
    }

    /*
     * The first visit after install, before anything is on: the same card,
     * offering Quiet. It stands on the home page only — somebody who landed
     * in a DM did not come to be asked anything — and once answered either
     * way it is never shown again. Switching anything on from the popup
     * answers it too.
     */
    function firstRunWanted(): boolean {
      if (!enabled || firstRunDone || location.pathname !== '/') return false;
      return FEATURES.every((feature) => settings[feature.id] === DEFAULT_SETTINGS[feature.id]);
    }

    function cardKind(): CardKind | null {
      return quietPage() ?? (firstRunWanted() ? 'first' : null);
    }

    function buildFirstRun(): HTMLElement {
      const copy = quietCopy(lang);
      const node = document.createElement('section');
      node.id = QUIET_ID;
      node.className = 'igf-quiet';
      node.dir = lang === 'ar' ? 'rtl' : 'ltr';
      node.setAttribute('aria-label', copy.first.title);

      const mark = document.createElement('span');
      mark.className = 'igf-quiet-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.innerHTML = MARK_SVG;

      const by = document.createElement('p');
      by.className = 'igf-quiet-by';
      by.textContent = 'IGFocus';

      const title = document.createElement('h2');
      title.className = 'igf-quiet-title';
      title.textContent = copy.first.title;

      const body = document.createElement('p');
      body.className = 'igf-quiet-body';
      body.textContent = copy.first.body;

      const row = document.createElement('div');
      row.className = 'igf-quiet-row';

      const start = document.createElement('button');
      start.type = 'button';
      start.className = 'igf-quiet-button igf-quiet-primary';
      start.textContent = copy.first.start;
      start.addEventListener('click', () => {
        void Promise.all([
          settingsItem.setValue(setMode(settings, MODE_BY_ID.quiet, true)),
          firstRunDoneItem.setValue(true),
        ]);
      });

      const later = document.createElement('button');
      later.type = 'button';
      later.className = 'igf-quiet-button';
      later.textContent = copy.first.later;
      later.addEventListener('click', () => {
        void firstRunDoneItem.setValue(true);
      });

      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'igf-quiet-link';
      open.textContent = copy.settings;
      open.addEventListener('click', () => {
        void browser.runtime.sendMessage({ type: OPEN_POPUP });
      });

      row.append(start, later);
      node.append(mark, by, title, body, row, open);
      return node;
    }

    function buildQuiet(page: QuietPage): HTMLElement {
      const copy = quietCopy(lang);
      const text = quietText(lang, page);
      const node = document.createElement('section');
      node.id = QUIET_ID;
      node.className = 'igf-quiet';
      node.dir = lang === 'ar' ? 'rtl' : 'ltr';
      node.setAttribute('aria-label', text.title);

      const mark = document.createElement('span');
      mark.className = 'igf-quiet-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.innerHTML = MARK_SVG;

      const by = document.createElement('p');
      by.className = 'igf-quiet-by';
      by.textContent = copy.by;

      const title = document.createElement('h2');
      title.className = 'igf-quiet-title';
      title.textContent = text.title;

      const body = document.createElement('p');
      body.className = 'igf-quiet-body';
      body.textContent = text.body;

      const row = document.createElement('div');
      row.className = 'igf-quiet-row';

      const messages = document.createElement('a');
      messages.className = 'igf-quiet-button igf-quiet-primary';
      messages.href = '/direct/inbox/';
      messages.textContent = copy.messages;

      const pause = document.createElement('button');
      pause.type = 'button';
      pause.className = 'igf-quiet-button';
      pause.textContent = copy.pause;
      pause.addEventListener('click', () => {
        void pausedUntilItem.setValue(Date.now() + PAUSE_MS);
      });

      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'igf-quiet-link';
      open.textContent = copy.settings;
      open.addEventListener('click', () => {
        void browser.runtime.sendMessage({ type: OPEN_POPUP });
      });

      row.append(messages, pause);
      node.append(mark, by, title, body, row, open);
      return node;
    }

    function placeQuiet() {
      if (!quiet) return;
      const main = document.querySelector('main');
      const box = main?.getBoundingClientRect();
      const width = Math.min(400, window.innerWidth - 32);
      const left =
        box && box.width > width
          ? box.left + (box.width - width) / 2
          : Math.max(16, (window.innerWidth - width) / 2);
      quiet.style.width = `${width}px`;
      quiet.style.left = `${Math.round(left)}px`;
    }

    function mountQuiet() {
      const page = cardKind();
      if (!page) {
        quiet?.remove();
        quiet = null;
        quietPageShown = null;
        return;
      }
      if (!quiet || quietPageShown !== page) {
        quiet?.remove();
        quiet = page === 'first' ? buildFirstRun() : buildQuiet(page);
        quietPageShown = page;
      }
      const host = document.body ?? document.documentElement;
      if (quiet.parentElement !== host) host.appendChild(quiet);
      placeQuiet();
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
      mountQuiet();
      applyTitle();
    }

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
    let settingsLoaded = false;

    function broadcastGhost() {
      if (!settingsLoaded) return;
      window.postMessage(
        {
          source: GHOST_CONFIG,
          nonce: NONCE,
          signals: activeGhostSignals(enabled, settings).map((signal) => signal.id),
        },
        SAME_ORIGIN,
      );
    }

    /*
     * Which harvesters the page-world script may run. It reads nothing at all
     * until this arrives, and reads only what is named here — so a feature the
     * user has not switched on costs the page not one response clone.
     */
    function liveHarvesters(): HarvestKind[] {
      if (!enabled) return [];
      const kinds: HarvestKind[] = [];
      if ([MEDIA_DOWNLOAD, MEDIA_AUDIO, MEDIA_BATCH].some((id) => settings[id] === true)) {
        kinds.push('media');
      }
      if (EXPORT_AVAILABLE && settings[EXPORT_MASTER] === true) kinds.push('chat');
      return kinds;
    }

    function broadcastHarvest() {
      if (!settingsLoaded) return;
      window.postMessage(
        { source: HARVEST_CONFIG, nonce: NONCE, kinds: liveHarvesters() },
        SAME_ORIGIN,
      );
    }

    const countBlocked = ghostCounter();
    window.addEventListener('message', (event) => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; n?: unknown } | null;
      const asked = data?.source;
      if (asked === GHOST_READY) broadcastGhost();
      if (asked === HARVEST_READY) broadcastHarvest();
      if (asked === GHOST_BLOCKED) countBlocked(data?.n);
    });

    [enabled, settings, lang, pausedUntil, firstRunDone] = await Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue().then(withDefaults),
      langItem.getValue(),
      pausedUntilItem.getValue(),
      firstRunDoneItem.getValue(),
    ]);
    settingsLoaded = true;
    armPauseTimer();

    applyClasses();
    broadcastGhost();
    broadcastHarvest();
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
      placeQuiet();
    });
    scan();

    /* A pause ends on its own: the page puts everything back the moment the
       clock runs out, without waiting for a click or a reload. */
    function armPauseTimer() {
      if (pauseTimer !== null) clearTimeout(pauseTimer);
      pauseTimer = null;
      const left = pausedUntil - Date.now();
      if (left <= 0) return;
      pauseTimer = setTimeout(() => {
        pauseTimer = null;
        onSettingsChanged();
      }, left + 50);
    }

    function onSettingsChanged() {
      applyClasses();
      broadcastGhost();
      broadcastHarvest();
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
      const reload =
        active() &&
        RELOAD_ON_ENABLE.some((id) => settings[id] !== true && next[id] === true);
      settings = next;
      onSettingsChanged();
      if (reload) location.reload();
    });
    pausedUntilItem.watch((value) => {
      pausedUntil = value ?? 0;
      armPauseTimer();
      onSettingsChanged();
    });
    firstRunDoneItem.watch((value) => {
      firstRunDone = value === true;
      runPasses();
    });
    langItem.watch((value) => {
      lang = value;
      quietPageShown = null;
      runPasses();
    });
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
/*
 * Receipts the page world stopped, handed to the background a batch at a
 * time. The background keeps the day's total; a tab only ever says "and
 * three more". Anything that is not a small positive number is ignored — the
 * page can post to its own window, and a count is the one thing it could
 * inflate, so it is capped per message.
 */
function ghostCounter(): (n: unknown) => void {
  let pending = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (raw) => {
    const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.min(Math.max(0, Math.floor(raw)), 20) : 1;
    if (n === 0) return;
    pending += n;
    if (timer !== null) return;
    timer = setTimeout(() => {
      const count = pending;
      pending = 0;
      timer = null;
      browser.runtime.sendMessage({ type: GHOST_COUNT, n: count }).catch(() => undefined);
    }, 1500);
  };
}

async function runGhostBridge() {
  let enabled = true;
  let settings: Settings = {};
  let loaded = false;
  const countBlocked = ghostCounter();

  function broadcast() {
    if (!loaded) return;
    window.postMessage(
      {
        source: GHOST_CONFIG,
        nonce: NONCE,
        signals: activeGhostSignals(enabled, settings).map((signal) => signal.id),
      },
      SAME_ORIGIN,
    );
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    // Ghost Mode only. A subframe has no downloader and no exporter to feed, so
    // its harvester is never armed and stays inert for the life of the frame.
    const data = event.data as { source?: string; n?: unknown } | null;
    if (data?.source === GHOST_BLOCKED) countBlocked(data.n);
    if (data?.source !== GHOST_READY) return;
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
