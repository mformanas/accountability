"use client";

import { heatOf } from "@/lib/heat";
import { type ReactNode, useCallback, useEffect, useId, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { applyLogChange, LogChange, useLogChanges } from "@/lib/logEvents";
import { workoutApi } from "@/lib/workoutApi";
import { cardioExtras, describeItem, getExercise, withoutSports, type WorkoutLog } from "@/lib/workouts";
import {
  averagePace,
  cardioActivities,
  cardioHeartRate,
  cardioRecords,
  daysPerWeek,
  exerciseHistory,
  lastMonths,
  lastWeeks,
  loggedExercises,
  METRIC_LABEL,
  type Metric,
  metricValue,
  minutesByDay,
  minutesPerWeek,
  perPeriod,
  rollingAverage,
  RUN_BANDS,
  runBand,
  type CardioActivity,
  HR_ZONES,
  type Period,
  muscleGroupStats,
  type GroupStat,
  SPORT_NAME,
  sportsLogged,
  streaks,
  timeTotals,
  workoutCounts,
  zoneEntries,
  zoneTotals,
  type ZoneEntry,
  type ZoneKind,
  weekStart,
  workoutMinutes,
} from "@/lib/workoutStats";
import type { Sport } from "@/lib/workouts";
import { LogList } from "./LogList";
import { mergedForStats } from "@/lib/healthLink";
import { ConsistencyCalendar, TrendChart } from "./TrendChart";
import { DetailPanel } from "./DetailPanel";
import { InkLoader } from "@/components/InkLoader";


const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const shortDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const longDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
const mediumDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

function hoursAndMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} hr${m ? ` ${m} min` : ""}` : `${m} min`;
}

/** Progress over time from the person's own logs. Days also count when Workout was ticked on the calendar. */
export function StatsTab({ categoryId }: { categoryId: string }) {
  const [logs, setLogs] = useState<WorkoutLog[] | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const today = todayISO();

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(null);
    // The Sheet's script sometimes drops a request, so try once more by itself before showing an error.
    workoutApi
      .history()
      .catch(() => new Promise<void>((r) => setTimeout(r, 1500)).then(() => workoutApi.history()))
      // A workout started with nothing in it yet isn't counted or listed.
      .then((ls) => setLogs(ls.filter((l) => l.items.length > 0)), (e: Error) => setError(e.message));
    // Ticks are extra: if they fail to load, the stats still show from the logs.
    api.checkIns(addDays(todayISO(), -730), todayISO()).then(
      (rows) => setTicked(rows.filter((r) => r.done && r.categoryId === categoryId).map((r) => r.date)),
      () => {},
    );
  }, [categoryId, attempt]);

  // A log removed here: the charts, counts and list follow at once.
  useLogChanges(
    useCallback((c: LogChange) => {
      if (c.type === "tick") {
        setTicked((ds) => (c.done ? (ds.includes(c.date) ? ds : [...ds, c.date]) : ds.filter((d) => d !== c.date)));
      } else {
        setLogs((ls) => (ls ? applyLogChange(ls, c).filter((l) => l.items.length > 0) : ls));
      }
    }, []),
  );

  const days = useMemo(() => new Set([...(logs ?? []).map((l) => l.date), ...ticked]), [logs, ticked]);
  // Workouts joined with Apple Health count once, with Health's numbers filled in.
  const statsLogs = useMemo(() => mergedForStats(logs ?? []), [logs]);

  if (error)
    return (
      <>
        <p role="alert" className="error">
          Couldn&apos;t load your stats. {error}
        </p>
        <button type="button" className="primary-button" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      </>
    );
  if (!logs) return <InkLoader label="Loading your stats" />;

  return (
    <>
      <StatsBody logs={statsLogs} days={days} today={today} />
      {/* Kept in one place whatever shows above, so an Undo notice survives the last log going. */}
      <LoggedWorkouts logs={logs} categoryId={categoryId} />
    </>
  );
}

type RangeId = "1w" | "3m" | "6m" | "1y" | "all";
const RANGE_OPTIONS: { id: RangeId; label: string }[] = [
  { id: "3m", label: "3 months" },
  { id: "6m", label: "6 months" },
  { id: "1y", label: "1 year" },
  { id: "all", label: "All" },
];
/** Cardio progress also offers the last 7 days, charted by day. */
const WEEK_OPTION: { id: RangeId; label: string } = { id: "1w", label: "1 week" };
const FIXED: Record<Exclude<RangeId, "all">, { weeks: number; months: number; text: string }> = {
  "1w": { weeks: 1, months: 1, text: "the last 7 days" },
  "3m": { weeks: 13, months: 3, text: "the last 3 months" },
  "6m": { weeks: 26, months: 6, text: "the last 6 months" },
  "1y": { weeks: 52, months: 12, text: "the last year" },
};

/** What a chart's range covers: whole weeks ending this week, and the words for it. */
type RangeInfo = {
  id: RangeId;
  weeks: number;
  months: number;
  /** First day shown (a Sunday). */
  start: string;
  /** "in the last 3 months", "since January 2026". */
  within: string;
  /** "at the start of the last 3 months", "when you started in January 2026". */
  atStart: string;
  /** For a tile label: "last 3 months", "all time". */
  tile: string;
  /** Per month rather than per week (a year or more). */
  monthly: boolean;
  /** Per day: the last 7 days. */
  daily: boolean;
};

function rangeInfo(id: RangeId, today: string, first: string): RangeInfo {
  const thisWeek = weekStart(today);
  if (id !== "all") {
    const r = FIXED[id];
    return {
      id,
      weeks: r.weeks,
      months: r.months,
      start: id === "1w" ? addDays(today, -6) : addDays(thisWeek, -(r.weeks - 1) * 7),
      within: `in ${r.text}`,
      atStart: `at the start of ${r.text}`,
      tile: r.text.replace("the ", ""),
      monthly: id === "1y",
      daily: id === "1w",
    };
  }
  const from = first && first < today ? first : today;
  const weeks = Math.max(4, Math.round((fromISO(thisWeek).getTime() - fromISO(weekStart(from)).getTime()) / (7 * 86400000)) + 1);
  const f = fromISO(from);
  const t = fromISO(today);
  const months = Math.max(2, (t.getFullYear() - f.getFullYear()) * 12 + t.getMonth() - f.getMonth() + 1);
  const when = f.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return {
    id,
    weeks,
    months,
    start: addDays(thisWeek, -(weeks - 1) * 7),
    within: `since ${when}`,
    atStart: `when you started in ${when}`,
    tile: "all time",
    monthly: weeks > 30,
    daily: false,
  };
}

/** A chart's own range: 3 months, 6 months, 1 year or All. */
function useRange(today: string, first: string, initial: RangeId = "3m", withWeek = false) {
  const [id, setId] = useState<RangeId>(initial);
  const options = withWeek ? [WEEK_OPTION, ...RANGE_OPTIONS] : RANGE_OPTIONS;
  const labelId = useId();
  const range = rangeInfo(id, today, first);
  const control = (
    <div className="set-style chart-range">
      <span className="set-style-label" id={labelId}>
        Show
      </span>
      <div className="type-switch" role="group" aria-labelledby={labelId}>
        {options.map((o) => (
          <button key={o.id} type="button" className={o.id === id ? "on" : ""} aria-pressed={o.id === id} onClick={() => setId(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
  // The same choice as a dropdown, for a card that lines its filters up in one row.
  const picker = (
    <div className="filter-pick">
      <label htmlFor={labelId}>Show</label>
      <select id={labelId} value={id} onChange={(e) => setId(e.target.value as RangeId)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
  return { range, control, picker };
}

function StatsBody({ logs: allLogs, days: allDays, today }: { logs: WorkoutLog[]; days: Set<string>; today: string }) {
  // Dec 29: runs, rides and swims count under their own habits, so the counts, streak and weekly charts here leave
  // them out. The cardio sections below still show them.
  const logs = withoutSports(allLogs);
  const sportOnly = new Set(allLogs.map((l) => l.date).filter((d) => !logs.some((l) => l.date === d)));
  const days = new Set([...allDays].filter((d) => !sportOnly.has(d) || logs.some((l) => l.date === d)));
  // No calendar anywhere, so the Consistency calendar stays out.
  if (days.size === 0) {
    return (
      <div className="card stats-empty">
        <h2>No workouts yet</h2>
        <p>
          Log a workout in Workouts, or start a favorite, and your progress shows up here: workouts each week, your
          streak, which muscles you trained and how each exercise is going.
        </p>
      </div>
    );
  }

  const { current, best } = streaks(days, today);
  const thisWeek = daysPerWeek(days, today, 1)[0].days;
  const time = timeTotals(logs);
  const timeThisWeek = minutesPerWeek(logs, today, 1)[0].minutes;
  const heart = cardioHeartRate(allLogs, today);
  // The earliest day with anything logged or ticked: where "All" starts.
  const first = [...days, ...logs.map((l) => l.date)].reduce((a, b) => (b < a ? b : a), today);

  return (
    <div className="workout-stats">
      {days.size < 3 && (
        <p className="hint stats-early">
          A good start. These charts fill in as you log more workouts.
        </p>
      )}

      <h2 className="visually-hidden">Summary</h2>
      <dl className="stats">
        <div>
          <dt>This week</dt>
          <dd>{plural(thisWeek, "day")}</dd>
        </div>
        <div>
          <dt>Streak</dt>
          <dd>{plural(current, "day")}</dd>
          <dd className="stat-sub">
            Best {plural(best, "day")}
          </dd>
        </div>
        <div>
          <dt>Workouts logged</dt>
          <dd>{logs.filter((l) => !l.loose).length}</dd>
        </div>
        {time.timed > 0 && (
          <div>
            <dt>Time this week</dt>
            <dd>{hoursAndMinutes(timeThisWeek)}</dd>
          </div>
        )}
        {heart && (
          <div>
            <dt>Cardio heart rate, 30 days</dt>
            <dd>{heart.bpm} bpm avg</dd>
          </div>
        )}
      </dl>

      <WeeklyChart days={days} today={today} first={first} logs={logs} />
      {time.timed > 0 && <WeeklyTimeChart logs={logs} today={today} first={first} />}
      <CardioProgress logs={allLogs} today={today} first={first} />
      <HeartRateZonesCard logs={allLogs} today={today} first={first} />
      <MuscleGroups logs={logs} today={today} first={first} />
      <YourWorkouts logs={logs} today={today} first={first} />
      {logs.length > 0 && <ExerciseProgress logs={logs} today={today} first={first} />}
    </div>
  );
}

const LOGS_PER_PAGE = 10;

/** Every logged workout, newest first, so one logged by mistake (any day) can be removed. */
function LoggedWorkouts({ logs, categoryId }: { logs: WorkoutLog[]; categoryId: string }) {
  const [shown, setShown] = useState(LOGS_PER_PAGE);
  const visible = logs.slice(0, shown);
  return (
    <section
      className={logs.length > 0 ? "card stat-card logged-workouts" : undefined}
      aria-labelledby={logs.length > 0 ? "stat-logs" : undefined}
    >
      {logs.length > 0 && (
        <>
          <h2 id="stat-logs">Logged workouts</h2>
          <p className="hint">Newest first. Remove one you logged by mistake.</p>
        </>
      )}
      {/* Stays mounted when the list empties, so the Undo notice for the last removal stays too. */}
      <LogList logs={visible} categoryId={categoryId} idPrefix="stats-log" showDate />
      {logs.length > shown && (
        <button type="button" className="text-button show-more" onClick={() => setShown((n) => n + LOGS_PER_PAGE)}>
          Show {Math.min(LOGS_PER_PAGE, logs.length - shown)} more
          <span className="visually-hidden"> logged workouts</span>
        </button>
      )}
    </section>
  );
}

const weekLabel = (w: { start: string }, i: number, n: number) => (i === n - 1 ? "This wk" : shortDate(w.start));
const weekFull = (w: { start: string }, i: number, n: number) => (i === n - 1 ? `Week of ${longDate(w.start)} (this week)` : `Week of ${longDate(w.start)}`);
const dayDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const exerciseName = (id: string) => getExercise(id)?.name ?? id;

/** The workouts logged between two dates (inclusive), oldest first, as a list for a details panel. */
function workoutItems(logs: WorkoutLog[], start: string, end: string) {
  return logs
    .filter((l) => l.date >= start && l.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((l) => {
      const m = workoutMinutes(l);
      const names = [...new Set(l.items.map((i) => exerciseName(i.exerciseId)))];
      const moves = names.slice(0, 4).join(", ") + (names.length > 4 ? ` and ${names.length - 4} more` : "");
      return { title: l.name, meta: [dayDate(l.date), m ? hoursAndMinutes(m) : "", moves].filter(Boolean).join(" · ") };
    });
}

/** One day: each workout's exercises with what was done. */
function dayDetail(logs: WorkoutLog[], date: string, ticked: boolean) {
  const dayLogs = logs.filter((l) => l.date === date);
  const minutes = dayLogs.reduce((n, l) => n + (workoutMinutes(l) ?? 0), 0);
  return {
    title: fromISO(date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }),
    rows: [
      { label: "Workouts", value: String(dayLogs.length) },
      ...(minutes ? [{ label: "Time", value: hoursAndMinutes(minutes) }] : []),
    ],
    listTitle: dayLogs.length ? "What you did" : undefined,
    items: dayLogs.flatMap((l) =>
      l.items.map((i) => ({
        title: dayLogs.length > 1 ? `${exerciseName(i.exerciseId)} (${l.name})` : exerciseName(i.exerciseId),
        meta: [describeItem(i), ...cardioExtras(i)].filter(Boolean).join(", "),
      })),
    ),
    empty: ticked ? "Workout was ticked, with no workout logged." : "No workout this day.",
  };
}

type ChartProps = { logs: WorkoutLog[]; today: string; first: string };

function WeeklyChart({ days, today, first, logs }: ChartProps & { days: Set<string> }) {
  const { range, control } = useRange(today, first);
  const weeks = daysPerWeek(days, today, range.weeks);
  const total = weeks.reduce((n, w) => n + w.days, 0);
  const bestWeek = weeks.reduce((a, b) => (b.days > a.days ? b : a));
  const values = weeks.map((w) => w.days);
  const avg = rollingAverage(values, 4);
  const half = Math.floor(weeks.length / 2);
  const firstHalf = values.slice(0, half).reduce((a, b) => a + b, 0) / Math.max(1, half);
  const secondHalf = values.slice(half).reduce((a, b) => a + b, 0) / Math.max(1, weeks.length - half);
  const direction =
    Math.abs(secondHalf - firstHalf) < 0.3
      ? "Steady through the period."
      : secondHalf > firstHalf
        ? `Trending up: ${round1(secondHalf)} a week lately, from ${round1(firstHalf)} earlier.`
        : `Trending down: ${round1(secondHalf)} a week lately, from ${round1(firstHalf)} earlier.`;
  const summary =
    total === 0
      ? `No workout days ${range.within}.`
      : `${plural(total, "workout day")} ${range.within}, about ${round1(total / weeks.length)} a week. ${direction} ` +
        `Best week: ${plural(bestWeek.days, "day")}, the week of ${longDate(bestWeek.start)}.`;
  return (
    <TrendChart
      title="Workout days per week"
      controls={control}
      summary={summary}
      kind="columns"
      points={weeks.map((w, i) => ({
        key: w.start,
        label: weekLabel(w, i, weeks.length),
        fullLabel: weekFull(w, i, weeks.length),
        value: w.days,
        detail: {
          listTitle: "Workouts",
          items: workoutItems(logs, w.start, addDays(w.start, 6)),
          empty: w.days ? "Workout was ticked, with no workout logged." : "No workouts this week.",
        },
      }))}
      format={(v) => plural(Math.round(v * 10) / 10, "day")}
      axisFormat={(v) => String(v)}
      average={avg}
      seriesLabel="Days that week"
      averageLabel="4-week average"
      columnLabel="Week"
      valueLabel="Workout days"
    />
  );
}

function WeeklyTimeChart({ logs, today, first }: ChartProps) {
  const { range, control } = useRange(today, first);
  const weeks = minutesPerWeek(logs, today, range.weeks);
  const total = weeks.reduce((n, w) => n + w.minutes, 0);
  const bestWeek = weeks.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  // Charted in hours so the axis reads in round hours.
  const avg = rollingAverage(
    weeks.map((w) => w.minutes / 60),
    4,
  );
  const summary =
    `${hoursAndMinutes(total)} of workouts ${range.within}, about ${hoursAndMinutes(Math.round(total / weeks.length))} a week. ` +
    `This week so far: ${hoursAndMinutes(weeks[weeks.length - 1].minutes)}. ` +
    `Most: ${hoursAndMinutes(bestWeek.minutes)}, the week of ${longDate(bestWeek.start)}.`;
  return (
    <TrendChart
      title="Workout time per week"
      controls={control}
      summary={summary}
      kind="area"
      points={weeks.map((w, i) => ({
        key: w.start,
        label: weekLabel(w, i, weeks.length),
        fullLabel: weekFull(w, i, weeks.length),
        value: w.minutes / 60,
        detail: { listTitle: "Workouts", items: workoutItems(logs, w.start, addDays(w.start, 6)), empty: "No workouts this week." },
      }))}
      format={(v) => hoursAndMinutes(Math.round(v * 60))}
      axisFormat={(v) => `${v} hr`}
      average={avg}
      seriesLabel="Minutes that week"
      averageLabel="4-week average"
      columnLabel="Week"
      valueLabel="Time"
    />
  );
}

const WEEKDAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

function Consistency({ logs, days, today, first }: ChartProps & { days: Set<string> }) {
  const minutes = useMemo(() => minutesByDay(logs), [logs]);
  const { range, control } = useRange(today, first);
  const weeks = Array.from({ length: range.weeks }, (_, i) => addDays(range.start, i * 7));
  const start = weeks[0];
  let total = 0;
  let worked = 0;
  const byDow = [0, 0, 0, 0, 0, 0, 0];
  for (let d = start; d <= today; d = addDays(d, 1)) {
    total++;
    if (days.has(d)) {
      worked++;
      byDow[fromISO(d).getDay()]++;
    }
  }
  const top = byDow.indexOf(Math.max(...byDow));
  const quiet = byDow.indexOf(Math.min(...byDow));
  const summary =
    worked === 0
      ? `No workout days ${range.within}.`
      : `You worked out on ${worked} of ${total} days ${range.within} (${Math.round((worked / total) * 100)}%). ` +
        `Most often on ${WEEKDAYS[top]}; least on ${WEEKDAYS[quiet]}. Darker squares are longer workouts.`;
  const level = (d: string) => {
    if (!days.has(d)) return 0;
    const m = minutes.get(d) ?? 0;
    return m >= 70 ? 4 : m >= 45 ? 3 : m >= 25 ? 2 : 1;
  };
  return (
    <ConsistencyCalendar
      weeks={weeks}
      level={level}
      today={today}
      summary={summary}
      controls={control}
      detail={(d) => dayDetail(logs, d, days.has(d))}
    />
  );
}

/** Minutes as m:ss, e.g. 9.2 → "9:12". */
/** A duration in minutes as a race time: "52:10", or "1:58:03" from an hour up. */
function durationText(min: number) {
  const total = Math.round(min * 60);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

function clock(min: number) {
  const total = Math.round(min * 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

const distanceText = (sport: Sport, v: number) => (sport === "swim" ? `${Math.round(v).toLocaleString()} m` : `${round1(v).toLocaleString()} mi`);
const paceUnit = (sport: Sport) => (sport === "ride" ? "mph" : sport === "swim" ? "/100 m" : "/mi");
const paceText = (sport: Sport, v: number) => (sport === "ride" ? `${round1(v)} mph` : `${clock(v)} ${paceUnit(sport)}`);
const paceAxis = (sport: Sport, v: number) => (sport === "ride" ? String(round1(v)) : clock(v));

/** "12 s faster per mile", "0.8 mph faster" — or slower. */
function paceChange(sport: Sport, recent: number, before: number) {
  if (sport === "ride") {
    const d = round1(recent - before);
    return { text: d === 0 ? "Same speed" : `${Math.abs(d)} mph ${d > 0 ? "faster" : "slower"}`, better: d > 0 ? true : d < 0 ? false : null };
  }
  const secs = Math.round((recent - before) * 60);
  const per = sport === "swim" ? "per 100 m" : "per mile";
  return { text: secs === 0 ? "Same pace" : `${Math.abs(secs)} s ${secs < 0 ? "faster" : "slower"} ${per}`, better: secs < 0 ? true : secs > 0 ? false : null };
}

const ROLLING = 5;

/** Distance and pace over time for running, biking and swimming, one sport at a time. */
/** Time in a zone: "42 min", "3 h 12 min". */
function zoneTime(sec: number) {
  if (sec <= 0) return "0 min";
  if (sec < 60) return "under 1 min";
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

/**
 * Time in each heart rate zone over the range, as one bar per zone. Zones come from Apple Health through Health Sync
 * (share of max heart rate); older workouts may carry Strava's own zones. Tap a zone for the outings that spent the most time in it.
 */
type ZoneFilter = "all" | ZoneKind;
const ZONE_FILTERS: { id: ZoneFilter; label: string; noun: string; plural: string }[] = [
  { id: "all", label: "All", noun: "workout", plural: "workouts" },
  { id: "run", label: "Running", noun: "run", plural: "runs" },
  { id: "ride", label: "Biking", noun: "ride", plural: "rides" },
  { id: "swim", label: "Swimming", noun: "swim", plural: "swims" },
  { id: "strength", label: "Strength", noun: "strength workout", plural: "strength workouts" },
];

/** Time in each heart rate zone, for any kind of workout that has zones. */
function HeartRateZonesCard({ logs, today, first }: ChartProps) {
  const [open, setOpen] = useState<number | null>(null);
  const [filterId, setFilterId] = useState<ZoneFilter>("all");
  const { range, picker: rangePicker } = useRange(today, first);
  const pickId = useId();
  const allEntries = useMemo(() => zoneEntries(logs), [logs]);
  const hasCardio = useMemo(() => sportsLogged(logs).length > 0, [logs]);
  if (!allEntries.length && !hasCardio) return null;
  const filter = ZONE_FILTERS.find((f) => f.id === filterId)!;
  const zoned = allEntries.filter((e) => e.date >= range.start && (filter.id === "all" || e.kind === filter.id));
  const Plural = filter.plural[0].toUpperCase() + filter.plural.slice(1);

  const controls = (
    <div className="filter-row">
      <div className="filter-pick">
        <label htmlFor={pickId}>Workout</label>
        <select id={pickId} value={filter.id} onChange={(e) => setFilterId(e.target.value as ZoneFilter)}>
          {ZONE_FILTERS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
      {rangePicker}
    </div>
  );

  let body: ReactNode;
  if (!zoned.length) {
    const ever = allEntries.some((e) => filter.id === "all" || e.kind === filter.id);
    body = (
      <p className="hint">
        {filter.id === "strength" && !ever
          ? "None of your strength workouts has heart rate zones yet. Zones come in from Apple Health through Health Sync."
          : ever
            ? `No ${filter.plural} with heart rate zones ${range.within}. Pick a longer stretch to see older ones.`
            : `Time in each zone comes in from Apple Health through Health Sync. None of your ${filter.plural} has it yet.`}
      </p>
    );
  } else {
    const totals = zoneTotals(zoned);
    const sum = totals.reduce((n, x) => n + x, 0) || 1;
    const pct = (x: number) => Math.round((x / sum) * 100);
    const max = Math.max(...totals);
    const top = totals.indexOf(max);
    const easy = pct(totals[0] + totals[1]);
    const hard = pct(totals[3] + totals[4]);
    const what = (e: ZoneEntry) => {
      const sport = e.kind === "run" || e.kind === "ride" || e.kind === "swim" ? e.kind : null;
      return sport && e.distance ? `${exerciseName(e.exerciseId)}, ${distanceText(sport, e.distance)}` : exerciseName(e.exerciseId);
    };
    const detailFor = (i: number) => {
      const inZone = zoned.filter((e) => e.zones[i] > 0).sort((x, y) => y.zones[i] - x.zones[i]);
      return {
        title: `Zone ${i + 1}: ${HR_ZONES[i]}`,
        rows: [
          { label: "Time in zone", value: zoneTime(totals[i]) },
          { label: "Share of zone time", value: `${pct(totals[i])}%` },
          { label: `${Plural} with time here`, value: `${inZone.length} of ${zoned.length}` },
          { label: `Average per ${filter.noun}`, value: zoneTime(totals[i] / zoned.length) },
        ],
        listTitle: `Most time in zone ${i + 1}`,
        items: inZone.slice(0, 8).map((e) => {
          const all = e.zones.reduce((n, x) => n + x, 0) || 1;
          return {
            title: `${longDate(e.date)}: ${what(e)}`,
            meta: `${zoneTime(e.zones[i])}, ${Math.round((e.zones[i] / all) * 100)}% of that ${filter.noun}`,
          };
        }),
        empty: `No ${filter.noun} spent time in zone ${i + 1}.`,
      };
    };
    body = (
      <>
        <p className="stat-summary">
          {`${zoneTime(sum)} in zones ${range.within}, over ${plural(zoned.length, filter.noun)}: ${easy}% easy (zones 1 and 2) and ` +
            `${hard}% hard (zones 4 and 5). Most of it was in zone ${top + 1}, ${HR_ZONES[top]}.`}
        </p>
        <ol className="zone-bars">
          {totals.map((sec, i) => (
            <li key={i}>
              <button type="button" className="zone-row" onClick={() => setOpen(i)}>
                <span className="zone-name">
                  Zone {i + 1} <span className="hint-inline">{HR_ZONES[i]}</span>
                </span>
                <span className="zone-value">
                  {zoneTime(sec)} · {pct(sec)}%
                </span>
                <span className="zone-track" aria-hidden="true">
                  <span className="zone-fill" style={{ width: sec > 0 ? `max(3px, ${(sec / max) * 100}%)` : 0 }} />
                </span>
              </button>
            </li>
          ))}
        </ol>
        <p className="hint">{`Tap a zone for its ${filter.plural}.`}</p>
        <DetailPanel detail={open != null ? detailFor(open) : null} onClose={() => setOpen(null)} />
      </>
    );
  }

  return (
    <section className="card stat-card" aria-labelledby="stat-zones">
      <h2 id="stat-zones">Time in heart rate zones</h2>
      {controls}
      {body}
    </section>
  );
}

function CardioProgress({ logs, today, first }: ChartProps) {
  const sports = useMemo(() => sportsLogged(logs), [logs]);
  const { range, picker: rangePicker } = useRange(today, first, "3m", true);
  const rangeStart = range.start;
  const [picked, setPicked] = useState<Sport | null>(null);
  const [bandId, setBandId] = useState<string>("all");
  const switchId = useId();
  const bandSwitchId = useId();
  if (!sports.length) return null;
  const sport = picked && sports.includes(picked) ? picked : sports[0];
  const sportAll = cardioActivities(logs, sport);
  // Runs can be narrowed to a distance category (5K, 10K, half marathon...): only categories with runs are offered.
  const bands = sport === "run" ? RUN_BANDS.filter((b) => sportAll.some((a) => a.distance > 0 && runBand(a.distance).id === b.id)) : [];
  const band = bands.find((b) => b.id === bandId) ?? null;
  const all = band ? sportAll.filter((a) => a.distance > 0 && runBand(a.distance).id === band.id) : sportAll;
  const names = band ? { ...SPORT_NAME[sport], noun: band.noun, plural: band.plural } : SPORT_NAME[sport];
  const activityRows = (a: CardioActivity, skip: "distance" | "pace" | "hr") => [
    { label: "Type", value: exerciseName(a.exerciseId) },
    ...(skip !== "distance" && a.distance ? [{ label: "Distance", value: distanceText(sport, a.distance) }] : []),
    ...(a.minutes ? [{ label: "Time", value: durationText(a.minutes) }] : []),
    ...(skip !== "pace" && a.pace ? [{ label: speed ? "Speed" : "Pace", value: paceText(sport, a.pace) }] : []),
    ...(skip !== "hr" && a.hr ? [{ label: "Avg heart rate", value: `${a.hr} bpm` }] : []),
    ...(a.zones ? [{ label: "Heart rate zones", value: a.zones.map((sec, i) => `Z${i + 1} ${zoneTime(sec)}`).join(", ") }] : []),
    ...(sport === "run" && !band && a.distance ? [{ label: "Category", value: runBand(a.distance).label }] : []),
  ];
  const acts = all.filter((a) => a.date >= rangeStart);
  const records = cardioRecords(sport, all);
  const totalDistance = acts.reduce((n, a) => n + a.distance, 0);
  const paced = acts.filter((a) => a.pace > 0);
  const avgPace = averagePace(sport, acts);
  const speed = sport === "ride";

  // Distance per day for a week, per week, or per month for a year.
  const monthly = range.monthly;
  const daily = range.daily;
  const periods = daily
    ? Array.from({ length: 7 }, (_, i) => {
        const d = addDays(today, i - 6);
        return { start: d, end: d };
      })
    : monthly
      ? lastMonths(today, range.months)
      : lastWeeks(today, range.weeks);
  const distances = perPeriod(acts, periods, (a) => a.distance);
  const busiest = distances.indexOf(Math.max(...distances));
  const periodWord = daily ? "day" : monthly ? "month" : "week";
  const periodLabel = (p: { start: string }, i: number) =>
    daily
      ? i === periods.length - 1
        ? "Today"
        : fromISO(p.start).toLocaleDateString(undefined, { weekday: "short" })
      : monthly
        ? fromISO(p.start).toLocaleDateString(undefined, { month: "short" })
        : weekLabel(p, i, periods.length);
  const periodFull = (p: { start: string }, i: number) =>
    daily
      ? longDate(p.start)
      : monthly
        ? fromISO(p.start).toLocaleDateString(undefined, { month: "long", year: "numeric" })
        : weekFull(p, i, periods.length);
  const busiestWhen = daily
    ? `on ${longDate(periods[busiest].start)}`
    : monthly
      ? `in ${periodFull(periods[busiest], busiest)}`
      : `the week of ${longDate(periods[busiest].start)}`;

  // Pace: each outing as a dot, with the average of the last few drawn through them.
  const paceAvg = rollingAverage(
    paced.map((a) => a.pace),
    ROLLING,
  );
  let paceSummary = "";
  if (paced.length >= 2) {
    const firstAvg = paceAvg[Math.min(ROLLING, paced.length) - 1]!;
    const lastAvg = paceAvg[paceAvg.length - 1]!;
    const c = paceChange(sport, lastAvg, firstAvg);
    // With no more outings than the average spans, there is nothing earlier to compare against.
    paceSummary =
      (paced.length <= ROLLING
        ? `Your ${paced.length} ${names.plural} ${range.within} averaged ${paceText(sport, averagePace(sport, paced))}.`
        : `Your last ${ROLLING} ${names.plural} averaged ${paceText(sport, lastAvg)}, ` +
          `against ${paceText(sport, firstAvg)} ${range.atStart}: ${c.better == null ? "no change" : c.text}.`) +
      (records.fastest ? ` ${speed ? "Fastest" : "Best pace"}: ${paceText(sport, records.fastest.pace)} on ${longDate(records.fastest.date)}.` : "");
  } else if (paced.length === 1) paceSummary = `One ${names.noun} with a time and distance so far: ${paceText(sport, paced[0].pace)}. Log more to see a trend.`;

  const withDist = acts.filter((a) => a.distance > 0);
  const distAvg = rollingAverage(
    withDist.map((a) => a.distance),
    ROLLING,
  );
  // Heart rate: each outing's average, with the average of the last few drawn through them.
  const withHr = acts.filter((a) => a.hr > 0);
  const hrAvg = rollingAverage(
    withHr.map((a) => a.hr),
    ROLLING,
  );
  const hrWeight = withHr.reduce((n, a) => n + (a.minutes || 1), 0);
  const hrOverall = withHr.length ? Math.round(withHr.reduce((n, a) => n + a.hr * (a.minutes || 1), 0) / hrWeight) : 0;
  const hrTop = withHr.reduce<CardioActivity | null>((a, b) => (!a || b.hr > a.hr ? b : a), null);
  const longestInRange = withDist.reduce<(typeof withDist)[number] | null>((a, b) => (!a || b.distance > a.distance ? b : a), null);

  return (
    <section className="card stat-card cardio-progress" aria-labelledby="stat-cardio">
      <h2 id="stat-cardio">Cardio progress</h2>
      <div className="filter-row">
        {sports.length > 1 && (
          <div className="filter-pick">
            <label htmlFor={switchId}>Sport</label>
            <select id={switchId} value={sport} onChange={(e) => setPicked(e.target.value as Sport)}>
              {sports.map((s) => (
                <option key={s} value={s}>
                  {SPORT_NAME[s].verb}
                </option>
              ))}
            </select>
          </div>
        )}
        {sport === "run" && bands.length > 1 && (
          <div className="filter-pick">
            <label htmlFor={bandSwitchId}>Distance</label>
            <select id={bandSwitchId} value={band ? band.id : "all"} onChange={(e) => setBandId(e.target.value)}>
              <option value="all">All runs</option>
              {bands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.short}
                </option>
              ))}
            </select>
          </div>
        )}
        {rangePicker}
      </div>
      {band && (
        <p className="hint">
          {band.label} counts runs of {band.range}.
        </p>
      )}

      {acts.length === 0 ? (
        <p className="hint">No {names.plural} {range.within}. Pick a longer stretch above to see older ones.</p>
      ) : (
        <>
          <dl className="stats stats-mini">
            <div>
              <dt>Distance</dt>
              <dd>{distanceText(sport, totalDistance)}</dd>
            </div>
            <div>
              <dt>{names.plural[0].toUpperCase() + names.plural.slice(1)}</dt>
              <dd>{acts.length}</dd>
            </div>
            {avgPace > 0 && (
              <div>
                <dt>Average {speed ? "speed" : "pace"}</dt>
                <dd>{paceText(sport, avgPace)}</dd>
              </div>
            )}
            {hrOverall > 0 && (
              <div>
                <dt>Avg heart rate</dt>
                <dd>{hrOverall} bpm</dd>
              </div>
            )}
            {longestInRange && (
              <div>
                <dt>Longest</dt>
                <dd>{distanceText(sport, longestInRange.distance)}</dd>
              </div>
            )}
          </dl>

          {withDist.length > 0 && (
            <TrendChart
              plain
              title={`Distance per ${periodWord}`}
              summary={
                `${distanceText(sport, totalDistance)} ${range.within}, about ${distanceText(sport, totalDistance / periods.length)} a ${periodWord}. ` +
                `Most: ${distanceText(sport, distances[busiest])}, ${busiestWhen}.`
              }
              kind="columns"
              points={periods.map((p, i) => ({
                key: p.start,
                label: periodLabel(p, i),
                fullLabel: periodFull(p, i),
                value: round2(distances[i]),
                detail: {
                  rows: [{ label: names.plural[0].toUpperCase() + names.plural.slice(1), value: String(acts.filter((a) => a.date >= p.start && a.date <= p.end).length) }],
                  listTitle: names.plural[0].toUpperCase() + names.plural.slice(1),
                  items: acts
                    .filter((a) => a.date >= p.start && a.date <= p.end)
                    .map((a) => ({
                      title: `${distanceText(sport, a.distance)}, ${dayDate(a.date)}`,
                      meta: [a.minutes ? durationText(a.minutes) : "", a.pace ? paceText(sport, a.pace) : "", a.hr ? `${a.hr} bpm` : ""].filter(Boolean).join(" · "),
                    })),
                  empty: daily ? `No ${names.plural} that day.` : `No ${names.plural} this ${periodWord}.`,
                },
              }))}
              format={(v) => distanceText(sport, v)}
              axisFormat={(v) => (sport === "swim" ? v.toLocaleString() : String(v))}
              columnLabel={daily ? "Day" : monthly ? "Month" : "Week"}
              valueLabel={`Distance (${sport === "swim" ? "m" : "mi"})`}
            />
          )}

          {paced.length > 0 && (
            <TrendChart
              plain
              title={speed ? "Speed per ride" : `Pace per ${names.noun}`}
              summary={paceSummary}
              kind="dots"
              domain={[rangeStart, today]}
              points={paced.map((a, i) => ({
                key: `${a.date}-${i}`,
                label: shortDate(a.date),
                fullLabel: `${longDate(a.date)}, ${distanceText(sport, a.distance)}`,
                date: a.date,
                value: a.pace,
                detail: { title: longDate(a.date), rows: activityRows(a, "pace") },
              }))}
              format={(v) => paceText(sport, v)}
              axisFormat={(v) => paceAxis(sport, v)}
              invert={!speed}
              average={paceAvg}
              seriesLabel={`Each ${names.noun}`}
              averageLabel={`${ROLLING}-${SPORT_NAME[sport].noun} average`}
              legendNote={speed ? "Higher is faster" : "Higher is faster (less time per " + (sport === "swim" ? "100 m" : "mile") + ")"}
              columnLabel={names.noun[0].toUpperCase() + names.noun.slice(1)}
              valueLabel={speed ? "Speed (mph)" : `Pace (${paceUnit(sport)})`}
              note={paced.length < acts.length ? `Only ${names.plural} with both a time and a distance have a ${speed ? "speed" : "pace"} (${paced.length} of ${acts.length}).` : undefined}
            />
          )}

          {withDist.length > 1 && (
            <TrendChart
              plain
              title={`Distance per ${names.noun}`}
              summary={
                (withDist.length <= ROLLING
                  ? `Your ${plural(withDist.length, names.noun, names.plural)} ${range.within} averaged ${distanceText(sport, distAvg[distAvg.length - 1]!)}. `
                  : `Your last ${ROLLING} ${names.plural} averaged ${distanceText(sport, distAvg[distAvg.length - 1]!)}, ` +
                    `against ${distanceText(sport, distAvg[ROLLING - 1]!)} ${range.atStart}. `) +
                (longestInRange ? `Longest: ${distanceText(sport, longestInRange.distance)} on ${longDate(longestInRange.date)}.` : "")
              }
              kind="dots"
              domain={[rangeStart, today]}
              points={withDist.map((a, i) => ({
                key: `${a.date}-${i}`,
                label: shortDate(a.date),
                fullLabel: longDate(a.date),
                date: a.date,
                value: round2(a.distance),
                detail: { rows: activityRows(a, "distance") },
              }))}
              format={(v) => distanceText(sport, v)}
              axisFormat={(v) => (sport === "swim" ? v.toLocaleString() : String(v))}
              zeroBased
              average={distAvg}
              seriesLabel={`Each ${names.noun}`}
              averageLabel={`${ROLLING}-${SPORT_NAME[sport].noun} average`}
              columnLabel={names.noun[0].toUpperCase() + names.noun.slice(1)}
              valueLabel={`Distance (${sport === "swim" ? "m" : "mi"})`}
            />
          )}
          {withHr.length > 0 && (
            <TrendChart
              plain
              title={`Heart rate per ${names.noun}`}
              summary={
                withHr.length < 2
                  ? `One ${names.noun} with heart rate so far: ${withHr[0].hr} bpm on average. Log more to see a trend.`
                  : (withHr.length <= ROLLING
                      ? `Your ${withHr.length} ${names.plural} ${range.within} averaged ${Math.round(hrAvg[hrAvg.length - 1]!)} bpm. `
                      : `Your last ${ROLLING} ${names.plural} averaged ${Math.round(hrAvg[hrAvg.length - 1]!)} bpm, ` +
                        `against ${Math.round(hrAvg[ROLLING - 1]!)} bpm ${range.atStart}. `) +
                    (hrTop ? `Highest average: ${hrTop.hr} bpm on ${longDate(hrTop.date)}.` : "")
              }
              kind="dots"
              domain={[rangeStart, today]}
              zeroBased={false}
              points={withHr.map((a, i) => ({
                key: `${a.date}-${i}`,
                label: shortDate(a.date),
                fullLabel: `${longDate(a.date)}, ${distanceText(sport, a.distance)}`,
                date: a.date,
                value: a.hr,
                detail: { title: longDate(a.date), rows: activityRows(a, "hr") },
              }))}
              format={(v) => `${Math.round(v)} bpm`}
              axisFormat={(v) => String(v)}
              average={hrAvg}
              seriesLabel={`Each ${names.noun}`}
              averageLabel={`${ROLLING}-${SPORT_NAME[sport].noun} average`}
              columnLabel={names.noun[0].toUpperCase() + names.noun.slice(1)}
              valueLabel="Avg heart rate (bpm)"
              wholeNumbers
              note={withHr.length < acts.length ? `${withHr.length} of ${acts.length} ${names.plural} have a heart rate.` : undefined}
            />
          )}
        </>
      )}

      {(records.longest || records.fastest || records.bestWeek) && (
        <>
          <h3>{band ? `${band.label} records` : `${names.verb} records`}</h3>
          <ul className="record-list">
            {records.longest && (
              <li>
                <span>Longest {names.noun}</span>
                <strong>{distanceText(sport, records.longest.distance)}</strong>
                <span className="hint-inline">{mediumDate(records.longest.date)}</span>
              </li>
            )}
            {records.fastest && (
              <li>
                <span>{speed ? "Fastest ride" : "Best pace"}</span>
                <strong>{paceText(sport, records.fastest.pace)}</strong>
                <span className="hint-inline">
                  {distanceText(sport, records.fastest.distance)}, {mediumDate(records.fastest.date)}
                </span>
              </li>
            )}
            {!band && records.bestWeek && Math.abs(records.bestWeek.distance - (records.longest?.distance ?? 0)) > 0.01 && (
              <li>
                <span>Biggest week</span>
                <strong>{distanceText(sport, records.bestWeek.distance)}</strong>
                <span className="hint-inline">week of {mediumDate(records.bestWeek.start)}</span>
              </li>
            )}
          </ul>
        </>
      )}
    </section>
  );
}

type GroupMeasure = "time" | "days" | "volume" | "last";
const GROUP_MEASURES: { id: GroupMeasure; label: string }[] = [
  { id: "time", label: "Time" },
  { id: "days", label: "Days trained" },
  { id: "volume", label: "Volume" },
  { id: "last", label: "Last trained" },
];

const daysAgo = (today: string, date: string) => Math.round((fromISO(today).getTime() - fromISO(date).getTime()) / 86400000);
const agoText = (n: number) => (n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`);
const lbText = (v: number) => `${Math.round(v).toLocaleString()} lb`;

/** Muscle groups: estimated time, days trained, volume, or how long since each was trained. Tap a group for its exercises. */
function MuscleGroups({ logs, today, first }: ChartProps) {
  const [measure, setMeasure] = useState<GroupMeasure>("time");
  const [open, setOpen] = useState<string | null>(null);
  const { range, picker: rangePicker } = useRange(today, first);
  const pickId = useId();
  // Cardio has its own sections, so it stays out of the muscle groups.
  const inRange = useMemo(() => muscleGroupStats(logs.filter((l) => l.date >= range.start)).filter((g) => g.group !== "Cardio"), [logs, range.start]);
  const ever = useMemo(() => muscleGroupStats(logs).filter((g) => g.group !== "Cardio"), [logs]);
  const isLast = measure === "last";
  const stats = isLast ? ever : inRange;

  const valueOf = (g: GroupStat) =>
    measure === "time" ? g.minutes : measure === "days" ? g.days : measure === "volume" ? g.volume : daysAgo(today, g.last);
  const textOf = (g: GroupStat) =>
    measure === "time"
      ? hoursAndMinutes(Math.round(g.minutes))
      : measure === "days"
        ? plural(g.days, "day")
        : measure === "volume"
          ? lbText(g.volume)
          : agoText(daysAgo(today, g.last));
  const rows = stats.filter((g) => valueOf(g) > 0 || isLast).sort((a, b) => valueOf(b) - valueOf(a));
  const max = Math.max(1, ...rows.map(valueOf));

  const controls = (
    <div className="filter-row">
      <div className="filter-pick">
        <label htmlFor={pickId}>Measure</label>
        <select id={pickId} value={measure} onChange={(e) => setMeasure(e.target.value as GroupMeasure)}>
          {GROUP_MEASURES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
      {!isLast && rangePicker}
    </div>
  );

  let summary = "";
  if (rows.length) {
    const top = rows[0];
    const name = top.group.toLowerCase();
    if (measure === "time") {
      const total = rows.reduce((n, g) => n + g.minutes, 0);
      summary = `About ${hoursAndMinutes(Math.round(total))} ${range.within}. Most went to ${name}: ${hoursAndMinutes(Math.round(top.minutes))}, ${Math.round((top.minutes / total) * 100)}%.`;
    } else if (measure === "days") {
      summary = `${top.group} came up most often ${range.within}: on ${plural(top.days, "day")}.`;
    } else if (measure === "volume") {
      summary = `${lbText(rows.reduce((n, g) => n + g.volume, 0))} lifted ${range.within}, most of it ${name}: ${lbText(top.volume)}.`;
    } else {
      const fresh = rows[rows.length - 1];
      summary =
        top === fresh
          ? `You last trained ${name} ${agoText(daysAgo(today, top.last))}.`
          : `Longest since: ${name}, ${agoText(daysAgo(today, top.last))}. Most recent: ${fresh.group.toLowerCase()}, ${agoText(daysAgo(today, fresh.last))}.`;
    }
  }

  const detailFor = (groupName: string) => {
    const g = stats.find((x) => x.group === groupName);
    if (!g) return null;
    const exercises = [...g.exercises].sort((a, b) => b.minutes - a.minutes || b.days - a.days || b.sets - a.sets);
    return {
      title: g.group,
      rows: [
        ...(g.minutes > 0 ? [{ label: "Time (estimated)", value: hoursAndMinutes(Math.round(g.minutes)) }] : []),
        { label: "Days trained", value: String(g.days) },
        { label: "Sets", value: String(g.sets) },
        ...(g.volume > 0 ? [{ label: "Volume", value: lbText(g.volume) }] : []),
        { label: "Last trained", value: `${longDate(g.last)} (${agoText(daysAgo(today, g.last))})` },
      ],
      listTitle: "Exercises",
      items: exercises.slice(0, 10).map((e) => ({
        title: exerciseName(e.id),
        meta: [plural(e.days, "day"), plural(e.sets, "set"), e.minutes >= 1 ? `about ${hoursAndMinutes(Math.round(e.minutes))}` : ""]
          .filter(Boolean)
          .join(", "),
      })),
      empty: "No exercises.",
    };
  };

  return (
    <section className="card stat-card" aria-labelledby="stat-groups">
      <h2 id="stat-groups">Muscle groups</h2>
      {controls}
      {rows.length ? (
        <>
          <p className="stat-summary">{summary}</p>
          <ol className="zone-bars">
            {rows.map((g) => (
              <li key={g.group}>
                <button type="button" className="zone-row" onClick={() => setOpen(g.group)}>
                  <span className="zone-name">{g.group}</span>
                  <span className="zone-value">{textOf(g)}</span>
                  <span className="zone-track" aria-hidden="true">
                    <span className="zone-fill" style={{ width: valueOf(g) > 0 ? `max(3px, ${(valueOf(g) / max) * 100}%)` : 0 }} />
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <DetailPanel detail={open ? detailFor(open) : null} onClose={() => setOpen(null)} />
        </>
      ) : (
        <p className="hint">
          {stats.length
            ? measure === "time"
              ? `No workouts with a total time ${range.within}.`
              : `Nothing with a weight ${range.within}.`
            : isLast
              ? "No exercises logged yet."
              : `No exercises logged ${range.within}.`}
        </p>
      )}
    </section>
  );
}

function YourWorkouts({ logs, today, first }: ChartProps) {
  const { range, control } = useRange(today, first);
  const workouts = workoutCounts(logs.filter((l) => l.date >= range.start)).slice(0, 6);
  return (
    <section className="card stat-card" aria-labelledby="stat-workouts">
      <h2 id="stat-workouts">Your workouts</h2>
      {control}
      {workouts.length ? (
        <>
          <RowBars
            caption="Times each workout was done"
            nameHeader="Workout"
            valueHeader="Times"
            rows={workouts.map((w) => ({ label: w.label, value: w.value, tag: w.guided ? "Guided" : "Custom" }))}
          />
        </>
      ) : (
        <p className="hint">No workouts logged {range.within}.</p>
      )}
    </section>
  );
}

/** Short names for the chart switch on cardio exercises. */
const METRIC_SHORT: Record<Metric, string> = {
  weight: "Weight",
  volume: "Volume",
  reps: "Reps",
  seconds: "Time",
  distance: "Distance",
  minutes: "Minutes",
  hr: "Heart rate",
  power: "Power",
  calories: "Calories",
};


function ExerciseProgress({ logs, today, first }: ChartProps) {
  const { range, control: rangeControl } = useRange(today, first, "all");
  const exercises = useMemo(() => loggedExercises(logs), [logs]);
  const [picked, setPicked] = useState(exercises[0]?.id ?? "");
  const pickerId = useId();
  const [chosen, setChosen] = useState<Metric | null>(null);
  const id = exercises.some((e) => e.id === picked) ? picked : exercises[0]?.id;

  const picker = (
    <div className="field-stack">
      <label htmlFor={pickerId}>Exercise</label>
      <select id={pickerId} value={id} onChange={(e) => setPicked(e.target.value)}>
        {exercises.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name} ({plural(e.sessions, "day")})
          </option>
        ))}
      </select>
    </div>
  );

  if (!id) return null;
  const name = exercises.find((e) => e.id === id)!.name;
  const { sessions: allSessions, metric: defaultMetric, metrics, unit: distUnit } = exerciseHistory(logs, id);
  const sessions = allSessions.filter((s) => s.date >= range.start);
  const metric = chosen && metrics.includes(chosen) ? chosen : defaultMetric;
  const metricLabel = metric === "distance" && distUnit ? `${METRIC_LABEL.distance} (${distUnit})` : metric && METRIC_LABEL[metric];
  // Days logged without this number (say, a guided workout with no weight) stay out of the chart, not shown as 0.
  const charted = metric ? sessions.filter((s) => metricValue(s, metric) > 0) : [];

  const unitOf = (m: Metric) =>
    m === "weight" || m === "volume"
      ? " lb"
      : m === "reps"
        ? " reps"
        : m === "seconds"
          ? " s"
          : m === "distance"
            ? ` ${distUnit}`
            : m === "hr"
              ? " bpm"
              : m === "power"
                ? " W"
                : m === "calories"
                  ? " kcal"
                  : " min";
  let summary = "";
  if (metric && charted.length) {
    const unit = unitOf(metric);
    const value = (s: (typeof sessions)[number]) => round2(metricValue(s, metric));
    const withValue = sessions.filter((s) => metricValue(s, metric) > 0);
    const first = withValue[0];
    const last = withValue[withValue.length - 1];
    const top = withValue.reduce((a, b) => (metricValue(b, metric) > metricValue(a, metric) ? b : a));
    const label = metric === "weight" ? "top weight" : metric === "volume" ? "volume" : METRIC_LABEL[metric].toLowerCase();
    summary =
      withValue.length < 2
        ? `${name}, ${label}: ${value(last)}${unit} on ${longDate(last.date)}. Log it again to see a trend.`
        : `${name}, ${label}: ${value(first)}${unit} on ${longDate(first.date)}, ` +
          `${value(last)}${unit} most recently on ${longDate(last.date)}. ` +
          `${metric === "hr" ? "Highest" : "Best"}: ${value(top)}${unit} on ${longDate(top.date)}.`;
  }

  return (
    <section className="card stat-card" aria-labelledby="stat-exercise">
      <h2 id="stat-exercise">Exercise progress</h2>
      {picker}

      {metrics.length > 1 && metric && (
        <div className="set-style chart-metric">
          <span className="set-style-label" id={`${pickerId}-metric`}>
            Chart
          </span>
          <div className="type-switch" role="group" aria-labelledby={`${pickerId}-metric`}>
            {metrics.map((m) => (
              <button key={m} type="button" className={metric === m ? "on" : ""} aria-pressed={metric === m} onClick={() => setChosen(m)}>
                {METRIC_SHORT[m]}
              </button>
            ))}
          </div>
        </div>
      )}
      {rangeControl}
      {metric && charted.length ? (
        <TrendChart
          title={`${name}: ${metricLabel!.toLowerCase()} over time`}
          summary={summary}
          columnLabel="Date"
          valueLabel={metricLabel!}
          plain
          kind="line"
          zeroBased={false}
          points={charted.map((s) => ({
            key: s.date,
            label: shortDate(s.date),
            fullLabel: longDate(s.date),
            value: round1(metricValue(s, metric)),
            detail: {
              rows: [
                ...(s.detail ? [{ label: "What you did", value: s.detail }] : []),
                ...metrics
                  .filter((m) => m !== metric && metricValue(s, m) > 0)
                  .map((m) => ({ label: METRIC_SHORT[m], value: `${round1(metricValue(s, m)).toLocaleString()}${unitOf(m)}` })),
                ...(s.topEffort ? [{ label: "Hardest set (RPE)", value: String(s.topEffort) }] : []),
              ],
            },
          }))}
          format={(v) => `${round1(v).toLocaleString()}${unitOf(metric)}`}
          axisFormat={(v) => v.toLocaleString()}
          average={charted.length >= 8 ? rollingAverage(charted.map((s) => metricValue(s, metric)), 4) : undefined}
          seriesLabel={charted.length >= 8 ? "Each day" : undefined}
          averageLabel={charted.length >= 8 ? "4-day average" : undefined}
          note={charted.length < sessions.length ? `${plural(sessions.length - charted.length, "day")} logged without this number ${sessions.length - charted.length === 1 ? "isn\u2019t" : "aren\u2019t"} charted.` : undefined}
        />
      ) : metric && allSessions.some((x) => metricValue(x, metric) > 0) ? (
        <p className="hint">
          No {name.toLowerCase()} {range.within}. Pick a longer stretch to see older days.
        </p>
      ) : (
        <p className="hint">{name} was logged without numbers, so there&apos;s no trend to show yet.</p>
      )}

    </section>
  );
}

/** A real table whose number cells also draw a bar, so it reads the same with or without sight. */
function RowBars({
  caption,
  nameHeader,
  valueHeader,
  rows,
}: {
  caption: string;
  nameHeader: string;
  valueHeader: string;
  rows: { label: string; value: number; tag?: string }[];
}) {
  const top = Math.max(1, ...rows.map((r) => r.value));
  return (
    <table className="row-bars">
      <caption className="visually-hidden">{caption}</caption>
      <thead className="visually-hidden">
        <tr>
          <th scope="col">{nameHeader}</th>
          <th scope="col">{valueHeader}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <th scope="row">
              {r.label}
              {r.tag && <span className="row-tag"> · {r.tag}</span>}
            </th>
            <td>
              <span className="row-bar-wrap">
                <span className="row-bar" data-heat={heatOf(r.value, rows.map((x) => x.value))} style={{ width: `${(r.value / top) * 100}%` }} aria-hidden="true" />
                <span className="row-value">{r.value}</span>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
