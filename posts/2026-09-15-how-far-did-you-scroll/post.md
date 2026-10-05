# How far did you scroll today?

**Territory:** Discovery (with one product slide) · **Format:** 9-slide carousel, 1080×1350
**Hook pattern:** a question nobody has been asked, then a reframe ("Not how long. How far.")
**Mechanic:** layer-by-layer reveal — each swipe adds a landmark to the skyline against one tape measure that runs through every slide (follow-the-line)
**Visual style:** visual metaphor / data diagram — a yellow tape measure standing on the right edge, near-black ground, Bahnschrift numerals, flat lavender silhouettes; the real Screen time card appears once
**Emotional tone:** curious, dry, a little vertiginous
**CTA:** "Link in bio" + a share nudge ("Send this to whoever's scrolling right now")
**Caption style:** conversational, the maths spelled out, no emoji, ten hashtags

## The idea

Every screen-time tool counts minutes. A scroll is a distance, and nobody has ever
been shown theirs. Browsers define a pixel as 1/96 of an inch, so a metre of feed
is 3,780 pixels — which makes a landmark a unit of scrolling. IGFocus already
shows the number ("412 m scrolled today", under the week chart), so the product
enters on slide 8 as the answer to the question slide 1 asked, not as an ad.

Logo test: with the mark removed, the post is still a thing worth sending
("I scrolled the Eiffel Tower today"). Stranger test: a reader who has never
heard of IGFocus finishes knowing it counts your Instagram time and distance, in
the browser, uploaded nowhere.

## Slides

| # | Headline | Under it | On the tape |
| --- | --- | --- | --- |
| 1 | How far did you scroll today? | Not how long. **How far.** | 0–13 m, the top numeral is a "?" |
| 2 | Screen time is minutes. | A scroll isn't a length of time. It's a **distance**. / No one has ever shown you yours. | 14–26 m |
| 3 | A pixel has a size. | Browsers define it: **1/96 of an inch**. So one metre of feed is **3,780 px** | 0–1 m in centimetres, a bracket on the metre |
| 4 | **93 m** — The Statue of Liberty. | About **351,000 pixels** of feed. | 0–900 m, the statue on the ground |
| 5 | **330 m** — The Eiffel Tower. | About **1.25 million pixels** of feed. | + the tower |
| 6 | **828 m** — The Burj Khalifa. | About **3.1 million pixels** of feed. | + the spire, to the top of the frame |
| 7 | Instagram shows you your minutes. Never your metres. | The feed has no bottom — so the number has **no top**. | 1–4 km, fading out at the top |
| 8 | IGFocus counts it. | Every day, in metres, under your screen time. In your browser — **uploaded nowhere**. | the real Screen time card; "412 m scrolled today" ringed, a leader to 412 m: "past the Eiffel Tower" |
| 9 | This carousel has a last slide. | The feed doesn't. / **IGFocus** — free, open source, for Chrome. Link in bio. / Send this to whoever's scrolling right now. | the tape ends |

## Caption

```
How far did you scroll today? Not how long — how far.

Every screen-time tool counts minutes. But a scroll isn't a length of time, it's a distance, and no one has ever shown you yours.

The maths is short. Browsers define a pixel as 1/96 of an inch, so one metre of feed is 3,780 pixels. The Statue of Liberty is 93 m — about 351,000 pixels. The Eiffel Tower, 330 m — 1.25 million. The Burj Khalifa, 828 m — 3.1 million.

The feed has no bottom, so the number has no top.

IGFocus counts it: every day, in metres, right under your screen time. Counted in your own browser and uploaded nowhere — no account, no server, no analytics. Free and open source, for Chrome. Link in bio.

Send this to whoever's scrolling right now.

#screentime #doomscrolling #digitalwellbeing #instagramtips #focus #attention #digitalminimalism #chromeextension #productivity #igfocus
```

## Alt text (one per slide)

1. Dark slide with a yellow tape measure down the right edge. Large text: "How far did you scroll today? Not how long. How far." The top mark on the tape is a question mark.
2. "Screen time is minutes. A scroll isn't a length of time. It's a distance. No one has ever shown you yours." The tape continues from 14 to 26 metres.
3. "A pixel has a size. Browsers define it: 1/96 of an inch. So one metre of feed is 3,780 px." The tape shows one metre in centimetres.
4. "93 m — The Statue of Liberty. About 351,000 pixels of feed." A small silhouette of the statue stands at the foot of the tape with a dotted line to 93 m.
5. "330 m — The Eiffel Tower. About 1.25 million pixels of feed." The tower's silhouette joins the statue, with a line to 330 m.
6. "828 m — The Burj Khalifa. About 3.1 million pixels of feed." The spire's silhouette rises almost to the top of the frame, with a line to 828 m.
7. "Instagram shows you your minutes. Never your metres. The feed has no bottom — so the number has no top." The tape reads in kilometres and fades out at the top.
8. The IGFocus Screen time panel: a week of bars, "31m of 30m", and "412 m scrolled today" ringed in yellow, with a line to 412 m on the tape labelled "past the Eiffel Tower". Text: "IGFocus counts it. Every day, in metres, under your screen time. In your browser — uploaded nowhere."
9. "This carousel has a last slide. The feed doesn't. IGFocus — free, open source, for Chrome. Link in bio. Send this to whoever's scrolling right now." The tape ends partway up the frame.

## Search

instagram scroll distance · how far do you scroll · screen time in metres · instagram screen time tracker chrome · doomscrolling · pixels to metres · IGFocus screen time

## Facts, and where they come from

- **1 m = 3,780 px.** CSS defines the pixel against the inch: `1in = 96px`, so 1 m = 100/2.54 × 96 = 3,779.5 px. The product uses the same constant — `PX_PER_M = 96 / 0.0254` in `src/config/focus.ts` — to turn scrolled pixels into the metres it shows.
- **Landmark heights** are the commonly published figures: Statue of Liberty 93 m (ground to torch), Eiffel Tower 330 m (with its antenna, since 2022), Burj Khalifa 828 m. Multiplied out: 351,496 px, 1,247,244 px, 3,129,449 px — rounded on the slides.
- **"412 m scrolled today"** is the store generator's seeded demo value (`?preset=focus`), the same figure the Chrome Web Store screenshot shows. It is a picture of the feature, not a user's data, and it must never be quoted as one.
- **What the product does:** counts minutes only while the Instagram tab is visible, focused and moving; keeps `{ ms, px }` per day in `chrome.storage.local` for sixty days; converts px to metres for the line under the week chart. Nothing is synced or uploaded (README, "Focus & Screen Time").
- Nothing in the post claims how far anyone actually scrolls: no averages, no studies, no user numbers.

## Rebuilding

```bash
npm run build && SHOT_HOLD=1 node tools/gen-store-assets.mjs   # stages and serves store/shots/ on 8899
"/mnt/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu \
  --hide-scrollbars --default-background-color=00000000 --force-device-scale-factor=3 \
  --virtual-time-budget=12000 --window-size=368,397 \
  --screenshot="C:\...\posts\2026-09-15-how-far-did-you-scroll\src\focus-card.png" \
  "http://localhost:8899/popup-real.html?preset=focus&only=focus"
npm run post posts/2026-09-15-how-far-did-you-scroll      # src/*.html → slides/*.png
```

`focus-card.png` is the real popup's Screen time card, lifted out by the store
generator's stand-in (`?only=focus`; 397 px is the height its `--dump-dom` pass
reports — re-measure if the card changes). `npx serve store/shots -l 8899` also
does for the server. Everything else in `src/` is static: `post.css` is the
look, `tape.js` draws the ticks from each slide's `data-` attributes and stands
the silhouettes from `shapes.js` on the tape's zero, so a change of scale moves
everything together.
