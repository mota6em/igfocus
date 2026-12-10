import { build } from 'esbuild';

/*
 * The three modes, as arithmetic — `npm run check:modes`.
 *
 * A mode is a layer over the settings, not a snapshot of them, and the rules
 * below are what make that true: switching one on sets its own keys and no
 * others, switching it off returns only its own keys to their defaults, and a
 * limit somebody moved by hand survives Time being switched on over it.
 */

const bundle = await build({
  entryPoints: ['src/config/modes.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  alias: { '@': process.cwd() },
});

const { MODES, MODE_BY_ID, activeModes, modeState, setMode } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);
const { DEFAULT_SETTINGS, FEATURES, FEATURES_BY_ID } = await import(
  `data:text/javascript;base64,${Buffer.from(
    (
      await build({
        entryPoints: ['src/config/features.ts'],
        bundle: true,
        write: false,
        format: 'esm',
        platform: 'node',
        alias: { '@': process.cwd() },
      })
    ).outputFiles[0].text,
  ).toString('base64')}`
);

let failures = 0;
function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const quiet = MODE_BY_ID.quiet;
const ghost = MODE_BY_ID.ghost;
const time = MODE_BY_ID.time;

console.log('\nevery mode is made of real switches');
for (const mode of MODES) {
  for (const [key, value] of Object.entries(mode.values)) {
    const feature = FEATURES_BY_ID[key];
    check(feature !== undefined, `${mode.id}: ${key} is a feature`);
    if (!feature) continue;
    check(!feature.comingSoon, `${mode.id}: ${key} is not locked`);
    check(value !== DEFAULT_SETTINGS[key], `${mode.id}: ${key} is set away from its default`);
    if (feature.type === 'select') {
      check(
        feature.options.some((option) => option.value === value),
        `${mode.id}: ${key} is set to one of its own options`,
      );
    }
  }
}
check(quiet.values.disableFeed === true, 'Quiet hides the home feed');
check(
  !('hideStoriesHome' in quiet.values) && !('disableStoriesEverywhere' in quiet.values),
  'and keeps the stories of people you follow',
);

console.log('\nSave asks for nothing');
{
  const save = MODE_BY_ID.save;
  check(!('mediaAudio' in save.values), 'the MP3 extractor, which needs a permission, is not in the Save mode');
  const on = setMode(DEFAULT_SETTINGS, save, true);
  check(on.mediaDownloader === true && on.mediaBatch === true, 'the save button and the whole-story saver come on');
  check(on.mediaAudio === false, 'and nothing that would prompt does');
}

console.log('\non and off touch only their own keys');
{
  const on = setMode(DEFAULT_SETTINGS, quiet, true);
  check(modeState(on, quiet) === 'on', 'Quiet reads as on after switching it on');
  check(modeState(on, ghost) === 'off', 'and Ghost is still off');
  const changed = FEATURES.filter((f) => on[f.id] !== DEFAULT_SETTINGS[f.id]).map((f) => f.id);
  check(
    changed.every((id) => id in quiet.values) && changed.length === Object.keys(quiet.values).length,
    'exactly Quiet’s keys changed',
  );

  const both = setMode(on, ghost, true);
  check(activeModes(both).map((m) => m.id).join(',') === 'quiet,ghost', 'two modes stack');

  const ghostOff = setMode(both, ghost, false);
  check(modeState(ghostOff, quiet) === 'on', 'switching Ghost off leaves Quiet alone');
  check(ghostOff.ghostMode === false, 'and Ghost Mode is back at its default');
}

console.log('\npartly on');
{
  const partial = { ...setMode(DEFAULT_SETTINGS, quiet, true), disableReels: false };
  check(modeState(partial, quiet) === 'partial', 'one switch off by hand reads as partly on');
  const completed = setMode(partial, quiet, true);
  check(modeState(completed, quiet) === 'on', 'switching it on again completes the set');
  const off = setMode(partial, quiet, false);
  check(modeState(off, quiet) === 'off', 'switching it off clears the rest');
}

console.log('\nTime respects a limit already chosen');
{
  const hour = { ...DEFAULT_SETTINGS, focusLimit: '60' };
  const on = setMode(hour, time, true);
  check(on.focusTimer === true, 'the timer comes on');
  check(on.focusLimit === '60', 'an hour already chosen stays an hour');
  check(on.focusCounter === true, 'the clock on the page comes on, since nobody had said otherwise');
  check(modeState(on, time) === 'on', 'and Time reads as on with a different limit');

  const fresh = setMode(DEFAULT_SETTINGS, time, true);
  check(fresh.focusLimit === '30', 'from nothing, the limit is thirty minutes');

  const off = setMode(on, time, false);
  check(
    off.focusTimer === false && off.focusLimit === '' && off.focusCounter === false,
    'switching Time off returns all of its keys to their defaults',
  );
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
