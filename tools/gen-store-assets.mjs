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
        if (theme) data.sync.theme = theme;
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
 * The twelve languages the popup speaks, and the store's words for each —
 * headlines, the four promises, the labels on the pictures. The product's
 * own strings (section names, the note, the curtain, the save bar) are not
 * here: they come from PRODUCT, so they can only ever match the extension.
 *
 * `{ghost}` is the product's own name for Ghost Mode in that language. The
 * `ig` block is Instagram's interface in miniature — a placeholder, a status
 * line, two messages — so a German shopper sees a German Instagram around
 * the German panel. Lines break where `<br>` says, because a headline broken
 * by the browser breaks wherever the width runs out.
 */
const SHOT_LANGS = ['en', 'es', 'pt', 'fr', 'de', 'it', 'tr', 'ru', 'ar', 'hi', 'id', 'zh'];

const COPY = {
  en: {
    hero: 'Instagram,<br>on your terms.',
    feats: ['Hide the feed & Reels', 'Watch stories unseen', 'Set a daily limit', 'Save in full size'],
    trust: ['Free', 'Open source', 'No account', 'No tracking'],
    hide: {
      title: 'Hide the feed.<br>Keep your messages.',
      goneLabel: 'Gone',
      gone: ['Feed', 'Reels', 'Explore', 'Suggestions', 'Stories tray'],
      keptLabel: 'Still there',
      kept: ['Messages', 'Search', 'Profiles'],
    },
    ghost: {
      title: 'Watch stories unseen.<br>Read DMs without “Seen”.',
      sub: '{ghost} stops story views, read receipts and typing before they leave your browser.',
      viewer: 'Not in the viewer list',
      seen: 'Read — <s>Seen</s> never sent',
    },
    save: {
      title: 'Save any story, Reel<br>or photo. Full size.',
      sub: 'Full-resolution files in one click. A whole story at once, profile pictures uncropped, audio as MP3.',
      note: 'Full resolution, not a resized copy',
    },
    time: {
      title: 'See your minutes.<br>Draw your own line.',
      sub: 'Counted on your machine, only while you are really there. Five more minutes is always one click away.',
      note: 'The corner clock turns red',
    },
    ig: { suggested: 'Suggested for you', reply: 'Reply to {name}…', active: 'Active now', message: 'Message…', dm: ['did you see my story??', 'the one from the pier'] },
  },
  es: {
    hero: 'Instagram,<br>a tu manera.',
    feats: ['Oculta el feed y los Reels', 'Mira historias sin ser visto', 'Pon un límite diario', 'Guarda en tamaño completo'],
    trust: ['Gratis', 'Código abierto', 'Sin cuenta', 'Sin rastreo'],
    hide: {
      title: 'Oculta el feed.<br>Conserva tus mensajes.',
      goneLabel: 'Fuera',
      gone: ['Feed', 'Reels', 'Explorar', 'Sugerencias', 'Barra de historias'],
      keptLabel: 'Se quedan',
      kept: ['Mensajes', 'Búsqueda', 'Perfiles'],
    },
    ghost: {
      title: 'Mira historias sin ser visto.<br>Lee DMs sin «Visto».',
      sub: 'El {ghost} bloquea las vistas de historias, las confirmaciones de lectura y el «escribiendo…» antes de que salgan de tu navegador.',
      viewer: 'Fuera de la lista de espectadores',
      seen: 'Leído — <s>Visto</s> nunca enviado',
    },
    save: {
      title: 'Guarda historias, Reels<br>y fotos. Tamaño completo.',
      sub: 'Archivos en resolución completa con un clic. Una historia entera de una vez, fotos de perfil sin recortar, audio en MP3.',
      note: 'Resolución completa, no una copia reducida',
    },
    time: {
      title: 'Mira tus minutos.<br>Traza tu propio límite.',
      sub: 'Se cuentan en tu equipo y solo mientras de verdad estás ahí. Cinco minutos más siempre están a un clic.',
      note: 'El reloj de la esquina se pone rojo',
    },
    ig: { suggested: 'Sugerencias para ti', reply: 'Responder a {name}…', active: 'Activo ahora', message: 'Mensaje…', dm: ['¿viste mi historia??', 'la del muelle'] },
  },
  pt: {
    hero: 'Instagram,<br>do seu jeito.',
    feats: ['Oculte o feed e os Reels', 'Veja stories sem aparecer', 'Defina um limite diário', 'Salve em tamanho real'],
    trust: ['Grátis', 'Código aberto', 'Sem conta', 'Sem rastreamento'],
    hide: {
      title: 'Oculte o feed.<br>Fique com suas mensagens.',
      goneLabel: 'Sai',
      gone: ['Feed', 'Reels', 'Explorar', 'Sugestões', 'Barra de stories'],
      keptLabel: 'Fica',
      kept: ['Mensagens', 'Pesquisa', 'Perfis'],
    },
    ghost: {
      title: 'Veja stories sem aparecer.<br>Leia DMs sem “Visto”.',
      sub: 'O {ghost} bloqueia visualizações de stories, confirmações de leitura e o “digitando…” antes que saiam do seu navegador.',
      viewer: 'Fora da lista de visualizações',
      seen: 'Lida — <s>Visto</s> nunca enviado',
    },
    save: {
      title: 'Salve stories, Reels<br>e fotos. Tamanho real.',
      sub: 'Arquivos em resolução total com um clique. Um story inteiro de uma vez, foto de perfil sem corte, áudio em MP3.',
      note: 'Resolução total, não uma cópia reduzida',
    },
    time: {
      title: 'Veja seus minutos.<br>Trace o seu limite.',
      sub: 'Contados no seu computador, só enquanto você está mesmo ali. Mais cinco minutos estão sempre a um clique.',
      note: 'O relógio no canto fica vermelho',
    },
    ig: { suggested: 'Sugestões para você', reply: 'Responder a {name}…', active: 'Ativo agora', message: 'Mensagem…', dm: ['viu meu story??', 'aquele do píer'] },
  },
  fr: {
    hero: 'Instagram,<br>à votre façon.',
    feats: ['Masquez le fil et les Reels', 'Voyez les stories sans être vu', 'Fixez une limite par jour', 'Enregistrez en pleine taille'],
    trust: ['Gratuit', 'Open source', 'Sans compte', 'Sans pistage'],
    hide: {
      title: 'Masquez le fil.<br>Gardez vos messages.',
      goneLabel: 'Disparaît',
      gone: ['Fil', 'Reels', 'Explorer', 'Suggestions', 'Barre des stories'],
      keptLabel: 'Reste',
      kept: ['Messages', 'Recherche', 'Profils'],
    },
    ghost: {
      title: 'Voyez les stories sans être vu.<br>Lisez vos DM sans « Vu ».',
      sub: 'Le {ghost} bloque les vues de stories, les accusés de lecture et le « en train d’écrire » avant qu’ils ne quittent votre navigateur.',
      viewer: 'Absent de la liste des spectateurs',
      seen: 'Lu — <s>Vu</s> jamais envoyé',
    },
    save: {
      title: 'Enregistrez stories, Reels<br>et photos. En pleine taille.',
      sub: 'Des fichiers en pleine résolution, en un clic. Une story entière d’un coup, les photos de profil sans recadrage, le son en MP3.',
      note: 'Pleine résolution, pas une copie réduite',
    },
    time: {
      title: 'Voyez vos minutes.<br>Fixez votre limite.',
      sub: 'Comptées sur votre appareil, seulement quand vous êtes vraiment là. Cinq minutes de plus restent à un clic.',
      note: 'L’horloge du coin passe au rouge',
    },
    ig: { suggested: 'Suggestions pour vous', reply: 'Répondre à {name}…', active: 'En ligne', message: 'Votre message…', dm: ['t’as vu ma story ??', 'celle du ponton'] },
  },
  de: {
    hero: 'Instagram,<br>nach deinen Regeln.',
    feats: ['Feed & Reels ausblenden', 'Storys ungesehen ansehen', 'Tageslimit setzen', 'In voller Größe speichern'],
    trust: ['Kostenlos', 'Open Source', 'Kein Konto', 'Kein Tracking'],
    hide: {
      title: 'Blende den Feed aus.<br>Behalte deine Nachrichten.',
      goneLabel: 'Weg',
      gone: ['Feed', 'Reels', 'Entdecken', 'Vorschläge', 'Story-Leiste'],
      keptLabel: 'Bleibt',
      kept: ['Nachrichten', 'Suche', 'Profile'],
    },
    ghost: {
      title: 'Storys ungesehen ansehen.<br>DMs ohne „Gesehen“ lesen.',
      sub: 'Der {ghost} stoppt Story-Aufrufe, Lesebestätigungen und die Tipp-Anzeige, bevor sie deinen Browser verlassen.',
      viewer: 'Nicht in der Zuschauerliste',
      seen: 'Gelesen — <s>Gesehen</s> nie gesendet',
    },
    save: {
      title: 'Speichere Storys, Reels<br>und Fotos. In voller Größe.',
      sub: 'Dateien in voller Auflösung, mit einem Klick. Eine ganze Story auf einmal, Profilbilder unbeschnitten, Ton als MP3.',
      note: 'Volle Auflösung, keine verkleinerte Kopie',
    },
    time: {
      title: 'Sieh deine Minuten.<br>Zieh deine eigene Grenze.',
      sub: 'Gezählt auf deinem Gerät, nur solange du wirklich da bist. Fünf Minuten mehr sind immer einen Klick entfernt.',
      note: 'Die Uhr in der Ecke wird rot',
    },
    ig: { suggested: 'Vorschläge für dich', reply: 'Antworten an {name} …', active: 'Gerade aktiv', message: 'Nachricht senden …', dm: ['hast du meine story gesehen??', 'die vom steg'] },
  },
  it: {
    hero: 'Instagram,<br>a modo tuo.',
    feats: ['Nascondi feed e Reel', 'Guarda le storie senza apparire', 'Imposta un limite al giorno', 'Salva a piena risoluzione'],
    trust: ['Gratis', 'Open source', 'Nessun account', 'Nessun tracciamento'],
    hide: {
      title: 'Nascondi il feed.<br>Tieni i tuoi messaggi.',
      goneLabel: 'Sparisce',
      gone: ['Feed', 'Reel', 'Esplora', 'Suggerimenti', 'Barra delle storie'],
      keptLabel: 'Resta',
      kept: ['Messaggi', 'Ricerca', 'Profili'],
    },
    ghost: {
      title: 'Guarda le storie senza apparire.<br>Leggi i DM senza «Visualizzato».',
      sub: 'La {ghost} blocca le visualizzazioni delle storie, le conferme di lettura e il «sta scrivendo» prima che lascino il browser.',
      viewer: 'Non sei tra gli spettatori',
      seen: 'Letto — <s>Visualizzato</s> mai inviato',
    },
    save: {
      title: 'Salva storie, Reel<br>e foto. A piena risoluzione.',
      sub: 'File a piena risoluzione in un clic. Una storia intera in una volta, foto profilo non ritagliate, audio in MP3.',
      note: 'Piena risoluzione, non una copia ridotta',
    },
    time: {
      title: 'Guarda i tuoi minuti.<br>Traccia il tuo limite.',
      sub: 'Contati sul tuo computer, solo quando ci sei davvero. Cinque minuti in più sono sempre a un clic.',
      note: 'L’orologio nell’angolo diventa rosso',
    },
    ig: { suggested: 'Suggeriti per te', reply: 'Rispondi a {name}…', active: 'Attivo ora', message: 'Messaggio…', dm: ['hai visto la mia storia??', 'quella del pontile'] },
  },
  tr: {
    hero: 'Instagram,<br>senin kurallarınla.',
    feats: ['Akışı ve Reels’i gizle', 'Hikâyeleri gizlice izle', 'Günlük sınır koy', 'Tam boyutta kaydet'],
    trust: ['Ücretsiz', 'Açık kaynak', 'Hesap yok', 'Takip yok'],
    hide: {
      title: 'Akışı gizle.<br>Mesajların kalsın.',
      goneLabel: 'Gider',
      gone: ['Akış', 'Reels', 'Keşfet', 'Öneriler', 'Hikâye şeridi'],
      keptLabel: 'Kalır',
      kept: ['Mesajlar', 'Arama', 'Profiller'],
    },
    ghost: {
      title: 'Hikâyeleri gizlice izle.<br>DM’leri “Görüldü” olmadan oku.',
      sub: '{ghost}; hikâye görüntülemelerini, okundu bilgisini ve “yazıyor…” bildirimini tarayıcından çıkmadan durdurur.',
      viewer: 'İzleyenler listesinde yoksun',
      seen: 'Okundu — <s>Görüldü</s> hiç gitmedi',
    },
    save: {
      title: 'Hikâye, Reels ve fotoğrafı<br>kaydet. Tam boyutta.',
      sub: 'Tam çözünürlüklü dosyalar tek tıkla. Bir hikâyenin tamamı tek seferde, profil fotoğrafı kırpılmadan, ses MP3 olarak.',
      note: 'Tam çözünürlük, küçültülmüş kopya değil',
    },
    time: {
      title: 'Dakikalarını gör.<br>Sınırını kendin çiz.',
      sub: 'Kendi cihazında ve yalnızca gerçekten oradayken sayılır. Beş dakika daha her zaman bir tık uzakta.',
      note: 'Köşedeki saat kırmızıya döner',
    },
    ig: { suggested: 'Senin için önerilenler', reply: 'Yanıt gönder…', active: 'Şu an aktif', message: 'Mesaj…', dm: ['hikâyemi gördün mü??', 'iskeledeki'] },
  },
  ru: {
    hero: 'Instagram —<br>по вашим правилам.',
    feats: ['Скрыть ленту и Reels', 'Смотреть истории незаметно', 'Поставить дневной лимит', 'Сохранять в полном размере'],
    trust: ['Бесплатно', 'Открытый код', 'Без аккаунта', 'Без слежки'],
    hide: {
      title: 'Скройте ленту.<br>Сообщения останутся.',
      goneLabel: 'Уходит',
      gone: ['Лента', 'Reels', 'Интересное', 'Рекомендации', 'Полоса историй'],
      keptLabel: 'Остаётся',
      kept: ['Сообщения', 'Поиск', 'Профили'],
    },
    ghost: {
      title: 'Смотрите истории незаметно.<br>Читайте DM без «Просмотрено».',
      sub: '{ghost} блокирует просмотры историй, отметки о прочтении и «печатает…» ещё до того, как они покинут браузер.',
      viewer: 'Вас нет в списке зрителей',
      seen: 'Прочитано — <s>Просмотрено</s> не отправлено',
    },
    save: {
      title: 'Сохраняйте истории, Reels<br>и фото. В полном размере.',
      sub: 'Файлы в полном разрешении в один клик. Вся история сразу, аватар без обрезки, звук в MP3.',
      note: 'Полное разрешение, а не уменьшенная копия',
    },
    time: {
      title: 'Считайте минуты.<br>Проведите свою черту.',
      sub: 'Считается только на вашем устройстве и только пока вы действительно здесь. Ещё пять минут — всегда в один клик.',
      note: 'Часы в углу краснеют',
    },
    ig: { suggested: 'Рекомендации для вас', reply: 'Ответьте {name}…', active: 'В сети', message: 'Напишите сообщение…', dm: ['ты видел мою историю??', 'ту, с пирса'] },
  },
  ar: {
    hero: 'Instagram<br>بشروطك أنت.',
    feats: ['أخفِ التغذية والريلز', 'شاهد القصص دون أن تظهر', 'ضع حدًا يوميًا', 'احفظ بالحجم الكامل'],
    trust: ['مجاني', 'مفتوح المصدر', 'بلا حساب', 'بلا تتبّع'],
    hide: {
      title: 'أخفِ التغذية.<br>واحتفظ برسائلك.',
      goneLabel: 'يختفي',
      gone: ['التغذية', 'الريلز', 'استكشاف', 'الاقتراحات', 'شريط القصص'],
      keptLabel: 'يبقى',
      kept: ['الرسائل', 'البحث', 'الملفات الشخصية'],
    },
    ghost: {
      title: 'شاهد القصص دون أن تظهر.<br>اقرأ الرسائل دون «تمت المشاهدة».',
      sub: 'يوقف {ghost} مشاهدات القصص وإشعارات القراءة و«يكتب الآن…» قبل أن تغادر متصفحك.',
      viewer: 'لست في قائمة المشاهدين',
      seen: 'قُرئت — <s>تمت المشاهدة</s> لم تُرسَل',
    },
    save: {
      title: 'احفظ أي قصة أو ريل<br>أو صورة. بالحجم الكامل.',
      sub: 'ملفات بدقتها الكاملة بنقرة واحدة. قصة كاملة دفعة واحدة، وصورة الملف الشخصي دون قص، والصوت بصيغة MP3.',
      note: 'دقة كاملة، لا نسخة مصغّرة',
    },
    time: {
      title: 'اعرف أين يذهب وقتك.<br>وارسم حدّك بنفسك.',
      sub: 'يُحتسب على جهازك فقط، وفقط حين تكون موجودًا فعلًا. خمس دقائق إضافية دائمًا على بُعد نقرة.',
      note: 'تتحوّل الساعة في الزاوية إلى الأحمر',
    },
    ig: { suggested: 'مقترح لك', reply: 'الرد على {name}…', active: 'نشط الآن', message: 'مراسلة…', dm: ['شفت قصتي؟؟', 'اللي على الرصيف'] },
  },
  hi: {
    hero: 'Instagram,<br>आपकी शर्तों पर।',
    feats: ['फ़ीड और Reels छिपाएँ', 'बिना दिखे स्टोरी देखें', 'रोज़ की सीमा तय करें', 'पूरे साइज़ में सेव करें'],
    trust: ['मुफ़्त', 'ओपन सोर्स', 'अकाउंट की ज़रूरत नहीं', 'कोई ट्रैकिंग नहीं'],
    hide: {
      title: 'फ़ीड छिपाएँ।<br>मैसेज रहने दें।',
      goneLabel: 'हटेगा',
      gone: ['फ़ीड', 'Reels', 'एक्सप्लोर', 'सुझाव', 'स्टोरी बार'],
      keptLabel: 'रहेगा',
      kept: ['मैसेज', 'सर्च', 'प्रोफ़ाइल'],
    },
    ghost: {
      title: 'बिना दिखे स्टोरी देखें।<br>“देखा गया” भेजे बिना DM पढ़ें।',
      sub: '{ghost} स्टोरी व्यू, रीड रसीद और “टाइप कर रहे हैं…” को आपके ब्राउज़र से निकलने से पहले ही रोक देता है।',
      viewer: 'व्यूअर लिस्ट में नहीं',
      seen: 'पढ़ा — <s>देखा गया</s> कभी नहीं गया',
    },
    save: {
      title: 'कोई भी स्टोरी, Reel या फ़ोटो<br>सेव करें। पूरे साइज़ में।',
      sub: 'एक क्लिक में पूरे रिज़ॉल्यूशन की फ़ाइल। पूरी स्टोरी एक साथ, प्रोफ़ाइल फ़ोटो बिना कटे, ऑडियो MP3 में।',
      note: 'पूरा रिज़ॉल्यूशन, छोटी कॉपी नहीं',
    },
    time: {
      title: 'अपने मिनट देखें।<br>अपनी सीमा खुद तय करें।',
      sub: 'सिर्फ़ आपकी मशीन पर गिने जाते हैं, और तभी जब आप सच में वहाँ हों। पाँच मिनट और — हमेशा एक क्लिक दूर।',
      note: 'कोने की घड़ी लाल हो जाती है',
    },
    ig: { suggested: 'आपके लिए सुझाव', reply: '{name} को जवाब दें…', active: 'अभी सक्रिय', message: 'मैसेज…', dm: ['मेरी स्टोरी देखी??', 'वो घाट वाली'] },
  },
  id: {
    hero: 'Instagram,<br>sesuai aturanmu.',
    feats: ['Sembunyikan feed & Reels', 'Tonton Stories secara anonim', 'Pasang batas harian', 'Simpan ukuran penuh'],
    trust: ['Gratis', 'Sumber terbuka', 'Tanpa akun', 'Tanpa pelacakan'],
    hide: {
      title: 'Sembunyikan feed.<br>Pesanmu tetap ada.',
      goneLabel: 'Hilang',
      gone: ['Feed', 'Reels', 'Jelajahi', 'Saran', 'Baris Stories'],
      keptLabel: 'Tetap',
      kept: ['Pesan', 'Pencarian', 'Profil'],
    },
    ghost: {
      title: 'Tonton Stories secara anonim.<br>Baca DM tanpa “Dilihat”.',
      sub: '{ghost} menghentikan tayangan Stories, tanda sudah dibaca, dan “sedang mengetik…” sebelum keluar dari browser-mu.',
      viewer: 'Tidak ada di daftar penonton',
      seen: 'Dibaca — <s>Dilihat</s> tak pernah terkirim',
    },
    save: {
      title: 'Simpan Stories, Reels,<br>dan foto. Ukuran penuh.',
      sub: 'File resolusi penuh dengan satu klik. Satu Stories utuh sekaligus, foto profil tanpa terpotong, audio sebagai MP3.',
      note: 'Resolusi penuh, bukan salinan kecil',
    },
    time: {
      title: 'Lihat menitmu.<br>Tarik garismu sendiri.',
      sub: 'Dihitung di perangkatmu, hanya saat kamu benar-benar di sana. Lima menit lagi selalu tinggal satu klik.',
      note: 'Jam di pojok berubah merah',
    },
    ig: { suggested: 'Disarankan untuk Anda', reply: 'Balas ke {name}…', active: 'Aktif sekarang', message: 'Kirim pesan…', dm: ['udah lihat story-ku??', 'yang di dermaga'] },
  },
  zh: {
    hero: 'Instagram，<br>由你做主。',
    feats: ['隐藏信息流和 Reels', '匿名看快拍', '设置每日上限', '原图画质保存'],
    trust: ['免费', '开源', '无需账号', '无追踪'],
    hide: {
      title: '隐藏信息流，<br>私信照常用。',
      goneLabel: '隐藏',
      gone: ['信息流', 'Reels', '探索', '推荐', '快拍栏'],
      keptLabel: '保留',
      kept: ['私信', '搜索', '主页'],
    },
    ghost: {
      title: '匿名看快拍，<br>读私信不显示“已读”。',
      sub: '{ghost}会在快拍浏览记录、已读回执和“正在输入…”离开浏览器之前将其拦截。',
      viewer: '不在浏览者名单中',
      seen: '已看 — <s>已读</s> 从未发送',
    },
    save: {
      title: '快拍、Reels、照片，<br>原图画质一键保存。',
      sub: '一键保存完整分辨率的文件。整条快拍一次保存，头像不裁剪，音频导出为 MP3。',
      note: '完整分辨率，而非缩小的副本',
    },
    time: {
      title: '看清你的时间，<br>自己划定界线。',
      sub: '只在你的设备上、只在你真正在看时计时。再看五分钟，永远只需一次点击。',
      note: '角落的时钟会变红',
    },
    ig: { suggested: '为你推荐', reply: '回复 {name}…', active: '在线', message: '发消息…', dm: ['看到我的快拍了吗？？', '码头那条'] },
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
      while (el.getBoundingClientRect().height > max && size > 12) {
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

const lockup = (size, nameSize, small = false) =>
  `<div class="lockup${small ? ' small' : ''}">${MARK(size)}<span class="name" style="font-size:${nameSize}px">IGFocus</span></div>`;

const masthead = `<div class="abs" style="${at(80, 50)}">${lockup(34, 21, true)}</div>`;

const glyph = (name) => `<span class="glyph">${G[name]}</span>`;

const chip = (name, label) => `<p class="chip">${glyph(name)}<span>${label}</span></p>`;

const tag = (text, kind) => `<span class="tag ${kind}">${kind === 'gone' ? G.minus : G.check}<span>${text}</span></span>`;

const trust = (items) => `<div class="trust">${items.map((item) => `<span>${item}</span>`).join('')}</div>`;

/* A callout. Drawn as an annotation — a dot, a warm hairline, dark glass — so it never reads as a button. */
const note = (text, style, tone = '') => `<span class="note ${tone}" style="${style}"><i></i><span>${text}</span></span>`;

/* The four corner brackets of the mark, around whatever this picture is about. */
const focus = (inner, { gap = 20, arm = 48, w = 5, r = 18 } = {}) =>
  `<div class="focal">${inner}<div class="focus" style="--g:${gap}px;--arm:${arm}px;--w:${w}px;--r:${r}px"><i></i><i></i><i></i><i></i></div></div>`;

const scrim = '<div class="scrim"></div>';
const aura = (x, y, w, h, tone = '') => `<div class="aura ${tone}" style="${at(x, y)}width:${w}px;height:${h}px"></div>`;

/* Instagram, out of focus: whatever is passed in, blurred into light behind the words. */
const blurred = (inner, { x = 0, y = 0, blur = 10, opacity = 0.5, grey = false } = {}) =>
  `<div class="field" style="${at(x, y)}filter:blur(${blur}px) saturate(${grey ? 0 : 1.25});opacity:${opacity}">${inner}</div>`;

const MOSAIC = ['', 'sea', 'dawn', 'violet', 'sea', '', 'dawn', 'violet', '', 'sea', 'dawn', '', 'sea', 'violet', '', 'dawn', 'sea', ''];
const mosaic = () => `<div class="mosaic">${MOSAIC.map((kind) => `<div class="m">${art(kind)}</div>`).join('')}</div>`;

const POPUP_W = 400;

/*
 * The panel from its header to the end of its four modes, as large as fits
 * in a box `height` tall — the crop point is measured per language, since a
 * hint that wraps in German makes the list longer than in English.
 */
const panelToModes = (lang, height, maxScale) => {
  const visible = MEASURED[`${lang}/modes`];
  const scale = Math.min(maxScale, height / visible);
  return { html: popup({ lang, query: 'preset=all&tall=1', scale, height: 1000, visible }), height: visible * scale };
};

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
const sectionCrop = ({ lang, preset, section, scale = 1 }) => {
  const height = MEASURED[`${lang}/${preset}/${section}`];
  return `
  <div class="crop" style="width:${CARD_W * scale}px;height:${height * scale}px;border-radius:${12 * scale}px">
    <div style="transform:scale(${scale});transform-origin:0 0;width:${CARD_W}px;height:${height}px;overflow:hidden">
      <iframe src="./popup-real.html?lang=${lang}&preset=${preset}&only=${section}" width="${CARD_W}" height="${height}"></iframe>
    </div>
  </div>`;
};

/* A dusk, drawn: sky, a sun, two hills. Stands in for a photo without pretending to be one. */
const HILLS = `<svg viewBox="0 0 300 120" preserveAspectRatio="none">
  <path d="M0 78C40 60 70 52 110 62s70 30 110 16 55-30 80-28V120H0Z" fill="#2a2140" opacity="0.92"/>
  <path d="M0 96c50-18 90-6 130 6s80 4 110-10 45-6 60-2V120H0Z" fill="#171226"/>
</svg>`;
function art(kind = '') {
  return `<div class="art ${kind}">${HILLS}</div>`;
}

const story = ({ w, h, segs, on, name, ago, pill, L }) => `
  <div class="story" style="width:${w}px;height:${h}px">
    ${art()}
    <div class="shade"></div>
    <div class="segs">${'<i class="on"></i>'.repeat(on)}${'<i></i>'.repeat(segs - on)}</div>
    <div class="story-head"><span class="ring"><i></i></span><span>${name}</span><span class="ago">${ago}</span></div>
    <div class="story-foot"><span class="reply">${fmt(L.ig.reply, { name })}</span>${I.heart}${I.send}</div>
    ${pill ? `<span class="pill" style="bottom:76px">${pill}</span>` : ''}
  </div>`;

const saveBar = (label) => `
  <div class="bar" style="top:14px;inset-inline-end:14px">
    <span class="btn wide"><i>${I.save}</i><span>${label}</span></span>
    <span class="btn"><i>${I.music}</i></span>
  </div>`;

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

const post = ({ suggested = '', kind = '', height = 128 } = {}) => `
  <div class="post">
    <div class="p-head"><span class="ava"></span><span class="line"></span><span class="line time"></span></div>
    <div class="p-img" style="height:${height}px">${art(kind)}${suggested ? `<span class="sug-tag">${suggested}</span>` : ''}</div>
    <div class="p-acts">${I.heart}${I.comment}${I.send}${I.bookmark}</div>
    <div class="p-text"><span class="line" style="width:64px;background:#262626;opacity:.8"></span><span class="line" style="width:78%"></span><span class="line" style="width:52%"></span></div>
  </div>`;

const suggestions = `
  <div class="sug-head"><span class="line"></span><span class="line"></span></div>
  ${'<div class="sug"><span class="ava"></span><span class="line"></span><span class="line"></span></div>'.repeat(5)}`;

const me = '<div class="me"><span class="ava"></span><span><span class="line"></span><span class="line"></span></span><span class="sw"></span></div>';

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

/*
 * Instagram's home page as a wireframe, as it comes: the Stories tray, a
 * post, a suggested post, the suggestions down the side, Explore and Reels in
 * the rail, and the red badges.
 */
const IG_W = 860;
const igHome = ({ w, h, L }) => `
  <div class="ig" style="width:${IG_W}px;height:${Math.round((h * IG_W) / w)}px;zoom:${(w / IG_W).toFixed(4)}">
    <aside class="ig-nav">
      <span class="ig-word"></span>
      <ul>
        ${navItem(I.home, 44, 'on')}
        ${navItem(I.search, 50)}
        ${navItem(I.compass, 56)}
        ${navItem(I.reels, 40)}
        ${navItem(I.message, 66, '', '<em>3</em>')}
        ${navItem(I.heart, 82, '', '<em class="dot"></em>')}
        ${navItem(I.plus, 48)}
        <li><span class="ava"></span><b style="width:46px"></b></li>
      </ul>
    </aside>
    <main class="ig-main">${tray}<div style="width:392px;margin:0 auto">${post()}${post({ suggested: L.ig.suggested, kind: 'sea' })}${post({ kind: 'dawn' })}</div></main>
    <aside class="ig-rail">${me}${suggestions}</aside>
  </div>`;

/* The daily-limit curtain over the page, with the clock in the corner, as focus.content.ts draws both. */
const curtain = ({ w, h, lang, L }) => {
  const P = PRODUCT.pageCopy(lang);
  const limit = PRODUCT.formatDuration(30 * 60_000, lang);
  const spent = PRODUCT.formatDuration(31 * 60_000, lang);
  return `
  <div class="ig" style="width:${IG_W}px;height:${Math.round((h * IG_W) / w)}px;zoom:${(w / IG_W).toFixed(4)}">
    <aside class="ig-nav">
      <span class="ig-word"></span>
      <ul>
        ${navItem(I.home, 44, 'on')}${navItem(I.search, 50)}${navItem(I.compass, 56)}${navItem(I.reels, 40)}
        ${navItem(I.message, 66, '', '<em>3</em>')}${navItem(I.heart, 82)}${navItem(I.plus, 48)}
        <li><span class="ava"></span><b style="width:46px"></b></li>
      </ul>
    </aside>
    <main class="ig-main">${tray}<div style="width:392px;margin:0 auto">${post({ kind: 'dawn' })}${post({ suggested: L.ig.suggested, kind: 'sea' })}</div></main>
    <aside class="ig-rail">${me}${suggestions}</aside>
    <div class="veil">
      <div class="panel">
        <div class="pmark">${MARK_STROKE}</div>
        <h2>${PRODUCT.fill(P.title, { limit })}</h2>
        <p>${P.body}</p>
        <p class="spent">${PRODUCT.fill(P.spent, { time: spent })}</p>
        <div class="prow"><span class="pbtn primary">${P.more}</span><span class="pbtn">${P.leave}</span></div>
      </div>
    </div>
    <span class="clock">${spent}</span>
  </div>`;
};

const reelCard = (lang, L) => `
  <div class="card reel">
    <div class="p-head"><span class="ava"></span><span class="line" style="width:96px;height:9px"></span><span class="line time" style="width:22px"></span></div>
    <div class="p-img">${art('sea')}${saveBar(PRODUCT.mediaSay(lang, 'mediaSave'))}</div>
    <div class="p-acts">${I.heart}${I.comment}${I.send}${I.bookmark}</div>
    <div class="p-text" style="padding-top:2px"><span class="line" style="width:74px;background:#262626;opacity:.8"></span><span class="line" style="width:70%"></span></div>
  </div>`;

const profileCard = (lang) => `
  <div class="card profile">
    <div class="big"><span class="fill">${art('dawn')}</span>
      <div class="bar" style="left:50%;bottom:-22px;transform:translateX(-50%)">
        <span class="btn wide"><i>${I.eye}</i><span>${PRODUCT.mediaSay(lang, 'mediaAvatarView')}</span></span>
        <span class="btn"><i>${I.save}</i></span>
      </div>
    </div>
    <b>studio.vale</b>
    <div class="stats"><span class="line" style="width:52px"></span><span class="line" style="width:64px"></span><span class="line" style="width:58px"></span></div>
  </div>`;

/* Four rows of the panel with the words taken out: a glyph, two bars, a switch. */
const mini = () => `
  <div class="mini">
    ${MODE_GLYPHS.map((name) => `<div class="r">${glyph(name)}<span class="bars"><i></i><i></i></span><span class="sw"></span></div>`).join('')}
  </div>`;

// ---------------------------------------------------------------------------
// The pictures
// ---------------------------------------------------------------------------

function shotsFor(lang) {
  const L = COPY[lang];
  const S = (key, fallback) => PRODUCT.tr(lang, key, fallback);
  const Q = PRODUCT.quietCopy(lang);
  const ghostName = S('section.privacy', 'Ghost Mode');
  const hero = panelToModes(lang, 716, 1.06);

  return [
    /*
     * 01 — the hook. The panel, sharp, in the brackets; a busy feed behind
     * it, out of focus; the promise and the four things it keeps, one per
     * mode, in type that reads at the size the store shows it.
     */
    {
      file: 'chrome-screenshot-01.png',
      body: `<div class="stage">
        ${blurred(igHome({ w: 1500, h: 940, L }), { x: 380, y: -70, blur: 8, opacity: 0.5 })}
        ${scrim}
        ${aura(640, 20, 780, 780)}
        <div class="abs" style="${at(80, 84)}width:620px">
          ${lockup(60, 36)}
          <h1 style="margin-top:42px;font-size:86px" data-fit="200">${L.hero}</h1>
          <div class="feats" style="margin-top:50px">
            ${MODE_GLYPHS.map((name, i) => `<div class="feat">${glyph(name)}<span>${L.feats[i]}</span></div>`).join('')}
          </div>
        </div>
        <div class="abs" style="${at(80, 690)}max-width:620px">${trust(L.trust)}</div>
        <div class="abs" style="${at(760, Math.round((800 - hero.height) / 2))}">${focus(hero.html, { gap: 18 })}</div>
      </div>`,
    },
    /*
     * 02 — Hide. Instagram's home page as it comes, blurred behind; in
     * focus, the note that stands where the feed was once it is hidden. What
     * goes and what stays, as two rows of labels rather than a paragraph.
     */
    {
      file: 'chrome-screenshot-02.png',
      body: `<div class="stage">
        ${blurred(igHome({ w: 1300, h: 860, L }), { x: 470, y: -30, blur: 9, opacity: 0.55 })}
        ${scrim}
        ${aura(620, 90, 700, 640)}
        ${masthead}
        <div class="abs" style="${at(80, 136)}width:540px">
          ${chip('hide', S('section.hide', 'Hide'))}
          <h1 style="font-size:66px" data-fit="150">${L.hide.title}</h1>
          <div class="tagrow"><p class="taglabel">${L.hide.goneLabel}</p><div class="tags">${L.hide.gone.map((text) => tag(text, 'gone')).join('')}</div></div>
          <div class="tagrow"><p class="taglabel">${L.hide.keptLabel}</p><div class="tags">${L.hide.kept.map((text) => tag(text, 'kept')).join('')}</div></div>
        </div>
        <div class="abs" style="${at(686, 206)}">${focus(`<div style="zoom:1.3">${quietNote(Q)}</div>`, { gap: 22 })}</div>
      </div>`,
    },
    /*
     * 03 — Ghost Mode. The story, sharp — watched, and not in the viewer
     * list. The DM behind it, read without "Seen". Under the words, the
     * panel's own line for what Ghost Mode stopped this week.
     */
    {
      file: 'chrome-screenshot-03.png',
      body: `<div class="stage">
        ${blurred(mosaic(), { x: -220, y: -300, blur: 22, opacity: 0.6 })}
        ${scrim}
        ${aura(700, 60, 640, 700)}
        ${masthead}
        <div class="abs" style="${at(80, 136)}width:600px">
          ${chip('ghost', ghostName)}
          <h1 style="font-size:54px" data-fit="124">${L.ghost.title}</h1>
          <p class="sub" style="max-width:500px" data-fit="112">${fmt(L.ghost.sub, { ghost: ghostName })}</p>
        </div>
        <div class="abs" style="${at(80, 470)}">${sectionCrop({ lang, preset: 'ghost', section: 'tile-ghost', scale: 1.1 })}</div>
        <div class="abs" style="${at(530, 470)}">${dm(400, L)}${note(L.ghost.seen, `${at(-18, -26)}max-width:350px;white-space:normal`, 'warn')}</div>
        <div class="abs" style="${at(904, 136)}">
          ${focus(story({ w: 290, h: 540, segs: 6, on: 2, name: 'studio.vale', ago: '2h', L }))}
          ${note(L.ghost.viewer, 'left:50%;top:-76px;transform:translateX(-50%)')}
        </div>
      </div>`,
    },
    /*
     * 04 — Save. The save bar on a post, in focus; the "Save all" pill in
     * the story viewer; the profile picture's own pair. The three controls
     * the save switches add, each where it appears.
     */
    {
      file: 'chrome-screenshot-04.png',
      body: `<div class="stage">
        ${blurred(mosaic(), { x: -160, y: -340, blur: 24, opacity: 0.55 })}
        ${scrim}
        ${aura(360, 200, 760, 640)}
        ${masthead}
        <div class="abs" style="${at(80, 116)}width:660px">
          ${chip('save', S('section.save', 'Save'))}
          <h1 style="font-size:56px" data-fit="118">${L.save.title}</h1>
        </div>
        <p class="abs sub" style="${at(790, 176)}width:420px;margin:0;font-size:22px" data-fit="120">${L.save.sub}</p>
        <div class="abs" style="${at(96, 352)}">${story({ w: 236, h: 420, segs: 12, on: 4, name: 'studio.vale', ago: '5h', pill: PRODUCT.mediaSay(lang, 'mediaBatchAll', { n: 12 }), L })}</div>
        <div class="abs" style="${at(396, 334)}">
          ${focus(reelCard(lang, L), { gap: 18 })}
          ${note(L.save.note, `${at(96, 136)}max-width:400px;white-space:normal`)}
        </div>
        <div class="abs" style="${at(908, 392)}">${profileCard(lang)}</div>
      </div>`,
    },
    /*
     * 05 — Screen time. The panel's own Screen time card, in focus: the
     * week as a chart, today against the line. Behind it, the curtain that
     * goes up at the limit and the clock in the corner, as the page shows
     * them.
     */
    {
      file: 'chrome-screenshot-05.png',
      body: `<div class="stage">
        ${blurred(igHome({ w: 1300, h: 860, L }), { x: 470, y: -30, blur: 12, opacity: 0.4, grey: true })}
        ${scrim}
        ${aura(700, 160, 660, 640)}
        ${masthead}
        <div class="abs" style="${at(80, 136)}width:476px">
          ${chip('time', S('section.focus', 'Screen time'))}
          <h1 style="font-size:58px" data-fit="136">${L.time.title}</h1>
          <p class="sub" data-fit="150">${L.time.sub}</p>
        </div>
        <div class="abs" style="${at(80, 716)}max-width:760px">${trust(L.trust)}</div>
        <div class="abs" style="${at(600, 56)}">${curtain({ w: 600, h: 410, lang, L })}</div>
        ${note(L.time.note, `position:absolute;z-index:6;${at(604, 490)}max-width:262px;white-space:normal`, 'warn')}
        <div class="abs" style="${at(884, 372)}">${focus(sectionCrop({ lang, preset: 'focus', section: 'focus', scale: 0.96 }), { gap: 15, arm: 40 })}</div>
      </div>`,
    },
  ];
}

/*
 * The small tile is what the store's search results show, at about 275
 * pixels wide, beside the name and the summary — so it carries no sentence
 * the listing does not already say. The mark, the name, four words, and the
 * panel's four rows with the words taken out, in the brackets. It is not
 * localized by the store, so it holds as few words as it can.
 */
const TILE = `<div class="stage">
  ${aura(150, -150, 460, 460)}
  ${aura(-140, 110, 380, 340, 'warm')}
  <div class="abs" style="${at(34, 38)}">
    ${MARK(78)}
    <p class="tname">IGFocus</p>
    <p class="ttag">Instagram,<br>on your terms.</p>
  </div>
  <div class="abs" style="${at(250, 42)}">${focus(mini(), { gap: 10, arm: 22, w: 3, r: 9 })}</div>
</div>`;

function tiles() {
  const L = COPY.en;
  const marquee = panelToModes('en', 476, 1);
  return [
    { file: 'chrome-small-promo.png', size: [440, 280], body: TILE },
    // The same tile at three times the pixels, for anywhere outside the store.
    { file: 'chrome-small-promo@3x.png', size: [440, 280], dpr: 3, body: TILE },
    {
      file: 'chrome-marquee.png',
      size: [1400, 560],
      body: `<div class="stage">
        ${blurred(igHome({ w: 1300, h: 820, L }), { x: 560, y: -60, blur: 8, opacity: 0.5 })}
        ${scrim}
        ${aura(760, -80, 720, 720)}
        <div class="abs" style="${at(96, 72)}width:640px">
          ${lockup(52, 30)}
          <h1 style="margin-top:32px;font-size:74px">${L.hero}</h1>
          <div class="feats" style="margin-top:34px">
            ${MODE_GLYPHS.map((name, i) => `<div class="feat">${glyph(name)}<span>${L.feats[i]}</span></div>`).join('')}
          </div>
        </div>
        <div class="abs" style="${at(930, Math.round((560 - marquee.height) / 2))}">${focus(marquee.html, { gap: 14, arm: 36 })}</div>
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
    for (const [preset, section] of [['ghost', 'tile-ghost'], ['focus', 'focus']]) {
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
