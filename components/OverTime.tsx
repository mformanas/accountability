"use client";

import { useEffect, useId, useRef, useState } from "react";
import { pickScope, useKept } from "@/lib/sessionPick";
import { addDays, fromISO } from "@/lib/dates";
import { weekStart } from "@/lib/workoutStats";
import { type ChartDetail, DetailPanel } from "@/components/workout/DetailPanel";
import { PeriodCal } from "@/components/PeriodCal";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type Period = { start: string; days: number };
type Series = (number | null)[];

/**
 * Dec 29 (his call): "how I'm doing this week compared to last week", and the same for months, plus the overall
 * average. Each chart lays this period over the last one, day by day from the start, with a third line for his
 * average week or month across all his history (Jan 2: on a page that loads a year at a time, across the loaded days,
 * and the line says from when).
 * Totals (distance, workouts, days) run up as a running total. For steps and nutrients, where a total says little,
 * `perDay` charts the running daily average instead.
 */
type Metric = {
  label: string;
  entries: [string, number][];
  what: string;
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  perDay?: boolean;
  lowerBetter?: boolean;
  /** Jan 2: on a page that loads a year at a time, the average covers only the loaded days; this says from when ("since Jan 2026"). */
  since?: string;
};

/** Dec 30 (his call): with a second measure (pace beside distance), a switch picks which one both charts show. */
export function OverTime(props: Omit<Metric, "label"> & { today: string; label?: string; alt?: Metric }) {
  const { alt, today, label = "Distance", ...main } = props;
  const [scope] = useState(pickScope);
  const [which, setWhich] = useKept<number>(`ot:${scope}:${main.what}:metric`, 0, (v) => v === "0" || v === "1");
  if (!alt || !alt.entries.length) return <OverTimeOne {...main} today={today} />;
  const metrics: Metric[] = [{ ...main, label }, alt];
  const m = metrics[which];
  const toggle = (
    <div className="range-switch ot-metric" role="group" aria-label="Measure">
      {metrics.map((x, i) => (
        <button key={x.label} type="button" aria-pressed={i === which} onClick={() => setWhich(i)}>
          {x.label}
        </button>
      ))}
    </div>
  );
  return <OverTimeOne key={m.label} {...m} today={today} toggle={toggle} />;
}

function OverTimeOne({
  entries,
  today,
  what,
  format,
  axisFormat,
  perDay = false,
  lowerBetter = false,
  since,
  toggle,
}: {
  entries: [string, number][];
  today: string;
  what: string;
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  perDay?: boolean;
  lowerBetter?: boolean;
  since?: string;
  toggle?: React.ReactNode;
}) {
  if (!entries.length) return null;
  const byDay = new Map<string, number>();
  for (const [d, v] of entries) byDay.set(d, (byDay.get(d) ?? 0) + v);
  const first = [...byDay.keys()].sort()[0];
  const marked = new Set([...byDay.entries()].filter(([, v]) => v > 0).map(([d]) => d));

  // A period's line: running total (or running daily average) by day, up to `upTo` days.
  const line = (p: Period, upTo = p.days): Series => {
    const out: Series = [];
    let sum = 0;
    let n = 0;
    for (let i = 0; i < p.days; i++) {
      if (i >= upTo) {
        out.push(null);
        continue;
      }
      const v = byDay.get(addDays(p.start, i));
      if (v != null) {
        sum += v;
        n++;
      }
      out.push(perDay ? (n ? sum / n : null) : sum);
    }
    return out;
  };
  // The average line: each day's mean over every full past period that reaches that day.
  const average = (past: Period[], len: number): Series => {
    // A shorter month holds its last value to day 31, so the line doesn't dip where only long months count.
    const lines = past.map((p) => {
      const l = line(p);
      while (l.length < len) l.push(l[l.length - 1] ?? null);
      return l;
    });
    return Array.from({ length: len }, (_, i) => {
      const vals = lines.map((l) => l[i]).filter((v): v is number => v != null);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    });
  };

  // Weeks run Sunday to Saturday, like the rest of the app.
  const thisWeek = weekStart(today);
  const wNow: Period = { start: thisWeek, days: 7 };
  const wPrev: Period = { start: addDays(thisWeek, -7), days: 7 };
  const pastWeeks: Period[] = [];
  for (let s = weekStart(first); s < thisWeek; s = addDays(s, 7)) pastWeeks.push({ start: s, days: 7 });
  const wIdx = Math.round((fromISO(today).getTime() - fromISO(thisWeek).getTime()) / 86_400_000);

  const t = fromISO(today);
  const monthOf = (y: number, m: number): Period => ({ start: iso(new Date(y, m, 1)), days: new Date(y, m + 1, 0).getDate() });
  const mNow = monthOf(t.getFullYear(), t.getMonth());
  const mPrev = monthOf(t.getFullYear(), t.getMonth() - 1);
  const pastMonths: Period[] = [];
  const f = fromISO(first);
  for (let y = f.getFullYear(), m = f.getMonth(); iso(new Date(y, m, 1)) < mNow.start; m++) pastMonths.push(monthOf(y, m));
  const mIdx = t.getDate() - 1;

  const shortDay = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const monthName = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  // Every week and month he can pick, newest first. The current one stops at today.
  const weeks: Choice[] = [wNow, ...[...pastWeeks].reverse()].map((p, i) => ({
    key: p.start,
    label: i === 0 ? "This week" : i === 1 ? "Last week" : `Week of ${shortDay(p.start)}`,
    words: i === 0 ? "this week" : i === 1 ? "last week" : `the week of ${shortDay(p.start)}`,
    series: i === 0 ? line(p, wIdx + 1) : line(p),
    at: i === 0 ? wIdx : 6,
  }));
  if (weeks.length < 2) weeks.push({ key: wPrev.start, label: "Last week", words: "last week", series: line(wPrev), at: 6 });
  const months: Choice[] = [mNow, ...[...pastMonths].reverse()].map((p, i) => ({
    key: p.start,
    label: i === 0 ? "This month" : i === 1 ? "Last month" : monthName(p.start),
    words: i === 0 ? "this month" : i === 1 ? "last month" : monthName(p.start),
    series: i === 0 ? line(p, mIdx + 1) : line(p),
    at: i === 0 ? mIdx : p.days - 1,
  }));
  if (months.length < 2) months.push({ key: mPrev.start, label: "Last month", words: "last month", series: line(mPrev), at: mPrev.days - 1 });

  return (
    <section className="over-time" aria-label={`${what}: this week and this month against the last one and your average`}>
      <CompareChart toggle={toggle} what={what} lowerBetter={lowerBetter} marked={marked} title="Week over week" unit="week" choices={weeks} avg={average(pastWeeks, 7)} labels={WEEKDAYS} format={format} axisFormat={axisFormat ?? format} perDay={perDay} since={since} />
      <CompareChart
        toggle={toggle}
        what={what}
        lowerBetter={lowerBetter}
        marked={marked}
        title="Month over month"
        unit="month"
        choices={months}
        avg={average(pastMonths, 31)}
        labels={Array.from({ length: 31 }, (_, i) => String(i + 1))}
        format={format}
        axisFormat={axisFormat ?? format}
        perDay={perDay}
        since={since}
      />
    </section>
  );
}

/** One week or month he can pick: its line, and the day it's read at (today for the current one, else its last day). */
type Choice = { key: string; label: string; words: string; series: Series; at: number };

/** "ahead of last week by 3.2 mi", "behind your average week by 1,200", "level with last week". */
function versus(now: number, other: number | null, label: string, format: (v: number) => string, lowerBetter = false) {
  if (other == null) return null;
  const d = now - other;
  // Jan 1 (second look): a gap too small to show ("behind by 0") reads as level.
  if (Math.abs(d) < 1e-9 || format(Math.abs(d)) === format(0)) return `level with ${label}`;
  if (lowerBetter) return `${d < 0 ? "faster than" : "slower than"} ${label} by ${format(Math.abs(d))}`;
  return `${d > 0 ? "ahead of" : "behind"} ${label} by ${format(Math.abs(d))}`;
}

function CompareChart({
  toggle,
  what,
  lowerBetter,
  marked,
  title,
  unit,
  choices,
  avg,
  labels,
  format,
  axisFormat,
  perDay,
  since,
}: {
  toggle?: React.ReactNode;
  what: string;
  title: string;
  unit: "week" | "month";
  choices: Choice[];
  avg: Series;
  labels: string[];
  format: (v: number) => string;
  axisFormat: (v: number) => string;
  perDay: boolean;
  marked: Set<string>;
  lowerBetter: boolean;
  since?: string;
}) {
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(520);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Dec 29 (his call): he picks which week or month to look at and which to compare it with. This vs last by default.
  const [scope] = useState(pickScope);
  const [mainKey, setMainKey] = useKept<string>(`ot:${scope}:${what}:${title}:show`, choices[0].key, (v) => choices.some((c) => c.key === v));
  const [otherKey, setOtherKey] = useKept<string>(`ot:${scope}:${what}:${title}:against`, choices[1].key, (v) => choices.some((c) => c.key === v));
  const main = choices.find((c) => c.key === mainKey) ?? choices[0];
  const other = choices.find((c) => c.key === otherKey) ?? choices[1];
  const data = { now: main.series, prev: other.series, avg, labels, at: main.at };

  const n = data.labels.length;
  const now = data.now[data.at] ?? 0;
  const prevAt = data.prev[Math.min(data.at, data.prev.length - 1)] ?? data.prev.filter((v) => v != null).pop() ?? null;
  const avgAt = data.avg[data.at] ?? null;
  const so = main === choices[0] ? `${main.label} so far` : main.label;
  const parts = [versus(now, prevAt, other.words, format, lowerBetter), versus(now, avgAt, `your average ${unit}${since ? ` ${since}` : ""}`, format, lowerBetter)].filter(Boolean);
  const summary = `${so}${perDay ? ", average a day" : ""}: ${format(now)}${parts.length ? `, ${parts.join(", and ")}` : ""}.`;
  // Dec 30 (his call): pick the week or month on a calendar, so he sees which one it is.
  const lastDay = addDays(choices[0].key, choices[0].at);
  const oldest = choices[choices.length - 1].key;
  const pick = (label: string, value: string, set: (v: string) => void) => {
    const c = choices.find((x) => x.key === value) ?? choices[0];
    return (
      <div className="ot-pick">
        <span>{label}</span>
        <PeriodCal
          mode={unit}
          value={value}
          min={oldest}
          max={lastDay}
          align="right"
          name={`${label}: ${unit}`}
          label={c.label}
          nowLabel={unit === "week" ? "This week" : "This month"}
          marked={marked}
          onPick={(d) => {
            const key = unit === "week" ? weekStart(d) : `${d.slice(0, 7)}-01`;
            if (choices.some((x) => x.key === key)) set(key);
          }}
        />
      </div>
    );
  };
  const all = [...data.now, ...data.prev, ...data.avg].filter((v): v is number => v != null);
  // Jan 1 (last list): a count (workouts, meals, swims) is never a fraction, so its axis shows whole numbers only, each
  // line sitting at the number it is labelled with. The average line can still fall between them.
  const counts = [...data.now, ...data.prev].filter((v): v is number => v != null).every((v) => Number.isInteger(v));
  const rawTop = Math.max(1, ...all);
  const wholeTop = Math.ceil(rawTop);
  const top = counts ? (wholeTop > 1 && wholeTop % 2 ? wholeTop + 1 : wholeTop) : rawTop;
  const max = top * 1.08;
  const H = 210;
  const pad = { l: 48, r: 12, t: 12, b: 26 };
  const x = (i: number) => pad.l + (n === 1 ? 0 : (i / (n - 1)) * (w - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const path = (s: Series) => {
    let d = "";
    let pen = false;
    s.forEach((v, i) => {
      if (v == null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
      pen = true;
    });
    return d.trim();
  };
  const shown = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
  const ticks = counts ? (top <= 1 ? [0, 1] : [0, top / 2, top]) : [0, shown(top / 2), shown(top)];
  const every = n > 10 ? 5 : 1;
  // Dec 30 (his call): tap a day on the chart to see it in the details panel, this one against the other and the average.
  const [hover, setHover] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  // Dec 30 (his call): hover shows the numbers, a tap opens the details; on every detail page.
  const step = n > 1 ? (w - pad.l - pad.r) / (n - 1) : w - pad.l - pad.r;
  const dayWord = unit === "week" ? (i: number) => labels[i] : (i: number) => `Day ${labels[i]}`;
  const detailFor = (i: number): ChartDetail => {
    const a = data.now[i];
    const b = data.prev[i];
    const c = data.avg[i];
    const rows = [
      { label: main.label, value: a != null ? format(a) : "Not yet" },
      { label: other.label, value: b != null ? format(b) : "No data" },
      { label: `Your average ${unit}${since ? ` ${since}` : ""}`, value: c != null ? format(c) : "No data" },
    ];
    const word = (x: number, y: number) => (lowerBetter ? (x <= y ? "Faster" : "Slower") : x >= y ? "Ahead" : "Behind");
    if (a != null && b != null) rows.push({ label: `Against ${other.label.toLowerCase()}`, value: `${word(a, b)} by ${format(Math.abs(a - b))}` });
    if (a != null && c != null) rows.push({ label: "Against your average", value: `${word(a, c)} by ${format(Math.abs(a - c))}` });
    return { title: `${title}: ${dayWord(i)}${perDay ? ", average so far" : ", running total"}`, rows };
  };

  return (
    <section className="card stat-card stat-chart over-time-chart" aria-labelledby={id}>
      {/* Jan 1 (second look): with no measure switch beside it, the heading names what it compares ("Calories week over week"). */}
      <h2 id={id}>{toggle ? title : `${what.split(",")[0]} ${title.toLowerCase()}`}</h2>
      {/* Dec 30 (his call): Show and Against sit at the right, above the words. */}
      <div className="ot-picks">
        {/* Dec 30 (his call): Distance or Pace sits inside each chart, beside Show and Against. */}
        {toggle}
        {pick("Show", main.key, setMainKey)}
        {pick("Against", other.key, setOtherKey)}
      </div>
      <p>{summary}</p>
      <ul className="ot-legend" aria-hidden="true">
        <li>
          <i className="ot-key ot-key-now" /> {main.label}
        </li>
        <li>
          <i className="ot-key ot-key-prev" /> {other.label}
        </li>
        <li>
          <i className="ot-key ot-key-avg" /> Your average {unit}{since ? ` ${since}` : ""}
        </li>
      </ul>
      <div ref={wrap} className="ot-plot">
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={summary} className={hover != null ? "has-hover" : undefined}>
          {ticks.map((v, k) => (
            <g key={k}>
              <line x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} className="ot-grid" />
              {/* Jan 1: a little further left, so a dot on the first day never covers the 0. */}
              <text x={pad.l - 11} y={y(v) + 4} textAnchor="end" className="ot-axis">
                {axisFormat(v)}
              </text>
            </g>
          ))}
          {data.labels.map((l, i) =>
            i % every === 0 || i === n - 1 ? (
              <text key={l} x={x(i)} y={H - 6} textAnchor="middle" className="ot-axis">
                {l}
              </text>
            ) : null,
          )}
          <path d={path(data.avg)} className="ot-avg" />
          <path d={path(data.prev)} className="ot-prev" />
          <path d={path(data.now)} className="ot-now" />
          {data.now[data.at] != null && <circle cx={x(data.at)} cy={y(now)} r="5.5" className="ot-dot" />}
          {hover != null && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} className="ot-grid" strokeDasharray="4 3" />
              {[data.now, data.prev, data.avg].map((sr, k) => (sr[hover] != null ? <circle key={k} cx={x(hover)} cy={y(sr[hover]!)} r={k === 0 ? 7 : 5} className={`ot-dot ot-dot-on ot-dot-${["now", "prev", "avg"][k]}`} /> : null))}
            </g>
          )}
          {data.labels.map((_, i) => (
            <rect
              key={`hit${i}`}
              x={Math.max(0, x(i) - step / 2)}
              y={pad.t}
              width={step}
              height={H - pad.t - pad.b}
              fill="transparent"
              style={{ cursor: "pointer", outline: "none" }}
              tabIndex={0}
              role="button"
              aria-label={`${dayWord(i)}: details`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover((h) => (h === i ? null : h))}
              onFocus={() => setHover(i)}
              onClick={() => setOpen(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setOpen(i);
                }
              }}
            />
          ))}
        </svg>
        {hover != null && (() => {
          const a = data.now[hover];
          const b = data.prev[hover];
          // Dec 30 (his call): beside the hovered day, never on top of its dots; flips near the edge.
          const px = x(hover);
          const flip = px > w / 2;
          const vals = [a, b, data.avg[hover]].filter((v): v is number => v != null).map(y);
          const mid = vals.length ? (Math.min(...vals) + Math.max(...vals)) / 2 : H / 2;
          const top = Math.min(Math.max(mid - 40, 0), H - 96);
          return (
            <div className={`ot-tip side-tip ${flip ? "on-left" : "on-right"}`} style={{ left: flip ? undefined : px + 16, right: flip ? w - px + 16 : undefined, top }} aria-hidden="true">
              <strong>{dayWord(hover)}</strong>
              {main.label}: {a != null ? format(a) : "Not yet"}
              <br />
              {other.label}: {b != null ? format(b) : "No data"}
              {a != null && b != null && (
                <>
                  <br />
                  {lowerBetter ? (a <= b ? "Faster" : "Slower") : a >= b ? "Ahead" : "Behind"} by {format(Math.abs(a - b))}
                </>
              )}
            </div>
          );
        })()}
      </div>
      <DetailPanel detail={open != null ? detailFor(open) : null} onClose={() => setOpen(null)} />
    </section>
  );
}
