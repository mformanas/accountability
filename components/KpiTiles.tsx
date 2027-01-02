import { emptyTile } from "@/lib/habitStats";

/** One KPI card: a label, the number with its unit, and an optional note under it. */
export type Kpi = { label: string; value: string; sub?: string };

/** About how wide a value is in Orbitron, in ems, with a little to spare. */
const widthOf = (v: string) => +[...v].reduce((w, c) => w + (/[\s.,:'il1|]/.test(c) ? 0.42 : /[mwMW%]/.test(c) ? 1.12 : 0.88), 0).toFixed(2);

/**
 * The shared KPI cards of every detail page (his Dec 31 calls: the cards must follow the design system on every page).
 * Every page passes its numbers here rather than drawing its own cards; a card with nothing to show drops out, and
 * the row disappears when every card is empty.
 */
export function KpiTiles({ tiles: all, label }: { tiles: Kpi[]; label: string }) {
  const tiles = all.filter((t) => !emptyTile(t.value));
  if (!tiles.length) return null;
  return (
    <section aria-label={label}>
      <dl className="stats habit-tiles" data-count={tiles.length}>
        {tiles.map((t) => (
          <div key={t.label}>
            <dt>{t.label}</dt>
            {/* A value keeps the size of the ones beside it, and shrinks only when it would not fit its card on one line. */}
            <dd style={{ "--kpi-em": widthOf(t.value) } as React.CSSProperties}>{t.value}</dd>
            {t.sub && <dd className="stat-sub">{t.sub}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}
