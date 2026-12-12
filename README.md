<h1 align="center">IGFocus</h1>

<p align="center"><strong>Instagram, on your terms.</strong></p>

<p align="center">
  A privacy-first browser extension that removes the parts of Instagram
  designed to keep you scrolling — and keeps the parts you actually came for.
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/pbebpecodjdihghkhpeeokidjjdbhafp"><img alt="Chrome Web Store users" src="https://img.shields.io/chrome-web-store/users/pbebpecodjdihghkhpeeokidjjdbhafp?label=Chrome%20users&color=7C3AED"></a>
  <a href="https://chromewebstore.google.com/detail/pbebpecodjdihghkhpeeokidjjdbhafp"><img alt="Chrome Web Store rating" src="https://img.shields.io/chrome-web-store/rating/pbebpecodjdihghkhpeeokidjjdbhafp?label=rating&color=7C3AED"></a>
  <a href="https://github.com/mota6em/igfocus/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/mota6em/igfocus/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-7C3AED">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6">
  <img alt="No telemetry" src="https://img.shields.io/badge/telemetry-none-16A34A">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-7C3AED"></a>
</p>

<p align="center">
  <img src="store/assets/chrome-screenshot-01.png" width="270" alt="IGFocus popup">
  <img src="store/assets/chrome-screenshot-02.png" width="270" alt="Ghost Mode">
  <img src="store/assets/chrome-screenshot-03.png" width="270" alt="Quiet mode">
</p>

IGFocus is a Manifest V3 extension for Chrome and Firefox, used by **350+
people** from the Chrome Web Store. It hides the feed, Reels, Explore,
suggested posts and vanity metrics; blocks "Seen" receipts, typing indicators
and story-view notifications; counts your screen time against a daily limit
you set; and saves photos, videos and stories at full resolution.

Everything runs locally. There is no account, no server, no analytics and no
ads — settings and statistics never leave your browser profile.

**[Install for Chrome](https://chromewebstore.google.com/detail/pbebpecodjdihghkhpeeokidjjdbhafp)**
· **[Install for Firefox](https://addons.mozilla.org/firefox/addon/igfocus/)**
· **[Website](https://motasem.dev/igfocus)**
· **[Privacy](https://motasem.dev/igfocus/privacy)**

## Highlights

Four composable modes, one tap each — combine them freely, undo any of them
instantly:

| Mode | What it does |
| --- | --- |
| **Quiet** | Hides the home feed, suggested posts, Reels and Explore. Messages, search and profiles keep working. |
| **Ghost** | Read DMs without sending "Seen", watch stories without joining the viewer list, no typing dots, no live-join notifications. |
| **Time** | Screen-time counting that only bills active, focused minutes, with a daily limit and three ways to be told you crossed it. |
| **Save** | A save button on photos, videos and Reels at the resolution the page loaded; whole stories and highlights in one click; MP3 extraction in-browser. |

Beyond the modes there are **39 individual settings** across 13 categories:
hide Stories everywhere, hide like/follower counts and comments, grayscale,
custom fonts and accent colour, block videos or images for a lighter page,
open straight into your inbox, pause everything for 15 minutes with
`Alt+Shift+Q`, and more. The interface is localised into **12 languages**
(including right-to-left), and the store listing into 34.

## Privacy model

Privacy is the product, so it is enforced by architecture rather than policy:

- **No backend.** The extension makes no requests of its own. There is
  nothing to breach, subpoena or sell.
- **Least-privilege permissions.** At install it asks only for `storage` and
  access to `instagram.com`. Download and media-host permissions are optional
  and requested at the moment a save feature is first enabled — never upfront.
- **Local-only data.** Settings live in `chrome.storage.sync`; screen-time
  history lives in `chrome.storage.local` (deliberately unsynced), is capped
  at 60 days, and can be deleted in one click.
- **Ghost Mode blocks before sending.** Receipts are stopped in the browser
  across all four transports Instagram uses — `declarativeNetRequest` rules,
  a page-world interceptor, and the SharedWorker channel — rather than hidden
  after the fact.

## Engineering

Built with **TypeScript (strict), React 18, WXT and Tailwind CSS**, targeting
Manifest V3 on Chromium and Firefox 128+ from a single codebase.

A few decisions worth noting:

- **Features are data, not code paths.** Every setting is declared once in
  `src/config/features.ts`; the popup UI, search index, grouping, badge counts
  and reset behaviour are all derived from that declaration. Adding a toggle
  is a config entry plus a CSS rule.
- **State survives worker death.** MV3 service workers and content scripts
  are killed when idle, so nothing is held in memory between events. State
  lives in storage and is re-read on wake; popup and page stay in sync by
  watching the same keys, with no messaging layer to drift.
- **DOM marks are recomputed, never trusted.** Instagram is a client-rendered
  SPA that reuses DOM nodes across navigations, so element classification
  (story tray, suggested post, unread badge) is rebuilt from scratch on every
  pass, with geometry read before anything is unhidden to avoid flicker.
- **Honest screen time.** A lease system in the background worker ensures two
  open tabs bill one minute per minute, background or idle tabs bill nothing,
  and the total can only ever under-count.
- **Bundle discipline.** Page-facing copy is split from the popup dictionary
  so content scripts don't parse 130 kB of translations on every page load.

The full design rationale — Ghost Mode's four blockers, the focus lease, DOM
marking, media harvesting, and more — is documented in
**[docs/ENGINEERING.md](docs/ENGINEERING.md)**.

## Development

Requires Node 20.12+ (an `.nvmrc` is included).

```bash
nvm use
npm install        # also runs `wxt prepare` via postinstall
npm run dev        # Chrome with the extension loaded, HMR enabled
npm run dev:firefox
npm run build      # production build → .output/chrome-mv3
npm run zip        # packaged for the Web Store
```

Load a production build manually via `chrome://extensions` → Developer mode →
Load unpacked → `.output/chrome-mv3`.

### Testing

```bash
npm run check      # typecheck + all 24 check suites
```

The check suites in `tools/` are dependency-light Node scripts that exercise
the real code against captured Instagram payload shapes and jsdom page
fixtures: Ghost Mode interception across every transport, screen-time
arithmetic across DST boundaries, DOM marking against real feed/Explore
fixtures, media candidate selection, MP3 encoding, localisation completeness,
and store-listing constraints. They run in CI-friendly fashion with no browser
required.

## Project status

- **Current release:** 1.5.1, live on the Chrome Web Store and Firefox Add-ons
- **Users:** 350+ and growing
- **In development:** Anti-Unsend logger, chat archive export and Story
  Auto-Liker are implemented and tested but currently disabled in the shipped
  build while they are hardened
- **Maintained by:** [Motasem](https://github.com/mota6em) — designed, built
  and shipped solo, end to end: product, extension, store presence and support

## Contributing

Issues and pull requests are welcome. If Instagram changes its DOM and a
toggle stops working, an issue with the page URL and what you expected is the
fastest path to a fix. Please run `npm run check` before opening a PR.

If IGFocus saved you an hour of scrolling, you can support development via
[PayPal](https://paypal.me/mota6em), [Revolut](https://revolut.me/mota6em) or
[Ko-fi](https://ko-fi.com/mota6em).

## License

Copyright © 2026 Motasem AbuBaraka.

IGFocus is free software, licensed under the
[GNU Affero General Public License v3.0](LICENSE). You may use, study, modify
and redistribute it, provided derivative works — including hosted or
network-served versions — remain available under the same license with their
source code.

---

<sub>IGFocus is an independent project and is not affiliated with, endorsed by
or sponsored by Instagram or Meta.</sub>
