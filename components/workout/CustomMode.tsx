"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { todayISO } from "@/lib/dates";
import { parseMinutes } from "@/lib/duration";
import { MuscleId, MUSCLES, musclesFor, SPECIFIC, SpecificId, specificFor } from "@/lib/muscles";
import { lastTimes, prefill, weightsOf, withoutWeights } from "@/lib/progression";
import { CARDIO_EXERCISES, EXERCISES, Exercise, getExercise, isCardio, KITS, kitOf, STRENGTH_EXERCISES, WorkoutItem, WorkoutLog } from "@/lib/workouts";
import { ExerciseDemo, useHasDemo } from "./ExerciseDemo";
import { ExerciseSearch, SearchFilter } from "./ExerciseSearch";
import { ExerciseTrend } from "./ExerciseTrend";
import { IconAction } from "./IconAction";
import { ItemNumbers } from "./ItemNumbers";
import { StartWorkout } from "./StartWorkout";
import { TIME_ERROR, TotalTime } from "./TotalTime";

type Props = {
  /** In the order they were added (and are logged); shown newest first. */
  items: WorkoutItem[];
  setItems: (items: WorkoutItem[]) => void;
  name: string;
  setName: (name: string) => void;
  /** Logs the workout on that date with its total time in minutes, or null for none. */
  onLog: (date: string, minutes: number | null) => Promise<void>;
  onSaveFavorite: () => Promise<void>;
  /** Logs these exercises into the workout in progress and takes them off the list. */
  onLogExercises: (items: WorkoutItem[]) => Promise<boolean>;
  /** Starts a workout with this name (blank for none), so the exercises logged next go into it. */
  onStartWorkout: (name: string) => Promise<void>;
  /** Whether today has a workout in progress (started and not finished yet). */
  hasOpenWorkout: boolean;
  /**
   * What's logged today, shown under the list. With a workout in progress it gets the search and the exercise
   * cards (`inside`) to show inside that workout; otherwise `inside` is null. Exercises only go into a workout,
   * so outside one there's no search.
   */
  today: (inside: ReactNode) => ReactNode;
  /** Recent logs, newest first, for last time and history; null while loading. */
  logs: WorkoutLog[] | null;
};

// Focus choices: body areas first, then the styles (HIIT, Yoga), then Cardio.
const CARDIO = "Cardio";
const STYLE_GROUPS = ["HIIT", "Yoga"];
const GROUPS = [
  ...[...new Set(STRENGTH_EXERCISES.map((e) => e.group))].filter((g) => !STYLE_GROUPS.includes(g)),
  ...STYLE_GROUPS.filter((g) => STRENGTH_EXERCISES.some((e) => e.group === g)),
  ...(CARDIO_EXERCISES.length ? [CARDIO] : []),
];
const inGroup = (e: Exercise, g: string) => e.group === g || !!e.styles?.includes(g);
// Equipment for the non-cardio moves; cardio has its own Activity and Where filters under Focus: Cardio.
const USED_KITS = KITS.filter((k) => STRENGTH_EXERCISES.some((e) => kitOf(e) === k));

// Under Focus: Cardio, the kind of activity, and indoors or outdoors.
const ACTIVITY_OF: Record<string, string> = { walk: "Walk", "rowing-machine": "Row", elliptical: "Elliptical", "stair-climber": "Stairs" };
const activityOf = (e: Exercise) =>
  e.sport === "run" ? "Run" : e.sport === "ride" ? "Ride" : e.sport === "swim" ? "Swim" : ACTIVITY_OF[e.id] ?? "Jump";
const ACTIVITIES = ["Walk", "Run", "Ride", "Swim", "Row", "Elliptical", "Stairs", "Jump"].filter((a) => CARDIO_EXERCISES.some((e) => activityOf(e) === a));
const OUTDOOR = new Set(["walk", "run", "cycle", "swim-open-water"]);
const INDOOR = new Set(["run-indoor", "cycle-indoor", "swim-pool", "rowing-machine", "elliptical", "stair-climber"]);
/** Indoors or outdoors; jumping jacks and jump rope go either way. */
const fitsPlace = (e: Exercise, place: string) =>
  place === "Outdoor" ? !INDOOR.has(e.id) : place === "Indoor" ? !OUTDOOR.has(e.id) : true;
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
// Chest is picked by part: upper, mid or lower, each from the moves that mainly work that part of the pecs.
const CHEST_PARTS: SpecificId[] = ["pec-upper", "pec-mid", "pec-lower"];
const chestPartsOf = (exerciseId: string) => CHEST_PARTS.filter((p) => specificFor(exerciseId)?.main.includes(p));
const isChestPart = (m: string): m is SpecificId => (CHEST_PARTS as string[]).includes(m);
/** "Upper chest", "Mid and lower chest", or "" for a move that doesn't mainly work the chest. */
const chestLabel = (exerciseId: string) => {
  const parts = chestPartsOf(exerciseId).map((p, i) => {
    const word = SPECIFIC[p].name.split(" ")[0];
    return i === 0 ? word : word.toLowerCase();
  });
  if (parts.length === 0) return "";
  if (parts.length === 3) return "Whole chest";
  return `${parts.join(" and ")} chest`;
};
/** One chip per main muscle, with chest named by part ("Upper chest"). */
const muscleChips = (exerciseId: string) =>
  (musclesFor(exerciseId)?.main ?? []).map((m) => (m === "chest" ? chestLabel(exerciseId) || MUSCLES.chest.name : MUSCLES[m].name));
const musclesIn = (area: string) =>
  MAIN_MUSCLES.filter((m) => AREA_OF[m] === area).flatMap((m) =>
    m === "chest"
      ? CHEST_PARTS.filter((p) => EXERCISES.some((e) => chestPartsOf(e.id).includes(p))).map((p) => ({
          value: p as string,
          label: SPECIFIC[p].name,
        }))
      : [{ value: m as string, label: MUSCLES[m].name }],
  );
// Text that search matches: name, equipment, body area and the muscles worked.
const searchText = new Map(
  EXERCISES.map((e) => {
    const w = musclesFor(e.id);
    const muscles = w ? [...w.main, ...w.also].map((m) => MUSCLES[m].name) : [];
    muscles.push(...chestPartsOf(e.id).map((p) => SPECIFIC[p].name));
    const styles = e.styles?.join(" ") ?? "";
    return [e.id, `${e.name} ${e.equipment} ${kitOf(e)} ${e.group} ${styles} ${muscles.join(" ")}`.toLowerCase().replace(/-/g, " ")];
  }),
);
// Every word typed has to start a word of the exercise's text, so "incline dumbbell" finds just the incline
// dumbbell moves, and "run" finds running but not crunches.
const matchesQuery = (e: Exercise, query: string) => {
  const text = ` ${(searchText.get(e.id) ?? "").replace(/[^a-z0-9]+/g, " ")}`;
  return query
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .every((word) => text.includes(` ${word}`));
};

/**
 * Keeps the bottom search bar just above the phone's keyboard when it's open (the keyboard covers the bottom of
 * the page without moving fixed parts), and tells the page how tall the bar is so nothing hides behind it.
 */
function useDockedBar(skip = false) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dock = ref.current;
    // A hidden bar takes no room, so nothing needs measuring.
    if (!dock || skip) return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    const place = () => {
      const covered = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      dock.style.setProperty("--kb", `${Math.round(covered)}px`);
      dock.style.setProperty("--vvh", `${Math.round(vv ? vv.height : window.innerHeight)}px`);
    };
    const box = dock.querySelector<HTMLElement>(".search-row");
    const measure = () => root.style.setProperty("--dock-h", `${Math.ceil((box ?? dock).getBoundingClientRect().height + 24)}px`);
    place();
    measure();
    vv?.addEventListener("resize", place);
    vv?.addEventListener("scroll", place);
    window.addEventListener("resize", place);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (box) ro?.observe(box);
    return () => {
      vv?.removeEventListener("resize", place);
      vv?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      ro?.disconnect();
      root.style.removeProperty("--dock-h");
    };
  }, [skip]);
  return ref;
}

/** Search results under equipment headings (Dumbbells, Cable machine, Bodyweight...). The group of the best match
    comes first, and each group keeps the matches in their ranked order. */
function groupByKit(list: Exercise[]) {
  const groups = new Map<string, Exercise[]>();
  for (const e of list) {
    const k = kitOf(e);
    const g = groups.get(k);
    if (g) g.push(e);
    else groups.set(k, [e]);
  }
  return [...groups].map(([kit, items]) => ({ kit, list: items }));
}

const defaults = (exerciseId: string): WorkoutItem => {
  const m = getExercise(exerciseId)?.measure;
  if (m === "cardio") return { exerciseId, minutes: 20 };
  if (m === "time") return { exerciseId, sets: 3, seconds: 30 };
  return { exerciseId, sets: 3, reps: 10 };
};

/**
 * Pick exercises (strength, HIIT, yoga and cardio alike) from one search with filters, and log them right there.
 * The newest exercise sits on top, with last time's numbers and a quick history graph. Log workout saves them
 * all, in the order they were added.
 */
export function CustomMode({
  items,
  setItems,
  name,
  setName,
  onLog,
  onSaveFavorite,
  onLogExercises,
  onStartWorkout,
  hasOpenWorkout,
  today,
  logs,
}: Props) {
  const [query, setQuery] = useState("");
  const [group, setGroupValue] = useState("");
  const [kit, setKit] = useState("");
  // Under a body area, a muscle; under Cardio, an activity (Run, Ride…).
  const [muscle, setMuscle] = useState("");
  // Outdoor or Indoor, under Cardio only.
  const [place, setPlace] = useState("");
  const cardio = group === CARDIO;
  // Moving to or from Cardio swaps Equipment for Where, so the one left behind is cleared.
  const setGroup = (g: string) => {
    if ((g === CARDIO) !== cardio) {
      setKit("");
      setPlace("");
    }
    setGroupValue(g);
  };
  // Bumped when an exercise is picked, to close the Filters panel.
  const [closeFilters, setCloseFilters] = useState(0);
  const [date, setDate] = useState(todayISO);
  const [timeText, setTimeText] = useState("");
  const [timeError, setTimeError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The exercise (by id) being logged, or "all".
  const [logging, setLogging] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  // One demo open at a time (by the item's place in the list), so a phone only draws one figure.
  const [demo, setDemo] = useState<number | null>(null);
  const hasDemo = useHasDemo();
  // The exercise to move focus to after it's added or picked again.
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const last = useMemo(() => (logs ? lastTimes(logs) : null), [logs]);

  useEffect(() => {
    if (focusIndex === null) return;
    const el = document.getElementById(`cx-${focusIndex}-name`);
    if (el) {
      el.focus({ preventScroll: true });
      const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.closest(".cx-card")?.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" });
    }
    setFocusIndex(null);
  }, [focusIndex]);

  // Results show once something is typed or picked.
  const searching = !!(query.trim() || group || kit || muscle || place);
  const matches = useMemo(
    () =>
      searching
        ? EXERCISES.filter(
            (e) =>
              (cardio
                ? isCardio(e) && (!muscle || activityOf(e) === muscle) && (!place || fitsPlace(e, place))
                : // A muscle picked under a body area finds every move that works it, whatever area it is listed in.
                  (muscle || !group || inGroup(e, group)) &&
                  (!kit || kitOf(e) === kit) &&
                  (!muscle ||
                    (isChestPart(muscle)
                      ? chestPartsOf(e.id).includes(muscle)
                      : !!musclesFor(e.id)?.main.includes(muscle as MuscleId)))) &&
              matchesQuery(e, query),
          )
        : [],
    [searching, cardio, query, group, kit, muscle, place],
  );

  function clearSearch() {
    setQuery("");
    setGroupValue("");
    setKit("");
    setMuscle("");
    setPlace("");
  }

  function pick(e: Exercise) {
    clearSearch();
    setCloseFilters((n) => n + 1);
    setMessage(null);
    const at = items.findIndex((i) => i.exerciseId === e.id);
    if (at >= 0) {
      // Already in today's list: go to it rather than adding it twice.
      setFocusIndex(at);
      return;
    }
    // Starts from last time's reps; weight boxes start empty, with last time's weights shown faintly in them.
    const [item] = (last ? prefill([defaults(e.id)], last) : [defaults(e.id)]).map(withoutWeights);
    setItems([...items, item]);
    setFocusIndex(items.length);
  }

  const update = (i: number, patch: Partial<WorkoutItem>) =>
    setItems(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));

  function remove(i: number) {
    setDemo(null);
    setItems(items.filter((_, j) => j !== i));
    document.getElementById("ex-search")?.focus();
  }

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

  /** Logs one exercise (or every one on the list) into the workout in progress. */
  async function logNow(list: WorkoutItem[], key: string) {
    setLogging(key);
    setMessage(null);
    setDemo(null);
    try {
      await onLogExercises(list);
      const what = list.length === 1 ? getExercise(list[0].exerciseId)?.name ?? "Exercise" : `${list.length} exercises`;
      setMessage({ kind: "ok", text: `Logged ${what} in your workout. Finish it when you're done.` });
      document.getElementById("ex-search")?.focus({ preventScroll: true });
    } catch (e) {
      setMessage({ kind: "error", text: (e as Error).message });
    } finally {
      setLogging(null);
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
    const count = items.length;
    run(
      async () => {
        await onLog(date, minutes);
        setItems([]);
        setTimeText("");
        setDemo(null);
      },
      `Logged ${count} ${count === 1 ? "exercise" : "exercises"} and ticked off Workout for that day. You'll find it in Stats.`,
    );
  }

  const filters: SearchFilter[] = [
    {
      key: "group",
      label: "Focus",
      options: GROUPS.map((g) => ({ value: g, label: g })),
      value: group,
      onChange: setGroup,
      sub: {
        key: "muscle",
        label: "Muscle",
        labelFor: (g) => (g === CARDIO ? "Activity" : "Muscle"),
        optionsFor: (g) => (g === CARDIO ? ACTIVITIES.map((a) => ({ value: a, label: a })) : musclesIn(g)),
        value: muscle,
        onChange: setMuscle,
      },
    },
    cardio
      ? {
          key: "place",
          label: "Where",
          options: ["Outdoor", "Indoor"].map((p) => ({ value: p, label: p })),
          value: place,
          onChange: setPlace,
        }
      : { key: "kit", label: "Equipment", options: USED_KITS.map((k) => ({ value: k, label: k })), value: kit, onChange: setKit },
  ];

  // With a workout in progress, the search and cards sit inside it (in Logged today), with the search last: pinned
  // to the bottom of the screen on a phone, at the bottom of the workout card on a laptop.
  const inside = hasOpenWorkout;
  // Exercises only go into a workout, so outside one there's no search. Cards put on the list from elsewhere (a
  // favorite loaded to change) still show, to carry into a new workout or log all at once as one.
  const showOutside = !inside && items.length > 0;
  const dockRef = useDockedBar(!inside);
  // Phone: a tap anywhere outside the search bar tucks the results and Filters away so the workout shows again.
  // They come back on the next tap in the bar or the next change to the search.
  const [tucked, setTucked] = useState(false);
  useEffect(() => setTucked(false), [query, group, kit, muscle, place]);
  useEffect(() => {
    if (!inside) return;
    const onDown = (e: PointerEvent) => {
      const dock = dockRef.current;
      if (!dock || !window.matchMedia?.("(max-width: 767.98px)").matches) return;
      if (dock.contains(e.target as Node)) setTucked(false);
      else {
        setTucked(true);
        setCloseFilters((n) => n + 1);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [inside, dockRef]);

  // Newest on top; each keeps its place in `items` for saving.
  const shown = items.map((it, i) => ({ it, i })).reverse();

  const dock = (
    <>
      {/* On a phone the search sits at the bottom of the screen, within thumb reach, and results and filters open
          upward (drawn above it; they come after it for keyboards and screen readers). On a laptop it sits in the
          page and they open downward: at the top of the tab, or inside a workout in progress at the bottom of its
          card, under the exercises (see .ex-dock in globals.css). */}
      {inside && (
      <div className="ex-dock is-inside" ref={dockRef}>
        <div className="ex-dock-inner" onFocus={() => setTucked(false)}>
          <ExerciseSearch
            id="ex-search"
            query={query}
            onQuery={setQuery}
            closeSignal={closeFilters}
            placeholder={inside ? "Add an exercise, like squat or run" : "Search, like squat or run"}
            hint="Matches name, equipment or muscle. Use the Filters button for focus (a body area, HIIT, Yoga or Cardio), equipment, muscle, and for cardio the activity and indoor or outdoor."
            filters={filters}
            resultCount={searching ? matches.length : undefined}
            lead={
              // Phone: Finish workout sits at the bottom left, in the search bar's row, within thumb reach. It submits
              // the workout's own Finish form (so its favorite tick still counts) and only shows while that form does.
              <button type="submit" form="finish-workout" className="primary-button dock-finish">
                Finish
              </button>
            }
          />
          {searching && !tucked && (
            <div className="cx-results">
              {matches.length === 0 ? (
                <p className="hint cx-empty">No exercise matches. Try fewer words or clear a filter.</p>
              ) : (
                <div className="cx-groups">
                  {groupByKit(matches).map(({ kit: k, list }) => (
                    <section key={k} className="cx-group" aria-label={`${k}, ${list.length} ${list.length === 1 ? "exercise" : "exercises"}`}>
                      <h4 className="cx-group-head" aria-hidden="true">
                        {k} <span className="cx-group-count">{list.length}</span>
                      </h4>
                      <ul>
                        {list.map((e) => {
                          const added = items.some((i) => i.exerciseId === e.id);
                          const chips = muscleChips(e.id);
                          return (
                            <li key={e.id}>
                              <button
                                type="button"
                                className="cx-result"
                                aria-label={`${e.name}, ${e.equipment}${chips.length ? `, ${chips.join(", ").toLowerCase()}` : ""}${added ? ", already added" : ""}`}
                                onClick={() => pick(e)}
                              >
                                <span className="cx-result-name">
                                  {e.name}
                                  {e.equipment.toLowerCase() !== k.toLowerCase() && (
                                    <span className="hint cx-result-detail"> · {e.equipment}</span>
                                  )}
                                  {chips.length > 0 && (
                                    <span className="cx-result-tags">
                                      {chips.map((c) => (
                                        <span key={c} className="cx-result-tag">
                                          {c}
                                        </span>
                                      ))}
                                    </span>
                                  )}
                                </span>
                                <span className="cx-result-add" aria-hidden="true">
                                  {added ? "✓" : "+"}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      )}

      <p className="visually-hidden" role="status">
        {searching ? `${matches.length} ${matches.length === 1 ? "exercise" : "exercises"} found` : ""}
      </p>

    </>
  );

  const cards = (
    <>
      {items.length > 0 && (
        <form onSubmit={submit} aria-label="This workout">
          <ul className="cx-list">
            {shown.map(({ it, i }) => {
              const ex = getExercise(it.exerciseId);
              const id = `cx-${i}`;
              return (
                <li key={`${it.exerciseId}-${i}`} className="cx-card">
                  <div className="cx-head">
                    <h3 id={`${id}-name`} tabIndex={-1}>
                      {ex?.name ?? it.exerciseId}
                    </h3>
                    <span className="row-actions">
                      {hasDemo(it.exerciseId) && (
                        <button
                          type="button"
                          className="text-button"
                          aria-expanded={demo === i}
                          aria-controls={`${id}-demo`}
                          onClick={() => setDemo((d) => (d === i ? null : i))}
                        >
                          {demo === i ? "Close demo" : "Demo"}
                          <span className="visually-hidden"> {ex?.name}</span>
                        </button>
                      )}
                      <IconAction kind="remove" label={`Remove ${ex?.name ?? it.exerciseId}`} onClick={() => remove(i)} />
                    </span>
                  </div>
                  <div id={`${id}-demo`} className="item-demo">
                    {demo === i && <ExerciseDemo exerciseId={it.exerciseId} />}
                  </div>
                  <ExerciseTrend exerciseId={it.exerciseId} logs={logs} />
                  <ItemNumbers idPrefix={id} item={it} onChange={(p) => update(i, p)} weightHints={weightsOf(last?.get(it.exerciseId)?.item)} />
                  {inside && (
                  <div className="row cx-log-one">
                    <button
                      type="button"
                      className="primary-button"
                      disabled={!!logging || busy}
                      onClick={() => logNow([it], it.exerciseId)}
                    >
                      {logging === it.exerciseId ? "Logging…" : "Log exercise"}
                      <span className="visually-hidden"> {ex?.name}</span>
                    </button>
                  </div>
                  )}
                </li>
              );
            })}
          </ul>

          {hasOpenWorkout ? (
            items.length > 1 && (
              <div className="cx-finish">
                <div className="row">
                  <button type="button" className="text-button" disabled={!!logging || busy} onClick={() => logNow(items, "all")}>
                    {logging === "all" ? "Logging…" : `Log all ${items.length}`}
                  </button>
                </div>
              </div>
            )
          ) : (
          <div className="cx-finish">
            <div className="cx-start">
              <p className="hint">Start a workout to log these in it.</p>
              <StartWorkout idPrefix="cx-start" disabled={busy || !!logging} onStart={onStartWorkout} />
            </div>
            <p className="hint cx-all-hint">Or log them all at once as one workout:</p>
            <div className="filters">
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
              <div>
                <label htmlFor="wk-name">Name (for a favorite)</label>
                <input id="wk-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Leg day" />
              </div>
            </div>
            <div className="row">
              <button type="submit" className="primary-button" disabled={busy || !!logging}>
                Log workout
              </button>
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => run(onSaveFavorite, `Saved ${name.trim() || "workout"} to your favorites.`)}
              >
                <span aria-hidden="true">☆ </span>Save as favorite
              </button>
            </div>
          </div>
          )}
        </form>
      )}

    </>
  );

  // Inside a workout the search comes after the exercises, so it sits at the bottom of the workout.
  const builder = (
    <>
      {inside ? (
        <>
          {cards}
          {dock}
        </>
      ) : (
        <>
          {dock}
          {cards}
        </>
      )}
      {message && (
        <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "error" : "success"}>
          {message.text}
        </p>
      )}

    </>
  );

  return (
    <div className={`custom${inside ? " has-open" : ""}`}>
      {showOutside && builder}
      {today(inside ? builder : null)}
    </div>
  );
}
