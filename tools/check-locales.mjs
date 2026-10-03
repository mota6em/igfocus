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

console.log('\nthe long description, in every language the popup speaks and eight more');

{
  /*
   * The dashboard's cap for the detailed description, the twelve languages
   * the extension's own UI ships in — a listing a person can read in their
   * language for a product that then talks to them in it — and eight more
   * where a large share of the people who use Instagram in a browser search
   * the store in their own language. The dashboard offers a description for
   * every locale in `public/_locales`; one without a file falls back to
   * English.
   */
  const DESCRIPTION_LIMIT = 16_000;
  const UI_LANGS = ['en', 'es', 'pt', 'fr', 'de', 'it', 'tr', 'ru', 'ar', 'hi', 'id', 'zh'];
  const MORE_LANGS = ['hu', 'ja', 'ko', 'pl', 'nl', 'vi', 'uk', 'zh_TW'];
  // A character in these scripts carries a word, so the same text is shorter.
  const DENSE = new Set(['ja', 'ko', 'zh', 'zh_TW']);
  const dir = path.join(process.cwd(), 'store', 'descriptions');
  for (const lang of [...UI_LANGS, ...MORE_LANGS]) {
    const file = path.join(dir, `${lang}.md`);
    if (!fs.existsSync(file)) {
      check(false, `${lang}: store/descriptions/${lang}.md exists`);
      continue;
    }
    const text = fs.readFileSync(file, 'utf8');
    const length = [...text].length;
    const floor = DENSE.has(lang) ? 800 : 1200;
    const problems = [];
    if (length > DESCRIPTION_LIMIT) problems.push(`${length} characters`);
    if (length < floor) problems.push(`only ${length} characters`);
    if (!text.includes('Instagram')) problems.push('does not say Instagram');
    if (!text.includes('IGFocus')) problems.push('does not say IGFocus');
    if (!text.includes('github.com/mota6em/igfocus')) problems.push('no link to the source');
    // The store's own line on keyword spam: keep any one keyword under five
    // mentions. The name of the site the extension is for is the one that
    // creeps up first.
    const brand = text.match(/instagram/gi)?.length ?? 0;
    if (brand > 4) problems.push(`"Instagram" ×${brand}`);
    // It works on Instagram and is not Instagram's: the last line says so.
    const last = text.trim().split('\n').at(-1) ?? '';
    if (!last.includes('IGFocus') || !/instagram/i.test(last)) problems.push('no line saying it is independent of Instagram and Meta');
    // The shape of keyword stuffing: one word carrying a fifth of the text.
    const counts = new Map();
    const words = text.toLowerCase().match(/[\p{L}]{5,}/gu) ?? [];
    for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
    const [top, n] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    if (words.length > 0 && n > Math.max(24, words.length / 5)) problems.push(`"${top}" ×${n}`);
    check(problems.length === 0, `${lang}`, problems.length > 0 ? ` → ${problems.join('; ')}` : ` (${length})`);
  }
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
