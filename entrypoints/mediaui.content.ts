import { enabledItem, langItem, settingsItem, withDefaults } from '@/src/lib/storage';
import { AVATAR_HD, MEDIA_SAVE, STATS_ADD, type AvatarHdReply, type SaveReply } from '@/src/lib/messages';
import {
  BATCH_GAP_MS,
  MEDIA_AUDIO,
  MEDIA_BATCH,
  MEDIA_CHANNEL,
  MEDIA_DOWNLOAD,
  MEDIA_READY,
  AVATAR_CHANNEL,
  MAX_PAYLOAD,
  assetsForPath,
  audioName,
  IG_APP_ID,
  avatarFromUser,
  avatarName,
  avatarUrl,
  harvestAvatars,
  isSavableUrl,
  widestAvatar,
  type AvatarFind,
  type OwnedAvatar,
  codeFromHref,
  fileName,
  isStoryPath,
  matchByUrl,
  mergeAssets,
  urlStem,
  type MediaAsset,
} from '@/src/config/media';
import { SAME_ORIGIN } from '@/src/config/harvest';
import type { encodeMp3 } from '@/src/lib/mp3';
import type { Settings } from '@/src/config/features';
import type { LangCode } from '@/src/lib/i18n';
import { mediaSay } from '@/src/config/media-copy';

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
    let armedLate = false;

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

    // Every profile picture Instagram has handed the page, at its real size.
    const pageAvatars = new Map<string, OwnedAvatar>();

    function notePageAvatars(list: unknown) {
      if (!Array.isArray(list)) return;
      for (const one of list as Partial<OwnedAvatar>[]) {
        if (typeof one?.username !== 'string' || typeof one.url !== 'string' || !isSavableUrl(one.url)) continue;
        const username = one.username.toLowerCase();
        const width = typeof one.width === 'number' && one.width > 0 ? one.width : 0;
        const id = typeof one.id === 'string' && /^\d{1,25}$/.test(one.id) ? one.id : '';
        const had = pageAvatars.get(username);
        if (!had || width > had.width) pageAvatars.set(username, { username, id: id || had?.id || '', url: one.url, width });
        else if (!had.id && id) had.id = id;
      }
    }

    window.addEventListener('message', (event) => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; assets?: MediaAsset[]; avatars?: unknown } | null;
      if (data?.source === AVATAR_CHANNEL) return notePageAvatars(data.avatars);
      if (data?.source !== MEDIA_CHANNEL || !Array.isArray(data.assets)) return;
      mergeAssets(catalog, data.assets);
      syncBatch();
    });

    window.postMessage({ source: MEDIA_READY }, SAME_ORIGIN);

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

    // Why the last save failed, when the background said. A missing downloads
    // grant is worth naming: the panel asks for it in one click.
    let refusal = '';

    function failed(): string {
      return mediaSay(lang, refusal === 'permission' ? 'downloadPermission' : 'mediaFailed');
    }

    async function save(asset: MediaAsset, index = 0): Promise<boolean> {
      const reply = (await browser.runtime.sendMessage({
        type: MEDIA_SAVE,
        url: asset.url,
        filename: fileName(asset, index),
      })) as SaveReply | undefined;
      refusal = reply && !reply.ok ? reply.error : '';
      return reply?.ok === true;
    }

    async function saveOne(asset: MediaAsset): Promise<boolean> {
      toast(mediaSay(lang, 'mediaSaving'));
      const done = await save(asset);
      toast(done ? mediaSay(lang, 'mediaSaved') : failed());
      return done;
    }

    async function saveAll() {
      if (busy) return;
      const items = assetsForPath(assets(), location.pathname);
      if (items.length === 0) {
        toast(mediaSay(lang, 'mediaNothing'));
        return;
      }

      busy = true;
      syncBatch();
      let saved = 0;
      for (const [index, asset] of items.entries()) {
        toast(mediaSay(lang, 'mediaBatchProgress', { n: index + 1, total: items.length }));
        if (await save(asset, index)) saved += 1;
        await wait(BATCH_GAP_MS);
      }
      busy = false;
      syncBatch();
      if (saved === 0 && refusal === 'permission') {
        toast(failed());
        return;
      }
      toast(
        saved === items.length
          ? mediaSay(lang, 'mediaBatchDone', { n: saved })
          : mediaSay(lang, 'mediaBatchPartial', { n: saved, total: items.length }),
      );
    }
    async function extract(asset: MediaAsset) {
      if (busy) return;
      busy = true;
      try {
        toast(mediaSay(lang, 'mp3Fetching'));
        const response = await fetch(asset.url, { credentials: 'omit', mode: 'cors' });
        if (!response.ok) throw new Error(String(response.status));
        const bytes = await response.arrayBuffer();

        toast(mediaSay(lang, 'mp3Decoding'));
        const context = new AudioContext();
        const audio = await context.decodeAudioData(bytes);
        void context.close();

        const channels =
          audio.numberOfChannels > 1
            ? [audio.getChannelData(0), audio.getChannelData(1)]
            : [audio.getChannelData(0)];

        const encode = await loadEncoder();
        const mp3 = await encode(channels, audio.sampleRate, (fraction) => {
          toast(mediaSay(lang, 'mp3Encoding', { n: Math.round(fraction * 100) }), true);
        });

        offer(new Blob([mp3 as BlobPart], { type: 'audio/mpeg' }), audioName(asset));
        toast(mediaSay(lang, 'mp3Done'));
        browser.runtime.sendMessage({ type: STATS_ADD, counts: { saved: 1 } }).catch(() => undefined);
      } catch {
        toast(mediaSay(lang, 'mp3Failed'));
      } finally {
        busy = false;
      }
    }
    async function loadEncoder(): Promise<typeof encodeMp3> {
      const scope = globalThis as { __igfEncodeMp3?: typeof encodeMp3 };
      if (!scope.__igfEncodeMp3) {
        await import(/* @vite-ignore */ browser.runtime.getURL('/mp3-encoder.js'));
      }
      if (!scope.__igfEncodeMp3) throw new Error('encoder');
      return scope.__igfEncodeMp3;
    }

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
      reload: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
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
        if (armedLate && media instanceof HTMLVideoElement && on(MEDIA_DOWNLOAD)) {
          bar ??= makeBar();
          anchor = media;
          bar.textContent = '';
          bar.appendChild(button(mediaSay(lang, 'saveReload'), 'reload', () => location.reload()));
          bar.querySelector('.igf-media-label')?.classList.add('igf-media-label-on');
          placeBar(media);
          bar.classList.add('igf-media-open');
          return;
        }
        hideBar();
        return;
      }

      bar ??= makeBar();
      anchor = media;
      bar.textContent = '';

      if (on(MEDIA_DOWNLOAD)) {
        const save = button(mediaSay(lang, 'mediaSave'), 'save', () => {
          void saveOne(asset).then((ok) => flashDone(save, ok));
        });
        bar.appendChild(save);
      }
      if (on(MEDIA_AUDIO) && asset.kind === 'video') {
        bar.appendChild(button(mediaSay(lang, 'mediaMp3'), 'audio', () => void extract(asset)));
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

    /*
     * The original profile picture, from the cheapest place that has it:
     *   1. what Instagram already sent this page (the profile query, harvested
     *      as it arrives, or the JSON baked into the HTML on a fresh load);
     *   2. its web API (web_profile_info: 320px and the account id;
     *      users/{id}/info: the original, when it answers a browser);
     *   3. its app API, through the background, which Instagram does answer.
     * Anything 640px or wider is sharp in the 480px viewer, so the hunt stops there.
     */
    const SHARP = 640;
    const hdAvatars = new Map<string, Promise<AvatarFind | null>>();

    function hdAvatar(owner: string): Promise<string> {
      const key = owner.toLowerCase();
      if (!key) return Promise.resolve('');
      let found = hdAvatars.get(key);
      if (!found) {
        found = lookUpAvatar(key).catch(() => null);
        hdAvatars.set(key, found);
      }
      // A bigger one the page received meanwhile still wins.
      return found.then((best) => widestAvatar(best, pageAvatars.get(key))?.url ?? '');
    }

    const scanned = new Set<string>();

    function scanPageData(owner: string) {
      const key = `${location.pathname}|${owner}`;
      if (scanned.has(key)) return;
      scanned.add(key);
      const needle = `"username":"${owner}"`;
      for (const script of document.querySelectorAll('script[type="application/json"]')) {
        const text = script.textContent ?? '';
        if (text.length > MAX_PAYLOAD || !text.includes('profile_pic_url')) continue;
        if (!text.toLowerCase().includes(needle)) continue;
        try {
          notePageAvatars(harvestAvatars(JSON.parse(text)));
        } catch {
        }
      }
    }

    async function lookUpAvatar(owner: string): Promise<AvatarFind | null> {
      scanPageData(owner);
      let best = widestAvatar(pageAvatars.get(owner));
      if (best && best.width >= SHARP) return best;

      const api = async (path: string) => {
        const response = await fetch(`${location.origin}/api/v1/${path}`, {
          headers: { 'x-ig-app-id': IG_APP_ID },
          credentials: 'include',
        });
        return response.ok ? response.json() : null;
      };
      const profile = (await api(`users/web_profile_info/?username=${encodeURIComponent(owner)}`).catch(() => null))
        ?.data?.user;
      best = widestAvatar(best, avatarFromUser(profile));
      const fromApi = typeof profile?.id === 'string' && /^\d{1,25}$/.test(profile.id) ? profile.id : '';
      const id = fromApi || pageAvatars.get(owner)?.id || '';
      if (!id) return best;

      const info = (await api(`users/${id}/info/`).catch(() => null))?.user;
      best = widestAvatar(best, avatarFromUser(info));
      if (best && best.width >= SHARP) return best;

      const app = (await browser.runtime.sendMessage({ type: AVATAR_HD, id }).catch(() => null)) as
        | AvatarHdReply
        | undefined;
      if (app && typeof app.url === 'string' && isSavableUrl(app.url) && typeof app.width === 'number') {
        best = widestAvatar(best, { url: app.url, width: app.width });
      }
      return best;
    }

    // The big one if it comes in time, the best on the page if it does not.
    function within<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
      return Promise.race([promise, new Promise<T>((done) => setTimeout(() => done(fallback), ms))]);
    }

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
      void hdAvatar(owner);
      avatarBar.appendChild(
        button(mediaSay(lang, 'mediaAvatarView'), 'view', () => openViewer(full, owner)),
      );
      const save = button(mediaSay(lang, 'mediaAvatarSave'), 'save', () => {
        void within(hdAvatar(owner), 4000, '')
          .then((hd) => saveAvatar(hd || full, owner))
          .then((ok) => flashDone(save, ok));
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
      toast(mediaSay(lang, 'mediaSaving'));
      const reply = (await browser.runtime.sendMessage({
        type: MEDIA_SAVE,
        url,
        filename: avatarName(owner),
      })) as SaveReply | undefined;
      const ok = reply?.ok === true;
      refusal = reply && !reply.ok ? reply.error : '';
      toast(ok ? mediaSay(lang, 'mediaSaved') : failed());
      return ok;
    }

    let viewer: HTMLElement | null = null;

    function openViewer(url: string, owner: string) {
      closeViewer();
      viewer = document.createElement('div');
      viewer.className = 'igf-media-lightbox';
      viewer.setAttribute('role', 'dialog');
      viewer.setAttribute('aria-modal', 'true');
      viewer.setAttribute('aria-label', mediaSay(lang, 'mediaAvatarView'));

      const frame = document.createElement('div');
      frame.className = 'igf-media-frame';

      const image = document.createElement('img');
      image.className = 'igf-media-full igf-media-avatar';
      image.alt = owner;
      let shown = url;
      const draw = (source: string) => {
        image.src = source;
        shown = source;
      };
      // Opens on the sharp file when it is ready (it usually is, from the hover), so the
      // picture never jumps from small to big; the page's own one is the fallback.
      const showBest = (hd: string, fallback: boolean) => {
        const sharp = new Image();
        sharp.onload = () => {
          if (image.isConnected && sharp.naturalWidth >= image.naturalWidth) draw(hd);
        };
        if (fallback) sharp.onerror = () => image.isConnected && draw(url);
        sharp.src = hd;
      };
      void within(hdAvatar(owner), 1200, '').then((hd) => {
        if (!image.isConnected) return;
        if (hd && hd !== url) return showBest(hd, true);
        draw(url);
        void hdAvatar(owner).then((late) => late && late !== url && showBest(late, false));
      });

      const foot = document.createElement('div');
      foot.className = 'igf-media-foot';
      const name = document.createElement('span');
      name.className = 'igf-media-who';
      name.textContent = owner ? `@${owner}` : '';
      const save = button(mediaSay(lang, 'mediaAvatarSave'), 'save', () => {
        void within(hdAvatar(owner), 4000, '')
          .then((hd) => saveAvatar(hd || shown, owner))
          .then((ok) => flashDone(save, ok));
      });
      foot.append(name, save);

      const close = button(mediaSay(lang, 'mediaClose'), 'close', () => closeViewer());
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
        ? mediaSay(lang, 'mediaBatchBusy')
        : mediaSay(lang, 'mediaBatchAll', { n: items.length });
    }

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

    [enabled, settings, lang] = await Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue().then(withDefaults),
      langItem.getValue(),
    ]);
    const armedAtLoad = anyOn();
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
      armedLate = !armedAtLoad && anyOn();
      syncOff();
    });
    settingsItem.watch((value) => {
      settings = withDefaults(value);
      armedLate = !armedAtLoad && anyOn();
      syncOff();
    });
    langItem.watch((value) => {
      lang = value;
      syncBatch();
    });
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
