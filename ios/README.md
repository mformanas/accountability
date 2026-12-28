# Step Sync (iPhone app)

A small iPhone app that reads your daily step totals from Apple Health and sends them to the
accountability app. It sends exactly what the **Send steps** Shortcut sends, to the same script
link, so the web app and the Sheet need no change, and the app and the Shortcut can run side by side
(each one replaces that day's row, so nothing doubles).

What it does:

- Asks once for permission to read **Steps** from Apple Health.
- Reads the last 7 days as daily totals (iPhone and Apple Watch counted once, like the Health app).
- Syncs every time you open it, when you tap **Sync now** or pull down, and in the background when iOS allows it.
- Shows each day's total with a check mark once the script has saved it.
- Never sends a day that has no step data, so it can't wipe a real count with 0.

The script link and your user id are typed into the app's Settings, never written into the code.

## What a free Apple ID allows

- **HealthKit and background refresh:** both allowed. Apple's capability table lists HealthKit and
  Background Modes for a free Apple Developer account.
- **7 days per install:** the app stops opening 7 days after you install it from Xcode. Plug the
  iPhone in and press Run again. Your settings and sent history stay.
- **Up to 3 apps** of your own on the phone at once.
- **Background timing:** iOS decides. Usually a few runs a day; fewer on low battery; none after you
  swipe the app away in the app switcher. Health can't be read while the iPhone is locked, so a
  background run on a locked phone sends nothing and tries again later. Opening the app always syncs.

## Install with Xcode on your Mac

You need Xcode 16 or newer, a cable, and an iPhone on iOS 17 or newer.

1. Get the code on your Mac: `git clone https://github.com/mformanas/accountability` (or `git pull`
   if you already have it), then open `ios/StepSync/StepSync.xcodeproj` in Xcode.
2. In Xcode, open **Settings > Accounts**, press **+**, choose **Apple ID** and sign in. A free
   Apple ID is enough.
3. In the left sidebar, click **StepSync** (blue icon), pick the **StepSync** target, then the
   **Signing & Capabilities** tab. Set **Team** to *Your Name (Personal Team)*.
   - If Xcode says the bundle identifier isn't available, change **Bundle Identifier** to something
     only you would use, such as `com.yourname.stepsync`.
   - **HealthKit** should be listed below. If it isn't, press **+ Capability** and add **HealthKit**.
4. Plug in the iPhone, unlock it and tap **Trust** if it asks. On the iPhone, turn on
   **Settings > Privacy & Security > Developer Mode** and let it restart.
5. At the top of Xcode, pick your iPhone as the run destination and press **Run** (⌘R).
6. The first time, the iPhone says the developer isn't trusted. On the iPhone go to
   **Settings > General > VPN & Device Management**, tap your Apple ID under Developer App, and tap
   **Trust**. Press Run in Xcode again.

## Set it up on the iPhone

1. On the iPhone, open the accountability app in Safari, go to **Apple Health**
   (`/accountability/health/`) and tap **Copy my sync link**.
2. Open **Step Sync**, tap the gear, paste the link, tap **Use this link**, then **Done**.
3. Allow **Steps** when Apple Health asks.
4. Tap **Sync now**. Today and the last few days get a check mark once they're saved.
5. For background syncs, keep **Settings > General > Background App Refresh** on, and on for Step Sync.

If the days show but stay empty, open the **Health** app, tap your picture, then
**Privacy > Apps > Step Sync**, and turn on **Steps**.

## Every 7 days

When Step Sync stops opening, plug the iPhone into the Mac, open the project in Xcode and press
**Run**. That's all.

## Keep the Shortcut until you're happy

The **Send steps** Shortcut and its automations keep working. Leave them on until Step Sync has
been reliable for a while; both write the same row, so running both is harmless.

## How it talks to the Sheet

For each day it sends:

```
GET <script link>?action=steps&user=<user id>&tz=<phone time zone>&count=<steps>&date=YYYY-MM-DD
```

This is the `doGet` "steps" action in `apps-script/Code.gs`. It replaces that person's `steps` row
in `checkins` for that date and answers `{ "ok": true, "saved": true, ... }`.
