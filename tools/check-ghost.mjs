import { build } from 'esbuild';

/*
 * Checks Ghost Mode's patterns against a table of real Instagram traffic —
 * run with `npm run check:ghost` after editing `src/config/ghost.ts`.
 *
 * The half that matters is the second column of each table. A receipt that
 * slips past is a privacy miss; a pattern greedy enough to swallow the request
 * that *sends* a message is a broken inbox, and that failure is silent.
 *
 * esbuild is used to load the TypeScript source; it arrives with Vite, which
 * WXT already builds on, so this adds no dependency of its own.
 */

const bundle = await build({
  entryPoints: ['src/config/ghost.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});

const { GHOST_SIGNALS, SHARED_ENDPOINTS, urlFilterToRegExp } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const urlPatterns = GHOST_SIGNALS.map((signal) => [
  signal.id,
  signal.urlFilters.map(urlFilterToRegExp),
]);
const bodyPatterns = GHOST_SIGNALS.map((signal) => [signal.id, signal.bodyPatterns]);

const matchUrl = (url) =>
  urlPatterns.filter(([, list]) => list.some((rx) => rx.test(url))).map(([id]) => id);

const matchBody = (url, body) =>
  SHARED_ENDPOINTS.test(url)
    ? bodyPatterns.filter(([, list]) => list.some((rx) => rx.test(body))).map(([id]) => id)
    : [];

const BLOCKED_URLS = [
  'https://i.instagram.com/api/v1/stories/reel/seen/',
  'https://www.instagram.com/api/v1/direct_v2/threads/340282/items/298374/seen/',
  'https://i.instagram.com/api/v1/direct_v2/visual_threads/12345/item_seen/',
  'https://www.instagram.com/api/v1/direct_v2/threads/9912/activity_status_indicator/',
  'https://i.instagram.com/api/v1/live/17851/heartbeat_and_get_viewer_count/',
];

const ALLOWED_URLS = [
  'https://www.instagram.com/api/v1/direct_v2/inbox/?persistentBadging=true',
  'https://www.instagram.com/api/v1/direct_v2/threads/340282/',
  'https://www.instagram.com/api/v1/direct_v2/threads/broadcast/text/',
  'https://www.instagram.com/api/v1/feed/timeline/',
  'https://www.instagram.com/api/v1/stories/reel/media/',
  'https://www.instagram.com/api/graphql',
  'https://scontent.cdninstagram.com/v/t51.png',
];

const BLOCKED_BODIES = [
  ['https://www.instagram.com/api/graphql', 'fb_api_req_friendly_name=useDirectThreadMarkSeenMutation'],
  ['https://www.instagram.com/api/graphql', 'fb_api_req_friendly_name=PolarisStoriesV3SeenMutation&doc_id=123'],
  ['https://www.instagram.com/api/v1/direct_v2/threads/1/', 'activity_status=1&client_context=abc'],
];

const ALLOWED_BODIES = [
  ['https://www.instagram.com/api/graphql', 'fb_api_req_friendly_name=PolarisDirectInboxThreadsQuery&doc_id=98'],
  ['https://www.instagram.com/api/v1/direct_v2/threads/broadcast/text/', 'text=hey%20did%20you%20see%20this'],
  ['https://www.instagram.com/api/graphql', 'fb_api_req_friendly_name=PolarisFeedRootQuery&variables=%7B%22seen_ids%22%3A%5B%5D%7D'],
  ['https://www.instagram.com/api/v1/media/1/comment/', 'comment_text=I%20have%20not%20seen%20it%20yet'],
];

let failures = 0;

function report(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

console.log('Blocked — receipts that must not reach Instagram');
for (const url of BLOCKED_URLS) {
  const hits = matchUrl(url);
  report(hits.length > 0, url, ` → ${hits.join(', ') || 'nothing matched'}`);
}
for (const [url, body] of BLOCKED_BODIES) {
  const hits = matchBody(url, body);
  report(hits.length > 0, body, ` → ${hits.join(', ') || 'nothing matched'}`);
}

console.log('\nAllowed — ordinary traffic that must go through untouched');
for (const url of ALLOWED_URLS) {
  const hits = matchUrl(url);
  report(hits.length === 0, url, hits.length ? ` → wrongly matched ${hits.join(', ')}` : '');
}
for (const [url, body] of ALLOWED_BODIES) {
  const hits = matchBody(url, body);
  report(hits.length === 0, body, hits.length ? ` → wrongly matched ${hits.join(', ')}` : '');
}

console.log(failures === 0 ? '\nAll patterns behave.' : `\n${failures} pattern(s) misbehaving.`);
process.exit(failures === 0 ? 0 : 1);
