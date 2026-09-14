import fs from 'node:fs';
import path from 'node:path';
import {
  DESCRIPTION,
  LOCALES,
  NAME_LIMIT,
  NAME_SUFFIX,
  OUT_DIR,
  SUMMARY_LIMIT,
  messagesFor,
  problemsIn,
} from './gen-locales.mjs';

/*
 * The store listing, checked before the store checks it — `npm run check:locales`.
 *
 * A name one character too long or a locale missing its summary is not a bug
 * you find in review; it is a rejected submission, days later. And because the
 * generated files are committed, the other thing worth proving is that they
 * still match the table they came from: a hand-edited messages.json would
 * survive every other check in this repo.
 */

let failures = 0;

function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

console.log('\nwhat the store will accept');

for (const locale of LOCALES) {
  const problems = problemsIn(locale);
  check(problems.length === 0, `${locale}`, problems.length > 0 ? ` → ${problems.join('; ')}` : '');
}

console.log('\nwhat is on disk');

{
  const onDisk = fs.existsSync(OUT_DIR) ? fs.readdirSync(OUT_DIR).sort() : [];
  check(
    onDisk.join() === [...LOCALES].sort().join(),
    `every locale in the table has a folder, and no folder is left over`,
    ` (${onDisk.length} of ${LOCALES.length})`,
  );

  let stale = [];
  for (const locale of LOCALES) {
    const file = path.join(OUT_DIR, locale, 'messages.json');
    if (!fs.existsSync(file)) {
      stale.push(`${locale}: missing`);
      continue;
    }
    const written = fs.readFileSync(file, 'utf8');
    const expected = `${JSON.stringify(messagesFor(locale), null, 2)}\n`;
    if (written !== expected) stale.push(locale);
  }
  check(
    stale.length === 0,
    'and says exactly what the table says',
    stale.length > 0 ? ` → run \`npm run locales\` (${stale.join(', ')})` : '',
  );
}

console.log('\nwhat the store will index');

{
  // The words a person actually types. Not a demand that every language use
  // them — only that the English listing, which most searches land on, still
  // carries the ones the extension can honestly claim. "Instagram" and
  // "anonymously" are the two a story-viewer search is made of, and the
  // summary said neither for three releases.
  const summary = DESCRIPTION.en.toLowerCase();
  for (const term of ['instagram', 'feed', 'reels', 'stories', 'anonymously', 'seen', 'limit', 'download']) {
    check(summary.includes(term), `the English summary says "${term}"`);
  }
  check(
    `IGFocus — ${NAME_SUFFIX.en}`.length <= NAME_LIMIT,
    `the English name fits in ${NAME_LIMIT}`,
    ` (${`IGFocus — ${NAME_SUFFIX.en}`.length})`,
  );

  // The name is the strongest signal the store has, and what an edit loses
  // first is whatever was added last. These four are what the English name is
  // there to carry — and "story" was missing from it for the first two
  // releases, which is a search nobody could have found us with.
  const name = `IGFocus — ${NAME_SUFFIX.en}`.toLowerCase();
  for (const term of ['instagram', 'ghost mode', 'story', 'screen time']) {
    check(name.includes(term), `the English name says "${term}"`);
  }

  // The cap is the budget, and a name that leaves a fifth of it unspent is a
  // search it could have matched. Every language gets within eight characters
  // of it — enough to add a word, never so tight that a locale's own quotation
  // marks or a store-side trim would push it over.
  const short = LOCALES.filter((locale) => [...`IGFocus — ${NAME_SUFFIX[locale]}`].length < NAME_LIMIT - 8);
  check(short.length === 0, 'every name spends its budget', short.length > 0 ? ` → ${short.join(', ')}` : '');
  check(DESCRIPTION.en.length <= SUMMARY_LIMIT, `and the summary in ${SUMMARY_LIMIT}`, ` (${DESCRIPTION.en.length})`);

  // Keyword spam is a rejection, so the copy has to stay sentences. Any word
  // repeated three times or more in one summary is the shape that gets flagged.
  const repeated = [];
  for (const [locale, text] of Object.entries(DESCRIPTION)) {
    const counts = new Map();
    for (const word of text.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []) {
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
    for (const [word, count] of counts) if (count >= 3) repeated.push(`${locale}: ${word}×${count}`);
  }
  check(repeated.length === 0, 'no summary repeats a word like a keyword list', repeated.length > 0 ? ` → ${repeated.join(', ')}` : '');
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
