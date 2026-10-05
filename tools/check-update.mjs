import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

// The what's-new page an update opens — `npm run check:update`.
const bundle = await build({
  entryPoints: ['src/config/update.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});
const { BYE_PAGE, UPDATE_PAGE, byePage, isNewRelease, updatePage } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

let failures = 0;
function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const base = { previous: '1.4.0', current: '1.5.0', announced: '', lang: 'en', development: false };

console.log('\nwhen it opens');
{
  const url = updatePage(base);
  check(url?.startsWith(`${UPDATE_PAGE}?`) === true, '1.4.0 → 1.5.0 opens the page', ` (${url})`);
  const params = new URL(url).searchParams;
  check(params.get('lang') === 'en' && params.get('v') === '1.5.0', 'with the language and the version');
  check(updatePage({ ...base, previous: '1.3.2' }) !== null, 'from two releases back, too');
  check(updatePage({ ...base, previous: '0.9.0', current: '1.0.0' }) !== null, 'and across a major version');
  check(new URL(updatePage({ ...base, lang: 'ar' })).searchParams.get('lang') === 'ar', 'in Arabic for an Arabic reader');
  check(new URL(updatePage({ ...base, announced: '1.4.0' })).searchParams.get('v') === '1.5.0', 'after an older release was announced');
}

console.log('\nwhen it does not');
check(updatePage({ ...base, previous: '1.5.0', current: '1.5.1' }) === null, 'a patch release opens nothing');
check(updatePage({ ...base, announced: '1.5.0' }) === null, 'a release already announced is not announced again');
check(updatePage({ ...base, announced: '1.5.3' }) === null, 'nor when it was announced from a patch of it');
check(updatePage({ ...base, development: true }) === null, 'an unpacked copy being reloaded opens nothing');
check(updatePage({ ...base, previous: '1.5.0' }) === null, 'the same version, reported again, opens nothing');
check(updatePage({ ...base, previous: '1.6.0' }) === null, 'a downgrade opens nothing');
check(updatePage({ ...base, previous: undefined }) === null, 'no previous version (not an update) opens nothing');
check(updatePage({ ...base, previous: 'garbage' }) === null, 'a version it cannot read opens nothing');

console.log('\nwhat it sends');
check(new URL(updatePage({ ...base, lang: 'x"><script>' })).searchParams.get('lang') === 'en', 'a language that is not one falls back to English');
check(isNewRelease('1.9.0', '1.10.0') === true, '1.10 comes after 1.9, not before');

{
  const page = new URL(UPDATE_PAGE);
  check(page.protocol === 'https:' && page.hostname === 'motasem.dev', 'the page is on motasem.dev, over https');
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const [major, minor] = pkg.version.split('.');
  check(
    updatePage({ ...base, current: pkg.version, previous: `${major}.${Number(minor) - 1}.0` }) !== null,
    `this build (${pkg.version}) announces itself to people on the release before it`,
  );
}

console.log('\nthe page removal opens');
{
  const url = new URL(byePage('de', '1.5.0', false));
  check(url.origin + url.pathname === BYE_PAGE && BYE_PAGE.startsWith('https://motasem.dev/'), 'removing IGFocus opens motasem.dev/igfocus/bye');
  check(url.searchParams.get('lang') === 'de' && url.searchParams.get('v') === '1.5.0', 'with the language and the version, and nothing else', ` (${url.search})`);
  check([...url.searchParams.keys()].length === 2, '(two parameters)');
  check(new URL(byePage('<x>', '1.5.0', false)).searchParams.get('lang') === 'en', 'a language that is not one falls back to English');
  check(byePage('en', '1.5.0', true) === '', 'an unpacked copy opens nothing when removed');
  check(byePage('en', '1.5.0', false).length < 1023, 'short enough for Chrome (1023 characters)');
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
