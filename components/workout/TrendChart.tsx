"use client";

import { useEffect, useId, useRef, useState } from "react";
import { fromISO } from "@/lib/dates";

export type ChartPoint = {
  key: string;
  /** Short label under the axis (only some are shown when there are many). */
  label: string;
  /** Full label for the tooltip and the table. */
  fullLabel: string;
  /** YYYY-MM-DD; places dots along a real time axis. */
  date?: string;
  value: number | null;
};

export type ChartKind = "columns" | "line" | "area" | "dots";

const HEIGHT = 190;
const PAD = { top: 12, right: 10, bottom: 24, left: 40 };

/** A few round numbers that cover the range. */
function niceTicks(min: number, max: number, count = 4) {
  if (max === min) max = min + 1;
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

const dayNum = (d: string) => fromISO(d).getTime() / 86_400_000;

/**
 * A chart drawn in SVG: columns for totals per week or month, a line or area for a trend, dots for each outing
 * with an average line through them. Hover or touch shows the exact number. Screen readers get the summary
 * and the table, which sighted people can open too.
 */
export function TrendChart({
  title,
  summary,
  points,
  kind,
  format,
  axisFormat,
  average,
  averageLabel,
  seriesLabel,
  invert,
  zeroBased,
  domain,
  columnLabel,
  valueLabel,
  note,
  plain,
  legendNote,
}: {
  title: string;
  summary: string;
  points: ChartPoint[];
  kind: ChartKind;
  /** The number as people read it, e.g. "9:12 /mi" or "12.4 mi". */
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  /** A second line on the same axis, one value per point (e.g. a rolling average). */
  average?: (number | null)[];
  averageLabel?: string;
  /** What each mark is, for the legend when there's an average line too. */
  seriesLabel?: string;
  /** Lower is better (pace): the axis runs with faster at the top. */
  invert?: boolean;
  zeroBased?: boolean;
  /** For dots: the time span the axis covers. */
  domain?: [string, string];
  columnLabel: string;
  valueLabel: string;
  note?: string;
  plain?: boolean;
  legendNote?: string;
}) {
  const headingId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const values = points.map((p) => p.value).filter((v): v is number => v != null);
  const avgValues = (average ?? []).filter((v): v is number => v != null);
  const all = [...values, ...avgValues];
  const useZero = zeroBased ?? (kind === "columns" || kind === "area");
  let lo = all.length ? Math.min(...all) : 0;
  let hi = all.length ? Math.max(...all) : 1;
  if (useZero) lo = Math.min(0, lo);
  else {
    const padY = (hi - lo) * 0.12 || hi * 0.05 || 1;
    lo = Math.max(0, lo - padY);
    hi += padY;
  }
  const ticks = niceTicks(lo, hi);
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];

  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const y = (v: number) => {
    const t = (v - yMin) / (yMax - yMin || 1);
    return PAD.top + (invert ? t : 1 - t) * plotH;
  };
  const n = points.length;
  const band = plotW / Math.max(1, n);
  const timeAxis = kind === "dots" && points.every((p) => p.date);
  const [d0, d1] = timeAxis
    ? domain
      ? [dayNum(domain[0]), dayNum(domain[1])]
      : [dayNum(points[0]?.date ?? "2000-01-01"), dayNum(points[n - 1]?.date ?? "2000-01-02")]
    : [0, 1];
  const x = (i: number) =>
    timeAxis
      ? PAD.left + ((dayNum(points[i].date!) - d0) / (d1 - d0 || 1)) * plotW
      : kind === "columns"
        ? PAD.left + band * (i + 0.5)
        : PAD.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);

  // Axis labels: about one every 70px, always the last. On a time axis, at the start of months (or weeks).
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 70))));
  const labelIdx = timeAxis ? [] : points.map((_, i) => i).filter((i) => (n - 1 - i) % every === 0);
  const timeTicks: { x: number; label: string }[] = [];
  if (timeAxis) {
    const span = d1 - d0;
    const slots = Math.max(2, Math.floor(plotW / 64));
    const cands: Date[] = [];
    const start = new Date(d0 * 86_400_000);
    if (span > 75) {
      for (let m = new Date(start.getFullYear(), start.getMonth() + 1, 1); m.getTime() / 86_400_000 <= d1; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) cands.push(m);
    } else {
      const s = new Date(start);
      s.setDate(s.getDate() + ((7 - s.getDay()) % 7));
      for (; s.getTime() / 86_400_000 <= d1; s.setDate(s.getDate() + 7)) cands.push(new Date(s));
    }
    const step = Math.max(1, Math.ceil(cands.length / slots));
    cands.forEach((c, k) => {
      if ((cands.length - 1 - k) % step) return;
      timeTicks.push({
        x: PAD.left + ((c.getTime() / 86_400_000 - d0) / (d1 - d0 || 1)) * plotW,
        label: c.toLocaleDateString(undefined, span > 75 ? { month: "short" } : { month: "short", day: "numeric" }),
      });
    });
  }

  const path = (vals: (number | null)[]) => {
    let d = "";
    let pen = false;
    vals.forEach((v, i) => {
      if (v == null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const series = points.map((p) => p.value);
  const baseY = invert ? PAD.top : PAD.top + plotH;
  const areaPath = (() => {
    const idx = series.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0);
    if (idx.length < 2) return "";
    return `${path(series)}L${x(idx[idx.length - 1]).toFixed(1)},${baseY}L${x(idx[0]).toFixed(1)},${baseY}Z`;
  })();

  const pick = (clientX: number) => {
    const el = wrap.current;
    if (!el || !n) return;
    const px = clientX - el.getBoundingClientRect().left;
    let best = 0;
    let dist = Infinity;
    for (let i = 0; i < n; i++) {
      if (points[i].value == null && average?.[i] == null) continue;
      const d = Math.abs(x(i) - px);
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
    setHover(best);
  };

  const tip = hover != null ? points[hover] : null;
  const tipX = hover != null ? x(hover) : 0;
  const colW = Math.max(2, Math.min(36, band - 3));
  const r = n > 60 ? 3 : 4;
  const showLegend = !!average && !!averageLabel && !!seriesLabel;

  return (
    <section className={plain ? "stat-chart" : "card stat-card stat-chart"} aria-labelledby={headingId}>
      {plain ? <h3 id={headingId}>{title}</h3> : <h2 id={headingId}>{title}</h2>}
      <p className="stat-summary">{summary}</p>
      {showLegend && (
        <p className="tc-chart-legend" aria-hidden="true">
          <span className={`tc-legend-key is-${kind === "columns" ? "column" : kind === "dots" ? "dot" : "line"}`} /> {seriesLabel}
          <span className="tc-legend-key is-average" /> {averageLabel}
          {legendNote && <span className="tc-legend-note">{legendNote}</span>}
        </p>
      )}
      {!showLegend && legendNote && (
        <p className="tc-chart-legend" aria-hidden="true">
          <span className="tc-legend-note">{legendNote}</span>
        </p>
      )}
      <div
        ref={wrap}
        className="trend-chart"
        aria-hidden="true"
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
      >
        <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="presentation">
          {ticks.map((t) => (
            <g key={t}>
              <line className="tc-chart-grid" x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
              <text className="tc-chart-axis" x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end">
                {(axisFormat ?? format)(t)}
              </text>
            </g>
          ))}
          {timeTicks.map((tk) => (
            <text key={tk.label} className="tc-chart-axis" x={tk.x} y={HEIGHT - 6} textAnchor="middle">
              {tk.label}
            </text>
          ))}
          {labelIdx.map((i) => (
            <text key={points[i].key} className="tc-chart-axis" x={x(i)} y={HEIGHT - 6} textAnchor={i === n - 1 && kind !== "columns" ? "end" : "middle"}>
              {points[i].label}
            </text>
          ))}
          {hover != null && <line className="tc-chart-cross" x1={tipX} x2={tipX} y1={PAD.top} y2={PAD.top + plotH} />}

          {kind === "columns" &&
            points.map((p, i) =>
              p.value ? (
                <rect
                  key={p.key}
                  className={`tc-chart-col${hover === i ? " is-on" : ""}`}
                  x={x(i) - colW / 2}
                  y={Math.min(y(p.value), y(0) - 2)}
                  width={colW}
                  height={Math.max(2, Math.abs(y(0) - y(p.value)))}
                  rx={Math.min(4, colW / 2)}
                />
              ) : null,
            )}
          {kind === "area" && areaPath && <path className="tc-chart-area" d={areaPath} />}
          {(kind === "line" || kind === "area") && <path className="tc-chart-line" d={path(series)} />}
          {(kind === "line" || kind === "area") &&
            n <= 30 &&
            points.map((p, i) => (p.value != null ? <circle key={p.key} className="tc-chart-point" cx={x(i)} cy={y(p.value)} r={3} /> : null))}
          {kind === "dots" &&
            points.map((p, i) =>
              p.value != null ? <circle key={p.key} className={`tc-chart-dot${hover === i ? " is-on" : ""}`} cx={x(i)} cy={y(p.value)} r={r} /> : null,
            )}
          {average && <path className="tc-chart-average" d={path(average)} />}
          {hover != null && tip?.value != null && kind !== "columns" && (
            <circle className="tc-chart-focus" cx={tipX} cy={y(tip.value)} r={6} />
          )}
        </svg>
        {tip && (
          <div className="tc-chart-tip" style={{ left: Math.min(Math.max(tipX, 70), width - 70) }}>
            <strong>{tip.fullLabel}</strong>
            <span>{tip.value != null ? format(tip.value) : "None"}</span>
            {average && average[hover!] != null && averageLabel && (
              <span className="tc-chart-tip-avg">
                {averageLabel}: {format(average[hover!]!)}
              </span>
            )}
          </div>
        )}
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
              {average && averageLabel && <th scope="col">{averageLabel}</th>}
            </tr>
          </thead>
          <tbody>
            {[...points.keys()].reverse().map((i) => (
              <tr key={points[i].key}>
                <th scope="row">{points[i].fullLabel}</th>
                <td>{points[i].value != null ? format(points[i].value!) : "–"}</td>
                {average && averageLabel && <td>{average[i] != null ? format(average[i]!) : "–"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

/**
 * A calendar of workout days, one column per week (Sunday at the top), shaded by how long you worked out.
 * A picture of consistency; the summary carries the numbers.
 */
export function ConsistencyCalendar({
  weeks,
  level,
  today,
  summary,
}: {
  /** Sunday of each week, oldest first. */
  weeks: string[];
  /** 0 nothing, 1 ticked or short, up to 4 long. */
  level: (date: string) => number;
  today: string;
  summary: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  // Squares fill the card's width (up to 22px); a long stretch on a phone scrolls sideways, ending at today.
  const [cell, setCell] = useState(13);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const fit = () => {
      const gap = 3;
      setCell(Math.max(10, Math.min(22, Math.floor((el.clientWidth - gap * (weeks.length - 1)) / weeks.length))));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [weeks.length]);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [weeks.length, cell]);
  const monthLabel = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short" });
  return (
    <section className="card stat-card" aria-labelledby="stat-calendar">
      <h2 id="stat-calendar">Consistency</h2>
      <p className="stat-summary">{summary}</p>
      <div className="cal-scroll" ref={scroller} aria-hidden="true">
        <div className="cal-grid" style={{ gridTemplateColumns: `repeat(${weeks.length}, var(--cell))`, ["--cell" as string]: `${cell}px` }}>
          {weeks.map((start, w) => {
            const d0 = fromISO(start);
            const showMonth = w === 0 || fromISO(weeks[w - 1]).getMonth() !== d0.getMonth();
            return (
              <div key={start} className="cal-week">
                <span className="cal-month">{showMonth ? monthLabel(start) : ""}</span>
                {Array.from({ length: 7 }, (_, k) => {
                  const d = new Date(d0);
                  d.setDate(d.getDate() + k);
                  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                  return <span key={k} className={`cal-cell l${iso > today ? "x" : level(iso)}`} />;
                })}
              </div>
            );
          })}
        </div>
      </div>
      <p className="cal-key" aria-hidden="true">
        Less <span className="cal-cell l0" /> <span className="cal-cell l1" /> <span className="cal-cell l2" />{" "}
        <span className="cal-cell l3" /> <span className="cal-cell l4" /> More time
      </p>
    </section>
  );
}
