"use client";

import { type CSSProperties, type ReactNode, useEffect, useId, useState } from "react";
import { OnlyBlocks, type Place, PLACES, SportStats } from "@/components/HabitStatsView";
import { PeriodPicker } from "@/components/PeriodPicker";
import { STATS_RANGES, type StatsRange } from "@/lib/habitStats";
import { getPick, PERIOD_KEY } from "@/lib/sessionPick";
import type { WorkoutLog } from "@/lib/workouts";
import css from "./BlockStats.module.css";

/**
 * Dec 30 (his call): on every detail page each block (the KPI cards and every chart) has its own Day, Week, Month,
 * Year or All, in place of one filter for the page, and the bars and dots are drawn dotted in the habit's color.
 */
export type BlockDef = { key: string; filter: boolean };
export const BLOCKS: Record<"sport" | "workouts" | "amount" | "days", BlockDef[]> = {
  sport: [
    { key: "tiles", filter: true },
    { key: "distance", filter: true },
    { key: "pace", filter: true },
    { key: "hr", filter: true },
    { key: "zones", filter: true },
    { key: "bands", filter: true },
    { key: "overtime", filter: false },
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
// Dec 30 (his call): Day, Week, Month and Year on every chart, no All.
const RANGES = (STATS_RANGES as { id: StatsRange; label: string }[]).filter((x) => x.id !== "all");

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
        <Block key={b.key} kind={b.key} filter={b.filter}>
          {(r) => <OnlyBlocks.Provider value={[b.key]}>{children(r)}</OnlyBlocks.Provider>}
        </Block>
      ))}
    </div>
  );
}

/** One block with its own period switch (it folds into a filter button on phones). */
export function Block({ kind, filter, children }: { kind: string; filter: boolean; children: (r: StatsRange) => ReactNode }) {
  const [r, setR] = useState<StatsRange>("week");
  useEffect(() => {
    const kept = getPick(PERIOD_KEY) as StatsRange | null;
    if (kept && RANGES.some((x) => x.id === kept)) setR(kept);
  }, []);
  return (
    <div className={css.block} data-block={kind}>
      {filter && (
        <div className={css.blockFilter}>
          <PeriodPicker className={`range-switch ${css.range} chart-range`} label="Show" options={RANGES} value={r} onPick={setR} />
        </div>
      )}
      <div className={css.blockBody}>{children(r)}</div>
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
      {sport !== "swim" && (
        <div className="range-switch place-switch" role="group" aria-label="Indoor or outdoor">
          {PLACES.map((p) => (
            <button key={p.id} type="button" aria-pressed={place === p.id} onClick={() => setPlace(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
      )}
      <PerBlock kind={sport} blocks={BLOCKS.sport.filter((b) => b.key !== "bands" || sport === "run")}>
        {(r) => <SportStats sport={sport} logs={logs} today={today} range={r} placeAs={place} />}
      </PerBlock>
    </>
  );
}
