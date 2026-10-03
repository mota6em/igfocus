import { build } from 'esbuild';

/*
 * The numbers the popup and the page show, and the achievements they add up
 * to — `npm run check:stats`.
 */

const built = await build({
  stdin: {
    contents: `
      export * from '@/src/config/stats';
      export { achievementTitle, achievementHint, ACHIEVEMENT_LANGS } from '@/src/config/achievement-copy';
      export { PAGE_LANGS, pageText } from '@/src/config/page-copy';
      export { DEFAULT_SETTINGS } from '@/src/config/features';
      export { LANGUAGES } from '@/src/lib/i18n';
    `,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  alias: { '@': process.cwd() },
  logLevel: 'silent',
});
const S = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

let failures = 0;
function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const key = (back, from = new Date(2026, 9, 3)) => {
  const date = new Date(from);
  date.setDate(date.getDate() - back);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const today = key(0);

console.log('\nwhat a report is allowed to say');
{
  const clean = S.cleanCounts({ hidden: 3.7, dm: -2, story: 'x', typing: Infinity, saved: 9999, url: 5, live: 1 });
  check(clean.hidden === 3, 'a count is a whole number');
  check(!('dm' in clean) && !('story' in clean) && !('typing' in clean), 'negative, non-numbers and infinities are dropped');
  check(clean.saved === S.REPORT_CAP, 'and one report can say only so much', ` (${clean.saved})`);
  check(!('url' in clean), 'anything that is not a counter is ignored');
  check(S.isEmpty(S.cleanCounts(null)) && S.isEmpty({}), 'nothing at all is empty');
}

console.log('\ndays and totals');
{
  let daily = {};
  daily = S.addDaily(daily, today, { hidden: 2, dm: 1 });
  daily = S.addDaily(daily, today, { hidden: 3 });
  check(daily[today].hidden === 5 && daily[today].dm === 1, 'a day adds up');
  let many = {};
  for (let back = 70; back >= 0; back -= 1) many = S.addDaily(many, key(back), { visits: 1 });
  check(Object.keys(many).length === 60, 'sixty days are kept', ` (${Object.keys(many).length})`);
  check(!(key(70) in many) && today in many, 'and it is the oldest that go');
  const totals = S.addTotals(S.addTotals(null, { hidden: 2 }), { hidden: 1, saved: 4 });
  check(totals.hidden === 3 && totals.saved === 4 && totals.dm === 0, 'totals add up from nothing');
  check(S.receipts({ story: 1, dm: 2, live: 3, typing: 40 }) === 6, 'typing is not a receipt');
  check(S.blockedOnPage({ hidden: 5, story: 1, typing: 9 }) === 6, 'the toolbar number is hidden plus receipts');
  const week = S.sumDays({ [key(1)]: { hidden: 4 }, [key(9)]: { hidden: 100 } }, [key(0), key(1), key(2)]);
  check(week.hidden === 4, 'a sum covers only the days asked for');
}

console.log('\nstreaks');
{
  const daily = { [key(1)]: { visits: 1 }, [key(2)]: { hidden: 3 }, [key(3)]: { dm: 1 } };
  check(S.streakOn(daily, {}, today) === 3, 'a day not yet started does not break a run');
  check(S.streakOn({ ...daily, [today]: { visits: 1 } }, {}, today) === 4, 'and counts once it has');
  check(S.streakOn({ [key(2)]: { visits: 1 } }, {}, today) === 0, 'a missed day ends it');
  check(S.streakOn({}, { [key(1)]: { ms: 60_000, px: 0 } }, today) === 1, 'counted minutes keep a day alive');
  const best = S.bestStreak(
    { [key(20)]: { visits: 1 }, [key(19)]: { visits: 1 }, [key(18)]: { visits: 1 }, [key(17)]: { visits: 1 }, [key(1)]: { visits: 1 } },
    {},
    today,
  );
  check(best === 4, 'the best run is remembered after it ends', ` (${best})`);
}

console.log('\nscreen time');
{
  const focus = { [key(1)]: { ms: 20 * 60_000, px: 0 }, [key(2)]: { ms: 50 * 60_000, px: 0 }, [today]: { ms: 5 * 60_000, px: 0 } };
  check(S.daysUnderLimit(focus, today, 30 * 60_000) === 1, 'a finished day inside the limit counts, today does not yet');
  check(S.daysUnderLimit(focus, today, 0) === 0, 'and without a limit there is nothing to be inside');
  const lastWeek = {};
  for (let back = 13; back >= 7; back -= 1) lastWeek[key(back)] = { ms: 60 * 60_000, px: 0 };
  const better = { ...lastWeek };
  for (let back = 6; back >= 0; back -= 1) better[key(back)] = { ms: 30 * 60_000, px: 0 };
  check(S.lessThanLastWeek(better, today), 'half last week is a better week');
  check(!S.lessThanLastWeek(lastWeek, today), 'a week with nothing counted in it is not');
}

console.log('\nachievements');
{
  const base = {
    totals: { ...S.EMPTY_TOTALS },
    bestStreak: 0,
    modesOn: 0,
    daysUnderLimit: 0,
    lessThanLastWeek: false,
  };
  check(S.newlyUnlocked(base, {}).length === 0, 'nothing done, nothing unlocked');
  const first = S.newlyUnlocked({ ...base, totals: { ...base.totals, hidden: 1, dm: 1 } }, {});
  check(first.includes('hide1') && first.includes('ghost1') && !first.includes('hide100'), 'the first of each comes first');
  const typingOnly = S.newlyUnlocked({ ...base, totals: { ...base.totals, typing: 500 } }, {});
  check(!typingOnly.some((id) => id.startsWith('ghost')), 'typing alone never earns a Ghost achievement');
  const have = S.unlock({}, ['hide1'], 123);
  check(have.hide1?.at === 123, 'an unlock remembers when');
  check(!S.newlyUnlocked({ ...base, totals: { ...base.totals, hidden: 5 } }, have).includes('hide1'), 'and is never unlocked twice');
  check(S.newlyUnlocked({ ...base, modesOn: 4 }, {}).includes('allModes'), 'all four modes is one');
  check(S.newlyUnlocked({ ...base, bestStreak: 7 }, {}).filter((id) => id.startsWith('streak')).length === 2, 'a week-long run earns three and seven');
  const next = S.nextGoals({ ...base, totals: { ...base.totals, hidden: 90 } }, S.unlock({}, ['hide1'], 1), 1)[0];
  check(next?.id === 'hide100', 'the next goal is the nearest one', ` (${next?.id})`);
  check(S.progressOf(S.ACHIEVEMENT_BY_ID.hide100, { ...base, totals: { ...base.totals, hidden: 250 } }) === 1, 'progress stops at done');
  check(new Set(S.ACHIEVEMENTS.map((a) => a.id)).size === S.ACHIEVEMENTS.length, 'every achievement has its own id');
  const settings = { ...S.DEFAULT_SETTINGS, ghostMode: true, mediaDownloader: true, mediaBatch: true };
  check(S.snapshotOf(settings, {}, null, {}, today).modesOn === 2, 'the snapshot counts the modes that are on');
}

console.log('\nthe words, in every language');
{
  const langs = S.LANGUAGES.map((language) => language.code);
  check(langs.every((lang) => S.ACHIEVEMENT_LANGS.includes(lang)), 'every language names every achievement');
  for (const lang of langs) {
    const missing = S.ACHIEVEMENTS.filter((a) => !S.achievementTitle(lang, a.id) || !S.achievementHint(lang, a.id));
    if (missing.length) check(false, `${lang}: titles and hints`, ` → ${missing.map((a) => a.id).join(', ')}`);
  }
  check(S.achievementHint('en', 'hide1000') === 'Hide 1,000 distractions', 'a goal is written in the reader’s numerals', ` (${S.achievementHint('en', 'hide1000')})`);
  check(S.achievementHint('de', 'hide1000').includes('1.000'), 'German groups its thousands its own way');
  check(langs.every((lang) => S.PAGE_LANGS.includes(lang)), 'every language has the notes the page shows');
  const english = Object.keys(S.pageText('en'));
  for (const lang of langs) {
    const text = S.pageText(lang);
    const gaps = english.filter((name) => !text[name]);
    if (gaps.length) check(false, `${lang}: page notes`, ` → ${gaps.join(', ')}`);
    for (const name of english) {
      const want = (S.pageText('en')[name].match(/\{\w+\}/g) ?? []).sort().join();
      const got = (text[name].match(/\{\w+\}/g) ?? []).sort().join();
      if (want !== got) check(false, `${lang}.${name} keeps its placeholders`, ` (${got} vs ${want})`);
    }
  }
}

console.log('\nthe toolbar number');
{
  check(S.compactCount(0) === '0' && S.compactCount(999) === '999', 'small numbers as they are');
  check(S.compactCount(1000) === '1k' && S.compactCount(1250) === '1.2k', 'thousands shortened', ` (${S.compactCount(1250)})`);
  check(S.compactCount(25_400) === '25k' && S.compactCount(2_500_000) === '2.5M', 'and larger still');
  check(S.compactCount(12345).length <= 4, 'never more than a badge can hold');
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
