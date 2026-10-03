<h1 align="center">IGFocus</h1>

<p align="center"><strong>Instagram, on your terms.</strong></p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-7C3AED">
  <img alt="Chrome &amp; Firefox" src="https://img.shields.io/badge/Chrome%20%26%20Firefox-supported-7C3AED">
  <img alt="39 features" src="https://img.shields.io/badge/features-39-7C3AED">
  <img alt="12 languages" src="https://img.shields.io/badge/languages-12-7C3AED">
  <img alt="No tracking" src="https://img.shields.io/badge/telemetry-none-16A34A">
</p>

Instagram is built to keep you there. IGFocus takes it apart from the inside: a
Manifest V3 extension that strips the feed, Reels, Stories, Explore, comments
and vanity metrics out of instagram.com — each one a switch in a popup, none of
them permanent, all of them yours.

**Keep the parts you actually use. Delete the rest.**

### The popup, top to bottom

One column, four hundred pixels wide. Under the master switch, a slim **Today**
bar: the streak (🔥, days in a row with IGFocus at work), the week in one line
— *3h 46m this week · 44% less than last week*, or *214 hidden · 41 “Seen”
blocked* without the timer — and **Pause 15 min**. Then the four **modes** as
tiles — Quiet, Ghost, Time and Save — one tap each, combinable. A tile that is
off says what it would do; a tile that is on lights up in Instagram's colours
and shows what it did today, counting up as the popup opens: *128 hidden
today*, *14 “Seen” blocked today*, *21m of 30m today*, *3 saved today*.
Under them, **Achievements**: fifteen of them, from the first thing hidden to a
thirty-day run, the next one with its progress bar, and confetti when one
lands. Then every setting under six headings, shut until asked for, the
founders' row, and the footer.

### The first minute

Installing opens IGFocus's own page — inside the extension, so it can switch
things on — asking what you want from Instagram: watch stories unseen, save
photos and stories, hide Reels and suggestions, track screen time. One click
turns on every mode picked, asking for the downloads permission inside that
same click when Save is one of them, and the next screen shows how to pin the
icon and opens Instagram.

Anyone who skipped that and opens Instagram with nothing on gets the same four
goals in a card in the corner of the page — on any page but a chat, a story or
a login. Turning something on, "not now" or the close button answers it for
good, and switching anything on from the popup answers it too.

### Making the invisible visible

Most of what IGFocus does leaves nothing behind to see, so it says so:

- **A live counter** on the toolbar icon and beside IGFocus's row in
  Instagram's own menu: what was stopped on that tab — things hidden plus
  “Seen” receipts — the way an ad blocker counts ads. The menu's copy works
  even when the icon is not pinned, and the popup says how to pin it when it
  is not.
- **Notes on the page**: a small note in the corner when Ghost Mode stops a
  story view or a “Seen” — once per stretch of watching or chatting, not once
  per receipt — one when an achievement unlocks, the streak on the first visit
  of a day, and once a week your week in numbers. Typing indicators are
  counted, never announced. Notes and the first-visit card sit above
  Instagram's bottom bar in its narrow layout.
- Both are switches under *Look & feel → Notes & counters*.

The one request for a store review comes at a high point — two days in and
four achievements unlocked — or a week in, whichever is first, and never
twice.

A pause is a quarter of an hour of Instagram exactly as Instagram made it: the
hiding comes off and goes back by itself. Ghost Mode and the timer carry on
through it, because those are not what somebody pausing wants back. Where a
switch hides a whole page — the feed, Explore, Reels — a short card stands in
its place saying what is hidden and that they chose it, with a link to their
messages, the same pause, and a way to the settings. Nothing ever looks broken.

### Why people install it

- **Know what it costs you, and cap it.** IGFocus counts the minutes you
  actually spend on Instagram — only while the tab is in front of you — draws
  the week as a chart, and hands you a daily limit with three ways to enforce
  it, from a red clock to a card over the page. Five more minutes is always one
  click away; this is a line, not a lock.
- **Kill the infinite scroll, keep your DMs.** Disable the feed, Explore and
  Reels while messages, search and profiles keep working exactly as before. Or
  land straight in your inbox and never see a timeline at all.
- **Ghost Mode.** Read DMs without sending "Seen". Watch stories without
  joining the viewer list. No typing dots, no live-join notification. It blocks
  the receipts across all four transports Instagram uses — including the
  SharedWorker that quietly sends the second copy.
- **Turn the dopamine off.** Hide like and follower counts, drain the color out
  of the whole site, square every corner, swap the typeface, pick your own
  accent.
- **Faster, lighter Instagram.** Block videos, block images, or both.
- **Four modes, one tap each.** Quiet · Ghost · Time · Save — they stack, and
  every switch behind them is still yours.
- **Twelve languages**, right-to-left included.
- **Nothing leaves your browser.** No analytics, no accounts, no servers, no
  ads. Settings live in your own browser profile. The whole thing is readable in
  an afternoon, and you're reading it now.

### The founders wall

There are three numbered seats in one quiet row at the bottom of the popup,
and everyone who opens IGFocus sees who is in them. Two are open. Any amount takes one —
**[PayPal](https://paypal.me/mota6em)**, **[Revolut](https://revolut.me/mota6em)**
or **[Ko-fi](https://ko-fi.com/mota6em)**, all `@mota6em` — and the Instagram
`@handle` in the payment note is the whole application. The seat is yours in the
next release. 👑

The rules are short enough to be trusted: seats are ranked by the total given,
payments add up, a tie keeps whoever got there first, and once the wall is full
getting on means beating its last seat — the sheet behind **Claim your seat**
says what that is, and what the crown is at. Every seat links to its owner's
own Instagram profile, the wall says which version it was drawn for, and the
list it is drawn from is [a public file](src/config/support.ts).

The extension itself is free and always will be. Nothing is behind the wall; it
is a wall, not a gate.

## Running it

Requires **Node 20.12+** (`wxt` uses `util.styleText`). An `.nvmrc` is included.

```bash
nvm use          # 20.19.4
npm install
npm run dev      # launches Chrome with the extension loaded, with HMR
npm run build    # production build → .output/chrome-mv3
npm run zip      # packaged for the Web Store
npm run compile  # typecheck
npm run check:ghost          # assert Ghost Mode's patterns against real request shapes
npm run check:ghost:runtime  # run the interceptor itself, in a stand-in page and worker
```

To load a production build by hand: `chrome://extensions` → Developer mode →
Load unpacked → `.output/chrome-mv3`.

Firefox builds work too (`npm run dev:firefox`, `npm run build:firefox`), though
the content-script selectors have only been written against Chrome.

## Layout

```
entrypoints/
  popup/            React popup — App.tsx is the only stateful component
  onboarding/       the page installing opens: pick goals, pin, open Instagram
  mp3-encoder.ts    LAME, loaded by the save bar only when audio is extracted
  content/          index.ts applies classes to <html>, honours the pause and
                    puts the card where a hidden page was; style.css does the hiding
  ghost.content.ts  Ghost Mode's interceptor, running in the page's own world
  focus.content.ts  the screen-time ticker, the clock in the corner, the curtain
  autolike.content.ts  the Story Auto-Liker: timing, the heart, the click
  unsend.content.ts    the Anti-Unsend logger: watches an open thread, diffs it
  media.content.ts     the response sniffer, in the page's world: media + DMs
  chatexport.content.ts  the export button, and the archive it writes
  mediaui.content.ts   the download bar, the MP3 button, the story pill
  dmdraft.content.ts   types the popup's opening line into the DM it opened
  background.ts     opens the popup, owns Ghost Mode's rules, the like budget
                    and every download
src/
  config/
    features.ts     every toggle in the product, as data
    ghost.ts        what Ghost Mode blocks, as data
    focus.ts        screen-time arithmetic: days, limits, streaks, the lease
    focus-copy.ts   the seven strings the timer puts on Instagram itself
    quiet-copy.ts   what a hidden page says instead of nothing, in twelve languages
    page-copy.ts    the first-visit card and the notes on Instagram
    media-copy.ts   the save bar's words, kept apart from the popup's dictionary
    stats.ts        counters, streaks and the fifteen achievements, pure
    achievement-copy.ts  their names, in twelve languages
    modes.ts        Quiet / Ghost / Time / Save, as layers over the settings
    sections.ts     the six headings the popup groups the categories under
    harvest.ts      the arm/disarm handshake for the page-world sniffer
    autolike.ts     the Auto-Liker's limits and quota arithmetic, pure
    unsend.ts       the unsend diff and the log's own rules, pure
    media.ts        candidate picking, harvesting, file naming, pure
    chat.ts         reading a DM thread out of a response, pure
    support.ts      the founders wall, its seats, and the DM to @getigfocus
  components/       popup UI
  lib/
    storage.ts      chrome.storage items, shared by popup and content scripts
    messages.ts     the content ⇄ background protocol
    mp3.ts          PCM to MP3, over LAME
    archive.ts      the self-contained HTML chat archive, as one function
    i18n.ts         twelve languages, flat key/value per language
tools/
  gen-icons.mjs     rasterizes the logo to public/icon/*.png
  gen-store-assets.mjs
                    the Web Store's screenshots (in twelve languages) and tiles,
                    rendered from the built popup — see store/LISTING.md
  cws-preview.mjs   the live store page with this repo's pictures swapped in
  check-ghost.mjs   asserts Ghost Mode's patterns against real request shapes
  check-ghost-runtime.mjs
                    boots the built interceptor and pushes a receipt down every
                    transport it patches, workers included
  check-autolike.mjs  simulates a week of watching against the like caps
  check-unsend.mjs    drives the unsend diff through a thread's whole life
  check-unsend-ui.mjs boots the logger into a jsdom thread and proves an unsent
                    message comes back in the gap it left
  check-media.mjs     harvests real response shapes; names files; guards saves
  check-media-runtime.mjs
                    boots the built sniffer in a stand-in page and proves it
                    only ever reads
  check-media-ui.mjs  drives the download buttons in a jsdom page
  check-focus.mjs     the screen-time arithmetic: the lease, the streak, a day
  check-focus-ui.mjs  boots the ticker into a jsdom page on a fake clock and
                    raises the curtain
  check-locales.mjs   the store listing, checked before the store checks it
  check-modes.mjs     a mode is a layer: on sets its own keys, off returns them,
                    and a limit already chosen survives Time being switched on
  check-quiet.mjs     boots the content script into a jsdom page: the card stands
                    on exactly the hidden pages, the pause takes the hiding down
                    and nothing else, and everything comes back by itself; the
                    first-visit picker, the counts by kind, the notes
  check-stats.mjs     counters, streaks, achievements and their words
  check-marks.mjs     boots the content script and proves a profile grid is
                    never mistaken for a post, the story tray is found without
                    its rings, and a badge is taken pill and all
  check-support.mjs   what may be shown as a partner's picture, which seat the
                    wall offers next, and every case the DM draft declines
  check-mp3.mjs       encodes real audio and reads the frame headers back
  check-chat.mjs      reads real Direct payloads; proves the archive is inert
  check-archive.mjs   opens a generated archive and uses every control in it
```

`npm run check` runs every one of those, plus `tsc`.

## Adding a feature

Two edits, no layout code:

1. Append an entry to `FEATURES` in `src/config/features.ts`.
2. Add a rule in `entrypoints/content/style.css` keyed on
   `html.igf-on.igf-<yourFeatureId>`.

The popup renders itself from that array — the row, the grouping under its
section (`src/config/sections.ts` says which heading each category sits
under), the on-count badge, the search index and the reset behaviour all
follow. If the
feature can't be expressed as a selector (it needs text matching, or has to
strip an attribute), add a marker pass in `entrypoints/content/index.ts` that
tags elements with an `igf-*` class and key your CSS off that instead.

`type: 'toggle' | 'select' | 'color'` are supported; a new control type means
one more branch in `src/components/FeatureRow.tsx`.

Translations live in `src/lib/i18n.ts` as one flat dictionary per language,
keyed `feature.<id>`, `category.<id>`, `option.<id>.<value>`, `mode.<id>`,
`section.<id>` and `ui.*`. Every miss
falls back to English rather than showing a raw key, so a new feature renders
in all twelve languages the moment it's added and can be translated later.
Adding a language means one dictionary plus one row in `LANGUAGES` — set
`dir: 'rtl'` and the popup mirrors itself.

The icon is generated, not drawn by hand: edit `src/components/Logo.tsx`, mirror
the change in `tools/gen-icons.mjs`, and run `node tools/gen-icons.mjs`. The mark
— the camera outline with an eye, on Instagram's gradient — is also drawn by
`tools/gen-store-assets.mjs` (`MARK`, `MARK_STROKE`) and, as a stroke without its
tile, by `entrypoints/content/index.ts` (`MARK_SVG`) on Instagram itself; the
three move together.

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

Anything a CSS selector can't express — "the story tray", "a comment thread",
"a suggested post" — is found in JS and tagged with an `igf-*` marker class that
the stylesheet then hides. Those marks are **recomputed from scratch on every
pass** rather than added once and trusted. Instagram reuses the same DOM nodes
across in-app navigations, and a `<ul>` that was a comment thread on the feed is
a photo grid on a profile a moment later; the tray's container looks exactly
like the feed's container until the first post renders into it. Recomputing is
what lets a mark move off a node the moment it stops being what it was, and it
is why the pass reads geometry *before* clearing anything — otherwise a hidden
element would flash back into view for a frame on every mutation.

Two of those marks are worth naming, because both were once found by the wrong
thing entirely:

- **The story tray.** It used to be located by its `<canvas>` rings, which is
  the one part of it that has not painted when the first pass runs — and is not
  there at all once this extension has hidden it, which is how "hide the Stories
  section" could leave the bar sitting on the page. The tiles are links to
  `/stories/<account>/` the whole time, so those are the anchor now and the
  canvases are a fallback. The climb up to the container still stops one step
  short of anything holding a post: a tray that swallowed the feed column would
  hide the feed with it.
- **Unread badges.** The number is a leaf; the red pill it is printed on is its
  parent. Tagging only the leaf hid the count and left a bare red dot burning in
  the corner of the icon — most of what the switch is for. The mark climbs onto
  the coloured element around the number, and separately picks up the badge
  Instagram draws with no number in it at all, which a rule matching on digits
  could never have found. Both are scoped to navigation and inbox links and to
  elements small enough to be a badge, so nothing red elsewhere on the page is
  ever caught.

"Disable Stories everywhere" is three things rather than one, because any of
them alone leaves a way in: the rings are hidden, the links under them are made
inert — an invisible ring is still a clickable one — and a capture-phase click
listener catches the openers Instagram wires up in JS, which no selector can
reach. A `/stories/` URL reached some other way still redirects home.

Two details make toggles apply instantly and reversibly:

- The mutation pass is debounced with `setTimeout`, not `requestAnimationFrame`.
  rAF is throttled to a standstill in a background tab, which is exactly where
  the Instagram tab sits while you're changing settings in the popup. The
  delay starts at 16ms and stretches to six times what the last passes cost,
  up to a quarter of a second, so a page that mutates nonstop never spends
  more than a sixth of its time being re-marked.
- Media blocking parks the original `src`/`srcset` on the element instead of
  discarding it, so turning the toggle back off restores the media in place. The
  one exception is video: Instagram streams through MSE, and a `blob:` URL dies
  with its `MediaSource`, so un-blocking video reloads the tab.

The extension also injects a row into Instagram's own sidebar, under the profile
item. A content script can't open the toolbar popup itself, so it messages the
background, which calls `action.openPopup()` (Chrome 127+) and falls back to
opening `popup.html` in a small window.

## Focus & Screen Time

A count of the time you spend here, a line you draw across it, and three ways
to be told you crossed it. It is the only feature in the product that is about
you rather than about Instagram, and the only one that shows you a number.

### What counts as time

A page reports in every ten seconds, and only while all three of these are true:
the tab is visible, the window has focus, and something — a key, the pointer, a
scroll — moved in the last minute. A tab left open on another desktop bills
nothing. A laptop that slept for three hours comes back owing nothing for them.

The decision of what a report is worth belongs to the background worker, not to
the page. It holds one lease at a time (`accrueTick` in `src/config/focus.ts`):
the tab that reports in while holding it is billed the wall time since it last
reported, a tab that takes the lease from another starts from zero, and anything
longer than a tick is discarded rather than counted. Two Instagram tabs
therefore cost one minute a minute, and the total is always short by up to ten
seconds and never long by anything — the only direction an error like this is
allowed to point.

### What it keeps

`local:focusDays`, sixty days of `{ ms, px }` under a `YYYY-MM-DD` key, and
nothing else — enough for the panel to set this week against last
(`compareWeeks`), which is the line under today's minutes. Days are local rather than UTC, so a night spent scrolling belongs
to the night you spent it in. `px` is the distance scrolled, shown in metres
because a number in pixels means nothing to anybody. It is in `local:` storage
deliberately: a synced count would be a count on someone else's machine too, and
there is a "Forget history" button under the chart that takes two clicks and
leaves nothing behind.

### The limit

`nudge` turns the clock in the corner red and changes nothing else. `fade` puts
a fixed overlay over the page with `backdrop-filter: grayscale(1)` and
`pointer-events: none` — Instagram is drained of colour but every button on it
still works. It is an overlay rather than a `filter` on the page because a
filter on `<html>` gives every fixed element on the site a new containing block
and moves half of it. `curtain` puts a card over the page with two ways out on
it: five more minutes, or leave.

Extensions are counted and never refused. A limit you cannot cross is a lock,
and a lock on your own Instagram is a thing people uninstall rather than a thing
that helps them.

### Why the page copy lives apart

`src/config/focus-copy.ts` holds the seven strings the curtain and the clock
use, instead of `src/lib/i18n.ts` where the rest of the copy is. The popup's
dictionary is 130 kB of prose in twelve languages; importing it into a content
script that runs on every Instagram page to say "Five more minutes" cost 130 kB
of parsing per page load. Splitting it took the built content script from 160 kB
to 36 kB. Nothing is duplicated — those keys are used on the page and nowhere
else — and `npm run check:focus` fails if a language goes missing from either
side.

### Tests

`npm run check:focus` is the arithmetic: day boundaries across a month and a
spring-forward, the lease under two tabs trading places, the streak that skips
the days you never opened Instagram without breaking on them, and the
limit-and-snooze state machine. `npm run check:focus:ui` boots the real content
script into a jsdom page on a fake clock and drives it: a background tab bills
nothing, a still one stops, the odometer measures an inner container, the
curtain goes up at the limit, survives the page rebuilding under it, comes down
for five minutes and returns, and everything vanishes the moment the switch is
off.

## Ghost Mode

Every other feature in IGFocus changes what you see. Ghost Mode changes what
Instagram is told: story views, DM read receipts, typing indicators and live
join notifications never leave the browser. It ships off, and the four signals
under it are refinements — they do nothing until the master switch is on.
Switching it on reloads Instagram once, so the inbox's SharedWorker starts
inside the interceptor rather than before it.

Instagram reports activity over four transports, so Ghost Mode has four
blockers, all driven from one definition in `src/config/ghost.ts`:

- **`declarativeNetRequest`** dynamic rules, rebuilt in the background whenever
  the settings change, for the plain REST receipts (`/api/v1/stories/reel/seen`,
  `/api/v1/direct_v2/threads/*/items/*/seen`, and so on) and for the GraphQL
  calls that name themselves in the query string. Rules live in the browser
  rather than in the service worker, which is what makes them survive the worker
  being killed. Rule ids are derived from each signal's position, so a toggle
  always owns the same ids and a stale rule can't outlive it.
- **A page-world interceptor** (`entrypoints/ghost.content.ts`, `world: "MAIN"`)
  patching `fetch`, `XMLHttpRequest`, `navigator.sendBeacon` and
  `WebSocket.prototype.send`. This exists because Instagram batches unrelated
  work through `/api/graphql`: a "mark this thread read" mutation travels down
  the same URL as the query that fetched the messages, so blocking the URL would
  break the inbox and only the payload can tell them apart. A content script in
  the isolated world gets its own `fetch`, not Instagram's — hence `MAIN`. It
  runs in every frame, because a same-origin frame is a way to reach a `fetch`
  that was never patched.
- **Frame filtering** on the realtime socket, since the typing beacon rides
  Instagram's MQTT-over-WebSocket connection far more often than HTTP. The
  connection stays open and single frames are dropped. Those frames are binary,
  so they are scanned as bytes — an MQTT packet carries its topic as plain UTF-8
  ahead of the payload, which is legible even when what follows is compressed. A
  `Blob` can't be read without going async and is passed through.
- **A shim around `Worker` and `SharedWorker`.** A DM read receipt is sent
  twice: once from the page, and once as a confirmation from the SharedWorker
  that backs the inbox. A worker has its own global scope and its own `fetch`,
  so it never saw any of the above — blocking the first call still left "Seen"
  showing. The constructor is wrapped to boot the worker from a blob that
  installs the same interceptor and then loads Instagram's real bundle. A blob
  URL keeps the page's origin, so the worker's cookies and network access are
  unchanged. The cost is that a shimmed `SharedWorker` is keyed to a blob URL
  and no longer shared between tabs, which is why it only happens while a signal
  that needs it is actually armed.

The page world can't read `chrome.storage`, so the isolated content script posts
the armed signal list across with `window.postMessage`, and pushes changes into
already-running workers over a `BroadcastChannel`. The two scripts start in no
particular order, so the page-world half announces itself and the other side
replies — and the other side stays quiet until storage has actually been read,
because answering with the empty defaults would disarm the patches at exactly
the moment they are meant to arm. A request that does beat the settings across
is held for up to 1.5s rather than let through; if nothing ever answers, that
grace period expires once and never again.

Everything is written to fail open. A receipt that slips through is a privacy
miss; a pattern greedy enough to swallow the request that *sends* a message is a
broken inbox, and that failure is silent. Instagram's newer direct stack batches,
so a payload can carry a read receipt and the message you just typed — anything
that looks like a send is never dropped, whatever else is riding along with it.

Two checks cover this. `npm run check:ghost` asserts the patterns against a
table of real request shapes, half of which is ordinary traffic that must go
through untouched. `npm run check:ghost:runtime` builds the interceptor exactly
as production does, minifier and all, drops it into a stand-in page and pushes a
receipt down every transport — then takes the blob it hands to the SharedWorker
and runs *that* in a stand-in worker.

Blocked requests are answered locally with `{"status":"ok"}` rather than failing,
so Instagram's own retry logic stays quiet.

### On the names

Ghost Mode's first release matched DM receipts on a `Direct*` prefix that
Instagram's web client does not use. The mutations are `useIGDMarkThreadAsRead`
`Mutation` and its `…ValidationMutation` twin; story views go out as
`PolarisStoriesV3SeenMutation`. Nothing matched, and because the whole design
fails open, nothing looked wrong. Two things guard against a repeat: the
patterns are shape-based rather than literal, and not one of them uses `\b` —
these names arrive glued into camel case, where every word "boundary" sits
between two word characters and the anchor can never match.

### What it counts

Each receipt the interceptor stops — in the page or in a worker — is reported
to the isolated world as a count and the switch that stopped it
(`GHOST_BLOCKED`: `{ n, kind }`, where `kind` is one of the four signal ids;
no URL, no body, no thread), batched, and handed to the background as
`STATS_ADD`. The background is the only writer of `local:daily` (sixty days of
counts per kind — hidden, story, dm, typing, live, saved, visits) and
`local:totals` (all time), and decides achievements from them in
`src/config/stats.ts`. Reports are capped per message and per batch, so a page
script posting to its own window can inflate a number in the popup and nothing
more. Typing frames are counted but never make a headline number: a “Seen”
receipt is a story view, a read or a live join. `npm run check:ghost:runtime`
asserts that every stopped receipt is reported with its kind and nothing else,
and that the worker's copy reports over the channel.

### Ghost Mode caveats

- **Blocking a receipt is not the same as being invisible.** Instagram can
  reconstruct a view server-side whenever the client had to fetch the media, and
  what its endpoints are called changes without notice. Treat this as best
  effort, not a guarantee, and re-run `npm run check:ghost` after any Instagram
  change that makes it look like receipts are getting through.
- **Turning Ghost Mode on mid-session doesn't reach a worker that already
  started.** Instagram's inbox SharedWorker is booted once; if it was created
  before the signal was armed, it is Instagram's own and stays that way until
  the tab reloads. The page's own copy of the receipt is still blocked.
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

## Interactive chat archive

An export button in any DM writes the thread to a single HTML file: a dark
chat log you can search, filter by person and jump through by day, that opens
offline in any browser and reaches nothing outside itself.

### Where the button is

Floating over the bottom-inline-end corner of the conversation, above the
composer, labelled in words with the number of messages it has.

It began as an icon in the thread header, tucked in beside the call buttons —
which meant it was found by reading the header, and it had to find that row by
matching call glyphs against a regex of the word "call" in a dozen languages.
It was correct, and nobody could see it. The pill is anchored by measuring the
conversation's own inline-end edge rather than the window's, so it stays with
the conversation column and does not drift over the thread list, and it is
lifted clear of the composer row rather than sitting on top of it.

It now appears the moment a thread is open, before the sniffer has seen a
single message, so there is something to find; press it early and it says what
it is waiting for. It lives on `<body>` rather than inside Instagram's tree,
which is one fewer thing React can tear out from under it.

The messages come from the same sniffer the media suite uses — one patch in
front of Instagram's responses rather than two — because Direct's own payloads
carry what the DOM does not: item ids, real timestamps, who sent what, replies,
reactions, and what an attachment was. `src/config/chat.ts` reads them and
nothing else: timestamps are microseconds there and milliseconds everywhere
else, a thread arrives one page at a time as you scroll, and every page is
merged into the copy held in the tab, deduped by message id and kept oldest
first. That merge prefers the copy carrying reactions, since a message is
usually seen before anyone reacts to it.

### The file it writes

`src/lib/archive.ts` is one function: thread in, whole document out. The page
is dark by default with a light toggle, styled as a chat log — day dividers,
grouped runs of bubbles, initials-drawn avatars, reactions, quoted replies,
system lines centred — and it carries a search box with live highlighting and
match stepping, a chip per participant, a jump-to-day list, a JSON button, and
keyboard shortcuts (`/`, Enter, Shift+Enter, Esc, `t`).

Self-contained means self-contained: no stylesheet link, no font host, no CDN,
no images at all. The tests assert that, not the intention.

### Why it cannot run what it archives

Every character in the file came out of someone's messages, so the archive is
built to be inert twice over. The transcript is embedded once, as JSON in a
`<script type="application/json">` block, with `<`, `>`, `&` and the two
Unicode line separators escaped — a message containing `</script>` cannot close
its own tag. And the page's own script builds every node with `createElement`
and `textContent`, never `innerHTML`, including the search highlighter, which
is the one place text gets taken apart and put back together.

`npm run check:chat` renders an archive from a thread whose title, messages,
reactions and replies are all attacks and asserts the parsed document still has
exactly two scripts, no images, and the text intact for the reader.
`npm run check:archive` opens that same archive with scripting on and checks
`window.pwned` is still undefined — including after searching for the markup,
which is when the highlighter handles it.

### Tests

- `npm run check:chat` — timestamps in three units, every `item_type` Direct
  sends (text, like, photo, video, view-once, GIF, voice, link, four kinds of
  share, action logs, placeholders, and a type that doesn't exist yet),
  reactions, replies, ordering, ids for messages that have none, merging the
  pages of a thread, titles and names and file names, escaping, the document's
  structure, its self-containment, and the hostile thread above.
- `npm run check:archive` — the archive opened in a page and used: rows, day
  dividers, sides, group labels, attachments, reactions, replies; search
  filtering, highlighting, counting and stepping (forwards, backwards and
  wrapping); person chips; the day list following the search so it can never
  point at a hidden day; the theme toggle and its memory; the JSON button's
  file; and the edges — empty threads, undated messages, fifteen hundred
  messages at once.

### What it cannot do

It can only write what has loaded: scroll the conversation up first, and the
button's own label says how many messages it currently has. Messages that arrive while you
watch come over Instagram's realtime socket rather than a response this can
read, so they land in the archive after a reload of the thread. Attachments are
recorded as what they were, not downloaded — the media suite is the thing that
downloads media.

## Media & Archiving

Three features over one machine: a hover button that saves what you are looking
at — including a profile picture, which also gets a full-size view — an MP3
button on anything with a soundtrack, and a "save all" in the story viewer that
takes a whole timeline or highlight at once.

### Where the full-resolution file comes from

Not from the page. What is on screen is a re-encode picked for your viewport —
usually 640px — and a Reel's `<video>` carries a `blob:` URL that belongs to a
MediaSource and dies with it. Neither is downloadable and neither is the
original.

The real URLs arrive in the JSON Instagram fetched to build the page, so
`entrypoints/media.content.ts` sits in the page's world, reads responses as they
go past, and keeps a catalog. It **only reads**: `fetch` gets a `clone()` so the
page's own body is never consumed, XHR is read from its `load` event, nothing is
blocked, rewritten, delayed or re-requested, and every path is wrapped — a
sniffer that throws is worse than a sniffer that misses.

Harvesting is a deep walk rather than a set of known paths. Instagram serves the
same media through the REST API, three generations of GraphQL and whatever the
web app is being migrated to this quarter; the envelopes change constantly, but
the leaves (`image_versions2.candidates`, `video_versions`, `display_resources`)
have outlived all of them. A carousel slide or a story item inherits the
shortcode, the account and the timestamp from whatever it was nested in, because
it carries none of its own.

`entrypoints/mediaui.content.ts` is the other half, in the isolated world where
storage and the extension are. Its bar is a single element parked on `<body>`
and moved to whatever is under the pointer, never injected into a post:
Instagram re-renders a post the moment anything happens to it. Given an element,
it finds the asset by URL first — the CDN re-signs its query string on every
request but keeps the file name, and the size lives in the path, so the 640px
`<img src>` on screen matches the 1080px original in the catalog — then by
shortcode, then by whatever the DOM itself can prove.

Files are named `IGFocus/<account>/<date>_<shortcode>.<ext>`, and a batch numbers
them so the folder sorts the way the timeline did.

### The bar itself

Icons are drawn as SVG rather than typed as characters: "⤓" and "♪" render at a
different weight, size and baseline in every font a browser might fall back to,
and over someone's photo that reads as a stray character rather than a control.
Each button carries its own label, rolled up to nothing until the pointer asks
for it — a native `title` takes a second to appear, paints in the OS's style on
top of the picture, and never shows up on a touch device at all. What happened
to a click is said on the button that was clicked, as a tick or a cross, rather
than only in a toast in the far corner of the screen.

### Profile pictures

An avatar is 150px and the hover bar only fires at 160 or more, so the one
picture Instagram gives you no way to either see properly or keep had nothing on
it at all. On a profile it gets its own pair: **view full size**, which opens it
over the page, and **save**.

The full-size file is the same URL with the CDN's crop segments — `/s150x150/`,
and the `c…` square crop that sometimes sits beside it — taken out of the path.
The signature in the query string is untouched by that, so the link keeps
working, and a URL with no crop in it is passed through exactly as it came:
an unrecognised shape degrades to the picture on screen rather than to a broken
download. It is saved as `IGFocus/<account>/<date>_profile.jpg`.

The bar only appears inside a header on a profile page, so the avatar in the
inbox, in a post, or in the suggestion rail is left alone.

### Downloading, and who is allowed to ask

The download itself happens in the background, through `chrome.downloads`. That
is deliberate: the browser fetches the file, so the extension needs no read
access to the CDN at all. The background checks two things before it obliges —
the URL is one of Instagram's own hosts, and the filename stays inside the
folder it claims to be in. A content script is the part of an extension a
hostile page gets closest to, and `chrome.downloads` will fetch whatever it is
handed and write it wherever it is told.

### The MP3 extractor

This one genuinely needs the bytes: the audio is fetched, decoded with
`decodeAudioData`, and encoded to MP3 in your browser with LAME. Reading the
bytes means cross-origin access to Instagram's media host, so that permission is
**optional** and requested by the popup at the moment the switch is thrown —
denied leaves the switch off rather than on and quietly failing on every Reel.
Encoding runs in blocks with a yield between them; it is about a second for a
30-second reel, and that second lands on the page's thread.

Nothing is uploaded and there is no server: the file is produced in the tab and
handed to the browser as a blob.

### Tests

- `npm run check:media` — the logic: candidate picking, harvesting timelines,
  stories, highlights, carousels and the legacy shape, filename sanitation
  (traversal, reserved characters, non-Latin handles, empty names), URL
  matching across re-signed CDN URLs, catalog merging, and the background's
  two guards.
- `npm run check:media:runtime` — the sniffer booted into a stand-in page,
  minified as production ships it: Instagram still gets an unread body, nothing
  is fetched twice, non-JSON is untouched, a network failure still reaches the
  caller, and a late listener can ask for what it missed.
- `npm run check:media:ui` — the buttons, in a jsdom page: hovering builds the
  bar, the saved URL is the catalog's rather than the one on screen, a
  click-catcher over a photo still counts, a 32px avatar never gets a button,
  MP3 appears on video and never on a photo, the story pill counts one
  account's items and saves them in order, the profile picture's own pair open
  the full-size view and save the uncropped file, and every switch turns its own
  half off.
- `npm run check:mp3` — real audio in, and the bytes read back out: frame
  headers, declared sample rate, channel mode and bitrate, duration against the
  input, clipping rather than wrapping, odd sample rates resampled to ones MPEG
  defines, and progress that only ever moves forwards.

`npm run check` runs all of those along with everything else in the project.

### What it cannot do

It can only save what Instagram served to you: an account you cannot see has no
media in your responses. Media that has not loaded yet is not in the catalog,
which is why "save all" counts what it has rather than what exists — let a story
finish loading first. And downloading someone's photos does not make them yours;
what you do with the file is on you.

## Anti-Unsend Logger

Instagram's "Unsend" removes a message from both sides. This keeps a private
copy of what was already on your screen, so a message taken back while you were
looking at it stays readable — in the popup, on this machine, and nowhere else.

`entrypoints/unsend.content.ts` watches an open thread and holds its visible
messages in memory. Nothing is written to storage until a message actually
disappears; the running copy is never persisted, never leaves the tab, and dies
with it. The log that *is* written is `local:unsendLog` — local rather than
sync, because message text has no business being pushed to another device by a
quota nobody asked about — and it is capped at 300 entries, newest first.

The whole difficulty is telling an unsend apart from everything else that makes
a row vanish. Instagram virtualizes the thread, so scrolling drops messages off
both ends of the DOM, and switching chats replaces all of them at once. So the
detection is a diff, not a disappearance check: each pass takes the longest
common subsequence between what was on screen and what is on screen now, and
only a message that is *missing between two messages that are still there*
counts as unsent. A gap at either end is scrolling. No overlap at all is a
different chat. Fewer than two anchors and it declines to guess.

Identity is the message text plus its direction, so the same word from each side
is two different messages, and a surviving message keeps the timestamp it was
first seen at rather than the time of the pass that re-read it.

`npm run check:unsend` runs that diff through a thread's whole life — scrolling
both ways, chat switches, duplicate wording, two unsends in one pass — plus the
log's own trimming and de-duplication. A false positive here invents a message
nobody deleted, which is worse than missing one.

When something is caught, a small toast says so in the corner of the page; the
count and the messages themselves live in the popup, under Anti-Unsend, behind
"Open the log" — with copy-all and clear.

### Putting it back where it was

A list in a popup answers "what did they take back?". The question people
actually ask is "what did they take back, *there*" — so the message is also
drawn back into the conversation, in the gap it left, in red, labelled
"Unsent". Only the other side's messages come back: one you unsent yourself,
you meant to unsend, and it is still in the log if you want it.

Naming that gap is the hard part, because the thread it has to be threaded back
into is rebuilt constantly. Each vanished message records the nearest surviving
neighbour above and below it — as text, direction, and *which repeat of that
wording* it was, so a chat with four "ok"s in it still has four distinct
anchors. Placement then looks those anchors up in the thread as it currently
stands, preferring the one above, falling back to the one below when a scroll
has taken the first away, and showing nothing at all when both are gone rather
than guessing at a position.

Two things keep that from eating itself. Restored bubbles are excluded from the
row reader, so the next pass cannot mistake one for a real message and "detect"
its own output being unsent. And the repaint asks the DOM whether each bubble is
still sitting next to its anchor rather than trusting a remembered signature —
Instagram replaces the rows around a bubble without touching the bubble, which
leaves it stranded at the top of a thread it used to be in the middle of.
Repainting only when that check says no is also what stops the paint from
feeding the MutationObserver its own work in a loop that never settles.

`npm run check:unsend:ui` boots the real content script into a jsdom thread and
drives all of it: order across two unsends in one gap, survival through repeated
re-renders, the scrolled-past-its-anchor fallback, the switches, and the two
runaway cases above.

### What it can and cannot see

It can only keep what your browser was shown. A message unsent before you opened
the chat, or while the tab was closed, was never on your screen and is not
recoverable by anything running in a browser. Attachments are recorded by
whatever text accompanies them, not downloaded. And a thread with fewer than two
messages left has no anchors to reason from, so it is left alone.

## Story Auto-Liker — under patch

> **Currently offline.** Instagram's story player changed and the click path is
> no longer reliable against it, so the feature is locked: the switch in the
> popup is inert, the content script returns before it observes anything, and
> the card says why. A half-working automation on someone's real account is
> worse than no automation.
>
> The quota arithmetic below is unchanged and still proven by
> `npm run check:autolike`; only the DOM half is being rebuilt. One flag turns
> the whole feature back on — `AUTOLIKE_AVAILABLE` in `src/config/autolike.ts`
> — and nothing else needs to change when the patch lands.

What it does, once it is back: the one feature that acts on the account instead
of on the page, and the only one no mode will ever switch on. It likes
*some* of the stories you watch, while you watch them — it never opens a story
by itself.

The shape of one story, in `entrypoints/autolike.content.ts`:

1. A story appears. It's identified by its URL plus the media source, because
   the URL doesn't always change between slides.
2. The dice are rolled once. At the default rate ~70% of stories survive this
   step; the exact figure is re-drawn from a band each session, so the ratio is
   never identical twice.
3. A randomized 4–8.5s pause. Nothing is ever liked on arrival.
4. Everything is re-checked: same story, tab still focused and visible, heart
   still there and not already red.
5. The tab asks the background worker for permission, clicks, and reports back.

`entrypoints/background.ts` owns the budget, because the limit belongs to the
account and a tab only knows about itself. It hands out one claim at a time and
only counts a like once the click has actually gone out, so a story that turned
out to be liked already costs nothing:

| Limit | Value |
| --- | --- |
| Per hour | 25, then a cooldown of the rest of the hour plus 5–15 random minutes |
| Per day | 120, local calendar day |
| Between likes | 25s floor |
| Never liked | sponsored stories, stories already liked, anything while the tab is unfocused |

Counters live in `chrome.storage.local`, not `sync`: a rate limit that synced
across devices would let two browsers spend the same budget twice. The popup
reads them live under the toggle — *Likes today: X / 120*, the hour's usage, and
a countdown when a cooldown is running.

`npm run check:autolike` simulates a week of nonstop story-watching against the
quota rules and asserts that no cap is ever exceeded, no two likes land closer
than the floor, and every window rolls over when it should.

### What "anti-detection" can and cannot mean here

`isTrusted` cannot be forged from an extension's isolated world, and nothing in
this code pretends otherwise. What the click does reproduce is the rest of what
a real tap emits — the pointer/mouse sequence in browser order, real
coordinates a few pixels off the button's centre, focus on the element — which
is what React's handlers actually read.

The caps are the real defence, and they are a defence against *pattern*, not
against detection: the thing that gets accounts restricted is liking at machine
speed, at machine regularity, and at 100% of what passes by. Automating any
account is against Instagram's terms and carries risk that no amount of jitter
removes. The feature ships off, is marked experimental, and — while the patch
is outstanding — cannot be switched on at all.

## Accessibility

Every toggle is a `role="switch"` with `aria-checked` and an explicit
`aria-labelledby`; info tooltips are wired through `aria-describedby` and open on
focus as well as hover. Category cards are `aria-expanded`/`aria-controls`
disclosure buttons. Focus rings are visible on every interactive element, colors
meet WCAG AA in both themes, and all motion is 150–200ms ease-out behind a
`prefers-reduced-motion` guard.

## Not in this pass

Feature descriptions are English-only in the tooltip; labels, categories, modes,
sections and all popup chrome are translated. The selectors have been written against
Instagram's current DOM and exercised against a fixture that mimics it, but not
verified against a live logged-in session — see the caveat above. The same is
true of Ghost Mode: its patterns are asserted against recorded request shapes by
`npm run check:ghost`, and the interceptor around them is booted and driven by
`npm run check:ghost:runtime` — but neither has seen live traffic from a
logged-in account, and the endpoint names came from published research rather
than from a capture of your own session.

The Auto-Liker's arithmetic is covered by `npm run check:autolike`, but its DOM
half — finding the active story's heart, and the click landing — has the same
"written against the current DOM, not verified against a live session" caveat as
everything else here. Its `aria-label` matching covers the twelve languages the
popup ships; an Instagram UI in any other language is a no-op rather than a
guess. All of that is moot while the feature is locked, and re-verifying it
against a live session is what the patch is for.

The chat exporter reads Direct's REST and GraphQL payloads; the realtime
socket that carries live messages is not parsed, so a thread has to be loaded
rather than watched. Its archive is exercised in jsdom, which runs the page's
script for real but is not a browser: the layout has been designed rather than
seen in one.

The media suite's DOM half is exercised in jsdom, which proves the wiring but
not the pixels: which element is a post, which is a story, and where a bar sits
over them still have Instagram's live markup as their only real spec. The MP3
extractor's decode step is the browser's own `decodeAudioData`, so a codec
Chrome cannot open is a failure this cannot work around.

The Anti-Unsend logger's diff is covered end to end by `npm run check:unsend`,
and the bubbles it paints back into a thread by `npm run check:unsend:ui`. Both
of those are jsdom, so what they prove is the reasoning and the wiring; which
element is a message row, and which side of the thread it sits on, carry the
same "written against the current DOM, not verified against a live session"
caveat as everything else here.

The founders wall in `src/config/support.ts` is filled in by hand per release
from real payment notes; nothing on it is ever generated, and an unclaimed seat
is shown empty rather than padded out with an invented name. The wall prints
the version it was drawn for (`wallVersion`, from the manifest), so nobody
waits on a seat that only changes when a new version ships.

The wall replaced a board of names sitting above a "Fuel the rebellion" button
in the footer, which was two asks in a row and put a donation prompt in the last
line of the popup. What is there now is one row: the seats, numbered, with the
open ones drawn as empty rings, and the payment methods behind a "Claim a seat"
link rather than a button — so the ask is attached to the thing it buys and is
never the loudest thing on the panel. When all three are taken `openSeat`
returns null and the link offers the only thing left, which is the top seat.

The order is a rule rather than a list: `rankPartners` sorts by `usd`, then by
`since` (the ISO date of the first payment note that put someone on the wall),
then by handle, so a later payment that only matches an earlier one never bumps
it and two renders can never disagree. `seatUsd` says what any seat holds,
`entryUsd` what a full wall costs to get onto — its last seat, not its first —
and `topSeatUsd` what the crown is at; the claim sheet prints all three as
sentences, with a link to this file as the ledger. Adding a partner is one
line: handle, total, date, and an optional note. All of it is covered by
`npm run check:support`.

### Giving a partner a picture

Drop the image into `public/partners/`, named after the handle:

```
public/partners/mota6em.jpg
```

`.jpg` and `.png` are both looked for, and nothing has to be registered
anywhere — the path is derived from the handle, which is normalised first, so
an `@`, capitals or anything a path could use are gone before it becomes a
filename. WXT copies `public/` to the root of the build, so the file ships at
`/partners/<handle>.jpg` and is read from the extension's own origin. Adding a
partner's picture is one file, one release.

Each seat falls back in order: a pinned `avatar` on the partner, then the
bundled file, then that account's own profile picture from Instagram, then the
handle's initial in the ring. The Instagram step asks the background, which
asks the web endpoint instagram.com itself calls — reachable because
instagram.com is already in `host_permissions` — and caches the answer for a
week. Nothing about it goes anywhere but Instagram, and every way it can fail
(a private account, a signed-out browser, a rate limit) ends as the initial,
cached as a "no" so it isn't asked again that day.

"Get support", "Request feature" and "Contact" open a DM to **@getigfocus**
rather than an issue tracker or a mail form: everyone reading the popup is
already signed into Instagram, and nobody has to make an account to say
something. Each of the three carries its own opening line — `HI IGFOCUS …`,
naming the topic — which is left in `local:dmDraft` and put on the clipboard,
then typed into the composer by `entrypoints/dmdraft.content.ts` when the tab
lands on the thread. That script is deliberately timid, and `npm run
check:support` is mostly a list of the times it must do nothing: a page that
isn't a chat, a draft older than three minutes, a composer with something
already in it, and a second tab racing for a draft the first one claimed.
