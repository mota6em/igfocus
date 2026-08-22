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

const HEADER = `
  <main>
    <header>
      <div id="who"><span>Sam Rivera</span></div>
      <div id="calls">
        <div role="button" id="audio"><svg aria-label="Audio call"></svg></div>
        <div role="button" id="video"><svg aria-label="Video call"></svg></div>
      </div>
    </header>
    <div role="grid"></div>
  </main>`;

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
    button: () => window.document.querySelector('.igf-chat-btn'),
    $: (selector) => window.document.querySelector(selector),
  };
}

console.log('\nthe export button in the thread header');

{
  const p = await page();
  p.publish([THREAD]);
  await p.settle();
  check(p.button() !== null, 'a thread with messages in it gets a button');
  check(p.button()?.parentElement?.id === 'calls', 'sitting in the row the call buttons are in');
  check(p.button()?.previousElementSibling?.id === 'video', 'right after the last of them');
  check(p.button()?.querySelector('svg') !== null, 'drawn as an icon, like its neighbours');
  check(
    (p.button()?.getAttribute('aria-label') ?? '').includes('2'),
    'and named for what it will export',
    ` (${p.button()?.getAttribute('aria-label')})`,
  );
  check(p.$('.igf-chat-pill') === null, 'and nothing is left floating over the composer');
}

{
  const p = await page();
  p.publish([THREAD]);
  await p.settle();
  p.$('#calls').innerHTML = '<div role="button" id="audio"><svg aria-label="Audio call"></svg></div>';
  await p.settle(80);
  check(p.button()?.isConnected === true, 'a header Instagram re-renders gets the button back');
  check(p.button()?.parentElement?.id === 'calls', 'in the same place');
  check(
    p.window.document.querySelectorAll('.igf-chat-btn').length === 1,
    'and only ever one of them',
  );
}

{
  const p = await page({
    body: `<main><header><div id="who">Sam</div></header><div role="grid"></div></main>`,
  });
  p.publish([THREAD]);
  await p.settle();
  check(p.button()?.parentElement?.tagName === 'HEADER', 'a header with no call buttons still gets one');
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

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
