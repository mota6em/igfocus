import { build } from 'esbuild';

// Noticing a switch Instagram's markup has moved out from under — `npm run check:health`.

const out = await build({ entryPoints: ['src/config/health.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const h = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);

let failures = 0;
function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const fine = { feedOn: true, storiesOn: false, articles: 4, shownArticles: 0, mainHeight: 900, viewport: 900, trayFound: true, trayShown: true };

console.log('\nwhat a look at Home concludes');
check(h.homeVerdict(fine) === 'ok', 'posts hidden, stories showing: ok');
check(h.homeVerdict({ ...fine, feedOn: false }) === null, 'feed switch off: nothing to judge');
check(h.homeVerdict({ ...fine, shownArticles: 2 }) === 'feedShown', 'posts still showing: the feed switch failed');
check(h.homeVerdict({ ...fine, articles: 0, mainHeight: 9000 }) === 'noPosts', 'a long page with no <article>: Instagram changed its markup');
check(h.homeVerdict({ ...fine, articles: 0, mainHeight: 900 }) === 'ok', 'a short page with no posts and the stories up: ok (still loading, or hidden)');
check(h.homeVerdict({ ...fine, articles: 0, mainHeight: 900, trayFound: false }) === null, 'nothing at all yet: no verdict');
check(h.homeVerdict({ ...fine, trayShown: false }) === 'storiesGone', 'the tray hidden along with the feed: failed');
check(h.homeVerdict({ ...fine, storiesOn: true, trayShown: false }) === 'ok', 'unless the stories switch is on too');
check(h.homeVerdict({ ...fine, viewport: 0, articles: 0, mainHeight: 9000, trayFound: false }) === null, 'a page with no window size proves nothing');

console.log('\nstrikes');
let health = {};
health = h.nextHealth(health, 'disableFeed', 'noPosts', '1.5.0');
check(health.disableFeed?.count === 1, 'one bad look is a strike');
check(h.brokenFeatures(health, '1.5.0', {}).length === 0, 'and not yet a warning');
health = h.nextHealth(health, 'disableFeed', 'noPosts', '1.5.0');
check(h.brokenFeatures(health, '1.5.0', {}).join() === 'disableFeed', 'two in a row is a warning');
check(h.nextHealth(health, 'disableFeed', null, '1.5.0') === health, 'a look with no verdict changes nothing');
check(!('disableFeed' in h.nextHealth(health, 'disableFeed', 'ok', '1.5.0')), 'one good look clears it');
check(h.nextHealth(health, 'disableFeed', 'feedShown', '1.5.0').disableFeed.count === 1, 'a different failure starts the count over');
check(h.nextHealth(health, 'disableFeed', 'noPosts', '1.5.1').disableFeed.count === 1, 'and so does a new version');
check(h.brokenFeatures(health, '1.5.1', {}).length === 0, 'an update that may have fixed it hides the old warning');
check(h.brokenFeatures(health, '1.5.0', { disableFeed: '1.5.0' }).length === 0, 'waved away, it stays away on that version');
check(h.brokenFeatures(health, '1.5.0', { disableFeed: '1.4.0' }).length === 1, 'but not one waved away on an older version');

console.log('\nthe report');
{
  const url = new URL(h.reportUrl('disableFeed', health.disableFeed, 'de', 'chrome'));
  check(url.origin + url.pathname === h.ISSUES_URL, 'opens a new issue on the public repo');
  const body = url.searchParams.get('body');
  check(url.searchParams.get('title').includes('disableFeed') && body.includes('1.5.0') && body.includes('noPosts'), 'naming the switch, the version and what was seen');
  check(!/instagram\.com\/[a-z]|@|cookie|user/i.test(body.replace("Instagram's page", '')), 'and nothing about the person');
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
