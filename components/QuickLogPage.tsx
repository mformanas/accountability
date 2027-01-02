"use client";

import { PageLoader } from "@/components/PageLoader";
import { useLive } from "@/lib/live";
import { WarningBox } from "./WarningBox";
import Link from "next/link";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { showProblem } from "@/lib/unsent";
import { api } from "@/lib/api";
import { demoParam, isDemo, strengthDraftKey, workoutTabKey } from "@/lib/demo";
import { todayISO, fromISO } from "@/lib/dates";
import { exerciseHistory } from "@/lib/exerciseHistory";
import { HOME_MEAL, isMealGoal, mealItem } from "@/lib/activity";
import { bitOf, isOptionsGoal, liveOptions, optionsItem, optionsName, type GoalOption } from "@/lib/goalOptions";
import { buildCalendar, loadRacePlan, goalKind, isOff, isStrengthGoal, type CustomGoal, type SavedPlan } from "@/lib/racePlan";
import { bumpData } from "@/lib/changes";
import { setPick } from "@/lib/sessionPick";
import { isWaterGoal, loadPicked, type PickedGoals } from "@/lib/picked";
import { isNewPerson } from "@/lib/session";
import { DAILY_MOVES } from "@/lib/goals";
import { addLog, readLog, timeOf, type LogEntry } from "@/lib/quickLog";
import { isStepsCategory, type Category } from "@/lib/store/types";
import { workoutApi } from "@/lib/workoutApi";
import { AREA_ORDER, areaOf } from "@/lib/exerciseAreas";
import { EXERCISES, getExercise, isWorkoutCategory, setsOf, setVolume, NOTE_MAX, type FavoriteWorkout, type WorkoutLog } from "@/lib/workouts";
import { RequireUser } from "@/components/RequireUser";
import { TrendChart } from "@/components/workout/TrendChart";
import { DayHistory, type OptionSets } from "@/components/DayHistory";
import { ConfirmDelete, IconAction } from "@/components/workout/IconAction";
import { SidePanel } from "@/components/workout/DetailPanel";
import { DayPicker, NoGoalsCard } from "@/components/GoalProgressView";
import s from "./QuickLogPage.module.css";

/**
 * Dec 31 (his calls): Log today opens this page. Daily goals (steps, water, weight, cooking and any other daily goal
 * from Set goals), a meal with its macros, a run, ride or swim with its details, and strength: the daily moves and
 * whole workouts with sets, reps and weight, showing the last session and a small chart while logging. Every log
 * saves the time it was logged. Demo only until he says to switch; it reuses the Set goals page's look.
 */
type Tab = "daily" | "meal" | "cardio" | "strength";
const TABS: [Tab, string][] = [
  ["daily", "Daily goals"],
  ["meal", "Meal"],
  ["cardio", "Run, bike, swim"],
  ["strength", "Strength"],
];

const cardioName = (p: PickedGoals) => {
  const t = p.sports.map((x) => SPORT[x].label).join(", ");
  return t ? t[0] + t.slice(1).toLowerCase() : "Cardio";
};
const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-US");
const volumeOf = (sets: { reps?: number | string; weight?: number | string }[]) => sets.reduce((a, x) => a + setVolume({ reps: Number(x.reps) || 0, weight: Number(x.weight) || 0 }), 0);
const shortDay = (d: string) => fromISO(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function QuickLogPage() {
  const live = useLive();
  const [demo, setDemo] = useState<boolean | null>(() => (live ? isDemo() : null));
  useEffect(() => {
    setDemo(isDemo());
    // The tab says Log a goal (his Dec 31 words). Next sets the page's own title after this runs on a direct load,
    // so keep putting it back.
    const want = "Log a goal · Accountability";
    const fix = () => { if (document.title !== want) document.title = want; };
    fix();
    const watch = new MutationObserver(fix);
    watch.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => watch.disconnect();
  }, []);
  if (demo === null) return <PageLoader />;
  return (
    <RequireUser>
      <div className="goals-page">
        <div className="goals-page-head">
          <Link href={demo ? `/?demo=${demoParam()}` : "/"} className="back-icon" aria-label="Back to Goal progress">
            <span aria-hidden="true">←</span>
          </Link>
          <h1 className="goals-page-title">Log a goal</h1>
        </div>
        <QuickLog />
      </div>
    </RequireUser>
  );
}

function QuickLog() {
  const today = todayISO();
  // Dec 31 (his call): a date picker, to see, edit or add entries on an earlier day. ?day= opens on that day.
  const [day, setDay] = useState(today);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("day");
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q) && q <= today) setDay(q);
  }, [today]);
  const [asked, setTab] = useState<Tab>("daily");
  // An unfinished strength workout (kept through a refresh) opens on its tab and day.
  // Dec 31 (his call): the edit icon on a detail page list opens this page on that entry's day and tab, with the entry
  // open for editing (&edit= names it as the day's list does). It comes after the unfinished workout's own tab.
  const [editKey, setEditKey] = useState<string | null>(null);
  useEffect(() => {
    const d = readStrengthDraft();
    if (d) {
      setTab("strength");
      setOpened("strength");
      setDay(d.day);
    }
    const q = new URLSearchParams(window.location.search);
    const t = q.get("tab");
    if (t && TABS.some(([k]) => k === t)) setTab(t as Tab);
    const e = q.get("edit");
    if (e) {
      setEditKey(e);
      if (t) setOpened(t as Tab);
    }
  }, []);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [custom, setCustom] = useState<CustomGoal[]>([]);
  // Which daily moves are inactive; null until it's known, so an inactive one never flashes up.
  const [movesOff, setMovesOff] = useState<SavedPlan["movesOff"] | null>(null);
  // Jan 2 (his call): weight is tracked once a weight goal is set up; with none, Log a goal doesn't ask for it.
  const [weighs, setWeighs] = useState(false);
  // Jan 2 (his call): someone new logs only what they picked; null is the whole page, undefined is not known yet.
  const [picks, setPicks] = useState<PickedGoals | null | undefined>(() => (isNewPerson() ? undefined : null));
  // An unfinished workout or an entry opened for editing keeps its page, whatever was picked.
  const [opened, setOpened] = useState<Tab | null>(null);
  const [logs, setLogs] = useState<WorkoutLog[]>([]);
  const [note, setNote] = useState("");
  const [rev, setRev] = useState(0);
  const [editLog, setEditLog] = useState<WorkoutLog | null>(null);
  useEffect(() => {
    setEntries(readLog());
    loadPicked(todayISO()).then(setPicks);
    api.categories().then(setCats, () => {});
    loadRacePlan().then(
      (p) => {
        setCustom((p.custom ?? []).filter((c) => c.name.trim()));
        setMovesOff(p.movesOff);
        setWeighs(!!p.weight?.target);
      },
      () => setMovesOff({}),
    );
    workoutApi.logs(100).then(setLogs, () => {});
  }, []);
  const workoutCat = cats.find((c) => isWorkoutCategory(c.name));
  const when = day === today ? "" : ` for ${shortDay(day)}`;
  const say = (msg: string) => {
    bumpData();
    // Jan 1: after logging for today, the dashboard opens on today, even if it was left on an earlier day.
    if (day === today) setPick("manga-day", today);
    setEntries(readLog());
    setRev((r) => r + 1);
    setNote(msg);
  };
  const done = (e: LogEntry, msg?: string) => say(msg ?? `${e.label} logged${when} at ${timeOf(e.at)}.`);
  // Jan 2: a log still sends if the page is left mid-save; if it then fails, the note shows on whatever page is open.
  const here = useRef(true);
  useEffect(() => () => void (here.current = false), []);
  const fail = (err: unknown) => {
    const msg = `Couldn't log that. ${(err as Error).message ?? ""}`.trim();
    if (here.current) setNote(msg);
    else showProblem(`${msg} Open Log a goal to try again.`);
  };
  const refreshLogs = () => workoutApi.logs(100).then(setLogs, () => {});
  // Dec 31 (his call): "When I'm editing any workout or anything, that editing should happen on the right panel."
  // The forms on the page only log; an edit opens the shared side panel. A tap outside never drops typed changes.
  const [wDirty, setWDirty] = useState(false);
  const [wWarn, setWWarn] = useState(false);
  const endEdit = () => {
    setEditLog(null);
    setWDirty(false);
    setWWarn(false);
  };
  const closeWorkoutEdit = () => (wDirty && !wWarn ? setWWarn(true) : endEdit());
  // Jan 2 (the freeze, his call: "make sure exact this demo code and flow is on the main code"): water and meals are
  // typed on the real page as on the demo, kept in the Sheet's quick_logs tab. Until the script answers that it has
  // that tab, the real page leaves them out instead of looking saved (the Meal tab then shows own Nutrition goals only).
  const [demo] = useState(() => isDemo());
  // Jan 2 (his call, "Yes, let them type it"): water can be typed on the real page too. It's kept in the Sheet's
  // quick_logs tab and adds to the day's water from Apple Health, as on the demo. The box shows only once the script
  // has that tab, so nothing typed is lost; until then the card says water comes from Apple Health.
  // null until the Sheet has answered, so the card never shows the wrong line first. A failed check (a slow or
  // dropped call) is asked again a few times before the card settles on Apple Health only.
  const [handOk, setHandOk] = useState<boolean | null>(null);
  const [hand, setHand] = useState<LogEntry[]>([]);
  useEffect(() => {
    if (demo) return;
    let live = true;
    let timer = 0;
    const ask = (left: number) =>
      api.canSaveHandLogs().then(
        (ok) => {
          if (!live) return;
          if (ok || left <= 0) setHandOk(ok);
          else timer = window.setTimeout(() => ask(left - 1), 4000);
        },
        () => live && (left > 0 ? (timer = window.setTimeout(() => ask(left - 1), 4000)) : setHandOk(false)),
      );
    ask(2);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [demo]);
  useEffect(() => {
    if (!demo && handOk) api.handLogs(day, day).then((l) => setHand(l.filter((e) => e.kind === "water" || e.kind === "meal")), () => {});
  }, [demo, handOk, day, rev]);
  const ownFood = custom.some((c) => c.section === "nutrition" && c.name.trim() && !isOff(c.off, day));
  const tabs = TABS.filter(([k]) => (demo || handOk || k !== "meal" || ownFood) && (!picks || picks.tabs[k] || k === opened));
  const tab = tabs.some(([k]) => k === asked) ? asked : tabs[0]?.[0] ?? "daily";
  const ctx = { demo, handOk, day, today, cats, custom, movesOff, weighs, picks: picks ?? null, logs, workoutCat, done, fail, refreshLogs, say, editLog: null, endEdit, addCat: (c: Category) => setCats((p) => (p.some((x) => x.id === c.id) ? p : [...p, c])) };
  const pick = (d: string) => {
    setDay(d > today ? today : d);
    setEditLog(null);
    setNote("");
  };
  if (picks === undefined) return <PageLoader />;
  if (!tabs.length)
    return (
      <div className={s.wrap}>
        <NoGoalsCard line="Set a goal first, and then you can log it here." />
      </div>
    );
  return (
    <div className={s.wrap} data-tab={tab}>
      {/* Dec 31 (his calls): "The date picker in log today should be on the right... In the same row as daily goals,
          meals" / "all the date pickers are on the right side." */}
      <div className="tab-row">
        <div role="tablist" aria-label="What to log" className="range-switch page-tabs">
          {/* Someone new: the cardio tab names only the sports they picked. */}
          {tabs.map(([k, name]) => [k, k === "cardio" && picks ? cardioName(picks) : name] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setNote(""); }}>
              {label}
            </button>
          ))}
        </div>
        <div className={`${s.dayRow} picker-end`}>
          <span className={s.dayName}>{day === today ? "Today" : fromISO(day).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</span>
          <DayPicker date={day} today={today} onPick={pick} />
        </div>
      </div>
      <p role="status" className={s.note}>
        {note}
      </p>
      {tab === "daily" && <DailyForm key={day} {...ctx} />}
      {tab === "meal" && (demo || handOk) && (!picks || picks.food || opened === "meal") && <MealForm {...ctx} />}
      {tab === "cardio" && (!picks || picks.sports.length > 0 || opened === "cardio") && <CardioForm {...ctx} />}
      {tab === "strength" && <StrengthForm {...ctx} />}
      {/* Jan 2 (his call): own goals added under Nutrition, Cardio or Strength are logged on that tab. A strength number
          stays with the daily moves above; yes or no and options come here. */}
      {(() => {
        const mine = custom.filter((c) => !isOff(c.off, day) && (tab === "meal" ? c.section === "nutrition" : tab === "cardio" ? c.section === "cardio" : tab === "strength" ? c.section === "strength" && goalKind(c) !== "track" : false));
        return mine.length > 0 && <div className={`${s.grid} ${s.ownGoals}`}><OwnSectionGoals goals={mine} ctx={ctx} /></div>;
      })()}
      <DayHistory
        optionSets={optionSetsOf(cats, custom)}
        units={Object.fromEntries(custom.filter((c) => c.unit.trim()).map((c) => [c.name.trim().toLowerCase(), c.unit.trim()]))}
        ownOnly={!demo && !handOk && tab === "meal"}
        ownTabs={Object.fromEntries(custom.filter((c) => c.section).map((c) => [c.name.trim().toLowerCase(), c.section === "strength" ? "strength" : c.section === "cardio" ? "cardio" : "meal"] as const))}
        day={day}
        today={today}
        tab={tab}
        cats={cats}
        entries={demo ? entries : [...entries.filter((e) => e.kind !== "water" && e.kind !== "meal"), ...hand]}
        workoutCat={workoutCat}
        rev={rev}
        say={(m) => {
          say(m);
          refreshLogs();
        }}
        onEditWorkout={(log) => {
          setEditLog(log);
          setNote("");
        }}
        editKey={editKey}
        onEditKeyUsed={() => setEditKey(null)}
      />
      <SidePanel open={!!editLog} title={editLog ? `Edit ${editLog.name}` : ""} onClose={closeWorkoutEdit}>
        {editLog && (
          <>
            {wWarn && (
              <div className={s.pair}>
                <p className={s.note} role="status">
                  You changed this workout. Update to keep it, or discard the change.
                </p>
                <button type="button" onClick={endEdit}>
                  Discard
                </button>
              </div>
            )}
            <StrengthForm {...ctx} editLog={editLog} inPanel onDirty={setWDirty} />
          </>
        )}
      </SidePanel>
    </div>
  );
}

type Ctx = {
  /** The demo: water and meals can be logged (kept in this tab only). */
  demo: boolean;
  /** The real page's Sheet can keep typed water (its script has the quick_logs tab); null until it has answered. */
  handOk: boolean | null;
  day: string;
  today: string;
  cats: Category[];
  custom: CustomGoal[];
  movesOff: SavedPlan["movesOff"] | null;
  /** A weight goal is set, so weight is tracked (Jan 2, his call). */
  weighs: boolean;
  /** What someone new picked; null shows everything. */
  picks: PickedGoals | null;
  logs: WorkoutLog[];
  workoutCat?: Category;
  done: (e: LogEntry, msg?: string) => void;
  fail: (err: unknown) => void;
  refreshLogs: () => void;
  say: (msg: string) => void;
  editLog: WorkoutLog | null;
  endEdit: () => void;
  addCat: (c: Category) => void;
};

/** A labelled number box. */
function Field({ label, value, onChange, unit, step = "any", wide }: { label: string; value: string; onChange: (v: string) => void; unit?: string; step?: string; wide?: boolean }) {
  return (
    <label className={wide ? `${s.field} ${s.wide}` : s.field}>
      <span>{label}</span>
      <span className={s.input}>
        <input type="number" inputMode="decimal" min="0" step={step} value={value} onChange={(e) => onChange(e.target.value)} />
        {unit && <em>{unit}</em>}
      </span>
    </label>
  );
}

/**
 * Dec 31 (his calls): "At the end of the workout, there should be a way to leave a quick note about my workout." /
 * "valid for cardio workouts like biking, swimming, and running, as well as the strength workout. But not the daily
 * moves or anything else." Optional; shown later as plain text.
 */
function NoteField({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  return (
    <label className={`${s.field} ${s.noteField}`} htmlFor={id}>
      <span>
        Note <em className={s.optional}>optional</em>
      </span>
      <textarea id={id} rows={2} maxLength={NOTE_MAX} placeholder="How did it feel?" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/**
 * One options goal on Log a goal: a button per option. Dec 31 (his calls): "When I'm selecting home meal... there is no
 * feedback that it's been logged." / "each meal I should able to log only once." Jan 1 (his calls): "it should not show
 * time on the buttons!... just mark done there", and any options goal of their own logs the same way. The day's options
 * are read from the store; a tapped one fills at once and says Done, a logged one can't be logged again, and one save
 * at a time goes out. Removed options aren't offered.
 */
function OptionsCard({ goal, own, cats, day, today, done, fail, addCat }: { goal: CustomGoal; own: CustomGoal[]; cats: Category[]; day: string; today: string; done: Ctx["done"]; fail: Ctx["fail"]; addCat: Ctx["addCat"] }) {
  const meal = isMealGoal(goal);
  const name = optionsName(goal);
  const item = optionsItem(cats, goal, own);
  const opts = liveOptions(goal);
  const [mask, setMask] = useState(0);
  const saving = useRef(false);
  useEffect(() => {
    if (!item) return setMask(0);
    const read = () => api.checkIns(day, day).then((rows) => setMask(rows.find((x) => x.categoryId === item.id && x.done)?.value ?? 0), () => setMask(0));
    read();
    window.addEventListener("quicklog-changed", read);
    return () => window.removeEventListener("quicklog-changed", read);
  }, [day, item]);
  const log = async (o: GoalOption) => {
    const bit = bitOf(o);
    if (saving.current || mask & bit) return;
    saving.current = true;
    setMask((m) => m | bit);
    try {
      const cat = item ?? (await api.addCategory(name));
      const now = (await api.checkIns(day, day)).find((r) => r.categoryId === cat.id)?.value ?? 0;
      if (!(now & bit)) await api.setAmount(day, cat.id, now | bit, true);
      // A new item joins the list only once its log is saved, so the card reads the day back with it.
      if (!item) addCat(cat);
      done(addLog({ date: day, kind: meal ? "cooking" : "goal", label: `${name}: ${o.label}`, detail: o.label }));
    } catch (e) {
      setMask((m) => m & ~bit);
      fail(e);
    } finally {
      saving.current = false;
    }
  };
  const ask = meal ? (day === today ? "Which meals did you have at home today?" : "Which meals did you have at home that day?") : day === today ? "Which ones today?" : "Which ones that day?";
  return (
    <section className={s.card}>
      <h2>{name}</h2>
      <p className={s.ask}>{ask}</p>
      <div className={s.pair}>
        {opts.map((o) => {
          const had = !!(mask & bitOf(o));
          return (
            <button key={o.bit} type="button" className={had ? `${s.meal} ${s.mealHad} meal-had` : s.meal} aria-pressed={had} aria-disabled={had || undefined} aria-label={had ? `${o.label} done` : o.label} onClick={() => log(o)}>
              <span>{o.label}</span>
              {had && <small className={s.mealWhen}>Done</small>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** The options goals that log to an item on the checklist, Home meal among them, for the day's list. */
function optionSetsOf(cats: Category[], custom: CustomGoal[]): OptionSets {
  const goals = [...custom.filter((c) => isOptionsGoal(c)), ...(custom.some(isMealGoal) ? [] : [{ id: "homemeal", name: HOME_MEAL, unit: "" } as CustomGoal])];
  const out: OptionSets = {};
  for (const g of goals) {
    const item = optionsItem(cats, g, custom);
    if (item && !out[item.id]) out[item.id] = { name: optionsName(g), meal: isMealGoal(g), kind: g.kind, options: g.options };
  }
  return out;
}

function DailyForm({ demo, handOk, day, today, cats, custom, weighs, picks, done, fail, addCat }: Ctx) {
  const [steps, setSteps] = useState("");
  const [water, setWater] = useState("");
  const [weight, setWeight] = useState("");
  const stepsCat = cats.find((c) => isStepsCategory(c.name));
  // Jan 1 (his call): options goals, Home meal among them. Home meal shows when it is one of their goals, or when the
  // checklist has its item from before (his Cooking). Someone new has it only when they picked it, as on their dashboard.
  const mealGoal = custom.find(isMealGoal) ?? (!isNewPerson() && mealItem(cats, custom) ? { id: "homemeal", name: HOME_MEAL, unit: "" } : undefined);
  // Jan 2 (his call): own goals sit in the section they were added in; this tab has the Daily goals ones.
  const optionGoals = [...(mealGoal ? [mealGoal] : []), ...custom.filter((c) => !isMealGoal(c) && !c.section && goalKind(c) === "options")];
  const waterGoal = custom.find(isWaterGoal);
  const others = custom.filter((c) => !isWaterGoal(c) && !isOptionsGoal(c) && !c.section);
  const waterUnit = waterGoal?.unit?.trim() || "L";
  const toMl = (v: number) => (/^l/i.test(waterUnit) ? v * 1000 : /oz/i.test(waterUnit) ? v * 29.5735 : /cup/i.test(waterUnit) ? v * 236.6 : v);

  const run = async (work: () => Promise<unknown>, entry: Omit<LogEntry, "id" | "at">, clear: () => void) => {
    try {
      await work();
      done(addLog(entry));
      clear();
    } catch (e) {
      fail(e);
    }
  };

  return (
    <div className={s.grid}>
      {(!picks || picks.steps) && (
      <section className={s.card}>
        <h2>Steps</h2>
        <Field label={day === today ? "Steps today" : "Steps that day"} value={steps} onChange={setSteps} step="1" />
        <button
          type="button"
          className="primary-button"
          disabled={!(num(steps) >= 0) || !stepsCat}
          onClick={() => run(() => api.setAmount(day, stepsCat!.id, num(steps)), { date: day, kind: "steps", label: "Steps", detail: `${Math.round(num(steps)).toLocaleString()} steps` }, () => setSteps(""))}
        >
          Log steps
        </button>
      </section>
      )}
      {(!picks || waterGoal) && (demo || handOk !== null) && (
      <section className={s.card}>
        <h2>Water</h2>
        {demo || handOk ? (
          <>
        <Field label="Add water" value={water} onChange={setWater} unit={waterUnit} />
        <button
          type="button"
          className="primary-button"
          disabled={!(num(water) > 0)}
          onClick={() => {
            const entry = { date: day, kind: "water" as const, label: "Water", detail: `${fmt(num(water))} ${waterUnit}`, health: [{ metric: "water", value: Math.round(toMl(num(water))), unit: "mL" }] };
            if (demo) run(async () => {}, entry, () => setWater(""));
            else
              api.addHandLog(entry).then((e) => {
                done(e);
                setWater("");
              }, fail);
          }}
        >
          Log water
        </button>
          </>
        ) : (
          <p className={`${s.ask} ${s.lead}`}>Water comes in from Apple Health.</p>
        )}
      </section>
      )}
      {weighs && (
      <section className={s.card}>
        <h2>Weight</h2>
        <Field label="Weight" value={weight} onChange={setWeight} unit="lb" />
        <button
          type="button"
          className="primary-button"
          disabled={!(num(weight) > 0)}
          onClick={() => run(() => api.setWeight(day, weight), { date: day, kind: "weight", label: "Weight", detail: `${fmt(num(weight))} lb` }, () => setWeight(""))}
        >
          Log weight
        </button>
      </section>
      )}
      {optionGoals.map((g) => (
        <OptionsCard key={g.id} goal={g} own={custom} cats={cats} day={day} today={today} done={done} fail={fail} addCat={addCat} />
      ))}
      {others.map((g) => (
        <OwnGoalCard key={g.id} goal={g} cats={cats} day={day} today={today} done={done} fail={fail} addCat={addCat} />
      ))}
    </div>
  );
}

/**
 * One own goal that is a number or a yes or no, on whichever tab its section is (Jan 2, his call: every section can
 * add one). A number adds to the day's amount; a yes or no has one Mark done button, and once logged it just says Done.
 */
function OwnGoalCard({ goal: g, cats, day, today, done, fail, addCat }: { goal: CustomGoal; cats: Category[]; day: string; today: string; done: Ctx["done"]; fail: Ctx["fail"]; addCat: Ctx["addCat"] }) {
  const cat = cats.find((c) => c.name.trim().toLowerCase() === g.name.trim().toLowerCase());
  const [v, set] = useState("");
  const [checked, setChecked] = useState(false);
  const check = goalKind(g) === "check";
  useEffect(() => {
    if (!check || !cat) return setChecked(false);
    const read = () => api.checkIns(day, day).then((rows) => setChecked(rows.some((r) => r.categoryId === cat.id && r.done)), () => {});
    read();
    window.addEventListener("quicklog-changed", read);
    return () => window.removeEventListener("quicklog-changed", read);
  }, [check, cat, day]);
  const ensure = async () => {
    if (cat) return cat;
    const c = await api.addCategory(g.name);
    addCat(c);
    return c;
  };
  const run = async (work: () => Promise<unknown>, entry: Omit<LogEntry, "id" | "at">, clear: () => void) => {
    try {
      await work();
      done(addLog(entry));
      clear();
    } catch (e) {
      fail(e);
    }
  };
  return (
    <section className={s.card}>
      <h2>{g.name}</h2>
      {!check ? (
        <>
          <Field label={`Add ${g.unit || "amount"}`} value={v} onChange={set} unit={g.unit} />
          <button
            type="button"
            className="primary-button"
            disabled={!(num(v) > 0)}
            onClick={() =>
              run(
                async () => {
                  const c = await ensure();
                  const before = (await api.checkIns(day, day)).find((r) => r.categoryId === c.id)?.value ?? 0;
                  await api.setAmount(day, c.id, before + num(v));
                },
                { date: day, kind: "goal", label: g.name, detail: `${fmt(num(v))} ${g.unit}`.trim() },
                () => set(""),
              )
            }
          >
            Log {g.name.toLowerCase()}
          </button>
        </>
      ) : (
        // Jan 1 (his call): a yes or no goal, "I did this today". One button marks the day done; once logged it just
        // says Done, like a home meal ("If I've already logged, it means it's done").
        <>
          <p className={s.ask}>{day === today ? "Done today?" : "Done that day?"}</p>
          <div className={s.pair}>
            {checked ? (
              <span className={`${s.meal} ${s.mealHad} meal-had`} aria-label={`${g.name} done`}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M4 12.5l5 5L20 6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Done
              </span>
            ) : (
              <button
                type="button"
                className="primary-button"
                onClick={() =>
                  run(
                    async () => {
                      const c = await ensure();
                      await api.setCheckIn(day, c.id, true);
                      setChecked(true);
                    },
                    { date: day, kind: "goal", label: g.name, detail: "Done" },
                    () => {},
                  )
                }
              >
                Mark done
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** The own goals of one section on its tab: numbers and yes or no first, then options (Jan 2, his call). */
function OwnSectionGoals({ goals, ctx }: { goals: CustomGoal[]; ctx: Ctx }) {
  const { cats, custom, day, today, done, fail, addCat } = ctx;
  return (
    <>
      {goals.filter((g) => goalKind(g) !== "options").map((g) => (
        <OwnGoalCard key={g.id} goal={g} cats={cats} day={day} today={today} done={done} fail={fail} addCat={addCat} />
      ))}
      {goals.filter((g) => goalKind(g) === "options").map((g) => (
        <OptionsCard key={g.id} goal={g} own={custom} cats={cats} day={day} today={today} done={done} fail={fail} addCat={addCat} />
      ))}
    </>
  );
}

function MealForm({ demo, day, done, fail }: Ctx) {
  const [name, setName] = useState("");
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const ok = [kcal, protein, carbs, fat].some((v) => num(v) > 0);
  const save = () => {
    const n = (v: string) => (num(v) > 0 ? num(v) : 0);
    const label = name.trim().slice(0, 60) || "Meal";
    const parts = [n(kcal) && `${Math.round(n(kcal))} kcal`, n(protein) && `${fmt(n(protein))} g protein`, n(carbs) && `${fmt(n(carbs))} g carbs`, n(fat) && `${fmt(n(fat))} g fat`].filter(Boolean);
    const health = [
      { metric: "dietary_energy", value: n(kcal), unit: "kcal" },
      { metric: "protein", value: n(protein), unit: "g" },
      { metric: "carbs", value: n(carbs), unit: "g" },
      { metric: "fat", value: n(fat), unit: "g" },
    ].filter((h) => h.value > 0);
    const entry = { date: day, kind: "meal" as const, label, detail: parts.join(" · "), health };
    const clear = () => {
      setName("");
      setKcal("");
      setProtein("");
      setCarbs("");
      setFat("");
    };
    // Jan 2: on the real page a meal is kept in the Sheet's quick_logs tab, as water is. A meal also in Apple Health
    // (MyFitnessPal) counts once by the rule in lib/handLogs.ts.
    if (demo) {
      done(addLog(entry));
      clear();
    } else
      api.addHandLog(entry).then((e) => {
        done(e);
        clear();
      }, fail);
  };
  return (
    <section className={s.card}>
      <h2>Log a meal</h2>
      <label className={`${s.field} ${s.wide}`}>
        <span>Meal</span>
        <span className={s.input}>
          <input type="text" value={name} placeholder="Lunch" maxLength={60} onChange={(e) => setName(e.target.value)} />
        </span>
      </label>
      <div className={s.row4}>
        <Field label="Calories" value={kcal} onChange={setKcal} unit="kcal" step="1" />
        <Field label="Protein" value={protein} onChange={setProtein} unit="g" />
        <Field label="Carbs" value={carbs} onChange={setCarbs} unit="g" />
        <Field label="Fat" value={fat} onChange={setFat} unit="g" />
      </div>
      <button type="button" className="primary-button" disabled={!ok} onClick={save}>
        Log meal
      </button>
    </section>
  );
}

type Sport = "run" | "ride" | "swim";
const SPORT: Record<Sport, { name: string; exercise: string; unit: "mi" | "m"; label: string }> = {
  run: { name: "Run", exercise: "run", unit: "mi", label: "Run" },
  ride: { name: "Ride", exercise: "cycle", unit: "mi", label: "Bike" },
  swim: { name: "Swim", exercise: "swim-pool", unit: "m", label: "Swim" },
};

function CardioForm({ day, picks, workoutCat, done, fail, refreshLogs }: Ctx) {
  const sports = (Object.keys(SPORT) as Sport[]).filter((k) => !picks?.sports.length || picks.sports.includes(k));
  const [sport, setSport] = useState<Sport>(sports[0]);
  const [indoor, setIndoor] = useState(false);
  const [dist, setDist] = useState("");
  const [mins, setMins] = useState("");
  const [climb, setClimb] = useState("");
  const [hr, setHr] = useState("");
  const [cal, setCal] = useState("");
  const [note, setNote] = useState("");
  const sp = SPORT[sport];
  const ok = (num(dist) > 0 || num(mins) > 0) && !!workoutCat;
  const save = async () => {
    const pos = (v: string) => (num(v) > 0 ? num(v) : undefined);
    const item = {
      exerciseId: sp.exercise,
      unit: sp.unit,
      indoor,
      ...(pos(dist) ? { distance: pos(dist) } : {}),
      ...(pos(mins) ? { minutes: pos(mins) } : {}),
      ...(sport !== "swim" && pos(climb) ? { elevation: pos(climb) } : {}),
      ...(pos(hr) ? { hrAvg: Math.round(pos(hr)!) } : {}),
      ...(pos(cal) ? { calories: Math.round(pos(cal)!) } : {}),
    };
    try {
      await workoutApi.log({ date: day, name: sp.name, mode: "manual", items: [item], minutes: pos(mins) ?? null, categoryId: workoutCat!.id, note });
      const parts = [pos(dist) && `${fmt(pos(dist)!)} ${sp.unit}`, pos(mins) && `${fmt(pos(mins)!)} min`, indoor ? "indoor" : "outdoor", sport !== "swim" && pos(climb) && `${Math.round(pos(climb)!)} ft climb`, pos(hr) && `${Math.round(pos(hr)!)} bpm`].filter(Boolean);
      done(addLog({ date: day, kind: "cardio", label: sp.label, detail: parts.join(" · ") }));
      setDist("");
      setMins("");
      setClimb("");
      setHr("");
      setCal("");
      setNote("");
      refreshLogs();
    } catch (e) {
      fail(e);
    }
  };
  return (
    <section className={s.card}>
      <h2>Log a {sp.label.toLowerCase()}</h2>
      {/* Dec 31 (his call): Indoor / Outdoor on the same row as Run, Bike, Swim, kept to the right. */}
      <div className={s.segRow}>
        <div role="tablist" aria-label="Sport" className={s.seg}>
          {sports.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={sport === k} onClick={() => setSport(k)}>
              {SPORT[k].label}
            </button>
          ))}
        </div>
        <div role="tablist" aria-label="Indoor or outdoor" className={s.seg}>
          <button type="button" role="tab" aria-selected={!indoor} onClick={() => setIndoor(false)}>
            Outdoor
          </button>
          <button type="button" role="tab" aria-selected={indoor} onClick={() => setIndoor(true)}>
            Indoor
          </button>
        </div>
      </div>
      <div className={s.row4}>
        <Field label="Distance" value={dist} onChange={setDist} unit={sp.unit} />
        <Field label="Time" value={mins} onChange={setMins} unit="min" />
        {sport !== "swim" && <Field label="Elevation" value={climb} onChange={setClimb} unit="ft" step="1" />}
        <Field label="Avg heart rate" value={hr} onChange={setHr} unit="bpm" step="1" />
        <Field label="Calories" value={cal} onChange={setCal} unit="kcal" step="1" />
      </div>
      <NoteField id="cardio-note" value={note} onChange={setNote} />
      <button type="button" className="primary-button" disabled={!ok} onClick={save}>
        Log {sp.label.toLowerCase()}
      </button>
    </section>
  );
}

/** One set as typed. effort keeps an RPE that came from a saved set, so editing or reusing it doesn't drop it. */
/** done: ticked off mid-workout (his Dec 31 call). */
type SetRow = { reps: string; weight: string; effort?: number; done?: boolean; auto?: boolean };
/** added: when he added it by hand (newest shows first on screen; saved in the order he added them). */
type Picked = { id: string; sets: SetRow[]; added?: number };
/** An effort as typed: a whole number 1 to 10, or none. */
const effortOf = (v: string) => {
  const n = Math.round(Number(v));
  return v.trim() && n >= 1 && n <= 10 ? n : undefined;
};
/** onlyDone (his Dec 31 call, "they should left out"): logging a new workout keeps only the sets marked done. */
const toItems = (picked: Picked[], onlyDone = false, keepEffort = true) =>
  [...picked.filter((p) => p.added == null), ...picked.filter((p) => p.added != null).sort((a, b) => a.added! - b.added!)]
    .map((p) => ({ exerciseId: p.id, setList: p.sets.filter((r) => !r.auto && num(r.reps) > 0 && (!onlyDone || r.done)).map((r) => ({ reps: Math.round(num(r.reps)), ...(num(r.weight) > 0 ? { weight: num(r.weight) } : {}), ...(r.effort && keepEffort ? { effort: r.effort } : {}) })) }))
    .filter((x) => x.setList.length);

// Dec 31 (his call): "If I accidentally refresh the page while I'm in the middle of logging my strength workout, it
// should preserve everything." / "when I hit log workout, then it should save in the database. But if I refresh the page,
// the state should be maintained." The unfinished workout is kept on this device only (demo and real apart) until he logs
// it or clears every exercise.
type StrengthDraft = { day: string; picked: Picked[]; custom: string | null; favName: string | null; nameLocked?: boolean; mode?: StartMode; favBase?: string | null; favId?: string | null; note?: string };
/** Dec 31 (his call): "when I start to log a workout, I should get an option start log a new workout or choose from favorite." */
type StartMode = "new" | "fav" | null;
function readWorkoutTab(): "new" | "fav" {
  try {
    return localStorage.getItem(workoutTabKey()) === "fav" ? "fav" : "new";
  } catch {
    return "new";
  }
}
export function readStrengthDraft(): StrengthDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(strengthDraftKey()) ?? "null") as StrengthDraft | null;
    return d && Array.isArray(d.picked) && d.picked.length ? d : null;
  } catch {
    return null;
  }
}

function StrengthForm({ demo, day, today, cats, custom: ownGoals, movesOff, picks, addCat, logs, workoutCat, done, fail, refreshLogs, say, editLog, endEdit, inPanel, onDirty }: Ctx & { inPanel?: boolean; onDirty?: (d: boolean) => void }) {
  const [draft] = useState(() => (inPanel ? null : readStrengthDraft()));
  const [moves, setMoves] = useState<Record<string, string>>({});
  // Dec 31 (his call): "When I hit log workout, show a pop-up message that this will end the workout. And save it."
  const [ask, setAsk] = useState(false);
  const saving = useRef(false);
  const [nameErr, setNameErr] = useState(false);
  // Dec 31 (his calls): "Once I'm done, that field will not be editable... and edit icon next to it." / "once I change
  // it, it will be frozen, and then only clicking on edit icon is the way to change it again." Enter or clicking away after
  // changing it counts as done.
  const [nameLocked, setNameLocked] = useState(draft?.nameLocked ?? false);
  const [picked, setPicked] = useState<Picked[]>(draft?.picked ?? []);
  // Dec 31 (his call): the workout's quick note, typed in the pop-up that ends it (or in the edit panel). Kept with the
  // unfinished workout through a refresh and a "Go back".
  const [note, setNote] = useState(draft?.note ?? "");
  // Dec 31 (his calls): "Log a new workout and choose from favorites should be tabs." / "whatever is the last chosen one,
  // just remember that. as a setting." The tab he last used is kept in this browser (demo and real apart) like the Style
  // pick; the first visit opens on Log a new workout, and an unfinished workout always opens on the workout itself.
  const [mode, setModeState] = useState<"new" | "fav">(() => (draft ? "new" : readWorkoutTab()));
  const setMode = (m: "new" | "fav") => {
    setModeState(m);
    try {
      localStorage.setItem(workoutTabKey(), m);
    } catch {
      /* private mode: kept until the page closes */
    }
  };
  const showForm = !!inPanel || !!editLog || mode === "new";
  const showFavs = !inPanel && !editLog && mode === "fav";
  // Dec 31 (his call): "there should be a way to change the name of the workout" (a favorite). One at a time.
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameTo, setRenameTo] = useState("");
  const [renameErr, setRenameErr] = useState("");
  // Starting from a favorite while a workout is under way asks first, so nothing typed is lost by accident.
  const [askSwap, setAskSwap] = useState<FavoriteWorkout | null>(null);
  // Dec 31 (his call): "If I make any changes in my selected favorite workout, it should give me option to save to
  // favorite. But if it's the same workout as it is, then that option should not be shown." The workout as the favorite
  // filled it in is kept; ticking a set off isn't a change.
  const shapeOf = (list: Picked[]) => JSON.stringify(list.map((p) => [p.id, p.sets.map((r) => [r.weight, r.reps])]));
  const [favBase, setFavBase] = useState<string | null>(draft?.favBase ?? null);
  const [favId, setFavId] = useState<string | null>(draft?.favId ?? null);
  // Dec 31 (his call): saving a changed favorite "should give both options": update it, or save a new one.
  const [askFav, setAskFav] = useState(false);
  const favChanged = favBase === null || shapeOf(picked) !== favBase;
  const nameRef = useRef<HTMLInputElement>(null);
  // Dec 31 (his call): whole workouts saved as favorites, to load again through the week.
  const [favs, setFavs] = useState<FavoriteWorkout[]>([]);
  const [favMsg, setFavMsg] = useState("");
  // Dec 31 (his call): "don't ask for a name, just have a name, a field, that I should be able to change. By default,
  // put like that day and workout." The name is free text; leg, push and pull days still count from the exercises.
  // "If I am on leg day, it should say Tuesday morning leg day... If I'm in any exercise, then it should just say whatever
  // day, morning, evening, night, and workout." Morning before noon, afternoon to 5 PM, evening to 9 PM, night after.
  // null = not edited, so the default follows the day type; once he types, his name stays.
  const [custom, setCustom] = useState<string | null>(draft?.custom ?? null);
  const setWName = (v: string) => setCustom(v ? v : null);
  // Dec 31 (his call): the name follows what is picked. A favorite's name is filled in by the app, so switching to a day
  // type puts that day's default back; only a name he typed himself stays.
  const [favName, setFavName] = useState<string | null>(draft?.favName ?? null);
  useEffect(() => {
    if (inPanel || editLog) return;
    try {
      if (picked.length) localStorage.setItem(strengthDraftKey(), JSON.stringify({ day, picked, custom, favName, nameLocked, mode, favBase, favId, note } satisfies StrengthDraft));
      else localStorage.removeItem(strengthDraftKey());
    } catch {
      /* private mode: nothing kept */
    }
  }, [inPanel, editLog, day, picked, custom, favName, nameLocked, mode, favBase, favId, note]);
  const part = (h: number) => (h >= 5 && h < 12 ? "morning" : h >= 12 && h < 17 ? "afternoon" : h >= 17 && h < 21 ? "evening" : "night");
  // Dec 31 (his calls): "just name the workout Thursday morning workout or whatnot" / "If it's a leg day, fill the name
  // like Thursday morning leg day." The day type comes from his Set goals calendar for that date; with more than one
  // planned, the first of leg, push, pull is used.
  const [planned, setPlanned] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    loadRacePlan()
      .then((rp) => {
        if (!alive) return;
        const plan = rp ? buildCalendar(rp, rp.split) : null;
        setPlanned(plan ? plan.day(day).sessions.filter((x) => x.sport === "strength").map((x) => x.title) : []);
      })
      .catch(() => alive && setPlanned([]));
    return () => {
      alive = false;
    };
  }, [day]);
  const dayWord = planned[0] ? planned[0].toLowerCase() : "workout";
  const defaultName = `${fromISO(day).toLocaleDateString("en-US", { weekday: "long" })} ${part(new Date().getHours())} ${dayWord}`;
  const workoutName = (custom ?? "").trim() || favName || defaultName;
  const shownName = custom ?? favName ?? defaultName;
  // In the edit panel: has anything changed since it opened? Then a tap outside asks before closing.
  const editKey = JSON.stringify([workoutName, picked]);
  const [baseKey, setBaseKey] = useState<string | null>(null);
  useEffect(() => setBaseKey(null), [editLog]);
  useEffect(() => {
    if (editLog && baseKey === null && picked.length) setBaseKey(editKey);
  }, [editLog, baseKey, editKey, picked.length]);
  useEffect(() => onDirty?.(baseKey !== null && editKey !== baseKey), [onDirty, baseKey, editKey]);
  // Editing a saved workout from the day's list: its exercises and sets come in to change, then save over it.
  useEffect(() => {
    if (!editLog) return;
    setPicked(editLog.items.map((x) => ({ id: x.exerciseId, sets: setsOf(x).map((r) => ({ reps: r.reps ? String(r.reps) : "", weight: r.weight ? String(r.weight) : "", ...(r.effort ? { effort: r.effort } : {}) })) })));
    setWName(editLog.name);
    setNote(editLog.note ?? "");
    setFavMsg("");
  }, [editLog]);
  const loadFavs = () => workoutApi.favorites().then((f) => setFavs(f.filter((x) => x.source === "custom" && x.items.length)), () => {});
  useEffect(() => {
    loadFavs();
  }, []);
  const options = useMemo(() => EXERCISES.filter((e) => e.measure !== "time" && !["run", "cycle", "swim-pool"].includes(e.id)), []);
  // Exercises he has logged before come first, so last time's numbers and the chart show straight away.
  const doneBefore = useMemo(() => {
    const seen = new Set(logs.flatMap((l) => l.items.map((i) => i.exerciseId)));
    return options.filter((e) => seen.has(e.id));
  }, [options, logs]);

  // Jan 1 (his call): an inactive move is not here, and their own strength goals are.
  const dayMoves = movesOff === null ? [] : DAILY_MOVES.filter((m) => !isOff(movesOff?.[m.key], day) && (!picks || picks.moves.includes(m.key)));
  const strengthGoals = ownGoals.filter((c) => isStrengthGoal(c) && goalKind(c) === "track" && !isOff(c.off, day));
  const logOwn = async (g: CustomGoal) => {
    const v = num(moves[g.id] ?? "");
    if (!(v > 0)) return;
    try {
      let c = cats.find((x) => x.name.trim().toLowerCase() === g.name.trim().toLowerCase());
      if (!c) addCat((c = await api.addCategory(g.name)));
      const before = (await api.checkIns(day, day)).find((r) => r.categoryId === c!.id)?.value ?? 0;
      await api.setAmount(day, c.id, before + v);
      done(addLog({ date: day, kind: "goal", label: g.name, detail: `${fmt(v)} ${g.unit}`.trim() }));
      setMoves((p) => ({ ...p, [g.id]: "" }));
    } catch (e) {
      fail(e);
    }
  };
  const logMove = async (m: (typeof DAILY_MOVES)[number]) => {
    const v = num(moves[m.key] ?? "");
    if (!(v > 0) || !workoutCat) return;
    const item = m.unit === "min" ? { exerciseId: m.exercise, setList: [{ seconds: Math.round(v * 60) }] } : { exerciseId: m.exercise, setList: [{ reps: Math.round(v) }] };
    try {
      await workoutApi.logLoose({ date: day, items: [item], categoryId: workoutCat.id });
      done(addLog({ date: day, kind: "moves", label: m.label, detail: `${fmt(v)} ${m.unit}` }));
      setMoves((p) => ({ ...p, [m.key]: "" }));
      refreshLogs();
    } catch (e) {
      fail(e);
    }
  };
  // Start from last time's sets so he can adjust from there.
  const lastSets = (id: string): SetRow[] | null => {
    const last = exerciseHistory(logs, id, 1).sessions[0];
    const prev = last ? setsOf(last.item) : [];
    return prev.length ? prev.map((x) => ({ reps: x.reps ? String(x.reps) : "", weight: x.weight ? String(x.weight) : "" })) : null;
  };
  const add = (id: string) => {
    if (!id || picked.some((p) => p.id === id)) return;
    // Dec 31 (his call): "The new exercise should get loaded the first. The done one should just move down."
    setPicked((p) => [{ id, sets: lastSets(id) ?? [{ reps: "", weight: "" }], added: Date.now() }, ...p]);
  };
  const saveFav = async () => {
    const name = workoutName;
    // Favorites keep no effort: that belongs to the day (Dec 31).
    const items = toItems(picked, false, false);
    if (!items.length) return setFavMsg("Add reps to at least one set first.");
    // Dec 31 (his call): "if the name of the workout is same, show that as error and ask me to change the name."
    const key = (n: string) => n.trim().replace(/\s+/g, " ").toLowerCase();
    if (favs.some((f) => key(f.name) === key(name))) {
      setNameErr(true);
      setNameLocked(false);
      nameRef.current?.focus();
      return;
    }
    try {
      await workoutApi.saveCustom(name.trim().replace(/\s+/g, " "), items);
      await loadFavs();
      setFavMsg(`Saved "${name}" to My favorites.`);
    } catch (e) {
      setFavMsg((e as Error).message);
    }
  };
  const updateFav = async () => {
    setAskFav(false);
    const items = toItems(picked, false, false);
    if (!favId || !items.length) return setFavMsg("Add reps to at least one set first.");
    try {
      await workoutApi.updateFavorite(favId, items);
      await loadFavs();
      setFavBase(shapeOf(picked));
      setFavMsg(`Updated "${favName ?? workoutName}" in My favorites.`);
    } catch (e) {
      setFavMsg((e as Error).message);
    }
  };
  // Loading a favorite fills in its exercises, each from last time's sets when there are some, else the saved ones.
  const loadFav = (f: FavoriteWorkout) => {
    const filled: Picked[] = f.items.map((x) => {
        const saved = setsOf(x).map((r) => ({ reps: r.reps ? String(r.reps) : "", weight: r.weight ? String(r.weight) : "" }));
        return { id: x.exerciseId, sets: lastSets(x.exerciseId) ?? (saved.length ? saved : [{ reps: "", weight: "" }]) };
    });
    setPicked(filled);
    setFavBase(shapeOf(filled));
    setFavId(f.id);
    setFavName(f.name);
    setFavMsg(`Loaded "${f.name}".`);
  };
  const dropFav = async (f: FavoriteWorkout) => {
    try {
      await workoutApi.removeFavorite(f.id);
      setFavs((l) => l.filter((x) => x.id !== f.id));
      setFavMsg(`Removed "${f.name}" from My favorites.`);
    } catch (e) {
      setFavMsg((e as Error).message);
    }
  };
  const saveRename = async (f: FavoriteWorkout) => {
    if (!renameTo.trim()) return setRenameErr("Type a name for this favorite.");
    try {
      const name = await workoutApi.renameFavorite(f.id, renameTo);
      setFavs((l) => l.map((x) => (x.id === f.id ? { ...x, name } : x)));
      if (favId === f.id) setFavName(name);
      setRenaming(null);
      setRenameErr("");
      setFavMsg(`Renamed "${f.name}" to "${name}".`);
    } catch (e) {
      const m = (e as Error).message;
      setRenameErr(m === "taken" ? "You already have a favorite with this name. Pick another name." : m);
    }
  };
  const startFav = (f: FavoriteWorkout) => {
    if (picked.length && favId !== f.id) return setAskSwap(f);
    if (favId !== f.id || !picked.length) loadFav(f);
    setMode("new");
  };
  const edit = (i: number, j: number, k: keyof SetRow, v: string) =>
    setPicked((p) => p.map((x, a) => (a !== i ? x : { ...x, sets: x.sets.map((r, b) => (b !== j ? r : { ...r, [k]: k === "effort" ? effortOf(v) : v, auto: false })) })));
  // Dec 31 (his calls): "There should be a way to say that this set is done." / "that set should show as a row". A tick
  // folds the set into a row; after the last set, the next one is offered with the same numbers to start from.
  const toggleSet = (i: number, j: number) =>
    setPicked((p) =>
      p.map((x, a) => {
        if (a !== i) return x;
        // Dec 31 (his call): "when I'm doing the check mark on the third set, the fourth set should not get loaded
        // automatically." A new set comes only from Add set.
        const sets = x.sets.map((r, b) => (b !== j ? r : { ...r, done: !r.done, auto: false }));
        return { ...x, sets };
      }),
    );
  const unticked = picked.reduce((n, x) => n + x.sets.filter((r) => !r.auto && !r.done && num(r.reps) > 0).length, 0);
  const logDay = day === today ? "today" : fromISO(day).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  const ticked = picked.reduce((n, x) => n + x.sets.filter((r) => !r.auto && r.done && num(r.reps) > 0).length, 0);
  // Back to the two choices with nothing in hand. Emptying the list also drops the copy kept for a refresh.
  const resetWorkout = () => {
    setPicked([]);
    setFavMsg("");
    setWName("");
    setFavName(null);
    setNameLocked(false);
    setFavBase(null);
    setFavId(null);
    setNote("");
    try {
      localStorage.removeItem(strengthDraftKey());
    } catch {
      // Nothing kept.
    }
  };
  // Dec 31 (his words): "there should be a way to cancel the logging of the started workout".
  const [askCancel, setAskCancel] = useState(false);
  const saveWorkout = async () => {
    const items = toItems(picked);
    if (!items.length || !workoutCat) return;
    if (editLog) {
      try {
        await workoutApi.saveWorkout(editLog, { name: workoutName, items, minutes: editLog.minutes ?? null, open: false, note });
        endEdit();
        resetWorkout();
        say(`${workoutName} changed.`);
        refreshLogs();
      } catch (e) {
        fail(e);
      }
      return;
    }
    try {
      const doneItems = toItems(picked, true);
      if (!doneItems.length) return;
      await workoutApi.log({ date: day, name: workoutName, mode: "manual", items: doneItems, categoryId: workoutCat.id, note });
      const sets = doneItems.reduce((a, x) => a + x.setList.length, 0);
      done(addLog({ date: day, kind: "workout", label: workoutName, detail: `${doneItems.length} ${doneItems.length === 1 ? "exercise" : "exercises"}, ${sets} sets, ${Math.round(doneItems.reduce((a, x) => a + volumeOf(x.setList), 0)).toLocaleString()} lb volume` }));
      resetWorkout();
      refreshLogs();
    } catch (e) {
      fail(e);
    }
  };

  return (
    <div className={s.stack}>
      {(inPanel || !picks || picks.workouts || draft) && (
      <section className={inPanel ? s.panelForm : s.card}>
        {!inPanel && <h2>Log a workout</h2>}
        {!inPanel && !editLog && (
          <div role="tablist" aria-label="Start a workout" className={`range-switch page-tabs ${s.workoutTabs}`}>
            <button type="button" role="tab" aria-selected={mode === "new"} onClick={() => setMode("new")}>
              Log a new workout
            </button>
            <button type="button" role="tab" aria-selected={mode === "fav"} onClick={() => setMode("fav")}>
              My favorites
            </button>
          </div>
        )}
        {showFavs && (
          <div className={s.favList} role="tabpanel" aria-label="My favorites">
            {favMsg && (
              <p className={s.note} role="status">
                {favMsg}
              </p>
            )}
            {favs.length === 0 && <p className={s.ask}>No favorites yet. Save a workout to My favorites and it shows here.</p>}
            {favs.map((f) =>
              renaming === f.id ? (
                <form
                  key={f.id}
                  className={s.favRow}
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveRename(f);
                  }}
                >
                  <label className={`${s.field} ${s.favRenameField}`}>
                    <span>New name for {f.name}</span>
                    <span className={s.input}>
                      <input
                        type="text"
                        maxLength={60}
                        value={renameTo}
                        autoFocus
                        aria-invalid={!!renameErr || undefined}
                        aria-describedby={renameErr ? `fav-rename-err-${f.id}` : undefined}
                        onChange={(e) => {
                          setRenameTo(e.target.value);
                          setRenameErr("");
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            setRenaming(null);
                            setRenameErr("");
                          }
                        }}
                      />
                    </span>
                    {renameErr && (
                      <span id={`fav-rename-err-${f.id}`} className={s.err} role="alert">
                        {renameErr}
                      </span>
                    )}
                  </label>
                  <span className={s.favRowActions}>
                    <button type="button" onClick={() => { setRenaming(null); setRenameErr(""); }}>
                      Cancel
                    </button>
                    <button type="submit" className="primary-button">
                      Save name
                    </button>
                  </span>
                </form>
              ) : (
                <div key={f.id} className={s.favRow}>
                  <button type="button" className={s.favName} onClick={() => startFav(f)} aria-label={`Start ${f.name}: ${f.items.length} exercises`}>
                    <strong>{f.name}</strong>
                    <span>{f.items.length} {f.items.length === 1 ? "exercise" : "exercises"}</span>
                  </button>
                  <span className={s.favRowActions}>
                    <IconAction
                      kind="edit"
                      label={`Rename ${f.name}`}
                      className={s.iconSm}
                      onClick={() => {
                        setRenaming(f.id);
                        setRenameTo(f.name);
                        setRenameErr("");
                      }}
                    />
                    <IconAction kind="remove" label={`Remove ${f.name} from My favorites`} className={s.iconSm} onClick={() => dropFav(f)} />
                  </span>
                </div>
              ),
            )}
            <ConfirmPop
              open={!!askSwap}
              text={`Start "${askSwap?.name ?? ""}" in place of the workout you started? What you entered there is thrown away.`}
              yes={`Start ${askSwap?.name ?? "favorite"}`}
              no="Keep my workout"
              onNo={() => setAskSwap(null)}
              onYes={() => {
                const f = askSwap;
                setAskSwap(null);
                if (f) {
                  loadFav(f);
                  setMode("new");
                }
              }}
            />
          </div>
        )}
        {showForm && (<>
        <label className={`${s.field} ${s.wide}`}>
          <span>Workout name</span>
          {nameLocked && !nameErr ? (
            <span className={s.nameShown}>
              <strong>{workoutName}</strong>
              <IconAction
                kind="edit"
                label="Edit workout name"
                className={s.iconSm}
                onClick={() => {
                  setNameLocked(false);
                  window.setTimeout(() => nameRef.current?.focus(), 0);
                }}
              />
            </span>
          ) : (
          <span className={s.input}>
            <input
              ref={nameRef}
              type="text"
              maxLength={60}
              value={shownName}
              aria-invalid={nameErr || undefined}
              aria-describedby={nameErr ? "fav-name-err" : undefined}
              onChange={(e) => {
                setCustom(e.target.value);
                setNameErr(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  (e.target as HTMLInputElement).blur();
                }
              }}
              onBlur={() => {
                const typed = (custom ?? "").trim();
                if (!typed) setCustom(null);
                // "once I change it, it will be frozen": a default he hasn't touched stays open.
                if (!inPanel && typed) setNameLocked(true);
              }}
            />
          </span>
          )}
          {nameErr && (
            <span id="fav-name-err" className={s.err} role="alert">
              You already have a favorite with this name. Change the name to save it.
            </span>
          )}
        </label>
        {favMsg && (
          <p className={s.note} role="status">
            {favMsg}
          </p>
        )}
        <div className={s.pickRow}>
          <ExercisePicker options={options} doneBefore={doneBefore} taken={picked.map((p) => p.id)} onPick={add} />
        </div>
        {picked.map((p, i) => (
          <ExerciseBlock
            key={p.id}
            picked={p}
            logs={logs}
            onEdit={(j, k, v) => edit(i, j, k, v)}
            onToggle={(j) => toggleSet(i, j)}
            onAddSet={() => setPicked((all) => all.map((x, a) => (a !== i ? x : { ...x, sets: [...x.sets, { reps: x.sets[x.sets.length - 1]?.reps ?? "", weight: x.sets[x.sets.length - 1]?.weight ?? "" }] })))}
            onRemoveSet={(j) => setPicked((all) => all.map((x, a) => (a !== i ? x : { ...x, sets: x.sets.filter((_, b) => b !== j) })))}
            onRemove={() => setPicked((all) => all.filter((_, a) => a !== i))}
          />
        ))}
        {!editLog && !inPanel && (
          <ConfirmDelete
            open={askCancel}
            text="Cancel this workout? What you entered is thrown away and nothing is logged."
            no="Keep going"
            yes="Cancel workout"
            onNo={() => setAskCancel(false)}
            onYes={() => {
              setAskCancel(false);
              resetWorkout();
              say("Workout canceled. Nothing was logged.");
            }}
          />
        )}
        {picked.length === 0 && !editLog && !inPanel && (
          <div className={s.saveRow}>
            <button type="button" onClick={() => setAskCancel(true)}>
              Cancel workout
            </button>
          </div>
        )}
        {picked.length > 0 && editLog && <NoteField id="edit-workout-note" value={note} onChange={setNote} />}
        {picked.length > 0 && (
          <div className={s.saveRow}>
            {/* Dec 31 (his call): "put log workout and save to my favorites on the right aligned." */}
            {editLog ? (
              <button
                type="button"
                onClick={() => {
                  endEdit();
                  resetWorkout();
                }}
              >
                Cancel
              </button>
            ) : (
              <>
              <button type="button" onClick={() => setAskCancel(true)}>
                Cancel workout
              </button>
              {favChanged && (
                <>
                  <button type="button" onClick={favId ? () => setAskFav(true) : saveFav}>
                    Save to My favorites
                  </button>
                  <ConfirmPop
                    open={askFav}
                    text={`Update "${favName ?? "this favorite"}" with these changes, or save them as a new favorite?`}
                    no="Cancel"
                    alt="Save as new"
                    yes="Update favorite"
                    onNo={() => setAskFav(false)}
                    onAlt={() => {
                      setAskFav(false);
                      saveFav();
                    }}
                    onYes={updateFav}
                  />
                </>
              )}
              </>
            )}
            <button type="button" className="primary-button" onClick={editLog ? saveWorkout : () => setAsk(true)}>
              {editLog ? "Update workout" : "Log workout"}
            </button>
            {!editLog && (
              <ConfirmPop
                open={ask}
                /* Dec 31 (his calls): sets not marked done are left out, after a warning with "ignore and save or go back
                   and mark them done". With nothing marked, going back is the only choice. */
                text={
                  !ticked
                    ? "No set is marked done yet. Mark the sets you did, then log the workout."
                    : unticked
                      ? `${unticked} ${unticked === 1 ? "set isn't" : "sets aren't"} marked done and won't be saved. Saving ends your workout and logs it for ${logDay}.`
                      : `This ends your workout and saves it for ${logDay}.`
                }
                /* Dec 31 (his call): a set left unmarked gets the shared warning box, not a plain sentence. */
                warn={!ticked ? "No set marked done" : unticked ? `${unticked === 1 ? "A set is" : "Sets are"} not marked done` : undefined}
                yes={!ticked ? "" : unticked ? "Ignore and save" : "Log workout"}
                no={!ticked || unticked ? "Go back" : "Keep going"}
                extra={ticked ? <NoteField id="end-workout-note" value={note} onChange={setNote} /> : undefined}
                onNo={() => setAsk(false)}
                onYes={async () => {
                  if (saving.current) return;
                  saving.current = true;
                  try {
                    await saveWorkout();
                  } finally {
                    saving.current = false;
                    setAsk(false);
                  }
                }}
              />
            )}
          </div>
        )}
        </>)}
      </section>
      )}
      {/* Dec 31 (his call): "Put log a workout as a first section and then daily moves." */}
      {!inPanel && dayMoves.length + strengthGoals.length > 0 && (
      <section className={s.card}>
        <h2>Daily moves</h2>
        <div className={s.moves}>
          {[...dayMoves.map((m) => ({ id: m.key as string, label: m.label, unit: m.unit as string, log: () => logMove(m) })), ...strengthGoals.map((g) => ({ id: g.id, label: g.name, unit: g.unit, log: () => logOwn(g) }))].map((m) => (
            <div key={m.id} className={s.move}>
              <Field label={m.label} value={moves[m.id] ?? ""} onChange={(v) => setMoves((p) => ({ ...p, [m.id]: v }))} unit={m.unit} step={m.unit === "min" ? "any" : "1"} />
              <button type="button" className="primary-button" disabled={!(num(moves[m.id] ?? "") > 0)} onClick={m.log}>
                {/* Dec 31 (his words): "everything should say log steps, log water, not save." */}
                Log {m.label.toLowerCase()}
              </button>
            </div>
          ))}
        </div>
      </section>
      )}
    </div>
  );
}

function ExerciseBlock({ picked, logs, onEdit, onToggle, onAddSet, onRemoveSet, onRemove }: { picked: Picked; logs: WorkoutLog[]; onEdit: (j: number, k: keyof SetRow, v: string) => void; onToggle: (j: number) => void; onAddSet: () => void; onRemoveSet: (j: number) => void; onRemove: () => void }) {
  const ex = getExercise(picked.id);
  const hist = exerciseHistory(logs, picked.id, 8);
  const last = hist.sessions[0];
  const lastSets = last ? setsOf(last.item) : [];
  const now = picked.sets.filter((r) => !r.auto).map((r) => ({ reps: num(r.reps) || 0, weight: num(r.weight) || 0 }));
  const sessions = [...hist.sessions].reverse();
  // Dec 31 (his call): the chart stays closed until he taps to open it.
  const [chartOpen, setChartOpen] = useState(false);
  return (
    <div className={s.exercise}>
      <div className={s.exHead}>
        <h3>{ex?.name ?? picked.id}</h3>
        <IconAction kind="remove" label={`Remove ${ex?.name ?? picked.id}`} className={s.iconSm} onClick={onRemove} />
      </div>
      {last ? (
        <dl className={s.last}>
          <div>
            <dt>Last time</dt>
            <dd>{shortDay(last.date)}</dd>
          </div>
          <div>
            <dt>Sets</dt>
            <dd>{lastSets.map((x) => (x.weight ? `${x.weight}×${x.reps ?? ""}` : `${x.reps ?? ""}`)).join(", ")}</dd>
          </div>
          <div>
            <dt>Top weight</dt>
            <dd>{Math.max(0, ...lastSets.map((x) => x.weight ?? 0))} lb</dd>
          </div>
          <div>
            <dt>Volume</dt>
            <dd>{Math.round(volumeOf(lastSets)).toLocaleString()} lb</dd>
          </div>
          <div>
            <dt>Today so far</dt>
            <dd>{Math.round(volumeOf(now)).toLocaleString()} lb</dd>
          </div>
        </dl>
      ) : (
        <p className={s.empty}>First time logging this one.</p>
      )}
      <table className={s.sets}>
        <thead>
          <tr>
            <th scope="col">Set</th>
            <th scope="col">Weight (lb)</th>
            <th scope="col">Reps</th>
            {/* Dec 31 (his call): "For the each rep, I should be able to enter the effort level out of 10." Optional. */}
            <th scope="col" className={s.effortHead}>
              Effort <span className={s.effortOf}>/10</span>
            </th>
            <th scope="col">
              <span className="visually-hidden">Done</span>
            </th>
            <th scope="col">
              <span className="visually-hidden">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {picked.sets.map((r, j) => (
            <tr key={j} className={r.done ? s.setDone : undefined}>
              <th scope="row">{j + 1}</th>
              {r.done ? (
                <td colSpan={3} className={s.setLine}>
                  {num(r.weight) > 0 ? `${r.weight} lb × ${r.reps || 0}` : `${r.reps || 0} reps`}
                  {r.effort ? <span className={s.effortTag}>Effort {r.effort}/10</span> : null}
                </td>
              ) : (
                <>
                  <td>
                    <input type="number" inputMode="decimal" min="0" step="any" aria-label={`Set ${j + 1} weight`} value={r.weight} onChange={(e) => onEdit(j, "weight", e.target.value)} />
                  </td>
                  <td>
                    <input type="number" inputMode="numeric" min="0" step="1" aria-label={`Set ${j + 1} reps`} value={r.reps} onChange={(e) => onEdit(j, "reps", e.target.value)} />
                  </td>
                  <td>
                    <input type="number" inputMode="numeric" min="1" max="10" step="1" placeholder="–" aria-label={`Set ${j + 1} effort, out of 10`} value={r.effort ?? ""} onChange={(e) => onEdit(j, "effort", e.target.value)} />
                  </td>
                </>
              )}
              <td>
                {/* Dec 31 (his call): "When I click on the check mark, the check mark should be gone and only edit and
                    delete button should be there." */}
                {/* Dec 31 (his words): "instead of check mark, say mark done to log a rep". Same action, shared secondary button. */}
                {/* A done set's edit icon sits in this column, so every row's delete icon lines up in the last one. */}
                {r.done ? (
                  <span className={s.setEdit}>
                    <IconAction kind="edit" label={`Edit set ${j + 1}`} className={s.iconSm} onClick={() => onToggle(j)} />
                  </span>
                ) : (
                  <button type="button" className={s.markDone} aria-label={`Mark set ${j + 1} done`} disabled={!(num(r.reps) > 0)} onClick={() => onToggle(j)}>
                    Mark done
                  </button>
                )}
              </td>
              <td>
                <span className={s.setActs}>
                  {(picked.sets.length > 1 || r.done) && (
                    <IconAction kind="remove" label={`Remove set ${j + 1}`} className={s.iconSm} onClick={() => onRemoveSet(j)} />
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" onClick={onAddSet}>
        Add set
      </button>
      {sessions.length > 1 && (
        <button type="button" className={s.chartToggle} aria-expanded={chartOpen} onClick={() => setChartOpen((o) => !o)}>
          {chartOpen ? "▾ Hide volume chart" : "▸ Show volume chart"}
        </button>
      )}
      {sessions.length > 1 && chartOpen && (
        <div className={s.chart}>
          <TrendChart
            title={`${ex?.name ?? picked.id}: volume`}
            summary={`Volume over your last ${sessions.length} sessions.`}
            kind="line"
            points={sessions.map((x, i) => ({
              key: x.date + i,
              label: shortDay(x.date),
              fullLabel: fromISO(x.date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
              date: x.date,
              value: Math.round(volumeOf(setsOf(x.item))),
            }))}
            format={(n) => `${Math.round(n).toLocaleString()} lb`}
            axisFormat={(n) => Math.round(n).toLocaleString()}
            columnLabel="Session"
            valueLabel="Volume (lb)"
            wholeNumbers
          />
        </div>
      )}
    </div>
  );
}

/** A small yes/no pop-up (his Dec 31 call), in the same dialog style as the side panel; a click outside or Escape is no. */
function ConfirmPop({ open, text, warn, yes, no, onYes, onNo, alt, onAlt, extra }: { open: boolean; text: string; warn?: string; yes: string; no: string; onYes: () => void; onNo: () => void; alt?: string; onAlt?: () => void; extra?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`detail-panel ${s.confirm}`}
      aria-label={yes || no}
      onCancel={(e) => {
        e.preventDefault();
        onNo();
      }}
      onClick={(e) => e.target === ref.current && onNo()}
    >
      {open && (
        <div className="detail-panel-body">
          {warn ? <WarningBox title={warn}>{text}</WarningBox> : <p className={s.confirmText}>{text}</p>}
          {extra}
          <div className="confirm-pop-row">
            <button type="button" onClick={onNo} autoFocus>
              {no}
            </button>
            {alt && onAlt && (
              <button type="button" onClick={onAlt}>
                {alt}
              </button>
            )}
            {yes && (
              <button type="button" className="primary-button" onClick={onYes}>
                {yes}
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

/** Dec 31 (his call): "let me search the name of the exercise in a input box, and it should be an input box as well as the
 * drop box where I can just scroll and select. And exercises should be... categorized with leg day, push day, pull day
 * with muscles category." One box: type to filter (plain matching), or open it and scroll. Grouped by day, then muscle,
 * from each exercise's own muscle group; moves that are none of the three (core, cardio) sit under Other. */
const DAY_OF: { day: string; groups: { label: string; test: (e: (typeof EXERCISES)[number]) => boolean }[] }[] = [
  { day: "Leg day", groups: [{ label: "Legs", test: (e) => e.group === "Legs" }] },
  {
    day: "Push day",
    groups: [
      { label: "Chest", test: (e) => e.group === "Chest" },
      { label: "Shoulders", test: (e) => e.group === "Shoulders" },
      { label: "Arms", test: (e) => e.group === "Arms" && splitOfLocal(e) === "push" },
    ],
  },
  {
    day: "Pull day",
    groups: [
      { label: "Back", test: (e) => e.group === "Back" },
      { label: "Arms", test: (e) => e.group === "Arms" && splitOfLocal(e) === "pull" },
    ],
  },
  {
    day: "Other",
    groups: [
      { label: "Core", test: (e) => e.group === "Core" },
      { label: "Cardio and classes", test: (e) => e.group === "Cardio" },
    ],
  },
];
function splitOfLocal(e: (typeof EXERCISES)[number]) {
  return /curl|chin|row/i.test(e.id + e.name) ? "pull" : "push";
}

function ExercisePicker({ options, doneBefore, taken, onPick }: { options: typeof EXERCISES; doneBefore: typeof EXERCISES; taken: string[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = "exercise-picker-list";
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const phrase = words.join(" ");
  const areaQuery = phrase.length > 2 && [...AREA_ORDER, "Chest", "Back", "Shoulders", "Arms", "Legs", "Core"].some((a) => a.toLowerCase().includes(phrase) && phrase.includes(" "));
  // Typing an area ("upper chest") or a muscle finds its exercises too.
  const match = (e: (typeof EXERCISES)[number]) => {
    if (taken.includes(e.id)) return false;
    // A search that names an area or muscle ("upper chest", "lats") shows that area; anything else matches by words.
    if (areaQuery) return `${areaOf(e.id)} ${e.group}`.toLowerCase().includes(phrase);
    const hay = `${e.name} ${areaOf(e.id)} ${e.group}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  };
  type Area = { label: string; items: typeof EXERCISES };
  const byArea = (items: typeof EXERCISES): Area[] => {
    const labels = [...AREA_ORDER, ""];
    return labels.map((label) => ({ label, items: items.filter((e) => areaOf(e.id) === label) })).filter((a) => a.items.length);
  };
  const sections = [
    ...(doneBefore.some(match) && !words.length ? [{ day: "Done before", groups: [{ label: "", areas: [{ label: "", items: doneBefore.filter(match) }] }] }] : []),
    ...DAY_OF.map((d) => ({ day: d.day, groups: d.groups.map((g) => ({ label: g.label, areas: byArea(options.filter((e) => g.test(e) && match(e))) })).filter((g) => g.areas.length) })).filter((d) => d.groups.length),
  ];
  const flat = sections.flatMap((d) => d.groups.flatMap((g) => g.areas.flatMap((a) => a.items)));
  useEffect(() => setHi(0), [q]);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !boxRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const pick = (id: string) => {
    onPick(id);
    setQ("");
    setOpen(false);
  };
  let n = -1;
  return (
    <div className={`${s.field} ${s.wide} ${s.picker}`} ref={boxRef}>
      <label htmlFor="exercise-picker">Add an exercise</label>
      <span className={`${s.input} field-box`}>
        <input
          id="exercise-picker"
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && flat[hi] ? `ex-opt-${flat[hi].id}` : undefined}
          placeholder="Type to search, or open the list"
          autoComplete="off"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setHi((h) => Math.min(flat.length - 1, h + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHi((h) => Math.max(0, h - 1));
            } else if (e.key === "Enter" && open && flat[hi]) {
              e.preventDefault();
              pick(flat[hi].id);
            } else if (e.key === "Escape") setOpen(false);
          }}
        />
        <button type="button" className={s.pickerToggle} aria-label={open ? "Close the exercise list" : "Open the exercise list"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </span>
      {open && (
        <div id={listId} role="listbox" aria-label="Exercises" className={s.pickerList}>
          {flat.length === 0 && <p className={s.pickerEmpty}>No exercise matches that.</p>}
          {sections.map((d) => (
            <div key={d.day} role="group" aria-label={d.day}>
              <div className={s.pickerDay} aria-hidden="true">{d.day}</div>
              {d.groups.map((g) => (
                <div key={g.label || d.day} role="group" aria-label={g.label || d.day}>
                  {g.label && <div className={s.pickerMuscle} aria-hidden="true">{g.label}</div>}
                  {g.areas.map((a) => (
                  <div key={a.label || "all"} role="group" aria-label={a.label || g.label || d.day}>
                  {a.label && <div className={s.pickerArea} aria-hidden="true">{a.label}</div>}
                  {a.items.map((e) => {
                    n += 1;
                    const at = n;
                    return (
                      <div
                        key={e.id}
                        id={`ex-opt-${e.id}`}
                        role="option"
                        aria-selected={at === hi}
                        className={s.pickerOpt}
                        data-hi={at === hi || undefined}
                        onPointerDown={(ev) => ev.preventDefault()}
                        onClick={() => pick(e.id)}
                        onMouseEnter={() => setHi(at)}
                      >
                        {e.name}
                      </div>
                    );
                  })}
                  </div>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
