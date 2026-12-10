import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { HOME_BODY, HOME_NARROW_BODY } from './fixtures/instagram-home.mjs';

/*
 * "Hide the home feed" takes the posts and keeps the stories — `npm run check:feed`.
 * jsdom has no stylesheet, so "hidden" means the content script's marks;
 * store/shots/live/live.mjs checks the same pages in real Chrome.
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

let failures = 0;
function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const settle = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
/* Long enough for the content script's debounced scan to have run. */
const SCAN = 320;

async function page({ url = 'https://www.instagram.com/', settings = {}, body = '' }) {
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
  window.browser = { runtime: { sendMessage: async () => ({ ok: true }) } };
  window.__igfState = { enabled: true, settings, lang: 'en', pausedUntil: 0, firstRunDone: true };
  window.eval(code);
  await window.__content.main();
  await settle(SCAN);

  const document = window.document;
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const root = document.documentElement.classList;

  /* What the stylesheet would hide: entrypoints/content/style.css, line for line. */
  function hidden(el) {
    if (!el) return false;
    const feedOff = root.contains('igf-on') && root.contains('igf-disableFeed') && root.contains('igf-page-home');
    if (feedOff && el.closest('.igf-feed-column')) return true;
    const article = el.closest('main article');
    if (feedOff && article && !article.querySelector('[data-pagelet="story_tray"]')) return true;
    if (root.contains('igf-on') && el.closest('.igf-story-tray')) return true;
    const railOff = root.contains('igf-on') && (root.contains('igf-hideSuggestedRail') || (root.contains('igf-disableFeed') && root.contains('igf-page-home')));
    if (railOff && el.closest('.igf-suggested-rail')) return true;
    return false;
  }
  /* Hidden by the feed switch, as opposed to the stories' own switch. */
  const hiddenByFeed = (el) =>
    (root.contains('igf-on') && root.contains('igf-page-home') && Boolean(el?.closest('.igf-feed-column'))) ||
    (root.contains('igf-disableFeed') && root.contains('igf-on') && root.contains('igf-page-home') && Boolean(el?.closest('main article')));

  return { window, document, $, $$, hidden, hiddenByFeed, storage: window.__igfStorage, root, settle };
}

const TRAY = '[data-pagelet="story_tray"]';
const TABS = '[role="tablist"]';
const storyButtons = (p) => p.$$(`${TRAY} [role="button"]`);

/** The feed's own list: the parent of the posts. */
const feedList = (p) => p.$('article')?.parentElement ?? null;

function storiesStay(p, label) {
  const tray = p.$(TRAY);
  check(tray !== null, `${label}: the fixture has a story tray`);
  check(!p.hidden(tray), `${label}: the story tray stays`);
  check(storyButtons(p).length > 0 && storyButtons(p).every((b) => !p.hidden(b)), `${label}: every story in it stays`);
  let ancestor = tray?.parentElement;
  let clean = true;
  while (ancestor) {
    if (ancestor.classList.contains('igf-feed-column')) clean = false;
    ancestor = ancestor.parentElement;
  }
  check(clean, `${label}: nothing above the tray is marked`);
}

function feedGoes(p, label) {
  const articles = p.$$('article');
  check(articles.length > 0 && articles.every(p.hidden), `${label}: every post is hidden`, ` (${articles.filter((a) => !p.hidden(a)).length} of ${articles.length} showing)`);
  check(p.hidden(feedList(p)), `${label}: and the block that holds them, loader and all`);
}

function nothingElse(p, label) {
  const switcher = p.$$('main [role="button"]').find((b) => b.textContent.trim() === 'Switch');
  if (switcher) check(!p.hidden(switcher), `${label}: the account switcher stays`);
  const keep = [
    ['main nav', 'the rail’s footer links'],
    ['a[href="/direct/inbox/"]', 'the sidebar'],
  ];
  for (const [selector, name] of keep) {
    const el = p.$(selector);
    if (el) check(!p.hidden(el), `${label}: ${name} stays`);
  }
  check(p.$('#igf-quiet') === null, `${label}: no card or button is added to the page`);
  check(p.$$('main .igf-feed-column').every((el) => !el.contains(p.$(TRAY))), `${label}: no hidden block holds the stories`);
}

console.log('\nInstagram’s own home page, wide and narrow');

for (const [label, body] of [
  ['wide', HOME_BODY],
  ['narrow', HOME_NARROW_BODY],
]) {
  const p = await page({ settings: { disableFeed: true }, body });
  storiesStay(p, label);
  feedGoes(p, label);
  nothingElse(p, label);
  if (p.$(TABS)) check(p.hidden(p.$(TABS)), `${label}: the For you / Following tabs go with the feed`);
  const people = p.$('a[href="/explore/people/"]');
  if (people) check(p.hidden(people), `${label}: the suggested accounts beside the feed go too`);
}

{
  // Instagram in Hungarian: the heading says “Neked javasoltak”, the link is the same.
  const hu = HOME_BODY.replace('See all', 'Összes').replace('Switch', 'Váltás');
  const p = await page({ settings: { disableFeed: true }, body: hu });
  check(p.hidden(p.$('a[href="/explore/people/"]')), 'in Hungarian, the suggested accounts go as well');
  const switcher = p.$$('main [role="button"]').find((b) => b.textContent.trim() === 'Váltás');
  check(!p.hidden(switcher) && !p.hidden(p.$('main nav')), 'and the switcher and footer stay');
  storiesStay(p, 'Hungarian');
}

{
  const p = await page({ settings: { disableFeed: true }, body: HOME_BODY });
  await p.storage.settingsItem.setValue({ disableFeed: false });
  await p.settle(SCAN);
  check(!p.hidden(p.$('a[href="/explore/people/"]')), 'switched off: the suggested accounts come back');
}

{
  const p = await page({ settings: {}, body: HOME_BODY });
  check(p.$$('.igf-feed-column').length === 0 && p.$$('article').every((a) => !p.hidden(a)), 'switched off: nothing is hidden');
}

console.log('\nwhile the home page is still loading');

for (const [label, body] of [
  ['wide', HOME_BODY],
  ['narrow', HOME_NARROW_BODY],
]) {
  // The tray and an empty feed block first, the posts a moment later.
  const posts = [];
  const shell = new JSDOM(body).window.document;
  const list = shell.querySelector('article').parentElement;
  for (const article of Array.from(list.querySelectorAll(':scope > article'))) {
    posts.push(article.outerHTML);
    article.remove();
  }
  list.id = 'igf-test-list';
  const p = await page({ settings: { disableFeed: true }, body: shell.body.innerHTML });
  storiesStay(p, `${label}, no posts yet`);
  check(p.$('#igf-test-list') && !p.$('#igf-test-list').contains(p.$(TRAY)), `${label}, no posts yet: the empty feed block is not confused with the tray`);
  nothingElse(p, `${label}, no posts yet`);

  p.$('#igf-test-list').insertAdjacentHTML('beforeend', posts[0]);
  await p.settle(SCAN);
  storiesStay(p, `${label}, first post in`);
  feedGoes(p, `${label}, first post in`);

  p.$('#igf-test-list').insertAdjacentHTML('beforeend', posts.slice(1).join(''));
  await p.settle(SCAN);
  storiesStay(p, `${label}, the rest in`);
  feedGoes(p, `${label}, the rest in`);
}

console.log('\nscrolling and rebuilding');

{
  const p = await page({ settings: { disableFeed: true }, body: HOME_BODY });
  const list = feedList(p);
  for (let i = 0; i < 20; i += 1) list.insertAdjacentHTML('beforeend', `<article><div><a href="/p/more_${i}/">post</a></div></article>`);
  await p.settle(SCAN);
  feedGoes(p, 'twenty more posts paged in');
  storiesStay(p, 'twenty more posts paged in');

  // Instagram swaps the whole feed block for a new one (switching tabs, a refresh).
  const block = p.$('.igf-feed-column:not(:has([role="tablist"]))');
  const fresh = p.document.createElement('div');
  fresh.innerHTML = `<div><div><div>${block.querySelector('article').outerHTML}<article><div>new</div></article></div></div></div>`;
  block.replaceWith(fresh);
  await p.settle(SCAN);
  feedGoes(p, 'the feed block rebuilt');
  storiesStay(p, 'the feed block rebuilt');
  nothingElse(p, 'the feed block rebuilt');

  // The tray re-renders too (a story seen, a new one posted).
  const tray = p.$(TRAY);
  tray.replaceWith(tray.cloneNode(true));
  await p.settle(SCAN);
  storiesStay(p, 'the tray re-rendered');
  feedGoes(p, 'the tray re-rendered');
}

console.log('\narriving at home from another page, and leaving it');

/* Instagram's own pushState runs in the page's world, where the content
   script's patch on `history` does not exist: call the unpatched one. */
const go = (p, url) => p.window.History.prototype.pushState.call(p.window.history, {}, '', url);

{
  const p = await page({
    url: 'https://www.instagram.com/direct/inbox/',
    settings: { disableFeed: true },
    body: '<main role="main"><div>inbox</div></main>',
  });
  check(!p.root.contains('igf-page-home'), 'on the inbox, the home page rules are off');

  const home = new JSDOM(HOME_BODY).window.document.querySelector('main');
  go(p, '/');
  p.$('main').replaceWith(p.document.importNode(home, true));
  await p.settle(SCAN);
  check(p.root.contains('igf-page-home'), 'a client-side visit to home turns them on');
  storiesStay(p, 'arrived from the inbox');
  feedGoes(p, 'arrived from the inbox');
  nothingElse(p, 'arrived from the inbox');

  go(p, '/natgeo/');
  p.$('main').innerHTML = '<div><article><div>a post on a profile</div></article></div>';
  await p.settle(SCAN);
  check(p.$$('.igf-feed-column').length === 0, 'leaving home takes every feed mark off');
  check(!p.root.contains('igf-page-home'), 'and the home page rules come off');
  check(!p.hidden(p.$('article')), 'so a post on a profile shows');
}

console.log('\nswitching it off, pausing, and the other story switches');

{
  const p = await page({ settings: { disableFeed: true }, body: HOME_BODY });
  await p.storage.settingsItem.setValue({ disableFeed: false });
  await p.settle(SCAN);
  check(p.$$('.igf-feed-column').length === 0, 'switching it off takes every mark off');
  check(p.$$('article').every((a) => !p.hidden(a)), 'and every post shows');
  storiesStay(p, 'switched off');

  await p.storage.settingsItem.setValue({ disableFeed: true });
  await p.settle(SCAN);
  feedGoes(p, 'switched back on, without a reload');
  storiesStay(p, 'switched back on');
}

{
  const p = await page({ settings: { disableFeed: true }, body: HOME_BODY });
  await p.storage.pausedUntilItem.setValue(Date.now() + 60_000);
  await p.settle(SCAN);
  check(p.$$('article').every((a) => !p.hidden(a)), 'paused: every post shows');
  await p.storage.pausedUntilItem.setValue(0);
  await p.settle(SCAN);
  feedGoes(p, 'resumed');
  storiesStay(p, 'resumed');
}

{
  const p = await page({ settings: { disableFeed: true, hideStoriesHome: true }, body: HOME_BODY });
  check(p.hidden(p.$(TRAY)), 'with “hide stories” on too, the tray goes — by its own switch');
  check(!p.hiddenByFeed(p.$(TRAY)), 'and not by the feed’s');
  feedGoes(p, 'both on');
  nothingElse(p, 'both on');
}

{
  const p = await page({ settings: { hideStoriesHome: true }, body: HOME_BODY });
  check(p.hidden(p.$(TRAY)), 'only “hide stories” on: the tray goes');
  check(p.$$('article').every((a) => !p.hidden(a)), 'and the posts stay');
}

{
  const p = await page({ settings: { disableFeed: true, disableStoriesEverywhere: true }, body: HOME_BODY });
  check(!p.hiddenByFeed(p.$(TRAY)), '“no stories anywhere” with the feed off: the feed still never takes the tray');
  feedGoes(p, 'both on');
}

console.log('\nhome pages without Instagram’s tray name');

{
  // An account with no stories to show: no tray at all.
  const shell = new JSDOM(HOME_BODY).window.document;
  shell.querySelector(TRAY).parentElement.remove();
  const p = await page({ settings: { disableFeed: true }, body: shell.body.innerHTML });
  feedGoes(p, 'no tray');
  nothingElse(p, 'no tray');
  check(p.hidden(p.$(TABS)), 'no tray: the tabs still go');
}

{
  // A build that names nothing: the tray found by its rings, as before.
  const shell = new JSDOM(HOME_BODY).window.document;
  shell.querySelector(TRAY).removeAttribute('data-pagelet');
  const ring = shell.querySelector('canvas').closest('li');
  for (let i = 0; i < 3; i += 1) ring.after(ring.cloneNode(true));
  shell.querySelector('canvas').closest('ul').id = 'igf-test-tray';
  const p = await page({ settings: { disableFeed: true }, body: shell.body.innerHTML });
  check(!p.hidden(p.$('#igf-test-tray')), 'unnamed tray, canvas rings: the stories stay');
  feedGoes(p, 'unnamed tray');
  nothingElse(p, 'unnamed tray');
}

{
  // A post with its own story ring on the author's avatar (every real post).
  const shell = new JSDOM(HOME_BODY).window.document;
  for (const article of shell.querySelectorAll('article')) article.insertAdjacentHTML('afterbegin', '<canvas width="42" height="42"></canvas>');
  const p = await page({ settings: { disableFeed: true }, body: shell.body.innerHTML });
  feedGoes(p, 'posts carrying story rings');
  storiesStay(p, 'posts carrying story rings');
}

const storyLinks = ['natgeo', 'nasa', 'bbc']
  .map((name, i) => `<li><a href="/stories/${name}/${i + 1}/"><img alt="${name}"></a></li>`)
  .join('');
const post = (code) => `<article><header><a href="/natgeo/">natgeo</a></header><img alt=""><a href="/p/${code}/">1h</a></article>`;
const nav = '<nav role="navigation"><a href="/">Home</a><a href="/direct/inbox/">Messages</a></nav>';

for (const [label, body, gone] of [
  [
    'older build, stories and posts side by side in one column',
    `${nav}<main><div id="page"><div id="column"><div id="tray"><ul>${storyLinks}</ul></div><div id="w1">${post('A')}</div><div id="w2">${post('B')}</div><div id="loader"><svg aria-label="Loading..."></svg></div></div><div id="rail"><a href="/explore/people/">See all</a></div></div></main>`,
    ['#w1', '#w2', '#loader'],
  ],
  [
    'older build, stories as the first item of the posts’ list',
    `${nav}<main><div role="feed" aria-busy="true" id="list"><div id="i0"><div id="tray"><ul>${storyLinks}</ul></div></div><div id="i1">${post('A')}</div><div id="i2">${post('B')}</div></div></main>`,
    ['#i1', '#i2'],
  ],
]) {
  const p = await page({ settings: { disableFeed: true }, body });
  check(!p.hidden(p.$('#tray')), `${label}: the stories stay`);
  check(gone.every((s) => p.hidden(p.$(s))), `${label}: the posts and loader go`);
  nothingElse(p, label);
}

console.log('\nQuiet mode on Instagram’s own home page');

/* Quiet mode's switches, read from the mode itself so the test follows it. */
const modes = await build({ entryPoints: ['src/config/modes.ts'], bundle: true, write: false, format: 'esm', platform: 'node', alias: { '@': process.cwd() } });
const { MODE_BY_ID } = await import(`data:text/javascript;base64,${Buffer.from(modes.outputFiles[0].text).toString('base64')}`);
const QUIET = MODE_BY_ID.quiet.values;
check(QUIET.disableFeed === true && !QUIET.hideStoriesHome && !QUIET.disableStoriesEverywhere, 'Quiet is: the feed off, the stories on');
const has = (el, name) => el?.classList.contains(name) === true;

for (const [label, body] of [
  ['wide', HOME_BODY],
  ['narrow', HOME_NARROW_BODY],
]) {
  const p = await page({ settings: QUIET, body });
  storiesStay(p, `${label}, Quiet`);
  feedGoes(p, `${label}, Quiet`);
  const articles = p.$$('article');
  const suggested = articles.filter((a) => /Suggested for you/.test(a.textContent));
  const reels = articles.filter((a) => a.querySelector('a[href^="/reels/post"], a[href*="/reel/"], video'));
  const plain = articles.filter((a) => !suggested.includes(a) && !reels.includes(a));
  if (suggested.length) check(suggested.every((a) => has(a, 'igf-suggested-post')), `${label}: the suggested post is marked`);
  if (reels.length) check(reels.every((a) => has(a, 'igf-reel')), `${label}: every Reel in the feed is marked`, ` (${reels.filter((a) => !has(a, 'igf-reel')).length} missed)`);
  check(plain.length > 0 && plain.every((a) => !has(a, 'igf-suggested-post') && !has(a, 'igf-reel')), `${label}: a plain post from someone followed stays`);
  const people = p.$('a[href="/explore/people/"]');
  if (people) {
    check(p.hidden(people), `${label}: the suggested accounts go`);
    const switcher = p.$$('main [role="button"]').find((b) => b.textContent.trim() === 'Switch');
    check(!p.hidden(switcher) && !p.hidden(p.$('main nav')), `${label}: the switcher and footer stay`);
  }
  check(p.$('#igf-quiet') === null, `${label}: no card on the home page`);
}

{
  const shell = new JSDOM(HOME_BODY).window.document;
  const head = Array.from(shell.querySelectorAll('article')).find((a) => /Suggested for you/.test(a.textContent));
  const swap = (text) => HOME_BODY.replace('<span>Suggested for you</span>', `<span>${text}</span>`);
  for (const [lang, text] of [
    ['Hungarian', 'Neked javasoltak'],
    ['Arabic', 'مقترحة لك'],
    ['Turkish', 'Senin için öneriler'],
    ['Russian', 'Рекомендации для вас'],
    ['Italian', 'Suggeriti per te'],
  ]) {
    const p = await page({ settings: QUIET, body: swap(text) });
    check(head !== undefined && p.$$('article').some((a) => has(a, 'igf-suggested-post')), `a suggested post in ${lang} is marked`);
  }
}

{
  // The stories went missing only after moving around inside Instagram.
  const p = await page({
    url: 'https://www.instagram.com/direct/inbox/',
    settings: QUIET,
    body: '<main role="main"><div>inbox</div></main>',
  });
  const home = new JSDOM(HOME_BODY).window.document.querySelector('main');
  go(p, '/');
  p.$('main').replaceWith(p.document.importNode(home, true));
  await p.settle(SCAN);
  storiesStay(p, 'Quiet, arrived at Home from the inbox');
  feedGoes(p, 'Quiet, arrived at Home from the inbox');
  go(p, '/natgeo/');
  p.$('main').innerHTML = '<div data-pagelet="story_tray"><div role="button"><canvas></canvas></div></div><div>profile</div>';
  await p.settle(SCAN);
  check(!p.root.contains('igf-page-home'), 'and leaving Home takes the home rules with it');
}

{
  // A profile's grid is an <article> too, and must never be taken for a post.
  const p = await page({
    url: 'https://www.instagram.com/natgeo/',
    settings: QUIET,
    body: '<main><header><a href="/natgeo/">natgeo</a></header><article id="grid"><div><a href="/reel/R1/"><img></a></div></article></main>',
  });
  check(!has(p.$('#grid'), 'igf-reel'), 'on a profile, a one-tile grid of Reels is not marked as a Reel');
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
