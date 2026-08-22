import { DM_DRAFT_TTL, normalizeHandle } from '@/src/config/support';
import { dmDraftItem } from '@/src/lib/storage';

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_idle',

  async main() {
    if (window.top !== window.self) return;
    if (!location.pathname.startsWith('/direct/')) return;

    const draft = await dmDraftItem.getValue();
    if (!draft) return;

    if (Date.now() - draft.at > DM_DRAFT_TTL) {
      await dmDraftItem.setValue(null);
      return;
    }
    if (!draft.text.trim() || !normalizeHandle(draft.handle)) {
      await dmDraftItem.setValue(null);
      return;
    }

    await dmDraftItem.setValue(null);

    const composer = await waitForComposer();
    if (composer) fillComposer(composer, draft.text);
  },
});

const COMPOSER_TIMEOUT = 20_000;

type Composer = HTMLElement;

function findComposer(): Composer | null {
  const editables = Array.from(
    document.querySelectorAll<HTMLElement>(
      'div[contenteditable="true"][role="textbox"], div[contenteditable="plaintext-only"][role="textbox"]',
    ),
  );

  const editable = editables.at(-1);
  if (editable) return editable;

  return document.querySelector<HTMLTextAreaElement>('textarea[placeholder]');
}

function waitForComposer(): Promise<Composer | null> {
  return new Promise((resolve) => {
    const found = findComposer();
    if (found) {
      resolve(found);
      return;
    }

    const observer = new MutationObserver(() => {
      const composer = findComposer();
      if (!composer) return;
      stop();
      resolve(composer);
    });

    const timer = setTimeout(() => {
      stop();
      resolve(null);
    }, COMPOSER_TIMEOUT);

    function stop() {
      clearTimeout(timer);
      observer.disconnect();
    }

    observer.observe(document.documentElement, { childList: true, subtree: true });
  });
}

function fillComposer(composer: Composer, text: string) {
  if (currentText(composer).trim().length > 0) return;

  composer.focus();

  if (composer instanceof HTMLTextAreaElement) {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )?.set;
    setter?.call(composer, text);
    composer.dispatchEvent(new Event('input', { bubbles: true }));
    composer.selectionStart = composer.selectionEnd = text.length;
    return;
  }

  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(composer);
  range.collapse(false);
  selection?.removeAllRanges();
  selection?.addRange(range);

  document.execCommand('insertText', false, text);
}

function currentText(composer: Composer): string {
  return composer instanceof HTMLTextAreaElement
    ? composer.value
    : (composer.textContent ?? '');
}
