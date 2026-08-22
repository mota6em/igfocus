import { enabledItem, langItem, settingsItem, withDefaults } from '@/src/lib/storage';
import { MEDIA_SAVE, type SaveReply } from '@/src/lib/messages';
import {
  BATCH_GAP_MS,
  MEDIA_AUDIO,
  MEDIA_BATCH,
  MEDIA_CHANNEL,
  MEDIA_DOWNLOAD,
  MEDIA_READY,
  assetsForPath,
  audioName,
  codeFromHref,
  fileName,
  isStoryPath,
  matchByUrl,
  mergeAssets,
  urlStem,
  type MediaAsset,
} from '@/src/config/media';
import { encodeMp3 } from '@/src/lib/mp3';
import type { Settings } from '@/src/config/features';
import { t, type LangCode } from '@/src/lib/i18n';

/**
 * The suite's hands: the hover bar over a photo, the MP3 button on a Reel, and
 * the "save all" pill in the story viewer.
 *
 * The catalog it works from is filled by `media.content.ts`, which is in the
 * page's world and can see the JSON; this side is in the isolated world and
 * can see storage, the extension, and the DOM the buttons have to sit on.
 *
 * The bar is one element, parked on <body> and moved to whatever is under the
 * pointer, rather than a button injected into every post. Instagram re-renders
 * a post the moment anything happens to it, and anything injected inside one
 * is gone by the next frame.
 */

const MIN_MEDIA = 160;
const BAR_MARGIN = 10;

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_idle',

  async main() {
    if (window.top !== window.self) return;

    let enabled = true;
    let settings: Settings = {};
    let lang: LangCode = 'en';
    let busy = false;

    const catalog = new Map<string, MediaAsset>();

    function on(feature: string): boolean {
      return enabled && settings[feature] === true;
    }

    function anyOn(): boolean {
      return on(MEDIA_DOWNLOAD) || on(MEDIA_AUDIO) || on(MEDIA_BATCH);
    }

    function assets(): MediaAsset[] {
      return [...catalog.values()];
    }

    /* ── the catalog ───────────────────────────────────────────────────── */

    window.addEventListener('message', (event) => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; assets?: MediaAsset[] } | null;
      if (data?.source !== MEDIA_CHANNEL || !Array.isArray(data.assets)) return;
      mergeAssets(catalog, data.assets);
      syncBatch();
    });

    window.postMessage({ source: MEDIA_READY }, '*');

    /* ── what is under the pointer ─────────────────────────────────────── */

    function sizeOf(element: Element): number {
      const box = element.getBoundingClientRect();
      return Math.min(box.width, box.height) >= MIN_MEDIA ? box.width * box.height : 0;
    }

    function largestMedia(root: Element): HTMLElement | null {
      let best: HTMLElement | null = null;
      let bestArea = 0;
      for (const media of root.querySelectorAll<HTMLElement>('img, video')) {
        const area = sizeOf(media);
        if (area > bestArea) {
          best = media;
          bestArea = area;
        }
      }
      return best;
    }

    /**
     * Instagram lays transparent click-catchers over its media, so the element
     * the pointer actually reports is rarely the image itself.
     */
    function mediaUnder(target: HTMLElement): HTMLElement | null {
      const direct = target.closest<HTMLElement>('img, video');
      if (direct && sizeOf(direct) > 0) return direct;

      let node: HTMLElement | null = target;
      for (let depth = 0; node && depth < 4; depth += 1) {
        const found = largestMedia(node);
        if (found) return found;
        node = node.parentElement;
      }
      return null;
    }

    /** The best URL the DOM itself can offer, when the catalog has nothing. */
    function domUrl(media: HTMLElement): string {
      if (media instanceof HTMLVideoElement) {
        const source = media.currentSrc || media.src;
        return source.startsWith('http') ? source : '';
      }
      if (!(media instanceof HTMLImageElement)) return '';
      const candidates = (media.srcset || '')
        .split(',')
        .map((entry) => entry.trim().split(/\s+/))
        .filter((parts) => parts.length > 0 && parts[0].startsWith('http'))
        .map((parts) => ({
          url: parts[0],
          width: Number.parseInt(parts[1] ?? '0', 10) || 0,
        }));
      const widest = candidates.sort((a, b) => b.width - a.width)[0];
      return widest?.url || (media.src.startsWith('http') ? media.src : '');
    }

    function postCode(media: HTMLElement): string {
      const container = media.closest('article, [role="dialog"], main');
      const link = container?.querySelector<HTMLAnchorElement>(
        'a[href*="/p/"], a[href*="/reel/"]',
      );
      return codeFromHref(link?.getAttribute('href') ?? '') || codeFromHref(location.pathname);
    }

    /**
     * The full-resolution asset for what's on screen: by URL first — the CDN
     * re-signs the query string but keeps the file name — then by shortcode,
     * then by whatever the DOM itself can prove.
     */
    function assetFor(media: HTMLElement): MediaAsset | null {
      const all = assets();
      const url = domUrl(media);
      const wanted = media instanceof HTMLVideoElement ? 'video' : 'image';

      const byUrl = matchByUrl(all, url);
      if (byUrl) return byUrl;

      if (isStoryPath(location.pathname)) {
        const story = assetsForPath(all, location.pathname);
        const match = matchByUrl(story, url) ?? story.find((asset) => asset.kind === wanted);
        if (match) return match;
      }

      const code = postCode(media);
      if (code) {
        const matches = all.filter((asset) => asset.code === code);
        const match = matches.find((asset) => asset.kind === wanted) ?? matches[0];
        if (match) return match;
      }

      if (!url) return null;
      const box = media.getBoundingClientRect();
      return {
        key: urlStem(url),
        kind: wanted,
        url,
        width: Math.round(box.width),
        height: Math.round(box.height),
        owner: ownerOnScreen(),
        code,
        takenAt: 0,
        story: isStoryPath(location.pathname),
      };
    }

    function ownerOnScreen(): string {
      const story = location.pathname.match(/^\/stories\/(?!highlights)([^/]+)/);
      if (story) return story[1];
      const profile = location.pathname.match(/^\/([^/]+)\/?$/);
      return profile ? profile[1] : '';
    }

    /* ── saving ────────────────────────────────────────────────────────── */

    async function save(asset: MediaAsset, index = 0): Promise<boolean> {
      const reply = (await browser.runtime.sendMessage({
        type: MEDIA_SAVE,
        url: asset.url,
        filename: fileName(asset, index),
      })) as SaveReply | undefined;
      return reply?.ok === true;
    }

    async function saveOne(asset: MediaAsset) {
      toast(t(lang, 'mediaSaving'));
      const done = await save(asset);
      toast(done ? t(lang, 'mediaSaved') : t(lang, 'mediaFailed'));
    }

    async function saveAll() {
      if (busy) return;
      const items = assetsForPath(assets(), location.pathname);
      if (items.length === 0) {
        toast(t(lang, 'mediaNothing'));
        return;
      }

      busy = true;
      syncBatch();
      let saved = 0;
      for (const [index, asset] of items.entries()) {
        toast(t(lang, 'mediaBatchProgress', { n: index + 1, total: items.length }));
        if (await save(asset, index)) saved += 1;
        await wait(BATCH_GAP_MS);
      }
      busy = false;
      syncBatch();
      toast(
        saved === items.length
          ? t(lang, 'mediaBatchDone', { n: saved })
          : t(lang, 'mediaBatchPartial', { n: saved, total: items.length }),
      );
    }

    /* ── MP3 ───────────────────────────────────────────────────────────── */

    /**
     * Decoding needs the bytes, which means an actual cross-origin read of the
     * CDN — the one thing in this suite the browser can't do on our behalf.
     * Without the optional host permission the fetch fails, and the only
     * honest thing to say is which switch grants it.
     */
    async function extract(asset: MediaAsset) {
      if (busy) return;
      busy = true;
      try {
        toast(t(lang, 'mp3Fetching'));
        const response = await fetch(asset.url, { credentials: 'omit', mode: 'cors' });
        if (!response.ok) throw new Error(String(response.status));
        const bytes = await response.arrayBuffer();

        toast(t(lang, 'mp3Decoding'));
        const context = new AudioContext();
        const audio = await context.decodeAudioData(bytes);
        void context.close();

        const channels =
          audio.numberOfChannels > 1
            ? [audio.getChannelData(0), audio.getChannelData(1)]
            : [audio.getChannelData(0)];

        const mp3 = await encodeMp3(channels, audio.sampleRate, (fraction) => {
          toast(t(lang, 'mp3Encoding', { n: Math.round(fraction * 100) }), true);
        });

        offer(new Blob([mp3 as BlobPart], { type: 'audio/mpeg' }), audioName(asset));
        toast(t(lang, 'mp3Done'));
      } catch {
        toast(t(lang, 'mp3Failed'));
      } finally {
        busy = false;
      }
    }

    /** A blob is ours, same-document, so a plain download link is enough. */
    function offer(blob: Blob, name: string) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name.slice(name.lastIndexOf('/') + 1);
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        link.remove();
        URL.revokeObjectURL(url);
      }, 30_000);
    }

    /* ── the hover bar ─────────────────────────────────────────────────── */

    let bar: HTMLElement | null = null;
    let anchor: HTMLElement | null = null;

    function makeBar(): HTMLElement {
      const element = document.createElement('div');
      element.className = 'igf-media-bar';
      element.addEventListener('mouseleave', () => {
        if (!anchor?.matches(':hover')) hideBar();
      });
      document.body.appendChild(element);
      return element;
    }

    function button(label: string, glyph: string, run: () => void): HTMLElement {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'igf-media-btn';
      element.title = label;
      element.setAttribute('aria-label', label);
      element.textContent = glyph;
      element.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        run();
      });
      return element;
    }

    function showBar(media: HTMLElement) {
      const asset = assetFor(media);
      if (!asset) {
        hideBar();
        return;
      }

      bar ??= makeBar();
      anchor = media;
      bar.textContent = '';

      if (on(MEDIA_DOWNLOAD)) {
        bar.appendChild(button(t(lang, 'mediaSave'), '⤓', () => void saveOne(asset)));
      }
      if (on(MEDIA_AUDIO) && asset.kind === 'video') {
        bar.appendChild(button(t(lang, 'mediaMp3'), '♪', () => void extract(asset)));
      }
      if (bar.childElementCount === 0) {
        hideBar();
        return;
      }

      placeBar(media);
      bar.classList.add('igf-media-open');
    }

    function placeBar(media: HTMLElement) {
      if (!bar) return;
      const box = media.getBoundingClientRect();
      bar.style.top = `${Math.max(BAR_MARGIN, box.top + BAR_MARGIN)}px`;
      bar.style.left = `${Math.max(BAR_MARGIN, box.right - BAR_MARGIN)}px`;
    }

    function hideBar() {
      anchor = null;
      bar?.classList.remove('igf-media-open');
    }

    document.addEventListener(
      'mouseover',
      (event) => {
        if (!anyOn()) return hideBar();
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        if (bar && (target === bar || bar.contains(target))) return;

        const media = mediaUnder(target);
        if (!media) {
          if (anchor && !anchor.matches(':hover')) hideBar();
          return;
        }
        if (media !== anchor) showBar(media);
        else placeBar(media);
      },
      true,
    );

    window.addEventListener(
      'scroll',
      () => {
        if (anchor) placeBar(anchor);
      },
      true,
    );
    window.addEventListener('resize', () => {
      if (anchor) placeBar(anchor);
    });

    /* ── the story pill ────────────────────────────────────────────────── */

    let pill: HTMLButtonElement | null = null;

    function syncBatch() {
      const wanted = on(MEDIA_BATCH) && isStoryPath(location.pathname);
      const items = wanted ? assetsForPath(assets(), location.pathname) : [];

      if (!wanted || items.length === 0) {
        pill?.remove();
        pill = null;
        return;
      }

      if (!pill) {
        pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'igf-media-pill';
        pill.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          void saveAll();
        });
        document.body.appendChild(pill);
      }

      pill.disabled = busy;
      pill.textContent = busy
        ? t(lang, 'mediaBatchBusy')
        : t(lang, 'mediaBatchAll', { n: items.length });
    }

    /* ── the toast ─────────────────────────────────────────────────────── */

    let note: HTMLElement | null = null;
    let noteTimer: ReturnType<typeof setTimeout> | null = null;

    function toast(message: string, sticky = false) {
      if (!note || !note.isConnected) {
        note = document.createElement('div');
        note.className = 'igf-media-toast';
        note.setAttribute('role', 'status');
        document.body.appendChild(note);
      }
      note.textContent = message;
      note.classList.add('igf-media-open');

      if (noteTimer !== null) clearTimeout(noteTimer);
      if (sticky) return;
      noteTimer = setTimeout(() => note?.classList.remove('igf-media-open'), 3200);
    }

    function wait(ms: number): Promise<void> {
      return new Promise((resolve) => {
        setTimeout(resolve, ms);
      });
    }

    /* ── boot ──────────────────────────────────────────────────────────── */

    [enabled, settings, lang] = await Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue().then(withDefaults),
      langItem.getValue(),
    ]);
    syncBatch();

    enabledItem.watch((value) => {
      enabled = value;
      if (!anyOn()) hideBar();
      syncBatch();
    });
    settingsItem.watch((value) => {
      settings = withDefaults(value);
      if (!anyOn()) hideBar();
      syncBatch();
    });
    langItem.watch((value) => {
      lang = value;
      syncBatch();
    });

    // Instagram never reloads, so the pill has to follow the URL by itself.
    let lastPath = location.pathname;
    setInterval(() => {
      if (location.pathname === lastPath) return;
      lastPath = location.pathname;
      hideBar();
      syncBatch();
    }, 500);
  },
});
