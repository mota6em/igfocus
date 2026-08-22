import { enabledItem, langItem, settingsItem, unsendLogItem, withDefaults } from '@/src/lib/storage';
import {
  UNSEND_AVAILABLE,
  UNSEND_GHOST_THREADS,
  UNSEND_MASTER,
  UNSEND_TEXT_LIMIT,
  UNSEND_TITLE_LIMIT,
  addGhosts,
  isDuplicate,
  logId,
  placeGhosts,
  trimLog,
  unsentBetween,
  type UnsendGhost,
  type UnsendMessage,
  type UnsendPlacement,
  type UnsendRecord,
} from '@/src/config/unsend';
import type { Settings } from '@/src/config/features';
import { t, type LangCode } from '@/src/lib/i18n';

const SCAN_DELAY = 350;
const SWEEP_INTERVAL = 2000;
const TOAST_LIFE = 5000;
const GHOST_ATTR = 'data-igf-unsent';
const GHOST_RED = '#ed4956';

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
    let elements: HTMLElement[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    let writing = false;

    const ghosts = new Map<string, UnsendGhost[]>();
    let stale = false;

    function armed(): boolean {
      return UNSEND_AVAILABLE && enabled && settings[UNSEND_MASTER] === true;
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
      const found =
        byRow.length > 0
          ? byRow
          : Array.from(scope.querySelectorAll<HTMLElement>('div[role="listitem"]'));
      return found.filter((row) => row.closest(`[${GHOST_ATTR}]`) === null);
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

    function read(): { messages: UnsendMessage[]; nodes: HTMLElement[] } {
      const now = Date.now();
      const messages: UnsendMessage[] = [];
      const nodes: HTMLElement[] = [];
      for (const row of rows()) {
        const text = textOf(row);
        if (text.length === 0) continue;
        messages.push({ text, author: authorOf(row), outgoing: outgoingOf(row), at: now });
        nodes.push(row);
      }
      return { messages, nodes };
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

    function ghostNode(ghost: UnsendGhost): HTMLElement {
      const line = document.createElement('div');
      line.setAttribute(GHOST_ATTR, ghost.id);
      line.style.cssText = [
        'display:flex',
        `justify-content:${ghost.outgoing ? 'flex-end' : 'flex-start'}`,
        'padding:2px 20px',
        'width:100%',
      ].join(';');

      const bubble = document.createElement('div');
      bubble.setAttribute('dir', 'auto');
      bubble.style.cssText = [
        'max-width:min(420px,70%)',
        'padding:7px 12px',
        'border-radius:16px',
        `border:1px dashed ${GHOST_RED}`,
        'background:rgba(237,73,86,0.10)',
        `color:${GHOST_RED}`,
        'font:400 14px/1.35 system-ui,sans-serif',
        'white-space:pre-wrap',
        'overflow-wrap:anywhere',
      ].join(';');

      const tag = document.createElement('span');
      tag.style.cssText = [
        'display:block',
        'margin-bottom:2px',
        'font-size:10px',
        'font-weight:700',
        'letter-spacing:0.06em',
        'text-transform:uppercase',
        'opacity:0.85',
      ].join(';');
      const who = ghost.outgoing ? '' : ghost.author;
      tag.textContent = who ? `${t(lang, 'unsendGhostTag')} · ${who}` : t(lang, 'unsendGhostTag');

      const body = document.createElement('span');
      body.textContent = ghost.text;

      bubble.append(tag, body);
      line.appendChild(bubble);
      return line;
    }

    function wipe() {
      for (const node of document.querySelectorAll<HTMLElement>(`[${GHOST_ATTR}]`)) node.remove();
    }

    function settled(placements: UnsendPlacement[]): boolean {
      const drawn = document.querySelectorAll<HTMLElement>(`[${GHOST_ATTR}]`);
      if (drawn.length !== placements.length) return false;
      const tails = new Map<HTMLElement, Element>();
      for (const placement of placements) {
        const anchor = elements[placement.index];
        const node = document.querySelector<HTMLElement>(
          `[${GHOST_ATTR}="${placement.ghost.id}"]`,
        );
        if (!node) return false;
        if (placement.side === 'after') {
          const tail = tails.get(anchor) ?? anchor;
          if (node.previousElementSibling !== tail) return false;
          tails.set(anchor, node);
        } else if (node.nextElementSibling !== anchor) {
          return false;
        }
      }
      return true;
    }

    function paint() {
      if (!armed() || thread === '') {
        wipe();
        return;
      }

      const list = (ghosts.get(thread) ?? []).filter((ghost) => !ghost.outgoing);
      const placements = placeGhosts(list, sequence).filter(
        (placement) => elements[placement.index]?.isConnected === true,
      );

      if (!stale && settled(placements)) return;
      stale = false;

      wipe();
      const tails = new Map<HTMLElement, HTMLElement>();
      for (const placement of placements) {
        const anchor = elements[placement.index];
        const node = ghostNode(placement.ghost);
        if (placement.side === 'after') {
          const tail = tails.get(anchor) ?? anchor;
          tail.insertAdjacentElement('afterend', node);
          tails.set(anchor, node);
        } else {
          anchor.insertAdjacentElement('beforebegin', node);
        }
      }
    }

    function scan() {
      if (!armed()) {
        thread = '';
        sequence = [];
        elements = [];
        wipe();
        return;
      }

      const key = threadId();
      if (key === '') {
        thread = '';
        sequence = [];
        elements = [];
        wipe();
        return;
      }

      const current = read();
      if (current.messages.length === 0) return;

      if (key !== thread) {
        thread = key;
        sequence = current.messages;
        elements = current.nodes;
        paint();
        return;
      }

      const gone = unsentBetween(sequence, current.messages);
      sequence = current.messages;
      elements = current.nodes;
      if (gone.length > 0) {
        ghosts.set(key, addGhosts(ghosts.get(key) ?? [], gone));
        while (ghosts.size > UNSEND_GHOST_THREADS) {
          const oldest = ghosts.keys().next().value as string;
          ghosts.delete(oldest);
        }
        void save(gone, key, threadTitle());
      }
      paint();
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
      stale = true;
      schedule();
    });

    new MutationObserver(schedule).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    setInterval(schedule, SWEEP_INTERVAL);
    schedule();
  },
});
