# Context for anyone (or any AI agent) working on this app

Read this whole file before you change anything. It holds what you can't see from the code alone: what the app is for,
how it is published, the rules its owner set, what was dropped on purpose, and what is still open. It describes how things
work **now**. How they got here is in the commit messages.

Last checked against the code: **Jan 2, 2027**. If this file and the code disagree, trust the code, then fix this file.

**Contents:** [1 The app](#1-the-app) · [2 Start here](#2-start-here) · [3 Branches and publishing](#3-branches-and-publishing) ·
[4 Where things live](#4-where-things-live) · [5 The data](#5-the-data) · [6 The Sheet script](#6-the-sheet-script) ·
[7 Google sign-in](#7-google-sign-in) · [8 Health Sync](#8-health-sync-iphone-app) · [9 Rules](#9-the-owners-rules) ·
[10 Decided and dropped](#10-decided-and-dropped) · [11 How to make common changes](#11-how-to-make-common-changes) ·
[12 Not in this repository](#12-not-in-this-repository) · [13 Working alongside others](#13-working-alongside-others) ·
[14 Still open](#14-still-open) · [15 Keeping this up to date](#15-keeping-this-up-to-date)

## 1. The app

A personal accountability web app. Its owner is **Manas**, who decides everything about it, tests it on a phone and a
laptop, and uses it daily. Other people may join later, so each person's data stays separate. You set goals, log what
you did in a few seconds, and see each day and the trends. Apple Health can log most of it for you.

There are two sites, built from two branches:

| Site | Address | Data |
| --- | --- | --- |
| Real app | https://mformanas.github.io/accountability/ | The Google Sheet, after signing in with Google |
| Test site | https://mformanas.github.io/accountability/test/ | Made-up sample data kept in the browser tab. No sign-in, never the Sheet. |

### What each page does today

| Page | Address | What it does | Main file |
| --- | --- | --- | --- |
| Dashboard | `/` | The person's name, the day's done count, a date picker, a three-dot menu, and four sections: **Daily goals**, **Nutrition**, **Cardio**, **Strength**. A tap on a goal opens its detail page. | `components/GoalProgressView.tsx` (loads, adds up), `components/IndiaDash.tsx` (draws) |
| Detail page | `/progress/section/?s=daily\|cardio\|strength\|nutrition&item=…&day=…` | One goal in full: banner, KPI cards, charts with their own period, and the list of entries. A switcher changes goal within the section. Nutrition shows its nutrients together. Move, Exercise and Stand share one page. | `components/SectionDetail.tsx`, `components/HabitStatsView.tsx` |
| Log a goal | `/log/?day=…&tab=daily\|meal\|cardio\|strength` | Log or edit any past day or today: daily goals, a meal, a run, ride or swim, daily moves, and strength workouts with sets, reps, weight, effort and a note. | `components/QuickLogPage.tsx`, `components/DayHistory.tsx` |
| Set goals | `/goals/` | Two tabs. **Setup**: Races, Weight goal (with nutrition targets), Daily goals, Cardio, Strength. Cardio says which of run, bike and swim a race plan already sets, and until when. **Calendar**: the training plan day by day, editable, with the weekly goals above it and each week's total. | `components/SetGoalsCalendar.tsx` |
| Connect Apple Health | `/health/` | Only the private sync link and the steps. Once data is coming in, the page and its menu line read **Apple Health connected**, with the latest day that came. | `components/HealthRoute.tsx` |
| First-time setup | `/welcome/` | For anyone with no goals and nothing logged: name, race (with every question Set goals asks about one), goals one at a time, Apple Health, then a tour led by the ninja. See [docs/ONBOARDING.md](docs/ONBOARDING.md). | `components/Welcome.tsx`, `components/GuidedTour.tsx` |
| Sign in | `/signin/` | Continue with Google. | `components/SignInChoice.tsx`, `components/GoogleSignIn.tsx` |

The three-dot menu holds, in order: Log a goal, Set goals, a divider, Connect Apple Health (or Apple Health connected), Sign out (when signed in),
Take the tour, and Style (Poster or Woodblock).

Addresses also take `/?day=` (the dashboard on a past day), `/log/?edit=` (an entry open for editing) and
`/goals/?preview=empty` (Set goals as someone new sees it, saving nothing). On a detail page `item` is a goal's row id, or
`rings`, `weight`, `homemeal`, `nutrients`, `others` or `custom-<goal id>`.

### Words used in the code

- **Demo** in the code mostly means the test site's sample data (`lib/demo.ts`, `isDemo()`). Say "test", not "demo", to
  the owner. **The styles are the exception:** `app/demo-styles.css`, `lib/demoStyle.ts` and `data-demo` style both sites.
- **Own goal** or `CustomGoal`: a goal a person made. It is a number (`track`), a yes or no (`check`) or a set of
  options (`options`, like Home meal: breakfast, lunch, dinner). It can sit in any of the four sections.
- **Category** or checklist item: the older name for a thing logged once a day. Daily logs still hang on these rows.
- **Split**: leg, push and pull days. **Daily moves**: push-ups, pull-ups, squats, dead hang.
- **His call**, with a date, in a comment: the owner asked for exactly this. Don't undo it without asking.

Some comments are older than the code around them. They may still say "demo only" or "the real page keeps the old
pages". Both sites run the same code, apart from the test site's sample data.

## 2. Start here

You need Node.js 20.9 or newer. No account or key is needed to work on the test site.

```bash
git clone https://github.com/mformanas/accountability
cd accountability
git checkout test            # all new work starts here
npm ci
NEXT_PUBLIC_SITE=test npm run dev
```

Open http://localhost:3000. You get the test site with a year of sample data. The Test box in the corner has **New
person** (the first-time setup), **Empty** and **Refill**.

Before you push, run both of these. There is no test suite and no linter:

```bash
NEXT_PUBLIC_SITE=test npm run build    # checks the design list, then writes the static site to out/
npm run typecheck
```

**Every change has to pass the design guard** (docs/DESIGN-SYSTEMS.md, "The guard"). The build stops when a font, color
or text size isn't in `docs/design-list.json`, or when one in it is gone (`npm run check` runs only that). Each push to
`test` is also compared with the real app in pictures, every page and pop-up in both styles: read `report.md` and look at
the pictures on the `look-check` branch before anything goes to `main`.

In a fresh clone, build (or start `npm run dev`) first. That makes `next-env.d.ts`, which the type check needs.

- `npm run dev` with `NEXT_PUBLIC_SITE` unset and no script address keeps data in the browser only. That runs the real
  app's code path with an empty store, without the first-time setup.
- **Don't point a local copy at the real script to try things.** What you log there lands in the owner's Sheet.
- The framework is Next.js 16 and differs from older versions. Read the note at the top of [AGENTS.md](AGENTS.md).
- Useful addresses on the test site: `?style=poster` or `?style=wood` picks the look, and `?net=slow`, `?net=fail`
  or `?net=ok` pretends a bad connection. The plain address shows the sample data. The Test box's pick (New person, Empty)
  is kept in the browser tab, so no link carries it; `?show=new`, `?show=empty` or `?show=sample` opens one directly.
  Old `?demo=` links still work on both sites.

## 3. Branches and publishing

- **`main` is the real app.** It changes only when the owner says so.
- **`test` is where all work goes.** Push there, then look at the test site.
- The owner sometimes asks for a fix straight on `main`. Merge `main` into `test` right after, so test never lacks it.

[docs/BRANCHES.md](docs/BRANCHES.md) has the exact commands. In short:

1. A push to `test` runs `.github/workflows/test-push.yml`, which starts `.github/workflows/pages.yml`.
2. `pages.yml` always runs from `main`. It builds both branches and publishes them together to GitHub Pages.
3. So every push to either branch rebuilds both sites, and a build error on either branch stops both from publishing.
   The real app then stays as it was. Check that the run is green after each push.
4. An edit to `pages.yml` itself does nothing until it is on `main`.

A browser can keep an old page for about ten minutes after an update. `lib/staleFiles.ts` handles the mismatch: a page that
is still opening gets a fresh copy. One that is already open never reloads by itself; its next link opens as a whole new page.

Other branches (`app-scaffold`, `fun-theme`, `journal-style`, `static-pages`) are left over from early versions. Ignore them.

**Way back:** commit `043ef0a` is v1.0, the version the owner approved on Jan 1, 2027. Commit `b8538e4` is the last
one before the real app moved to today's design. Neither has a tag.

## 4. Where things live

There is no server. The site is plain files, and the browser talks to a small script attached to a Google Sheet.

```
browser (GitHub Pages) ──POST JSON──▶ Apps Script web app ──▶ Google Sheet
Health Sync (iPhone)   ──GET / POST──▶        (same script)
```

| Folder | What's in it |
| --- | --- |
| `app/` | One small file per page, and the page-wide styles |
| `components/` | Everything on screen. A `.module.css` beside a component styles it. |
| `components/workout/` | Shared pieces: charts (`TrendChart`), the side panel (`DetailPanel`), edit and delete icons (`IconAction`) |
| `lib/` | Goals, plans, sums, dates, sign-in. No drawing. |
| `lib/store/` | Reading and saving. `index.ts` picks the store: `sheets.ts` (real), `demo.ts` (test), `memory.ts` (local). All follow `types.ts`. |
| `lib/api.ts`, `lib/workoutApi.ts` | What the pages call. Pages don't call the store for logs themselves. |
| `data/exercises.json` | The exercise library: name, muscle group, equipment, how it's measured, instructions |
| `apps-script/` | Copies of the script files that run on the Sheet |
| `ios/` | The Health Sync iPhone app |
| `docs/` | Longer notes: branches, design systems, first-time setup, Google sign-in, who is working on what |

Files worth knowing early:

| File | Why |
| --- | --- |
| `lib/goals.ts` | The built-in goals (`GOAL_FIELDS`), how a workout is sorted into leg, push or pull, how totals are added up |
| `lib/racePlan.ts` | Race plans, strength weekdays, own goals (`CustomGoal`) and what gets saved for them |
| `lib/raceSetup.ts`, `components/RaceFields.tsx` | The questions about a race, shared by the first-time setup and Set goals. Change a question here, not in one of the two. |
| `lib/healthConnected.ts` | Whether Apple Health counts as connected |
| `lib/goalOptions.ts` | Options goals: each option has a fixed bit in the day's number. Never reuse a bit. |
| `lib/picked.ts`, `lib/onboarding.ts` | What someone new sees, and who gets the first-time setup |
| `lib/healthImport.ts`, `lib/healthLink.ts` | Turning Apple Health workouts into logs, and joining them with typed ones |
| `lib/handLogs.ts` | Typed water and meals, and how they add up with Apple Health |
| `lib/unsent.ts`, `lib/sessionPick.ts` | What is kept on the device: unsent goal changes, and filter picks. |
| `lib/site.ts` | `IS_TEST`: which site this build is |
| `app/design-tokens.css` | The colors, fonts and corners of both design systems |

Build settings, all set in `.github/workflows/pages.yml`:

| Setting | Real | Test |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE` | `real` | `test` |
| `NEXT_PUBLIC_APPS_SCRIPT_URL` | from the repository variable `APPS_SCRIPT_URL` | empty |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | from the repository variable `GOOGLE_CLIENT_ID` | empty |
| `NEXT_PUBLIC_BASE_PATH` | `/accountability` | `/accountability/test` |

Inside the code, `<Link>` adds the base path by itself. A plain `window.location` change needs `withBase` from `lib/paths.ts`.

## 5. The data

One Google Sheet, one tab per kind of row. Every row carries `user_id`. Values are stored as plain text. The column
lists are in `SCHEMA`, twice: `apps-script/Code.gs` and `lib/store/sheets.ts`. **They must match.** Add a column only
at the end of a tab.

| Tab | One row per | Notes |
| --- | --- | --- |
| `users` | person | Name shown, and when they joined |
| `categories` | checklist item | `archived` holds TRUE, COUNTS or NO. WATCH and UNWATCH rows are left from the old friends feature. |
| `checkins` | person, day and item | `done` is TRUE, FALSE or a whole number. Item `steps` holds Apple Health steps, item `weight` holds pounds, and an options goal holds its bits added up. |
| `workout_logs` | workout | Sets and details in `items_json`. Ids starting `health-` came from Apple Health. A removed one keeps its row, with `REMOVED ` in front of its `mode`. |
| `favorite_workouts` | saved workout | |
| `quick_logs` | typed water or meal | |
| `settings` | person and key | See below |
| `health_daily` | person, day and metric | From Health Sync. SI units. |
| `health_workouts` | Apple Health workout | From Health Sync |
| `health_sleep` | night | From Health Sync |
| `accounts` | Google account | Ties an account to a `user_id`. The app's own calls can't read it. |
| `sync_codes` | person | The private code in their Health Sync link. The app's own calls can't read it. |

Keys in `settings`:

| Key | What it holds |
| --- | --- |
| `goals` | The built-in goals, as JSON (`lib/goals.ts`) |
| `racePlan` | Races, strength weekdays, own goals, the weight goal, hand edits to the calendar, and inactive daily moves (`lib/racePlan.ts`) |
| `onboarding` | Where the person is in the first-time setup |
| `health_from` | Optional start date, set by hand in the Sheet when someone starts over. Apple Health rows before it don't count. Without the row, everything Apple Health sent counts. |
| `minimums` | Older per-item minimums. Only read now, and `goals` wins over it. |

Older rows may hold `workout_tab`, `workout_tab_order` or `hidden_totals`. Nothing uses them.

How the numbers work:

- Dates are `YYYY-MM-DD` in the person's own time zone (`lib/dates.ts`). Times are UTC.
- Weeks start on **Sunday** on the dashboard, charts and date pickers, and on **Monday** in the race plan and the Set
  goals calendar. This is known and still undecided.
- Runs and rides are in miles, swims in meters, weights in pounds, water in liters on screen.
- **Apple Health history:** everything Health Sync sent counts, back to their first day, which can be years ago. That is how
  the owner has it now: no `health_from` row. Setting one hides the older days without deleting them, and removing it brings
  them back. Each browser clears what it kept the first time it sees a new date (`lib/store/healthFrom.ts`).
- Health Sync sends the last 7 days each time, so deleted rows can come back. Only `health_from` keeps them from counting.
- Apple Health is **connected** when something it sent is dated within the last 30 days. Copying the link isn't enough.
- Once a page is loaded it doesn't fetch again by itself. A browser refresh does. Your own change shows at once
  (`lib/changes.ts`).
- Apple Health tabs are read by date, never whole: the script narrows each read to the person and dates asked for,
  and the browser keeps what came until a refresh, fetching only days it doesn't have (`lib/store/sheets.ts`).
  Detail pages load the daily numbers from Jan 1 of last year, which covers every chart's default Year and what it's
  compared with. A chart set to All or to an older period asks for older days through `DataSpan`
  (`components/HabitStatsView.tsx`) and waits for them, so no total comes from part of a period. Figures that look
  at all history (a best streak, the Over time average) say "since" the oldest loaded month until older days are in.
  The first-entry date, "nothing logged yet" checks and Set goals' latest weight search back a year at a time.
- Workouts load by period the same way (`docs/NARROW-READS.md`). Pages ask `workoutApi.between(from, to)`; Log a goal's
  last-used weights and "Done before" ask for the newest 100 logs, found a year at a time. A script that doesn't narrow
  the tab sends it whole, which is kept as covering every date. A period's Apple Health workouts are read together with
  its logs (whole rows for a month or less, rows without details for longer), so pairing adds no round of its own.
- Each Apple Health workout not yet in the log is copied into it once (`lib/healthImport.ts`), beside the page, not in
  front of it: once per page load, after the start-over check, one browser tab at a time (Web Locks). The script's
  `healthNew` sends only those; without it, every Apple Health workout is compared with the log. When it adds any,
  `bumpData` tells the open page (`useDataChanged` in `lib/changes.ts`), which adds up again and keeps showing what it
  has until the new numbers are in. A failed check changes nothing on the page. Log ids are `health-<id>`, saved by
  upsert, so a workout can't be added twice.
- Opening a page is one round of calls: reads go out together with the start-over check (`withStartOver` in
  `lib/store/healthFrom.ts`) and are handed over only once it has passed; a new start day reloads the page first, so
  nothing old shows. Apple Health reads hold their rows until the check answers (`startKnown` in `lib/store/sheets.ts`),
  and days not yet asked for go out at once even while another read is on its way. Writes still wait for the check.
  On a browser that hasn't opened the app before, the setup check (`lib/onboarding.ts`) comes first, so that visit
  takes one more round.
- Two browser stores matter on the real app: unsent goal changes survive a reload, and so does a half-typed workout.

How race plans work (`lib/racePlan.ts`):

- **Each race has its own plan**, built from its own start date, level, days a week, long day and "the longest you do in one
  go now" (one run, ride and swim). Nothing is carried over from another race. Nothing is planned before the start date.
- The longest-now answers set where the plan starts, whatever the level. An empty one goes by the level, and 0 means not
  started yet. Races saved with a usual week's totals instead (no `longest`) still read as before until they're edited.
- **Weeks that two races train in are shared**, sport by sport: the longer session counts, and they're never added up
  (`shareWeek`). Around a race, its own taper, race week and recovery decide that race's sports.
- Priority A is a main race with a full plan. B (a tune-up) and C (training) are fitted into the main plans.
- A far-off race keeps its distances level, then builds over the last weeks its distance calls for (`recWeeks`, 16 for a
  half Ironman).
- Days edited by hand are saved by date and win over the plan.
- Own weekly run, bike and swim goals can sit beside a race. They count in weeks where the plan sets none of that sport.

## 6. The Sheet script

The script runs inside the owner's Google account. **Pushing to GitHub doesn't update it.** The files here are copies.

| File | What it does | On the Sheet now |
| --- | --- | --- |
| `apps-script/Code.gs` | Reads and writes rows, and takes Health Sync's data | Version 10 (Jan 2), with the narrow reads below. `healthNew`'s start-day fix is on `test` only. |
| `apps-script/SignIn.gs` | Checks Google sign-in and limits each person to their own rows | Version 10, with the client ID filled in. |
| `apps-script/SheetSize.gs` | Emails the owner when the Sheet is 90% full | Yes. It runs by itself every Monday. In the repository it is on `test` only for now. |

### What a read can ask for

A read of `health_daily`, `health_workouts`, `health_sleep` or `workout_logs` can carry `user`, `from`, `to`, `ids`
(Health workout ids, or log ids in `workout_logs`) and `omit` (columns sent blank, such as `details_json`). It then
answers `filtered: true` with `first` and `last`, the person's oldest and newest date in the tab. Any other read answers
the whole tab, as before. With sign-in on, `user` is always the signed-in person.

On `test`, a narrowed read reads only the user and date columns, then only the matching rows in runs of rows next to each
other, leaving omitted columns out. Past 40 runs, or when more than half the rows match, it reads the whole tab once
instead. The answer is the same rows, in Sheet order, either way (`readAnswer_`, `rowsAt_`).

`healthNew` answers the person's Apple Health workouts that have no `health-<id>` row in `workout_logs` yet, whole and
at most 300 at a time, with `more: true` and `total` when there are more. A removed log still counts as there, so a
removed workout stays removed. It's read-only and takes no lock. On `test` only (not yet live): it leaves out workouts the
web app never logs, those dated before the person's `health_from` start day or without a YYYY-MM-DD date, and past
300 it sends the newest, so new workouts always come through. Version 9 and older answer it with "Unknown tab", so the
web app falls back to its own check. `node scripts/script-check.cjs` checks it on made-up data.

Writes (`append`, `update`, `upsert`, `upsertMany`, Health Sync's `health`) take the lock and read the whole tab to find
rows, so they wait behind each other. Send many rows with `upsertMany`.

### Changing it

1. Edit the file here and push it, so the repository stays the source.
2. The owner opens the Sheet, then **Extensions > Apps Script**, pastes the file over the one with the same name, and saves.
3. The owner presses **Deploy > Manage deployments > pencil > New version > Deploy**. Use the same deployment every
   time, so the address stays the same. A new deployment gets a new address and breaks the app and Health Sync. (The
   note at the top of `Code.gs` says "New deployment". That is only for a brand-new copy of the app.)
4. Afterwards, check on the real app, looking only.

To go back, pick the earlier version in the same place. Version 10 is the live one, and Version 9 is the one before.

> **Careful with `SignIn.gs`.** In this repository `GOOGLE_CLIENT_ID` is empty. Pasting the file as it is and deploying
> would switch sign-in off and open everyone's rows. Keep the client ID line from the live copy.

Deploying is for calls from the web app and Health Sync. Triggers, like the weekly one in `SheetSize.gs`, run the saved
code, so they need no deploy.

The web app must keep working while the live script is older than the code, because deploys are done by hand. New calls
need a fallback: see `canSaveHandLogs`, and `healthNew`'s "Unknown tab" answer.

Each call costs about a second of Google's start-up time, plus time for the cells it reads. Since the full Apple Health
history came in (Jan 2: about 40,000 daily rows from 2017), a whole-tab read of `health_daily` is about 270,000 cells.

## 7. Google sign-in

On, on the real app only. The page goes to Google and back with no popup, and the browser sends
Google's ID token with every call. The script checks the token itself, so nobody can read data with the script's address alone.

- A new Google account becomes a new person with an empty place, and goes to the first-time setup.
- Someone who already had data is tied to their Google address by a row in `accounts`, added before they sign in.
- Health Sync doesn't sign in. It can only send data, never read it. Its link carries a private code that is never shown or
  typed, and the script checks it (`checkSyncCode_` in `Code.gs`).

Setup, the redirect address and the way back are in [docs/google-sign-in.md](docs/google-sign-in.md).

## 8. Health Sync (iPhone app)

`ios/HealthSync` is a small SwiftUI app that reads Apple Health and sends it to the script. It never writes to Health.
Apple Health has no web link, so there is no way around a phone app. [ios/README.md](ios/README.md) has the details.

- It isn't in the App Store. The owner installs it from Xcode with a free Apple ID.
- **A free install stops opening after 7 days.** Plug the phone in and press Run again. Settings stay.
- Anyone else who wants it needs a Mac with Xcode too. TestFlight needs a paid Apple developer account.
- It can only be built on a Mac. If you can't build it, say that your Swift change was never compiled.
- Keep the bundle id (`com.mformanas.StepSync`, from its first name). Changing it installs a second app.
- **Send all my history** sends everything in Apple Health, oldest first. Sending it again makes no doubles. It counts from
  the person's `health_from`, if they have one.

Apple Health workouts become ordinary logs. A typed workout and an Apple Health one at about the same time are joined by
a fixed rule on time and kind, and the person can link or unlink them by hand: the link icon beside the pencil on a typed
workout in a detail page's list opens `HealthLinkPanel` in the side panel, with the Apple Health workouts from the day
before to the day after. A link by hand wins over the match by time; an unlinked pair stays apart (`healthLinks` and
`healthOff` in the log's `items_json`). A linked pair is one entry, so nothing counts twice, and it counts on the typed
workout's day. The button went once by mistake, with the old Stats tab (Jan 1); Manas asked for it back (Jan 2), so
keep it. The test site's sample data pairs the same way (`lib/store/memory.ts`).

## 9. The owner's rules

These are standing decisions. Follow them without being asked again.

### How to work

- Work on `test`. Ask before putting anything live on the real app, each time: a yes covers only what was asked about.
  Every direct fix on `main` goes into `test` right after.
- Say so before anything goes live that would change or drop calendar days edited by hand.
- **The test site never asks for a Google sign-in.** Call it "test", never "demo".
- **Don't assume anything automatically.** The app doesn't fill in, add or mark things by itself, such as an extra set
  or a finished exercise. The same goes for you: when an ask could mean two things, ask.
- **No AI inside the app.** Matching and sorting follow fixed rules the person can correct by hand.
- "Done" means you saw it working on screen, in both design systems, on a laptop and a phone width. Say what you didn't check.
- "Make X match Y" means use the same component, not a copy that looks close.
- Never touch the owner's real data to test something. Delete no Sheet rows without a clear yes.
- No dead code. When something is replaced, remove the old code and styles.

### Design

- **Exactly two design systems: Poster and Woodblock.** No third look, no other color options. Both restyle every page.
  [docs/DESIGN-SYSTEMS.md](docs/DESIGN-SYSTEMS.md) has the tokens, shared parts and detailed rules. Read it before any
  design work. The test site's [design page](https://mformanas.github.io/accountability/test/design/) shows all of it live.
- Build from the shared components. The detail page is the standard for titles, panels and buttons.
- Every page except the dashboard has its back arrow and title at the top left. The person's name shows only on the dashboard.
- The comic lettering (`--ds-font-comic`) is in three places: the dashboard's name, "Today" and done count; Poster's
  fold-out filter buttons on detail pages; and Woodblock's KPI titles. Don't swap a font while cleaning up: compare every
  page before and after.
- The app looks the same in light and dark mode. No `prefers-color-scheme` rules.
- The dashboard stays simple: name, date, and the four sections. No KPI row on top. Columns fill the full width.
- Date pickers sit at the right, in the row of the tabs or title they belong to.
- Edit and delete are always icons. On hover only the color changes, and delete turns red.
- Main buttons are right aligned, with the primary one last.
- Editing something already logged happens in the right side panel (a bottom sheet on a phone).
- Text needs breathing room. Don't solve a cramped panel only by making it wider.
- In Woodblock, no decorative line may cross a chart or text. Remove it if it does.
- In Poster, section titles keep their black background.
- On a phone the filters fold into one icon and the three dots stay in the top row. Pop-ups close on an outside tap.
- No emoji in the interface. The Running drawing is the ninja, never a stick figure.

### Animation

- When a date or filter changes, **only the numbers roll and the charts change.** Nothing else moves.
- No bursts or comic words on a tap, and no zoom between pages.
- One loading animation, then the whole page at once. No jump, no blank moment, and an open page never reloads by itself.
- Exceptions the owner asked for: the banner drawings, the slowly turning egg and dartboard, and what happens when the
  dashboard banners are tapped (veggies, darts, the ninja's run). On a phone the ninja stays in his own banner.

### Charts and numbers

- Year is the default period. It is the calendar year, January 1 to December 31, one bar a month, compared with the same
  days a year before. Its picker lists the years back to the first one with data. **All** has no limit.
- Charts come as bar, dot or line, picked with icons. No area charts. No "show as a table".
- A pick stays until the browser is refreshed. The Style pick and the last used workout tab stay for good.
- A KPI with nothing to show disappears.
- Calories, carbs and fat are limits. Going over shows an **OVER** tag, never red. A day with nothing logged isn't "kept".
- Yearly Steps, Water and Move, Exercise, Stand charts show the month's total and the average a day.
- Macro colors: protein green, carbs purple, fat yellow, calories orange. Water is blue.
- A set with no weight counts as 1 × reps in the volume.

### Goals and logging

- The page is called **Log a goal**. A finished goal says **Done**, nothing longer.
- **Log** records that day. **Save** makes a reusable favorite. Don't mix the two words.
- Runs, rides and swims are their own goals and never count as a workout.
- **Races:** "the other race should not get affected" by one race's level. Races "should always share" the weeks they both
  train in, and the "final plan should be total of everything": one calendar holding all of them. Each asks when its plan starts.
- The first-time setup asks every question about a race that Set goals asks. Both say the days are in the **Calendar** tab.
- Cardio in Set goals says when a race plan already sets running, biking or swimming, and until what date. It is for
  information only: a weekly goal can still be added.
- A change in Setup shows in the Calendar at once, without a refresh.
- Every section can add an own goal: a number with any unit or none, a yes or no, or options. Each gets a detail page
  with history.
- Home meal is one goal, done once any meal is logged. An own options goal can ask for any one or all.
- Weight appears in Daily goals on the dashboard only when a weight goal is set. In Set goals it has its own section.
- Move, Exercise and Stand rings show only once Apple Health has sent something. Once it's connected, the app says so.
- Someone new who set no goals sees **Set a goal**, and no logging.
- Strength: weight comes before reps, and each set has **Mark done**. Logging a workout asks first, and warns when sets
  aren't marked done. Those sets are left out.
- A half-finished workout survives a refresh.
- A favorite can't share a name with another one. Changing one offers to update it or save a new one.
- Typed water adds to Apple Health's water. A typed meal that matches one from Apple Health counts once.
- Each entry listed on a detail page shows where it came from: Manual, Apple Health, or both.
- **Every delete asks first**, in a pop-up. `IconAction` does this for you.

### Words on screen

Short, plain sentences. Call things by the same name everywhere ("Daily goals", not "Every day"). Say what happened and
what to do next. No technical words in a message to the person.

## 10. Decided and dropped

Don't bring these back or offer them again unless the owner asks.

| Dropped | Why or what replaced it |
| --- | --- |
| Strava sync and its page | Apple Health covers it |
| An earlier race lifting a later one's first weeks | Each race has its own plan |
| Year as the last 12 months | The calendar year |
| The iPhone Shortcut, then the Step Sync app | Health Sync |
| The comic look and the earlier themes, fonts and color choices | Poster and Woodblock |
| The calendar home page, checklist, Categories, Habit stats, Visual library and Workout pages | The dashboard, detail pages and Log a goal |
| Friends board and following people | Removed with the old pages. Some unused code is left in `lib/store` and `lib/api.ts` (`listWatching`, `othersFinished`). |
| The Career item | Hidden. Old rows stay in the Sheet. |
| `?demo=` links on the real app | The test site. Old links go there by themselves. |
| Cardio day under Strength | Cardio has its own section |
| Asking which value to keep when a typed workout differs from Apple Health | Dropped by the owner |
| A different look for weight and reps that were filled in | Dropped by the owner |
| Typing a name to get in | Google sign-in. The name page stays only as the way back (`components/NameSignIn.tsx`). |
| Google's sign-in popup | It left a white page on a phone. The whole page goes to Google instead. |
| A separate "new goal" section in Set goals | **Add your own goal** sits in each section |
| A reminder to reinstall Health Sync | Not wanted |

## 11. How to make common changes

**Add a daily goal as a user.** No code. Set goals > Setup > Daily goals > **Add your own goal**.

**Add a new built-in goal** (one everybody is offered, like Steps):

First check whether an own goal already does the job. It needs none of this. If not:

1. `lib/goals.ts`: add the key to `GoalKey` and a line to `GOAL_FIELDS`. Then add up what was done in `goalDone`, which
   goes by `HabitGoalKind`, so add a kind there too.
2. Decide where a day's number is saved. Most daily numbers are a `checkins` row on a checklist item found by its name,
   like `isStepsCategory` in `lib/store/types.ts`. Make the item with `api.addCategory` the first time it's logged.
3. `components/GoalProgressView.tsx`: add its row in `buildRows`, with the section as `group`, and a color in `INK`. The
   dashboard and the done count read these rows.
4. `components/SetGoalsCalendar.tsx`: let people set it. Don't just add it to the `DAILY` list: everything there except
   steps is drawn in the nutrition targets. The Daily goals panel is written by hand, so add a line like the steps one.
5. `components/QuickLogPage.tsx`: a card to log it. `components/DayHistory.tsx` lists it, but give it its unit there.
6. Detail page: `components/SectionDetail.tsx` shows a goal on a checklist item with numbers only if `amountOf` in
   `lib/minimums.ts` knows it. Otherwise it gets the yes or no page. Words for the unit are in `HabitStatsView.tsx`.
7. `lib/picked.ts`, and if new people should be asked, `lib/onboarding.ts` and `components/Welcome.tsx`.
8. `lib/store/demo.ts`: sample data. Raise the number in `DEMO_DATA_KEY` (`lib/demo.ts`), or open tabs keep the old sample.

**Change a color in Woodblock.** Change the token in `app/design-tokens.css` (`--wood-…`) under `[data-theme="wood"]`.
The indigo ink is also written out in many other places, so search for every form of the old value. For `#22314d`:

```bash
grep -rnEi "22314d|34, ?49, ?77" app components lib
```

That finds fallbacks like `var(--wood-indigo, #22314d)`, shadows and lines written as `rgba(34, 49, 77, …)`, pictures in
the CSS (`%2322314d`), and `lib/firstPaint.ts`, which is drawn before the styles load. The deeper indigo is `1f3a5f`, or
`31, 58, 95`. The dashboard's own text color is a near shade, `#1f2a44`, in `components/IndiaDash.module.css`.
Section and macro colors are in `components/IndiaDash.tsx` (`HUE`, `GOAL_INK`, `WATER`, `RING_INK`) and `INK` in
`components/GoalProgressView.tsx`.

**Add an exercise.** Add it to `data/exercises.json`. `group` decides leg, push or pull (`splitOf` in `lib/goals.ts`).
`lib/exerciseAreas.ts` holds the finer areas, such as upper chest.

**Add something to the Sheet.** Prefer a new key in `settings`, which needs no script change. A new tab or column means
changing `SCHEMA` in both files, a fallback for the older script, and a deploy by the owner.

**Add a dropdown or date field.** Use `components/SelectField.tsx` and `components/DateField.tsx`, not the browser's own.

## 12. Not in this repository

| What | Where it is | Who can change it |
| --- | --- | --- |
| Everyone's data | The Google Sheet named "Accountability app data", in the owner's Drive. Backups from resets are beside it. | Owner |
| The running script | Attached to that Sheet (Extensions > Apps Script) | Owner pastes and deploys |
| The script's address and the Google client ID | This repository's Actions variables `APPS_SCRIPT_URL` and `GOOGLE_CLIENT_ID`. Both end up in the published page, so they aren't secrets, but don't write them in files here. | Owner, in the repository's settings |
| The Google sign-in client | The owner's Google Cloud project | Owner |
| The installed iPhone app, and its sync link | The owner's phone | Owner |
| Fonts | Google Fonts, loaded by the page | |

**Only the owner can:** say that `main` may change, deploy the script, allow its Google permissions, change repository
variables, edit the Google Cloud client, build the iPhone app, and approve deleting data.

**This repository is public.** Never commit an email address, health numbers, rows from the Sheet, the Sheet's address,
a sync link or its code, a token or a password. Use made-up sample data in code, docs and screenshots.

## 13. Working alongside others

More than one agent may be working here at the same time.

1. `git fetch`, then `git pull --rebase origin test` before you start **and again right before you push**.
2. Add a line to [docs/WORKING-ON.md](docs/WORKING-ON.md) with what you're doing and which files. Push that line first.
   Remove it when you finish. If someone is already on those files, pick something else or ask the owner.
3. Make small commits. Say what changed and why, with the date and "his call" when the owner asked for it.
4. Never force-push, and never rewrite `test` or `main`.
5. If a rebase conflicts, keep both changes. Don't drop work you don't recognise.
6. Biggest files, where collisions happen most: `QuickLogPage.tsx`, `SetGoalsCalendar.tsx`, `HabitStatsView.tsx`,
   `SectionDetail.tsx`, `IndiaDash.tsx` and `app/demo-styles.css`.
7. After a push, check that the publishing run is green and look at the test site.

## 14. Still open

Remove a line when it's settled.

Waiting on the owner:

- Decide: should weeks start on Sunday or Monday everywhere?
- Decide: should two Apple Health recordings of the same run (watch and phone) count once? Today both count.
- Which change in Set goals didn't show in the Calendar until a refresh? Weekly goals now show there, but a race change that
  needed one was never reproduced.

What is being worked on right now is in [docs/WORKING-ON.md](docs/WORKING-ON.md).

Known gaps:

- A meal typed here and also logged in a food app counts twice on days Health Sync sent no meal-by-meal list.
- A typed 0.75 L of water shows as 0.8 L in the day's list. The total is right.
- In the first-time setup, **Remove it** on the race step removes the race without asking first
  (`components/WelcomeRace.tsx`). By the rules it should be the shared trash icon.
- A missing page under `/test/` shows the real site's "Not found" page. Its title on the slanted plate is on `test` only for now.
- The calorie estimate, race plans and workout matching have no automated tests.

## 15. Keeping this up to date

**This file is a snapshot of how things work now, not a log.** The owner asked for that, so it stays a few pages that
anyone can read in one go.

- **Each change updates it in the same piece of work**, and rewrites the lines it makes untrue. Don't add a dated note under
  them. What changed, when and why goes in the commit message.
- When a section starts to read like a history, rewrite it as the current state.
- Two lists stay as they are: the owner's rules in section 9, in the owner's words (replace a rule that a newer one
  overrules, don't add a second), and the short list in section 10, so nothing dropped is brought back.
- Remove a line from section 14 once it's settled, and add a gap you find.
- Keep one home for each fact: details live in `docs/`, and this file points there. `AGENTS.md` and `CLAUDE.md` only point here.
- Several agents edit it. Pull and re-read it just before you edit, and keep the edit to your own part.

It needs a change whenever you add, remove or rename a page, a goal type, a Sheet tab, a settings key or a build setting;
change how something works, is published, deployed or signed in to; or get a new standing rule from the owner.

Then change the "Last checked" date at the top. Something only on `test` is described as such. Bring the file to `main`
with the change it describes, once that change is live, since people who open the repository land there.
