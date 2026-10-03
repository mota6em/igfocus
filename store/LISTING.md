# Chrome Web Store listing — IGFocus

Everything the Developer Dashboard asks for, ready to paste or upload, and the
order to do it in. Section 7 is the checklist for this release; the rest is
the reference behind it.

---

## 0. What the 1.3.0 relaunch changes

| | Before | Now |
| --- | --- | --- |
| Screenshots | One English set; body text 19–21 px, unreadable at the 593 px the listing shows them | A new set built on the mark's brackets, type sized for the store's display, in **12 languages** (60 pictures) |
| Small tile (search results) | Tagline plus a panel crop whose text blurs at 275 px | The mark, the name, four words, and the panel's four mode rows with the words taken out — legible at search size, no language to localize |
| Description | Live copy is an old generic text ("33 customizable switches"); repo copy repeated "Instagram" ~20× (store guidance: under 5) | Rewritten from scratch around the four modes; "Instagram" 3× per language; an "independent of Instagram and Meta" line; **20 languages** (12 + Hungarian, Japanese, Korean, Polish, Dutch, Vietnamese, Ukrainian, Traditional Chinese) |
| Product | Save buttons on the page in English for 10 of 12 languages; a save switch synced from another browser failed silently | Save, MP3 and permission strings in all 12 languages; the panel offers "Allow downloads" when a save switch is on without the permission, and the page names the cause |
| Install prompt | Asked for downloads at install | Downloads asked only when a save switch is turned on |

The **name and the summary are unchanged on purpose**: they already rank
IGFocus #1 for "instagram ohne ablenkung", #3 for "distraction free instagram"
and #4 for "instagram ghost mode" (checked 2026-09-27), and each names only
features that ship. They live in `public/_locales/` (34 languages), generated
by `npm run locales` from `tools/gen-locales.mjs`.

---

## 1. Store listing tab

### Name (75 max) and summary (132 max)

Come from the package — `__MSG_extName__` and `__MSG_extDescription__` — in
the visitor's language. Nothing to paste. English:

```
IGFocus — Distraction-Free Instagram, Ghost Mode, Story Saver, Screen Time
Hide Instagram feed, Reels & Stories. View stories anonymously, read DMs without "Seen", daily time limit, download photos & videos.
```

### Detailed description

One file per language in `store/descriptions/`. `en.md` is the default; every
other file is pasted after choosing its language in the dashboard's language
menu (it lists every folder in `_locales`). A language with no file falls back
to English.

| File | Dashboard language(s) | File | Dashboard language(s) |
| --- | --- | --- | --- |
| `en.md` | English (default) | `hi.md` | Hindi |
| `es.md` | Spanish | `id.md` | Indonesian |
| `pt.md` | Portuguese (Brazil) **and** Portuguese (Portugal) | `zh.md` | Chinese (China) |
| `fr.md` | French | `zh_TW.md` | Chinese (Taiwan) |
| `de.md` | German | `hu.md` | Hungarian |
| `it.md` | Italian | `ja.md` | Japanese |
| `tr.md` | Turkish | `ko.md` | Korean |
| `ru.md` | Russian | `pl.md` | Polish |
| `ar.md` | Arabic | `nl.md` | Dutch |
| `uk.md` | Ukrainian | `vi.md` | Vietnamese |

Every description has the same shape: what IGFocus is and why, the four modes
(Quiet, Ghost, Time, Save) each as a heading and four bullets, privacy, a few
facts, and a last line saying it is independent of Instagram and Meta. The
eight languages the panel does not speak say so plainly ("the panel is
available in 12 languages; Hungarian is not among them yet").

`npm run check:locales` fails if a file is missing, over 16,000 characters,
says "Instagram" more than four times (the store's keyword-spam guidance is
"under 5" for any one keyword), lacks the source link or the independence
line, or reads like a keyword list.

### Search coverage

The store indexes the name and summary most, the description less. Every term
names something that ships.

| People type | Name | Summary | Description |
| --- | --- | --- | --- |
| instagram | ✓ (34 locales) | ✓ | ✓ (3×) |
| distraction-free / hide feed / hide reels | ✓ | ✓ | ✓ |
| ghost mode | ✓ | | ✓ |
| view stories anonymously / anonymous story viewer | (nl, cs, ro, he, ru, vi, ja, ko, zh) | ✓ | ✓ Ghost heading |
| read DMs without seen | | ✓ | ✓ |
| story saver / download stories, photos, videos | ✓ | ✓ | ✓ |
| screen time / daily limit | ✓ | ✓ | ✓ |

### Category

**Productivity › Tools** — the store describes Tools as including "time
trackers, tools to stay focused". (The old "Social & Communication" category
no longer exists; the live listing is already in Tools.)

---

## 2. Graphic assets

All 24-bit PNGs without alpha, at the store's exact sizes; the generator checks
each file for that before it says it wrote it.

| Asset | Size | File | Localized? |
| --- | --- | --- | --- |
| Store icon | 128×128 | `public/icon/128.png` — comes with the package | No |
| Screenshots 1–5 | 1280×800 | `store/assets/chrome-screenshot-0N.png` (English, default) | **Yes** — `store/assets/<lang>/` |
| Small promo tile | 440×280 | `store/assets/chrome-small-promo.png` | No (the store does not localize tiles) |
| Marquee | 1400×560 | `store/assets/chrome-marquee.png` | No |

Localized screenshot folders and the dashboard language each goes under:
`es` Spanish · `pt` Portuguese (Brazil) and Portuguese (Portugal) · `fr` French ·
`de` German · `it` Italian · `tr` Turkish · `ru` Russian · `ar` Arabic ·
`hi` Hindi · `id` Indonesian · `zh` Chinese (China). The eight description-only
languages show the English set.

### The five pictures

Every picture puts Instagram's noise out of focus — blurred into colour behind
the words — and one thing IGFocus does sharp, inside the mark's four warm
brackets. Headlines are 54–86 px so they read at the 593 px the listing shows a
screenshot; labels replace paragraphs.

| # | Shows | Headline (English) | Caption, if the dashboard asks |
| --- | --- | --- | --- |
| 1 | The real panel, all four modes on, beside the four promises | Instagram, on your terms. | Four modes, one tap each: hide the feed, watch unseen, set a limit, save in full size |
| 2 | The note that stands where the feed was; what goes, what stays | Hide the feed. Keep your messages. | Hide the feed, Reels, Explore and suggestions. Messages stay. |
| 3 | A story watched, a DM read, the panel's Ghost tile with today's count | Watch stories unseen. Read DMs without "Seen". | View stories anonymously and read DMs without "Seen" |
| 4 | The save bar, "Save all", the profile picture's pair | Save any story, Reel or photo. Full size. | Save stories, Reels and photos at full resolution |
| 5 | The panel's week chart, the curtain at the limit, the corner clock | See your minutes. Draw your own line. | See your screen time and set a daily limit |

The panel is the real popup, rendered in each language; the note, the
curtain and the save bar use the content scripts' own strings from
`src/config/quiet-copy.ts`, `src/config/focus-copy.ts` and `src/lib/i18n.ts`.
The Instagram pages are wireframes: no captured page, no Instagram logo, no
real account, no invented figures. Nothing that ships switched off is shown.

### The identity

- **Mark** — the original IGFocus logo: a camera outline with an eye, white on
  Instagram's gradient. `src/components/Logo.tsx`, rasterized by
  `tools/gen-icons.mjs`; the stroke-only version is what the content scripts
  draw on Instagram.
- **Colour** — ink #0B0912, the panel's violet #7C3AED, and the dot's warm
  #FFC98B, which is used only for focus: the brackets and the callouts.
- **Type** — Inter (bundled in `store/fonts/`, OFL), the face the panel uses.

---

## 3. Privacy tab

### Single purpose (required)

```
IGFocus lets a person control what Instagram's web interface shows them, what it
reports about them, and how long they spend in it: hiding parts of the page they
do not want to see, blocking the requests that send read and view receipts,
counting their own time on the site and holding them to a limit they set, and
saving media they are already able to view.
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

**Optional permission — downloads**
```
Requested only when the user switches on a save feature (the Save mode, the
media downloader, story batch save or the MP3 extractor), never at install.
Saves a photo, video or MP3 to the user's own machine when they click a save
button. Downloads are performed by the browser; the extension only supplies the
URL and file name, and both are validated first.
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
writes `store/shots/video.html`, a thirty-second reel of the five English
screenshots, six seconds each, with a warm bar along the bottom that fills as
it plays.

```bash
SHOT_HOLD=1 node tools/gen-store-assets.mjs --lang=en
"/mnt/c/Program Files/Google/Chrome/Application/chrome.exe" \
  --app=http://localhost:8899/video.html --window-size=1280,800
```

Record the window at its own size (Xbox Game Bar, Win+G, or OBS), reload so the
reel starts from the top, stop when the bar is full, upload unlisted to
YouTube, and paste the link into **Promo video**. Silent is fine.

---

## 6. The other stores

### Microsoft Edge Add-ons

`partner.microsoft.com/dashboard/microsoftedge` → **Create new extension** →
upload the *same* `igfocus-<version>-chrome.zip`. It asks for the same fields:
name, summary, description, category, screenshots, tiles, privacy policy URL,
and the privacy disclosures — answer exactly as in section 3. Once it is live,
put the listing URL into `LINKS.reviewEdge` in `src/config/support.ts`.

### Firefox (addons.mozilla.org)

```bash
npm run build:firefox   # → .output/firefox-mv2
npm run zip:firefox     # → .output/igfocus-<version>-firefox.zip
```

Firefox gets a Manifest V2 build (MV3 there does not grant `instagram.com` at
install). Upload the zip, and — since the bundle is minified — a zip of the
repository without `node_modules` and `.output` as source, pointing the
reviewer at the README. Category *Privacy & Security*, MIT licence. Once
approved, point `LINKS.reviewFirefox` at the add-on's slug.

---

## 7. Submitting 1.3.0 — the checklist

1. `npm run check` — every suite must pass.
2. `npm run zip` → `.output/igfocus-1.3.0-chrome.zip` (version already bumped).
3. Dashboard → **Package** → *Upload new package*.
4. **Store listing**, English: paste `store/descriptions/en.md`; category
   *Tools*; replace the five screenshots with `store/assets/chrome-screenshot-01…05.png`
   in order; replace the small tile and the marquee.
5. For each language in section 1's table: pick it in the language menu,
   paste its description, and — for the eleven with a folder — upload the five
   screenshots from `store/assets/<lang>/` in order.
6. **Privacy** tab: the downloads justification now reads "Optional permission"
   (section 3) — replace the old one.
7. Submit for review.

After it is live:

- **Established publisher badge** (it has its own filter in search): verify
  the publisher's identity in the dashboard and verify `motasem.dev` in Google
  Search Console, then set it as the listing's official URL.
- **The portfolio** (`/mnt/c/MOTA6EM/motasem/motasem`): its `public/igfocus/`
  pictures and any logo on `/igfocus` and `/igfocus/welcome` still show the old
  Instagram-style icon and the old screenshots. Copy `public/icon/128.png`,
  `chrome-screenshot-01/03/04.png` and `chrome-marquee.png` across.
- **Preview before uploading**, any language:
  `"/mnt/c/Program Files/nodejs/node.exe" tools/cws-preview.mjs de` renders the
  live store with this repo's pictures and description swapped in, into
  `store/shots/audit/`.

---

## 8. Rebuilding the assets

```bash
npm run build
node tools/gen-icons.mjs                      # the icon, after changing Logo.tsx
node tools/gen-store-assets.mjs               # 60 screenshots, 3 tiles (~4 min)
node tools/gen-store-assets.mjs --lang=en     # only English (and the tiles)
node tools/gen-store-assets.mjs --lang=de 03  # only German screenshot 3
```

`gen-store-assets.mjs` drives the Windows Chrome headless (`CHROME_PATH` to
change it) against `store/shots/`, which it stages and serves itself on port
8899 (`SHOT_PORT`). The popup is the built one, given an in-memory
`chrome.storage` by `popup-real.html`: `?preset=on|all|ghost|quiet|focus|time`,
`?lang=`, `?theme=dark`, `?tall=1`, `?only=<section>|status|tile-<mode>` (one card, its
height in the title), `?measure=modes` (where the modes list ends) and
`?grant=0` (a browser without the downloads permission). Crops are measured per
language before anything is drawn, so a longer German hint moves the crop
instead of breaking it; headlines that run long shrink to fit their box.

The store copy for the pictures is the `COPY` table at the top of the
generator, one block per language; everything else on a picture is the
product's own string. `store/shots/` is git-ignored; `store/assets/` is what
the dashboard takes.
