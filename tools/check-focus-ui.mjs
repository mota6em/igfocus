import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/*
 * Drives Focus & Screen Time in a real DOM — `npm run check:focus:ui`.
 *
 * `check:focus` proves the arithmetic. This proves the part of it that lives on
 * Instagram's own page: that a tab nobody is looking at bills nothing, that the
 * clock in the corner only exists when it was asked for, that the curtain goes
 * up at the limit and comes down for five more minutes, and — the one that
 * matters most — that with the feature off, this script does not touch the page
 * or say a word to the worker.
 *
 * Time is a fake clock and the ticker is driven by hand: a check that waits ten
 * real seconds to see one report is a check nobody runs.
 */

const here = path.dirname(fileURLToPath(import.meta.url));

const built = await build({
  entryPoints: ['entrypoints/focus.content.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'focus',
  platform: 'browser',
  target: 'chrome120',
  alias: {
    '@/src/lib/storage': path.join(here, 'fixtures/storage-stub.mjs'),
    '@': process.cwd(),
  },
  banner: { js: 'var defineContentScript = (d) => d;' },
  footer: { js: 'globalThis.__focus = focus.default;' },
});

const code = built.outputFiles[0].text;

let failures = 0;

function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const MIN = 60_000;
const START = new Date('2026-09-08T10:00:00').getTime();
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

function dayOf(ms) {
  const date = new Date(ms);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

/** A page with the ticker booted into it and its clock in the harness's hand. */
async function page({ settings = {}, enabled = true, lang = 'en', stored = 0 } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', {
    url: 'https://www.instagram.com/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });

  const { window } = dom;
  const sent = [];
  let now = START;
  let counted = stored;
  let focused = true;

  window.Date.now = () => now;
  window.document.hasFocus = () => focused;

  const timers = [];
  window.setInterval = (fn) => timers.push(fn);
  window.clearInterval = (id) => {
    timers[id - 1] = null;
  };

  window.browser = {
    runtime: {
      sendMessage: async (message) => {
        sent.push(message);
        if (message.type !== 'igfocus:focus:tick') return undefined;
        // The worker bills the stretch since this tab's last report.
        counted += message.__billed ?? 0;
        return { day: dayOf(now), ms: counted, px: message.px };
      },
    },
  };

  window.__igfState = { enabled, settings, lang, focusDays: {}, focusState: { day: '', snoozeUntil: 0, snoozes: 0 } };

  window.eval(code);
  await window.__focus.main();
  await settle();

  /** Move the clock and run the ticker the way a second passing would. */
  async function tick(seconds = 1) {
    for (let step = 0; step < seconds; step += 1) {
      now += 1000;
      counted += 1000;
      for (const fn of timers) if (fn) fn();
      await settle();
    }
  }

  function move() {
    window.dispatchEvent(new window.Event('pointermove'));
  }

  function hide(hidden) {
    Object.defineProperty(window.document, 'visibilityState', {
      configurable: true,
      get: () => (hidden ? 'hidden' : 'visible'),
    });
  }

  return {
    window,
    sent,
    storage: window.__igfStorage,
    tick,
    move,
    hide,
    blur: (value) => {
      focused = !value;
    },
    at: () => now,
    ticks: () => sent.filter((message) => message.type === 'igfocus:focus:tick'),
    badge: () => window.document.getElementById('igf-focus-badge'),
    veil: () => window.document.getElementById('igf-focus-veil'),
    buttons: () => [...(window.document.getElementById('igf-focus-veil')?.querySelectorAll('button') ?? [])],
    scroll: (element, top) => {
      element.scrollTop = top;
      element.dispatchEvent(new window.Event('scroll'));
    },
  };
}

const ON = { focusTimer: true };

console.log('\nwith the switch off');

{
  const p = await page({ settings: {} });
  await p.tick(30);
  check(p.ticks().length === 0, 'nothing is reported to the worker');
  check(p.badge() === null && p.veil() === null, 'and nothing is put on the page');
}

{
  const p = await page({ settings: { ...ON, focusCounter: true }, enabled: false });
  await p.tick(15);
  check(p.ticks().length === 0, 'IGFocus switched off entirely counts nothing either');
  check(p.badge() === null, 'and shows no clock');
}

console.log('\ncounting');

{
  const p = await page({ settings: ON });
  await p.tick(1);
  // The first report is immediate: it takes the lease and picks up whatever
  // today already holds, so the clock in the corner is right within a second
  // of the page opening rather than ten seconds later.
  check(p.ticks().length === 1, 'a tab in front of you reports in the moment it opens');
  await p.tick(10);
  check(p.ticks().length === 2, 'and once every ten seconds after that', ` (${p.ticks().length})`);
  await p.tick(10);
  check(p.ticks().length === 3, 'steadily');
}

{
  const p = await page({ settings: ON });
  p.hide(true);
  await p.tick(30);
  check(p.ticks().length === 0, 'a tab in the background reports nothing');
  p.hide(false);
  p.move();
  await p.tick(1);
  check(p.ticks().length === 1, '…and starts again the moment you come back to it');
}

{
  const p = await page({ settings: ON });
  p.blur(true);
  await p.tick(30);
  check(p.ticks().length === 0, 'a visible tab in an unfocused window reports nothing');
}

{
  const p = await page({ settings: ON });
  await p.tick(70); // 70s of stillness — past the one-minute idle line.
  const before = p.ticks().length;
  await p.tick(20);
  check(p.ticks().length === before, 'a page you stopped touching stops counting');
  p.move();
  await p.tick(11);
  check(p.ticks().length > before, 'one movement and it picks up again');
}

console.log('\nthe odometer');

{
  const p = await page({ settings: ON });
  const box = p.window.document.querySelector('main');
  p.scroll(box, 0);
  p.scroll(box, 900);
  p.scroll(box, 1500);
  await p.tick(11);
  const [first] = p.ticks();
  check(first?.px === 1500, 'an inner container’s scrolling is measured', ` (${first?.px})`);

  p.scroll(box, 0); // Instagram jumping back to the top is not you scrolling.
  await p.tick(10);
  check(p.ticks()[1]?.px === 0, 'and a jump is not counted as distance', ` (${p.ticks()[1]?.px})`);
}

console.log('\nthe clock in the corner');

{
  const p = await page({ settings: ON });
  await p.tick(11);
  check(p.badge() === null, 'it is not there unless you asked for it');
}

{
  const p = await page({ settings: { ...ON, focusCounter: true }, stored: 27 * MIN });
  await p.tick(11);
  check(p.badge() !== null, 'asked for, it is there');
  check(/27m|28m/.test(p.badge().textContent), 'with today on it', ` (${p.badge()?.textContent})`);
  check(p.badge().style.position === 'fixed', 'pinned to the corner');

  p.badge().click();
  await settle();
  check(
    p.sent.some((message) => message.type === 'igfocus:open'),
    'and clicking it opens IGFocus',
  );
}

console.log('\nreaching the limit');

{
  const p = await page({ settings: { ...ON, focusLimit: '45', focusAction: 'nudge' }, stored: 44 * MIN });
  await p.tick(11);
  check(p.veil() === null, 'a nudge never covers the page');
}

{
  const p = await page({ settings: { ...ON, focusLimit: '45', focusAction: 'fade' }, stored: 30 * MIN });
  await p.tick(11);
  check(p.veil() === null, 'under the limit, the page is untouched');
}

{
  const p = await page({ settings: { ...ON, focusLimit: '45', focusAction: 'fade' }, stored: 46 * MIN });
  await p.tick(2);
  const veil = p.veil();
  check(veil !== null, 'over it, the colour goes');
  check(veil.style.pointerEvents === 'none', 'but every button on Instagram still works');
  check(p.buttons().length === 0, 'and there is nothing to click on the veil itself');
  check(p.badge() !== null, 'and the clock appears to say why, though nobody asked for it');
}

{
  const p = await page({
    settings: { ...ON, focusLimit: '45', focusAction: 'curtain', focusCounter: true },
    stored: 46 * MIN,
  });
  await p.tick(2);

  const veil = p.veil();
  check(veil !== null, 'set to stop, the page is covered');
  check(veil.getAttribute('role') === 'dialog', 'as a dialog, for a screen reader too');
  const title = veil.querySelector('h2')?.textContent ?? '';
  check(title.includes('45m'), 'saying which limit it was', ` (“${title}”)`);
  check(p.buttons().length === 2, 'with two ways out and no more', ` (${p.buttons().length})`);

  // Instagram rebuilds branches of the page as you move around it.
  veil.remove();
  await p.tick(1);
  check(p.veil() !== null, 'and it survives the page rebuilding under it');

  const [more] = p.buttons();
  more.click();
  await settle();
  check(p.veil() === null, 'five more minutes takes it down');
  check(p.storage.state.focusState.snoozes === 1, 'and is written down, once');

  await p.tick(60);
  check(p.veil() === null, 'a minute later it is still down');
  await p.tick(260);
  check(p.veil() !== null, 'five minutes later it is back');
}

{
  const p = await page({ settings: { ...ON, focusLimit: '45', focusAction: 'curtain' }, lang: 'ar', stored: 46 * MIN });
  await p.tick(2);
  check(p.veil()?.dir === 'rtl', 'in Arabic it is laid out right to left');
  check(/دقائق|اليوم/.test(p.veil()?.textContent ?? ''), 'and written in Arabic');
}

console.log('\nturning it off while it is on');

{
  const p = await page({
    settings: { ...ON, focusLimit: '45', focusAction: 'curtain', focusCounter: true },
    stored: 46 * MIN,
  });
  await p.tick(2);
  check(p.veil() !== null && p.badge() !== null, 'both are up');

  await p.storage.settingsItem.setValue({ focusTimer: false });
  await settle();
  await p.tick(1);
  check(p.veil() === null && p.badge() === null, 'switching the timer off clears the page');

  const before = p.ticks().length;
  await p.tick(30);
  check(p.ticks().length === before, 'and stops the counting with it');
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
