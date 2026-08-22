import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

/*
 * The chat exporter's logic and the document it writes — `npm run check:chat`.
 *
 * Two things have to hold. The transcript has to be complete and in the right
 * order, because an archive that quietly drops a message is worse than no
 * archive. And the page has to be inert: every character in it came out of
 * someone's messages, and opening a saved file must never be able to run any
 * of it. Both are asserted here against the shapes Direct actually serves.
 */

const bundle = await build({
  entryPoints: ['src/lib/archive.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  alias: { '@': process.cwd() },
});

const source = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`;
const { archiveData, embedJson, escapeHtml, renderArchive } = await import(source);

const chatBundle = await build({
  entryPoints: ['src/config/chat.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  alias: { '@': process.cwd() },
});

const {
  archiveName,
  dayKey,
  harvestThreads,
  mergeThreads,
  messageFrom,
  nameOf,
  normalizeTime,
  threadStats,
  titleOf,
  usersFrom,
} = await import(
  `data:text/javascript;base64,${Buffer.from(chatBundle.outputFiles[0].text).toString('base64')}`
);

let failures = 0;

function report(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const ME = '777';
const SAM = '111';
const RIA = '222';

const US = 1_720_000_000_000_000; // microseconds, as Direct sends them

function item(overrides) {
  return { item_id: `i${Math.random().toString(36).slice(2)}`, item_type: 'text', ...overrides };
}

/** A thread payload in the shape `/api/v1/direct_v2/threads/<id>/` returns. */
const THREAD = {
  status: 'ok',
  thread: {
    thread_id: '340282366841710300949128127200',
    thread_title: 'Sam',
    viewer_id: ME,
    users: [
      { pk: SAM, username: 'sam.jones', full_name: 'Sam Jones' },
      { pk: RIA, username: 'ria', full_name: 'Ria Okonkwo' },
    ],
    items: [
      item({ item_id: 'm3', user_id: SAM, timestamp: US + 200_000_000, text: 'and this is later' }),
      item({ item_id: 'm1', user_id: SAM, timestamp: US, text: 'hey, you around?' }),
      item({
        item_id: 'm2',
        user_id: ME,
        timestamp: US + 100_000_000,
        text: 'here now',
        reactions: { likes: [{ sender_id: SAM }], emojis: [{ emoji: '🔥', sender_id: RIA }] },
      }),
    ],
  },
};

console.log('\nreading a thread');

{
  report(normalizeTime(US) === 1_720_000_000_000, 'microseconds become milliseconds');
  report(normalizeTime(1_720_000_000_000) === 1_720_000_000_000, 'milliseconds are left alone');
  report(normalizeTime(1_720_000_000) === 1_720_000_000_000, 'seconds are scaled up');
  report(normalizeTime(String(US)) === 1_720_000_000_000, 'a timestamp sent as a string still works');
  report(
    normalizeTime(0) === 0 && normalizeTime(-5) === 0 && normalizeTime('nope') === 0 && normalizeTime(null) === 0,
    'nonsense is no time at all',
  );
}

{
  const [thread] = harvestThreads(THREAD);
  report(thread !== undefined, 'a thread response yields a thread');
  report(thread.id === '340282366841710300949128127200', 'with its id');
  report(thread.title === 'Sam' && thread.viewerId === ME, 'its title and who you are');
  report(thread.users.length === 2, 'and everyone in it');
  report(thread.messages.length === 3, 'every message is read', ` (${thread.messages.length})`);
  report(
    thread.messages.map((message) => message.id).join() === 'm1,m2,m3',
    'and they come back oldest first, whatever order they arrived in',
  );
  report(thread.messages[0].at === 1_720_000_000_000, 'timestamps are normalised');
  report(
    thread.messages[1].reactions.join() === '❤️,🔥',
    'reactions come with them',
    ` (${thread.messages[1].reactions.join()})`,
  );
}

console.log('\nevery kind of message');

{
  const kinds = [
    [{ item_type: 'text', text: 'plain' }, 'text', 'plain'],
    [{ item_type: 'like' }, 'like', '❤️'],
    [{ item_type: 'media', media: { media_type: 1 } }, 'photo', ''],
    [{ item_type: 'media', media: { media_type: 2 } }, 'video', ''],
    [{ item_type: 'media', media: { video_versions: [{ url: 'x' }] } }, 'video', ''],
    [
      { item_type: 'media', media: { media_type: 1, caption: { text: 'look at this' } } },
      'photo',
      'look at this',
    ],
    [{ item_type: 'raven_media', visual_media: { media_type: 2 } }, 'video', ''],
    [{ item_type: 'raven_media', visual_media: { media: { media_type: 1 } } }, 'photo', ''],
    [{ item_type: 'raven_media' }, 'photo', ''],
    [{ item_type: 'animated_media' }, 'gif', ''],
    [{ item_type: 'voice_media' }, 'audio', ''],
    [{ item_type: 'link', link: { text: 'https://example.com' } }, 'link', 'https://example.com'],
    [{ item_type: 'reel_share', reel_share: { text: 'seen this?' } }, 'share', 'seen this?'],
    [
      { item_type: 'media_share', media_share: { caption: { text: 'a post' } } },
      'share',
      'a post',
    ],
    [{ item_type: 'clip', clip: { text: '' } }, 'share', ''],
    [
      { item_type: 'action_log', action_log: { description: 'Sam liked a message' } },
      'event',
      'Sam liked a message',
    ],
    [
      { item_type: 'placeholder', placeholder: { message: 'Unavailable' } },
      'unsupported',
      'Unavailable',
    ],
    [{ item_type: 'something_new', text: 'still readable' }, 'text', 'still readable'],
  ];

  for (const [raw, kind, text] of kinds) {
    const message = messageFrom({ item_id: 'x', user_id: SAM, timestamp: US, ...raw });
    report(
      message?.kind === kind && message?.text === text,
      `${raw.item_type} reads as ${kind}`,
      message ? ` (${message.kind}: “${message.text}”)` : ' (dropped)',
    );
  }

  report(
    messageFrom({ item_type: 'unknown_future_thing' }) === null,
    'an item with nothing readable in it is dropped rather than exported blank',
  );
}

{
  const message = messageFrom({
    item_id: 'r',
    user_id: SAM,
    timestamp: US,
    item_type: 'text',
    text: 'yes',
    replied_to_message: { user_id: ME, text: 'are we still on?' },
  });
  report(message.reply?.text === 'are we still on?', 'a reply carries what it replied to');
  report(message.reply?.author === ME, 'and who wrote that');
}

{
  const noId = messageFrom({ user_id: SAM, timestamp: US, item_type: 'text', text: 'no id' });
  const same = messageFrom({ user_id: SAM, timestamp: US, item_type: 'text', text: 'no id' });
  report(noId.id === same.id, 'a message with no id gets a stable one from what it is');
  report(noId.id.length > 0, 'and never an empty one');
}

console.log('\nwhat harvesting must not do');

{
  report(harvestThreads(null).length === 0, 'null is not a thread');
  report(harvestThreads({ thread: { thread_id: 'x', items: [] } }).length === 0, 'nor an empty one');
  report(harvestThreads({ thread: { items: [item({ text: 'a' })] } }).length === 0, 'nor one with no id');
  report(harvestThreads({ status: 'ok' }).length === 0, 'nor an ordinary response');

  const cyclic = { thread: { thread_id: 'c', items: [item({ text: 'inside', timestamp: US })] } };
  cyclic.self = cyclic;
  report(harvestThreads(cyclic).length === 1, 'a cycle terminates and still yields the thread');

  const users = usersFrom([{ pk: 1, username: 'a', full_name: 'A' }, { nothing: true }, null]);
  report(users.length === 1 && users[0].id === '1', 'a user with no id is skipped');
  report(usersFrom(undefined).length === 0, 'so is a missing user list');
}

console.log('\ncollecting the pages of a thread');

{
  const catalog = new Map();
  mergeThreads(catalog, harvestThreads(THREAD));

  const older = {
    thread: {
      thread_id: THREAD.thread.thread_id,
      viewer_id: ME,
      users: THREAD.thread.users,
      items: [
        item({ item_id: 'm0', user_id: RIA, timestamp: US - 500_000_000, text: 'from before' }),
        item({ item_id: 'm1', user_id: SAM, timestamp: US, text: 'hey, you around?' }),
      ],
    },
  };
  mergeThreads(catalog, harvestThreads(older));

  const thread = catalog.get(THREAD.thread.thread_id);
  report(thread.messages.length === 4, 'an older page adds to the same thread', ` (${thread.messages.length})`);
  report(
    thread.messages.map((message) => message.id).join() === 'm0,m1,m2,m3',
    'and the whole thing stays in order',
  );
  report(thread.title === 'Sam', 'a page without a title does not erase the one we had');

  const reacted = {
    thread: {
      thread_id: THREAD.thread.thread_id,
      items: [item({ item_id: 'm0', user_id: RIA, timestamp: US - 500_000_000, text: 'from before', reactions: { emojis: [{ emoji: '😂' }] } })],
    },
  };
  mergeThreads(catalog, harvestThreads(reacted));
  report(catalog.get(THREAD.thread.thread_id).messages.length === 4, 'the same message twice is still one message');
  report(
    catalog.get(THREAD.thread.thread_id).messages[0].reactions.join() === '😂',
    'and the copy that carries reactions is the one kept',
  );

  const other = { thread: { thread_id: 'another', items: [item({ text: 'elsewhere', timestamp: US })] } };
  mergeThreads(catalog, harvestThreads(other));
  report(catalog.size === 2, 'another chat is another thread');
}

console.log('\nnaming and counting');

{
  const [thread] = harvestThreads(THREAD);
  const stats = threadStats(thread);
  report(stats.messages === 3, 'the message count is the message count');
  report(stats.first === 1_720_000_000_000, 'the first message is the earliest');
  report(stats.last === 1_720_000_000_000 + 200_000, 'and the last is the latest');
  report(stats.perAuthor[0].count === 2 && stats.perAuthor[0].name === 'Sam Jones', 'per-person counts are named');

  report(nameOf(thread, SAM) === 'Sam Jones', 'a known id becomes a name');
  report(nameOf(thread, '999') === 'Unknown', 'an unknown one says so');
  report(nameOf(thread, '') === 'System', 'and no author at all is the system');

  report(titleOf(thread) === 'Sam', 'the thread title is used when there is one');
  report(
    titleOf({ ...thread, title: '' }) === 'Sam Jones, Ria Okonkwo',
    'and the participants when there is not',
    ` (${titleOf({ ...thread, title: '' })})`,
  );
  report(
    titleOf({ id: 'x', title: '', viewerId: '', users: [], messages: [] }) === 'Instagram chat',
    'an anonymous thread still has a name',
  );

  const name = archiveName(thread, Date.UTC(2024, 6, 3, 12));
  report(name.startsWith('IGFocus-chat-Sam-') && name.endsWith('.html'), 'the file is named after the chat', ` (${name})`);
  report(
    !archiveName({ ...thread, title: '../../etc/passwd', users: [] }).includes('..'),
    'a hostile thread title cannot become a path',
  );
  report(dayKey(0) === 'unknown', 'a message with no time has no day');
}

console.log('\nescaping');

{
  report(escapeHtml('<b>&"\'') === '&lt;b&gt;&amp;&quot;&#39;', 'every HTML character is escaped');
  report(escapeHtml('plain') === 'plain', 'and nothing else is touched');

  const nasty = { text: '</script><script>alert(1)</script>', sep: '\u2028\u2029', amp: '&<>' };
  const embedded = embedJson(nasty);
  report(!embedded.includes('</script'), 'embedded JSON can never close its own tag');
  report(!embedded.includes('<') && !embedded.includes('>'), 'and carries no angle brackets at all');
  report(!/[\u2028\u2029]/.test(embedded), 'the two line separators are escaped');
  report(
    JSON.parse(embedded).text === nasty.text && JSON.parse(embedded).sep === nasty.sep,
    'and it still parses back to exactly what went in',
  );
}

console.log('\nthe document');

function threadWith(messages, extra = {}) {
  return {
    id: 't1',
    title: 'Sam',
    viewerId: ME,
    users: [
      { id: SAM, handle: 'sam.jones', name: 'Sam Jones' },
      { id: ME, handle: 'me', name: 'Me' },
    ],
    messages,
    ...extra,
  };
}

const SAMPLE = threadWith([
  { id: 'a', authorId: SAM, kind: 'text', text: 'hey, you around?', at: Date.UTC(2024, 6, 1, 9, 30), reactions: [] },
  { id: 'b', authorId: ME, kind: 'text', text: 'here now', at: Date.UTC(2024, 6, 1, 9, 31), reactions: ['❤️'] },
  { id: 'c', authorId: SAM, kind: 'photo', text: '', at: Date.UTC(2024, 6, 2, 11, 0), reactions: [] },
  { id: 'd', authorId: '', kind: 'event', text: 'Sam left the chat', at: Date.UTC(2024, 6, 2, 11, 5), reactions: [] },
]);

{
  const html = renderArchive(SAMPLE, { exportedAt: Date.UTC(2024, 6, 3) });
  const dom = new JSDOM(html);
  const { document } = dom.window;

  report(html.startsWith('<!doctype html>'), 'it is a whole document');
  report(document.documentElement.getAttribute('data-theme') === 'dark', 'it opens in dark mode');
  report(document.title.includes('Sam'), 'the tab says whose chat it is');
  report(document.querySelectorAll('style').length === 1, 'the styling is inline');
  report(document.querySelectorAll('script').length === 2, 'and so is everything else: two scripts, no more');

  const data = JSON.parse(document.getElementById('igf-data').textContent);
  report(data.messages.length === 4, 'every message is in the file');
  report(data.messages[1].outgoing === true, 'your own messages are marked as yours');
  report(data.messages[0].outgoing === false, 'and theirs are not');
  report(data.messages[0].name === 'Sam Jones', 'each message carries the name it was sent under');
  report(
    JSON.stringify(archiveData(SAMPLE).messages) === JSON.stringify(data.messages),
    'the embedded copy is exactly what the exporter built',
  );

  const noscript = document.querySelector('noscript').textContent;
  report(
    noscript.includes('hey, you around?') && noscript.includes('here now'),
    'the transcript is readable with scripting off',
  );
  report(noscript.includes('[photo]'), 'including what an attachment was');
}

console.log('\nnothing outside the file');

{
  const html = renderArchive(SAMPLE);
  report(!/<link\b/i.test(html), 'no stylesheet link');
  report(!/@import/i.test(html), 'no CSS import');
  report(!/src\s*=\s*["']?https?:/i.test(html), 'nothing is loaded over the network');
  report(!/url\(\s*["']?https?:/i.test(html), 'no remote asset in the CSS either');
  report(!/<img\b/i.test(html), 'no images at all — avatars are drawn from initials');
  report(!/fonts\.googleapis|cdn\./i.test(html), 'no font or CDN host');
  report(/font:.*system-ui|BlinkMacSystemFont/i.test(html), 'the type is the system stack');
}

console.log('\na hostile thread');

const HOSTILE = threadWith(
  [
    {
      id: 'x1',
      authorId: SAM,
      kind: 'text',
      text: '</script><script>window.pwned=1</script>',
      at: Date.UTC(2024, 6, 1, 9),
      reactions: [],
    },
    {
      id: 'x2',
      authorId: SAM,
      kind: 'text',
      text: '"><img src=x onerror="window.pwned=2">',
      at: Date.UTC(2024, 6, 1, 10),
      reactions: ['<b>'],
    },
    {
      id: 'x3',
      authorId: SAM,
      kind: 'text',
      text: 'line\u2028separator\u2029here',
      at: Date.UTC(2024, 6, 1, 11),
      reactions: [],
    },
  ],
  { title: '<img src=x onerror=alert(1)>', users: [{ id: SAM, handle: '</title><script>', name: '</style><script>' }] },
);

{
  const html = renderArchive(HOSTILE);
  const dom = new JSDOM(html);
  const { document } = dom.window;

  report(document.querySelectorAll('script').length === 2, 'a message cannot add a third script');
  report(document.querySelectorAll('img').length === 0, 'nor an image');
  report(document.querySelectorAll('style').length === 1, 'nor a second style block');
  report(!html.includes('<script>window.pwned'), 'the payload never appears as markup');
  report(document.title.includes('<img'), 'and the title is shown as text, tags and all');

  const data = JSON.parse(document.getElementById('igf-data').textContent);
  report(data.messages[0].text === HOSTILE.messages[0].text, 'the text survives intact for the reader');
  report(data.messages[2].text.includes('\u2028'), 'even the line separators');
  report(document.querySelector('noscript').textContent.includes('window.pwned=1'), 'the fallback shows it as text');
}

console.log('\nedges');

{
  const empty = renderArchive(threadWith([]));
  const dom = new JSDOM(empty);
  report(dom.window.document.querySelectorAll('script').length === 2, 'an empty thread still produces a page');
  report(JSON.parse(dom.window.document.getElementById('igf-data').textContent).messages.length === 0, 'with no messages in it');

  const untimed = renderArchive(
    threadWith([{ id: 'u', authorId: SAM, kind: 'text', text: 'when?', at: 0, reactions: [] }]),
  );
  report(untimed.includes('when?') || untimed.includes('when'), 'a message with no timestamp is still exported');

  const long = threadWith(
    Array.from({ length: 2000 }, (_, index) => ({
      id: `n${index}`,
      authorId: index % 2 ? SAM : ME,
      kind: 'text',
      text: `message ${index}`,
      at: Date.UTC(2024, 6, 1) + index * 60_000,
      reactions: [],
    })),
  );
  const big = renderArchive(long);
  report(
    JSON.parse(new JSDOM(big).window.document.getElementById('igf-data').textContent).messages.length === 2000,
    'a two thousand message thread exports whole',
  );
  report(big.length < 3_000_000, 'and the file stays a sane size', ` (${Math.round(big.length / 1024)}kb)`);
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
