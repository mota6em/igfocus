import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/*
 * Puts the unsent messages back into a real thread — `npm run check:unsend:ui`.
 *
 * `check:unsend` proves the diff and the anchoring. This proves the half that
 * only a DOM can answer: that a message somebody took back reappears *in the
 * gap it left*, between the same two neighbours and in the order it was said,
 * painted red so it can never pass for a live bubble.
 *
 * Two failure modes are what this really exists for. The first is a restored
 * bubble being read back as a message — the diff would then see it vanish on
 * the next repaint and start restoring its own ghosts, forever. The second is
 * repainting on every mutation: the paint is itself a mutation, so a paint that
 * does not check what is already on screen feeds the observer its own work in a
 * loop that never settles.
 *
 * jsdom, so this is the wiring and not the pixels: Instagram's real markup is
 * still the only spec the selectors have.
 */

const here = path.dirname(fileURLToPath(import.meta.url));

const built = await build({
  entryPoints: ['entrypoints/unsend.content.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'unsend',
  platform: 'browser',
  target: 'chrome120',
  alias: {
    '@/src/lib/storage': path.join(here, 'fixtures/storage-stub.mjs'),
    // The feature ships locked while the restore is rebuilt; the behaviour it
    // will ship with is still what these checks are for.
    '@/src/config/unsend': path.join(here, 'fixtures/unsend-unlocked.mjs'),
    '@': process.cwd(),
  },
  banner: { js: 'var defineContentScript = (d) => d;' },
  footer: { js: 'globalThis.__unsend = unsend.default;' },
});

const code = built.outputFiles[0].text;

let failures = 0;

function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

/** Long enough for the 350ms debounce plus a sweep to land. */
const settle = (ms = 600) => new Promise((resolve) => setTimeout(resolve, ms));

/* ── a stand-in DM thread ────────────────────────────────────────────────── */

/** "text" is theirs, ">text" is yours — the same shorthand the logic check uses. */
function markup(lines) {
  return lines
    .map((line) => {
      const outgoing = line.startsWith('>');
      const text = outgoing ? line.slice(1) : line;
      const avatar = outgoing ? '' : `<img alt="them's profile picture" />`;
      return `<div role="row" data-box="row" data-line="${text}">${avatar}<span dir="auto" data-box="${
        outgoing ? 'out' : 'in'
      }">${text}</span></div>`;
    })
    .join('');
}

async function thread(lines, { settings = { antiUnsend: true }, enabled = true } = {}) {
  const dom = new JSDOM(
    `<!doctype html><html><body><main><header>Sam Rivera</header>` +
      `<div role="grid">${markup(lines)}</div></main></body></html>`,
    { url: 'https://www.instagram.com/direct/t/12345/', runScripts: 'outside-only', pretendToBeVisual: true },
  );

  const { window } = dom;
  window.__igfState = { enabled, settings, lang: 'en', unsendLog: [] };

  // Instagram's bubbles sit left or right of the row's middle, and that is the
  // only thing that says who sent one. jsdom has no layout, so it is faked
  // here — the width is what `outgoingOf` measures.
  window.Element.prototype.getBoundingClientRect = function box() {
    const kind = this.getAttribute?.('data-box');
    if (kind === 'row') return rect(0, 100);
    if (kind === 'in') return rect(0, 20);
    if (kind === 'out') return rect(80, 20);
    return rect(0, 0);
  };
  function rect(left, width) {
    return { left, width, right: left + width, top: 0, bottom: 20, height: 20, x: left, y: 0 };
  }

  window.eval(code);
  await window.__unsend.main();
  await settle();

  const grid = () => window.document.querySelector('div[role="grid"]');
  const api = {
    window,
    /** The thread as it reads on screen, ghosts marked with a "!". */
    lines() {
      return [...grid().children].map((node) => {
        if (!node.hasAttribute('data-igf-unsent')) return node.getAttribute('data-line');
        // Inside the bubble: the label span, then the message itself.
        return `!${node.firstElementChild.lastElementChild.textContent}`;
      });
    },
    ghosts() {
      return [...window.document.querySelectorAll('[data-igf-unsent]')];
    },
    /** Rewrites the thread the way Instagram does, then waits for a scan. */
    async show(next) {
      for (const node of [...grid().children]) {
        if (!node.hasAttribute('data-igf-unsent')) node.remove();
      }
      grid().insertAdjacentHTML('beforeend', markup(next));
      await settle();
    },
    async set(key, value) {
      await window.__igfStorage[key].setValue(value);
      await settle();
    },
    log: () => window.__igfState.unsendLog,
  };
  return api;
}

console.log('\nputting an unsent message back');

{
  const page = await thread(['hey', 'you up?', 'forget it', '>ok']);
  await page.show(['hey', 'you up?', '>ok']);
  check(
    page.lines().join(' | ') === 'hey | you up? | !forget it | ok',
    'the message comes back in the gap it left',
    ` (${JSON.stringify(page.lines())})`,
  );
  const bubble = page.ghosts()[0]?.firstElementChild;
  check(/#ed4956|237,\s*73,\s*86/.test(bubble?.getAttribute('style') ?? ''), 'and it is red');
  check(
    (page.ghosts()[0]?.textContent ?? '').startsWith('Unsent'),
    'and it is labelled, so it cannot pass for a live message',
    ` (${JSON.stringify(page.ghosts()[0]?.textContent)})`,
  );
  check(page.log().length === 1, 'and the popup log still got its entry');
}

{
  const page = await thread(['a', 'first', 'second', 'b']);
  await page.show(['a', 'b']);
  check(
    page.lines().join(' | ') === 'a | !first | !second | b',
    'two messages unsent together come back in the order they were said',
    ` (${JSON.stringify(page.lines())})`,
  );
}

{
  const page = await thread(['a', 'gone one', 'b', 'gone two', 'c']);
  await page.show(['a', 'b', 'c']);
  check(
    page.lines().join(' | ') === 'a | !gone one | b | !gone two | c',
    'unsends from different gaps each land in their own gap',
    ` (${JSON.stringify(page.lines())})`,
  );
}

{
  const page = await thread(['a', '>mine', 'b']);
  await page.show(['a', 'b']);
  check(
    page.ghosts().length === 0,
    'a message you unsent yourself is not painted back at you',
    ` (${JSON.stringify(page.lines())})`,
  );
  check(page.log().length === 1, 'though the log still keeps it');
}

console.log('\nliving with Instagram');

{
  const page = await thread(['a', 'gone', 'b']);
  await page.show(['a', 'b']);
  const first = page.lines().join(' | ');
  // Instagram re-renders the thread constantly; the ghost has to survive it
  // and must not be counted as a message that has just vanished.
  await page.show(['a', 'b']);
  await page.show(['a', 'b']);
  check(page.ghosts().length === 1, 'a repaint does not stack a second copy of the ghost');
  check(page.lines().join(' | ') === first, 'and it stays where it was');
  check(page.log().length === 1, 'the restored bubble is never logged as an unsend of its own');
}

{
  const page = await thread(['a', 'gone', 'b']);
  await page.show(['a', 'b']);
  await settle(1200); // several sweeps, with nothing changing
  check(page.ghosts().length === 1, 'idling in an open chat neither multiplies nor drops the ghost');
  check(page.log().length === 1, 'and writes nothing more to the log');
}

{
  const page = await thread(['a', 'gone', 'b', 'c']);
  await page.show(['a', 'b', 'c']);
  await page.show(['b', 'c', 'd']); // scrolled: the anchor above is gone
  check(
    page.lines().join(' | ') === '!gone | b | c | d',
    'scrolled past its anchor, the ghost hangs off the message below instead',
    ` (${JSON.stringify(page.lines())})`,
  );
  await page.show(['x', 'y', 'z']); // a different part of the chat entirely
  check(page.ghosts().length === 0, 'with neither neighbour on screen it is taken down, not guessed');
}

{
  const page = await thread(['a', 'gone', 'b']);
  await page.show(['a', 'b']);
  await page.set('settingsItem', { antiUnsend: false });
  check(page.ghosts().length === 0, 'switching the feature off takes the restored bubbles away');
  await page.set('settingsItem', { antiUnsend: true });
  await page.show(['a', 'b']);
  check(page.ghosts().length === 1, 'and switching it back on brings them back');
  await page.set('enabledItem', false);
  check(page.ghosts().length === 0, 'switching IGFocus off entirely takes them away too');
}

{
  const page = await thread(['a', 'gone', 'b'], { settings: {} });
  await page.show(['a', 'b']);
  check(page.ghosts().length === 0, 'with the feature off nothing is painted at all');
  check(page.log().length === 0, 'and nothing is logged');
}

console.log('\nwhile the feature is under construction');

{
  // The same page, built against the shipped config rather than the unlocked
  // one: the switch is locked in the popup, and the content script agrees.
  const locked = await build({
    entryPoints: ['entrypoints/unsend.content.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'unsend',
    platform: 'browser',
    target: 'chrome120',
    alias: {
      '@/src/lib/storage': path.join(here, 'fixtures/storage-stub.mjs'),
      '@': process.cwd(),
    },
    banner: { js: 'var defineContentScript = (d) => d;' },
    footer: { js: 'globalThis.__unsend = unsend.default;' },
  });

  const dom = new JSDOM(
    `<!doctype html><html><body><main><header>Sam</header>` +
      `<div role="grid">${markup(['a', 'gone', 'b'])}</div></main></body></html>`,
    { url: 'https://www.instagram.com/direct/t/12345/', runScripts: 'outside-only', pretendToBeVisual: true },
  );
  dom.window.__igfState = { enabled: true, settings: { antiUnsend: true }, lang: 'en', unsendLog: [] };
  dom.window.eval(locked.outputFiles[0].text);
  await dom.window.__unsend.main();
  await settle();

  for (const row of [...dom.window.document.querySelectorAll('div[role="row"]')]) {
    if (row.getAttribute('data-line') === 'gone') row.remove();
  }
  await settle();

  check(
    dom.window.document.querySelectorAll('[data-igf-unsent]').length === 0,
    'nothing is painted while the switch is locked',
  );
  check(dom.window.__igfState.unsendLog.length === 0, 'and nothing is logged either');
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
