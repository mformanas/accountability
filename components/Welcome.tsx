"use client";

import { useRouter } from "next/navigation";
import { type CSSProperties, type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { ConnectHealthSteps } from "@/components/HealthRoute";
import { InkLoader } from "@/components/InkLoader";
import { todayISO } from "@/lib/dates";
import { demoParam, isDemo, isNewDemo } from "@/lib/demo";
import { cleanGoals, GOAL_FIELDS, loadGoals, saveGoals, type GoalKey, type Goals } from "@/lib/goals";
import { GOAL_STEPS, loadWelcome, saveWelcome, WELCOME_STEPS, type GoalStep, type WelcomeStep } from "@/lib/onboarding";
import { loadRacePlan, saveRacePlan, type SavedPlan, type SplitDays } from "@/lib/racePlan";
import { enterName, getCurrentUser } from "@/lib/session";
import log from "./QuickLogPage.module.css";
import goalsCss from "./SetGoalsCalendar.module.css";
import css from "./Welcome.module.css";

/**
 * First-time setup (Jan 1, his calls): "just name is good. Nothing else." / "Right after that, goal setup." / "Simple
 * step-by-step version." One habit per screen, each with Skip, Back (the arrow at top left, as on every page) and a
 * progress bar; then Apple Health, which can be left at any point; "And then land them here", on the dashboard.
 *
 * Every screen is one card in the Set goals page's look (.goals-page, app/demo-styles.css) with the shared fields and
 * buttons of Log a goal, so Poster and Woodblock both apply. Each answer is saved as they go on.
 */
const HUE: Record<WelcomeStep, string> = {
  name: "#ffa04a", steps: "#ffa04a", run: "#ff7f66", ride: "#8fd48f", swim: "#7fd0ea", strength: "#f28cc6", food: "#8fd48f", weight: "#7cc7c7", health: "#ff7f9e", "health-steps": "#ff7f9e",
};
const TITLE: Record<GoalStep, string> = { steps: "Steps", run: "Running", ride: "Biking", swim: "Swimming", strength: "Strength days", food: "Food", weight: "Weight" };
const NO_DAYS: SplitDays = { legs: [], push: [], pull: [], cardio: [] };

const isGoal = (s: WelcomeStep): s is GoalStep => (GOAL_STEPS as readonly string[]).includes(s);
const before = (s: WelcomeStep) => WELCOME_STEPS[Math.max(0, WELCOME_STEPS.indexOf(s) - 1)];
const after = (s: WelcomeStep) => WELCOME_STEPS[WELCOME_STEPS.indexOf(s) + 1];

export function Welcome() {
  const router = useRouter();
  const [at, setAt] = useState<WelcomeStep | null>(null);
  const [goals, setGoals] = useState<Goals>({});
  const [plan, setPlan] = useState<SavedPlan | null>(null);
  const page = useRef<HTMLDivElement>(null);

  const home = () => router.replace(`/${isDemo() ? `?demo=${demoParam()}` : ""}`);

  /** What they have set so far; someone new has nothing, not the app's built-in numbers. */
  const load = async () => {
    const [g, p] = await Promise.all([loadGoals(), loadRacePlan()]);
    setGoals(g.saved ? g.goals : {});
    setPlan(p);
  };

  useEffect(() => {
    if (!isNewDemo()) {
      home();
      return;
    }
    (async () => {
      const state = await loadWelcome();
      if (state?.done) return home();
      if (getCurrentUser()) await load();
      const start = state?.at ?? "name";
      window.history.replaceState(null, "", `#${start}`);
      setAt(start);
    })();
    // The browser's own Back and Forward move between the screens too.
    const onPop = () => {
      const s = WELCOME_STEPS.find((x) => x === window.location.hash.slice(1));
      if (s && (s === "name" || getCurrentUser())) setAt(s);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Each new screen starts at the top with the cursor in its first field, or on its title when it has none.
  useEffect(() => {
    if (!at) return;
    window.scrollTo({ top: 0 });
    (page.current?.querySelector<HTMLElement>("input") ?? page.current?.querySelector<HTMLElement>("h2"))?.focus({ preventScroll: true });
  }, [at]);

  if (!at) return <InkLoader label="Opening the app" />;

  const go = async (s: WelcomeStep) => {
    if (s !== "name") await saveWelcome({ at: s, done: false });
    window.history.pushState(null, "", `#${s}`);
    setAt(s);
  };
  const finish = async () => {
    await saveWelcome({ at, done: true });
    home();
  };
  const keep = async (g: Goals | null, p: Partial<SavedPlan> | null) => {
    if (g) {
      const next = cleanGoals(g);
      await saveGoals(next);
      setGoals(next);
    }
    if (p && plan) {
      const next = { ...plan, ...p };
      await saveRacePlan(next);
      setPlan(next);
    }
    await go(after(at));
  };

  const n = isGoal(at) ? GOAL_STEPS.indexOf(at) + 1 : 0;
  const title = at === "name" ? "Welcome" : n ? "Set your goals" : "Connect Apple Health";
  return (
    <div className="goals-page" ref={page}>
      <div className="goals-page-head">
        {at !== "name" && (
          <button type="button" className={`back-icon ${css.back}`} aria-label="Back to the step before" onClick={() => go(before(at))}>
            <span aria-hidden="true">←</span>
          </button>
        )}
        <h1 className="goals-page-title">{title}</h1>
      </div>
      <p className="visually-hidden" role="status">
        {isGoal(at) ? `Goal ${n} of ${GOAL_STEPS.length}: ${TITLE[at]}` : title}
      </p>
      <div className={`${log.wrap} ${css.wrap}`} style={{ "--title-hue": HUE[at] } as CSSProperties}>
        {n > 0 && (
          <div className={css.progress}>
            <span className={css.count} aria-hidden="true">
              {n} of {GOAL_STEPS.length}
            </span>
            <div className={css.track} role="progressbar" aria-label="Goals" aria-valuemin={1} aria-valuemax={GOAL_STEPS.length} aria-valuenow={n} aria-valuetext={`${n} of ${GOAL_STEPS.length}`}>
              {GOAL_STEPS.map((s, i) => (
                <span key={s} data-on={i < n || undefined} />
              ))}
            </div>
          </div>
        )}
        {at === "name" && (
          <NameStep
            onNext={async (name) => {
              await enterName(name);
              await load();
              await go(GOAL_STEPS[0]);
            }}
          />
        )}
        {(at === "steps" || at === "run" || at === "ride" || at === "swim") && <NumberStep key={at} step={at} goals={goals} save={(g) => keep(g, null)} />}
        {at === "strength" && <StrengthStep goals={goals} split={plan?.split ?? NO_DAYS} save={keep} />}
        {at === "food" && <FoodStep goals={goals} save={(g) => keep(g, null)} />}
        {at === "weight" && <WeightStep weight={plan?.weight} save={(weight) => keep(null, { weight })} />}
        {n === GOAL_STEPS.length && <p className={css.later}>That&apos;s the last one. You can add goals of your own, like reading or water, in Set goals later.</p>}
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
  );
}

/**
 * One screen: a card with its title, one line on what it asks, its fields, what went wrong if anything, and the buttons.
 * `read` checks what was typed and returns what to do, or a line saying what's missing. Enter goes on, like the button.
 */
function Step({ title, line, children, read, skip, next = "Next" }: { title: string; line: ReactNode; children?: (ids: { line: string; error?: string }) => ReactNode; read: () => string | (() => Promise<void>); skip?: () => Promise<void>; next?: string }) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      // A lost connection is a TypeError with a technical message.
      setError(e instanceof Error && !(e instanceof TypeError) && e.message ? e.message : "That didn't save. Check your connection and try again.");
    }
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const r = read();
    if (typeof r !== "string") return void run(r);
    setError(r);
    form.current?.querySelector<HTMLElement>("input")?.focus();
  };
  return (
    <form ref={form} onSubmit={submit} noValidate>
      <section className={`${log.card} ${css.card}`} aria-labelledby={`${id}-t`}>
        <h2 id={`${id}-t`} tabIndex={-1}>
          {title}
        </h2>
        <p id={`${id}-l`} className={css.line}>
          {line}
        </p>
        {children?.({ line: `${id}-l`, error: error ? `${id}-e` : undefined })}
        {error && (
          <p id={`${id}-e`} role="alert" className={`${log.err} ${css.err}`}>
            {error}
          </p>
        )}
        <div className={`${log.saveRow} ${css.actions}`}>
          {skip && (
            <button type="button" disabled={busy} onClick={() => run(skip)}>
              Skip
            </button>
          )}
          <button type="submit" className="primary-button" disabled={busy}>
            {next}
          </button>
        </div>
      </section>
    </form>
  );
}

/** A labelled box with its unit beside it, as on Log a goal. */
function Box({ label, unit, value, onChange, by, bad, type = "number", ...rest }: { label: string; unit?: string; value: string; onChange: (v: string) => void; by?: string; bad?: boolean; type?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "type">) {
  return (
    <label className={log.field}>
      <span>{label}</span>
      <span className={log.input}>
        <input type={type} {...(type === "number" ? { inputMode: "decimal" as const, min: 0, step: "any" } : {})} value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={by} aria-invalid={bad || undefined} {...rest} />
        {unit && <em>{unit}</em>}
      </span>
    </label>
  );
}

const described = (ids: { line: string; error?: string }) => [ids.line, ids.error].filter(Boolean).join(" ");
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

function NameStep({ onNext }: { onNext: (name: string) => Promise<void> }) {
  const [name, setName] = useState(() => getCurrentUser()?.name ?? "");
  return (
    <Step title="Your name" line="Your goals and everything you log are kept under this name. Type the same one next time to come back to them." read={() => (name.trim() ? () => onNext(name) : "Type your name to continue.")}>
      {(ids) => <Box type="text" label="Name" value={name} onChange={setName} by={described(ids)} bad={!!ids.error} autoComplete="given-name" maxLength={40} />}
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

function FoodStep({ goals, save }: { goals: Goals; save: (g: Goals) => Promise<void> }) {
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
      title={TITLE.food}
      line="What do you want to eat each day? Protein is a number to reach; calories, carbs and fat are limits to stay under. Fill in only the ones you want."
      read={read}
      skip={() => save(withGoals(goals, { kcal: undefined, protein: undefined, carbs: undefined, fat: undefined }))}
    >
      {(ids) => (
        <div className={log.row4}>
          {FOOD.map((f) => (
            <Box key={f.key} label={f.label} unit={`${f.unit} a day`} value={v[f.key]} onChange={(x) => setV((p) => ({ ...p, [f.key]: x }))} by={described(ids)} />
          ))}
        </div>
      )}
    </Step>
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
          <Box type="date" label="By" min={today} value={date} onChange={setDate} by={described(ids)} />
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
