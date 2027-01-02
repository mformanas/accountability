# First-time setup

What someone sees the first time they open the app (his calls, Dec 31 and Jan 1): their name, a race if one is coming,
goals one habit at a time, goals of their own, Apple Health if they want it, then a short tour that ends on their
dashboard. **Demo only** until he says to move it over.

Order: sign in with Google, name, race, run, bike, swim, steps, strength days, daily moves, weight, food, own goals, Apple Health, tour.

Try it: `?demo=new`, or **New person** in the demo box. It keeps its data beside the sample's in the same tab, so
**Sample data** goes back to the sample as it was. **Start over** begins again from the name.

| Piece | Where |
| --- | --- |
| The screens | `components/Welcome.tsx`, at `/welcome/`; their shared card, boxes and lists in `components/WelcomeStep.tsx` |
| The first screen: one button to continue with Google | `components/SignInCard.tsx`, used by the demo's setup and by the real sign-in page (`components/GoogleSignIn.tsx`) |
| The ninja helper and his speech bubble, on every screen | `components/NinjaGuide.tsx` (the figure is the Cardio banner's, `NinjaFigure` in `components/RunArt.tsx`); his lines are `SAY` in `Welcome.tsx` |
| Race: details, suggested plan | `components/WelcomeRace.tsx`, `lib/raceSetup.ts`; the plan itself is `lib/racePlan.ts` |
| Food targets worked out from the weight goal | `lib/foodTargets.ts`, on the sum in `lib/weightGoal.ts` |
| Daily moves (push-ups, pull-ups, squats, dead hang) | `components/WelcomeMoves.tsx`; the list and suggested amounts are `DAILY_MOVES` in `lib/goals.ts` |
| Own goals | `components/WelcomeOwn.tsx`, with the form that Set goals uses, `components/OwnGoalForm.tsx` |
| The tour | `components/GuidedTour.tsx`, `lib/guidedTour.ts`; also **Take the tour** in the demo's three-dot menu |
| Their order, and where someone got to (setting `onboarding`, per person) | `lib/onboarding.ts` |
| Sends an unfinished new person to the setup from any page | `RequireUser` in `components/RequireUser.tsx` |
| The demo's new person | `isNewDemo()` in `lib/demo.ts`, `newcomer` in `lib/store/demo.ts` |
| A dashboard with no goals | `NoGoalsYet` in `components/GoalProgressView.tsx` |

Rules it keeps:

- It starts with Google (docs/google-sign-in.md), and there is no password or code. The name comes from the Google account;
  the name screen only checks it, and a change is saved (`setMyName` in `lib/session.ts`). On the demo nobody signs in and
  nothing is asked of Google: the button carries on with a made-up account.
- Skip takes that habit's goal out; Back and the browser's Back keep what was typed and saved.
- No suggested numbers unless they ask for a race plan or a food estimate, or say yes to a daily move. All can be changed
  before they're kept.
- Every screen is centered across and down; one taller than the window starts at the top and scrolls.
- Only the welcome moves (the ninja runs in), and not for someone who asked for less motion.
- A race leaves out the cardio screens it trains for (a run: running; a triathlon: all three), and the progress bar
  counts the screens that are left.
- The race step asks for the race, then, apart from it, "What you do in a normal week now". 0 or an empty box both mean not
  started: the plan then begins at about 2 miles, 5 by bike and 200 m, with walking in the runs and nothing quick.
- A race plan starts from what they do in a week now (`now` on the race), this week, and adds at most a mile a week to the
  long run. With too little time it says so and offers the longest race there is time for. Picking another level on Set
  goals drops `now`.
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
  goes back a page in the tour; a refresh carries on. Someone with no goals gets five stops instead of six.
- Running, biking and swimming are weekly distances (`runWeek`, `rideWeek`, `swimWeek` in meters for the swim). The
  dashboard's Cardio rows show them for the week; a race plan's own distances come first.
- Links inside the demo use `demoParam()`, so a tap never switches from one kind of demo to another.

Before the real page gets it:

- Start the setup only when `enterName` makes a new person (save `onboarding` there). People who used the app before
  have no such row and never see it. `needsWelcome()` is the one switch.
- The sign-in has no password: typing a name that exists opens that person's goals and log.
- Health Sync isn't in the App Store, so each person needs a Mac with Xcode to install it.
- `runWeek`, `rideWeek` and `swimWeek` may hold old numbers in the Sheet (the swim in yards, from Dec 28).

## On the real page

Built and **off**. One switch turns it on: `SETUP_ON_REAL` in `lib/setupOn.ts`. Google sign-in has to be on too.

| Who signs in | What opens |
| --- | --- |
| A new Google account (the script gives it an id like `u-0123456789ab`) | The setup, then the tour. Leaving midway carries on from there. |
| A new Google account that already has goals or anything logged | Their dashboard; the setup is marked done. |
| Anyone from before Google sign-in, tied to their account in the Sheet | Their dashboard, with no extra look-ups. |

With sign-in on and this switch still off, a new Google account lands on its dashboard: its name and the "No goals yet" card.
