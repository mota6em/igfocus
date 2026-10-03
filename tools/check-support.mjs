import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/*
 * The two halves of "talk to IGFocus" — `npm run check:support`.
 *
 * One is a rule about URLs: whatever comes back from Instagram's profile
 * endpoint ends up in an <img src> on the partners board, so what counts as an
 * avatar URL is checked here rather than trusted.
 *
 * The other is the DM draft, which writes text into a chat box — the one thing
 * in the extension that puts words in someone's mouth. The cases below are all
 * the ways it must decline to: a chat that isn't the one the popup opened, a
 * draft old enough to belong to a forgotten click, a box with something in it
 * already, and a second tab racing for the same draft.
 */

const here = path.dirname(fileURLToPath(import.meta.url));

const bundle = await build({
  entryPoints: ['src/config/support.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});

const support = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const draftScript = await build({
  entryPoints: ['entrypoints/dmdraft.content.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'dm',
  platform: 'browser',
  target: 'chrome120',
  alias: {
    '@/src/lib/storage': path.join(here, 'fixtures/storage-stub.mjs'),
    '@': process.cwd(),
  },
  banner: { js: 'var defineContentScript = (d) => d;' },
  footer: { js: 'globalThis.__dm = dm.default;' },
});

const draftCode = draftScript.outputFiles[0].text;

let failures = 0;

function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const settle = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));

console.log('\nwhat may be shown as a partner');

for (const [url, allowed, why] of [
  ['https://scontent-lhr8-1.cdninstagram.com/v/t51/avatar.jpg?oh=1', true, 'an Instagram CDN URL'],
  ['https://scontent.xx.fbcdn.net/v/t51/avatar.jpg', true, 'the other CDN it uses'],
  ['/partners/mota6em.jpg', true, 'a file bundled with the extension'],
  ['http://scontent.cdninstagram.com/avatar.jpg', false, 'the same host over plain http'],
  ['https://evil.example.com/avatar.jpg', false, 'somebody else entirely'],
  ['https://cdninstagram.com.evil.example/a.jpg', false, 'a host that only looks like it'],
  ['//evil.example.com/a.jpg', false, 'a protocol-relative URL'],
  ['javascript:alert(1)', false, 'a javascript: URL'],
  ['data:image/svg+xml,<svg onload="alert(1)"/>', false, 'an inline SVG'],
]) {
  check(support.isAvatarUrl(url) === allowed, `${allowed ? 'shows' : 'refuses'} ${why}`);
}

check(support.normalizeHandle('@GetIGFocus ') === 'getigfocus', 'a handle is cleaned before use');
check(
  !support.normalizeHandle('../../etc').includes('/'),
  'and stripped of anything a path could use',
  ` (${support.normalizeHandle('../../etc')})`,
);
check(support.dmUrl() === 'https://ig.me/m/getigfocus', 'the DM link points at the account');
check(support.dmStarterKey('request') === 'dmStartRequest', 'each topic has its own opening line');
check(support.partnerInitial('mota6em') === 'M', 'a seat with no picture falls back to an initial');

console.log('\nthe picture bundled for a partner');

{
  /*
   * A partner's picture is a file dropped into public/partners, named after
   * the handle. Nothing in the code lists them, so the only thing that can go
   * wrong is the path: a handle that arrives with an @, in capitals, or with
   * something in it that has no business in a filename.
   */
  const [jpg, png] = support.partnerImages('mota6em');
  check(jpg === '/partners/mota6em.jpg', 'a handle becomes a path under the partners folder', ` (${jpg})`);
  check(png === '/partners/mota6em.png', 'and a PNG is looked for as well as a JPG');

  check(support.partnerImages('@Mota6em')[0] === '/partners/mota6em.jpg', 'an @ and capitals are normalised away');
  const climb = support.partnerImages('../../etc/passwd')[0];
  check(
    climb.startsWith('/partners/') && !climb.slice('/partners/'.length).includes('/'),
    'a handle that tries to climb out of the folder stays one flat filename inside it',
    ` (${climb})`,
  );
  check(support.partnerImages('  ').length === 0, 'a handle with nothing in it asks for no file at all');

  const seats = support.PARTNERS.map((partner) => support.partnerImages(partner.handle)[0]);
  check(
    seats.every((path) => path.startsWith('/partners/')),
    'every partner on the board has a path to drop a picture at',
  );
}

console.log('\nwhich seat is next');

/*
 * The wall says "Claim your seat", not "Donate", so what the seats say about
 * themselves is the one thing that can be wrong — and the cases worth pinning
 * down are the ones a person about to pay would ask about: what orders the
 * wall, what a tie does, what a full wall costs to get onto, and what the top
 * seat costs to take.
 */
{
  const seat = (n) => Array.from({ length: n }, (_, i) => ({ handle: `a${i}`, usd: 10, since: '2026-09-01' }));
  check(support.openSeat([], 3) === 1, 'an empty wall offers the first seat');
  check(support.openSeat(seat(1), 3) === 2, 'one taken, and the next one is offered');
  check(support.openSeat(seat(3), 3) === null, 'a full wall offers no seat at all');
  check(support.openSeat(support.PARTNERS) !== 0, 'the shipped board resolves to a seat or to null');

  check(support.topSeatUsd([]) === 0, 'nothing pledged is nothing to beat');
  check(
    support.topSeatUsd([{ handle: 'a', usd: 5, since: '2026-09-01' }, { handle: 'b', usd: 40, since: '2026-09-02' }]) === 40,
    'and what it takes to beat the top is the top, not the last one listed',
  );
}

console.log('\nwhat orders the wall');

/*
 * The order is the promise: the most given sits highest, and a later payment
 * that only matches an earlier one does not bump it. Both halves of that are
 * what a person is trusting when they put money on seat two.
 */
{
  const late = { handle: 'late', usd: 50, since: '2026-09-10' };
  const early = { handle: 'early', usd: 50, since: '2026-09-01' };
  const most = { handle: 'most', usd: 200, since: '2026-09-12' };
  const ranked = support.rankPartners([late, most, early]);
  check(
    ranked.map((p) => p.handle).join() === 'most,early,late',
    'the most given sits first, and a tie keeps whoever was there first',
    ` (${ranked.map((p) => p.handle).join(' > ')})`,
  );
  check(
    support.rankPartners([late, early]).map((p) => p.handle).join() ===
      support.rankPartners([early, late]).map((p) => p.handle).join(),
    'and the order does not depend on the order they were typed in',
  );
  const twin = { handle: 'aaa', usd: 50, since: '2026-09-10' };
  check(
    support.rankPartners([late, twin])[0].handle === 'aaa',
    'two identical seats still fall in one fixed order',
  );

  check(support.seatUsd([most, early, late], 1) === 200, 'seat one holds the top amount');
  check(support.seatUsd([most, early, late], 3) === 50, 'and seat three the lowest on the wall');
  check(support.seatUsd([most], 2) === 0, 'an empty seat holds nothing');

  check(support.entryUsd([most], 3) === 0, 'while a seat is open, any amount gets on');
  check(
    support.entryUsd([most, early, late], 3) === 50,
    'on a full wall, getting on means beating the last seat — not the first',
  );

  for (const partner of support.PARTNERS) {
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(partner.since) && !Number.isNaN(Date.parse(partner.since)),
      `@${partner.handle} carries the date the seat was taken`,
      ` (${partner.since})`,
    );
  }
  check(support.formatSince('2026-08-20', 'en') === 'Aug 2026', 'a seat says since when, as a month', ` (${support.formatSince('2026-08-20', 'en')})`);
  check(support.formatSince('2026-08-20', 'de') === 'Aug. 2026', 'in the reader\'s own language', ` (${support.formatSince('2026-08-20', 'de')})`);
  check(support.wallVersion() === '', 'outside an extension the wall has no version to claim');
}

console.log('\nwhere the links go');

{
  check(
    support.LINKS.contribute === 'https://github.com/mota6em/igfocus',
    'the Contribute link points at the repository that exists',
  );
  check(
    support.LINKS.ledger.startsWith(`${support.LINKS.contribute}/blob/`) &&
      support.LINKS.ledger.endsWith('src/config/support.ts'),
    'and the ledger link opens this very file in it',
  );
}

console.log('\nthe one request for a review');

{
  const DAY = 24 * 60 * 60 * 1000;
  const now = 100 * DAY;
  const { reviewDue, reviewUrl, REVIEW_AFTER_MS } = support;
  check(REVIEW_AFTER_MS === 7 * DAY, 'it waits a week');
  check(!reviewDue(now - 6 * DAY, false, true, now), 'six days in is too soon');
  check(reviewDue(now - 7 * DAY, false, true, now), 'seven days in, with something on, it is due');
  check(!reviewDue(now - 30 * DAY, false, false, now), 'never while nothing is switched on');
  check(!reviewDue(now - 30 * DAY, true, true, now), 'never twice');
  check(!reviewDue(0, false, true, now), 'and never without an install date to count from');
  check(reviewDue(now - 2 * DAY, false, true, now, 4), 'two days in, after four achievements, it is due sooner');
  check(!reviewDue(now - 1 * DAY, false, true, now, 9), 'but never on the first day');
  check(!reviewDue(now - 3 * DAY, false, true, now, 3), 'nor before the fourth');
  check(reviewUrl('chrome').includes('chromewebstore.google.com'), 'Chrome is sent to the Web Store');
  check(reviewUrl('firefox').includes('addons.mozilla.org'), 'Firefox to AMO');
  check(reviewUrl('edge').includes('microsoftedge.microsoft.com'), 'Edge to its add-ons store');
  check(reviewUrl('anything-else') === reviewUrl('chrome'), 'and an unknown build to the Web Store');
}

console.log('\nthe opening line lands in the box');

/** A DM thread with Instagram's composer in it, and a draft waiting. */
async function page({ url = 'https://www.instagram.com/direct/t/17999/', draft, body }) {
  const dom = new JSDOM(
    `<!doctype html><html><body>${
      body ??
      `<div role="textbox" contenteditable="true" aria-label="Message"></div>`
    }</body></html>`,
    { url, runScripts: 'outside-only', pretendToBeVisual: true },
  );

  const { window } = dom;
  window.__igfState = { enabled: true, settings: {}, lang: 'en', dmDraft: draft ?? null };

  // jsdom has no editor behind execCommand, so this is the editor: it does what
  // Instagram's does with an insertText — puts the text in at the caret.
  const commands = [];
  window.document.execCommand = (name, _ui, value) => {
    commands.push({ name, value });
    const target = window.document.activeElement;
    if (name === 'insertText' && target) target.textContent += value;
    return true;
  };

  window.eval(draftCode);
  await window.__dm.main();
  await settle();

  const composer = window.document.querySelector('[role="textbox"], textarea');
  return {
    window,
    commands,
    text: () => (composer ? (composer.value ?? composer.textContent) : ''),
    draft: () => window.__igfStorage.state.dmDraft,
    focused: () => window.document.activeElement === composer,
  };
}

const fresh = () => ({ handle: 'getigfocus', text: 'HI IGFOCUS 👋 I need help with: ', at: Date.now() });

{
  const p = await page({ draft: fresh() });
  check(p.text() === 'HI IGFOCUS 👋 I need help with: ', 'a fresh draft is typed into the composer');
  check(p.focused(), 'with the box focused, ready to keep typing');
  check(p.commands[0]?.name === 'insertText', 'as an insertText, not an assignment', ` (${p.commands[0]?.name})`);
  check(p.draft() === null, 'and the draft is spent');
}

{
  const p = await page({
    draft: fresh(),
    body: '<textarea placeholder="Message..."></textarea>',
  });
  check(p.text().startsWith('HI IGFOCUS'), 'a plain textarea composer works too');
}

console.log('\nand nowhere else');

{
  const stale = { ...fresh(), at: Date.now() - support.DM_DRAFT_TTL - 1000 };
  const p = await page({ draft: stale });
  check(p.text() === '', 'a draft older than its window is never typed');
  check(p.draft() === null, 'and is thrown away rather than left waiting');
}

{
  const p = await page({
    draft: fresh(),
    body: '<div role="textbox" contenteditable="true">a message I was writing</div>',
  });
  check(p.text() === 'a message I was writing', 'a composer with something in it is left alone');
}

{
  const p = await page({ url: 'https://www.instagram.com/natgeo/', draft: fresh() });
  check(p.text() === '', 'nothing is typed outside a chat');
  check(p.draft() !== null, 'and the draft survives for the tab it was meant for');
}

{
  const p = await page({ draft: null });
  check(p.text() === '', 'no draft, no text');
}

{
  // Two tabs, one draft: the second finds it already claimed.
  const draft = fresh();
  const first = await page({ draft });
  const second = await page({ draft: first.draft() });
  check(first.text().startsWith('HI IGFOCUS'), 'the tab that claims it gets the line');
  check(second.text() === '', 'a second tab racing for the same draft gets nothing');
}

console.log(failures === 0 ? '\nall good\n' : `\n${failures} failing\n`);
process.exit(failures === 0 ? 0 : 1);
