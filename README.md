# Accountability

A small web app for keeping yourself on track. You set goals, log what you did in a few seconds, and see each day and the
trends. Apple Health can log most of it for you.

- **Real app:** https://mformanas.github.io/accountability/ (sign in with Google)
- **Test site:** https://mformanas.github.io/accountability/test/ (sample data, no sign-in)

**Working on it, as a person or an AI agent? Start with [CONTEXT.md](CONTEXT.md).** It has the full picture: every page,
where things live, the data, the rules to follow and what's still open.

## What's in it

- **Dashboard** with four sections: Daily goals, Nutrition, Cardio and Strength. Each goal opens its own page with
  numbers, charts and history.
- **Log a goal** for today or any past day: daily goals, meals, runs, rides and swims, and strength workouts set by set.
- **Set goals**, with your own goals in any section, a weight goal with food targets, and race plans on a calendar.
- **Apple Health** through a small iPhone app, [Health Sync](ios/README.md).
- **First-time setup** and a short tour for someone new.
- Two looks, **Poster** and **Woodblock**.

## Stack

- [Next.js](https://nextjs.org) 16 and React 19 in TypeScript, built as plain static files and hosted on GitHub Pages
- A Google Sheet for the data, reached through a small Google Apps Script (`apps-script/`)
- Google sign-in, checked by that script
- A SwiftUI iPhone app for Apple Health (`ios/`)
- Plain CSS, no UI framework

## Run it on your computer

You need Node.js 20.9 or newer.

```bash
git checkout test
npm ci
NEXT_PUBLIC_SITE=test npm run dev
```

Open http://localhost:3000. This is the test site with sample data, and it never reaches the Sheet.

Before a push: `npm run typecheck` and `NEXT_PUBLIC_SITE=test npm run build`.

New work goes to the `test` branch. `main` is the real app. See [docs/BRANCHES.md](docs/BRANCHES.md).

## Set up your own copy from scratch

Only needed for a new, separate copy of the app. The existing one is already set up.

1. **Sheet and script.** Make an empty Google Sheet. Open **Extensions > Apps Script**, replace what's in `Code.gs` with
   [`apps-script/Code.gs`](apps-script/Code.gs) and save. The script makes the tabs itself.
2. **Deploy the script.** **Deploy > New deployment > Web app**, with **Execute as: Me** and **Who has access: Anyone**.
   Allow the permission it asks for, and copy the address, which ends in `/exec`.
3. **Publish the site.** In your GitHub repository, add the Actions variable `APPS_SCRIPT_URL` with that address, and set
   **Settings > Pages > Source** to **GitHub Actions**. Push to `main`, and the site is published.
4. **Turn on Google sign-in** with [docs/google-sign-in.md](docs/google-sign-in.md). Until you do, people get in by typing
   a name, and **anyone who knows the site's address can read and change every row**. Don't put real data in before this.

For a later script change, use **Deploy > Manage deployments > pencil > New version**, so the address stays the same.
