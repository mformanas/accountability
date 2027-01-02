"use client";

import { useContext, useState } from "react";
import { PerBlock } from "@/components/BlockStats";
import { BlockDay, OnlyBlocks, useSureEmpty, WorkoutStats } from "@/components/HabitStatsView";
import { InkLoader } from "@/components/InkLoader";
import { TrendChart } from "@/components/workout/TrendChart";
import { describeBest } from "@/lib/exerciseHistory";
import { addDays, fromISO } from "@/lib/dates";
import { splitOf, splitsOf, type Split } from "@/lib/goals";
import { bucketsFor, type StatsRange, windowFor } from "@/lib/habitStats";
import { pickScope, useKept } from "@/lib/sessionPick";
import { getExercise, setsOf, setVolume, topSet, type WorkoutLog } from "@/lib/workouts";
import { KpiTiles } from "@/components/KpiTiles";
import { SelectField } from "@/components/SelectField";
import { PeriodEmpty, StatsEmpty } from "@/components/StatsEmpty";

const SPLIT_WORD: Record<Split, string> = { legs: "leg day", push: "push day", pull: "pull day" };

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
        <SelectField className="split-pick" label="Exercise" value={pick} onChange={setPick} options={[["all", "All exercises"], ...ids.map((id) => [id, name(id)] as const)]} />
      )}
      {ids.length === 0 && <HealthSessions split={split} logs={logs} day={day} />}
      {ids.length > 0 && <PerBlock
        key={pick}
        kind="workouts"
        // Dec 30 (his ask): one exercise shows its progress (volume, weight, reps). Demo only until he says it's ready.
        blocks={[{ key: "tiles", filter: true }, ...(pick !== "all" ? [{ key: "progress", filter: true, noDay: true }] : []), { key: "chart", filter: true }]}
      >
        {(r) => <SplitStats split={split} logs={logs} day={day} range={r} pick={pick} />}
      </PerBlock>}
    </>
  );
}

/**
 * Jan 1 (the switch to his real data): his strength workouts come from Apple Health with no exercises in them, so
 * until he logs exercises a day-type page shows those workouts (date, time, calories) and no exercise charts.
 */
function HealthSessions({ split, logs, day }: { split: Split; logs: WorkoutLog[]; day: string }) {
  const sessions = logs.filter((l) => l.items.some((i) => i.exerciseId === "strength-session"));
  // Jan 2: the logs cover the loaded years, so "nothing yet" waits until every year is in.
  const sure = useSureEmpty(!sessions.length);
  if (!sessions.length && !sure) return <InkLoader label="Adding it up" />;
  // Jan 1 (his call): nothing at all yet is the one card Steps shows.
  if (!sessions.length)
    return (
      <PerBlock kind="workouts" blocks={[{ key: "tiles", filter: false }]}>
        {() => <StatsEmpty how={`Log a ${SPLIT_WORD[split]} workout from Log a goal, or let Health Sync bring your strength workouts in from your Apple Watch, and your sessions, sets and reps show up here.`} />}
      </PerBlock>
    );
  return (
    <>
      <p className="hint">Exercises show here once you log them in Log a goal. Until then, these are your strength workouts from Apple Health.</p>
      {sessions.length > 0 && (
        <PerBlock kind="workouts" blocks={BLOCKS_OTHERS.filter((b) => b.key !== "kinds")}>
          {(r) => <WorkoutStats logs={sessions} categoryId="" today={day} range={r} />}
        </PerBlock>
      )}
    </>
  );
}

const name = (id: string) => getExercise(id)?.name ?? id;
const reps = (s: { reps?: number }) => s.reps ?? 0;

function SplitStats({ split, logs, day: dayProp, range, pick }: { split: Split; logs: WorkoutLog[]; day: string; range: StatsRange; pick: string }) {
  const day = useContext(BlockDay) ?? dayProp;
  const only = useContext(OnlyBlocks);
  const show = (k: string) => !only || only.includes(k);
  // All starts at his first logged workout (Jan 1, his words: "access all the data available").
  const first = logs.reduce((m, l) => (l.date < m ? l.date : m), day);
  const w = windowFor(range, day, first);
  // One entry per workout: the chosen exercise's sets, or all of this day type's moves.
  const all = logs
    .map((l) => {
      const items = l.items.filter((i) => (pick === "all" ? splitOf(i.exerciseId) === split : i.exerciseId === pick));
      return { date: l.date, items, sets: items.flatMap((i) => setsOf(i)) };
    })
    .filter((s) => s.items.length && (pick !== "all" || splitsOf(logs.find((l) => l.date === s.date)!).has(split) || s.sets.length >= 3))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const sure = useSureEmpty(!all.length);
  // Jan 1 (his call): never logged shows the one card Steps shows; logged before shows one line for the period.
  if (!all.length && !sure) return <InkLoader label="Adding it up" />;
  if (!all.length) return <StatsEmpty how={`Log ${pick === "all" ? `a ${SPLIT_WORD[split] ?? "strength"} workout` : name(pick)} from Log a goal and your sessions, sets and reps show up here.`} />;
  const sessions = all.filter((x) => x.date >= w.start && x.date <= w.end);
  const sets = sessions.reduce((a, s) => a + s.sets.length, 0);
  const repTotal = sessions.reduce((a, s) => a + s.sets.reduce((b, x) => b + reps(x), 0), 0);
  const weighted = sessions.some((s) => s.sets.some((x) => x.weight));
  const volumeOf = (s: (typeof sessions)[number]) => s.sets.reduce((a, x) => a + setVolume({ reps: reps(x), weight: x.weight }), 0);
  const best = pick !== "all" ? sessions.map((s) => ({ date: s.date, set: topSet(s.sets) })).filter((b) => b.set).reduce<{ date: string; set: NonNullable<ReturnType<typeof topSet>> } | null>((m, b) => (!m || topSet([m.set, b.set!]) === b.set ? { date: b.date, set: b.set! } : m), null) : null;
  const short = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const tiles = [
    { label: "Sessions", value: (sessions.length).toLocaleString("en-US") },
    { label: "Sets", value: sets.toLocaleString("en-US") },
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
    // Dec 31 (his call): each set's effort out of 10 shows with it, on the demo.
    rows: s.items.map((i) => ({ label: name(i.exerciseId), value: setsOf(i).map((x) => `${x.weight ? `${x.weight}×${x.reps ?? x.seconds ?? ""}` : `${x.reps ?? (x.seconds ? `${x.seconds}s` : "")}`}${x.effort ? ` (effort ${x.effort}/10)` : ""}`).join(", ") })),
  });
  const title = pick === "all" ? measure : `${name(pick)}: ${measure.toLowerCase()}`;
  return (
    <>
      {show("progress") && pick !== "all" && <Progress id={pick} sessions={sessions} within={w.within} />}
      {show("tiles") && <KpiTiles tiles={tiles} label={`${title} ${w.within}`} />}
      {show("chart") && sessions.length === 0 && <PeriodEmpty within={w.within} range={range} />}
      {show("chart") && sessions.length > 0 && (
        <TrendChart
          title={title}
          summary={`${sessions.length} ${sessions.length === 1 ? "session" : "sessions"} ${w.within}, ${sets.toLocaleString("en-US")} sets.`}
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
                // Jan 2: the rows name the measure themselves, so the chart adds no second "lb" row of its own.
                inB.length === 1
                  ? detailOf(inB[0])
                  : { ownRows: true, rows: [{ label: measure, value: `${Math.round(v).toLocaleString()} ${unit}` }, { label: "Sessions", value: (inB.length).toLocaleString("en-US") }], items: inB.map((s) => ({ title: short(s.date), meta: `${Math.round(valueOf(s)).toLocaleString()} ${unit}`, detail: detailOf(s) })) },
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

type Session = { date: string; sets: { weight?: number; reps?: number; seconds?: number }[] };

const PROGRESS = [
  { id: "volume", label: "Volume", unit: "lb", of: (s: Session) => s.sets.reduce((a, x) => a + setVolume(x), 0) },
  { id: "weight", label: "Weight", unit: "lb", of: (s: Session) => Math.max(0, ...s.sets.map((x) => x.weight ?? 0)) },
  { id: "reps", label: "Reps", unit: "reps", of: (s: Session) => s.sets.reduce((a, x) => a + (x.reps ?? 0), 0) },
] as const;

/**
 * Dec 30 (his ask): "for a specific exercise I should be able to see my progress, volume progress (weight*reps), how
 * much weight I was doing exercise with progress, reps progress." One dot per session, a three-session trend line,
 * and the change from the first session in the range to the latest. Measures with nothing logged (no weight on a
 * bodyweight move) drop out of the switch.
 */
function Progress({ id, sessions, within }: { id: string; sessions: Session[]; within: string }) {
  const [scope] = useState(pickScope);
  const has = (mid: string) => sessions.some((s) => PROGRESS.find((m) => m.id === mid)!.of(s) > 0);
  // Dec 30 (his ask): weight progress shows together with volume progress, so they share one choice.
  const views = [
    ...(has("volume") || has("weight") ? [{ id: "lift", label: "Volume & weight", ids: ["volume", "weight"].filter(has) }] : []),
    ...(has("reps") ? [{ id: "reps", label: "Reps", ids: ["reps"] }] : []),
  ];
  const [view, setView] = useKept<string>(`progress:${scope}:${id}`, views[0]?.id ?? "reps", (v) => views.some((x) => x.id === v));
  if (!views.length) return null;
  const v = views.find((x) => x.id === view) ?? views[0];
  const short = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const long = (d: string) => fromISO(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const parts = v.ids.map((mid) => {
    const m = PROGRESS.find((x) => x.id === mid)!;
    const done = sessions.filter((s) => m.of(s) > 0);
    const vals = done.map((s) => m.of(s));
    const fmt = (n: number) => `${Math.round(n).toLocaleString()} ${m.unit}`;
    const first = vals[0];
    const last = vals[vals.length - 1];
    const bestAt = vals.indexOf(Math.max(...vals));
    const change = first ? Math.round(((last - first) / first) * 100) : 0;
    const trend = vals.map((_, i) => {
      const part = vals.slice(Math.max(0, i - 2), i + 1);
      return part.reduce((a, x) => a + x, 0) / part.length;
    });
    return { m, done, vals, fmt, first, last, bestAt, change, trend };
  });
  const lead = (p: (typeof parts)[number]) => (v.ids.length > 1 ? `${p.m.label} ` : "");
  const tiles = parts.flatMap((p) => [
    { label: `${lead(p)}latest`, value: p.fmt(p.last), sub: short(p.done[p.done.length - 1].date) },
    { label: `${lead(p)}best`, value: p.fmt(p.vals[p.bestAt]), sub: short(p.done[p.bestAt].date) },
    ...(p.done.length > 1 ? [{ label: `${lead(p)}change`, value: `${p.change > 0 ? "+" : ""}${p.change}%`, sub: `since ${short(p.done[0].date)}` }] : []),
  ]);
  return (
    <section className="progress-block" aria-label={`${name(id)} progress ${within}`}>
      {views.length > 1 && (
        <div className="range-switch cmp-metric" role="group" aria-label="Progress by">
          {views.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === v.id} onClick={() => setView(x.id)}>
              {x.label}
            </button>
          ))}
        </div>
      )}
      <KpiTiles tiles={tiles} label={`${name(id)} progress ${within}`} />
      {parts.map((p) => (
        <TrendChart
          key={p.m.id}
          title={`${name(id)}: ${p.m.id === "weight" ? "heaviest weight" : p.m.label.toLowerCase()} progress`}
          summary={p.done.length > 1 ? `${p.m.label} went from ${p.fmt(p.first)} to ${p.fmt(p.last)} over ${p.done.length} sessions ${within}.` : `One session ${within}.`}
          kind="line"
          points={p.done.map((s, i) => ({
            key: s.date + i,
            label: short(s.date),
            fullLabel: long(s.date),
            value: p.vals[i],
            detail: { title: long(s.date), ownRows: true, rows: [{ label: p.m.label, value: p.fmt(p.vals[i]) }, { label: "Sets", value: s.sets.map((x) => (x.weight ? `${x.weight}×${x.reps ?? ""}` : `${x.reps ?? ""}`)).join(", ") }] },
          }))}
          average={p.done.length > 2 ? p.trend : undefined}
          averageLabel="Trend"
          seriesLabel="Each session"
          format={p.fmt}
          axisFormat={(n) => Math.round(n).toLocaleString()}
          columnLabel="Session"
          valueLabel={p.m.label}
          wholeNumbers
        />
      ))}
    </section>
  );
}

/**
 * Dec 30 (his ask): "Others" on the Strength page lists every workout that isn't a leg, push or pull day and has data,
 * with Week, Month, Year and All. A picker narrows it to one kind of workout (core, yoga…).
 */
export function OtherWorkouts({ logs, categoryId, day }: { logs: WorkoutLog[]; categoryId: string; day: string }) {
  const [scope] = useState(pickScope);
  const kinds = [...new Set(logs.map((l) => l.name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const [pick, setPick] = useKept<string>(`others:${scope}`, "all", (v) => v === "all" || kinds.includes(v));
  const shown = pick === "all" ? logs : logs.filter((l) => l.name.trim() === pick);
  const blocks = BLOCKS_OTHERS.filter((b) => pick === "all" || b.key !== "kinds");
  return (
    <>
      {kinds.length > 1 && (
        <SelectField className="split-pick" label="Workout" value={pick} onChange={setPick} options={[["all", "All others"], ...kinds.map((k) => [k, k] as const)]} />
      )}
      <PerBlock key={pick} kind="workouts" blocks={blocks}>
        {(r) => <WorkoutStats logs={shown} categoryId={categoryId} today={day} range={r} />}
      </PerBlock>
    </>
  );
}

// Week, Month, Year and All on each (no Day: one day rarely holds more than one of these).
const BLOCKS_OTHERS = [
  { key: "tiles", filter: true, noDay: true },
  { key: "chart", filter: true, noDay: true },
  { key: "kinds", filter: true, noDay: true },
  { key: "weekdays", filter: true, noDay: true },
  { key: "overtime", filter: false },
  { key: "list", filter: true, noDay: true },
];
