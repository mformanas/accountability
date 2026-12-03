"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { applyLogChange, LogChange, useLogChanges } from "@/lib/logEvents";
import { workoutApi } from "@/lib/workoutApi";
import { cardioExtras, describeItem, getExercise, type WorkoutLog } from "@/lib/workouts";
import {
  averagePace,
  cardioActivities,
  cardioHeartRate,
  cardioRecords,
  daysPerWeek,
  exerciseHistory,
  lastMonths,
  lastVsBefore,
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
  type Period,
  groupEntries,
  groupsLogged,
  setsByGroup,
  SPORT_NAME,
  sportsLogged,
  streaks,
  timeTotals,
  workoutCounts,
  workoutMinutes,
} from "@/lib/workoutStats";
import type { Sport } from "@/lib/workouts";
import { LogList } from "./LogList";
import { ConsistencyCalendar, TrendChart } from "./TrendChart";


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
  if (!logs) return <p role="status">Loading your stats…</p>;

  return (
    <>
      <StatsBody logs={logs} days={days} today={today} />
      {/* Kept in one place whatever shows above, so an Undo notice survives the last log going. */}
      <LoggedWorkouts logs={logs} categoryId={categoryId} />
    </>
  );
}

type Range = "3m" | "6m" | "1y";
const RANGES: { id: Range; label: string; long: string; weeks: number; months: number }[] = [
  { id: "3m", label: "3 months", long: "the last 3 months", weeks: 13, months: 3 },
  { id: "6m", label: "6 months", long: "the last 6 months", weeks: 26, months: 6 },
  { id: "1y", label: "1 year", long: "the last year", weeks: 52, months: 12 },
];

function StatsBody({ logs, days, today }: { logs: WorkoutLog[]; days: Set<string>; today: string }) {
  const [rangeId, setRangeId] = useState<Range>("3m");
  const rangeLabelId = useId();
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

  const range = RANGES.find((r) => r.id === rangeId)!;
  const { current, best } = streaks(days, today);
  const weeks = daysPerWeek(days, today, range.weeks);
  const thisWeek = weeks[weeks.length - 1].days;
  const time = timeTotals(logs);
  const timeWeeks = minutesPerWeek(logs, today, range.weeks);
  const timeThisWeek = timeWeeks[timeWeeks.length - 1].minutes;
  const heart = cardioHeartRate(logs, today);
  const rangeStart = weeks[0].start;
  const inRange = logs.filter((l) => l.date >= rangeStart);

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
        {time.timed > 0 && (
          <div>
            <dt>Average workout</dt>
            <dd>{hoursAndMinutes(time.average)}</dd>
          </div>
        )}
        {heart && (
          <div>
            <dt>Cardio heart rate, 30 days</dt>
            <dd>{heart.bpm} bpm avg</dd>
          </div>
        )}
      </dl>
      <p className="hint stats-note">
        A day counts when you logged a workout or ticked Workout on the calendar.
        {time.timed > 0 &&
          time.timed < logs.length &&
          ` Time counts only workouts with a total time (${plural(time.timed, "workout")} of ${logs.length}).`}
      </p>

      <TrendsCard logs={logs} days={days} today={today} />

      <div className="set-style stats-range">
        <span className="set-style-label" id={rangeLabelId}>
          Charts show
        </span>
        <div className="type-switch" role="group" aria-labelledby={rangeLabelId}>
          {RANGES.map((r) => (
            <button key={r.id} type="button" className={r.id === rangeId ? "on" : ""} aria-pressed={r.id === rangeId} onClick={() => setRangeId(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <WeeklyChart weeks={weeks} rangeLong={range.long} logs={logs} />
      <Consistency logs={logs} days={days} weeks={weeks.map((w) => w.start)} today={today} rangeLong={range.long} />
      {timeWeeks.some((w) => w.minutes > 0) && <WeeklyTimeChart weeks={timeWeeks} rangeLong={range.long} logs={logs} />}
      <CardioProgress logs={logs} today={today} rangeStart={rangeStart} range={range} />
      {inRange.length > 0 && <Breakdowns logs={inRange} rangeLong={range.long} />}
      {logs.length > 0 && <ExerciseProgress logs={logs} today={today} range={range} />}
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
    empty: ticked ? "Workout was ticked on the calendar, with no workout logged." : "No workout this day.",
  };
}

function WeeklyChart({ weeks, rangeLong, logs }: { weeks: { start: string; days: number }[]; rangeLong: string; logs: WorkoutLog[] }) {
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
      ? `No workout days in ${rangeLong}.`
      : `${plural(total, "workout day")} in ${rangeLong}, about ${round1(total / weeks.length)} a week. ${direction} ` +
        `Best week: ${plural(bestWeek.days, "day")}, the week of ${longDate(bestWeek.start)}.`;
  return (
    <TrendChart
      title="Workout days per week"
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
          empty: w.days ? "Workout was ticked on the calendar, with no workout logged." : "No workouts this week.",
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

function WeeklyTimeChart({ weeks, rangeLong, logs }: { weeks: { start: string; minutes: number; timed: number }[]; rangeLong: string; logs: WorkoutLog[] }) {
  const total = weeks.reduce((n, w) => n + w.minutes, 0);
  const bestWeek = weeks.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  // Charted in hours so the axis reads in round hours.
  const avg = rollingAverage(
    weeks.map((w) => w.minutes / 60),
    4,
  );
  const summary =
    `${hoursAndMinutes(total)} of workouts in ${rangeLong}, about ${hoursAndMinutes(Math.round(total / weeks.length))} a week. ` +
    `This week so far: ${hoursAndMinutes(weeks[weeks.length - 1].minutes)}. ` +
    `Most: ${hoursAndMinutes(bestWeek.minutes)}, the week of ${longDate(bestWeek.start)}.`;
  return (
    <TrendChart
      title="Workout time per week"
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
      note="Counts workouts with a total time; a cardio-only workout counts its minutes."
    />
  );
}

const WEEKDAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

function Consistency({ logs, days, weeks, today, rangeLong }: { logs: WorkoutLog[]; days: Set<string>; weeks: string[]; today: string; rangeLong: string }) {
  const minutes = useMemo(() => minutesByDay(logs), [logs]);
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
      ? `No workout days in ${rangeLong}.`
      : `You worked out on ${worked} of ${total} days in ${rangeLong} (${Math.round((worked / total) * 100)}%). ` +
        `Most often on ${WEEKDAYS[top]}; least on ${WEEKDAYS[quiet]}. Darker squares are longer workouts.`;
  const level = (d: string) => {
    if (!days.has(d)) return 0;
    const m = minutes.get(d) ?? 0;
    return m >= 70 ? 4 : m >= 45 ? 3 : m >= 25 ? 2 : 1;
  };
  return (
    <ConsistencyCalendar weeks={weeks} level={level} today={today} summary={summary} detail={(d) => dayDetail(logs, d, days.has(d))} />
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

const distanceText = (sport: Sport, v: number) => (sport === "swim" ? `${Math.round(v).toLocaleString()} yd` : `${round1(v).toLocaleString()} mi`);
const paceUnit = (sport: Sport) => (sport === "ride" ? "mph" : sport === "swim" ? "/100 yd" : "/mi");
const paceText = (sport: Sport, v: number) => (sport === "ride" ? `${round1(v)} mph` : `${clock(v)} ${paceUnit(sport)}`);
const paceAxis = (sport: Sport, v: number) => (sport === "ride" ? String(round1(v)) : clock(v));

/** "12 s faster per mile", "0.8 mph faster" — or slower. */
function paceChange(sport: Sport, recent: number, before: number) {
  if (sport === "ride") {
    const d = round1(recent - before);
    return { text: d === 0 ? "Same speed" : `${Math.abs(d)} mph ${d > 0 ? "faster" : "slower"}`, better: d > 0 ? true : d < 0 ? false : null };
  }
  const secs = Math.round((recent - before) * 60);
  const per = sport === "swim" ? "per 100 yd" : "per mile";
  return { text: secs === 0 ? "Same pace" : `${Math.abs(secs)} s ${secs < 0 ? "faster" : "slower"} ${per}`, better: secs < 0 ? true : secs > 0 ? false : null };
}

function countChange(recent: number, before: number, show: (v: number) => string) {
  if (!before) return { text: recent ? "New this month" : "None", better: recent ? true : null };
  const pct = Math.round(((recent - before) / before) * 100);
  return {
    text: pct === 0 ? `Same as ${show(before)}` : `${pct > 0 ? "Up" : "Down"} ${Math.abs(pct)}% from ${show(before)}`,
    better: pct > 0 ? true : pct < 0 ? false : null,
  };
}

/** The last 30 days next to the 30 before, for the numbers that show whether things are moving. */
function TrendsCard({ logs, days, today }: { logs: WorkoutLog[]; days: Set<string>; today: string }) {
  type Row = { label: string; value: string; change: { text: string; better: boolean | null } };
  const rows: Row[] = [];
  const dayItems = [...days].map((date) => ({ date }));
  const d = lastVsBefore(dayItems, today);
  rows.push({ label: "Workout days", value: String(d.recent.length), change: countChange(d.recent.length, d.before.length, String) });
  const timed = logs.map((l) => ({ date: l.date, m: workoutMinutes(l) ?? 0 }));
  const t = lastVsBefore(timed, today);
  const tr = t.recent.reduce((n, x) => n + x.m, 0);
  const tb = t.before.reduce((n, x) => n + x.m, 0);
  if (tr || tb) rows.push({ label: "Workout time", value: hoursAndMinutes(tr), change: countChange(tr, tb, hoursAndMinutes) });
  for (const sport of sportsLogged(logs)) {
    const acts = cardioActivities(logs, sport);
    const s = lastVsBefore(acts, today);
    const dr = s.recent.reduce((n, a) => n + a.distance, 0);
    const db = s.before.reduce((n, a) => n + a.distance, 0);
    if (!dr && !db) continue;
    const name = SPORT_NAME[sport].verb;
    rows.push({ label: `${name} distance`, value: distanceText(sport, dr), change: countChange(dr, db, (v) => distanceText(sport, v)) });
    const pr = averagePace(sport, s.recent);
    const pb = averagePace(sport, s.before);
    if (pr && pb) rows.push({ label: `${name} ${sport === "ride" ? "speed" : "pace"}`, value: paceText(sport, pr), change: paceChange(sport, pr, pb) });
  }
  return (
    <section className="card stat-card" aria-labelledby="stat-trends">
      <h2 id="stat-trends">Last 30 days</h2>
      <p className="hint">Compared with the 30 days before.</p>
      <ul className="st-trends">
        {rows.map((r) => (
          <li key={r.label}>
            <span className="st-label">{r.label}</span>
            <span className="st-value">{r.value}</span>
            <span className={`st-change${r.change.better === true ? " is-up" : r.change.better === false ? " is-down" : ""}`}>
              <span aria-hidden="true">{r.change.better === true ? "▲ " : r.change.better === false ? "▼ " : ""}</span>
              {r.change.text}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const ROLLING = 5;

/** Distance and pace over time for running, biking and swimming, one sport at a time. */
function CardioProgress({
  logs,
  today,
  rangeStart,
  range,
}: {
  logs: WorkoutLog[];
  today: string;
  rangeStart: string;
  range: { long: string; weeks: number; months: number; id: string };
}) {
  const sports = useMemo(() => sportsLogged(logs), [logs]);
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
    ...(sport === "run" && !band && a.distance ? [{ label: "Category", value: runBand(a.distance).label }] : []),
  ];
  const acts = all.filter((a) => a.date >= rangeStart);
  const records = cardioRecords(sport, all);
  const totalDistance = acts.reduce((n, a) => n + a.distance, 0);
  const paced = acts.filter((a) => a.pace > 0);
  const avgPace = averagePace(sport, acts);
  const speed = sport === "ride";

  // Distance per week, or per month for a year.
  const monthly = range.id === "1y";
  const periods = monthly ? lastMonths(today, range.months) : lastWeeks(today, range.weeks);
  const distances = perPeriod(acts, periods, (a) => a.distance);
  const busiest = distances.indexOf(Math.max(...distances));
  const periodWord = monthly ? "month" : "week";
  const periodLabel = (p: { start: string }, i: number) =>
    monthly ? fromISO(p.start).toLocaleDateString(undefined, { month: "short" }) : weekLabel(p, i, periods.length);
  const periodFull = (p: { start: string }, i: number) =>
    monthly ? fromISO(p.start).toLocaleDateString(undefined, { month: "long", year: "numeric" }) : weekFull(p, i, periods.length);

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
    paceSummary =
      `Your last ${Math.min(ROLLING, paced.length)} ${names.plural} averaged ${paceText(sport, lastAvg)}, ` +
      `against ${paceText(sport, firstAvg)} at the start of ${range.long}: ${c.better == null ? "no change" : c.text}.` +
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
      {sports.length > 1 && (
        <div className="set-style chart-metric">
          <span className="set-style-label" id={switchId}>
            Sport
          </span>
          <div className="type-switch" role="group" aria-labelledby={switchId}>
            {sports.map((s) => (
              <button key={s} type="button" className={s === sport ? "on" : ""} aria-pressed={s === sport} onClick={() => setPicked(s)}>
                {SPORT_NAME[s].verb}
              </button>
            ))}
          </div>
        </div>
      )}

      {sport === "run" && bands.length > 1 && (
        <div className="set-style chart-metric">
          <span className="set-style-label" id={bandSwitchId}>
            Distance
          </span>
          <div className="type-switch run-bands" role="group" aria-labelledby={bandSwitchId}>
            <button type="button" className={!band ? "on" : ""} aria-pressed={!band} onClick={() => setBandId("all")}>
              All runs
            </button>
            {bands.map((b) => (
              <button key={b.id} type="button" className={band?.id === b.id ? "on" : ""} aria-pressed={band?.id === b.id} onClick={() => setBandId(b.id)}>
                {b.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {band && (
        <p className="hint">
          {band.label} counts runs of {band.range}.
        </p>
      )}

      {acts.length === 0 ? (
        <p className="hint">No {names.plural} in {range.long}. Pick a longer stretch above to see older ones.</p>
      ) : (
        <>
          <dl className="stats stats-mini">
            <div>
              <dt>Distance, {range.long.replace("the last ", "last ")}</dt>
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
                `${distanceText(sport, totalDistance)} in ${range.long}, about ${distanceText(sport, totalDistance / periods.length)} a ${periodWord}. ` +
                `Most: ${distanceText(sport, distances[busiest])}, ${monthly ? "in" : "the week of"} ${monthly ? periodFull(periods[busiest], busiest) : longDate(periods[busiest].start)}.`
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
                  empty: `No ${names.plural} this ${periodWord}.`,
                },
              }))}
              format={(v) => distanceText(sport, v)}
              axisFormat={(v) => (sport === "swim" ? v.toLocaleString() : String(v))}
              columnLabel={monthly ? "Month" : "Week"}
              valueLabel={`Distance (${sport === "swim" ? "yd" : "mi"})`}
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
              legendNote={speed ? "Higher is faster" : "Higher is faster (less time per " + (sport === "swim" ? "100 yd" : "mile") + ")"}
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
                `Your last ${Math.min(ROLLING, withDist.length)} ${names.plural} averaged ${distanceText(sport, distAvg[distAvg.length - 1]!)}, ` +
                `against ${distanceText(sport, distAvg[Math.min(ROLLING, withDist.length) - 1]!)} at the start of ${range.long}. ` +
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
              valueLabel={`Distance (${sport === "swim" ? "yd" : "mi"})`}
            />
          )}
          {withHr.length > 0 && (
            <TrendChart
              plain
              title={`Heart rate per ${names.noun}`}
              summary={
                withHr.length < 2
                  ? `One ${names.noun} with heart rate so far: ${withHr[0].hr} bpm on average. Log more to see a trend.`
                  : `Your last ${Math.min(ROLLING, withHr.length)} ${names.plural} averaged ${Math.round(hrAvg[hrAvg.length - 1]!)} bpm, ` +
                    `against ${Math.round(hrAvg[Math.min(ROLLING, withHr.length) - 1]!)} bpm at the start of ${range.long}. ` +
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
              note={
                `Each ${names.noun}'s average heart rate.` +
                (withHr.length < acts.length ? ` ${withHr.length} of ${acts.length} ${names.plural} have one.` : "")
              }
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

function Breakdowns({ logs, rangeLong }: { logs: WorkoutLog[]; rangeLong: string }) {
  const groups = setsByGroup(logs);
  const workouts = workoutCounts(logs).slice(0, 6);
  const totalSets = groups.reduce((n, g) => n + g.value, 0);
  return (
    <>
      <section className="card stat-card" aria-labelledby="stat-groups">
        <h2 id="stat-groups">Sets by muscle group</h2>
        <p className="hint">
          In {rangeLong}: {plural(totalSets, "set")}; most went to {groups[0].label.toLowerCase()}. An exercise logged
          without a set count counts as one set.
        </p>
        <RowBars caption="Sets by muscle group" nameHeader="Muscle group" valueHeader="Sets" rows={groups} />
      </section>

      <section className="card stat-card" aria-labelledby="stat-workouts">
        <h2 id="stat-workouts">Your workouts</h2>
        <p className="hint">In {rangeLong}, by how often you did each one.</p>
        <RowBars
          caption="Times each workout was done"
          nameHeader="Workout"
          valueHeader="Times"
          rows={workouts.map((w) => ({ label: w.label, value: w.value, tag: w.guided ? "Guided" : "Custom" }))}
        />
      </section>
    </>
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

type RangeInfo = { id: string; long: string; weeks: number; months: number };

function ExerciseProgress({ logs, today, range }: { logs: WorkoutLog[]; today: string; range: RangeInfo }) {
  const exercises = useMemo(() => loggedExercises(logs), [logs]);
  const groups = useMemo(() => groupsLogged(logs), [logs]);
  const [picked, setPicked] = useState(exercises[0]?.id ?? "");
  const pickerId = useId();
  const [chosen, setChosen] = useState<Metric | null>(null);
  const pickedGroup = picked.startsWith("group:") ? groups.find((g) => `group:${g.group}` === picked)?.group : undefined;
  const id = pickedGroup ? undefined : exercises.some((e) => e.id === picked) ? picked : exercises[0]?.id;

  const picker = (
    <div className="field-stack">
      <label htmlFor={pickerId}>Exercise or muscle group</label>
      <select id={pickerId} value={pickedGroup ? picked : id} onChange={(e) => setPicked(e.target.value)}>
        {groups.length > 0 && (
          <optgroup label="Muscle groups">
            {groups.map((g) => (
              <option key={g.group} value={`group:${g.group}`}>
                {g.group} ({plural(g.days, "day")})
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="Exercises">
          {exercises.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name} ({plural(e.sessions, "day")})
            </option>
          ))}
        </optgroup>
      </select>
    </div>
  );

  if (pickedGroup)
    return (
      <section className="card stat-card" aria-labelledby="stat-exercise">
        <h2 id="stat-exercise">Exercise progress</h2>
        {picker}
        <GroupProgress logs={logs} group={pickedGroup} today={today} range={range} />
      </section>
    );
  if (!id) return null;
  const name = exercises.find((e) => e.id === id)!.name;
  const { sessions, metric: defaultMetric, metrics, unit: distUnit } = exerciseHistory(logs, id);
  const metric = chosen && metrics.includes(chosen) ? chosen : defaultMetric;
  const isCardio = getExercise(id)?.measure === "cardio";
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
  if (metric) {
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
  const showVolume = sessions.some((s) => s.volume > 0);
  const showEffort = sessions.some((s) => s.topEffort > 0);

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
      {metric ? (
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
          note={charted.length < sessions.length ? "Days logged without this number are only in the table below." : undefined}
        />
      ) : (
        <p className="hint">{name} was logged without numbers, so there&apos;s no trend to show yet.</p>
      )}
      {metric !== "weight" && !isCardio && (
        <p className="hint">Log a weight for it in Workouts to see top weight and volume here.</p>
      )}

      <table className="stat-table">
        <caption className="visually-hidden">Every day you logged {name}, newest first</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">What you did</th>
            {showVolume && (
              <th scope="col">
                Volume <span className="hint-inline">(reps × lb, all sets)</span>
              </th>
            )}
            {showEffort && (
              <th scope="col">
                Hardest set <span className="hint-inline">(RPE)</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {[...sessions].reverse().map((s) => (
            <tr key={s.date}>
              <th scope="row">{shortDate(s.date)}</th>
              <td>{s.detail || "Logged"}</td>
              {showVolume && <td>{s.volume ? `${s.volume.toLocaleString()} lb` : "–"}</td>}
              {showEffort && <td>{s.topEffort || "–"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

type GroupMetric = "sets" | "volume" | "days";
const GROUP_METRIC_LABEL: Record<GroupMetric, string> = { sets: "Sets", volume: "Volume", days: "Days" };

/** One muscle group: how much of it you did each week (or month for a year), and how each of its exercises is going. */
function GroupProgress({ logs, group, today, range }: { logs: WorkoutLog[]; group: string; today: string; range: RangeInfo }) {
  const [chosen, setChosen] = useState<GroupMetric>("sets");
  const switchId = useId();
  const entries = useMemo(() => groupEntries(logs, group), [logs, group]);
  const monthly = range.id === "1y";
  const periods = monthly ? lastMonths(today, range.months) : lastWeeks(today, range.weeks);
  const periodWord = monthly ? "month" : "week";
  const inRange = entries.filter((e) => e.date >= periods[0].start);
  const hasVolume = inRange.some((e) => e.volume > 0);
  const metrics: GroupMetric[] = hasVolume ? ["sets", "volume", "days"] : ["sets", "days"];
  const metric = metrics.includes(chosen) ? chosen : "sets";
  const values = periods.map((p) => {
    const list = inRange.filter((e) => e.date >= p.start && e.date <= p.end);
    return metric === "days" ? new Set(list.map((e) => e.date)).size : list.reduce((n, e) => n + (metric === "sets" ? e.sets : e.volume), 0);
  });
  const show = (v: number) =>
    metric === "sets" ? plural(Math.round(v * 10) / 10, "set") : metric === "days" ? plural(Math.round(v * 10) / 10, "day") : `${Math.round(v).toLocaleString()} lb`;
  const total = values.reduce((a, b) => a + b, 0);
  const half = Math.floor(values.length / 2);
  const firstHalf = values.slice(0, half).reduce((a, b) => a + b, 0) / Math.max(1, half);
  const secondHalf = values.slice(half).reduce((a, b) => a + b, 0) / Math.max(1, values.length - half);
  const busiest = values.indexOf(Math.max(...values));
  const label = (p: Period, i: number) =>
    monthly ? fromISO(p.start).toLocaleDateString(undefined, { month: "short" }) : weekLabel(p, i, periods.length);
  const full = (p: Period, i: number) =>
    monthly ? fromISO(p.start).toLocaleDateString(undefined, { month: "long", year: "numeric" }) : weekFull(p, i, periods.length);
  const what = metric === "volume" ? "volume (reps × lb)" : metric === "sets" ? "sets" : "days trained";
  const summary =
    total === 0
      ? `No ${group.toLowerCase()} exercises in ${range.long}.`
      : `${group}, ${what}: about ${show(total / periods.length)} a ${periodWord} in ${range.long}. ` +
        (Math.abs(secondHalf - firstHalf) < Math.max(0.5, firstHalf * 0.08)
          ? "Steady through the period. "
          : `${secondHalf > firstHalf ? "Up" : "Down"} to ${show(secondHalf)} a ${periodWord} lately, from ${show(firstHalf)} earlier. `) +
        `Most: ${show(values[busiest])}, ${monthly ? "in" : "the week of"} ${monthly ? full(periods[busiest], busiest) : longDate(periods[busiest].start)}.`;

  // Each exercise in the group: days logged and top weight, first and latest.
  const byExercise = new Map<string, { days: Set<string>; first: number; last: number; best: number }>();
  for (const e of inRange) {
    const row = byExercise.get(e.exerciseId) ?? { days: new Set<string>(), first: 0, last: 0, best: 0 };
    row.days.add(e.date);
    if (e.topWeight) {
      if (!row.first) row.first = e.topWeight;
      row.last = e.topWeight;
      row.best = Math.max(row.best, e.topWeight);
    }
    byExercise.set(e.exerciseId, row);
  }
  const rows = [...byExercise].sort((a, b) => b[1].days.size - a[1].days.size);

  return (
    <>
      {metrics.length > 1 && (
        <div className="set-style chart-metric">
          <span className="set-style-label" id={switchId}>
            Chart
          </span>
          <div className="type-switch" role="group" aria-labelledby={switchId}>
            {metrics.map((m) => (
              <button key={m} type="button" className={metric === m ? "on" : ""} aria-pressed={metric === m} onClick={() => setChosen(m)}>
                {GROUP_METRIC_LABEL[m]}
              </button>
            ))}
          </div>
        </div>
      )}
      <TrendChart
        plain
        title={`${group}: ${what} per ${periodWord}`}
        summary={summary}
        kind="columns"
        points={periods.map((p, i) => {
          const list = inRange.filter((e) => e.date >= p.start && e.date <= p.end);
          const sets = list.reduce((n, e) => n + e.sets, 0);
          const volume = list.reduce((n, e) => n + e.volume, 0);
          const perExercise = new Map<string, { sets: number; days: Set<string>; top: number }>();
          for (const e of list) {
            const r = perExercise.get(e.exerciseId) ?? { sets: 0, days: new Set<string>(), top: 0 };
            r.sets += e.sets;
            r.days.add(e.date);
            r.top = Math.max(r.top, e.topWeight);
            perExercise.set(e.exerciseId, r);
          }
          return {
            key: p.start,
            label: label(p, i),
            fullLabel: full(p, i),
            value: values[i],
            detail: {
              rows: [
                ...(metric !== "sets" ? [{ label: "Sets", value: String(sets) }] : []),
                ...(metric !== "volume" && volume ? [{ label: "Volume", value: `${volume.toLocaleString()} lb` }] : []),
                ...(metric !== "days" ? [{ label: "Days trained", value: String(new Set(list.map((e) => e.date)).size) }] : []),
              ],
              listTitle: "Exercises",
              items: [...perExercise].map(([exId, r]) => ({
                title: exerciseName(exId),
                meta: [plural(r.sets, "set"), plural(r.days.size, "day"), r.top ? `top ${r.top} lb` : ""].filter(Boolean).join(" · "),
              })),
              empty: `No ${group.toLowerCase()} exercises this ${periodWord}.`,
            },
          };
        })}
        format={show}
        axisFormat={(v) => v.toLocaleString()}
        average={periods.length > 4 ? rollingAverage(values, 4) : undefined}
        seriesLabel={periods.length > 4 ? `Each ${periodWord}` : undefined}
        averageLabel={periods.length > 4 ? `4-${periodWord} average` : undefined}
        columnLabel={monthly ? "Month" : "Week"}
        valueLabel={GROUP_METRIC_LABEL[metric]}
      />
      <table className="stat-table">
        <caption className="visually-hidden">{group} exercises, most logged first</caption>
        <thead>
          <tr>
            <th scope="col">Exercise</th>
            <th scope="col">Days</th>
            <th scope="col">Top weight</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([exId, r]) => (
            <tr key={exId}>
              <th scope="row">{exerciseName(exId)}</th>
              <td>{r.days.size}</td>
              <td className="nowrap">
                {r.best
                  ? r.first === r.last
                    ? `${r.last} lb`
                    : `${r.first} → ${r.last} lb${r.best > r.last ? ` (best ${r.best})` : ""}`
                  : "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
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
                <span className="row-bar" style={{ width: `${(r.value / top) * 100}%` }} aria-hidden="true" />
                <span className="row-value">{r.value}</span>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
