# Design systems: Poster and Woodblock

The app has exactly two design systems, **Poster** and **Woodblock**, the same on the test site and the real app. They are picked in the dashboard's three-dot menu (Style) and restyle every page: the dashboard,
the detail pages with their banners, KPI tiles and charts, the date pickers, the chart-point side panel, Log a goal,
Set goals, Connect Apple Health and the menu itself. Every change to the look has to pass "The guard" below.

Underneath both sits a shared base (`data-theme="manga"`, `app/theme-manga.css` on `app/globals.css`) that lays out
cards, charts and controls. It is never shown on its own: the boot script sets a design system before the first paint.

## Fonts

Lettering is Game HUD in both styles: Orbitron for titles and numbers, Exo 2 for everything else. The exceptions are
all here. Anything not in this table uses one of the first two.

| Font | Where | Why |
| --- | --- | --- |
| Orbitron (`--ds-font-display`) | Titles on plates, KPI values, scores, stamps | Manas picked Game HUD (Dec 31) |
| Exo 2 (`--ds-font-body`) | Body text, labels, buttons, tabs, fields, chart axes, dates | The same pick |
| Bangers, with its digits from Luckiest Guy (`--ds-font-comic`, `"Comic Digits"`) | The dashboard's top row: the name, the day ("Today") and the done count. On detail pages: in Poster the fold-out filter buttons and their lists (`.period-toggle`, `.period-list`), in Woodblock the titles of the KPI cards (`.habit-tiles dt`). Nowhere else | Manas wants them as they were: changed by mistake with the old fonts, asked back on Jan 2. Bangers' own 1 and 7 look alike, so the digits come from Luckiest Guy. **Don't remove it as an unused or old font** |
| Roboto | Inside Google's own sign-in button | Google's rules for that button |
| The device's own font | The × on a compare chip | It is a sign, not lettering |

## The guard

Two checks, so a font, color or size never changes by mistake again. Both need nothing installed.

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

## How a look is picked

| Piece | Where |
| --- | --- |
| The pick, kept in `localStorage` (`demo-style`) across refreshes | `lib/demoStyle.ts` (`demoStyle()`, `setDemoStyle()`) |
| `data-demo` and `data-dtheme="poster" \| "wood"` on `<html>` | the boot script in `lib/theme.ts`, before the first paint, and again by `components/DemoBanner.tsx` (also renders the Woodblock SVG filter `#inkRough` and mask `#brushV`) |
| A missing style or code file (a page the browser kept from before an update) | `lib/staleFiles.ts`: hides the page and opens it again under an address no one can have kept (`fresh=`, taken off on arrival), up to four times, so the bare base look never shows |
| Style group in the three-dot menu | `GoalsMenu` in `components/GoalProgressView.tsx` (classes `menuWrap`, `menu`, `menuLook` in `components/MangaPages.module.css`) |
| `data-theme="poster" \| "wood"` on the dashboard | `components/IndiaDash.tsx` (listens for the `demo-style` event) |
| `data-bannerdash` on `<html>` while the demo dashboard is shown | `components/GoalProgressView.tsx` (lets page-wide rules skip or target the dashboard) |

## Tokens

All tokens live in **`app/design-tokens.css`**. They are defined both on `:root[data-dtheme=…]` and on
`[data-theme=…]` (the dashboard), so any rule can use them.

### Shared

| Token | Value | Use |
| --- | --- | --- |
| `--ds-font-display` | `"Orbitron", sans-serif` | Titles, numbers, labels on plates ("Game HUD") |
| `--ds-font-body` | `"Exo 2", system-ui, sans-serif` | Body text |
| `--ds-font-comic` | `"Comic Digits", "Bangers", Impact, …` | The dashboard's top row, Poster's filter buttons and Woodblock's KPI titles on detail pages (see Fonts) |

The dashboard also sets `--font-display: "Orbitron", sans-serif` and `--font-body: "Exo 2", …` on
`.dash[data-font="hud"]` (`components/IndiaDash.module.css`).

### Poster: a flat fashion poster

| Token | Value | Use |
| --- | --- | --- |
| `--poster-ink` | `#111` | Text, outlines, section title plates (black stays behind section headings) |
| `--poster-paper` | `#fff` | Picked chips, white days |
| `--poster-cream` | `#fbf3dc` | Not-done tiles, bar tracks, side panel, pickers (pale off-white, not white) |
| `--poster-mustard` | `#f1c40f` | Page ground, the one accent, done check boxes |
| `--poster-mustard-card` | `#f6cf2a` | Cards and chart panels |
| `--poster-sand` | `#f3dfa0` | Detail banner gradient end, soft fills |
| `--poster-shadow` | `rgba(0, 0, 0, 0.18)` | Flat offset shadows |

Borders: `1.5px solid var(--poster-ink)`; corners square (`border-radius: 0`); shadows flat offsets
(`3px 3px 0 var(--poster-shadow)`) or none. Art: grayscale, high contrast, multiplied onto the cream or mustard
ground. Progress bars: cream track with a black outline and ten tick marks, solid fill with a black edge.
Section scores: big white numbers with a thick black outline, padded in from the edges. Small technical codes
("SEC-01 / LOG") and a barcode sit at the bottom of each dashboard card.

### Woodblock: an indigo ink drawing on cream paper

| Token | Value | Use |
| --- | --- | --- |
| `--wood-indigo` | `#22314d` | Ink: text, outlines, title bars, picked chips |
| `--wood-indigo-deep` | `#1f3a5f` | Deeper indigo for washes |
| `--wood-paper` | `#efe3c8` | Paper, text on indigo |
| `--wood-paper-panel` | `#f1e6cd` | Panels, side panel, pickers |
| `--wood-paper-light` | `#f3e9d2` | Light text on indigo bars |
| `--wood-seal` | `#a8321f` | Red seal: scores, done ticks, today ring |
| `--wood-shadow` | `rgba(34, 49, 77, 0.14)` | Soft paper shadows (`0 8px 18px`) |
| `--wood-radius` / `-sm` / `-lg` | `4px 10px 5px 9px` / `3px 9px 4px 8px` / `4px 12px 5px 10px` | Hand-cut, uneven corners |

Paper grain is an inline SVG noise background; art runs through `filter: url(#inkRough)`; vertical chart bars use the
`#brushV` dry-brush mask so they match the brush-stroke horizontal bars; dashboard banners carry a small ink-wash
cloud whose flat bottom sits on the banner's bottom edge. No wobbly double frame lines over text (Set goals page,
calendars).

### Rules both systems keep (his calls)

- Calories, carbs and fat are limits: going over shows an **OVER** tag, never red.
- Macro colours: protein green, carbs purple, fat yellow, calories orange; water is blue
  (`GOAL_INK` and `WATER` in `components/IndiaDash.tsx`; ring colours `RING_INK` for Move, Exercise, Stand).
- A done goal just says **Done** (no "Goal met").
- On a date change only the numbers roll (`Slot` in `IndiaDash.tsx`, `.slot`/`.reel`/`.strip` in its CSS) and
  the bars and charts change. No other animation, no comic tap effects (`.m-sfx`, `.m-slash`, … are hidden on
  the demo in `app/demo-styles.css`). The only idle motion on the dashboard is the slow egg turn on the Nutrition
  banner (`.egg-turn`) and the banner scenes themselves.
- Every page but the dashboard opens with its back arrow and title at the top left; only the dashboard shows his name.
- Edit and remove are always icons, never words ("for anything, edit and remove, always put icons", Dec 31): the
  shared pencil and trash `IconAction` (`components/workout/IconAction.tsx`), each with its words as the label for
  screen readers, at least 40px to tap. Poster draws them ink on pale white, Woodblock indigo on paper
  (`app/demo-styles.css`); they don't move on hover or press. On hover, or keyboard focus, only their colour changes
  ("on hovering, the color should change", Dec 31): Poster edit turns orange `#ffa04a` with an ink pencil, remove
  turns red `#e0412b` with a pale trash; Woodblock edit turns deep indigo, remove vermilion `#b5452e`, both with a
  paper icon. Touch screens get no hover colour. Anything new uses the same pair.
- Move, Exercise and Stand rings: one continuous band of colour; in Poster the unfilled part is pale white.
  They show only once Apple Health has sent something (Jan 1).
- The ninja as a helper (first-time setup, tour): `components/NinjaGuide.tsx`, standing on the card's top edge. Don't
  redraw him; colours come from `--gs-*`, his scarf from `--tc`.
- A Log today entry that is listed is done: no not-done wording. A logged yes/no goal reads "Done"; Cooking reads
  "Yes" or "No" (only Yes meets the goal; No is saved as a 0 so an unlogged day stays blank). Each entry shows the
  time it was logged after its name; Apple Health workouts show none. The list follows the tab picked.
- Log today's daily boxes are all one size, with their log buttons at the bottom.
- The dashboard Daily goals banner shows its rays only while the pointer is over it.
- Editing anything already logged or saved happens in the side panel ("that editing should happen on the right
  panel", Dec 31): the one `SidePanel` in `components/workout/DetailPanel.tsx` (the same panel the chart details use),
  from the right on wide screens, a sheet from the bottom on phones. A tap outside closes it, except when something
  was typed: then it stays open and offers Update or Discard.

## Where the styles live

| File | What it styles |
| --- | --- |
| `app/design-tokens.css` | The tokens above |
| `app/demo-styles.css` | Every demo page in each look: detail banners (`.habit-hero`), cards and chart panels (`.card`, `.stat-card`), KPI tiles (`.stats`), period switches (`.range-switch`, `.period-row`), best tiles (`.record-list`), charts (`.tc-chart-*`, `.ot-*`, `.row-bars`, `.trend-track`), chart type icons (`.tc-view-switch`), side panel (`.detail-panel`, `.detail-rows`, `.detail-list`), session list (`.habit-sessions`), Set goals (`.goals-page`, `dialog[aria-label="Goals"]`), the three-dot menu (`[role="menu"]`), and open pickers never clipped |
| `components/IndiaDash.module.css` | The dashboard: base grid and rows, the shared banner layer (`.dash[data-look="banner"]`), Game HUD lettering (`.dash[data-font="hud"]`), then `.dash[data-theme="poster"]` and `.dash[data-theme="wood"]`; rings; slot digits; egg turn; ninja placement |
| `components/PeriodCal.module.css` | The date picker (dashboard and detail pages use the same `PeriodCal`) |
| `components/SectionDetail.module.css` | Section detail pages (`/progress/section/`) |
| `components/SetGoalsCalendar.module.css` | Set goals (variables `--gs-*` in `app/demo-styles.css` map to the tokens) |
| `components/GoalProgressView.module.css` | The Today button beside the dashboard's date |
| `components/BlockStats.module.css` | Per-chart period blocks with dotted bars in the habit's colour |

## Shared themed components

Every demo page is built from these; style them once and both looks follow.

- `IndiaDash` (dashboard): four sections, Daily goals, Nutrition, Cardio, Strength, each opening with its banner;
  `Rings` (Move, Exercise, Stand), `CheckTile` (yes/no goals and weigh-in), `Slot` (rolling digits).
- `HabitHero` / `HabitScene` (`components/HabitScene.tsx`) with `HabitArt` and `EggHero`: the animated banners on the
  dashboard cards and detail pages (`.habit-hero`, `.habit-hero-strip`, `.habit-hero-label`).
- `PeriodCal` (date picker with per-day progress bars) and `PeriodPicker` (period row).
- `SectionDetail` (detail pages), `BlockStats` (per-chart period blocks), `TrendChart` (bar, dot and line charts with
  the icon switch), `OverTime` (this period against the last and the average), `DetailPanel` (chart-point side
  panel), `HabitStatsView` (habit pages: KPI tiles, best tiles, session list).
- `SetGoalsCalendar` (Set goals, opened as its own page on the demo) and `GoalsMenu` (three-dot menu with Style).

## Woodblock rule: lines never cross a chart

His rule (Dec 31): no decorative, frame or ink line may cross a chart or text. If one does, remove it.
Detail cards use a plain edge border (the hand-drawn double frame inside cards was removed for this reason).

## Rules across every page (his Dec 31 calls)

- Date pickers sit at the right end of the row of tabs or the title they belong to ("all the date pickers are on the
  right side"): the shared `.tab-row` with `.picker-end`. On a phone the picker drops to its own line, still right.
  A date field inside a form or the edit panel stays with its form. Back arrow and page title stay top left.
- Section titles are the detail page's black label: it ends where its words end, its right edge is cut on a slant and
  its left edge carries the section's colour (Log today: daily orange, meal green, cardio red, strength pink).
- Edit and delete are the shared pencil and trash icons; on hover or keyboard focus only their colour changes.
- Every trash asks in a pop-up before anything is deleted ("It should not just delete anything"). The pop-up is built
  into the shared `IconAction`, so any new trash gets it.
- Editing anything already logged happens in the right side panel (a bottom sheet on a phone).
- Main actions sit right aligned, the primary (filled) button last: Save to My favorites, then Log workout; Cancel,
  then Delete; Keep going, then Log workout. Buttons side by side share one height and text size.
- Pop-ups are small and centred, in the side panel's dialog look, sized to their content, with no animation.

## Slanted titles (Dec 31, his calls)
- One shape everywhere (Log today card titles, detail page chart titles, detail page banner titles): the outer left edge is straight and meets the box's left border; the section colour fills an upside-down triangle between that edge and the black's slanted left edge; the right end slants the same way. CSS: the `--slant` rules at the end of app/demo-styles.css.
- On a banner the triangle takes a darker step of the hue (70% hue, 30% black) so it stands apart from the banner's own colour.
- Woodblock uses the same shape with indigo in place of black and paper text.
- Dashboard banner titles are separate and unchanged.

## Chart type icons
- The bar, dot and line icons sit 14px to the right of the chart title, 8px above the chart.

## Shared parts never take page styles
- A page wrapper (like `.goals-page`) must not restyle shared parts: the date picker, icon buttons, chosen Home meal buttons are excluded from the Set goals button rule.

## Dec 31 additions (his calls)

- **Woodblock rings match the bars.** The Move, Exercise and Stand rings take the Woodblock bar treatment: the empty
  part is the bars' thin indigo ink line (45%), the filled part stays one continuous colour per ring with the bars'
  dry-brush streaks (SVG mask `#ringBrush` in `IndiaDash.tsx`), the `#inkRough` edge and `saturate(0.75)`. Poster rings
  are unchanged.
- **Poster chart grid lines** are a solid ink line at 35% (`rgba(20,20,20,.35)`, 1px) on every detail page chart
  (`.ot-grid`, `.chart-grid`, `.tc-chart-grid`), set once in `app/demo-styles.css`. Woodblock keeps its dashed line.
- **Week tag is a progress bar.** On the dashboard's Cardio rows the Week tag fills with the row's colour up to the
  week's percentage (full at 100 or more) over the look's pale bar colour, easing like the other bars.
- **Done strength day (Poster)** fills with the Strength colour with ink text; pale cream only for a day not done.
- **Home meal on the dashboard:** the label on its own line, in line with the other rows, then three equal boxes
  across the row: Breakfast, Lunch, Dinner. Empty is the look's pale tile (Poster cream, Woodblock paper) with an ink
  outline and ink name. Logged: Poster fills with the Daily goals colour and ink text, like a done strength day;
  Woodblock fills with `--wood-stamp` (the Done stamp's rust red) with paper text and ink hatching. Never black.
  No Done stamp, no score.
- **Nutrition hover:** the whole block under the banner highlights as one (pointer devices only), with the hand
  pointer everywhere in it; no single item lights on its own. Keyboard focus lights the block the same way. Every
  item and the empty space open the Nutrition page. Daily goals, Cardio and Strength keep per-item hover, because
  each of their items opens its own page.
- **Three-dot menu (demo):** Log today, Set goals, a 2px divider, Connect Apple Health, Style. One line per item; the
  menu widens to fit.
- **Phone dashboard (640px and under):** name, the date picker as arrows plus its calendar icon (the date stays in its
  label), and the three dots share the top row; the day and its count sit on the row under it.

## Shared parts added Dec 31 (both looks)

- **Source tag** (`components/SourceTag.tsx`, `.src-tag`): on each entry in a detail page's bottom list, where it came from. `Manual` (typed in the app), `Apple Health` (synced), `Manual + Apple Health` (typed, then joined with a sync). Poster: ink outline, cream / pink / half-and-half fill. Woodblock: indigo outline, seal red for Apple Health, dashed for both. No tag when the data doesn't say.
- **Entry edit icon** (`EditEntry`, `.entry-edit`): the shared pencil `IconAction`, 40px, in its own column at the right of a typed entry. It opens Log a goal on that entry's day and tab with the entry open for editing. Apple Health entries have none.
- **Effort out of 10**: an optional number box per set in the workout form, after Reps, same input style. A done set reads "45 lb × 12  Effort 8/10".
- **Quick note** (`NoteField` in QuickLogPage, `.noteField`): an optional text box labelled "Note (optional)", shared input style, at most 280 characters. In the pop-up that ends a strength workout, as the last field of the run, ride and swim form, and in the edit panel. Shown as plain italic text under the entry.
- **Chart grid lines**: Poster ink at 35%, solid 1px. Woodblock indigo at 40%, 1.2px, short dashes. Always under the data; the data and goal or limit lines stay darker.

- **Warning box** (`components/WarningBox.tsx`, `.warn-box`): for a message that warns, in place of a plain sentence. A drawn warning sign (not an emoji), a bold uppercase heading and the message under it. Poster: mustard plate, 2px ink edge, flat 3px ink shadow, ink sign with a mustard mark. Woodblock: pale seal-red wash, 2px seal-red edge, hand-cut corners, seal-red heading and sign. First use: the Log workout pop-up when a set isn't marked done.
- **Thrown darts and the falling board** (dashboard Daily goals banner): each click throws a dart into one of six spots; the sixth knocks the board over backwards about its bottom edge, darts and all, then it stands back up with only its own dart. Clicks are ignored while it's down; reduced motion just resets.

## First-time setup (Jan 1)
- One card per screen in the Set goals look, at most 760px wide, with the slanted title in the habit's colour, the back arrow at top left, Skip then Next at the right. See docs/ONBOARDING.md.
- **Progress bar:** one part per goal screen, drawn like the dashboard's bars (Poster: cream track, ink edge; Woodblock: indigo wash, hand-cut corners), filled with the habit's colour.

## Fields that open

- `components/SelectField.tsx` is the one dropdown and `components/DateField.tsx` the one date field. Use them instead of `<select>` and `<input type="date">`, whose opened state is drawn by the browser.
- `DateField` opens the same calendar as the dashboard (`PeriodCal`). In a field it also takes days ahead, and tapping the month's name shows the year's months, so a date months away is a few taps.
- `lib/useFloat.ts` places what opens: in the top layer, under its field or above it, always on the screen.
- Both work from the keyboard. Esc closes the list or calendar and nothing else.
- `FieldPop.module.css` holds the closed field and the open list in both styles. Typed boxes next to them match it.
