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
  avatarName,
  avatarUrl,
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

    async function saveOne(asset: MediaAsset): Promise<boolean> {
      toast(t(lang, 'mediaSaving'));
      const done = await save(asset);
      toast(done ? t(lang, 'mediaSaved') : t(lang, 'mediaFailed'));
      return done;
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

    const ICONS: Record<string, string> = {
      save: '<path d="M12 3.5v10.5m0 0 4-4m-4 4-4-4"/><path d="M4.5 16.5v2A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-2"/>',
      audio:
        '<path d="M9 18V6.2l10-2v11.6"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="16.5" cy="15.8" r="2.6"/>',
      view: '<path d="M2.8 12S6.9 5.5 12 5.5 21.2 12 21.2 12 17.1 18.5 12 18.5 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="3.1"/>',
      close: '<path d="M6 6l12 12M18 6 6 18"/>',
      done: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    };

    function icon(name: string): string {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    function button(label: string, glyph: string, run: () => void): HTMLButtonElement {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'igf-media-btn';
      element.setAttribute('aria-label', label);
      element.innerHTML = `<span class="igf-media-icon">${icon(glyph)}</span><span class="igf-media-label">${label}</span>`;
      element.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        run();
      });
      return element;
    }

    function flashDone(element: HTMLButtonElement, ok: boolean) {
      const slot = element.querySelector('.igf-media-icon');
      if (!slot) return;
      const was = slot.innerHTML;
      slot.innerHTML = icon(ok ? 'done' : 'close');
      element.classList.add(ok ? 'igf-media-ok' : 'igf-media-bad');
      setTimeout(() => {
        slot.innerHTML = was;
        element.classList.remove('igf-media-ok', 'igf-media-bad');
      }, 1400);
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
        const save = button(t(lang, 'mediaSave'), 'save', () => {
          void saveOne(asset).then((ok) => flashDone(save, ok));
        });
        bar.appendChild(save);
      }
      if (on(MEDIA_AUDIO) && asset.kind === 'video') {
        bar.appendChild(button(t(lang, 'mediaMp3'), 'audio', () => void extract(asset)));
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

        if (avatarBar && (target === avatarBar || avatarBar.contains(target))) return;

        const avatar = avatarUnder(target);
        if (avatar) {
          if (avatar !== avatarAnchor) showAvatarBar(avatar);
          else placeAvatarBar(avatar);
          hideBar();
          return;
        }
        if (avatarAnchor && !avatarAnchor.matches(':hover')) hideAvatarBar();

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
        if (avatarAnchor) placeAvatarBar(avatarAnchor);
      },
      true,
    );
    window.addEventListener('resize', () => {
      if (anchor) placeBar(anchor);
      if (avatarAnchor) placeAvatarBar(avatarAnchor);
    });

    const NOT_PROFILE =
      /^(explore|reels?|direct|stories|accounts|p|tv|about|legal|privacy|terms|challenge|emails|your_activity|archive)$/;

    function profileOwner(): string {
      const match = location.pathname.match(/^\/([^/]+)\/?$/);
      return match && !NOT_PROFILE.test(match[1]) ? match[1] : '';
    }

    function avatarUnder(target: HTMLElement): HTMLImageElement | null {
      if (!on(MEDIA_DOWNLOAD) || profileOwner() === '') return null;
      const header = target.closest('header');
      if (!header) return null;
      const image = header.querySelector<HTMLImageElement>('img');
      if (!image) return null;
      const box = image.getBoundingClientRect();
      if (box.width > 0 && (box.width < 36 || box.width > 260)) return null;
      return image;
    }

    let avatarBar: HTMLElement | null = null;
    let avatarAnchor: HTMLImageElement | null = null;

    function showAvatarBar(image: HTMLImageElement) {
      const source = domUrl(image);
      if (!source) return;
      const owner = profileOwner();
      const full = avatarUrl(source) || source;

      if (!avatarBar) {
        avatarBar = document.createElement('div');
        avatarBar.className = 'igf-media-bar igf-avatar-bar';
        avatarBar.addEventListener('mouseleave', () => {
          if (!avatarAnchor?.matches(':hover')) hideAvatarBar();
        });
        document.body.appendChild(avatarBar);
      }

      avatarAnchor = image;
      avatarBar.textContent = '';
      avatarBar.appendChild(
        button(t(lang, 'mediaAvatarView'), 'view', () => openViewer(full, owner)),
      );
      const save = button(t(lang, 'mediaAvatarSave'), 'save', () => {
        void saveAvatar(full, owner).then((ok) => flashDone(save, ok));
      });
      avatarBar.appendChild(save);

      placeAvatarBar(image);
      avatarBar.classList.add('igf-media-open');
    }

    function placeAvatarBar(image: HTMLImageElement) {
      if (!avatarBar) return;
      const box = image.getBoundingClientRect();
      avatarBar.style.top = `${box.bottom - 14}px`;
      avatarBar.style.left = `${box.left + box.width / 2}px`;
    }

    function hideAvatarBar() {
      avatarAnchor = null;
      avatarBar?.classList.remove('igf-media-open');
    }

    async function saveAvatar(url: string, owner: string): Promise<boolean> {
      toast(t(lang, 'mediaSaving'));
      const reply = (await browser.runtime.sendMessage({
        type: MEDIA_SAVE,
        url,
        filename: avatarName(owner),
      })) as SaveReply | undefined;
      const ok = reply?.ok === true;
      toast(ok ? t(lang, 'mediaSaved') : t(lang, 'mediaFailed'));
      return ok;
    }

    let viewer: HTMLElement | null = null;

    function openViewer(url: string, owner: string) {
      closeViewer();
      viewer = document.createElement('div');
      viewer.className = 'igf-media-lightbox';
      viewer.setAttribute('role', 'dialog');
      viewer.setAttribute('aria-modal', 'true');
      viewer.setAttribute('aria-label', t(lang, 'mediaAvatarView'));

      const frame = document.createElement('div');
      frame.className = 'igf-media-frame';

      const image = document.createElement('img');
      image.className = 'igf-media-full';
      image.src = url;
      image.alt = owner;

      const foot = document.createElement('div');
      foot.className = 'igf-media-foot';
      const name = document.createElement('span');
      name.className = 'igf-media-who';
      name.textContent = owner ? `@${owner}` : '';
      const save = button(t(lang, 'mediaAvatarSave'), 'save', () => {
        void saveAvatar(url, owner).then((ok) => flashDone(save, ok));
      });
      foot.append(name, save);

      const close = button(t(lang, 'mediaClose'), 'close', () => closeViewer());
      close.classList.add('igf-media-x');

      frame.append(close, image, foot);
      viewer.appendChild(frame);
      viewer.addEventListener('click', (event) => {
        if (event.target === viewer) closeViewer();
      });
      document.body.appendChild(viewer);
      requestAnimationFrame(() => viewer?.classList.add('igf-media-open'));
    }

    function closeViewer() {
      viewer?.remove();
      viewer = null;
    }

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeViewer();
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

    function syncOff() {
      if (!anyOn()) hideBar();
      if (!on(MEDIA_DOWNLOAD)) {
        hideAvatarBar();
        closeViewer();
      }
      syncBatch();
    }

    enabledItem.watch((value) => {
      enabled = value;
      syncOff();
    });
    settingsItem.watch((value) => {
      settings = withDefaults(value);
      syncOff();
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
      hideAvatarBar();
      closeViewer();
      syncBatch();
    }, 500);
  },
});
