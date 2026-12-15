import { build } from 'esbuild';

/*
 * The journey and the first-run copy — `npm run check:journey`.
 *
 * Fresh installs, installs from before the journey existed, the welcome back
 * and the one re-offer, as arithmetic; and every new string present in all
 * twelve panel languages with its placeholders intact.
 */

const built = await build({
  stdin: {
    contents: `
      export * from '@/src/config/journey';
      export { dayKey, daysUpTo } from '@/src/config/focus';
      export { t, LANGUAGES } from '@/src/lib/i18n';
      export { say, pageText } from '@/src/config/page-copy';
      export { MODE_BY_ID, setMode, modeState } from '@/src/config/modes';
      export { DEFAULT_SETTINGS, FEATURES, isCounted } from '@/src/config/features';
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
const J = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

let failures = 0;
function check(passed, label, note = '') {
  if (passed) console.log(`  ok    ${label}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${label}${note ? ` — ${note}` : ''}`);
  }
}

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 15, 12);
const today = J.dayKey(now);
const back = (n) => J.daysUpTo(today, n + 1)[0];

console.log('\nfresh install');
const fresh = { v: 1, installedAt: now };
check(J.migrate(fresh, { installedAt: 0, anyOn: false, anyResult: false, firstRunDone: false, now }) === fresh, 'a stored journey is returned as it is');
check(J.awaitingResult(fresh, false) === false, 'nothing on: no bridge (the suggestion shows instead)');
const on = J.markOn(fresh, 'suggest', now + 5000);
check(on.firstOnAt === now + 5000 && on.firstOnFrom === 'suggest', 'first switch is stamped with where it came from');
check(on.onboardedAt === now + 5000, 'switching something on counts as set up');
check(J.markOn(on, 'popup', now + 9000) === on, 'only the first switch is written');
check(J.awaitingResult(on, true) === true, 'on with no result yet: the "open Instagram" bridge shows');
const result = J.markResult(on, now + 60_000);
check(J.awaitingResult(result, true) === false, 'the first result ends the bridge');
check(J.markResult(result, now + 90_000) === result, 'only the first result is written');
check(J.markOnboarded(result, now) === result, 'onboarded is not overwritten');

console.log('\nexisting user from before 1.6 (migration)');
const used = J.migrate(null, { installedAt: now - 40 * DAY, anyOn: true, anyResult: true, firstRunDone: true, now });
check(used.v === 1 && used.installedAt === now - 40 * DAY, 'rebuilt with the real install time');
check(Boolean(used.onboardedAt && used.firstOnAt && used.firstResultAt), 'a user with switches on and counts is not treated as new');
check(used.firstOnFrom === 'unknown', 'where they switched on is not guessed');
check(J.awaitingResult(used, true) === false, 'no bridge for someone already using it');
const idle = J.migrate(undefined, { installedAt: 0, anyOn: false, anyResult: false, firstRunDone: false, now });
check(idle.installedAt === now && !idle.onboardedAt && !idle.firstOnAt, 'no install time and nothing done: starts today, nothing assumed');
const waved = J.migrate({ v: 2 }, { installedAt: now - DAY, anyOn: false, anyResult: false, firstRunDone: true, now });
check(waved.v === 1 && waved.onboardedAt === now - DAY && !waved.firstOnAt, 'an unknown shape is rebuilt; "not now" counts as set up');
const future = J.migrate(null, { installedAt: now + DAY, anyOn: false, anyResult: false, firstRunDone: false, now });
check(future.installedAt === now, 'a clock that jumped back does not give an install time in the future');

console.log('\nwelcome back (local only)');
const daily = { [back(5)]: { visits: 1, hidden: 3 }, [back(9)]: { visits: 1 } };
check(J.lastActiveBefore(daily, today) === back(5), 'last active day before today');
check(J.daysBetween(back(5), today) === 5, 'days between two day keys');
check(J.welcomeBack(used, daily, today) === 5, 'away 5 days: welcomed back with the number');
check(J.welcomeBack({ ...used, welcomedDay: today }, daily, today) === 0, 'never twice in one day');
check(J.welcomeBack(used, { [back(1)]: { visits: 1 } }, today) === 0, 'away one day: nothing');
check(J.welcomeBack(used, { [back(2)]: { visits: 2 } }, today) === 0, 'away two days: nothing');
check(J.welcomeBack(used, { [back(3)]: { visits: 2 } }, today) === 3, 'away three days: welcomed');
check(J.welcomeBack(on, daily, today) === 0, 'no welcome for someone it never did anything for');
check(J.welcomeBack(used, {}, today) === 0, 'no history: nothing');
check(J.welcomeBack(used, { [back(4)]: { visits: 0 } }, today) === 0, 'a day with only zeros is not activity');

console.log('\nthe one re-offer');
check(J.shouldReoffer({ v: 1, installedAt: now - 4 * DAY }, false, now) === true, 'untouched for 4 days: offered once more');
check(J.shouldReoffer({ v: 1, installedAt: now - 2 * DAY }, false, now) === false, 'untouched for 2 days: not yet');
check(J.shouldReoffer({ v: 1, installedAt: now - 9 * DAY, onboardedAt: now - DAY }, false, now) === false, 'counted from the last "not now", not from install');
check(J.shouldReoffer({ v: 1, installedAt: now - 9 * DAY }, true, now) === false, 'something on: never');
check(J.shouldReoffer({ v: 1, installedAt: now - 9 * DAY, reofferedAt: now - DAY }, false, now) === false, 'already re-offered: never again');
check(J.shouldReoffer(null, false, now) === false, 'no journey: never');

console.log('\none-click Quiet');
const quiet = J.setMode(J.DEFAULT_SETTINGS, J.MODE_BY_ID.quiet, true);
check(J.modeState(quiet, J.MODE_BY_ID.quiet) === 'on', 'the suggestion turns Quiet fully on');
check(J.FEATURES.some((f) => J.isCounted(f, quiet)), 'and the popup then counts something as on');
check(quiet.ghostMode === J.DEFAULT_SETTINGS.ghostMode, 'and nothing outside Quiet');

console.log('\ncopy in every panel language');
const UI = ['suggestTitle', 'suggestBody', 'suggestCta', 'suggestOr', 'bridgeTitle', 'bridgeBody', 'bridgeCta', 'weekStrip', 'obRecommended', 'timeSaved', 'weekTimeHint'];
const PAGE = ['backKicker', 'backNote'];
const VARS = { weekStrip: ['{n}'], timeSaved: ['{time}'], backNote: ['{n}'] };
for (const { code } of J.LANGUAGES) {
  const missing = UI.filter((key) => J.t(code, key) === key || (code !== 'en' && J.t(code, key) === J.t('en', key)));
  const page = J.pageText(code);
  const missingPage = PAGE.filter((key) => !page[key] || (code !== 'en' && page[key] === J.pageText('en')[key]));
  const broken = Object.entries(VARS).filter(([key, vars]) => {
    const text = UI.includes(key) ? J.t(code, key) : page[key];
    return !vars.every((v) => text.includes(v));
  });
  check(missing.length + missingPage.length + broken.length === 0, `${code}: 13 new strings, placeholders intact`, [...missing, ...missingPage, ...broken.map(([k]) => `${k} vars`)].join(', '));
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
