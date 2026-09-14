import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/*
 * The card that stands where a hidden page was, and the pause that takes it
 * down — `npm run check:quiet`.
 *
 * Three switches take a whole page away, and each used to leave nothing
 * behind. This boots the real content script into a jsdom page and checks
 * that the card appears on exactly those three pages, says the right thing
 * in the right direction, and that its "show everything" button pauses only
 * the hiding: the classes come off, the card goes with them, Ghost Mode's
 * signals are still broadcast, and everything comes back when the quarter
 * hour is up — without a click, a reload, or a settings change.
 */

const here = path.dirname(fileURLToPath(import.meta.url));

const built = await build({
  entryPoints: ['entrypoints/content/index.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'content',
  platform: 'browser',
  target: 'chrome120',
  loader: { '.css': 'empty' },
  alias: {
    '@/src/lib/storage': path.join(here, 'fixtures/storage-stub.mjs'),
    '@': process.cwd(),
  },
  banner: { js: 'var defineContentScript = (d) => d;' },
  footer: { js: 'globalThis.__content = content.default;' },
});

const code = built.outputFiles[0].text;

const features = await build({
  entryPoints: ['src/config/features.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  alias: { '@': process.cwd() },
});
const { DEFAULT_SETTINGS } = await import(
  `data:text/javascript;base64,${Buffer.from(features.outputFiles[0].text).toString('base64')}`
);

let failures = 0;

function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const settle = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));

async function page({
  url = 'https://www.instagram.com/',
  settings = {},
  lang = 'en',
  body = '',
  firstRunDone = true,
}) {
  const virtualConsole = new VirtualConsole();
  virtualConsole.forwardTo(console, { jsdomErrors: 'none' });
  virtualConsole.on('jsdomError', (error) => {
    if (!/Not implemented: navigation/.test(error.message)) console.error(error);
  });

  const dom = new JSDOM(`<!doctype html><html><body>${body}</body></html>`, {
    url,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole,
  });

  const { window } = dom;
  const sent = [];
  window.browser = {
    runtime: {
      sendMessage: async (message) => {
        sent.push(message);
        return { ok: true };
      },
    },
  };
  window.__igfState = { enabled: true, settings, lang, pausedUntil: 0, firstRunDone };

  window.eval(code);
  await window.__content.main();
  await settle();

  const $ = (selector) => window.document.querySelector(selector);
  const storage = window.__igfStorage;
  const on = () => window.document.documentElement.classList.contains('igf-on');
  const card = () => $('#igf-quiet');

  return { window, document: window.document, $, storage, on, card, sent, settle };
}

const home = `
  <nav><a href="/">Home</a><a href="/explore/">Explore</a><a href="/direct/inbox/">Messages</a></nav>
  <main>
    <article><header><a href="/natgeo/">natgeo</a></header><a href="/p/AAA/">post</a></article>
  </main>`;

console.log('\nthe card stands on exactly the pages a switch has hidden');

{
  const p = await page({ settings: { disableFeed: true }, body: home });
  check(p.on(), 'the hiding classes are on');
  check(p.card() !== null, 'hiding the feed puts a card on the home page');
  check(
    p.card()?.querySelector('.igf-quiet-title')?.textContent === 'The feed is hidden.',
    'and it says the feed is hidden',
  );
  check(p.card()?.parentElement === p.document.body, 'the card sits on <body>, outside Instagram’s tree');
  check(
    p.card()?.querySelector('a.igf-quiet-primary')?.getAttribute('href') === '/direct/inbox/',
    'its first button goes to the inbox',
  );
}

{
  const p = await page({ settings: { disableRecommendations: true }, body: home });
  check(p.card() === null, 'hiding only the suggestions leaves the home page without a card');
}

{
  const p = await page({
    url: 'https://www.instagram.com/explore/',
    settings: { disableExplore: true },
    body: '<main><div>grid</div></main>',
  });
  check(
    p.card()?.querySelector('.igf-quiet-title')?.textContent === 'Explore is hidden.',
    'the Explore page gets its own card',
  );
}

{
  const p = await page({
    url: 'https://www.instagram.com/reels/abc/',
    settings: { disableReels: true },
    body: '<main><div>reel</div></main>',
  });
  check(
    p.card()?.querySelector('.igf-quiet-title')?.textContent === 'Reels are hidden.',
    'the Reels page gets its own card',
  );
}

{
  const p = await page({
    url: 'https://www.instagram.com/explore/',
    settings: { disableFeed: true },
    body: '<main><div>grid</div></main>',
  });
  check(p.card() === null, 'hiding the feed says nothing on Explore');
}

{
  const p = await page({ settings: { disableFeed: true }, lang: 'ar', body: home });
  check(p.card()?.dir === 'rtl', 'Arabic reads right to left');
  check(
    p.card()?.querySelector('.igf-quiet-title')?.textContent === 'الخلاصة مخفية.',
    'and in Arabic',
  );
}

console.log('\nthe pause takes the hiding down, and only the hiding');

{
  const p = await page({
    settings: { disableFeed: true, ghostMode: true, blockDmSeen: true },
    body: home,
  });

  const ghostReplies = [];
  p.window.addEventListener('message', (event) => {
    if (event.data?.source === 'igfocus:ghost:config') ghostReplies.push(event.data.signals);
  });

  p.card()?.querySelector('button.igf-quiet-button')?.click();
  await p.settle();

  const until = p.storage.state.pausedUntil;
  check(until > Date.now() + 14 * 60_000, 'the button pauses for a quarter of an hour');
  check(!p.on(), 'the hiding classes come off');
  check(p.card() === null, 'and the card goes with them');

  p.window.postMessage({ source: 'igfocus:ghost:ready' }, '*');
  await p.settle();
  check(
    ghostReplies.at(-1)?.includes('blockDmSeen') === true,
    'Ghost Mode is still broadcast to the page while paused',
  );

  await p.storage.pausedUntilItem.setValue(0);
  await p.settle();
  check(p.on() && p.card() !== null, 'resuming puts everything back');
}

{
  const p = await page({ settings: { disableFeed: true }, body: home });
  await p.storage.pausedUntilItem.setValue(Date.now() + 120);
  await p.settle();
  check(!p.on(), 'a pause set from the popup reaches the page');
  await p.settle(250);
  check(p.on() && p.card() !== null, 'and lifts by itself when the time is up');
}

{
  const p = await page({ settings: { disableFeed: true }, body: home });
  p.card()?.querySelector('button.igf-quiet-link')?.click();
  await p.settle();
  check(
    p.sent.some((message) => message?.type === 'igfocus:open'),
    'the settings link asks the background to open the popup',
  );
}

{
  const p = await page({ settings: { disableFeed: true }, body: home });
  await p.storage.enabledItem.setValue(false);
  await p.settle();
  check(p.card() === null, 'switching IGFocus off removes the card');
}

console.log('\nthe first visit');

{
  const p = await page({ settings: { ...DEFAULT_SETTINGS }, firstRunDone: false, body: home });
  check(p.card() !== null, 'nothing on, first visit: the card offers Quiet');
  check(
    p.card()?.querySelector('.igf-quiet-title')?.textContent === 'IGFocus is installed.',
    'and says the extension is installed',
  );
  check(p.on(), 'with the hiding classes on, since nothing is hidden yet');

  p.card()?.querySelector('button.igf-quiet-primary')?.click();
  await p.settle();
  const after = p.storage.state.settings;
  check(
    after.disableRecommendations === true && after.disableReels === true && after.hideStoriesHome === true,
    'one tap switches Quiet on',
  );
  check(after.disableFeed === false && after.ghostMode === false, 'and nothing else');
  check(p.storage.state.firstRunDone === true, 'the card is answered for good');
  check(
    p.card() === null || p.card()?.querySelector('.igf-quiet-title')?.textContent !== 'IGFocus is installed.',
    'and does not stand on the page any more',
  );
}

{
  const p = await page({ settings: { ...DEFAULT_SETTINGS }, firstRunDone: false, body: home });
  p.card()?.querySelectorAll('button.igf-quiet-button')[1]?.click();
  await p.settle();
  check(p.storage.state.firstRunDone === true, '"not now" answers it too');
  check(p.card() === null, 'and takes the card down');
  check(
    Object.keys(p.storage.state.settings).every((key) => p.storage.state.settings[key] === DEFAULT_SETTINGS[key]),
    'without switching anything on',
  );
}

{
  const p = await page({
    url: 'https://www.instagram.com/direct/inbox/',
    settings: { ...DEFAULT_SETTINGS },
    firstRunDone: false,
    body: '<main>inbox</main>',
  });
  check(p.card() === null, 'somebody who landed in a DM is not asked');
}

{
  const p = await page({ settings: { ...DEFAULT_SETTINGS, ghostMode: true }, firstRunDone: false, body: home });
  check(p.card() === null, 'once anything is on, the offer is moot');
}

{
  const p = await page({ settings: { ...DEFAULT_SETTINGS }, firstRunDone: true, body: home });
  check(p.card() === null, 'and it is never shown twice');
}

console.log('\nthe count of receipts stopped');

{
  const p = await page({ settings: { ghostMode: true, blockDmSeen: true }, body: home });
  // jsdom never fills in `event.source`, so the page world's message is
  // dispatched by hand with the window as its source, as a browser would.
  const fromPage = (data) =>
    p.window.dispatchEvent(new p.window.MessageEvent('message', { data, source: p.window }));
  fromPage({ source: 'igfocus:ghost:blocked', n: 1 });
  fromPage({ source: 'igfocus:ghost:blocked', n: 2 });
  fromPage({ source: 'igfocus:ghost:blocked', n: 9999 });
  fromPage({ source: 'igfocus:ghost:blocked', n: 'lots' });
  p.window.postMessage({ source: 'igfocus:ghost:blocked', n: 5 }, '*');
  await p.settle(1700);
  const counts = p.sent.filter((message) => message?.type === 'igfocus:ghost:count');
  check(counts.length === 1, 'the page-world reports are batched into one message');
  check(counts[0]?.n === 1 + 2 + 20 + 1, 'each capped, a bad number counting as one', ` (${counts[0]?.n})`);
  check(!counts.some((message) => message.n === 5), 'and a message from anywhere but the page itself is ignored');
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
