import { enabledItem, langItem, settingsItem, withDefaults } from '@/src/lib/storage';
import {
  CHAT_CHANNEL,
  CHAT_READY,
  EXPORT_MASTER,
  archiveName,
  mergeThreads,
  titleOf,
  type ChatThread,
} from '@/src/config/chat';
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
      return enabled && settings[EXPORT_MASTER] === true;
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

    window.postMessage({ source: CHAT_READY }, '*');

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

    const CALL_LABEL = /call|llamada|chamada|appel|anruf|chiamata|ara|звон|مكالمة|कॉल|panggil|通话|通話/i;

    let button: HTMLButtonElement | null = null;

    function threadHeader(): HTMLElement | null {
      for (const header of document.querySelectorAll<HTMLElement>('header')) {
        if (header.closest('main, [role="main"]')) return header;
      }
      return null;
    }

    function callRow(header: HTMLElement): HTMLElement | null {
      const calls: HTMLElement[] = [];
      for (const glyph of header.querySelectorAll<SVGElement>('svg[aria-label]')) {
        if (!CALL_LABEL.test(glyph.getAttribute('aria-label') ?? '')) continue;
        const control = glyph.closest<HTMLElement>('div[role="button"], button, a');
        if (control) calls.push(control);
      }
      if (calls.length === 0) return null;

      let row = calls[0].parentElement;
      while (row && !calls.every((call) => row!.contains(call))) row = row.parentElement;
      return row && row !== header ? row : null;
    }

    function makeButton(): HTMLButtonElement {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'igf-chat-btn';
      element.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3.5v10.5m0 0 4-4m-4 4-4-4"/>
        <path d="M4.5 16.5v2A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-2"/>
      </svg>`;
      element.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        void exportOpen();
      });
      return element;
    }

    function sync() {
      const thread = armed() ? openThread() : null;
      const messages = thread?.messages.length ?? 0;

      if (!thread || messages === 0) {
        button?.remove();
        button = null;
        return;
      }

      const header = threadHeader();
      if (!header) return;
      const row = callRow(header);
      const host = row ?? header;

      button ??= makeButton();
      if (button.parentElement !== host) host.appendChild(button);

      button.disabled = busy;
      const label = busy ? t(lang, 'chatBusy') : t(lang, 'chatExportN', { n: messages });
      button.title = label;
      button.setAttribute('aria-label', label);
    }

    new MutationObserver(() => {
      if (button && !button.isConnected) sync();
      else if (!button && armed()) sync();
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
