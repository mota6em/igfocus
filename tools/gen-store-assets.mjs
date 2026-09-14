/*
 * The Chrome Web Store's pictures, drawn from the built popup.
 *
 *   npm run build && node tools/gen-store-assets.mjs
 *
 * Every image is an HTML page rendered by headless Chrome, so a change to the
 * popup is a rebuild away from being in the listing, and nothing here is a
 * hand-edited bitmap that drifts from the product. The five screenshots, the
 * small tile and the marquee all come out of the one run.
 *
 * What the store gets is the real panel wherever the real panel can carry the
 * point — the whole popup, or one card cropped out of it at a size that reads
 * — and the extension's own on-page controls (the save bar, the "save all"
 * pill, the daily-limit curtain) over neutral placeholder pages where it
 * cannot. No captured Instagram page, no third-party branding, no private
 * account's photos. And nothing that ships switched off: the chat exporter
 * and the unsend logger are "coming soon" in the panel, so they are not in a
 * screenshot either.
 *
 * The script stages `store/shots/` itself — copies the built popup in, writes
 * the stand-in page that gives it a `chrome.storage` to talk to, writes the
 * shot pages — serves that directory, and drives Chrome at it. Chrome's own
 * screenshotter writes 24-bit RGB PNGs, which is the format the store wants
 * (no alpha), and the last step checks every file for exactly that.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

const CHROME =
  process.env.CHROME_PATH ?? '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe';
const ROOT = process.cwd();
const BUILD = path.join(ROOT, '.output', 'chrome-mv3');
const SHOTS = path.join(ROOT, 'store', 'shots');
const OUT = path.join(ROOT, 'store', 'assets');
const PORT = Number(process.env.SHOT_PORT ?? 8899);
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

// ---------------------------------------------------------------------------
// The popup, outside an extension
// ---------------------------------------------------------------------------

/*
 * The built popup with an in-memory stand-in for `chrome.storage`, so it can
 * render from a plain web server. The query string picks the state:
 *
 *   ?preset=on|ghost|quiet|focus|tracker  seeds settings (and data) for a shot
 *   ?tall=1                             lets the panel grow past 600px so a
 *                                       whole section can be shown at once
 *   ?only=privacy                       keeps one section's card and nothing
 *                                       else, and writes its height into the
 *                                       page title so a crop can be measured
 *   ?lang=de                            any of the twelve UI languages
 *   ?claim=1                            opens the founders row's claim sheet
 */
function standIn(js, css) {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>IGFocus</title>
    <script>
      (function () {
        var data = { sync: {}, local: {} };
        var listeners = [];
        function area(name) {
          return {
            get: async function (keys) {
              if (keys === null || keys === undefined) return Object.assign({}, data[name]);
              var wanted = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
              var out = {};
              wanted.forEach(function (key) { if (key in data[name]) out[key] = data[name][key]; });
              return out;
            },
            set: async function (items) {
              var changes = {};
              Object.keys(items).forEach(function (key) {
                changes[key] = { oldValue: data[name][key], newValue: items[key] };
                data[name][key] = items[key];
              });
              listeners.forEach(function (fn) { fn(changes, name); });
            },
            remove: async function (keys) { [].concat(keys).forEach(function (key) { delete data[name][key]; }); },
            clear: async function () { data[name] = {}; },
            onChanged: { addListener: function (fn) { listeners.push(fn); }, removeListener: function () {} },
          };
        }
        var storage = {
          sync: area('sync'),
          local: area('local'),
          onChanged: { addListener: function (fn) { listeners.push(fn); }, removeListener: function () {} },
        };
        var api = {
          runtime: {
            id: 'preview',
            getURL: function (p) { return p; },
            getManifest: function () { return { version: '${VERSION}' }; },
            sendMessage: async function () { return { url: null }; },
            onMessage: { addListener: function () {} },
          },
          storage: storage,
          i18n: { getMessage: function () { return ''; } },
        };
        globalThis.chrome = api;
        globalThis.browser = api;

        // The popup shrinks itself to 80% on a screen shorter than 900px, and a
        // headless window is exactly that. The shots want the full-size panel.
        try {
          Object.defineProperty(window.screen, 'availHeight', { value: 1080, configurable: true });
        } catch (error) {}

        var params = new URLSearchParams(location.search);
        var preset = params.get('preset');
        var hour = 3600000;

        // Sections ship closed, which is right in the product and right in a
        // screenshot too: the three modes are the picture.
        var sections = ['hide', 'privacy', 'focus', 'save', 'look', 'soon'];
        data.sync.collapsedSections = sections;

        var quiet = {
          disableRecommendations: true, hideSuggestedRail: true, disableReels: true, disableExplore: true,
          hideStoriesHome: true,
        };
        var pad = function (n) { return String(n).padStart(2, '0'); };
        var key = function (back) {
          var t = new Date();
          t.setDate(t.getDate() - back);
          return t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
        };
        var week = function (minutes) {
          data.local.focusDays = {};
          minutes.forEach(function (m, i) {
            data.local.focusDays[key(minutes.length - 1 - i)] = { ms: m * 60000, px: Math.round((i === minutes.length - 1 ? 412 : 200) * 96 / 0.0254) };
          });
        };
        if (preset === 'on') {
          data.sync.settings = Object.assign({}, quiet, {
            ghostMode: true, focusTimer: true, focusLimit: '30', focusCounter: true,
          });
          // Two weeks, so the panel has a last week to compare this one with,
          // and a week of receipts Ghost Mode has stopped.
          week([70, 55, 64, 48, 71, 39, 60, 52, 44, 18, 27, 61, 12, 12]);
          data.local.ghostBlocked = {};
          [9, 4, 7, 6, 8, 5, 2].forEach(function (n, i) { data.local.ghostBlocked[key(6 - i)] = n; });
        }
        if (preset === 'ghost') {
          data.sync.settings = Object.assign({}, quiet, {
            ghostMode: true, blockStorySeen: true, blockDmSeen: true, blockTyping: true, blockLiveJoin: true,
          });
          data.sync.collapsedSections = sections.filter(function (s) { return s !== 'privacy'; });
        }
        if (preset === 'quiet') {
          data.sync.settings = Object.assign({}, quiet, {
            disableCounts: true, disableNewMessages: true, hideThreads: true,
          });
          data.sync.collapsedSections = sections.filter(function (s) { return s !== 'hide'; });
        }
        if (preset === 'focus') {
          // A week that has a shape: four days over a 30-minute line, today among them.
          data.sync.settings = Object.assign({}, quiet, {
            ghostMode: true, focusTimer: true, focusLimit: '30', focusAction: 'curtain', focusCounter: true,
          });
          data.sync.collapsedSections = sections.filter(function (s) { return s !== 'focus'; });
          week([52, 44, 18, 27, 61, 12, 31]);
        }
        if (preset === 'tracker') {
          data.sync.settings = { followerTracker: true, trackerSchedule: 'daily', trackerNotify: true };
          data.local.trackerProfiles = [
            { id: '1', username: 'mota6em', fullName: '', avatar: null, isSelf: true, isPrivate: false,
              track: { followers: true, following: true }, notify: true, addedAt: Date.now() - 30 * hour,
              lastCheckedAt: Date.now() - 2 * hour, lastOkAt: Date.now() - 2 * hour, status: 'ok',
              counts: { followers: 1240, following: 312 }, pausedUntil: null, strikes: 0 },
            { id: '2', username: 'getigfocus', fullName: '', avatar: null, isSelf: false, isPrivate: false,
              track: { followers: true, following: false }, notify: false, addedAt: Date.now() - 26 * hour,
              lastCheckedAt: Date.now() - 26 * hour, lastOkAt: Date.now() - 26 * hour, status: 'stale',
              counts: { followers: 86, following: 21 }, pausedUntil: null, strikes: 0 },
          ];
          data.local.trackerUsers = {
            '11': { id: '11', username: 'lina.reads', fullName: 'Lina', avatar: null, seenAt: Date.now() },
            '12': { id: '12', username: 'onur', fullName: 'Onur K.', avatar: null, seenAt: Date.now() },
            '13': { id: '13', username: 'studio.vale', fullName: 'Vale', avatar: null, seenAt: Date.now() },
          };
          data.local.trackerEvents = [
            { id: 'a', profileId: '1', list: 'followers', kind: 'gained', userId: '11', at: Date.now() - 2 * hour, read: false },
            { id: 'b', profileId: '1', list: 'followers', kind: 'gained', userId: '12', at: Date.now() - 2 * hour, read: false },
            { id: 'c', profileId: '1', list: 'followers', kind: 'lost', userId: '13', at: Date.now() - 2 * hour, read: false },
          ];
          data.local.trackerChecks = {
            '1': [1240, 1238, 1236, 1231, 1229, 1230, 1228].map(function (n, i) {
              return { at: Date.now() - i * 24 * hour, followers: n, following: 312, trigger: 'scheduled' };
            }),
          };
        }

        if (params.get('tall')) {
          var style = document.createElement('style');
          style.textContent = '[class~="h-[600px]"]{height:auto!important;min-height:600px}';
          document.head.append(style);
        }
        var lang = params.get('lang');
        if (lang) data.sync.lang = lang;
        window.__igfPreview = data;

        if (preset === 'tracker') {
          // The tracker's card sits at the bottom of a scrolling column, so a
          // shot of the panel has to scroll to it the way a person would.
          addEventListener('load', function () {
            setTimeout(function () {
              var sections = document.querySelectorAll('section');
              for (var i = 0; i < sections.length; i++) {
                var node = sections[i];
                if (!node.textContent || !node.textContent.includes('Watchlist')) continue;
                var column = node.closest('[class*="overflow-y-auto"]') || node.parentElement;
                if (params.get('tab') === 'watchlist') {
                  var buttons = node.querySelectorAll('button');
                  for (var j = 0; j < buttons.length; j++) {
                    if (buttons[j].textContent && buttons[j].textContent.startsWith('Watchlist')) { buttons[j].click(); break; }
                  }
                }
                setTimeout(function () { if (column) column.scrollTop = column.scrollHeight; }, 120);
                break;
              }
            }, 300);
          });
        }
        if (params.get('claim')) {
          addEventListener('load', function () {
            setTimeout(function () {
              var menu = document.querySelector('[aria-haspopup="menu"][aria-expanded]');
              if (menu) menu.click();
            }, 250);
          });
        }

        // One section's card, alone on the page. The card is lifted out of
        // the popup and made the whole document, so a crop of it needs no
        // coordinates — only its height, which is written into the title
        // for the generator's measuring pass to read back.
        var only = params.get('only');
        if (only) {
          addEventListener('load', function () {
            setTimeout(function () {
              var panel = document.getElementById('igf-section-' + only);
              var card = panel && panel.parentElement;
              if (!card) { document.title = 'missing'; return; }
              var style = document.createElement('style');
              style.textContent = 'html,body{width:368px!important;height:auto!important;margin:0!important;background:transparent!important}';
              document.head.append(style);
              document.body.replaceChildren(card);
              document.title = String(Math.ceil(card.getBoundingClientRect().height));
            }, 400);
          });
        }
      })();
    </script>
    <script type="module" crossorigin src="./${js}"></script>
    <link rel="stylesheet" crossorigin href="./${css}">
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`;
}

// ---------------------------------------------------------------------------
// The shared look
// ---------------------------------------------------------------------------

const HEAD = `
<meta charset="utf-8">
<style>
  :root {
    --ink: #f4f2f8;
    --ink-2: rgba(244, 242, 248, 0.76);
    --ink-3: rgba(244, 242, 248, 0.5);
    --accent: #7c3aed;
    --accent-2: #a772ff;
    --warn: #fb7185;
    --card: #ffffff;
    --card-ink: #121217;
    --card-muted: #5c5c69;
    --card-faint: #8a8a98;
    --card-line: #e4e4ea;
    --card-raised: #f9f9fb;
    --card-fill: #e9e9ef;
    --display: 'Segoe UI Variable Display', 'Segoe UI', system-ui, -apple-system, sans-serif;
    --text: 'Segoe UI Variable Text', 'Segoe UI', system-ui, -apple-system, sans-serif;
    --shadow: 0 30px 80px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.09);
    --ig: linear-gradient(135deg, #fed976, #fa7e1e 28%, #d62976 60%, #4f5bd5);
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; }
  body {
    font-family: var(--text);
    color: var(--ink);
    background: #0d0b13;
    -webkit-font-smoothing: antialiased;
  }
  svg { display: block; }

  /* The stage every picture stands on: one dark ground, two soft lights. */
  .stage {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100vw;
    height: 100vh;
    padding: 48px 60px 0;
    overflow: hidden;
    background:
      radial-gradient(80% 60% at 10% -5%, rgba(124, 58, 237, 0.42), transparent 62%),
      radial-gradient(60% 50% at 100% 105%, rgba(214, 41, 118, 0.3), transparent 58%),
      radial-gradient(40% 35% at 55% 50%, rgba(79, 91, 213, 0.14), transparent 65%),
      #0d0b13;
  }
  .copy { flex: none; display: flex; flex-direction: column; align-items: center; }
  h1 {
    margin: 0;
    max-width: 1080px;
    font: 800 46px/1.12 var(--display);
    letter-spacing: -0.025em;
    text-align: center;
  }
  h1 q { quotes: '“' '”'; }
  .sub {
    margin: 14px 0 0;
    max-width: 960px;
    font-size: 20px;
    line-height: 1.42;
    color: var(--ink-2);
    text-align: center;
  }
  .scene {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 36px;
    width: 100%;
    margin-bottom: 54px;
  }
  .trust {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 22px;
    display: flex;
    justify-content: center;
    gap: 10px;
    font-size: 14px;
    font-weight: 500;
    color: var(--ink-3);
  }
  .trust span + span::before { content: '·'; margin-inline-end: 10px; }
  /* The mark in the corner of every picture, so the carousel reads as one product. */
  .brand {
    position: absolute;
    left: 28px;
    bottom: 18px;
    display: flex;
    align-items: center;
    gap: 9px;
    font: 700 15px/1 var(--display);
    letter-spacing: -0.01em;
    color: var(--ink-2);
  }
  .brand .mark { box-shadow: 0 4px 14px rgba(214, 41, 118, 0.3); }

  .lockup { display: flex; align-items: center; gap: 16px; }
  .mark {
    display: grid;
    place-items: center;
    background: var(--ig);
    box-shadow: 0 10px 30px rgba(214, 41, 118, 0.35);
  }
  .mark svg { width: 60%; height: 60%; }
  .name { font: 800 44px/1 var(--display); letter-spacing: -0.035em; }

  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 32px;
    padding: 0 13px 0 11px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.07);
    font-size: 14px;
    font-weight: 600;
    color: var(--ink);
  }
  .chip svg { width: 16px; height: 16px; color: var(--accent-2); }
  .tile .chip { gap: 6px; height: 28px; padding: 0 11px 0 9px; font-size: 13px; }
  .tile .chip svg { width: 14px; height: 14px; }

  .popup, .crop { flex: none; overflow: hidden; background: #fff; box-shadow: var(--shadow); }
  .popup { border-radius: 16px; }
  iframe { display: block; border: 0; }

  .card {
    flex: none;
    color: var(--card-ink);
    background: var(--card);
    border-radius: 16px;
    box-shadow: var(--shadow);
  }
  .label {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--ink-3);
  }
  .stack { display: flex; flex-direction: column; align-items: center; gap: 14px; }
  .caption { display: flex; align-items: center; gap: 8px; font-size: 15px; color: var(--ink-2); }
  .caption svg { width: 16px; height: 16px; color: var(--accent-2); }

  /* --- the extension's own on-page controls, as they are in content/style.css --- */
  .bar {
    position: absolute;
    display: flex;
    gap: 4px;
    white-space: nowrap;
    padding: 5px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 999px;
    background: rgba(18, 18, 23, 0.62);
    backdrop-filter: blur(14px) saturate(1.4);
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22), 0 12px 32px rgba(0, 0, 0, 0.34);
  }
  .btn {
    display: inline-flex;
    align-items: center;
    height: 34px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
    font: 600 12.5px/1 var(--text);
  }
  .btn i { display: grid; place-items: center; width: 34px; height: 34px; }
  .btn i svg { width: 18px; height: 18px; }
  .btn span { padding-inline-end: 13px; }
  .btn.wide { background: rgba(255, 255, 255, 0.22); }
  .pill {
    position: absolute;
    left: 50%;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    transform: translateX(-50%);
    padding: 9px 16px;
    border-radius: 999px;
    background: rgba(20, 20, 26, 0.82);
    color: #fff;
    font: 600 13px/1.2 var(--text);
    white-space: nowrap;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.32);
  }
  .pill svg { width: 15px; height: 15px; }
  .badge {
    position: absolute;
    bottom: 16px;
    left: 16px;
    padding: 6px 11px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 999px;
    background: #131318;
    color: var(--warn);
    font: 600 12px/1 var(--text);
    letter-spacing: 0.01em;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.28);
  }

  /* --- a story, as a phone shows one --- */
  .story {
    position: relative;
    flex: none;
    overflow: hidden;
    border-radius: 22px;
    box-shadow: var(--shadow);
    background: #1a1424;
  }
  .story .art {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(55% 40% at 38% 42%, rgba(254, 217, 118, 0.95), transparent 70%),
      radial-gradient(60% 45% at 85% 30%, rgba(250, 126, 30, 0.85), transparent 70%),
      radial-gradient(80% 55% at 50% 100%, rgba(79, 91, 213, 0.95), transparent 70%),
      radial-gradient(60% 50% at 10% 85%, rgba(150, 47, 191, 0.9), transparent 70%),
      linear-gradient(170deg, #b8236a, #d62976 40%, #4f5bd5);
  }
  .story .art::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.35), transparent 30%, transparent 60%, rgba(0, 0, 0, 0.45));
  }
  .segs { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; gap: 3px; }
  .segs i { flex: 1; height: 2.5px; border-radius: 2px; background: rgba(255, 255, 255, 0.35); }
  .segs i.on { background: #fff; }
  .story-head {
    position: absolute;
    top: 24px;
    left: 12px;
    right: 12px;
    display: flex;
    align-items: center;
    gap: 9px;
    color: #fff;
    font-size: 13px;
    font-weight: 600;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  }
  .story-head .ago { font-weight: 400; opacity: 0.8; }
  .ring { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: #fff; }
  .ring i { display: block; width: 26px; height: 26px; border-radius: 50%; background: var(--ig); }

  /* --- a DM thread --- */
  .dm { width: 440px; }
  .dm-head { display: flex; align-items: center; gap: 11px; padding: 14px 18px; border-bottom: 1px solid var(--card-line); }
  .dm-head b { display: block; font-size: 15px; }
  .dm-head small { display: block; font-size: 12px; color: var(--card-faint); }
  .dm-head .more { margin-inline-start: auto; color: var(--card-faint); }
  .dm-head .more svg { width: 20px; height: 20px; }
  .who {
    display: grid;
    place-items: center;
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: linear-gradient(135deg, #fa7e1e, #d62976);
    color: #fff;
    font-size: 13px;
    font-weight: 700;
  }
  .who.sm { width: 26px; height: 26px; font-size: 11px; }
  .who.blank { visibility: hidden; }
  .dm-msgs { display: flex; flex-direction: column; gap: 8px; padding: 18px 18px 8px; }
  .row { display: flex; align-items: flex-end; gap: 8px; }
  .bubble {
    max-width: 74%;
    padding: 9px 14px;
    border-radius: 18px;
    background: #efeff4;
    font-size: 14.5px;
    line-height: 1.35;
  }
  .receipt {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 6px 0 0 34px;
    font-size: 13px;
    color: var(--card-faint);
  }
  .receipt s { text-decoration: line-through; text-decoration-color: var(--warn); text-decoration-thickness: 2px; }
  .ghost-tag {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px 4px 7px;
    border-radius: 999px;
    background: rgba(124, 58, 237, 0.12);
    color: var(--accent);
    font-size: 12px;
    font-weight: 700;
  }
  .ghost-tag svg { width: 13px; height: 13px; }
  .compose {
    display: flex;
    align-items: center;
    height: 40px;
    margin: 10px 18px 18px;
    padding: 0 16px;
    border: 1px solid var(--card-line);
    border-radius: 999px;
    color: var(--card-faint);
    font-size: 14px;
  }

  /* --- a page, as a wireframe --- */
  .wire, .browser {
    position: relative;
    flex: none;
    overflow: hidden;
    color: var(--card-ink);
    background: var(--card);
    border-radius: 14px;
    box-shadow: var(--shadow);
  }
  .w-top {
    display: flex;
    align-items: center;
    gap: 12px;
    height: 52px;
    padding: 0 18px;
    border-bottom: 1px solid var(--card-line);
  }
  .w-word { width: 84px; height: 14px; border-radius: 7px; background: var(--card-ink); opacity: 0.85; }
  .w-ic { width: 22px; height: 22px; border-radius: 6px; background: var(--card-fill); }
  .w-ic.gone { background: none; border: 1.5px dashed rgba(124, 58, 237, 0.5); }
  .w-top .w-ic:first-of-type { margin-inline-start: auto; }
  .w-body { display: flex; }
  .w-col { flex: 1; min-width: 0; padding: 16px 18px; overflow: hidden; }
  .w-side { flex: none; width: 190px; padding: 16px 14px; border-inline-start: 1px solid #f0f0f4; }
  .stories { display: flex; gap: 12px; height: 62px; margin-bottom: 14px; }
  .dot { flex: none; width: 46px; height: 46px; padding: 2.5px; border-radius: 50%; background: var(--ig); }
  .dot i { display: block; width: 100%; height: 100%; border: 2px solid #fff; border-radius: 50%; background: var(--card-fill); }
  .post { overflow: hidden; border: 1px solid var(--card-line); border-radius: 10px; margin-bottom: 12px; }
  .p-head { display: flex; align-items: center; gap: 8px; padding: 9px 10px; }
  .ava { flex: none; width: 24px; height: 24px; border-radius: 50%; background: #d9d9e2; }
  .line { height: 8px; border-radius: 4px; background: var(--card-line); }
  .p-img { height: 120px; background: linear-gradient(135deg, #ece9f5, #dcd7ea); }
  .p-acts { display: flex; gap: 10px; padding: 9px 10px; }
  .p-acts i { width: 18px; height: 18px; border-radius: 5px; background: #d9d9e2; }
  .p-acts .line { align-self: center; margin-inline-start: auto; }
  .s-row { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
  .s-row .line { flex: 1; }
  .gone {
    display: grid;
    place-items: center;
    margin-bottom: 12px;
    border: 1.5px dashed rgba(124, 58, 237, 0.45);
    border-radius: 10px;
    background: rgba(124, 58, 237, 0.04);
  }
  .gone span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px 5px 8px;
    border-radius: 999px;
    background: rgba(124, 58, 237, 0.1);
    color: var(--accent);
    font-size: 12.5px;
    font-weight: 700;
    white-space: nowrap;
  }
  .gone svg { width: 14px; height: 14px; }
  .qcard {
    width: 262px;
    padding: 16px 16px 14px;
    border: 1px solid var(--card-line);
    border-radius: 14px;
    background: var(--card);
    text-align: center;
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.1);
  }
  .qcard .qmark {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    margin: 0 auto 6px;
    border-radius: 9px;
    background: rgba(124, 58, 237, 0.1);
    color: var(--accent);
  }
  .qcard .qmark svg { width: 16px; height: 16px; }
  .qcard small { display: block; font-size: 8.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--card-faint); }
  .qcard b { display: block; margin: 3px 0 4px; font-size: 13px; }
  .qcard p { margin: 0 0 10px; font-size: 10px; line-height: 1.45; color: var(--card-muted); }
  .qcard .qrow { display: flex; justify-content: center; gap: 5px; }
  .qcard .qrow .qbtn {
    display: inline-block;
    padding: 5px 8px;
    border: 1px solid var(--card-line);
    border-radius: 7px;
    background: none;
    color: var(--card-ink);
    font-size: 9.5px;
    font-weight: 600;
    white-space: nowrap;
  }
  .qcard .qrow .qbtn.primary { border-color: var(--accent); background: var(--accent); color: #fff; }
  .arrow { display: flex; flex-direction: column; align-items: center; gap: 10px; color: var(--ink-2); font-size: 14px; font-weight: 600; text-align: center; }
  .arrow svg { width: 36px; height: 36px; color: var(--accent-2); }

  /* --- the daily-limit curtain, as focus.content.ts draws it --- */
  .veil {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: rgba(6, 6, 9, 0.74);
    backdrop-filter: blur(7px) grayscale(1);
  }
  .panel {
    width: 380px;
    padding: 26px 24px 20px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 18px;
    background: #131318;
    color: #f4f4f8;
    font: 400 13px/1.55 var(--text);
    text-align: center;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
  }
  .panel .pmark { display: grid; place-items: center; margin-bottom: 12px; color: var(--accent-2); }
  .panel .pmark svg { width: 30px; height: 30px; }
  .panel h2 { margin: 0 0 8px; font: 600 17px/1.3 var(--text); letter-spacing: -0.01em; }
  .panel p { margin: 0 0 4px; color: rgba(244, 244, 248, 0.72); }
  .panel p.spent { margin-bottom: 18px; }
  .prow { display: flex; justify-content: center; gap: 8px; }
  .pbtn {
    padding: 9px 14px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 10px;
    font: 600 13px/1.2 var(--text);
  }
  .pbtn.primary { border-color: var(--accent-2); background: var(--accent-2); color: #121217; }

  /* --- a feed post with the save bar on it --- */
  .post-card { width: 430px; overflow: hidden; }
  .post-card .p-head { padding: 12px 14px; }
  .post-card .ava { width: 32px; height: 32px; }
  .post-card .p-img {
    position: relative;
    height: 300px;
    background:
      radial-gradient(60% 50% at 25% 30%, rgba(254, 217, 118, 0.9), transparent 70%),
      radial-gradient(55% 45% at 80% 30%, rgba(250, 126, 30, 0.85), transparent 70%),
      radial-gradient(70% 55% at 60% 100%, rgba(79, 91, 213, 0.9), transparent 70%),
      linear-gradient(150deg, #fa7e1e, #d62976 55%, #4f5bd5);
  }
  .post-card .p-acts { padding: 12px 14px 6px; }
  .post-card .p-acts svg { width: 22px; height: 22px; color: var(--card-ink); }
  .post-card .likes { padding: 0 14px 14px; font-size: 13.5px; font-weight: 600; }
  .avatar-card { width: 250px; padding: 26px 20px 24px; text-align: center; }
  .avatar-card .big {
    position: relative;
    width: 128px;
    height: 128px;
    margin: 0 auto 32px;
    padding: 4px;
    border-radius: 50%;
    background: var(--ig);
  }
  .avatar-card .fill {
    display: block;
    width: 100%;
    height: 100%;
    border: 3px solid #fff;
    border-radius: 50%;
    background:
      radial-gradient(60% 55% at 35% 35%, rgba(254, 217, 118, 0.95), transparent 70%),
      linear-gradient(150deg, #d62976, #4f5bd5);
  }
  .avatar-card b { display: block; font-size: 15px; }
  .avatar-card small { display: block; margin-top: 2px; font-size: 13px; color: var(--card-faint); }
</style>`;

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

const icon = (paths, width = 2) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}"
    stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

const I = {
  ghost: icon(
    '<path d="M9 10h.01M15 10h.01"/><path d="M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8Z"/>',
  ),
  eyeOff: icon(
    '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><path d="m2 2 20 20"/>',
  ),
  eye: icon(
    '<path d="M2.8 12S6.9 5.5 12 5.5 21.2 12 21.2 12 17.1 18.5 12 18.5 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="3.1"/>',
    1.7,
  ),
  save: icon(
    '<path d="M12 3.5v10.5m0 0 4-4m-4 4-4-4"/><path d="M4.5 16.5v2A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-2"/>',
    1.7,
  ),
  music: icon(
    '<path d="M9 18V6.2l10-2v11.6"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="16.5" cy="15.8" r="2.6"/>',
    1.7,
  ),
  timer: icon('<path d="M10 2h4"/><path d="m12 14 3-3"/><circle cx="12" cy="14" r="8"/>'),
  layout: icon(
    '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  ),
  arrow: icon('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
  heart: icon(
    '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 12 5.7 5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
    1.7,
  ),
  comment: icon('<path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 16 0Z"/>', 1.7),
  send: icon('<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>', 1.7),
  more: icon(
    '<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>',
  ),
  bell: icon('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'),
};

/* The logomark, as `src/components/Logo.tsx` draws it. */
const EYE = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.7"
  stroke-linecap="round" stroke-linejoin="round">
  <rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.6"/>
  <path d="M6.6 12c1.9-2.7 3.7-4 5.4-4s3.5 1.3 5.4 4c-1.9 2.7-3.7 4-5.4 4s-3.5-1.3-5.4-4Z"/>
  <circle cx="12" cy="12" r="1.5" fill="#fff" stroke="none"/>
  <circle cx="17.4" cy="6.6" r="1.05" fill="#fff" stroke="none"/>
</svg>`;

const mark = (size) =>
  `<span class="mark" style="width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.28)}px">${EYE}</span>`;

const lockup = (size, nameSize) =>
  `<div class="lockup">${mark(size)}<span class="name" style="font-size:${nameSize}px">IGFocus</span></div>`;

const chip = (svg, text) => `<span class="chip">${svg}${text}</span>`;

const TRUST = `<div class="trust">
  <span>Free</span><span>Open source</span><span>No account</span><span>No server</span>
  <span>No analytics</span><span>Nothing uploaded</span>
</div>
<div class="brand">${mark(26)}<span>IGFocus</span></div>`;

const copy = (title, sub) => `<div class="copy"><h1>${title}</h1><p class="sub">${sub}</p></div>`;

const POPUP_W = 400;
const POPUP_H = 600;

/* The whole popup, at a scale. `height` past 600 wants `?tall=1` in the query. */
const popup = ({ query = '', scale = 1, height = POPUP_H } = {}) => `
  <div class="popup" style="width:${POPUP_W * scale}px;height:${height * scale}px">
    <div style="transform:scale(${scale});transform-origin:0 0;width:${POPUP_W}px;height:${height}px">
      <iframe src="./popup-real.html${query}" width="${POPUP_W}" height="${height}"></iframe>
    </div>
  </div>`;

/*
 * One section's card out of the popup, at a scale. The stand-in lifts the
 * card out and makes it the whole page (`?only=`), so nothing here is a
 * coordinate; the height comes from a measuring pass before the render.
 */
const CARD_W = 368;
const sectionCrop = ({ preset, section, height, scale = 1 }) => `
  <div class="crop" style="width:${CARD_W * scale}px;height:${height * scale}px;border-radius:${12 * scale}px">
    <div style="transform:scale(${scale});transform-origin:0 0;width:${CARD_W}px;height:${height}px;overflow:hidden">
      <iframe src="./popup-real.html?preset=${preset}&only=${section}" width="${CARD_W}" height="${height}"></iframe>
    </div>
  </div>`;

const story = ({ w, h, segs, on, name, ago, pill, headScale = 1 }) => `
  <div class="story" style="width:${w}px;height:${h}px">
    <div class="art"></div>
    <div class="segs">${'<i class="on"></i>'.repeat(on)}${'<i></i>'.repeat(segs - on)}</div>
    <div class="story-head" style="zoom:${headScale}">
      <span class="ring"><i></i></span><span>${name}</span><span class="ago">${ago}</span>
    </div>
    ${pill ? `<span class="pill" style="bottom:${Math.round(h * 0.11)}px">${pill}</span>` : ''}
  </div>`;

const saveBar = (label) => `
  <div class="bar" style="top:14px;right:14px">
    <span class="btn wide"><i>${I.save}</i><span>${label}</span></span>
    <span class="btn"><i>${I.music}</i></span>
  </div>`;

const dm = () => `
  <div class="card dm">
    <div class="dm-head">
      <span class="who">L</span>
      <div><b>lina.reads</b><small>Lina</small></div>
      <span class="more">${I.more}</span>
    </div>
    <div class="dm-msgs">
      <div class="row"><span class="who sm">L</span><span class="bubble">did you see my story?</span></div>
      <div class="row"><span class="who sm blank">L</span><span class="bubble">and the DMs??</span></div>
      <div class="receipt"><s>Seen 2:14 PM</s><span class="ghost-tag">${I.ghost}Never sent</span></div>
    </div>
    <div class="compose">Message…</div>
  </div>`;

const storyDots = '<div class="stories">' + '<span class="dot"><i></i></span>'.repeat(5) + '</div>';
const post = `
  <div class="post">
    <div class="p-head"><span class="ava"></span><span class="line" style="width:90px"></span></div>
    <div class="p-img"></div>
    <div class="p-acts"><i></i><i></i><i></i><span class="line" style="width:60px"></span></div>
  </div>`;
const suggested = '<div class="s-row"><span class="line" style="width:110px;height:9px"></span></div>'
  + '<div class="s-row"><span class="ava"></span><span class="line"></span></div>'.repeat(4);

const gone = (label, height) =>
  `<div class="gone" style="height:${height}px"><span>${I.eyeOff}${label}</span></div>`;

/* The note the extension leaves where the feed was, as content/style.css draws it. */
const quietNote = (height) => `
  <div class="gone" style="height:${height}px">
    <div class="qcard">
      <span class="qmark">${EYE.replace(/#fff/g, 'currentColor')}</span>
      <small>Hidden by IGFocus</small>
      <b>The feed is hidden.</b>
      <p>You switched it off, so the timeline cannot pull you in. Messages, search and profiles work as usual.</p>
      <div class="qrow"><span class="qbtn primary">Messages</span><span class="qbtn">Show everything for 15 min</span></div>
    </div>
  </div>`;

const wire = (after) => `
  <div class="wire" style="width:520px;height:440px">
    <div class="w-top">
      <span class="w-word"></span>
      ${after
        ? '<i class="w-ic"></i><i class="w-ic gone"></i><i class="w-ic gone"></i><i class="w-ic"></i><i class="w-ic"></i>'
        : '<i class="w-ic"></i>'.repeat(5)}
    </div>
    <div class="w-body">
      <div class="w-col">
        ${after ? gone('Stories tray', 62) : storyDots}
        ${after ? quietNote(284) : post + post}
      </div>
      <div class="w-side">${after ? gone('Suggested for you', 170) : suggested}</div>
    </div>
  </div>`;

const curtain = () => `
  <div class="browser" style="width:560px;height:420px">
    <div class="w-top"><span class="w-word"></span>${'<i class="w-ic"></i>'.repeat(5)}</div>
    <div class="w-body">
      <div class="w-col">${storyDots}${post}</div>
      <div class="w-side">${suggested}</div>
    </div>
    <div class="veil">
      <div class="panel">
        <div class="pmark">${I.eye}</div>
        <h2>That’s your 30 min for today.</h2>
        <p>You set this limit yourself. Crossing it takes one click.</p>
        <p class="spent">31 min on Instagram so far today.</p>
        <div class="prow"><span class="pbtn primary">Five more minutes</span><span class="pbtn">Leave Instagram</span></div>
      </div>
    </div>
    <span class="badge">31 min</span>
  </div>`;

const postCard = () => `
  <div class="card post-card">
    <div class="p-head"><span class="ava"></span><span class="line" style="width:110px;height:9px"></span><span class="line" style="width:24px;margin-inline-start:auto"></span></div>
    <div class="p-img">${saveBar('Save this')}</div>
    <div class="p-acts">${I.heart}${I.comment}${I.send}</div>
    <div class="likes">1,204 likes</div>
  </div>`;

const avatarCard = () => `
  <div class="card avatar-card">
    <div class="big"><span class="fill"></span>
      <div class="bar" style="left:50%;bottom:-20px;transform:translateX(-50%)">
        <span class="btn wide"><i>${I.eye}</i><span>View full size</span></span>
        <span class="btn"><i>${I.save}</i></span>
      </div>
    </div>
    <b>studio.vale</b><small>Full size, uncropped</small>
  </div>`;

// ---------------------------------------------------------------------------
// The pictures
// ---------------------------------------------------------------------------

const shotsList = () => [
  {
    file: 'screenshot-1-quiet.png',
    size: [1280, 800],
    body: `<div class="stage">
      ${copy(
        'Hide the feed, Reels, Stories and Explore',
        'Quiet mode does the usual set in one tap, and a short note stands where the feed was — with a way back in for fifteen minutes. Every switch is reversible.',
      )}
      <div class="scene">
        <div class="stack"><span class="label">Before</span>${wire(false)}</div>
        <div class="arrow">${I.arrow}<span>Quiet mode<br>one tap</span></div>
        <div class="stack"><span class="label">With IGFocus</span>${wire(true)}</div>
      </div>
      ${TRUST}
    </div>`,
  },
  {
    file: 'screenshot-2-ghost.png',
    size: [1280, 800],
    body: `<div class="stage">
      ${copy(
        'View stories anonymously.<br>Read DMs without <q>Seen</q>.',
        'Ghost Mode blocks the view and read receipts at the network, before they leave your browser.<br>You read; they see nothing.',
      )}
      <div class="scene">
        ${story({ w: 190, h: 336, segs: 6, on: 2, name: 'studio.vale', ago: '2h', pill: `${I.eyeOff}&nbsp; Not in the viewer list` })}
        ${dm()}
        ${sectionCrop({ preset: 'ghost', section: 'privacy', height: MEASURED.privacy, scale: 1.2 })}
      </div>
      ${TRUST}
    </div>`,
  },
  {
    file: 'screenshot-3-media.png',
    size: [1280, 800],
    body: `<div class="stage">
      ${copy(
        'Download stories, Reels, photos and videos',
        'At the full resolution Instagram itself fetched — not the copy resized for your screen. A whole story timeline or highlight in one click, and the soundtrack as MP3.',
      )}
      <div class="scene">
        ${story({ w: 290, h: 500, segs: 12, on: 4, name: 'studio.vale', ago: '5h', pill: 'Save all 12', headScale: 1.15 })}
        ${postCard()}
        ${avatarCard()}
      </div>
      ${TRUST}
    </div>`,
  },
  {
    file: 'screenshot-4-focus.png',
    size: [1280, 800],
    body: `<div class="stage">
      ${copy(
        'See what Instagram costs you — then draw a line',
        'Your minutes, counted on your own machine and drawn as a week. Set a daily limit and choose what reaching it does: a red clock, a page drained of colour, or a stop.',
      )}
      <div class="scene">
        ${sectionCrop({ preset: 'focus', section: 'focus', height: MEASURED.focus, scale: 1.08 })}
        ${curtain()}
      </div>
      ${TRUST}
    </div>`,
  },
  {
    file: 'screenshot-5-panel.png',
    size: [1280, 800],
    body: `<div class="stage" style="flex-direction:row;align-items:center;justify-content:space-between;gap:48px;padding:0 96px 60px 84px">
      <div style="display:flex;flex-direction:column;align-items:flex-start;gap:22px;width:560px">
        <h1 style="text-align:start;font-size:52px">Instagram,<br>on your terms</h1>
        <p class="sub" style="margin:-4px 0 0;text-align:start;font-size:21px">
          Four modes, one tap each. Quiet takes the feed’s pull away, Ghost stops
          “Seen”, Time counts your minutes, Save keeps what you want — and a pause
          gives it all back for a quarter of an hour.
        </p>
        <div class="chips">
          ${chip(I.eyeOff, 'Quiet')}${chip(I.ghost, 'Ghost')}${chip(I.timer, 'Time')}${chip(I.save, 'Save')}
        </div>
      </div>
      ${popup({ query: '?preset=on&tall=1', scale: 0.93, height: 700 })}
      ${TRUST}
    </div>`,
  },
];

const TILE = `<div class="stage tile" style="justify-content:center;gap:15px;padding:24px">
  ${lockup(68, 46)}
  <p class="sub" style="margin:0;font-size:17px;color:var(--ink-2)">Instagram, on your terms.</p>
  <div class="chips" style="justify-content:center">
    ${chip(I.ghost, 'Ghost Mode')}${chip(I.save, 'Story saver')}${chip(I.timer, 'Screen time')}
  </div>
</div>`;

const tiles = () => [
  { file: 'promo-tile-440x280.png', size: [440, 280], body: TILE },
  // The same tile at three times the pixels, for anywhere outside the store.
  { file: 'promo-tile-1320x840.png', size: [440, 280], dpr: 3, body: TILE },
  {
    file: 'promo-marquee-1400x560.png',
    size: [1400, 560],
    body: `<div class="stage" style="flex-direction:row;align-items:center;justify-content:space-between;padding:0 72px 0 84px">
      <div style="display:flex;flex-direction:column;align-items:flex-start;gap:22px;width:600px">
        ${lockup(60, 40)}
        <h1 style="text-align:start;font-size:44px">Instagram, on your terms</h1>
        <p class="sub" style="margin:-6px 0 0;text-align:start;font-size:19px">
          Hide the feed and Reels. View stories anonymously and read DMs without “Seen”.
          Save any story or Reel at full resolution. Keep to a daily limit — four modes, one tap each.
        </p>
        <div class="chips">
          ${chip(I.eyeOff, 'Hide the feed')}${chip(I.ghost, 'Ghost Mode')}${chip(I.save, 'Story saver')}${chip(I.timer, 'Screen time')}
        </div>
      </div>
      ${popup({ query: '?preset=on', scale: 0.8 })}
    </div>`,
  },
];

// ---------------------------------------------------------------------------
// The reel
// ---------------------------------------------------------------------------

/*
 * The store's promo video is a YouTube link, so it has to be recorded rather
 * than rendered here — but the thing to record can be. This page plays the
 * five screenshots as five scenes, six seconds each, crossfading, with a thin
 * bar along the bottom counting the thirty seconds down. Open it at exactly
 * 1280×800 (a Chrome window with `--window-size=1280,800 --app=<url>`), start
 * a screen recording, reload, and stop it when the bar is full.
 */
const SCENE_MS = 6000;

function reel(shots) {
  const total = shots.length * SCENE_MS;
  const scenes = shots
    .map(
      (shot, index) => `<div class="scene-frame" style="animation-delay:${index * SCENE_MS}ms">${shot.body}</div>`,
    )
    .join('\n');
  return `<!doctype html><html><head>${HEAD}<style>
  html, body { width: 1280px; height: 800px; overflow: hidden; background: #0d0b13; }
  .scene-frame {
    position: absolute; inset: 0; opacity: 0;
    animation: reel-scene ${total}ms linear forwards;
  }
  .scene-frame .stage { transform: scale(1); }
  @keyframes reel-scene {
    0% { opacity: 0; transform: translateY(6px); }
    ${((400 / total) * 100).toFixed(3)}% { opacity: 1; transform: none; }
    ${(((SCENE_MS - 400) / total) * 100).toFixed(3)}% { opacity: 1; transform: none; }
    ${((SCENE_MS / total) * 100).toFixed(3)}% { opacity: 0; transform: translateY(-6px); }
    100% { opacity: 0; }
  }
  .reel-bar {
    position: absolute; left: 0; bottom: 0; height: 3px; width: 0;
    background: var(--accent-2); animation: reel-bar ${total}ms linear forwards;
  }
  @keyframes reel-bar { to { width: 100%; } }
</style></head><body>${scenes}<div class="reel-bar"></div></body></html>`;
}

// ---------------------------------------------------------------------------
// Staging, serving, rendering, checking
// ---------------------------------------------------------------------------

function page(body) {
  return `<!doctype html><html><head>${HEAD}</head><body>${body}</body></html>`;
}

function windowsPath(unixPath) {
  return unixPath
    .replace(/^\/mnt\/([a-z])\//, (_, drive) => `${drive.toUpperCase()}:\\`)
    .split('/')
    .join('\\');
}

/* Copy the built popup next to the shots and point the stand-in at it. */
function stage() {
  const builtPopup = path.join(BUILD, 'popup.html');
  if (!fs.existsSync(builtPopup)) {
    throw new Error(`No build at ${BUILD} — run \`npm run build\` first.`);
  }
  const html = fs.readFileSync(builtPopup, 'utf8');
  const js = html.match(/chunks\/popup-[\w-]+\.js/)?.[0];
  const css = html.match(/assets\/popup-[\w-]+\.css/)?.[0];
  if (!js || !css) throw new Error('Could not find the popup chunk and stylesheet in the build.');

  fs.mkdirSync(SHOTS, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const file of [js, css]) {
    fs.mkdirSync(path.join(SHOTS, path.dirname(file)), { recursive: true });
    fs.copyFileSync(path.join(BUILD, file), path.join(SHOTS, file));
  }
  // The popup loads its icon and the founders' pictures by runtime URL.
  for (const dir of ['icon', 'partners']) {
    if (fs.existsSync(path.join(BUILD, dir))) {
      fs.cpSync(path.join(BUILD, dir), path.join(SHOTS, dir), { recursive: true });
    }
  }
  fs.writeFileSync(path.join(SHOTS, 'popup-real.html'), standIn(js, css));
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

/* A static server for `store/shots`, unless something is already on the port. */
function serve() {
  const server = http.createServer((req, res) => {
    const file = path.join(SHOTS, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(SHOTS) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => {
    server.once('error', (error) => {
      if (error.code !== 'EADDRINUSE') throw error;
      console.log(`port ${PORT} is taken — using whatever is serving store/shots there`);
      resolve(null);
    });
    server.listen(PORT, '0.0.0.0', () => resolve(server));
  });
}

/* Opens the stand-in and reads the height its `?only=` mode wrote into the title. */
async function measure(query) {
  const { stdout } = await run(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--virtual-time-budget=6000',
      '--dump-dom',
      `--window-size=${CARD_W},2000`,
      `http://localhost:${PORT}/popup-real.html${query}`,
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  const height = Number(stdout.match(/<title>(\d+)<\/title>/)?.[1]);
  if (!Number.isFinite(height) || height < 50) {
    throw new Error(`Could not measure the card for ${query} (title was not a height)`);
  }
  return height;
}

async function render(shot) {
  const [width, height] = shot.size;
  await run(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--force-device-scale-factor=${shot.dpr ?? 1}`,
    '--virtual-time-budget=6000',
    `--screenshot=${windowsPath(path.join(OUT, shot.file))}`,
    `--window-size=${width},${height}`,
    `http://localhost:${PORT}/${shot.file.replace(/\.png$/, '.html')}`,
  ]);
}

/* The store wants JPEG or 24-bit PNG without an alpha channel, at these sizes exactly. */
function check(shot) {
  const head = Buffer.alloc(33);
  const fd = fs.openSync(path.join(OUT, shot.file), 'r');
  fs.readSync(fd, head, 0, 33, 0);
  fs.closeSync(fd);
  const width = head.readUInt32BE(16);
  const height = head.readUInt32BE(20);
  const depth = head[24];
  const colour = head[25];
  const [wantWidth, wantHeight] = shot.size.map((side) => side * (shot.dpr ?? 1));
  if (width !== wantWidth || height !== wantHeight) {
    throw new Error(`${shot.file} is ${width}×${height}, wanted ${wantWidth}×${wantHeight}`);
  }
  if (depth !== 8 || colour !== 2) {
    throw new Error(`${shot.file} is not a 24-bit RGB PNG (depth ${depth}, colour type ${colour})`);
  }
}

/*
 * The two section cards the shots crop out are measured before anything is
 * drawn: the stand-in is opened with `?only=` and asked, through the page
 * title, how tall the card came out. Layout changes in the popup therefore
 * move the crop rather than break it.
 */
stage();
const measuring = await serve();
const MEASURED = {};
try {
  for (const [section, preset] of [['privacy', 'ghost'], ['focus', 'focus']]) {
    MEASURED[section] = await measure(`?preset=${preset}&only=${section}`);
    console.log(`measured the ${section} card: ${MEASURED[section]}px`);
  }
} finally {
  measuring?.close();
}

const all = [...shotsList(), ...tiles()];
const only = process.argv.slice(2);
const wanted = only.length ? all.filter((shot) => only.some((name) => shot.file.includes(name))) : all;

for (const shot of all) {
  fs.writeFileSync(path.join(SHOTS, shot.file.replace(/\.png$/, '.html')), page(shot.body));
}
fs.writeFileSync(path.join(SHOTS, 'video.html'), reel(shotsList()));
console.log('wrote store/shots/video.html — the thirty-second reel, to screen-record at 1280×800');

const server = await serve();
try {
  for (const shot of wanted) {
    await render(shot);
    check(shot);
    const bytes = fs.statSync(path.join(OUT, shot.file)).size;
    const [width, height] = shot.size.map((side) => side * (shot.dpr ?? 1));
    console.log(`wrote store/assets/${shot.file}  ${width}×${height}  ${(bytes / 1024).toFixed(0)} kB`);
  }
} finally {
  // `SHOT_HOLD=1` keeps the server up so the reel can be opened and recorded.
  if (process.env.SHOT_HOLD && server) {
    console.log(`holding http://localhost:${PORT}/video.html open — Ctrl+C to stop`);
  } else {
    server?.close();
  }
}
