import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/*
 * Boots the main content script into a real DOM and asks the one question the
 * marking passes keep getting wrong — `npm run check:marks`.
 *
 * Everything the feed features hide is hidden by tagging an <article>, and on
 * a profile the <article> is the grid of every post the account has. Tag that
 * and the profile opens empty, permanently: a hidden grid has no height, so
 * Instagram never renders another row, and the pass that would have taken the
 * mark back off never gets a mutation to run on.
 *
 * So the cases below are mostly profiles: a grid caught mid-render with two
 * tiles in it, a three-post account, a grid of nothing but Reels. Each of them
 * counted as "one post" under the old link-counting rule.
 *
 * jsdom means this proves the reasoning, not the pixels — Instagram's real
 * markup is still the only spec the selectors have.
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

async function page({ url = 'https://www.instagram.com/', settings = {}, body = '' }) {
  // Clicking a link that was *meant* to work makes jsdom complain about
  // navigation it doesn't implement. Anything else it says is still shown.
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
  window.__igfState = { enabled: true, settings, lang: 'en' };

  window.eval(code);
  await window.__content.main();
  await settle();

  const $ = (selector) => window.document.querySelector(selector);
  const marks = (selector) => [...($(selector)?.classList ?? [])].filter((c) => c.startsWith('igf-'));

  const has = (selector, mark) => $(selector)?.classList.contains(mark) === true;

  /** A real click, the way the page would get one, reporting if it survived. */
  function click(selector) {
    let reached = false;
    const target = $(selector);
    window.document.addEventListener('click', () => { reached = true; }, { once: true });
    const event = new window.MouseEvent('click', { bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return { reached, defaultPrevented: event.defaultPrevented };
  }

  return { window, document: window.document, $, marks, has, click, settle };
}

/** A feed post: its author's header, its own permalink twice over. */
const feedPost = (code = 'AAA', extra = '') => `
  <article id="post-${code}">
    <header><a href="/natgeo/">natgeo</a></header>
    <div><img alt="Photo by natgeo" src="https://cdn/x.jpg"></div>
    <section><svg aria-label="Comment"></svg></section>
    <a href="/p/${code}/">1 hour ago</a>
    <a href="/p/${code}/">View all 214 comments</a>
    <ul><li>someone: what a shot</li></ul>
    ${extra}
  </article>`;

/** A profile grid: many accounts' worth of tiles, no header of its own. */
const grid = (codes, prefix = 'p') => `
  <article id="grid">
    <div>
      ${codes.map((c) => `<a href="/${prefix}/${c}/"><img alt="tile ${c}"></a>`).join('\n      ')}
    </div>
  </article>`;

/** The profile's own header lives outside the grid, next to it. */
const profile = (gridHtml) => `
  <main>
    <header><a href="/natgeo/">natgeo</a><a href="/natgeo/followers/">1M</a></header>
    ${gridHtml}
  </main>`;

const ON = {
  disableReels: true,
  disableComments: true,
  disableRecommendations: true,
};

console.log('\nprofile grids are never a post');

for (const [label, codes, prefix] of [
  ['a grid caught mid-render, two tiles in', ['One', 'Two'], 'p'],
  ['an account with three posts in total', ['One', 'Two', 'Three'], 'p'],
  ['a full page of twelve', Array.from({ length: 12 }, (_, i) => `C${i}`), 'p'],
  ['a grid of nothing but Reels', ['R1', 'R2', 'R3'], 'reel'],
]) {
  const p = await page({
    url: 'https://www.instagram.com/natgeo/',
    settings: ON,
    body: profile(grid(codes, prefix)),
  });
  const found = p.marks('#grid');
  check(found.length === 0, label, found.length ? ` (marked ${found.join(' ')})` : '');
}

{
  // The one that has to survive a render it can't see coming: a single tile,
  // then the rest of the row a frame later.
  const p = await page({
    url: 'https://www.instagram.com/natgeo/',
    settings: ON,
    body: profile(grid(['Solo'], 'reel')),
  });
  check(p.marks('#grid').length === 0, 'a grid showing its first tile alone is still a grid');

  const gridEl = p.document.getElementById('grid');
  gridEl.querySelector('div').insertAdjacentHTML(
    'beforeend',
    '<a href="/reel/Next/"><img alt="tile Next"></a>',
  );
  await p.settle();
  check(p.marks('#grid').length === 0, 'and still is once the second arrives');
}

console.log('\nthe feed still gets hidden');

{
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: { disableReels: true },
    body: `<main>${feedPost('AAA', '<a href="/reel/AAA/">clip</a>')}</main>`,
  });
  check(p.marks('#post-AAA').includes('igf-reel'), 'a Reel in the feed is still tagged');
}

{
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: { disableRecommendations: true },
    body: `<main><article id="post-SUG">
      <header><a href="/someone/">someone</a><span>Suggested for you</span></header>
      <a href="/p/SUG/">2 hours ago</a>
    </article></main>`,
  });
  check(
    p.marks('#post-SUG').includes('igf-suggested-post'),
    'a suggested post in the feed is still tagged',
  );
}

{
  const p = await page({
    url: 'https://www.instagram.com/p/AAA/',
    settings: { disableComments: true },
    body: `<main>${feedPost('AAA')}</main>`,
  });
  const post = p.document.getElementById('post-AAA');
  check(post.classList.contains('igf-post'), 'a post page is tagged as a post');
  check(post.querySelector('ul').classList.contains('igf-comments'), 'its comment thread is found');
  check(
    post.querySelector('svg[aria-label]').closest('section') !== null &&
      p.document.querySelectorAll('.igf-comment-action').length > 0,
    'and so is the comment button',
  );
}

console.log('\nmarks come back off');

{
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: { disableReels: true },
    body: `<main>${feedPost('AAA', '<a href="/reel/AAA/">clip</a>')}</main>`,
  });
  check(p.marks('#post-AAA').includes('igf-reel'), 'tagged while the switch is on');

  await p.window.__igfStorage.settingsItem.setValue({ disableReels: false });
  await p.settle();
  check(!p.marks('#post-AAA').includes('igf-reel'), 'untagged the moment it goes off');
}

/* ── Stories ───────────────────────────────────────────────────────────────
 *
 * Two complaints in one: switching the tray off left the bar on the page, and
 * "disable everywhere" left a red ring around every avatar that still opened
 * the viewer when you clicked it.
 *
 * The tray was being looked for by its <canvas> rings alone, which is the one
 * part of it that isn't there yet when the pass first runs — and isn't there
 * at all once this extension has hidden it. The tiles are links to
 * `/stories/<account>/` the whole time, so that is what these check.
 */

console.log('\nthe stories tray comes off');

/** The home tray: a strip of avatar links above the feed. */
const tray = (accounts, { rings = true } = {}) => `
  <div id="tray-wrap"><div id="tray">
    ${accounts
      .map(
        (name) =>
          `<a href="/stories/${name}/">${rings ? '<canvas></canvas>' : ''}<img alt="${name}"></a>`,
      )
      .join('\n    ')}
  </div></div>`;

for (const [label, rings] of [
  ['a tray with its rings painted', true],
  ['a tray whose rings have not painted yet', false],
]) {
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: { hideStoriesHome: true },
    body: `<main>${tray(['ann', 'ben', 'cat'], { rings })}${feedPost('AAA')}</main>`,
  });
  check(p.has('#tray', 'igf-story-tray') || p.has('#tray-wrap', 'igf-story-tray'), label);
  check(!p.has('#post-AAA', 'igf-story-tray'), `${label}: the feed is not taken with it`);
}

{
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: { disableStoriesEverywhere: true },
    body: `<main>${tray(['ann', 'ben'])}${feedPost('AAA')}</main>`,
  });
  check(
    p.has('#tray', 'igf-story-tray') || p.has('#tray-wrap', 'igf-story-tray'),
    '"everywhere" takes the tray as well as the rings',
  );
}

{
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: {},
    body: `<main>${tray(['ann', 'ben'])}${feedPost('AAA')}</main>`,
  });
  check(
    !p.has('#tray', 'igf-story-tray') && !p.has('#tray-wrap', 'igf-story-tray'),
    'with both switches off the tray is left alone',
  );
}

{
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: { hideStoriesHome: true },
    body: `<main>${tray(['ann', 'ben'])}<div id="rule"></div>${feedPost('AAA')}</main>`,
  });
  check(p.has('#rule', 'igf-story-tray'), 'the divider under the tray goes with it');
  check(!p.has('#post-AAA', 'igf-story-tray'), 'but a sibling with content in it stays');
}

{
  const withRing = feedPost('AAA').replace(
    '<header><a href="/natgeo/">natgeo</a></header>',
    '<header><a href="/stories/natgeo/"><canvas></canvas><img alt="natgeo"></a>' +
      '<a href="/natgeo/">natgeo</a></header>',
  );
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: { hideStoriesHome: true },
    body: `<main>${tray(['ann', 'ben', 'cat'])}${withRing}</main>`,
  });
  check(
    p.has('#tray', 'igf-story-tray') || p.has('#tray-wrap', 'igf-story-tray'),
    'a feed whose posts carry their own story rings still gives up the tray',
  );
  check(!p.has('#post-AAA', 'igf-story-tray'), 'and the feed is not taken with it');
}

console.log('\nsquare corners reach the story ring');

const ringed = `<main><header>
    <div id="box"><canvas id="ring"></canvas><img alt="natgeo"></div>
  </header></main>`;

{
  const p = await page({
    url: 'https://www.instagram.com/natgeo/',
    settings: { squareCorners: true },
    body: ringed,
  });
  check(p.has('#ring', 'igf-story-ring'), 'the painted circle is marked');
  check(p.has('#box', 'igf-story-box'), 'and so is the box it is painted over');
}

{
  const p = await page({
    url: 'https://www.instagram.com/natgeo/',
    settings: {},
    body: ringed,
  });
  check(!p.has('#ring', 'igf-story-ring'), 'with the switch off the ring is left round');
  check(!p.has('#box', 'igf-story-box'), 'and the box is left alone');
}

{
  const p = await page({
    url: 'https://www.instagram.com/natgeo/',
    settings: { squareCorners: true, disableStoriesEverywhere: true },
    body: ringed,
  });
  check(
    p.has('#ring', 'igf-story-ring') && !p.has('#box', 'igf-story-box'),
    'a ring being removed outright is not given a square one to replace it',
  );
}

console.log('\nstory rings, everywhere');

{
  const p = await page({
    url: 'https://www.instagram.com/natgeo/',
    settings: { disableStoriesEverywhere: true },
    body: `<main><header>
      <a id="ring-link" href="/stories/natgeo/"><canvas id="ring"></canvas><img alt="natgeo"></a>
      <a id="plain" href="/natgeo/"><img alt="natgeo"></a>
    </header></main>`,
  });
  check(p.has('#ring', 'igf-story-ring'), 'the ring around an avatar is tagged, off the home page');
  check(p.has('#ring-link', 'igf-story-link'), 'and so is the way into the viewer');
  check(!p.has('#plain', 'igf-story-link'), 'an ordinary profile link is not touched');

  const hit = p.click('#ring-link');
  check(hit.defaultPrevented, 'a click on it is cancelled');
  check(!hit.reached, 'and never reaches the page');
}

{
  const p = await page({
    url: 'https://www.instagram.com/natgeo/',
    settings: { disableStoriesEverywhere: true },
    body: `<main><header><a id="plain" href="/natgeo/"><img alt="natgeo"></a></header></main>`,
  });
  const hit = p.click('#plain');
  check(!hit.defaultPrevented && hit.reached, 'clicks anywhere else still go through');
}

{
  const p = await page({
    url: 'https://www.instagram.com/natgeo/',
    settings: { disableStoriesEverywhere: true },
    body: `<main><header>
      <a id="ring-link" href="/stories/natgeo/"><canvas id="ring"></canvas><img alt="natgeo"></a>
    </header></main>`,
  });
  await p.window.__igfStorage.settingsItem.setValue({ disableStoriesEverywhere: false });
  await p.settle();
  check(!p.has('#ring', 'igf-story-ring'), 'switching it back off untags the ring');
  const hit = p.click('#ring-link');
  check(hit.reached, 'and the story opens again');
}

/* ── Unread badges ─────────────────────────────────────────────────────────
 *
 * "Disable new message labels entirely" was hiding the number and leaving the
 * red pill it was printed on, so the thing you actually see from across the
 * room survived the switch. The mark has to land on the pill.
 */

console.log('\nunread badges, pill and all');

const BADGE = 'background-color: rgb(255, 48, 64)';

{
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: { disableNewMessages: true },
    body: `<nav><a href="/direct/inbox/"><svg></svg>
      <div id="pill" style="${BADGE}"><span id="count">3</span></div>
    </a></nav><main></main>`,
  });
  check(p.has('#pill', 'igf-unread'), 'the red pill itself is tagged, not just the number');
}

{
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: { disableNewMessages: true },
    body: `<nav><a href="/notifications"><svg></svg>
      <div id="dot" style="${BADGE}"></div>
    </a></nav><main></main>`,
  });
  check(p.has('#dot', 'igf-unread'), 'a badge with no number in it is caught too');
}

{
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: { disableNewMessages: true },
    body: `<nav><a href="/direct/inbox/"><span id="bare">7</span></a></nav>
      <main><div id="elsewhere" style="${BADGE}"></div></main>`,
  });
  check(p.has('#bare', 'igf-unread'), 'a number with no pill around it is still tagged');
  check(!p.has('#elsewhere', 'igf-unread'), 'something red outside the nav is left alone');
}

{
  const p = await page({
    url: 'https://www.instagram.com/',
    settings: { disableNewMessages: true },
    body: `<nav><a href="/direct/inbox/"><div id="pill" style="${BADGE}"><span id="count">3</span></div></a></nav><main></main>`,
  });
  await p.window.__igfStorage.settingsItem.setValue({ disableNewMessages: false });
  await p.settle();
  check(!p.has('#pill', 'igf-unread'), 'and the badge comes back when the switch goes off');
}

console.log(failures === 0 ? '\nall good\n' : `\n${failures} failing\n`);
process.exit(failures === 0 ? 0 : 1);
