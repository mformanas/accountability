import type { StatsRange } from "@/lib/habitStats";

/**
 * Jan 1 (his call): every detail page looks the same when nothing is logged, the way Steps does. One card that says
 * nothing is logged yet and how to log the first one (the page hides its period filters and any second card).
 */
export function StatsEmpty({ how, title = "Nothing logged yet" }: { how: string; title?: string }) {
  return (
    <div className="card stats-empty">
      <h2>{title}</h2>
      <p>{how}</p>
    </div>
  );
}

/** The words for a period with nothing in it, shared by every block (and by the block fallback in BlockStats). */
export function periodEmptyText(within: string, range: StatsRange) {
  return range === "all" ? "Nothing logged yet. Log one from Log a goal and it shows here." : `Nothing logged ${within}. Pick a longer range above.`;
}

/** Logged before, but nothing in this period: one line under the block's own filter. */
export function PeriodEmpty({ within, range }: { within: string; range: StatsRange }) {
  return <p className="hint period-empty">{periodEmptyText(within, range)}</p>;
}
