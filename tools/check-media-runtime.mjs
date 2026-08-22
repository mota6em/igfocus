import { build } from 'esbuild';
import vm from 'node:vm';

/*
 * Runs the media sniffer for real — `npm run check:media:runtime`.
 *
 * `check:media` proves the harvesting logic reads a payload correctly. This
 * proves the thing wrapped around it behaves in a page: that Instagram's own
 * `fetch` still returns a body nobody has already consumed, that a response
 * which isn't JSON is left alone, that a parse failure anywhere inside cannot
 * reach the caller, and that the isolated world — which boots later than this
 * does, every time — can still ask for what it missed.
 *
 * Built minified, exactly as Chrome receives it.
 */

const built = await build({
  entryPoints: ['entrypoints/media.content.ts'],
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
  globalName: 'sniffer',
  platform: 'browser',
  target: 'chrome120',
  alias: { '@': process.cwd() },
  banner: { js: 'var defineContentScript = (d) => d;' },
  footer: { js: 'globalThis.__sniffer = sniffer.default;' },
});

const code = built.outputFiles[0].text;

let failures = 0;

function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const CDN = 'https://scontent.cdninstagram.com/v/t51.2885-15';

const TIMELINE = JSON.stringify({
  data: {
    xdt_api__v1__feed__timeline__connection: {
      edges: [
        {
          node: {
            media: {
              pk: '111',
              code: 'CodeOne',
              taken_at: 1_720_000_000,
              user: { username: 'natgeo' },
              image_versions2: {
                candidates: [
                  { url: `${CDN}/small.jpg`, width: 320, height: 400 },
                  { url: `${CDN}/big.jpg`, width: 1080, height: 1350 },
                ],
              },
            },
          },
        },
      ],
    },
  },
});

const STORIES = JSON.stringify({
  data: {
    xdt_api__v1__feed__reels_media__connection: {
      edges: [
        {
          node: {
            user: { username: 'natgeo' },
            expiring_at: 1_720_090_000,
            items: [
              {
                pk: 'story_a',
                taken_at: 1_720_010_000,
                video_versions: [{ url: `${CDN}/s.mp4`, width: 1080, height: 1920 }],
              },
            ],
          },
        },
      ],
    },
  },
});

class Target {
  constructor() {
    this._listeners = {};
  }
  addEventListener(type, fn) {
    (this._listeners[type] ||= []).push(fn);
  }
  removeEventListener(type, fn) {
    this._listeners[type] = (this._listeners[type] || []).filter((f) => f !== fn);
  }
  dispatchEvent(event) {
    (this._listeners[event.type] || []).forEach((fn) => fn.call(this, event));
    return true;
  }
}

/** A page with the sniffer booted into it, and a note of everything it saw. */
function boot() {
  const posted = [];
  const served = [];

  class FakeXhr extends Target {
    constructor() {
      super();
      this.readyState = 0;
      this.status = 0;
      this.responseType = '';
      this.responseText = '';
    }
    open(method, url) {
      this._url = url;
    }
    send() {
      served.push(String(this._url));
      this.readyState = 4;
      this.status = 200;
      this.responseText = this._reply ?? '';
      this.dispatchEvent({ type: 'load' });
    }
    /** The harness's own hook, standing in for the network. */
    reply(body) {
      this._reply = body;
    }
  }

  const window = new Target();
  Object.assign(window, {
    fetch: (input, init) => {
      served.push(typeof input === 'string' ? input : input.url);
      const body = init?.__body ?? '';
      const type = init?.__type ?? 'application/json; charset=utf-8';
      if (init?.__fail) return Promise.reject(new Error('network'));
      return Promise.resolve(new Response(body, { headers: { 'content-type': type } }));
    },
    postMessage: (data) => posted.push(data),
    location: { href: 'https://www.instagram.com/', pathname: '/' },
  });
  window.window = window;
  window.self = window;

  const page = {
    window,
    self: window,
    location: window.location,
    XMLHttpRequest: FakeXhr,
    Response,
    Request,
    Headers,
    Blob,
    FormData,
    URLSearchParams,
    TextDecoder,
    ArrayBuffer,
    Uint8Array,
    WeakSet,
    JSON,
    Object,
    Promise,
    Array,
    String,
    Number,
    Math,
    RegExp,
    Set,
    Map,
    Boolean,
    Symbol,
    Error,
    setTimeout,
    clearTimeout,
    console,
  };
  page.globalThis = page;

  vm.createContext(page);
  vm.runInContext(code, page);
  page.__sniffer.main();

  return { window, posted, served, Xhr: FakeXhr };
}

const DM = JSON.stringify({
  thread: {
    thread_id: '340282366841710300',
    thread_title: 'Sam',
    viewer_id: '777',
    users: [{ pk: '111', username: 'sam.jones', full_name: 'Sam Jones' }],
    items: [
      { item_id: 'm1', user_id: '111', item_type: 'text', text: 'hey', timestamp: 1720000000000000 },
      { item_id: 'm2', user_id: '777', item_type: 'text', text: 'hi', timestamp: 1720000060000000 },
    ],
  },
});

/** Every asset the page has announced so far. */
function assetsOf(posted) {
  return posted
    .filter((message) => message?.source === 'igfocus:media:assets')
    .flatMap((message) => message.assets ?? []);
}

function threadsOf(posted) {
  return posted
    .filter((message) => message?.source === 'igfocus:chat:threads')
    .flatMap((message) => message.threads ?? []);
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

console.log('\nfetch');

{
  const { window, posted, served } = boot();
  const response = await window.fetch('https://www.instagram.com/api/graphql/', {
    __body: TIMELINE,
  });

  const body = await response.text();
  check(body === TIMELINE, "Instagram still gets a body nobody has read (it reads a clone)");
  check(served.length === 1, 'the request was made exactly once — nothing is re-fetched');

  await settle();
  const assets = assetsOf(posted);
  check(assets.length === 1, 'the media in the response is announced', ` (${assets.length})`);
  check(assets[0]?.url.includes('big.jpg'), 'and it is the full-resolution URL, not the thumbnail');
  check(assets[0]?.owner === 'natgeo' && assets[0]?.code === 'CodeOne', 'with what surrounded it');
}

{
  const { window, posted } = boot();
  await window.fetch('https://www.instagram.com/api/graphql/', { __body: STORIES });
  await settle();
  const assets = assetsOf(posted);
  check(assets.length === 1 && assets[0].story === true, 'a story reel is announced as stories');
  check(assets[0]?.kind === 'video', 'and as video rather than its cover frame');
}

{
  const { window, posted } = boot();
  // Instagram's anti-hijacking prefix, and its line-delimited streams.
  await window.fetch('/graphql', { __body: `for (;;);${TIMELINE}` });
  await settle();
  check(assetsOf(posted).length === 1, 'a `for(;;);` prefix is stripped rather than choked on');

  const streamed = boot();
  await streamed.window.fetch('/graphql', { __body: `${TIMELINE}\n${STORIES}\n` });
  await settle();
  check(assetsOf(streamed.posted).length === 2, 'a line-delimited stream yields every line of it');
}

console.log('\nDM threads');

{
  const { window, posted } = boot();
  const response = await window.fetch('https://www.instagram.com/api/v1/direct_v2/threads/340282366841710300/', {
    __body: DM,
  });
  const body = await response.text();
  await settle();

  check(body === DM, 'Direct still gets its own response back');
  const threads = threadsOf(posted);
  check(threads.length === 1, 'the thread is announced', ` (${threads.length})`);
  check(threads[0]?.messages.length === 2, 'with both of its messages');
  check(threads[0]?.title === 'Sam' && threads[0]?.viewerId === '777', 'and who it is with');
  check(assetsOf(posted).length === 0, 'a chat with no media announces no media');
}

{
  const { window, posted } = boot();
  await window.fetch('/api/v1/direct_v2/threads/1/', { __body: DM });
  await settle();
  const before = posted.length;
  window.dispatchEvent({ type: 'message', source: window, data: { source: 'igfocus:chat:ready' } });
  check(posted.length === before + 1, 'a late exporter can ask for the thread it missed');
  check(threadsOf([posted[posted.length - 1]]).length === 1, '…and is handed it');
}

console.log('\nwhat it must leave alone');

{
  const { window, posted, served } = boot();

  const cases = [
    ['an HTML document', '<!doctype html><html></html>', 'text/html'],
    ['an image', 'binary-ish', 'image/jpeg'],
    ['an empty body', '', 'application/json'],
    ['broken JSON', '{"a": ', 'application/json'],
    ['JSON with no media', JSON.stringify({ status: 'ok', user: { username: 'x' } }), 'application/json'],
    ['a bare string', '"hello"', 'application/json'],
  ];

  for (const [label, body, type] of cases) {
    const before = assetsOf(posted).length;
    const response = await window.fetch('/x', { __body: body, __type: type });
    const text = await response.text();
    await settle();
    check(text === body, `${label} is passed through untouched`);
    check(assetsOf(posted).length === before, `${label} announces nothing`);
  }

  check(served.length === cases.length, 'none of them was fetched twice');
}

{
  const { window } = boot();
  let threw = '';
  try {
    await window.fetch('/x', { __fail: true });
  } catch (error) {
    threw = String(error);
  }
  check(threw.includes('network'), 'a network failure still reaches the caller as its own error');
}

{
  // The one that matters most: whatever the sniffer does, `fetch` has to keep
  // being fetch. A page that can't load is worse than one that can't download.
  const { window, posted } = boot();
  const huge = JSON.stringify({
    items: Array.from({ length: 5 }, (_, index) => ({
      pk: `p${index}`,
      image_versions2: { candidates: [{ url: `${CDN}/${index}.jpg`, width: 1080, height: 1080 }] },
    })),
    padding: 'x'.repeat(200_000),
  });
  const body = await (await window.fetch('/x', { __body: huge })).text();
  await settle();
  check(body.length === huge.length, 'a large response comes back whole');
  check(assetsOf(posted).length === 5, 'and every item in it is found');
}

console.log('\nXMLHttpRequest');

{
  const { posted, served, Xhr } = boot();
  const xhr = new Xhr();
  xhr.reply(TIMELINE);
  xhr.open('POST', 'https://www.instagram.com/api/v1/feed/timeline/');
  xhr.send();
  await settle();

  check(served.length === 1, 'the request still goes out');
  check(xhr.readyState === 4 && xhr.status === 200, 'and still completes normally');
  check(assetsOf(posted).length === 1, 'its body is read too');
}

{
  const { posted, Xhr } = boot();
  const xhr = new Xhr();
  xhr.reply(TIMELINE);
  xhr.responseType = 'arraybuffer';
  xhr.open('GET', '/binary');
  xhr.send();
  await settle();
  check(assetsOf(posted).length === 0, 'a response type with no text is not touched');
}

console.log('\nthe isolated world');

{
  const { window, posted } = boot();
  check(
    posted.some((message) => message?.source === 'igfocus:media:assets'),
    'the page announces itself on boot, so a late listener knows it is there',
  );

  await window.fetch('/graphql', { __body: TIMELINE });
  await settle();

  const before = posted.length;
  window.dispatchEvent({ type: 'message', source: window, data: { source: 'igfocus:media:ready' } });
  check(posted.length === before + 1, 'a ready ping is answered');
  check(assetsOf([posted[posted.length - 1]]).length === 1, '…with everything seen so far');

  const noise = posted.length;
  window.dispatchEvent({ type: 'message', source: {}, data: { source: 'igfocus:media:ready' } });
  window.dispatchEvent({ type: 'message', source: window, data: { source: 'something:else' } });
  window.dispatchEvent({ type: 'message', source: window, data: null });
  check(posted.length === noise, 'a ping from another window, or another sender, is ignored');
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
