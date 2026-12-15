/*
 * The Chrome Web Store's pictures, drawn from the built popup.
 *
 *   npm run build && node tools/gen-store-assets.mjs
 *   node tools/gen-store-assets.mjs 03 tile       only files whose names match
 *   node tools/gen-store-assets.mjs --lang=de,ar  only these languages
 *
 * Every image is an HTML page rendered by headless Chrome, so a change to the
 * popup is a rebuild away from being in the listing, and nothing here is a
 * hand-edited bitmap that drifts from the product.
 *
 * The idea the whole set is built on is the name: focus. Every picture puts
 * Instagram's noise out of focus — blurred into colour behind the words — and
 * puts one thing IGFocus does sharp, in the four corner brackets of the mark.
 * The brackets are the icon's own, so the icon, the tiles and the five
 * screenshots read as one product from the search results onwards.
 *
 *   01  the hook        the panel, the four things it does, the promise
 *   02  Hide            the note that stands where the feed was
 *   03  Ghost Mode      a story watched and a DM read, nothing reported back
 *   04  Save            the save bar, "Save all", the profile picture
 *   05  Screen time     the week as a chart, the line, the curtain
 *
 * The store shows a screenshot at under half its size (593 of 1280 pixels on
 * the listing), so the type is set for that: a headline that reads at a
 * glance, short labels instead of paragraphs, and the product large.
 *
 * The screenshots come out in every language the popup speaks — the store
 * takes a set per language and shows each shopper their own — with the panel
 * rendered in that language and every on-page string (the note, the curtain,
 * the save bar) read from the same source files the content scripts use. The
 * promo tiles are not localized by the store, so there is one of each.
 *
 * What the store gets is the real panel wherever the real panel can carry the
 * point, and the extension's own on-page controls drawn as the content
 * scripts draw them, over neutral stand-in pages. No captured Instagram page,
 * no third-party logo, no private account's photos, no invented numbers, and
 * nothing that ships switched off.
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
import { build } from 'esbuild';

const run = promisify(execFile);

const CHROME =
  process.env.CHROME_PATH ?? '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe';
const ROOT = process.cwd();
const BUILD = path.join(ROOT, '.output', 'chrome-mv3');
const SHOTS = path.join(ROOT, 'store', 'shots');
const OUT = path.join(ROOT, 'store', 'assets');
const FONTS = path.join(ROOT, 'store', 'fonts');
const PORT = Number(process.env.SHOT_PORT ?? 8899);
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

/*
 * Inter, inlined. A data URL rather than a file so that neither the shot
 * pages nor the popup's stand-in can be caught by the screenshotter before
 * the face has arrived — and so the panel renders in the face its own
 * stylesheet names first, whatever the machine happens to have installed.
 */
const FONT_FACE = (() => {
  const file = path.join(FONTS, 'InterVariable.woff2');
  if (!fs.existsSync(file)) throw new Error(`Missing ${file} — the bundled Inter is gone.`);
  const data = fs.readFileSync(file).toString('base64');
  return `@font-face{font-family:'Inter';font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${data}) format('woff2')}`;
})();

/*
 * The product's own words, straight from the TypeScript the extension is
 * built from: the note a hidden page shows, the curtain at the daily limit,
 * the save bar's labels, the popup's section names. Bundled on the fly so a
 * picture can never say something the product does not.
 */
const PRODUCT = await (async () => {
  const result = await build({
    stdin: {
      contents: `
        export { quietCopy } from '@/src/config/quiet-copy';
        export { pageCopy, fill } from '@/src/config/focus-copy';
        export { formatDuration } from '@/src/config/focus';
        export { t, tr, LANGUAGES } from '@/src/lib/i18n';
        export { mediaSay } from '@/src/config/media-copy';
      `,
      resolveDir: ROOT,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    logLevel: 'silent',
  });
  const code = result.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
})();

// ---------------------------------------------------------------------------
// The popup, outside an extension
// ---------------------------------------------------------------------------

/*
 * The built popup with an in-memory stand-in for `chrome.storage`, so it can
 * render from a plain web server. The query string picks the state:
 *
 *   ?preset=on|all|ghost|quiet|focus|time|tracker  seeds settings (and data) for a shot;
 *                                       `all` is `on` with the Save mode as well
 *   ?tall=1                             lets the panel grow past 600px so a
 *                                       whole section can be shown at once
 *   ?only=privacy                       keeps one section's card and nothing
 *                                       else, and writes its height into the
 *                                       page title so a crop can be measured
 *   ?lang=de                            any of the twelve UI languages
 *   ?theme=dark                         the panel's dark theme
 *   ?claim=1                            opens the founders row's claim sheet
 *   ?measure=modes                      writes where the modes list ends into the title
 *   ?grant=0                            a browser that has not allowed downloads
 */
function standIn(js, css) {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>IGFocus</title>
    <style>${FONT_FACE}</style>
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
        // \`?grant=0\` is a browser that has not allowed downloads yet — the
        // card the panel shows when a save switch arrives here already on.
        if (new URLSearchParams(location.search).get('grant') === '0') {
          api.permissions = {
            contains: async function () { return false; },
            request: async function () { return true; },
          };
        }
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
        // screenshot too: the four modes are the picture.
        var sections = ['hide', 'privacy', 'focus', 'save', 'look', 'soon'];
        data.sync.collapsedSections = sections;

        var quiet = {
          disableFeed: true, disableRecommendations: true, hideSuggestedRail: true, disableReels: true,
          disableExplore: true,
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
        // A week of what IGFocus did, by day, and the achievements it added up to.
        var activity = function () {
          data.local.daily = {};
          [[9, 3, 38, 1], [4, 2, 51, 0], [7, 4, 44, 2], [6, 1, 63, 0], [8, 3, 47, 1], [5, 2, 58, 3], [18, 9, 128, 4]].forEach(function (d, i) {
            data.local.daily[key(6 - i)] = { story: d[0], dm: d[1], hidden: d[2], saved: d[3], typing: 12, visits: 1 };
          });
          data.local.totals = { story: 214, dm: 96, live: 0, typing: 380, hidden: 1840, saved: 41, visits: 21 };
          data.local.achievements = {
            hide1: { at: 1, seen: true }, ghost1: { at: 2, seen: true }, save1: { at: 3, seen: true },
            streak3: { at: 4, seen: true }, hide100: { at: 5, seen: true }, ghost50: { at: 6, seen: true },
            save25: { at: 7, seen: true }, streak7: { at: 8, seen: true },
          };
        };
        if (preset === 'on' || preset === 'all') {
          data.sync.settings = Object.assign({}, quiet, {
            ghostMode: true, focusTimer: true, focusLimit: '30', focusCounter: true,
          });
          if (preset === 'all') Object.assign(data.sync.settings, { mediaDownloader: true, mediaBatch: true });
          // Two weeks, so the panel has a last week to compare this one with,
          // and a week of receipts Ghost Mode has stopped.
          week([70, 55, 64, 48, 71, 39, 60, 52, 44, 18, 27, 61, 12, 12]);
          activity();
        }
        if (preset === 'ghost') {
          data.sync.settings = {
            ghostMode: true, blockStorySeen: true, blockDmSeen: true, blockTyping: true, blockLiveJoin: true,
          };
          data.sync.collapsedSections = sections.filter(function (s) { return s !== 'privacy'; });
          activity();
        }
        if (preset === 'quiet') {
          data.sync.settings = Object.assign({}, quiet, {
            disableCounts: true, disableNewMessages: true, hideThreads: true,
          });
          data.sync.collapsedSections = sections.filter(function (s) { return s !== 'hide'; });
          activity();
        }
        if (preset === 'focus') {
          // A week that has a shape: four days over a 30-minute line, today among them.
          data.sync.settings = Object.assign({}, quiet, {
            ghostMode: true, focusTimer: true, focusLimit: '30', focusAction: 'curtain', focusCounter: true,
          });
          data.sync.collapsedSections = sections.filter(function (s) { return s !== 'focus'; });
          week([70, 55, 64, 48, 71, 39, 60, 52, 44, 18, 27, 61, 12, 31]);
          activity();
        }
        if (preset === 'time') {
          data.sync.settings = { focusTimer: true, focusLimit: '30', focusAction: 'curtain', focusCounter: true };
          data.sync.collapsedSections = sections.filter(function (s) { return s !== 'focus'; });
          week([70, 55, 64, 48, 71, 39, 60, 52, 44, 18, 27, 61, 12, 31]);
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
        var theme = params.get('theme');
        data.sync.theme = theme || 'light';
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

        // Where the list of four modes ends, for a crop of the panel that
        // stops under the last mode rather than halfway through it.
        if (params.get('measure') === 'modes') {
          addEventListener('load', function () {
            setTimeout(function () {
              var list = document.querySelector('section[aria-labelledby="igf-modes"] ul');
              document.title = list ? String(Math.ceil(list.getBoundingClientRect().bottom + 14)) : 'missing';
            }, 400);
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
              // "status" is the card under the header: what IGFocus is doing right now.
              if (only === 'status') {
                card = document.querySelector('.scroll-area > section');
                if (card) card.style.margin = '0';
              }
              // "tile-ghost" is one mode's tile, with what it did today.
              if (only.indexOf('tile-') === 0) {
                card = document.querySelector('[data-mode="' + only.slice(5) + '"]');
              }
              // "modes" is the grid of four mode tiles, under its heading.
              if (only === 'modes') {
                card = document.querySelector('section[aria-labelledby="igf-modes"]');
              }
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
// The words
// ---------------------------------------------------------------------------

/*
 * The store's words for each picture. Every line was checked against the
 * code before it went in (store/AUDIT.md): nothing here names a feature that
 * ships switched off, and no number is a count the product does not show.
 *
 * Headlines are three short lines at most, because the store shows a
 * screenshot at 593 pixels on a computer and about 360 on a phone, and the
 * headline is all a phone shopper can read. Everything else is 26px or more
 * at full size, so it still reads at half size.
 *
 * One block per language the panel speaks; the panel, the note and the
 * switches in each picture are rendered in that same language. Mode names
 * are the panel's own (`mode.*` in src/lib/i18n.ts).
 */
const SHOT_LANGS = ['en', 'es', 'pt', 'fr', 'de', 'it', 'tr', 'ru', 'ar', 'hi', 'id', 'zh'];

const COPY = {
  en: {
    result: {
      title: 'No feed.<br>No Reels.<br>No Explore.',
      sub: 'Stop doomscrolling Instagram — and keep your DMs.',
      keptLabel: 'Still works',
      kept: ['Messages', 'Search', 'Stories'],
    },
    toolbar: {
      title: 'One click<br>from your<br>toolbar.',
      sub: 'Quiet, Ghost, Time, Save. Turn on one, or all four.',
      keys: ['Alt', 'Shift', 'Q'],
      keysNote: 'pauses the hiding for 15 min',
    },
    ghost: {
      title: 'Read DMs.<br>No “Seen”.',
      sub: 'Watch stories without joining the viewer list.',
      blockedLabel: 'Stopped in your browser',
      blocked: ['Seen receipts', 'Story views', 'Typing dots'],
      seen: 'Read — no “Seen” sent',
    },
    modes: {
      title: 'Four modes.<br>One tap each.',
      rows: [
        ['Quiet', 'Hide feed, Reels & Explore'],
        ['Ghost', 'No “Seen”, no story views'],
        ['Time', 'A daily limit you choose'],
        ['Save', 'Photos & videos, full size'],
      ],
    },
    privacy: {
      title: 'No account.<br>No tracking.',
      sub: 'Free and open source. We never see your data.',
      facts: [
        'Works only on instagram.com',
        'Never asks for your password',
        'No analytics, no ads',
        'Screen time stays on your device',
        'Every line of code on GitHub',
      ],
      installLabel: 'Install asks for',
      install: 'instagram.com — nothing else',
    },
    tile: { kicker: 'Stop doomscrolling', foot: 'No account · No tracking · Free' },
    marquee: { title: 'Instagram,<br>without the doomscroll.', sub: 'Hide the feed, Reels and Explore. Read DMs with no “Seen”.' },
    ig: { reply: 'Reply to {name}…', active: 'Active now', message: 'Message…', dm: ['did you see my story??', 'the one from the pier'] },
  },
  es: {
    result: {
      title: 'Sin feed.<br>Sin Reels.<br>Sin Explorar.',
      sub: 'Deja el doomscrolling en Instagram y conserva tus mensajes.',
      keptLabel: 'Sigue funcionando',
      kept: ['Mensajes', 'Búsqueda', 'Historias'],
    },
    toolbar: {
      title: 'A un clic,<br>desde tu<br>barra.',
      sub: 'Silencio, Fantasma, Tiempo, Guardar. Activa uno o los cuatro.',
      keys: ['Alt', 'Shift', 'Q'],
      keysNote: 'pausa la ocultación 15 min',
    },
    ghost: {
      title: 'Lee DMs.<br>Sin “Visto”.',
      sub: 'Ve historias sin aparecer en la lista de espectadores.',
      blockedLabel: 'Bloqueado en tu navegador',
      blocked: ['Confirmaciones de “Visto”', 'Vistas de historias', 'Escribiendo…'],
      seen: 'Leído — sin enviar “Visto”',
    },
    modes: {
      title: 'Cuatro modos.<br>Un toque cada uno.',
      rows: [
        ['Silencio', 'Oculta feed, Reels y Explorar'],
        ['Fantasma', 'Sin “Visto” ni vistas de historias'],
        ['Tiempo', 'Un límite diario que tú eliges'],
        ['Guardar', 'Fotos y vídeos a tamaño completo'],
      ],
    },
    privacy: {
      title: 'Sin cuenta.<br>Sin rastreo.',
      sub: 'Gratis y de código abierto. Nunca vemos tus datos.',
      facts: [
        'Solo funciona en instagram.com',
        'Nunca pide tu contraseña',
        'Sin analíticas ni anuncios',
        'Tu tiempo de uso queda en tu equipo',
        'Todo el código está en GitHub',
      ],
      installLabel: 'Al instalar pide',
      install: 'instagram.com — nada más',
    },
    ig: { reply: 'Responder a {name}…', active: 'Activo ahora', message: 'Mensaje…', dm: ['¿viste mi historia??', 'la del muelle'] },
  },
  pt: {
    result: {
      title: 'Sem feed.<br>Sem Reels.<br>Sem Explorar.',
      sub: 'Pare o doomscrolling no Instagram e mantenha suas DMs.',
      keptLabel: 'Continua funcionando',
      kept: ['Mensagens', 'Busca', 'Stories'],
    },
    toolbar: {
      title: 'A um clique,<br>na sua<br>barra.',
      sub: 'Silêncio, Fantasma, Tempo, Salvar. Ative um ou os quatro.',
      keys: ['Alt', 'Shift', 'Q'],
      keysNote: 'pausa a ocultação por 15 min',
    },
    ghost: {
      title: 'Leia DMs.<br>Sem “Visto”.',
      sub: 'Veja stories sem entrar na lista de visualizações.',
      blockedLabel: 'Bloqueado no seu navegador',
      blocked: ['Confirmações de “Visto”', 'Visualizações de stories', 'Digitando…'],
      seen: 'Lida — sem enviar “Visto”',
    },
    modes: {
      title: 'Quatro modos.<br>Um toque cada.',
      rows: [
        ['Silêncio', 'Oculta feed, Reels e Explorar'],
        ['Fantasma', 'Sem “Visto”, sem visualizações'],
        ['Tempo', 'Um limite diário que você escolhe'],
        ['Salvar', 'Fotos e vídeos em tamanho original'],
      ],
    },
    privacy: {
      title: 'Sem conta.<br>Sem rastreio.',
      sub: 'Grátis e de código aberto. Nunca vemos seus dados.',
      facts: [
        'Funciona só no instagram.com',
        'Nunca pede sua senha',
        'Sem análises, sem anúncios',
        'Seu tempo de uso fica no seu aparelho',
        'Todo o código no GitHub',
      ],
      installLabel: 'Na instalação pede',
      install: 'instagram.com — e nada mais',
    },
    ig: { reply: 'Responder a {name}…', active: 'Ativo agora', message: 'Mensagem…', dm: ['viu meu story??', 'aquele do píer'] },
  },
  fr: {
    result: {
      title: 'Plus de fil.<br>Plus de Reels.<br>Plus d’Explorer.',
      sub: 'Stop au doomscrolling sur Instagram, sans perdre vos DM.',
      keptLabel: 'Toujours là',
      kept: ['Messages', 'Recherche', 'Stories'],
    },
    toolbar: {
      title: 'Un clic,<br>depuis votre<br>barre.',
      sub: 'Calme, Fantôme, Temps, Enregistrer. Un mode, ou les quatre.',
      keys: ['Alt', 'Maj', 'Q'],
      keysNote: 'met le masquage en pause 15 min',
    },
    ghost: {
      title: 'Lisez vos DM.<br>Sans « Vu ».',
      sub: 'Regardez les stories sans apparaître parmi les spectateurs.',
      blockedLabel: 'Bloqué dans votre navigateur',
      blocked: ['Accusés « Vu »', 'Vues des stories', 'Saisie en cours'],
      seen: 'Lu — aucun « Vu » envoyé',
    },
    modes: {
      title: 'Quatre modes.<br>Un clic chacun.',
      rows: [
        ['Calme', 'Masque fil, Reels et Explorer'],
        ['Fantôme', 'Ni « Vu », ni vue de story'],
        ['Temps', 'Une limite par jour, la vôtre'],
        ['Enregistrer', 'Photos et vidéos en taille réelle'],
      ],
    },
    privacy: {
      title: 'Sans compte.<br>Sans pistage.',
      sub: 'Gratuit et open source. Nous ne voyons jamais vos données.',
      facts: [
        'Ne fonctionne que sur instagram.com',
        'Ne demande jamais votre mot de passe',
        'Ni statistiques, ni publicité',
        'Votre temps d’écran reste sur l’appareil',
        'Tout le code est sur GitHub',
      ],
      installLabel: 'À l’installation',
      install: 'instagram.com — rien d’autre',
    },
    ig: { reply: 'Répondre à {name}…', active: 'En ligne', message: 'Votre message…', dm: ['t’as vu ma story ??', 'celle du ponton'] },
  },
  de: {
    result: {
      title: 'Kein Feed.<br>Keine Reels.<br>Kein Entdecken.',
      sub: 'Schluss mit Doomscrolling auf Instagram – DMs bleiben.',
      keptLabel: 'Funktioniert weiter',
      kept: ['Nachrichten', 'Suche', 'Stories'],
    },
    toolbar: {
      title: 'Ein Klick<br>in deiner<br>Leiste.',
      sub: 'Ruhe, Geist, Zeit, Speichern. Einer oder alle vier.',
      keys: ['Alt', 'Umschalt', 'Q'],
      keysNote: 'pausiert das Ausblenden für 15 Min.',
    },
    ghost: {
      title: 'DMs lesen.<br>Ohne „Gesehen“.',
      sub: 'Stories ansehen, ohne in der Zuschauerliste zu stehen.',
      blockedLabel: 'Im Browser gestoppt',
      blocked: ['„Gesehen“-Meldungen', 'Story-Aufrufe', 'Tipp-Anzeige'],
      seen: 'Gelesen – kein „Gesehen“',
    },
    modes: {
      title: 'Vier Modi.<br>Je ein Klick.',
      rows: [
        ['Ruhe', 'Feed, Reels & Entdecken weg'],
        ['Geist', 'Kein „Gesehen“, keine Story-Aufrufe'],
        ['Zeit', 'Ein Tageslimit, das du wählst'],
        ['Speichern', 'Fotos & Videos in voller Größe'],
      ],
    },
    privacy: {
      title: 'Kein Konto.<br>Kein Tracking.',
      sub: 'Kostenlos und Open Source. Wir sehen deine Daten nie.',
      facts: [
        'Läuft nur auf instagram.com',
        'Fragt nie nach deinem Passwort',
        'Keine Analyse, keine Werbung',
        'Bildschirmzeit bleibt auf dem Gerät',
        'Der ganze Code liegt auf GitHub',
      ],
      installLabel: 'Bei der Installation',
      install: 'instagram.com – sonst nichts',
    },
    ig: { reply: 'Antworten an {name} …', active: 'Gerade aktiv', message: 'Nachricht senden …', dm: ['hast du meine story gesehen??', 'die vom steg'] },
  },
  it: {
    result: {
      title: 'Niente feed.<br>Niente Reel.<br>Niente Esplora.',
      sub: 'Basta doomscrolling su Instagram, senza perdere i DM.',
      keptLabel: 'Funziona ancora',
      kept: ['Messaggi', 'Cerca', 'Storie'],
    },
    toolbar: {
      title: 'Un clic<br>dalla tua<br>barra.',
      sub: 'Silenzio, Fantasma, Tempo, Salva. Uno o tutti e quattro.',
      keys: ['Alt', 'Shift', 'Q'],
      keysNote: 'mette in pausa per 15 min',
    },
    ghost: {
      title: 'Leggi i DM.<br>Niente “Visualizzato”.',
      sub: 'Guarda le storie senza finire tra gli spettatori.',
      blockedLabel: 'Bloccato nel browser',
      blocked: ['Conferme di lettura', 'Visualizzazioni storie', 'Sta scrivendo…'],
      seen: 'Letto — nessun “Visualizzato”',
    },
    modes: {
      title: 'Quattro modalità.<br>Un tocco ciascuna.',
      rows: [
        ['Silenzio', 'Nasconde feed, Reel ed Esplora'],
        ['Fantasma', 'Niente “Visualizzato” né viste'],
        ['Tempo', 'Un limite al giorno, scelto da te'],
        ['Salva', 'Foto e video a piena risoluzione'],
      ],
    },
    privacy: {
      title: 'Nessun account.<br>Nessun tracciamento.',
      sub: 'Gratis e open source. Non vediamo mai i tuoi dati.',
      facts: [
        'Funziona solo su instagram.com',
        'Non chiede mai la password',
        'Niente statistiche, niente pubblicità',
        'Il tempo di utilizzo resta sul dispositivo',
        'Tutto il codice è su GitHub',
      ],
      installLabel: 'All’installazione chiede',
      install: 'instagram.com — nient’altro',
    },
    ig: { reply: 'Rispondi a {name}…', active: 'Attivo ora', message: 'Messaggio…', dm: ['hai visto la mia storia??', 'quella del pontile'] },
  },
  tr: {
    result: {
      title: 'Akış yok.<br>Reels yok.<br>Keşfet yok.',
      sub: 'Instagram’da sonsuz kaydırmaya son. DM’lerin yerinde.',
      keptLabel: 'Çalışmaya devam eder',
      kept: ['Mesajlar', 'Arama', 'Hikâyeler'],
    },
    toolbar: {
      title: 'Araç<br>çubuğundan<br>tek tık.',
      sub: 'Sessiz, Hayalet, Süre, Kaydet. Birini ya da dördünü aç.',
      keys: ['Alt', 'Shift', 'Q'],
      keysNote: 'gizlemeyi 15 dk duraklatır',
    },
    ghost: {
      title: 'DM’leri oku.<br>“Görüldü” yok.',
      sub: 'Hikâyeleri izleyenler listesine girmeden izle.',
      blockedLabel: 'Tarayıcında durdurulur',
      blocked: ['“Görüldü” bildirimi', 'Hikâye görüntüleme', 'Yazıyor…'],
      seen: 'Okundu — “Görüldü” gitmedi',
    },
    modes: {
      title: 'Dört mod.<br>Her biri tek dokunuş.',
      rows: [
        ['Sessiz', 'Akış, Reels ve Keşfet gizli'],
        ['Hayalet', '“Görüldü” ve izlenme yok'],
        ['Süre', 'Kendi seçtiğin günlük sınır'],
        ['Kaydet', 'Fotoğraf ve video, tam boyut'],
      ],
    },
    privacy: {
      title: 'Hesap yok.<br>Takip yok.',
      sub: 'Ücretsiz ve açık kaynak. Verilerini asla görmeyiz.',
      facts: [
        'Yalnızca instagram.com’da çalışır',
        'Asla şifreni sormaz',
        'Analiz yok, reklam yok',
        'Ekran süren cihazında kalır',
        'Tüm kod GitHub’da',
      ],
      installLabel: 'Kurulumda istediği',
      install: 'instagram.com — başka bir şey değil',
    },
    ig: { reply: 'Yanıt gönder…', active: 'Şu an aktif', message: 'Mesaj…', dm: ['hikâyemi gördün mü??', 'iskeledeki'] },
  },
  ru: {
    result: {
      title: 'Без ленты.<br>Без Reels.<br>Без «Интересного».',
      sub: 'Хватит думскроллинга в Instagram — сообщения на месте.',
      keptLabel: 'Работает как прежде',
      kept: ['Сообщения', 'Поиск', 'Истории'],
    },
    toolbar: {
      title: 'Один клик<br>на панели<br>браузера.',
      sub: 'Тишина, Невидимка, Время, Сохранить. Один режим или все.',
      keys: ['Alt', 'Shift', 'Q'],
      keysNote: 'ставит скрытие на паузу на 15 мин',
    },
    ghost: {
      title: 'Читайте DM.<br>Без «Просмотрено».',
      sub: 'Смотрите истории, не попадая в список зрителей.',
      blockedLabel: 'Блокируется в браузере',
      blocked: ['«Просмотрено»', 'Просмотры историй', '«Печатает…»'],
      seen: 'Прочитано — без «Просмотрено»',
    },
    modes: {
      title: 'Четыре режима.<br>Одно касание.',
      rows: [
        ['Тишина', 'Скрывает ленту, Reels, «Интересное»'],
        ['Невидимка', 'Без «Просмотрено» и просмотров'],
        ['Время', 'Дневной лимит, который выбираете вы'],
        ['Сохранить', 'Фото и видео в полном размере'],
      ],
    },
    privacy: {
      title: 'Без аккаунта.<br>Без слежки.',
      sub: 'Бесплатно и с открытым кодом. Мы не видим ваши данные.',
      facts: [
        'Работает только на instagram.com',
        'Никогда не просит пароль',
        'Без аналитики и рекламы',
        'Экранное время — только на устройстве',
        'Весь код открыт на GitHub',
      ],
      installLabel: 'При установке просит',
      install: 'instagram.com — и больше ничего',
    },
    ig: { reply: 'Ответьте {name}…', active: 'В сети', message: 'Напишите сообщение…', dm: ['ты видел мою историю??', 'ту, с пирса'] },
  },
  ar: {
    result: {
      title: 'بلا موجز.<br>بلا ريلز.<br>بلا استكشاف.',
      sub: 'أوقف التمرير بلا نهاية في Instagram واحتفظ برسائلك.',
      keptLabel: 'يبقى كما هو',
      kept: ['الرسائل', 'البحث', 'القصص'],
    },
    toolbar: {
      title: 'نقرة واحدة<br>من شريط<br>الأدوات.',
      sub: 'هدوء، شبح، الوقت، حفظ. شغّل واحدًا أو الأربعة.',
      keys: ['Alt', 'Shift', 'Q'],
      keysNote: 'يوقف الإخفاء مؤقتًا 15 دقيقة',
    },
    ghost: {
      title: 'اقرأ الرسائل.<br>بلا "شوهدت".',
      sub: 'شاهد القصص دون أن تظهر في قائمة المشاهدين.',
      blockedLabel: 'يُوقف داخل متصفحك',
      blocked: ['إشعار "شوهدت"', 'مشاهدات القصص', 'جارٍ الكتابة'],
      seen: 'مقروءة — لم تُرسل "شوهدت"',
    },
    modes: {
      title: 'أربعة أوضاع.<br>لمسة لكل منها.',
      rows: [
        ['هدوء', 'يخفي الموجز والريلز والاستكشاف'],
        ['شبح', 'بلا "شوهدت" وبلا مشاهدات'],
        ['الوقت', 'حد يومي تختاره أنت'],
        ['حفظ', 'صور وفيديو بالحجم الكامل'],
      ],
    },
    privacy: {
      title: 'بلا حساب.<br>بلا تتبّع.',
      sub: 'مجاني ومفتوح المصدر. لا نرى بياناتك أبدًا.',
      facts: [
        'يعمل على instagram.com فقط',
        'لا يطلب كلمة مرورك أبدًا',
        'بلا تحليلات وبلا إعلانات',
        'وقت الشاشة يبقى على جهازك',
        'كل الشيفرة على GitHub',
      ],
      installLabel: 'يطلب عند التثبيت',
      install: 'instagram.com — ولا شيء غيره',
    },
    ig: { reply: 'الرد على {name}…', active: 'نشط الآن', message: 'مراسلة…', dm: ['شفت قصتي؟؟', 'اللي على الرصيف'] },
  },
  hi: {
    result: {
      title: 'फ़ीड नहीं।<br>Reels नहीं।<br>Explore नहीं।',
      sub: 'Instagram पर डूमस्क्रॉलिंग बंद — आपके DM बने रहें।',
      keptLabel: 'चलता रहता है',
      kept: ['मैसेज', 'सर्च', 'स्टोरी'],
    },
    toolbar: {
      title: 'टूलबार से<br>बस एक<br>क्लिक।',
      sub: 'शांत, घोस्ट, समय, सेव। एक चालू करें या चारों।',
      keys: ['Alt', 'Shift', 'Q'],
      keysNote: 'छिपाना 15 मिनट के लिए रोकता है',
    },
    ghost: {
      title: 'DM पढ़ें।<br>"देखा गया" नहीं।',
      sub: 'दर्शकों की सूची में आए बिना स्टोरी देखें।',
      blockedLabel: 'आपके ब्राउज़र में रोका गया',
      blocked: ['"देखा गया" रसीद', 'स्टोरी व्यू', 'टाइपिंग संकेत'],
      seen: 'पढ़ा — "देखा गया" नहीं गया',
    },
    modes: {
      title: 'चार मोड।<br>हर एक एक टैप में।',
      rows: [
        ['शांत', 'फ़ीड, Reels और Explore छिपाएँ'],
        ['घोस्ट', '"देखा गया" और स्टोरी व्यू नहीं'],
        ['समय', 'आपकी चुनी दैनिक सीमा'],
        ['सेव', 'फ़ोटो और वीडियो, पूरे साइज़ में'],
      ],
    },
    privacy: {
      title: 'कोई अकाउंट नहीं।<br>कोई ट्रैकिंग नहीं।',
      sub: 'मुफ़्त और ओपन सोर्स। हम आपका डेटा कभी नहीं देखते।',
      facts: [
        'सिर्फ़ instagram.com पर चलता है',
        'कभी आपका पासवर्ड नहीं माँगता',
        'कोई एनालिटिक्स नहीं, कोई विज्ञापन नहीं',
        'स्क्रीन टाइम आपके डिवाइस पर रहता है',
        'पूरा कोड GitHub पर',
      ],
      installLabel: 'इंस्टॉल पर माँगता है',
      install: 'instagram.com — और कुछ नहीं',
    },
    ig: { reply: '{name} को जवाब दें…', active: 'अभी सक्रिय', message: 'मैसेज…', dm: ['मेरी स्टोरी देखी??', 'वो घाट वाली'] },
  },
  id: {
    result: {
      title: 'Tanpa feed.<br>Tanpa Reels.<br>Tanpa Jelajahi.',
      sub: 'Stop doomscrolling di Instagram, DM tetap aman.',
      keptLabel: 'Tetap berfungsi',
      kept: ['Pesan', 'Cari', 'Stories'],
    },
    toolbar: {
      title: 'Sekali klik<br>dari<br>toolbar.',
      sub: 'Tenang, Hantu, Waktu, Simpan. Nyalakan satu atau keempatnya.',
      keys: ['Alt', 'Shift', 'Q'],
      keysNote: 'menjeda penyembunyian 15 menit',
    },
    ghost: {
      title: 'Baca DM.<br>Tanpa “Dilihat”.',
      sub: 'Tonton Stories tanpa masuk daftar penonton.',
      blockedLabel: 'Dihentikan di browser',
      blocked: ['Tanda “Dilihat”', 'Tayangan Stories', 'Sedang mengetik'],
      seen: 'Dibaca — tanpa “Dilihat”',
    },
    modes: {
      title: 'Empat mode.<br>Sekali ketuk.',
      rows: [
        ['Tenang', 'Sembunyikan feed, Reels & Jelajahi'],
        ['Hantu', 'Tanpa “Dilihat”, tanpa tayangan'],
        ['Waktu', 'Batas harian pilihanmu'],
        ['Simpan', 'Foto & video ukuran penuh'],
      ],
    },
    privacy: {
      title: 'Tanpa akun.<br>Tanpa pelacakan.',
      sub: 'Gratis dan open source. Kami tak pernah melihat datamu.',
      facts: [
        'Hanya bekerja di instagram.com',
        'Tak pernah meminta kata sandi',
        'Tanpa analitik, tanpa iklan',
        'Waktu layar tetap di perangkatmu',
        'Semua kode ada di GitHub',
      ],
      installLabel: 'Saat dipasang meminta',
      install: 'instagram.com — tidak lebih',
    },
    ig: { reply: 'Balas ke {name}…', active: 'Aktif sekarang', message: 'Kirim pesan…', dm: ['udah lihat story-ku??', 'yang di dermaga'] },
  },
  zh: {
    result: {
      title: '没有信息流。<br>没有 Reels。<br>没有探索页。',
      sub: '告别 Instagram 无尽刷屏，私信照常使用。',
      keptLabel: '照常可用',
      kept: ['私信', '搜索', '快拍'],
    },
    toolbar: {
      title: '工具栏上<br>一键开启。',
      sub: '安静、幽灵、时间、保存。开一个，或四个全开。',
      keys: ['Alt', 'Shift', 'Q'],
      keysNote: '暂停隐藏 15 分钟',
    },
    ghost: {
      title: '看私信，<br>不发“已读”。',
      sub: '看快拍，不出现在观看者名单里。',
      blockedLabel: '在你的浏览器里拦截',
      blocked: ['“已读”回执', '快拍观看记录', '“正在输入”'],
      seen: '已看过 — 未发送“已读”',
    },
    modes: {
      title: '四种模式，<br>一点即开。',
      rows: [
        ['安静', '隐藏信息流、Reels 和探索页'],
        ['幽灵', '不显示“已读”和快拍观看'],
        ['时间', '自己设定每日上限'],
        ['保存', '原尺寸保存照片和视频'],
      ],
    },
    privacy: {
      title: '无需账号，<br>没有追踪。',
      sub: '免费开源。我们看不到你的任何数据。',
      facts: [
        '只在 instagram.com 上运行',
        '从不索要你的密码',
        '没有统计分析，没有广告',
        '使用时长只存在你的设备上',
        '全部代码公开在 GitHub',
      ],
      installLabel: '安装时只请求',
      install: 'instagram.com — 别无其他',
    },
    ig: { reply: '回复 {name}…', active: '在线', message: '发消息…', dm: ['看到我的快拍了吗？？', '码头那条'] },
  },
};
// ---------------------------------------------------------------------------
// The look
// ---------------------------------------------------------------------------

/*
 * Ink, one violet light, and the warm of the mark's centre. The violet is
 * the panel's own accent and the mark's tile; the warm is the dot the
 * brackets close on, and it is used for nothing but focus — the brackets and
 * the callouts. Instagram's colour comes only from the blurred page behind,
 * which is the point: its noise, out of focus.
 */
const TICK =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path d='M3 8.5l3.2 3.2L13 4.8' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/></svg>\")";

const HEAD = `
<meta charset="utf-8">
<style>
  ${FONT_FACE}
  :root {
    --bg: #0b0912;
    --ink: #ffffff;
    --ink-2: rgba(255, 255, 255, 0.76);
    --ink-3: rgba(255, 255, 255, 0.5);
    --violet: #7c3aed;
    --violet-2: #a772ff;
    --violet-3: #cfb8ff;
    --warm: #ffc98b;
    --warn: #fb7185;
    --card: #ffffff;
    --card-ink: #121217;
    --card-muted: #5c5c69;
    --card-faint: #8a8a98;
    --card-line: #e4e4ea;
    --font: 'Inter', 'Segoe UI', 'Nirmala UI', 'Microsoft YaHei UI', 'Microsoft YaHei', system-ui, sans-serif;
    --track: -0.036em;
    --lead: 1.03;
    --shadow: 0 40px 100px rgba(0, 0, 0, 0.62), 0 0 0 1px rgba(255, 255, 255, 0.1);
    --shadow-2: 0 24px 64px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.08);
    --ig: linear-gradient(45deg, #feda75, #fa7e1e 25%, #d62976 50%, #962fbf 75%, #4f5bd5);
  }
  /* Tracking made for Latin breaks up connected and syllabic scripts. */
  html[lang='ar'], html[lang='hi'], html[lang='zh'] { --track: 0; }
  html[lang='ar'] { --lead: 1.3; }
  html[lang='hi'] { --lead: 1.3; }
  html[lang='zh'] { --lead: 1.2; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; }
  body {
    font-family: var(--font);
    color: var(--ink);
    background: var(--bg);
    -webkit-font-smoothing: antialiased;
    font-feature-settings: 'cv11', 'ss01';
  }
  svg { display: block; }
  b, strong { font-weight: 600; }
  p { margin: 0; }

  /* --- the stage ---------------------------------------------------------- */
  .stage {
    position: relative;
    width: 100vw;
    height: 100vh;
    overflow: hidden;
    background: var(--bg);
    isolation: isolate;
  }
  .field { position: absolute; z-index: 0; pointer-events: none; }
  .scrim {
    position: absolute;
    inset: 0;
    z-index: 1;
    background:
      linear-gradient(90deg, rgba(11, 9, 18, 0.97) 0%, rgba(11, 9, 18, 0.9) 33%, rgba(11, 9, 18, 0.52) 62%, rgba(11, 9, 18, 0.34) 100%),
      linear-gradient(0deg, rgba(11, 9, 18, 0.72), transparent 34%);
  }
  [dir='rtl'] .scrim { transform: scaleX(-1); }
  .aura {
    position: absolute;
    z-index: 1;
    border-radius: 50%;
    background: radial-gradient(closest-side, rgba(124, 58, 237, 0.5), rgba(124, 58, 237, 0.16) 58%, transparent);
    pointer-events: none;
  }
  .aura.warm { background: radial-gradient(closest-side, rgba(255, 160, 100, 0.26), transparent); }
  .abs { position: absolute; z-index: 2; }

  /* --- focus: the mark's four brackets, around the one thing that matters -- */
  .focal { position: relative; }
  .focus { position: absolute; inset: calc(var(--g) * -1); z-index: 5; pointer-events: none; }
  .focus i {
    position: absolute;
    width: var(--arm);
    height: var(--arm);
    border: 0 solid var(--warm);
    filter: drop-shadow(0 0 12px rgba(255, 190, 120, 0.42));
  }
  .focus i:nth-child(1) { top: 0; left: 0; border-top-width: var(--w); border-left-width: var(--w); border-top-left-radius: var(--r); }
  .focus i:nth-child(2) { top: 0; right: 0; border-top-width: var(--w); border-right-width: var(--w); border-top-right-radius: var(--r); }
  .focus i:nth-child(3) { bottom: 0; right: 0; border-bottom-width: var(--w); border-right-width: var(--w); border-bottom-right-radius: var(--r); }
  .focus i:nth-child(4) { bottom: 0; left: 0; border-bottom-width: var(--w); border-left-width: var(--w); border-bottom-left-radius: var(--r); }

  /* --- type --------------------------------------------------------------- */
  h1 {
    margin: 0;
    font-size: 72px;
    font-weight: 650;
    line-height: var(--lead);
    letter-spacing: var(--track);
    text-wrap: balance;
    color: var(--ink);
  }
  .sub {
    margin: 24px 0 0;
    font-size: 25px;
    line-height: 1.42;
    letter-spacing: -0.006em;
    color: var(--ink-2);
    text-wrap: pretty;
  }
  html[lang='ar'] .sub, html[lang='hi'] .sub { line-height: 1.62; letter-spacing: 0; }

  /* --- brand -------------------------------------------------------------- */
  .mark { display: block; flex: none; border-radius: 28%; box-shadow: 0 10px 30px rgba(214, 41, 118, 0.4); }
  .lockup { display: flex; align-items: center; gap: 15px; }
  .lockup .name { font-weight: 650; letter-spacing: -0.03em; line-height: 1; color: var(--ink); }
  .lockup.small { gap: 11px; }
  .lockup.small .name { color: var(--ink-2); }
  .lockup.small .mark { box-shadow: 0 5px 16px rgba(214, 41, 118, 0.3); }

  /* A mode's glyph in the panel's own violet tile. */
  .glyph {
    display: grid;
    place-items: center;
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: var(--violet);
    color: #fff;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 6px 18px rgba(124, 58, 237, 0.35);
  }
  .glyph svg { width: 22px; height: 22px; }

  /* The popup's section this picture is about, by the popup's own name. */
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    margin: 0 0 28px;
    padding: 6px 20px 6px 6px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.07);
    font-size: 21px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }
  [dir='rtl'] .chip { padding: 6px 6px 6px 20px; }
  .chip .glyph { width: 38px; height: 38px; border-radius: 50%; }
  .chip .glyph svg { width: 20px; height: 20px; }

  /* The four promises, one per mode. */
  .feats { display: grid; grid-template-columns: repeat(2, 292px); gap: 14px; }
  .feat {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 72px;
    padding: 12px 18px 12px 12px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 18px;
    background: rgba(255, 255, 255, 0.065);
    font-size: 21px;
    font-weight: 600;
    line-height: 1.2;
    letter-spacing: -0.012em;
  }
  [dir='rtl'] .feat { padding: 12px 12px 12px 18px; }
  .feat span { text-wrap: balance; }
  .feat .glyph { width: 46px; height: 46px; border-radius: 13px; }
  .feat .glyph svg { width: 25px; height: 25px; }

  /* What a switch takes away, and what it leaves. */
  .tagrow { margin-top: 30px; }
  .taglabel { margin: 0 0 12px; font-size: 16px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--ink-3); }
  .tags { display: flex; flex-wrap: wrap; gap: 10px; }
  .tag {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 9px 18px 9px 12px;
    border-radius: 999px;
    font-size: 21px;
    font-weight: 550;
    white-space: nowrap;
  }
  [dir='rtl'] .tag { padding: 9px 12px 9px 18px; }
  .tag svg { width: 18px; height: 18px; }
  .tag.gone { border: 1px solid rgba(251, 113, 133, 0.4); background: rgba(251, 113, 133, 0.1); color: rgba(255, 255, 255, 0.7); }
  .tag.gone span { text-decoration: line-through; text-decoration-color: rgba(251, 113, 133, 0.9); text-decoration-thickness: 2px; }
  .tag.gone svg { color: var(--warn); }
  .tag.kept { border: 1px solid rgba(167, 114, 255, 0.5); background: rgba(167, 114, 255, 0.15); color: var(--ink); }
  .tag.kept svg { color: var(--violet-3); }

  .trust { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 26px; font-size: 19px; font-weight: 500; color: var(--ink-2); white-space: nowrap; }
  .trust span { display: inline-flex; align-items: center; gap: 8px; }
  .trust span::before {
    content: '';
    width: 15px;
    height: 15px;
    flex: none;
    background: var(--violet-3);
    -webkit-mask: ${TICK} center / contain no-repeat;
  }

  /* --- callouts: annotations in the brackets' warm, never mistaken for UI -- */
  .note {
    position: absolute;
    z-index: 6;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 10px 18px 10px 13px;
    border: 1.5px solid rgba(255, 201, 139, 0.62);
    border-radius: 26px;
    background: rgba(16, 12, 24, 0.92);
    color: var(--ink);
    font-size: 19px;
    font-weight: 600;
    letter-spacing: -0.008em;
    white-space: nowrap;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
  }
  [dir='rtl'] .note { padding: 10px 13px 10px 18px; }
  .note > span { text-wrap-style: balance; }
  .note i { display: block; flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--warm); box-shadow: 0 0 0 5px rgba(255, 201, 139, 0.2); }
  .note s { color: var(--ink-3); text-decoration-color: var(--warn); text-decoration-thickness: 2px; }
  .note.warn { border-color: rgba(251, 113, 133, 0.62); }
  .note.warn i { background: var(--warn); box-shadow: 0 0 0 5px rgba(251, 113, 133, 0.2); }

  /* --- the panel and its crops -------------------------------------------- */
  /* The panel does its own right-to-left; the frame around it must not. */
  .popup, .crop { flex: none; overflow: hidden; direction: ltr; background: #fff; box-shadow: var(--shadow); }
  .popup { border-radius: 20px; }
  .crop { border-radius: 16px; }
  iframe { display: block; border: 0; background: #fff; }

  /* --- a card in the product's own light palette --------------------------- */
  .card { position: relative; flex: none; overflow: hidden; color: var(--card-ink); background: var(--card); border-radius: 18px; box-shadow: var(--shadow-2); }

  /* --- the extension's own on-page controls, as content/style.css draws them */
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
  .btn { display: inline-flex; align-items: center; height: 34px; border-radius: 999px; background: rgba(255, 255, 255, 0.1); color: #fff; font: 600 12.5px/1 var(--font); }
  .btn i { display: grid; place-items: center; width: 34px; height: 34px; }
  .btn i svg { width: 18px; height: 18px; }
  .btn span { padding-inline-end: 13px; }
  .btn.wide { background: rgba(255, 255, 255, 0.22); }
  .pill {
    position: absolute;
    left: 50%;
    display: inline-flex;
    align-items: center;
    transform: translateX(-50%);
    padding: 9px 16px;
    border-radius: 999px;
    background: rgba(20, 20, 26, 0.82);
    color: #fff;
    font: 600 13px/1.2 var(--font);
    white-space: nowrap;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.32);
  }
  .clock {
    position: absolute;
    bottom: 16px;
    inset-inline-start: 16px;
    padding: 6px 11px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 999px;
    background: #131318;
    color: var(--warn);
    font: 600 12px/1 var(--font);
    letter-spacing: 0.01em;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.28);
    opacity: 0.9;
  }

  /* the note that stands where a hidden page was — .igf-quiet, in the page's light theme */
  .quiet {
    width: 400px;
    padding: 26px 26px 22px;
    border: 1px solid #dbdbdb;
    border-radius: 18px;
    background: #fff;
    color: #000;
    text-align: center;
    box-shadow: 0 18px 50px rgba(0, 0, 0, 0.16);
  }
  .quiet .qmark { display: grid; place-items: center; width: 40px; height: 40px; margin: 0 auto 12px; border-radius: 12px; background: rgba(124, 58, 237, 0.1); color: #7c3aed; }
  .quiet .qmark svg { width: 22px; height: 22px; }
  .quiet .qby { margin: 0 0 6px; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #737373; }
  .quiet .qtitle { margin: 0 0 8px; font-size: 18px; font-weight: 600; line-height: 1.3; letter-spacing: -0.01em; }
  .quiet .qbody { margin: 0 0 18px; font-size: 14px; line-height: 1.5; color: #737373; }
  .quiet .qrow { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
  .quiet .qbtn { padding: 9px 14px; border: 1px solid #dbdbdb; border-radius: 10px; background: transparent; color: inherit; font: 600 13px/1.2 var(--font); }
  .quiet .qbtn.primary { border-color: #7c3aed; background: #7c3aed; color: #fff; }
  .quiet .qlink { display: inline-block; margin: 14px 0 0; font: 500 12px/1.2 var(--font); color: #737373; }

  /* the daily-limit curtain, as focus.content.ts draws it */
  .veil { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 24px; background: rgba(6, 6, 9, 0.74); backdrop-filter: blur(7px) grayscale(1); }
  .panel {
    width: 380px;
    padding: 26px 24px 20px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 18px;
    background: #131318;
    color: #f4f4f8;
    font: 400 13px/1.55 var(--font);
    text-align: center;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
  }
  .panel .pmark { display: grid; place-items: center; margin-bottom: 12px; color: var(--violet-2); }
  .panel .pmark svg { width: 30px; height: 30px; }
  .panel h2 { margin: 0 0 8px; font: 600 17px/1.3 var(--font); letter-spacing: -0.01em; }
  .panel p { margin: 0 0 4px; color: rgba(244, 244, 248, 0.72); }
  .panel p.spent { margin-bottom: 18px; }
  .prow { display: flex; justify-content: center; gap: 8px; }
  .pbtn { padding: 9px 14px; border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 10px; font: 600 13px/1.2 var(--font); }
  .pbtn.primary { border-color: var(--violet-2); background: var(--violet-2); color: #121217; }

  /* --- Instagram's desktop layout, as a wireframe: a left rail, a column, a side rail */
  .ig { position: relative; display: flex; flex: none; overflow: hidden; color: #262626; background: #fff; border-radius: 14px; box-shadow: var(--shadow-2); }
  .ig-nav { flex: none; width: 200px; padding: 20px 12px; border-inline-end: 1px solid #efefef; }
  .ig-word { display: block; width: 88px; height: 16px; margin: 6px 12px 22px; border-radius: 8px; background: #262626; }
  .ig-nav ul { margin: 0; padding: 0; list-style: none; }
  .ig-nav li { position: relative; display: flex; align-items: center; gap: 12px; height: 40px; padding: 0 10px; border-radius: 8px; }
  .ig-nav li.on b { background: #262626; }
  .ig-nav li svg { flex: none; width: 21px; height: 21px; }
  .ig-nav li b { display: block; height: 9px; border-radius: 5px; background: #d4d4dc; }
  .ig-nav li em { position: absolute; top: 6px; inset-inline-start: 22px; min-width: 16px; height: 16px; padding: 0 4px; border: 2px solid #fff; border-radius: 999px; background: #ff3040; color: #fff; font: 700 9px/12px var(--font); text-align: center; }
  .ig-nav li em.dot { min-width: 10px; width: 10px; height: 10px; padding: 0; inset-inline-start: 24px; top: 8px; }
  .ig-nav li .ava { width: 22px; height: 22px; }
  .ig-nav li.igf { color: #262626; }
  .ig-nav li.igf svg { width: 22px; height: 22px; }
  .ig-nav li.igf span { font-size: 12.5px; font-weight: 500; }
  .ig-main { position: relative; flex: 1; min-width: 0; padding: 22px 26px; overflow: hidden; }
  .ig-rail { flex: none; width: 216px; padding: 22px 16px; }
  .ava { flex: none; width: 26px; height: 26px; border-radius: 50%; background: #dadae2; }
  .line { display: block; height: 8px; border-radius: 4px; background: #e6e6ec; }
  .tray { display: flex; gap: 14px; margin: 0 0 18px; }
  .ring { flex: none; width: 52px; height: 52px; padding: 2.5px; border-radius: 50%; background: var(--ig); }
  .ring i { display: block; width: 100%; height: 100%; border: 2.5px solid #fff; border-radius: 50%; background: #e2e2e8; }
  .post { overflow: hidden; margin: 0 auto 18px; border: 1px solid #efefef; border-radius: 10px; background: #fff; }
  .p-head { display: flex; align-items: center; gap: 9px; padding: 10px 12px; }
  .p-head .line { width: 82px; }
  .p-head .time { margin-inline-start: auto; width: 20px; }
  .p-img { position: relative; height: 128px; }
  .p-acts { display: flex; align-items: center; gap: 10px; padding: 10px 12px 4px; color: #262626; }
  .p-acts svg { width: 20px; height: 20px; }
  .p-acts svg:last-child { margin-inline-start: auto; }
  .p-text { padding: 4px 12px 12px; }
  .p-text .line { margin-top: 6px; }
  .sug { display: flex; align-items: center; gap: 9px; margin-bottom: 12px; }
  .sug .line { flex: 1; height: 7px; }
  .sug .line + .line { flex: none; width: 30px; background: #7c3aed; opacity: 0.55; }
  .sug-head { display: flex; align-items: center; margin: 4px 0 14px; }
  .sug-head .line { width: 92px; height: 8px; background: #b9b9c4; }
  .sug-head .line + .line { width: 34px; margin-inline-start: auto; background: #262626; }
  .me { display: flex; align-items: center; gap: 10px; margin: 0 0 20px; }
  .me .ava { width: 40px; height: 40px; }
  .me .line { width: 74px; }
  .me .line + .line { width: 46px; margin-top: 6px; background: #ececf1; }
  .me .sw { margin-inline-start: auto; width: 36px; height: 7px; border-radius: 4px; background: #7c3aed; opacity: 0.6; }
  .sug-tag { position: absolute; top: 10px; inset-inline-start: 12px; z-index: 1; padding: 3px 8px; border-radius: 999px; background: #f1f1f5; color: #6b6b78; font: 600 9.5px/1.2 var(--font); letter-spacing: 0.04em; text-transform: uppercase; }

  /* --- pictures: dusk, drawn rather than photographed ---------------------- */
  .art { position: absolute; inset: 0; overflow: hidden; background: linear-gradient(180deg, #171a38 0%, #3b2d57 38%, #8d4a6a 62%, #d3805c 82%, #efb37a 100%); }
  .art::before { content: ''; position: absolute; left: 50%; top: 46%; width: 17%; aspect-ratio: 1; border-radius: 50%; background: #ffe0b0; transform: translate(-50%, -50%); box-shadow: 0 0 36px 12px rgba(255, 190, 130, 0.5); }
  .art svg { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: 42%; }
  .art.sea { background: linear-gradient(180deg, #23244d 0%, #4c3b6e 30%, #b56a6e 52%, #e79a63 66%, #2f3a58 66.5%, #1b2340 100%); }
  .art.sea::before { top: 54%; width: 16%; box-shadow: 0 0 34px 10px rgba(255, 190, 130, 0.5); }
  .art.sea::after { content: ''; position: absolute; left: 36%; right: 36%; top: 66%; height: 26%; background: radial-gradient(ellipse 50% 60% at 50% 0%, rgba(255, 210, 160, 0.55), transparent 100%); }
  .art.sea svg { display: none; }
  .art.dawn { background: linear-gradient(180deg, #9db8cf 0%, #d9c3b6 40%, #efb08a 58%, #3d6674 58.5%, #26434f 100%); }
  .art.dawn::before { top: 50%; width: 15%; background: #fff1d6; box-shadow: 0 0 30px 10px rgba(255, 230, 190, 0.6); }
  .art.dawn::after { content: ''; position: absolute; left: 34%; right: 34%; top: 58.5%; height: 30%; background: radial-gradient(ellipse 50% 60% at 50% 0%, rgba(255, 240, 210, 0.55), transparent 100%); }
  .art.dawn svg { display: none; }
  .art.violet { background: linear-gradient(180deg, #1b1340 0%, #4a2a8a 40%, #9b5cc9 64%, #f0a3a0 100%); }
  .mosaic { display: grid; grid-template-columns: repeat(6, 250px); gap: 28px; transform: rotate(-9deg); }
  .mosaic .m { position: relative; height: 400px; overflow: hidden; border-radius: 28px; }

  /* --- a story, as the viewer shows one ------------------------------------ */
  .story { position: relative; flex: none; overflow: hidden; border-radius: 24px; background: #1a1424; box-shadow: var(--shadow-2); }
  .story .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0, 0, 0, 0.38), transparent 28%, transparent 62%, rgba(0, 0, 0, 0.42)); }
  .segs { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; gap: 3px; }
  .segs i { flex: 1; height: 2.5px; border-radius: 2px; background: rgba(255, 255, 255, 0.36); }
  .segs i.on { background: #fff; }
  .story-head { position: absolute; top: 24px; left: 12px; right: 12px; display: flex; align-items: center; gap: 9px; color: #fff; font-size: 13px; font-weight: 600; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); }
  .story-head .ago { font-weight: 400; opacity: 0.8; }
  .story-head .ring { width: 32px; height: 32px; padding: 2px; }
  .story-head .ring i { border-width: 2px; background: #b56a6e; }
  .story-foot { position: absolute; left: 12px; right: 12px; bottom: 14px; display: flex; align-items: center; gap: 8px; }
  .story-foot .reply { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; height: 38px; border: 1px solid rgba(255, 255, 255, 0.55); border-radius: 999px; color: rgba(255, 255, 255, 0.85); font-size: 12.5px; line-height: 36px; padding: 0 14px; }
  .story-foot svg { flex: none; width: 22px; height: 22px; color: #fff; }

  /* --- a DM thread ---------------------------------------------------------- */
  .dm-head { display: flex; align-items: center; gap: 11px; padding: 14px 18px; border-bottom: 1px solid var(--card-line); }
  .dm-head b { display: block; font-size: 15px; }
  .dm-head small { display: block; font-size: 12px; color: var(--card-faint); }
  .dm-head .more { margin-inline-start: auto; color: var(--card-faint); }
  .dm-head .more svg { width: 20px; height: 20px; }
  .who { display: grid; place-items: center; flex: none; width: 34px; height: 34px; border-radius: 50%; background: linear-gradient(135deg, #e79a63, #8d4a6a); color: #fff; font-size: 13px; font-weight: 600; }
  .who.sm { width: 26px; height: 26px; font-size: 11px; }
  .who.blank { visibility: hidden; }
  .dm-msgs { display: flex; flex-direction: column; gap: 8px; padding: 18px 18px 10px; }
  .row { display: flex; align-items: flex-end; gap: 8px; }
  .bubble { max-width: 76%; padding: 9px 14px; border-radius: 18px; background: #efeff4; font-size: 14.5px; line-height: 1.35; }
  .compose { display: flex; align-items: center; height: 40px; margin: 8px 18px 18px; padding: 0 16px; border: 1px solid var(--card-line); border-radius: 999px; color: var(--card-faint); font-size: 14px; }

  /* --- a feed post with the save bar on it, and a profile header ----------- */
  .reel { width: 440px; }
  .reel .p-head { padding: 12px 14px; }
  .reel .ava { width: 32px; height: 32px; }
  .reel .p-img { height: 292px; }
  .reel .p-acts { padding: 12px 14px 6px; }
  .profile { width: 300px; padding: 26px 22px 24px; text-align: center; }
  .profile .big { position: relative; width: 150px; height: 150px; margin: 0 auto 30px; padding: 4px; border-radius: 50%; background: var(--ig); }
  .profile .fill { position: relative; display: block; width: 100%; height: 100%; overflow: hidden; border: 3px solid #fff; border-radius: 50%; }
  .profile b { display: block; font-size: 15px; }
  .profile .stats { display: flex; justify-content: center; gap: 14px; margin-top: 16px; }

  /* --- the promo tile's panel: the four rows, no words ---------------------- */
  .mini { width: 172px; padding: 6px; border-radius: 16px; background: #fff; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.1); }
  .mini .r { display: flex; align-items: center; gap: 9px; height: 44px; padding: 0 8px; }
  .mini .r + .r { border-top: 1px solid #efeff4; }
  .mini .glyph { width: 30px; height: 30px; border-radius: 9px; box-shadow: none; }
  .mini .glyph svg { width: 17px; height: 17px; }
  .mini .bars { display: grid; flex: 1; gap: 5px; }
  .mini .bars i { display: block; height: 5px; border-radius: 3px; background: #dcdce5; }
  .mini .bars i:first-child { width: 58%; height: 6px; background: #2a2a33; }
  .mini .sw { position: relative; flex: none; width: 32px; height: 19px; border-radius: 999px; background: var(--violet); }
  .mini .sw::after { content: ''; position: absolute; top: 2px; right: 2px; width: 15px; height: 15px; border-radius: 50%; background: #fff; }
  .tname { margin: 16px 0 0; font-size: 42px; font-weight: 700; letter-spacing: -0.04em; line-height: 1; }
  .ttag { margin: 10px 0 0; width: 200px; font-size: 17px; font-weight: 500; line-height: 1.3; color: var(--ink-2); }

  /* --- 1.6 set: big type, full bleed, square canvas ------------------------ */
  .x-lock { display: flex; align-items: center; gap: 14px; }
  .x-lock .name { font-size: 30px; font-weight: 700; letter-spacing: -0.03em; color: rgba(255, 255, 255, 0.86); }
  .x-h { margin: 0; font-size: 84px; font-weight: 800; line-height: 0.98; letter-spacing: -0.045em; color: #fff; }
  /* Scripts with marks above and below the line need room the Latin cut does not. */
  html[lang='hi'] .x-h { line-height: 1.32; letter-spacing: -0.01em; }
  html[lang='ar'] .x-h { line-height: 1.24; letter-spacing: 0; }
  html[lang='zh'] .x-h { line-height: 1.14; letter-spacing: -0.01em; }
  html[lang='hi'] .x-sub, html[lang='ar'] .x-sub { line-height: 1.45; letter-spacing: 0; }
  .x-sub { margin: 30px 0 0; font-size: 34px; font-weight: 500; line-height: 1.24; letter-spacing: -0.018em; color: rgba(255, 255, 255, 0.8); text-wrap: pretty; }
  .x-label { margin: 0 0 14px; font-size: 19px; font-weight: 700; letter-spacing: 0.13em; text-transform: uppercase; color: rgba(255, 255, 255, 0.52); }
  .x-tags { display: flex; flex-wrap: wrap; gap: 12px; }
  .x-tag { display: inline-flex; align-items: center; gap: 10px; padding: 11px 22px 11px 15px; border: 1.5px solid rgba(167, 114, 255, 0.55); border-radius: 999px; background: rgba(167, 114, 255, 0.16); font-size: 26px; font-weight: 650; letter-spacing: -0.012em; color: #fff; }
  .x-tag svg { width: 24px; height: 24px; color: var(--violet-3); }
  .x-tag.stop { border-color: rgba(251, 113, 133, 0.55); background: rgba(251, 113, 133, 0.13); }
  .x-tag.stop svg { color: #fda4af; }
  .x-call { position: absolute; z-index: 6; display: inline-flex; align-items: center; gap: 12px; padding: 13px 24px 13px 18px; border: 2px solid rgba(255, 201, 139, 0.85); border-radius: 999px; background: #17111f; color: #fff; font-size: 27px; font-weight: 700; letter-spacing: -0.015em; white-space: nowrap; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55); }
  .x-call i { display: block; flex: none; width: 12px; height: 12px; border-radius: 50%; background: var(--warm); box-shadow: 0 0 0 6px rgba(255, 201, 139, 0.22); }
  .x-keys { display: flex; align-items: center; gap: 10px; font-size: 24px; font-weight: 500; color: rgba(255, 255, 255, 0.7); }
  .x-keys kbd { display: inline-grid; place-items: center; min-width: 54px; height: 50px; padding: 0 14px; border: 1.5px solid rgba(255, 255, 255, 0.28); border-bottom-width: 4px; border-radius: 12px; background: rgba(255, 255, 255, 0.08); color: #fff; font: 700 23px/1 var(--font); }
  .x-keys .plus { color: rgba(255, 255, 255, 0.4); }
  /* A shortcut is typed left to right in every language. */
  [dir='rtl'] .x-keys.kbds { direction: ltr; justify-content: flex-end; }
  .x-keys .what { margin-inline-start: 8px; }
  .x-modes { display: grid; gap: 22px; }
  .x-mode { display: flex; align-items: center; gap: 20px; }
  .x-mode .glyph { width: 60px; height: 60px; border-radius: 17px; }
  .x-mode .glyph svg { width: 32px; height: 32px; }
  .x-mode b { display: block; font-size: 33px; font-weight: 750; letter-spacing: -0.02em; line-height: 1.1; }
  .x-mode span { display: block; margin-top: 3px; font-size: 25px; font-weight: 500; color: rgba(255, 255, 255, 0.74); letter-spacing: -0.01em; }
  .x-facts { padding: 10px 40px; border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 26px; background: rgba(255, 255, 255, 0.055); box-shadow: 0 40px 100px rgba(0, 0, 0, 0.45); }
  .x-fact { display: flex; align-items: center; gap: 22px; padding: 24px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.1); font-size: 30px; font-weight: 650; letter-spacing: -0.018em; }
  .x-fact:last-child { border-bottom: 0; }
  .x-fact .ok { display: grid; place-items: center; flex: none; width: 50px; height: 50px; border-radius: 50%; background: rgba(74, 222, 128, 0.16); color: #86efac; }
  .x-fact .ok svg { width: 28px; height: 28px; }
  .x-glow { position: absolute; z-index: 0; border-radius: 50%; pointer-events: none; background: radial-gradient(closest-side, rgba(124, 58, 237, 0.42), rgba(124, 58, 237, 0.12) 60%, transparent); }
  .x-glow.warm { background: radial-gradient(closest-side, rgba(255, 150, 110, 0.22), transparent); }

  /* A browser window, drawn plainly: a toolbar, the address, the extension's button. */
  .bw { position: absolute; z-index: 2; overflow: hidden; border-start-start-radius: 18px; background: #fff; box-shadow: 0 50px 130px rgba(0, 0, 0, 0.62), 0 0 0 1px rgba(255, 255, 255, 0.14); }
  .bw-bar { display: flex; align-items: center; gap: 16px; height: 64px; padding: 0 22px; border-bottom: 1px solid #dfe1e7; background: #eff1f5; color: #5f6368; }
  .bw-bar > svg { flex: none; width: 23px; height: 23px; }
  .bw-url { display: flex; flex: 1; align-items: center; gap: 10px; height: 42px; padding: 0 18px; border-radius: 999px; background: #fff; color: #202124; font: 500 20px/1 var(--font); letter-spacing: -0.005em; }
  .bw-url svg { width: 18px; height: 18px; color: #5f6368; }
  .bw-ext { position: relative; display: grid; place-items: center; flex: none; width: 46px; height: 46px; border-radius: 50%; }
  .bw-ext .mark { box-shadow: none; }
  .bw-ext.on { background: rgba(124, 58, 237, 0.14); box-shadow: 0 0 0 3px var(--warm); }
  .bw-ext em { position: absolute; right: -8px; bottom: -3px; min-width: 26px; height: 20px; padding: 0 5px; border-radius: 5px; background: #d62976; color: #fff; font: 700 13px/20px var(--font); font-style: normal; text-align: center; }
  .bw-page { position: relative; overflow: hidden; background: #fff; }
  .bw .ig { border-radius: 0; box-shadow: none; }
  /* In a window this narrow Instagram folds its rail down to the icons. */
  .ig.compact .ig-nav { width: 72px; padding: 20px 12px; }
  .ig.compact .ig-word { width: 24px; height: 24px; margin: 6px 10px 22px; border-radius: 7px; }
  .ig.compact .ig-nav li b { display: none; }
  .ig.compact .ig-main { padding: 22px 20px; }
  .bw .ig-main { display: flex; flex-direction: column; align-items: center; }
  .bw .ig-main .tray { align-self: flex-start; }
  .bw .quiet { box-shadow: 0 10px 34px rgba(0, 0, 0, 0.1); }
  .bw-pop { position: absolute; z-index: 4; }
  .bw-pop .popup { border-radius: 14px; box-shadow: 0 30px 80px rgba(20, 10, 40, 0.42), 0 0 0 1px rgba(0, 0, 0, 0.08); }

  /* The promo tile and the marquee. */
  .t-name { font-size: 44px; font-weight: 800; letter-spacing: -0.04em; color: #fff; line-height: 1; }
  .t-line { font-size: 27px; font-weight: 700; letter-spacing: -0.025em; line-height: 1.22; color: #fff; }
  .t-line.dim { color: rgba(255, 255, 255, 0.72); }
</style>`;

/*
 * Long languages run long. A headline marked `data-fit="140"` loses a pixel
 * of type at a time until it is no taller than 140px, so German and Russian
 * fit the same box as English instead of running into the picture.
 */
const FIT = `<script>
  document.fonts.ready.then(function () {
    document.querySelectorAll('[data-fit]').forEach(function (el) {
      var max = Number(el.getAttribute('data-fit'));
      var size = parseFloat(getComputedStyle(el).fontSize);
      // Too tall, or a word too long for the column (a Russian headline can be one word wider than the box).
      while ((el.getBoundingClientRect().height > max || el.scrollWidth > el.clientWidth + 1) && size > 12) {
        size -= 1;
        el.style.fontSize = size + 'px';
      }
    });
  });
</script>`;

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

const icon = (paths, width = 1.7, box = 24) =>
  `<svg viewBox="0 0 ${box} ${box}" fill="none" stroke="currentColor" stroke-width="${width}"
    stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

const I = {
  eye: icon('<path d="M2.8 12S6.9 5.5 12 5.5 21.2 12 21.2 12 17.1 18.5 12 18.5 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="3.1"/>'),
  save: icon('<path d="M12 3.5v10.5m0 0 4-4m-4 4-4-4"/><path d="M4.5 16.5v2A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-2"/>'),
  music: icon('<path d="M9 18V6.2l10-2v11.6"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="16.5" cy="15.8" r="2.6"/>'),
  heart: icon('<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 12 5.7 5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>'),
  comment: icon('<path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 16 0Z"/>'),
  send: icon('<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>'),
  bookmark: icon('<path d="M6 3h12v18l-6-4.5L6 21Z"/>'),
  more: icon('<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>'),
  // Instagram's own rail, as generic glyphs: a house, a lens, a compass, a clapper, a bubble, a heart, a plus.
  home: icon('<path d="M3 11 12 3l9 8v10h-6v-6H9v6H3Z"/>', 1.8),
  search: icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', 1.8),
  compass: icon('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>', 1.8),
  reels: icon('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M3 8.5h18M8.5 3l3 5.5M14 3l3 5.5"/><path d="m10.5 12 4.5 2.75-4.5 2.75Z"/>', 1.8),
  message: icon('<path d="M21 11.5a8.5 8.5 0 0 1-12.7 7.4L3 20l1.2-4.6A8.5 8.5 0 1 1 21 11.5Z"/>', 1.8),
  plus: icon('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>', 1.8),
};

/* The four modes' glyphs, exactly as src/components/Icons.tsx draws them. */
const G = {
  hide: icon('<path d="M1.9 8c1.35-2.55 3.5-3.9 6.1-3.9 1 0 1.9.2 2.7.55M14.1 8c-1.35 2.55-3.5 3.9-6.1 3.9-1 0-1.9-.2-2.7-.55"/><path d="M6.3 9.7A2.4 2.4 0 0 1 9.7 6.3"/><path d="M2.5 2.5l11 11"/>', 1.5, 16),
  ghost: icon('<path d="M3.4 13.6V7a4.6 4.6 0 0 1 9.2 0v6.6l-1.5-1.2-1.6 1.2-1.5-1.2-1.5 1.2-1.6-1.2z"/><path d="M6.4 6.9h.01M9.6 6.9h.01" stroke-width="1.8"/>', 1.5, 16),
  time: icon('<circle cx="8" cy="9" r="5.75"/><path d="M8 6.25V9l2 1.25"/><path d="M6.25 1.75h3.5"/>', 1.5, 16),
  save: icon('<path d="M8 2.2v7.6M5.1 7l2.9 2.9L10.9 7"/><path d="M2.6 11.2v1.4a1.2 1.2 0 0 0 1.2 1.2h8.4a1.2 1.2 0 0 0 1.2-1.2v-1.4"/>', 1.5, 16),
  check: icon('<path d="m3.5 8.4 3 3 6-6.8"/>', 1.9, 16),
  minus: icon('<path d="M3.8 8h8.4"/>', 1.9, 16),
};
const MODE_GLYPHS = ['hide', 'ghost', 'time', 'save'];

/* The logomark, exactly as `src/components/Logo.tsx` draws it. */
const MARK = (size) => `<svg class="mark" viewBox="0 0 32 32" width="${size}" height="${size}">
  <defs>
    <linearGradient id="igf-mark" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0%" stop-color="#FEDA75"/><stop offset="25%" stop-color="#FA7E1E"/>
      <stop offset="50%" stop-color="#D62976"/><stop offset="75%" stop-color="#962FBF"/>
      <stop offset="100%" stop-color="#4F5BD5"/>
    </linearGradient>
  </defs>
  <rect width="32" height="32" rx="9" fill="url(#igf-mark)"/>
  <g fill="none" stroke="#fff" stroke-linejoin="round">
    <rect x="7" y="7" width="18" height="18" rx="5.5" stroke-width="1.9"/>
    <path d="M10.8 16a5.56 5.56 0 0 1 10.4 0 5.56 5.56 0 0 1-10.4 0Z" stroke-width="1.7"/>
  </g>
  <circle cx="16" cy="16" r="1.5" fill="#fff"/>
  <circle cx="20.7" cy="11.3" r="1.1" fill="#fff"/>
</svg>`;

/* The mark as the content script draws it on the page: a stroke, no tile. */
const MARK_STROKE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
  stroke-linecap="round" stroke-linejoin="round">
  <rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.6"/>
  <path d="M6.6 12c1.9-2.7 3.7-4 5.4-4s3.5 1.3 5.4 4c-1.9 2.7-3.7 4-5.4 4s-3.5-1.3-5.4-4Z"/>
  <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>
  <circle cx="17.4" cy="6.6" r="1.05" fill="currentColor" stroke="none"/>
</svg>`;

/* Absolute position from the start edge, so a right-to-left page mirrors. */
const at = (x, y, extra = '') => `inset-inline-start:${x}px;top:${y}px;${extra}`;

const fmt = (text, vars) => text.replace(/\{(\w+)\}/g, (all, key) => (key in vars ? String(vars[key]) : all));

const glyph = (name) => `<span class="glyph">${G[name]}</span>`;

/* The four corner brackets of the mark, around whatever this picture is about. */
const focus = (inner, { gap = 20, arm = 48, w = 5, r = 18 } = {}) =>
  `<div class="focal">${inner}<div class="focus" style="--g:${gap}px;--arm:${arm}px;--w:${w}px;--r:${r}px"><i></i><i></i><i></i><i></i></div></div>`;

const POPUP_W = 400;

/* The whole popup, at a scale, in a language; `visible` crops its foot off. */
const popup = ({ lang, query = '', scale = 1, height = 600, visible = height }) => `
  <div class="popup" style="width:${POPUP_W * scale}px;height:${visible * scale}px">
    <div style="transform:scale(${scale});transform-origin:0 0;width:${POPUP_W}px;height:${height}px">
      <iframe src="./popup-real.html?lang=${lang}${query ? `&${query}` : ''}" width="${POPUP_W}" height="${height}"></iframe>
    </div>
  </div>`;

/*
 * One section's card out of the popup, at a scale. The stand-in lifts the
 * card out and makes it the whole page (`?only=`), so nothing here is a
 * coordinate; the height comes from a measuring pass before the render.
 */
const CARD_W = 368;
const MEASURED = {};
const sectionCrop = ({ lang, preset, section, scale = 1, adjust = 0 }) => {
  // `adjust` grows the crop (a tile's shadow past the section's box) or shrinks it (a last row left out).
  const height = MEASURED[`${lang}/${preset}/${section}`] + adjust;
  return `
  <div class="crop" style="width:${CARD_W * scale}px;height:${height * scale}px;border-radius:${12 * scale}px">
    <div style="transform:scale(${scale});transform-origin:0 0;width:${CARD_W}px;height:${height}px;overflow:hidden">
      <iframe src="./popup-real.html?lang=${lang}&preset=${preset}&only=${section}" width="${CARD_W}" height="${height}"></iframe>
    </div>
  </div>`;
};

const dm = (width, L) => `
  <div class="card" style="width:${width}px">
    <div class="dm-head">
      <span class="who">L</span>
      <div><b>lina.reads</b><small>${L.ig.active}</small></div>
      <span class="more">${I.more}</span>
    </div>
    <div class="dm-msgs">
      <div class="row"><span class="who sm">L</span><span class="bubble">${L.ig.dm[0]}</span></div>
      <div class="row"><span class="who sm blank">L</span><span class="bubble">${L.ig.dm[1]}</span></div>
    </div>
    <div class="compose">${L.ig.message}</div>
  </div>`;

const ring = '<span class="ring"><i></i></span>';
const tray = `<div class="tray">${ring.repeat(6)}</div>`;

const navItem = (svg, width, extra = '', badge = '') =>
  `<li class="${extra}">${svg}<b style="width:${width}px"></b>${badge}</li>`;

/* The note the extension leaves where the feed was — .igf-quiet, word for word from quiet-copy.ts. */
const quietNote = (Q) => `
  <div class="quiet">
    <span class="qmark">${MARK_STROKE}</span>
    <p class="qby">${Q.by}</p>
    <h2 class="qtitle">${Q.feedTitle}</h2>
    <p class="qbody">${Q.feedBody}</p>
    <div class="qrow"><span class="qbtn primary">${Q.messages}</span><span class="qbtn">${Q.pause}</span></div>
    <span class="qlink">${Q.settings}</span>
  </div>`;

// ---------------------------------------------------------------------------
// The pictures
// ---------------------------------------------------------------------------

/*
 * The 1.6 set. One grid for all five: the words in a column on the left
 * (lockup, a headline of three short lines, one sentence, one row of
 * labels) and the product on the right, running off the edge — the store
 * asks for full-bleed pictures with square corners, and a window cut by the
 * frame reads as a real screen rather than a sticker on a background.
 *
 * 01 and 02 are a pair, because a computer shows them side by side: the
 * same clean Instagram in the same window, first as the result, then with
 * the panel open over it from the toolbar.
 *
 *   01  the result     Instagram with the feed, Reels and Explore gone
 *   02  the toolbar    the real panel, opened from its button
 *   03  Ghost Mode     a DM read with no "Seen", the panel's Ghost switches
 *   04  the modes      the panel's four mode tiles, what each one does
 *   05  privacy        what IGFocus touches, and what it never does
 */

const B = {
  back: icon('<path d="M15 5l-7 7 7 7"/>', 2),
  fwd: icon('<path d="M9 5l7 7-7 7"/>', 2),
  reload: icon('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4.2h-4.2"/>', 2),
  lock: icon('<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>', 2),
  menu: icon('<circle cx="12" cy="5.5" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="18.5" r="1.4" fill="currentColor"/>', 1),
};

const xlock = (size = 48) => `<div class="x-lock">${MARK(size)}<span class="name">IGFocus</span></div>`;
const xtags = (items, kind = '') =>
  `<div class="x-tags">${items.map((text) => `<span class="x-tag ${kind}">${kind === 'stop' ? G.minus : G.check}<span>${text}</span></span>`).join('')}</div>`;
const xcall = (text, style) => `<span class="x-call" style="${style}"><i></i><span>${text}</span></span>`;
const glow = (x, y, w, h, tone = '') => `<div class="x-glow ${tone}" style="${at(x, y)}width:${w}px;height:${h}px"></div>`;

/* The left column every picture shares. */
const column = ({ title, sub = '', extra = '', top = 150, width = 520 }) => `
  <div class="abs" style="${at(72, 56)}">${xlock()}</div>
  <div class="abs" style="${at(72, top)}width:${width}px">
    <h1 class="x-h" data-fit="270">${title}</h1>
    ${sub ? `<p class="x-sub" data-fit="132">${sub}</p>` : ''}
    ${extra}
  </div>`;

/*
 * Instagram's home page once Quiet is on, as a wireframe: the rail without
 * Explore or Reels, the Stories tray kept, and the extension's own note
 * where the feed was (.igf-quiet, word for word from quiet-copy.ts).
 */
const igQuiet = ({ w, h, zoom, Q }) => `
  <div class="ig compact" style="width:${Math.round(w / zoom)}px;height:${Math.round(h / zoom)}px;zoom:${zoom}">
    <aside class="ig-nav">
      <span class="ig-word"></span>
      <ul>
        ${navItem(I.home, 44, 'on')}
        ${navItem(I.search, 50)}
        ${navItem(I.message, 66, '', '<em>3</em>')}
        ${navItem(I.heart, 82)}
        ${navItem(I.plus, 48)}
        <li><span class="ava"></span><b style="width:46px"></b></li>
      </ul>
    </aside>
    <main class="ig-main">${tray}<div style="margin-top:34px">${quietNote(Q)}</div></main>
  </div>`;

/* A browser window at (x, y), `w` by `h`, with a page in it. */
const browserWindow = ({ x, y, w, h, page, badge = '', active = false }) => `
  <div class="bw" style="${at(x, y)}width:${w}px;height:${h}px">
    <div class="bw-bar">
      ${B.back}${B.fwd}${B.reload}
      <span class="bw-url">${B.lock}<span>instagram.com</span></span>
      <span class="bw-ext${active ? ' on' : ''}">${MARK(28)}${badge ? `<em>${badge}</em>` : ''}</span>
      ${B.menu}
    </div>
    <div class="bw-page" style="height:${h - 64}px">${page}</div>
  </div>`;

/*
 * The Ghost Mode card's last row is the live-join switch, marked
 * experimental in the panel; the picture stops above it rather than
 * show a cut-off row.
 */
const GHOST_LAST_ROW = 52;

function shotsFor(lang) {
  const L = COPY[lang];
  const Q = PRODUCT.quietCopy(lang);
  // Where the four modes end, less the strip of the next card the measure leaves in.
  const modes = MEASURED[`${lang}/modes`] - 4;

  // The window both 01 and 02 use, so the pair reads as one screen.
  const WIN = { x: 640, y: 64, w: 640, h: 800 };
  const cleanPage = igQuiet({ w: WIN.w, h: WIN.h - 64, zoom: 1.24, Q });

  // The panel in 02, from its header to the end of the four modes.
  const popScale = Math.min(1.34, 640 / modes);
  const popW = POPUP_W * popScale;

  return [
    {
      file: 'chrome-screenshot-01.png',
      body: `<div class="stage">
        ${glow(420, -260, 1100, 1100)}
        ${column({
          title: L.result.title,
          sub: L.result.sub,
          extra: `<div style="margin-top:44px"><p class="x-label">${L.result.keptLabel}</p>${xtags(L.result.kept)}</div>`,
        })}
        ${browserWindow({ ...WIN, page: cleanPage, badge: '128' })}
      </div>`,
    },
    {
      file: 'chrome-screenshot-02.png',
      body: `<div class="stage">
        ${glow(420, -260, 1100, 1100)}
        ${column({
          title: L.toolbar.title,
          sub: L.toolbar.sub,
          extra: `<div class="x-keys kbds" style="margin-top:48px">${L.toolbar.keys.map((k) => `<kbd>${k}</kbd>`).join('<span class="plus">+</span>')}</div>
            <p class="x-keys" style="margin-top:14px"><span>${L.toolbar.keysNote}</span></p>`,
        })}
        ${browserWindow({ ...WIN, page: cleanPage, badge: '128', active: true })}
        <div class="bw-pop" style="${at(WIN.x + WIN.w - 24 - popW, WIN.y + 64 + 8)}">
          ${popup({ lang, query: 'preset=all&tall=1', scale: popScale, height: 1000, visible: modes })}
        </div>
      </div>`,
    },
    {
      file: 'chrome-screenshot-03.png',
      body: `<div class="stage">
        ${glow(520, -200, 1000, 1000)}
        ${column({
          title: L.ghost.title,
          sub: L.ghost.sub,
          extra: `<div style="margin-top:44px"><p class="x-label">${L.ghost.blockedLabel}</p>${xtags(L.ghost.blocked, 'stop')}</div>`,
        })}
        <div class="abs" style="${at(680, 56)}"><div style="zoom:1.3">${dm(440, L)}</div></div>
        ${xcall(L.ghost.seen, at(640, 352))}
        <div class="abs" style="${at(752, 452)}">${focus(sectionCrop({ lang, preset: 'ghost', section: 'privacy', scale: 1.3, adjust: -GHOST_LAST_ROW }), { gap: 16, arm: 40 })}</div>
      </div>`,
    },
    {
      file: 'chrome-screenshot-04.png',
      body: `<div class="stage">
        ${glow(560, -120, 900, 900)}
        <div class="abs" style="${at(72, 56)}">${xlock()}</div>
        <div class="abs" style="${at(72, 150)}width:560px">
          <h1 class="x-h" data-fit="180">${L.modes.title}</h1>
          <div class="x-modes" style="margin-top:48px">
            ${L.modes.rows.map(([name, what], i) => `<div class="x-mode">${glyph(MODE_GLYPHS[i])}<div><b>${name}</b><span>${what}</span></div></div>`).join('')}
          </div>
        </div>
        <div class="abs" style="${at(676, Math.round((800 - (MEASURED[`${lang}/all/modes`] + 14) * 1.5) / 2))}">${focus(sectionCrop({ lang, preset: 'all', section: 'modes', scale: 1.5, adjust: 14 }), { gap: 18, arm: 44 })}</div>
      </div>`,
    },
    {
      file: 'chrome-screenshot-05.png',
      body: `<div class="stage">
        ${glow(520, -160, 1000, 1000)}
        ${glow(-200, 420, 700, 600, 'warm')}
        ${column({
          title: L.privacy.title,
          sub: L.privacy.sub,
          extra: `<div style="margin-top:44px"><p class="x-label">${L.privacy.installLabel}</p>${xtags([L.privacy.install])}</div>`,
        })}
        <div class="abs" style="${at(632, 96)}width:620px">
          <div class="x-facts">${L.privacy.facts.map((fact) => `<div class="x-fact"><span class="ok">${G.check}</span><span>${fact}</span></div>`).join('')}</div>
        </div>
      </div>`,
    },
  ];
}

/*
 * The small tile is the picture in the store's search results, shown at
 * about 275 pixels wide beside the name. It has to stop a scrolling eye, so
 * it carries colour and faces: the mark, one short promise, and the four
 * things IGFocus does as emoji chips — every one a real, shipping feature.
 * Chip text is 21px here, about 13px in the results list. The store does not
 * localize tiles.
 */
const TILE_CHIPS = [
  { emoji: '🙈', label: 'Hide feed', tint: '#ff4f8b' },
  { emoji: '🎬', label: 'No Reels', tint: '#ff9a3c' },
  { emoji: '👻', label: 'Ghost Mode', tint: '#a970ff' },
  { emoji: '⏱️', label: 'Time limit', tint: '#4fa3ff' },
];
const tileChip = ({ emoji, label, tint }) => `<div style="display:flex;align-items:center;gap:9px;height:54px;padding:0 14px 0 8px;border-radius:16px;
  background:linear-gradient(135deg, ${tint}38, ${tint}14);border:1.5px solid ${tint}99;box-shadow:0 8px 22px -12px ${tint}">
  <span style="display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:${tint}33;font-size:25px;line-height:1">${emoji}</span>
  <span style="font-size:21px;font-weight:800;letter-spacing:-0.02em;color:#fff;white-space:nowrap">${label}</span>
</div>`;
const TILE = (L) => `<div class="stage">
  ${glow(150, -200, 560, 560)}
  ${glow(-180, 110, 460, 420, 'warm')}
  <div class="abs" style="${at(26, 22)}display:flex;align-items:center;gap:13px">${MARK(58)}
    <span style="display:flex;flex-direction:column;gap:3px">
      <span class="t-name" style="font-size:33px">IGFocus</span>
      <span style="font-size:17px;font-weight:700;letter-spacing:-0.01em;color:rgba(255,255,255,0.78)">${L.tile.kicker}</span>
    </span>
  </div>
  <div class="abs" style="${at(318, 14)}transform:rotate(9deg);display:flex;align-items:center;gap:6px;padding:7px 12px 7px 9px;border-radius:999px;
    background:#fff;color:#16161d;font-size:16px;font-weight:800;box-shadow:0 10px 26px -8px rgba(214,41,118,0.8)">
    <span style="font-size:20px;line-height:1">👀</span><span style="text-decoration:line-through;text-decoration-thickness:2.5px;text-decoration-color:#d62976">Seen</span>
  </div>
  <div class="abs" style="${at(26, 104)}display:grid;grid-template-columns:1fr 1fr;width:388px;gap:10px 10px">
    ${TILE_CHIPS.map(tileChip).join('')}
  </div>
  <div class="abs" style="${at(26, 236)}display:flex;align-items:center;gap:8px;font-size:16px;font-weight:700;color:rgba(255,255,255,0.7)">
    <span style="font-size:17px">🔒</span>${L.tile.foot}
  </div>
</div>`;

function tiles() {
  const L = COPY.en;
  const Q = PRODUCT.quietCopy('en');
  const modes = MEASURED['en/modes'] - 4;
  const popScale = 400 / modes;
  const popW = POPUP_W * popScale;
  const win = { x: 800, y: 64, w: 600, h: 560 };
  return [
    { file: 'chrome-small-promo.png', size: [440, 280], body: TILE(L) },
    { file: 'chrome-small-promo@3x.png', size: [440, 280], dpr: 3, body: TILE(L) },
    {
      file: 'chrome-marquee.png',
      size: [1400, 560],
      body: `<div class="stage">
        ${glow(560, -360, 1100, 1100)}
        <div class="abs" style="${at(90, 70)}">${xlock(52)}</div>
        <div class="abs" style="${at(90, 168)}width:680px">
          <h1 class="x-h" style="font-size:72px" data-fit="160">${L.marquee.title}</h1>
          <p class="x-sub" style="font-size:30px;margin-top:26px">${L.marquee.sub}</p>
        </div>
        ${browserWindow({ ...win, page: igQuiet({ w: win.w, h: win.h - 64, zoom: 1.1, Q }), badge: '128', active: true })}
        <div class="bw-pop" style="${at(win.x + win.w - 24 - popW, win.y + 64 + 8)}">
          ${popup({ lang: 'en', query: 'preset=all&tall=1', scale: popScale, height: 1000, visible: modes })}
        </div>
      </div>`,
    },
  ];
}

// ---------------------------------------------------------------------------
// The reel
// ---------------------------------------------------------------------------

/*
 * The store's promo video is a YouTube link, so it has to be recorded rather
 * than rendered here — but the thing to record can be. This page plays the
 * five English screenshots as five scenes, six seconds each, crossfading,
 * with a thin bar along the bottom counting the thirty seconds down. Open it
 * at exactly 1280×800 (a Chrome window with `--window-size=1280,800
 * --app=<url>`), start a screen recording, reload, and stop it when the bar
 * is full.
 */
const SCENE_MS = 6000;

function reel(shots) {
  const total = shots.length * SCENE_MS;
  const scenes = shots
    .map((shot, index) => `<div class="scene-frame" style="animation-delay:${index * SCENE_MS}ms">${shot.body}</div>`)
    .join('\n');
  return `<!doctype html><html lang="en" dir="ltr"><head>${HEAD}<style>
  html, body { width: 1280px; height: 800px; overflow: hidden; background: var(--bg); }
  .scene-frame { position: absolute; inset: 0; opacity: 0; animation: reel-scene ${total}ms linear forwards; }
  @keyframes reel-scene {
    0% { opacity: 0; transform: translateY(6px); }
    ${((400 / total) * 100).toFixed(3)}% { opacity: 1; transform: none; }
    ${(((SCENE_MS - 400) / total) * 100).toFixed(3)}% { opacity: 1; transform: none; }
    ${((SCENE_MS / total) * 100).toFixed(3)}% { opacity: 0; transform: translateY(-6px); }
    100% { opacity: 0; }
  }
  .reel-bar { position: absolute; left: 0; bottom: 0; z-index: 10; height: 3px; width: 0; background: var(--warm); animation: reel-bar ${total}ms linear forwards; }
  @keyframes reel-bar { to { width: 100%; } }
</style></head><body>${scenes}<div class="reel-bar"></div>${FIT}</body></html>`;
}

// ---------------------------------------------------------------------------
// Staging, serving, rendering, checking
// ---------------------------------------------------------------------------

function page(body, lang = 'en') {
  const dir = PRODUCT.LANGUAGES.find((language) => language.code === lang)?.dir ?? 'ltr';
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head>${HEAD}</head><body>${body}${FIT}</body></html>`;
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
  const css = html.match(/assets\/[\w-]+\.css/)?.[0];
  if (!js || !css) throw new Error('Could not find the popup chunk and stylesheet in the build.');

  fs.mkdirSync(SHOTS, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });
  // The popup's chunk imports the code it shares with the onboarding page.
  for (const dir of ['chunks', 'assets']) {
    fs.cpSync(path.join(BUILD, dir), path.join(SHOTS, dir), { recursive: true });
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
  '.woff2': 'font/woff2',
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
    // WSL relays a freshly opened port to Windows after a beat; Chrome runs on Windows.
    server.listen(PORT, '0.0.0.0', () => setTimeout(() => resolve(server), 1500));
  });
}

/* Opens the stand-in and reads the height its `?only=` or `?measure=` mode wrote into the title. */
async function measure(query, width = CARD_W) {
  const { stdout } = await run(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--virtual-time-budget=6000',
      '--force-prefers-reduced-motion',
      '--dump-dom',
      `--window-size=${width},2000`,
      `http://localhost:${PORT}/popup-real.html${query}`,
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  const height = Number(stdout.match(/<title>(\d+)<\/title>/)?.[1]);
  if (!Number.isFinite(height) || height < 50) {
    throw new Error(`Could not measure ${query} (title was not a height)`);
  }
  return height;
}

/*
 * Twelve seconds of virtual time rather than six: the week chart's bars grow
 * into place over half a second, and a shot taken mid-transition has them
 * flat. Virtual time is not wall time — the budget is spent as fast as the
 * page goes idle.
 */
async function render(shot) {
  const [width, height] = shot.size;
  fs.mkdirSync(path.dirname(shot.out), { recursive: true });
  await run(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--force-device-scale-factor=${shot.dpr ?? 1}`,
    '--virtual-time-budget=12000',
    '--force-prefers-reduced-motion',
    `--screenshot=${windowsPath(shot.out)}`,
    `--window-size=${width},${height}`,
    `http://localhost:${PORT}/${shot.page}`,
  ]);
}

/* The store wants JPEG or 24-bit PNG without an alpha channel, at these sizes exactly. */
function check(shot) {
  const head = Buffer.alloc(33);
  const fd = fs.openSync(shot.out, 'r');
  fs.readSync(fd, head, 0, 33, 0);
  fs.closeSync(fd);
  const width = head.readUInt32BE(16);
  const height = head.readUInt32BE(20);
  const depth = head[24];
  const colour = head[25];
  const [wantWidth, wantHeight] = shot.size.map((side) => side * (shot.dpr ?? 1));
  if (width !== wantWidth || height !== wantHeight) {
    throw new Error(`${shot.name} is ${width}×${height}, wanted ${wantWidth}×${wantHeight}`);
  }
  if (depth !== 8 || colour !== 2) {
    throw new Error(`${shot.name} is not a 24-bit RGB PNG (depth ${depth}, colour type ${colour})`);
  }
}

/*
 * `--lang=de,ar` narrows the run to those languages; any other argument
 * narrows it to the files whose names contain it. English is the listing's
 * default set and lands in store/assets/; every other language lands in
 * store/assets/<lang>/, which is the set to upload under that language in
 * the dashboard.
 */
const args = process.argv.slice(2);
const langArg = args.find((arg) => arg.startsWith('--lang='));
const LANGS = langArg ? langArg.slice('--lang='.length).split(',') : SHOT_LANGS;
for (const lang of LANGS) {
  if (!COPY[lang]) throw new Error(`No store copy for "${lang}" — the languages are ${SHOT_LANGS.join(', ')}.`);
}
const names = args.filter((arg) => !arg.startsWith('--'));

stage();

/*
 * The section cards the shots crop out are measured before anything is
 * drawn: the stand-in is opened with `?only=` and asked, through the page
 * title, how tall the card came out. Every language is measured on its own,
 * since a German card is not an English card's height.
 */
const measuring = await serve();
try {
  for (const lang of LANGS) {
    for (const [preset, section] of [['ghost', 'privacy'], ['all', 'modes']]) {
      MEASURED[`${lang}/${preset}/${section}`] = await measure(`?lang=${lang}&preset=${preset}&only=${section}`);
    }
    MEASURED[`${lang}/modes`] = await measure(`?lang=${lang}&preset=all&tall=1&measure=modes`, POPUP_W);
    console.log(`measured the cards in ${lang}`);
  }
} finally {
  measuring?.close();
}

const all = [];
for (const lang of LANGS) {
  for (const shot of shotsFor(lang)) {
    const out = lang === 'en' ? path.join(OUT, shot.file) : path.join(OUT, lang, shot.file);
    all.push({ ...shot, lang, size: [1280, 800], out, name: path.relative(OUT, out), page: `${lang}--${shot.file.replace(/\.png$/, '.html')}` });
  }
}
if (LANGS.includes('en')) {
  for (const tile of tiles()) {
    all.push({ ...tile, lang: 'en', out: path.join(OUT, tile.file), name: tile.file, page: `en--${tile.file.replace(/\.png$/, '.html')}` });
  }
}
const wanted = names.length ? all.filter((shot) => names.some((name) => shot.name.includes(name))) : all;

for (const shot of all) fs.writeFileSync(path.join(SHOTS, shot.page), page(shot.body, shot.lang));
if (LANGS.includes('en')) {
  fs.writeFileSync(path.join(SHOTS, 'video.html'), reel(all.filter((shot) => shot.lang === 'en' && shot.file.startsWith('chrome-screenshot'))));
  console.log('wrote store/shots/video.html — the thirty-second reel, to screen-record at 1280×800');
}

const server = await serve();
try {
  for (const shot of wanted) {
    await render(shot);
    check(shot);
    const bytes = fs.statSync(shot.out).size;
    const [width, height] = shot.size.map((side) => side * (shot.dpr ?? 1));
    console.log(`wrote store/assets/${shot.name}  ${width}×${height}  ${(bytes / 1024).toFixed(0)} kB`);
  }
} finally {
  // `SHOT_HOLD=1` keeps the server up so the reel can be opened and recorded.
  if (process.env.SHOT_HOLD && server) {
    console.log(`holding http://localhost:${PORT}/video.html open — Ctrl+C to stop`);
  } else {
    server?.close();
  }
}
