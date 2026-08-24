import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

const built = await build({
  entryPoints: ['entrypoints/chatexport.content.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'chat',
  platform: 'browser',
  target: 'chrome120',
  alias: {
    '@/src/lib/storage': path.join(here, 'fixtures/storage-stub.mjs'),
    '@/src/config/chat': path.join(here, 'fixtures/chat-unlocked.mjs'),
    '@': process.cwd(),
  },
  banner: { js: 'var defineContentScript = (d) => d;' },
  footer: { js: 'globalThis.__chat = chat.default;' },
});

const code = built.outputFiles[0].text;

let failures = 0;

function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const settle = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));

/*
 * The export button is a floating pill over the conversation, not a glyph in
 * the header row — the header version was there, correct, and invisible to the
 * person looking for it. What matters now is that it is anchored to the
 * conversation's own inline-end edge rather than the window's, that it clears
 * the composer instead of sitting on top of it, and that it is present the
 * moment a thread is open rather than only once the sniffer has seen messages.
 */
const THREAD_BODY = `
  <main>
    <header>
      <div id="who"><span>Sam Rivera</span></div>
    </header>
    <div role="grid" id="scroller"></div>
    <div id="composer"><div contenteditable="true"></div></div>
  </main>`;

const HEADER = THREAD_BODY;

/**
 * jsdom has no layout, so every box the placement reads is given one — and the
 * viewport is pinned, because the whole point of the placement is the distance
 * between the conversation's edges and the window's.
 */
function layout(window, { main = {}, composer = {} } = {}) {
  for (const [name, value] of [['innerWidth', 1400], ['innerHeight', 900]]) {
    Object.defineProperty(window, name, { value, configurable: true, writable: true });
  }
  const box = (element, rect) => {
    if (!element) return;
    element.getBoundingClientRect = () => ({
      top: rect.top ?? 0,
      left: rect.left ?? 0,
      width: rect.width ?? 0,
      height: rect.height ?? 0,
      right: (rect.left ?? 0) + (rect.width ?? 0),
      bottom: (rect.top ?? 0) + (rect.height ?? 0),
    });
  };
  box(window.document.querySelector('main'), { top: 0, left: 380, width: 1020, height: 900, ...main });
  box(window.document.querySelector('#composer'), { top: 800, left: 380, width: 1020, height: 76, ...composer });
}

const THREAD = {
  id: 't1',
  title: 'Sam Rivera',
  self: 'me',
  messages: [
    { id: 'm1', from: 'sam', text: 'hey', at: 1_720_000_000 },
    { id: 'm2', from: 'me', text: 'hi', at: 1_720_000_060 },
  ],
};

async function page({ settings = { chatExport: true }, body = HEADER, url = 'https://www.instagram.com/direct/t/t1/' } = {}) {
  const dom = new JSDOM(`<!doctype html><html><body>${body}</body></html>`, {
    url,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });

  const { window } = dom;
  window.browser = { runtime: { sendMessage: async () => ({ ok: true }) } };
  window.__igfState = { enabled: true, settings, lang: 'en' };

  window.eval(code);
  await window.__chat.main();
  await settle();

  function publish(threads) {
    window.dispatchEvent(
      new window.MessageEvent('message', {
        source: window,
        data: { source: 'igfocus:chat:threads', threads },
      }),
    );
  }

  return {
    window,
    publish,
    settle,
    storage: window.__igfStorage,
    button: () => window.document.querySelector('.igf-chat-fab'),
    layout: (boxes) => layout(window, boxes),
    $: (selector) => window.document.querySelector(selector),
  };
}

console.log('\nthe floating export button');

{
  const p = await page();
  p.publish([THREAD]);
  await p.settle();
  check(p.button() !== null, 'a thread gets a button');
  check(p.button()?.parentElement === p.window.document.body, 'floating on the body, out of React\u2019s way');
  check(
    (p.button()?.textContent ?? '').includes('2'),
    'labelled in words with what it will export, not left as a bare glyph',
    ` (${p.button()?.textContent?.trim()})`,
  );
  check(p.button()?.querySelector('svg') !== null, 'with its icon still on it');
}

{
  const p = await page();
  p.layout();
  p.publish([THREAD]);
  await p.settle();
  const style = p.button().style;
  check(style.position === '' , 'the pill takes its fixed position from the stylesheet');
  check(
    style.insetInlineEnd === '22px',
    'anchored to the conversation\u2019s own end edge, not the window\u2019s',
    ` (${style.insetInlineEnd})`,
  );
  check(
    style.bottom === '114px',
    'and lifted clear above the composer rather than sitting on it',
    ` (${style.bottom})`,
  );
}

{
  const p = await page();
  p.layout({ composer: { top: 0, height: 0 } });
  p.publish([THREAD]);
  await p.settle();
  check(p.button().style.bottom === '92px', 'with no composer found it falls back to a sane height');
}

{
  const p = await page();
  p.layout({ main: { left: 0, width: 1400 } });
  p.publish([THREAD]);
  await p.settle();
  check(
    Number.parseInt(p.button().style.insetInlineEnd, 10) >= 16,
    'a full-width conversation still keeps a margin',
    ` (${p.button().style.insetInlineEnd})`,
  );
}

{
  const p = await page();
  await p.settle();
  check(p.button() !== null, 'an open thread has the button before a single message has loaded');
  check(
    (p.button()?.textContent ?? '').trim() === 'Export this chat',
    'saying what it is rather than counting nothing',
    ` (${p.button()?.textContent?.trim()})`,
  );
}

{
  const p = await page();
  p.publish([THREAD]);
  await p.settle();
  const first = p.button();
  p.$('#scroller').innerHTML = '<div>Instagram re-rendered the thread</div>';
  await p.settle(80);
  check(p.button() === first, 'a page that re-renders never rebuilds the pill under the pointer');
  check(
    p.window.document.querySelectorAll('.igf-chat-fab').length === 1,
    'and there is only ever one of them',
  );
}

{
  const p = await page({ settings: {} });
  p.publish([THREAD]);
  await p.settle();
  check(p.button() === null, 'with the exporter off there is no button');
}

{
  const p = await page();
  p.publish([THREAD]);
  await p.settle();
  await p.storage.settingsItem.setValue({ chatExport: false });
  await p.settle();
  check(p.button() === null, 'switching it off takes the button away');
}

{
  const p = await page({ url: 'https://www.instagram.com/' });
  p.publish([THREAD]);
  await p.settle();
  check(p.button() === null, 'outside a thread there is nothing to export, and no button');
}

{
  const p = await page({ url: 'https://www.instagram.com/direct/inbox/' });
  await p.settle();
  check(p.button() === null, 'the inbox list is not a conversation either');
}

console.log('\nwhile the feature is under construction');

{
  // The same page, built against the shipped config rather than the unlocked
  // one: the switch is locked in the popup, and the content script agrees.
  const locked = await build({
    entryPoints: ['entrypoints/chatexport.content.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'chat',
    platform: 'browser',
    target: 'chrome120',
    alias: {
      '@/src/lib/storage': path.join(here, 'fixtures/storage-stub.mjs'),
      '@': process.cwd(),
    },
    banner: { js: 'var defineContentScript = (d) => d;' },
    footer: { js: 'globalThis.__chat = chat.default;' },
  });

  const dom = new JSDOM(`<!doctype html><html><body>${THREAD_BODY}</body></html>`, {
    url: 'https://www.instagram.com/direct/t/t1/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  dom.window.browser = { runtime: { sendMessage: async () => ({ ok: true }) } };
  dom.window.__igfState = { enabled: true, settings: { chatExport: true }, lang: 'en' };
  dom.window.eval(locked.outputFiles[0].text);
  await dom.window.__chat.main();
  dom.window.dispatchEvent(
    new dom.window.MessageEvent('message', {
      source: dom.window,
      data: { source: 'igfocus:chat:threads', threads: [THREAD] },
    }),
  );
  await settle();

  check(
    dom.window.document.querySelector('.igf-chat-fab') === null,
    'the switch being on is not enough while the exporter is paused',
  );
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
