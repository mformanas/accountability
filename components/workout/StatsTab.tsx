"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { applyLogChange, LogChange, useLogChanges } from "@/lib/logEvents";
import { workoutApi } from "@/lib/workoutApi";
import { getExercise, type WorkoutLog } from "@/lib/workouts";
import {
  cardioHeartRate,
  daysPerWeek,
  distanceTotals,
  exerciseHistory,
  loggedExercises,
  METRIC_LABEL,
  type Metric,
  metricValue,
  minutesPerWeek,
  setsByGroup,
  streaks,
  timeTotals,
  workoutCounts,
} from "@/lib/workoutStats";
import { LogList } from "./LogList";

const WEEKS = 8;
const SESSIONS_IN_CHART = 8;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const shortDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const longDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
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

function StatsBody({ logs, days, today }: { logs: WorkoutLog[]; days: Set<string>; today: string }) {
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
  const weeks = daysPerWeek(days, today, WEEKS);
  const thisWeek = weeks[weeks.length - 1].days;
  const time = timeTotals(logs);
  const timeWeeks = minutesPerWeek(logs, today, WEEKS);
  const timeThisWeek = timeWeeks[timeWeeks.length - 1].minutes;
  const distance = distanceTotals(logs);
  const heart = cardioHeartRate(logs, today);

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
          <dt>Current streak</dt>
          <dd>{plural(current, "day")}</dd>
        </div>
        <div>
          <dt>Best streak</dt>
          <dd>{plural(best, "day")}</dd>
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
        {time.cardio > 0 && (
          <div>
            <dt>Cardio logged</dt>
            <dd>{hoursAndMinutes(round1(time.cardio))}</dd>
          </div>
        )}
        {distance.run > 0 && (
          <div>
            <dt>Distance run</dt>
            <dd>{round1(distance.run).toLocaleString()} mi</dd>
          </div>
        )}
        {distance.ride > 0 && (
          <div>
            <dt>Distance cycled</dt>
            <dd>{round1(distance.ride).toLocaleString()} mi</dd>
          </div>
        )}
        {distance.swim > 0 && (
          <div>
            <dt>Distance swum</dt>
            <dd>{Math.round(distance.swim).toLocaleString()} yd</dd>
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

      <WeeklyChart weeks={weeks} />
      {timeWeeks.some((w) => w.minutes > 0) && <WeeklyTimeChart weeks={timeWeeks} />}
      {logs.length > 0 && <Breakdowns logs={logs} />}
      {logs.length > 0 && <ExerciseProgress logs={logs} />}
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

function WeeklyChart({ weeks }: { weeks: { start: string; days: number }[] }) {
  const total = weeks.reduce((n, w) => n + w.days, 0);
  const bestWeek = weeks.reduce((a, b) => (b.days > a.days ? b : a));
  const summary =
    total === 0
      ? `No workout days in the last ${WEEKS} weeks.`
      : `${plural(total, "workout day")} in the last ${WEEKS} weeks, about ${round1(total / WEEKS)} a week. ` +
        `This week so far: ${plural(weeks[weeks.length - 1].days, "day")}. ` +
        `Best week: ${plural(bestWeek.days, "day")}, the week of ${longDate(bestWeek.start)}.`;
  return (
    <BarChart
      title="Workout days per week"
      summary={summary}
      max={7}
      columnLabel="Week starting"
      valueLabel="Workout days"
      bars={weeks.map((w, i) => ({
        key: w.start,
        label: i === weeks.length - 1 ? "This wk" : shortDate(w.start),
        fullLabel: i === weeks.length - 1 ? `${longDate(w.start)} (this week)` : longDate(w.start),
        value: w.days,
      }))}
    />
  );
}

function WeeklyTimeChart({ weeks }: { weeks: { start: string; minutes: number; timed: number }[] }) {
  const total = weeks.reduce((n, w) => n + w.minutes, 0);
  const bestWeek = weeks.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  const summary =
    `${hoursAndMinutes(total)} of workouts in the last ${WEEKS} weeks, about ${hoursAndMinutes(Math.round(total / WEEKS))} a week. ` +
    `This week so far: ${hoursAndMinutes(weeks[weeks.length - 1].minutes)}. ` +
    `Most: ${hoursAndMinutes(bestWeek.minutes)}, the week of ${longDate(bestWeek.start)}.`;
  return (
    <BarChart
      title="Workout minutes per week"
      summary={summary}
      columnLabel="Week starting"
      valueLabel="Minutes"
      bars={weeks.map((w, i) => ({
        key: w.start,
        label: i === weeks.length - 1 ? "This wk" : shortDate(w.start),
        fullLabel: i === weeks.length - 1 ? `${longDate(w.start)} (this week)` : longDate(w.start),
        value: w.minutes,
      }))}
      note="Counts workouts with a total time; a cardio-only workout counts its minutes."
    />
  );
}

function Breakdowns({ logs }: { logs: WorkoutLog[] }) {
  const groups = setsByGroup(logs);
  const workouts = workoutCounts(logs).slice(0, 6);
  const totalSets = groups.reduce((n, g) => n + g.value, 0);
  return (
    <>
      <section className="card stat-card" aria-labelledby="stat-groups">
        <h2 id="stat-groups">Sets by muscle group</h2>
        <p className="hint">
          All time. {plural(totalSets, "set")} in total; most went to {groups[0].label.toLowerCase()}. An exercise logged
          without a set count counts as one set.
        </p>
        <RowBars caption="Sets by muscle group" nameHeader="Muscle group" valueHeader="Sets" rows={groups} />
      </section>

      <section className="card stat-card" aria-labelledby="stat-workouts">
        <h2 id="stat-workouts">Your workouts</h2>
        <p className="hint">All time, by how often you did each one.</p>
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
  reps: "Reps",
  seconds: "Time",
  distance: "Distance",
  minutes: "Minutes",
  hr: "Heart rate",
  power: "Power",
  calories: "Calories",
};

function ExerciseProgress({ logs }: { logs: WorkoutLog[] }) {
  const exercises = useMemo(() => loggedExercises(logs), [logs]);
  const [picked, setPicked] = useState(exercises[0]?.id ?? "");
  const pickerId = useId();
  const [chosen, setChosen] = useState<Metric | null>(null);
  const id = exercises.some((e) => e.id === picked) ? picked : exercises[0]?.id;
  if (!id) return null;
  const name = exercises.find((e) => e.id === id)!.name;
  const { sessions, metric: defaultMetric, metrics, unit: distUnit } = exerciseHistory(logs, id);
  const metric = chosen && metrics.includes(chosen) ? chosen : defaultMetric;
  const isCardio = getExercise(id)?.measure === "cardio";
  const metricLabel = metric === "distance" && distUnit ? `${METRIC_LABEL.distance} (${distUnit})` : metric && METRIC_LABEL[metric];
  // Days logged without this number (say, a guided workout with no weight) stay out of the chart, not shown as 0.
  const charted = metric ? sessions.filter((s) => metricValue(s, metric) > 0) : [];
  const recent = charted.slice(-SESSIONS_IN_CHART);

  let summary = "";
  if (metric) {
    const unit =
      metric === "weight"
        ? " lb"
        : metric === "reps"
          ? " reps"
          : metric === "seconds"
            ? " seconds"
            : metric === "distance"
              ? ` ${distUnit}`
              : metric === "hr"
                ? " bpm"
                : metric === "power"
                  ? " W"
                  : metric === "calories"
                    ? " kcal"
                    : " minutes";
    const value = (s: (typeof sessions)[number]) => round2(metricValue(s, metric));
    const withValue = sessions.filter((s) => metricValue(s, metric) > 0);
    const first = withValue[0];
    const last = withValue[withValue.length - 1];
    const top = withValue.reduce((a, b) => (metricValue(b, metric) > metricValue(a, metric) ? b : a));
    const label = metric === "weight" ? "top weight" : METRIC_LABEL[metric].toLowerCase();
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
        <BarChart
          title={`${name}: ${metricLabel!.toLowerCase()} per day`}
          summary={summary}
          columnLabel="Date"
          valueLabel={metricLabel!}
          plain
          bars={recent.map((s) => ({
            key: s.date,
            label: shortDate(s.date),
            fullLabel: longDate(s.date),
            value: round1(metricValue(s, metric)),
          }))}
          note={
            charted.length > SESSIONS_IN_CHART
              ? `Chart shows the last ${SESSIONS_IN_CHART} days; the table below has every day.`
              : charted.length < sessions.length
                ? "Days logged without this number are only in the table below."
                : undefined
          }
        />
      ) : (
        <p className="hint">{name} was logged without numbers, so there&apos;s no trend to show yet.</p>
      )}
      {metric !== "weight" && !isCardio && (
        <p className="hint">Log a weight for it in Workouts to see top weight and volume here.</p>
      )}

      <table className="stat-table">
        <caption>Every day you logged {name}, newest first</caption>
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

type Bar = { key: string; label: string; fullLabel: string; value: number };

/**
 * Column chart for phones. The bars are a picture for sighted people (each shows its number, so color isn't
 * needed); screen readers get the summary and the table, which sighted people can open too.
 */
function BarChart({
  title,
  summary,
  bars,
  max,
  columnLabel,
  valueLabel,
  note,
  plain,
}: {
  title: string;
  summary: string;
  bars: Bar[];
  max?: number;
  columnLabel: string;
  valueLabel: string;
  note?: string;
  /** Inside another card already, so no card of its own. */
  plain?: boolean;
}) {
  const headingId = useId();
  const top = Math.max(max ?? 0, ...bars.map((b) => b.value), 1);
  return (
    <section className={plain ? "stat-chart" : "card stat-card stat-chart"} aria-labelledby={headingId}>
      {plain ? (
        <h3 id={headingId}>{title}</h3>
      ) : (
        <h2 id={headingId}>{title}</h2>
      )}
      <p className="stat-summary">{summary}</p>
      <div className="bar-chart" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>
        {bars.map((b) => (
          <div key={b.key} className="bar-col">
            <span className="bar-value">{b.value}</span>
            <span className="bar-track">
              <span className={`bar${b.value ? "" : " is-zero"}`} style={{ height: `${(b.value / top) * 100}%` }} />
            </span>
            <span className="bar-label">{b.label}</span>
          </div>
        ))}
      </div>
      {note && <p className="hint">{note}</p>}
      <details className="stat-details">
        <summary>Show as a table</summary>
        <table className="stat-table">
          <caption className="visually-hidden">{title}</caption>
          <thead>
            <tr>
              <th scope="col">{columnLabel}</th>
              <th scope="col">{valueLabel}</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((b) => (
              <tr key={b.key}>
                <th scope="row">{b.fullLabel}</th>
                <td>{b.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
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
