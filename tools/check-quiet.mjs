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
const EXPLORE = 'https://www.instagram.com/explore/';
const grid = '<nav><a href="/">Home</a></nav><main><div>grid</div></main>';

console.log('\nthe card stands on exactly the pages a switch has hidden');

{
  const p = await page({ settings: { disableFeed: true }, body: home });
  check(p.on(), 'the hiding classes are on');
  check(p.card() === null, 'hiding the feed puts no card on the home page: the stories stay, so it is not blank');
}

{
  const p = await page({ url: EXPLORE, settings: { disableExplore: true }, body: grid });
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
  const p = await page({ url: EXPLORE, settings: { disableExplore: true }, lang: 'ar', body: grid });
  check(p.card()?.dir === 'rtl', 'Arabic reads right to left');
  check(
    p.card()?.querySelector('.igf-quiet-title')?.textContent === 'الاستكشاف مخفي.',
    'and in Arabic',
  );
}

console.log('\nthe pause takes the hiding down, and only the hiding');

{
  const p = await page({
    url: EXPLORE,
    settings: { disableExplore: true, ghostMode: true, blockDmSeen: true },
    body: grid,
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
  const p = await page({ url: EXPLORE, settings: { disableExplore: true }, body: grid });
  await p.storage.pausedUntilItem.setValue(Date.now() + 120);
  await p.settle();
  check(!p.on(), 'a pause set from the popup reaches the page');
  await p.settle(250);
  check(p.on() && p.card() !== null, 'and lifts by itself when the time is up');
}

{
  const p = await page({ url: EXPLORE, settings: { disableExplore: true }, body: grid });
  p.card()?.querySelector('button.igf-quiet-link')?.click();
  await p.settle();
  check(
    p.sent.some((message) => message?.type === 'igfocus:open'),
    'the settings link asks the background to open the popup',
  );
}

{
  const p = await page({ url: EXPLORE, settings: { disableExplore: true }, body: grid });
  await p.storage.enabledItem.setValue(false);
  await p.settle();
  check(p.card() === null, 'switching IGFocus off removes the card');
}

{
  const p = await page({ url: EXPLORE, settings: { disableExplore: true }, body: grid });
  const note = () => [...p.window.document.querySelectorAll('#igf-notes .igf-note-text')].at(-1)?.textContent ?? '';
  p.window.document.hasFocus = () => true;
  await p.storage.pausedUntilItem.setValue(Date.now() + 15 * 60_000);
  await p.settle();
  check(note() === 'IGFocus paused for 15 minutes', 'the keyboard shortcut’s pause says so on the page', ` (${note()})`);
  await p.storage.pausedUntilItem.setValue(0);
  await p.settle();
  check(note() === 'IGFocus is back on', 'and so does resuming');
  p.window.document.querySelectorAll('#igf-notes .igf-note').forEach((n) => n.remove());
  p.window.document.hasFocus = () => false;
  await p.storage.pausedUntilItem.setValue(Date.now() + 15 * 60_000);
  await p.settle();
  check(note() === '', 'a pause from the popup, which has the focus, adds no note');
}

console.log('\nthe first visit');

const pick = (p, goal) => p.card()?.querySelector(`button.igf-first-goal[data-goal="${goal}"]`)?.click();

{
  const p = await page({ settings: { ...DEFAULT_SETTINGS }, firstRunDone: false, body: home });
  check(p.card() !== null, 'nothing on, first visit: the card offers the four goals');
  check(
    p.card()?.querySelector('.igf-quiet-title')?.textContent === 'IGFocus is ready',
    'and says IGFocus is ready',
  );
  check(p.card()?.querySelectorAll('button.igf-first-goal').length === 4, 'one chip per goal');
  check(
    p.card()?.querySelector('button.igf-first-goal')?.dataset.goal === 'quiet' &&
      p.card()?.querySelector('button.igf-first-goal[data-goal="quiet"]')?.getAttribute('aria-pressed') === 'true' &&
      p.card()?.querySelector('button.igf-quiet-primary')?.disabled === false,
    'Quiet comes first and already picked: one click turns it on',
  );

  pick(p, 'ghost');
  check(
    p.card()?.querySelector('button.igf-first-goal[data-goal="ghost"]')?.getAttribute('aria-pressed') === 'true',
    'a picked chip says so',
  );
  p.card()?.querySelector('button.igf-quiet-primary')?.click();
  await p.settle();
  const after = p.storage.state.settings;
  check(
    after.disableRecommendations === true && after.disableReels === true && after.disableFeed === true,
    'turning on switches Quiet on, the feed with it',
  );
  check(after.hideStoriesHome === false, 'and leaves the stories');
  check(after.ghostMode === true, 'and Ghost Mode with it');
  check(after.focusTimer === false, 'and nothing that was not picked');
  check(p.storage.state.firstRunDone === true, 'the card is answered for good');
  check(p.card() === null, 'and does not stand on the page any more');
}

{
  const p = await page({ settings: { ...DEFAULT_SETTINGS }, firstRunDone: false, body: home });
  pick(p, 'save');
  p.card()?.querySelector('button.igf-quiet-primary')?.click();
  await p.settle();
  check(
    p.sent.some((message) => message?.type === 'igfocus:onboarding' && message.pick === 'save'),
    'picking Save opens the page that can ask for downloads',
  );
  check(p.storage.state.firstRunDone === true, 'and answers the card');
}

{
  const p = await page({ settings: { ...DEFAULT_SETTINGS }, firstRunDone: false, body: home });
  pick(p, 'quiet');
  check(p.card()?.querySelector('button.igf-quiet-primary')?.disabled === true, 'un-ticking Quiet leaves nothing to turn on');
}

{
  const p = await page({ settings: { ...DEFAULT_SETTINGS }, firstRunDone: false, body: home });
  p.card()?.querySelector('button.igf-quiet-link')?.click();
  await p.settle();
  check(p.storage.state.firstRunDone === true, '"not now" answers it too');
  check(p.card() === null, 'and takes the card down');
  check(
    Object.keys(p.storage.state.settings).every((key) => p.storage.state.settings[key] === DEFAULT_SETTINGS[key]),
    'without switching anything on',
  );
}

{
  const p = await page({ settings: { ...DEFAULT_SETTINGS }, firstRunDone: false, body: home });
  p.card()?.querySelector('button.igf-first-x')?.click();
  await p.settle();
  check(p.storage.state.firstRunDone === true && p.card() === null, 'the close button answers it as well');
}

{
  const p = await page({
    url: 'https://www.instagram.com/natgeo/',
    settings: { ...DEFAULT_SETTINGS },
    firstRunDone: false,
    body: '<main>profile</main>',
  });
  check(p.card() !== null, 'a first visit that lands on a profile is offered it too');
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

console.log('\nwhat Ghost Mode stopped, counted by kind');

const fromPage = (p, data) =>
  p.window.dispatchEvent(new p.window.MessageEvent('message', { data, source: p.window }));
const statsOf = (p) => p.sent.filter((message) => message?.type === 'igfocus:stats:add');

{
  const p = await page({ settings: { ghostMode: true, blockDmSeen: true }, body: home });
  await p.settle(1700);
  p.sent.length = 0;
  fromPage(p, { source: 'igfocus:ghost:blocked', n: 1, kind: 'blockDmSeen' });
  fromPage(p, { source: 'igfocus:ghost:blocked', n: 2, kind: 'blockStorySeen' });
  fromPage(p, { source: 'igfocus:ghost:blocked', n: 9999, kind: 'blockDmSeen' });
  fromPage(p, { source: 'igfocus:ghost:blocked', n: 'lots', kind: 'blockTyping' });
  fromPage(p, { source: 'igfocus:ghost:blocked', n: 3, kind: 'somethingElse' });
  p.window.postMessage({ source: 'igfocus:ghost:blocked', n: 5, kind: 'blockDmSeen' }, '*');
  await p.settle(1700);
  const reports = statsOf(p);
  check(reports.length === 1, 'the page-world reports are batched into one message');
  const counts = reports[0]?.counts ?? {};
  check(counts.dm === 1 + 20, 'each capped, and told apart by kind', ` (${JSON.stringify(counts)})`);
  check(counts.story === 2 && counts.typing === 1, 'a bad number counting as one');
  check(Object.keys(counts).length === 3, 'an unknown kind counts as nothing');
  check(reports[0]?.tab === 1 + 20 + 2, 'the toolbar count leaves typing out', ` (${reports[0]?.tab})`);
  check(!reports.some((message) => message.counts?.dm === 5), 'and a message from anywhere but the page itself is ignored');
}

console.log('\nnotes on the page');

{
  const p = await page({ settings: { ghostMode: true, blockDmSeen: true }, body: home });
  fromPage(p, { source: 'igfocus:ghost:blocked', n: 1, kind: 'blockDmSeen' });
  await p.settle();
  const notes = () => Array.from(p.document.querySelectorAll('#igf-notes .igf-note'));
  check(notes().length === 1, 'a stopped “Seen” puts one note on the page');
  check(notes()[0]?.textContent?.includes('“Seen” not sent') === true, 'saying what it stopped');
  fromPage(p, { source: 'igfocus:ghost:blocked', n: 1, kind: 'blockDmSeen' });
  await p.settle();
  check(notes().length === 1, 'a second one straight after does not stack another');
  fromPage(p, { source: 'igfocus:ghost:blocked', n: 1, kind: 'blockTyping' });
  await p.settle();
  check(notes().length === 1, 'typing is counted but never announced');
}

{
  const p = await page({ settings: { ghostMode: true, blockDmSeen: true, pageNotes: false }, body: home });
  fromPage(p, { source: 'igfocus:ghost:blocked', n: 1, kind: 'blockDmSeen' });
  await p.settle();
  check(p.document.querySelector('#igf-notes .igf-note') === null, 'with notes switched off, nothing is shown');
}

{
  const p = await page({ settings: { ghostMode: true }, body: home });
  p.document.hasFocus = () => true;
  await p.settle(100);
  await p.storage.unlocksItem.setValue({ ghost1: { at: Date.now() } });
  await p.settle();
  const note = p.document.querySelector('#igf-notes .igf-note-win');
  check(note !== null, 'an achievement unlocked while Instagram is in front gets a note');
  check(note?.textContent?.includes('Invisible') === true, 'naming it');
  note?.querySelector('.igf-note-action')?.click();
  await p.settle();
  check(p.sent.some((message) => message?.type === 'igfocus:open'), 'and its button opens IGFocus');

  p.document.hasFocus = () => false;
  await p.storage.unlocksItem.setValue({ ghost1: { at: Date.now() }, save1: { at: Date.now() } });
  await p.settle();
  check(
    p.document.querySelectorAll('#igf-notes .igf-note-win').length <= 1,
    'and a tab in the background keeps quiet about the next one',
  );
}

{
  const day = (back) => {
    const date = new Date();
    date.setDate(date.getDate() - back);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const p = await page({ settings: { ghostMode: true }, body: home });
  await p.storage.recapWeekItem.setValue(day(8));
  await p.storage.dailyItem.setValue({ [day(2)]: { dm: 4, story: 3, hidden: 12 }, [day(1)]: { saved: 2 } });
  await p.storage.focusDaysItem.setValue({ [day(3)]: { ms: 45 * 60_000, px: 0 } });
  await p.settle(2700);
  const recap = p.document.querySelector('#igf-notes .igf-note-recap');
  check(recap !== null, 'a week after the last one, the week gets a note of its own');
  check(recap?.textContent?.includes('7 “Seen” receipts blocked') === true, 'with what Ghost Mode stopped');
  check(recap?.textContent?.includes('12 distractions hidden') === true, 'what was hidden');
  check(recap?.textContent?.includes('2 files saved') === true, 'and what was saved');
  check(p.storage.state.recapWeek === day(0), 'and the week starts again from today');
}

{
  const day = (back) => {
    const date = new Date();
    date.setDate(date.getDate() - back);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const p = await page({ settings: { ghostMode: true }, body: home });
  await p.storage.streakNotedItem.setValue('');
  await p.storage.dailyItem.setValue({ [day(1)]: { visits: 1 }, [day(2)]: { visits: 1 } });
  await p.settle(4200);
  const note = p.document.querySelector('#igf-notes .igf-note-win');
  check(note?.textContent?.includes('Day 3 with IGFocus') === true, 'the first visit of a day names the streak', ` (${note?.textContent})`);
  check(p.storage.state.streakNoted === day(0), 'once a day');
}

{
  const p = await page({ settings: { ghostMode: true, blockDmSeen: true }, body: home });
  await p.settle();
  fromPage(p, { source: 'igfocus:ghost:blocked', n: 2, kind: 'blockDmSeen' });
  await p.settle();
  const count = p.document.querySelector('.igf-nav-item .igf-nav-count');
  check(count !== null && !count.hidden && count.textContent === '2', 'Instagram’s menu shows the tab’s count beside IGFocus', ` (${count?.textContent})`);
  await p.storage.settingsItem.setValue({ ghostMode: true, blockDmSeen: true, toolbarBadge: false });
  await p.settle();
  check(count?.hidden === true, 'and hides it when the counter is switched off');
}

console.log('\nwhat the hiding counts');

{
  const feed = `
    <nav><a href="/">Home</a></nav>
    <main>
      <article><header>Suggested for you</header><a href="/p/AAA/">post</a></article>
      <article><header><a href="/natgeo/">natgeo</a></header><a href="/reel/BBB/">reel</a></article>
      <article><header><a href="/nasa/">nasa</a></header><a href="/p/CCC/">post</a></article>
    </main>`;
  const p = await page({ settings: { disableRecommendations: true, disableReels: true }, body: feed });
  await p.settle(1700);
  const hidden = statsOf(p).reduce((total, message) => total + (message.counts?.hidden ?? 0), 0);
  check(hidden === 2, 'one suggested post and one Reel are two things hidden', ` (${hidden})`);
  p.sent.length = 0;
  p.document.querySelector('main').append(p.document.createElement('div'));
  await p.settle(1700);
  const again = statsOf(p).reduce((total, message) => total + (message.counts?.hidden ?? 0), 0);
  check(again === 0, 'and are not counted again when the page changes around them', ` (${again})`);
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
