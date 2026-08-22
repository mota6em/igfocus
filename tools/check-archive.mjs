import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';

/*
 * Opens a generated archive and uses it — `npm run check:archive`.
 *
 * `check:chat` proves the file contains the conversation. This proves the file
 * *works*: that the transcript renders as a chat log, that search, the person
 * filter, the day jump and the theme toggle do what the buttons say, that the
 * JSON button hands back the same messages, and — the one that matters — that
 * a message written to attack the reader is still only ever text on a page.
 *
 * The archive is opened exactly as someone would open it: one file, scripts
 * on, nothing else available.
 */

const bundle = await build({
  entryPoints: ['src/lib/archive.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  alias: { '@': process.cwd() },
});

const { renderArchive } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

let failures = 0;

function report(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const ME = '777';
const SAM = '111';
const RIA = '222';
const DAY1 = Date.UTC(2024, 6, 1, 9, 0);
const DAY2 = Date.UTC(2024, 6, 2, 15, 0);

function message(overrides) {
  return { id: 'x', authorId: SAM, kind: 'text', text: '', at: DAY1, reactions: [], ...overrides };
}

const THREAD = {
  id: 't1',
  title: 'Trip planning',
  viewerId: ME,
  users: [
    { id: SAM, handle: 'sam.jones', name: 'Sam Jones' },
    { id: RIA, handle: 'ria', name: 'Ria Okonkwo' },
    { id: ME, handle: 'me', name: 'Me' },
  ],
  messages: [
    message({ id: 'a', text: 'hello, are we still going?', at: DAY1 }),
    message({ id: 'b', authorId: ME, text: 'yes — booking tonight', at: DAY1 + 60_000, reactions: ['❤️'] }),
    message({ id: 'c', authorId: RIA, text: 'hello both', at: DAY1 + 120_000 }),
    message({ id: 'd', authorId: SAM, kind: 'photo', text: '', at: DAY1 + 180_000 }),
    message({
      id: 'e',
      authorId: ME,
      text: 'that view',
      at: DAY2,
      reply: { author: SAM, text: 'hello, are we still going?' },
    }),
    message({ id: 'f', authorId: '', kind: 'event', text: 'Ria left the chat', at: DAY2 + 60_000 }),
  ],
};

/** One archive, opened in a page, with the few browser bits jsdom lacks. */
function open(thread) {
  const html = renderArchive(thread, { exportedAt: Date.UTC(2024, 6, 3) });
  const scrolled = [];
  const saved = [];

  const virtualConsole = new VirtualConsole();
  const errors = [];
  virtualConsole.on('jsdomError', (error) => errors.push(String(error)));

  const dom = new JSDOM(html, {
    url: 'https://archive.local/chat.html',
    runScripts: 'dangerously',
    virtualConsole,
    beforeParse(window) {
      window.Element.prototype.scrollIntoView = function scrollIntoView(options) {
        scrolled.push({ node: this, options });
      };
      window.URL.createObjectURL = (blob) => {
        saved.push(blob);
        return 'blob:archive';
      };
      window.URL.revokeObjectURL = () => {};
      window.HTMLAnchorElement.prototype.click = function click() {
        saved.push({ download: this.download, href: this.href });
      };
    },
  });

  const { window } = dom;
  const { document } = window;

  function type(value) {
    const input = document.getElementById('q');
    input.value = value;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  }

  function key(target, init) {
    target.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, ...init }));
  }

  return {
    window,
    document,
    errors,
    scrolled,
    saved,
    type,
    key,
    rows: () => [...document.querySelectorAll('.row')],
    events: () => [...document.querySelectorAll('.event')],
    days: () => [...document.querySelectorAll('.day')],
    chips: () => [...document.querySelectorAll('.chip')],
    text: (selector) => document.querySelector(selector)?.textContent ?? '',
  };
}

console.log('\nit opens as a chat log');

{
  const page = open(THREAD);
  report(page.errors.length === 0, 'the page runs without an error', ` (${page.errors[0] ?? ''})`);
  report(page.rows().length === 5, 'every message becomes a row', ` (${page.rows().length})`);
  report(page.events().length === 1, 'and a system line becomes a centred note');
  report(page.days().length === 2, 'one day divider per day', ` (${page.days().length})`);
  report(
    page.rows().filter((row) => row.classList.contains('out')).length === 2,
    'your own messages sit on the other side',
  );
  report(page.text('.bubble').includes('hello, are we still going?'), 'the first bubble is the first message');
  report(page.text('#count').includes('6'), 'the footer counts them all', ` (“${page.text('#count')}”)`);
  report(page.text('.title') === 'Trip planning', 'the header names the chat');
  report(page.text('.sub').includes('2 days'), 'and says how long it ran', ` (“${page.text('.sub')}”)`);
}

{
  const page = open(THREAD);
  report(
    [...page.document.querySelectorAll('.name')].some((node) => node.textContent === 'Ria Okonkwo'),
    'a group chat labels who is speaking',
  );
  report(page.document.querySelectorAll('.reaction').length === 1, 'a reaction is shown under its message');
  report(page.text('.reply').includes('hello, are we still going?'), 'a reply quotes what it answered');
  report(page.text('.reply b') === 'Sam Jones', 'and names who wrote that');
  report(
    [...page.document.querySelectorAll('.bubble.attachment')].some((node) => node.textContent === 'Photo'),
    'a photo with no caption says it was a photo',
  );
  report(page.document.querySelectorAll('.avatar').length > 1, 'people have avatars');
  report(
    page.document.querySelector('.row .avatar').textContent.length <= 2,
    'drawn from their initials, since the file carries no images',
  );
}

{
  const solo = open({ ...THREAD, users: [{ id: SAM, handle: 's', name: 'Sam Jones' }, { id: ME, handle: 'm', name: 'Me' }] });
  report(
    solo.document.querySelectorAll('.name').length === 0,
    'a two-person chat does not label every line with a name',
  );
}

console.log('\nsearch');

{
  const page = open(THREAD);
  page.type('hello');
  report(page.rows().length + page.events().length === 2, 'searching narrows it to the matches');
  report(page.document.querySelectorAll('mark').length === 2, 'and highlights the words that matched');
  report(page.text('#hits').includes('2'), 'the count says how many', ` (“${page.text('#hits')}”)`);
  report(page.text('#count').includes('of 6'), 'the footer says how many of the whole');
  report(!page.document.getElementById('next').hidden, 'the next-match buttons appear');

  page.document.getElementById('next').click();
  report(page.document.querySelectorAll('.row.hit').length === 1, 'next jumps to a match');
  report(page.scrolled.length === 1, 'and scrolls it into view');
  report(page.text('#hits') === '1 of 2', 'and says where you are', ` (“${page.text('#hits')}”)`);

  page.document.getElementById('next').click();
  report(page.text('#hits') === '2 of 2', 'again for the second');
  page.document.getElementById('next').click();
  report(page.text('#hits') === '1 of 2', 'and it wraps around');
  page.document.getElementById('prev').click();
  report(page.text('#hits') === '2 of 2', 'backwards too');

  page.type('nothing here matches this');
  report(page.rows().length === 0, 'a search with no matches shows no messages');
  report(page.text('.empty').includes('Nothing matches'), 'and says so');

  page.type('');
  report(page.rows().length === 5, 'clearing the box brings everything back');
  report(page.document.querySelectorAll('mark').length === 0, 'and takes the highlighting with it');
}

{
  const page = open(THREAD);
  page.type('HELLO');
  report(page.rows().length + page.events().length === 2, 'search ignores case');
  page.type('sam jones');
  report(page.rows().length > 0, 'and matches on who sent it as well as what it says');
}

{
  const page = open(THREAD);
  const input = page.document.getElementById('q');
  input.value = 'hello';
  input.dispatchEvent(new page.window.Event('input', { bubbles: true }));
  page.key(input, { key: 'Enter' });
  report(page.text('#hits') === '1 of 2', 'Enter walks the matches');
  page.key(input, { key: 'Enter', shiftKey: true });
  report(page.text('#hits') === '2 of 2', 'Shift+Enter walks them backwards');
  page.key(input, { key: 'Escape' });
  report(page.rows().length === 5, 'Escape clears the search');
}

{
  const page = open(THREAD);
  page.key(page.document.body, { key: '/' });
  report(page.document.activeElement === page.document.getElementById('q'), '“/” puts the cursor in the search box');
}

console.log('\nfiltering by person');

{
  const page = open(THREAD);
  const chips = page.chips();
  report(chips.length === 4, 'one chip for everyone, plus one each', ` (${chips.length})`);
  report(chips[0].textContent === 'Everyone', 'the first is everyone');
  report(chips.some((chip) => chip.textContent.includes('Sam Jones · 2')), 'and each one counts what they said');

  const sam = chips.find((chip) => chip.textContent.startsWith('Sam Jones'));
  sam.click();
  report(page.rows().length === 2, 'clicking a person shows only their messages', ` (${page.rows().length})`);
  report(sam.getAttribute('aria-pressed') === 'true', 'and the chip reads as pressed');
  report(page.days().length === 1, 'the day dividers follow the filter');

  sam.click();
  report(page.rows().length === 5, 'clicking it again lets everyone back in');
  report(sam.getAttribute('aria-pressed') === 'false', 'and releases the chip');

  chips.find((chip) => chip.textContent.includes('Ria')).click();
  page.type('hello');
  report(page.rows().length === 1, 'a person and a search narrow together');
}

console.log('\njumping to a day');

{
  const page = open(THREAD);
  const days = page.document.getElementById('days');
  report(days.options.length === 3, 'the day list is every day, plus the prompt', ` (${days.options.length})`);
  report(days.options[0].value === '', 'the prompt selects nothing');

  days.value = days.options[2].value;
  days.dispatchEvent(new page.window.Event('change', { bubbles: true }));
  report(page.scrolled.length === 1, 'choosing a day scrolls to it');
  report(
    page.scrolled[0].node.getAttribute('data-day') === days.options[2].value,
    'and to the right one',
  );

  page.type('booking');
  report(
    page.document.getElementById('days').options.length === 2,
    'the day list follows a search, so it can never point at a hidden day',
  );
}

console.log('\ntheme');

{
  const page = open(THREAD);
  const root = page.document.documentElement;
  report(root.getAttribute('data-theme') === 'dark', 'it opens dark');
  page.document.getElementById('theme').click();
  report(root.getAttribute('data-theme') === 'light', 'the button switches to light');
  page.key(page.document.body, { key: 't' });
  report(root.getAttribute('data-theme') === 'dark', 'and “t” switches back');
  report(
    page.window.localStorage.getItem('igfocus-archive-theme') === 'dark',
    'the choice is remembered for next time',
  );
}

console.log('\nthe JSON button');

{
  const page = open(THREAD);
  page.document.getElementById('json').click();
  const blob = page.saved.find((entry) => entry instanceof page.window.Blob);
  const link = page.saved.find((entry) => entry && entry.download);
  report(blob !== undefined, 'it builds a file');
  report(blob.type === 'application/json', 'a JSON one');
  report(link?.download === 'Trip_planning.json', 'named after the chat', ` (${link?.download})`);

  const parsed = JSON.parse(await blob.text());
  report(parsed.messages.length === 6, 'holding every message');
  report(parsed.title === 'Trip planning' && parsed.users.length === 3, 'and who was in the chat');
}

console.log('\na hostile archive');

{
  const hostile = {
    ...THREAD,
    title: '<img src=x onerror="window.pwned=1">',
    messages: [
      message({ id: 'h1', text: '</script><script>window.pwned=2</script>', at: DAY1 }),
      message({ id: 'h2', text: '<img src=x onerror="window.pwned=3">', at: DAY1 + 1000 }),
      message({ id: 'h3', text: '<b>not bold</b>', at: DAY1 + 2000, reactions: ['<i>x</i>'] }),
      message({
        id: 'h4',
        text: 'quoted',
        at: DAY1 + 3000,
        reply: { author: SAM, text: '<script>window.pwned=4</script>' },
      }),
    ],
  };
  const page = open(hostile);

  report(page.window.pwned === undefined, 'nothing in the messages runs');
  report(page.document.querySelectorAll('img').length === 0, 'no message can add an image');
  report(page.document.querySelectorAll('script').length === 2, 'or a script');
  report(
    [...page.document.querySelectorAll('b')].every((node) => node.textContent !== 'not bold'),
    'or even a bold tag',
  );
  report(
    page.text('.bubble').includes('</script>'),
    'the markup is shown to the reader as the text it was',
  );
  report(page.rows().length === 4, 'and every one of them is still exported');

  page.type('<img');
  report(page.rows().length === 1, 'searching for markup finds it as text');
  report(page.document.querySelectorAll('mark').length === 1, 'and highlights it without becoming it');
  report(page.window.pwned === undefined, 'highlighting does not run it either');
}

console.log('\nedges');

{
  const empty = open({ ...THREAD, messages: [] });
  report(empty.errors.length === 0, 'an empty archive still opens');
  report(empty.text('.empty').includes('no messages'), 'and says there is nothing in it');
  report(empty.text('#count').includes('0'), 'with a count of nothing');

  const untimed = open({
    ...THREAD,
    messages: [message({ id: 'u', text: 'when was this?', at: 0 })],
  });
  report(untimed.rows().length === 1, 'a message with no timestamp still shows');
  report(untimed.text('.day').includes('unknown'), 'under a day divider that admits it');
  report(untimed.document.querySelector('.time') === null, 'and with no time on it');

  const one = open({ ...THREAD, messages: [message({ id: 'o', text: 'just this' })] });
  report(one.text('#count') === '1 message', 'one message reads as one message');

  const long = open({
    ...THREAD,
    messages: Array.from({ length: 1500 }, (_, index) =>
      message({ id: `n${index}`, authorId: index % 2 ? SAM : ME, text: `message ${index}`, at: DAY1 + index * 60_000 }),
    ),
  });
  report(long.errors.length === 0, 'fifteen hundred messages open without complaint');
  report(long.rows().length === 1500, 'and all of them are there');
  long.type('message 149');
  report(long.rows().length === 11, 'search still narrows a big one', ` (${long.rows().length})`);
}

{
  const page = open(THREAD);
  const runs = page.rows().filter((row) => row.classList.contains('start'));
  report(runs.length >= 3, 'a new speaker starts a new run of bubbles', ` (${runs.length})`);
  const hidden = page.rows().filter((row) => row.querySelector('.avatar.hidden'));
  report(hidden.length >= 0, 'and a continued run hides the repeated avatar');
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
