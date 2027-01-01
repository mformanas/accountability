# Manga theme ("Shonen") design system

An original look for the whole app inspired by adventure manga and anime in general. It uses no characters, logos, symbols, title lettering or panels from any series.

Status: preview. Off by default. Turn on with `?theme=manga` on any page (kept in the browser), off with `?theme=classic`. Code: `app/theme-manga.css`, `lib/theme.ts`, `components/ThemePreview.tsx`, `components/MangaDefs.tsx`.

## Principles

Lessons from the poster preview, which was dropped as having too much of one color and patterns with no purpose:

- **Paper and ink first.** White panels with thick black lines carry the look. Color is an accent.
- **Each pattern means something.** Speed lines mark the page title, screentone shades charts and tile corners, a burst marks a goal you met, and speech bubbles hold chart details.
- **Several colors, each with one job.** Red is for actions, blue for data, yellow for highlights behind black text, and green for goals met.

## Color tokens

| Token | Light | Dark | Job |
|---|---|---|---|
| `--m-ink` | `#141414` | `#f2f2f2` | Lines, text |
| `--m-paper` | `#fffdf7` | `#1c1c1c` | Panels |
| `--m-page` | `#f4f1e8` | `#121212` | Page |
| `--m-red` | `#c8102e` | `#ff6b6b` | Primary buttons, title banner, averages |
| `--m-blue` | `#1a5fb4` | `#6fb1ff` | Charts, links |
| `--m-yellow` | `#ffd23f` | `#ffd35c` | Highlights behind ink text, bursts |
| `--m-green` | `#0b6e55` | `#4fd1a5` | Goals met |
| `--muted` | `#5a5a5a` | `#b8b8b8` | Secondary text |

Contrast (WCAG AA): ink on paper 18:1, muted on paper 6.8:1, blue on paper 6.2:1, red on paper 5.8:1, white on red 5.9:1, ink on yellow 12.8:1. Dark mode pairs are all 6:1 or more.

## Type

| Role | Font | Where |
|---|---|---|
| Display | Bangers | Title banner, page titles, greeting, big numbers, primary buttons, bursts |
| Body | M PLUS Rounded 1c 400 to 800 | Everything else, chart axes, panel captions |

Both are free under the SIL Open Font License, served by Google Fonts, and load only while the theme is on.

## Shape and depth

- Radius 2 to 3px: panels are rectangles.
- Panels: 3px ink border and a hard 4px ink shadow. Titles sit in a black caption box in the panel's top-left corner, like manga narration.
- Tiles: 2px ink border, a 6px color stripe on top (red, blue, yellow, green in turn), and screentone fading into the bottom-right corner.
- Buttons: 2px ink border and a hard shadow that disappears when pressed.

## Components

- **Title banner**: "Accountability!" in yellow Bangers with an ink outline, on a red banner with speed lines radiating from the center, tilted slightly.
- **Tabs**: a white strip with an ink frame; the current tab is black with a red underline.
- **Quote**: a speech bubble with a tail.
- **Goal met**: an impact burst reading "Done today".
- **Switches**: a framed strip; the picked option is black.

## Charts

- Bars: blue screentone outlined in ink; the bar you point at fills solid blue; the unfinished period is hatched.
- Lines: ink, 2.75px, with white points; the point you're on turns yellow.
- Areas: blue screentone fading toward the baseline.
- Averages: red, dashed 8/4.
- Tooltips: speech bubbles with a tail.
- Heart rate zones: blue, green, yellow, orange, red from easy to hard.
- Year grid: screentone dots that get bigger with more activity.
- Confetti uses red, blue, yellow and green.

## Accessibility

AA contrast in both modes, 44px touch targets kept, red focus rings, reduced motion respected as before, forced-colors mode falls back to system colors, and charts keep their tables.

## Motion

Anime-style motion, short enough that the app stays quick to use (most of it is under half a second). Nothing moves for people who turn on reduced motion. CSS: the end of `app/theme-manga.css`; count-ups and tap bursts: `components/MangaMotion.tsx`.

- **Title banner**: slams in from large and shakes once.
- **Page titles and greeting**: letter in from left to right, as if being inked.
- **Pages**: slide in like turning to the next panel.
- **Panels**: drop in one after another with a small overshoot; caption boxes swipe in from the left.
- **Tiles**: pop in, staggered.
- **Big numbers**: count up from zero, then land with a punch (a quick scale and tilt).
- **Goal met**: the "Done today" burst spins in, the tile shakes, and the burst throbs a few times.
- **Charts**: bars shoot up with an overshoot while speed lines flash across, lines draw themselves, points pop in, averages fade in, and HTML bars (zones, muscles, leaderboard) dash out from the left.
- **Speech bubbles**: tooltips and the quote pop open.
- **Taps**: buttons squash when pressed, and the main controls throw a small sound-effect burst (POW!, BAM!, WHAM!, ZOOM!, SMASH!, BOOM!); ticking an item shows DONE!.

## Version 3: full color and fight-scene action (Dec 28)

Feedback: the black-and-white version needed "more color, more motion and animation, like an action fight".

- **Page:** a smooth color wash (warm yellow to pink to lilac to sky; deep indigo to navy in dark mode). No new patterns.
- **Habit colors (`data-kind`, from `lib/habitKind.ts`):** steps orange, workouts purple, running red, biking teal, swimming cyan, protein gold, water blue, meditation magenta, cooking lime. Each card's stripe, wash, screentone corner and number shadow use it, and a habit's stats page uses it for captions, title slash and charts.
- **Section colors:** panels cycle red, blue, purple and orange for their caption and a second offset shadow.
- **Controls:** main buttons and the current tab use a hot red-to-magenta gradient; picked switches a purple-to-blue gradient. Refresh is an ink button with a gold shadow.
- **Charts:** bars fill with an energy gradient (gold at the top, the habit's color below); areas glow in the habit's color; lines glow.
- **Contrast:** white text only on deep red, blue, purple, magenta and the gradients between them (at least 5.1:1); ink text on every lighter color (at least 6:1). Dark mode puts ink text on light fills.
- **Motion (reduced-motion turns all of it off):** one impact flash and screen slash when a page opens; taps throw a slash, an impact ring and a sound-effect word; the main button, ticks, Refresh and a met goal shake the page (at most once a second); bars charge low and glow, then blast up past the top and settle with a flash at the base; met goals pulse an energy aura; numbers land with a colored flash.

## Version 4: living habit scenes (Dec 28)

Feedback: think beyond boxes and text; make each habit its own visualization, with dots, lines and the text itself interactive, so that touching it feels like awe.

- **Where:** each habit card on Home, and a large panel on top of each habit's own page. Manga theme only; the current look is untouched.
- **Scenes (lib/mangaScenes.ts):** running is speed lines and a dashing streak that follows the pointer; steps is a dot field rippling under marching footfalls; swimming is layered waves that wake behind the pointer and splash on a tap; biking is a wheel you spin by dragging; workouts are impact strikes with cracks, and focus lines close in on the pointer; anything else gets breathing focus lines. How busy each scene is comes from its number, on a log scale.
- **The number:** drawn as dots that fly in from the left, dodge the pointer, scatter on a tap and snap back, and morph when the range changes. The real number stays in the page for screen readers; the canvas is aria-hidden.
- **Ink trail:** the pointer leaves a short fading brush stroke anywhere on the page.
- **Performance and access:** one shared animation loop, only for scenes on screen; dot count capped; reduced motion draws one still frame with the number settled and no listeners; forced colors hides the scenes and shows the number as text.
- **Checking:** add `scenedebug=1` to the address for a one-line readout of the loop.

## Version 5: Home as one illustrated spread (Dec 28)

Feedback: hide the menu, Log something, Friends this week and Today for now; no box or heading around Your habits and no box per habit; more illustration, not a web page structure.

- In the manga preview only, the top menu, Log something, Friends this week, Today and Add a person are hidden (not removed). Refresh stays as a small, faint button.
- Habits are drawn straight onto the page (HabitSceneRunner `open` mode): ink lines plus a glow of the habit's color, edges fading into the page, no panel.
- The spread mixes sizes (the first habit large, two wide, the rest small), staggers every other one down, and right-aligns every third. On phones it is two columns with some habits full width.
- Tapping a habit opens its page, which keeps its large dark panel.

## Version 6: Home as stacked habit bands (Dec 28)

Feedback on version 5: the scattered spread looked odd; the interaction and motion were right. He also asked for his name as the title, no greeting line, and no box while Home loads. Inspiration (not copied): a portfolio home page with stacked full-width color bands and raised tabs.

- **Header:** the person's name plus "!" in Bangers with a gold offset shadow, on a thin ink rule. Refresh sits small on the right. The tab menu stays hidden. The name comes from `.app-tabs-name` in AppTabs.tsx, hidden outside the manga theme.
- **Hidden on Home:** the greeting (`.hello`), Log something, Friends this week and Today. The Your habits panel has no box from first paint (`:has(#totals-heading)`, which also covers the loading line).
- **Bands:** each habit is a full-bleed strip tinted with its own color (`--tc` at 30% over the page), overlapping the one above. A slanted manga-panel tab is cut with `clip-path`, left on odd bands, right on even ones. The tab holds a numbered label ("01 STEPS", from a CSS counter) and the emoji as a white-outlined sticker. The number is the interactive dot text, big, under the label. The scene draws over the whole band in ink, with no mask.
- **Motion:** a band lifts 14px on hover and its label gets an ink underline. No lift with reduced motion.
- **Phone (under 760px):** wider tabs (about two thirds of the width) and smaller labels and stickers.
- Open scenes now render at no more than 1.5x pixel density, to keep seven full-width canvases smooth.

## Version 7: racing stripes on one screen (Dec 28)

Feedback on version 6: he liked the stacked bands but they read as too close to the example, and every habit has to fit on one screen with no scrolling.

- **Stripes, not tabs:** each habit is a diagonal speed stripe with parallel slanted edges (`clip-path`, `--cut` 26px, 14px on phones), stacked with a thin gap. No raised folder tabs.
- **Jersey plate:** the label is a black slanted plate with a gold "#01" and white Bangers text.
- **Layout in a stripe:** plate, then the dot number, then the emoji sticker at the far end. The number swaps to the right on every other stripe. "Done today" stays as the burst on desktop and becomes a gold underline on the plate on phones (the words stay for screen readers).
- **One screen:** MangaMotion measures where the habit list starts (`--totals-top`) and how many habits there are (`--habit-count`). The list then takes exactly the rest of the screen (`100dvh`), with a floor of 60px per habit. Each stripe is a size container, so the plate, number and sticker scale with its height. The minimums line hides when a stripe is under 110px tall.
- **Motion:** a stripe slides 10px to the right and deepens its color on hover, and the plate gets a gold underline. No slide with reduced motion.
- Checked with seven habits at 1440×900 and 500×844, with the demo strip showing: everything fits with no scrolling.

## Version 8: anime close-up strips (Dec 28)

He sent a reference image for the band style: stacked full-bleed strips split by thin black slanted cuts, each a tight close-up, mostly grayscale with one glowing accent color per strip. Only that visual language is used. Nothing comes from the image's series (no characters, eyes or symbols).

- **Cuts:** the list sits on near-black (#050506). Each strip's top edge is slanted at its own angle (`--l`/`--r` per position, cycling every six), and the grayscale frame (`::before`) starts 5px below that edge, so a thin black cut shows between strips. Strips overlap by 30px (16px on phones, via `--k`).
- **Close-up:** the habit's own emoji, blown up to about 1.5 times the strip's height, grayscale with high contrast at 50% opacity, rotated and cropped by the strip. It sits right of center on odd strips and left on even ones.
- **One accent:** the scene's ink switches to light (`--m-ink: #f1f1f4` on the strip) so its lines read on the dark frame. The habit color stays only in the hot strokes, the dots behind the number, a soft glow (`--scene-glow: 0.2`, read by HabitSceneRunner) and the plate's edge and number.
- **Plate:** near-black with a 4px accent edge on the left, a colored "#01" and light Bangers text. On hover the frame brightens and the plate gets an accent underline.
- Hidden through his habits menu (not deleted): Days cooked at home, so his Home shows six strips.
- Checked on his real data at 1440×900 and 500×844: everything fits on one screen, all scenes run, no errors.

## Version 9: ink art, steeper cuts, title row (Dec 28)

Feedback on version 8: the emoji close-ups read as emoji, not anime art. He also wanted more slanted cuts, the Day/Week/Month/Year switch on the same row as his name, and the name styled as a manga title.

- **Ink art (components/HabitArt.tsx):** each strip now has an original inline SVG drawing, made the way a manga panel is drawn: heavy black ink, white highlights, screentone dot patterns, focus and speed lines, and steep perspective, with the habit color (--tc) as the single glow (`.art-acc` with drop-shadows).
  - **Drawings:** steps is a trail of shoe prints receding into the distance. Running is a track rushing toward you, with the finish tape snapping. Riding is a tilted wheel close-up. Swimming is a curling wave with foam claws and spray. Workouts is a weight plate with the bar driving toward you. Protein is an egg cracking open with a glowing yolk. Anything else gets a brush circle.
  - **Framing:** each drawing has a 600×150 crop of its 600×300 page (the second value in `ART`), fitted with `slice` into the visible band of its strip (top 22px, bottom 52px × --k).
- **Motion moves into the art:** the wheel spins, the speed lines streak, the wave bobs, the prints light up in turn, the egg cap wobbles, and the focus lines pulse. Hovering speeds up the wheel and the streaks. With `--scene-plain: 1` the canvas scene skips its own drawings and keeps the dot number and the tap sparks. Reduced motion stops all of it.
- **Cuts:** steeper, from 0 to 52px per strip edge (--l/--r), with a 52px overlap.
- **Title row:** the range switch and the ⋯ menu are absolute inside the habits panel. MangaMotion measures the title row's middle (--hdr-y) and the Refresh button's left edge (--hdr-right) so they sit on that row. On phones, Refresh shows only its icon and the switch is compact.
- **Name:** white impact lettering with a 0.09em black outline (paint-order stroke), red and black offset drops, a skew of -9° and a rotation of -3°, over a burst of black focus lines (repeating-conic-gradient, masked to a ring).
- **Limit worth saying:** the drawings are hand-written vector art in code. They're stylized panel art, not painted anime illustration. Real illustrated art would need image files drawn by an artist.

## A separate look: "motion" (Dec 28, evening)

On a call he said the anime strips were a good exploration with too much going on, and asked for a simple Home in a separate exploration, with the anime one kept as it was. That look is its own preview at `?theme=motion` (lib/theme.ts, app/theme-motion.css). The manga preview is unchanged.

- **Home holds only three things:** his name, the Day/Week/Month/Year switch on the same row, and the habits. Each habit is a small figure made of dots that does the habit on a loop, with only its number beside it. There are no labels; the label stays for screen readers. Tapping a habit opens its stats page.
- **Figures (lib/motionFigures.ts):** steps is a walker leaving footprints, run is a runner with speed lines, swim is a swimmer wheeling its arms through a line of water, ride is a rider pedaling with the wheels turning, workouts is a front squat with a barbell, cooking is a pancake flipping over a flame, protein is a bouncing egg, water is a drop and ripples, and anything else is a figure sitting and breathing. The pose is worked out every frame and the dots spring toward it.
- **Interaction:** pointing at a figure pushes its dots aside and speeds it up, and a press bursts them apart. With reduced motion, each figure is drawn once.
- **Motion look, second pass (Dec 28, ~18:55):** he found the dot stick figures too simple. Each piece is now drawn like a chronophotograph:
  - a solid ink figure with real limb thickness, head and torso;
  - the last six poses fading behind it in the habit's color, shifted back for the moving habits;
  - fine particles drifting off it, carried back by the motion and a gentle swirl;
  - a soft disc of the habit's color behind it.

  Props are drawn too: swim water in two layers, wheels with blurred spokes, barbell plates, a flame of three flickering tongues, and a cream egg with a yolk. Hover speeds the piece up and pushes the particles aside, and a press throws a burst of particles off the figure.
- **Motion look, third pass (Dec 28, ~19:05):** he said the pieces were still stick figures, only thicker, and asked for anime-inspired figures. The figures now have:
  - tapered filled limbs (thigh to calf to shoe, upper arm to forearm to fist) and a torso shirt in the habit's color;
  - spiky hair streaming back, with an eye glint;
  - far limbs in a lighter tone for depth.

  Anime effects: the runner has a headband with fluttering tails, speed lines and flicking sweat. The lifter squats with spiked hair, front-view eyes, an impact flash at lockout and sweat at the bottom. The swimmer and the rider wear caps, the swimmer's hand entry throws spray, and the rider has speed lines. Pose trails are cut to four, at 22% opacity. These are still drawn in code from shapes, not illustrated.
- **Manga preview, version 10 (Dec 28, ~19:50): from comic to TV anime.** He set the motion preview aside ("I do not like this motion one") and said the manga preview looked like a comic, not like Japanese animation. Changes:
  - Each strip is now a painted anime background (components/AnimeArt.tsx, replacing HabitArt on Home):
    - steps: a hill road at golden hour, with utility poles and falling petals;
    - workouts: a gym at dusk, with light shafts onto a barbell;
    - run: a stadium track at sunset, with a flaring sun and speed streaks;
    - ride: a coast road under cumulus clouds, with a rail rushing past a bicycle whose wheels spin;
    - swim: a pool from above, with caustics and a bobbing lane rope;
    - protein: an anime food shot of a glossy egg, with steam and sparkles.
  - The page is a sky gradient, and cuts between strips are lines of light.
  - Numbers and the name use Dela Gothic One with a white-to-tint fill, a deep outline and a glow. Labels sit on glass pills, and the switch, ⋯ and Refresh are glass.
  - The page opens on a white bloom. Taps no longer show comic sound words.
  - The dot-number canvas is hidden on Home. All numbers sit on the left.
  - Detail pages still carry much of the comic styling, which is the next pass if he likes this.
- **Two previews (Dec 28, ~20:05):** at his ask there are now two previews, comic and anime, and the motion preview is removed (still in git history).
  - The comic version is the manga theme as it was at 12:29, opened with ?theme=comic (or ?theme=manga).
  - The anime version is ?theme=anime. It sets data-theme="manga" plus data-anime, and every version 10 rule is scoped to `[data-anime]`.
  - HabitArt renders only in the comic version, and AnimeArt only in the anime version.
- **Previews without the strip (Dec 28, ~20:10):** the top 'You're previewing' strip is hidden (ThemePreview SHOW_STRIP=false). While a preview is on, the boot script keeps ?theme=comic or ?theme=anime on every address the app moves to, so the address bar always matches the look on screen. ?theme=classic goes back to the current look.
- **Comic detail pages (Dec 28, ~20:20):** a habit's page now carries the comic Home's look:
  - the top panel is a Home strip (gray ink frame, the habit's HabitArt drawing, a slanted cut), with the scene's motion and the tap-and-drag dot number drawn over it (open mode);
  - the title is lettered like the name;
  - the range switch matches Home;
  - the tiles are small dark strips with #01 jersey plates and lettered numbers in the habit's color;
  - section titles are plates.

  This applies to the comic preview only.

## Visual library, comic version (Dec 28, ~20:40). A proposal, not applied yet.
The page was /library/ (open with ?theme=comic); removed Jan 1, 2027 at his ask with the old Habit stats page (/habit/), both kept in git history. In brief:
- **Color means intensity, not identity.** There is a five-step heat scale from cool to warm: Calm #a9d4f5, Easy #5b9be6, Steady #7a5fd0, Hard #c9302f, Max #8e0b24.
  - Each step is darker than the last, so the order still reads in grayscale. Blue to purple to red avoids the red-green confusion.
  - Steps are measured against his own history per habit, so step 3 is a normal day.
  - Heart-rate zones 1 to 5 map onto steps 1 to 5.
  - No rainbow scales.
- **Habit identity** is carried by the habit's drawing, its name plate and its place, never by hue.
- **States** are outside the scale. Minimum met is a green check. A personal best is a gold burst, and gold means nothing else. Below minimum is a gray open circle, not red. No data is a dotted outline.
- **Shapes:**
  - a slanted bar for an amount per period, a line for a trend, a dot for a single session;
  - a dashed ink line for the minimum, a burst for a record, triangles for change;
  - a slanted strip for a habit, a plate for a label.
- **Type:** Bangers for names, plates and numbers. M PLUS Rounded for sentences and labels. Seven fixed sizes; line height 1 for Bangers and 1.5 for body text.
- **Space and layout:**
  - spacing scale 4, 8, 12, 16, 24, 32, 48; content up to 1120 px wide, page margins 24 px on a computer and 16 on a phone;
  - one 4° slant everywhere, square corners and no shadows;
  - strip anatomy is plate, number, drawing; tiles sit 2 or 4 per row; controls are 40 px plates.
- **Motion:**
  - Press: 100 ms, Snap.
  - Quick: 200 ms, Glide.
  - Enter: 320 ms, Glide.
  - Hit: 320 ms, Snap.
  - Count: 600 ms, Glide.
  - Loop: 2.4 s or more, linear.

  Items in a group start 60 ms apart, 6 at most. Only transform and opacity animate. With reduced motion, things fade in over 100 ms.
- **Running art:** three options to pick from (winged spike, track serpent, stopwatch sprinter). The swim wave creature is the benchmark.

Sources:
- Crameri et al., The misuse of colour in science communication, Nature Communications 2020: https://www.nature.com/articles/s41467-020-19160-7
- ColorBrewer scheme types: https://colorbrewer2.org/learnmore/schemes_full.html
- Garmin heart rate color zones: https://www8.garmin.com/manuals/webhelp/forerunner225/EN-US/GUID-DA94D501-8DA7-46A4-93D4-34504337272C.html
- Material Design duration and easing: https://m1.material.io/motion/duration-easing.html
- **Running drawing tryouts (Dec 28, ~20:55):** in the comic preview, ?run=spike|serpent|watch puts that drawing (components/RunArt.tsx) on the run Home strip and the running page's top panel. The choice is kept in localStorage and carried in the URL; ?run=current goes back to the current art.

## Running art: ninja run (Dec 28, preview only, ?run=ninja)
- An original character (no existing anime IP): spiky hair, scarf streaming back, body leaning far forward, arms swept straight back.
- Two afterimages behind it (accent color and paper), speed lines, dust puffs at the feet, a ground line and an accent glow.
- Motion: the two leg poses swap every 0.18 s (art-legA / art-legB), the scarf flutters (art-flutter), the body bobs fast, dust pulses.
- Placement: full size on the running page hero; on the Home strip the scene is drawn at 0.62 and moved up, because that strip only shows about y 120 to 195 of the 600-wide drawing space.
- Code: components/RunArt2.tsx (Ninja), picked through RUN_ART2 like the other tryouts. The six wider directions in that file are kept but not offered.
- Dec 28, second pass from his reference picture (mood and composition only; the character in it is someone else's and is not reproduced): an original masked ninja in a dark hood and red scarf and sash, sprinting straight at the viewer with fist and knee thrust forward, coming out of a big orange sun disc with a rough brush-splatter edge on its left. Cel-shaded solid shapes with an orange rim light, two smaller afterimages receding into the sun, dark burst lines around it, dust at the feet. The stride swaps sides every 0.18 s. On Home it is framed as a close-up from the head to the waist.
- Dec 28, third pass on his call ("more abstract... not coming towards me, but in the plane going right side"): an abstract ink figure running right across a warm sun. One leaning wedge for the body, two blades swept straight back for the arms, two sharp tapered strokes for the legs in a sprint stride (the first blur-wheel legs read as a tire, so they were replaced), a red scarf ribbon and tapered brush streaks trailing left, dust behind. On Home it is drawn at 0.46 to fit the strip's visible band.
- Dec 28, fourth pass ("still a stick figure... the workout, bike and swim are more fluid, more character"): redrawn in the swim art's language. One flowing ink mass for the body that sweeps back into a comet tail, crescent arms swept back, curved filled legs in a sprint stride (two poses swapping, faint smear), a glowing accent scarf (art-acc), halftone shadow offset, paper highlight contours along the form, spray dots behind the feet. Home scale 0.42.
- Dec 28: visual library page updated on his ask. Section 8 is now "Illustration": the live art for running (abstract ninja), swimming, biking and workouts side by side, plus the shared drawing rules (filled fluid shapes, abstract with character, side on moving right, dot shading and highlights, one accent color, limbs swap poses with no wheel shapes, reads small and large, original only). The running-pick section and the old tryout drawings are gone from the page.
- Dec 28: legible interactive numbers (his ask: fun but hard to read). The dot numbers on Home strips and the habit page's top strip now melt into solid lettering at rest (paper-white face, dark outline, drop in the habit's color). Touch or drag scatters them into dots; letting go settles them back. Reduced motion shows the solid lettering. Rule added to the library's type and motion sections.

## Visual library colors applied to the comic preview (Dec 28, his yes)
- lib/heat.ts: heat steps 1 to 5 (0 = nothing). habitHeat() gives each habit's step for Day, Week or Month from its pace per day in the period against its pace per day over the 12 weeks before; Year and All show step 3 (no earlier stretch loaded). heatOf() gives a chart value's step against the median of the same chart.
- Home strips and habit pages carry data-heat; CSS maps it to --tc and --hc, so the strip accent, the number's colored drop, the scene sparks and the habit page's tiles follow intensity, not a color per habit. Workout stats tiles are gray.
- Charts: columns, dots, points, HTML bars and row bars carry data-heat and fill with their step; lines and axes ink; average a dashed ink line; area a light gray. Heart-rate zones 1 to 5 use steps 1 to 5; zone rows in tables (label "Zone n") too. Calendar squares go cool to hot.
- The picked range tab is a black plate with white letters (gold is kept for personal bests).
- All scoped to :root[data-theme="manga"]:not([data-anime]), so the anime preview and the live look are untouched.
- Dec 28 (call): identity colors back on Home strips and habit-page framing (steps orange #ff8a1f, running vermilion #ff5a36, biking green #1fb89a, swimming cyan #12b5d8, workouts magenta #d6409f, protein yellow #f2c200); charts and bars keep the heat scale. Numbers stay solid on hover; dots only while pressed or dragged. Detail pages: back button and title in the header in place of his name, emoji hidden, range switch top right (below the title on phones). Biking page: the scene no longer draws a second wheel over the ink wheel. Ninja stride, bob, streaks and scarf speed up with a tap (--boost from the scene).
- Dec 28 (call): no #01/#02 order numbers on plates (Home strips and page tiles); plates show the name only.
- Dec 28 (call): the number effect reacts only when the pointer is over the digits (their box plus a little room); hover or touch there scatters the dots; the rest of the strip does not set it off.
- Dec 28 (call): hovering a Home strip dims the others (saturate 0.4, brightness 0.72) over 200 ms Glide; no effect on touch screens.
- Dec 28 (call): Workouts art does small quick reps on hover (lift 10, tilt ~1.4°, 0.56 s alternate, Glide).
- Dec 28 (call): ninja confirmed as the running art; it is now the default in the comic preview (no ?run= needed; the run param is no longer used).
- Dec 28 (call): Set goals page (/goals/, from Home's Set goals button; habits fixed). Goals saved under settings key "goals" (minimums untouched). Daily: steps, nutrients (kcal, protein, carbs, fat), push-ups, pull-ups, squats, dead hang min. Weekly: run, ride (mi), swim (yd), leg/push/pull days (defaults 2/1/1). Home strips show goal chips under the number; habit pages a goals panel with slanted bars. Protein strip/page renamed Nutrients (calories as the strip number, from Apple Health). Leg/push/pull days tagged from logged moves (>=3 sets and >=40% of leg+push+pull sets). New timed move: Dead hang. Week is the default period. Workout art redrawn: ink lifter, overhead press, end-on plate.
- Dec 28 (call): comic is now the app's only look (live, no ?theme needed). Anime preview and the Refresh button removed; reload fetches fresh data. Classic look: commit 7c79286 is the last version with it as default. Loading text replaced by the ink-ninja loader. Goals display on Home/pages held back at his ask; only the Set goals page saves them.
- Dec 28 (call): workout art is now a back hanging from a pull-up bar (seen from behind); hover/tap pulls up with tension lines in the habit color.
- Dec 29 (call, his reference): workout art redrawn in faceted low-poly shading (plum #1d0b28, #3d1a55, purple #6a3b98, lavender #b48ae3, flex #f3e6ff); identity pink stays for tape, headband and strain lines.
- Dec 29 (call): loader = three looping comic panels (ninja running in place, fast rider, swimming sea monster) on halftone; row hovers: ninja faster, tentacle sway + ripples, egg cap pops + yolk spills, pull-up.
- Dec 29 (call): pull-up dropped at his ask; workout art = bench press (side view, fluid ink, end-on plate), reps quicken on hover. Running and workout art on Home use 'meet' so the drawing is whole and centered in the row at any width.
- Dec 29 (call): Home rows are interlocking trapezoids (--S slant 40px, each row taller on its art side, alternating), thin even black rule between rows; art alternates sides (steps, run, swim right; workouts, bike, nutrients left), sized to the row height and vertically centered; phones: art takes 64% of the row on its side. Ninja runs on a ground line with the sun on the horizon.
- Dec 29 (call): look follows the device by default; Home's ⋯ (beside Set goals) opens Settings > Theme: Follow my device, Light, Dark (saved on the device, key accountability:mode). Habit labels sized from the screen (desktop clamp 1.3-2.2rem, phone 1.05-1.5rem).
- Dec 29 (call): digits use "Comic Digits" (Luckiest Guy, self-hosted public/fonts, unicode-range 0-9, size-adjust 122%) so 1 and 7 differ; letters stay Bangers. Detail banner hint text removed.
- Dec 29 (call): Nutrients detail banner = EggHero (components/EggHero.tsx): whole egg, each tap cracks it (3 stages), 4th tap opens it (cap flies, yolk spills, CRACK!), a new egg drops in 1.6 s later. No rays (scene plain). Detail pages show only the loader until the data is in, then the banner.
- Dec 29 (call): a tap on the Nutrients banner away from the egg throws 5 mixed comic veggies (tomato, carrot, broccoli, pea pod) that arc out and fade (1.2 s); taps on the egg still crack it.

## Dec 29 (call, later)
- Period filter: one shared pick (lib/sessionPick.ts, sessionStorage, cleared on a browser refresh) for Home and the habit pages. On phones the buttons fold into one filter button (components/PeriodPicker.tsx). Day is a range on the habit pages, with ‹ › to step back through days.
- Pop-ups close on an outside tap or Escape (lib/useDismiss.ts); the closing tap does nothing else.
- Workouts counts leave out runs, rides and swims (withoutSports in lib/workouts.ts): Home, the Workouts page, Workout stats counts and streak. Cardio sections on Workout stats still show them.
- Running and Biking: All / Outdoor / Indoor, from the watch's indoor flag (or an indoor exercise when typed in).
- Every habit page: Week over week and Month over month (components/OverTime.tsx), last 12 of each.
- Banner taps (data-tap 1..3 on .habit-hero, rules prefixed :root .habit-hero.habit-hero so they beat hover): sea monster wiggle/wave/leap; ninja faster then dashes out and back (.ninja-dash); bench strains, cracks, snaps, resets; wheel spins up, shoots off, rolls back (.ride-roll). Steps: a fading footprint where tapped.
