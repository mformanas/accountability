# Poster theme ("Matinee") design system

A look for the whole app drawn from hand-painted Indian cinema posters of the 1950s to 1990s, as seen in the Google Arts & Culture Indian cinema collection (Gumnaam, Mughal-E-Azam, Navrang, Trishul, Silsila, Kabhi Kabhie, Mera Naam Joker and others). It borrows the genre's visual language only: no poster artwork, title lettering or images are copied into the app.

Status: preview. Off by default. Turn on with `?theme=poster` on any page (kept in the browser), off with `?theme=classic`. Code: `app/theme-poster.css`, `lib/theme.ts`, `components/ThemePreview.tsx`.

## What the posters have in common

- **Paper and print**: aged cream paper, visible grain, slightly faded edges, colors that sit a little off their outlines (screen-print misregistration).
- **Saturated inks**: vermilion red, marigold and turmeric yellow, peacock teal, magenta, and a dark brown-black for outlines.
- **Lettering is the hero**: big, hand-painted display titles, often with a solid offset shadow or a second color behind them; Devanagari and Latin titles side by side.
- **Billing blocks**: small spaced capitals for credits at the foot of the poster.
- **Frames and ornament**: thick outer borders, an inner rule, stars, painted flourishes.

## Color tokens

| Token | Light ("Matinee") | Dark ("Night show") | Use |
|---|---|---|---|
| `--bg` | `#f3e3c3` poster paper | `#1c0f0b` | Page |
| `--surface` | `#fbf1da` light paper | `#2a1712` | Panels |
| `--text` | `#2b160d` ink | `#f8e8c8` | Body text |
| `--muted` | `#6b4a33` | `#d6b892` | Secondary text, axis labels |
| `--frame` | `#2b160d` | `#d6b892` | Panel borders, outlines |
| `--border` | `#c9a77a` tan | `#5a3a2a` | Soft rules, grid lines |
| `--accent` | `#b8321b` vermilion | `#f2a93b` marigold | Primary actions, lines, key numbers |
| `--accent-soft` | `#f6d79a` | `#4a2717` | Selected backgrounds |
| `--chart-fill` | `#e9a019` marigold | `#f2a93b` | Bars, dots (always outlined) |
| `--chart-avg` | `#0d5e63` peacock | `#6fd1c4` | Averages, second series |
| `--done` | `#0d5e63` peacock | `#6fd1c4` | Goal met |
| `--pink` | `#a3195b` magenta | `#ff7aa8` | Your own row, highlights |
| `--sun-soft` | `#f7d36b` turmeric | `#4a3216` | Records, notes |
| `--danger` | `#a01a10` | `#ffab9c` | Errors |

Contrast (WCAG AA): every text pair is 4.5:1 or more, for example ink on paper 13.6:1, muted on paper 6.3:1, vermilion on light paper 5.3:1, cream on vermilion 5.6:1, marigold on night surface 8.6:1. Marigold is too light to stand alone on paper (2:1), so every marigold shape gets an ink outline.

## Type

| Role | Font | Where |
|---|---|---|
| Display | Yatra One | Marquee title, page titles, greeting, stickers |
| Title and figures | Rozha One | Card titles, big stat numbers, tooltip headings |
| Body | Hind 400 to 700 | Everything else, chart axes, tables |

All three are free under the SIL Open Font License and served by Google Fonts. Each has Devanagari as well as Latin, which gives the Latin letters their poster accent and leaves room for Hindi labels later. Fonts load only while the theme is on.

Scale: page title clamp(1.8rem, 5vw, 2.4rem); card title 1.4rem; big number 1.6 to 1.9rem; body 16px; billing labels 0.75rem uppercase with 0.08em letter spacing. Display lettering gets a solid 2px offset shadow in marigold (light) or deep vermilion (dark).

## Shape, depth and texture

- Radius: 6px panels, 4px controls and tiles (posters are rectangles, not pills).
- Panels: 3px ink frame, an inner 1px rule 9px in, and a hard 5px offset shadow in vermilion, like a misprinted second color.
- Controls: 2px ink border and a hard 2 to 3px ink shadow that disappears when pressed.
- Texture: an SVG paper-grain tile over the page and panels, plus a faint warm vignette.
- Spacing: unchanged from the current app (4px base; 8, 12, 16, 20, 24).

## Components

- **Marquee header**: the app name in display lettering with stars, over the main tabs. Tabs sit on an ink strip like a cinema marquee; the current tab is a marigold ticket with a double rule.
- **Cards**: framed panels with a painted two-color flourish under the title.
- **Stat tiles**: ticket stubs with an inner rule; numbers in Rozha One, labels in spaced capitals. Met goals turn peacock with a tilted hand-lettered "done".
- **Buttons**: primary is vermilion with cream uppercase text; secondary is paper with an ink frame.
- **Switches** (Day/Week/Month/Year, chart type): one framed strip; the picked option is filled vermilion.
- **Inputs**: paper fill, 2px brown border, marigold focus ring.
- **Quote**: a vermilion banner in Rozha One.
- **Badges**: square-cornered, ink-framed.

## Charts

- Bars: marigold with an ink outline; the bar you're pointing at turns vermilion; the current, unfinished period is hatched.
- Lines: vermilion, 3px; points vermilion with an ink ring.
- Averages: peacock, dashed 7/4.
- Areas: marigold wash.
- Grid: tan, dotted. Axis labels: Hind 600, 11px, muted.
- Tooltips: a ticket. Ink with cream text and a marigold top edge (inverted in dark mode); the heading in Rozha One.
- Heart rate zones: turmeric to vermilion gradient, outlined.
- Year grid: paper, light marigold, marigold, vermilion-marigold, vermilion.
- Confetti uses the five poster inks.

## Accessibility

AA contrast in both modes, 44px touch targets kept, focus rings in peacock (or marigold on the ink tab strip), reduced motion respected as before, forced-colors mode falls back to system colors, and nothing depends on color alone (charts keep their tables).
