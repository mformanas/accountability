"use client";

import { useRouter } from "next/navigation";
import { type CSSProperties, type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { ConnectHealthSteps } from "@/components/HealthRoute";
import { PageLoader } from "@/components/PageLoader";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { demoParam, isDemo, isNewDemo } from "@/lib/demo";
import { foodEstimate, type FoodAnswers, type FoodEstimate } from "@/lib/foodTargets";
import { startTour } from "@/lib/guidedTour";
import { cleanGoals, GOAL_FIELDS, loadGoals, saveGoals, type GoalKey, type Goals } from "@/lib/goals";
import { FOOD_STEPS, GOAL_STEPS, loadWelcome, needsWelcome, RACE_STEPS, saveWelcome, WELCOME_STEPS, type FoodStep as FoodScreen, type GoalStep, type RaceStep, type WelcomeStep } from "@/lib/onboarding";
import { loadRacePlan, saveRacePlan, type CustomGoal, type RaceEntry, type SavedPlan, type SplitDays } from "@/lib/racePlan";
import { coveredByRaces, draftOf, lookAt, newDraft, raceFrom, type RaceDraft } from "@/lib/raceSetup";
import { getCurrentUser, setMyName, typedName } from "@/lib/session";
import { ACTIVITY, type Activity } from "@/lib/weightGoal";
import { NinjaGuide } from "./NinjaGuide";
import { DateField } from "./DateField";
import log from "./QuickLogPage.module.css";
import { draftReady, RaceChoice, RaceDetails, RacePlanStep, RaceTraining } from "./WelcomeRace";
import { OwnGoals } from "./WelcomeOwn";
import { MovesStep } from "./WelcomeMoves";
import { SignInCard, WelcomeNinja } from "./SignInCard";
import { Box, described, Pick, Step } from "./WelcomeStep";
import goalsCss from "./SetGoalsCalendar.module.css";
import css from "./Welcome.module.css";

/**
 * First-time setup (Jan 1, his calls): "just name is good. Nothing else." / "Right after that, goal setup." / "Simple
 * step-by-step version." One habit per screen, each with Skip, Back (the arrow at top left, as on every page) and a
 * progress bar; then Apple Health, which can be left at any point; "And then land them here", on the dashboard.
 *
 * Later that day: "the running ninja, that welcomes you... on every onboarding screen as a helper, telling you what
 * this step is about" (SAY, components/NinjaGuide.tsx) / "the whole onboarding should be center of the screen" / "before
 * the food, it should give you weight goal option, and then an option to generate the target nutrition"
 * (lib/foodTargets.ts) / "it should also ask if any race is coming and let user put the race details and then suggest a
 * plan for them that they can adjust. This should happen before asking for cardio goals. if the race covers any of the
 * cardio option, then don't ask that again." (components/WelcomeRace.tsx) / "ask user if they have any custom daily goals
 * that they wanna track and give example of meditation, home cooking etc." (components/WelcomeOwn.tsx) /
 * "the Daily moves should also get suggested during the onboarding" (components/WelcomeMoves.tsx) / "once the setup is done, the ninja should give a quick tour" (components/GuidedTour.tsx).
 *
 * Then: "i want google sign in" / "user should not be required to enter any code as google sign in is there": it starts
 * with Google (components/SignInCard.tsx), and the name comes from there.
 *
 * Every screen is one card in the Set goals page's look (.goals-page, app/demo-styles.css) with the shared fields and
 * buttons of Log a goal, so Poster and Woodblock both apply. Each answer is saved as they go on.
 */
const HUE: Record<WelcomeStep, string> = {
  signin: "#ffa04a", name: "#ffa04a", race: "#ff7f66", "race-details": "#ff7f66", "race-training": "#ff7f66", "race-plan": "#ff7f66", own: "#b79bf0", steps: "#ffa04a", run: "#ff7f66", ride: "#8fd48f", swim: "#7fd0ea", strength: "#f28cc6", moves: "#f28cc6", weight: "#7cc7c7", food: "#8fd48f", "food-type": "#8fd48f", "food-generate": "#8fd48f", "food-check": "#8fd48f", health: "#ff7f9e", "health-steps": "#ff7f9e",
};
const TITLE: Record<GoalStep, string> = { race: "Race", own: "Your own goals", steps: "Steps", run: "Running", ride: "Biking", swim: "Swimming", strength: "Strength days", moves: "Daily moves", weight: "Weight", food: "Food" };
/** What the ninja says on each screen: what the step is for, in one line. */
const SAY: Record<Exclude<WelcomeStep, "signin">, string> = {
  name: "Nice to meet you! Check your name, and then we'll set your goals one at a time.",
  race: "Is a race coming up? Tell me about it and I'll suggest a training plan that builds up to it.",
  "race-details": "Tell me about the race, and the day you want to start training. An A race gets its own full plan; B and C races fit into another one's.",
  "race-training": "Now about you. Your plan starts from what you can do today, and builds up from there. It's fine to start from 0.",
  "race-plan": "Here's a plan that builds up to race day. Change anything that doesn't fit your week.",
  own: "Anything else you want to do every day? It can be a number, a yes or no, or a few options to pick from, like home meals.",
  steps: "Steps are a goal for every day, so they're an easy one to keep up.",
  run: "This one counts for the whole week, so a rest day never sets you back.",
  ride: "Biking is one total for the week, and you can split it up however you like.",
  swim: "Swimming is a total for the week, in meters.",
  strength: "Pick your lifting days. They'll show on your dashboard and in your calendar.",
  moves: "A few quick moves for every day. Say yes to the ones you want. The rest wait in Set goals, in case you change your mind.",
  weight: "A weight goal is up to you. If you set one, I can use it to work out your food targets next.",
  food: "Now food. Bring your own numbers, or I can estimate them for you.",
  "food-type": "Fill in only the ones you want to keep track of.",
  "food-generate": "I need a few details for the estimate. I don't save your height, age, sex or activity.",
  "food-check": "Here's my estimate. It's only a starting point, so change any number you like.",
  health: "This part is optional. Connect Apple Health and your activity gets logged for you.",
  "health-steps": "Here's how to connect it. You can skip this now and find it later in the three-dot menu.",
};
const NO_DAYS: SplitDays = { legs: [], push: [], pull: [], cardio: [] };

const isGoal = (s: WelcomeStep): s is GoalStep => (GOAL_STEPS as readonly string[]).includes(s);
const isFood = (s: WelcomeStep): s is FoodScreen => (FOOD_STEPS as readonly string[]).includes(s);
const isRace = (s: WelcomeStep): s is RaceStep => (RACE_STEPS as readonly string[]).includes(s);
/** The goal a screen belongs to. */
const goalOf = (s: WelcomeStep): GoalStep | null => (isGoal(s) ? s : isFood(s) ? "food" : isRace(s) ? "race" : null);
/** The goal screens for this person: the cardio ones that a race plan covers are left out. */
const stepsFor = (plan: SavedPlan | null) => {
  const covered = coveredByRaces(plan?.races ?? []);
  return GOAL_STEPS.filter((s) => !covered.includes(s));
};
/** The nearest screen that is still asked, for one a race has since covered. */
const asked = (s: WelcomeStep, steps: GoalStep[]): WelcomeStep => (!isGoal(s) || steps.includes(s) ? s : steps.find((x) => GOAL_STEPS.indexOf(x) > GOAL_STEPS.indexOf(s)) ?? s);
const before = (s: WelcomeStep, steps: GoalStep[]): WelcomeStep => {
  if (s === "food-check") return "food-generate";
  if (s === "race-plan") return "race-training";
  if (s === "race-training") return "race-details";
  if (isFood(s) || isRace(s)) return goalOf(s)!;
  if (s === "health-steps") return "health";
  if (s === "health") return steps[steps.length - 1];
  return steps[steps.indexOf(s as GoalStep) - 1] ?? "name";
};
const after = (s: WelcomeStep, steps: GoalStep[]): WelcomeStep => steps[steps.indexOf(goalOf(s)!) + 1] ?? "health";

export function Welcome() {
  const router = useRouter();
  const [at, setAt] = useState<WelcomeStep | null>(null);
  const [goals, setGoals] = useState<Goals>({});
  const [plan, setPlan] = useState<SavedPlan | null>(null);
  // The estimate's answers and result live only here, so a refresh forgets them.
  const [answers, setAnswers] = useState<Partial<FoodAnswers>>({});
  const [estimate, setEstimate] = useState<FoodEstimate | null>(null);
  // The race being added or changed, until its plan is kept. Every answer goes in as it's given.
  const [draft, setDraft] = useState<RaceDraft | null>(null);
  const [blank] = useState(newDraft);
  const page = useRef<HTMLDivElement>(null);

  const home = () => router.replace(`/${isDemo() ? `?demo=${demoParam()}` : ""}`);

  /** What they have set so far; someone new has nothing, not the app's built-in numbers. */
  const load = async () => {
    const [g, p] = await Promise.all([loadGoals(), loadRacePlan()]);
    setGoals(g.saved ? g.goals : {});
    setPlan(p);
  };

  useEffect(() => {
    (async () => {
      // Not for them, or the Sheet didn't answer: their dashboard opens, and nothing here can save over anything.
      if (!(await needsWelcome().catch(() => false))) return home();
      const state = await loadWelcome();
      if (getCurrentUser()) await load();
      // On the real page they come here already signed in (components/SignInChoice.tsx).
      const start = state?.at ?? (getCurrentUser() ? "name" : "signin");
      window.history.replaceState(null, "", `#${start}`);
      setAt(start);
    })();
    // The browser's own Back and Forward move between the screens too.
    const onPop = () => {
      const s = WELCOME_STEPS.find((x) => x === window.location.hash.slice(1));
      if (s && (s === "signin" ? isNewDemo() : s === "name" || getCurrentUser())) setAt(s);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Each new screen starts at the top with the cursor in its first field, or on its title when it has none.
  useEffect(() => {
    if (!at) return;
    window.scrollTo({ top: 0 });
    (page.current?.querySelector<HTMLElement>("form :is(input, .field-box button)") ?? page.current?.querySelector<HTMLElement>("h2"))?.focus({ preventScroll: true });
  }, [at]);

  if (!at) return <PageLoader label="Opening the app" />;

  const go = async (s: WelcomeStep) => {
    if (s !== "name" && s !== "signin") await saveWelcome({ at: goalOf(s) ?? s, done: false });
    window.history.pushState(null, "", `#${s}`);
    setAt(s);
  };
  const finish = async () => {
    await saveWelcome({ at, done: true });
    // The ninja's tour takes them to the dashboard and shows them round from there.
    startTour();
  };
  const keep = async (g: Goals | null, p: Partial<SavedPlan> | null, stay = false) => {
    let now = plan;
    if (g) {
      const next = cleanGoals(g);
      await saveGoals(next);
      setGoals(next);
    }
    if (p && plan) {
      const next = { ...plan, ...p };
      await saveRacePlan(next);
      setPlan(next);
      now = next;
    }
    if (!stay) await go(after(at, stepsFor(now)));
  };

  // The estimate's check without an estimate (the browser's Forward after a refresh): back to its questions.
  const steps = stepsFor(plan);
  const on: WelcomeStep = at === "food-check" && !estimate ? "food-generate" : (at === "race-plan" || at === "race-training") && !(draft && draftReady(draft)) ? "race-details" : asked(at, steps);
  const goal = goalOf(on);
  const n = goal ? steps.indexOf(goal) + 1 : 0;
  const mine = plan?.races[0];
  const race = draft ?? (mine ? draftOf(mine) : blank);
  const change = (p: Partial<RaceDraft>) => setDraft((d) => ({ ...(d ?? race), ...p }));
  const keepRaces = async (races: RaceEntry[], stay = false) => {
    await keep(null, { races, ...(stay ? {} : { askedRace: true }) }, stay);
    setDraft(null);
  };
  const others = (plan?.races ?? []).slice(1);
  const covered = coveredByRaces(plan?.races ?? []);
  // Said once, on the screen after the race: why the next question isn't about running.
  const done = covered.length && steps[1] === on ? `Your race plan covers ${covered.length > 1 ? "running, biking and swimming" : "your running"}, so that's set. ` : "";
  const title = at === "name" || at === "signin" ? "Welcome" : n ? "Set your goals" : "Connect Apple Health";
  const say = on === "signin" ? null : on === "food-check" && estimate && !estimate.ok ? "I can't suggest numbers for this one, and that's okay. You still have a good way to go on." : on === "race-plan" && draftReady(race) && lookAt(raceFrom(race)).short ? "There isn't much time, so I kept this plan gentle. Change anything that doesn't fit." : done + SAY[on];
  return (
    <div className={`goals-page ${css.page}`} ref={page}>
      <div className={css.column}>
      <div className={`goals-page-head ${on === "name" || on === "signin" ? "visually-hidden" : ""}`}>
        {at !== "name" && at !== "signin" && (
          <button type="button" className={`back-icon ${css.back}`} aria-label="Back to the step before" onClick={() => go(before(on, steps))}>
            <span aria-hidden="true">←</span>
          </button>
        )}
        <h1 className="goals-page-title" data-long={title === "Connect Apple Health" || undefined}>{title}</h1>
      </div>
      <p className="visually-hidden" role="status">
        {goal ? `Goal ${n} of ${steps.length}: ${TITLE[goal]}` : title}. {say}
      </p>
      <div className={`${log.wrap} ${css.wrap}`} style={{ "--title-hue": HUE[on] } as CSSProperties}>
        {n > 0 && (
          <div className={css.progress}>
            <span className={css.count} aria-hidden="true">
              {n} of {steps.length}
            </span>
            <div className={css.track} role="progressbar" aria-label="Goals" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={n} aria-valuetext={`${n} of ${steps.length}`}>
              {steps.map((s, i) => (
                <span key={s} data-on={i < n || undefined} />
              ))}
            </div>
          </div>
        )}
        {say ? (
          <NinjaGuide hue={HUE[on]}>
            <p>{say}</p>
          </NinjaGuide>
        ) : (
          <WelcomeNinja hue={HUE[on]} />
        )}
        {at === "signin" && (
          <SignInCard note={<p className={css.small}>On the demo nobody signs in, so this carries on with a made-up account.</p>}>
            <button type="button" className="primary-button" onClick={() => go("name")}>
              Continue with Google
            </button>
          </SignInCard>
        )}
        {at === "name" && (
          <NameStep
            onNext={async (name) => {
              await setMyName(name);
              await load();
              await go(GOAL_STEPS[0]);
            }}
          />
        )}
        {on === "race" && (
          <RaceChoice
            race={mine}
            add={async () => {
              setDraft(race);
              await go("race-details");
            }}
            next={() => go(after(on, steps))}
            skip={() => keepRaces(others)}
            remove={() => keepRaces(others, true)}
          />
        )}
        {on === "race-details" && <RaceDetails draft={race} change={change} skip={() => keepRaces(others)} next={() => go("race-training")} />}
        {on === "race-training" && <RaceTraining draft={race} change={change} skip={() => keepRaces(others)} next={() => go("race-plan")} />}
        {on === "race-plan" && draftReady(race) && <RacePlanStep draft={race} change={change} save={(r) => keepRaces([r, ...others])} skip={() => keepRaces(others)} />}
        {(on === "steps" || on === "run" || on === "ride" || on === "swim") && <NumberStep key={on} step={on} goals={goals} save={(g) => keep(g, null)} />}
        {on === "own" && <OwnGoals goals={plan?.custom ?? []} change={(custom: CustomGoal[]) => keep(null, { custom }, true)} next={() => go(after(on, steps))} />}
        {at === "strength" && <StrengthStep goals={goals} split={plan?.split ?? NO_DAYS} save={keep} />}
        {on === "moves" && <MovesStep goals={goals} off={plan?.movesOff} save={(change, movesOff) => keep(withGoals(goals, change), { movesOff })} />}
        {at === "weight" && <WeightStep weight={plan?.weight} save={(weight) => keep(null, { weight })} />}
        {on === "food" && <FoodChoice goals={goals} hasGoal={!!plan?.weight?.target} pick={go} skip={() => keep(withGoals(goals, NO_FOOD), null)} />}
        {on === "food-type" && <FoodStep key={on} goals={goals} save={(g) => keep(g, null)} />}
        {on === "food-generate" && (
          <FoodQuestions
            answers={{ ...answers, current: answers.current ?? plan?.weight?.current }}
            weight={plan?.weight}
            skip={() => keep(withGoals(goals, NO_FOOD), null)}
            next={async (a) => {
              setAnswers(a);
              setEstimate(foodEstimate(a, plan?.weight));
              await go("food-check");
            }}
          />
        )}
        {on === "food-check" && estimate?.ok && (
          <FoodStep
            key={on}
            goals={{ ...goals, ...estimate.targets }}
            how={<HowMade e={estimate} answers={answers as FoodAnswers} weight={plan?.weight} />}
            save={(g) => keep(g, plan?.weight && answers.current ? { weight: { ...plan.weight, current: answers.current } } : null)}
            skip={() => keep(withGoals(goals, NO_FOOD), null)}
          />
        )}
        {on === "food-check" && estimate && !estimate.ok && <NoEstimate e={estimate} type={() => go("food-type")} skip={() => keep(withGoals(goals, NO_FOOD), null)} />}
        {at === "health" && <HealthStep onShow={() => go("health-steps")} onSkip={finish} />}
        {at === "health-steps" && (
          <>
            <ConnectHealthSteps />
            <div className={log.saveRow}>
              <button type="button" onClick={finish}>
                Skip for now
              </button>
              <button type="button" className="primary-button" onClick={finish}>
                I&apos;m connected
              </button>
            </div>
          </>
        )}
      </div>
      </div>
    </div>
  );
}

const maxOf = (k: GoalKey) => GOAL_FIELDS.find((f) => f.key === k)!.max;
/** The goals with one or more changed; an empty value takes that goal out. */
const withGoals = (g: Goals, change: Partial<Record<GoalKey, number | undefined>>): Goals => {
  const next: Goals = { ...g };
  for (const [k, v] of Object.entries(change) as [GoalKey, number | undefined][]) {
    if (v) next[k] = v;
    else delete next[k];
  }
  return next;
};

/** The made-up Google account's name on the demo. */
const DEMO_GOOGLE_NAME = "Manas";

/** Jan 1 (his call): with Google sign-in the name comes from there, so it's only checked, or changed, here. */
function NameStep({ onNext }: { onNext: (name: string) => Promise<void> }) {
  const [name, setName] = useState(() => (getCurrentUser()?.name ?? DEMO_GOOGLE_NAME).slice(0, 40));
  const [typed] = useState(typedName);
  return (
    <Step title="Your name" line={typed ? `This is what your dashboard calls you. To sign in, keep typing ${typed}.` : "This comes from your Google account. Change it if you go by something else."} read={() => (name.trim() ? () => onNext(name) : "Type your name to continue.")}>
      {(ids) => <Box type="text" label="Name" value={name} onChange={setName} by={described(ids)} bad={!!ids.error} maxLength={40} />}
    </Step>
  );
}

const NUMBER = {
  steps: { key: "steps", line: "How many steps do you want to walk each day?", label: "Steps", unit: "a day", whole: true },
  run: { key: "runWeek", line: "How far do you want to run each week?", label: "Distance", unit: "miles a week", whole: false },
  ride: { key: "rideWeek", line: "How far do you want to bike each week?", label: "Distance", unit: "miles a week", whole: false },
  swim: { key: "swimWeek", line: "How far do you want to swim each week?", label: "Distance", unit: "meters a week", whole: true },
} as const;

/** Steps a day, or a weekly distance. */
function NumberStep({ step, goals, save }: { step: keyof typeof NUMBER; goals: Goals; save: (g: Goals) => Promise<void> }) {
  const f = NUMBER[step];
  const [v, setV] = useState(goals[f.key] ? String(goals[f.key]) : "");
  const read = () => {
    const n = f.whole ? Math.round(Number(v)) : Math.round(Number(v) * 10) / 10;
    if (!v.trim() || !(n > 0)) return "Type a number above 0, or press Skip.";
    if (n > maxOf(f.key)) return `Type a number up to ${maxOf(f.key).toLocaleString("en-US")}.`;
    return () => save(withGoals(goals, { [f.key]: n }));
  };
  return (
    <Step title={TITLE[step]} line={f.line} read={read} skip={() => save(withGoals(goals, { [f.key]: undefined }))}>
      {(ids) => <Box label={f.label} unit={f.unit} value={v} onChange={setV} by={described(ids)} bad={!!ids.error} />}
    </Step>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SPLITS = [["legs", "Leg day"], ["push", "Push day"], ["pull", "Pull day"]] as const;

/** The same weekday buttons as Workout days on Set goals. */
function StrengthStep({ goals, split, save }: { goals: Goals; split: SplitDays; save: (g: Goals, p: Partial<SavedPlan>) => Promise<void> }) {
  const [days, setDays] = useState<SplitDays>(split);
  const store = (d: SplitDays) => save(withGoals(goals, { legsWeek: d.legs.length, pushWeek: d.push.length, pullWeek: d.pull.length }), { split: d });
  const toggle = (k: "legs" | "push" | "pull", i: number) => setDays((d) => ({ ...d, [k]: d[k].includes(i) ? d[k].filter((x) => x !== i) : [...d[k], i].sort() }));
  return (
    <Step
      title={TITLE.strength}
      line="Which days do you want to train legs, push and pull? They repeat every week."
      read={() => (SPLITS.some(([k]) => days[k].length) ? () => store(days) : "Pick at least one day, or press Skip.")}
      skip={() => store({ ...days, legs: [], push: [], pull: [] })}
    >
      {() => (
        <div className={goalsCss.splits}>
          {SPLITS.map(([k, label]) => (
            <div key={k} className={goalsCss.splitRow} role="group" aria-label={label} data-split={k}>
              <span className={goalsCss.splitName}>{label}</span>
              <div className={goalsCss.dayToggles}>
                {DAYS.map((d, i) => (
                  <button key={d} type="button" aria-label={DAY_NAMES[i]} aria-pressed={days[k].includes(i)} className={goalsCss.dayToggle} onClick={() => toggle(k, i)}>
                    {d}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Step>
  );
}

const FOOD: { key: "kcal" | "protein" | "carbs" | "fat"; label: string; unit: string }[] = [
  { key: "kcal", label: "Calories", unit: "kcal" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbs", label: "Carbs", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" },
];

function FoodStep({ goals, how, save, skip }: { goals: Goals; how?: ReactNode; save: (g: Goals) => Promise<void>; skip?: () => Promise<void> }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(FOOD.map((f) => [f.key, goals[f.key] ? String(goals[f.key]) : ""])));
  const read = () => {
    const out: Partial<Record<GoalKey, number | undefined>> = {};
    for (const f of FOOD) {
      const n = Math.round(Number(v[f.key]));
      if (!v[f.key].trim()) out[f.key] = undefined;
      else if (!(n > 0) || n > maxOf(f.key)) return `${f.label} needs a number from 1 to ${maxOf(f.key).toLocaleString("en-US")}, or leave it empty.`;
      else out[f.key] = n;
    }
    if (!FOOD.some((f) => out[f.key])) return "Fill in at least one, or press Skip.";
    return () => save(withGoals(goals, out));
  };
  return (
    <Step
      title={how ? "Your estimate" : TITLE.food}
      line={how ? "Your daily targets. Protein is a number to reach; calories, carbs and fat are limits to stay under." : "What do you want to eat each day? Protein is a number to reach; calories, carbs and fat are limits to stay under."}
      read={read}
      skip={skip ?? (() => save(withGoals(goals, NO_FOOD)))}
      next={how ? "Use these" : undefined}
    >
      {(ids) => (
        <>
        <div className={log.row4}>
          {FOOD.map((f) => (
            <Box key={f.key} label={f.label} unit={`${f.unit} a day`} value={v[f.key]} onChange={(x) => setV((p) => ({ ...p, [f.key]: x }))} by={described(ids)} />
          ))}
        </div>
        {how}
        </>
      )}
    </Step>
  );
}

const NO_FOOD = { kcal: undefined, protein: undefined, carbs: undefined, fat: undefined };

/** Type the targets, or have them worked out. */
function FoodChoice({ goals, hasGoal, pick, skip }: { goals: Goals; hasGoal: boolean; pick: (s: FoodScreen) => Promise<void>; skip: () => Promise<void> }) {
  const set = FOOD.filter((f) => goals[f.key]).map((f) => `${goals[f.key]!.toLocaleString("en-US")} ${f.unit} ${f.key === "kcal" ? "" : f.label.toLowerCase()}`.trim());
  return (
    <section className={`${log.card} ${css.card}`} aria-labelledby="welcome-food">
      <h2 id="welcome-food" tabIndex={-1}>
        {TITLE.food}
      </h2>
      <p className={css.line}>How do you want to set your daily calories, protein, carbs and fat?</p>
      {set.length > 0 && <p className={css.needs}>Set now: {set.join(", ")}</p>}
      <div className={css.choices}>
        <button type="button" onClick={() => pick("food-generate")}>
          <b>Generate them for me</b>
          <span>{hasGoal ? "An estimate that fits your weight goal. You can change the numbers." : "An estimate to stay at your weight. You can change the numbers."}</span>
        </button>
        <button type="button" onClick={() => pick("food-type")}>
          <b>Type my own</b>
          <span>For when you already know your numbers.</span>
        </button>
      </div>
      <div className={`${log.saveRow} ${css.actions}`}>
        <button type="button" onClick={skip}>
          Skip
        </button>
      </div>
    </section>
  );
}

/** What the estimate needs, asked only of people who want one. */
function FoodQuestions({ answers, weight, next, skip }: { skip: () => Promise<void>; answers: Partial<FoodAnswers>; weight: SavedPlan["weight"]; next: (a: FoodAnswers) => Promise<void> }) {
  const str = (n?: number) => (n ? String(n) : "");
  const [v, setV] = useState({ current: str(answers.current), ft: answers.heightIn ? String(Math.floor(answers.heightIn / 12)) : "", inch: answers.heightIn ? String(answers.heightIn % 12) : "", age: str(answers.age), sex: answers.sex ?? "", activity: answers.activity ?? "" });
  const put = (k: keyof typeof v) => (x: string) => setV((p) => ({ ...p, [k]: x }));
  const read = () => {
    const [current, ft, inch, age] = [Number(v.current), Number(v.ft), Number(v.inch || 0), Math.floor(Number(v.age))];
    if (!v.current.trim() || !v.ft.trim() || !v.age.trim() || !v.sex || !v.activity) return "Fill in every box to get an estimate.";
    if (!(current >= 50 && current <= 800)) return "Type your weight in pounds, from 50 to 800.";
    if (!Number.isInteger(ft) || ft < 3 || ft > 7 || !(inch >= 0 && inch < 12)) return "Type your height as 3 to 7 feet and 0 to 11 inches.";
    if (!(age >= 1 && age <= 110)) return "Type your age in years, up to 110.";
    return () => next({ current, heightIn: ft * 12 + inch, age, sex: v.sex as FoodAnswers["sex"], activity: v.activity as Activity });
  };
  return (
    <Step title="Your estimate" line={weight?.target && weight.date ? `For your goal of ${weight.target} lb by ${longDate(weight.date)}.` : "You haven't set a weight goal, so this is for staying at your weight."} read={read} skip={skip} next="Get my estimate">
      {(ids) => (
        <>
          <div className={css.ask}>
            <Box label="Weight now" unit="lb" value={v.current} onChange={put("current")} by={described(ids)} />
            <div className={css.pair} role="group" aria-label="Height">
              <Box label="Height" unit="ft" value={v.ft} onChange={put("ft")} by={described(ids)} aria-label="Height, feet" />
              <Box label={"\u00a0"} unit="in" value={v.inch} onChange={put("inch")} by={described(ids)} aria-label="Height, inches" />
            </div>
            <Box label="Age" unit="years" value={v.age} onChange={put("age")} by={described(ids)} />
            <div className={css.full}><Pick label="Sex" value={v.sex} onChange={put("sex")} by="welcome-sex" options={[["female", "Female"], ["male", "Male"], ["neutral", "I'd rather not say"]]} /></div>
            <div className={css.wide}>
              <Pick label="Activity" value={v.activity} onChange={put("activity")} by={described(ids)} options={ACTIVITY.map((a) => [a.key, a.label])} />
            </div>
          </div>
          <p id="welcome-sex" className={css.small}>
            The formula gives a different number for each sex. If you&apos;d rather not say, it uses the middle of the two.
          </p>
          <p className={css.small}>If you&apos;re pregnant or have a health condition, ask your doctor or a dietitian for your numbers instead.</p>
        </>
      )}
    </Step>
  );
}

const longDate = (iso: string) => fromISO(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const whole = (n: number) => Math.round(n).toLocaleString("en-US");

/** How the estimate was made, in two lines, and what held it back if anything did. */
function HowMade({ e, answers, weight }: { e: Extract<FoodEstimate, { ok: true }>; answers: FoodAnswers; weight: SavedPlan["weight"] }) {
  const p = e.plan;
  const rate = Math.round(Math.abs(p.perWeek) * 10) / 10;
  const toward = weight?.target ? `${p.perWeek < 0 ? "Losing" : "Gaining"} about ${rate} lb a week takes ${whole((Math.abs(p.perWeek) * 3500) / 7)} ${p.perWeek < 0 ? "fewer" : "more"}.` : "";
  return (
    <div className={css.how}>
      <p>
        <b>How I got this:</b> your body uses about {whole(p.bmr)} calories a day at rest, and about {whole(p.maintenance)} with your activity. {rate >= 0.1 ? toward : "This keeps you at that."}
      </p>
      <p>
        It uses the Mifflin-St Jeor formula{answers.sex === "neutral" ? ", halfway between its two versions" : ""}. Protein and fat follow your {weight?.target ? "goal weight" : "weight"}, and carbs are the rest.
      </p>
      {p.floorHit ? (
        <p>I don&apos;t go lower than {whole(p.kcal)} calories, so reaching your goal may take longer than the date you picked.</p>
      ) : (
        p.capped && p.safeDate && <p>Your date needs a faster pace than I suggest. At this pace you&apos;d get there around {longDate(p.safeDate)}.</p>
      )}
    </div>
  );
}

/** When no number should come from a formula: why, and the ways on. */
function NoEstimate({ e, type, skip }: { e: Extract<FoodEstimate, { ok: false }>; type: () => Promise<void>; skip: () => Promise<void> }) {
  return (
    <section className={`${log.card} ${css.card}`} aria-labelledby="welcome-none">
      <h2 id="welcome-none" tabIndex={-1}>
        No estimate
      </h2>
      <p className={css.line}>
        {e.why === "under18"
          ? "This formula is made for adults, so I can't suggest targets for anyone under 18."
          : `The healthy range for your height starts at about ${e.healthyFrom} lb, and this goal is under it, so I can't suggest targets for it.`}
      </p>
      <p className={css.line}>A doctor or dietitian can help you find numbers that fit you. You can also type your own, or leave food out for now.</p>
      <div className={`${log.saveRow} ${css.actions}`}>
        <button type="button" onClick={skip}>
          Skip
        </button>
        <button type="button" className="primary-button" onClick={type}>
          Type my own
        </button>
      </div>
    </section>
  );
}

function WeightStep({ weight, save }: { weight: SavedPlan["weight"]; save: (w: SavedPlan["weight"]) => Promise<void> }) {
  const [now, setNow] = useState(weight?.current ? String(weight.current) : "");
  const [target, setTarget] = useState(weight?.target ? String(weight.target) : "");
  const [date, setDate] = useState(weight?.date ?? "");
  const today = todayISO();
  const read = () => {
    const [a, b] = [Number(now), Number(target)];
    if (!now.trim() || !target.trim() || !date) return "Fill in all three, or press Skip.";
    if (!(a >= 50 && a <= 800) || !(b >= 50 && b <= 800)) return "Type each weight in pounds, from 50 to 800.";
    if (date <= today) return "Pick a day after today.";
    return () => save({ ...weight, current: a, target: b, date });
  };
  return (
    <Step title={TITLE.weight} line="What weight are you aiming for, and by when?" read={read} skip={() => save(undefined)}>
      {(ids) => (
        <div className={log.row4}>
          <Box label="Weight now" unit="lb" value={now} onChange={setNow} by={described(ids)} />
          <Box label="Goal weight" unit="lb" value={target} onChange={setTarget} by={described(ids)} />
          <DateField className={log.field} label="By" min={addDays(today, 1)} value={date} onChange={setDate} by={described(ids)} />
        </div>
      )}
    </Step>
  );
}

/** What connecting brings and what it takes, before they choose: the iPhone app isn't in the App Store. */
function HealthStep({ onShow, onSkip }: { onShow: () => void; onSkip: () => void }) {
  return (
    <section className={`${log.card} ${css.card}`} aria-labelledby="welcome-health">
      <h2 id="welcome-health" tabIndex={-1}>
        Optional
      </h2>
      <p className={css.line}>Connect it and your steps, workouts and food show up here by themselves. Without it, you log them yourself in a few taps.</p>
      <p className={css.needs}>You need:</p>
      <ul className={css.list}>
        <li>An iPhone on iOS 17 or newer</li>
        <li>A Mac with Xcode 16 and a cable, because the Health Sync app isn&apos;t in the App Store yet</li>
        <li>A few minutes every 7 days to put the app on again, if your Apple ID is a free one</li>
      </ul>
      <div className={`${log.saveRow} ${css.actions}`}>
        <button type="button" onClick={onSkip}>
          Skip for now
        </button>
        <button type="button" className="primary-button" onClick={onShow}>
          Show the steps
        </button>
      </div>
    </section>
  );
}
