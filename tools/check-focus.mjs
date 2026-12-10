// A fixed zone, so the day boundaries and the spring-forward below mean the
// same thing on a laptop in Amman as they do in CI.
process.env.TZ = 'Europe/Berlin';

import { build } from 'esbuild';

/*
 * The arithmetic behind Focus & Screen Time — run it with `npm run check:focus`.
 *
 * Two things here are worth a test rather than a read. The first is the lease:
 * a minute in front of Instagram must be billed once, whichever of your open
 * tabs is holding it, and a laptop that slept for three hours must not come
 * back having spent them. The second is the streak, which is a promise to the
 * reader — it has to survive the days they never opened Instagram at all
 * without either rewarding them for a holiday or punishing them for one.
 */

const copyBundle = await build({
  entryPoints: ['src/config/focus-copy.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});

const { PAGE_LANGS, fill, pageCopy, pageDir } = await import(
  `data:text/javascript;base64,${Buffer.from(copyBundle.outputFiles[0].text).toString('base64')}`
);

const bundle = await build({
  entryPoints: ['src/config/focus.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});

const {
  IDLE_MS,
  KEEP_DAYS,
  MAX_TICK_MS,
  PX_PER_M,
  SNOOZE_MS,
  TICK_MS,
  accrueTick,
  actionOf,
  addUsage,
  compareWeeks,
  dayKey,
  daysUpTo,
  weekCount,
  formatDistance,
  formatDuration,
  limitMsOf,
  limitReached,
  metresOf,
  overLimit,
  percentOf,
  recentDays,
  snooze,
  snoozing,
  splitDuration,
  stateFor,
  streakOf,
  trimDays,
  usageOf,
  weekdayLabel,
} = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

let failures = 0;

function report(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const MIN = 60_000;
const at = (iso) => new Date(iso).getTime();

console.log('\ndays');

{
  report(dayKey(at('2026-09-08T13:20:00')) === '2026-09-08', 'a timestamp names its own day');
  report(
    dayKey(at('2026-09-08T23:59:59')) === '2026-09-08' &&
      dayKey(at('2026-09-09T00:00:01')) === '2026-09-09',
    'the day turns over at local midnight, not UTC',
  );

  const week = daysUpTo('2026-09-08', 7);
  report(week.length === 7 && week[6] === '2026-09-08', 'a week ends today');
  report(week[0] === '2026-09-02', '…and starts six days back', ` (${week[0]})`);

  const across = daysUpTo('2026-03-02', 4);
  report(
    across.join() === '2026-02-27,2026-02-28,2026-03-01,2026-03-02',
    'a window crosses the end of a month',
  );

  // 29 March 2026 is the night Berlin loses an hour. A window built by adding
  // 24-hour blocks would skip a day here; one built on calendar dates does not.
  const dst = daysUpTo('2026-03-30', 3);
  report(dst.join() === '2026-03-28,2026-03-29,2026-03-30', 'and the night the clocks go forward');
}

console.log('\nthe lease — one tab, one clock');

{
  const start = at('2026-09-08T10:00:00');

  const first = accrueTick(null, 7, start);
  report(first.ms === 0, 'the first report from a tab bills nothing');

  const second = accrueTick(first.owner, 7, start + TICK_MS);
  report(second.ms === TICK_MS, 'the next one bills the time since the last', ` (${second.ms}ms)`);

  const stolen = accrueTick(second.owner, 9, start + 2 * TICK_MS);
  report(stolen.ms === 0, 'a second tab taking over bills nothing for the handover');
  report(
    accrueTick(stolen.owner, 9, start + 3 * TICK_MS).ms === TICK_MS,
    '…and is billed normally from then on',
  );

  const woken = accrueTick(second.owner, 7, start + 3 * 60 * MIN);
  report(woken.ms === 0, 'a laptop back from three hours asleep bills none of them');
  report(
    accrueTick({ tabId: 7, at: start }, 7, start + MAX_TICK_MS).ms === MAX_TICK_MS,
    'a late report is billed right up to the cap',
  );
  report(
    accrueTick({ tabId: 7, at: start }, 7, start + MAX_TICK_MS + 1).ms === 0,
    '…and nothing past it',
  );
  report(accrueTick({ tabId: 7, at: start }, 7, start - 5_000).ms === 0, 'a clock set back bills nothing');
}

{
  // The property that matters: whatever the tabs do, the total can never come
  // out longer than the wall clock they ran against.
  let owner = null;
  let billed = 0;
  const start = at('2026-09-08T10:00:00');
  const tabs = [1, 1, 2, 2, 1, 2, 1, 1, 1];

  tabs.forEach((tab, index) => {
    const result = accrueTick(owner, tab, start + index * TICK_MS);
    owner = result.owner;
    billed += result.ms;
  });

  const wall = (tabs.length - 1) * TICK_MS;
  report(billed <= wall, 'nine reports across two tabs bill no more than the wall clock', ` (${billed / 1000}s of ${wall / 1000}s)`);
  report(billed === 4 * TICK_MS, '…and bill exactly the four stretches one tab held end to end');
}

console.log('\nwhat a day holds');

{
  let days = {};
  days = addUsage(days, '2026-09-08', 12 * MIN, 40_000);
  days = addUsage(days, '2026-09-08', 3 * MIN, 5_000);

  report(usageOf(days, '2026-09-08').ms === 15 * MIN, 'time accumulates through the day');
  report(usageOf(days, '2026-09-08').px === 45_000, 'so does the distance scrolled');
  report(usageOf(days, '2026-01-01').ms === 0, 'a day with nothing in it reads as zero, not as missing');
  report(
    usageOf(addUsage({}, 'x', -5, -5), 'x').ms === 0,
    'a negative report cannot take time off the clock',
  );

  const many = {};
  for (let index = 0; index < KEEP_DAYS + 20; index += 1) {
    many[dayKey(at('2026-09-08T10:00:00') - index * 24 * 60 * MIN)] = { ms: 1000, px: 0 };
  }
  const trimmed = trimDays(many);
  report(Object.keys(trimmed).length === KEEP_DAYS, 'only the newest sixty days are kept');
  report(trimmed['2026-09-08'] !== undefined, '…and today is one of them');
  report(trimmed['2026-06-01'] === undefined, 'while a day from June is gone');
}

{
  const days = { '2026-09-08': { ms: 20 * MIN, px: 0 }, '2026-09-05': { ms: 5 * MIN, px: 0 } };
  const week = recentDays(days, '2026-09-08');
  report(week.length === 7, 'the chart is always a full week wide');
  report(week[6].today === true && week[5].today === false, 'and knows which bar is today');
  report(week[3].ms === 5 * MIN, 'a day with usage keeps it', ` (${week[3].key})`);
  report(week[4].ms === 0, 'a day you never opened it is a gap, not a hole');
}

console.log('\nthe limit');

{
  report(limitMsOf('45') === 45 * MIN, 'a limit is read in minutes');
  report(limitMsOf('') === 0, 'no limit is no limit');
  report(limitMsOf('soon') === 0 && limitMsOf('-30') === 0 && limitMsOf(undefined) === 0, 'and so is nonsense');
  report(actionOf('curtain') === 'curtain' && actionOf('nope') === 'fade', 'an unknown action falls back to fading');

  report(overLimit(45 * MIN, 45 * MIN) === true, 'the limit is reached, not merely passed');
  report(overLimit(44 * MIN, 45 * MIN) === false, 'a minute short is still under');
  report(overLimit(9 * 60 * MIN, 0) === false, 'with no limit set, nothing is over it');
  report(percentOf(30 * MIN, 45 * MIN) > 66 && percentOf(30 * MIN, 45 * MIN) < 67, 'the bar reads two thirds');
  report(percentOf(90 * MIN, 45 * MIN) === 100, 'and never more than full');
}

{
  const today = '2026-09-08';
  const now = at('2026-09-08T18:00:00');
  const fresh = { day: today, snoozeUntil: 0, snoozes: 0 };

  report(limitReached(50 * MIN, 45 * MIN, fresh, today, now) === true, 'past the limit, the page is interrupted');
  report(limitReached(50 * MIN, 0, fresh, today, now) === false, 'with no limit, never');

  const later = snooze(fresh, today, now);
  report(later.snoozes === 1 && later.snoozeUntil === now + SNOOZE_MS, 'five more minutes is five more minutes');
  report(limitReached(50 * MIN, 45 * MIN, later, today, now) === false, '…and the interruption lifts');
  report(
    limitReached(50 * MIN, 45 * MIN, later, today, now + SNOOZE_MS + 1) === true,
    '…until they are up',
  );

  const again = snooze(later, today, now + MIN);
  report(again.snoozes === 2, 'every extension is counted, none is refused');

  const tomorrow = stateFor(again, '2026-09-09');
  report(tomorrow.snoozes === 0 && tomorrow.snoozeUntil === 0, 'a new day starts with a clean slate');
  report(snoozing(again, '2026-09-09', now + MIN) === false, "…and yesterday's snooze does not carry into it");
}

console.log('\nthis week against last');

{
  const MIN = 60_000;
  const today = '2026-03-20';
  const fortnight = daysUpTo(today, 14);
  const days = {};
  fortnight.slice(0, 7).forEach((key) => { days[key] = { ms: 60 * MIN, px: 0 }; });
  fortnight.slice(7).forEach((key) => { days[key] = { ms: 30 * MIN, px: 0 }; });
  const halved = compareWeeks(days, today);
  report(halved.thisWeek === 7 * 30 * MIN && halved.lastWeek === 7 * 60 * MIN, 'both weeks add up');
  report(halved.change === -0.5, 'and half the minutes reads as fifty percent less', ` (${halved.change})`);

  const fresh = compareWeeks({ [today]: { ms: 12 * MIN, px: 0 } }, today);
  report(fresh.thisWeek === 12 * MIN && fresh.change === null, 'a first week has nothing to compare with');

  const before = { '2026-03-01': { ms: 90 * MIN, px: 0 } };
  report(compareWeeks(before, today).lastWeek === 0, 'and a fortnight ago is not last week');

  const counts = {};
  daysUpTo(today, 9).forEach((key, index) => { counts[key] = index + 1; });
  report(weekCount(counts, today) === 3 + 4 + 5 + 6 + 7 + 8 + 9, 'a week of counts is the last seven days only');
  report(weekCount({}, today) === 0, 'and nothing counted is nought');
}

console.log('\nthe streak');

{
  const limit = 45 * MIN;
  const under = { ms: 30 * MIN, px: 0 };
  const over = { ms: 60 * MIN, px: 0 };

  report(
    streakOf({ '2026-09-06': under, '2026-09-07': under, '2026-09-08': under }, '2026-09-08', limit) === 3,
    'three days inside the line is a run of three',
  );
  report(
    streakOf({ '2026-09-06': under, '2026-09-07': over, '2026-09-08': under }, '2026-09-08', limit) === 1,
    'a day over it ends the run behind you',
  );
  report(
    streakOf({ '2026-09-04': under, '2026-09-08': under }, '2026-09-08', limit) === 2,
    'the days you never opened Instagram do not break it',
  );
  report(
    streakOf({ '2026-09-07': under, '2026-09-08': over }, '2026-09-08', limit) === 0,
    'and today going over ends it now, not tomorrow',
  );
  report(streakOf({ '2026-09-08': under }, '2026-09-08', 0) === 0, 'with no limit there is no streak to keep');
  report(streakOf({}, '2026-09-08', limit) === 0, 'a first day with nothing behind it is not a run');
}

console.log('\nhow it reads');

{
  report(splitDuration(27 * MIN).minutes === 27, 'twenty-seven minutes');
  report(splitDuration(62 * MIN).hours === 1 && splitDuration(62 * MIN).minutes === 2, 'an hour and two');
  report(splitDuration(59_000).minutes === 0, 'under a minute is not yet a minute');

  report(formatDuration(27 * MIN, 'en') === '27m', 'English narrows to 27m', ` (${formatDuration(27 * MIN, 'en')})`);
  const hourish = formatDuration(62 * MIN, 'en');
  report(hourish.includes('1') && hourish.includes('2'), 'an hour and two minutes keeps both', ` (${hourish})`);
  report(formatDuration(60 * MIN, 'en') === '1h', 'a round hour drops the zero minutes');
  report(formatDuration(27 * MIN, 'ar') !== formatDuration(27 * MIN, 'en'), 'Arabic reads in its own numerals', ` (${formatDuration(27 * MIN, 'ar')})`);

  report(Math.round(metresOf(PX_PER_M)) === 1, 'a metre of scrolling is 3780 pixels of it');
  report(formatDistance(PX_PER_M * 412, 'en').startsWith('412'), 'four hundred metres reads in metres');
  report(/km/.test(formatDistance(PX_PER_M * 2400, 'en')), 'and two and a half kilometres in kilometres', ` (${formatDistance(PX_PER_M * 2400, 'en')})`);

  report(weekdayLabel('2026-09-08', 'en') === 'T', 'the eighth was a Tuesday');
  report(weekdayLabel('2026-09-08', 'ar').length > 0, '…in every calendar we ship');
}

console.log('\nthe numbers the page runs on');

{
  report(TICK_MS <= 15_000, 'a page reports in often enough to be accurate');
  report(MAX_TICK_MS >= TICK_MS && MAX_TICK_MS <= 30_000, 'and the cap sits just above a tick');
  report(IDLE_MS >= 30_000, 'a minute of stillness is what counts as away');
}

console.log('\nwhat the page says, in every language it says it');

{
  // The curtain's copy is kept out of the popup's dictionary so a content
  // script does not ship 130 kB of prose to say seven things. The price of
  // that is a second table, and the price of a second table is this check.
  const languages = ['en', 'es', 'pt', 'fr', 'de', 'it', 'tr', 'ru', 'ar', 'hi', 'id', 'zh'];
  const fields = ['badge', 'title', 'body', 'spent', 'more', 'leave', 'extended'];

  report(
    PAGE_LANGS.length === languages.length && languages.every((code) => PAGE_LANGS.includes(code)),
    'every language the popup speaks, the page speaks too',
    ` (${PAGE_LANGS.length})`,
  );

  const holes = [];
  for (const code of languages) {
    const copy = pageCopy(code);
    for (const field of fields) {
      if (typeof copy?.[field] !== 'string' || copy[field].length === 0) holes.push(`${code}.${field}`);
    }
    if (!copy.title.includes('{limit}')) holes.push(`${code}.title has no {limit}`);
    if (!copy.spent.includes('{time}')) holes.push(`${code}.spent has no {time}`);
    if (!copy.extended.includes('{n}')) holes.push(`${code}.extended has no {n}`);
  }
  report(holes.length === 0, 'and none of it is missing a line or a placeholder', holes.length > 0 ? ` → ${holes.join(', ')}` : '');

  report(pageCopy('en') !== pageCopy('de'), 'a language is not quietly the same as English');
  report(pageCopy('xx') === pageCopy('en'), 'a language we do not have falls back to English');
  report(pageDir('ar') === 'rtl' && pageDir('en') === 'ltr', 'Arabic reads right to left');
  report(fill('{a} of {b}', { a: '1', b: '2' }) === '1 of 2', 'placeholders are filled');
  report(fill('{n}×', { n: 3 }) === '3×', '…including numeric ones');
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
