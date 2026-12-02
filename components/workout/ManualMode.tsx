"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { todayISO } from "@/lib/dates";
import { MuscleId, MUSCLES, musclesFor } from "@/lib/muscles";
import { EXERCISES, Exercise, getExercise, Kit, KITS, kitOf, WorkoutItem, WorkoutLog } from "@/lib/workouts";
import { ExerciseDemo, useHasDemo } from "./ExerciseDemo";
import { ExerciseHistory } from "./ExerciseHistory";
import { ExerciseSearch } from "./ExerciseSearch";
import { ItemNumbers } from "./ItemNumbers";
import { TIME_ERROR, TotalTime } from "./TotalTime";
import { parseMinutes } from "@/lib/duration";

type Props = {
  items: WorkoutItem[];
  setItems: (items: WorkoutItem[]) => void;
  name: string;
  setName: (name: string) => void;
  /** Logs the workout on that date with its total time in minutes, or null for none. */
  onLog: (date: string, minutes: number | null) => Promise<void>;
  onSaveFavorite: () => Promise<void>;
  /** Recent logs, newest first, for each exercise's past sessions; null while loading. */
  logs: WorkoutLog[] | null;
};

const GROUPS = [...new Set(EXERCISES.map((e) => e.group))];
const USED_KITS = KITS.filter((k) => EXERCISES.some((e) => kitOf(e) === k));
const kitId = (k: Kit) => `kit-${k.toLowerCase().replace(/[^a-z]+/g, "-")}`;
// Muscles that some exercise works as a main muscle, in the body-map order.
const MAIN_MUSCLES = (Object.keys(MUSCLES) as MuscleId[]).filter((m) =>
  EXERCISES.some((e) => musclesFor(e.id)?.main.includes(m)),
);
// Where each muscle sits on the body, so muscles can be picked under their body area.
const AREA_OF: Record<MuscleId, string> = {
  chest: "Chest",
  "front-delts": "Shoulders",
  "side-delts": "Shoulders",
  "rear-delts": "Shoulders",
  biceps: "Arms",
  triceps: "Arms",
  forearms: "Arms",
  traps: "Back",
  "upper-back": "Back",
  lats: "Back",
  "lower-back": "Back",
  abs: "Core",
  obliques: "Core",
  "hip-flexors": "Core",
  glutes: "Legs",
  "glute-med": "Legs",
  quads: "Legs",
  adductors: "Legs",
  hamstrings: "Legs",
  calves: "Legs",
};
const musclesIn = (area: string) => MAIN_MUSCLES.filter((m) => AREA_OF[m] === area);
// Text that search matches: name, equipment, body area and the muscles worked.
const searchText = new Map(
  EXERCISES.map((e) => {
    const w = musclesFor(e.id);
    const muscles = w ? [...w.main, ...w.also].map((m) => MUSCLES[m].name) : [];
    return [e.id, `${e.name} ${e.equipment} ${kitOf(e)} ${e.group} ${muscles.join(" ")}`.toLowerCase().replace(/-/g, " ")];
  }),
);
// Every word typed has to match, so "incline dumbbell" finds just the incline dumbbell moves.
const matchesQuery = (e: Exercise, query: string) => {
  const text = searchText.get(e.id) ?? "";
  return query
    .toLowerCase()
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word));
};

const defaults = (exerciseId: string): WorkoutItem => {
  const m = getExercise(exerciseId)?.measure;
  if (m === "cardio") return { exerciseId, minutes: 20 };
  if (m === "time") return { exerciseId, sets: 3, seconds: 30 };
  return { exerciseId, sets: 3, reps: 10 };
};

export function ManualMode({ items, setItems, name, setName, onLog, onSaveFavorite, logs }: Props) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [kit, setKit] = useState("");
  const [muscle, setMuscle] = useState("");
  const [date, setDate] = useState(todayISO);
  const [timeText, setTimeText] = useState("");
  const [timeError, setTimeError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  // One demo open at a time, so a phone only ever draws one figure.
  // "pick:<exercise id>" opens it under the exercise list; "item:<index>" opens it inside that exercise in Your workout.
  const [demo, setDemo] = useState<string | null>(null);
  // Exercises with no animation and no video (like running or swimming) get no Demo button.
  const hasDemo = useHasDemo();
  const demoHeading = useRef<HTMLHeadingElement>(null);
  const demoOpener = useRef<HTMLButtonElement | null>(null);
  const pickDemo = demo?.startsWith("pick:") ? getExercise(demo.slice(5)) : undefined;

  // The list scrolls, so bring the demo below it into view and move focus to it when one is opened from the list.
  useEffect(() => {
    const h = demoHeading.current;
    if (!pickDemo || !h) return;
    h.focus({ preventScroll: true });
    const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    h.closest(".manual-demo")?.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" });
  }, [pickDemo]);

  const toggleDemo = (key: string, opener: HTMLButtonElement) => {
    demoOpener.current = opener;
    setDemo((d) => (d === key ? null : key));
  };
  const closePickDemo = () => {
    setDemo(null);
    demoOpener.current?.focus();
  };

  const matches = useMemo(
    () =>
      EXERCISES.filter(
        (e) =>
          // A muscle picked under a body area finds every move that works it, whatever area it is listed in.
          (muscle || !group || e.group === group) &&
          (!kit || kitOf(e) === kit) &&
          (!muscle || !!musclesFor(e.id)?.main.includes(muscle as MuscleId)) &&
          matchesQuery(e, query),
      ),
    [query, group, kit, muscle],
  );
  const filtered = !!(query || group || kit || muscle);
  const clearFilters = () => {
    setQuery("");
    setGroup("");
    setKit("");
    setMuscle("");
    document.getElementById("ex-search")?.focus();
  };
  // The list is grouped by equipment so gym moves are easy to find.
  const byKit = useMemo(
    () => USED_KITS.map((k) => ({ kit: k, list: matches.filter((e) => kitOf(e) === k) })).filter((g) => g.list.length),
    [matches],
  );

  const update = (i: number, patch: Partial<WorkoutItem>) =>
    setItems(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));

  async function run(action: () => Promise<void>, ok: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ kind: "ok", text: ok });
    } catch (e) {
      setMessage({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  // Cardio already has its own minutes: a workout of only cardio takes their sum as its total time unless one is typed.
  const allCardio = items.length > 0 && items.every((i) => getExercise(i.exerciseId)?.measure === "cardio");
  const cardioMinutes = Math.round(items.reduce((n, i) => n + (i.minutes ?? 0) * (i.sets ?? 1), 0));

  function submit(e: FormEvent) {
    e.preventDefault();
    const typed = parseMinutes(timeText);
    if (Number.isNaN(typed)) {
      setTimeError(TIME_ERROR);
      document.getElementById("wk-time")?.focus();
      return;
    }
    setTimeError(null);
    const minutes = typed ?? (allCardio && cardioMinutes > 0 ? cardioMinutes : null);
    run(async () => {
      await onLog(date, minutes);
      setTimeText("");
    }, "Workout logged and ticked off for that day.");
  }

  return (
    <div className="manual">
      <section aria-labelledby="pick-heading">
        <h3 id="pick-heading">Choose exercises</h3>
        <ExerciseSearch
          id="ex-search"
          query={query}
          onQuery={setQuery}
          filters={[
            {
              key: "group",
              label: "Body area",
              options: GROUPS.map((g) => ({ value: g, label: g })),
              value: group,
              onChange: setGroup,
              sub: {
                key: "muscle",
                label: "Muscle",
                optionsFor: (g) => musclesIn(g).map((m) => ({ value: m, label: MUSCLES[m].name })),
                value: muscle,
                onChange: setMuscle,
              },
            },
            { key: "kit", label: "Equipment", options: USED_KITS.map((k) => ({ value: k, label: k })), value: kit, onChange: setKit },
          ]}
        />
        <div className="row filter-count">
          <p className="hint" role="status">
            {matches.length} {matches.length === 1 ? "exercise" : "exercises"}
          </p>
          {filtered && (
            <button type="button" className="text-button" onClick={clearFilters}>
              Clear all
            </button>
          )}
        </div>
        <div className="exercise-list">
          {byKit.map(({ kit: k, list }) => (
            <div key={k} className="kit-group">
              <h4 id={kitId(k)} className="kit-heading">
                {k} <span className="hint">({list.length})</span>
              </h4>
              <ul aria-labelledby={kitId(k)}>
                {list.map((e) => (
                  <li key={e.id}>
                    <span>
                      {e.name} <span className="hint">· {e.equipment}</span>
                    </span>
                    <span className="row-actions">
                      {hasDemo(e.id) && (
                        <button
                          type="button"
                          className="text-button"
                          aria-expanded={demo === `pick:${e.id}`}
                          aria-controls="pick-demo"
                          onClick={(ev) => toggleDemo(`pick:${e.id}`, ev.currentTarget)}
                        >
                          Demo<span className="visually-hidden"> {e.name}</span>
                        </button>
                      )}
                      <button type="button" className="text-button" onClick={() => setItems([...items, defaults(e.id)])}>
                        Add<span className="visually-hidden"> {e.name}</span>
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div id="pick-demo">
          {pickDemo && (
            <div className="manual-demo">
              <div className="manual-demo-top">
                <h4 ref={demoHeading} tabIndex={-1}>
                  {pickDemo.name}
                </h4>
                <button type="button" className="text-button" onClick={closePickDemo}>
                  Close<span className="visually-hidden"> {pickDemo.name} demo</span>
                </button>
              </div>
              <ExerciseDemo exerciseId={pickDemo.id} />
            </div>
          )}
        </div>
      </section>

      <form onSubmit={submit} aria-labelledby="your-workout-heading" className="your-workout">
        <h3 id="your-workout-heading">Your workout</h3>
        {items.length === 0 ? (
          <p>Add exercises from the list to build your workout.</p>
        ) : (
          <ol className="builder">
            {items.map((it, i) => {
              const ex = getExercise(it.exerciseId);
              const id = `it-${i}`;
              return (
                <li key={i}>
                  <fieldset>
                    <legend>{ex?.name}</legend>
                    <ExerciseHistory exerciseId={it.exerciseId} logs={logs} />
                    <ItemNumbers idPrefix={id} item={it} onChange={(p) => update(i, p)} />
                    {hasDemo(it.exerciseId) && (
                      <button
                        type="button"
                        className="text-button"
                        aria-expanded={demo === `item:${i}`}
                        aria-controls={`${id}-demo`}
                        onClick={(ev) => toggleDemo(`item:${i}`, ev.currentTarget)}
                      >
                        Demo<span className="visually-hidden"> {ex?.name}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="danger-button"
                      onClick={() => {
                        if (demo?.startsWith("item:")) setDemo(null);
                        setItems(items.filter((_, j) => j !== i));
                      }}
                    >
                      Remove<span className="visually-hidden"> {ex?.name}</span>
                    </button>
                    <div id={`${id}-demo`} className="item-demo">
                      {demo === `item:${i}` && <ExerciseDemo exerciseId={it.exerciseId} />}
                    </div>
                  </fieldset>
                </li>
              );
            })}
          </ol>
        )}

        <div className="filters">
          <div>
            <label htmlFor="wk-name">Name (needed to save as a favorite)</label>
            <input id="wk-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Leg" />
          </div>
          <div>
            <label htmlFor="wk-date">Date</label>
            <input id="wk-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <TotalTime
            id="wk-time"
            value={timeText}
            onChange={(t) => {
              setTimeError(null);
              setTimeText(t);
            }}
            placeholder={allCardio && cardioMinutes > 0 ? String(cardioMinutes) : "e.g. 45"}
            hint={
              allCardio && cardioMinutes > 0 && !timeText.trim()
                ? `Optional. Left blank, it uses your cardio time (${cardioMinutes} min).`
                : "Optional. Minutes, like 45, or 1:15."
            }
            error={timeError}
          />
        </div>

        {message && (
          <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "error" : "success"}>
            {message.text}
          </p>
        )}
        <div className="row">
          <button type="submit" className="primary-button" disabled={busy || items.length === 0}>
            Log workout
          </button>
          <button
            type="button"
            className="text-button"
            disabled={busy || items.length === 0}
            onClick={() => run(onSaveFavorite, `Saved ${name.trim() || "workout"} to your favorites.`)}
          >
            <span aria-hidden="true">☆ </span>Save as favorite
          </button>
          {items.length > 0 && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                if (demo?.startsWith("item:")) setDemo(null);
                setItems([]);
                setTimeText("");
                setTimeError(null);
              }}
            >
              Clear
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

