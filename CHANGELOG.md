# Changelog

All notable changes to IGFocus are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions match
the Chrome Web Store / Firefox Add-ons releases.

## [Unreleased] - first-run and retention

### Added

- One-click start: with nothing on, the panel leads with "Start with Quiet"
  and a single button. The welcome page and the first-visit card on Instagram
  list Quiet first and already ticked, so setup is one click
- "Now open Instagram" card: after the first switch, until IGFocus has done
  something on the page, the panel points at Instagram (it focuses an open
  tab without reloading it, or opens one)
- Week strip: the last 7 days as dots with "Active n of the last 7 days";
  "time saved" (less Instagram than last week) is shown only when Time
  mode measured it, and nothing is estimated
- Welcome back: one note on Instagram after 3 or more days away, saying
  everything is still on
- One local re-offer of the first-visit card when an install still has
  nothing on 3 days after setup
- Local-only journey record (`local:journey`, timestamps only), documented
  with every other stored metric in `docs/LOCAL-METRICS.md`. No server, no
  analytics
- `npm run check:journey`: fresh install, migration, welcome back, re-offer,
  one-click Quiet and the new copy in all 12 languages

## [1.5.3] - Unreleased

### Changed

- Store name and summary rewritten around what people search for: hiding
  the feed, Reels and Explore, Ghost Mode with no "Seen", and focus
- The package now carries only the 13 locales whose panel IGFocus actually
  ships (12 languages; Portuguese for Brazil and Portugal), so the store's
  "Languages" line no longer claims 34
- New store screenshots, promo tile and marquee

## [1.5.1] - 2026-11-29

Current public release on the Chrome Web Store and Firefox Add-ons.

### Added

- Four composable modes: Quiet, Ghost, Time and Save
- Ghost Mode: block DM read receipts, story-view receipts, typing indicators
  and live-join notifications before they leave the browser
- Screen-time counting with a daily limit (nudge, fade or curtain)
- Hide feed, suggested posts, Explore, Reels, Stories, comments and
  like/follower counts, each as an individual setting
- Save photos, videos, Reels, stories and highlights at full resolution;
  in-browser MP3 extraction
- Interface localised into 12 languages; store listing into 34
- Pause the hiding for 15 minutes with `Alt+Shift+Q` (Ghost Mode and the
  timer stay on)

### Notes

- Anti-Unsend logger, chat archive export and Story Auto-Liker are
  implemented and tested but disabled in this release while they are
  hardened.
