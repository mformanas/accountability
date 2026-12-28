"use client";

import { heatOf } from "@/lib/heat";
import { useEffect, useId, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { fromISO, todayISO } from "@/lib/dates";
import { habitTrend, pct, trackingStart, TREND_RANGES, type Period, type Trend, type TrendRange, type Unit } from "@/lib/habitTrend";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const shortDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function periodName(unit: Unit, p: Period, long = false) {
  const d = fromISO(p.start);
  if (unit === "week") return long ? `Week of ${shortDate(p.start)}` : `${d.getMonth() + 1}/${d.getDate()}`;
  if (unit === "month")
    return d.toLocaleDateString(undefined, long ? { month: "long", year: "numeric" } : { month: "short" });
  const q = `Q${Math.floor(d.getMonth() / 3) + 1}`;
  return long ? `${q} ${d.getFullYear()}` : `${q} '${String(d.getFullYear()).slice(2)}`;
}

const UNIT_WORD: Record<Unit, string> = { week: "week", month: "month", quarter: "quarter" };

/** How often one habit got done, over the weeks and months, with streaks. Only this person sees it. */
export function HabitTrend({ categoryId, name, createdAt }: { categoryId: string; name: string; createdAt: string }) {
  const [days, setDays] = useState<Set<string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [range, setRange] = useState<TrendRange>("3m");
  const today = todayISO();

  useEffect(() => {
    setError(null);
    // The Sheet's script sometimes drops a request, so try once more by itself before showing an error.
    const load = () => api.checkIns("1900-01-01", todayISO());
    load()
      .catch(() => new Promise<void>((r) => setTimeout(r, 1500)).then(load))
      .then(
        (rows) => setDays(new Set(rows.filter((r) => r.done && r.categoryId === categoryId).map((r) => r.date))),
        (e: Error) => setError(e.message),
      );
  }, [categoryId, attempt]);

  const trend = useMemo(() => {
    if (!days) return null;
    return habitTrend(days, trackingStart(days, createdAt, today), today, range);
  }, [days, createdAt, today, range]);

  if (error)
    return (
      <>
        <p role="alert" className="error">
          Couldn&apos;t load {name}&apos;s history. {error}
        </p>
        <button type="button" className="primary-button" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      </>
    );
  if (!days || !trend) return <p role="status">Loading your trend…</p>;

  if (days.size === 0)
    return (
      <>
        <h2>Trend</h2>
        <p>No ticks yet. Tick {name} on your home page and its trend starts here.</p>
      </>
    );

  const rangeLabel = TREND_RANGES.find((r) => r.id === range)!.label;

  return (
    <div className="habit-trend">
      <h2 className="visually-hidden">Trend</h2>
      <dl className="stats habit-stats">
        <div>
          <dt>This week</dt>
          <dd>{plural(trend.thisWeek, "day")}</dd>
        </div>
        <div>
          <dt>Done · {rangeLabel === "All" ? "all time" : rangeLabel}</dt>
          <dd>{pct(trend.done, trend.possible)}%</dd>
        </div>
        <div>
          <dt>Current streak</dt>
          <dd>{plural(trend.current, "day")}</dd>
        </div>
        <div>
          <dt>Best streak</dt>
          <dd>{plural(trend.best, "day")}</dd>
        </div>
      </dl>

      <div className="range-switch" role="group" aria-label="Time range">
        {TREND_RANGES.map((r) => (
          <button
            key={r.id}
            type="button"
            className="text-button"
            aria-pressed={range === r.id}
            onClick={() => setRange(r.id)}
          >
            {r.label}
          </button>
        ))}
      </div>

      <p className="stat-summary">{summary(trend)}</p>
      <TrendBars trend={trend} />
      <PeriodTable trend={trend} />
    </div>
  );
}

function summary(t: Trend) {
  const tracked = t.periods.filter((p) => p.possible > 0);
  const n = tracked.length;
  // Started partway into the range: say since when, rather than "last 13 weeks".
  const span = t.periods[0].start < t.from ? `Since ${shortDate(t.from)}` : `Last ${plural(n, UNIT_WORD[t.unit])}`;
  let line = `${span}: done on ${t.done} of ${plural(t.possible, "day")} (${pct(t.done, t.possible)}%).`;
  if (n >= 4) {
    const half = Math.floor(n / 2);
    const rate = (ps: Period[]) =>
      pct(
        ps.reduce((a, p) => a + p.done, 0),
        ps.reduce((a, p) => a + p.possible, 0),
      );
    const before = rate(tracked.slice(0, n - half));
    const lately = rate(tracked.slice(n - half));
    const diff = lately - before;
    line +=
      Math.abs(diff) < 5
        ? ` Holding steady at about ${lately}%.`
        : ` Trending ${diff > 0 ? "up" : "down"}: ${lately}% lately, ${before}% before.`;
  }
  return line;
}

/** One bar per week, month or quarter: how much of it the habit got done. */
function TrendBars({ trend }: { trend: Trend }) {
  const uid = useId();
  const { unit, periods } = trend;
  const count = periods.length;
  // Labels under every bar when they fit, else every second or third one.
  const every = count <= 7 ? 1 : count <= 13 ? 2 : Math.ceil(count / 6);
  const showValues = count <= 13;
  const word = unit === "week" ? "Days done each week" : `% of days done each ${UNIT_WORD[unit]}`;

  return (
    <figure className="trend-chart" aria-labelledby={`${uid}-cap`}>
      <figcaption id={`${uid}-cap`} className="trend-caption">
        {word}
      </figcaption>
      <div
        className={`trend-bars${count > 8 ? " is-dense" : ""}`}
        style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
        aria-hidden="true"
      >
        {periods.map((p, i) => {
          const share = p.possible ? p.done / p.possible : 0;
          const value = p.possible === 0 ? "" : unit === "week" ? String(p.done) : `${pct(p.done, p.possible)}`;
          const cls = `trend-col${p.current ? " is-current" : ""}${p.possible === 0 ? " is-before" : ""}`;
          return (
            <div key={p.start} className={cls} title={p.possible ? tip(unit, p) : "Before you added it"}>
              <span className="trend-value">{showValues ? value : ""}</span>
              <span className="trend-track">
                <span
                  className={`trend-bar${p.done === 0 ? " is-zero" : ""}`}
                  data-heat={heatOf(p.possible ? p.done / p.possible : 0, periods.map((q) => (q.possible ? q.done / q.possible : 0)))}
                  style={{ height: `${Math.round(share * 100)}%` }}
                />
              </span>
              <span className="trend-label">{i % every === (count - 1) % every ? periodName(unit, p) : ""}</span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}

function tip(unit: Unit, p: Period) {
  return `${periodName(unit, p, true)}: ${p.done} of ${plural(p.possible, "day")}${p.current ? " so far" : ""}`;
}

function PeriodTable({ trend }: { trend: Trend }) {
  const { unit, periods } = trend;
  const rows = periods.filter((p) => p.possible > 0).reverse();
  return (
    <details className="stat-details">
      <summary>Every {UNIT_WORD[unit]} in this range ({rows.length})</summary>
      <table className="stat-table">
        <caption className="visually-hidden">Days done each {UNIT_WORD[unit]}, newest first</caption>
        <thead>
          <tr>
            <th scope="col">{unit === "week" ? "Week of" : unit === "month" ? "Month" : "Quarter"}</th>
            <th scope="col">Days done</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.start}>
              <th scope="row">
                {unit === "week" ? shortDate(p.start) : periodName(unit, p, true)}
                {p.current && <span className="hint-inline"> (so far)</span>}
              </th>
              <td>
                {p.done} of {p.possible}
              </td>
              <td>{pct(p.done, p.possible)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
