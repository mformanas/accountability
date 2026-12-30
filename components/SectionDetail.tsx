"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { HabitHero } from "@/components/HabitScene";
import { AmountStats, DayStats, type Place, PLACES, SportStats, useData, WorkoutStats } from "@/components/HabitStatsView";
import { type ChartDetail, DetailPanel } from "@/components/workout/DetailPanel";
import { amountOf } from "@/lib/minimums";
import { categoryName, isStepsCategory } from "@/lib/store/types";
import { cardioExtras, describeItem, getExercise, sportOf, watchExtras, withoutSports, type WorkoutLog } from "@/lib/workouts";
import { INK, loadDayRows, num, type Row } from "@/components/GoalProgressView";
import { InkLoader } from "@/components/InkLoader";
import { PeriodPicker } from "@/components/PeriodPicker";
import { api } from "@/lib/api";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { STATS_RANGES, type StatsRange, windowFor } from "@/lib/habitStats";
import { getCurrentUser, rememberedName } from "@/lib/session";
import { getPick, PERIOD_KEY, setPick } from "@/lib/sessionPick";
import type { WeightEntry } from "@/lib/weight";
import css from "./SectionDetail.module.css";

/**
 * One section of the manga Goal progress demo in full (his Dec 29 call): every goal in Daily goals, Cardio,
 * Strength or Nutrition with its chart and its numbers, for a day, a week, a month or a year. Opened by tapping the
 * section's name on the Goal progress pages. Demo only for now.
 */
const SECTIONS: Record<string, { title: string; groups: string[] }> = {
  daily: { title: "Daily goals", groups: ["daily"] },
  cardio: { title: "Cardio", groups: ["cardio"] },
  strength: { title: "Strength", groups: ["workouts"] },
  nutrition: { title: "Nutrition", groups: ["calories", "macros"] },
};
/** The banner's drawing and color for each section (his Dec 30 call): Cardio merges running, biking and swimming;
 * Strength and Nutrition keep their habit pages' banners; Daily goals has its own new one. */
const BANNER: Record<string, { kind: string; kinds?: string[] }> = {
  daily: { kind: "daily" },
  cardio: { kind: "run", kinds: ["run", "ride", "swim"] },
  strength: { kind: "workouts" },
  nutrition: { kind: "protein" },
};
/** Cardio's first filter (his Dec 30 call): All, or one sport, and the whole page shows only that. */
type Sport = "all" | "run" | "ride" | "swim";
const SPORTS: { id: Sport; label: string }[] = [
  { id: "all", label: "All" },
  { id: "run", label: "Run" },
  { id: "ride", label: "Bike" },
  { id: "swim", label: "Swim" },
];
const RANGES = STATS_RANGES.filter((r) => r.id !== "all") as { id: StatsRange; label: string }[];
type Point = { day: string; done: number; target: number | null };
type Series = { row: Row; points: Point[] };

export function SectionDetail() {
  const [where, setWhere] = useState<{ id: string; day: string } | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = todayISO();
    const asked = q.get("day");
    setWhere({ id: SECTIONS[q.get("s") ?? ""] ? (q.get("s") as string) : "daily", day: asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= t ? asked : t });
  }, []);
  if (!where) return <InkLoader label="Adding up your goals" />;
  return <Section id={where.id} day={where.day} />;
}

function Section({ id, day }: { id: string; day: string }) {
  const realToday = todayISO();
  const sec = SECTIONS[id];
  const [range, setRange] = useState<StatsRange>("week");
  const [rows, setRows] = useState<Record<string, Row[]> | null>(null);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [name, setName] = useState("");
  const [sport, setSport] = useState<Sport>("all");
  useEffect(() => {
    setName(rememberedName() || getCurrentUser()?.name || "");
    const asked = new URLSearchParams(window.location.search).get("sport");
    if (SPORTS.some((x) => x.id === asked)) setSport(asked as Sport);
    const kept = getPick(PERIOD_KEY) as StatsRange | null;
    if (kept && RANGES.some((r) => r.id === kept)) setRange(kept);
  }, []);
  const win = windowFor(range, day, day);
  useEffect(() => {
    let live = true;
    setRows(null);
    Promise.all([loadDayRows(win.start, win.end, realToday), id === "daily" ? api.weights(win.start, win.end).catch(() => [] as WeightEntry[]) : Promise.resolve([] as WeightEntry[])]).then(([r, w]) => {
      if (!live) return;
      setRows(r);
      setWeights(w);
    });
    return () => {
      live = false;
    };
  }, [win.start, win.end, realToday, id]);
  const pick = (r: StatsRange) => {
    setRange(r);
    setPick(PERIOD_KEY, r);
  };
  const pickSport = (x: Sport) => {
    setSport(x);
    const u = new URL(window.location.href);
    if (x === "all") u.searchParams.delete("sport");
    else u.searchParams.set("sport", x);
    window.history.replaceState(window.history.state, "", u.toString());
  };
  const oneSport = id === "cardio" && sport !== "all" ? sport : null;
  // Everything the habit pages read, so each goal also gets all of their charts (heart rate, zones, week over week,
  // month over month, bests, every session).
  const { data } = useData(true, 0);
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState<ChartDetail | null>(null);

  const series = useMemo<Series[]>(() => {
    if (!rows) return [];
    const days = Object.keys(rows).sort();
    const byId = new Map<string, Series>();
    for (const d of days)
      for (const r of rows[d]) {
        if (!sec.groups.includes(r.group)) continue;
        const s = byId.get(r.id) ?? { row: r, points: [] };
        s.points.push({ day: d, done: r.done, target: r.target });
        byId.set(r.id, s);
      }
    // A goal shows when it has a target on any day here, or (cardio) something was done.
    return [...byId.values()]
      .filter((s) => s.points.some((p) => p.target) || (s.row.group === "cardio" && s.points.some((p) => p.done > 0)))
      .filter((s) => !oneSport || s.row.id === oneSport);
  }, [rows, sec, oneSport]);

  // The goals' full habit pages, one tab each.
  const ready = !!(data.categories && data.checkIns && data.logs && data.mins && data.health);
  const tabs = useMemo<{ key: string; label: string; body: () => ReactNode }[]>(() => {
    if (!ready) return [];
    const cats = data.categories!;
    const common = { today: day, range };
    const forCat = (c: (typeof cats)[number]) =>
      amountOf(c) ? <AmountStats category={c} checkIns={data.checkIns!} mins={data.mins!} health={data.health} {...common} /> : <DayStats category={c} checkIns={data.checkIns!} {...common} />;
    const out: { key: string; label: string; body: () => ReactNode }[] = [];
    if (id === "daily")
      for (const s of series) {
        const c = s.row.id === "steps" ? cats.find((x) => isStepsCategory(x.name)) : cats.find((x) => x.name.trim().toLowerCase() === s.row.label.trim().toLowerCase());
        if (c) out.push({ key: s.row.id, label: s.row.id === "steps" ? "Steps" : categoryName(c.name), body: () => forCat(c) });
      }
    // Cardio: the filter picks the sport, so every chart follows it; All shows running, biking and swimming in turn.
    if (id === "cardio") {
      const list = (["run", "ride", "swim"] as const).filter((x) => (oneSport ? x === oneSport : series.some((s) => s.row.id === x)));
      if (list.length)
        out.push({
          key: oneSport ?? "all",
          label: "Cardio",
          body: () => (
            <>
              {list.map((x) => (
                <div key={x} className={css.sportBlock} data-kind={x}>
                  {list.length > 1 && <h3 className={css.sportTitle}>{x === "run" ? "Running" : x === "ride" ? "Biking" : "Swimming"}</h3>}
                  <SportStats sport={x} logs={data.logs!} {...common} />
                </div>
              ))}
            </>
          ),
        });
    }
    if (id === "strength") {
      const c = cats.find((x) => /^\s*workout\s*$/i.test(x.name));
      if (c) out.push({ key: "workouts", label: "Workouts", body: () => <WorkoutStats logs={withoutSports(data.logs!)} categoryId={c.id} {...common} /> });
    }
    if (id === "nutrition") {
      const c = cats.find((x) => /protein/i.test(x.name));
      if (c) out.push({ key: "nutrients", label: "Nutrients", body: () => forCat(c) });
    }
    return out;
  }, [ready, data, id, series, day, range, oneSport]);
  const shownTab = tabs[Math.min(tab, Math.max(0, tabs.length - 1))];

  // The banner's number: how many goal days were met in this stretch.
  const headline = useMemo(() => {
    let met = 0;
    let set = 0;
    for (const s of series)
      for (const p of s.points)
        if (p.target) {
          set++;
          if (s.row.limit ? p.done > 0 && p.done <= p.target : p.done >= p.target) met++;
        }
    return { met, set };
  }, [series]);

  // What a tapped bar opens: the day (or month) with its numbers, and for cardio and strength the sessions in it.
  const sportLogs = (logs: WorkoutLog[]) => {
    const gym = new Set(withoutSports(logs).map((l) => l.id));
    return id === "strength" ? logs.filter((l) => gym.has(l.id)) : id === "cardio" ? logs.filter((l) => !gym.has(l.id)) : [];
  };
  const openBar = (row: Row, title: string, pts: Point[]) => {
    const done = pts.reduce((a, p) => a + p.done, 0);
    const tDays = pts.filter((p) => p.target);
    const target = tDays.reduce((a, p) => a + (p.target ?? 0), 0);
    const met = tDays.filter((p) => (row.limit ? p.done > 0 && p.done <= p.target! : p.done >= p.target!)).length;
    const one = pts.length === 1;
    const perDay = row.group === "calories" || row.group === "macros";
    const rows: { label: string; value: string }[] = [];
    rows.push({ label: one ? "Done" : perDay ? "Average a day" : "Total", value: `${num(one || !perDay ? done : done / pts.length, row.fine)} ${row.unit}` });
    if (target) rows.push({ label: row.limit ? "Limit" : "Goal", value: `${num(one || !perDay ? target : target / tDays.length, row.fine)} ${row.unit}` });
    if (one && pts[0].target) {
      const t = pts[0].target;
      rows.push({ label: "Result", value: row.limit ? (done > t ? `${num(done - t, row.fine)} ${row.unit} over the limit` : `${num(t - done, row.fine)} ${row.unit} under the limit`) : done >= t ? `Goal met, ${num(done - t, row.fine)} ${row.unit} extra` : `${num(t - done, row.fine)} ${row.unit} to go` });
    } else if (!one && tDays.length) rows.push({ label: row.limit ? "Days within the limit" : "Days goal met", value: `${met} of ${tDays.length}` });
    const days = new Set(pts.map((p) => p.day));
    const list = data.logs ? sportLogs(data.logs).filter((l) => days.has(l.date)) : [];
    const sessions = id === "cardio" || id === "strength";
    setOpen({
      title: `${row.label}, ${title}`,
      rows,
      ...(sessions
        ? {
            listTitle: "Sessions",
            // Each exercise in those sessions: for cardio only this sport's, with distance, time, pace and heart rate.
            items: list.flatMap((l) =>
              l.items
                .filter((it) => id !== "cardio" || sportOf(it.exerciseId) === row.id)
                .map((it) => {
                  const what = describeItem(it);
                  return {
                    title: `${getExercise(it.exerciseId)?.name ?? l.name}${what ? `: ${what}` : ""}`,
                    meta: [...new Set([one ? "" : short(l.date), ...cardioExtras(it), ...watchExtras(it).filter((x) => !/^Mile splits/.test(x))])].filter(Boolean).join(" · "),
                  };
                }),
            ),
            empty: "No sessions.",
          }
        : {}),
    });
  };

  return (
    <div className={css.wrap}>
      <div className={css.head}>
        <Link href={`/progress/?day=${day}&demo=1`} className={`back-icon ${css.back}`} aria-label="Back to Goal progress">
          <span aria-hidden="true">←</span>
        </Link>
        <h1 className={`app-tabs-name ${css.name}`}>{name || "You"}!</h1>
        <div className={css.filters}>
          {id === "cardio" && <PeriodPicker className={`range-switch ${css.range} sport-switch`} label="Show" options={SPORTS} value={sport} onPick={pickSport} />}
          {/* Dec 30 (his call): on Cardio each chart and the KPI cards carry their own period, so the page has none. */}
          {id !== "cardio" && <PeriodPicker className={`range-switch ${css.range}`} label="Show stats for" options={RANGES} value={range} onPick={pick} />}
        </div>
      </div>
      {!rows ? (
        <InkLoader label="Adding up your goals" />
      ) : (
        <div className="habit-stats" data-kind={oneSport ?? BANNER[id].kind}>
          {/* One sport picked: that sport's own banner, as on its habit page. */}
          <HabitHero key={oneSport ?? id} kind={oneSport ?? BANNER[id].kind} kinds={oneSport ? undefined : BANNER[id].kinds} />
          {/* The banner reads its number from here; it is the same number in words for screen readers. */}
          <dl className="stats visually-hidden">
            <div>
              <dt>{oneSport ? SPORTS.find((x) => x.id === oneSport)!.label : sec.title}</dt>
              <dd>
                {headline.met}/{headline.set}
              </dd>
            </div>
          </dl>
          {id === "cardio" ? (
            ready ? (
              <>
                {(["run", "ride", "swim"] as const)
                  .filter((x) => !oneSport || x === oneSport)
                  .map((x) => (
                    <SportCharts key={x} sport={x} logs={data.logs!} day={day} titled={!oneSport} />
                  ))}
              </>
            ) : null
          ) : (
          <>
          <h2 className={css.chapter}>
            {oneSport ? `${sec.title}: ${SPORTS.find((x) => x.id === oneSport)!.label}` : sec.title} <small>{win.within}</small>
          </h2>
          <p className={css.lead}>
            Goal met on {headline.met} of {headline.set} goal days {win.within}.
          </p>
          <div className={css.panels}>
            {series.map((s) => (
              <GoalDetail key={s.row.id} s={s} range={range} onPick={(title, pts) => openBar(s.row, title, pts)} />
            ))}
            {id === "daily" && weights.length > 0 && <WeightDetail list={weights} range={range} />}
            {!series.length && <p className={css.empty}>No goals here for this stretch.</p>}
          </div>
          {tabs.length > 0 && (
            <section className={css.more} aria-label="Every chart">
              <h2 className={css.chapter}>
                Every chart <small>{win.within}</small>
              </h2>
              {tabs.length > 1 && (
                <div className={css.tabs} role="group" aria-label="Pick a goal">
                  {tabs.map((t, i) => (
                    <button key={t.key} type="button" aria-pressed={t === shownTab} onClick={() => setTab(i)}>
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
              <div key={shownTab.key}>{shownTab.body()}</div>
            </section>
          )}
          </>
          )}
          {!ready && rows && <InkLoader label="Loading every chart" />}
          <DetailPanel detail={open} onClose={() => setOpen(null)} />
        </div>
      )}
    </div>
  );
}

/** The blocks of a sport's page, in order, and whether each has a period of its own. */
const BLOCKS: { key: string; filter: boolean }[] = [
  { key: "tiles", filter: true },
  { key: "distance", filter: true },
  { key: "pace", filter: true },
  { key: "hr", filter: true },
  { key: "zones", filter: true },
  { key: "bands", filter: true },
  { key: "overtime", filter: false },
  { key: "bests", filter: false },
  { key: "list", filter: true },
];
/** Each block's own period: Day, Week, Month, Year, or All for all time (his Dec 30 call). */
const BLOCK_RANGES = STATS_RANGES as { id: StatsRange; label: string }[];
const SPORT_TITLE = { run: "Running", ride: "Biking", swim: "Swimming" } as const;

/**
 * One sport on the Cardio page (his Dec 30 call): the KPI cards first, then every chart, each with its own Day,
 * Week, Month or Year, all drawn as dotted bars in the sport's color.
 */
function SportCharts({ sport, logs, day, titled }: { sport: "run" | "ride" | "swim"; logs: WorkoutLog[]; day: string; titled: boolean }) {
  const [place, setPlace] = useState<Place>("all");
  const placed = sport !== "swim";
  return (
    <div className={css.sportBlock} data-kind={sport}>
      <svg width="0" height="0" className={css.defs} aria-hidden="true" focusable="false">
        <defs>
          <pattern id={`dots-${sport}`} width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill={`var(--id-${sport})`} />
            <circle cx="3" cy="3" r="1.3" fill="rgba(0,0,0,0.35)" />
          </pattern>
        </defs>
      </svg>
      {titled && <h2 className={css.chapter}>{SPORT_TITLE[sport]}</h2>}
      {placed && (
        <div className="range-switch place-switch" role="group" aria-label="Indoor or outdoor">
          {PLACES.map((p) => (
            <button key={p.id} type="button" aria-pressed={place === p.id} onClick={() => setPlace(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
      )}
      {BLOCKS.filter((b) => b.key !== "bands" || sport === "run").map((b) => (
        <Block key={b.key} kind={b.key} filter={b.filter}>
          {(r) => <SportStats sport={sport} logs={logs} today={day} range={r} only={[b.key]} placeAs={place} />}
        </Block>
      ))}
    </div>
  );
}

/** A block with its own period switch (folds to a filter button on phones). */
function Block({ kind, filter, children }: { kind: string; filter: boolean; children: (r: StatsRange) => ReactNode }) {
  const [r, setR] = useState<StatsRange>("week");
  useEffect(() => {
    const kept = getPick(PERIOD_KEY) as StatsRange | null;
    if (kept && BLOCK_RANGES.some((x) => x.id === kept)) setR(kept);
  }, []);
  return (
    <div className={css.block} data-block={kind}>
      {filter && (
        <div className={css.blockFilter}>
          <PeriodPicker className={`range-switch ${css.range} chart-range`} label="Show" options={BLOCK_RANGES} value={r} onPick={setR} />
        </div>
      )}
      <div className={css.blockBody}>{children(r)}</div>
    </div>
  );
}

/** A goal's numbers and chart for the stretch picked. */
function GoalDetail({ s, range, onPick }: { s: Series; range: StatsRange; onPick: (title: string, pts: Point[]) => void }) {
  const r = s.row;
  const ink = INK[r.id] ?? INK[r.kind] ?? INK.custom;
  const pts = s.points;
  const total = pts.reduce((a, p) => a + p.done, 0);
  const goalDays = pts.filter((p) => p.target);
  const hit = goalDays.filter((p) => (r.limit ? p.done <= p.target! && p.done > 0 : p.done >= p.target!)).length;
  const planned = goalDays.reduce((a, p) => a + (p.target ?? 0), 0);
  const avg = total / Math.max(1, pts.length);
  const best = pts.reduce((b, p) => (p.done > b.done ? p : b), pts[0]);
  // Food is read per day (an average); everything else adds up over the stretch.
  const perDay = r.group === "calories" || r.group === "macros";
  const big = perDay && range !== "day" ? avg : total;
  const unit = r.unit;
  const facts: string[] = [];
  // Goals counted in days (leg, push and pull days, or a daily yes/no goal) read as days done against days planned.
  const isDays = unit === "days";
  if (range !== "day") {
    if (isDays) {
      if (planned) facts.push(`${num(total)} of ${num(planned)} planned days done`);
      else facts.push(`Done on ${num(total)} ${total === 1 ? "day" : "days"}`);
    } else {
      if (!perDay) facts.push(`${num(avg, r.fine)} ${unit} a day on average`);
      if (planned && !perDay) facts.push(`${num(total, r.fine)} of ${num(planned, r.fine)} ${unit} planned`);
      if (goalDays.length) facts.push(`${r.limit ? "Within the limit" : "Goal met"} on ${hit} of ${goalDays.length} ${goalDays.length === 1 ? "day" : "days"}`);
      if (best && best.done > 0 && !r.limit) facts.push(`Best: ${num(best.done, r.fine)} on ${short(best.day)}`);
    }
  } else {
    const t = pts[0]?.target;
    if (t) facts.push(r.limit ? (pts[0].done > t ? `${num(pts[0].done - t, r.fine)} ${unit} over the limit` : `${num(t - pts[0].done, r.fine)} ${unit} left within the limit`) : pts[0].done >= t ? "Goal met" : `${num(t - pts[0].done, r.fine)} ${unit} to go`);
  }
  return (
    <section className={css.panel} style={{ "--ink": ink } as React.CSSProperties}>
      <span className={css.caption}>{r.label}</span>
      <div className={css.top}>
        <span className={css.big}>{num(big, r.fine)}</span>
        <span className={css.unit}>
          {unit}
          {perDay && range !== "day" ? " a day" : ""}
          {range === "day" && pts[0]?.target ? ` of ${num(pts[0].target, r.fine)}` : ""}
        </span>
      </div>
      <Bars points={pts} range={range} limit={!!r.limit} fine={!!r.fine} unit={unit} perDay={perDay} onPick={onPick} />
      {facts.length > 0 && (
        <ul className={css.facts}>
          {facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

const long = (d: string) => (d ? fromISO(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "");
const short = (d: string) => fromISO(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

/**
 * Bars in the goal's color: one a day for a week or a month, one a month for a year (its daily average), and one
 * long bar for a single day. Each day's goal shows as an ink tick; a limit gone over keeps its color, with words.
 */
function Bars({ points, range, limit, fine, unit, perDay, onPick }: { points: Point[]; range: StatsRange; limit: boolean; fine: boolean; unit: string; perDay: boolean; onPick: (title: string, pts: Point[]) => void }) {
  if (range === "day") {
    const p = points[0];
    const t = p?.target ?? 0;
    const pct = t ? Math.min(100, (p.done / t) * 100) : p?.done ? 100 : 0;
    return (
      <button type="button" className={css.dayBar} aria-label={`Details for ${long(p?.day ?? "")}`} onClick={() => p && onPick(long(p.day), [p])}>
        <i style={{ width: `${pct}%` }} />
      </button>
    );
  }
  let bars: { key: string; label: string; done: number; target: number | null; title: string; full: string; pts: Point[] }[];
  if (range === "year") {
    const byMonth = new Map<number, Point[]>();
    for (const p of points) {
      const m = fromISO(p.day).getMonth();
      byMonth.set(m, [...(byMonth.get(m) ?? []), p]);
    }
    // A month's bar is its daily average, or for goals counted in days, the days done that month.
    const days = unit === "days";
    bars = [...byMonth.entries()].map(([m, ps]) => {
      const sum = ps.reduce((a, p) => a + p.done, 0);
      const tDays = ps.filter((p) => p.target);
      const tSum = tDays.reduce((a, p) => a + (p.target ?? 0), 0);
      const done = days ? sum : sum / ps.length;
      const target = tDays.length ? (days ? tSum : tSum / ps.length) : null;
      const month = fromISO(ps[0].day).toLocaleDateString("en-US", { month: "long" });
      return { key: String(m), label: MONTHS[m], done, target, full: fromISO(ps[0].day).toLocaleDateString("en-US", { month: "long", year: "numeric" }), pts: ps, title: days ? `${month}: ${num(sum)} of ${num(tSum)} days` : `${month}: ${num(done, fine)} ${unit} a day` };
    });
  } else {
    bars = points.map((p, i) => ({
      key: p.day,
      label: range === "week" ? fromISO(p.day).toLocaleDateString("en-US", { weekday: "narrow" }) : i === 0 || (i + 1) % 5 === 0 ? String(fromISO(p.day).getDate()) : "",
      done: p.done,
      target: p.target,
      full: long(p.day),
      pts: [p],
      title: `${short(p.day)}: ${num(p.done, fine)}${p.target ? ` of ${num(p.target, fine)}` : ""} ${unit}`,
    }));
  }
  const W = 600;
  const H = 150;
  const top = Math.max(1, ...bars.map((b) => Math.max(b.done, b.target ?? 0))) * 1.12;
  const slot = W / Math.max(1, bars.length);
  const bw = Math.max(3, slot * 0.68);
  const y = (v: number) => H - (v / top) * H;
  void perDay;
  return (
    <svg className={css.chart} viewBox={`0 0 ${W} ${H + 18}`} preserveAspectRatio="none" role="img" aria-label={`Chart of ${unit} by ${range === "year" ? "month" : "day"}`}>
      <defs>
        <pattern id="tone" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.3" fill="rgba(0,0,0,0.35)" />
        </pattern>
      </defs>
      <line x1="0" x2={W} y1={H} y2={H} stroke="#141414" strokeWidth="2" />
      {bars.map((b, i) => {
        const x = i * slot + (slot - bw) / 2;
        const met = b.target ? (limit ? b.done <= b.target && b.done > 0 : b.done >= b.target) : false;
        return (
          <g
            key={b.key}
            className={css.bar}
            role="button"
            tabIndex={0}
            aria-label={`${b.title}. Show details`}
            onClick={() => onPick(b.full, b.pts)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPick(b.full, b.pts);
              }
            }}
          >
            <title>{b.title}</title>
            <rect x={i * slot} y={0} width={slot} height={H + 18} fill="transparent" />
            {b.done > 0 && (
              <>
                <rect x={x} y={y(b.done)} width={bw} height={H - y(b.done)} fill="var(--ink)" opacity={met || !b.target ? 0.9 : 0.55} stroke="#141414" strokeWidth="1.5" />
                <rect x={x} y={y(b.done)} width={bw} height={H - y(b.done)} fill="url(#tone)" />
              </>
            )}
            {b.target ? <line x1={x - 2} x2={x + bw + 2} y1={y(b.target)} y2={y(b.target)} stroke="#141414" strokeWidth="3" strokeDasharray={limit ? "5 3" : undefined} /> : null}
            {b.label && (
              <text x={x + bw / 2} y={H + 14} textAnchor="middle" className={css.tick}>
                {b.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Weight across the stretch: a line of weigh-ins with the first and latest. */
function WeightDetail({ list, range }: { list: WeightEntry[]; range: StatsRange }) {
  const pts = [...list].filter((w) => w.lb > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!pts.length) return null;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const lo = Math.min(...pts.map((p) => p.lb)) - 1;
  const hi = Math.max(...pts.map((p) => p.lb)) + 1;
  const W = 600;
  const H = 150;
  const t0 = fromISO(first.date).getTime();
  const span = Math.max(1, fromISO(last.date).getTime() - t0);
  const xy = pts.map((p) => [pts.length === 1 ? W / 2 : ((fromISO(p.date).getTime() - t0) / span) * W, H - ((p.lb - lo) / (hi - lo)) * H] as const);
  const diff = last.lb - first.lb;
  return (
    <section className={css.panel} style={{ "--ink": INK.weight } as React.CSSProperties}>
      <span className={css.caption}>Weight</span>
      <div className={css.top}>
        <span className={css.big}>{num(last.lb, true)}</span>
        <span className={css.unit}>lb on {short(last.date)}</span>
      </div>
      <svg className={css.chart} viewBox={`0 0 ${W} ${H + 18}`} preserveAspectRatio="none" role="img" aria-label="Weight over time">
        <polyline points={xy.map(([x, yy]) => `${x},${yy}`).join(" ")} fill="none" stroke="var(--ink)" strokeWidth="4" strokeLinejoin="round" />
        {xy.map(([x, yy], i) => (
          <circle key={i} cx={x} cy={yy} r="5" fill="#fffdf7" stroke="#141414" strokeWidth="2">
            <title>{`${short(pts[i].date)}: ${num(pts[i].lb, true)} lb`}</title>
          </circle>
        ))}
      </svg>
      {range !== "day" && pts.length > 1 && (
        <ul className={css.facts}>
          <li>{`${diff <= 0 ? "Down" : "Up"} ${num(Math.abs(diff), true)} lb since ${short(first.date)}`}</li>
          <li>{`${pts.length} weigh-ins`}</li>
        </ul>
      )}
    </section>
  );
}

void addDays;
