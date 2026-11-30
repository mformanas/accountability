# Accountability

A small web app for keeping yourself on track. Each day has a checklist (Workout, Career, Protein, Cooking by default, and you can add or remove your own), a calendar shows how each day went, and every category has its own detail page. Several people can use the same app; each person just types their name to get in and sees only that name's data. Everything is stored in one Google Sheet.

## What's in it

- **Who's here** (`/signin`): type your name to get in. The device remembers you, names used on it show as one-tap buttons, and **Switch person** in the header changes who's using it.
- **Calendar** (`/`): month view with a progress bar on each day. Pick a day to see and tick its checklist. Keyboard: arrow keys move between days, Page Up and Page Down change month.
- **Categories** (`/categories`): add or remove categories. Removing one hides it but keeps its past check-ins.
- **Category detail** (`/categories/<id>`): streak, last 30 days and a two-week strip, plus a section to build out later.
- **Workout page**: the detail page of any category named "Workout" has three tabs:
  - *Quick workout*: guided routines you follow one exercise at a time, with instructions, a timer for timed moves, and a link to a how-to video. Finishing logs the workout and ticks Workout for today.
  - *Manual*: build your own workout from the exercise list (search or filter by body area), set sets, reps, seconds, weight or minutes, pick a date and log it. You can also save it as a favorite.
  - *Favorites*: star a guided routine or save your own; start, edit or remove them.
  - *Recent workouts* lists your last 10 logs.
- Accessible by design: semantic HTML, labelled controls, visible focus, screen reader announcements for saves and errors, light and dark mode.

## Stack

- [Next.js](https://nextjs.org) 16 (App Router, TypeScript), React 19
- A small Google Apps Script attached to the Sheet (`apps-script/Code.gs`), deployed as a web app. The app's server calls it to read and write rows, so there's no Google Cloud project, service account or key.
- Plain CSS, no UI framework

## Names

- Typing a name you haven't used before creates that person, with the default categories.
- Names ignore case and extra spaces, so "Manas", "manas " and "MANAS" are the same person.
- The device remembers who's using it for a year in a cookie, or until they tap **Switch person**.
- **Trade-off:** there's no password, so anyone who opens the site and types your name can see and change your data. Keep the site's address among people you trust.

## Google Sheet schema

One spreadsheet. The script creates any missing tab and header row itself, so an empty sheet works too. Every row carries `user_id` (the name, trimmed and lowercased), and every query filters on the current person.

| Tab | Columns | Notes |
| --- | --- | --- |
| `users` | user_id, display_name, created_at | One row per person, added the first time a name is used. |
| `categories` | id, user_id, name, sort_order, archived, created_at | Each person starts with Workout, Career, Protein, Cooking. Removing sets `archived` to TRUE. |
| `checkins` | user_id, date, category_id, done, updated_at | One row per person, day and category. `date` is YYYY-MM-DD in the person's own time zone. |
| `favorite_workouts` | id, user_id, name, source, quick_id, items_json, archived, created_at | `source` is `quick` (points at a routine by `quick_id`) or `custom` (exercises in `items_json`). |
| `workout_logs` | id, user_id, date, name, mode, items_json, created_at | Every logged workout. `mode` is `quick` or `manual`. |

`items_json` is a JSON list like `[{"exerciseId":"squat","sets":3,"reps":12,"weight":20}]`.

Values are written as plain text (never evaluated as formulas). Writes go through one lock in the script, so two people ticking at once don't collide. This is fine for a handful of people; each page load makes a few calls to the script, and each call takes about a second.

## Exercise library and videos

The exercises and guided routines live in data files, not in code, so you can change them without touching components:

- `data/exercises.json`: name, body area, equipment, how it's measured (`reps`, `time` or `cardio`), step-by-step instructions and `videoUrl`. Video links currently point to Mayo Clinic's how-to videos; set any `videoUrl` to another link or to `null`.
- `data/quick-workouts.json`: the guided routines, each a list of exercise ids with sets and reps or seconds.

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

"Anyone" means anyone who has that URL can read and write the Sheet's rows, so keep it private: it lives only in `.env.local` or your host's settings and is never sent to the browser.

If you change `Code.gs` later, use **Deploy > Manage deployments**, edit the deployment and pick **New version**, so the URL stays the same.

### 3. Environment variable

Copy `.env.example` to `.env.local` and set:

```
APPS_SCRIPT_URL=https://script.google.com/macros/s/<your deployment id>/exec
```

### 4. Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 and type your name. Your first tick shows up as a row in the `checkins` tab.

**Trying it before any Google setup:** leave `APPS_SCRIPT_URL` empty and the app keeps data in memory (lost on restart). This shortcut doesn't work in a production build.

### 5. Deploy (free)

[Vercel](https://vercel.com)'s free Hobby plan is the simplest host for a Next.js app:

1. Sign in to Vercel with GitHub and import the `accountability` repo.
2. Add `APPS_SCRIPT_URL` in **Settings > Environment Variables**.
3. Deploy.

Pushing to `main` redeploys automatically.

## Project layout

```
app/                 pages and API routes (App Router)
  api/session        type a name to get in, or switch person (a cookie)
  api/categories     list, add, remove categories
  api/checkins       read and set daily check-ins
  api/workouts       favorites and workout logs
  categories/[id]    category detail page (Workout gets the workout panel)
components/          name entry, calendar, checklist, category and workout UI
apps-script/Code.gs  the script you paste into the Sheet; reads and writes rows
data/                exercise library and guided routines (JSON)
lib/store/           data layer: sheets.ts (calls the Sheet's script) and memory.ts (local dev)
lib/auth.ts          name entry rules
```

To build out another category's detail page, follow the Workout example: add a component and render it in `app/categories/[id]/page.tsx` when the category matches.
