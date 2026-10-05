# IGFocus — Follower Tracker Build Prompt

## What this is
A new IGFocus feature that watches the follower and following lists of **any profile the user can see** — their own account, a public account, or a private account they follow — and alerts them when something changes: someone new follows the watched profile, someone stops following it, or the watched profile follows / unfollows someone.

It is a watchlist, not a scraper. Everything stays in this browser. Nothing is uploaded, no third-party API, no "unlimited" mode.

Read the repo before writing anything. This is not greenfield — it slots into an existing WXT + React + TypeScript extension with a config-driven feature list, a page-world harvester with a nonce handshake, a background service worker that already routes typed messages, and 34 languages of UI copy. Reuse those; don't build a second version of any of them.

## Where it lives in the existing code
- **Feature config** — add a `tracker` category to `CATEGORIES` in `src/config/features.ts` (`column: 'unique'`, icon along the lines of `users` or `radar`), with a master toggle `followerTracker` and its children, the same shape as `ghostMode` and its children. The toggle list renders itself from this array; do not hand-build a row.
- **Data model + pure logic** — new `src/config/tracker.ts` (types, limits, the diff function, interval maths). Pure functions, no browser APIs, so they can be unit-tested.
- **Storage** — new `defineItem`s in `src/lib/storage.ts`. All tracker data goes in `local:` (like `focusDays`), never `sync:` — it is per-browser, potentially megabytes, and a follower list synced to another machine is a leak.
- **Messages** — new message types in `src/lib/messages.ts`; the handler switch lives in `entrypoints/background.ts` next to the existing ones.
- **Fetching** — from a content script running in an instagram.com tab, so requests carry the user's own session cookies. Do not fetch from the service worker: Instagram's private endpoints want `x-ig-app-id`, `x-csrftoken` (read from the `csrftoken` cookie), `x-requested-with: XMLHttpRequest` and the page's session; a tab already has all of that.
- **Passive harvest** — extend `HarvestKind` in `src/config/harvest.ts` with `'friendships'` so the page-world interceptor in `entrypoints/media.content.ts` also hands over any follower/following pages Instagram fetches on its own (the user opening a "Followers" dialog). Same nonce handshake, same inert-by-default rule: it reads nothing until the isolated world names the kind as switched on.
- **Profile-page button** — an "Watch this profile" affordance injected on the profile header, following the injection + `MutationObserver` + SPA-navigation patterns in `entrypoints/mediaui.content.ts`. Do not add a third injection style.
- **Popup** — a new panel component in `src/components/` (look at `UnsendLog.tsx` and `FoundersWall.tsx` for how a unique-column card carries something richer than toggles), wired from `CategoryCard.tsx`.
- **Copy** — every string through `src/lib/i18n.ts`, keys added for all 34 languages, key names in the existing `feature.*` / section style.

## Instagram surface (verify, then pin in code)
The two paginated JSON endpoints, called with the numeric user id:

```
GET /api/v1/friendships/{userId}/followers/?count=50&max_id={cursor}&search_surface=follow_list_page
GET /api/v1/friendships/{userId}/following/?count=50&max_id={cursor}
```

Each returns `{ users: [{ pk, username, full_name, is_private, is_verified, profile_pic_url }], next_max_id, big_list, page_size, status }`. Stop when `next_max_id` is absent. Resolve a username to an id via `/api/v1/users/web_profile_info/?username=` (needs `x-ig-app-id: 936619743392459`) — check both against the live site before building on them, and keep the paths in one constants file so a rename is one edit.

Treat every response as untrusted input: validate shape, cap array lengths, never `innerHTML` a username or full name.

## Data model
```ts
interface WatchedProfile {
  id: string;            // Instagram numeric pk
  username: string;      // last seen; can change
  fullName: string;
  avatar: string | null;
  isSelf: boolean;
  isPrivate: boolean;
  track: { followers: boolean; following: boolean };
  notify: boolean;
  addedAt: number;
  lastCheckedAt: number | null;
  lastOkAt: number | null;
  status: 'ok' | 'checking' | 'stale' | 'no-access' | 'too-big' | 'rate-limited' | 'paused';
  counts: { followers: number; following: number } | null;
}

interface Snapshot {
  profileId: string;
  list: 'followers' | 'following';
  takenAt: number;
  ids: string[];         // sorted, for cheap set diff
  complete: boolean;     // false if pagination was cut short — never diff against a partial one
}

interface KnownUser { id: string; username: string; fullName: string; avatar: string | null; seenAt: number }

interface ChangeEvent {
  id: string;
  profileId: string;
  list: 'followers' | 'following';
  kind: 'gained' | 'lost';
  userId: string;        // the account that appeared or disappeared
  at: number;
  read: boolean;
}
```

Store: `local:trackerProfiles` (`WatchedProfile[]`), `local:trackerSnapshots` (latest complete snapshot per profile × list — keep only the latest, plus at most the previous one for undo/inspection), `local:trackerUsers` (`Record<id, KnownUser>`, a shared dictionary so ids in snapshots and events resolve to names), `local:trackerEvents` (`ChangeEvent[]`, capped at 500, oldest dropped), `local:trackerChecks` (per profile, the last 30 `{ at, followers, following, trigger: 'manual' | 'scheduled' | 'catchup' | 'passive' }` for the sparkline and the feed headers), `local:trackerBudget` (today's request count and last-429 time).

Request `unlimitedStorage` in `wxt.config.ts` so `chrome.storage.local` isn't capped at 10 MB, and still enforce your own caps (below).

## The diff
Pure function in `src/config/tracker.ts`:

```ts
diffSnapshots(prev: Snapshot, next: Snapshot): { gained: string[]; lost: string[] }
```

Only when both are `complete` and for the same profile × list. The first snapshot of a profile produces no events (nothing to compare against) — the UI says "Baseline saved · N followers" instead.

A "lost follower" cannot be told apart from a deactivated, deleted, or blocked account from the list alone. Label the event neutrally in the UI ("no longer follows" / "no longer in list"), and if the id later reappears, add a `'gained'` event rather than trying to be clever.

## Two ways to check: on demand, and on a schedule
**Check now** — every watched profile has its own "Check now" button, and the panel header has "Check all". Pressing it starts a run immediately in the open Instagram tab and the row turns live: a thin progress bar with "Reading followers · 350 / 1 240", then "Comparing…", then the result lands in the Alerts feed with a highlight sweep. If no Instagram tab is open, the button says "Open Instagram to check" and opens one on click — that is the only time the extension opens a tab, and only because the user asked.

**Auto-check** — `trackerSchedule` option:
- Off (manual only)
- Every 6 h · Every 12 h
- **Daily at a set time** (default: 09:00, a time picker in the panel) — this is the headline option; show it as "Daily at 09:00" in the card summary.
- Weekly on a set day

Implementation: one `chrome.alarms` alarm (`alarms` permission), re-created whenever the option changes. When it fires, the background looks for an open `instagram.com` tab and messages its content script with the profiles due. If there isn't one, it marks them `stale` and the popup shows "Missed the 09:00 check — open Instagram and it will catch up"; the next time an Instagram tab loads, the content script asks the background whether anything is due and runs the catch-up itself. Never open tabs or use an offscreen document for a scheduled run.

Both paths run the same code: the content script processes profiles **one at a time** under the shared budget (below), reporting progress and each snapshot back to the background over messages; the background does the diff, writes storage, emits notifications. The content script never writes tracker storage directly.

## Rate limits and being a good citizen
This is the part that decides whether the feature survives contact with Instagram. Hard rules, in code, not in comments:

- 2–4 s randomised delay between pages; 20–40 s between profiles.
- Daily budget of 400 list-page requests per browser, stored in `local:trackerBudget`, reset at local midnight. When spent, everything goes `paused` until tomorrow with a visible reason.
- On HTTP 429, any `checkpoint_required` / `challenge_required` / `login_required` body, or a redirect to a login/challenge page: stop immediately, mark the profile `rate-limited`, and back off — 1 h, then 4 h, then 24 h — before trying anything again. Never retry in a loop.
- Size cap: a list above 5 000 entries is not tracked (`too-big`). Offer to track only the smaller of the two lists when one side fits.
- Watchlist cap: 10 profiles.
- Skip checks entirely while the tab is hidden **and** the alarm-triggered run would exceed 30 % of the daily budget; otherwise a background tab is fine.
- Passive harvest is free: when the user opens a followers dialog themselves, the interceptor forwards pages, the background stitches them, and if they cover the full list (pages until no `next_max_id`), it counts as a complete snapshot at zero budget.

## Access rules
On add, resolve the profile and check access before tracking:
- own account → everything allowed;
- public account → allowed;
- private account the user follows → allowed (`friendship_status.following === true`);
- private account the user does not follow → `no-access`, with the reason shown in the UI, and no requests made after that check.

If a tracked private account later revokes access (user unfollowed or was removed), the next check returns an empty or forbidden list — recognise that (`status !== 'ok'`, or a zero-length list for a profile whose count is non-zero) and set `no-access` instead of recording a mass "lost" event.

## Alerts — the part people open the popup for
Every check that finds something writes a **check summary** plus its events, and the Alerts feed is the first thing the tracker card shows when there is anything unread.

**Desktop notification** (`notifications` permission) — one per check per profile, never one per person. Title is the profile, body is the headline: "@handle · 3 new followers, 1 gone · followed 2 accounts". Use the profile's avatar as the icon. Clicking opens the popup on the Alerts feed scrolled to that check. Per-profile `notify` bell plus the global `trackerNotify` toggle; respect both.

**Badge** on the action icon — count of unread alerts, cleared when the feed is opened.

**Alerts feed** (in the panel):
- Grouped by check, newest first. Each group has a header: avatar, @handle, time ("Today 09:00 · daily check" / "Just now · manual check"), and count pills — green `+3 followers`, red `−1 follower`, blue `→ 2 following`, grey `no change`.
- Under the header, one row per account: avatar, @username, full name, and the verb in plain words — "started following @handle", "no longer follows @handle", "@handle started following them", "@handle unfollowed them". Rows link to the account on Instagram.
- **Mutual-follow hints**: if a lost follower is someone the *user* still follows, tag the row "you still follow them"; if a new follower follows the user back, tag "follows you back". Cheap to compute from the snapshots already stored.
- "No change" checks collapse to a single quiet line so a month of daily checks with nothing happening doesn't bury the real ones.
- Unread groups carry a left accent bar; a "Mark all read" link at the top.
- Filter chips: All · Followers · Following · one chip per watched profile.
- A short **count trend** per profile in the watchlist row: last 7 checks as a sparkline with the delta ("1 240 · ▲ 12 this week"). Reuse the meter/sparkline styling from `FocusMeter.tsx` rather than adding a chart library.

## UI
**Feature card (Follower Tracker, unique column)**
- Master toggle `followerTracker` — "Watch follower lists" — description: "Checks the lists on a schedule, or whenever you ask, while Instagram is open. Stays in this browser."
- `trackerSchedule` select (Off / 6 h / 12 h / Daily at… / Weekly on…) with the time or day picker inline when relevant.
- `trackerNotify` toggle: "Desktop notification when something changes".
- Collapsed card summary line: "3 profiles · Daily at 09:00 · 2 unread alerts".
- The panel has two tabs, **Alerts** (default when unread > 0) and **Watchlist** (default otherwise).
  - **Watchlist** — rows with avatar, @handle, "Followers 1 240 · Following 312", the sparkline, a status pill (Checked 2 h ago / Next 09:00 / Stale / No access / Too big / Paused until 9:00), and actions: **Check now**, notify bell, remove. While a check runs, the row shows the progress bar described above. Add row at the top: a username input with "Watch" (resolves the profile, shows avatar + counts + access verdict before confirming), plus the injected profile-page button.
  - **Alerts** — the feed described above.
  - Empty states that say what to do: "No profiles watched yet — open a profile on Instagram and press Watch, or type a username here." / "Nothing new. Next check daily at 09:00, or press Check now."
- Same type scale, spacing, tokens and motion rules as the rest of the popup; `prefers-reduced-motion` respected (the highlight sweep and progress bar degrade to static states); every control keyboard-reachable with a visible focus ring; the feed is a list, not a table of divs.

**Profile page button**
- Injected next to the follow/message buttons on `/{username}/` pages. States: "Watch" → "Watching ✓ · 1 240" (the follower count from the last snapshot). Second press offers "Check now" and "Stop watching" (confirm only when there is history to lose). Hidden while the master toggle is off. Re-applied on SPA navigation.

## Privacy line, written into the store listing and the card description
- Only lists the user can already open on Instagram; the extension has no access the user does not have.
- Data never leaves the browser; nothing is synced.
- A "Delete all tracker data" button in the panel wipes every `local:tracker*` item.

## Files you will touch or create
- `wxt.config.ts` — add `alarms`, `notifications`, `unlimitedStorage`.
- `src/config/features.ts` — category + `followerTracker`, `trackerSchedule`, `trackerScheduleAt`, `trackerNotify`.
- `src/config/tracker.ts` — new; types, caps, `diffSnapshots`, budget maths, backoff schedule, endpoint constants.
- `src/config/harvest.ts` — add `'friendships'` kind.
- `src/lib/storage.ts` — five `local:` items.
- `src/lib/messages.ts` — `TRACKER_CHECK`, `TRACKER_PROGRESS`, `TRACKER_SNAPSHOT`, `TRACKER_RESOLVE`, `TRACKER_HARVEST`, `TRACKER_DUE`, plus reply types.
- `entrypoints/background.ts` — alarm from the schedule option, dispatch to a tab, catch-up on `TRACKER_DUE`, diff + write, notifications, badge.
- `entrypoints/tracker.content.ts` — new; runs the paginated fetches under the budget, reports snapshots.
- `entrypoints/media.content.ts` — forward friendships pages when the kind is on.
- `entrypoints/mediaui.content.ts` (or a new `trackerui.content.ts` if the file is already too big) — profile button.
- `src/components/TrackerPanel.tsx` — new; wired from `CategoryCard.tsx`.
- `src/lib/i18n.ts` — all new keys in all 34 languages.
- `src/config/presets.ts` — the tracker stays off in every preset; it is opt-in.

## Acceptance
- Add own account → baseline saved, no events. Unfollow someone from another device → after the next check, exactly one "now follows" removal event and a notification; refollow → one "gained" event.
- Add a public account with < 5 000 followers → baseline; a private account you don't follow → `no-access`, zero list requests made.
- Pull the network cable mid-pagination → snapshot marked incomplete, no diff, no events, status `stale`.
- Inject a fake 429 → profile goes `rate-limited`, alarm-triggered checks skip it until the backoff passes, popup shows "Paused until …".
- Spend the daily budget → everything pauses with a reason; midnight resets it.
- Open the followers dialog on Instagram manually and scroll to the end → a complete snapshot appears with the budget untouched.
- `diffSnapshots` and the budget/backoff helpers have unit tests.
- Master toggle off → alarm cleared, profile button gone, no requests, data retained until "Delete all".
- Set "Daily at 09:00", close Instagram overnight, open it at 10:00 → the catch-up check runs once, the alert says "Daily check · ran late".
- Press Check now on a 1 200-follower profile → progress bar advances through pages, result appears in Alerts within a minute, badge increments, notification fires.

## Out of scope for this pass
Full growth charts beyond the 7-check sparkline, exporting lists, a standalone "who doesn't follow back" view (the mutual hints in the feed are enough for now), tracking likes or story viewers, more than 10 profiles, intervals under 6 h. Leave hooks (the `KnownUser` dictionary and per-check `counts`) so the chart is a later addition, not a rewrite.
