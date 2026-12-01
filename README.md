# Accountability

A small web app for keeping yourself on track. Each day has a checklist (Workout, Career, Protein, Cooking by default, and you can add or remove your own), a calendar shows how each day went, and every category has its own detail page. Several people can use the same app; each person just types their name to get in and sees only that name's data. Everything is stored in one Google Sheet.

## What's in it

- **Who's here** (`/signin/`): type your name to get in. The browser remembers you, names used on it show as one-tap buttons, and **Switch person** in the header changes who's using it.
- **Calendar** (`/`): month view with a progress bar on each day. Pick a day to see and tick its checklist. Keyboard: arrow keys move between days, Page Up and Page Down change month.
- **Categories** (`/categories/`): add or remove categories. Removing one hides it but keeps its past check-ins.
- **Category detail** (`/category/?id=<id>`): streak, last 30 days and a two-week strip, plus a section to build out later.
- **Workout page**: the detail page of any category named "Workout" has three tabs:
  - *Quick workout*: guided routines you follow one exercise at a time, with instructions, a timer for timed moves, and an animated 3D skeleton showing the move (drag to turn it). Each starts with a warm-up and says which dumbbells or band to use. Finishing logs the workout and ticks Workout for today.
  - *Manual*: build your own workout from the exercise list (search or filter by body area), set sets, reps, seconds, weight or minutes, pick a date and log it. You can also save it as a favorite.
  - *Favorites*: star a guided routine or save your own; start, edit or remove them.
  - *Recent workouts* lists your last 10 logs.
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
| `categories` | id, user_id, name, sort_order, archived, created_at, updated_at | Each person starts with Workout, Career, Protein, Cooking and 7k steps. `archived` is TRUE once removed; otherwise COUNTS or NO says whether the item counts toward the day (older FALSE or blank rows count only for Workout, Protein and steps). |
| `checkins` | user_id, date, category_id, done, updated_at, created_at | One row per person, day and category. `date` is YYYY-MM-DD in the person's own time zone. `done` is TRUE or FALSE. Older Steps rows may hold a step count; above 0 reads as done. Rows with `category_id` `steps` hold a step count from Apple Health (see Apple Health steps); 7,000 or more marks 7k steps done. Rows with `category_id` `weight` hold that day's weight in pounds. |
| `favorite_workouts` | id, user_id, name, source, quick_id, items_json, archived, created_at, updated_at | `source` is `quick` (points at a routine by `quick_id`) or `custom` (exercises in `items_json`). |
| `workout_logs` | id, user_id, date, name, mode, items_json, created_at, updated_at | Every logged workout. `mode` is `quick` or `manual`. |
| `settings` | user_id, key, value, created_at, updated_at | One row per person and setting, so a choice follows them to any device. `workout_tab` is the tab the Workout page opens on: `quick`, `manual`, `favorites` or `stats`. The app keeps a copy on each device and uses it if the Sheet can't be reached. |

Times: every row has `created_at` (when it was first saved), and rows that can change also have `updated_at` (the last save, including a removal or Undo). Both are UTC, in ISO 8601 (for example `2026-12-01T19:10:00.000Z`), and the script stamps them with its own clock. `date` stays the day key the calendar uses. Columns added later sit at the end of a tab, so rows saved before then have them blank.

`items_json` is a JSON list like `[{"exerciseId":"squat","sets":3,"reps":12,"weight":20}]`.

Values are written as plain text (never evaluated as formulas). Writes go through one lock in the script, so two people ticking at once don't collide. This is fine for a handful of people; each page load makes a few calls to the script, and each call takes about a second.

## Apple Health steps (iPhone Shortcut)

Apple Health has no web link, so an iPhone Shortcut reads the step count and sends it to the
Sheet's script with the script's existing `upsert` action. No script change or redeploy is needed.
Each run sends yesterday's and today's totals, one row per day in `checkins` with `category_id`
`steps` and the count in `done` (running again the same day replaces that day's row). The app shows
the count beside **7k steps** and marks it done once the count reaches 7,000. A manual tick still
works on short days. Synced rows never overwrite the tick, and people who follow you see only
finished days, never counts.

Setting it up (Shortcuts app on the iPhone):

1. New shortcut, named Send steps.
2. **Adjust Date**: Subtract 1 days from Current Date, then a second **Adjust Date**: Get Start of Day of the first one (yesterday at midnight).
3. **Find Health Samples**: Type is Steps, Start Date is between the second *Adjusted Date* and Current Date, Group By Day, Fill Missing off.
   Not "is in the last 7 days": its oldest day is only partly counted and would replace that day's real total.
4. **Repeat with Each** item in *Health Samples*. Inside it:
   - **Format Date**: *Repeat Item*'s Start Date, Custom format `yyyy-MM-dd`.
   - **Round Number**: *Repeat Item*'s Value, to Ones Place.
   - **Get Contents of URL**: the script's web app URL (ends in `/exec`), Method POST, Request Body JSON:
     `action` (Text) `upsert`; `tab` (Text) `checkins`; `keyColumns` (Array of Numbers) `0`, `1`, `2`;
     `values` (Array of Text) your user id (your name in lowercase), *Formatted Date*, `steps`, *Rounded Number*.
5. Run it once and allow Health (Steps) access.
6. Automation tab: Time of Day, daily, Run Immediately, Send steps. Add an evening and a morning
   time: the iPhone keeps Health data locked while the phone is locked, so a run then can fail, and the
   morning run fills in yesterday's final total.

Group By Day matters: it adds up iPhone and Apple Watch steps without counting them twice.
The Shortcut uses the same script link the website already uses, so it adds no new way in; anyone
with that link could already write to the Sheet (see Names).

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
