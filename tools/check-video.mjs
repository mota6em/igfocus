import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// The video bar: seek, length, speed — `npm run check:video`.

const here = path.dirname(fileURLToPath(import.meta.url));

async function load(entry, options = {}) {
  const out = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    alias: { '@': process.cwd() },
    ...options,
  });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
}

const video = await load('src/config/video.ts');
const { DEFAULT_SETTINGS, FEATURES_BY_ID } = await load('src/config/features.ts');
const { LANGUAGES, tr } = await load('src/lib/i18n.ts');

const ui = (
  await build({
    entryPoints: ['entrypoints/videoui.content.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'ui',
    platform: 'browser',
    target: 'chrome120',
    alias: { '@/src/lib/storage': path.join(here, 'fixtures/storage-stub.mjs'), '@': process.cwd() },
    banner: { js: 'var defineContentScript = (d) => d;' },
    footer: { js: 'globalThis.__ui = ui.default;' },
  })
).outputFiles[0].text;

let failures = 0;
function check(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}
const settle = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));

console.log('\nthe arithmetic');
check(video.clock(0) === '0:00' && video.clock(7.9) === '0:07' && video.clock(75) === '1:15', 'clock reads m:ss');
check(video.clock(3725) === '1:02:05', 'and h:mm:ss past an hour');
check(video.clock(Number.NaN) === '0:00' && video.clock(Infinity) === '0:00', 'an unloaded or live video reads 0:00');
{
  const seen = [1];
  for (let i = 0; i < video.SPEEDS.length; i += 1) seen.push(video.nextSpeed(seen.at(-1)));
  check(seen.join() === '1,1.25,1.5,2,0.75,1', 'speed cycles 1 → 1.25 → 1.5 → 2 → 0.75 → 1', ` (${seen.join()})`);
  check(video.SPEEDS.every((s) => video.previousSpeed(video.nextSpeed(s)) === s), 'and back, one step at a time');
  check(video.nextSpeed(3) === 1, 'an unknown speed starts the cycle over');
}
check(video.isSpeed(1.5) && !video.isSpeed(3) && !video.isSpeed('1.5') && !video.isSpeed(undefined), 'only a cycle speed is kept');
check(video.speedLabel(1) === '1×' && video.speedLabel(1.25) === '1.25×', 'speeds read 1× and 1.25×');
check(video.timeAt(100, 400, 60) === 15, 'a quarter of the bar is a quarter of the video');
check(video.timeAt(-20, 400, 60) === 0 && video.timeAt(900, 400, 60) === 60, 'past either end clamps to it');
check(video.timeAt(100, 400, Number.NaN) === 0 && video.timeAt(100, 0, 60) === 0, 'no length or no bar seeks nowhere');
check(!video.wantsControls('/stories/natgeo/123/') && video.wantsControls('/reels/C1/') && video.wantsControls('/'), 'off on stories, on everywhere else');

console.log('\nthe switch');
check(DEFAULT_SETTINGS[video.VIDEO_CONTROLS] === true, 'on for everyone, new and existing installs');
check(FEATURES_BY_ID[video.VIDEO_CONTROLS]?.category === 'media', 'listed under Media');
check(
  LANGUAGES.every(({ code }) => code === 'en' || tr(code, `feature.${video.VIDEO_CONTROLS}`, '') !== tr('en', `feature.${video.VIDEO_CONTROLS}`, '')),
  'named in every language',
);

async function page({ url = 'https://www.instagram.com/', settings = {}, enabled = true, lang = 'en', videoRate = 1, size = 470 } = {}) {
  const dom = new JSDOM(
    `<!doctype html><html><body><input id="search"><div id="mount"><article><div class="wrap"><video id="a"></video><div class="cover"></div></div></article><video id="b"></video></div></body></html>`,
    { url, runScripts: 'outside-only', pretendToBeVisual: true },
  );
  const { window } = dom;
  window.__igfState = { enabled, settings: { videoControls: true, ...settings }, lang, videoRate };
  const doc = window.document;

  const box = (el, top, left, width, height) => {
    el.getBoundingClientRect = () => ({ top, left, width, height, right: left + width, bottom: top + height });
  };
  for (const [id, top] of [['a', 100], ['b', 900]]) {
    const el = doc.getElementById(id);
    box(el, top, 100, size, size);
    let time = 0;
    let paused = false;
    let rate = 1;
    Object.defineProperty(el, 'duration', { value: 45, configurable: true });
    Object.defineProperty(el, 'currentTime', { get: () => time, set: (v) => { time = v; }, configurable: true });
    Object.defineProperty(el, 'paused', { get: () => paused, configurable: true });
    Object.defineProperty(el, 'playbackRate', { get: () => rate, set: (v) => { rate = v; }, configurable: true });
    el.play = async () => { paused = false; };
    el.pause = () => { paused = true; };
  }
  box(doc.querySelector('.cover'), 100, 100, size, size);

  window.eval(ui);
  await window.__ui.main();
  await settle();

  const move = (x, y, target = doc.querySelector('.cover')) =>
    target.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y }));
  const fire = (el, type) => el.dispatchEvent(new window.Event(type));
  const overlay = () => doc.querySelector('.igf-video');
  const open = () => overlay()?.classList.contains('igf-video-open') === true;
  const key = (name, target = doc.body) =>
    target.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  return { window, doc, move, fire, overlay, open, key, box, a: doc.getElementById('a'), b: doc.getElementById('b'), state: window.__igfState };
}

console.log('\nhovering a video');
{
  const p = await page();
  check(!p.open(), 'nothing until the pointer is over a video');
  p.move(300, 300);
  check(p.open(), 'the bar opens over a video, through the block Instagram lays on top of it');
  p.a.currentTime = 12;
  p.fire(p.a, 'timeupdate');
  check(p.overlay().querySelector('.igf-video-time').textContent === '0:12 / 0:45', 'it shows where the video is and how long it runs');
  check(p.overlay().style.getPropertyValue('--igf-video-at') === String(12 / 45), 'and the bar fills to match');
  check(p.overlay().style.top === '100px' && p.overlay().style.width === '470px', 'laid exactly over the video');
  check(p.overlay().dir === 'ltr', 'time runs left to right in every language');

  const track = p.overlay().querySelector('.igf-video-track');
  p.box(track, 558, 100, 470, 12);
  track.dispatchEvent(new p.window.MouseEvent('pointerdown', { bubbles: true, clientX: 100 + 470 / 4, clientY: 565 }));
  check(Math.abs(p.a.currentTime - 45 / 4) < 0.01, 'pressing a quarter of the way along seeks a quarter in', ` (${p.a.currentTime})`);
  track.dispatchEvent(new p.window.MouseEvent('pointermove', { bubbles: true, clientX: 100 + 470 / 2, clientY: 565 }));
  check(Math.abs(p.a.currentTime - 22.5) < 0.01, 'and dragging follows the pointer');
  track.dispatchEvent(new p.window.MouseEvent('pointerup', { bubbles: true }));
  track.dispatchEvent(new p.window.MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 565 }));
  check(Math.abs(p.a.currentTime - 22.5) < 0.01, 'letting go stops it');

  let reached = 0;
  p.doc.body.addEventListener('click', () => (reached += 1));
  p.overlay().querySelector('.igf-video-toggle').click();
  track.click();
  check(p.a.paused, 'the play button pauses');
  check(reached === 0, 'and no click on the bar reaches Instagram');
  check(p.overlay().querySelector('.igf-video-toggle').getAttribute('aria-label') === 'Play', 'it then offers to play');

  p.a.currentTime = 20;
  p.key('ArrowRight');
  check(p.a.currentTime === 25, '→ skips 5 seconds');
  p.key('ArrowLeft');
  p.key('ArrowLeft');
  check(p.a.currentTime === 15, '← goes back 5');
  p.a.currentTime = 43;
  p.key('ArrowRight');
  check(p.a.currentTime === 45, 'never past the end');
  p.a.currentTime = 20;
  p.key('ArrowRight', p.doc.getElementById('search'));
  check(p.a.currentTime === 20, 'and typing in search keeps its arrows');

  p.move(5, 5, p.doc.body);
  await settle();
  check(!p.open(), 'leaving the video closes it');
}

console.log('\nspeed');
{
  const p = await page();
  p.move(300, 300);
  const speed = p.overlay().querySelector('.igf-video-speed');
  check(speed.textContent === '1×', 'starts at 1×');
  speed.click();
  check(p.a.playbackRate === 1.25 && speed.textContent === '1.25×', 'a click plays it at 1.25×');
  check(p.b.playbackRate === 1.25, 'and every other video on the page');
  await settle();
  check(p.state.videoRate === 1.25, 'and it is remembered');
  p.b.playbackRate = 1;
  p.fire(p.b, 'play');
  check(p.b.playbackRate === 1.25, 'a video that starts later starts at it too');
  p.key('<');
  check(p.a.playbackRate === 1, '< steps back down');
  p.key('>');
  p.key('>');
  check(p.a.playbackRate === 1.5, '> steps up');
}
{
  const p = await page({ videoRate: 2 });
  check(p.a.playbackRate === 2 && p.b.playbackRate === 2, 'a speed kept from before applies on the next visit');
}
{
  const p = await page({ videoRate: 7 });
  check(p.a.playbackRate === 1, 'a stored speed that is not one of the cycle is ignored');
}

console.log('\nwhere it stays away');
{
  const p = await page({ url: 'https://www.instagram.com/stories/natgeo/1/' });
  p.move(300, 300);
  check(!p.open(), 'stories keep their own tap-to-skip');
}
{
  const p = await page({ size: 120 });
  p.move(150, 150);
  check(!p.open(), 'a thumbnail-sized video gets no bar');
}
{
  const p = await page({ settings: { videoControls: false }, videoRate: 2 });
  p.move(300, 300);
  check(!p.open(), 'switched off, no bar');
  check(p.a.playbackRate === 1, 'and no speed');
}
{
  const p = await page({ enabled: false });
  p.move(300, 300);
  check(!p.open(), 'with IGFocus off, no bar');
}
console.log('\nswitched while the page is open');
{
  const p = await page({ videoRate: 1.5 });
  p.move(300, 300);
  check(p.open() && p.a.playbackRate === 1.5, 'on: bar up, 1.5×');
  await p.window.__igfStorage.settingsItem.setValue({ videoControls: false });
  check(!p.open(), 'switched off: the bar goes at once');
  check(p.a.playbackRate === 1 && p.b.playbackRate === 1, 'and every video is back to 1×');
  await p.window.__igfStorage.settingsItem.setValue({ videoControls: true });
  await p.window.__igfStorage.videoRateItem.setValue(2);
  check(p.a.playbackRate === 2, 'a speed picked in another tab reaches this one');
}

console.log('\nin Arabic');
{
  const p = await page({ lang: 'ar' });
  p.move(300, 300);
  check(p.overlay().querySelector('.igf-video-track').getAttribute('aria-label') === 'التقديم أو الإرجاع', 'the bar is named in the reader’s language');
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
