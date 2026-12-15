# Local metrics and the first-run journey

IGFocus has no server and no analytics. The extension's own requests go only to
Instagram and its media hosts. The what's-new and goodbye pages it opens on
motasem.dev carry only the language and the version number. Everything below
lives in `chrome.storage.local` in one browser. It is never synced, never
uploaded and never read by anyone but the extension. Removing IGFocus deletes
all of it.

This file lists everything IGFocus counts, why it counts it, and what reads it.
If a field is not in this file, IGFocus does not store it.

## What is stored

| Key (`local:`) | Shape | Written when | Read by | Purpose |
|---|---|---|---|---|
| `journey` | `{ v, installedAt, onboardedAt?, firstOnAt?, firstOnFrom?, firstResultAt?, reofferedAt?, welcomedDay? }` | install; first switch on; first thing IGFocus did on the page; the one re-offer; a welcome back | popup, page | Decides which single card to show: the suggestion, the "open Instagram" bridge, the week card or a welcome back |
| `daily` | `{ "YYYY-MM-DD": { hidden, story, dm, typing, live, saved, visits } }`, last 60 days | every time IGFocus hides, blocks or saves something; one visit a day with something on | popup tiles, week strip, streak, recap, achievements | The counts behind every number in the panel |
| `totals` | the same counters, summed for all time | the same | achievements | Badges like "100 hidden" |
| `focusDays` | `{ "YYYY-MM-DD": { ms, … } }` | only while Time mode is on, a tick per active minute on Instagram | Time tile, week line, "time saved" | Screen time. Only you see it |
| `achievements`, `streakNoted`, `recapWeek`, `reoffered`, `installedAt`, `firstRunDone` | timestamps and flags | as named | popup, page | Show each note at most once |

Every field is a time, a day key or a number. None of them is a URL, a handle,
a message, a caption, a picture or anything else from Instagram.

`firstOnFrom` is one of `onboarding`, `popup`, `suggest`, `page` or `unknown`.
It records which surface did the job, so a later release can see in a local
debug build whether the one-click suggestion is the path people take. It is
never sent anywhere.

## The first-run funnel, as local events

The funnel the retention work targets is install → popup → first switch →
first result on Instagram. Each step is one first-time-only timestamp:

1. `installedAt`, set by `runtime.onInstalled` (`install`).
2. `onboardedAt`, set when the welcome page or the first-visit card is
   answered, or when something is switched on.
3. `firstOnAt` and `firstOnFrom`, set the first time anything is switched on.
4. `firstResultAt`, set the first time the background records a non-visit
   count (IGFocus hid, blocked or saved something on the page), or the first
   minute Time mode counts.

The popup reads these to choose its top card:

| State | Card |
|---|---|
| Nothing on | **Start with Quiet**: one button turns Quiet on. Any tile below still works |
| On, no `firstResultAt` | **Now open Instagram**: focuses the open Instagram tab (no reload) or opens one |
| On, with a result | The week card: streak, the last 7 days as dots, and time saved when it was measured |

## Re-engagement, decided on the device

Everything here is decided from the fields above, on the device:

- **Welcome back.** On the first Instagram visit after 3 or more days away, for
  someone IGFocus had already worked for, one note says how long they were away
  and that their settings are still on. It shows at most once a day.
- **The one re-offer.** An install that was set up, or waved through with "Not
  now", and still has nothing on 3 days later sees the first-visit card once
  more. That is the only repeated nudge, and it happens once per install.
- **Streak and weekly recap.** These existing notes are unchanged: a streak
  note from day 2, and a recap once a week.

There are no notifications, no alarms, no emails and no badge nags. Every note
appears on instagram.com while the person is already there. Page notes can be
switched off (`pageNotes`).

## Time saved is measured, not estimated

"Time saved" appears only when Time mode was on for the whole comparison: the
last 7 days against the 7 days before them, and only when this week is at least
one minute lower. With Time off there is no number, and the week card says
that turning Time on shows it. IGFocus never converts hidden posts into
minutes.

## Migration (installs from before 1.6)

On update, and on the first read anywhere, a missing `journey` is rebuilt from
data that already exists:

- any switch on: `onboardedAt` and `firstOnAt` = install time, `firstOnFrom = 'unknown'`
- any non-visit count in `totals`: `firstResultAt` = install time
- `firstRunDone` set: `onboardedAt` = install time
- no `installedAt` (very old installs), or a time in the future: now

Nothing is re-asked of an existing user, and none of them sees the bridge.
`tools/check-journey.mjs` covers each case.

## What the store's numbers can and cannot tell you

The Chrome Web Store and GA (on motasem.dev pages only) count installs, weekly
users and page views. They cannot see any of the fields above, by design. To
judge this release, compare the store's weekly users and the GA "returning"
share for the 2 to 3 weeks before and after it ships.
