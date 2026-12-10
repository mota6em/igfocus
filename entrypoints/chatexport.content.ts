import { enabledItem, langItem, settingsItem, withDefaults } from '@/src/lib/storage';
import {
  CHAT_CHANNEL,
  CHAT_READY,
  EXPORT_AVAILABLE,
  EXPORT_MASTER,
  archiveName,
  mergeThreads,
  titleOf,
  type ChatThread,
} from '@/src/config/chat';
import { SAME_ORIGIN } from '@/src/config/harvest';
import { renderArchive } from '@/src/lib/archive';
import type { Settings } from '@/src/config/features';
import { t, type LangCode } from '@/src/lib/i18n';

const THREAD_PATH = /^\/direct\/t\/([^/]+)/;

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_idle',

  async main() {
    if (window.top !== window.self) return;

    let enabled = true;
    let settings: Settings = {};
    let lang: LangCode = 'en';
    let busy = false;

    const threads = new Map<string, ChatThread>();

    function armed(): boolean {
      return EXPORT_AVAILABLE && enabled && settings[EXPORT_MASTER] === true;
    }

    function openThreadId(): string {
      const match = location.pathname.match(THREAD_PATH);
      return match ? match[1] : '';
    }

    function openThread(): ChatThread | null {
      const id = openThreadId();
      if (!id) return null;
      return threads.get(id) ?? null;
    }

    window.addEventListener('message', (event) => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; threads?: ChatThread[] } | null;
      if (data?.source !== CHAT_CHANNEL || !Array.isArray(data.threads)) return;
      mergeThreads(threads, data.threads);
      sync();
    });

    window.postMessage({ source: CHAT_READY }, SAME_ORIGIN);

    function download(name: string, html: string) {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        link.remove();
        URL.revokeObjectURL(url);
      }, 30_000);
    }

    async function exportOpen() {
      if (busy) return;
      const thread = openThread();
      if (!thread || thread.messages.length === 0) {
        toast(t(lang, 'chatNothing'));
        return;
      }

      busy = true;
      sync();
      try {
        toast(t(lang, 'chatBuilding', { n: thread.messages.length }));
        const html = renderArchive(thread);
        download(archiveName(thread), html);
        toast(t(lang, 'chatDone', { n: thread.messages.length, name: titleOf(thread) }));
      } catch {
        toast(t(lang, 'chatFailed'));
      } finally {
        busy = false;
        sync();
      }
    }

    let button: HTMLButtonElement | null = null;
    let label: HTMLElement | null = null;

    function makeButton(): HTMLButtonElement {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'igf-chat-fab';
      element.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3.5v10.5m0 0 4-4m-4 4-4-4"/>
        <path d="M4.5 16.5v2A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-2"/>
      </svg><span class="igf-chat-label"></span>`;
      label = element.querySelector('.igf-chat-label');
      element.addEventListener('mousedown', (event) => event.stopPropagation());
      element.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        void exportOpen();
      });
      document.body.appendChild(element);
      return element;
    }

    function conversation(): HTMLElement | null {
      return document.querySelector<HTMLElement>('main') ?? document.body;
    }

    function composerTop(): number {
      const input = document.querySelector<HTMLElement>(
        'main [contenteditable="true"], main textarea',
      );
      let node: HTMLElement | null = input;
      let top = 0;
      for (let depth = 0; node && depth < 3; depth += 1) {
        const box = node.getBoundingClientRect();
        if (box.height > 0 && box.height <= 220 && box.top > 0 && (top === 0 || box.top < top)) {
          top = box.top;
        }
        node = node.parentElement;
      }
      return top;
    }

    function place() {
      if (!button) return;
      const host = conversation();
      const box = host?.getBoundingClientRect();
      const rtl = document.documentElement.dir === 'rtl';
      const width = window.innerWidth;
      const height = window.innerHeight;

      const gap = !box || box.width === 0 ? 0 : rtl ? box.left : width - box.right;
      button.style.insetInlineEnd = `${Math.max(16, Math.round(gap) + 22)}px`;

      const top = composerTop();
      const above = top > 0 ? height - top + 14 : 0;
      button.style.bottom = `${Math.min(Math.max(above || 92, 20), Math.round(height * 0.6))}px`;
    }

    function sync() {
      const inThread = armed() && openThreadId() !== '';

      if (!inThread) {
        button?.remove();
        button = null;
        label = null;
        return;
      }

      const messages = openThread()?.messages.length ?? 0;
      button ??= makeButton();
      if (!button.isConnected) document.body.appendChild(button);

      button.disabled = busy;
      const caption = busy
        ? t(lang, 'chatBusy')
        : messages > 0
          ? t(lang, 'chatExportN', { n: messages })
          : t(lang, 'chatExport');
      if (label && label.textContent !== caption) label.textContent = caption;
      button.title = caption;
      button.setAttribute('aria-label', caption);
      place();
    }

    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);

    new MutationObserver((records) => {
      for (const record of records) {
        if (button && record.target === button) continue;
        sync();
        return;
      }
    }).observe(document.documentElement, { childList: true, subtree: true });

    let note: HTMLElement | null = null;
    let noteTimer: ReturnType<typeof setTimeout> | null = null;

    function toast(message: string) {
      if (!note || !note.isConnected) {
        note = document.createElement('div');
        note.className = 'igf-media-toast';
        note.setAttribute('role', 'status');
        document.body.appendChild(note);
      }
      note.textContent = message;
      note.classList.add('igf-media-open');
      if (noteTimer !== null) clearTimeout(noteTimer);
      noteTimer = setTimeout(() => note?.classList.remove('igf-media-open'), 4000);
    }

    [enabled, settings, lang] = await Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue().then(withDefaults),
      langItem.getValue(),
    ]);
    sync();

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
      sync();
    });

    let lastPath = location.pathname;
    setInterval(() => {
      if (location.pathname === lastPath) return;
      lastPath = location.pathname;
      sync();
    }, 500);
  },
});
