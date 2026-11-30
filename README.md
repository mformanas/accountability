# Accountability

A small web app for keeping yourself on track. Each day has a checklist (Workout, Career, Protein, Cooking by default, and you can add or remove your own), a calendar shows how each day went, and every category has its own detail page. Several people can use the same app; each person signs in with their own username and passcode and only ever sees their own data. Everything is stored in one Google Sheet.

## What's in it

- **Sign in** (`/signin`): create an account with a username and a passcode, then sign in with them. No Google account or email needed.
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
- [NextAuth](https://next-auth.js.org) v4 for sessions, with a username and passcode sign-in
- Google Sheets API via a service account (`@googleapis/sheets`)
- Plain CSS, no UI framework

## Accounts and passcodes

- Usernames are 3 to 30 characters (letters, numbers, dots, dashes, underscores) and are not case-sensitive.
- Passcodes are at least 6 characters. Only a salted scrypt hash is stored in the Sheet, never the passcode.
- After 8 wrong passcodes in a row, that username is locked for 15 minutes.
- Sign-ins last 90 days on a device, or until the person signs out.
- **Who can sign up:** set `SIGNUP_CODE` and only people you give that code to can create an account. Leave it empty and anyone who finds the site can.
- **Forgotten passcode:** open the `users` tab, clear that person's `passcode_hash` cell, and tell them to sign in with a new passcode. Their next sign-in sets it.

## Google Sheet schema

One spreadsheet. The app creates these tabs and their header rows itself the first time it runs, so you only need an empty sheet. Every row carries `user_id` (the username), and every query filters on the signed-in user.

| Tab | Columns | Notes |
| --- | --- | --- |
| `users` | user_id, display_name, passcode_hash, created_at | One row per person, added when they create an account. |
| `categories` | id, user_id, name, sort_order, archived, created_at | Each person gets Workout, Career, Protein, Cooking when they sign up. Removing sets `archived` to TRUE. |
| `checkins` | user_id, date, category_id, done, updated_at | One row per person, day and category. `date` is YYYY-MM-DD in the person's own time zone. |
| `favorite_workouts` | id, user_id, name, source, quick_id, items_json, archived, created_at | `source` is `quick` (points at a routine by `quick_id`) or `custom` (exercises in `items_json`). |
| `workout_logs` | id, user_id, date, name, mode, items_json, created_at | Every logged workout. `mode` is `quick` or `manual`. |

`items_json` is a JSON list like `[{"exerciseId":"squat","sets":3,"reps":12,"weight":20}]`.

Values are written as plain text (never evaluated as formulas). The sheet is fine for a handful of people; Google allows about 300 API reads a minute per project, and each page load does a few.

## Exercise library and videos

The exercises and guided routines live in data files, not in code, so you can change them without touching components:

- `data/exercises.json`: name, body area, equipment, how it's measured (`reps`, `time` or `cardio`), step-by-step instructions and `videoUrl`. Video links currently point to Mayo Clinic's how-to videos; set any `videoUrl` to another link or to `null`.
- `data/quick-workouts.json`: the guided routines, each a list of exercise ids with sets and reps or seconds.

## Setup (things only you can do)

You'll need a Google account (only for the Sheet) and Node.js 20.9 or newer.

### 1. Google Cloud project

1. Go to the [Google Cloud console](https://console.cloud.google.com/) and create a project (for example "accountability").
2. In **APIs & Services > Library**, enable the **Google Sheets API**.

### 2. Service account for the Sheet

1. In **IAM & Admin > Service accounts**, create a service account (no roles needed).
2. Open it, go to **Keys > Add key > Create new key > JSON**, and download the file. Keep it private and never commit it.
3. From that JSON you'll need `client_email` and `private_key`.

### 3. The Google Sheet

1. Create an empty Google Sheet (for example "Accountability DB").
2. Click **Share** and add the service account's `client_email` as an **Editor**. Don't share it with anyone else: the app enforces who sees what, so other people should never get direct access to the sheet.
3. Copy the sheet's ID from its URL: `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`.

### 4. Environment variables

Copy `.env.example` to `.env.local` and fill it in:

| Variable | What it is |
| --- | --- |
| `NEXTAUTH_URL` | `http://localhost:3000` locally, your site's URL in production |
| `NEXTAUTH_SECRET` | A long random string that signs sign-in cookies, e.g. from `openssl rand -base64 32` |
| `SPREADSHEET_ID` | From step 3 |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `client_email` from the JSON key |
| `GOOGLE_PRIVATE_KEY` | `private_key` from the JSON key, in double quotes, keeping the `\n` sequences |
| `SIGNUP_CODE` | Optional. A code people must enter to create an account. |

### 5. Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 and create your account.

**Trying it before any Google setup:** put only `NEXTAUTH_URL` and `NEXTAUTH_SECRET` in `.env.local`. With no `SPREADSHEET_ID`, the app keeps data in memory (lost on restart). This shortcut doesn't work in a production build.

### 6. Deploy (free)

[Vercel](https://vercel.com)'s free Hobby plan is the simplest host for a Next.js app:

1. Sign in to Vercel with GitHub and import the `accountability` repo.
2. Add the same environment variables in **Settings > Environment Variables**, with `NEXTAUTH_URL` set to your Vercel URL (for example `https://accountability-yourname.vercel.app`). Setting `SIGNUP_CODE` is a good idea once the site is public.
3. Deploy.

Pushing to `main` redeploys automatically.

## Project layout

```
app/                 pages and API routes (App Router)
  api/auth           sign-in and sign-up (NextAuth)
  api/categories     list, add, remove categories
  api/checkins       read and set daily check-ins
  api/workouts       favorites and workout logs
  categories/[id]    category detail page (Workout gets the workout panel)
components/          sign-in, calendar, checklist, category and workout UI
data/                exercise library and guided routines (JSON)
lib/store/           data layer: sheets.ts (Google Sheets) and memory.ts (local dev)
lib/auth.ts          sign-in rules
lib/passcode.ts      passcode hashing and lockout
```

To build out another category's detail page, follow the Workout example: add a component and render it in `app/categories/[id]/page.tsx` when the category matches.
