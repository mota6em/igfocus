# IGFocus

Instagram, on your terms. A Manifest V3 extension that strips the feed, Reels,
Stories, vanity metrics and more out of instagram.com, from a settings popup.

## Running it

Requires **Node 20.12+** (`wxt` uses `util.styleText`). An `.nvmrc` is included.

```bash
nvm use          # 20.19.4
npm install
npm run dev      # launches Chrome with the extension loaded, with HMR
npm run build    # production build → .output/chrome-mv3
npm run zip      # packaged for the Web Store
npm run compile  # typecheck
npm run check:ghost  # assert Ghost Mode's patterns against real request shapes
```

To load a production build by hand: `chrome://extensions` → Developer mode →
Load unpacked → `.output/chrome-mv3`.

Firefox builds work too (`npm run dev:firefox`, `npm run build:firefox`), though
the content-script selectors have only been written against Chrome.

## Layout

```
entrypoints/
  popup/            React popup — App.tsx is the only stateful component
  content/          index.ts applies classes to <html>; style.css does the hiding
  ghost.content.ts  Ghost Mode's interceptor, running in the page's own world
  background.ts     opens the popup, and owns Ghost Mode's network rules
src/
  config/
    features.ts     every toggle in the product, as data
    ghost.ts        what Ghost Mode blocks, as data
    presets.ts      Minimal / Light Focus / Ghost / Performance Saver
  components/       popup UI
  lib/
    storage.ts      chrome.storage.sync items, shared by popup and content script
    i18n.ts         twelve languages, flat key/value per language
tools/
  gen-icons.mjs     rasterizes the logo to public/icon/*.png
  check-ghost.mjs   asserts Ghost Mode's patterns against real request shapes
```

## Adding a feature

Two edits, no layout code:

1. Append an entry to `FEATURES` in `src/config/features.ts`.
2. Add a rule in `entrypoints/content/style.css` keyed on
   `html.igf-on.igf-<yourFeatureId>`.

The popup renders itself from that array — the row, the category grouping, the
active-count badge, the search index and the reset behaviour all follow. If the
feature can't be expressed as a selector (it needs text matching, or has to
strip an attribute), add a marker pass in `entrypoints/content/index.ts` that
tags elements with an `igf-*` class and key your CSS off that instead.

`type: 'toggle' | 'select' | 'color'` are supported; a new control type means
one more branch in `src/components/FeatureRow.tsx`.

Translations live in `src/lib/i18n.ts` as one flat dictionary per language,
keyed `feature.<id>`, `category.<id>`, `preset.<id>` and `ui.*`. Every miss
falls back to English rather than showing a raw key, so a new feature renders
in all twelve languages the moment it's added and can be translated later.
Adding a language means one dictionary plus one row in `LANGUAGES` — set
`dir: 'rtl'` and the popup mirrors itself.

The icon is generated, not drawn by hand: edit `src/components/Logo.tsx`, mirror
the change in `tools/gen-icons.mjs`, and run `node tools/gen-icons.mjs`.

## How the content script works

MV3 service workers and content scripts are both killed when idle, so nothing is
held in memory between events — state lives in `chrome.storage.sync` and is
re-read on wake, and both entrypoints `watch` the same keys so the popup and the
page stay in sync without any messaging.

Everything the extension does is expressed as a class on `<html>` plus two CSS
custom properties, gated behind `html.igf-on`. Turning the extension off is a
single class removal rather than a teardown pass. Instagram is a client-rendered
SPA, so a `MutationObserver` plus patched `pushState`/`replaceState` re-apply
page-scoped rules on in-app navigation.

Two details make toggles apply instantly and reversibly:

- The mutation pass is debounced with `setTimeout`, not `requestAnimationFrame`.
  rAF is throttled to a standstill in a background tab, which is exactly where
  the Instagram tab sits while you're changing settings in the popup.
- Media blocking parks the original `src`/`srcset` on the element instead of
  discarding it, so turning the toggle back off restores the media in place. The
  one exception is video: Instagram streams through MSE, and a `blob:` URL dies
  with its `MediaSource`, so un-blocking video reloads the tab.

The extension also injects a row into Instagram's own sidebar, under the profile
item. A content script can't open the toolbar popup itself, so it messages the
background, which calls `action.openPopup()` (Chrome 127+) and falls back to
opening `popup.html` in a small window.

## Ghost Mode

Every other feature in IGFocus changes what you see. Ghost Mode changes what
Instagram is told: story views, DM read receipts, typing indicators and live
join notifications never leave the browser. It ships off, and the four signals
under it are refinements — they do nothing until the master switch is on.

Instagram reports activity over three transports, so Ghost Mode has three
blockers, all driven from one definition in `src/config/ghost.ts`:

- **`declarativeNetRequest`** dynamic rules, rebuilt in the background whenever
  the settings change, for the plain REST receipts (`/api/v1/stories/reel/seen`,
  `/api/v1/direct_v2/threads/*/items/*/seen`, and so on). Rules live in the
  browser rather than in the service worker, which is what makes them survive
  the worker being killed. Rule ids are derived from each signal's position, so
  a toggle always owns the same ids and a stale rule can't outlive it.
- **A page-world interceptor** (`entrypoints/ghost.content.ts`, `world: "MAIN"`)
  patching `fetch`, `XMLHttpRequest`, `navigator.sendBeacon` and
  `WebSocket.prototype.send`. This exists because Instagram batches unrelated
  work through `/api/graphql`: a "mark this thread read" mutation travels down
  the same URL as the query that fetched the messages, so blocking the URL would
  break the inbox and only the payload can tell them apart. A content script in
  the isolated world gets its own `fetch`, not Instagram's — hence `MAIN`.
- **Frame filtering** on the realtime socket, since the typing beacon rides
  Instagram's MQTT-over-WebSocket connection far more often than HTTP. The
  connection stays open and single frames are dropped; binary frames are passed
  through untouched, because guessing at a compressed MQTT payload risks cutting
  a real message.

The page world can't read `chrome.storage`, so the isolated content script posts
the armed signal list across with `window.postMessage`. The two scripts start in
no particular order, so the page-world half announces itself and the other side
replies — and until it hears anything, it blocks nothing.

Everything is written to fail open. A receipt that slips through is a privacy
miss; a pattern greedy enough to swallow the request that *sends* a message is a
broken inbox, and that failure is silent. `npm run check:ghost` asserts both
halves of that against a table of real request shapes — the second half of the
table is ordinary traffic that must go through untouched.

Blocked requests are answered locally with `{"status":"ok"}` rather than failing,
so Instagram's own retry logic stays quiet.

### Ghost Mode caveats

- **Blocking a receipt is not the same as being invisible.** Instagram can
  reconstruct a view server-side whenever the client had to fetch the media, and
  what its endpoints are called changes without notice. Treat this as best
  effort, not a guarantee, and re-run `npm run check:ghost` after any Instagram
  change that makes it look like receipts are getting through.
- Read receipts are reciprocal by design. Blocking yours does not stop you
  seeing other people's.
- Blocking live viewer heartbeats can stop the viewer count and comment stream
  updating, which is why that one is marked experimental.
- Automating around Instagram's client behaviour is very likely against its
  terms of use. That's a decision for whoever installs this.

### A caveat worth knowing

Instagram's class names are generated and rotate without notice, so the selectors
in `style.css` lean on structure (`article`, `main`, `nav`), ARIA attributes and
hrefs — the most stable hooks available, but not stable ones. Anything that can
only be identified by its visible text ("Suggested for you") or by shape (story
rings are `<canvas>` elements) is tagged with an `igf-*` class by a marker pass
in JS first. Expect individual selectors to need maintenance after Instagram
redesigns; the class-per-feature structure is meant to make that a one-line fix.

## Accessibility

Every toggle is a `role="switch"` with `aria-checked` and an explicit
`aria-labelledby`; info tooltips are wired through `aria-describedby` and open on
focus as well as hover. Category cards are `aria-expanded`/`aria-controls`
disclosure buttons. Focus rings are visible on every interactive element, colors
meet WCAG AA in both themes, and all motion is 150–200ms ease-out behind a
`prefers-reduced-motion` guard.

## Not in this pass

Feature descriptions are English-only in the tooltip; labels, categories, presets
and all popup chrome are translated. The selectors have been written against
Instagram's current DOM and exercised against a fixture that mimics it, but not
verified against a live logged-in session — see the caveat above. The same is
true of Ghost Mode: its patterns are asserted against recorded request shapes by
`npm run check:ghost`, not against live traffic from a logged-in account.
