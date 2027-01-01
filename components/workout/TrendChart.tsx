"use client";

import { heatOf } from "@/lib/heat";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { fromISO } from "@/lib/dates";
import { type ChartDetail, DetailPanel } from "./DetailPanel";
import { demoStyle } from "@/lib/demoStyle";

export type ChartPoint = {
  key: string;
  /** Short label under the axis (only some are shown when there are many). */
  label: string;
  /** Full label for the tooltip and the table. */
  fullLabel: string;
  /** YYYY-MM-DD; places dots along a real time axis. */
  date?: string;
  value: number | null;
  /** More to show when the point is tapped. The value (and average) always show; these come after. */
  detail?: Omit<ChartDetail, "title"> & { title?: string };
};

/** A short figure for a narrow column: 948, 8.5k, 264k, 1.2M (one decimal under 10 when `fine`). */
export function compactNum(n: number, fine = false) {
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (a >= 1e4) return `${Math.round(n / 1e3)}k`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}k`;
  if (fine && a < 10) return String(Math.round(n * 10) / 10);
  return String(Math.round(n));
}

/**
 * Jan 1 (his call, "show both"): the two figure rows under a chart grouped by month. Average a day counts only the
 * days that have a number (a day with nothing logged or synced is left out, not counted as zero), the same on every
 * page; a month with no days shows neither figure.
 */
export function monthFigures(months: ({ day: number; total: number } | null)[], fine = false) {
  return [
    { label: "a day", values: months.map((m) => (m ? compactNum(m.day, fine) : null)) },
    { label: "total", values: months.map((m) => (m ? compactNum(m.total, fine) : null)) },
  ];
}

export type ChartKind = "columns" | "line" | "area" | "dots";
/** Stacked columns (Dec 31, Home meal): each bar split into parts, bottom first; `color` is any CSS color or variable. */
export type ChartStack = { label: string; color: string; values: (number | null)[] }[];

/*
 * Dec 31 (his call): "for each of the graphs, there should be a way to switch between line graph and bar graph...
 * not for everyone, wherever it makes sense... provide a few visualization options." On demo, a chart over time
 * offers Bars, Line and Area; a chart of single sessions offers Dots and Line. The pick lasts until a refresh.
 */
const VIEW_PICKS = new Map<string, ChartKind>();
/** A stacked chart's views (Dec 31, Home meal): one bar split into parts, the parts side by side, or a line each. */
type StackView = "stacked" | "grouped" | "line";
const STACK_PICKS = new Map<string, StackView>();
const STACK_NAMES: Record<StackView, string> = { stacked: "Stacked bars", grouped: "Bars side by side", line: "Lines" };
/** Each part's line keeps its own dash and point shape, so lines that meet or overlap still read apart. */
const STACK_DASH = ["", "7 4", "2 4"];
function StackIcon({ v }: { v: StackView }) {
  return (
    <svg className="tc-view-icon" viewBox="0 0 20 16" width="20" height="16" aria-hidden="true" focusable="false">
      {v === "stacked" && (
        <g fill="currentColor">
          <rect x="3" y="9" width="5" height="6" />
          <rect x="3" y="3" width="5" height="4.5" opacity="0.55" />
          <rect x="12" y="10" width="5" height="5" />
          <rect x="12" y="6" width="5" height="2.5" opacity="0.55" />
        </g>
      )}
      {v === "grouped" && (
        <g fill="currentColor">
          <rect x="1.5" y="6" width="2.6" height="9" />
          <rect x="4.6" y="9" width="2.6" height="6" opacity="0.55" />
          <rect x="11" y="4" width="2.6" height="11" />
          <rect x="14.1" y="8" width="2.6" height="7" opacity="0.55" />
        </g>
      )}
      {v === "line" && (
        <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="1.5,12 7,6 12,9 18.5,3" />
          <polyline points="1.5,15 7,11 12,13 18.5,8" strokeDasharray="3 2.5" />
        </g>
      )}
    </svg>
  );
}
const VIEW_NAMES: Record<ChartKind, string> = { columns: "Bars", line: "Line", area: "Area", dots: "Dots" };
function ViewIcon({ k }: { k: ChartKind }) {
  return (
    <svg className="tc-view-icon" viewBox="0 0 20 16" width="20" height="16" aria-hidden="true" focusable="false">
      {k === "columns" && (
        <g fill="currentColor">
          <rect x="2" y="8" width="4" height="7" />
          <rect x="8" y="3" width="4" height="12" />
          <rect x="14" y="6" width="4" height="9" />
        </g>
      )}
      {k === "line" && <polyline points="1.5,13 6.5,7 11,10 18.5,3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
      {k === "dots" && (
        <g fill="currentColor">
          <circle cx="4" cy="11" r="2.2" />
          <circle cx="9" cy="6" r="2.2" />
          <circle cx="13" cy="10" r="2.2" />
          <circle cx="17" cy="4" r="2.2" />
        </g>
      )}
    </svg>
  );
}
function viewOptions(k: ChartKind): ChartKind[] {
  // Dec 31 (his call): "there should not be any area graph".
  return k === "dots" ? ["dots", "line"] : ["columns", "line"];
}

const HEIGHT = 190;
const PAD = { top: 12, right: 10, bottom: 24, left: 40 };

/** A few round numbers that cover the range. */
function niceTicks(min: number, max: number, count = 4, whole = false) {
  if (max === min) max = min + 1;
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const steps = (whole && mag <= 1 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]).map((m) => Math.max(whole ? 1 : 0, m * mag));
  const step = steps.find((s) => s >= raw) ?? raw;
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
  kind: givenKind,
  format,
  axisFormat,
  average: givenAverage,
  averageLabel,
  seriesLabel,
  invert,
  zeroBased,
  domain,
  columnLabel,
  valueLabel,
  note,
  plain,
  controls,
  legendNote,
  wholeNumbers,
  stack,
  figures,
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
  /** Shown under the title, e.g. the chart's own range switch. */
  controls?: ReactNode;
  legendNote?: string;
  /** Axis steps in whole numbers (heart rate). */
  wholeNumbers?: boolean;
  /** Split each column into parts that add up to its value, with a legend naming each part. Columns only. */
  stack?: ChartStack;
  /**
   * Jan 1 (his call, "show both"): short figures printed under each column, one row each (e.g. "a day" and "total"),
   * so a month's average a day and its total both read without a tap. Shown when the columns are wide enough.
   */
  figures?: { label: string; values: (string | null)[] }[];
}) {
  const headingId = useId();
  const viewKey = `${valueLabel}|${columnLabel}|${givenKind === "dots" ? "d" : "t"}`;
  const [wood, setWood] = useState(false);
  useEffect(() => {
    const sync = () => setWood(demoStyle() === "wood");
    sync();
    window.addEventListener("demo-style", sync);
    return () => window.removeEventListener("demo-style", sync);
  }, []);
  // Dec 31 (his words): "In the woodblock theme, the line should never cut any other graph. If it is cutting,
  // just remove it." An average or goal line runs through the bars or the data line, so Woodblock leaves it out.
  const average = wood ? undefined : givenAverage;
  // Dec 31 (his call): a stacked chart can also show its parts side by side or as one line each.
  const [stackView, setStackView] = useState<StackView>(() => STACK_PICKS.get(viewKey) ?? "stacked");
  const pickStack = (v: StackView) => { STACK_PICKS.set(viewKey, v); setStackView(v); };
  const sv: StackView | null = stack ? stackView : null;
  const [picked, setPicked] = useState<ChartKind | undefined>(() => VIEW_PICKS.get(viewKey));
  const options = viewOptions(givenKind);
  const kind: ChartKind = stack ? (stackView === "line" ? "line" : "columns") : picked && options.includes(picked) ? picked : givenKind === "area" ? "line" : givenKind;
  const pickView = (k: ChartKind) => { VIEW_PICKS.set(viewKey, k); setPicked(k); };
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const values = (stack && sv !== "stacked" ? stack.flatMap((p) => p.values) : points.map((p) => p.value)).filter((v): v is number => v != null);
  const avgValues = (average ?? []).filter((v): v is number => v != null);
  const all = [...values, ...avgValues];
  const useZero = zeroBased ?? (kind === "columns" || kind === "area" || !!stack);
  let lo = all.length ? Math.min(...all) : 0;
  let hi = all.length ? Math.max(...all) : 1;
  if (useZero) lo = Math.min(0, lo);
  else {
    const padY = (hi - lo) * 0.12 || hi * 0.05 || 1;
    lo = Math.max(0, lo - padY);
    hi += padY;
  }
  const ticks = niceTicks(lo, hi, 4, wholeNumbers);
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
  // Jan 1: with month figures under the chart, a line sits on the same column centres so each figure sits under its point.
  const banded = kind === "columns" || (!!figures && !timeAxis && n > 1 && band >= 26);
  const x = (i: number) =>
    timeAxis
      ? PAD.left + ((dayNum(points[i].date!) - d0) / (d1 - d0 || 1)) * plotW
      : banded
        ? PAD.left + band * (i + 0.5)
        : PAD.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);

  // Axis labels: about one every 70px, always the last. On a time axis, at the start of months (or weeks).
  const figRows = figures && banded && !timeAxis && n > 1 && band >= 26 ? figures.filter((r) => r.values.some((v) => v != null)) : [];
  const every = figRows.length ? 1 : Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 70))));
  const labelIdx = timeAxis ? [] : points.map((_, i) => i).filter((i) => (n - 1 - i) % every === 0);
  const FIG_ROW = 18;
  const svgH = HEIGHT + (figRows.length ? figRows.length * FIG_ROW + 8 : 0);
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

  /** The point nearest a pointer's x. With `dataOnly`, only points that have a value (not average-only spots). */
  const nearest = (clientX: number, dataOnly = false) => {
    const el = wrap.current;
    if (!el || !n) return null;
    const px = clientX - el.getBoundingClientRect().left;
    let best: number | null = null;
    let dist = Infinity;
    for (let i = 0; i < n; i++) {
      if (points[i].value == null && (dataOnly || average?.[i] == null)) continue;
      const d = Math.abs(x(i) - px);
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
    return best;
  };
  const pick = (clientX: number) => {
    const i = nearest(clientX);
    if (i != null) setHover(i);
  };

  const tip = hover != null ? points[hover] : null;
  const tipX = hover != null ? x(hover) : 0;
  const colW = Math.max(2, Math.min(36, band - 3));
  const r = n > 60 ? 3 : 4;
  const showLegend = !!average && !!averageLabel && !!seriesLabel;

  const detailFor = (i: number): ChartDetail => {
    const p = points[i];
    const rows = [{ label: valueLabel, value: p.value != null ? format(p.value) : "None" }];
    if (average && averageLabel && average[i] != null) rows.push({ label: averageLabel, value: format(average[i]!) });
    return { ...p.detail, title: p.detail?.title ?? p.fullLabel, rows: p.detail?.ownRows ? (p.detail.rows ?? []) : [...rows, ...(p.detail?.rows ?? [])] };
  };

  return (
    <section className={plain ? "stat-chart" : "card stat-card stat-chart"} aria-labelledby={headingId}>
      {plain ? <h3 id={headingId}>{title}</h3> : <h2 id={headingId}>{title}</h2>}
      {controls}
      {points.length > 1 && !stack && (
        <div className="range-switch tc-view-switch" role="group" aria-label="Chart type">
          {options.map((k) => (
            // Dec 31 (his call): "whenever there is a bar, dot, or line, don't say it. Just have like [an] icon."
            <button key={k} type="button" aria-pressed={kind === k} aria-label={VIEW_NAMES[k]} title={VIEW_NAMES[k]} onClick={() => pickView(k)}>
              <ViewIcon k={k} />
            </button>
          ))}
        </div>
      )}
      {stack && points.length > 1 && (
        <div className="range-switch tc-view-switch" role="group" aria-label="Chart type">
          {(["stacked", "grouped", "line"] as StackView[]).map((v) => (
            <button key={v} type="button" aria-pressed={stackView === v} aria-label={STACK_NAMES[v]} title={STACK_NAMES[v]} onClick={() => pickStack(v)}>
              <StackIcon v={v} />
            </button>
          ))}
        </div>
      )}
      <p className="stat-summary">{summary}</p>
      {showLegend && (
        <p className="tc-chart-legend" aria-hidden="true">
          <span className={`tc-legend-key is-${kind === "columns" ? "column" : kind === "dots" ? "dot" : "line"}`} /> {seriesLabel}
          <span className="tc-legend-key is-average" /> {averageLabel}
          {legendNote && <span className="tc-legend-note">{legendNote}</span>}
        </p>
      )}
      {stack && (
        <p className="tc-chart-legend tc-stack-legend" aria-hidden="true">
          {stack.map((part) => (
            <span key={part.label} className="tc-stack-item">
              {sv === "line" ? (
                <svg className="tc-stack-key-line" width="26" height="10" viewBox="0 0 26 10" aria-hidden="true">
                  <line x1="1" x2="25" y1="5" y2="5" stroke={part.color} strokeWidth="3" strokeDasharray={STACK_DASH[stack.indexOf(part)] || undefined} />
                </svg>
              ) : (
                <span className="tc-legend-key is-stack" style={{ background: part.color }} />
              )}{" "}
              {part.label}
            </span>
          ))}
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
        onClick={(e) => {
          const i = nearest(e.clientX, true);
          if (i != null) {
            setHover(i);
            setOpen(i);
          }
        }}
      >
        <svg width={width} height={svgH} viewBox={`0 0 ${width} ${svgH}`} role="presentation" className={hover != null ? "has-hover" : undefined}>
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
            <text key={points[i].key} className="tc-chart-axis" x={x(i)} y={HEIGHT - 6} textAnchor={i === n - 1 && !banded ? "end" : "middle"}>
              {points[i].label}
            </text>
          ))}
          {figRows.map((row, k) => (
            <g key={row.label} className={`tc-chart-figs is-row-${k}`}>
              <text className="tc-chart-axis tc-chart-fig-label" x={PAD.left - 6} y={HEIGHT + 14 + k * FIG_ROW} textAnchor="end">
                {row.label}
              </text>
              {row.values.map((v, i) =>
                v == null ? null : (
                  <text key={points[i]?.key ?? i} className={`tc-chart-axis tc-chart-fig${hover === i ? " is-on" : ""}`} x={x(i)} y={HEIGHT + 14 + k * FIG_ROW} textAnchor="middle">
                    {v}
                  </text>
                ),
              )}
            </g>
          ))}
          {hover != null && <line className="tc-chart-cross" x1={tipX} x2={tipX} y1={PAD.top} y2={PAD.top + plotH} />}

          {sv === "grouped" &&
            stack &&
            points.map((p, i) =>
              stack.map((part, k) => {
                const v = part.values[i] ?? 0;
                if (!v) return null;
                const w = colW / stack.length;
                return (
                  <rect
                    key={`${p.key}-${part.label}`}
                    className={`tc-chart-col tc-chart-seg${hover === i ? " is-on" : ""}`}
                    style={{ "--seg": part.color } as React.CSSProperties}
                    x={x(i) - colW / 2 + k * w}
                    y={y(v)}
                    width={Math.max(1, w)}
                    height={Math.max(1, y(0) - y(v))}
                  />
                );
              }),
            )}
          {sv === "line" &&
            stack &&
            stack.map((part, k) => (
              <g key={part.label}>
                {/* An ink edge under each line keeps the light colours readable on Poster's yellow. */}
                <path className="tc-stack-edge" d={path(part.values)} style={{ strokeDasharray: STACK_DASH[k] || undefined }} />
                <path className="tc-stack-line" d={path(part.values)} style={{ stroke: part.color, strokeDasharray: STACK_DASH[k] || undefined }} />
                {n <= 31 &&
                  part.values.map((v, i) =>
                    v == null ? null : k === 1 ? (
                      <rect key={i} className="tc-stack-pt" style={{ fill: part.color }} x={x(i) - 3.5} y={y(v) - 3.5} width="7" height="7" />
                    ) : k === 2 ? (
                      <path key={i} className="tc-stack-pt" style={{ fill: part.color }} d={`M${x(i)},${y(v) - 4.5}l4.5,4.5l-4.5,4.5l-4.5,-4.5z`} />
                    ) : (
                      <circle key={i} className="tc-stack-pt" style={{ fill: part.color }} cx={x(i)} cy={y(v)} r="3.5" />
                    ),
                  )}
              </g>
            ))}
          {sv === "stacked" &&
            stack &&
            points.map((p, i) => {
              let base = 0;
              // Jan 1 (second look): one column's parts sit in one group, so Woodblock's brush mask and rough edge
              // draw the column as one bar with three colours, not three separate strokes.
              return (
                <g key={p.key} className="tc-stack-col">
                  {stack.map((part) => {
                const v = part.values[i] ?? 0;
                if (!v) return null;
                const y0 = y(base);
                base += v;
                const y1 = y(base);
                return (
                  <rect
                    key={`${p.key}-${part.label}`}
                    className={`tc-chart-col tc-chart-seg${hover === i ? " is-on" : ""}`}
                    style={{ "--seg": part.color } as React.CSSProperties}
                    x={x(i) - colW / 2}
                    y={Math.min(y0, y1)}
                    width={colW}
                    height={Math.max(1, Math.abs(y0 - y1))}
                  />
                );
                  })}
                </g>
              );
            })}
          {kind === "columns" &&
            !stack &&
            points.map((p, i) =>
              p.value ? (
                <rect
                  key={p.key}
                  className={`tc-chart-col${hover === i ? " is-on" : ""}`}
                  data-heat={heatOf(p.value, points.map((q) => q.value))}
                  x={x(i) - colW / 2}
                  y={Math.min(y(p.value), y(0) - 2)}
                  width={colW}
                  height={Math.max(2, Math.abs(y(0) - y(p.value)))}
                  rx={Math.min(4, colW / 2)}
                />
              ) : null,
            )}
          {kind === "area" && areaPath && <path className="tc-chart-area" d={areaPath} />}
          {!stack && (kind === "line" || kind === "area") && <path className="tc-chart-line" d={path(series)} />}
          {!stack && (kind === "line" || kind === "area") &&
            n <= 30 &&
            points.map((p, i) => (p.value != null ? <circle key={p.key} className="tc-chart-point" data-heat={heatOf(p.value, points.map((q) => q.value))} cx={x(i)} cy={y(p.value)} r={3} /> : null))}
          {kind === "dots" &&
            points.map((p, i) =>
              p.value != null ? <circle key={p.key} className={`tc-chart-dot${hover === i ? " is-on" : ""}`} data-heat={heatOf(p.value, points.map((q) => q.value))} cx={x(i)} cy={y(p.value)} r={r} /> : null,
            )}
          {average && <path className="tc-chart-average" d={path(average)} />}
          {hover != null && tip?.value != null && kind !== "columns" && !stack && (
            <circle className="tc-chart-focus" cx={tipX} cy={y(tip.value)} r={7.5} />
          )}
        </svg>
        {tip && (
          // Dec 30 (his call): the bubble sits beside the point it describes, never over it, and flips near the edge.
          <div
            className={`tc-chart-tip side-tip ${tipX > width / 2 ? "on-left" : "on-right"}`}
            style={{
              left: tipX > width / 2 ? undefined : tipX + 16,
              right: tipX > width / 2 ? width - tipX + 16 : undefined,
              top: Math.min(Math.max((tip.value != null ? y(tip.value) : PAD.top + plotH / 2) - 34, 0), HEIGHT - 90),
            }}
          >
            <strong>{tip.fullLabel}</strong>
            <span>{tip.value != null ? format(tip.value) : "None"}</span>
            {stack?.map((part) => (
              <span key={part.label} className="tc-chart-tip-avg">
                {part.label}: {format(part.values[hover!] ?? 0)}
              </span>
            ))}
            {average && average[hover!] != null && averageLabel && (
              <span className="tc-chart-tip-avg">
                {averageLabel}: {format(average[hover!]!)}
              </span>
            )}
            <span className="tc-chart-tip-more">Tap for details</span>
          </div>
        )}
      </div>
      {note && <p className="hint">{note}</p>}
      {/* Dec 30 (his call): no "Show as a table"; the table stays for screen readers only. */}
      <div className="visually-hidden">
        <table className="stat-table">
          <caption className="visually-hidden">{title}</caption>
          <thead>
            <tr>
              <th scope="col">{columnLabel}</th>
              <th scope="col">{valueLabel}</th>
              {average && averageLabel && <th scope="col">{averageLabel}</th>}
              {stack?.map((part) => (
                <th key={part.label} scope="col">
                  {part.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...points.keys()].reverse().map((i) => (
              <tr key={points[i].key}>
                <th scope="row">
                  <button type="button" className="link-button" onClick={() => setOpen(i)}>
                    {points[i].fullLabel}
                  </button>
                </th>
                <td>{points[i].value != null ? format(points[i].value!) : "–"}</td>
                {average && averageLabel && <td>{average[i] != null ? format(average[i]!) : "–"}</td>}
                {stack?.map((part) => <td key={part.label}>{part.values[i] != null ? format(part.values[i]!) : "–"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <DetailPanel detail={open != null && points[open] ? detailFor(open) : null} onClose={() => setOpen(null)} />
    </section>
  );
}

