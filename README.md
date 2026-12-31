# Accountability

A small web app for keeping yourself on track. Each day has a checklist (Workout, Protein, Cooking and 7k steps by default, and you can add or remove your own), a calendar shows how each day went, and every category has its own detail page. Several people can use the same app; each person just types their name to get in and sees only that name's data. Everything is stored in one Google Sheet.

## What's in it

- **Who's here** (`/signin/`): type your name to get in. The browser remembers you, names used on it show as one-tap buttons, and **Switch person** in the header changes who's using it.
- **Calendar** (`/`): month view with a progress bar on each day. Pick a day to see and tick its checklist. Keyboard: arrow keys move between days, Page Up and Page Down change month.
- **Categories** (`/categories/`): add or remove categories. Removing one hides it but keeps its past check-ins.
- **Category detail** (`/category/?id=<id>`): streak, last 30 days and a two-week strip, plus a section to build out later.
- **Workout page**: the detail page of any category named "Workout" has three tabs, which you can drag into your own order (saved in the Sheet):
  - *Workouts*: one search box with Filters for every move (strength, HIIT, yoga and cardio). Filters: Focus (a body area with its muscles, HIIT, Yoga, or Cardio with its activity), Equipment, and for cardio indoor or outdoor. Set sets, reps, seconds, weight or minutes, pick a date and log it, or save it as a favorite.
  - *Favorites*: your saved workouts (and any guided routine starred earlier); start one with today's numbers, edit and log it, or remove it.
  - *Stats*: weekly workouts, streak, muscles trained, each exercise's trend, and your logged workouts, which you can edit or remove.
- Accessible by design: semantic HTML, labelled controls, visible focus, screen reader announcements for saves and errors, light and dark mode.

## Stack

- [Next.js](https://nextjs.org) 16 (App Router, TypeScript), React 19, built as plain static files (no server) and hosted on GitHub Pages
- A small Google Apps Script attached to the Sheet (`apps-script/Code.gs`), deployed as a web app. The browser calls it directly to read and write rows, so there's no Google Cloud project, service account or key.
- Plain CSS, no UI framework

## Names

- Typing a name you haven't used before creates that person, with the default categories.
- Names ignore case and extra spaces, so "Manas", "manas " and "MANAS" are the same person.
- The browser remembers who's using it until they tap **Switch person**.
- **Trade-off:** there's no password, so anyone who opens the site and types your name can see and change your data.
- **Trade-off:** the script's web app URL is built into the site, so anyone who opens the site can find it and read or change any row in the Sheet directly. Keep the site's address among people you trust, and keep a copy of anything in the Sheet you can't afford to lose (File > Version history can roll it back).

## Google Sheet schema

One spreadsheet. The script creates any missing tab and header row itself, so an empty sheet works too. Every row carries `user_id` (the name, trimmed and lowercased), and every query filters on the current person.

| Tab | Columns | Notes |
| --- | --- | --- |
| `users` | user_id, display_name, created_at | One row per person, added the first time a name is used. |
| `categories` | id, user_id, name, sort_order, archived, created_at, updated_at | Each person starts with Workout, Protein, Cooking and 7k steps (older accounts may still hold a Career row, which the app hides). `archived` is TRUE once removed; otherwise COUNTS or NO says whether the item counts toward the day (older FALSE or blank rows count only for Workout, Protein and steps). |
| `checkins` | user_id, date, category_id, done, updated_at, created_at | One row per person, day and category. `date` is YYYY-MM-DD in the person's own time zone. `done` is TRUE or FALSE. Older Steps rows may hold a step count; above 0 reads as done. Rows with `category_id` `steps` hold a step count from Apple Health (see Apple Health steps); 7,000 or more marks 7k steps done. Rows with `category_id` `weight` hold that day's weight in pounds. |
| `favorite_workouts` | id, user_id, name, source, quick_id, items_json, archived, created_at, updated_at | `source` is `quick` (points at a routine by `quick_id`) or `custom` (exercises in `items_json`). |
| `workout_logs` | id, user_id, date, name, mode, items_json, created_at, updated_at | Every logged workout. `mode` is `quick` or `manual`. A workout logged one exercise at a time on Exercises keeps `{"items":[...],"open":true,"startedAt":"..."}` in `items_json` until it's finished, then `{"items":[...],"minutes":45,"startedAt":"..."}`. |
| `settings` | user_id, key, value, created_at, updated_at | One row per person and setting, so a choice follows them to any device. `workout_tab_order` is the person's order of the Workout tabs, such as `cardio,strength,favorites,stats` (drag a tab to change it); the first one is the tab the page opens on. `workout_tab` (an older default-tab choice) is no longer used. The app keeps a copy on each device and uses it if the Sheet can't be reached. |

Times: every row has `created_at` (when it was first saved), and rows that can change also have `updated_at` (the last save, including a removal or Undo). Both are UTC, in ISO 8601 (for example `2026-12-01T19:10:00.000Z`), and the script stamps them with its own clock. `date` stays the day key the calendar uses. Columns added later sit at the end of a tab, so rows saved before then have them blank.

`items_json` is a JSON list like `[{"exerciseId":"squat","sets":3,"reps":12,"weight":20}]`.

Values are written as plain text (never evaluated as formulas). Writes go through one lock in the script, so two people ticking at once don't collide. This is fine for a handful of people; each page load makes a few calls to the script, and each call takes about a second.

## Apple Health (Health Sync iPhone app)

The app has main tabs at the top (Home, Apple Health, People). The Apple Health page has **Your Health data by date**: a month calendar with a dot on each date that has Health rows (a second dot for workouts), and the picked date's metrics, sleep and workouts exactly as Health Sync sent them (`components/HealthDataView.tsx`, labels and units in `lib/healthMetrics.ts`).

Apple Health has no web link, so a small iPhone app, **Health Sync** (in `ios/`, install steps in
`ios/README.md`), reads it and sends it to the Sheet's script.

**Steps** go to the plain link
`<script /exec URL>?action=steps&user=<user id>&tz=<time zone>&count=<steps>&date=YYYY-MM-DD`
(handled by `doGet` in `apps-script/Code.gs`). It saves one row per day in `checkins` with
`category_id` `steps` and the count in `done`; sending again for the same day replaces that day's
row, and a blank count changes nothing. The app shows the count beside **7k steps** and marks it
done once the count reaches 7,000. A manual tick still works on short days. Synced rows never
overwrite the tick, and people who follow you see only finished days, never counts.

**Everything else** goes as one POST, `{ action: "health", user, daily, workouts, sleep }`
(`saveHealth_` in `Code.gs`), into three tabs. Rows with the same keys are replaced, so sending again
never doubles anything:

| Tab | Columns | Notes |
| --- | --- | --- |
| `health_daily` | user_id, date, metric, value, unit, updated_at, created_at | One row per person, day and metric: steps, walk_run_distance, cycling_distance, swimming_distance, swimming_strokes, flights_climbed, active_energy, resting_energy, exercise_minutes, stand_minutes, walking_speed, walking_step_length, heart_rate (and _min, _max), resting_heart_rate, walking_heart_rate, hrv, vo2_max, blood_oxygen, respiratory_rate, weight, body_fat, bmi, lean_mass, dietary_energy, protein, carbs, fat, fiber, sugar, water, caffeine, mindful_minutes. SI units (m, kcal, kg, ml), named in `unit`. |
| `health_workouts` | user_id, workout_id, date, start, end, type, indoor, duration_min, distance_m, active_kcal, total_kcal, avg_hr, max_hr, elevation_m, avg_power_w, max_power_w, avg_cadence, avg_speed_mps, laps, strokes, pool_length_m, source, details_json, updated_at, created_at | One row per Apple Health workout, any type. `details_json` has every statistic the workout recorded, its metadata (weather, swim location and so on), time in heart rate zones (percent of 220 minus age), mile splits, laps and segments, multisport parts and the route as an encoded polyline. |
| `health_sleep` | user_id, night, start, end, in_bed_min, asleep_min, core_min, deep_min, rem_min, awake_min, source, updated_at, created_at | One row per night, filed under the date it ends on. When several sources recorded a night, the one with the most sleep is used. |

Health Sync sends the last 7 days each time it syncs (when you open it, and a few times a day in the
background when iOS allows), so late Apple Watch data gets picked up; its Settings can send up to a
year of history once. Each kind of data can be switched off there.

**Health workouts in the workout log.** The first time the app reads the workout log after new
`health_workouts` rows arrive, it turns them into ordinary logs (`lib/healthImport.ts`), so they show
on the Workout pages, in Stats > Logged workouts and in the home page's totals. Log ids are
`health-<Health id>` (mode `health`); a removed one stays removed. If the log already has the same
workout that day (typed in the app or from the old Strava sync: same kind and about the same time or
distance; for strength, yoga and HIIT, any entry of that kind), nothing is added and the existing
entry isn't changed. Running, walking, riding, swimming, rowing, elliptical, stairs and jump rope map
to those exercises; strength, HIIT and yoga-type sessions to new session exercises; anything else
(tennis, golf, skiing) to Other workout, named after the Health type. Extra watch details (total
calories, heart rate zones, mile splits, stride, ground contact, vertical oscillation, laps, strokes,
pool length, indoor, source) ride on the log's item and show beside the usual cardio numbers.

Meals: food apps such as MyFitnessPal share meal totals with Apple Health, not single foods. Health Sync
sends each day's meals as one `health_daily` row with metric `meals_json`: a JSON list with each meal's
label (the food type the app saved, or Meal 1, Meal 2), start and end time, source, kcal, protein_g,
carbs_g, fat_g, fiber_g and sugar_g, plus any other metadata the app saved (under meta). No script change
was needed. The web app doesn't show meals yet.

The app's **Apple Health** page (the ♥ on the 7k steps row) shows the steps that have arrived and
walks through connecting Health Sync. Its **Copy my sync link** button builds the link with your user
id and time zone; pasting it into Health Sync's Settings fills in the script link and user id.
The link uses the same script the website already uses, so it adds no new way in; anyone with that
link could already write to the Sheet (see Names).

The Health tabs need the script from this repo deployed (see Setup: a new version on the same
deployment keeps the same link). Until then, steps still work and the rest answers "Unknown tab".

An earlier version used an iPhone Shortcut named Send steps, then a steps-only app named Step Sync.
Both are retired; Health Sync replaces them and writes the same steps row.

The Strava sync (a Strava page where Claude pasted activities each evening) was removed on Dec 27, 2026.
Workouts it imported (ids `strava-<activity id>`) stay in the log as they are.

## Exercise library and videos

The exercises and guided routines live in data files, not in code, so you can change them without touching components:

- `data/exercises.json`: name, body area, equipment, how it's measured (`reps`, `time` or `cardio`), step-by-step instructions and `videoUrl`. The workout player shows an animated skeleton for each exercise from `lib/skeleton/motions.ts` (keyframed poses, drawn on a canvas by `lib/skeleton/rig.ts`); `videoUrl` is only shown as a fallback link for an exercise with no animation there.
- `data/quick-workouts.json`: the guided routines (Leg, Push, Pull, Core), built for 15 lb and 25 lb dumbbells and resistance bands. Each has a warm-up, and each exercise has sets and reps or seconds, rest, and which weight or band to use.

## Setup (things only you can do)

You'll need the Google account that owns the Sheet and Node.js 20.9 or newer. No Google Cloud project is needed.

### 1. Attach the script to the Sheet

1. Open the Sheet (any Google Sheet works; "Accountability app data" already has the tabs).
2. Click **Extensions > Apps Script**.
3. Delete what's in `Code.gs`, paste in the whole of [`apps-script/Code.gs`](apps-script/Code.gs), and click **Save**.

### 2. Deploy it as a web app

1. Click **Deploy > New deployment**, click the gear next to **Select type**, and pick **Web app**.
2. Set **Execute as** to **Me** and **Who has access** to **Anyone**, then click **Deploy**.
3. Google asks you to authorize it once: pick your account, and if it says the app isn't verified, click **Advanced** and go to the project. It only asks to see and edit this one spreadsheet.
4. Copy the **Web app URL** (it ends in `/exec`).

"Anyone" means anyone who has that URL can read and write the Sheet's rows. The site calls it from the browser, so it's visible to anyone who opens the site (see the trade-off under Names).

If you change `Code.gs` later, use **Deploy > Manage deployments**, edit the deployment and pick **New version**, so the URL stays the same.

### 3. Environment variable

For running locally, copy `.env.example` to `.env.local` and set:

```
NEXT_PUBLIC_APPS_SCRIPT_URL=https://script.google.com/macros/s/<your deployment id>/exec
```

### 4. Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 and type your name. Your first tick shows up as a row in the `checkins` tab.

**Trying it before any Google setup:** leave `NEXT_PUBLIC_APPS_SCRIPT_URL` empty and the app keeps data in this browser only. This shortcut doesn't work in a production build.

### 5. Publish on GitHub Pages (free)

The workflow in `.github/workflows/pages.yml` builds the site and publishes it on every push to `main`.

1. In the repo, go to **Settings > Secrets and variables > Actions > Variables** and add a repository variable named `APPS_SCRIPT_URL` with the web app URL.
2. In **Settings > Pages**, set **Source** to **GitHub Actions**.
3. Push to `main` (or run the workflow from the **Actions** tab). The site appears at `https://<your user>.github.io/accountability/`.

## Project layout

```
app/                 pages (App Router), all rendered in the browser
  signin/            type a name to get in
  categories/        add and remove categories
  category/          category detail page, ?id=<category id> (Workout gets the workout panel)
components/          name entry, calendar, checklist, category and workout UI
apps-script/Code.gs  the script you paste into the Sheet; reads and writes rows
data/                exercise library and guided routines (JSON)
lib/api.ts           data calls for the calendar and categories
lib/workoutApi.ts    data calls for the Workout page
lib/session.ts       who's using this browser
lib/store/           data layer: sheets.ts (calls the Sheet's script) and memory.ts (local dev)
lib/auth.ts          name entry rules
.github/workflows/   builds and publishes the site to GitHub Pages
```

To build out another category's detail page, follow the Workout example: add a component and render it in `components/CategoryDetail.tsx` when the category matches.
