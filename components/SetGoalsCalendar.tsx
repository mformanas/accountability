"use client";

// Set goals (Dec 29, his call): one page with a calendar. He answers whether he's training for a race; without one
// he only sets his daily steps and nutrition and which weekdays are leg, push and pull days. With races, the
// race planner (several races, A/B/C) fills the calendar too. Every day can be edited by hand.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  buildCalendar,
  defaultRaceDate,
  isoToday,
  loadRacePlan,
  longNow,
  NOW_MAX,
  raceSettingsOf,
  suggestedStart,
  mondayOf,
  newRaceId,
  PRIORITY_LABEL,
  RACES,
  raceTitle,
  saveRacePlan,
  sessionLine,
  SPORT_LABEL,
  unitOf,
  weekTotals,
  weekdayOf,
  type Now,
  type PlanDay,
  type Priority,
  type RaceEntry,
  type SavedPlan,
  type CustomGoal,
  goalKind,
  isOff,
  isStrengthGoal,
  type GoalSection,
  type MoveKey,
  type Session,
  type SplitDays,
  type Sport,
} from "@/lib/racePlan";
import { DAILY_MOVES, GOAL_FIELDS, loadGoals, saveGoals, cleanGoals, type Goals, type GoalKey } from "@/lib/goals";
import { addDays, toISO, formatLong, fromISO, monthOf, shiftMonth, formatMonth, type Month } from "@/lib/dates";
import { PageLoader } from "@/components/PageLoader";
import { api } from "@/lib/api";
import { latestDaily } from "@/lib/healthLatest";
import { coveredByRaces, lookAt, suggestFor } from "@/lib/raceSetup";
import { ACTIVITY, weightPlan, type WeightGoal } from "@/lib/weightGoal";
import { DateField } from "./DateField";
import { DAY_NAMES, NOW_LINE, NOW_TITLE, nowAsk, RaceField } from "./RaceFields";
import { SelectField } from "./SelectField";
import styles from "./SetGoalsCalendar.module.css";
import { IconAction } from "@/components/workout/IconAction";
import { OwnGoalForm } from "@/components/OwnGoalForm";
import { optionNames } from "@/lib/goalOptions";
import { isHomeMeal } from "@/lib/activity";

const SPORTS: Sport[] = ["run", "bike", "swim", "brick", "cardio", "strength", "race"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SPLIT_OF_TITLE: Record<string, keyof SplitDays> = { "Leg day": "legs", "Push day": "push", "Pull day": "pull" };
const strip = ({ clash, ...x }: Session): Session => x; // eslint-disable-line @typescript-eslint/no-unused-vars
const short = (iso: string) => fromISO(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const fmt = (n: number) => n.toLocaleString("en-US");
/** Names a strength goal can't take: they already have a place where they're logged. */
const TAKEN = [...DAILY_MOVES.map((m) => m.label), "Steps", "Weight", "Workout"];

const DAILY: { key: GoalKey; label: string; unit: string; max: number }[] = [
  { key: "steps", label: "Steps", unit: "steps", max: 200000 },
  { key: "kcal", label: "Calories", unit: "kcal", max: 20000 },
  { key: "protein", label: "Protein", unit: "g", max: 1000 },
  { key: "carbs", label: "Carbs", unit: "g", max: 2000 },
  { key: "fat", label: "Fat", unit: "g", max: 1000 },
];
/** Jan 1 (onboarding ask): weekly distances, in the units the first-time setup uses. */
type WeeklyKey = "runWeek" | "rideWeek" | "swimWeek";
const WEEKLY: { key: WeeklyKey; step: "run" | "ride" | "swim"; label: string; unit: string; field: string; hint: string; max: number }[] = [
  { key: "runWeek", step: "run", label: "Run", unit: "mi", field: "Miles a week", hint: "Like 10", max: 500 },
  { key: "rideWeek", step: "ride", label: "Bike", unit: "mi", field: "Miles a week", hint: "Like 40", max: 2000 },
  { key: "swimWeek", step: "swim", label: "Swim", unit: "m", field: "Meters a week", hint: "Like 2000", max: 100000 },
];
const SPLITS: { key: keyof SplitDays; label: string }[] = [
  { key: "legs", label: "Leg day" },
  { key: "push", label: "Push day" },
  { key: "pull", label: "Pull day" },
];
// Jan 2 (his call): "do not have Cardio day under Strength, there is a whole cardio section!" Cardio days left over in
// a saved plan stay stored but no longer show or count.

/** Weeks (Monday first) covering the whole month. */
function monthWeeks({ year, month }: Month): string[][] {
  const first = toISO(new Date(year, month, 1));
  const last = toISO(new Date(year, month + 1, 0));
  const weeks: string[][] = [];
  for (let mon = mondayOf(first); mon <= last; mon = addDays(mon, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(mon, i)));
  return weeks;
}

/** Days from his old weekly counts (2 leg, 1 push, 1 pull), so nothing he set is lost. */
function splitFromGoals(g: Goals): SplitDays {
  const pick = (order: number[], n = 0) => order.slice(0, Math.max(0, Math.min(order.length, Math.round(n))));
  return { legs: pick([0, 3, 5], g.legsWeek), push: pick([1, 4], g.pushWeek), pull: pick([2, 4], g.pullWeek), cardio: [] };
}

// Remembered while the app stays open, so coming back to Goals shows the same tab and month; a browser refresh
// starts fresh (Dec 29, his call).
let lastTab: "setup" | "calendar" | null = null;
let lastMonth: Month | null = null;

/** Saves a moment after the last change. Leaving the page (or the tab) before that moment sends the change at once,
 *  and every save is kept on this device until it lands (lib/unsent.ts), so nothing typed is lost (Jan 2). A save
 *  that fails shows its own note with Try again, on whatever page is open. */
function useAutosave<T>(value: T | null, save: (v: T) => Promise<void>, off = false) {
  const [status, setStatus] = useState("");
  const [savedAt, setSavedAt] = useState(0);
  const first = useRef(true);
  const timer = useRef<number | null>(null);
  const latest = useRef(value);
  const run = (v: T) =>
    save(v).then(
      () => {
        setStatus("Saved");
        setSavedAt(Date.now());
      },
      () => setStatus(""),
    );
  useEffect(() => {
    if (value === null || off) return;
    if (first.current) {
      first.current = false;
      return;
    }
    setStatus("Saving…");
    latest.current = value;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      run(value);
    }, 900);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const now = () => {
      if (timer.current === null) return;
      clearTimeout(timer.current);
      timer.current = null;
      if (latest.current !== null) void save(latest.current).catch(() => {});
    };
    window.addEventListener("pagehide", now);
    return () => {
      window.removeEventListener("pagehide", now);
      now();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { status, savedAt };
}

/** A small note pinned to the bottom of the screen: Saving…, then Saved ✓ for a few seconds. A failed save has its
 *  own note (lib/unsent.ts), so it shows on any page. */
function SaveToast({ saving, savedAt }: { saving: boolean; savedAt: number }) {
  const [showSaved, setShowSaved] = useState(false);
  useEffect(() => {
    if (!savedAt) return;
    setShowSaved(true);
    const t = setTimeout(() => setShowSaved(false), 3500);
    return () => clearTimeout(t);
  }, [savedAt]);
  if (typeof document === "undefined") return null;
  const kind = saving ? "saving" : showSaved ? "saved" : null;
  return createPortal(
    <div className={styles.toast} data-kind={kind ?? undefined} hidden={!kind} role="status" aria-live="polite">
      {kind === "saving" && <span>Saving…</span>}
      {kind === "saved" && <span>Saved ✓</span>}
    </div>,
    document.body,
  );
}

/** "A, B and C". */
const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

export function SetGoalsCalendar() {
  const [store, setStore] = useState<SavedPlan | null>(null);
  const [goals, setGoals] = useState<Goals | null>(null);
  const [month, setMonth] = useState<Month>(() => lastMonth ?? monthOf(isoToday()));
  useEffect(() => {
    lastMonth = month;
  }, [month]);
  const [picked, setPicked] = useState<string | null>(null);
  // ?preview=empty shows the page as a brand-new person sees it: nothing is read from or saved to his goals.
  const [preview] = useState(() => typeof window !== "undefined" && ["empty", "blank"].includes(new URLSearchParams(window.location.search).get("preview") ?? ""));
  // Saved races show as one line; the one being edited shows its fields.
  const [editingRace, setEditingRace] = useState<string | null>(null);
  // Weight goal changes wait here until Save changes (Dec 29, his call).
  const [weightDraft, setWeightDraft] = useState<WeightGoal | null>(null);
  // Every saved goal shows as a line; these hold the fields while one is being changed (Dec 29, his call).
  const [stepsDraft, setStepsDraft] = useState<string | null>(null);
  // Jan 1: one weekly distance open for editing at a time.
  const [weekDraft, setWeekDraft] = useState<{ key: WeeklyKey; val: string } | null>(null);
  const [macroDraft, setMacroDraft] = useState<Record<string, string> | null>(null);
  const [splitDraft, setSplitDraft] = useState<SplitDays | null>(null);
  // A daily move whose amount is being set: on its own, or as it's turned on for the first time.
  const [moveEdit, setMoveEdit] = useState<{ key: MoveKey; val: string } | null>(null);
  // Jan 2 (his call, after "there is no add your own goal"): each own-goal form is open on its own, by goal (or "new"
  // for each panel), so opening one never hides an add button or drops what is typed in another.
  type Edit = { goal: CustomGoal; isNew: boolean };
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const openEdit = (slot: string, e: Edit) => setEdits((m) => ({ ...m, [slot]: e }));
  const closeEdit = (slot: string) => setEdits(({ [slot]: _, ...rest }) => rest);
  const [racePicks, setRacePicks] = useState({ days: true, level: true });
  const [raceSnap, setRaceSnap] = useState<{ id: string; prev: RaceEntry | null } | null>(null);
  const [showAllClashes, setShowAllClashes] = useState(false);
  // Two tabs (Dec 29, his call): Setup (races, weight, daily goals, workout days) and Calendar. The address keeps the
  // tab (#setup or #calendar); otherwise the calendar opens first once a race or workout day exists.
  const [tab, setTab] = useState<"setup" | "calendar" | null>(null);
  const switchTab = (t: "setup" | "calendar") => {
    setTab(t);
    if (!preview) lastTab = t;
    if (t === "setup") setPicked(null);
  };
  // Latest body numbers that Health Sync sent from Apple Health (weight and lean mass in kg, body fat in %).
  const [body, setBody] = useState<Partial<Record<"weight" | "body_fat" | "bmi" | "lean_mass", { value: number; date: string }>> | null | undefined>(undefined);
  // Whether every year of Apple Health was looked through, so a number not found can be called "not yet".
  const [bodyWhole, setBodyWhole] = useState(false);
  useEffect(() => {
    if (["empty", "blank"].includes(new URLSearchParams(window.location.search).get("preview") ?? "")) return setBody(null);
    // The search back goes only as far as the latest weight; body fat, lean mass and BMI from those years come with it.
    latestDaily(["weight", "body_fat", "bmi", "lean_mass"] as const, ["weight"] as const).then(
      ({ found, whole }) => {
        setBody(found);
        setBodyWhole(whole);
      },
      () => setBody(null),
    );
  }, []);
  const healthWeight = body?.weight ? { lb: Math.round(body.weight.value * 2.20462 * 10) / 10, date: body.weight.date } : body === undefined ? undefined : null;
  // Dragging an item to another day: where it came from, where the pointer is, and the question after the drop.
  const [drag, setDrag] = useState<{ from: string; index: number; label: string; active: boolean; x: number; y: number; over?: string } | null>(null);
  const [pending, setPending] = useState<{ from: string; to: string; index: number; session: Session; kind: "once" | "weekly" | "race" } | null>(null);
  // A click or tap outside the day panel or the move question closes it, and so does Escape (Dec 29, his call).
  // Day edits save as he types, so closing loses nothing.
  useEffect(() => {
    if (!picked && !pending) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t?.closest) return;
      if (t.closest(`.${styles.movePrompt}`)) return;
      if (pending) return setPending(null);
      if (t.closest(`.${styles.drawer}, .${styles.side}, .${styles.calHead}, [role="gridcell"]`)) return;
      setPicked(null);
    };
    const onKey = (e: KeyboardEvent) => {
      // An open list or calendar took this Escape for itself.
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (pending) setPending(null);
      else setPicked(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [picked, pending]);
  const [editorRev, setEditorRev] = useState(0);
  const justDragged = useRef(false);
  // Wide screens: the day editor is a drawer at the page's right edge and the whole page narrows to make room.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 761px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const drawerOpen = wide && !!picked;
  useEffect(() => {
    const b = document.body.style;
    b.transition = "padding-right 0.2s ease";
    b.paddingRight = drawerOpen ? "var(--drawer-w)" : "";
    document.documentElement.style.setProperty("--drawer-w", "min(380px, 42vw)");
    // Jan 1: pages sized from the window width (the goals pages) narrow by the panel too, so nothing slides under it.
    document.documentElement.style.setProperty("--drawer-open", drawerOpen ? "calc(var(--drawer-w) + 16px)" : "0px");
    return () => {
      b.paddingRight = "";
      document.documentElement.style.setProperty("--drawer-open", "0px");
    };
  }, [drawerOpen]);

  useEffect(() => {
    if (preview) {
      setGoals({});
      setStore({ shared: { start: isoToday(), days: 4, level: "some", longDay: 6 }, races: [], edits: {}, split: { legs: [], push: [], pull: [], cardio: [] } });
      return;
    }
    Promise.all([loadRacePlan(), loadGoals()]).then(
      ([p, g]) => {
        // Someone who has never saved goals starts with an empty page, not the app's built-in defaults.
        const mine = g.saved ? g.goals : {};
        setGoals(mine);
        setStore({ ...p, split: p.split ?? (g.saved ? splitFromGoals(mine) : { legs: [], push: [], pull: [], cardio: [] }) });
      },
      () => {
        setGoals({});
        setStore({ shared: { start: isoToday(), days: 4, level: "some", longDay: 6 }, races: [], edits: {}, split: { legs: [], push: [], pull: [], cardio: [] } });
      },
    );
  }, []);

  const planSave = useAutosave(store, saveRacePlan, preview);
  // His weekly leg, push and pull counts follow the days he picks.
  const goalsSave = useAutosave(goals, (g) => saveGoals(g), preview);

  const plan = useMemo(() => (store ? buildCalendar(store, store.split) : null), [store]);

  if (!store || !goals || !plan) return <PageLoader label="Loading your goals" />;

  const split = store.split ?? { legs: [], push: [], pull: [], cardio: [] };
  const hasAnyGoal =
    store.races.length > 0 ||
    Object.values(split).some((d) => d.length > 0) ||
    !!(store.weight?.target && store.weight?.date) ||
    (store.custom ?? []).some((c) => c.name.trim()) ||
    DAILY_MOVES.some((m) => goals[m.key] && !store.movesOff?.[m.key]) ||
    DAILY.some((f) => goals[f.key]) ||
    WEEKLY.some((f) => goals[f.key]);
  if (tab === null) {
    // Setup until any goal is saved, then Calendar; within a visit, the tab he last picked.
    const hash = preview ? "" : lastTab ?? (typeof window !== "undefined" ? window.location.hash.slice(1) : "");
    const hasPlan = hasAnyGoal;
    setTab(hash === "setup" || hash === "calendar" ? hash : hasPlan ? "calendar" : "setup");
  }
  const today = isoToday();
  const shared = store.shared;
  const patch = (p: Partial<SavedPlan>) => setStore((st) => (st ? { ...st, ...p } : st));
  /** Changing a race's kind or date moves its plan start along, unless he picked his own start. */
  const setRace = (id: string, p: Partial<RaceEntry>) =>
    setStore((st) => {
      if (!st) return st;
      const races = st.races.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...p };
        if ((p.kind || p.date) && !p.start && (!r.start || r.start === suggestedStart(r.kind, r.date, today))) next.start = suggestedStart(next.kind, next.date, today);
        if (RACES[next.kind].tri && (next.days ?? st.shared.days) < 4) next.days = 4;
        return next;
      });
      const days = races.some((r) => RACES[r.kind].tri) ? Math.max(4, st.shared.days) : st.shared.days;
      return { ...st, races, shared: { ...st.shared, days } };
    });
  const addRace = () => {
    const priority: Priority = store.races.some((r) => r.priority === "A") ? "B" : "A";
    const last = [...store.races].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const date = last ? addDays(last.date, 7 * 8) : defaultRaceDate();
    const id = newRaceId();
    // Jan 2 (his call): a race's level is its own, so nothing comes from another race. Level and days are suggested
    // from what they do now, and show that until they pick.
    const now = { longest: true } as const;
    const fresh: RaceEntry = { id, kind: "half", name: "", date, goal: "finish", priority, start: suggestedStart("half", date, today), ...suggestFor("half", now), longDay: last ? raceSettingsOf(last, store.shared).longDay : 6 };
    setRacePicks({ days: false, level: false });
    setStore((st) => (st ? { ...st, askedRace: true, races: [...st.races, fresh] } : st));
    setEditingRace(id);
    setRaceSnap({ id, prev: null });
  };
  /** A change in the race's form. While a new race's level and days aren't picked, they follow the race and what they do now. */
  const changeRace = (r: RaceEntry, p: Partial<RaceEntry>) => {
    const picks = raceSnap?.prev ? { days: true, level: true } : { days: racePicks.days || p.days !== undefined, level: racePicks.level || p.level !== undefined };
    setRacePicks(picks);
    const sug = suggestFor(p.kind ?? r.kind, p.now ?? r.now ?? { longest: true });
    setRace(r.id, { ...p, ...(picks.days ? {} : { days: sug.days }), ...(picks.level ? {} : { level: sug.level }) });
  };
  /** What they do now, one sport at a time; an emptied box goes by the level again. */
  const changeNow = (r: RaceEntry, key: "run" | "ride" | "swim", typed: string) => {
    const own = raceSettingsOf(r, shared);
    const { level: _, ...had } = r.now?.longest ? r.now : { ...(r.now ? longNow(r.kind, own.days, r.now) : {}), level: own.level, longest: true as const };
    const now: Now = { ...had, [key]: typed.trim() && Number(typed) >= 0 ? Math.min(NOW_MAX[key], Number(typed)) : undefined };
    changeRace(r, { now: { ...now, level: own.level } });
  };
  const startRaceEdit = (r: RaceEntry) => {
    setEditingRace(r.id);
    setRaceSnap({ id: r.id, prev: { ...r } });
  };
  /** Cancel drops a race that was just added, or puts an edited one back as it was. */
  const cancelRaceEdit = () => {
    const snap = raceSnap;
    if (snap) setStore((st) => (st ? { ...st, races: snap.prev ? st.races.map((x) => (x.id === snap.id ? snap.prev! : x)) : st.races.filter((x) => x.id !== snap.id) } : st));
    setEditingRace(null);
    setRaceSnap(null);
  };
  const applySplit = (nextSplit: SplitDays) => {
    patch({ split: nextSplit });
    setGoals((g) => cleanGoals({ ...g, legsWeek: nextSplit.legs.length, pushWeek: nextSplit.push.length, pullWeek: nextSplit.pull.length }));
  };
  /** Workout-day toggles change the draft; Save changes applies it. */
  const toggleDay = (key: keyof SplitDays, wd: number) => {
    const base = splitDraft ?? split;
    const cur = base[key];
    setSplitDraft({ ...base, [key]: cur.includes(wd) ? cur.filter((d) => d !== wd) : [...cur, wd].sort() });
  };
  const setDaily = (key: GoalKey, raw: string, max: number) => {
    const n = Math.round(Number(raw));
    if (raw.trim() === "") setGoals((g) => { const { [key]: _, ...rest } = g ?? {}; return rest; });
    else if (n > 0 && n <= max) setGoals((g) => ({ ...g, [key]: n }));
  };
  const setEdit = (date: string, sessions: Session[] | null) =>
    setStore((st) => {
      if (!st) return st;
      const edits = { ...st.edits };
      if (sessions) edits[date] = sessions;
      else delete edits[date];
      return { ...st, edits };
    });

  /** Starts a drag on an item: at once with a mouse, after a short hold on touch so the page still scrolls. */
  const startDrag = (e: React.PointerEvent, from: string, index: number, label: string) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const touch = e.pointerType !== "mouse";
    let active = false;
    let over: string | undefined;
    const begin = (x: number, y: number) => {
      active = true;
      setDrag({ from, index, label, active: true, x, y, over: from });
      if (touch) navigator.vibrate?.(12);
    };
    const timer = touch ? setTimeout(() => begin(sx, sy), 350) : null;
    const onMove = (ev: PointerEvent) => {
      const moved = Math.hypot(ev.clientX - sx, ev.clientY - sy);
      if (!active) {
        if (touch) {
          if (moved > 10) cleanup();
          return;
        }
        if (moved < 6) return;
        begin(ev.clientX, ev.clientY);
      }
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-date]");
      over = el?.dataset.date;
      setDrag({ from, index, label, active: true, x: ev.clientX, y: ev.clientY, over });
    };
    const onTouchMove = (ev: TouchEvent) => {
      if (active) ev.preventDefault();
    };
    const onUp = () => {
      const was = active;
      cleanup();
      setDrag(null);
      if (!was) return;
      justDragged.current = true;
      setTimeout(() => (justDragged.current = false), 80);
      if (over && over !== from) prepareMove(from, index, over);
    };
    const onCancel = () => {
      cleanup();
      setDrag(null);
    };
    function cleanup() {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("touchmove", onTouchMove);
      if (!active) setDrag(null);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
  };

  /** After a drop: the race moves itself; items that repeat (workout days, plan sessions) ask once or every week. */
  const prepareMove = (from: string, index: number, to: string) => {
    const day = plan.day(from);
    const session = day.sessions.filter((x) => x.sport !== "rest")[index];
    if (!session) return;
    const inGenerated = day.generated.some((g) => g.title === session.title && g.sport === session.sport);
    let kind: "once" | "weekly" | "race" = "once";
    if (session.sport === "race" && day.races.length) kind = "race";
    else if (SPLIT_OF_TITLE[session.title] && split[SPLIT_OF_TITLE[session.title]].includes(weekdayOf(from))) kind = "weekly";
    else if (["run", "bike", "swim", "brick"].includes(session.sport) && inGenerated && day.phase) kind = "weekly";
    setPending({ from, to, index, session, kind });
  };

  const applyMove = (choice: "once" | "weekly" | "race") => {
    if (!pending) return;
    const { from, to, index, session } = pending;
    if (choice === "race") {
      const race = plan.day(from).races[0];
      if (race) setRace(race.id, { date: to });
    } else if (choice === "once") {
      const src = plan.day(from).sessions.filter((x) => x.sport !== "rest");
      const dst = plan.day(to).sessions.filter((x) => x.sport !== "rest");
      const left = src.filter((_, i) => i !== index).map(strip);
      setStore((st) =>
        st ? { ...st, edits: { ...st.edits, [from]: left.length ? left : [{ sport: "rest", title: "Rest" }], [to]: [...dst.map(strip), strip(session)] } } : st,
      );
    } else {
      const key = SPLIT_OF_TITLE[session.title];
      const a = weekdayOf(from);
      const b = weekdayOf(to);
      if (key) {
        const cur = split[key].filter((d) => d !== a);
        const nextSplit = { ...split, [key]: [...new Set([...cur, b])].sort() };
        patch({ split: nextSplit });
        setGoals((g) => cleanGoals({ ...g, legsWeek: nextSplit.legs.length, pushWeek: nextSplit.push.length, pullWeek: nextSplit.pull.length }));
      } else {
        setStore((st) => {
          if (!st) return st;
          const moves = [...(st.moves ?? [])];
          const prev = moves.findIndex((m) => m.sport === session.sport && m.to === a);
          if (prev >= 0) moves[prev] = { ...moves[prev], to: b };
          else moves.push({ sport: session.sport, from: a, to: b });
          return { ...st, moves: moves.filter((m) => m.from !== m.to) };
        });
      }
    }
    setPending(null);
    setEditorRev((r) => r + 1);
  };

  const weight: WeightGoal = store.weight ?? {};
  // Lean mass: Apple Health's own number, or weight less body fat.
  const leanOf = (lb: number | undefined) => (body?.lean_mass ? body.lean_mass.value : body?.body_fat && lb ? lb * 0.4536 * (1 - body.body_fat.value / 100) : undefined);
  const weightSet = !!(weight.target && weight.date);
  const editingWeight = weightDraft !== null || !weightSet;
  /** What the weight fields show: the changes being made, or what's saved. */
  const wv: WeightGoal = weightDraft ?? weight;
  const currentLb = wv.current ?? healthWeight?.lb;
  const leanKg = leanOf(currentLb);
  const wplan = weightPlan({ ...wv, current: currentLb }, today, leanKg);
  const savedCurrent = weight.current ?? healthWeight?.lb;
  const savedPlan = weightPlan({ ...weight, current: savedCurrent }, today, leanOf(savedCurrent));
  /** Typing in the weight fields only changes the draft; Save changes commits it. */
  const editWeight = (p: Partial<WeightGoal>) => setWeightDraft({ ...wv, ...p });
  /** Saving the weight goal fills the daily calories and macros with the new suggestion; he can type over them. */
  const setWeight = (p: Partial<WeightGoal>) => {
    const next = { ...weight, ...p };
    setStore((st) => (st ? { ...st, weight: next } : st));
    const cur = next.current ?? healthWeight?.lb;
    const sug = weightPlan({ ...next, current: cur }, today, leanOf(cur));
    if (sug) {
      const vals = { kcal: sug.kcal, protein: sug.protein, carbs: sug.carbs, fat: sug.fat };
      setGoals((g) => ({ ...g, ...vals }));
    }
  };
  /** A saved goal as one line, with an edit icon and, for his own goals, a delete icon that asks for a second tap. */
  const goalLine = (key: string, name: string, content: React.ReactNode, onEdit: () => void, onDelete?: () => void, active?: { on: boolean; set: (on: boolean) => void }) => {
    const off = active && !active.on;
    return (
      <div key={key} className={styles.raceRow} data-priority="W" data-off={off || undefined}>
        <span className={styles.raceLine}>
          {content}
          {off && (
            <>
              {"\u00a0 "}
              <span className={styles.offTag}>Inactive</span>
            </>
          )}
        </span>
        <span className={styles.raceIcons}>
          {/* Jan 1 (his call): a strength goal can sit here inactive, and be turned on when they want it. */}
          {active && (
            <button type="button" className={styles.onOff} aria-label={`Turn ${off ? "on" : "off"} ${name}`} onClick={() => active.set(!active.on)}>
              {off ? "Turn on" : "Turn off"}
            </button>
          )}
          {/* Dec 31 (his calls): "for anything, edit and remove, always put icons." The shared pencil and trash; the
              trash asks in a pop-up before anything goes. */}
          {!off && <IconAction kind="edit" label={`Edit ${name}`} className={styles.iconAct} onClick={onEdit} />}
          {onDelete && (
            <IconAction
              kind="remove"
              label={`Delete ${name}`}
              className={styles.iconAct}
              onClick={onDelete}
            />
          )}
        </span>
      </div>
    );
  };
  /** Save and Cancel under a goal's fields; an empty goal that's open by default has nothing to cancel back to. */
  const saveButtons = (label: string, onSave: () => void, onCancel: () => void, canSave = true, showCancel = true) => (
    <div className={styles.saveRow}>
      <button type="button" className="primary-button" disabled={!canSave} onClick={onSave}>
        {label}
      </button>
      {showCancel && (
        <button type="button" className="text-button" onClick={onCancel}>
          Cancel
        </button>
      )}
    </div>
  );
  // Goals with nothing saved yet show their fields straight away (Dec 29, his call); once saved they fold into a line.
  const hasMacros = DAILY.some((f) => f.key !== "steps" && goals[f.key]);
  const hasSplit = SPLITS.some((s) => split[s.key].length > 0);
  const stepsVal = stepsDraft ?? (goals.steps ? String(goals.steps) : "");
  const macroVals: Record<string, string> = macroDraft ?? Object.fromEntries(DAILY.filter((f) => f.key !== "steps").map((f) => [f.key, goals[f.key] ? String(goals[f.key]) : ""]));
  const splitVals = splitDraft ?? split;
  const customForm = (slot: string) => {
    const e = edits[slot];
    if (!e) return null;
    const { goal, isNew } = e;
    return (
      <OwnGoalForm
        key={goal.id}
        start={goal}
        isNew={isNew}
        taken={[...custom.filter((x) => x.id !== goal.id).map((x) => x.name), ...(isStrengthGoal(goal) ? TAKEN : [])]}
        onSave={(g) => {
          patch({ custom: isNew ? [...custom, g] : custom.map((x) => (x.id === g.id ? g : x)) });
          closeEdit(slot);
        }}
        onCancel={() => closeEdit(slot)}
      />
    );
  };
  /** One section's own goals, each with its own form when open, then "Add your own goal" (Jan 2, his calls). */
  const ownList = (section: GoalSection | undefined) => {
    const slot = `new-${section ?? "daily"}`;
    return (
      <>
        {custom
          .filter((c) => c.section === section)
          .map((c) =>
            edits[c.id]
              ? customForm(c.id)
              : goalLine(
                  c.id,
                  c.name || "your goal",
                  <>
                    <b>{c.name || "Untitled goal"}</b>
                    {goalKind(c) === "options" ? (
                      <span> · {optionNames(c)}{c.count === "all" ? ", all of them" : ""}</span>
                    ) : goalKind(c) === "check" ? (
                      <span> · yes or no, each day</span>
                    ) : (
                      <span>{c.target ? ` · ${fmt(c.target)}${c.unit.trim() ? ` ${c.unit.trim()}` : ""}` : ""} a day</span>
                    )}
                  </>,
                  () => openEdit(c.id, { goal: { ...c }, isNew: false }),
                  () => patch({ custom: custom.filter((x) => x.id !== c.id) }),
                  // Jan 1 (his call): a strength goal can sit here inactive, and be turned on when they want it.
                  section === "strength" ? { on: !isOff(c.off, today), set: (on) => patch({ custom: custom.map((x) => (x.id === c.id ? { ...x, off: on ? undefined : today } : x)) }) } : undefined,
                ),
          )}
        {customForm(slot)}
        {!edits[slot] && (
          <button
            type="button"
            className={`text-button ${styles.start}`}
            onClick={() => openEdit(slot, { goal: { id: newRaceId(), name: "", unit: section === "strength" ? "reps" : "", kind: "track" as const, ...(section ? { section } : {}) }, isNew: true })}
          >
            Add your own goal
          </button>
        )}
      </>
    );
  };
  const numField = (label: string, unit: string, value: number | undefined, onChange: (v: number | undefined) => void) => (
    <label key={label}>
      <span>
        {label} <small>({unit})</small>
      </span>
      <input type="number" inputMode="decimal" min="0" value={value ?? ""} onChange={(e) => onChange(Number(e.target.value) > 0 ? Number(e.target.value) : undefined)} />
    </label>
  );

  const showCalendar = (day: string) => {
    setMonth(monthOf(day));
    switchTab("calendar");
    window.scrollTo({ top: 0 });
  };
  /** Jan 2 (his call): which of run, bike and swim the coming races already set, "for their FYI", and until when. */
  const raceSets = (step: "run" | "ride" | "swim") => {
    const races = store.races.filter((r) => coveredByRaces([r], today).includes(step)).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!races.length) return null;
    const names = races.map((r) => r.name.trim() || `your ${RACES[r.kind].label}`);
    const start = races.map((r) => raceSettingsOf(r, shared).start).sort()[0];
    const day = (d: string) => fromISO(d).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}) });
    return `Already set up by your race plan for ${listed(names)}, ${start > today ? `from ${day(start)} ` : ""}until ${day(races[races.length - 1].date)}.`;
  };
  const thisWeek = weekTotals(plan, mondayOf(today));
  const custom = store.custom ?? [];
  const dailyLine = [
    ...DAILY.filter((f) => goals[f.key]).map((f) => `${fmt(goals[f.key]!)} ${f.key === "steps" ? "steps" : f.unit === "kcal" ? "kcal" : `g ${f.label.toLowerCase()}`}`),
    ...custom.filter((c) => c.name.trim() && !c.section && (c.target || goalKind(c) === "check") && !isHomeMeal(c.name)).map((c) => (c.target ? `${c.name.trim()} ${fmt(c.target)}${c.unit.trim() ? ` ${c.unit.trim()}` : ""}` : c.name.trim())),
  ];
  // Jan 2 (his report: a cardio change "affects my calendar"): the weekly distances show above the calendar too.
  const weeklyLine = WEEKLY.filter((f) => goals[f.key]).map((f) => `${goals[f.key]!.toLocaleString("en-US", { maximumFractionDigits: 1 })} ${f.unit} ${f.label.toLowerCase()}`);
  const editCount = Object.keys(store.edits).length;
  const pickedDay: PlanDay | undefined = picked ? plan.day(picked) : undefined;
  const saving = planSave.status === "Saving…" || goalsSave.status === "Saving…";

  return (
    <div className={styles.page}>
      {preview && (
        <p className={styles.previewBar} role="note">
          <b>Preview: empty state.</b> This is how Goals looks for someone new. Nothing here is saved, and your own goals are untouched.{" "}
          <a
            href={(() => {
              const u = new URL(window.location.href);
              u.searchParams.delete("preview");
              return u.pathname + u.search + u.hash;
            })()}
          >
            Leave preview
          </a>
        </p>
      )}
      <SaveToast saving={saving} savedAt={Math.max(planSave.savedAt, goalsSave.savedAt)} />
      {/* Jan 1 (last list): the detail pages' tab buttons (small, framed), shared by Log a goal. */}
      <div className="range-switch page-tabs" role="tablist" aria-label="Goals views">
        <button type="button" role="tab" id="tab-setup" aria-selected={tab === "setup"} aria-controls="goals-setup" onClick={() => switchTab("setup")}>
          Setup
        </button>
        <button type="button" role="tab" id="tab-calendar" aria-selected={tab === "calendar"} aria-controls="goals-calendar" onClick={() => switchTab("calendar")}>
          Calendar
        </button>
      </div>
      {tab === "setup" && (
      <div id="goals-setup" role="tabpanel" aria-labelledby="tab-setup" className={styles.page}>
      <section className={styles.panel} aria-labelledby="race-title">
        <h2 id="race-title" className={styles.title}>
          Races
        </h2>
        {!store.races.length && !store.askedRace && (
          <div className={styles.ask}>
            <p className={styles.headline}>Are you training for a race?</p>
            <div className={styles.actionsLeft}>
              <button type="button" className="primary-button" onClick={addRace}>
                Yes, add a race
              </button>
              <button type="button" className="text-button" onClick={() => patch({ askedRace: true })}>
                No race for now
              </button>
            </div>
          </div>
        )}
        {!store.races.length && store.askedRace && (
          <div className={styles.actionsLeft}>
            <p className={styles.note}>No race planned. Your workout days fill the calendar.</p>
            <button type="button" className="text-button" onClick={addRace}>
              Add a race
            </button>
          </div>
        )}
        {store.races.length > 0 && (
          <>
            <ul className={styles.raceList}>
              {store.races.map((r) => {
                const role = plan.roles.find((x) => x.race.id === r.id);
                const roleNote =
                  role?.role === "main"
                    ? `${role.weeks} ${role.weeks === 1 ? "week" : "weeks"} of training${role.promoted ? ", planned as your main race since nothing comes after it" : ""}`
                    : role?.role === "tune-up"
                      ? "Tune-up: easier days before, recovery after"
                      : role?.role === "training"
                        ? "Training race: swaps in for that day's training"
                        : r.date < raceSettingsOf(r, shared).start
                          ? "Before the plan starts"
                          : "";
                const distance = RACES[r.kind].raceLine.match(/\(([^)]*)\)/)?.[1] ?? "";
                const when = fromISO(r.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
                const own = raceSettingsOf(r, shared);
                if (editingRace !== r.id)
                  return (
                    <li key={r.id} className={styles.raceRow} data-priority={r.priority} title={roleNote || undefined}>
                      <span className={styles.prio} aria-label={PRIORITY_LABEL[r.priority]}>
                        {r.priority}
                      </span>
                      <span className={styles.raceLine}>
                        <b>{r.name.trim() || RACES[r.kind].label}</b>
                        <span> · {distance}</span>
                        <span> · {when}</span>
                      </span>
                      <span className={styles.raceIcons}>
                        <IconAction kind="edit" label={`Edit ${raceTitle(r)}`} className={styles.iconAct} onClick={() => startRaceEdit(r)} />
                        <IconAction
                          kind="calendar"
                          label={`Show ${raceTitle(r)} on the calendar`}
                          className={styles.iconAct}
                          onClick={() => {
                            showCalendar(r.date);
                            setPicked(r.date);
                          }}
                        />
                        <IconAction
                          kind="remove"
                          label={`Remove ${raceTitle(r)}`}
                          className={styles.iconAct}
                          onClick={() => setStore((st) => (st ? { ...st, races: st.races.filter((x) => x.id !== r.id) } : st))}
                        />
                      </span>
                    </li>
                  );
                const f = { race: { ...r, ...own }, change: (p: Partial<RaceEntry> | { kind: RaceEntry["kind"] | "" }) => changeRace(r, p as Partial<RaceEntry>), className: styles.boxed };
                // A race set up before Jan 2 holds a week's totals; its boxes show the longest sessions those come to.
                const long = r.now ? longNow(r.kind, own.days, r.now) : {};
                const has = r.now?.longest ? long : { run: long.run && Math.round(long.run * 2) / 2, ride: long.ride && Math.round(long.ride), swim: long.swim && Math.round(long.swim / 50) * 50 };
                const look = r.date > own.start ? lookAt({ ...r, ...own }, today) : null;
                const first = look && look.weeks > 1 ? weekLine(look.first) : "";
                return (
                  <li key={r.id} className={styles.raceCard} data-priority={r.priority}>
                    <div className={styles.inputs}>
                      <RaceField {...f} field="kind" />
                      <label>
                        <span>Name</span>
                        <input type="text" value={r.name} placeholder="Optional" maxLength={60} onChange={(e) => setRace(r.id, { name: e.target.value })} />
                      </label>
                      <RaceField {...f} field="date" min={r.date && r.date < today ? r.date : today} />
                      <RaceField {...f} field="start" />
                      <RaceField {...f} field="priority" />
                      <RaceField {...f} field="goal" />
                    </div>
                    <div className={styles.raceAsk}>
                      <h3 className={styles.part}>{NOW_TITLE}</h3>
                      <p className={styles.note}>{NOW_LINE}</p>
                      <div className={styles.inputs}>
                        {nowAsk(r.kind).map((a) => (
                          <label key={a.key}>
                            <span>
                              {a.label} <small>({a.unit})</small>
                            </span>
                            <input type="number" inputMode="decimal" min="0" step="any" value={has[a.key] ?? ""} placeholder={a.hint} onChange={(e) => changeNow(r, a.key, e.target.value)} />
                          </label>
                        ))}
                      </div>
                    </div>
                    <div className={styles.raceAsk}>
                      <h3 className={styles.part}>How you&apos;ll train</h3>
                      <div className={styles.inputs}>
                        <RaceField {...f} field="level" />
                        <RaceField {...f} field="days" />
                        <RaceField {...f} field="longDay" />
                      </div>
                      {first && <p className={styles.note} aria-live="polite">This race&apos;s first full week adds up to {first}.</p>}
                    </div>
                    <div className={styles.raceFoot}>
                      <span className={styles.note}>{roleNote}</span>
                      <span className={styles.saveRow}>
                        <button
                          type="button"
                          className="primary-button"
                          onClick={() => {
                            setEditingRace(null);
                            setRaceSnap(null);
                          }}
                        >
                          {raceSnap?.id === r.id && raceSnap.prev ? "Save changes" : "Save race"}
                        </button>
                        <button type="button" className="text-button" onClick={cancelRaceEdit}>
                          Cancel
                        </button>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
            {/* Jan 2 (his call): "do mention somewhere that I will be able to see the details in the calendar tab." */}
            <p className={styles.note}>
              See each day&apos;s training in the{" "}
              <a
                href="#calendar"
                className={styles.noteLink}
                onClick={(e) => {
                  e.preventDefault();
                  showCalendar(plan.first && plan.first > today ? plan.first : today);
                }}
              >
                Calendar tab
              </a>
              .
            </p>
            <button type="button" className={`text-button ${styles.start}`} onClick={addRace} hidden={editingRace !== null}>
              Add another race
            </button>
            {plan.phases.length > 0 && (
              <ul className={styles.phases}>
                {plan.phases.map((p) => (
                  <li key={`${p.race}-${p.from}`} data-phase={p.phase}>
                    <b>{p.phase}</b> {short(p.from)} to {short(p.to)}
                    {plan.roles.filter((x) => x.role === "main").length > 1 ? ` · ${p.race}` : ""}
                  </li>
                ))}
              </ul>
            )}
            {plan.warnings.map((w) => (
              <p key={w} className={styles.warning} role="note">
                {w}
              </p>
            ))}
          </>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="weight-title">
        <h2 id="weight-title" className={styles.title}>
          Weight goal
        </h2>
        <div className={styles.goalCard}>
        {!editingWeight &&
          goalLine(
            "weight",
            "weight goal",
            <>
              {/* Jan 1 (second look): the saved weight is the one the goal started from, so it says so; the dashboard's
                  weigh-in shows the latest. */}
              <b>{savedCurrent ? `Started at ${fmt(savedCurrent)} lb` : "Starting weight not set"}</b>
              <span> → goal {fmt(weight.target!)} lb</span>
              <span> · by {fromISO(weight.date!).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
            </>,
            () => setWeightDraft({ ...weight }),
          )}
        {!editingWeight && savedPlan?.capped && savedPlan.safeDate && (
          <p className={styles.warning}>
            That pace is faster than a safe {Math.abs(Math.round(savedPlan.perWeek * 10) / 10)} lb a week, so the numbers below use the safe rate. You&apos;d get there around{" "}
            {fromISO(savedPlan.safeDate).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}.
          </p>
        )}
        {editingWeight && (
        <>
        <div className={styles.inputs}>
          {numField("Current weight", "lb", wv.current ?? healthWeight?.lb, (v) => editWeight({ current: v }))}
          {numField("Target weight", "lb", wv.target, (v) => editWeight({ target: v }))}
          <DateField className={styles.boxed} label="By" min={today} value={wv.date ?? ""} onChange={(d) => editWeight({ date: d })} onClear={() => editWeight({ date: undefined })} />
          <label>
            <span>Height</span>
            <span className={styles.pair}>
              <input
                type="number"
                inputMode="numeric"
                aria-label="Height, feet"
                placeholder="ft"
                value={wv.heightIn ? Math.floor(wv.heightIn / 12) : ""}
                onChange={(e) => {
                  const ft = Number(e.target.value);
                  const inch = wv.heightIn ? wv.heightIn % 12 : 0;
                  editWeight({ heightIn: ft > 0 ? ft * 12 + inch : undefined });
                }}
              />
              <input
                type="number"
                inputMode="numeric"
                aria-label="Height, inches"
                placeholder="in"
                value={wv.heightIn ? wv.heightIn % 12 : ""}
                onChange={(e) => {
                  const ft = wv.heightIn ? Math.floor(wv.heightIn / 12) : 0;
                  const inch = Math.min(11, Math.max(0, Number(e.target.value) || 0));
                  editWeight({ heightIn: ft ? ft * 12 + inch : undefined });
                }}
              />
            </span>
          </label>
          {numField("Age", "years", wv.age, (v) => editWeight({ age: v }))}
          <SelectField className={styles.boxed} label="Sex (for the estimate)" value={wv.sex ?? ""} onChange={(v) => editWeight({ sex: v as WeightGoal["sex"] })} options={[["male", "Male"], ["female", "Female"]]} />
          <SelectField className={styles.boxed} label="Activity" value={wv.activity ?? ""} onChange={(v) => editWeight({ activity: v as WeightGoal["activity"] })} options={ACTIVITY.map((a) => [a.key, a.label])} />
        </div>
        {body !== undefined && (
          <p className={styles.note}>
            {body && Object.keys(body).length
              ? `From Apple Health: ${[
                  body.weight ? `weight ${healthWeight!.lb} lb (${short(body.weight.date)})` : "no weight yet",
                  body.body_fat ? `body fat ${Math.round(body.body_fat.value * 10) / 10}% (${short(body.body_fat.date)})` : bodyWhole ? "no body fat yet" : "",
                  body.lean_mass ? `lean mass ${Math.round(body.lean_mass.value * 22.0462) / 10} lb (${short(body.lean_mass.date)})` : bodyWhole ? "no lean mass yet" : "",
                  body.bmi ? `BMI ${Math.round(body.bmi.value * 10) / 10} (${short(body.bmi.date)})` : bodyWhole ? "no BMI yet" : "",
                ].filter(Boolean).join(" · ")}.${wv.current && healthWeight && wv.current !== healthWeight.lb ? " You typed a different current weight, so that one is used." : ""}`
              : "Apple Health hasn't sent a weight yet, so type yours."}
          </p>
        )}
        {!wplan && (
          <p className={styles.note}>
            {leanKg ? "Fill in target weight, date, sex and activity to get daily calories and protein, carbs and fat. Height and age aren't needed, since your lean mass is known." : "Fill in all the fields to get daily calories and protein, carbs and fat."}
          </p>
        )}
        {wplan && (
          <div className={styles.suggest}>
            <p className={styles.headline}>Suggested each day: {fmt(wplan.kcal)} kcal · {wplan.protein} g protein · {wplan.carbs} g carbs · {wplan.fat} g fat</p>
            <p className={styles.note}>
              Resting burn {fmt(wplan.bmr)} kcal{wplan.method === "lean" ? " (from your lean mass)" : ""} × activity = about {fmt(wplan.maintenance)} kcal a day to stay the same.{" "}
              {Math.abs(wplan.perWeek) < 0.05
                ? "You're at your target, so the suggestion keeps you there."
                : `${wplan.perWeek < 0 ? "Losing" : "Gaining"} ${Math.abs(Math.round(wplan.perWeek * 10) / 10)} lb a week means about ${fmt(Math.abs(Math.round((wplan.perWeek * 3500) / 7)))} kcal ${wplan.perWeek < 0 ? "less" : "more"} a day.`}{" "}
              {wplan.method === "lean" ? "Protein is 1 g per lb of lean mass" : "Protein is 0.8 g per lb of your target weight"}, fat 0.3 g per lb of target weight, and carbs fill the rest.
            </p>
            {wplan.capped && wplan.safeDate && (
              <p className={styles.warning}>
                Reaching {wv.target} lb by {short(wv.date!)} needs {Math.abs(Math.round(wplan.wantedPerWeek * 10) / 10)} lb a week, faster than a safe{" "}
                {Math.abs(Math.round(wplan.perWeek * 10) / 10)} lb ({wplan.perWeek < 0 ? "1%" : "0.5%"} of your weight). At the safe rate you'd get there around{" "}
                {fromISO(wplan.safeDate).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}, and these numbers use that rate.
              </p>
            )}
            {wplan.floorHit && <p className={styles.warning}>Calories are held at {fmt(wplan.kcal)}, the lowest this will suggest.</p>}
          </div>
        )}
        <div className={styles.saveRow}>
          <button
            type="button"
            className="primary-button"
            disabled={weightDraft === null}
            onClick={() => {
              if (weightDraft) setWeight(weightDraft);
              setWeightDraft(null);
            }}
          >
            {weightSet ? "Save changes" : "Save weight goal"}
          </button>
          {weightDraft !== null && (
            <button type="button" className="text-button" onClick={() => setWeightDraft(null)}>
              Cancel
            </button>
          )}
        </div>
        </>
        )}
        {store.races.length > 0 && <p className={styles.note}>On long or hard training days, add about 50 to 75 g of carbs.</p>}
        <div className={styles.macroBox}>
          <p className={styles.headline}>
            Daily calories and macros{" "}
            <small className={styles.linkNote}>
              {savedPlan && goals.kcal === savedPlan.kcal && goals.protein === savedPlan.protein && goals.carbs === savedPlan.carbs && goals.fat === savedPlan.fat
                ? "· from your weight goal"
                : savedPlan
                  ? "· your own numbers (your weight goal suggests " + fmt(savedPlan.kcal) + " kcal)"
                  : ""}
            </small>
          </p>
          {macroDraft === null && hasMacros ? (
            goalLine(
              "macros",
              "daily calories and macros",
              DAILY.some((f) => f.key !== "steps" && goals[f.key]) ? (
                <b>{DAILY.filter((f) => f.key !== "steps").map((f) => (goals[f.key] ? `${fmt(goals[f.key]!)} ${f.unit === "kcal" ? "kcal" : `g ${f.label.toLowerCase()}`}` : `no ${f.label.toLowerCase()} goal`)).join(" · ")}</b>
              ) : (
                <span>No calorie or macro goals yet</span>
              ),
              () => setMacroDraft(Object.fromEntries(DAILY.filter((f) => f.key !== "steps").map((f) => [f.key, goals[f.key] ? String(goals[f.key]) : ""]))),
            )
          ) : (
            <>
              <div className={styles.inputs}>
                {DAILY.filter((f) => f.key !== "steps").map((f) => (
                  <label key={f.key}>
                    <span>
                      {f.label} <small>({f.unit})</small>
                    </span>
                    <input type="number" inputMode="numeric" min="0" value={macroVals[f.key] ?? ""} placeholder="No goal" onChange={(e) => setMacroDraft({ ...macroVals, [f.key]: e.target.value })} />
                  </label>
                ))}
              </div>
              {saveButtons(
                hasMacros ? "Save changes" : "Save",
                () => {
                  for (const f of DAILY.filter((x) => x.key !== "steps")) setDaily(f.key, macroVals[f.key] ?? "", f.max);
                  setMacroDraft(null);
                },
                () => setMacroDraft(null),
                hasMacros || Object.values(macroVals).some((v) => Number(v) > 0),
                hasMacros,
              )}
            </>
          )}
          <p className={styles.note}>{hasMacros ? "Saving your weight goal fills these in. Use the edit icon to set your own." : "Saving your weight goal fills these in, or type your own."}</p>
        </div>
        {/* Jan 2 (his call): Nutrition gets "Add your own goal" too; the goals show in the dashboard's Nutrition. */}
        <p className={styles.headline}>Your own nutrition goals</p>
        <div className={styles.customList}>{ownList("nutrition")}</div>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="daily-title">
        {/* Jan 2 (his call): "instead of say every day, say daily goals, just like on the dashboard". */}
        <h2 id="daily-title" className={styles.title}>
          Daily goals
        </h2>
        <div className={styles.customList}>
          {stepsDraft === null && goals.steps ? (
            goalLine("steps", "steps goal", <><b>{fmt(goals.steps)} steps</b><span> a day</span></>, () => setStepsDraft(String(goals.steps)))
          ) : (
            <div className={styles.editBox}>
              <div className={styles.inputs}>
                <label>
                  <span>
                    Daily steps
                  </span>
                  <input type="number" inputMode="numeric" min="0" value={stepsVal} placeholder="Like 10000" autoFocus={stepsDraft !== null} onChange={(e) => setStepsDraft(e.target.value)} />
                </label>
              </div>
              {saveButtons(
                goals.steps ? "Save changes" : "Save",
                () => {
                  setDaily("steps", stepsVal, 200000);
                  setStepsDraft(null);
                },
                () => setStepsDraft(null),
                !!goals.steps || Number(stepsVal) > 0,
                !!goals.steps,
              )}
            </div>
          )}
          {ownList(undefined)}
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="week-title">
        {/* Jan 2: named Cardio, like the dashboard section it fills ("so that it's matching the words", his call for Daily
            goals); it holds the weekly distances and, since his call that every section gets "Add your own goal", those. */}
        <h2 id="week-title" className={styles.title}>
          Cardio
        </h2>
        {coveredByRaces(store.races, today).length > 0 && <p className={styles.note}>While a race plan is on, its distance counts. Your own weekly distance counts in the other weeks.</p>}
        <div className={styles.customList}>
          {WEEKLY.map((f) => {
            const v = goals[f.key];
            const sets = raceSets(f.step);
            const row = (content: React.ReactNode) =>
              sets ? (
                <div key={f.key} className={styles.sportRow}>
                  <p className={styles.note}>
                    <b>{f.label}:</b> {sets}
                  </p>
                  {content}
                </div>
              ) : (
                content
              );
            if (weekDraft?.key !== f.key && v)
              return row(goalLine(f.key, `${f.label.toLowerCase()} goal`, <><b>{f.label}</b><span> · {v.toLocaleString("en-US", { maximumFractionDigits: 1 })} {f.unit} a week</span></>, () => setWeekDraft({ key: f.key, val: String(v) }), () => setDaily(f.key, "", f.max)));
            if (weekDraft?.key !== f.key)
              return row(
                <button key={f.key} type="button" className={`text-button ${styles.start}`} onClick={() => setWeekDraft({ key: f.key, val: "" })}>
                  Add a weekly {f.label.toLowerCase()} distance
                </button>,
              );
            const n = Number(weekDraft.val);
            return row(
              <div key={f.key} className={styles.editBox}>
                <div className={styles.inputs}>
                  <label>
                    <span>{f.label}: {f.field.toLowerCase()}</span>
                    <input type="number" inputMode="decimal" min="0" step="any" value={weekDraft.val} placeholder={f.hint} autoFocus onChange={(e) => setWeekDraft({ key: f.key, val: e.target.value })} />
                  </label>
                </div>
                {saveButtons(
                  v ? "Save changes" : "Save",
                  () => {
                    if (n > 0 && n <= f.max) setGoals((g) => ({ ...g, [f.key]: Math.round(n * 10) / 10 }));
                    setWeekDraft(null);
                  },
                  () => setWeekDraft(null),
                  n > 0 && n <= f.max,
                )}
              </div>,
            );
          })}
          {ownList("cardio")}
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="split-title">
        <h2 id="split-title" className={styles.title}>
          Strength
        </h2>
        <h3 className={styles.part}>Workout days</h3>
        {splitDraft === null && hasSplit ? (
          goalLine(
            "split",
            "workout days",
            <>
              {SPLITS.map((sp, i) => (
                <span key={sp.key}>
                  {i > 0 ? " · " : ""}
                  <b>{sp.label.replace(" day", "")}</b> {split[sp.key].length ? split[sp.key].map((d) => WEEKDAYS[d]).join(", ") : "none"}
                </span>
              ))}
            </>,
            () => setSplitDraft({ ...split }),
          )
        ) : (
        <div className={styles.editBox}>
        <p className={styles.note}>Pick the weekdays for each. They repeat every week on the calendar.</p>
        <div className={styles.splits}>
          {SPLITS.map((s) => (
            <div key={s.key} className={styles.splitRow} role="group" aria-label={s.label} data-split={s.key}>
              <span className={styles.splitName}>{s.label}</span>
              <div className={styles.dayToggles}>
                {WEEKDAYS.map((w, i) => (
                  <button key={w} type="button" aria-pressed={splitVals[s.key].includes(i)} className={styles.dayToggle} onClick={() => toggleDay(s.key, i)}>
                    {w}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        {saveButtons(
          hasSplit ? "Save changes" : "Save",
          () => {
            applySplit(splitVals);
            setSplitDraft(null);
          },
          () => setSplitDraft(null),
          hasSplit || SPLITS.some((s) => splitVals[s.key].length > 0),
          hasSplit,
        )}
        </div>
        )}
        {/* Jan 1 (his calls): the daily moves live here too, an inactive one with a way to turn it on, and "I should be able
            to add more goals under strength as well." */}
        <h3 className={styles.part}>Daily moves</h3>
        <div className={styles.customList}>
          {DAILY_MOVES.map((m) => {
            const v = goals[m.key];
            const active = !isOff(store.movesOff?.[m.key], today);
            const turn = (on: boolean) =>
              setStore((st) => {
                if (!st) return st;
                const { [m.key]: _, ...rest } = st.movesOff ?? {};
                return { ...st, movesOff: on ? rest : { ...rest, [m.key]: today } };
              });
            if (moveEdit?.key !== m.key)
              return goalLine(
                m.key,
                m.label,
                <><b>{m.label}</b><span>{v ? ` · ${v.toLocaleString("en-US")} ${m.unit} a day` : active ? " · no daily amount yet" : ""}</span></>,
                () => setMoveEdit({ key: m.key, val: v ? String(v) : String(m.suggest) }),
                undefined,
                { on: active, set: (on) => (on && !v ? setMoveEdit({ key: m.key, val: String(m.suggest) }) : turn(on)) },
              );
            const max = GOAL_FIELDS.find((f) => f.key === m.key)!.max;
            const n = m.unit === "min" ? Math.round(Number(moveEdit.val) * 10) / 10 : Math.round(Number(moveEdit.val));
            return (
              <div key={m.key} className={styles.editBox}>
                <div className={styles.inputs}>
                  <label>
                    <span>{m.label}: {m.unit === "min" ? "minutes" : "reps"} a day</span>
                    <input type="number" inputMode="decimal" min="0" step="any" value={moveEdit.val} autoFocus onChange={(e) => setMoveEdit({ key: m.key, val: e.target.value })} />
                  </label>
                </div>
                {saveButtons(
                  active ? "Save changes" : "Turn on",
                  () => {
                    setGoals((g) => ({ ...g, [m.key]: n }));
                    if (!active) turn(true);
                    setMoveEdit(null);
                  },
                  () => setMoveEdit(null),
                  n > 0 && n <= max,
                )}
              </div>
            );
          })}
          {ownList("strength")}
        </div>
      </section>

      </div>
      )}
      {tab === "calendar" && !hasAnyGoal && (
        <div id="goals-calendar" role="tabpanel" aria-labelledby="tab-calendar" className={styles.page}>
          <section className={`${styles.panel} ${styles.emptyCal}`} aria-labelledby="cal-empty-title">
            <h2 id="cal-empty-title" className={styles.title}>
              Calendar
            </h2>
            <p className={styles.headline}>Nothing on your calendar yet.</p>
            <p className={styles.note}>Finish your setup, like a race, workout days or a steps goal, and your plan shows up here day by day.</p>
            <button type="button" className={`primary-button ${styles.start}`} onClick={() => switchTab("setup")}>
              Go to Setup
            </button>
          </section>
        </div>
      )}
      {tab === "calendar" && hasAnyGoal && (
      <div id="goals-calendar" role="tabpanel" aria-labelledby="tab-calendar" className={styles.page}>
      <section className={styles.panel} aria-labelledby="cal-title">
        <h2 id="cal-title" className={styles.title}>
          Calendar
        </h2>
        {(dailyLine.length > 0 || weeklyLine.length > 0 || thisWeek.planned) && (
          <div className={styles.summary}>
            {dailyLine.length > 0 && <p className={styles.note}>Daily goals: {dailyLine.join(" · ")}</p>}
            {weeklyLine.length > 0 && <p className={styles.note}>Weekly goals{store.races.length ? ", in weeks without a race plan" : ""}: {weeklyLine.join(" · ")}</p>}
            {thisWeek.planned && <p className={styles.note}>This week&rsquo;s plan: {weekLine(thisWeek)}</p>}
          </div>
        )}
        <div className={styles.calBody}>
          <div className={styles.calMain}>
            <div className={styles.calHead}>
              <button type="button" className="icon-button" aria-label="Previous month" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
                ‹
              </button>
              <h3>{formatMonth(month)}</h3>
              <button type="button" className="icon-button" aria-label="Next month" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
                ›
              </button>
              <button type="button" className="text-button" onClick={() => setMonth(monthOf(today))}>
                Today
              </button>
            </div>

            <div className={styles.cal} role="grid" aria-label={`Your plan, ${formatMonth(month)}`} data-open={pickedDay ? true : undefined}>
              {WEEKDAYS.map((w) => (
                <div key={w} className={styles.dow} role="columnheader">
                  {w}
                </div>
              ))}
              <div className={`${styles.dow} ${styles.weekHead}`} role="columnheader">
                Week total
              </div>
              {monthWeeks(month).map((week) => {
                const tot = weekTotals(plan, week[0]);
                const bits = [
                  tot.run ? `${fmt(tot.run)} mi run` : "",
                  tot.ride ? `${fmt(tot.ride)} mi bike` : "",
                  tot.swim ? `${fmt(tot.swim)} m swim` : "",
                  tot.strength ? `${tot.strength} strength` : "",
                  tot.cardio ? `${tot.cardio} cardio` : "",
                ].filter(Boolean);
                return [
                  ...week.map((date) => {
                    const day = plan.day(date);
                    const inMonth = fromISO(date).getMonth() === month.month;
                    const training = day.sessions.filter((x) => x.sport !== "rest");
                    return (
                      <button
                        key={date}
                        type="button"
                        role="gridcell"
                        data-date={date}
                        className={styles.cell}
                        data-out={!inMonth || undefined}
                        data-today={date === today || undefined}
                        data-race={day.races.length > 0 || undefined}
                        data-picked={date === picked || undefined}
                        data-drop={drag?.over === date && drag.from !== date ? true : undefined}
                        aria-label={`${formatLong(date)}: ${day.sessions.map(sessionLine).join("; ") || "nothing planned"}${day.edited ? ", edited" : ""}`}
                        onClick={() => {
                          if (justDragged.current) return;
                          setPicked((p) => (p === date ? null : date));
                        }}
                      >
                        <span className={styles.num}>
                          {fromISO(date).getDate()}
                          {day.edited && <i className={styles.editedMark} aria-hidden="true" />}
                        </span>
                        {training.map((x, i) => (
                          <span
                            key={i}
                            className={styles.chip}
                            data-sport={x.sport}
                            data-clash={x.clash ? true : undefined}
                            data-dragging={drag?.from === date && drag.index === i && drag.active ? true : undefined}
                            onPointerDown={(e) => startDrag(e, date, i, chipText(x))}
                          >
                            {chipText(x)}
                          </span>
                        ))}
                        {!training.length && day.sessions.length > 0 && <span className={styles.rest}>{day.sessions[0].title}</span>}
                      </button>
                    );
                  }),
                  <div key={`w-${week[0]}`} className={styles.weekCell} role="gridcell" aria-label={`Week of ${short(week[0])}: ${bits.join(", ") || "nothing planned"}`}>
                    <span className={styles.weekLabel}>Week total</span>
                    {bits.length ? bits.map((b) => <span key={b}>{b}</span>) : <span className={styles.rest}>Nothing planned</span>}
                  </div>,
                ];
              })}
            </div>
            <p className={styles.note}>Tap a day to change it in the side panel. Drag an item to another day to move it; on a phone, hold it for a moment first.</p>
          </div>

          {pickedDay && !wide && (
            <aside className={styles.side} aria-label="Edit day">
              <DayEditor
                key={`${pickedDay.date}-${editorRev}`}
                day={pickedDay}
                daily={dailyLine}
                week={weekTotals(plan, mondayOf(pickedDay.date))}
                onSave={(list) => setEdit(pickedDay.date, list)}
                onReset={() => setEdit(pickedDay.date, null)}
                onMove={(to) => {
                  setStore((st) => {
                    if (!st) return st;
                    const edits = { ...st.edits };
                    const target = plan.day(to);
                    edits[to] = [...target.sessions.filter((x) => x.sport !== "rest"), ...pickedDay.sessions.filter((x) => x.sport !== "rest")].map(({ clash, ...x }) => x);
                    edits[pickedDay.date] = [{ sport: "rest", title: "Rest" }];
                    return { ...st, edits };
                  });
                  setPicked(to);
                  setMonth(monthOf(to));
                }}
                onClose={() => setPicked(null)}
              />
            </aside>
          )}
          {pickedDay &&
            wide &&
            createPortal(
              <aside className={styles.drawer} aria-label="Edit day">
              <DayEditor
                key={`${pickedDay.date}-${editorRev}`}
                day={pickedDay}
                daily={dailyLine}
                week={weekTotals(plan, mondayOf(pickedDay.date))}
                onSave={(list) => setEdit(pickedDay.date, list)}
                onReset={() => setEdit(pickedDay.date, null)}
                onMove={(to) => {
                  setStore((st) => {
                    if (!st) return st;
                    const edits = { ...st.edits };
                    const target = plan.day(to);
                    edits[to] = [...target.sessions.filter((x) => x.sport !== "rest"), ...pickedDay.sessions.filter((x) => x.sport !== "rest")].map(({ clash, ...x }) => x);
                    edits[pickedDay.date] = [{ sport: "rest", title: "Rest" }];
                    return { ...st, edits };
                  });
                  setPicked(to);
                  setMonth(monthOf(to));
                }}
                onClose={() => setPicked(null)}
              />
              </aside>,
              document.body,
            )}
        </div>

        {plan.clashes.length > 0 && (
          <div className={styles.clashBox} role="note" aria-labelledby="clash-title">
            <p id="clash-title" className={styles.headline}>
              {plan.clashes.length} workout {plan.clashes.length === 1 ? "day clashes" : "days clash"} with your race plan
            </p>
            <p className={styles.note}>Open a day to move or change it, or pick other weekdays under Workout days.</p>
            <ul className={styles.clashList}>
              {(showAllClashes ? plan.clashes : plan.clashes.slice(0, 5)).map((c) => (
                <li key={`${c.date}-${c.title}`}>
                  <span className={styles.clashDate}>{fromISO(c.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
                  <span className={styles.clashWhy}>
                    <b>{c.title}</b>: {c.why.charAt(0).toLowerCase() + c.why.slice(1)}
                  </span>
                  <button
                    type="button"
                    className="text-button"
                    aria-label={`Open ${formatLong(c.date)}`}
                    onClick={() => {
                      setMonth(monthOf(c.date));
                      setPicked(c.date);
                      document.getElementById("cal-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                  >
                    Open
                  </button>
                </li>
              ))}
            </ul>
            {plan.clashes.length > 5 && (
              <button type="button" className={`text-button ${styles.start}`} onClick={() => setShowAllClashes((v) => !v)}>
                {showAllClashes ? "Show fewer" : `Show all ${plan.clashes.length}`}
              </button>
            )}
          </div>
        )}
        {drag?.active && (
          <div className={styles.ghost} style={{ left: drag.x, top: drag.y }} aria-hidden="true">
            {drag.label}
          </div>
        )}

        {pending && (
          <div className={styles.movePrompt} role="dialog" aria-label="Move this item" data-drawer={drawerOpen || undefined}>
            <p className={styles.headline}>
              Move {pending.session.title} from {short(pending.from)} to {short(pending.to)}?
            </p>
            {pending.kind === "race" ? (
              <p className={styles.note}>This moves the race itself, and the plan rebuilds around the new date.</p>
            ) : pending.kind === "weekly" ? (
              <p className={styles.note}>
                Every week moves it from {DAY_NAMES[weekdayOf(pending.from)]} to {DAY_NAMES[weekdayOf(pending.to)]} in all weeks.
              </p>
            ) : (
              <p className={styles.note}>You added this one yourself, so it moves just this once.</p>
            )}
            <div className={styles.actionsLeft}>
              {pending.kind === "race" ? (
                <button type="button" className="primary-button" onClick={() => applyMove("race")}>
                  Move the race
                </button>
              ) : (
                <>
                  <button type="button" className="primary-button" onClick={() => applyMove("once")}>
                    Just this once
                  </button>
                  {pending.kind === "weekly" && (
                    <button type="button" className="text-button" onClick={() => applyMove("weekly")}>
                      Every week
                    </button>
                  )}
                </>
              )}
              <button type="button" className="text-button" onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        <div className={styles.actions}>
          {editCount > 0 && (
            <button type="button" className="text-button" onClick={() => patch({ edits: {} })}>
              Reset {editCount} edited {editCount === 1 ? "day" : "days"}
            </button>
          )}
        </div>
      </section>
      </div>
      )}
    </div>
  );
}

function weekLine(t: { run: number; ride: number; swim: number }) {
  const bits = [t.run ? `${fmt(t.run)} mi run` : "", t.ride ? `${fmt(t.ride)} mi bike` : "", t.swim ? `${fmt(t.swim)} m swim` : ""].filter(Boolean);
  return bits.join(" · ") || "rest";
}

function chipText(x: Session) {
  const n = x.distance ? ` ${x.distance.toLocaleString("en-US")} ${unitOf(x.sport)}` : x.minutes ? ` ${x.minutes} min` : "";
  return `${x.title}${n}`;
}

function DayEditor({
  day,
  daily,
  week,
  onSave,
  onReset,
  onMove,
  onClose,
}: {
  day: PlanDay;
  daily: string[];
  week: { run: number; ride: number; swim: number; planned: boolean };
  onSave: (list: Session[]) => void;
  onReset: () => void;
  onMove: (to: string) => void;
  onClose: () => void;
}) {
  const [list, setList] = useState<Session[]>(day.sessions.filter((x) => x.sport !== "rest").map(({ clash, ...x }) => x));
  const [moveTo, setMoveTo] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Beside the calendar on wide screens; below it on a phone, so bring it into view there.
    if (window.matchMedia("(max-width: 760px)").matches) box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  const commit = (next: Session[]) => {
    setList(next);
    onSave(next.length ? next : [{ sport: "rest", title: "Rest" }]);
  };
  const update = (i: number, patch: Partial<Session>) => commit(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <div ref={box} className={styles.editor} aria-label={`Edit ${formatLong(day.date)}`} role="group">
      <div className={styles.editorHead}>
        <h3>
          {formatLong(day.date)}
          {day.edited && <span className={styles.editedTag}>Edited</span>}
        </h3>
        <button type="button" className="text-button" onClick={onClose}>
          Done
        </button>
      </div>
      {daily.length > 0 && <p className={styles.note}>Goals: {daily.join(" · ")}</p>}
      {week.planned && <p className={styles.note}>That week&rsquo;s plan: {weekLine(week)}</p>}
      {day.sessions.filter((x) => x.clash).map((x, i) => (
        <p key={i} className={styles.warning}>
          {x.title}: {x.clash?.toLowerCase()}.
        </p>
      ))}
      {!list.length && <p className={styles.note}>Rest day. Add a session to train this day.</p>}
      {list.map((x, i) => (
        <div key={i} className={styles.session} data-sport={x.sport}>
          <SelectField
            className={styles.boxed}
            label="Type"
            value={x.sport}
            onChange={(v) => {
              const sport = v as Sport;
              // A new unit (miles vs meters) makes the old number wrong, so it is cleared.
              update(i, unitOf(sport) === unitOf(x.sport) ? { sport } : { sport, distance: undefined });
            }}
            options={SPORTS.filter((sp) => sp !== "rest").map((sp) => [sp, SPORT_LABEL[sp]])}
          />
          <label className={styles.wide}>
            <span>Workout</span>
            <input type="text" value={x.title} maxLength={80} onChange={(e) => update(i, { title: e.target.value })} />
          </label>
          {unitOf(x.sport) && (
            <label>
              <span>Distance ({unitOf(x.sport)})</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step={x.sport === "swim" ? "50" : "0.5"}
                value={x.distance ?? ""}
                onChange={(e) => update(i, { distance: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })}
              />
            </label>
          )}
          <label>
            <span>Minutes</span>
            <input
              type="number"
              inputMode="numeric"
              min="0"
              step="5"
              value={x.minutes ?? ""}
              onChange={(e) => update(i, { minutes: Number(e.target.value) > 0 ? Math.round(Number(e.target.value)) : undefined })}
            />
          </label>
          <label className={styles.full}>
            <span>Notes</span>
            <input type="text" value={x.note ?? ""} maxLength={300} onChange={(e) => update(i, { note: e.target.value || undefined })} />
          </label>
          {/* Remove is the shared trash icon, which asks before it deletes (his rules: edit and remove are icons; delete confirms). */}
          <IconAction kind="remove" label={`Remove ${x.title || "session"}`} className={styles.sessionRemove} onClick={() => commit(list.filter((_, j) => j !== i))} />
        </div>
      ))}
      <div className={styles.editorActions}>
        <button type="button" className="text-button" onClick={() => commit([...list, { sport: "run", title: "Easy run", distance: 3 }])}>
          Add session
        </button>
        {list.length > 0 && (
          <span className={styles.move}>
            <DateField className={styles.boxed} label="Move to" value={moveTo} onChange={setMoveTo} />
            <button type="button" className="text-button" disabled={!moveTo || moveTo === day.date} onClick={() => onMove(moveTo)}>
              Move
            </button>
          </span>
        )}
        {day.edited && (
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setList(day.generated.filter((x) => x.sport !== "rest").map(({ clash, ...x }) => x));
              onReset();
            }}
          >
            Reset to plan
          </button>
        )}
      </div>
      {day.edited && day.generated.length > 0 && (
        <p className={styles.note}>The plan had: {day.generated.map(sessionLine).join("; ")}.</p>
      )}
    </div>
  );
}
