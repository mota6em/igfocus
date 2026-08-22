import { enabledItem, langItem, settingsItem, unsendLogItem, withDefaults } from '@/src/lib/storage';
import {
  UNSEND_MASTER,
  UNSEND_TEXT_LIMIT,
  UNSEND_TITLE_LIMIT,
  isDuplicate,
  logId,
  trimLog,
  unsentBetween,
  type UnsendMessage,
  type UnsendRecord,
} from '@/src/config/unsend';
import type { Settings } from '@/src/config/features';
import { t, type LangCode } from '@/src/lib/i18n';

const SCAN_DELAY = 350;
const SWEEP_INTERVAL = 2000;
const TOAST_LIFE = 5000;

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_idle',

  async main() {
    if (window.top !== window.self) return;

    let enabled = true;
    let settings: Settings = {};
    let lang: LangCode = 'en';
    let thread = '';
    let sequence: UnsendMessage[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    let writing = false;

    function armed(): boolean {
      return enabled && settings[UNSEND_MASTER] === true;
    }

    function threadId(): string {
      const match = location.pathname.match(/^\/direct\/t\/([^/]+)/);
      return match ? match[1] : '';
    }

    function threadTitle(): string {
      const header = document.querySelector<HTMLElement>('main header');
      const line = (header?.textContent ?? '').replace(/\s+/g, ' ').trim();
      return line.slice(0, UNSEND_TITLE_LIMIT);
    }

    function rows(): HTMLElement[] {
      const scope =
        document.querySelector<HTMLElement>('div[role="grid"]') ??
        document.querySelector<HTMLElement>('main');
      if (!scope) return [];
      const byRow = Array.from(scope.querySelectorAll<HTMLElement>('div[role="row"]'));
      if (byRow.length > 0) return byRow;
      return Array.from(scope.querySelectorAll<HTMLElement>('div[role="listitem"]'));
    }

    function textOf(row: HTMLElement): string {
      const parts: string[] = [];
      for (const node of row.querySelectorAll<HTMLElement>('[dir="auto"]')) {
        if (node.childElementCount > 0) continue;
        const value = node.textContent?.trim() ?? '';
        if (value) parts.push(value);
      }
      const joined = parts.length > 0 ? parts.join(' ') : (row.textContent ?? '');
      return joined.replace(/\s+/g, ' ').trim().slice(0, UNSEND_TEXT_LIMIT);
    }

    function authorOf(row: HTMLElement): string {
      const alt = row.querySelector<HTMLImageElement>('img[alt]')?.alt ?? '';
      return alt.replace(/['’]s profile picture$/i, '').trim().slice(0, UNSEND_TITLE_LIMIT);
    }

    function outgoingOf(row: HTMLElement): boolean {
      const bubble = row.querySelector<HTMLElement>('[dir="auto"]') ?? row;
      const rowBox = row.getBoundingClientRect();
      const bubbleBox = bubble.getBoundingClientRect();
      if (rowBox.width === 0 || bubbleBox.width === 0) return false;
      const beyond = bubbleBox.left + bubbleBox.width / 2 > rowBox.left + rowBox.width / 2;
      return getComputedStyle(row).direction === 'rtl' ? !beyond : beyond;
    }

    function read(): UnsendMessage[] {
      const now = Date.now();
      const messages: UnsendMessage[] = [];
      for (const row of rows()) {
        const text = textOf(row);
        if (text.length === 0) continue;
        messages.push({ text, author: authorOf(row), outgoing: outgoingOf(row), at: now });
      }
      return messages;
    }

    async function save(gone: UnsendMessage[], key: string, title: string) {
      if (writing) return;
      writing = true;
      try {
        const log = await unsendLogItem.getValue();
        const now = Date.now();
        const additions: UnsendRecord[] = [];
        for (const message of gone) {
          if (isDuplicate(log, key, message.text, message.outgoing, now)) continue;
          if (isDuplicate(additions, key, message.text, message.outgoing, now)) continue;
          additions.push({
            id: logId(),
            thread: key,
            title,
            author: message.outgoing ? '' : message.author,
            text: message.text,
            outgoing: message.outgoing,
            seenAt: message.at,
            unsentAt: now,
          });
        }
        if (additions.length === 0) return;
        await unsendLogItem.setValue(trimLog([...additions, ...log]));
        notify(additions.length);
      } finally {
        writing = false;
      }
    }

    let toast: HTMLElement | null = null;
    let toastTimer: ReturnType<typeof setTimeout> | null = null;

    function notify(count: number) {
      if (!document.body) return;
      if (!toast || !toast.isConnected) {
        toast = document.createElement('div');
        toast.setAttribute('role', 'status');
        toast.style.cssText = [
          'position:fixed',
          'inset-inline-end:20px',
          'bottom:20px',
          'z-index:2147483647',
          'max-width:280px',
          'padding:10px 14px',
          'border-radius:12px',
          'background:rgba(20,20,26,0.94)',
          'color:#fff',
          'font:500 13px/1.4 system-ui,sans-serif',
          'box-shadow:0 8px 24px rgba(0,0,0,0.28)',
          'pointer-events:none',
          'opacity:0',
          'transform:translateY(8px)',
          'transition:opacity 180ms ease-out,transform 180ms ease-out',
        ].join(';');
        document.body.appendChild(toast);
      }

      toast.textContent = t(lang, count === 1 ? 'unsendCaught' : 'unsendCaughtMany', { n: count });
      requestAnimationFrame(() => {
        if (!toast) return;
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
      });

      if (toastTimer !== null) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (!toast) return;
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(8px)';
      }, TOAST_LIFE);
    }

    function scan() {
      if (!armed()) {
        thread = '';
        sequence = [];
        return;
      }

      const key = threadId();
      if (key === '') {
        thread = '';
        sequence = [];
        return;
      }

      const current = read();
      if (current.length === 0) return;

      if (key !== thread) {
        thread = key;
        sequence = current;
        return;
      }

      const gone = unsentBetween(sequence, current);
      sequence = current;
      if (gone.length > 0) void save(gone, key, threadTitle());
    }

    function schedule() {
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        scan();
      }, SCAN_DELAY);
    }

    [enabled, settings, lang] = await Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue().then(withDefaults),
      langItem.getValue(),
    ]);

    enabledItem.watch((value) => {
      enabled = value;
      schedule();
    });
    settingsItem.watch((value) => {
      settings = withDefaults(value);
      schedule();
    });
    langItem.watch((value) => {
      lang = value;
    });

    new MutationObserver(schedule).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    setInterval(schedule, SWEEP_INTERVAL);
    schedule();
  },
});
