"use client";

import { useContext, useState } from "react";
import { PerBlock } from "@/components/BlockStats";
import { BlockDay, OnlyBlocks } from "@/components/HabitStatsView";
import { TrendChart } from "@/components/workout/TrendChart";
import { describeBest } from "@/lib/exerciseHistory";
import { addDays, fromISO } from "@/lib/dates";
import { splitOf, splitsOf, type Split } from "@/lib/goals";
import { bucketsFor, type StatsRange, windowFor, emptyTile } from "@/lib/habitStats";
import { pickScope, useKept } from "@/lib/sessionPick";
import { getExercise, setsOf, topSet, type WorkoutLog } from "@/lib/workouts";

/**
 * Dec 30 (his call): on a leg, push or pull day page he can pick one exercise and see just its numbers. All shows
 * the whole day type. Each exercise comes from the moves logged in his workouts.
 */
export function SplitBlocks({ split, logs, day }: { split: Split; logs: WorkoutLog[]; day: string }) {
  const [scope] = useState(pickScope);
  const ids = [...new Set(logs.flatMap((l) => l.items.map((i) => i.exerciseId)).filter((id) => splitOf(id) === split))];
  ids.sort((a, b) => name(a).localeCompare(name(b)));
  const [pick, setPick] = useKept<string>(`split:${scope}:${split}`, "all", (v) => v === "all" || ids.includes(v));
  return (
    <>
      {ids.length > 0 && (
        <label className="split-pick">
          <span>Exercise</span>
          <select value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="all">All exercises</option>
            {ids.map((id) => (
              <option key={id} value={id}>
                {name(id)}
              </option>
            ))}
          </select>
        </label>
      )}
      {ids.length === 0 && <p className="hint">No exercises logged for this day type yet. Workouts from Apple Health carry no exercises, so only ones logged here show.</p>}
      <PerBlock key={pick} kind="workouts" blocks={[{ key: "tiles", filter: true }, { key: "chart", filter: true }]}>
        {(r) => <SplitStats split={split} logs={logs} day={day} range={r} pick={pick} />}
      </PerBlock>
    </>
  );
}

const name = (id: string) => getExercise(id)?.name ?? id;
const reps = (s: { reps?: number }) => s.reps ?? 0;

function SplitStats({ split, logs, day: dayProp, range, pick }: { split: Split; logs: WorkoutLog[]; day: string; range: StatsRange; pick: string }) {
  const day = useContext(BlockDay) ?? dayProp;
  const only = useContext(OnlyBlocks);
  const show = (k: string) => !only || only.includes(k);
  const first = logs.reduce((m, l) => (l.date < m ? l.date : m), addDays(day, -400));
  const w = windowFor(range, day, first);
  // One entry per workout: the chosen exercise's sets, or all of this day type's moves.
  const sessions = logs
    .filter((l) => l.date >= w.start && l.date <= w.end)
    .map((l) => {
      const items = l.items.filter((i) => (pick === "all" ? splitOf(i.exerciseId) === split : i.exerciseId === pick));
      return { date: l.date, items, sets: items.flatMap((i) => setsOf(i)) };
    })
    .filter((s) => s.items.length && (pick !== "all" || splitsOf(logs.find((l) => l.date === s.date)!).has(split) || s.sets.length >= 3))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const sets = sessions.reduce((a, s) => a + s.sets.length, 0);
  const repTotal = sessions.reduce((a, s) => a + s.sets.reduce((b, x) => b + reps(x), 0), 0);
  const weighted = sessions.some((s) => s.sets.some((x) => x.weight));
  const volumeOf = (s: (typeof sessions)[number]) => s.sets.reduce((a, x) => a + (x.weight ?? 0) * reps(x), 0);
  const best = pick !== "all" ? sessions.map((s) => ({ date: s.date, set: topSet(s.sets) })).filter((b) => b.set).reduce<{ date: string; set: NonNullable<ReturnType<typeof topSet>> } | null>((m, b) => (!m || topSet([m.set, b.set!]) === b.set ? { date: b.date, set: b.set! } : m), null) : null;
  const short = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const tiles = [
    { label: "Sessions", value: String(sessions.length) },
    { label: "Sets", value: String(sets) },
    { label: "Reps", value: repTotal.toLocaleString() },
    ...(best ? [{ label: "Best set", value: describeBest(pick, best.set), sub: short(best.date) }] : []),
    ...(!best && weighted ? [{ label: "Volume", value: `${Math.round(sessions.reduce((a, s) => a + volumeOf(s), 0)).toLocaleString()} lb` }] : []),
  ];
  const measure = weighted ? "Volume" : "Reps";
  const unit = weighted ? "lb" : "reps";
  const valueOf = (s: (typeof sessions)[number]) => (weighted ? volumeOf(s) : s.sets.reduce((a, x) => a + reps(x), 0));
  const buckets = bucketsFor(w, day);
  const detailOf = (s: (typeof sessions)[number]) => ({
    title: fromISO(s.date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }),
    ownRows: true,
    rows: s.items.map((i) => ({ label: name(i.exerciseId), value: setsOf(i).map((x) => (x.weight ? `${x.weight}×${x.reps ?? x.seconds ?? ""}` : `${x.reps ?? (x.seconds ? `${x.seconds}s` : "")}`)).join(", ") })),
  });
  const title = pick === "all" ? measure : `${name(pick)}: ${measure.toLowerCase()}`;
  return (
    <>
      {show("tiles") && (
        <section aria-label={`${title} ${w.within}`}>
          <dl className="stats habit-tiles">
            {tiles.filter((t) => !emptyTile(t.value)).map((t) => (
              <div key={t.label}>
                <dt>{t.label}</dt>
                <dd>{t.value}</dd>
                {"sub" in t && t.sub && <dd className="stat-sub">{t.sub}</dd>}
              </div>
            ))}
          </dl>
        </section>
      )}
      {show("chart") && sessions.length === 0 && <p className="hint">Nothing logged {w.within}. Pick a longer range above.</p>}
      {show("chart") && sessions.length > 0 && (
        <TrendChart
          title={title}
          summary={`${sessions.length} ${sessions.length === 1 ? "session" : "sessions"} ${w.within}, ${sets} sets.`}
          kind="columns"
          points={buckets.map((b) => {
            const inB = sessions.filter((s) => s.date >= b.start && s.date <= b.end);
            const v = inB.reduce((a, s) => a + valueOf(s), 0);
            return {
              key: b.start,
              label: b.label,
              fullLabel: b.full,
              value: b.future ? null : Math.round(v),
              detail:
                inB.length === 1
                  ? detailOf(inB[0])
                  : { rows: [{ label: measure, value: `${Math.round(v).toLocaleString()} ${unit}` }, { label: "Sessions", value: String(inB.length) }], items: inB.map((s) => ({ title: short(s.date), meta: `${Math.round(valueOf(s)).toLocaleString()} ${unit}`, detail: detailOf(s) })) },
            };
          })}
          format={(v) => `${Math.round(v).toLocaleString()} ${unit}`}
          axisFormat={(v) => Math.round(v).toLocaleString()}
          columnLabel={range === "year" || range === "all" ? "Month" : "Day"}
          valueLabel={unit}
          wholeNumbers
        />
      )}
    </>
  );
}
