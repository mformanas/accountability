"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { setLocalWeight, useWeights } from "@/lib/useWeights";
import {
  daysBetween,
  formatChange,
  formatLb,
  sayChange,
  trendChange,
  withTrend,
  type TrendPoint,
  type WeightEntry,
} from "@/lib/weight";
import { WeightDay } from "./WeightDay";

const RANGES = [
  { days: 30, label: "1 month" },
  { days: 91, label: "3 months" },
  { days: 365, label: "1 year" },
  { days: 0, label: "All" },
] as const;

const shortDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const longDate = (d: string) =>
  fromISO(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

/** Your weight over time: today's entry, a chart with a smoothed trend, recent change and every weigh-in. */
export function WeightView() {
  const { entries, error, retry } = useWeights();
  const [range, setRange] = useState<number>(91);
  const today = todayISO();

  const all = useMemo(() => withTrend(entries ?? []), [entries]);
  const shown = useMemo(() => (range ? all.filter((p) => p.date >= addDays(today, -range)) : all), [all, range, today]);
  const latest = all[all.length - 1];
  const week = trendChange(all, 7);
  const month = trendChange(all, 30);

  return (
    <div className="weight-view">
      <section className="card" aria-labelledby="weight-today">
        <h2 id="weight-today">Today</h2>
        <WeightDay date={today} showTrendLink={false} />
        <p className="hint">
          Only you can see your weight.
        </p>
      </section>

      {error && (
        <div role="alert" className="error">
          Couldn&apos;t load your weigh-ins. {error}{" "}
          <button type="button" className="text-button" onClick={retry}>
            Try again
          </button>
        </div>
      )}
      {entries === null && !error && <p role="status">Loading your weigh-ins…</p>}

      {entries !== null && (
        <section className="card stat-card" aria-labelledby="weight-trend">
          <h2 id="weight-trend">Trend</h2>
          {all.length === 0 ? (
            <p>No weigh-ins yet. Save one above and your trend starts here.</p>
          ) : (
            <>
              <dl className="stats weight-stats">
                <div>
                  <dt>Latest · {shortDate(latest.date)}</dt>
                  <dd>{formatLb(latest.lb)}</dd>
                </div>
                <div>
                  <dt>Trend</dt>
                  <dd>{formatLb(latest.trend)}</dd>
                </div>
                <Change label="7 days" value={week} />
                <Change label="30 days" value={month} />
              </dl>
              <p className="hint weight-explain">
                The trend smooths out day-to-day swings like water and salt, so it shows where your weight is really
                heading.
              </p>

              <div className="range-switch" role="group" aria-label="Time range">
                {RANGES.map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    className="text-button"
                    aria-pressed={range === r.days}
                    onClick={() => setRange(r.days)}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              {shown.length === 0 ? (
                <p>No weigh-ins in this time range.</p>
              ) : (
                <>
                  <p className="stat-summary">{summary(shown, range)}</p>
                  <WeightChart points={shown} />
                </>
              )}
            </>
          )}
          {/* Kept on the page even when nothing is left, so Undo after removing the last one still works. */}
          <EntryTable points={shown} />
        </section>
      )}
    </div>
  );
}

function Change({ label, value }: { label: string; value: number | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value === null ? (
          <>
            <span aria-hidden="true">—</span>
            <span className="visually-hidden">Not enough weigh-ins yet</span>
          </>
        ) : (
          <>
            <span aria-hidden="true">{formatChange(value)}</span>
            <span className="visually-hidden">Trend {sayChange(value)}</span>
          </>
        )}
      </dd>
    </div>
  );
}

function summary(points: TrendPoint[], range: number) {
  const first = points[0];
  const last = points[points.length - 1];
  const span = range ? RANGES.find((r) => r.days === range)!.label.replace(/^1 /, "") : "everything so far";
  const count = `${points.length} weigh-in${points.length === 1 ? "" : "s"}`;
  if (points.length === 1) return `${count} in the last ${span}: ${formatLb(first.lb)} on ${shortDate(first.date)}.`;
  const low = points.reduce((m, p) => (p.lb < m.lb ? p : m));
  const high = points.reduce((m, p) => (p.lb > m.lb ? p : m));
  const when = range ? `In the last ${span}` : "Since your first weigh-in";
  return (
    `${when}: ${count}. Your trend went from ${formatLb(first.trend)} to ${formatLb(last.trend)}, ` +
    `${sayChange(last.trend - first.trend)}. Lowest ${formatLb(low.lb)} on ${shortDate(low.date)}, ` +
    `highest ${formatLb(high.lb)} on ${shortDate(high.date)}.`
  );
}

// Chart size in its own units; it scales to the card's width.
const W = 360;
const H = 210;
const PAD = { left: 42, right: 12, top: 12, bottom: 26 };

function niceStep(span: number) {
  for (const s of [0.5, 1, 2, 5, 10, 20, 50]) if (span / s <= 4) return s;
  return 100;
}

/** Weigh-ins as dots and the smoothed trend as a line, with a hover readout. */
function WeightChart({ points }: { points: TrendPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const uid = useId();

  const first = points[0].date;
  const last = points[points.length - 1].date;
  const days = Math.max(1, daysBetween(first, last));
  const values = points.flatMap((p) => [p.lb, p.trend]);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < 2) {
    const mid = (hi + lo) / 2;
    lo = mid - 1;
    hi = mid + 1;
  }
  const step = niceStep(hi - lo);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(Math.round(v * 10) / 10);

  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (d: string) => PAD.left + (points.length === 1 ? plotW / 2 : (daysBetween(first, d) / days) * plotW);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * plotH;
  const trendPath = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.trend).toFixed(1)}`).join(" ");
  const middle = points.length > 2 ? addDays(first, Math.round(days / 2)) : null;

  // Hover: the weigh-in nearest the pointer.
  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i;
    });
    setHover(best);
  }

  useEffect(() => setHover(null), [points]);

  const h = hover === null ? null : points[hover];
  // Dec 30 (his call): the bubble sits beside the hovered weigh-in, never over it.
  const tipFlip = h ? x(h.date) > W / 2 : false;
  const tipLeft = h && !tipFlip ? `calc(${(x(h.date) / W) * 100}% + 16px)` : undefined;
  const tipRight = h && tipFlip ? `calc(${(1 - x(h.date) / W) * 100}% + 16px)` : undefined;
  const tipTop = h ? `${Math.max(0, Math.min(y(h.lb) / H * 100 - 18, 55))}%` : undefined;

  return (
    <div className="weight-chart">
      <ul className="chart-legend" aria-hidden="true">
        <li>
          <span className="legend-dot" /> Weigh-in
        </li>
        <li>
          <span className="legend-line" /> Trend
        </li>
      </ul>
      <div className="weight-chart-plot">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-labelledby={`${uid}-cap`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line className="chart-grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
              <text className="chart-tick" x={PAD.left - 6} y={y(t)} dy="0.35em" textAnchor="end">
                {Number.isInteger(t) ? t : t.toFixed(1)}
              </text>
            </g>
          ))}
          {[first, middle, last]
            .filter((d, i, a): d is string => !!d && a.indexOf(d) === i)
            .map((d, i, a) => (
              <text
                key={d}
                className="chart-tick"
                x={x(d)}
                y={H - 6}
                textAnchor={a.length === 1 ? "middle" : i === 0 ? "start" : i === a.length - 1 ? "end" : "middle"}
              >
                {shortDate(d)}
              </text>
            ))}
          {h && <line className="chart-cross" x1={x(h.date)} x2={x(h.date)} y1={PAD.top} y2={H - PAD.bottom} />}
          {points.length > 1 && <path className="chart-trend" d={trendPath} />}
          {points.map((p) => (
            <circle key={p.date} className="chart-dot" cx={x(p.date)} cy={y(p.lb)} r={4} />
          ))}
          {h && <circle className="chart-dot is-hover" cx={x(h.date)} cy={y(h.lb)} r={6} />}
        </svg>
        {h && (
          <div className={`chart-tip side-tip ${tipFlip ? "on-left" : "on-right"}`} style={{ left: tipLeft, right: tipRight, top: tipTop }} aria-hidden="true">
            <strong>{shortDate(h.date)}</strong>
            <span>{formatLb(h.lb)}</span>
            <span className="hint-inline">Trend {formatLb(h.trend)}</span>
          </div>
        )}
      </div>
      <p id={`${uid}-cap`} className="visually-hidden">
        Chart of your weigh-ins and trend from {longDate(first)} to {longDate(last)}. The table below lists every
        value.
      </p>
    </div>
  );
}

type Notice = { entry: WeightEntry; state: "removing" | "removed" | "failed" | "restoring" | "restored"; message?: string };

/** Every weigh-in in the range, newest first, each with Remove (and Undo). */
function EntryTable({ points }: { points: TrendPoint[] }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const pending = useRef(new Map<string, Promise<void>>());
  const undoButton = useRef<HTMLButtonElement>(null);
  const rows = [...points].reverse();

  async function remove(p: TrendPoint) {
    const entry: WeightEntry = { date: p.date, lb: p.lb, updatedAt: "" };
    setLocalWeight(p.date, null);
    setNotice({ entry, state: "removing" });
    requestAnimationFrame(() => undoButton.current?.focus());
    const run = api.removeWeight(p.date);
    pending.current.set(p.date, run);
    try {
      await run;
      setNotice((n) => (n?.entry === entry && n.state === "removing" ? { ...n, state: "removed" } : n));
    } catch (e) {
      setLocalWeight(p.date, entry);
      setNotice({ entry, state: "failed", message: (e as Error).message });
    } finally {
      pending.current.delete(p.date);
    }
  }

  async function undo(n: Notice) {
    setNotice({ ...n, state: "restoring" });
    try {
      await pending.current.get(n.entry.date);
    } catch {
      return;
    }
    try {
      const back = await api.setWeight(n.entry.date, n.entry.lb);
      setLocalWeight(n.entry.date, back);
      setNotice({ entry: back, state: "restored" });
    } catch (e) {
      setNotice({ ...n, state: "failed", message: (e as Error).message });
    }
  }

  const canUndo = notice && (notice.state === "removing" || notice.state === "removed");
  const busy = notice && (notice.state === "removing" || notice.state === "restoring");
  const label = notice ? `${formatLb(notice.entry.lb)} on ${shortDate(notice.entry.date)}` : "";
  const text = !notice
    ? ""
    : {
        removing: `Removed ${label}. Saving…`,
        removed: `Removed ${label}.`,
        failed: `Something went wrong with ${label}. ${notice.message ?? ""}`,
        restoring: `Bringing back ${label}…`,
        restored: `${label} is back.`,
      }[notice.state];

  return (
    <>
      {rows.length > 0 && (
        <details className="stat-details">
          <summary>All weigh-ins in this range ({rows.length})</summary>
          <table className="stat-table weight-table">
            <caption className="visually-hidden">Your weigh-ins, newest first</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Weight</th>
                <th scope="col">Trend</th>
                <th scope="col">
                  <span className="visually-hidden">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.date}>
                  <th scope="row">{shortDate(p.date)}</th>
                  <td>{formatLb(p.lb)}</td>
                  <td>{formatLb(p.trend)}</td>
                  <td>
                    <button type="button" className="danger-button weight-small-button" onClick={() => remove(p)}>
                      Remove<span className="visually-hidden"> {shortDate(p.date)}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      <div className={`fav-notice${notice ? " is-shown" : ""}${notice?.state === "failed" ? " is-bad" : ""}`}>
        <p role="status" className="fav-notice-text">
          {busy && <span className="spinner" aria-hidden="true" />}
          {text}
        </p>
        {notice && (
          <div className="fav-notice-actions">
            {(canUndo || notice.state === "restoring") && (
              <button
                ref={undoButton}
                type="button"
                className="text-button"
                aria-disabled={!canUndo || undefined}
                onClick={() => canUndo && undo(notice)}
              >
                Undo<span className="visually-hidden"> removing {label}</span>
              </button>
            )}
            {!busy && (
              <button type="button" className="icon-button" onClick={() => setNotice(null)} aria-label="Dismiss message">
                <span aria-hidden="true">✕</span>
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
