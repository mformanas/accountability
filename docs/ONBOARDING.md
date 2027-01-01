# First-time setup

What someone sees the first time they open the app (his call, Dec 31): their name, goals one habit at a time, Apple
Health if they want it, then the dashboard. **Demo only** until he says to move it over.

Try it: `?demo=new`, or **New person** in the demo box. It keeps its data beside the sample's in the same tab, so
**Sample data** goes back to the sample as it was. **Start over** begins again from the name.

| Piece | Where |
| --- | --- |
| The screens | `components/Welcome.tsx`, at `/welcome/` |
| Their order, and where someone got to (setting `onboarding`, per person) | `lib/onboarding.ts` |
| Sends an unfinished new person to the setup from any page | `RequireUser` in `components/RequireUser.tsx` |
| The demo's new person | `isNewDemo()` in `lib/demo.ts`, `newcomer` in `lib/store/demo.ts` |
| A dashboard with no goals | `NoGoalsYet` in `components/GoalProgressView.tsx` |

Rules it keeps:

- Typing the name is the sign-in, so it is asked once.
- Skip takes that habit's goal out; Back and the browser's Back keep what was typed and saved.
- No suggested numbers. Nothing is filled in for them.
- Running, biking and swimming are weekly distances (`runWeek`, `rideWeek`, `swimWeek` in meters for the swim). The
  dashboard's Cardio rows show them for the week; a race plan's own distances come first.
- Links inside the demo use `demoParam()`, so a tap never switches from one kind of demo to another.

Before the real page gets it:

- Start the setup only when `enterName` makes a new person (save `onboarding` there). People who used the app before
  have no such row and never see it. `needsWelcome()` is the one switch.
- The sign-in has no password: typing a name that exists opens that person's goals and log.
- Health Sync isn't in the App Store, so each person needs a Mac with Xcode to install it.
- Set goals needs a place to change the weekly distances.
- `runWeek`, `rideWeek` and `swimWeek` may hold old numbers in the Sheet (the swim in yards, from Dec 28).
