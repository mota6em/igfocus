import './style.css';
import {
  dailyItem,
  enabledItem,
  firstRunDoneItem,
  focusDaysItem,
  healthItem,
  langItem,
  pausedUntilItem,
  recapWeekItem,
  reofferedItem,
  settingsItem,
  streakNotedItem,
  unlocksItem,
  withDefaults,
} from '@/src/lib/storage';
import { GHOST_BLOCKED, GHOST_CONFIG, GHOST_READY, activeGhostSignals } from '@/src/config/ghost';
import {
  DEFAULT_SETTINGS,
  FEATURES,
  isCounted,
  type Settings,
} from '@/src/config/features';
import { MODE_BY_ID, setMode, type ModeId } from '@/src/config/modes';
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
import { pageDirOf, say, type PageText } from '@/src/config/page-copy';
import { achievementTitle } from '@/src/config/achievement-copy';
import { HEALTH_DELAY_MS, homeVerdict, nextHealth } from '@/src/config/health';
import {
  ACHIEVEMENT_BY_ID,
  GHOST_KINDS,
  compactCount,
  receipts,
  streakOn,
  sumDays,
  type AchievementId,
  type Counter,
  type Counts,
} from '@/src/config/stats';
import { dayKey, dayStart, daysUpTo, formatDuration } from '@/src/config/focus';
import { OPEN_ONBOARDING, OPEN_POPUP, STATS_ADD } from '@/src/lib/messages';
import { markOn, shouldReoffer, welcomeBack } from '@/src/config/journey';
import { readJourney, updateJourney } from '@/src/lib/journey';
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
const CLASS_CACHE = 'igfocus:classes';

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
    const stats = statsReporter(true, syncNavCount);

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
      const kept: string[] = on ? ['igf-on'] : [];

      for (const feature of FEATURES) {
        if (feature.type !== 'toggle') continue;
        if (feature.category === 'privacy') continue;
        const wanted = on && settings[feature.id] === true;
        root.classList.toggle(`igf-${feature.id}`, wanted);
        if (wanted) kept.push(`igf-${feature.id}`);
      }
      try {
        localStorage.setItem(CLASS_CACHE, kept.join(' '));
      } catch {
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

    /*
     * Instagram's router changes the address the moment a link is clicked but
     * keeps the old page on screen — Home still filling with posts — until the
     * next one is ready, which on a slow load is seconds. So Home is Home for
     * as long as the blocks it was drawn in are still the ones in <main>.
     */
    let homeParts = new Set<Element>();

    function rememberHome() {
      homeParts = new Set(document.querySelector('main')?.children ?? []);
    }

    function onHome(): boolean {
      if (location.pathname === '/') return true;
      if (homeParts.size === 0) return false;
      const main = document.querySelector('main');
      const left = main ? Array.from(main.children).filter((child) => homeParts.has(child)) : [];
      if (left.length === 0) {
        homeParts.clear();
        return false;
      }
      return left.some((part) => part.querySelector('article, [data-pagelet="story_tray"], [role="feed"]') !== null);
    }

    function applyPageClass() {
      const path = location.pathname;
      root.classList.toggle('igf-page-home', onHome());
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
      /suggested for you|suggestions for you|suggested posts|sugerencias para ti|sugerido para ti|sugestões para você|sugerido para você|vorschläge für dich|empfohlen für dich|suggestions pour vous|suggéré pour vous|suggeriti per te|consigliati per te|senin için öneriler|önerilen|рекомендации для вас|рекомендуем|مقترح(?:ة)? لك|اقتراحات لك|आपके लिए सुझाव|disarankan untuk anda|saran untuk anda|为你推荐|推荐给你|neked javasoltak|javasolt|voorgesteld voor jou|propozycje dla ciebie|おすすめ/i;
    const COMMENT_TEXT =
      /comment|comentario|comentário|commentaire|kommentar|commento|commenti|yorum|коммент|تعليق|टिप्पण|komentar|评论/i;

    const COUNTED_MARKS = new Set(['igf-suggested-post', 'igf-suggested-rail', 'igf-reel', 'igf-story-tray']);
    const counted = new WeakSet<Element>();

    function countHidden(targets: Iterable<Element>) {
      if (!active()) return;
      let fresh = 0;
      for (const el of targets) {
        if (counted.has(el)) continue;
        counted.add(el);
        fresh += 1;
      }
      if (fresh > 0) stats.add('hidden', fresh);
    }

    function setMarks(name: string, targets: Set<Element>) {
      for (const el of document.querySelectorAll(`.${name}`)) {
        if (!targets.has(el)) el.classList.remove(name);
      }
      for (const el of targets) el.classList.add(name);
      if (COUNTED_MARKS.has(name) && targets.size > 0) countHidden(targets);
    }

    function countHiddenByCss() {
      if (!active()) return;
      if (settings.disableFeed === true && onHome()) {
        countHidden(document.querySelectorAll('main article'));
      }
      if (settings.disableReels === true) {
        const tiles = Array.from(document.querySelectorAll('main a[href*="/reel/"]')).filter(
          (link) => link.closest('article') === null,
        );
        countHidden(tiles);
      }
    }

    function holdsFeed(el: Element): boolean {
      return el.querySelector('article, [role="feed"]') !== null;
    }
    function holdsPage(el: Element): boolean {
      return el.querySelector('main, [role="navigation"]') !== null;
    }
    const PERMALINK = /\/(?:p|reels?|tv)\/(?!audio\/)([^/?#]+)/;

    function postCodes(el: Element): Set<string> {
      const codes = new Set<string>();
      for (const link of el.querySelectorAll('a[href*="/p/"], a[href*="/reel"], a[href*="/tv/"]')) {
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

    // On Home every <article> is a post (often with no <header>); elsewhere it has to prove it.
    function feedPosts(): HTMLElement[] {
      const articles = Array.from(document.querySelectorAll<HTMLElement>('main article'));
      if (onHome()) return articles.filter((article) => postCodes(article).size <= 1);
      return articles.filter(isSinglePost);
    }

    function postHead(article: Element): string {
      const head = article.querySelector('header') ?? article.firstElementChild?.firstElementChild;
      return head?.textContent ?? '';
    }

    const REEL_LINK = 'a[href*="/reel/"], a[href^="/reels/"]:not([href="/reels/"]):not([href^="/reels/audio/"])';

    function markSuggestedPosts() {
      const marks = new Set<Element>();
      if (active() && settings.disableRecommendations === true) {
        for (const article of feedPosts()) {
          if (SUGGESTED_TEXT.test(postHead(article))) marks.add(article);
        }
      }
      setMarks('igf-suggested-post', marks);
    }
    // Found by the language-proof "See all" link to /explore/people/.
    function suggestionBlocks(): Element[] {
      const blocks = new Set<Element>();
      for (const link of document.querySelectorAll('a[href^="/explore/people"]')) {
        if (link.closest('article, nav, [role="navigation"], [role="dialog"]')) continue;
        let node: Element = link;
        for (let depth = 0; depth < 8 && node.parentElement; depth += 1) {
          const parent: Element = node.parentElement;
          if (parent === document.body || parent.tagName === 'MAIN') break;
          if (parent.querySelector('nav, [role="navigation"], main, article, [data-pagelet="story_tray"], [role="tablist"]')) break;
          node = parent;
        }
        if (node !== link) blocks.add(node);
      }
      return Array.from(blocks);
    }

    function markSuggestedRail() {
      const marks = new Set<Element>();
      const forRail = active() && settings.hideSuggestedRail === true;
      const forFeed = active() && settings.disableFeed === true && onHome();
      if (!forRail && !forFeed) {
        setMarks('igf-suggested-rail', marks);
        return;
      }
      for (const block of suggestionBlocks()) marks.add(block);

      // Builds without the link: the heading's own words, outside <main>.
      const main = document.querySelector('main');
      if (forRail && marks.size === 0) {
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
      }
      setMarks('igf-suggested-rail', marks);
    }
    // The blocks holding the posts, never one that also holds the stories tray.
    function feedBranches(main: Element): Element[] {
      const articles = Array.from(main.querySelectorAll('article'));
      if (articles.length === 0) return [];
      let column: Element | null = articles[0].parentElement;
      while (column && !articles.every((article) => column!.contains(article))) {
        column = column.parentElement;
      }
      if (!column || column === main || holdsPage(column)) return [];

      const tray = trayParts(main);
      const holdsTray = (el: Element) => tray.some((part) => el.contains(part));

      if (!holdsTray(column)) {
        const width = column.getBoundingClientRect().width;
        while (
          column.parentElement &&
          column.parentElement !== main &&
          !holdsPage(column.parentElement) &&
          !holdsTray(column.parentElement)
        ) {
          const outer = column.parentElement.getBoundingClientRect().width;
          if (width > 0 && outer > width * 1.3) break;
          // No tray: stop below the block that also holds the rail.
          if (tray.length === 0 && holdsOther(column.parentElement, column)) break;
          column = column.parentElement;
        }
        return [column, ...feedTabs(column)];
      }

      const hidden: Element[] = [];
      let level: Element = column;
      for (let depth = 0; depth < 12; depth += 1) {
        const holder: Element | undefined = Array.from(level.children).find(holdsTray);
        if (!holder) break;
        for (const child of level.children) {
          if (child === holder || child.id === QUIET_ID) continue;
          if (holder.compareDocumentPosition(child) & Node.DOCUMENT_POSITION_FOLLOWING) hidden.push(child);
          else if (child.querySelector('[role="tablist"]')) hidden.push(child);
        }
        if (!holder.querySelector('article')) break;
        level = holder;
      }
      return hidden;
    }

    function holdsOther(parent: Element, column: Element): boolean {
      return Array.from(parent.children).some(
        (child) =>
          child !== column &&
          child.id !== QUIET_ID &&
          child.querySelector('article') === null &&
          child.querySelector('a[href]') !== null,
      );
    }

    function feedTabs(column: Element): Element[] {
      const parent = column.parentElement;
      if (!parent) return [];
      return Array.from(parent.children).filter(
        (child) =>
          child !== column &&
          child.querySelector('[role="tablist"]') !== null &&
          child.querySelector('article, a[href], canvas, [data-pagelet="story_tray"]') === null,
      );
    }

    function markFeedColumn() {
      if (!active() || settings.disableFeed !== true || !onHome()) {
        setMarks('igf-feed-column', new Set());
        return;
      }
      const main = document.querySelector('main');
      if (!main) return;
      const branches = feedBranches(main);
      if (branches.length > 0) setMarks('igf-feed-column', new Set(branches));
    }

    function markReels() {
      const marks = new Set<Element>();
      if (active() && settings.disableReels === true) {
        for (const article of feedPosts()) {
          // Every feed video is a Reel since 2022.
          if (article.querySelector(REEL_LINK) || article.querySelector('video')) marks.add(article);
        }
      }
      setMarks('igf-reel', marks);
    }
    // Fallbacks are for builds without `data-pagelet="story_tray"`.
    function trayParts(main: Element): Element[] {
      const named = Array.from(main.querySelectorAll('[data-pagelet="story_tray"]'));
      if (named.length > 0) return named;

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
      if (!active() || !wanted || !onHome()) {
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

    // A held video Instagram tries to start again is stopped before a frame plays.
    document.addEventListener(
      'play',
      (event) => {
        const video = event.target;
        if (video instanceof HTMLVideoElement && active() && settings.blockVideos === true) video.pause();
      },
      true,
    );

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
          // A blob: stream Instagram built cannot be handed back once taken, so it is only held paused.
          if (src.startsWith('blob:')) video.dataset.igfHeld = '';
          else if (video.dataset.igfSrc === undefined && src) {
            video.dataset.igfSrc = src;
            video.removeAttribute('src');
            video.querySelectorAll('source').forEach((source) => source.remove());
            video.load();
          }
        } else {
          delete video.dataset.igfHeld;
          if (video.dataset.igfSrc !== undefined) {
            video.src = video.dataset.igfSrc;
            delete video.dataset.igfSrc;
          }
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
        <span class="igf-nav-count" hidden></span>
      `;
      button.addEventListener('click', () => {
        void browser.runtime.sendMessage({ type: 'igfocus:open' });
      });

      list.appendChild(button);
      syncNavWidth(list);
      syncNavCount(navTotal);
    }

    let navTotal = 0;

    function syncNavCount(total: number) {
      const bumped = total > navTotal;
      navTotal = total;
      const count = document.querySelector<HTMLElement>('.igf-nav-item .igf-nav-count');
      if (!count) return;
      const shown = enabled && settings.toolbarBadge !== false && total > 0;
      count.hidden = !shown;
      if (!shown) return;
      count.textContent = compactCount(total);
      if (bumped) {
        count.classList.remove('igf-bump');
        void count.offsetWidth;
        count.classList.add('igf-bump');
      }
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

    /*
     * Switched on from Home: go to the inbox the way a click on Messages
     * would, inside Instagram, instead of loading the whole site again.
     */
    function goToInbox() {
      if (!active() || location.pathname !== '/') return;
      const links = document.querySelectorAll<HTMLElement>('a[href^="/direct/inbox"]');
      Array.from(links).find((link) => link.closest(`#${QUIET_ID}`) === null)?.click();
    }

    let scanTimer: ReturnType<typeof setTimeout> | null = null;
    let passCost = 0;

    function scan() {
      if (scanTimer !== null) return;
      const delay = Math.min(250, Math.max(16, Math.round(passCost * 6)));
      scanTimer = setTimeout(() => {
        scanTimer = null;
        const started = performance.now();
        if (location.pathname !== navigatedPath) onNavigate();
        else runPasses();
        passCost = passCost * 0.6 + (performance.now() - started) * 0.4;
      }, delay);
    }

    /*
     * The card that stands where a hidden page was.
     *
     * Two switches take a whole page away — Explore and Reels — and each
     * used to leave nothing behind, which looks exactly like Instagram
     * failing to load. This says what is hidden, that they chose it, what still works, and offers the one thing a person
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
      if (path.startsWith('/explore') && settings.disableExplore === true) return 'explore';
      if (path.startsWith('/reels') && settings.disableReels === true) return 'reels';
      return null;
    }

    const FIRST_SKIP = /^\/(direct|stories|accounts|challenge)\//;

    function firstRunWanted(): boolean {
      if (!enabled || firstRunDone || FIRST_SKIP.test(location.pathname)) return false;
      return FEATURES.every((feature) => settings[feature.id] === DEFAULT_SETTINGS[feature.id]);
    }

    function cardKind(): CardKind | null {
      return quietPage() ?? (firstRunWanted() ? 'first' : null);
    }

    // Same order as the onboarding page: Quiet first, and already picked.
    const GOALS: { id: ModeId; emoji: string; key: keyof PageText }[] = [
      { id: 'quiet', emoji: '🙈', key: 'goalQuiet' },
      { id: 'ghost', emoji: '👻', key: 'goalGhost' },
      { id: 'time', emoji: '⏱️', key: 'goalTime' },
      { id: 'save', emoji: '📥', key: 'goalSave' },
    ];

    function buildFirstRun(): HTMLElement {
      const node = document.createElement('section');
      node.id = QUIET_ID;
      node.className = 'igf-quiet igf-first';
      node.dir = pageDirOf(lang);
      node.setAttribute('aria-label', say(lang, 'firstTitle'));

      const head = document.createElement('div');
      head.className = 'igf-first-head';
      const mark = document.createElement('span');
      mark.className = 'igf-quiet-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.innerHTML = MARK_SVG;
      const title = document.createElement('h2');
      title.className = 'igf-quiet-title';
      title.textContent = say(lang, 'firstTitle');
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'igf-first-x';
      close.setAttribute('aria-label', say(lang, 'dismiss'));
      close.textContent = '×';
      close.addEventListener('click', () => void firstRunDoneItem.setValue(true));
      head.append(mark, title, close);

      const body = document.createElement('p');
      body.className = 'igf-quiet-body';
      body.textContent = say(lang, 'firstBody');

      const picked = new Set<ModeId>(['quiet']);
      const grid = document.createElement('div');
      grid.className = 'igf-first-goals';
      grid.setAttribute('role', 'group');
      grid.setAttribute('aria-label', say(lang, 'firstTitle'));

      const start = document.createElement('button');
      start.type = 'button';
      start.className = 'igf-quiet-button igf-quiet-primary';
      start.textContent = say(lang, 'firstGo');
      start.disabled = false;

      for (const goal of GOALS) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'igf-first-goal';
        chip.dataset.goal = goal.id;
        chip.setAttribute('aria-pressed', String(picked.has(goal.id)));
        const emoji = document.createElement('span');
        emoji.className = 'igf-first-emoji';
        emoji.setAttribute('aria-hidden', 'true');
        emoji.textContent = goal.emoji;
        const label = document.createElement('span');
        label.textContent = say(lang, goal.key);
        chip.append(emoji, label);
        chip.addEventListener('click', () => {
          if (picked.has(goal.id)) picked.delete(goal.id);
          else picked.add(goal.id);
          chip.setAttribute('aria-pressed', String(picked.has(goal.id)));
          start.disabled = picked.size === 0;
          start.textContent = say(lang, picked.size === 0 ? 'firstPick' : 'firstGo');
        });
        grid.append(chip);
      }

      start.addEventListener('click', () => {
        if (picked.size === 0) return;
        if (picked.has('save')) {
          browser.runtime.sendMessage({ type: OPEN_ONBOARDING, pick: 'save' }).catch(() => undefined);
        }
        let next = settings;
        for (const goal of GOALS) {
          if (goal.id !== 'save' && picked.has(goal.id)) next = setMode(next, MODE_BY_ID[goal.id], true);
        }
        void firstRunDoneItem.setValue(true);
        if (next !== settings) {
          void settingsItem.setValue(next);
          void updateJourney((journey) => markOn(journey, 'page', Date.now()));
        }
      });

      const later = document.createElement('button');
      later.type = 'button';
      later.className = 'igf-quiet-link';
      later.textContent = say(lang, 'firstLater');
      later.addEventListener('click', () => void firstRunDoneItem.setValue(true));

      const row = document.createElement('div');
      row.className = 'igf-quiet-row';
      row.append(start, later);
      node.append(head, body, grid, row);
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
      if (quietPageShown === 'first') {
        quiet.style.width = '';
        quiet.style.left = '';
        const bar = bottomBarHeight();
        quiet.style.bottom = bar > 0 ? `${bar + 12}px` : '';
        return;
      }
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
        if (page !== 'first') stats.add('hidden', 1);
      }
      const host = document.body ?? document.documentElement;
      if (quiet.parentElement !== host) host.appendChild(quiet);
      placeQuiet();
    }

    function runPasses() {
      if (location.pathname === '/') rememberHome();
      applyPageClass();
      markPosts();
      markFeedColumn();
      markSuggestedPosts();
      markSuggestedRail();
      markReels();
      markStoryTray();
      markStoryRings();
      markUnreadBadges();
      markComments();
      countHiddenByCss();
      applyMedia();
      mountNavButton();
      mountQuiet();
      applyTitle();
    }

    // Instagram's pushState runs in the page's world, unseen by the patch below.
    let navigatedPath = location.pathname;

    function onNavigate() {
      // Leaving Home: what is in <main> now is still Home. Any other move ends it.
      if (navigatedPath === '/') {
        if (homeParts.size === 0) rememberHome();
      } else {
        homeParts.clear();
      }
      navigatedPath = location.pathname;
      applyPageClass();
      redirectIfNeeded(true);
      runPasses();
      stats.touch();
      scheduleHealth();
    }

    let healthTimer = 0;
    function scheduleHealth() {
      clearTimeout(healthTimer);
      if (location.pathname === '/') healthTimer = window.setTimeout(lookAtHome, HEALTH_DELAY_MS);
    }

    /* Once Home has settled: did the feed switch find the feed, and leave the stories? */
    function lookAtHome() {
      const main = document.querySelector('main');
      if (!main || location.pathname !== '/' || !active() || document.visibilityState !== 'visible') return;
      const shown = (el: Element) => el.getBoundingClientRect().height > 0;
      const articles = Array.from(main.querySelectorAll('article'));
      const tray = trayParts(main);
      const verdict = homeVerdict({
        feedOn: settings.disableFeed === true,
        storiesOn: settings.hideStoriesHome === true || settings.disableStoriesEverywhere === true,
        articles: articles.length,
        shownArticles: articles.filter(shown).length,
        mainHeight: main.scrollHeight,
        viewport: window.innerHeight,
        trayFound: tray.length > 0,
        trayShown: tray.some(shown),
      });
      if (verdict === null) return;
      const version = browser.runtime?.getManifest?.().version ?? '';
      void healthItem
        .getValue()
        .then((health) => {
          const next = nextHealth(health ?? {}, 'disableFeed', verdict, version);
          if (JSON.stringify(next) !== JSON.stringify(health)) return healthItem.setValue(next);
        })
        .catch(() => undefined);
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
      const navigation = (window as { navigation?: EventTarget }).navigation;
      navigation?.addEventListener('currententrychange', () => {
        if (location.pathname !== navigatedPath) onNavigate();
      });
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

    window.addEventListener('message', (event) => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; n?: unknown; kind?: unknown } | null;
      const asked = data?.source;
      if (asked === GHOST_READY) broadcastGhost();
      if (asked === HARVEST_READY) broadcastHarvest();
      if (asked === GHOST_BLOCKED) {
        const counter = countBlocked(stats, data);
        if (counter) ghostNote(counter);
      }
    });

    function notesOn(): boolean {
      return enabled && settings.pageNotes !== false;
    }

    const NOTE_QUIET_MS = 45_000;
    const NOTE_KEY: Partial<Record<Counter, keyof PageText>> = {
      story: 'ghostStory',
      dm: 'ghostDm',
      live: 'ghostLive',
    };
    const lastBlock: Partial<Record<Counter, number>> = {};

    function ghostNote(counter: Counter) {
      const key = NOTE_KEY[counter];
      const now = Date.now();
      const since = now - (lastBlock[counter] ?? 0);
      lastBlock[counter] = now;
      if (!key || since < NOTE_QUIET_MS || !notesOn() || document.visibilityState !== 'visible') return;
      showNote({ kind: 'ghost', icon: '👻', text: say(lang, key), lang });
    }

    function openPopup() {
      browser.runtime.sendMessage({ type: OPEN_POPUP }).catch(() => undefined);
    }

    let knownUnlocks: Set<string> | null = null;

    function onUnlocks(ids: string[]) {
      const fresh = knownUnlocks ? ids.filter((id) => !knownUnlocks!.has(id)) : [];
      knownUnlocks = new Set(ids);
      if (fresh.length === 0 || !notesOn()) return;
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
      for (const id of fresh.slice(0, 2) as AchievementId[]) {
        const achievement = ACHIEVEMENT_BY_ID[id];
        if (!achievement) continue;
        showNote({
          kind: 'win',
          icon: achievement.emoji,
          kicker: say(lang, 'unlocked'),
          text: achievementTitle(lang, id),
          action: { label: say(lang, 'open'), run: openPopup },
          dismiss: say(lang, 'dismiss'),
          lang,
        });
      }
    }

    async function maybeStreakNote() {
      if (!notesOn() || !FEATURES.some((feature) => isCounted(feature, settings))) return;
      if (document.visibilityState !== 'visible') return;
      const today = dayKey(Date.now());
      if ((await streakNotedItem.getValue()) === today) return;
      await streakNotedItem.setValue(today);
      const [daily, focus, journey] = await Promise.all([
        dailyItem.getValue(),
        focusDaysItem.getValue(),
        readJourney(),
      ]);
      // Back after a gap: say so once, and that nothing was switched off meanwhile.
      const away = welcomeBack(journey, daily ?? {}, today);
      if (away > 0) {
        await updateJourney((current) => ({ ...current, welcomedDay: today }));
        showNote({
          kind: 'win',
          icon: '👋',
          kicker: say(lang, 'backKicker'),
          text: say(lang, 'backNote', { n: away }),
          action: { label: say(lang, 'open'), run: openPopup },
          dismiss: say(lang, 'dismiss'),
          lang,
          stay: 6000,
        });
        return;
      }
      const days = { ...(daily ?? {}), [today]: { ...(daily?.[today] ?? {}), visits: 1 } };
      const streak = streakOn(days, focus ?? {}, today);
      if (streak < 2) return;
      showNote({
        kind: 'win',
        icon: '🔥',
        kicker: say(lang, 'streakKicker'),
        text: say(lang, 'streakNote', { n: streak }),
        action: { label: say(lang, 'open'), run: openPopup },
        dismiss: say(lang, 'dismiss'),
        lang,
        stay: 5000,
      });
    }

    /*
     * Set up, or waved through, and three days later still nothing on: the
     * first-visit card comes back once — the only nudge IGFocus ever repeats,
     * decided here from local timestamps and nowhere else.
     */
    async function maybeReoffer() {
      if (!enabled || !firstRunDone || FEATURES.some((feature) => isCounted(feature, settings))) return;
      const [journey, already] = await Promise.all([readJourney(), reofferedItem.getValue()]);
      if (already || !shouldReoffer(journey, false, Date.now())) return;
      await Promise.all([
        reofferedItem.setValue(true),
        updateJourney((current) => ({ ...current, reofferedAt: Date.now() })),
      ]);
      await firstRunDoneItem.setValue(false);
    }

    async function maybeRecap() {
      if (!notesOn()) return;
      const today = dayKey(Date.now());
      const last = await recapWeekItem.getValue();
      if (!last) {
        await recapWeekItem.setValue(today);
        return;
      }
      const gap = Math.round((dayStart(today).getTime() - dayStart(last).getTime()) / 86_400_000);
      if (gap < 7) return;
      if (document.visibilityState !== 'visible') {
        document.addEventListener('visibilitychange', () => void maybeRecap(), { once: true });
        return;
      }
      await recapWeekItem.setValue(today);
      const [daily, focus] = await Promise.all([dailyItem.getValue(), focusDaysItem.getValue()]);
      const week = daysUpTo(today, 8).slice(0, 7);
      const sum = sumDays(daily ?? {}, week);
      const ms = week.reduce((total, key) => total + (focus?.[key]?.ms ?? 0), 0);
      const lines: string[] = [];
      if (ms > 0) lines.push(say(lang, 'recapTime', { time: formatDuration(ms, lang) }));
      if (receipts(sum) > 0) lines.push(say(lang, 'recapGhost', { n: receipts(sum) }));
      if (sum.hidden > 0) lines.push(say(lang, 'recapHidden', { n: sum.hidden }));
      if (sum.saved > 0) lines.push(say(lang, 'recapSaved', { n: sum.saved }));
      if (lines.length === 0) return;
      showNote({
        kind: 'recap',
        icon: '📊',
        kicker: say(lang, 'recapTitle'),
        text: lines.join(' · '),
        action: { label: say(lang, 'open'), run: openPopup },
        dismiss: say(lang, 'dismiss'),
        lang,
        stay: 14000,
      });
    }

    /*
     * Storage answers a beat after Instagram starts painting, long enough for
     * the stories tray to flash. Last visit's switches go on at once and the
     * real ones replace them the moment they arrive.
     */
    try {
      const cached = localStorage.getItem(CLASS_CACHE) ?? '';
      const classes = cached.split(' ').filter((name) => /^igf-[A-Za-z]+$/.test(name));
      if (classes.length > 0) root.classList.add(...classes);
      applyPageClass();
    } catch {
    }

    [enabled, settings, lang, pausedUntil, firstRunDone] = await Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue().then(withDefaults),
      langItem.getValue(),
      pausedUntilItem.getValue(),
      firstRunDoneItem.getValue(),
    ]);
    settingsLoaded = true;
    armPauseTimer();
    void maybeReoffer();
    if (enabled && FEATURES.some((feature) => isCounted(feature, settings))) stats.add('visits', 1);
    else stats.touch();

    applyClasses();
    broadcastGhost();
    broadcastHarvest();
    redirectIfNeeded(false);
    patchHistory();
    blockStoryOpeners();
    scheduleHealth();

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
      stats.touch();
    }

    void unlocksItem.getValue().then((value) => {
      if (knownUnlocks === null) knownUnlocks = new Set(Object.keys(value ?? {}));
    });
    unlocksItem.watch((value) => onUnlocks(Object.keys(value ?? {})));
    setTimeout(() => void maybeRecap(), 2500);
    setTimeout(() => void maybeStreakNote(), 4000);

    enabledItem.watch((value) => {
      enabled = value;
      if (!enabled) document.querySelector('.igf-nav-item')?.remove();
      onSettingsChanged();
    });

    settingsItem.watch((value) => {
      const next = withDefaults(value);
      const toInbox = settings.jumpToDirect !== true && next.jumpToDirect === true;
      settings = next;
      onSettingsChanged();
      if (toInbox) goToInbox();
    });
    pausedUntilItem.watch((value) => {
      const wasPaused = paused();
      pausedUntil = value ?? 0;
      // The popup takes focus when its button is used; the keyboard shortcut leaves it here.
      if (enabled && document.hasFocus() && wasPaused !== paused()) {
        showNote({ kind: 'win', icon: paused() ? '⏸️' : '▶️', text: say(lang, paused() ? 'pausedNote' : 'resumedNote'), lang });
      }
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
function statsReporter(top: boolean, onTotal: (total: number) => void = () => {}) {
  let pending: Counts = {};
  let total = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function flush() {
    timer = null;
    const counts = pending;
    pending = {};
    browser.runtime
      .sendMessage({ type: STATS_ADD, counts, tab: top ? total : undefined })
      .catch(() => undefined);
  }

  return {
    add(counter: Counter, n = 1) {
      if (!(n > 0)) return;
      pending[counter] = (pending[counter] ?? 0) + n;
      if (counter === 'hidden' || counter === 'story' || counter === 'dm' || counter === 'live') {
        total += n;
        onTotal(total);
      }
      if (timer === null) timer = setTimeout(flush, 1500);
    },
    touch() {
      onTotal(total);
      if (timer === null) timer = setTimeout(flush, 300);
    },
  };
}

type Reporter = ReturnType<typeof statsReporter>;

function countBlocked(stats: Reporter, data: { n?: unknown; kind?: unknown } | null): Counter | null {
  const raw = data?.n;
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.min(Math.max(0, Math.floor(raw)), 20) : 1;
  const counter = GHOST_KINDS[String(data?.kind ?? '')];
  if (n === 0 || !counter) return null;
  stats.add(counter, n);
  return counter;
}

interface NoteOptions {
  kind: 'ghost' | 'win' | 'recap';
  icon: string;
  text: string;
  kicker?: string;
  action?: { label: string; run: () => void };
  dismiss?: string;
  lang: LangCode;
  stay?: number;
}

const NOTES_ID = 'igf-notes';

function bottomBarHeight(): number {
  for (const bar of document.querySelectorAll('nav, [role="navigation"]')) {
    const box = bar.getBoundingClientRect();
    if (box.width > window.innerWidth * 0.6 && box.height > 0 && box.height < 120 && box.bottom >= window.innerHeight - 2) {
      return Math.round(window.innerHeight - box.top);
    }
  }
  return 0;
}

function notesHost(): HTMLElement {
  let host = document.getElementById(NOTES_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = NOTES_ID;
    host.setAttribute('aria-live', 'polite');
  }
  const root = document.body ?? document.documentElement;
  if (host.parentElement !== root) root.appendChild(host);
  host.classList.toggle('igf-notes-lifted', document.getElementById('igf-focus-badge') !== null);
  const bar = bottomBarHeight();
  host.style.bottom = bar > 0 ? `${bar + 12}px` : '';
  return host;
}

function showNote(options: NoteOptions) {
  const host = notesHost();
  while (host.childElementCount >= 2) host.firstElementChild?.remove();

  const note = document.createElement('div');
  note.className = `igf-note igf-note-${options.kind}`;
  note.dir = pageDirOf(options.lang);
  note.setAttribute('role', 'status');

  const icon = document.createElement('span');
  icon.className = 'igf-note-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = options.icon;

  const body = document.createElement('span');
  body.className = 'igf-note-body';
  if (options.kicker) {
    const kicker = document.createElement('span');
    kicker.className = 'igf-note-kicker';
    kicker.textContent = options.kicker;
    body.append(kicker);
  }
  const text = document.createElement('span');
  text.className = 'igf-note-text';
  text.textContent = options.text;
  body.append(text);
  note.append(icon, body);

  let timer: ReturnType<typeof setTimeout> | null = null;
  const leave = () => {
    if (timer !== null) clearTimeout(timer);
    note.classList.remove('igf-note-in');
    setTimeout(() => note.remove(), 220);
  };

  if (options.action) {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'igf-note-action';
    action.textContent = options.action.label;
    const run = options.action.run;
    action.addEventListener('click', () => {
      run();
      leave();
    });
    note.append(action);
  }
  if (options.dismiss) {
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'igf-note-x';
    close.setAttribute('aria-label', options.dismiss);
    close.textContent = '×';
    close.addEventListener('click', leave);
    note.append(close);
  }

  host.append(note);
  requestAnimationFrame(() => note.classList.add('igf-note-in'));
  setTimeout(() => note.classList.add('igf-note-in'), 40);
  const stay = options.stay ?? (options.kind === 'ghost' ? 3200 : 7000);
  timer = setTimeout(leave, stay);
  note.addEventListener('mouseenter', () => {
    if (timer !== null) clearTimeout(timer);
  });
  note.addEventListener('mouseleave', () => {
    timer = setTimeout(leave, 2000);
  });
}

async function runGhostBridge() {
  let enabled = true;
  let settings: Settings = {};
  let loaded = false;
  const stats = statsReporter(false);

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
    const data = event.data as { source?: string; n?: unknown; kind?: unknown } | null;
    if (data?.source === GHOST_BLOCKED) countBlocked(stats, data);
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
