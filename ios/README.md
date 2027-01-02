# Health Sync (iPhone app)

A small iPhone app that reads your Apple Health data and sends it to the accountability app's Google
Sheet, so you decide how to use and show it. It only reads Health; it never writes to it.

What it sends (each group can be switched off in its Settings):

- **Activity and Fitness rings:** steps, walking and running distance, cycling and swimming distance,
  swim strokes, flights climbed, active and resting calories, exercise and stand minutes, stand hours
  (the Stand ring, from an Apple Watch; metric `stand_hours`), walking speed and step length.
- **Workouts:** every workout type, with start and end, duration, distance, active and total calories,
  average and max heart rate, time in heart rate zones, pace and mile splits, elevation gain, power,
  cadence, running stride, ground contact time and vertical oscillation, swim laps, strokes and pool
  length, indoor or outdoor, the device, weather and other details the watch saved, and the route.
- **Heart and breathing:** heart rate (average, low, high), resting and walking heart rate, HRV,
  VO2 max, blood oxygen, breathing rate.
- **Sleep:** each night's time in bed, asleep, and core, deep and REM sleep.
- **Body:** weight, body fat, BMI, lean mass.
- **Nutrition and water:** calories eaten, protein, carbs, fat, fiber, sugar, water, caffeine, and each meal of the day
  on its own (metric `meals_json`), when the food app shares them.
- **Mindful minutes.**

Clinical records aren't read.

Where it goes:

- **Steps** go to the script's steps link, one count per day, into the `checkins` tab.
- **Everything else** goes to three tabs in the Sheet: `health_daily` (one row per day and
  metric), `health_workouts` (one row per workout, with every detail) and `health_sleep` (one row per
  night). Sending again replaces rows, so nothing doubles.
- **Workouts** also show up in the web app, on the dashboard, the detail pages and Log a goal. One typed in
  the app at about the same time is joined with it, so it counts once (`lib/healthLink.ts`).

It syncs every time you open it, when you tap **Sync now** or pull down, and in the background when
iOS allows. Each sync sends the last 7 days. **Settings > History** sends older data once (30 days,
90 days or a year), or **Send all my history**: everything from your oldest Apple Health sample up to
now, 30 days at a time. It remembers where it got to after each 30 days, so **Stop**, a closed app or
a lost connection picks up again with **Carry on sending all my history**. The web app leaves out days before the
person's start date, if they have one (setting `health_from`). It keeps the screen on while
it runs, because Health can't be read while the iPhone is locked.

The script link and your user id come from the sync link you paste into the app's Settings. They are never in the code.

## The Sheet's script

Already in place for the existing app. For a new copy, or after `apps-script/Code.gs` changes:

1. Open the "Accountability app data" Google Sheet, then **Extensions > Apps Script**.
2. Replace everything in `Code.gs` with `apps-script/Code.gs` from this repo, and save.
3. **Deploy > Manage deployments**, press the pencil on the one deployment, set **Version** to
   **New version**, and press **Deploy**. The link stays the same, so nothing else changes.

## Install or update with Xcode on your Mac

You need Xcode 16 or newer, a cable, and an iPhone on iOS 17 or newer.

An update installs over the app you have, so your link and settings carry over.

1. In Terminal, in your copy of the repo: `git checkout -- ios && git pull`. The first part drops the
   team choice Xcode saved into the old project, so the pull goes through.
   (First time? `git clone https://github.com/mformanas/accountability` instead.)
2. Open `ios/HealthSync/HealthSync.xcodeproj` in Xcode.
3. Click **HealthSync** (blue icon) in the sidebar, pick the **HealthSync** target, then
   **Signing & Capabilities**. Set **Team** to *Your Name (Personal Team)*.
   - If you changed the bundle identifier before, set it to the same one again, so the app
     updates instead of installing a second copy. If Xcode says the identifier isn't available,
     pick something only you would use, such as `com.yourname.healthsync`.
   - **HealthKit** should be listed. If it isn't, press **+ Capability** and add **HealthKit**.
4. Plug in the iPhone, pick it at the top of Xcode and press **Run** (⌘R).
5. First install only: if the iPhone says the developer isn't trusted, go to
   **Settings > General > VPN & Device Management**, tap your Apple ID, tap **Trust**, and Run again.
   Turn on **Settings > Privacy & Security > Developer Mode** if the iPhone asks.

## Set it up on the iPhone

1. First time only: on the iPhone, open the accountability app in Safari and sign in. In the three-dot
   menu, open **Connect Apple Health** and tap **Copy link**. In Health Sync, tap the gear, paste it,
   tap **Use this link**. The link is private to you and carries a private code (code=…). Health Sync keeps it in the iPhone's Keychain, never shows it,
   and sends it with every sync; the script then turns away syncs for that person without it. An older link with no
   code works until the first sync with the new one.
2. Open **Health Sync**. When Apple Health asks, tap **Turn On All**, then **Allow**.
3. Tap **Sync now**.
4. To fill in older days, open Settings and tap **Send all my history** (keep the app open and the
   iPhone plugged in until it says it's done; if it stops, tap **Carry on sending all my history**).
   After an update that reads a new kind of data (such as stand hours), Apple Health asks again: tap
   **Turn On All**, then **Allow**.
5. For background syncs, keep **Settings > General > Background App Refresh** on, and on for
   Health Sync.

If something stays empty, open the **Health** app, tap your picture, then **Privacy > Apps >
Health Sync**, and turn on what's missing.

## What a free Apple ID allows

- **HealthKit and background refresh:** both allowed. Apple's capability table lists HealthKit and
  Background Modes for a free Apple Developer account.
- **7 days per install:** the app stops opening 7 days after you install it from Xcode. Plug the
  iPhone in and press Run again. Your settings stay.
- **Up to 3 apps** of your own on the phone at once.
- **Background timing:** iOS decides. Usually a few runs a day; none after you swipe the app away.
  Health can't be read while the iPhone is locked, so a run on a locked phone tries again later.
  Opening the app always syncs.

## Heart rate zones

Apple doesn't share the Fitness app's own zones with other apps, so Health Sync works them out from
the heart rate readings during each workout, as a share of your max heart rate (220 minus your age,
from the birthday in Health): zone 1 under 60%, 2 60 to 70%, 3 70 to 80%, 4 80 to 90%, 5 90% and up.
With no birthday in Health, zones are left out.

## How it talks to the Sheet

Steps, per day:

```
GET <script link>?action=steps&user=<user id>&tz=<phone time zone>&count=<steps>&date=YYYY-MM-DD[&code=<private code>]
```

Everything else, in requests of up to 1,500 rows:

```
POST <script link>   (body sent as text/plain)
{ "action": "health", "user": "<user id>",
  "daily":    [[date, metric, value, unit], ...],
  "workouts": [[workout_id, date, start, end, type, indoor, duration_min, distance_m, active_kcal,
                total_kcal, avg_hr, max_hr, elevation_m, avg_power_w, max_power_w, avg_cadence,
                avg_speed_mps, laps, strokes, pool_length_m, source, details_json], ...],
  "sleep":    [[night, start, end, in_bed_min, asleep_min, core_min, deep_min, rem_min, awake_min,
                source], ...] }
```

The answer is `{ "ok": true, "daily": n, "workouts": n, "sleep": n }`, the rows added or changed.
