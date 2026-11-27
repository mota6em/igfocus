import { build } from 'esbuild';
import vm from 'node:vm';

/*
 * Runs Ghost Mode's page-world interceptor for real — run it with
 * `npm run check:ghost:runtime`.
 *
 * `check:ghost` proves the patterns match the right strings. This proves the
 * code around them actually does something with that: it builds
 * `entrypoints/ghost.content.ts` exactly as production does, minifier and all,
 * drops it into a stand-in page, and pushes a receipt down every transport
 * Instagram uses. Then it takes the blob the script hands to Instagram's
 * SharedWorker and runs *that* in a stand-in worker, because the second half of
 * a DM read receipt is sent from inside one and a `window.fetch` patch has
 * never been able to see it.
 *
 * Minified on purpose: the worker's copy of the interceptor is produced with
 * `Function.prototype.toString()`, so a minifier that hoisted one helper out of
 * that function would ship a worker that throws on load — silently, since the
 * whole thing is written to fail open.
 */

const BUNDLE_URL = 'https://www.instagram.com/static/bundles/IGDAWMainWebWorkerBundle.js';
const GQL = 'https://www.instagram.com/api/graphql/';
const OK = '{"status":"ok"}';

let failures = 0;

function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

/* ── build it the way Chrome gets it ─────────────────────────────────────── */

const built = await build({
  entryPoints: ['entrypoints/ghost.content.ts'],
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
  globalName: 'ghost',
  platform: 'browser',
  target: 'chrome120',
  alias: { '@': process.cwd() },
  // WXT auto-imports this; the definition object is all the harness needs.
  banner: { js: 'var defineContentScript = (d) => d;' },
  footer: { js: 'globalThis.__ghost = ghost.default;' },
});

const code = built.outputFiles[0].text;

/* ── a stand-in page ─────────────────────────────────────────────────────── */

const log = { fetch: [], xhr: [], beacon: [], socket: [], workers: [], posted: [] };

class Target {
  constructor() { this._listeners = {}; }
  addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) {
    this._listeners[type] = (this._listeners[type] || []).filter((f) => f !== fn);
  }
  dispatchEvent(event) {
    (this._listeners[event.type] || []).forEach((fn) => fn.call(this, event));
    return true;
  }
}

/* XHR and WebSocket are patched on their *prototypes*, so every boot needs its
   own pair or the second one reaches back into the first one's page. */

const makeXhr = () =>
  class FakeXhr extends Target {
    constructor() { super(); this.readyState = 0; this.status = 0; this.responseType = ''; }
    open(method, url) { this._url = url; this.readyState = 1; }
    send() { log.xhr.push(String(this._url)); this.readyState = 4; this.status = 200; }
  };

const makeSocket = () =>
  class FakeSocket extends Target {
    send(data) { log.socket.push(data); }
  };

class FakeWorker extends Target {
  constructor(url, options) {
    super();
    this.url = String(url);
    log.workers.push({ url: this.url, options });
  }
}
class FakeSharedWorker extends FakeWorker {}

const blobs = new Map();
let blobCount = 0;

class BlobUrl extends URL {
  static createObjectURL(blob) {
    const id = `blob:https://www.instagram.com/${(blobCount += 1)}`;
    blobs.set(id, blob);
    return id;
  }
  static revokeObjectURL(id) { blobs.delete(id); }
}

/**
 * A fresh page with the script freshly booted into it.
 *
 * Booting is a function because the interesting edge is what happens *before*
 * the isolated world has answered, and the patches can only be installed once
 * per global.
 */
function boot() {
  const Xhr = makeXhr();
  const Socket = makeSocket();
  const window = new Target();
  Object.assign(window, {
    fetch: (input) => {
      log.fetch.push(typeof input === 'string' ? input : input.url);
      return Promise.resolve(new Response('REAL'));
    },
    postMessage(data, target) { log.posted.push({ data, target }); },
    location: { href: 'https://www.instagram.com/direct/inbox/', origin: 'https://www.instagram.com' },
    navigator: { sendBeacon: (url) => { log.beacon.push(String(url)); return true; } },
    Worker: FakeWorker,
    SharedWorker: FakeSharedWorker,
  });
  window.window = window;
  window.self = window;

  const page = {
    window,
    self: window,
    location: window.location,
    navigator: window.navigator,
    XMLHttpRequest: Xhr,
    WebSocket: Socket,
    Worker: FakeWorker,
    SharedWorker: FakeSharedWorker,
    URL: BlobUrl,
    Response, Request, Headers, Blob, FormData, URLSearchParams, TextDecoder,
    Event: class { constructor(type) { this.type = type; } },
    ProgressEvent: class { constructor(type) { this.type = type; } },
    BroadcastChannel: class { postMessage() {} close() {} },
    ArrayBuffer, Uint8Array, JSON, Object, Promise, Array, String, Number, Math, RegExp, Set, Map,
    Boolean, Symbol, Error, setTimeout, clearTimeout, console,
  };
  page.globalThis = page;

  vm.createContext(page);
  vm.runInContext(code, page);
  page.__ghost.main();

  /*
   * What the isolated world posts once it has read storage. The nonce is minted
   * per frame per load and only it is ever accepted again, so the harness keeps
   * one per boot the way the isolated content script does.
   */
  const nonce = `nonce-${(blobCount += 1)}`;
  const config = (signals, sent = nonce) =>
    window.dispatchEvent({
      type: 'message',
      source: window,
      data: { source: 'igfocus:ghost:config', nonce: sent, signals },
    });
  const arm = (signals) => config(signals);

  return { window, arm, config, Xhr, Socket };
}

const ALL = ['blockStorySeen', 'blockDmSeen', 'blockTyping', 'blockLiveJoin'];
const { window, arm, Xhr, Socket } = boot();
arm(ALL);

/* ── every transport ─────────────────────────────────────────────────────── */

async function fetchCase(label, input, init, shouldBlock) {
  log.fetch.length = 0;
  const body = await (await window.fetch(input, init)).text();
  const blocked = body === OK && log.fetch.length === 0;
  check(blocked === shouldBlock, label, ` → ${blocked ? 'blocked' : 'passed through'}`);
}

const post = (body) => ({ method: 'POST', body });

console.log('fetch');
await fetchCase('story seen — PolarisStoriesV3SeenMutation', GQL, post('fb_api_req_friendly_name=PolarisStoriesV3SeenMutation'), true);
await fetchCase('story seen — REST', 'https://www.instagram.com/api/v1/stories/reel/seen/', post('reelMediaId=1&viewSeenAt=2'), true);
await fetchCase('DM read — useIGDMarkThreadAsReadMutation', GQL, post('fb_api_req_friendly_name=useIGDMarkThreadAsReadMutation'), true);
await fetchCase('DM read — as a Request object', new Request(GQL, post('fb_api_req_friendly_name=useIGDMarkThreadAsReadValidationMutation')), undefined, true);
await fetchCase('mark as unread', GQL, post('fb_api_req_friendly_name=useIGDMarkThreadAsUnreadMutation'), false);
await fetchCase('send a message', GQL, post('fb_api_req_friendly_name=useIGDSendMessageMutation'), false);
await fetchCase('open the inbox', GQL, post('fb_api_req_friendly_name=PolarisDirectInboxThreadsQuery'), false);
await fetchCase('load the feed', 'https://www.instagram.com/api/v1/feed/timeline/', undefined, false);
// The profile grid asks for the story ring's state in the same breath as the
// posts. `include_reel_media_seen_timestamp` is not a receipt, and answering it
// with `{"status":"ok"}` is a profile that never shows a post.
await fetchCase(
  'load a profile grid',
  GQL,
  post('fb_api_req_friendly_name=PolarisProfilePostsQuery&variables=%7B%22include_reel_media_seen_timestamp%22%3Atrue%7D'),
  false,
);

console.log('\nXMLHttpRequest');
function xhrCase(label, url, body, shouldBlock) {
  log.xhr.length = 0;
  const xhr = new Xhr();
  xhr.open('POST', url);
  xhr.send(body);
  const blocked = log.xhr.length === 0;
  check(blocked === shouldBlock, label, ` → ${blocked ? 'blocked' : 'passed through'}`);
  // A blocked XHR still has to look like one that succeeded, or the page waits
  // on events that never come.
  if (shouldBlock && blocked) check(xhr.readyState === 4 && xhr.status === 200, `${label} — still reads as a success`);
}
xhrCase('story seen', 'https://i.instagram.com/api/v1/stories/reel/seen/', 'reelMediaId=1&viewSeenAt=2', true);
xhrCase('thread seen', 'https://www.instagram.com/api/v1/direct_v2/threads/1/items/2/seen/', '', true);
xhrCase('send a message', 'https://www.instagram.com/api/v1/direct_v2/threads/broadcast/text/', 'text=hi', false);

console.log('\nsendBeacon');
function beaconCase(label, url, data, shouldBlock) {
  log.beacon.length = 0;
  const queued = window.navigator.sendBeacon(url, data);
  const blocked = log.beacon.length === 0;
  check(blocked === shouldBlock && queued === true, label, ` → ${blocked ? 'blocked' : 'passed through'}`);
}
beaconCase('story seen, sent as the tab closes', 'https://www.instagram.com/api/v1/stories/reel/seen/', 'reelMediaId=1', true);
beaconCase('client logging', 'https://www.instagram.com/logging_client_events', 'events=[]', false);

console.log('\nWebSocket — binary MQTT frames');
const frame = (text) => new Uint8Array([...text].map((c) => c.charCodeAt(0)));
function frameCase(label, data, shouldDrop) {
  log.socket.length = 0;
  new Socket().send(data);
  const dropped = log.socket.length === 0;
  check(dropped === shouldDrop, label, ` → ${dropped ? 'dropped' : 'sent'}`);
}
frameCase('typing indicator', frame('0/ig_realtime_sub {"topic":"typing_activity"}'), true);
frameCase('mark thread read', frame('(/{"mark_thread_read":true}'), true);
frameCase('an outgoing message', frame('2Ð/ig_send_message {"text":"hi"}'), false);
frameCase('a text frame with nothing of interest', '{"topic":"/ig_sub_iris"}', false);

/* ── Instagram's SharedWorker ────────────────────────────────────────────── */

console.log("\nSharedWorker — the half of a read receipt `window.fetch` can't see");
log.workers.length = 0;
const shared = new window.SharedWorker(BUNDLE_URL);
const spawned = log.workers[0];
check(spawned.url.startsWith('blob:'), 'booted through the shim');
check(shared instanceof FakeSharedWorker, 'still a SharedWorker');

const shimSource = blobs.has(spawned.url) ? await blobs.get(spawned.url).text() : '';
check(shimSource.includes(`importScripts(${JSON.stringify(BUNDLE_URL)})`), "still loads Instagram's own bundle");

// Run the shim itself, in a stand-in worker global, and post a receipt through
// the `fetch` it installs.
const workerLog = [];
const workerPosted = [];
const worker = {
  fetch: (input) => {
    workerLog.push(typeof input === 'string' ? input : input.url);
    return Promise.resolve(new Response('REAL'));
  },
  Response, Request, TextDecoder, URLSearchParams, ArrayBuffer, Uint8Array,
  JSON, Object, Promise, Array, String, Number, Math, RegExp, Boolean, Error, console,
  BroadcastChannel: class { postMessage(data) { workerPosted.push(data); } close() {} },
  importScripts: () => {},
};
worker.self = worker;
worker.globalThis = worker;
vm.createContext(worker);
try {
  vm.runInContext(shimSource, worker);
  check(true, 'the shim loads without throwing');
} catch (error) {
  check(false, 'the shim loads without throwing', ` → ${error.message}`);
}

async function workerCase(label, body, shouldBlock) {
  workerLog.length = 0;
  const text = await (await worker.fetch(GQL, post(body))).text();
  const blocked = text === OK && workerLog.length === 0;
  check(blocked === shouldBlock, label, ` → ${blocked ? 'blocked' : 'passed through'}`);
}
await workerCase('worker: the confirming read receipt', 'fb_api_req_friendly_name=useIGDMarkThreadAsReadValidationMutation', true);
await workerCase('worker: mark as unread', 'fb_api_req_friendly_name=useIGDMarkThreadAsUnreadMutation', false);
await workerCase('worker: a message going out', 'fb_api_req_friendly_name=useIGDSendMessageMutation', false);

/* ── the gap before the settings arrive ──────────────────────────────────── */

console.log('\nA receipt that beats the settings across');
{
  const fresh = boot();
  log.fetch.length = 0;
  // No `arm()` yet: this is a request made in the milliseconds between the two
  // content scripts starting and storage coming back.
  const pending = fresh.window.fetch(GQL, post('fb_api_req_friendly_name=PolarisStoriesV3SeenMutation'));
  let settled = false;
  pending.then(() => { settled = true; });
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(!settled && log.fetch.length === 0, 'held rather than let through');

  fresh.arm(ALL);
  const body = await (await pending).text();
  check(body === OK && log.fetch.length === 0, 'blocked once the settings land');
}

/* ── and with the feature off ────────────────────────────────────────────── */

console.log('\nGhost Mode off — nothing may be touched');
arm([]);
await fetchCase('story seen', GQL, post('fb_api_req_friendly_name=PolarisStoriesV3SeenMutation'), false);
xhrCase('thread seen', 'https://www.instagram.com/api/v1/direct_v2/threads/1/items/2/seen/', '', false);
frameCase('typing indicator', frame('0/ig_realtime_sub {"topic":"typing_activity"}'), false);

/* A worker started while Ghost Mode is off is still wrapped, doing nothing, so
   switching Ghost Mode on later covers it without reloading Instagram. */
log.workers.length = 0;
new window.SharedWorker(BUNDLE_URL);
const lateUrl = log.workers[0].url;
check(lateUrl.startsWith('blob:'), 'a SharedWorker started with Ghost Mode off is wrapped all the same');
const lateSource = blobs.has(lateUrl) ? await blobs.get(lateUrl).text() : '';
check(lateSource.includes(`importScripts(${JSON.stringify(BUNDLE_URL)})`), "and still loads Instagram's own bundle");
const lateLog = [];
const lateChannels = [];
const late = {
  fetch: (input) => {
    lateLog.push(typeof input === 'string' ? input : input.url);
    return Promise.resolve(new Response('REAL'));
  },
  Response, Request, TextDecoder, URLSearchParams, ArrayBuffer, Uint8Array,
  JSON, Object, Promise, Array, String, Number, Math, RegExp, Boolean, Error, console,
  BroadcastChannel: class { constructor() { lateChannels.push(this); } postMessage() {} close() {} },
  importScripts: () => {},
};
late.self = late;
late.globalThis = late;
vm.createContext(late);
vm.runInContext(lateSource, late);
async function lateCase(label, shouldBlock) {
  lateLog.length = 0;
  const text = await (await late.fetch(GQL, post('fb_api_req_friendly_name=useIGDMarkThreadAsReadValidationMutation'))).text();
  const blocked = text === OK && lateLog.length === 0;
  check(blocked === shouldBlock, label, ` → ${blocked ? 'blocked' : 'passed through'}`);
}
await lateCase('Ghost Mode off: its read receipt passes through untouched', false);
arm(ALL);
for (const channel of lateChannels) channel.onmessage?.({ data: { signals: ALL } });
await lateCase('Ghost Mode switched on afterwards: the same worker now stops it', true);
arm([]);
for (const channel of lateChannels) channel.onmessage?.({ data: { signals: [] } });
await lateCase('and switched off again: passes through', false);

/* ── the page trying to talk its way out of it ───────────────────────────── */

console.log('\nA page script posting its own config');
{
  const fresh = boot();
  fresh.arm(ALL);
  // Same shape, wrong nonce — and one with no nonce at all, which is what a
  // script that has only read the source would send.
  fresh.config([], 'guessed');
  fresh.config([], '');
  fresh.window.dispatchEvent({
    type: 'message',
    source: fresh.window,
    data: { source: 'igfocus:ghost:config', signals: [] },
  });

  log.fetch.length = 0;
  const body = await (
    await fresh.window.fetch(GQL, post('fb_api_req_friendly_name=PolarisStoriesV3SeenMutation'))
  ).text();
  check(body === OK && log.fetch.length === 0, 'cannot disarm Ghost Mode');

  // And the real isolated world still can, with the nonce it minted.
  fresh.config([]);
  log.fetch.length = 0;
  await fresh.window.fetch(GQL, post('fb_api_req_friendly_name=PolarisStoriesV3SeenMutation'));
  check(log.fetch.length === 1, 'while the isolated world still can');
}

console.log('\nWhat it says out loud');
{
  const ready = log.posted.filter((message) => message.data?.source === 'igfocus:ghost:ready');
  check(ready.length > 0, 'it announces itself so the isolated world knows to answer');
  check(
    log.posted.every((message) => message.target !== '*'),
    'and never posts to a target origin of "*"',
  );

  // Every receipt stopped above was reported as a count and the switch that
  // stopped it — nothing about the request itself.
  const signals = ['blockStorySeen', 'blockDmSeen', 'blockTyping', 'blockLiveJoin'];
  const stopped = log.posted.filter((message) => message.data?.source === 'igfocus:ghost:blocked');
  check(stopped.length >= 8, 'each stopped receipt is reported', ` (${stopped.length})`);
  check(
    stopped.every(
      (message) =>
        Object.keys(message.data).sort().join(',') === 'kind,n,source' &&
        message.data.n === 1 &&
        signals.includes(message.data.kind),
    ),
    'as a number and the switch that stopped it — no URL, no body',
  );
  check(
    signals.filter((id) => id !== 'blockLiveJoin').every((id) => stopped.some((message) => message.data.kind === id)),
    'and each kind is told apart',
  );
  const workerStops = workerPosted.filter((data) => data?.blocked === 1);
  check(workerStops.length === 1, 'the worker reports its one stopped receipt over the channel', ` (${workerStops.length})`);
  check(workerStops[0]?.kind === 'blockDmSeen', 'naming the switch that stopped it', ` (${workerStops[0]?.kind})`);
}

console.log(failures === 0 ? '\nGhost Mode behaves.' : `\n${failures} failure(s).`);
process.exit(failures === 0 ? 0 : 1);
