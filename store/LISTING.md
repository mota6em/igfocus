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

The name shipped in the manifest is localized: Chrome shows the visitor's own
language from `public/_locales/<lang>/messages.json` (34 languages), generated
by `npm run locales` from the table in `tools/gen-locales.mjs`. Every one of
them names Instagram in Latin script, because that is what people type into the
store's search box in every alphabet — and where a language has its own
everyday name for the site, that is in there too: インスタ for Japanese, 인스타
for Korean, ins for Simplified Chinese, IG for Traditional. Every name is now
within eight characters of the cap (`npm run check:locales` fails if one is
not), and the room was spent on what each language actually searches for:
"anonymous" where nobody would type "ghost mode" (Dutch, Czech, Romanian,
Hebrew, Russian), screen time wherever it fits, and in the CJK names — which
count a character per glyph and had a third of the budget unused — hiding the
feed and Reels and reading DMs without "read" as well. The check also fails
the build before an over-long name or a missing summary can reach a review
queue.

### Summary / short description (132 char max)

```
Hide Instagram feed, Reels & Stories. View stories anonymously, read DMs without "Seen", daily time limit, download photos & videos.
```

(132 of 132 characters, and localized into all 34 store languages.)

The summary is the second thing the store indexes, and the previous one said
neither "Instagram" nor "anonymously" — the two words an "instagram anonymous
story viewer" search is made of. It does now, along with feed, Reels, Stories,
"Seen", time limit and download, and every localized summary that had room
gained its language's word for anonymous and the site's name.

### Detailed description

The dashboard does not index this field as strongly as the name and summary,
but it does search it, and it is the only place with room for the phrases
people actually type in full — "view instagram stories anonymously", "read
instagram dms without seen", "instagram story downloader", "instagram screen
time". Each of those appears once, in a sentence that is true.

The text lives in `store/descriptions/`, one file per language the extension
speaks: `en.md` is what goes in the listing's default description, and the
other eleven are pasted under **Add a language** in the dashboard, so a
shopper in Madrid or Jakarta reads the listing — and the store indexes it —
in their own language. `npm run check:locales` fails if a file is missing,
over the store's 16,000-character cap, or reads like a keyword list.

| Language | File | Language | File |
| --- | --- | --- | --- |
| English (default) | `en.md` | Turkish | `tr.md` |
| Spanish | `es.md` | Russian | `ru.md` |
| Portuguese | `pt.md` | Arabic | `ar.md` |
| French | `fr.md` | Hindi | `hi.md` |
| German | `de.md` | Indonesian | `id.md` |
| Italian | `it.md` | Chinese (Simplified) | `zh.md` |

### Search coverage

There is no keyword field; the words below are the search, and the table is
where each one lives so that a rewrite does not quietly drop one. Every term
names something that ships — that is the whole of the store's keyword-spam
policy, and the reason none of these is padded.

| People type | Name | Summary | Description |
| --- | --- | --- | --- |
| instagram | ✓ (34 locales, Latin script) | ✓ | ✓ |
| distraction-free / hide feed / no reels | ✓ | ✓ feed, Reels, Stories | ✓ |
| ghost mode | ✓ | | ✓ |
| anonymous story viewer / view stories anonymously | (nl, cs, ro, he, ru, vi, ja, ko, zh) | ✓ anonymously | ✓ |
| story saver / story downloader / download stories | ✓ Story Saver | ✓ download | ✓ both |
| read DMs without seen / read receipts | | ✓ "Seen" | ✓ |
| screen time / time limit / daily limit | ✓ Screen Time | ✓ daily time limit | ✓ |
| photo / video / Reels / highlight downloader | | ✓ photos & videos | ✓ |
| MP3 extractor / profile picture full size | | | ✓ |

### Category

`Social & Communication` (alternate: `Productivity`)

### Language

English (the listing is English; the extension UI ships in 12 languages and the
store name and summary in 34)

---

## 2. Graphic assets

| Asset | Size | File |
| --- | --- | --- |
| Store icon | 128×128 | `public/icon/128.png` (built into the zip) |
| Screenshot 1 | 1280×800 | `store/assets/screenshot-1-quiet.png` — hide the feed, before and after, with the note that stands in for it |
| Screenshot 2 | 1280×800 | `store/assets/screenshot-2-ghost.png` — Ghost Mode |
| Screenshot 3 | 1280×800 | `store/assets/screenshot-3-media.png` — story saver and downloader |
| Screenshot 4 | 1280×800 | `store/assets/screenshot-4-focus.png` — screen time and the daily limit |
| Screenshot 5 | 1280×800 | `store/assets/screenshot-5-panel.png` — the panel: the four modes, and what is on |
| Small promo tile | 440×280 | `store/assets/promo-tile-440x280.png` |
| Marquee promo tile | 1400×560 | `store/assets/promo-marquee-1400x560.png` |

Captions, if the dashboard asks (it sometimes does, per screenshot):

1. Hide the feed, Reels, Stories and Explore — Quiet mode, one tap
2. View stories anonymously. Read DMs without "Seen".
3. Download stories, Reels, photos and videos at full resolution
4. See what Instagram costs you, then draw a line
5. Four modes, one panel — and a pause when you need Instagram back

All of them are 24-bit PNGs with no alpha channel, which is the only PNG the
dashboard accepts; the generator checks each file for that before it says it
wrote it. `promo-tile-1320x840.png` is the small tile at three times the
pixels, for use outside the store.

The screenshots follow the order of the store name — distraction-free, Ghost
Mode, story saver, screen time — so a shopper who read the name gets the same
story in pictures, and the first picture, which is the one the search results
show, answers the search most people arrive from. The panel comes last, as
the "and all of it in one place". Wherever the real panel can carry the point
it is the real panel: the whole popup in the fifth shot and the marquee, the
Ghost Mode section and the Screen time section lifted out of it at a size
that reads in the second and fourth. Every picture carries the mark in its
corner and the same six words of trust along the bottom, so the carousel
reads as one product. The rest is the extension's own on-page
controls — the save bar, the "Save all" pill, the daily-limit curtain, the
corner clock — over neutral placeholder pages, never a captured Instagram
page: no third-party branding, no private account's photos. Nothing that
ships switched off is pictured; the chat exporter and the unsend logger are
"coming soon" in the panel and so are absent here too.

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

## 5. The promo video

The dashboard takes a YouTube link, so the video is recorded rather than
generated — but the thing to record is: `node tools/gen-store-assets.mjs`
writes `store/shots/video.html`, a thirty-second reel of the five screenshots
as five scenes, six seconds each, with a bar along the bottom that fills as it
plays.

```bash
npm run build && node tools/gen-store-assets.mjs
"/mnt/c/Program Files/Google/Chrome/Application/chrome.exe" \
  --app=http://localhost:8899/video.html --window-size=1280,800
```

(Serve `store/shots/` on 8899 first — `npx serve store/shots -l 8899` does, or
leave the generator's own server running by adding `SHOT_HOLD=1`.) Start a
recording with the Xbox Game Bar (Win+G) or OBS at the window's own size,
reload the page so the reel starts from the top, stop when the bar is full,
trim to the thirty seconds, upload unlisted to YouTube, and paste the link into
the listing's **Promo video** field. Silent is fine; a caption track of the
five headlines below reads better than a voice-over.

| Scene | Seconds | Headline on screen |
| --- | --- | --- |
| 1 — the feed | 0–6 | Hide the feed, Reels, Stories and Explore |
| 2 — Ghost Mode | 6–12 | View stories anonymously. Read DMs without "Seen". |
| 3 — the saver | 12–18 | Download stories, Reels, photos and videos |
| 4 — screen time | 18–24 | See what Instagram costs you — then draw a line |
| 5 — the panel | 24–30 | Instagram, on your terms |

## 6. The other stores

The same build ships to two more stores at almost no cost; both take the
listing text above as it is.

### Microsoft Edge Add-ons

`partner.microsoft.com/dashboard/microsoftedge` → **Create new extension** →
upload the *same* `igfocus-<version>-chrome.zip`. Edge runs Chromium, so
nothing is rebuilt. It asks for the same fields: name, summary, description,
category (*Social & Communication*), the five screenshots, the small and
marquee tiles, privacy policy URL, and the privacy disclosures — answer
exactly as in section 3. Reviews take a few days. Once it is live, put the
listing URL into `LINKS.reviewEdge` in `src/config/support.ts` so the popup's
review request on Edge goes to the right place.

### Firefox (addons.mozilla.org)

```bash
npm run build:firefox   # → .output/firefox-mv2
npm run zip:firefox     # → .output/igfocus-<version>-firefox.zip
```

Firefox gets a Manifest V2 build: in Firefox's MV3, host permissions are not
granted at install and the content scripts would sit dark until the person
found the add-on's permission panel, which no first run survives. MV2 grants
`instagram.com` at install the way Chrome does. The manifest carries
`browser_specific_settings.gecko` with the id `igfocus@motasem.dev` and a floor
of Firefox 128 — the first version with content scripts in the page's own
world, which Ghost Mode's interceptor needs.

At `addons.mozilla.org/developers/` → **Submit a New Add-on** → *On this
site*: upload the zip. Because the bundle is minified, AMO asks for the source:
upload a zip of the repository without `node_modules` and `.output`, and
point the reviewer at the "Running it" section of the README — `npm ci` and
`npm run build:firefox` reproduce the file byte for byte. Fill the listing
with the name, the summary (AMO's cap is 250 characters, so the summary above
fits), the description, the *Privacy & Security* category, the MIT licence,
the privacy policy URL and the support URL from section 4. Once approved, the
add-on's slug is what `LINKS.reviewFirefox` in `src/config/support.ts` should
point at.

Two things are known not to work in Firefox and are honest to say so in the
listing's notes: the fallback that opens the panel in its own window is what
the sidebar row uses, since MV2 has no `action.openPopup`; and the selectors
have only ever been exercised against Chrome.

## 7. Uploading

```bash
npm run check      # every suite must pass
npm run zip        # writes .output/igfocus-<version>-chrome.zip
```

The store refuses a package whose version is not higher than the one it
already has, so bump `version` in `package.json` before zipping — the manifest
takes it from there. Then upload the zip under **Package → Upload new
package**. The manifest is
localized, so the dashboard shows `__MSG_extName__` until the package is
processed — that is expected, and the store front-end resolves it per visitor.

For Firefox, `npm run zip:firefox` is the equivalent — see section 6 for why
that build is MV2 and what AMO asks for alongside it.

### Rebuilding the assets

```bash
npm run build
node tools/gen-store-assets.mjs            # everything
node tools/gen-store-assets.mjs ghost tile # only the files whose names match
```

`gen-store-assets.mjs` drives headless Chrome. It looks for Chrome at the path
in `CHROME_PATH`, defaulting to the Windows install used on this machine, and
serves `store/shots/` itself on port 8899 (`SHOT_PORT` to change it; a server
already on the port is used instead). It stages that directory on every run:
the built popup's chunk, stylesheet, icons and partner pictures are copied in
from `.output/chrome-mv3`, and `popup-real.html` is written next to them —
the built popup with a small in-memory stand-in for `chrome.storage`, so it
renders outside an extension context. The stand-in takes `?preset=on`,
`?preset=ghost`, `?preset=quiet` and `?preset=focus` (seeded settings, and a
week of minutes), `?tall=1` (lets the panel grow past 600px so a whole section
shows at once), `?only=privacy` (lifts one section's card out and makes it the
whole page, writing its height into the title), `?lang=de` (any of the twelve
UI languages) and `?claim=1` (opens the founders row's claim sheet). The two
section crops are measured by the script itself before it draws anything —
a `--dump-dom` pass reads the height back out of the title — so a change to
the panel's layout moves the crop rather than breaking it.
