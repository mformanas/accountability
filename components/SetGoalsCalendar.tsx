"use client";

// Set goals (Dec 29, his call): one page with a calendar. He answers whether he's training for a race; without one
// he only sets his daily steps and nutrition and which weekdays are leg, push, pull and cardio days. With races, the
// race planner (several races, A/B/C) fills the calendar too. Every day can be edited by hand.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  buildCalendar,
  defaultRaceDate,
  isoToday,
  LEVELS,
  loadRacePlan,
  minDays,
  mondayOf,
  newRaceId,
  PRIORITY_LABEL,
  RACE_ORDER,
  RACES,
  raceTitle,
  saveRacePlan,
  sessionLine,
  SPORT_LABEL,
  unitOf,
  weekTotals,
  weekdayOf,
  type PlanDay,
  type Priority,
  type RaceEntry,
  type SavedPlan,
  type CustomGoal,
  type Session,
  type Shared,
  type SplitDays,
  type Sport,
} from "@/lib/racePlan";
import { loadGoals, saveGoals, cleanGoals, type Goals, type GoalKey } from "@/lib/goals";
import { addDays, toISO, formatLong, fromISO, monthOf, shiftMonth, formatMonth, type Month } from "@/lib/dates";
import { InkLoader } from "@/components/InkLoader";
import { api } from "@/lib/api";
import { ACTIVITY, weightPlan, type WeightGoal } from "@/lib/weightGoal";
import styles from "./SetGoalsCalendar.module.css";

const SPORTS: Sport[] = ["run", "bike", "swim", "brick", "cardio", "strength", "race"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SPLIT_OF_TITLE: Record<string, keyof SplitDays> = { "Leg day": "legs", "Push day": "push", "Pull day": "pull", "Cardio day": "cardio" };
const strip = ({ clash, ...x }: Session): Session => x; // eslint-disable-line @typescript-eslint/no-unused-vars
const short = (iso: string) => fromISO(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const fmt = (n: number) => n.toLocaleString("en-US");

const DAILY: { key: GoalKey; label: string; unit: string; max: number }[] = [
  { key: "steps", label: "Steps", unit: "steps", max: 200000 },
  { key: "kcal", label: "Calories", unit: "kcal", max: 20000 },
  { key: "protein", label: "Protein", unit: "g", max: 1000 },
  { key: "carbs", label: "Carbs", unit: "g", max: 2000 },
  { key: "fat", label: "Fat", unit: "g", max: 1000 },
];
const SPLITS: { key: keyof SplitDays; label: string }[] = [
  { key: "legs", label: "Leg day" },
  { key: "push", label: "Push day" },
  { key: "pull", label: "Pull day" },
  { key: "cardio", label: "Cardio day" },
];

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

/** Saves a moment after the last change. */
function useAutosave<T>(value: T | null, save: (v: T) => Promise<void>) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (value === null) return;
    if (first.current) {
      first.current = false;
      return;
    }
    setStatus("Saving…");
    const t = setTimeout(() => {
      save(value).then(
        () => {
          setStatus("Saved");
          setError(null);
        },
        (e) => {
          setStatus("");
          setError((e as Error).message);
        },
      );
    }, 900);
    return () => clearTimeout(t);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return { status, error };
}

export function SetGoalsCalendar() {
  const [store, setStore] = useState<SavedPlan | null>(null);
  const [goals, setGoals] = useState<Goals | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [month, setMonth] = useState<Month>(monthOf(isoToday()));
  const [picked, setPicked] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  // Saved races show as one line; the one being edited shows its fields.
  const [editingRace, setEditingRace] = useState<string | null>(null);
  const [showAllClashes, setShowAllClashes] = useState(false);
  // Two tabs (Dec 29, his call): Setup (races, weight, daily goals, workout days) and Calendar. The address keeps the
  // tab (#setup or #calendar); otherwise the calendar opens first once a race or workout day exists.
  const [tab, setTab] = useState<"setup" | "calendar" | null>(null);
  const switchTab = (t: "setup" | "calendar") => {
    setTab(t);
    if (t === "setup") setPicked(null);
    history.replaceState(null, "", `#${t}`);
  };
  // Latest body numbers that Health Sync sent from Apple Health (weight and lean mass in kg, body fat in %).
  const [body, setBody] = useState<Partial<Record<"weight" | "body_fat" | "bmi" | "lean_mass", { value: number; date: string }>> | null | undefined>(undefined);
  useEffect(() => {
    const to = isoToday();
    api.healthRows(addDays(to, -365), to).then(
      (h) => {
        const out: Partial<Record<"weight" | "body_fat" | "bmi" | "lean_mass", { value: number; date: string }>> = {};
        for (const key of ["weight", "body_fat", "bmi", "lean_mass"] as const) {
          const rows = h.daily.filter((r) => r.metric === key && Number(r.value) > 0).sort((a, b) => (a.date < b.date ? 1 : -1));
          if (rows[0]) out[key] = { value: Number(rows[0].value), date: rows[0].date };
        }
        setBody(out);
      },
      () => setBody(null),
    );
  }, []);
  const healthWeight = body?.weight ? { lb: Math.round(body.weight.value * 2.20462 * 10) / 10, date: body.weight.date } : body === undefined ? undefined : null;
  // Dragging an item to another day: where it came from, where the pointer is, and the question after the drop.
  const [drag, setDrag] = useState<{ from: string; index: number; label: string; active: boolean; x: number; y: number; over?: string } | null>(null);
  const [pending, setPending] = useState<{ from: string; to: string; index: number; session: Session; kind: "once" | "weekly" | "race" } | null>(null);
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
    return () => {
      b.paddingRight = "";
    };
  }, [drawerOpen]);

  useEffect(() => {
    Promise.all([loadRacePlan(), loadGoals()]).then(
      ([p, g]) => {
        setGoals(g.goals);
        setDrafts(Object.fromEntries(DAILY.filter((f) => g.goals[f.key]).map((f) => [f.key, String(g.goals[f.key])])));
        setStore({ ...p, split: p.split ?? splitFromGoals(g.goals) });
      },
      () => {
        setGoals({});
        setStore({ shared: { start: isoToday(), days: 4, level: "some", longDay: 6 }, races: [], edits: {}, split: { legs: [], push: [], pull: [], cardio: [] } });
      },
    );
  }, []);

  const planSave = useAutosave(store, saveRacePlan);
  // His weekly leg, push and pull counts follow the days he picks.
  const goalsSave = useAutosave(goals, (g) => saveGoals(g));

  const plan = useMemo(() => (store ? buildCalendar(store, store.split) : null), [store]);

  if (!store || !goals || !plan) return <InkLoader label="Loading your goals" />;

  const split = store.split ?? { legs: [], push: [], pull: [], cardio: [] };
  if (tab === null) {
    const hash = typeof window !== "undefined" ? window.location.hash.slice(1) : "";
    const hasPlan = store.races.length > 0 || Object.values(split).some((d) => d.length > 0);
    setTab(hash === "setup" || hash === "calendar" ? hash : hasPlan ? "calendar" : "setup");
  }
  const today = isoToday();
  const shared = store.shared;
  const anyTri = store.races.some((r) => RACES[r.kind].tri);

  const patch = (p: Partial<SavedPlan>) => setStore((st) => (st ? { ...st, ...p } : st));
  const setShared = (p: Partial<Shared>) =>
    setStore((st) => {
      if (!st) return st;
      const next = { ...st.shared, ...p };
      next.days = Math.min(6, Math.max(st.races.some((r) => RACES[r.kind].tri) ? 4 : 3, next.days));
      return { ...st, shared: next };
    });
  const setRace = (id: string, p: Partial<RaceEntry>) =>
    setStore((st) => {
      if (!st) return st;
      const races = st.races.map((r) => (r.id === id ? { ...r, ...p } : r));
      const days = races.some((r) => RACES[r.kind].tri) ? Math.max(4, st.shared.days) : st.shared.days;
      return { ...st, races, shared: { ...st.shared, days } };
    });
  const addRace = () => {
    const priority: Priority = store.races.some((r) => r.priority === "A") ? "B" : "A";
    const last = [...store.races].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const date = last ? addDays(last.date, 7 * 8) : defaultRaceDate();
    const id = newRaceId();
    setStore((st) => (st ? { ...st, askedRace: true, races: [...st.races, { id, kind: "half", name: "", date, goal: "finish", priority }] } : st));
    setEditingRace(id);
  };
  const toggleDay = (key: keyof SplitDays, wd: number) => {
    const cur = split[key];
    const nextSplit = { ...split, [key]: cur.includes(wd) ? cur.filter((d) => d !== wd) : [...cur, wd].sort() };
    patch({ split: nextSplit });
    setGoals((g) => cleanGoals({ ...g, legsWeek: nextSplit.legs.length, pushWeek: nextSplit.push.length, pullWeek: nextSplit.pull.length }));
  };
  const setDaily = (key: GoalKey, raw: string, max: number) => {
    setDrafts((d) => ({ ...d, [key]: raw }));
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
  const currentLb = weight.current ?? healthWeight?.lb;
  const leanKg = leanOf(currentLb);
  const wplan = weightPlan({ ...weight, current: currentLb }, today, leanKg);
  /** Changing the weight goal fills the daily calories and macros with the new suggestion; he can type over them. */
  const setWeight = (p: Partial<WeightGoal>) => {
    const next = { ...weight, ...p };
    setStore((st) => (st ? { ...st, weight: next } : st));
    const cur = next.current ?? healthWeight?.lb;
    const sug = weightPlan({ ...next, current: cur }, today, leanOf(cur));
    if (sug) {
      const vals = { kcal: sug.kcal, protein: sug.protein, carbs: sug.carbs, fat: sug.fat };
      setGoals((g) => ({ ...g, ...vals }));
      setDrafts((d) => ({ ...d, ...Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, String(v)])) }));
    }
  };
  const numField = (label: string, unit: string, value: number | undefined, onChange: (v: number | undefined) => void) => (
    <label key={label}>
      <span>
        {label} <small>({unit})</small>
      </span>
      <input type="number" inputMode="decimal" min="0" value={value ?? ""} onChange={(e) => onChange(Number(e.target.value) > 0 ? Number(e.target.value) : undefined)} />
    </label>
  );

  const thisWeek = weekTotals(plan, mondayOf(today));
  const custom = store.custom ?? [];
  const setCustom = (id: string, p: Partial<CustomGoal>) => patch({ custom: custom.map((c) => (c.id === id ? { ...c, ...p } : c)) });
  const dailyLine = [
    ...DAILY.filter((f) => goals[f.key]).map((f) => `${fmt(goals[f.key]!)} ${f.key === "steps" ? "steps" : f.unit === "kcal" ? "kcal" : `g ${f.label.toLowerCase()}`}`),
    ...custom.filter((c) => c.name.trim() && c.target).map((c) => `${c.name.trim()} ${fmt(c.target!)}${c.unit.trim() ? ` ${c.unit.trim()}` : ""}`),
  ];
  const editCount = Object.keys(store.edits).length;
  const pickedDay: PlanDay | undefined = picked ? plan.day(picked) : undefined;
  const status = planSave.error || goalsSave.error ? null : planSave.status === "Saving…" || goalsSave.status === "Saving…" ? "Saving…" : planSave.status || goalsSave.status;

  return (
    <div className={styles.page}>
      <div className={styles.tabs} role="tablist" aria-label="Goals views">
        <button type="button" role="tab" id="tab-setup" aria-selected={tab === "setup"} aria-controls="goals-setup" className={styles.tab} onClick={() => switchTab("setup")}>
          Setup
        </button>
        <button type="button" role="tab" id="tab-calendar" aria-selected={tab === "calendar"} aria-controls="goals-calendar" className={styles.tab} onClick={() => switchTab("calendar")}>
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
                        : r.date < shared.start
                          ? "Before the plan starts"
                          : "";
                const distance = RACES[r.kind].raceLine.match(/\(([^)]*)\)/)?.[1] ?? "";
                const when = fromISO(r.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
                const removing = confirmRemove === r.id;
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
                        <button type="button" className={styles.iconBtn} data-kind="edit" aria-label={`Edit ${raceTitle(r)}`} title="Edit" onClick={() => setEditingRace(r.id)}>
                          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></svg>
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          data-kind="calendar"
                          aria-label={`Show ${raceTitle(r)} on the calendar`}
                          title="Show on calendar"
                          onClick={() => {
                            setMonth(monthOf(r.date));
                            switchTab("calendar");
                            setPicked(r.date);
                            window.scrollTo({ top: 0 });
                          }}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /><circle cx="15.5" cy="15" r="1.6" /></svg>
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          data-kind="remove"
                          data-danger={removing || undefined}
                          aria-label={removing ? `Tap again to remove ${raceTitle(r)}` : `Remove ${raceTitle(r)}`}
                          title={removing ? "Tap again to remove" : "Remove"}
                          onClick={() => {
                            if (!removing) return setConfirmRemove(r.id);
                            setConfirmRemove(null);
                            setStore((st) => (st ? { ...st, races: st.races.filter((x) => x.id !== r.id) } : st));
                          }}
                          onBlur={() => setConfirmRemove(null)}
                        >
                          {removing ? (
                            <span className={styles.iconText}>Remove?</span>
                          ) : (
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>
                          )}
                        </button>
                      </span>
                    </li>
                  );
                return (
                  <li key={r.id} className={styles.raceCard} data-priority={r.priority}>
                    <div className={styles.inputs}>
                      <label>
                        <span>Race</span>
                        <select value={r.kind} onChange={(e) => setRace(r.id, { kind: e.target.value as RaceEntry["kind"] })}>
                          {RACE_ORDER.map((k) => (
                            <option key={k} value={k}>
                              {RACES[k].label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>Name</span>
                        <input type="text" value={r.name} placeholder="Optional" maxLength={60} onChange={(e) => setRace(r.id, { name: e.target.value })} />
                      </label>
                      <label>
                        <span>Race day</span>
                        <input type="date" value={r.date} onChange={(e) => e.target.value && setRace(r.id, { date: e.target.value })} />
                      </label>
                      <label>
                        <span>Priority</span>
                        <select value={r.priority} onChange={(e) => setRace(r.id, { priority: e.target.value as Priority })}>
                          {(["A", "B", "C"] as Priority[]).map((p) => (
                            <option key={p} value={p}>
                              {PRIORITY_LABEL[p]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>Goal</span>
                        <select value={r.goal} onChange={(e) => setRace(r.id, { goal: e.target.value as RaceEntry["goal"] })}>
                          <option value="finish">Finish feeling good</option>
                          <option value="time">Chase a time</option>
                        </select>
                      </label>
                    </div>
                    <div className={styles.raceFoot}>
                      <span className={styles.note}>{roleNote}</span>
                      <button type="button" className="primary-button" onClick={() => setEditingRace(null)}>
                        Done
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <button type="button" className={`text-button ${styles.start}`} onClick={addRace}>
              Add another race
            </button>
            <div className={styles.inputs}>
              <label>
                <span>Plan starts</span>
                <input type="date" value={shared.start} onChange={(e) => e.target.value && setShared({ start: e.target.value })} />
              </label>
              <label>
                <span>Run, bike, swim days a week</span>
                <select value={shared.days} onChange={(e) => setShared({ days: Number(e.target.value) })}>
                  {[3, 4, 5, 6]
                    .filter((n) => n >= (anyTri ? minDays("sprint") : 3))
                    .map((n) => (
                      <option key={n} value={n}>
                        {n} days
                      </option>
                    ))}
                </select>
              </label>
              <label>
                <span>Level</span>
                <select value={shared.level} onChange={(e) => setShared({ level: e.target.value as Shared["level"] })}>
                  {LEVELS.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Long day</span>
                <select value={shared.longDay} onChange={(e) => setShared({ longDay: Number(e.target.value) })}>
                  {WEEKDAY_NAMES.map((n, i) => (
                    <option key={n} value={i}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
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
        <div className={styles.inputs}>
          {numField("Current weight", "lb", weight.current ?? healthWeight?.lb, (v) => setWeight({ current: v }))}
          {numField("Target weight", "lb", weight.target, (v) => setWeight({ target: v }))}
          <label>
            <span>By</span>
            <input type="date" value={weight.date ?? ""} min={today} onChange={(e) => setWeight({ date: e.target.value || undefined })} />
          </label>
          <label>
            <span>Height</span>
            <span className={styles.pair}>
              <input
                type="number"
                inputMode="numeric"
                aria-label="Height, feet"
                placeholder="ft"
                value={weight.heightIn ? Math.floor(weight.heightIn / 12) : ""}
                onChange={(e) => {
                  const ft = Number(e.target.value);
                  const inch = weight.heightIn ? weight.heightIn % 12 : 0;
                  setWeight({ heightIn: ft > 0 ? ft * 12 + inch : undefined });
                }}
              />
              <input
                type="number"
                inputMode="numeric"
                aria-label="Height, inches"
                placeholder="in"
                value={weight.heightIn ? weight.heightIn % 12 : ""}
                onChange={(e) => {
                  const ft = weight.heightIn ? Math.floor(weight.heightIn / 12) : 0;
                  const inch = Math.min(11, Math.max(0, Number(e.target.value) || 0));
                  setWeight({ heightIn: ft ? ft * 12 + inch : undefined });
                }}
              />
            </span>
          </label>
          {numField("Age", "years", weight.age, (v) => setWeight({ age: v }))}
          <label>
            <span>Sex (for the estimate)</span>
            <select value={weight.sex ?? ""} onChange={(e) => setWeight({ sex: (e.target.value || undefined) as WeightGoal["sex"] })}>
              <option value="">Pick one</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </label>
          <label>
            <span>Activity</span>
            <select value={weight.activity ?? ""} onChange={(e) => setWeight({ activity: (e.target.value || undefined) as WeightGoal["activity"] })}>
              <option value="">Pick one</option>
              {ACTIVITY.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {body !== undefined && (
          <p className={styles.note}>
            {body && Object.keys(body).length
              ? `From Apple Health: ${[
                  body.weight ? `weight ${healthWeight!.lb} lb (${short(body.weight.date)})` : "no weight yet",
                  body.body_fat ? `body fat ${Math.round(body.body_fat.value * 10) / 10}% (${short(body.body_fat.date)})` : "no body fat yet",
                  body.lean_mass ? `lean mass ${Math.round(body.lean_mass.value * 22.0462) / 10} lb (${short(body.lean_mass.date)})` : "no lean mass yet",
                  body.bmi ? `BMI ${Math.round(body.bmi.value * 10) / 10} (${short(body.bmi.date)})` : "no BMI yet",
                ].join(" · ")}.${weight.current && healthWeight && weight.current !== healthWeight.lb ? " You typed a different current weight, so that one is used." : ""}`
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
                Reaching {weight.target} lb by {short(weight.date!)} needs {Math.abs(Math.round(wplan.wantedPerWeek * 10) / 10)} lb a week, faster than a safe{" "}
                {Math.abs(Math.round(wplan.perWeek * 10) / 10)} lb ({wplan.perWeek < 0 ? "1%" : "0.5%"} of your weight). At the safe rate you'd get there around{" "}
                {fromISO(wplan.safeDate).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}, and these numbers use that rate.
              </p>
            )}
            {wplan.floorHit && <p className={styles.warning}>Calories are held at {fmt(wplan.kcal)}, the lowest this will suggest.</p>}
            {store.races.length > 0 && <p className={styles.note}>On long or hard training days, add about 50 to 75 g of carbs.</p>}

          </div>
        )}
        <div className={styles.macroBox}>
          <p className={styles.headline}>Daily calories and macros</p>
          <div className={styles.inputs}>
            {DAILY.filter((f) => f.key !== "steps").map((f) => (
              <label key={f.key}>
                <span>
                  {f.label} <small>({f.unit})</small>
                </span>
                <input type="number" inputMode="numeric" min="0" value={drafts[f.key] ?? ""} placeholder="No goal" onChange={(e) => setDaily(f.key, e.target.value, f.max)} />
              </label>
            ))}
          </div>
          <p className={styles.note}>These follow your weight goal as you change it. Type over any of them to set your own.</p>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="daily-title">
        <h2 id="daily-title" className={styles.title}>
          Every day
        </h2>
        <div className={styles.inputs}>
          {DAILY.filter((f) => f.key === "steps").map((f) => (
            <label key={f.key}>
              <span>
                {f.label} <small>({f.unit})</small>
              </span>
              <input type="number" inputMode="numeric" min="0" value={drafts[f.key] ?? ""} placeholder="No goal" onChange={(e) => setDaily(f.key, e.target.value, f.max)} />
            </label>
          ))}
        </div>
        <div className={styles.customList}>
          {custom.map((c) => (
            <div key={c.id} className={styles.customRow} role="group" aria-label={c.name || "Your goal"}>
              <label>
                <span>Goal</span>
                <input type="text" value={c.name} placeholder="Like Water or Read" maxLength={40} onChange={(e) => setCustom(c.id, { name: e.target.value })} />
              </label>
              <label>
                <span>Target</span>
                <input type="number" inputMode="decimal" min="0" value={c.target ?? ""} onChange={(e) => setCustom(c.id, { target: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })} />
              </label>
              <label>
                <span>Unit</span>
                <input type="text" value={c.unit} placeholder="L, min, pages" maxLength={16} onChange={(e) => setCustom(c.id, { unit: e.target.value })} />
              </label>
              <button
                type="button"
                className={styles.iconBtn}
                data-kind="remove"
                aria-label={`Remove ${c.name || "this goal"}`}
                title="Remove"
                onClick={() => patch({ custom: custom.filter((x) => x.id !== c.id) })}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>
              </button>
            </div>
          ))}
          <button type="button" className={`text-button ${styles.start}`} onClick={() => patch({ custom: [...custom, { id: newRaceId(), name: "", unit: "" }] })}>
            Add your own goal
          </button>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="split-title">
        <h2 id="split-title" className={styles.title}>
          Workout days
        </h2>
        <p className={styles.note}>Pick the weekdays for each. They repeat every week on the calendar.</p>
        <div className={styles.splits}>
          {SPLITS.map((s) => (
            <div key={s.key} className={styles.splitRow} role="group" aria-label={s.label} data-split={s.key}>
              <span className={styles.splitName}>{s.label}</span>
              <div className={styles.dayToggles}>
                {WEEKDAYS.map((w, i) => (
                  <button key={w} type="button" aria-pressed={split[s.key].includes(i)} className={styles.dayToggle} onClick={() => toggleDay(s.key, i)}>
                    {w}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      </div>
      )}
      {tab === "calendar" && (
      <div id="goals-calendar" role="tabpanel" aria-labelledby="tab-calendar" className={styles.page}>
      <section className={styles.panel} aria-labelledby="cal-title">
        <h2 id="cal-title" className={styles.title}>
          Calendar
        </h2>
        {(dailyLine.length > 0 || thisWeek.planned) && (
          <div className={styles.summary}>
            {dailyLine.length > 0 && <p className={styles.note}>Every day: {dailyLine.join(" · ")}</p>}
            {thisWeek.planned && <p className={styles.note}>This week&rsquo;s plan: {weekLine(thisWeek)}</p>}
          </div>
        )}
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
                Week
              </div>
              {monthWeeks(month).map((week) => {
                const tot = weekTotals(plan, week[0]);
                const bits = [
                  tot.run ? `${fmt(tot.run)} mi run` : "",
                  tot.ride ? `${fmt(tot.ride)} mi bike` : "",
                  tot.swim ? `${fmt(tot.swim)} yd swim` : "",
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
                    <span className={styles.weekLabel}>Week</span>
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
                Every week moves it from {WEEKDAY_NAMES[weekdayOf(pending.from)]} to {WEEKDAY_NAMES[weekdayOf(pending.to)]} in all weeks.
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
          <span role="status" className="quick-note">
            {status}
          </span>
          {(planSave.error || goalsSave.error) && (
            <span role="alert" className="error">
              {planSave.error || goalsSave.error}
            </span>
          )}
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
  const bits = [t.run ? `${fmt(t.run)} mi run` : "", t.ride ? `${fmt(t.ride)} mi bike` : "", t.swim ? `${fmt(t.swim)} yd swim` : ""].filter(Boolean);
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
          <label>
            <span>Type</span>
            <select
              value={x.sport}
              onChange={(e) => {
                const sport = e.target.value as Sport;
                // A new unit (miles vs yards) makes the old number wrong, so it is cleared.
                update(i, unitOf(sport) === unitOf(x.sport) ? { sport } : { sport, distance: undefined });
              }}
            >
              {SPORTS.filter((sp) => sp !== "rest").map((sp) => (
                <option key={sp} value={sp}>
                  {SPORT_LABEL[sp]}
                </option>
              ))}
            </select>
          </label>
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
          <button type="button" className="text-button" onClick={() => commit(list.filter((_, j) => j !== i))}>
            Delete session
          </button>
        </div>
      ))}
      <div className={styles.editorActions}>
        <button type="button" className="text-button" onClick={() => commit([...list, { sport: "run", title: "Easy run", distance: 3 }])}>
          Add session
        </button>
        {list.length > 0 && (
          <span className={styles.move}>
            <label>
              <span>Move to</span>
              <input type="date" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} />
            </label>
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
