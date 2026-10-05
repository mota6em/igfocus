# Posts

The library of @getigfocus's social posts, one folder per post, newest last.
Read the index and the last few `post.md` files before making a new one: the
account should read as one voice with many angles, not one template with many
features.

## What each folder holds

```
posts/<yyyy-mm-dd>-<slug>/
  post.md       territory, hook pattern, mechanic, visual style, tone, CTA,
                caption style; every slide's copy; the caption, alt text and
                search line; every fact and where it comes from; how to rebuild
  src/          the slides as static HTML (NN-name.html) plus their CSS, scripts
                and any picture of the real product they use
  slides/       NN.png, 1080×1350 — what gets uploaded
```

`npm run post posts/<folder>` renders `src/*.html` into `slides/` with the same
headless Chrome the store assets use (`tools/gen-post.mjs`). A slide that shows
the product shows the real popup: lift the card out with the store generator's
stand-in (`store/shots/popup-real.html?preset=…&only=…`) and keep the PNG in
`src/`, never a mock-up.

## The rules every post is held to

- **Truth over virality.** Exaggerate the presentation, never the facts. No
  invented statistics, studies, user numbers, reviews or capabilities; anything
  "coming soon" in the panel is not pictured. `post.md` lists each fact and its
  source, and says which figures are demo values.
- **The product is not always the hero.** Some posts are about attention,
  Instagram culture, focus, or a relatable moment, and mention nothing. If the
  post is good without IGFocus, IGFocus stays out.
- **Rotate.** Across the index below, vary the territory, the hook pattern, the
  mechanic, the visual style, the slide count and the CTA. Two consecutive posts
  should not share a background, a typographic layout or a headline structure.
- **Earn the swipe.** The first slide must create curiosity, recognition,
  surprise, tension or an opinion. No "Meet IGFocus", no "5 ways to…".

## Territories

Attention · Instagram culture · Focus · Digital wellbeing · Relatable ·
Discovery · Product · Building · Experiments

## Index

| Date | Post | Territory | Hook pattern | Mechanic | Visual style | Slides | CTA |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-09-15 | [How far did you scroll today?](2026-09-15-how-far-did-you-scroll/post.md) | Discovery (+ product on slide 8) | question nobody has been asked, then a reframe | layer-by-layer reveal against one line (a tape measure) | visual metaphor / data diagram: yellow tape, near-black ground, condensed numerals, flat silhouettes | 9 | link in bio + share nudge |
