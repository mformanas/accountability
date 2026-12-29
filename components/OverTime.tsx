"use client";

import { addDays, fromISO } from "@/lib/dates";
import { change } from "@/lib/habitStats";
import { weekStart } from "@/lib/workoutStats";
import { TrendChart } from "@/components/workout/TrendChart";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const short = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/**
 * Dec 29 (his call): week over week and month over month on every habit page. The last 12 weeks and the last
 * 12 months side by side, with this week and this month against the one before.
 * `perDay` true charts the average a day (steps, nutrients); otherwise the total (distance, workouts, days).
 */
export function OverTime({
  entries,
  today,
  what,
  format,
  axisFormat,
  perDay = false,
}: {
  entries: [string, number][];
  today: string;
  what: string;
  format: (v: number) => string;
  /** Short axis labels, like 2 in place of "2 workouts". */
  axisFormat?: (v: number) => string;
  perDay?: boolean;
}) {
  if (!entries.length) return null;
  const sum = (start: string, end: string) => {
    let total = 0;
    const days = new Set<string>();
    for (const [d, v] of entries)
      if (d >= start && d <= end) {
        total += v;
        days.add(d);
      }
    return perDay ? (days.size ? total / days.size : 0) : total;
  };
  const thisWeek = weekStart(today);
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(thisWeek, -7 * (11 - i)));
  const t = fromISO(today);
  const months = Array.from({ length: 12 }, (_, i) => new Date(t.getFullYear(), t.getMonth() - (11 - i), 1));
  const wv = weeks.map((s) => sum(s, addDays(s, 6) > today ? today : addDays(s, 6)));
  const mv = months.map((m) => sum(iso(m), iso(new Date(m.getFullYear(), m.getMonth() + 1, 0))));
  const line = (now: number, before: number, unit: string, last: string) => {
    const c = change(now, before);
    return `This ${unit} so far: ${format(now)}${c ? `, ${c.text} on last ${unit}` : ""} (last ${unit}: ${format(before)}). ${last}`;
  };
  const best = (vals: number[]) => vals.reduce((k, v, i) => (v > vals[k] ? i : k), 0);
  const bw = best(wv);
  const bm = best(mv);
  const avgWord = perDay ? ", average a day" : "";
  // A chart with nothing in it reads as broken, so say so in words instead.
  if (!wv.some((v) => v > 0) && !mv.some((v) => v > 0)) return <p className="hint">Nothing in the last 12 months to compare week over week or month over month.</p>;
  return (
    <section className="over-time" aria-label={`${what} week over week and month over month`}>
      {!wv.some((v) => v > 0) ? (
        <p className="hint">Nothing in the last 12 weeks, so there&apos;s no week over week to show.</p>
      ) : (
      <TrendChart
        title="Week over week"
        summary={line(wv[11], wv[10], "week", `Best of the last 12: ${format(wv[bw])}, week of ${short(weeks[bw])}.`)}
        kind="columns"
        points={weeks.map((s, i) => ({
          key: s,
          label: i === 11 ? "This wk" : short(s),
          fullLabel: `Week of ${short(s)}${avgWord}`,
          value: Math.round(wv[i] * 100) / 100,
        }))}
        format={format}
        axisFormat={axisFormat}
        columnLabel="Week"
        valueLabel={what}
      />
      )}
      {/* Dec 29 (his call): month over month as a line. */}
      <TrendChart
        title="Month over month"
        summary={line(mv[11], mv[10], "month", `Best of the last 12: ${format(mv[bm])}, ${months[bm].toLocaleDateString(undefined, { month: "long", year: "numeric" })}.`)}
        kind="line"
        points={months.map((m, i) => ({
          key: iso(m),
          label: m.toLocaleDateString(undefined, { month: "short" }),
          fullLabel: `${m.toLocaleDateString(undefined, { month: "long", year: "numeric" })}${avgWord}`,
          value: Math.round(mv[i] * 100) / 100,
        }))}
        format={format}
        axisFormat={axisFormat}
        columnLabel="Month"
        valueLabel={what}
      />
    </section>
  );
}
