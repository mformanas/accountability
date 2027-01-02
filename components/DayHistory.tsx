"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { fromISO } from "@/lib/dates";
import { allOptions, bitOf, liveOptions, optionsIn, type GoalOption } from "@/lib/goalOptions";
import { timeOf, type LogEntry } from "@/lib/quickLog";
import { isStepsCategory, type Category, type CheckIn } from "@/lib/store/types";
import type { WeightEntry } from "@/lib/weight";
import { workoutApi } from "@/lib/workoutApi";
import { describeItem, getExercise, LOOSE_NAME, setsOf, type WorkoutItem, type WorkoutLog } from "@/lib/workouts";
import { IconAction } from "./workout/IconAction";
import { SidePanel } from "./workout/DetailPanel";
import s from "./QuickLogPage.module.css";

/** The options goals on the checklist, by item id: the name they show under and their options (Jan 1). */
export type OptionSet = { name: string; meal: boolean; kind?: string; options?: GoalOption[] };
export type OptionSets = Record<string, OptionSet>;
/**
 * Dec 31 (his call): "In the log today, there should be a date picker and I should be able to go back and see my
 * history and edit it or log something in the past as well." Everything saved for the picked day, each with Edit and
 * Remove. Edits go to the same store the dashboard and detail pages read, so they show there for that day.
 */
type FieldSpec = { k: string; label: string; unit?: string; value: string; text?: boolean; choice?: string[] };
export type LogTab = "daily" | "meal" | "cardio" | "strength";
type Item = {
  key: string;
  tab: LogTab;
  time?: string;
  label: string;
  detail: string;
  /** Dec 31 (his call): a gym workout reads as each exercise with its sets on their own lines, "clean view", no table. */
  exercises?: { name: string; sets: string[][]; note?: string }[];
  /** Dec 31 (his call): the workout's quick note (strength, run, ride, swim). */
  note?: string;
  fields?: FieldSpec[];
  save?: (v: Record<string, string>) => Promise<unknown> | void;
  open?: () => void;
  remove?: () => Promise<unknown> | void;
};

const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-US");
const isSport = (i: WorkoutItem) => !!getExercise(i.exerciseId)?.sport;
const nameOf = (id: string) => getExercise(id)?.name ?? id;

/** The unit a checklist amount is kept in: his own goal's unit, else grams for protein, carbs and fat, kcal for calories. */
function foodUnit(name: string) {
  return /calorie/i.test(name) ? "kcal" : /protein|carb|fat/i.test(name) ? "g" : "";
}

export function DayHistory({
  day,
  today,
  tab,
  cats,
  entries,
  workoutCat,
  rev,
  say,
  onEditWorkout,
  editKey,
  onEditKeyUsed,
  units,
  optionSets,
  ownTabs = {},
  ownOnly,
}: {
  day: string;
  today: string;
  tab: LogTab;
  cats: Category[];
  entries: LogEntry[];
  workoutCat?: Category;
  rev: number;
  say: (msg: string) => void;
  onEditWorkout: (log: WorkoutLog) => void;
  /** An entry to open for editing once the day has loaded (from a detail page's edit icon). */
  editKey?: string | null;
  onEditKeyUsed?: () => void;
  /** His own tracked goals' units by goal name in lower case, so "Read 12" reads "12 pages". */
  units?: Record<string, string>;
  /** The item home meals are kept on. */
  optionSets?: OptionSets;
  /** Their own goals' tabs by name in lower case (Jan 2: an own goal added under Strength, Cardio or Nutrition is logged on
   *  that tab, and what was logged for it sits there too). */
  ownTabs?: Record<string, LogTab>;
  /** Only their own goals' entries on this tab, with no day totals (the real page's Meal tab, Jan 2). */
  ownOnly?: boolean;
}) {
  const [checks, setChecks] = useState<CheckIn[]>([]);
  const [weight, setWeight] = useState<WeightEntry | undefined>();
  const [logs, setLogs] = useState<WorkoutLog[]>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [start, setStart] = useState<Record<string, string>>({});
  const [warn, setWarn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const [loadedFor, setLoadedFor] = useState("");
  useEffect(() => {
    let live = true;
    setEditing(null);
    Promise.all([
      api.checkIns(day, day).catch(() => [] as CheckIn[]),
      api.weights(day, day).catch(() => [] as WeightEntry[]),
      workoutApi.history().catch(() => [] as WorkoutLog[]),
      api.healthRows(day, day).catch(() => ({ daily: [] as Record<string, string>[] })),
    ]).then(([c, w, l, h]) => {
      if (!live) return;
      setChecks(c);
      setLoadedFor(day);
      setWeight(w.find((x) => x.date === day));
      setLogs(l.filter((x) => x.date === day && x.items.length > 0));
      const t: Record<string, number> = {};
      for (const r of (h as { daily: Record<string, string>[] }).daily ?? []) if (r.date === day) t[r.metric] = (t[r.metric] ?? 0) + (Number(r.value) || 0);
      setTotals(t);
    });
    return () => {
      live = false;
    };
  }, [day, rev, tick]);

  const reload = (msg: string) => {
    setEditing(null);
    setTick((n) => n + 1);
    say(msg);
  };
  const dayEntries = entries.filter((e) => e.date === day);
  // Dec 31 (his call): "have a timestamp next to the activity when it was logged." The time this browser logged it,
  // else the time the entry was saved. Saved on another day (an entry added for a past day later on): that date and
  // time. Never a made-up time: Apple Health workouts carry none here, so they show none.
  const savedAt = (iso?: string) => {
    if (!iso || Number.isNaN(Date.parse(iso))) return undefined;
    const d = new Date(iso);
    const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return local === day ? timeOf(iso) : `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${timeOf(iso)}`;
  };
  const timeFor = (kind: string, label?: string, saved?: string) => {
    const e = dayEntries.find((x) => x.kind === kind && (!label || x.label.toLowerCase() === label.toLowerCase()));
    return e ? timeOf(e.at) : savedAt(saved);
  };
  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? "";
  // Options goal edits in the side panel (Home meal among them): pick which option this entry was. Removed options
  // aren't offered, but an entry logged under one keeps it until changed.
  const optionEdit = (id: string, set: OptionSet, mask: number, now?: GoalOption) => {
    const offer = liveOptions(set);
    const choice = now && !offer.includes(now) ? [now, ...offer] : offer;
    return {
      fields: [{ k: "v", label: set.meal ? "Meal" : "Option", value: now?.label ?? "", choice: choice.map((o) => o.label) }],
      save: (v: Record<string, string>) => {
        const to = choice.find((o) => o.label === v.v);
        return to ? api.setAmount(day, id, (now ? mask & ~bitOf(now) : 0) | bitOf(to), true) : undefined;
      },
    };
  };
  const items: Item[] = [];

  for (const c of checks) {
    const name = catName(c.categoryId);
    if (!name || c.categoryId === workoutCat?.id || /^weight$/i.test(name)) continue;
    const set = optionSets?.[c.categoryId];
    if (set) {
      // Dec 31 (his call): Home meal is logged as breakfast, lunch or dinner, one entry each; Jan 1 (his call): any
      // options goal the same. An older day ticked with no option named shows as not noted.
      if (!c.done) continue;
      const mask = c.value ?? 0;
      const had = optionsIn(allOptions(set), mask);
      const kind = set.meal ? "cooking" : "goal";
      const removeOne = (o: GoalOption) => (mask & ~bitOf(o) ? api.setAmount(day, c.categoryId, mask & ~bitOf(o), true) : api.setCheckIn(day, c.categoryId, false));
      if (!had.length)
        items.push({ tab: ownTabs[set.name.trim().toLowerCase()] ?? "daily", key: `c-${c.categoryId}`, time: timeFor(kind, undefined, c.updatedAt), label: set.name, detail: set.meal ? "Meal not noted" : "Not noted", ...optionEdit(c.categoryId, set, 0), remove: () => api.setCheckIn(day, c.categoryId, false) });
      for (const o of had)
        items.push({
          tab: ownTabs[set.name.trim().toLowerCase()] ?? "daily",
          key: `c-${c.categoryId}-${o.label}`,
          // One save time is kept per day, so it can only stand for the one option logged.
          time: timeFor(kind, `${set.name}: ${o.label}`, had.length === 1 ? c.updatedAt : undefined),
          label: set.name,
          detail: o.label,
          ...optionEdit(c.categoryId, set, mask, o),
          remove: () => removeOne(o),
        });
      continue;
    }
    if (isStepsCategory(name)) {
      if (!c.value) continue;
      items.push({
        tab: "daily",
        key: `c-${c.categoryId}`,
        time: timeFor("steps", undefined, c.updatedAt),
        label: "Steps",
        detail: `${c.value.toLocaleString()} steps`,
        fields: [{ k: "v", label: "Steps", value: String(c.value) }],
        save: (v) => api.setAmount(day, c.categoryId, num(v.v)),
        remove: () => api.setAmount(day, c.categoryId, 0),
      });
    } else if (c.value) {
      items.push({
        // Protein, calories, carbs and fat goals sit with the meals.
        tab: ownTabs[name.trim().toLowerCase()] ?? (/protein|calorie|carb|fat/i.test(name) ? "meal" : "daily"),
        key: `c-${c.categoryId}`,
        time: timeFor("goal", name, c.updatedAt),
        label: name,
        // Jan 1 (second look): a food goal keeps its unit ("141 g"), the one the goal is kept in.
        detail: `${fmt(c.value)} ${units?.[name.trim().toLowerCase()] || foodUnit(name)}`.trim(),
        fields: [{ k: "v", label: name, unit: units?.[name.trim().toLowerCase()] || foodUnit(name) || undefined, value: String(c.value) }],
        save: (v) => api.setAmount(day, c.categoryId, num(v.v)),
        remove: () => api.setAmount(day, c.categoryId, 0),
      });
    } else if (c.done) {
      // Dec 31 (his calls): "If I've already logged, it means it's done." A yes/no goal shows only once it is logged,
      // with no not-done wording; "if it's logged, just say done in front of it, like cooking done." Removing it takes
      // the log away.
      items.push({
        tab: ownTabs[name.trim().toLowerCase()] ?? "daily",
        key: `c-${c.categoryId}`,
        time: timeFor("goal", name, c.updatedAt),
        label: name,
        detail: "Done",
        remove: () => api.setCheckIn(day, c.categoryId, false),
      });
    }
  }
  if (weight)
    items.push({
      tab: "daily",
      key: "weight",
      time: timeFor("weight", undefined, weight.updatedAt),
      label: "Weight",
      detail: `${fmt(weight.lb)} lb`,
      fields: [{ k: "v", label: "Weight", unit: "lb", value: String(weight.lb) }],
      save: (v) => api.setWeight(day, v.v),
      remove: () => api.removeWeight(day),
    });
  for (const log of logs) {
    const sport = log.items.find(isSport);
    const loose = log.name === LOOSE_NAME;
    const base: Item = {
      // Runs, rides and swims sit under Cardio; gym workouts and the daily moves (logged on Strength) under Strength.
      tab: sport ? "cardio" : "strength",
      key: `w-${log.id}`,
      time: timeFor(sport ? "cardio" : loose ? "moves" : "workout", sport ? undefined : loose ? undefined : log.name, log.id.startsWith("health-") ? undefined : log.createdAt),
      label: loose ? "Daily moves" : log.name,
      detail: log.items.map((i) => (log.items.length > 1 || loose ? `${nameOf(i.exerciseId)} ${describeItem(i)}` : sport ? describeItem(i) : `${nameOf(i.exerciseId)} ${describeItem(i)}`)).join(" · "),
      remove: () => workoutApi.removeLog(log, workoutCat?.id ?? ""),
      ...(log.note && !loose ? { note: log.note } : {}),
    };
    if (!sport) {
      // Weight before reps (his call); a bodyweight or timed set shows only what it has.
      base.exercises = log.items.map((i) => {
        const sets = setsOf(i).map((x, n) => [
          `Set ${n + 1}`,
          x.weight ? `${fmt(x.weight)} lb` : "",
          x.reps ? `${x.reps} reps` : x.seconds ? `${x.seconds >= 60 ? `${fmt(x.seconds / 60)} min` : `${x.seconds} s`}` : "",
          // Dec 31 (his call): the effort out of 10, when one was entered.
          x.effort ? `Effort ${x.effort}/10` : "",
        ]);
        return { name: nameOf(i.exerciseId), sets, note: sets.length ? undefined : describeItem(i) || undefined };
      });
    }
    if (sport) {
      base.fields = [
        { k: "d", label: "Distance", unit: sport.unit, value: sport.distance ? String(sport.distance) : "" },
        { k: "m", label: "Time", unit: "min", value: sport.minutes ? String(sport.minutes) : log.minutes ? String(log.minutes) : "" },
        { k: "note", label: "Note", value: log.note ?? "", text: true },
      ];
      base.save = (v) => {
        const d = num(v.d);
        const m = num(v.m);
        const next = { ...sport, ...(d > 0 ? { distance: d } : {}), ...(m > 0 ? { minutes: m } : {}) };
        if (!(d > 0)) delete next.distance;
        if (!(m > 0)) delete next.minutes;
        return workoutApi.saveWorkout(log, { name: log.name, items: log.items.map((i) => (i === sport ? next : i)), minutes: m > 0 ? m : null, open: false, note: v.note ?? "" });
      };
    } else if (loose) {
      base.fields = log.items.map((i, n) => {
        const set = setsOf(i)[0];
        const timed = !!set?.seconds;
        return { k: `i${n}`, label: nameOf(i.exerciseId), unit: timed ? "min" : "reps", value: timed ? fmt((set.seconds ?? 0) / 60) : String(set?.reps ?? "") };
      });
      base.save = (v) =>
        workoutApi.saveWorkout(log, {
          name: log.name,
          items: log.items
            .map((i, n) => {
              const x = num(v[`i${n}`]);
              if (!(x > 0)) return null;
              const timed = !!setsOf(i)[0]?.seconds;
              const item: WorkoutItem = { exerciseId: i.exerciseId, setList: [timed ? { seconds: Math.round(x * 60) } : { reps: Math.round(x) }] };
              return item;
            })
            .filter((i): i is WorkoutItem => !!i),
          open: false,
        });
    } else {
      base.open = () => onEditWorkout(log);
    }
    items.push(base);
  }
  for (const e of dayEntries) {
    if (e.kind === "meal") {
      const h = (m: string) => e.health?.find((x) => x.metric === m)?.value ?? 0;
      items.push({
        tab: "meal",
        key: e.id,
        time: timeOf(e.at),
        label: e.label,
        detail: e.detail,
        fields: [
          { k: "name", label: "Meal", value: e.label, text: true },
          { k: "kcal", label: "Calories", unit: "kcal", value: h("dietary_energy") ? String(h("dietary_energy")) : "" },
          { k: "protein", label: "Protein", unit: "g", value: h("protein") ? String(h("protein")) : "" },
          { k: "carbs", label: "Carbs", unit: "g", value: h("carbs") ? String(h("carbs")) : "" },
          { k: "fat", label: "Fat", unit: "g", value: h("fat") ? String(h("fat")) : "" },
        ],
        save: (v) => {
          const n = (k: string) => (num(v[k]) > 0 ? num(v[k]) : 0);
          const parts = [n("kcal") && `${Math.round(n("kcal"))} kcal`, n("protein") && `${fmt(n("protein"))} g protein`, n("carbs") && `${fmt(n("carbs"))} g carbs`, n("fat") && `${fmt(n("fat"))} g fat`].filter(Boolean);
          const health = [
            { metric: "dietary_energy", value: n("kcal"), unit: "kcal" },
            { metric: "protein", value: n("protein"), unit: "g" },
            { metric: "carbs", value: n("carbs"), unit: "g" },
            { metric: "fat", value: n("fat"), unit: "g" },
          ].filter((x) => x.value > 0);
          return api.updateHandLog(e.id, { label: v.name.trim().slice(0, 60) || "Meal", detail: parts.join(" · "), health });
        },
        remove: () => api.removeHandLog(e.id),
      });
    } else if (e.kind === "water") {
      const [amt, ...unitBits] = e.detail.split(" ");
      const unit = unitBits.join(" ");
      const ml = e.health?.find((x) => x.metric === "water")?.value ?? 0;
      items.push({
        tab: "daily",
        key: e.id,
        time: timeOf(e.at),
        label: "Water",
        detail: e.detail,
        fields: [{ k: "v", label: "Water", unit, value: amt.replace(/,/g, "") }],
        save: (v) => {
          const x = num(v.v);
          const old = num(amt.replace(/,/g, ""));
          // Jan 2: through the store, so typed water on the real page changes in the Sheet (the demo keeps it in this tab).
          return api.updateHandLog(e.id, { detail: `${fmt(x)} ${unit}`, health: [{ metric: "water", value: Math.round(old > 0 ? (ml * x) / old : ml), unit: "mL" }] });
        },
        remove: () => api.removeHandLog(e.id),
      });
    }
  }

  const run = async (label: string, work: () => Promise<unknown> | void, verb: string) => {
    setBusy(true);
    try {
      await work();
      reload(`${label} ${verb}.`);
      // The log boxes above (Home meal) read the day again.
      window.dispatchEvent(new Event("quicklog-changed"));
    } catch (err) {
      say(`Couldn't change that. ${(err as Error).message ?? ""}`);
    } finally {
      setBusy(false);
    }
  };
  // Dec 31 (his call): the list follows the tab he is on: "if I'm in daily goals, it should only show daily goals".
  const shown = items.filter((it) => it.tab === tab && (!ownOnly || ownTabs[it.label.trim().toLowerCase()] === tab));
  const startEdit = (it: Item) => {
    const v = Object.fromEntries((it.fields ?? []).map((f) => [f.k, f.value]));
    setEditing(it.key);
    setVals(v);
    setStart(v);
    setWarn(false);
  };
  // Dec 31 (his call): editing happens in the right panel. A tap outside closes it, but never drops typed changes:
  // with changes it stays open and asks to update or discard.
  const dirty = Object.keys(vals).some((k) => (vals[k] ?? "") !== (start[k] ?? ""));
  const closeEdit = () => {
    if (dirty && !warn) return setWarn(true);
    setEditing(null);
    setWarn(false);
  };
  const edited = shown.find((it) => it.key === editing && it.fields);
  const dayName = day === today ? "today" : fromISO(day).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const sum = (
    tab === "daily"
      ? [totals.steps && `${Math.round(totals.steps).toLocaleString()} steps`, totals.water && `${fmt(totals.water / 1000)} L water`]
      : tab === "meal"
        ? [totals.dietary_energy && `${Math.round(totals.dietary_energy).toLocaleString()} kcal`, totals.protein && `${Math.round(totals.protein)} g protein`]
        : []
  ).filter(Boolean);

  // A detail page's edit icon: open that entry once its day has loaded (a workout in the side panel, else its fields).
  useEffect(() => {
    if (!editKey || loadedFor !== day) return;
    const it = items.find((x) => x.key === editKey);
    if (it?.open) it.open();
    else if (it?.fields) startEdit(it);
    onEditKeyUsed?.();
    // items is rebuilt each render; the key is used once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editKey, loadedFor, day]);

  return (
    <section className={s.history} aria-labelledby="ql-day">
      <h2 id="ql-day">Logged {day === today ? "today" : `on ${dayName}`}</h2>
      {sum.length > 0 && !ownOnly && <p className={s.dayTotals}>Day totals from Apple Health and your logs: {sum.join(" · ")}</p>}
      {shown.length === 0 ? (
        <p className={s.empty}>Nothing logged {day === today ? "yet today" : `on ${dayName}`}.</p>
      ) : (
        <ul className={s.list}>
          {shown.map((it) => (
            <li key={it.key} className={s.histItem}>
              <strong>
                {it.label}
                {it.time && <time className={s.histTime}>{it.time}</time>}
              </strong>
              {it.exercises ? (
                <div className={s.histWorkout}>
                  {it.exercises.map((x, k) => (
                    <div key={k} className={s.histEx}>
                      <span className={s.histExName}>{x.name}</span>
                      {x.note && <span className={s.histNote}>{x.note}</span>}
                      {x.sets.map((row, n) => (
                        <span key={n} className={s.histSet}>
                          {row.map((c, m) => (
                            <span key={m}>{c}</span>
                          ))}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                <span>{it.detail}</span>
              )}
              {it.note && <p className={s.histNoteLine}>{it.note}</p>}
              <span className={s.histActs}>
                {/* Dec 31 (his call): "for anything, edit and remove, always put icons." */}
                {it.open ? (
                  <IconAction kind="edit" label={`Edit ${it.label}`} className={s.iconSm} onClick={it.open} />
                ) : it.fields ? (
                  <IconAction kind="edit" label={`Edit ${it.label}`} className={s.iconSm} onClick={() => startEdit(it)} />
                ) : null}
                {it.remove && (
                  <IconAction kind="remove" label={`Remove ${it.label}`} className={s.iconSm} disabled={busy} onClick={() => run(it.label, it.remove!, "removed")} />
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <SidePanel open={!!edited} title={edited ? `Edit ${edited.label}` : ""} onClose={closeEdit}>
        {edited?.fields && (
          <div className={s.histEdit}>
            <div className={s.row4}>
              {edited.fields.map((f) =>
                f.choice ? (
                  <div key={f.k} className={s.field} role="group" aria-label={f.label}>
                    <span>{f.label}</span>
                    <div className={s.pair}>
                      {f.choice.map((o) => (
                        <button
                          key={o}
                          type="button"
                          aria-pressed={vals[f.k] === o}
                          className={vals[f.k] === o ? "primary-button" : undefined}
                          onClick={() => {
                            setWarn(false);
                            setVals((p) => ({ ...p, [f.k]: o }));
                          }}
                        >
                          {o}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                <label key={f.k} className={s.field}>
                  <span>{f.label}</span>
                  <span className={s.input}>
                    <input
                      type={f.text ? "text" : "number"}
                      inputMode={f.text ? undefined : "decimal"}
                      min={f.text ? undefined : "0"}
                      step="any"
                      value={vals[f.k] ?? ""}
                      onChange={(e) => {
                        setWarn(false);
                        setVals((p) => ({ ...p, [f.k]: e.target.value }));
                      }}
                    />
                    {f.unit && <em>{f.unit}</em>}
                  </span>
                </label>
                ),
              )}
            </div>
            {warn && (
              <p className={s.note} role="status">
                You changed this. Update to keep it, or discard the change.
              </p>
            )}
            {/* Design system: main actions right-aligned, primary last (same row as the workout edit panel). */}
            <div className={s.saveRow}>
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setWarn(false);
                }}
              >
                {warn ? "Discard" : "Cancel"}
              </button>
              <button type="button" className="primary-button" disabled={busy} onClick={() => run(edited.label, () => edited.save!(vals), "changed")}>
                Update
              </button>
            </div>
          </div>
        )}
      </SidePanel>
    </section>
  );
}
