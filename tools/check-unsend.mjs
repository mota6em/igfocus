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
  UNSEND_LOG_LIMIT,
  UNSEND_REPEAT_WINDOW,
  asPlainText,
  isDuplicate,
  logId,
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
