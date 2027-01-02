# First-time setup

What someone sees the first time they open the app (his calls, Dec 31 and Jan 1): their name, a race if one is coming,
goals one habit at a time, goals of their own, Apple Health if they want it, then a short tour that ends on their
dashboard. On the test site and on the real app, with the same code (Jan 2, his call). "The demo" below means the test site's
sample data.

Order: sign in with Google (real app only), name, race, run, bike, swim, steps, strength days, daily moves, weight, food, own goals, Apple Health, tour.

Try it: **New person** in the Test box on the test site (`/accountability/test/?show=new`). It keeps its data beside the sample's in the same tab, so
**Sample data** goes back to the sample as it was. **Start over** begins again from the name.

| Piece | Where |
| --- | --- |
| The screens | `components/Welcome.tsx`, at `/welcome/`; their shared card, boxes and lists in `components/WelcomeStep.tsx` |
| The sign-in card and the ninja's welcome | `components/SignInCard.tsx`, used by the real sign-in page (`components/GoogleSignIn.tsx`). The test site starts at the name. |
| The ninja helper and his speech bubble, on every screen | `components/NinjaGuide.tsx` (the figure is the Cardio banner's, `NinjaFigure` in `components/RunArt.tsx`); his lines are `SAY` in `Welcome.tsx` |
| Race: details, training, suggested plan | `components/WelcomeRace.tsx`, `lib/raceSetup.ts`; the plan itself is `lib/racePlan.ts` |
| Food targets worked out from the weight goal | `lib/foodTargets.ts`, on the sum in `lib/weightGoal.ts` |
| Daily moves (push-ups, pull-ups, squats, dead hang) | `components/WelcomeMoves.tsx`; the list and suggested amounts are `DAILY_MOVES` in `lib/goals.ts` |
| Own goals | `components/WelcomeOwn.tsx`, with the form that Set goals uses, `components/OwnGoalForm.tsx` |
| The tour | `components/GuidedTour.tsx`, `lib/guidedTour.ts`; also **Take the tour** in the three-dot menu |
| Their order, and where someone got to (setting `onboarding`, per person) | `lib/onboarding.ts` |
| Sends an unfinished new person to the setup from any page | `RequireUser` in `components/RequireUser.tsx` |
| The real sign-in page while Google sign-in is off: type a name | `components/NameSignIn.tsx` |
| The demo's new person | `isNewDemo()` in `lib/demo.ts`, `newcomer` in `lib/store/demo.ts` |
| A dashboard with no goals | `NoGoalsYet` in `components/GoalProgressView.tsx` |

Rules it keeps:

- It starts with Google (docs/google-sign-in.md), and there is no password or code. The name comes from the Google account;
  the name screen only checks it, and a change is saved (`setMyName` in `lib/session.ts`). On the test site nobody signs in:
  a new person starts at their name (Jan 2, his rule).
- Skip takes that habit's goal out; Back and the browser's Back keep what was typed and saved.
- No suggested numbers unless they ask for a race plan or a food estimate, or say yes to a daily move. All can be changed
  before they're kept.
- Every screen is centered across and down; one taller than the window starts at the top and scrolls.
- Only the welcome moves (the ninja runs in), and not for someone who asked for less motion.
- A race leaves out the cardio screens it trains for (a run: running; a triathlon: all three), and the progress bar
  counts the screens that are left.
- The race step asks when the plan starts (Jan 2, his call): today is filled in, and it can be any day up to race day.
  Nothing is planned before that day, also in a week it starts partway through. Until then the dashboard's Cardio section
  says "Race plan, Starts Jan 20" (`planAhead` in `lib/racePlan.ts`), and a tap opens the calendar.
- The race step has two screens, then the plan. They ask everything Set goals asks about a race, with the same fields
  (`components/RaceFields.tsx`; Jan 2, his call: "Onboarding should ask all these questions as well"): race, name, race day,
  plan starts, priority and goal, then what they do now, level, days a week and long day. Level and days show a suggestion
  that follows what they typed until they pick their own; a pick always wins. Every answer is kept as it's given
  (`RaceDraft` in `lib/raceSetup.ts`), so Back, another race or the shorter-race button loses none of it.
- "The longest you do in one go now" (`now` on the race, `longest: true`) is one run, ride and swim, not a week's total. The
  plan starts there, whatever the level. 0 means not started: about 2 miles, 5 by bike and 200 m, with walking in the runs.
  An empty box goes by the level. Races set up before Jan 2 hold a usual week's totals, read as before until they're edited.
- A plan adds at most a mile a week to the long run. With too little time it says so and offers the longest race there is
  time for.
- Races are planned side by side (Jan 2, his calls): each main race builds its own plan from its own start and level, and a
  week that two of them train in is shared, the longer session counting, never added up (`shareWeek` in `lib/racePlan.ts`).
  A race's taper, race week and easy weeks after decide that race's own sports. Edited days stay as they were edited.
- The food estimate: Mifflin-St Jeor resting burn (Am J Clin Nutr 1990; 51:241-7) times activity, less or more for the
  weight goal; with no weight goal, staying at their weight. At most 2 lb lost a week (NHLBI), never under resting burn or
  1,500 kcal (1,200 for women). None under 18, or when the goal is under a BMI of 18.5: it says so kindly, and they can type
  their own. "I'd rather not say" for sex uses the middle of the two versions.
- Height, age, sex and activity are used once and not saved. The weight typed there updates the weight goal's current one.
- Daily moves: each one needs a yes or a no. A yes goes on the dashboard under Strength; a no, or Skip, leaves it inactive
  under Strength on Set goals. Inactive is the day it was turned off (`movesOff` in the saved race plan, `off` on an own
  strength goal), so earlier days keep their score and nothing logged is lost. Someone with no `movesOff` saved sees no
  change. Strength goals people add are own goals with `section: "strength"`.
- No goals, no logging (Jan 2, his call): someone who skips every step gets one card, Set a goal. Log a goal is not in the
  menu or the tour, and its own address shows the same card. With goals set, it asks only for what they picked
  (`lib/picked.ts`). Accounts from before the setup keep the whole page.
- Weight (Jan 2, his call): there is no separate question about tracking it. Setting a weight goal turns the weigh-in on in
  Daily goals on the dashboard; Skip leaves it off. Their own goals screen says nothing about weight.
- Own goals come in three types: a number, a yes or no, or options (`lib/goalOptions.ts`). Home meals is the options goal
  that comes filled in, so a tap adds it; its pencil changes the options. `mealItem` in `lib/activity.ts` picks the item it is kept on, so a goal like "Cook dinner" stays that person's own.
- The tour never opens a page by itself. Each step either explains one part with a ring on it, or rings the real thing
  to tap (a goal, the three dots, a menu line, a tab, the back arrow) and says what it opens. It opens on a tap there, or
  on the button that says the same. A new page is named first, then explained a part at a time (`STEPS` in
  `components/GuidedTour.tsx`).
- Between pages the ninja runs on the spot, and the step count stays as it was until the next page is there. A page that's slow to come shows the app's loader (`InkLoader`), with him
  running on the spot over "Opening Steps". Only he moves, and with reduced motion he doesn't.
- Nothing is ever blank on the way. Every page's HTML starts with the same picture (`components/FirstPaint.tsx`,
  `lib/firstPaint.ts`), and `scripts/first-paint.mjs` moves the style files below it after the build, so the browser draws
  it before any of them are in. It matters right after an update, when the browser has to fetch the next page whole.
  It's the app's only page loader: a page still getting its numbers shows `PageLoader`, which keeps that same picture up
  instead of drawing another, and the back button is in its final place from the start.
- The first stop is about the whole dashboard, so nothing is ringed there.
- The page behind takes no taps, so the tour logs nothing. Skip and Esc end it on the page that's up; the browser's Back
  goes back a page in the tour; a refresh carries on. Someone with no goals gets four stops instead of six.
- Running, biking and swimming are weekly distances (`runWeek`, `rideWeek`, `swimWeek` in meters for the swim). The
  dashboard's Cardio rows show them for the week; a race plan's own distances come first.
- Links on the test site use `demoParam()`, so a tap never switches from one kind of sample data to another.

## On the real page

On for both: `SETUP_ON_REAL` in `lib/setupOn.ts` (`false` puts it back to the test site only). `needsWelcome` in
`lib/onboarding.ts` decides who gets the setup, each time a page opens, from the Sheet's own answer:

| Who | What opens |
| --- | --- |
| No goals, no plan, and nothing logged or saved themselves | The setup, then the tour. Leaving midway carries on from there. |
| The setup finished or skipped through (setting `onboarding`, `done`) | Their dashboard, also when it is still empty. |
| Any goal, plan, tick, weight, workout, favorite, water or meal of their own | Their dashboard. Never the setup. |
| A read that failed | The page as it is. The setup never starts on a guess, and nothing is written. |

- Not counted as data (`hasOwnData` in `lib/store/sheets.ts`): their name, the items everyone starts with, the
  `health_from` row, other people's rows, removed logs, and what Apple Health sent, including the workouts it adds and
  the Workout tick that comes with them.
- It runs after the start-over check (`lib/store/healthFrom.ts`), so nothing an old browser kept can decide it or come
  back in it. This device's mark (`setupMark` in `lib/session.ts`) only lets a page open at once; the Sheet has the last word.
- To send someone through it again, their `onboarding` row has to go too, along with their goals and logs.
- If Google sign-in is ever switched off, people type a name, and the setup starts on the name screen. There is no password, so anyone who
  types that name sees and can change that person's goals and log.
- Google sign-in is on since Jan 2, 2027 (docs/google-sign-in.md), so it starts with Continue with Google. A new Google account has its own
  empty place. Someone who set up under a typed name has to be tied to their Google address in the Sheet first, or they
  start empty.
- Health Sync isn't in the App Store, so each person needs a Mac with Xcode to install it.
