/*
 * The listing, as a shopper will see it, before anything is uploaded.
 *
 *   "/mnt/c/Program Files/nodejs/node.exe" tools/cws-preview.mjs [lang] [search words]
 *
 * Opens the live Chrome Web Store in headless Chrome, and on the page itself
 * swaps IGFocus's pictures and words for the ones in this repository: the new
 * small tile in a search result, and on the listing the icon, the five
 * screenshots and the description. Two screenshots of that land in
 * store/shots/audit/ — sim-search-<lang>.png and sim-listing-<lang>.png — so a
 * change to the store's pictures can be judged at the size the store shows
 * them, next to the listings it competes with. Nothing is sent anywhere.
 *
 * It runs on Windows Node (22 or later, for the built-in WebSocket) and
 * Windows Chrome, which is what can reach the store from this machine: WSL's
 * Chrome lacks libraries, and WSL cannot reach a Windows debugging port. Run
 * `npm run build && node tools/gen-store-assets.mjs` first so the pictures
 * exist. The consent cookies skip the EU consent wall.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = Number(process.env.CDP_PORT ?? 9335);
const ID = 'pbebpecodjdihghkhpeeokidjjdbhafp';
const ROOT = process.cwd();
const OUT = path.join(ROOT, 'store', 'shots', 'audit');
const [lang = 'en', ...words] = process.argv.slice(2);
const search = words.join(' ') || 'distraction free instagram';

const assets = lang === 'en' ? path.join(ROOT, 'store', 'assets') : path.join(ROOT, 'store', 'assets', lang);
const png = (file) => `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
const shots = [1, 2, 3, 4, 5].map((n) => png(path.join(assets, `chrome-screenshot-0${n}.png`)));
const tile = png(path.join(ROOT, 'store', 'assets', 'chrome-small-promo.png'));
const icon = png(path.join(ROOT, 'public', 'icon', '128.png'));
const description = fs.readFileSync(path.join(ROOT, 'store', 'descriptions', `${lang}.md`), 'utf8');
const hl = { zh: 'zh-CN', zh_TW: 'zh-TW', pt: 'pt-BR' }[lang] ?? lang;

fs.mkdirSync(OUT, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'igf-cws-'));
const chrome = spawn(
  CHROME,
  ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--window-size=1400,2000', 'about:blank'],
  { stdio: 'ignore' },
);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let socket;
for (let tries = 0; tries < 50 && !socket; tries += 1) {
  try {
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const page = targets.find((target) => target.type === 'page');
    if (page) socket = new WebSocket(page.webSocketDebuggerUrl);
  } catch {
    // Chrome is still starting.
  }
  if (!socket) await sleep(200);
}
if (!socket) throw new Error('Chrome never opened its debugging port.');
await new Promise((resolve) => socket.addEventListener('open', resolve));

let next = 0;
const waiting = new Map();
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && waiting.has(message.id)) {
    waiting.get(message.id)(message);
    waiting.delete(message.id);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    next += 1;
    waiting.set(next, resolve);
    socket.send(JSON.stringify({ id: next, method, params }));
  });
const run = (expression) => send('Runtime.evaluate', { expression });
const shoot = async (name, height) => {
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1400, height, scale: 1 } });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.result.data, 'base64'));
  console.log(`wrote store/shots/audit/${name}`);
};

try {
  await send('Network.enable');
  for (const [name, value] of [['SOCS', 'CAESHAgBEhJnd3NfMjAyMzA4MTAtMF9SQzIaAmVuIAEaBgiA_LyaBg'], ['CONSENT', 'YES+cb']]) {
    await send('Network.setCookie', { name, value, domain: '.google.com', path: '/', secure: true });
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 2000, deviceScaleFactor: 1, mobile: false });

  // A search the listing ranks for, with the new tile in IGFocus's card.
  await send('Page.navigate', { url: `https://chromewebstore.google.com/search/${encodeURIComponent(search)}?hl=${hl}` });
  await sleep(7000);
  await run(`(() => {
    for (const link of document.querySelectorAll('a[href*="${ID}"]')) {
      const card = link.closest('div[jscontroller]') || link.parentElement;
      for (const img of (card || link).querySelectorAll('img')) { img.srcset = ''; img.src = ${JSON.stringify(tile)}; }
    }
  })()`);
  await sleep(800);
  await shoot(`sim-search-${lang}.png`, 1100);

  // The listing: its icon, its five screenshots, its description.
  await send('Page.navigate', { url: `https://chromewebstore.google.com/detail/${ID}?hl=${hl}` });
  await sleep(7000);
  await run(`(() => {
    const shots = ${JSON.stringify(shots)};
    // The alt text is in the page's language, but it always names IGFocus, and a
    // screenshot's carries its number: "Item media 3 (screenshot) for IGFocus…".
    for (const img of document.images) {
      const alt = img.alt || '';
      if (!alt.includes('IGFocus')) continue;
      const media = alt.match(/\\d+/);
      img.srcset = '';
      img.src = media ? shots[Number(media[0]) - 1] : ${JSON.stringify(icon)};
    }
    const box = [...document.querySelectorAll('p, div')].find(
      (el) => el.children.length === 0 && el.textContent.includes('IGFocus') && el.textContent.length > 200,
    );
    if (box) { box.style.whiteSpace = 'pre-wrap'; box.textContent = ${JSON.stringify(description)}; }
  })()`);
  await sleep(1200);
  await shoot(`sim-listing-${lang}.png`, 2000);
} finally {
  socket.close();
  chrome.kill();
}
