import { build } from 'esbuild';

/*
 * Simulates a day of story-watching against the Auto-Liker's quota rules —
 * run with `npm run check:autolike` after editing `src/config/autolike.ts`.
 *
 * The caps are the only thing standing between this feature and an account
 * restriction, and every one of them is off-by-one territory: a cap that lets
 * 26 through, an hour window that never rolls, a cooldown that expires a
 * second early. None of that is visible by reading the file.
 *
 * esbuild loads the TypeScript source; it arrives with Vite, which WXT already
 * builds on, so this adds no dependency of its own.
 */

const bundle = await build({
  entryPoints: ['src/config/autolike.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});

const {
  DAILY_CAP,
  DELAY_MAX_MS,
  DELAY_MIN_MS,
  EMPTY_STATS,
  HOURLY_CAP,
  HOUR_MS,
  MIN_GAP_MS,
  RATE_PRESETS,
  checkQuota,
  dayKey,
  normalizeStats,
  recordLike,
  rollDelay,
  rollSessionRate,
} = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

let failures = 0;

function report(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

/** Watches stories back to back from `start` for `hours`, obeying every denial. */
function watch(start, hours, stats = { ...EMPTY_STATS }) {
  const step = 5_000; // a story every five seconds — faster than anyone real
  let now = start;
  const end = start + hours * HOUR_MS;
  let likes = 0;
  const perDay = new Map();

  while (now < end) {
    const verdict = checkQuota(stats, now);
    if (verdict.allow) {
      stats = recordLike(stats, now);
      likes += 1;
      perDay.set(stats.day, (perDay.get(stats.day) ?? 0) + 1);
    } else {
      stats = verdict.stats;
    }
    now += step;
  }
  return { stats, likes, perDay, end: now };
}

/* Local noon, so a simulated day never straddles a DST change. */
const noon = new Date();
noon.setHours(12, 0, 0, 0);
const start = noon.getTime();

console.log('Caps — the limits that keep the account out of trouble');

const oneHour = watch(start, 1);
report(oneHour.likes <= HOURLY_CAP, `an hour of nonstop stories → ${oneHour.likes} likes`, ` (cap ${HOURLY_CAP})`);
report(oneHour.likes === HOURLY_CAP, 'the hourly budget is actually reachable', ` → ${oneHour.likes}`);

const fullDay = watch(start, 24);
const dayTotals = [...fullDay.perDay.values()];
report(
  dayTotals.every((count) => count <= DAILY_CAP),
  `24 hours of nonstop stories → ${dayTotals.join(' + ')} per calendar day`,
  ` (cap ${DAILY_CAP})`,
);

const week = watch(start, 24 * 7);
report(
  [...week.perDay.values()].every((count) => count <= DAILY_CAP),
  `a week → ${[...week.perDay.values()].join(', ')}`,
  ` (cap ${DAILY_CAP} each)`,
);

console.log('\nPacing — no bursts, no clockwork');

const gaps = [];
let paced = { ...EMPTY_STATS };
let clock = start;
let previous = null;
while (clock < start + HOUR_MS) {
  const verdict = checkQuota(paced, clock);
  if (verdict.allow) {
    paced = recordLike(paced, clock);
    if (previous !== null) gaps.push(clock - previous);
    previous = clock;
  } else {
    paced = verdict.stats;
  }
  clock += 1_000;
}
report(
  gaps.every((gap) => gap >= MIN_GAP_MS),
  `smallest gap between two likes → ${Math.min(...gaps) / 1000}s`,
  ` (floor ${MIN_GAP_MS / 1000}s)`,
);

const delays = Array.from({ length: 500 }, () => rollDelay());
report(
  delays.every((delay) => delay >= DELAY_MIN_MS && delay <= DELAY_MAX_MS),
  `500 think-times inside ${DELAY_MIN_MS}–${DELAY_MAX_MS}ms`,
  ` → ${Math.min(...delays)}–${Math.max(...delays)}ms`,
);
report(new Set(delays).size > 400, 'think-times are not repeating', ` → ${new Set(delays).size} distinct`);

for (const [name, band] of Object.entries(RATE_PRESETS)) {
  const rates = Array.from({ length: 200 }, () => rollSessionRate(name));
  report(
    rates.every((rate) => rate >= band.min && rate <= band.max),
    `session rate for "${name}" stays in its band`,
    ` → ${(Math.min(...rates) * 100).toFixed(0)}–${(Math.max(...rates) * 100).toFixed(0)}%`,
  );
}

console.log('\nCooldown & rollover');

const capped = watch(start, 1).stats;
report(capped.cooldownUntil > start + HOUR_MS, 'hitting the hourly cap parks the feature past the window', ` → +${Math.round((capped.cooldownUntil - capped.hourStart) / 60000)}min`);
report(checkQuota(capped, start + HOUR_MS).allow === false, 'still parked when the raw hour rolls over');
report(checkQuota(capped, capped.cooldownUntil + 1).allow === true, 'free again once the cooldown expires');

const stale = normalizeStats({ ...capped }, capped.cooldownUntil + 1);
report(stale.hourCount === 0 && stale.cooldownUntil === 0, 'expired windows reset themselves on read');

const tomorrow = start + 24 * HOUR_MS;
const spent = { ...EMPTY_STATS, day: dayKey(start), dayCount: DAILY_CAP, lastLikeAt: start };
report(checkQuota(spent, start + MIN_GAP_MS).allow === false, 'a spent day stays spent');
report(checkQuota(spent, tomorrow).allow === true, 'the next calendar day starts from zero');

console.log(failures === 0 ? '\nEvery limit holds.' : `\n${failures} limit(s) not holding.`);
process.exit(failures === 0 ? 0 : 1);
