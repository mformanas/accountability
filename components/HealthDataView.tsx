"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { EARLIEST } from "@/lib/firstEntry";
import { addDays, formatLong, formatMonth, monthGrid, monthOf, sameMonth, shiftMonth, todayISO, type Month } from "@/lib/dates";
import { HEALTH_WORKOUT_COLUMNS, itemForHealth } from "@/lib/healthImport";
import { HEALTH_GROUPS, describeMetric, hoursMinutes } from "@/lib/healthMetrics";
import type { HealthRows } from "@/lib/store/types";
import type { HealthSteps } from "@/lib/steps";
import { cardioExtras, describeItem, getExercise } from "@/lib/workouts";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
type Row = Record<string, string>;

const clockTime = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
};

/** What arrived for one date, gathered from every Health tab. */
type Day = { daily: Row[]; workouts: Row[]; sleep: Row[]; steps?: HealthSteps };

/**
 * Every Health Sync row, one date at a time: a month calendar with a dot on each date that has data, and
 * the picked date's metrics, workouts and sleep underneath. It shows what reached the Sheet, nothing worked out.
 */
export function HealthDataView() {
  const today = todayISO();
  // Everything Health Sync ever sent (Jan 1, his words: "access all the data available").
  const from = EARLIEST;
  const [rows, setRows] = useState<HealthRows | null>(null);
  const [steps, setSteps] = useState<HealthSteps[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [month, setMonth] = useState<Month>(monthOf(today));

  const load = useCallback(() => {
    setError(null);
    Promise.all([api.healthRows(from, today), api.healthSteps(from, today)]).then(
      ([r, s]) => {
        setRows(r);
        setSteps(s);
      },
      (e: Error) => setError(e.message),
    );
  }, [from, today]);

  useEffect(load, [load]);

  const byDate = useMemo(() => {
    const map = new Map<string, Day>();
    const day = (d: string) => {
      let v = map.get(d);
      if (!v) map.set(d, (v = { daily: [], workouts: [], sleep: [] }));
      return v;
    };
    if (rows) {
      for (const r of rows.daily) if (r.date) day(r.date).daily.push(r);
      for (const r of rows.workouts) if (r.date) day(r.date).workouts.push(r);
      for (const r of rows.sleep) if (r.night) day(r.night).sleep.push(r);
    }
    for (const s of steps) day(s.date).steps = s;
    return map;
  }, [rows, steps]);

  const dates = useMemo(() => [...byDate.keys()].sort(), [byDate]);

  // Open on the newest date that has data.
  useEffect(() => {
    if (picked || !dates.length) return;
    const last = dates[dates.length - 1];
    setPicked(last);
    setMonth(monthOf(last));
  }, [dates, picked]);

  const choose = (d: string) => {
    setPicked(d);
    if (!sameMonth(monthOf(d), month)) setMonth(monthOf(d));
  };

  // Arrow keys move between dates in the grid.
  const onGridKey = (e: React.KeyboardEvent) => {
    if (!picked) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = addDays(picked, step);
    if (next > today) return;
    choose(next);
    requestAnimationFrame(() => document.getElementById(`hd-${next}`)?.focus());
  };

  const counts = rows
    ? { daily: rows.daily.length, workouts: rows.workouts.length, sleep: rows.sleep.length }
    : null;
  const workoutDays = dates.filter((d) => byDate.get(d)!.workouts.length).length;
  const sleepDays = dates.filter((d) => byDate.get(d)!.sleep.length).length;

  return (
    <section className="card hd" aria-labelledby="hd-heading">
      <h2 id="hd-heading">Your Health data by date</h2>
      {error && (
        <div role="alert" className="error">
          Couldn&apos;t load your Health data. {error}{" "}
          <button type="button" className="text-button" onClick={load}>
            Try again
          </button>
        </div>
      )}
      {!rows && !error && <p role="status">Loading what Health Sync sent…</p>}
      {rows && !dates.length && <p>Nothing from Health Sync yet. Once it sends, each date with data gets a dot here.</p>}
      {counts && dates.length > 0 && (
        <p className="hint hd-summary">
          {dates.length} {dates.length === 1 ? "date" : "dates"} with data, {formatShort(dates[0])} to{" "}
          {formatShort(dates[dates.length - 1])}. Workouts on {workoutDays} {workoutDays === 1 ? "date" : "dates"},
          sleep on {sleepDays}.
        </p>
      )}

      {dates.length > 0 && (
        <>
          <div className="hd-month">
            <button
              type="button"
              className="icon-button"
              aria-label="Previous month"
              onClick={() => setMonth(shiftMonth(month, -1))}
              disabled={formatKey(month) <= formatKey(monthOf(from))}
            >
              <span aria-hidden="true">‹</span>
            </button>
            <h3 aria-live="polite">{formatMonth(month)}</h3>
            <button
              type="button"
              className="icon-button"
              aria-label="Next month"
              onClick={() => setMonth(shiftMonth(month, 1))}
              disabled={sameMonth(month, monthOf(today))}
            >
              <span aria-hidden="true">›</span>
            </button>
          </div>
          <div className="hd-grid" role="grid" aria-label={`Dates in ${formatMonth(month)}`} onKeyDown={onGridKey}>
            <div role="row" className="hd-row">
              {WEEKDAYS.map((w) => (
                <span key={w} role="columnheader" className="hd-weekday">
                  {w}
                </span>
              ))}
            </div>
            {monthGrid(month).map((week) => (
              <div role="row" className="hd-row" key={week[0]}>
                {week.map((d) => {
                  const inMonth = sameMonth(monthOf(d), month);
                  const info = byDate.get(d);
                  const future = d > today;
                  const label = `${formatLong(d)}${info ? ", has data" : ", no data"}${info?.workouts.length ? `, ${info.workouts.length} workout${info.workouts.length === 1 ? "" : "s"}` : ""}`;
                  return (
                    <span role="gridcell" key={d} aria-selected={d === picked}>
                      {inMonth && !future ? (
                        <button
                          id={`hd-${d}`}
                          type="button"
                          className={`hd-day${info ? " has" : ""}${d === picked ? " picked" : ""}${d === today ? " today" : ""}`}
                          aria-label={label}
                          aria-pressed={d === picked}
                          tabIndex={d === picked ? 0 : -1}
                          onClick={() => choose(d)}
                        >
                          <span aria-hidden="true">{Number(d.slice(8))}</span>
                          <span className="hd-dots" aria-hidden="true">
                            {info && <span className="hd-dot" />}
                            {info?.workouts.length ? <span className="hd-dot workout" /> : null}
                          </span>
                        </button>
                      ) : (
                        <span className="hd-day blank" aria-hidden="true">
                          {inMonth ? Number(d.slice(8)) : ""}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <p className="hint hd-key">
            <span className="hd-dot" aria-hidden="true" /> data <span className="hd-dot workout" aria-hidden="true" /> workout
          </p>
        </>
      )}

      {picked && <DayDetail date={picked} day={byDate.get(picked)} />}
    </section>
  );
}

const formatShort = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const formatKey = ({ year, month }: Month) => `${year}-${String(month + 1).padStart(2, "0")}`;

function DayDetail({ date, day }: { date: string; day?: Day }) {
  if (!day) {
    return (
      <div className="hd-detail" aria-live="polite">
        <h3>{formatLong(date)}</h3>
        <p>Nothing from Apple Health for this date.</p>
      </div>
    );
  }
  const metrics = day.daily.filter((r) => r.metric !== "meals_json").map((r) => ({ ...describeMetric(r.metric, r.value, r.unit), key: r.metric }));
  const hasDailySteps = day.daily.some((r) => r.metric === "steps");
  const sent = [...day.daily, ...day.workouts, ...day.sleep].map((r) => r.updated_at).filter(Boolean).sort().pop();

  return (
    <div className="hd-detail" aria-live="polite">
      <h3>{formatLong(date)}</h3>
      {sent && <p className="hint">Last sent {new Date(sent).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>}

      {!hasDailySteps && day.steps && (
        <dl className="hd-list">
          <div>
            <dt>Steps</dt>
            <dd>{day.steps.steps.toLocaleString()}</dd>
          </div>
        </dl>
      )}

      {HEALTH_GROUPS.map((g) => {
        const list = metrics.filter((m) => m.group === g).sort((a, b) => a.order - b.order);
        if (!list.length) return null;
        return (
          <div key={g}>
            <h4 className="hd-group">{g}</h4>
            <dl className="hd-list">
              {list.map((m) => (
                <div key={m.key}>
                  <dt>{m.label}</dt>
                  <dd>{m.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        );
      })}

      {day.sleep.length > 0 && (
        <div>
          <h4 className="hd-group">Sleep (the night ending this morning)</h4>
          {day.sleep.map((s, k) => (
            <dl className="hd-list" key={k}>
              {s.start && s.end && (
                <div>
                  <dt>In bed</dt>
                  <dd>
                    {clockTime(s.start)} to {clockTime(s.end)}
                  </dd>
                </div>
              )}
              {(
                [
                  ["Asleep", "asleep_min"],
                  ["Time in bed", "in_bed_min"],
                  ["Core", "core_min"],
                  ["Deep", "deep_min"],
                  ["REM", "rem_min"],
                  ["Awake", "awake_min"],
                ] as const
              ).map(([label, key]) =>
                Number(s[key]) > 0 ? (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>{hoursMinutes(Number(s[key]))}</dd>
                  </div>
                ) : null,
              )}
              {s.source && (
                <div>
                  <dt>From</dt>
                  <dd>{s.source}</dd>
                </div>
              )}
            </dl>
          ))}
        </div>
      )}

      {day.workouts.length > 0 && (
        <div>
          <h4 className="hd-group">Workouts</h4>
          <ul className="hd-workouts">
            {day.workouts
              .slice()
              .sort((a, b) => (a.start || "").localeCompare(b.start || ""))
              .map((w) => {
                const { item } = itemForHealth(HEALTH_WORKOUT_COLUMNS.map((c) => (c === "user_id" ? "" : w[c] ?? "")));
                const name = item.healthType || getExercise(item.exerciseId)?.name || "Workout";
                return (
                  <li key={w.workout_id}>
                    <p className="hd-workout-name">
                      <strong>{name}</strong>
                      {w.start && (
                        <span className="hint">
                          {" "}
                          {clockTime(w.start)}
                          {w.end ? ` to ${clockTime(w.end)}` : ""}
                        </span>
                      )}
                    </p>
                    {describeItem(item) && <p>{describeItem(item)}</p>}
                    {cardioExtras(item).length > 0 && <p className="hint">{cardioExtras(item).join(" · ")}</p>}
                  </li>
                );
              })}
          </ul>
        </div>
      )}
    </div>
  );
}
