# Featured badge nomination — IGFocus

Paste-ready answers for Chrome Web Store One Stop Support.
Form: https://support.google.com/chrome_webstore/contact/one_stop_support

## Facts fields

| Field | Value |
| --- | --- |
| Item name | IGFocus — Distraction-Free Instagram, Ghost Mode, Story Saver, Screen Time |
| Item ID | pbebpecodjdihghkhpeeokidjjdbhafp |
| Store URL | https://chromewebstore.google.com/detail/pbebpecodjdihghkhpeeokidjjdbhafp |
| Developer account | mota6em@gmail.com |
| Homepage | https://motasem.dev/igfocus |
| Privacy policy | https://motasem.dev/igfocus/privacy |
| Support | https://github.com/mota6em/igfocus/issues |
| Source | https://github.com/mota6em/igfocus (MIT) |

## Message body

Subject: Featured badge consideration — IGFocus (pbebpecodjdihghkhpeeokidjjdbhafp)

Hello,

I would like IGFocus to be considered for the Featured badge. It is a
Manifest V3 extension that gives people control over Instagram in the browser:
four modes, one tap each — Quiet hides the feed, Reels, Stories and Explore;
Ghost stops read receipts, story-view receipts and typing indicators; Time
counts the minutes and enforces a daily limit; Save downloads a story or Reel
at full resolution. Everything is off until the user turns it on, and every
switch is reversible.

Against the three things the review checks:

ADHERENCE TO CWS BEST PRACTICES

1. Minimal permissions. Two permissions at install (storage,
   declarativeNetRequestWithHostAccess) and one host, *://*.instagram.com/*.
   downloads and the media hosts are declared optional and requested when a
   save switch is thrown, never at install.
2. No data collection. No telemetry, no analytics, no account, no remote
   server, no remotely hosted code. Nothing leaves the browser; all state is
   chrome.storage. The privacy disclosures in the dashboard say exactly that.
3. Open source under MIT, so every claim above is verifiable:
   https://github.com/mota6em/igfocus
4. Complete, first-party listing assets: five 1280x800 screenshots, a 440x280
   small promo tile and a 1400x560 marquee, plus a store listing localised
   into 12 languages and a manifest name and summary localised into 34 — each
   written for that language, not machine-translated.

INTUITIVE USER EXPERIENCE

5. One 400px popup, read top to bottom: an on/off switch, then a card showing
   what the extension has actually done for the user (items hidden this
   session, receipts stopped this week, minutes used against their limit),
   then the four modes, then every setting under six collapsed headings.
6. Nothing ever looks broken or locks anyone out. Where a page is hidden, a
   short card stands in its place saying the user chose it, with a link to
   their messages and a button that restores everything for fifteen minutes,
   after which it puts itself back.
7. First run is one decision, not a tour: the first Instagram page after
   install offers Quiet in one tap, or "not now" — and never asks again.

LATEST PLATFORM APIS

8. Manifest V3 throughout, built with WXT. Network-level blocking uses
   declarativeNetRequest dynamic rules under declarativeNetRequestWithHostAccess
   — rules are added and removed as the user flips switches — rather than
   blocking webRequest, so no request is ever inspected or rewritten by the
   extension. Service worker background, chrome.storage, chrome.downloads, and
   MAIN-world content scripts declared in the manifest rather than injected.

Thank you for taking a look.

Motasem Abubaraka
