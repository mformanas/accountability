"use client";

import { createContext, type CSSProperties, type ReactNode, useContext, useEffect, useId, useState } from "react";
import { BlockDates, BlockDay, OnlyBlocks, type Place, PLACES, SportStats, useCovers } from "@/components/HabitStatsView";
import { PeriodCal } from "@/components/PeriodCal";
import { addDays, fromISO, toISO, todayISO } from "@/lib/dates";
import { weekStart } from "@/lib/workoutStats";
import { PeriodPicker } from "@/components/PeriodPicker";
import { outings, STATS_RANGES, type StatsRange, windowFor, yearLabel } from "@/lib/habitStats";
import { useFirstEntry } from "@/lib/firstEntry";
import { periodEmptyText } from "@/components/StatsEmpty";
import { getPick, pickScope, useKept } from "@/lib/sessionPick";
import type { WorkoutLog } from "@/lib/workouts";
import { InkLoader } from "@/components/InkLoader";
import css from "./BlockStats.module.css";

/**
 * Dec 30 (his call): on every detail page each block (the KPI cards and every chart) has its own Day, Week, Month,
 * Year or All, in place of one filter for the page, and the bars and dots are drawn dotted in the habit's color.
 */
export type BlockDef = { key: string; filter: boolean; noDay?: boolean };
export const BLOCKS: Record<"sport" | "workouts" | "amount" | "days", BlockDef[]> = {
  sport: [
    { key: "tiles", filter: true },
    // Dec 30 (his call): a day makes no sense for the distance chart.
    { key: "distance", filter: true, noDay: true },
    { key: "pace", filter: true, noDay: true },
    { key: "hr", filter: true },
    { key: "zones", filter: true },
    { key: "bands", filter: true },
    { key: "overtime", filter: false },
    // Dec 30 (his calls): pick sessions of this sport to compare, just before Your bests.
    { key: "compare", filter: false },
    { key: "bests", filter: false },
    { key: "list", filter: true },
  ],
  workouts: [
    { key: "tiles", filter: true },
    { key: "chart", filter: true },
    { key: "kinds", filter: true },
    { key: "weekdays", filter: true },
    { key: "overtime", filter: false },
    { key: "list", filter: true },
  ],
  amount: [
    { key: "tiles", filter: true },
    { key: "chart", filter: true },
    { key: "weekdays", filter: true },
    { key: "best", filter: true },
    { key: "overtime", filter: false },
    { key: "list", filter: true },
  ],
  days: [
    { key: "tiles", filter: true },
    { key: "chart", filter: true },
    { key: "weekdays", filter: true },
    { key: "overtime", filter: false },
  ],
};
// Dec 30 (his calls): Day, Week, Month, Year and All on every chart (All came back: he meant only the top switcher).
const RANGES = STATS_RANGES as { id: StatsRange; label: string }[];

/** A stats body shown block by block, each block with its own period, dotted in the habit's color. */
export function PerBlock({ kind, blocks, children }: { kind: string; blocks: BlockDef[]; children: (r: StatsRange) => ReactNode }) {
  const id = `dots-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <div className={css.dotted} data-kind={kind} style={{ "--dot-fill": `url(#${id})`, "--sport": `var(--id-${kind}, var(--hc))` } as CSSProperties}>
      <svg width="0" height="0" className={css.defs} aria-hidden="true" focusable="false">
        <defs>
          <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" style={{ fill: `var(--id-${kind}, var(--hc))` }} />
            <circle cx="3" cy="3" r="1.3" fill="rgba(0,0,0,0.35)" />
          </pattern>
        </defs>
      </svg>
      {blocks.map((b) => (
        <Block key={b.key} kind={b.key} filter={b.filter} noDay={b.noDay}>
          {(r) => <OnlyBlocks.Provider value={[b.key]}>{children(r)}</OnlyBlocks.Provider>}
        </Block>
      ))}
    </div>
  );
}

/** One block with its own period switch (it folds into a filter button on phones). */
const NOW: Record<StatsRange, string> = { day: "Today", week: "This week", month: "This month", year: "This year", all: "Now" };
const nowLabel = (r: StatsRange) => NOW[r];

/** The last day of the period that holds `d`, never after today. */
function periodEnd(r: StatsRange, d: string, today: string) {
  const t = fromISO(d);
  const end = r === "day" ? d : r === "week" ? addDays(weekStart(d), 6) : r === "year" ? `${d.slice(0, 4)}-12-31` : toISO(new Date(t.getFullYear(), t.getMonth() + 1, 0));
  return end > today ? today : end;
}
function periodLabel(r: StatsRange, d: string, today: string) {
  const t = fromISO(d);
  if (r === "day") return d === today ? "Today" : t.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  if (r === "week") {
    const s = weekStart(d);
    return s === weekStart(today) ? "This week" : `Week of ${fromISO(s).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  }
  if (r === "month") return d.slice(0, 7) === today.slice(0, 7) ? "This month" : t.toLocaleDateString(undefined, { month: "short", year: "numeric" });
  return yearLabel(d, today);
}

/**
 * The day a detail page was opened for (the dashboard's picked day). Each block starts on the period that holds it, so
 * the period's name and what the block adds up always agree, also after midnight. Pages without one start on today.
 */
export const PageDay = createContext<string | null>(null);

export function Block({ kind, filter, noDay, children }: { kind: string; filter: boolean; noDay?: boolean; children: (r: StatsRange) => ReactNode }) {
  const ranges = noDay ? RANGES.filter((x) => x.id !== "day") : RANGES;
  // Dec 30 (his call): every chart opens on Year, and whatever he changes stays until a browser refresh.
  const [scope] = useState(pickScope);
  const [r, setR] = useKept<StatsRange>(`chart:${scope}:${kind}`, "year", (v) => ranges.some((x) => x.id === v));
  // Dec 30 (his call): each chart can look back at a past day, week, month or year. Empty means the current one.
  const [atKept, setAtKept] = useKept<string>(`chart:${scope}:${kind}:at`, "");
  const at = atKept || null;
  const setAt = (d: string | null) => setAtKept(d ?? "");
  const [marked, setMarked] = useState<Set<string> | null>(null);
  const today = todayISO();
  const page = useContext(PageDay);
  const start = page && page < today ? page : today;
  const base = at ?? start;
  const go = (d: string | null, range = r) => {
    if (!d) return setAt(null);
    const end = periodEnd(range, d, today);
    setAt(end === periodEnd(range, start, today) ? null : end);
  };
  const onNow = periodEnd(r, base, today) === periodEnd(r, today, today);
  // Jan 1 (his call): a block with nothing to show says so in the same words as every other block.
  const first = useFirstEntry();
  const shown = windowFor(r, base, first ?? base);
  const emptyText = periodEmptyText(shown.within, r);
  // Jan 2 (his call): a page loads a year at a time, so a block on All, or on an older period, waits for its days
  // (and the period it is compared with) to come before it adds anything up.
  const ready = useCovers(r === "all" ? first : (shown.prev?.start ?? shown.start));
  const t = fromISO(base);
  const prevDay = r === "day" ? addDays(base, -1) : r === "week" ? addDays(weekStart(base), -1) : r === "month" ? toISO(new Date(t.getFullYear(), t.getMonth(), 0)) : `${t.getFullYear() - 1}-12-31`;
  const nextStart = r === "day" ? addDays(base, 1) : r === "week" ? addDays(weekStart(base), 7) : r === "month" ? toISO(new Date(t.getFullYear(), t.getMonth() + 1, 1)) : `${t.getFullYear() + 1}-01-01`;
  return (
    <div className={css.block} data-block={kind}>
      {filter && (
        <div className={css.blockFilter}>
          {r !== "all" && (
          <span className={css.nav}>
            <button type="button" className={css.navArrow} onClick={() => go(prevDay)} aria-label="Earlier">
              ‹
            </button>
            {/* Jan 2 (his call): Year is the calendar year, so the calendar lists the years, newest first, back to the first one with data. */}
            <PeriodCal mode={r} value={base} min={r === "year" && first ? first : undefined} max={today} onPick={(d) => go(d)} label={periodLabel(r, base, today)} name="Period to show" nowLabel={nowLabel(r)} marked={marked} />
            <button type="button" className={css.navArrow} onClick={() => go(nextStart)} disabled={nextStart > today || onNow} aria-label="Later">
              ›
            </button>
            {/* Dec 30 (his call): one tap back to the current day, week, month or year. Hidden when already there. */}
            {!onNow && (
              <button type="button" className={css.navNow} onClick={() => go(today)}>
                {nowLabel(r)}
              </button>
            )}
          </span>
          )}
          <PeriodPicker className={`range-switch ${css.range} chart-range`} label="Show" options={ranges} value={r} onPick={(x) => { setR(x); if (x === "all") setAt(null); else if (at) go(at, x); }} />
        </div>
      )}
      <BlockDates.Provider value={setMarked}>
        <BlockDay.Provider value={at ?? (start === today ? null : start)}>
          <div className={css.blockBody} data-empty={emptyText}>{ready ? children(r) : <InkLoader label="Adding it up" />}</div>
        </BlockDay.Provider>
      </BlockDates.Provider>
    </div>
  );
}

/** A run, ride or swim page block by block, with its indoor/outdoor switch once on top. */
export function SportBlocks({ sport, logs, today }: { sport: "run" | "ride" | "swim"; logs: WorkoutLog[]; today: string }) {
  const [place, setPlace] = useState<Place>("all");
  useEffect(() => {
    const k = getPick(`place-${sport}`);
    if (k === "outdoor" || k === "indoor") setPlace(k);
  }, [sport]);
  return (
    <>
      {/* Jan 1 (his call): with nothing logged yet, the page is one card, with no switch above it. */}
      {sport !== "swim" && outings(logs, sport).length > 0 && (
        <div className="range-switch place-switch" role="group" aria-label="Indoor or outdoor">
          {PLACES.map((p) => (
            <button key={p.id} type="button" aria-pressed={place === p.id} onClick={() => setPlace(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
      )}
      <PerBlock kind={sport} blocks={BLOCKS.sport}>
        {(r) => <SportStats sport={sport} logs={logs} today={today} range={r} placeAs={place} />}
      </PerBlock>
    </>
  );
}
