import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const CHROME =
  process.env.CHROME_PATH ?? '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe';
const ROOT = process.cwd();
const SHOTS = path.join(ROOT, 'store', 'shots');
const OUT = path.join(ROOT, 'store', 'assets');
const PORT = Number(process.env.SHOT_PORT ?? 8899);

const HEAD = `
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    color: #14121a;
    background: #f6f4fb;
  }
  .stage {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
    height: 100vh;
    padding: 34px;
    background:
      radial-gradient(120% 90% at 12% 0%, rgba(124, 58, 237, 0.16), transparent 60%),
      radial-gradient(110% 80% at 100% 100%, rgba(214, 41, 118, 0.14), transparent 55%),
      #f6f4fb;
    overflow: hidden;
  }
  .stage.dark {
    color: #f4f2f8;
    background:
      radial-gradient(120% 90% at 10% 0%, rgba(124, 58, 237, 0.34), transparent 60%),
      radial-gradient(110% 80% at 100% 100%, rgba(214, 41, 118, 0.24), transparent 55%),
      #0d0b13;
  }
  h1 { margin: 0; font-size: 34px; letter-spacing: -0.02em; text-align: center; }
  p.sub { margin: 0; font-size: 17px; opacity: 0.72; text-align: center; max-width: 780px; }
  .card {
    transform: scale(0.88);
    transform-origin: center top;
    border-radius: 20px;
    overflow: hidden;
    box-shadow: 0 30px 70px rgba(20, 14, 40, 0.28), 0 2px 8px rgba(20, 14, 40, 0.12);
    background: #fff;
  }
  iframe { display: block; border: 0; }
  .panel {
    width: 720px;
    padding: 22px 24px;
    border-radius: 20px;
    background: #fff;
    box-shadow: 0 30px 70px rgba(20, 14, 40, 0.28);
  }
  .dark .panel { background: #17151f; }
  .row { display: flex; align-items: flex-end; gap: 10px; margin-bottom: 12px; }
  .row.me { justify-content: flex-end; }
  .who {
    width: 30px; height: 30px; border-radius: 50%;
    display: grid; place-items: center;
    background: linear-gradient(135deg, #fa7e1e, #d62976);
    color: #fff; font-size: 12px; font-weight: 700;
  }
  .bubble {
    max-width: 60%; padding: 9px 14px; border-radius: 18px;
    background: #f0eef6; font-size: 15px; line-height: 1.35;
  }
  .dark .bubble { background: #242130; color: #ece9f5; }
  .bubble.me { background: #7c3aed; color: #fff; }
  .photo {
    position: relative; border-radius: 18px;
    background: linear-gradient(135deg, #fed976 0%, #fa7e1e 28%, #d62976 62%, #4f5bd5 100%);
    box-shadow: 0 30px 70px rgba(20, 14, 40, 0.3);
  }
  .bar {
    position: absolute; display: flex; gap: 4px; padding: 5px;
    border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(18, 18, 23, 0.66); backdrop-filter: blur(14px);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.34);
  }
  .btn {
    display: inline-flex; align-items: center; height: 34px;
    border-radius: 999px; background: rgba(255, 255, 255, 0.12); color: #fff;
    font-size: 12.5px; font-weight: 600;
  }
  .btn i { display: grid; place-items: center; width: 34px; height: 34px; }
  .btn span { padding-inline-end: 13px; }
  .btn.wide { background: rgba(255, 255, 255, 0.22); }
  svg { width: 18px; height: 18px; }
  .caption { display: flex; gap: 10px; align-items: center; font-size: 15px; opacity: 0.8; }
  .tag {
    padding: 4px 10px; border-radius: 999px; font-size: 13px; font-weight: 600;
    background: rgba(124, 58, 237, 0.12); color: #7c3aed;
  }
  .dark .tag { background: rgba(167, 139, 250, 0.18); color: #c4b5fd; }
  .logo { display: flex; align-items: center; gap: 14px; }
  .mark {
    width: 76px; height: 76px; border-radius: 22px;
    background: linear-gradient(135deg, #fed976, #fa7e1e 25%, #d62976 55%, #4f5bd5);
    display: grid; place-items: center;
  }
  .mark svg { width: 46px; height: 46px; }
  .name { font-size: 46px; font-weight: 800; letter-spacing: -0.03em; }
</style>`;

const EYE = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.7"
  stroke-linecap="round" stroke-linejoin="round">
  <rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.6"/>
  <path d="M6.6 12c1.9-2.7 3.7-4 5.4-4s3.5 1.3 5.4 4c-1.9 2.7-3.7 4-5.4 4s-3.5-1.3-5.4-4Z"/>
  <circle cx="12" cy="12" r="1.5" fill="#fff" stroke="none"/>
  <circle cx="17.4" cy="6.6" r="1.05" fill="#fff" stroke="none"/>
</svg>`;

const ICON = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

const SAVE = ICON(
  '<path d="M12 3.5v10.5m0 0 4-4m-4 4-4-4"/><path d="M4.5 16.5v2A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-2"/>',
);
const VIEW = ICON(
  '<path d="M2.8 12S6.9 5.5 12 5.5 21.2 12 21.2 12 17.1 18.5 12 18.5 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="3.1"/>',
);
const MUSIC = ICON(
  '<path d="M9 18V6.2l10-2v11.6"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="16.5" cy="15.8" r="2.6"/>',
);
const PHONE = ICON(
  '<path d="M6.5 4.5h3l1.5 4-2 1.5a11 11 0 0 0 5 5l1.5-2 4 1.5v3a1.5 1.5 0 0 1-1.7 1.5C11.6 18.3 5.7 12.4 5 5.2A1.5 1.5 0 0 1 6.5 4.5Z"/>',
);
const CAM = ICON('<rect x="3" y="6" width="12" height="12" rx="3"/><path d="m15 11 6-3.5v9L15 13"/>');

const popup = (query = '') =>
  `<div class="card"><iframe src="./popup-real.html${query}" width="760" height="660"></iframe></div>`;

const mediaPhoto = (width, height) => `
  <div class="photo" style="width:${width}px;height:${height}px">
    <div class="bar" style="top:14px; right:14px;">
      <span class="btn wide"><i>${SAVE}</i><span>Save this</span></span>
      <span class="btn"><i>${MUSIC}</i></span>
    </div>
    <div class="bar" style="left:50%; bottom:-17px; transform:translateX(-50%);">
      <span class="btn wide"><i>${VIEW}</i><span>View full size</span></span>
      <span class="btn"><i>${SAVE}</i></span>
    </div>
  </div>`;

const SHOT_LIST = [
  {
    file: 'screenshot-1-popup.png',
    size: '1280,800',
    body: `<div class="stage">
      <h1>Instagram, on your terms</h1>
      <p class="sub">Thirty-three switches in one panel. Nothing phones home, nothing is tracked, and everything is off until you turn it on.</p>
      ${popup()}
    </div>`,
  },
  {
    file: 'screenshot-2-ghost.png',
    size: '1280,800',
    body: `<div class="stage">
      <h1>Ghost Mode: read without being read</h1>
      <p class="sub">Story views, DM read receipts, typing indicators and live joins are stopped at the network, not hidden in the page.</p>
      ${popup('?preset=ghost')}
    </div>`,
  },
  {
    file: 'screenshot-3-quiet.png',
    size: '1280,800',
    body: `<div class="stage">
      <h1>One click, and the noise is gone</h1>
      <p class="sub">Presets for the usual cases, or thirty-three switches if you would rather draw the line yourself. Every one of them is reversible.</p>
      ${popup('?preset=quiet')}
    </div>`,
  },
  {
    file: 'screenshot-4-media.png',
    size: '1280,800',
    body: `<div class="stage">
      <h1>Save what you are looking at</h1>
      <p class="sub">The full-resolution file Instagram itself fetched — not the copy resized for your screen. Profile pictures get a full-size view of their own.</p>
      ${mediaPhoto(560, 380)}
      <p class="caption"><span class="tag">Media &amp; Archiving</span> Photos, videos, Reels, whole story timelines, and audio as MP3.</p>
    </div>`,
  },
  {
    file: 'screenshot-5-archive.png',
    size: '1280,800',
    body: `<div class="stage dark">
      <h1>Keep the whole conversation</h1>
      <p class="sub">One button in the chat header writes the thread to a single HTML file — searchable, offline, and built inside your browser.</p>
      <div class="panel">
        <div style="display:flex;align-items:center;gap:12px;padding-bottom:14px;border-bottom:1px solid rgba(255,255,255,0.12)">
          <span class="who">S</span>
          <b style="font-size:16px">Sam Rivera</b>
          <span style="margin-inline-start:auto;display:flex;gap:6px;color:#cfc9de">
            <span class="btn" style="background:rgba(255,255,255,0.06)"><i>${PHONE}</i></span>
            <span class="btn" style="background:rgba(255,255,255,0.06)"><i>${CAM}</i></span>
            <span class="btn wide" style="background:#7c3aed"><i>${SAVE}</i><span>Export this chat (1,482)</span></span>
          </span>
        </div>
        <div class="row" style="margin-top:16px"><span class="who">S</span><span class="bubble">this whole thread, in one file</span></div>
        <div class="row me"><span class="bubble me">searchable, and it opens offline</span></div>
      </div>
      <p class="caption"><span class="tag">Chat Archive</span> Nothing is uploaded, and nothing is sent anywhere.</p>
    </div>`,
  },
];

const TILES = [
  {
    file: 'promo-tile-440x280.png',
    size: '440,280',
    body: `<div class="stage dark" style="gap:16px;padding:22px">
      <div class="logo"><span class="mark">${EYE}</span><span class="name">IGFocus</span></div>
      <p class="sub" style="font-size:17px;opacity:0.86">Instagram, on your terms.</p>
      <p class="sub" style="font-size:14px;opacity:0.6">Quiet the feed · Ghost Mode · Save media</p>
    </div>`,
  },
  {
    file: 'promo-marquee-1400x560.png',
    size: '1400,560',
    body: `<div class="stage dark" style="flex-direction:row;gap:56px;justify-content:center">
      <div style="display:flex;flex-direction:column;gap:18px;max-width:600px">
        <div class="logo"><span class="mark">${EYE}</span><span class="name">IGFocus</span></div>
        <h1 style="text-align:start;font-size:38px">Instagram, on your terms</h1>
        <p class="sub" style="text-align:start;font-size:19px;opacity:0.78">
          Hide the feed, Reels, Stories and like counts. Read DMs without “Seen”.
          Save what you are looking at. No ads, no accounts, no tracking.
        </p>
      </div>
      ${mediaPhoto(470, 330)}
    </div>`,
  },
];

function page(body) {
  return `<!doctype html><html><head>${HEAD}</head><body>${body}</body></html>`;
}

function windowsPath(unixPath) {
  return unixPath
    .replace(/^\/mnt\/([a-z])\//, (_, drive) => `${drive.toUpperCase()}:\\`)
    .split('/')
    .join('\\');
}

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

const all = [...SHOT_LIST, ...TILES];

for (const shot of all) {
  fs.writeFileSync(path.join(SHOTS, shot.file.replace(/\.png$/, '.html')), page(shot.body));
}

for (const shot of all) {
  execFileSync(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--virtual-time-budget=6000',
    `--screenshot=${windowsPath(path.join(OUT, shot.file))}`,
    `--window-size=${shot.size}`,
    `http://localhost:${PORT}/${shot.file.replace(/\.png$/, '.html')}`,
  ]);
  console.log(`wrote store/assets/${shot.file}`);
}
