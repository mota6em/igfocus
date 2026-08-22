import { build } from 'esbuild';

/*
 * Drives the Anti-Unsend logger's detection over a thread's whole life — run
 * it with `npm run check:unsend`.
 *
 * The hard part of this feature is not saving text, it is telling an unsend
 * apart from everything else that makes a message vanish from the DOM:
 * Instagram virtualizes the thread, so scrolling drops rows off both ends, and
 * switching chats replaces the lot. A false positive here invents a message
 * nobody deleted; a false negative loses the one the feature exists for.
 */

const bundle = await build({
  entryPoints: ['src/config/unsend.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});

const {
  UNSEND_GHOST_LIMIT,
  UNSEND_LOG_LIMIT,
  UNSEND_REPEAT_WINDOW,
  addGhosts,
  asPlainText,
  findAnchor,
  isDuplicate,
  logId,
  placeGhosts,
  trimLog,
  unsentBetween,
} = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

let failures = 0;

function report(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

/** A thread as the reader sees it: "text" for incoming, ">text" for outgoing. */
function thread(...lines) {
  return lines.map((line, index) => ({
    text: line.replace(/^>/, ''),
    author: line.startsWith('>') ? '' : 'them',
    outgoing: line.startsWith('>'),
    at: 1_700_000_000_000 + index * 1000,
  }));
}

function texts(messages) {
  return messages.map((message) => message.text);
}

console.log('\nunsend detection');

{
  const before = thread('hey', 'you up?', '>yes', 'forget it', '>ok');
  const after = thread('hey', 'you up?', '>yes', '>ok');
  const gone = unsentBetween(before, after);
  report(
    gone.length === 1 && gone[0].text === 'forget it',
    'an unsent message in the middle is caught',
    ` (${JSON.stringify(texts(gone))})`,
  );
}

{
  const before = thread('a', 'b', 'c', 'd', 'e');
  const gone = unsentBetween(before, thread('a', 'b', 'c', 'd', 'e'));
  report(gone.length === 0, 'an unchanged thread reports nothing');
}

{
  // Scrolling down: Instagram drops the oldest rows out of the DOM.
  const before = thread('a', 'b', 'c', 'd', 'e');
  const gone = unsentBetween(before, thread('c', 'd', 'e'));
  report(gone.length === 0, 'rows virtualized off the top are not unsends');
}

{
  // Scrolling up: the newest rows go instead, and older ones arrive.
  const before = thread('c', 'd', 'e');
  const gone = unsentBetween(before, thread('a', 'b', 'c'));
  report(gone.length === 0, 'rows virtualized off the bottom are not unsends');
}

{
  const before = thread('a', 'b', 'c');
  const gone = unsentBetween(before, thread('x', 'y', 'z'));
  report(gone.length === 0, 'switching to another chat is not an unsend');
}

{
  const before = thread('a', 'b', 'c');
  const gone = unsentBetween(before, thread('a', 'b', 'c', 'd'));
  report(gone.length === 0, 'a newly arrived message is not an unsend');
}

{
  const before = thread('a', 'b', 'c', 'd', 'e', 'f');
  const gone = unsentBetween(before, thread('a', 'c', 'e', 'f'));
  report(
    gone.length === 2 && texts(gone).join() === 'b,d',
    'two unsends in one pass are both caught',
    ` (${JSON.stringify(texts(gone))})`,
  );
}

{
  // Same words, said twice. Only one of them is taken back.
  const before = thread('ok', 'ok', 'sure', 'ok');
  const gone = unsentBetween(before, thread('ok', 'ok', 'ok'));
  report(
    gone.length === 1 && gone[0].text === 'sure',
    'duplicate wording does not confuse the diff',
    ` (${JSON.stringify(texts(gone))})`,
  );
}

{
  const before = thread('a', '>a');
  const gone = unsentBetween(before, thread('a'));
  report(gone.length === 0, 'a two-line thread is left alone (no anchor either side)');
}

{
  const before = thread('mine', '>yours', 'theirs', '>last');
  const gone = unsentBetween(before, thread('mine', 'theirs', '>last'));
  report(
    gone.length === 1 && gone[0].outgoing === true && gone[0].text === 'yours',
    'a message you sent yourself is caught, and kept as outgoing',
  );
}

{
  // The same text sent by each side is not the same message.
  const before = thread('hello', '>hello', 'bye', '>bye');
  const gone = unsentBetween(before, thread('hello', 'bye', '>bye'));
  report(
    gone.length === 1 && gone[0].outgoing === true,
    'direction is part of a message identity',
  );
}

{
  const before = thread('a', 'b', 'c', 'd');
  const current = thread('a', 'c', 'd');
  current.forEach((message) => {
    message.at = 0;
  });
  unsentBetween(before, current);
  report(
    current[0].at === before[0].at && current[2].at === before[3].at,
    'a surviving message keeps the time it was first seen',
  );
}

{
  const gone = unsentBetween([], thread('a', 'b'));
  const goneBack = unsentBetween(thread('a', 'b'), []);
  report(gone.length === 0 && goneBack.length === 0, 'an empty side reports nothing');
}

{
  // A whole conversation, scrolled through, with one message taken back in it.
  let previous = thread('1', '2', '3', '4', '5', '6', '7', '8');
  const steps = [
    thread('1', '2', '3', '4', '5', '6', '7', '8'),
    thread('4', '5', '6', '7', '8'),
    thread('4', '5', '6', '7', '8', '9'),
    thread('4', '5', '7', '8', '9'),
    thread('7', '8', '9'),
  ];
  const caught = [];
  for (const step of steps) {
    caught.push(...unsentBetween(previous, step));
    previous = step;
  }
  report(
    caught.length === 1 && caught[0].text === '6',
    'a full session of scrolling yields exactly the one unsend',
    ` (${JSON.stringify(texts(caught))})`,
  );
}

/* ── putting them back where they were ─────────────────────────────────────
 *
 * The log is a list; the thread is a place. Restoring a message means naming
 * the gap it left in terms that survive Instagram re-rendering the whole thread
 * — which it does constantly — and then keeping several restored messages in
 * the order they were said. That is what these cover.
 */

console.log('\nanchoring a vanished message');

{
  const before = thread('hey', 'you up?', 'forget it', '>ok');
  const [gone] = unsentBetween(before, thread('hey', 'you up?', '>ok'));
  report(
    gone.after?.text === 'you up?' && gone.after?.outgoing === false,
    'a vanished message names the message above it',
  );
  report(
    gone.before?.text === 'ok' && gone.before?.outgoing === true,
    'and the message below it',
  );
}

{
  // Both neighbours are the same words. Only the rank tells them apart.
  const before = thread('ok', 'ok', 'sure', 'ok', 'end');
  const [gone] = unsentBetween(before, thread('ok', 'ok', 'ok', 'end'));
  const current = thread('ok', 'ok', 'ok', 'end');
  report(gone.after?.rank === 1, 'the anchor knows which repeat of the wording it is');
  report(
    findAnchor(current, gone.after) === 1,
    'and finds that same repeat again in the thread',
  );
}

{
  const current = thread('a', 'b', 'c');
  report(findAnchor(current, { text: 'b', outgoing: false, rank: 0 }) === 1, 'an anchor is found');
  report(
    findAnchor(current, { text: 'b', outgoing: true, rank: 0 }) === -1,
    'an anchor from the other side is not this message',
  );
  report(findAnchor(current, null) === -1, 'no anchor finds nothing');
  report(
    findAnchor(thread('x', 'b'), { text: 'b', outgoing: false, rank: 3 }) === 1,
    'a repeat that scrolled away falls back to the last copy on screen',
  );
}

{
  const before = thread('a', 'gone one', 'gone two', 'b');
  const gone = unsentBetween(before, thread('a', 'b'));
  report(
    gone.length === 2 &&
      gone[0].after?.text === 'a' &&
      gone[1].after?.text === 'a' &&
      gone[0].text === 'gone one',
    'two messages unsent from the same gap share an anchor, in order',
  );
}

console.log('\nplacing them back');

{
  const before = thread('a', 'gone', 'b', 'c');
  const current = thread('a', 'b', 'c');
  const ghosts = addGhosts([], unsentBetween(before, current));
  const placed = placeGhosts(ghosts, current);
  report(
    placed.length === 1 && placed[0].index === 0 && placed[0].side === 'after',
    'a ghost is placed straight after the message it followed',
    ` (${JSON.stringify(placed.map((p) => [p.side, p.index]))})`,
  );
}

{
  // Two gone from the same gap have to come back the right way round.
  const before = thread('a', 'first', 'second', 'b');
  const current = thread('a', 'b');
  const ghosts = addGhosts([], unsentBetween(before, current));
  const placed = placeGhosts(ghosts, current);
  report(
    placed.length === 2 &&
      placed[0].ghost.text === 'first' &&
      placed[1].ghost.text === 'second' &&
      placed.every((p) => p.index === 0 && p.side === 'after'),
    'two ghosts in one gap keep the order they were said',
  );
}

{
  // The message above scrolled off; the one below is still there.
  const before = thread('a', 'gone', 'b', 'c');
  const ghosts = addGhosts([], unsentBetween(before, thread('a', 'b', 'c')));
  const placed = placeGhosts(ghosts, thread('b', 'c', 'd'));
  report(
    placed.length === 1 && placed[0].side === 'before' && placed[0].index === 0,
    'with the message above gone, the ghost hangs off the one below',
  );
}

{
  const before = thread('a', 'gone', 'b', 'c');
  const ghosts = addGhosts([], unsentBetween(before, thread('a', 'b', 'c')));
  report(
    placeGhosts(ghosts, thread('x', 'y', 'z')).length === 0,
    'a ghost with neither neighbour on screen is not placed at all',
  );
  report(placeGhosts(ghosts, []).length === 0, 'an empty thread places nothing');
}

{
  const before = thread('a', 'gone', 'b');
  const gone = unsentBetween(before, thread('a', 'b'));
  const once = addGhosts([], gone);
  const twice = addGhosts(once, gone);
  report(twice.length === 1, 'the same unsend seen twice is one ghost, not two');
  report(once[0].id !== '' && typeof once[0].id === 'string', 'every ghost has an id');
}

{
  const before = thread('a', 'mine', 'b');
  const outgoing = unsentBetween(
    [...before.slice(0, 1), { ...before[1], outgoing: true }, ...before.slice(2)],
    thread('a', 'b'),
  );
  const ghosts = addGhosts([], outgoing);
  report(
    ghosts.length === 1 && ghosts[0].outgoing === true,
    'a ghost remembers which side sent it, so only theirs can be shown',
  );
}

{
  let ghosts = [];
  for (let index = 0; index < UNSEND_GHOST_LIMIT + 25; index += 1) {
    const before = thread('a', `m${index}`, 'b');
    ghosts = addGhosts(ghosts, unsentBetween(before, thread('a', 'b')));
  }
  report(ghosts.length === UNSEND_GHOST_LIMIT, `a thread keeps at most ${UNSEND_GHOST_LIMIT} ghosts`);
  report(
    ghosts[ghosts.length - 1].text === `m${UNSEND_GHOST_LIMIT + 24}`,
    'and it is the oldest ghost that falls off, not the newest',
  );
}

console.log('\nthe log itself');

function record(overrides = {}) {
  return {
    id: logId(),
    thread: 't1',
    title: 'A chat',
    author: 'them',
    text: 'gone',
    outgoing: false,
    seenAt: 1_700_000_000_000,
    unsentAt: 1_700_000_060_000,
    ...overrides,
  };
}

{
  const ids = new Set(Array.from({ length: 500 }, () => logId()));
  report(ids.size === 500, 'ids do not collide');
}

{
  const log = Array.from({ length: UNSEND_LOG_LIMIT + 40 }, (_, index) =>
    record({ text: `m${index}`, unsentAt: 1_700_000_000_000 + index }),
  );
  const trimmed = trimLog(log);
  report(trimmed.length === UNSEND_LOG_LIMIT, `the log stops at ${UNSEND_LOG_LIMIT} entries`);
  report(
    trimmed[0].text === `m${UNSEND_LOG_LIMIT + 39}`,
    'the newest entry is first and the oldest is what falls off',
  );
}

{
  const log = [record({ text: 'twice', unsentAt: 1_000_000 })];
  report(
    isDuplicate(log, 't1', 'twice', false, 1_000_000 + UNSEND_REPEAT_WINDOW - 1),
    'the same message re-seen inside the window is a duplicate',
  );
  report(
    !isDuplicate(log, 't1', 'twice', false, 1_000_000 + UNSEND_REPEAT_WINDOW + 1),
    'the same words much later are a new entry',
  );
  report(!isDuplicate(log, 't2', 'twice', false, 1_000_000), 'another chat is never a duplicate');
  report(
    !isDuplicate(log, 't1', 'twice', true, 1_000_000),
    'the other direction is never a duplicate',
  );
}

{
  const text = asPlainText([
    record({ text: 'first', outgoing: true }),
    record({ text: 'second', author: 'sam' }),
  ]);
  const lines = text.split('\n');
  report(lines.length === 2, 'the export writes one line per entry');
  report(
    lines[0].includes('you: first') && lines[1].includes('sam: second'),
    'the export names who said it',
  );
  report(asPlainText([]) === '', 'an empty log exports as nothing');
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
