import { enabledItem, langItem, settingsItem, videoRateItem, withDefaults } from '@/src/lib/storage';
import {
  MIN_VIDEO,
  SEEK_STEP,
  VIDEO_CONTROLS,
  clock,
  isSpeed,
  nextSpeed,
  previousSpeed,
  speedLabel,
  timeAt,
  wantsControls,
} from '@/src/config/video';
import type { Settings } from '@/src/config/features';
import type { LangCode } from '@/src/lib/i18n';
import { mediaSay } from '@/src/config/media-copy';

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_idle',

  async main() {
    if (window.top !== window.self) return;

    let enabled = true;
    let settings: Settings = {};
    let lang: LangCode = 'en';
    let rate = 1;

    let anchor: HTMLVideoElement | null = null;
    let overlay: HTMLElement | null = null;
    let dragging = false;
    let frame = 0;
    const pointer = { x: -1, y: -1 };

    function on(): boolean {
      return enabled && settings[VIDEO_CONTROLS] === true && wantsControls(location.pathname);
    }

    const ICONS = {
      play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
      pause: '<path d="M8 5.5v13M16 5.5v13" stroke-width="3"/>',
    };
    const svg = (name: keyof typeof ICONS) =>
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">${ICONS[name]}</svg>`;

    function stop(event: Event) {
      event.preventDefault();
      event.stopPropagation();
    }

    function make(): HTMLElement {
      const element = document.createElement('div');
      element.className = 'igf-video';
      element.dir = 'ltr';
      element.innerHTML = `
        <div class="igf-video-chip">
          <button type="button" class="igf-video-btn igf-video-toggle"></button>
          <span class="igf-video-time"></span>
          <button type="button" class="igf-video-btn igf-video-speed"></button>
        </div>
        <div class="igf-video-track" role="slider" tabindex="-1" aria-valuemin="0">
          <div class="igf-video-rail"><div class="igf-video-fill"></div><div class="igf-video-knob"></div></div>
        </div>`;

      for (const type of ['click', 'mousedown', 'mouseup', 'dblclick']) {
        element.addEventListener(type, (event) => event.stopPropagation());
      }
      element.querySelector('.igf-video-toggle')!.addEventListener('click', (event) => {
        stop(event);
        if (!anchor) return;
        if (anchor.paused) void anchor.play().catch(() => undefined);
        else anchor.pause();
        render();
      });
      element.querySelector('.igf-video-speed')!.addEventListener('click', (event) => {
        stop(event);
        setRate(nextSpeed(rate));
      });

      const track = element.querySelector<HTMLElement>('.igf-video-track')!;
      const seekTo = (event: PointerEvent) => {
        if (!anchor) return;
        const box = track.getBoundingClientRect();
        anchor.currentTime = timeAt(event.clientX - box.left, box.width, anchor.duration);
        render();
      };
      track.addEventListener('pointerdown', (event) => {
        stop(event);
        dragging = true;
        track.setPointerCapture?.(event.pointerId);
        element.classList.add('igf-video-drag');
        seekTo(event);
      });
      track.addEventListener('pointermove', (event) => {
        if (dragging) seekTo(event);
      });
      const release = (event: PointerEvent) => {
        if (!dragging) return;
        dragging = false;
        track.releasePointerCapture?.(event.pointerId);
        element.classList.remove('igf-video-drag');
      };
      track.addEventListener('pointerup', release);
      track.addEventListener('pointercancel', release);

      document.body.appendChild(element);
      return element;
    }

    function render() {
      if (!overlay || !anchor) return;
      const duration = Number.isFinite(anchor.duration) ? anchor.duration : 0;
      const share = duration > 0 ? Math.min(anchor.currentTime / duration, 1) : 0;
      overlay.style.setProperty('--igf-video-at', String(share));

      const toggle = overlay.querySelector<HTMLElement>('.igf-video-toggle')!;
      const playing = !anchor.paused;
      const toggleLabel = mediaSay(lang, playing ? 'videoPause' : 'videoPlay');
      if (toggle.dataset.state !== String(playing)) {
        toggle.dataset.state = String(playing);
        toggle.innerHTML = svg(playing ? 'pause' : 'play');
      }
      toggle.setAttribute('aria-label', toggleLabel);
      toggle.title = toggleLabel;

      overlay.querySelector('.igf-video-time')!.textContent =
        `${clock(anchor.currentTime)} / ${clock(duration)}`;

      const speed = overlay.querySelector<HTMLElement>('.igf-video-speed')!;
      speed.textContent = speedLabel(rate);
      speed.setAttribute('aria-label', `${mediaSay(lang, 'videoSpeed')}: ${speedLabel(rate)}`);
      speed.title = mediaSay(lang, 'videoSpeed');

      const track = overlay.querySelector<HTMLElement>('.igf-video-track')!;
      track.setAttribute('aria-label', mediaSay(lang, 'videoSeek'));
      track.setAttribute('aria-valuemax', String(Math.round(duration)));
      track.setAttribute('aria-valuenow', String(Math.round(anchor.currentTime)));
      track.setAttribute('aria-valuetext', clock(anchor.currentTime));
    }

    function place(): boolean {
      if (!overlay || !anchor || !anchor.isConnected) return false;
      const box = anchor.getBoundingClientRect();
      if (Math.min(box.width, box.height) < MIN_VIDEO) return false;
      overlay.style.top = `${box.top}px`;
      overlay.style.left = `${box.left}px`;
      overlay.style.width = `${box.width}px`;
      overlay.style.height = `${box.height}px`;
      return true;
    }

    function show(video: HTMLVideoElement) {
      overlay ??= make();
      anchor = video;
      applyRate(video);
      if (!place()) return hide();
      render();
      overlay.classList.add('igf-video-open');
      frame ||= requestAnimationFrame(follow);
    }

    function hide() {
      if (dragging) return;
      anchor = null;
      overlay?.classList.remove('igf-video-open');
    }

    /* Instagram moves videos without scrolling (carousels, the Reels snap), so the bar follows each frame while it is up. */
    function follow() {
      frame = 0;
      if (!anchor) return;
      if (!place() || (!dragging && !contains(anchor, pointer.x, pointer.y) && !overHere())) return hide();
      frame = requestAnimationFrame(follow);
    }

    function overHere(): boolean {
      return overlay?.matches(':hover') === true;
    }

    function contains(element: Element, x: number, y: number): boolean {
      const box = element.getBoundingClientRect();
      return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    }

    /* The video under the pointer, found by position: Instagram lays a stack of empty blocks over every video. */
    function videoAt(x: number, y: number): HTMLVideoElement | null {
      for (const video of document.querySelectorAll('video')) {
        const box = video.getBoundingClientRect();
        if (Math.min(box.width, box.height) < MIN_VIDEO) continue;
        if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return video;
      }
      return null;
    }

    document.addEventListener(
      'mousemove',
      (event) => {
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        if (!on()) return hide();
        if (overlay && event.target instanceof Node && overlay.contains(event.target)) return;
        const video = videoAt(event.clientX, event.clientY);
        if (!video) return hide();
        if (video !== anchor) show(video);
      },
      { capture: true, passive: true },
    );

    for (const type of ['timeupdate', 'durationchange', 'play', 'pause', 'seeked']) {
      document.addEventListener(
        type,
        (event) => {
          if (event.target === anchor) render();
        },
        true,
      );
    }

    function applyRate(video: HTMLVideoElement) {
      if (!on()) return;
      if (Math.abs(video.playbackRate - rate) > 0.01) video.playbackRate = rate;
    }

    for (const type of ['play', 'loadedmetadata']) {
      document.addEventListener(
        type,
        (event) => {
          if (event.target instanceof HTMLVideoElement && rate !== 1) applyRate(event.target);
        },
        true,
      );
    }

    function setRate(next: number) {
      rate = next;
      for (const video of document.querySelectorAll('video')) applyRate(video);
      render();
      void videoRateItem.setValue(next);
    }

    function editing(target: EventTarget | null): boolean {
      return (
        target instanceof HTMLElement &&
        (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
      );
    }

    document.addEventListener(
      'keydown',
      (event) => {
        if (!anchor || !on() || editing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          const step = event.key === 'ArrowLeft' ? -SEEK_STEP : SEEK_STEP;
          const end = Number.isFinite(anchor.duration) ? anchor.duration : anchor.currentTime + step;
          anchor.currentTime = Math.min(Math.max(anchor.currentTime + step, 0), end);
        } else if (event.key === '>' || event.key === '<') {
          setRate(event.key === '>' ? nextSpeed(rate) : previousSpeed(rate));
        } else return;
        stop(event);
        render();
      },
      true,
    );

    function sync() {
      if (on()) return;
      hide();
      for (const video of document.querySelectorAll('video')) {
        if (video.playbackRate !== 1) video.playbackRate = 1;
      }
    }

    let stored: number;
    [enabled, settings, lang, stored] = await Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue().then(withDefaults),
      langItem.getValue(),
      videoRateItem.getValue(),
    ]);
    rate = isSpeed(stored) ? stored : 1;
    for (const video of document.querySelectorAll('video')) if (rate !== 1) applyRate(video);

    enabledItem.watch((value) => {
      enabled = value;
      sync();
    });
    settingsItem.watch((value) => {
      settings = withDefaults(value);
      sync();
    });
    langItem.watch((value) => {
      lang = value;
      render();
    });
    videoRateItem.watch((value) => {
      if (!isSpeed(value) || value === rate) return;
      rate = value;
      for (const video of document.querySelectorAll('video')) applyRate(video);
      render();
    });
  },
});
