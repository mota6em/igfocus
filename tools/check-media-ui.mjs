import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/*
 * Drives the download buttons in a real DOM — `npm run check:media:ui`.
 *
 * The other two media checks cover the logic and the sniffer around it. This
 * one covers the half that is only ever exercised by a pointer: that hovering
 * a photo produces a bar, that the bar saves the *catalog's* URL rather than
 * the downscaled one the page is showing, that the MP3 button appears on a
 * video and never on a photo, that the story pill counts the right account's
 * items and saves them in order, and that all of it disappears the moment the
 * switches are off.
 *
 * The page is jsdom, so what it proves is the wiring, not the pixels: the
 * selectors still have Instagram's real markup as their only spec.
 */

const here = path.dirname(fileURLToPath(import.meta.url));

const built = await build({
  entryPoints: ['entrypoints/mediaui.content.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'ui',
  platform: 'browser',
  target: 'chrome120',
  alias: {
    // Storage belongs to the extension, not to the page.
    '@/src/lib/storage': path.join(here, 'fixtures/storage-stub.mjs'),
    '@': process.cwd(),
  },
  banner: { js: 'var defineContentScript = (d) => d;' },
  footer: { js: 'globalThis.__ui = ui.default;' },
});

const code = built.outputFiles[0].text;

let failures = 0;

function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const CDN = 'https://scontent.cdninstagram.com/v/t51.2885-15';
const settle = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

function asset(overrides) {
  return {
    key: 'k',
    kind: 'image',
    url: `${CDN}/full_1080.jpg?oh=AAA`,
    width: 1080,
    height: 1350,
    owner: 'natgeo',
    code: 'CodeOne',
    takenAt: 1_720_000_000,
    story: false,
    ...overrides,
  };
}

/**
 * A page with the media UI booted into it.
 *
 * jsdom has no layout, so every media element is given the box the code will
 * read back — the hover logic is entirely a question of how big a thing is and
 * where, and a page where everything is 0×0 would prove nothing.
 */
async function page({ url = 'https://www.instagram.com/', settings = {}, body = '', api = null, app = null }) {
  const dom = new JSDOM(`<!doctype html><html><body>${body}</body></html>`, {
    url,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });

  const { window } = dom;
  const sent = [];

  window.browser = {
    runtime: {
      sendMessage: async (message) => {
        sent.push(message);
        // The background's app-API lookup: whatever this test says Instagram's app answered.
        if (message?.type === 'igfocus:avatar:hd') return app ? app(message.id) : null;
        return { ok: true, id: sent.length };
      },
    },
  };

  window.__igfState = { enabled: true, settings, lang: 'en' };
  const asked = [];
  window.__asked = asked;
  if (api) {
    window.fetch = async (input, init) => {
      asked.push({ url: String(input), appId: init?.headers?.['x-ig-app-id'] });
      const answer = api(String(input));
      return { ok: answer !== null, json: async () => answer };
    };
  }

  window.eval(code);
  await window.__ui.main();
  await settle();

  const storage = window.__igfStorage;

  function box(element, rect) {
    element.getBoundingClientRect = () => ({
      top: rect.top ?? 100,
      left: rect.left ?? 100,
      width: rect.width ?? 470,
      height: rect.height ?? 590,
      right: (rect.left ?? 100) + (rect.width ?? 470),
      bottom: (rect.top ?? 100) + (rect.height ?? 590),
    });
  }

  function publish(assets) {
    window.dispatchEvent(
      new window.MessageEvent('message', {
        source: window,
        data: { source: 'igfocus:media:assets', assets },
      }),
    );
  }

  function hover(element) {
    element.dispatchEvent(new window.MouseEvent('mouseover', { bubbles: true }));
  }

  const bar = () => window.document.querySelector('.igf-media-bar:not(.igf-avatar-bar)');
  const buttons = () => [...(bar()?.querySelectorAll('.igf-media-btn') ?? [])];
  const avatarBar = () => window.document.querySelector('.igf-avatar-bar');
  const avatarButtons = () => [...(avatarBar()?.querySelectorAll('.igf-media-btn') ?? [])];
  const viewer = () => window.document.querySelector('.igf-media-lightbox');
  const key = (name) =>
    window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true }));
  const pill = () => window.document.querySelector('.igf-media-pill');
  const toast = () => window.document.querySelector('.igf-media-toast')?.textContent ?? '';

  return {
    window,
    sent,
    storage,
    box,
    publish,
    hover,
    bar,
    buttons,
    avatarBar,
    avatarButtons,
    viewer,
    key,
    pill,
    toast,
    settle,
  };
}

const POST = `
  <main>
    <article>
      <a href="/natgeo/">natgeo</a>
      <div class="wrap">
        <img id="photo" alt="Photo by natgeo"
             src="${CDN}/s640x640/full_1080.jpg?oh=BBB"
             srcset="${CDN}/s320x320/full_1080.jpg?oh=CCC 320w, ${CDN}/s640x640/full_1080.jpg?oh=BBB 640w">
        <div id="cover"></div>
      </div>
      <a href="/p/CodeOne/">1 hour ago</a>
    </article>
  </main>`;

console.log('\nthe hover bar');

{
  const p = await page({ settings: { mediaDownloader: true }, body: POST });
  const photo = p.window.document.getElementById('photo');
  const cover = p.window.document.getElementById('cover');
  p.box(photo, { width: 470, height: 590 });
  p.box(cover, { width: 470, height: 590 });
  p.publish([asset({})]);

  p.hover(photo);
  check(p.bar() !== null, 'hovering a photo builds the bar');
  check(p.bar().classList.contains('igf-media-open'), 'and opens it');
  check(p.buttons().length === 1, 'with one button while only the downloader is on');

  // Instagram lays a transparent div over its media; the pointer lands there.
  p.hover(cover);
  check(p.bar().classList.contains('igf-media-open'), 'a click-catcher over the photo still counts');

  p.buttons()[0].click();
  await settle();
  const [message] = p.sent;
  check(message?.type === 'igfocus:media:save', 'clicking it asks the background to save');
  check(
    message?.url === `${CDN}/full_1080.jpg?oh=AAA`,
    'and hands over the catalog URL, not the 640px one on screen',
    ` (${message?.url?.slice(-30)})`,
  );
  check(
    message?.filename === 'IGFocus/natgeo/2024-07-03_CodeOne.jpg',
    'named by account, date and shortcode',
    ` (${message?.filename})`,
  );
  check(p.toast().length > 0, 'and it says so on the page');
}

{
  // Nothing in the catalog: the DOM still knows the widest source it was given.
  const p = await page({ settings: { mediaDownloader: true }, body: POST });
  const photo = p.window.document.getElementById('photo');
  p.box(photo, { width: 470, height: 590 });

  p.hover(photo);
  check(p.buttons().length === 1, 'a photo with no catalog entry still offers a save');
  p.buttons()[0].click();
  await settle();
  check(
    p.sent[0]?.url.includes('s640x640'),
    'falling back to the widest source the page itself declared',
    ` (${p.sent[0]?.url?.slice(-40)})`,
  );
  check(p.sent[0]?.filename.includes('CodeOne'), 'still named from the post it sits in');
}

{
  const p = await page({ settings: {}, body: POST });
  const photo = p.window.document.getElementById('photo');
  p.box(photo, { width: 470, height: 590 });
  p.publish([asset({})]);
  p.hover(photo);
  check(
    p.bar() === null || !p.bar().classList.contains('igf-media-open'),
    'with every switch off, hovering does nothing at all',
  );
}

{
  const p = await page({ settings: { mediaDownloader: true }, body: POST });
  const photo = p.window.document.getElementById('photo');
  p.box(photo, { width: 470, height: 590 });
  p.publish([asset({})]);
  p.hover(photo);
  check(p.bar().classList.contains('igf-media-open'), 'the bar is open');

  await p.storage.enabledItem.setValue(false);
  await settle();
  check(!p.bar().classList.contains('igf-media-open'), 'turning IGFocus off closes it immediately');
}

{
  // An avatar is media too. It is not what anyone means by "save this".
  const p = await page({
    settings: { mediaDownloader: true },
    body: `<main><article><img id="avatar" src="${CDN}/avatar.jpg"></article></main>`,
  });
  const avatar = p.window.document.getElementById('avatar');
  p.box(avatar, { width: 32, height: 32 });
  p.hover(avatar);
  check(
    p.bar() === null || !p.bar().classList.contains('igf-media-open'),
    'a 32px avatar never gets a save button',
  );
}

console.log('\nthe MP3 button');

const REEL = `
  <main>
    <article>
      <video id="clip"></video>
      <a href="/reel/ReelCode/">reel</a>
    </article>
  </main>`;

{
  const p = await page({
    settings: { mediaDownloader: true, mediaAudio: true },
    body: REEL,
  });
  const clip = p.window.document.getElementById('clip');
  p.box(clip, { width: 470, height: 830 });
  p.publish([asset({ key: 'r', kind: 'video', code: 'ReelCode', url: `${CDN}/reel.mp4` })]);

  p.hover(clip);
  check(p.buttons().length === 2, 'a Reel offers both save and MP3', ` (${p.buttons().length})`);
  check(
    p.buttons()[1].getAttribute('aria-label').toLowerCase().includes('mp3'),
    'and the second one is the MP3',
  );

  p.buttons()[0].click();
  await settle();
  check(p.sent[0]?.filename.endsWith('.mp4'), 'saving the Reel saves the video file');
}

{
  const p = await page({
    settings: { mediaDownloader: true, mediaAudio: true },
    body: POST,
  });
  const photo = p.window.document.getElementById('photo');
  p.box(photo, { width: 470, height: 590 });
  p.publish([asset({})]);
  p.hover(photo);
  check(p.buttons().length === 1, 'a photo never offers to extract audio it does not have');
}

{
  const p = await page({ settings: { mediaAudio: true }, body: REEL });
  const clip = p.window.document.getElementById('clip');
  p.box(clip, { width: 470, height: 830 });
  p.publish([asset({ key: 'r', kind: 'video', code: 'ReelCode', url: `${CDN}/reel.mp4` })]);
  p.hover(clip);
  check(
    p.buttons().length === 1 && p.buttons()[0].getAttribute('aria-label').toLowerCase().includes('mp3'),
    'the extractor can be on with the downloader off, and offers only itself',
  );
}

console.log('\nthe story pill');

const STORY_URL = 'https://www.instagram.com/stories/natgeo/3400000000000000001/';

function storyItems() {
  return [
    asset({ key: 's2', story: true, takenAt: 200, url: `${CDN}/s2.jpg`, code: '' }),
    asset({ key: 's1', story: true, takenAt: 100, url: `${CDN}/s1.jpg`, code: '' }),
    asset({
      key: 's3',
      story: true,
      kind: 'video',
      takenAt: 300,
      url: `${CDN}/s3.mp4`,
      code: '',
    }),
    asset({ key: 'other', story: true, takenAt: 150, owner: 'someoneelse', url: `${CDN}/x.jpg` }),
    asset({ key: 'post', story: false, takenAt: 400, url: `${CDN}/p.jpg` }),
  ];
}

{
  const p = await page({ url: STORY_URL, settings: { mediaBatch: true } });
  check(p.pill() === null, 'with nothing loaded there is no pill');

  p.publish(storyItems());
  await settle();
  check(p.pill() !== null, 'once the stories arrive, the pill does');
  check(
    p.pill().textContent.includes('3'),
    "and counts only that account's story items",
    ` (“${p.pill().textContent}”)`,
  );

  p.pill().click();
  // Three items, with the batch's own pause between each.
  await settle(3 * 400 + 300);
  check(p.sent.length === 3, 'clicking it saves all three', ` (${p.sent.length})`);
  check(
    p.sent.map((message) => message.url).join() ===
      [`${CDN}/s1.jpg`, `${CDN}/s2.jpg`, `${CDN}/s3.mp4`].join(),
    'in the order they were posted',
  );
  check(
    p.sent[1]?.filename.includes('_02.') && p.sent[2]?.filename.includes('_03.'),
    'numbered so the folder sorts the same way',
    ` (${p.sent.map((message) => message.filename.split('/').pop()).join(', ')})`,
  );
  check(p.sent[2].filename.endsWith('.mp4'), 'a video story keeps its own extension');
  check(p.toast().includes('3'), 'and the page is told how many were saved');
}

{
  const p = await page({ url: STORY_URL, settings: { mediaBatch: false, mediaDownloader: true } });
  p.publish(storyItems());
  await settle();
  check(p.pill() === null, 'the pill needs its own switch, not just the downloader');
}

{
  const p = await page({ url: 'https://www.instagram.com/', settings: { mediaBatch: true } });
  p.publish(storyItems());
  await settle();
  check(p.pill() === null, 'and it never appears outside the story viewer');
}

{
  const p = await page({
    url: 'https://www.instagram.com/stories/highlights/17900000000000000/',
    settings: { mediaBatch: true },
  });
  p.publish(storyItems());
  await settle();
  check(p.pill() !== null, 'a highlight gets one too');
  check(
    p.pill().textContent.includes('4'),
    'covering every story item known, since the URL names no account',
    ` (“${p.pill().textContent}”)`,
  );
}

{
  const p = await page({ url: STORY_URL, settings: { mediaBatch: true } });
  p.publish(storyItems());
  await settle();
  await p.storage.settingsItem.setValue({ mediaBatch: false });
  await settle();
  check(p.pill() === null, 'switching the batch saver off takes the pill with it');
}

/* ── The profile picture ───────────────────────────────────────────────────
 *
 * An avatar is 150px, and the hover bar only fires on media of 160 or more —
 * so the one picture Instagram gives you no way to see or keep had nothing on
 * it at all. It gets its own pair of controls, and they have to be sure about
 * what they are pointed at: a header on a profile, not every small image on the
 * site, and the full-size URL rather than the thumbnail on screen.
 */

console.log('\nthe profile picture');

const PROFILE = `
  <main>
    <header>
      <span><img id="avatar" alt="natgeo's profile picture"
            src="${CDN.replace('t51.2885-15', 't51.2885-19')}/s150x150/av_1.jpg?oh=AVA"></span>
      <h2>natgeo</h2>
    </header>
    <article><a href="/p/CodeOne/"><img id="tile" alt="tile"></a></article>
  </main>`;

async function profilePage(settings = { mediaDownloader: true }, api = null, { app = null, extra = '' } = {}) {
  const p = await page({ url: 'https://www.instagram.com/natgeo/', settings, body: PROFILE + extra, api, app });
  const avatar = p.window.document.getElementById('avatar');
  p.box(avatar, { width: 150, height: 150, top: 80, left: 40 });
  return { p, avatar };
}

{
  const { p, avatar } = await profilePage();
  p.hover(avatar);
  check(p.avatarBar() !== null, 'hovering the avatar builds its own bar');
  check(
    p.avatarBar().classList.contains('igf-media-open'),
    'and opens it, though the picture is far too small for the post bar',
  );
  check(p.avatarButtons().length === 2, 'with two buttons on it: view, and save');
  check(
    p.avatarButtons().map((b) => b.getAttribute('aria-label')).join(' | ') ===
      'View full size | Save picture',
    'each named for what it does',
    ` (${JSON.stringify(p.avatarButtons().map((b) => b.getAttribute('aria-label')))})`,
  );
  check(
    p.avatarButtons().every((b) => b.querySelector('.igf-media-icon svg') !== null),
    'and drawn as an icon rather than a typed-out character',
  );
}

{
  const { p, avatar } = await profilePage();
  p.hover(avatar);
  p.avatarButtons()[1].dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
  await p.settle(30);
  const save = p.sent.find((message) => message.type === 'igfocus:media:save');
  check(save !== undefined, 'saving asks the background to download it');
  check(
    save?.url === `${CDN.replace('t51.2885-15', 't51.2885-19')}/av_1.jpg?oh=AVA`,
    'at full size, with the 150px crop taken out of the path',
    ` (${save?.url})`,
  );
  check(
    save?.filename.startsWith('IGFocus/natgeo/') && save?.filename.endsWith('_profile.jpg'),
    'into the account’s own folder',
    ` (${save?.filename})`,
  );
  check(p.toast().length > 0, 'and the page is told it happened');
}

/* Instagram's own API, as it answers a signed-in browser: a 320px picture from
   web_profile_info, the original from users/{id}/info. */
const HD = `${CDN.replace('t51.2885-15', 't51.2885-19')}/av_1080.jpg?stp=dst-jpg_s1080x1080&oh=HD`;
const MID = `${CDN.replace('t51.2885-15', 't51.2885-19')}/av_320.jpg?stp=dst-jpg_s320x320&oh=MID`;
const instagramApi = (url) => {
  if (url.includes('/api/v1/users/web_profile_info/?username=natgeo')) {
    return { data: { user: { id: '787132', profile_pic_url_hd: MID, profile_pic_url: MID } } };
  }
  if (url.endsWith('/api/v1/users/787132/info/')) {
    return { user: { hd_profile_pic_url_info: { url: HD, width: 1080, height: 1080 }, hd_profile_pic_versions: [{ url: MID, width: 320 }] } };
  }
  return null;
};

{
  const { p, avatar } = await profilePage({ mediaDownloader: true }, instagramApi);
  p.hover(avatar);
  await p.settle(30);
  check(p.window.__asked.length === 2 && p.window.__asked.every((a) => a.appId === '936619743392459'), 'hovering already asks Instagram for the big picture, as its web app', ` (${JSON.stringify(p.window.__asked)})`);
  p.avatarButtons()[1].dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
  await p.settle(30);
  const save = p.sent.find((message) => message.type === 'igfocus:media:save');
  check(save?.url === HD, 'saving keeps the original 1080px picture, not the 150px thumbnail', ` (${save?.url})`);
  p.hover(avatar);
  p.avatarButtons()[1].dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
  await p.settle(30);
  check(p.window.__asked.length === 2, 'and asks once per account, not once per click');
}

{
  const api = (url) => (url.includes('web_profile_info') ? { data: { user: { id: '787132', profile_pic_url_hd: MID } } } : null);
  const { p, avatar } = await profilePage({ mediaDownloader: true }, api);
  p.hover(avatar);
  p.avatarButtons()[1].dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
  await p.settle(30);
  check(p.sent.find((m) => m.type === 'igfocus:media:save')?.url === MID, 'without the original, the 320px one');
}


/* Where the original can come from on real Instagram, and what each miss falls back to. */
const ORIGINAL = `${CDN.replace('t51.2885-15', 't51.2885-19')}/av_orig.jpg?oh=ORIGINAL`;
const savedUrl = (p) => p.sent.filter((m) => m.type === 'igfocus:media:save').at(-1)?.url;
const appAsks = (p) => p.sent.filter((m) => m.type === 'igfocus:avatar:hd');
const saveFromBar = async (p, avatar) => {
  p.hover(avatar);
  await p.settle(30);
  p.avatarButtons()[1].dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
  await p.settle(40);
};
// What a desktop browser really gets: web_profile_info answers, users/{id}/info says "useragent mismatch".
const browserApi = (url) =>
  url.includes('web_profile_info') ? { data: { user: { id: '787132', username: 'natgeo', profile_pic_url_hd: MID } } } : null;

{
  // A fresh load of a profile: Instagram bakes the profile query's answer into the HTML.
  const baked = `<script type="application/json" data-sjs>${JSON.stringify({ require: [['ScheduledServerJS', 'handle', null, [{ __bbox: { result: { data: { user: { username: 'natgeo', pk: '787132', profile_pic_url: MID, hd_profile_pic_url_info: { url: ORIGINAL, width: 1080, height: 1080 } } } } } }]]] })}</script>`;
  const { p, avatar } = await profilePage({ mediaDownloader: true }, browserApi, { extra: baked });
  await saveFromBar(p, avatar);
  check(savedUrl(p) === ORIGINAL, 'the original baked into the page is used', ` (${savedUrl(p)})`);
  check(p.window.__asked.length === 0 && appAsks(p).length === 0, 'without asking Instagram anything more', ` (${p.window.__asked.length} web, ${appAsks(p).length} app)`);
}

{
  // Moving to a profile inside Instagram: its query answer passes the harvester, which hands on the picture.
  const { p, avatar } = await profilePage({ mediaDownloader: true }, browserApi);
  p.window.dispatchEvent(new p.window.MessageEvent('message', { source: p.window, data: { source: 'igfocus:media:avatars', avatars: [{ username: 'natgeo', id: '787132', url: ORIGINAL, width: 1080 }] } }));
  await saveFromBar(p, avatar);
  check(savedUrl(p) === ORIGINAL, 'the original from Instagram’s own profile query is used', ` (${savedUrl(p)})`);
  check(p.window.__asked.length === 0 && appAsks(p).length === 0, 'again without asking for it');
}

{
  const { p, avatar } = await profilePage({ mediaDownloader: true }, browserApi);
  p.window.dispatchEvent(new p.window.MessageEvent('message', { source: p.window, data: { source: 'igfocus:media:avatars', avatars: [{ username: 'natgeo', url: 'https://evil.example/x.jpg', width: 9999 }, { username: 7, url: ORIGINAL }] } }));
  await saveFromBar(p, avatar);
  check(savedUrl(p) !== 'https://evil.example/x.jpg' && savedUrl(p) !== ORIGINAL, 'a forged or malformed hand-on is ignored', ` (${savedUrl(p)})`);
}

{
  // Nothing on the page and the web API refuses: the background asks as Instagram's app.
  const { p, avatar } = await profilePage({ mediaDownloader: true }, browserApi, { app: (id) => (id === '787132' ? { url: ORIGINAL, width: 1080 } : null) });
  await saveFromBar(p, avatar);
  check(appAsks(p).length === 1 && appAsks(p)[0].id === '787132', 'the background is asked for that account’s original, by id', ` (${JSON.stringify(appAsks(p))})`);
  check(savedUrl(p) === ORIGINAL, 'and its answer is what gets saved', ` (${savedUrl(p)})`);
  await saveFromBar(p, avatar);
  check(appAsks(p).length === 1, 'asked once per account, not per click');
}

{
  const { p, avatar } = await profilePage({ mediaDownloader: true }, browserApi, { app: () => null });
  await saveFromBar(p, avatar);
  check(savedUrl(p) === MID, 'when every source fails, the 320px one is still better than the thumbnail', ` (${savedUrl(p)})`);
}

{
  const { p, avatar } = await profilePage({ mediaDownloader: true }, browserApi, { app: () => ({ url: 'https://evil.example/x.jpg', width: 1080 }) });
  await saveFromBar(p, avatar);
  check(savedUrl(p) === MID, 'an answer off Instagram’s CDN is never used', ` (${savedUrl(p)})`);
}

{
  // The web API already gives the original: the app route is never touched.
  const { p, avatar } = await profilePage({ mediaDownloader: true }, instagramApi, { app: () => ({ url: ORIGINAL, width: 1080 }) });
  await saveFromBar(p, avatar);
  check(savedUrl(p) === HD && appAsks(p).length === 0, 'when the web API has the original, the app route is never asked', ` (${savedUrl(p)}, ${appAsks(p).length})`);
}

{
  // The lookup settled on 320px; then Instagram's own query delivers the original.
  const { p, avatar } = await profilePage({ mediaDownloader: true }, browserApi, { app: () => null });
  await saveFromBar(p, avatar);
  p.window.dispatchEvent(new p.window.MessageEvent('message', { source: p.window, data: { source: 'igfocus:media:avatars', avatars: [{ username: 'natgeo', id: '787132', url: ORIGINAL, width: 1080 }] } }));
  await saveFromBar(p, avatar);
  check(savedUrl(p) === ORIGINAL, 'a bigger picture arriving later still wins', ` (${savedUrl(p)})`);
}

{
  const { p, avatar } = await profilePage();
  p.hover(avatar);
  p.avatarButtons()[0].dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
  check(p.viewer()?.querySelector('.igf-media-full')?.classList.contains('igf-media-avatar'), 'the viewer draws a profile picture at its own big size');
}

{
  const { p, avatar } = await profilePage();
  p.hover(avatar);
  p.avatarButtons()[0].dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
  check(p.viewer() !== null, 'the view button opens the picture full size');
  // The picture is chosen once the original lookup answers (here: no API, so at once).
  await new Promise((done) => setTimeout(done, 50));
  check(
    p.viewer().querySelector('.igf-media-full')?.getAttribute('src') ===
      `${CDN.replace('t51.2885-15', 't51.2885-19')}/av_1.jpg?oh=AVA`,
    'showing the full-size file, not the thumbnail',
  );
  check(
    p.viewer().querySelector('.igf-media-who')?.textContent === '@natgeo',
    'and saying whose it is',
  );
  check(
    p.viewer().querySelector('.igf-media-foot .igf-media-btn') !== null,
    'with a save button inside it too',
  );

  p.key('Escape');
  check(p.viewer() === null, 'Escape closes it');
}

{
  const { p, avatar } = await profilePage();
  p.hover(avatar);
  p.avatarButtons()[0].dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
  p.viewer().dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
  check(p.viewer() === null, 'and so does a click on the backdrop');
}

{
  const { p, avatar } = await profilePage({});
  p.hover(avatar);
  check(p.avatarBar() === null, 'with the downloader off the avatar has nothing on it');
}

{
  const { p, avatar } = await profilePage();
  p.hover(avatar);
  p.avatarButtons()[0].dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
  await p.storage.settingsItem.setValue({ mediaDownloader: false });
  await p.settle(30);
  check(
    !p.avatarBar()?.classList.contains('igf-media-open'),
    'switching it off closes the bar',
  );
  check(p.viewer() === null, 'and takes the full-size view down with it');
}

{
  // The inbox has a header with an avatar in it too, and it is not a profile.
  const p = await page({
    url: 'https://www.instagram.com/direct/inbox/',
    settings: { mediaDownloader: true },
    body: `<main><header><img id="avatar" alt="natgeo"></header></main>`,
  });
  const avatar = p.window.document.getElementById('avatar');
  p.box(avatar, { width: 56, height: 56 });
  p.hover(avatar);
  check(p.avatarBar() === null, 'an avatar somewhere that is not a profile is left alone');
}

console.log('\nthe catalog');

{
  const p = await page({ settings: { mediaDownloader: true }, body: POST });
  const photo = p.window.document.getElementById('photo');
  p.box(photo, { width: 470, height: 590 });

  // The small copy first, the full-resolution one after — which is the order
  // a page actually loads them in.
  p.publish([asset({ url: `${CDN}/full_1080.jpg?oh=SMALL`, width: 640, height: 800 })]);
  p.publish([asset({ url: `${CDN}/full_1080.jpg?oh=LARGE`, width: 1080, height: 1350 })]);

  p.hover(photo);
  p.buttons()[0].click();
  await settle();
  check(p.sent[0]?.url.includes('LARGE'), 'a later, larger copy of the same asset wins');

  p.publish([asset({ url: `${CDN}/full_1080.jpg?oh=TINY`, width: 150, height: 150 })]);
  p.hover(photo);
  p.buttons()[0].click();
  await settle();
  check(p.sent[1]?.url.includes('LARGE'), 'and a smaller one never replaces it');
}

{
  const p = await page({ settings: { mediaDownloader: true }, body: POST });
  const before = p.window.document.body.innerHTML;
  p.publish([asset({})]);
  p.publish(null);
  p.window.dispatchEvent(
    new p.window.MessageEvent('message', { source: {}, data: { source: 'igfocus:media:assets', assets: [asset({})] } }),
  );
  await settle();
  check(
    p.window.document.querySelector('main').innerHTML === new JSDOM(`<body>${before}</body>`).window.document.querySelector('main').innerHTML,
    'nothing the sniffer says ever rewrites the page',
  );
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
