# Reading a year at a time: the script change

Status (Jan 2, 2027): the script side is built in `apps-script/Code.gs` and `apps-script/SignIn.gs` on `test`, and
checked against the old answers on made-up data of the real size. Nothing here is in the live script yet. The web side
that uses it is on `test` only, and works with the current script and the new one. A deploy needs the owner's yes and
their own press of Deploy.

## What the review changed (Health Sync thread, owner of `apps-script/`)

- **The user column isn't always first.** `readAnswer_` compared `user` with column 0, which is right for the Health
  tabs but not for `workout_logs` (its `user_id` is column 1). It now uses each tab's own `user_id` column.
- **The old script answers `healthNew` with "Unknown tab: undefined"**, not "Unknown action", signed in or not. The
  web app's fallback must catch both.
- **A narrowed read that matches most of the tab** (a whole-history read of one person) reads the whole tab once, as
  does one with more than 40 separate runs of rows. Both give the same answer as before.
- **`healthNew` counts `total`** (every new workout, not only the 300 sent) and never repeats a workout id.
- **Two tabs at once:** both may get the same new workouts from `healthNew`. That's safe because the web app saves them
  with `upsertMany` by log id, which replaces rather than adds. As today, a log removed in one tab between the other
  tab's check and its save could come back; the window is a few seconds and only on a first import.

## Why

The owner's target (Jan 2): opening a page reads at most about a year of rows, and only All (or an older period)
reads more. After the web fix of Jan 2, the Apple Health daily numbers meet it. Three reads still don't:

| Read | What it costs now | Why |
| --- | --- | --- |
| `workout_logs` | every workout ever logged, on every page that shows workouts | the script narrows only Apple Health tabs |
| Import check (`health_workouts` without details) | every Apple Health workout, on every page load | the web app compares all of them with the log to find new ones |
| Every read, server side | the script reads the whole tab, all columns, before narrowing | `readRows_` reads the full grid |

With the owner's history (about 2,100 workouts since 2017) the first two are about 1 MB per page load. The third is
why a read takes 1 to 6.6 seconds even when it sends back little.

## The change, in three parts

### 1. `workout_logs` narrowed by dates, like the Apple Health tabs

- Add `workout_logs: 2` to the map of date columns that `readAnswer_` narrows (today `HEALTH_DATE_COL`). Rename it
  to something like `DATE_COL` and keep `HEALTH_DATE_COL` pointing at it, or check both, so `ownReq_` in `SignIn.gs`
  still sets `user` for these tabs.
- A read of `workout_logs` may then carry `user`, `from`, `to` and `ids` (log ids), exactly as the Apple Health tabs
  do, and answers `filtered: true` with `first` and `last`.
- A read with none of them answers the whole tab as today, so nothing else changes.

### 2. New Apple Health workouts found by the script

New read-only action `healthNew` (no lock, like `read`):

- Request: `{ action: "healthNew", user }`. With Google sign-in on, `signedIn_` sets `user` to the signed-in person
  and lets the action through, as it does for `read`.
- The script reads only the id columns: `workout_logs` columns `id` and `user_id`, and `health_workouts` columns
  `user_id` and `workout_id` (see part 3).
- Answer: `{ ok: true, rows }`, the `health_workouts` rows of this person whose `workout_id` has no
  `health-<workout_id>` row in `workout_logs` for this person (removed logs count as present, so a removed one stays
  removed). Rows keep every column, `details_json` included, so the web app needs no second call. Cap it at 300
  rows per answer with `more: true` when there are more; the web app asks again after saving those.
- Usually this answers 0 to 5 rows. After a big history send, the first few loads import in batches of 300.

### 3. Reading less of the Sheet for each call

`readRows_` reads every cell of the tab. For a narrowed read, read the narrowing columns first, then only the rows
that match:

1. Read the `user_id` column and the date column (or the id column for `ids`) with one `getRange(2, col, n, 1)` each.
2. Work out the matching row numbers and group them into runs of consecutive rows.
3. Read each run with one `getRange(start, 1, length, width)`. Health Sync appends roughly in date order, so a year
   is usually a few runs. With `omit: ["details_json"]`, read the columns before it and after it separately and leave
   that column blank, so the long details never leave the Sheet.
4. Compute `first` and `last` from step 1, without reading any other column.

`healthNew` uses steps 1 and 2 only on the id columns, and step 3 for the new rows.

Optional later, if reads are still slow: keep step 1's columns in `CacheService` (per tab and user, at most 100 KB a
key, so split by year), and drop those keys in every write path (`append`, `upsert`, `upsertMany`, `saveHealth_`).

## What the web side does (on `test`)

All of it falls back to today's behaviour when the script answers the old way, so it is safe before the deploy.

- `workout_logs` reads ask for `user`, `from` and `to`. An answer without `filtered` is the whole tab, kept as
  covering every date (what happens today). A filtered answer is kept as a span; an older period fetches only the
  days it doesn't have, as the Apple Health reads already do (`lib/store/sheets.ts`).
- The import check asks `healthNew` first. An "Unknown action" answer falls back to today's check (every Apple
  Health workout without details), once per page load.
- Pages ask for workout logs by period, like the daily numbers: from Jan 1 of last year by default, older only for
  All or an older period (`DataSpan` in `components/HabitStatsView.tsx`). Figures over all history (best times, the
  Over time average, Compare) say "since" the oldest loaded month until older days are in.
- Pairing a typed workout with its Apple Health workout fetches full rows only for typed workouts in the loaded
  period, not for every typed workout ever.

## How to check it after the deploy

1. Open the dashboard: no read should return more than about a year of `workout_logs` rows, and `healthNew` should
   return a handful of rows or none.
2. Open a run page on Year, then All: All should read the older years once, and the totals should match the old page.
3. Log a workout and remove one: both should show at once, as today.
