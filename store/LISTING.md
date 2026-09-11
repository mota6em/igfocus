# Chrome Web Store listing — IGFocus

Everything the Developer Dashboard asks for, ready to paste. Assets are in
`store/assets/`. Regenerate them with `node tools/gen-store-assets.mjs` (see
"Rebuilding the assets" at the bottom).

---

## 1. Store listing tab

### Extension name (75 char max)

```
IGFocus — Distraction-Free Instagram, Ghost Mode, Story Saver, Screen Time
```

74 characters. The store's cap is 75 in every locale — it used to be 45 for
English and unlimited elsewhere, which was abused, so the limit is now the same
everywhere.

The name is the strongest search signal the store has, so it says what the
extension is and not only what it is called: the four things people type when
they go looking for this — a quieter Instagram, ghost mode, saving a story,
screen time. Each one is a feature that actually ships. Padding it with terms
the extension does not have is keyword spam under the store's listing policy,
and gets the listing pulled rather than ranked.

"Story" is the term that was missing from the first two releases. The store
matches a shopper's words against the words in the name, and every search for
an Instagram story saver had nothing of ours to match on — while the batch
story and highlight saver has shipped the whole time. A language that runs long
drops from the end of that list rather than compressing all four, which is why
the Dutch name stops at downloading stories and the Japanese one has room to
say 足跡なし as well.

The name shipped in the manifest is localized: Chrome shows the visitor's own
language from `public/_locales/<lang>/messages.json` (34 languages), generated
by `npm run locales` from the table in `tools/gen-locales.mjs`. Every one of
them names Instagram in Latin script, because that is what people type into the
store's search box in every alphabet. `npm run check:locales` fails the build
before an over-long name or a missing summary can reach a review queue.

### Summary / short description (132 char max)

```
Hide the feed, Reels and Stories. Watch stories unseen, read DMs without "Seen", set a daily limit, download photos and videos.
```

(127 of 132 characters, and localized into all 34 store languages.)

### Detailed description

```
IGFocus puts Instagram on your terms. It is a set of switches — thirty-seven of
them — that take away the parts you did not come for, stop the parts that report
back on you, and tell you what the rest of it is costing you. Everything is off
until you turn it on, and every switch is reversible.

Hide the feed. Watch stories anonymously, with the view receipt stopped before
it leaves your browser. Read DMs without sending "Seen". Save a story, a Reel, a
photo or a whole highlight to your own machine at full resolution. See your
Instagram screen time for the day, and set a daily limit you can actually keep.

FOCUS & SCREEN TIME — the number nobody shows you
• See how long you actually spend on Instagram each day, drawn as a week
• Only counts while the tab is in front of you and you are moving in it — two
  open tabs cost one minute a minute, and a sleeping laptop costs nothing
• Set a daily limit and choose what reaching it does: turn the clock red, drain
  the colour out of the page, or put a card over it
• Five more minutes is always one click away, as many times as you want it —
  this is a line you drew, not a lock somebody else fitted
• A quiet clock in the corner of Instagram, if you want one
• See how far you scrolled today, in metres
Every figure is kept in your own browser, in local storage, for sixty days —
never synced, never uploaded — and one button forgets all of it.

QUIET THE FEED
• Hide the home timeline, or just the suggested posts inside it
• Remove the "Suggested for you" sidebar
• Hide the Stories tray, Explore, and Reels — the tab and the videos inline
• Grey out or completely remove unread badges, including the red dot itself
• Hide the Threads cross-promo, notes, and comment threads

GHOST MODE — read without being read
• Watch stories without appearing in the viewer list
• Read DMs without sending "Seen"
• Stop typing indicators and live-join notifications
Ghost Mode blocks the requests that carry those receipts, including the ones
Instagram sends from inside a SharedWorker — where a page-level patch never
sees them. Your own unread counts stay accurate.

MEDIA & ARCHIVING
• Hover a photo, video or Reel and save the full-resolution file Instagram
  itself fetched — not the copy resized for your screen
• Extract a soundtrack as MP3, converted inside your own browser
• Save a whole story timeline or highlight in one click, in order
• View a profile picture at full size, and save it uncropped
• Export a whole DM thread to a single searchable HTML file that opens offline

APPEARANCE & PERFORMANCE
• Font override, accent colour, square corners, grayscale
• Block images or video for the lightest possible page
• Rename the tab, or open straight into your inbox

PRIVACY — the whole of it
• No account, no server, no analytics, no third-party code
• Nothing is uploaded, ever. Settings live in your browser's own storage, and
  your screen-time figures never leave the machine they were counted on
• The extension runs on instagram.com and nowhere else
• Your password is never asked for, read, or stored — IGFocus works on the
  session you already opened yourself
• The source is public: github.com/mota6em/igfocus

Free, and open source. Built by one person who wanted Instagram to be quiet.

Note: the Story Auto-Liker and the Anti-Unsend logger appear in the panel as
"Coming soon" and ship switched off while they are rebuilt.
```

### Category

`Social & Communication` (alternate: `Productivity`)

### Language

English (the listing is English; the extension UI ships in 12 languages and the
store metadata in 34)

---

## 2. Graphic assets

| Asset | Size | File |
| --- | --- | --- |
| Store icon | 128×128 | `public/icon/128.png` (built into the zip) |
| Screenshot 1 | 1280×800 | `store/assets/screenshot-1-popup.png` |
| Screenshot 2 | 1280×800 | `store/assets/screenshot-2-ghost.png` |
| Screenshot 3 | 1280×800 | `store/assets/screenshot-3-quiet.png` |
| Screenshot 4 | 1280×800 | `store/assets/screenshot-4-media.png` |
| Screenshot 5 | 1280×800 | `store/assets/screenshot-5-archive.png` |
| Small promo tile | 440×280 | `store/assets/promo-tile-440x280.png` |
| Marquee promo tile | 1400×560 | `store/assets/promo-marquee-1400x560.png` |

Screenshots 1–3 are the real popup, rendered from the production build.
Screenshots 4–5 show the extension's own controls over neutral placeholder
content rather than a captured Instagram page — no third-party branding, no
private account's photos.

---

## 3. Privacy tab

### Single purpose (required)

```
IGFocus lets a person control what Instagram's web interface shows them, what it
reports about them, and how long they spend in it: hiding parts of the page they
do not want to see, blocking the requests that send read and view receipts,
counting their own time on the site and holding them to a limit they set, and
saving media or conversations they are already able to view.
```

### Permission justifications

**storage**
```
Stores the user's own settings — which switches are on, language, theme — so they
survive a browser restart, and the daily minute count for the optional screen-time
feature, which is kept in local storage on that machine only. Nothing in storage
is sent anywhere; no personal data is placed in storage by the extension.
```

**declarativeNetRequestWithHostAccess**
```
Ghost Mode blocks the outgoing requests that report story views, DM read receipts,
typing indicators and live-join events. The rules apply to instagram.com only,
which the host permission already covers; the plain declarativeNetRequest
permission is deliberately not used so the install prompt claims nothing broader.
```

**downloads**
```
Saves a photo, video, MP3 or chat archive to the user's own machine when they
click a save button. Downloads are performed by the browser; the extension only
supplies the URL and file name, and both are validated first.
```

**Host permission — *://*.instagram.com/***
```
The extension modifies and reads only instagram.com, which is the site it exists
to change. It has no access to any other site.
```

**Optional host permission — *://*.cdninstagram.com/*, *://*.fbcdn.net/***
```
Requested only when the user switches on the MP3 extractor, which must read the
audio bytes of a video to convert them in the browser. Declining leaves that one
feature off; everything else is unaffected.
```

**Remote code**: No. Everything executed ships inside the package.

### Data usage disclosures

Tick **nothing** in the data-collection table, then check all three
certification boxes:

- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

### Privacy policy URL

```
https://motasem.dev/igfocus/privacy
```

---

## 4. Distribution & contact

| Field | Value |
| --- | --- |
| Homepage URL | `https://motasem.dev/igfocus` |
| Support URL | `https://github.com/mota6em/igfocus/issues` |
| Support email | `mota6em@gmail.com` |
| Visibility | Public |
| Distribution | All regions |
| Pricing | Free |

---

## 5. Uploading

```bash
npm run check      # every suite must pass
npm run zip        # writes .output/igfocus-<version>-chrome.zip
```

Upload that zip under **Package → Upload new package**. The manifest is
localized, so the dashboard shows `__MSG_extName__` until the package is
processed — that is expected, and the store front-end resolves it per visitor.

For Firefox, `npm run zip:firefox` is the equivalent (the manifest is generated
for MV3 with the Firefox background key by WXT).

### Rebuilding the assets

```bash
npm run build
cd store/shots && python3 -m http.server 8899 &   # any static server will do
node tools/gen-store-assets.mjs
```

`gen-store-assets.mjs` drives headless Chrome. It looks for Chrome at the path
in `CHROME_PATH`, defaulting to the Windows install used on this machine. The
popup screenshots come from `store/shots/popup-real.html`, which is the built
popup with a small in-memory stand-in for `chrome.storage` so it renders outside
an extension context.
