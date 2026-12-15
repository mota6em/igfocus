# Changelog

All notable changes to IGFocus are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions match
the Chrome Web Store / Firefox Add-ons releases.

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
