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
 * It also proves the part that matters for a page that is not ours: the script
 * is inert until the isolated world arms it — no clone, no `responseText` read —
 * and only the nonce the isolated world minted can arm it.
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

let boots = 0;

/**
 * A page with the sniffer booted into it, and a note of everything it saw.
 *
 * `kinds` is what the isolated world would arm it with once storage comes back.
 * Pass `null` for the state every page starts in: booted, and told nothing.
 */
function boot(kinds = ['media']) {
  const posted = [];
  const targets = [];
  const served = [];
  // What a page pays for having us here: bodies read behind Instagram's back.
  const touched = { clones: 0, reads: 0 };

  class CountingResponse extends Response {
    clone() {
      touched.clones += 1;
      return super.clone();
    }
  }

  class FakeXhr extends Target {
    constructor() {
      super();
      this.readyState = 0;
      this.status = 0;
      this.responseType = '';
      this._text = '';
    }
    get responseText() {
      touched.reads += 1;
      return this._text;
    }
    open(method, url) {
      this._url = url;
    }
    send() {
      served.push(String(this._url));
      this.readyState = 4;
      this.status = 200;
      this._text = this._reply ?? '';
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
      return Promise.resolve(new CountingResponse(body, { headers: { 'content-type': type } }));
    },
    postMessage: (data, target) => {
      posted.push(data);
      targets.push(target);
    },
    location: {
      href: 'https://www.instagram.com/',
      pathname: '/',
      origin: 'https://www.instagram.com',
    },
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

  /* What the isolated world posts once it has read storage. The nonce is minted
     per frame per load, and nothing else is ever accepted again. */
  const nonce = `nonce-${(boots += 1)}`;
  const config = (live, sent = nonce) =>
    window.dispatchEvent({
      type: 'message',
      source: window,
      data: { source: 'igfocus:harvest:config', nonce: sent, kinds: live },
    });
  if (kinds) config(kinds);

  return { window, posted, targets, served, touched, config, Xhr: FakeXhr };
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

/*
 * The chat exporter is behind `EXPORT_AVAILABLE`, which is off. A DM is the most
 * private thing Instagram will hand this script, so "off" has to mean the
 * payload is never read at all — not read and then dropped on the way out.
 */
console.log('\nDM threads — the exporter is off the shelf');

{
  const { window, posted } = boot(['media']);
  const response = await window.fetch('https://www.instagram.com/api/v1/direct_v2/threads/340282366841710300/', {
    __body: DM,
  });
  const body = await response.text();
  await settle();

  check(body === DM, 'Direct still gets its own response back');
  check(threadsOf(posted).length === 0, 'and the thread in it is not announced');
  check(assetsOf(posted).length === 0, 'a chat with no media announces no media');
}

{
  // Even asked for by name, with the harvester armed for chat.
  const { window, posted } = boot(['media', 'chat']);
  await window.fetch('/api/v1/direct_v2/threads/1/', { __body: DM });
  await settle();
  const before = posted.length;
  window.dispatchEvent({ type: 'message', source: window, data: { source: 'igfocus:chat:ready' } });
  check(threadsOf(posted).length === 0, 'armed for chat, it still reads no threads');
  check(posted.length === before, 'and an exporter asking for one is answered with nothing');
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
  const { window, posted, targets } = boot();
  check(
    posted.some((message) => message?.source === 'igfocus:harvest:ready'),
    'the page announces itself on boot, so a late listener knows to arm it',
  );
  check(
    targets.every((target) => target !== '*'),
    'and nothing it posts is readable by every script on the page',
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


console.log('\nprofile pictures');

const PROFILE_QUERY = JSON.stringify({
  data: {
    user: {
      username: 'natgeo',
      pk: '787132',
      profile_pic_url: 'https://scontent.cdninstagram.com/v/t51.2885-19/av.jpg?stp=dst-jpg_s150x150&oh=T',
      hd_profile_pic_url_info: { url: 'https://scontent.cdninstagram.com/v/t51.2885-19/av.jpg?oh=ORIGINAL', width: 1080, height: 1080 },
    },
  },
});
const avatarsOf = (posted) =>
  posted.filter((message) => message?.source === 'igfocus:media:avatars').flatMap((message) => message.avatars ?? []);

{
  const { window, posted } = boot();
  await (await window.fetch('https://www.instagram.com/graphql/query', { __body: PROFILE_QUERY })).text();
  await settle();
  const found = avatarsOf(posted);
  check(found.length === 1 && found[0].width === 1080 && found[0].url.endsWith('oh=ORIGINAL'), 'the profile query’s original picture is handed on', ` (${JSON.stringify(found)})`);
  check(found[0]?.username === 'natgeo' && found[0]?.id === '787132', 'with whose it is and their id');
  await (await window.fetch('https://www.instagram.com/graphql/query', { __body: PROFILE_QUERY })).text();
  await settle();
  check(avatarsOf(posted).length === 1, 'the same picture again is not handed on twice');
  const before = posted.length;
  window.dispatchEvent({ type: 'message', source: window, data: { source: 'igfocus:media:ready' } });
  check(avatarsOf(posted.slice(before)).length === 1, 'a late UI asking is given every picture seen so far');
}

{
  const { window, posted } = boot(null);
  await (await window.fetch('https://www.instagram.com/graphql/query', { __body: PROFILE_QUERY })).text();
  await settle();
  check(avatarsOf(posted).length === 0, 'with the downloader off, no picture is read or handed on');
}

/*
 * Everything above is the sniffer doing its job. This is the sniffer before the
 * isolated world has said it may, which is how it sits on every page load until
 * storage comes back — and how it sits for good if the features are all off.
 */
console.log('\nbefore the isolated world arms it');

{
  const { window, posted, served, touched } = boot(null);
  const body = await (await window.fetch('/graphql', { __body: TIMELINE })).text();
  await settle();

  check(body === TIMELINE, 'Instagram still gets its response');
  check(served.length === 1, 'still fetched exactly once');
  check(touched.clones === 0, 'the response is never cloned');
  check(assetsOf(posted).length === 0, 'nothing is announced');
}

{
  const { posted, touched, Xhr } = boot(null);
  const xhr = new Xhr();
  xhr.reply(TIMELINE);
  xhr.open('GET', '/api/v1/feed/timeline/');
  xhr.send();
  await settle();
  check(touched.reads === 0, 'and an XHR body is never read');
  check(assetsOf(posted).length === 0, 'nor announced');
}

{
  /*
   * Once the isolated world has spoken, the seat is taken: the nonce it minted
   * is the only one that will ever be accepted in this frame again. A page
   * script can post the same message all day and change nothing.
   */
  const { window, posted, config } = boot(['media']);
  config(['media', 'chat'], 'guessed');
  config([], 'guessed');
  config([], '');
  window.dispatchEvent({
    type: 'message',
    source: window,
    data: { source: 'igfocus:harvest:config', kinds: [] },
  });

  await window.fetch('/graphql', { __body: TIMELINE });
  await settle();
  check(assetsOf(posted).length === 1, 'a page script can neither disarm it nor widen it');

  const before = posted.length;
  window.dispatchEvent({ type: 'message', source: window, data: { source: 'igfocus:chat:ready' } });
  check(posted.length === before, 'nor talk it into handing anything over');

  config([]);
  await window.fetch('/graphql', { __body: STORIES });
  await settle();
  check(assetsOf(posted).length === 1, 'while the isolated world still turns it off');
}

{
  // Switched off mid-session: what was harvested goes with it.
  const { window, posted, config } = boot();
  await window.fetch('/graphql', { __body: TIMELINE });
  await settle();
  config([]);

  const before = posted.length;
  window.dispatchEvent({ type: 'message', source: window, data: { source: 'igfocus:media:ready' } });
  check(posted.length === before, 'switched off, it has nothing left to hand over');

  await window.fetch('/graphql', { __body: STORIES });
  await settle();
  check(posted.length === before, 'and reads nothing more');
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
