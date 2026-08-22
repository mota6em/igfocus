import { build } from 'esbuild';

/*
 * Checks Ghost Mode's patterns against a table of real Instagram traffic —
 * run with `npm run check:ghost` after editing `src/config/ghost.ts`.
 *
 * The half that matters is the second table. A receipt that slips past is a
 * privacy miss; a pattern greedy enough to swallow the request that *sends* a
 * message, or the Mark as unread button, is a broken inbox — and that failure
 * is silent.
 *
 * The names below are the ones Instagram's web client actually uses. The
 * previous table was written from guesswork (`useDirectThreadMarkSeenMutation`
 * is not a thing) and passed against patterns that never matched a single real
 * request, which is exactly how Ghost Mode came to be shipped not working.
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

const { GHOST_SIGNALS, NEVER_BLOCK, SHARED_ENDPOINTS, urlFilterToRegExp, serializeSignals } =
  await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const urlPatterns = GHOST_SIGNALS.map((signal) => [
  signal.id,
  [...signal.urlFilters.map(urlFilterToRegExp), ...(signal.urlPatterns ?? [])],
]);
const bodyPatterns = GHOST_SIGNALS.map((signal) => [signal.id, signal.bodyPatterns]);
const socketPatterns = GHOST_SIGNALS.map((signal) => [signal.id, signal.socketPatterns]);

const matchUrl = (url) =>
  urlPatterns.filter(([, list]) => list.some((rx) => rx.test(url))).map(([id]) => id);

const matchBody = (url, body) => {
  if (!SHARED_ENDPOINTS.test(url)) return [];
  if (NEVER_BLOCK.some((rx) => rx.test(`${url}\n${body}`))) return [];
  return bodyPatterns.filter(([, list]) => list.some((rx) => rx.test(body))).map(([id]) => id);
};

const matchFrame = (frame) =>
  socketPatterns.filter(([, list]) => list.some((rx) => rx.test(frame))).map(([id]) => id);

const GRAPHQL = 'https://www.instagram.com/api/graphql';

const BLOCKED_URLS = [
  'https://i.instagram.com/api/v1/stories/reel/seen/',
  'https://www.instagram.com/api/v1/media/seen/',
  'https://www.instagram.com/api/v1/direct_v2/threads/340282/items/298374/seen/',
  'https://i.instagram.com/api/v1/direct_v2/visual_threads/12345/item_seen/',
  'https://www.instagram.com/api/v1/direct_v2/threads/9912/activity_status_indicator/',
  'https://i.instagram.com/api/v1/live/17851/heartbeat_and_get_viewer_count/',
  // The friendly name in the query string — the only form declarativeNetRequest
  // can see, and the only handle on a request sent from Instagram's SharedWorker.
  `${GRAPHQL}/?fb_api_req_friendly_name=PolarisStoriesV3SeenMutation`,
  `${GRAPHQL}/?fb_api_req_friendly_name=useIGDMarkThreadAsReadMutation`,
];

const ALLOWED_URLS = [
  'https://www.instagram.com/api/v1/direct_v2/inbox/?persistentBadging=true',
  'https://www.instagram.com/api/v1/direct_v2/threads/340282/',
  'https://www.instagram.com/api/v1/direct_v2/threads/broadcast/text/',
  'https://www.instagram.com/api/v1/feed/timeline/',
  'https://www.instagram.com/api/v1/stories/reel/media/',
  GRAPHQL,
  `${GRAPHQL}/?fb_api_req_friendly_name=PolarisDirectInboxThreadsQuery`,
  `${GRAPHQL}/?fb_api_req_friendly_name=useIGDMarkThreadAsUnreadMutation`,
  'https://scontent.cdninstagram.com/v/t51.png',
];

const BLOCKED_BODIES = [
  // Stories. `PolarisStoriesV3SeenMutation` is the live one; the rest are the
  // shapes the same receipt has worn.
  [GRAPHQL, 'fb_api_req_friendly_name=PolarisStoriesV3SeenMutation&doc_id=123'],
  [GRAPHQL, 'fb_api_req_friendly_name=PolarisAPIReelSeenMutation&doc_id=9'],
  [GRAPHQL, '{"fb_api_req_friendly_name":"PolarisStoriesV4ReelSeenMutation"}'],
  [
    'https://www.instagram.com/api/v1/stories/reel/seen/',
    'reelMediaId=3210&reelMediaOwnerId=17&reelId=17&viewSeenAt=1718000000',
  ],
  // The same field on its own, which is the receipt the fence above still
  // has to catch.
  ['https://www.instagram.com/api/v1/media/1/seen/', '{"media_seen":1,"reel_id":"17"}'],
  // DMs. Neither of these carries "Direct" in its name, which is what the old
  // patterns keyed on — and the second is sent from a SharedWorker.
  [GRAPHQL, 'fb_api_req_friendly_name=useIGDMarkThreadAsReadMutation&variables=%7B%7D'],
  [GRAPHQL, 'fb_api_req_friendly_name=useIGDMarkThreadAsReadValidationMutation&doc_id=44'],
  [GRAPHQL, 'fb_api_req_friendly_name=DirectThreadMarkSeenMutation'],
  ['https://www.instagram.com/api/v1/direct_v2/threads/1/', 'action=mark_seen&item_id=9'],
  [GRAPHQL, '{"request_payload":"{\\"last_read_watermark_ts\\":1718000000}"}'],
  // Typing and live.
  ['https://www.instagram.com/api/v1/direct_v2/threads/1/', 'activity_status=1&client_context=abc'],
  [GRAPHQL, 'fb_api_req_friendly_name=useIGDSendTypingIndicatorMutation'],
  ['https://www.instagram.com/api/v1/live/1/join/', 'join_request=1'],
];

const ALLOWED_BODIES = [
  [GRAPHQL, 'fb_api_req_friendly_name=PolarisDirectInboxThreadsQuery&doc_id=98'],
  ['https://www.instagram.com/api/v1/direct_v2/threads/broadcast/text/', 'text=hey%20did%20you%20see%20this'],
  [GRAPHQL, 'fb_api_req_friendly_name=PolarisFeedRootQuery&variables=%7B%22seen_ids%22%3A%5B%5D%7D'],
  ['https://www.instagram.com/api/v1/media/1/comment/', 'comment_text=I%20have%20not%20seen%20it%20yet'],
  // "Thread" contains "read", and "Unread" contains "read". A pattern loose
  // enough to catch the mutation above would eat both of these.
  [GRAPHQL, 'fb_api_req_friendly_name=useIGDMarkThreadAsUnreadMutation'],
  [GRAPHQL, 'fb_api_req_friendly_name=PolarisDirectThreadQuery&doc_id=7'],
  // The newer direct stack batches, so a send can carry a read watermark with
  // it. The send always wins.
  [
    GRAPHQL,
    'fb_api_req_friendly_name=useIGDSendMessageMutation&variables=%7B%7D&last_read_watermark_ts=1718000000',
  ],
  [GRAPHQL, 'fb_api_req_friendly_name=useIGDUnsendMessageMutation'],
  // Notifications, which are not a receipt to anybody else.
  [GRAPHQL, 'fb_api_req_friendly_name=PolarisMarkAllAsReadMutation'],
  // The profile grid and the feed both ask for a story ring's state as part
  // of an ordinary query. `include_reel_media_seen_timestamp` has
  // `media_seen` inside it, and matching that substring answered the query
  // with `{"status":"ok"}` — which is a profile whose posts never load.
  [
    GRAPHQL,
    'fb_api_req_friendly_name=PolarisProfilePostsQuery&variables=' +
      encodeURIComponent(
        JSON.stringify({
          after: null,
          data: { count: 12, include_reel_media_seen_timestamp: true, latest_reel_media: true },
          first: 12,
          username: 'someone',
        }),
      ) +
      '&doc_id=1234',
  ],
  [
    GRAPHQL,
    '{"fb_api_req_friendly_name":"PolarisProfilePostsTabContentQuery","variables":{"include_reel_media_seen_timestamp":true}}',
  ],
  [
    'https://www.instagram.com/api/v1/feed/user/17841400000/username/someone/',
    'include_reel_media_seen_timestamp=true&count=12',
  ],
];

/* Realtime frames, as MQTT actually hands them over: a binary fixed header, a
   plain-UTF-8 topic, then the payload. Testing `typeof data === 'string'` is
   what used to make this whole column dead code. */

const BLOCKED_FRAMES = [
  '\u0030\u001a/ig_realtime_sub\u0000{"topic":"typing_activity","to":"17841"}',
  '\u0010\u0028/{"mark_thread_read":true,"thread_id":"340282"}',
  '{"op":"replace","path":"/direct_v2/threads/1/last_read_watermark_ts"}',
  '/ig_message_sync {"reel_seen":1}',
];

const ALLOWED_FRAMES = [
  '{"topic":"/ig_sub_iris","include_reel_media_seen_timestamp":true}',
  '\u0032\u00d0/ig_send_message\u0000{"text":"see you at eight","thread_id":"1"}',
  '{"topic":"/ig_sub_iris","seq_id":12345}',
  '\u0000\u0000\u0000\u0000binary-nonsense-with-no-markers',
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
for (const frame of BLOCKED_FRAMES) {
  const hits = matchFrame(frame);
  report(hits.length > 0, JSON.stringify(frame), ` → ${hits.join(', ') || 'nothing matched'}`);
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
for (const frame of ALLOWED_FRAMES) {
  const hits = matchFrame(frame);
  report(hits.length === 0, JSON.stringify(frame), hits.length ? ` → wrongly matched ${hits.join(', ')}` : '');
}

/* The copy that runs inside Instagram's SharedWorker is built from JSON rather
   than from the module, so the round trip is checked too: a pattern that does
   not survive `serializeSignals` is a receipt that gets through in the one
   place nothing else can see it. */

console.log('\nSerialised — the same patterns, as the worker rebuilds them');
const rebuilt = serializeSignals().map((signal) => [
  signal.id,
  {
    urls: signal.urls.map((source) => new RegExp(source, 'i')),
    bodies: signal.bodies.map((source) => new RegExp(source, 'i')),
  },
]);

for (const [url, body] of BLOCKED_BODIES) {
  const hits = rebuilt
    .filter(([, sets]) => sets.bodies.some((rx) => rx.test(body)))
    .map(([id]) => id);
  report(hits.length > 0, body, ` → ${hits.join(', ') || 'nothing matched'}`);
}
for (const url of BLOCKED_URLS) {
  const hits = rebuilt.filter(([, sets]) => sets.urls.some((rx) => rx.test(url))).map(([id]) => id);
  report(hits.length > 0, url, ` → ${hits.join(', ') || 'nothing matched'}`);
}

console.log(failures === 0 ? '\nAll patterns behave.' : `\n${failures} pattern(s) misbehaving.`);
process.exit(failures === 0 ? 0 : 1);
