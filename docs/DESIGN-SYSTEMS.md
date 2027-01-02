# The design system: Poster and Woodblock

The app has two styles, **Poster** and **Woodblock**, and nothing else. They are picked in the dashboard's three-dot menu
(Style) and restyle every page, the same on the test site and the real app. This guide says what there is, which shared part
to use, and the owner's (Manas's) rules for each. It is a snapshot: change a section when the thing it describes changes.

**See it live:** the test site's [design page](https://mformanas.github.io/accountability/test/design/) shows every part
below in both styles, made from the app's own components (`components/DesignPage.tsx`). A new shared part is added there too.

Contents: [Using it](#using-it) · [The guard](#the-guard) · [Fonts](#fonts) · [Colors](#colors) ·
[Sizes, space and edges](#sizes-space-and-edges) · [Motion](#motion) · [Components](#components) · [Screens](#screens) ·
[How the styles work](#how-the-styles-work)

## Using it

1. Look for the part on the design page or under Components and use that one. Never draw a second version of something
   that exists. "Make X look like Y" means X uses Y's component.
2. Take fonts, colors and sizes from the lists here. A rule that works in one style needs its twin in the other.
3. Look at the change in both styles, on a laptop and a phone, with pop-ups open.
4. Pass the guard.

## The guard

Two checks, so a font, color or size never changes by mistake. Neither needs anything installed.

1. **The design list** (`scripts/design-check.mjs`, `npm run check`). `docs/design-list.json` holds every font and the
   rule that uses it, every color and every text size in the app. `npm run build` checks the code against it first and
   stops when something is used that isn't in the list, or when something in the list is gone. Use what's in the list.
   Only when Manas asked for the change: `node scripts/design-check.mjs --accept`, and commit the list with it.
2. **The picture check** (`scripts/look-check.mjs`, run by `.github/workflows/look.yml` on every push to `test`). It
   opens every page, pop-up, panel and form of the new version and of what the real app has, in both styles, at laptop
   and phone width, and keeps a picture of every place that differs: before, after and what changed. The pictures and
   `report.md` are on the `look-check` branch; the run's own file on GitHub has every page, changed or not.

**Before anything goes to `main`: look at every picture in the report.** Each difference has to be something Manas asked
for. Anything else goes back first. A removal is safe only when its pages look the same before and after.
To compare with an older version, add a line `Look-before: <commit>` to the commit message. New pages, and steps that
take several taps, are added to the list at the top of `scripts/look-check.mjs`.

## Fonts

Lettering is Game HUD in both styles: Orbitron for titles and numbers, Exo 2 for everything else. The exceptions are all
here. Anything not in this table uses one of the first two.

| Font | Where | Why |
| --- | --- | --- |
| Orbitron (`--ds-font-display`), weights 600 and 800 | Titles on plates, KPI values, scores, stamps | Manas picked Game HUD (Dec 31) |
| Exo 2 (`--ds-font-body`), weights 500 and 700 | Body text, labels, buttons, tabs, fields, chart axes, dates | The same pick |
| Bangers, with its digits from Luckiest Guy (`--ds-font-comic`, `"Comic Digits"`) | The dashboard's top row: the name, the day ("Today") and the done count. On detail pages: in Poster the fold-out filter buttons and their lists (`.period-toggle`, `.period-list`), in Woodblock the titles of the KPI cards (`.habit-tiles dt`). Nowhere else | Manas wants them as they were: changed by mistake with the old fonts, asked back on Jan 2. Bangers' own 1 and 7 look alike, so the digits come from Luckiest Guy. **Don't remove it as an unused or old font** |
| Roboto | Inside Google's own sign-in button | Google's rules for that button |
| The device's own font | The × on a compare chip | It is a sign, not lettering |

Text sizes: body 1rem, labels and small text 0.72 to 0.85rem, panel titles 1.05 to 1.2rem, page titles and KPI values 1.3 to
2.3rem. `docs/design-list.json` has each one and the file that uses it. Labels on plates and KPI cards are capitals with a
little space between the letters (0.04 to 0.12em); buttons and tabs are in normal case.

## Colors

One color scheme, light, whatever the device is set to. There are no dark-mode rules anywhere, and `color-scheme: only light`
keeps browsers from darkening the page. Tokens live in `app/design-tokens.css`.

### Poster: a flat fashion poster

| Token | Value | For |
| --- | --- | --- |
| `--poster-ink` | `#111` | Text, outlines, title plates, picked tabs, main buttons |
| `--poster-paper` | `#fff` | Text on ink, boxes to type in |
| `--poster-cream` | `#fbf3dc` | KPI cards, bar tracks, buttons, side panel, pickers, what isn't done yet |
| `--poster-mustard` | `#f1c40f` | The page's ground |
| `--poster-mustard-card` | `#f6cf2a` | Cards and chart panels |
| `--poster-sand` | `#f3dfa0` | The far end of a detail banner |

Keep the black behind section titles, and not too much white.

### Woodblock: an indigo ink drawing on cream paper

| Token | Value | For |
| --- | --- | --- |
| `--wood-indigo` | `#22314d` | Text, outlines, title plates, picked tabs, main buttons |
| `--wood-indigo-deep` | `#1f3a5f` | Deeper washes, the pencil on hover |
| `--wood-paper` | `#efe3c8` | Paper, and text on indigo |
| `--wood-paper-panel` | `#f1e6cd` | Panels, side panel, pickers |
| `--wood-paper-light` | `#f3e9d2` | Buttons, light text on indigo |
| `--wood-seal` | `#a8321f` | Scores, today's ring, warnings |
| `--wood-stamp` | `#a4462a` | The Done stamp and a logged Home meal |

Panels and the page carry a paper grain. Art goes through an ink filter (`#inkRough`), and bars have dry-brush streaks
(`#brushV`), both drawn by `components/DemoBanner.tsx`.

### Goals, the same in both styles

| Goal | Color |
| --- | --- |
| Daily goals, steps, calories | orange `#ff8a1f` |
| Water | blue `#1e88e5` |
| Protein / carbs / fat | green `#2e9e4f` / purple `#7c5cff` / yellow `#e6b400` |
| Running / biking / swimming | red `#ff5a36` / green `#1fb89a` / blue `#12b5d8` |
| Strength | pink `#d6409f` |
| Move / Exercise / Stand | `#ef3e6d` / `#5fbf1f` / `#16b3cf` |

A title plate's corner takes its section's color. Calories, carbs and fat are limits: going over says **Over**, never in red.

## Sizes, space and edges

| | Poster | Woodblock |
| --- | --- | --- |
| Outline | 1.5px ink (2px round a group of tabs) | 1.5px indigo (2px round panels) |
| Corners | Square | Hand-cut and uneven: `--wood-radius` `4px 10px 5px 9px`, `-sm` `3px 9px 4px 8px`, `-lg` `4px 12px 5px 10px` |
| Shadow | Flat, to the lower right: `3px 3px 0` at 18% under a card, `2px 2px 0` at 20% under a button | Soft: `0 8px 18px` indigo at 14% under a panel; none under buttons |
| Keyboard focus | A 2px ink line inside the edge | The same in indigo |

- **Space** goes in steps: 4, 6, 8, 10, 12, 14, 16 and 18px. 8px between things in a row, 10 to 12px between fields, 14px
  between cards on Log a goal, 18px between blocks on a detail page. Text never touches an edge: at least 8px at the top and
  bottom and 12px at the sides.
- **Tap size:** at least 40px for an icon, 36px for a tab and 44px for a button or a field.
- **Widths:** a phone is up to 640px, a narrow window up to 900px. The setup is at most 760px wide.
- **Lines never cross a chart or text** (Woodblock above all). If a frame, grid or ink line does, take it away.

## Motion

- On a change of date or period only the numbers roll (`Slot` in `components/IndiaDash.tsx`) and the bars and charts move to
  their new size. Nothing else: no zoom between pages, no bursts, no "POW".
- Detail banners and the dashboard's drawings move slowly by themselves. The egg turns on its upright axis, the dartboard
  like a wheel, footprints light up one after another.
- A tap on a dashboard banner plays its own small scene: vegetables fly, darts land and the board falls, the ninja runs.
- Under the pointer only the color of a button or icon changes. Nothing jumps.
- Everything rests when the device asks for less motion.

## Components

Each row: what it is for, the shared part, and its rules.

### Buttons

| Part | For | Use | Rules |
| --- | --- | --- | --- |
| Main button | The one thing to do | `<button className="primary-button">` | Filled ink or indigo. One per group, last, at the right. At 45% when it can't be pressed |
| Plain button | Every other choice | `<button>` | Same height and text size as the main one beside it |
| Show more | The rest of a list | `.text-button` | Ink on a detail page |
| Back | To the page before | `.back-icon` | Top left on every page but the dashboard |
| Edit, link, calendar, delete | On a row | `IconAction` | Always icons, never words. At least 40px. Edit and link turn orange under the pointer (indigo in Woodblock), delete red. Delete always asks first. Link sits before the pencil on a typed workout |
| Three dots | The dashboard's menu | `GoalsMenu` | Log a goal, Set goals, a line, Connect Apple Health, Take the tour, Style last. One line each |

### Titles and panels

| Part | For | Use | Rules |
| --- | --- | --- | --- |
| Title plate | The name of a page, panel, chart or banner | `h1`, `h2` inside the part | A slanted plate as wide as its words. Its straight left edge meets the panel's edge, with the section's color in an upside-down triangle |
| Panel on a form page | Log a goal, Set goals, the setup | `.card` of `QuickLogPage.module.css` in `.goals-page` | No panel inside a panel |
| Panel on a detail page | Charts and lists | `Card` (`.card.stat-card`) in `.habit-stats` | 18px apart, same left and right edge as the KPI cards |

### Tabs, switches and dates

| Part | For | Use | Rules |
| --- | --- | --- | --- |
| Tabs | What the page shows | `role="tablist"` with `.range-switch.page-tabs` | The picked one is filled, with the section's color at its left |
| Switch | The period of a chart, or the goal of a page | `PeriodPicker` | On a phone or in a narrow window it folds into one button with a funnel |
| Calendar | A day, week, month or year | `PeriodCal` | The same one everywhere. Year is the calendar year. Days with data have a dot; on the dashboard, a small bar for how much got done |
| Date with arrows | The dashboard and Log a goal | `DayPicker` | At the right end of its row. On a phone the dashboard shows only its icon |

Every chart has its own period, kept until the page is refreshed. On a narrow window the period sits above the chart, never
against the chart's bar and line switch.

### Fields

| Part | For | Use | Rules |
| --- | --- | --- | --- |
| Number or text | Typing | `Field` on Log a goal, `Box` in the setup | Label above, unit beside. Never a browser spinner |
| List to pick from | One of a few | `SelectField` | Never `<select>` |
| Date | A day, also ahead | `DateField` | Never `<input type="date">`; opens the same calendar. A tap on the month shows the year |
| Choices | Yes or no, or several | Buttons with `aria-pressed` | Once logged, the button says Done and stays filled |
| Note | A few words on a workout | `NoteField` | Optional, at most 280 characters |

What opens (`lib/useFloat.ts`) sits above the page under its field, or over it when there is no room, and Esc closes it.

### Lists, tags and stamps

| Part | For | Use | Rules |
| --- | --- | --- | --- |
| List of entries | Every run, day or meal | `SessionList`, `DayHistory` | Newest first, ten at a time. Name at the left, amount, icons at the right. A tap opens it in the side panel |
| Where it came from | Each entry | `SourceTag` | Manual, Apple Health, or both |
| Done, Over | A goal's state | The stamps in `IndiaDash` | Just "Done", never "goal met". No stamp for not done |
| Progress bar | How far along a goal is | `GoalRow` in `IndiaDash` | Ten marks, filled with the goal's color |
| Rings | Move, Exercise, Stand | `Rings` in `IndiaDash` | One unbroken band each; what's left is pale. Shown only once Apple Health has sent something |
| Check tile | Yes or no goals and the weigh-in | `CheckTile` in `IndiaDash` | The whole tile opens its page |

### Numbers and charts

| Part | For | Use | Rules |
| --- | --- | --- | --- |
| KPI cards | The numbers at the top of a detail page | `KpiTiles` | A card with nothing to show drops out. Even columns: two across on a phone or a narrow window. Values keep one size, and one that wouldn't fit its card shrinks to stay on one line |
| Chart over time | One number per day, week or month | `TrendChart` | Bars, dots or a line, picked with icons beside the title, without words. Never an area. Goal or limit as a dashed line. Pointer or tap on a point opens its details |
| This period against the last | Distance, workouts | `OverTime` | Three lines: now, before, and the average |
| Bars by kind | Weekdays, distances, heart rate zones | `.row-bars` | The value sits beside the bar |
| Grid lines | Every chart | Set once in `app/demo-styles.css` | Poster: solid ink at 35%. Woodblock: dashes at 40%. Always under the data |

### Messages

| Part | For | Use | Rules |
| --- | --- | --- | --- |
| Nothing logged | An empty page or period | `StatsEmpty`, `PeriodEmpty`, `NoGoalsCard` | One message per page, saying what to do |
| Warning | Something may be lost | `WarningBox` | A box with a drawn sign, never just a sentence |
| Pop-up | Yes or no before something is deleted or ended | `ConfirmDelete` | Small, in the middle, no animation. Cancel, then the main button. A tap outside or Esc changes nothing |
| Side panel | Details and every edit | `SidePanel`, `DetailPanel` | From the right; a sheet from the bottom on a phone. With unsaved typing a tap outside asks first |
| Loading | Waiting | `PageLoader` for a page, `InkLoader` for a part | One drawing, always in the same spot |

### Banners and the ninja

| Part | For | Use | Rules |
| --- | --- | --- | --- |
| Dashboard banner | The top of each section | `HabitHero` in `IndiaDash` | Score at the top left. A thin light edge round the figures |
| Detail banner | The top of a detail page | `HabitHero` | The goal's name, no number |
| Drawings | Inside a banner | `HabitArt`, `EggHero` | Poster in grays, Woodblock through the ink filter. Nothing is cut flat at an edge |
| The ninja | The helper in the setup and the tour | `NinjaGuide` | Stands on the card's top edge. Don't redraw him, and never a stick figure |

## Screens

| Screen | Made of |
| --- | --- |
| Dashboard | The top row (name, day, done count, date, three dots), then Daily goals, Nutrition, Cardio, Strength. Only here does the name show. Columns fill the width |
| Detail page | Banner with the back button and the switch on it, KPI cards, charts, the list of entries |
| Log a goal | Tabs with the date at the right, a panel per thing to log, what was logged that day |
| Set goals | Setup (Races, Weight goal, Daily goals, Cardio, Strength) and Calendar |
| Connect Apple Health | The link and the steps, nothing else |
| Sign in | One card with Google's button, the ninja above it |
| Setup | One card per screen with a progress bar, the ninja, Skip and Next (docs/ONBOARDING.md) |
| Tour | The ninja's box pointing at the real page |

## How the styles work

`<html>` carries `data-theme="manga"` (the shared base), `data-dtheme="poster"` or `"wood"` (the style) and `data-demo`.
They are set before the first paint by the script in `lib/theme.ts`; the pick is kept in `localStorage` (`demo-style`) and
read and changed through `lib/demoStyle.ts`. Names with "demo" are from before both sites shared one look.

| File | What it styles |
| --- | --- |
| `app/design-tokens.css` | The tokens: fonts, colors, corners |
| `app/globals.css` | Elements and shared parts, without a style |
| `app/theme-manga.css` | The shared base: cards, charts, banners and their motion |
| `app/demo-styles.css` | Every shared part in Poster and in Woodblock |
| `components/IndiaDash.module.css` | The dashboard's sections |
| `components/MangaPages.module.css`, `GoalProgressView.module.css` | The dashboard's top row and menu |
| `components/SectionDetail.module.css`, `BlockStats.module.css` | Detail pages and each chart's own period |
| `components/PeriodCal.module.css`, `FieldPop.module.css` | The calendar, and fields that open |
| `components/QuickLogPage.module.css` | Log a goal, and the form panels other pages share |
| `components/SetGoalsCalendar.module.css` | Set goals |
| `components/Welcome.module.css`, `NinjaGuide.module.css`, `GuidedTour.module.css` | Setup, the ninja's bubble, the tour |

- The files load in the order of the first four, so a rule in `app/demo-styles.css` wins over the base.
- On the dashboard `data-bannerdash` is set on `<html>`, so page-wide rules can leave it alone.
- A page's wrapper must not restyle shared parts: `.goals-page` leaves out the date picker, icon buttons and fields.
- `lib/staleFiles.ts` reopens a page whose style files are from before an update, so the bare base never shows.
