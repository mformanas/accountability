"use client";

import { EditEntry, SourceTag } from "@/components/SourceTag";
import { editHref } from "@/lib/entrySource";
import Link from "next/link";
import { type CSSProperties, type ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Block, BLOCKS, PageDay, PerBlock, SportBlocks } from "@/components/BlockStats";
import { INK, loadDayRows, num, type Row } from "@/components/GoalProgressView";
import { HabitHero } from "@/components/HabitScene";
import { AmountStats, BlockDay, Card as StatCard, DayStats, OnlyBlocks, useData, WorkoutStats } from "@/components/HabitStatsView";
import { InkLoader } from "@/components/InkLoader";
import { KpiTiles } from "@/components/KpiTiles";
import { PeriodPicker } from "@/components/PeriodPicker";
import { api } from "@/lib/api";
import { demoParam, isDemo, isNewDemo } from "@/lib/demo";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { categoryEmoji } from "@/lib/fun";
import { habitKind } from "@/lib/habitKind";
import { bucketsFor, type StatsRange, windowFor } from "@/lib/habitStats";
import { useFirstEntry } from "@/lib/firstEntry";
import { monthFigures, TrendChart } from "@/components/workout/TrendChart";
import { OverTime } from "@/components/OverTime";
import { amountOf } from "@/lib/minimums";
import { categoryName, isStepsCategory } from "@/lib/store/types";
import type { WeightEntry } from "@/lib/weight";
import type { WeightGoal } from "@/lib/weightGoal";
import { loadGoals } from "@/lib/goals";
import { loadRacePlan, type CustomGoal } from "@/lib/racePlan";
import { coveredByRaces } from "@/lib/raceSetup";
import { withoutSports } from "@/lib/workouts";
import { OtherWorkouts, SplitBlocks } from "@/components/SplitExercises";
import { splitsOf } from "@/lib/goals";
import { HOME_MEAL, isCookingName, isMealGoal, mealItem, MEALS, mealsIn } from "@/lib/activity";
import css from "./SectionDetail.module.css";

/**
 * One section of the dashboard in full (his Dec 29 and 30 calls): the habit pages' banner, then each goal's KPI
 * cards and every chart, each block with its own Day, Week, Month, Year or All. Opened from the dashboard.
 */
const SECTIONS: Record<string, { title: string; groups: string[] }> = {
  daily: { title: "Daily goals", groups: ["daily"] },
  cardio: { title: "Cardio", groups: ["cardio"] },
  strength: { title: "Strength", groups: ["workouts"] },
  nutrition: { title: "Nutrition", groups: ["calories", "macros"] },
};
/** The banner's drawing and color for each section: Cardio merges running, biking and swimming; Strength and
 * Nutrition keep their habit pages' banners; Daily goals has its own. */
const BANNER: Record<string, { kind: string; kinds?: string[] }> = {
  daily: { kind: "daily" },
  cardio: { kind: "run", kinds: ["run", "ride", "swim"] },
  strength: { kind: "workouts" },
  nutrition: { kind: "protein" },
};
/** The first filter on a section page (his Dec 30 calls): All, or one goal of the section, and the page shows only it. */
type Item = { id: string; label: string };
const SPORT_TITLE = { run: "Running", ride: "Biking", swim: "Swimming" } as const;
type Point = { day: string; done: number; target: number | null };
/**
 * Dec 31 (his call): "When I'm clicking on water or move exercise stand filter, there seems to be a lag." Those pages
 * add up a whole year of goals for every block (Water twice, Move, Exercise and Stand four times), each from scratch.
 * The same stretch is now added up once and kept until the browser is refreshed, as his Dec 27 rule asks ("once the
 * page is loaded, it should not keep fetching new data").
 */
const DAY_ROWS = new Map<string, Promise<Record<string, Row[]>>>();
function dayRows(from: string, last: string, today: string) {
  const key = `${from}|${last}|${today}`;
  let p = DAY_ROWS.get(key);
  if (!p) {
    p = loadDayRows(from, last, today);
    p.catch(() => DAY_ROWS.delete(key));
    DAY_ROWS.set(key, p);
  }
  return p;
}
/** Dec 31 (his call): "the detail page should have all three together." Move, Exercise and Stand share one page. */
const RING_IDS = ["move", "exercise", "stand"];
const RING_NAME: Record<string, string> = { move: "Move", exercise: "Exercise", stand: "Stand" };
const RINGS_LABEL = "Move, Exercise, Stand";
type Series = { row: Row; points: Point[] };

export function SectionDetail() {
  const [where, setWhere] = useState<{ id: string; day: string } | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = todayISO();
    const asked = q.get("day");
    setWhere({ id: SECTIONS[q.get("s") ?? ""] ? (q.get("s") as string) : "daily", day: asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= t ? asked : t });
  }, []);
  if (!where)
    return (
      <div className={`${css.wrap} ${css.onBanner}`}>
        <div className={css.loading}>
          <InkLoader label="Adding up your goals" />
        </div>
      </div>
    );
  return <Section id={where.id} day={where.day} />;
}

function Section({ id, day }: { id: string; day: string }) {
  const realToday = todayISO();
  const sec = SECTIONS[id];
  const [rows, setRows] = useState<Record<string, Row[]> | null>(null);
  const [item, setItem] = useState("all");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const asked = q.get("item") ?? q.get("sport");
    if (asked) setItem(RING_IDS.includes(asked) ? "rings" : asked);
  }, []);
  // Their own goals, to tell which item home meals are kept on.
  const [own, setOwn] = useState<CustomGoal[] | null>(null);
  // The run, bike and swim that someone new set up: a weekly distance, or a race that trains for it.
  const [cardio, setCardio] = useState<string[]>([]);
  useEffect(() => {
    Promise.all([loadRacePlan().catch(() => null), loadGoals().catch(() => null)]).then(([p, g]) => {
      setOwn(p?.custom ?? []);
      setCardio(["run", "ride", "swim"].filter((x) => coveredByRaces(p?.races ?? []).includes(x as "run") || !!(g?.saved && g.goals[`${x}Week` as "runWeek"])));
    });
  }, []);
  // The banner's number is this week's goal days met.
  const win = windowFor("week", day, day);
  useEffect(() => {
    let live = true;
    dayRows(win.start, win.end, realToday).then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, [win.start, win.end, realToday]);
  // Weight's banner shows the latest weigh-in up to the day shown.
  const [lastWeight, setLastWeight] = useState<WeightEntry | null | undefined>(undefined);
  useEffect(() => {
    if (id !== "daily") return;
    let live = true;
    api.weights(addDays(day, -90), day).then(
      (x) => live && setLastWeight([...x].sort((a, b) => (a.date < b.date ? -1 : 1)).pop() ?? null),
      () => live && setLastWeight(null),
    );
    return () => {
      live = false;
    };
  }, [id, day]);
  const pickItem = (x: string) => {
    setItem(x);
    const u = new URL(window.location.href);
    u.searchParams.delete("sport");
    if (x === "all") u.searchParams.delete("item");
    else u.searchParams.set("item", x);
    window.history.replaceState(window.history.state, "", u.toString());
  };

  const series = useMemo<Series[]>(() => {
    if (!rows) return [];
    const byId = new Map<string, Series>();
    for (const d of Object.keys(rows).sort())
      for (const r of rows[d]) {
        if (!sec.groups.includes(r.group)) continue;
        const s = byId.get(r.id) ?? { row: r, points: [] };
        s.points.push({ day: d, done: r.done, target: r.target });
        byId.set(r.id, s);
      }
    // Jan 1 (his words): "Just the four sections of daily goal, nutrition, cardio, and strengths." Run, bike and swim
    // always get their pages, goal or not; someone new sees only what they set up.
    return [...byId.values()].filter((s) => s.points.some((p) => p.target) || (s.row.group === "cardio" && (!isNewDemo() || cardio.includes(s.row.id))) || ((s.row.group === "cardio" || s.row.show) && s.points.some((p) => p.done > 0)));
  }, [rows, sec, cardio]);
  // Everything the habit pages read, so each goal gets all of their KPI cards and charts.
  const { data } = useData(true, 0);
  // Dec 30 (his ask): Strength's Others holds every workout that is no leg, push or pull day (core, yoga, mobility…).
  const others = useMemo(() => (id === "strength" && data.logs ? withoutSports(data.logs).filter((l) => splitsOf(l).size === 0) : []), [id, data.logs]);
  // The goals this section's filter offers; Nutrition always shows as a whole (his Dec 30 call).
  const items = useMemo<Item[]>(() => {
    if (id === "nutrition") return [];
    // Dec 30 (his call): no All here; the page is always one goal.
    const list: Item[] = [];
    for (const x of series) {
      if (x.row.kind !== "ring") list.push({ id: x.row.id, label: x.row.label });
      else if (!list.some((y) => y.id === "rings")) list.push({ id: "rings", label: RINGS_LABEL });
    }
    if (id === "daily") list.push({ id: "weight", label: "Weight" });
    // Dec 31 (his call): Home meal is a record, not a goal, so it has no target row; it still gets its page.
    // Someone new has it only when they picked it, as on their dashboard.
    const meal = id === "daily" && own && (!isNewDemo() || own.some(isMealGoal)) ? mealItem(data.categories ?? [], own) : undefined;
    if (meal) list.push({ id: "homemeal", label: HOME_MEAL });
    if (others.length) list.push({ id: "others", label: "Others" });
    return list;
  }, [id, series, others, data.categories, own]);
  const pick = items.some((x) => x.id === item) ? item : (items[0]?.id ?? "all");
  const one = pick === "all" ? null : series.find((x) => x.row.id === pick) ?? null;
  const shown = pick === "all" ? series : one ? [one] : [];
  const headline = useMemo(() => {
    let met = 0;
    let set = 0;
    // One weekly goal (push days): days done against days planned this week.
    if (one && one.row.unit === "days" && one.row.group === "workouts") {
      for (const p of one.points) {
        met += p.done;
        set += p.target ?? 0;
      }
      return { met, set };
    }
    for (const s of shown)
      for (const p of s.points)
        if (p.target) {
          set++;
          if (s.row.limit ? p.done > 0 && p.done <= p.target : p.done >= p.target) met++;
        }
    return { met, set };
  }, [shown, one]);

  const ready = !!(rows && own && data.categories && data.checkIns && data.logs && data.mins && data.health);
  // Dec 31 (his call): "when I click, the loading animation should load, and then page should show. There should not be
  // any glitch." The page is laid out out of sight until none of its blocks is still adding up, then shown whole.
  const [page, setPage] = useState<HTMLDivElement | null>(null);
  const [revealed, setRevealed] = useState(false);
  useLayoutEffect(() => {
    if (!ready || !page || revealed) return;
    const check = () => {
      if (!page.querySelector(".ink-loader")) setRevealed(true);
    };
    check();
    const mo = new MutationObserver(check);
    mo.observe(page, { childList: true, subtree: true });
    const t = window.setTimeout(() => setRevealed(true), 10000);
    return () => {
      mo.disconnect();
      window.clearTimeout(t);
    };
  }, [ready, page, revealed]);

  // Each goal of the section, in order: its title, its color and its blocks.
  const goals = useMemo<{ key: string; label: string; body: ReactNode }[]>(() => {
    if (!ready) return [];
    const cats = data.categories!;
    const out: { key: string; label: string; body: ReactNode }[] = [];
    // Dec 31 (his call): Nutrition shows carb and fat trends with protein's, right under its chart (demo only for now).
    const macroLimits = { carbs: rows?.[day]?.find((x) => x.id === "carbs")?.target ?? null, fat: rows?.[day]?.find((x) => x.id === "fat")?.target ?? null };
    const nutritionBlocks = BLOCKS.amount.flatMap((b) => (b.key === "chart" ? [b, { key: "carbs", filter: true }, { key: "fat", filter: true }] : [b]));
    const forCat = (c: (typeof cats)[number], kind: string) =>
      amountOf(c) ? (
        <PerBlock kind={kind} blocks={id === "nutrition" ? nutritionBlocks : BLOCKS.amount}>
          {(r) => <AmountStats category={c} checkIns={data.checkIns!} mins={data.mins!} health={data.health} today={day} range={r} limits={id === "nutrition" ? macroLimits : undefined} />}
        </PerBlock>
      ) : (
        <PerBlock kind={kind} blocks={BLOCKS.days}>
          {(r) => <DayStats category={c} checkIns={data.checkIns!} today={day} range={r} />}
        </PerBlock>
      );
    const goalBody = (r: Row) => <GoalBlocks row={r} day={day} />;
    if (id === "cardio")
      for (const x of ["run", "ride", "swim"] as const)
        if ((pick === "all" || pick === x) && series.some((s) => s.row.id === x)) out.push({ key: x, label: SPORT_TITLE[x], body: <SportBlocks sport={x} logs={data.logs!} today={day} /> });
    if (id === "daily")
      for (const s of series) {
        if (s.row.kind === "ring") {
          // Dec 31 (his calls): "only show like KPIs and trend" and "one set of KPI that summarizes all" three, so
          // each ring keeps just its trend.
          if (pick === "rings") out.push({ key: s.row.id, label: s.row.label, body: <GoalBlocks row={s.row} day={day} only={["chart"]} /> });
          continue;
        }
        if (pick !== "all" && pick !== s.row.id) continue;
        const c = s.row.id === "steps" ? cats.find((x) => isStepsCategory(x.name)) : cats.find((x) => x.name.trim().toLowerCase() === s.row.label.trim().toLowerCase());
        out.push({
          key: s.row.id,
          label: s.row.id === "steps" ? "Steps" : c ? categoryName(c.name) : s.row.label,
          // Jan 1 (his call): his own goals read from their own type, tracked or yes or no, not from a
          // guess at the name, so they take the same blocks as the goals worked out from the day's rows.
          body: c && s.row.kind !== "custom" ? forCat(c, s.row.id === "steps" ? "steps" : habitKind(categoryEmoji(c.name))) : goalBody(s.row),
        });
      }
    if (id === "strength" && pick === "others" && others.length) {
      const c = cats.find((x) => /^\s*workout\s*$/i.test(x.name));
      out.push({ key: "others", label: "Others", body: <OtherWorkouts logs={others} categoryId={c?.id ?? ""} day={day} /> });
    }
    if (id === "strength" && pick !== "all" && one)
      out.push({
        key: one.row.id,
        label: one.row.label,
        // Dec 30 (his call): leg, push and pull days can narrow to one exercise.
        body: ["legs", "push", "pull"].includes(one.row.id) && data.logs ? <SplitBlocks split={one.row.id as "legs" | "push" | "pull"} logs={withoutSports(data.logs)} day={day} /> : goalBody(one.row),
      });
    if (id === "strength" && pick === "all") {
      const c = cats.find((x) => /^\s*workout\s*$/i.test(x.name));
      if (c)
        out.push({
          key: "workouts",
          label: "Workouts",
          body: (
            <PerBlock kind="workouts" blocks={BLOCKS.workouts}>
              {(r) => <WorkoutStats logs={withoutSports(data.logs!)} categoryId={c.id} today={day} range={r} />}
            </PerBlock>
          ),
        });
    }
    if (id === "daily" && pick === "homemeal") {
      const c = mealItem(cats, own ?? []);
      if (c) out.push({ key: "homemeal", label: HOME_MEAL, body: <HomeMealHistory catId={c.id} checkIns={data.checkIns!.filter((r) => r.categoryId === c.id && r.done)} day={day} /> });
    }
    if (id === "nutrition") {
      const c = cats.find((x) => /protein/i.test(x.name));
      if (c) out.push({ key: "nutrients", label: "Nutrients", body: forCat(c, "protein") });
    }
    return out;
  }, [ready, data, id, series, day, pick, one, others, rows, own]);

  // The banner: the goal's own habit drawing, or the section's (Cardio's three when showing all).
  // Dec 30 (his call): weight, water and cooking have banners of their own.
  const pickLabel = items.find((x) => x.id === pick)?.label ?? "";
  const bannerKind =
    pick === "weight"
      ? "weight"
      : pick === "rings"
        ? "rings"
      : id === "daily" && /water/i.test(pickLabel)
        ? "water"
        : id === "daily" && isCookingName(pickLabel)
          ? "cooking"
          : pick === "all"
      ? BANNER[id].kind
      : id === "cardio"
        ? pick
        : id === "strength"
          ? "workouts"
          : pick === "steps"
            ? "steps"
            : "daily";
  const bannerKinds = pick === "all" ? BANNER[id].kinds : undefined;
  const SPORT_NAME: Record<string, string> = { run: "Running", ride: "Biking", swim: "Swimming" };
  // Dec 30 (his call): the Others tab reads "Other workouts" on the banner.
  const bannerLabel = pick === "others" ? "Other workouts" : pick === "all" ? sec.title : (SPORT_NAME[pick] ?? items.find((x) => x.id === pick)?.label ?? sec.title);

  return (
    <div className={`${css.wrap} ${css.onBanner}`}>
      {/* Dec 30 (his call): the banner starts the page; his name, the back arrow and the switcher sit on it. */}
      <div className={css.head}>
        <Link href={`/?day=${day}${isDemo() ? `&demo=${demoParam()}` : ""}`} className={`back-icon ${css.back}`} aria-label="Back to Goal progress">
          <span aria-hidden="true">←</span>
        </Link>
        {/* Dec 31 (his call): "Show the name only on the dashboard. Remove it from any other page." */}
        <div className={css.filters}>
          {/* Dec 30 (his call): every block carries its own period, so the page has none. */}
          {items.length > 1 && <PeriodPicker className={`range-switch ${css.range} item-switch`} label="Show" options={items} value={pick} onPick={pickItem} />}
        </div>
      </div>
      {/* Dec 31 (his call): "when I click, the loading animation should load, and then page should show." The back arrow
          stays where it ends up, and the loader holds the banner's place so nothing moves when the page swaps in. */}
      {!(ready && revealed) && (
        <div className={css.loading}>
          <InkLoader label="Adding up your goals" />
        </div>
      )}
      {ready && (
        <PageDay.Provider value={day}>
        <div ref={setPage} className={`habit-stats ${revealed ? "" : css.laying}`} data-kind={bannerKind} aria-hidden={revealed ? undefined : true}>
          {/* One goal picked: its own banner, as on its habit page. */}
          <HabitHero key={`${id}-${pick}`} kind={bannerKind} kinds={bannerKinds} noNumber />
          {/* The banner reads its number from here; it is the same number in words for screen readers. */}
          <dl className="stats visually-hidden">
            <div>
              {/* Dec 30 (his call): the banner says just the goal's name, like "Running". */}
              <dt>{bannerLabel}</dt>
              <dd>{pick === "weight" ? (lastWeight ? String(Math.round(lastWeight.lb * 10) / 10) : "–") : `${headline.met}/${headline.set}`}</dd>
            </div>
          </dl>
          {pick === "rings" && <RingsKpis day={day} />}
          {goals.map((g) => (
            <section key={g.key} className={css.goal} aria-label={g.label}>
              {/* Jan 1: on Move, Exercise, Stand each chart's own title already names it, so no second heading. */}
              {goals.length > 1 && pick !== "rings" && <h2 className={css.chapter}>{g.label}</h2>}
              {g.body}
            </section>
          ))}
          {id === "daily" && (pick === "all" || pick === "weight") && <WeightBlock day={day} titled={pick === "all"} />}
          {!goals.length && pick !== "weight" && <p className={css.empty}>No goals here yet.</p>}
        </div>
        </PageDay.Provider>
      )}
    </div>
  );
}

/**
 * A goal with no habit page of its own (a strength goal like push days or squats, or water): its KPI cards and its
 * chart, each with its own period, dotted in the goal's color.
 */
function GoalBlocks({ row, day, only }: { row: Row; day: string; only?: string[] }) {
  return (
    <PerBlock kind={row.group === "workouts" ? "workouts" : row.kind === "ring" ? row.id : row.kind} blocks={[{ key: "tiles", filter: true }, { key: "chart", filter: true }].filter((b) => !only || only.includes(b.key))}>
      {(r) => <GoalStats row={row} day={day} range={r} />}
    </PerBlock>
  );
}
function GoalStats({ row, day: dayProp, range }: { row: Row; day: string; range: StatsRange }) {
  const day = useContext(BlockDay) ?? dayProp;
  const only = useContext(OnlyBlocks);
  // All starts at his first entry (Jan 1, his words: "access all the data available"), found once per visit.
  const first = useFirstEntry();
  const w = windowFor(range, day, first ?? day);
  const waiting = range === "all" && !first;
  const [pts, setPts] = useState<Point[] | null>(null);
  useEffect(() => {
    let live = true;
    setPts(null);
    if (waiting) return;
    dayRows(w.start, w.end, todayISO()).then((r) => {
      if (!live) return;
      setPts(
        Object.keys(r)
          .sort()
          .map((d) => {
            const x = r[d].find((y) => y.id === row.id);
            return { day: d, done: x?.done ?? 0, target: x?.target ?? null };
          }),
      );
    });
    return () => {
      live = false;
    };
  }, [w.start, w.end, row.id, waiting]);
  if (!pts) return <InkLoader label="Adding it up" />;
  const show = (k: string) => !only || only.includes(k);
  const total = pts.reduce((a, p) => a + p.done, 0);
  const withData = pts.filter((p) => p.done > 0);
  const goalDays = pts.filter((p) => p.target);
  const hit = goalDays.filter((p) => (row.limit ? p.done > 0 && p.done <= p.target! : p.done >= p.target!)).length;
  const best = pts.reduce((b, p) => (p.done > b.done ? p : b), pts[0]);
  const days = row.unit === "days";
  const u = row.unit;
  // A weekly goal (push days, leg days) counts days done against the days planned, not a goal on each day.
  const last = [...pts].reverse().find((p) => p.done > 0);
  const tiles = days
    ? [
        { label: "Days done", value: num(total) },
        ...(last ? [{ label: "Last one", value: short(last.day) }] : []),
      ]
    : [
        { label: "Total", value: `${num(total, row.fine)} ${u}` },
        // Jan 1: average a day over the days that have a number, as on Steps (a day with nothing logged isn't a zero).
        { label: "Daily average", value: `${num(total / Math.max(1, withData.length), row.fine)} ${u}`, sub: `over ${withData.length} ${withData.length === 1 ? "day" : "days"} logged` },
        { label: row.limit ? "Within the limit" : "Done", value: `${hit} of ${goalDays.length}`, sub: goalDays.length === 1 ? "day" : "days" },
        ...(best && best.done > 0 ? [{ label: "Best day", value: `${num(best.done, row.fine)} ${u}`, sub: short(best.day) }] : []),
      ];
  const buckets = bucketsFor(w, day);
  const per = range === "year" || range === "all" ? "month" : "day";
  // Jan 1 (his call, "show both"): grouped by month, each column is the average a day (like Steps), with the month's
  // average a day and total printed under it. Day goals (push days) keep their count.
  const grouped = !days && !!buckets[0] && buckets[0].start !== buckets[0].end;
  const inBucket = (b: { start: string; end: string }) => pts.filter((p) => p.day >= b.start && p.day <= b.end);
  const monthOf = (b: { start: string; end: string }) => {
    const d = inBucket(b).filter((p) => p.done > 0);
    const sum = d.reduce((a, p) => a + p.done, 0);
    return d.length ? { day: sum / d.length, total: sum } : null;
  };
  return (
    <>
      {show("tiles") && <KpiTiles tiles={tiles} label={`${row.label} ${w.within}`} />}
      {/* Jan 1: a goal with no numbers in the period (stand hours before Health Sync sends them) shows a line, not an empty chart. */}
      {show("chart") && pts.length > 0 && total === 0 && <p className="hint">Nothing logged {w.within}. Pick a longer range above.</p>}
      {show("chart") && pts.length > 0 && total > 0 && (
        <TrendChart
          title={grouped ? `Daily average ${row.label.toLowerCase()}` : row.label}
          summary={days ? `${num(total)} ${total === 1 ? "day" : "days"} done ${w.within}.` : `${num(total, row.fine)} ${u} ${w.within}. ${row.limit ? "Within the limit" : "Done"} on ${hit} of ${goalDays.length} ${goalDays.length === 1 ? "day" : "days"}.`}
          kind="columns"
          points={buckets.map((b) => {
            const inB = pts.filter((p) => p.day >= b.start && p.day <= b.end);
            const done = inB.reduce((a, p) => a + p.done, 0);
            const tgt = inB.reduce((a, p) => a + (p.target ?? 0), 0);
            const met = inB.filter((p) => p.target && (row.limit ? p.done > 0 && p.done <= p.target : p.done >= p.target)).length;
            return {
              key: b.start,
              label: b.label,
              fullLabel: grouped ? `${b.full}, average a day` : b.full,
              value: b.future ? null : grouped ? Math.round((monthOf(b)?.day ?? 0) * 10) / 10 : Math.round(done * 10) / 10,
              detail: {
                rows: [
                  ...(grouped ? [{ label: "Total", value: `${num(done, row.fine)} ${u}` }, { label: "Days logged", value: String(inB.filter((p) => p.done > 0).length) }] : []),
                  ...(tgt ? [{ label: row.limit ? "Limit" : "Goal", value: `${num(grouped ? tgt / Math.max(1, inB.filter((p) => p.target).length) : tgt, row.fine)} ${days && tgt === 1 ? "day" : u}${grouped ? " a day" : ""}` }] : []),
                  ...(inB.length > 1 && !days ? [{ label: row.limit ? "Days within the limit" : "Days done", value: `${met} of ${inB.filter((p) => p.target).length}` }] : []),
                ],
              },
            };
          })}
          average={
            row.kind === "ring"
              ? buckets.map((b) => {
                  if (b.future) return null;
                  const t = inBucket(b).filter((p) => p.target);
                  const sum = t.reduce((a, p) => a + (p.target ?? 0), 0);
                  return (grouped ? (t.length ? sum / t.length : 0) : sum) || null;
                })
              : undefined
          }
          averageLabel={row.kind === "ring" ? "Goal" : undefined}
          format={(v) => `${num(v, row.fine)} ${days && v === 1 ? "day" : u}`}
          axisFormat={(v) => num(v, row.fine)}
          columnLabel={per === "month" ? "Month" : "Day"}
          valueLabel={u}
          wholeNumbers={days || u === "reps"}
          figures={grouped ? monthFigures(buckets.map((b) => (b.future ? null : monthOf(b))), row.fine) : undefined}
        />
      )}
    </>
  );
}

/**
 * Move, Exercise and Stand together (his Dec 31 call: "only show one set of KPI that summarizes all moves exercise and
 * stand together"): one block of tiles with its own period, above the three trends.
 */
function RingsKpis({ day }: { day: string }) {
  return (
    <section className={css.goal} aria-label={RINGS_LABEL}>
      <PerBlock kind="rings" blocks={[{ key: "tiles", filter: true }]}>
        {(r) => <RingsTiles day={day} range={r} />}
      </PerBlock>
    </section>
  );
}
function RingsTiles({ day: dayProp, range }: { day: string; range: StatsRange }) {
  const day = useContext(BlockDay) ?? dayProp;
  const first = useFirstEntry();
  const w = windowFor(range, day, first ?? day);
  const waiting = range === "all" && !first;
  // The current run of closed days can start before the period, so a short period loads the two months before it too.
  const from = w.start < addDays(w.end, -60) ? w.start : addDays(w.end, -60);
  const [days, setDays] = useState<{ day: string; rings: Row[] }[] | null>(null);
  useEffect(() => {
    let live = true;
    setDays(null);
    if (waiting) return;
    dayRows(from, w.end, todayISO()).then((r) => {
      if (!live) return;
      setDays(Object.keys(r).sort().map((d) => ({ day: d, rings: r[d].filter((x) => x.kind === "ring") })));
    });
    return () => {
      live = false;
    };
  }, [from, w.end, waiting]);
  if (!days) return <InkLoader label="Adding it up" />;
  const inW = days.filter((d) => d.day >= w.start && d.day <= w.end);
  // A ring with nothing synced in the period (stand on the real page for now) leaves the closed count to the others.
  const live = RING_IDS.filter((id) => inW.some((d) => (d.rings.find((x) => x.id === id)?.done ?? 0) > 0));
  const closed = (d: { rings: Row[] }) => live.length > 0 && live.every((id) => {
    const x = d.rings.find((y) => y.id === id);
    return !!x?.target && x.done >= x.target;
  });
  const withGoal = inW.filter((d) => d.rings.some((x) => x.target));
  const closedDays = withGoal.filter(closed).length;
  let longest = 0;
  let run = 0;
  for (const d of inW) {
    run = closed(d) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (let i = days.length - 1; i >= 0 && days[i].day <= w.end; i--) {
    if (!closed(days[i])) break;
    current++;
  }
  const names = live.length === 3 ? "All three" : live.map((id) => RING_NAME[id]).join(" and ");
  const one = range === "day";
  const avg = (id: string) => {
    // Jan 1: the same rule as every average a day: only days with a number count.
    const xs = inW.map((d) => d.rings.find((y) => y.id === id)).filter((x): x is Row => !!x && !!x.target && x.done > 0);
    if (!xs.length) return null;
    return { done: xs.reduce((a, x) => a + x.done, 0) / xs.length, goal: xs.reduce((a, x) => a + (x.target ?? 0), 0) / xs.length, unit: xs[0].unit };
  };
  const tiles: { label: string; value: string; sub?: string }[] = [
    ...(live.length ? [{ label: `${names} closed`, value: one ? (closedDays ? "Yes" : "No") : `${closedDays} of ${withGoal.length}`, sub: one ? undefined : "days" }] : []),
    ...(live.length && current ? [{ label: "Current run", value: `${current} ${current === 1 ? "day" : "days"}` }] : []),
    ...(live.length && !one && longest ? [{ label: "Longest run", value: `${longest} ${longest === 1 ? "day" : "days"}` }] : []),
    ...live.flatMap((id) => {
      const a = avg(id);
      return a ? [{ label: one ? RING_NAME[id] : `Average ${RING_NAME[id].toLowerCase()}`, value: `${num(a.done)} ${a.unit}`, sub: `goal ${num(a.goal)} ${a.unit}` }] : [];
    }),
  ];
  return <KpiTiles tiles={tiles} label={`${RINGS_LABEL} ${w.within}`} />;
}

/** Weight on Daily goals, with its own period like every other block. */
function WeightBlock({ day, titled }: { day: string; titled: boolean }) {
  return (
    <section className={css.goal} aria-label="Weight">
      {titled && <h2 className={css.chapter}>Weight</h2>}
      {/* Dec 31: tiles and chart are two blocks, each with its own period, like every other detail page. */}
      <PerBlock kind="weight" blocks={[{ key: "tiles", filter: true }, { key: "chart", filter: true }]}>
        {(r) => <WeightFor day={day} range={r} />}
      </PerBlock>
    </section>
  );
}
function WeightFor({ day: dayProp, range }: { day: string; range: StatsRange }) {
  const day = useContext(BlockDay) ?? dayProp;
  const [list, setList] = useState<WeightEntry[] | null>(null);
  const first = useFirstEntry();
  const w = windowFor(range, day, first ?? day);
  const waiting = range === "all" && !first;
  useEffect(() => {
    let live = true;
    setList(null);
    if (waiting) return;
    api.weights(w.start, w.end).then(
      (x) => live && setList(x),
      () => live && setList([]),
    );
    return () => {
      live = false;
    };
  }, [w.start, w.end, waiting]);
  if (!list) return <InkLoader label="Loading weigh-ins" />;
  return <WeightDetail list={list} range={range} />;
}

const short = (d: string) => fromISO(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function WeightDetail({ list, range }: { list: WeightEntry[]; range: StatsRange }) {
  // Dec 30 (his call): the old chart stretched to fit (squashed dots, no scale). Now it draws to its real width with
  // a weight scale, the current weigh-in highlighted, his goal as a labelled line, and a star where he reached it.
  const [goal, setGoal] = useState<WeightGoal | null>(null);
  const [w, setW] = useState(600);
  const [hover, setHover] = useState<number | null>(null);
  const only = useContext(OnlyBlocks);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    loadRacePlan().then((rp) => setGoal(rp?.weight ?? null), () => {});
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pts = [...list].filter((x) => x.lb > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!pts.length) return null;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const target = goal?.target;
  const losing = target != null && goal?.current != null ? target < goal.current : target != null && target < first.lb;
  const vals = [...pts.map((p) => p.lb), ...(target != null ? [target] : [])];
  const pad = { l: 44, r: 16, t: 14, b: 26 };
  const H = 210;
  const rawLo = Math.min(...vals);
  const rawHi = Math.max(...vals);
  // Jan 1: evenly spaced ticks, six at most. Dropping ticks from the low end left a gap (166, then 174 to 182).
  const steps = [1, 2, 5, 10, 20, 25, 50];
  const fit = (st: number) => [Math.floor((rawLo - 0.5) / st) * st, Math.ceil((rawHi + 0.5) / st) * st];
  const step = steps.find((st) => { const [a, b] = fit(st); return (b - a) / st + 1 <= 6; }) ?? 50;
  const [lo, hi] = fit(step);
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  const t0 = fromISO(first.date).getTime();
  const span = Math.max(1, fromISO(last.date).getTime() - t0);
  const X = (d: string) => (pts.length === 1 ? (pad.l + w - pad.r) / 2 : pad.l + ((fromISO(d).getTime() - t0) / span) * (w - pad.l - pad.r));
  const Y = (lb: number) => pad.t + (1 - (lb - lo) / Math.max(1e-9, hi - lo)) * (H - pad.t - pad.b);
  const reached = target != null ? pts.find((p) => (losing ? p.lb <= target : p.lb >= target)) : undefined;
  const diff = last.lb - first.lb;
  const h = hover != null ? pts[hover] : null;
  const labels = pts.length <= 1 ? [0] : [0, Math.floor((pts.length - 1) / 2), pts.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  // Dec 31 (his call): "the number seems not to be following design system." The numbers are the shared KPI tiles
  // and the chart sits in the shared chart card with its slanted title, like every other detail page.
  const tiles = [
    { label: "Latest weigh-in", value: `${num(last.lb, true)} lb`, sub: short(last.date) },
    ...(target != null ? [{ label: "Goal", value: `${num(target, true)} lb`, sub: goal?.date ? `by ${short(goal.date)}` : undefined }] : []),
    ...(range !== "day" && pts.length > 1 ? [{ label: diff <= 0 ? "Down" : "Up", value: `${num(Math.abs(diff), true)} lb`, sub: `since ${short(first.date)}` }] : []),
    ...(target != null ? [reached ? { label: "Goal reached", value: short(reached.date), sub: `${num(target, true)} lb` } : { label: "To your goal", value: `${num(Math.abs(last.lb - target), true)} lb` }] : []),
    ...(range !== "day" ? [{ label: "Weigh-ins", value: String(pts.length) }] : []),
  ];
  const showPart = (k: string) => !only || only.includes(k);
  return (
    <div style={{ "--ink": INK.weight } as React.CSSProperties}>
      {showPart("tiles") && <KpiTiles tiles={tiles} label="Weight" />}
      {showPart("chart") && (
      <section className="card stat-card stat-chart" aria-labelledby="weight-chart-title">
      <h2 id="weight-chart-title">Weight (lb)</h2>
      <p className="stat-summary">
        {num(last.lb, true)} lb on {short(last.date)}
        {target != null ? `, goal ${num(target, true)} lb` : ""}.
      </p>
      <div ref={box} className="weight-plot" style={{ position: "relative" }} onMouseLeave={() => setHover(null)}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={`Weight from ${short(first.date)} to ${short(last.date)}`}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={w - pad.r} y1={Y(v)} y2={Y(v)} stroke="#141414" strokeOpacity="0.12" />
              <text x={pad.l - 6} y={Y(v) + 4} textAnchor="end" className="ot-axis">
                {v}
              </text>
            </g>
          ))}
          {labels.map((i) => (
            <text key={i} x={X(pts[i].date)} y={H - 6} textAnchor={i === 0 && pts.length > 1 ? "start" : i === pts.length - 1 && pts.length > 1 ? "end" : "middle"} className="ot-axis">
              {short(pts[i].date)}
            </text>
          ))}
          {target != null && (
            <g>
              <line x1={pad.l} x2={w - pad.r} y1={Y(target)} y2={Y(target)} stroke="#141414" strokeWidth="2" strokeDasharray="7 5" />
              <text x={w - pad.r} y={Y(target) - 6} textAnchor="end" className="weight-goal-label">
                Goal {num(target, true)} lb
              </text>
            </g>
          )}
          {pts.length > 1 && <polyline points={pts.map((p) => `${X(p.date)},${Y(p.lb)}`).join(" ")} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
          {pts.map((p, i) => (
            <circle key={p.date} cx={X(p.date)} cy={Y(p.lb)} r={hover === i ? 6.5 : 3.5} fill={hover === i ? "#ffe14d" : "#fffdf7"} stroke="#141414" strokeWidth={hover === i ? 2.5 : 1.5} opacity={hover != null && hover !== i ? 0.4 : 1} />
          ))}
          {reached && (
            <text x={X(reached.date)} y={Y(reached.lb) - 12} textAnchor="middle" fontSize="20" aria-label={`Reached your goal on ${short(reached.date)}`}>
              ★
            </text>
          )}
          {/* The latest weigh-in, highlighted. */}
          <circle cx={X(last.date)} cy={Y(last.lb)} r="8" fill="#ffe14d" stroke="#141414" strokeWidth="3" />
          {pts.map((p, i) => {
            const prev = i ? X(pts[i - 1].date) : pad.l;
            const next = i < pts.length - 1 ? X(pts[i + 1].date) : w - pad.r;
            const x0 = i ? (prev + X(p.date)) / 2 : pad.l;
            const x1 = i < pts.length - 1 ? (X(p.date) + next) / 2 : w - pad.r;
            return <rect key={`h${p.date}`} x={x0} y={pad.t} width={Math.max(1, x1 - x0)} height={H - pad.t - pad.b} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />;
          })}
        </svg>
        {h && (() => {
          const px = X(h.date);
          const flip = px > w / 2;
          return (
            <div className={`ot-tip side-tip ${flip ? "on-left" : "on-right"}`} style={{ left: flip ? undefined : px + 16, right: flip ? w - px + 16 : undefined, top: Math.min(Math.max(Y(h.lb) - 30, 0), H - 70) }} aria-hidden="true">
              <strong>{short(h.date)}</strong>
              {num(h.lb, true)} lb
              {target != null && <><br />{Math.abs(h.lb - target) < 0.05 ? "At your goal" : `${num(Math.abs(h.lb - target), true)} lb ${h.lb > target ? "above" : "below"} goal`}</>}
            </div>
          );
        })()}
      </div>
      </section>
      )}
    </div>
  );
}

/**
 * Dec 31 (his calls): Home meal over time, view only. One set of shared KPI cards and one chart whose bars split into
 * breakfast, lunch and dinner ("just have one graph and use three different legends"), each with its own period; then
 * this week against last week and this month against last month ("it should also have week over week and month over
 * month data"); then the last two weeks day by day. Older days ticked with no meal named count in no bar.
 */
function HomeMealHistory({ catId, checkIns, day }: { catId: string; checkIns: { date: string; value?: number }[]; day: string }) {
  const named = checkIns.filter((r) => r.date <= day && mealsIn(r.value).length);
  return (
    <div className={css.meals}>
      <PerBlock kind="homemeal" blocks={[{ key: "tiles", filter: true }, { key: "chart", filter: true }, { key: "overtime", filter: false }]}>
        {(r) => <HomeMealStats checkIns={named} day={day} range={r} />}
      </PerBlock>
      <HomeMealDays catId={catId} checkIns={checkIns} day={day} />
    </div>
  );
}
const MEAL_COLOR: Record<string, string> = { Breakfast: "var(--meal-breakfast)", Lunch: "var(--meal-lunch)", Dinner: "var(--meal-dinner)" };
function HomeMealStats({ checkIns, day: dayProp, range }: { checkIns: { date: string; value?: number }[]; day: string; range: StatsRange }) {
  const day = useContext(BlockDay) ?? dayProp;
  const only = useContext(OnlyBlocks);
  const show = (k: string) => !only || only.includes(k);
  const first = checkIns.map((r) => r.date).sort()[0] ?? day;
  const w = windowFor(range, day, first);
  const inW = checkIns.filter((r) => r.date >= w.start && r.date <= w.end);
  const count = (list: typeof checkIns, m?: string) => list.reduce((n, r) => n + mealsIn(r.value).filter((x) => !m || x === m).length, 0);
  const total = count(inW);
  const tiles = [
    { label: "Meals at home", value: String(total), sub: `${inW.length} ${inW.length === 1 ? "day" : "days"}` },
    ...MEALS.map((m) => ({ label: m, value: String(count(inW, m)) })),
  ];
  const buckets = bucketsFor(w, day);
  const per = range === "year" || range === "all" ? "month" : "day";
  const parts = MEALS.map((m) => ({
    label: m as string,
    color: MEAL_COLOR[m],
    values: buckets.map((b) => (b.future ? null : count(inW.filter((r) => r.date >= b.start && r.date <= b.end), m))),
  }));
  const meals = (v: number) => `${num(v)} ${Math.round(v) === 1 ? "meal" : "meals"}`;
  return (
    <>
      {show("tiles") && <KpiTiles tiles={tiles} label={`Home meals ${w.within}`} />}
      {show("chart") && (
        <TrendChart
          // Jan 1 (second look): the total is in the tile and the line under the title, so the title names the chart.
          title={`Meals at home by ${per}`}
          summary={`${meals(total)} at home ${w.within}: ${MEALS.map((m) => `${count(inW, m)} ${m.toLowerCase()}`).join(", ")}.`}
          kind="columns"
          stack={parts}
          points={buckets.map((b, i) => ({
            key: b.start,
            label: b.label,
            fullLabel: b.full,
            value: b.future ? null : parts.reduce((n, p) => n + (p.values[i] ?? 0), 0),
            detail: { rows: parts.map((p) => ({ label: p.label, value: meals(p.values[i] ?? 0) })) },
          }))}
          format={(v) => meals(v)}
          axisFormat={(v) => num(v)}
          columnLabel={per === "month" ? "Month" : "Day"}
          valueLabel="Meals at home"
          wholeNumbers
        />
      )}
      {show("overtime") && (
        <OverTime entries={checkIns.map((r) => [r.date, mealsIn(r.value).length] as [string, number])} today={day} what="Meals at home" format={(v) => meals(v)} axisFormat={(v) => num(v)} />
      )}
    </>
  );
}
function HomeMealDays({ catId, checkIns, day }: { catId: string; checkIns: { date: string; value?: number }[]; day: string }) {
  const byDay = new Map(checkIns.map((r) => [r.date, r]));
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(`${day}T12:00:00`);
    d.setDate(d.getDate() - i);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  // Dec 31: the list sits in the shared card with its heading, like the lists on every other detail page.
  return (
    <StatCard title="Last two weeks" id="home-meal-days">
      <ul className={css.mealDays}>
        {days.map((d) => {
          const r = byDay.get(d);
          const had = mealsIn(r?.value);
          return (
            <li key={d}>
              <div className={css.mealRow}>
                <span>{new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span>
                <span className={css.mealMarks}>
                  {MEALS.map((m) => (
                    <span key={m} className={css.mealMark} data-had={had.includes(m) || undefined}>
                      {m}
                    </span>
                  ))}
                  {r && !had.length && <em>Meal not noted</em>}
                </span>
                {/* Dec 31 (his call): where it came from (home meals are always typed). */}
                {/* Jan 1 (second look): the tag's place is kept on every row, so the meal boxes line up. */}
                <span className={css.mealSrc}>{r && <SourceTag src="manual" />}</span>
              </div>
              {/* Jan 1: the edit icon sits in its own column at the right, like every other entry list. */}
              <span className="entry-edit-slot">{r && <EditEntry href={editHref(d, "daily", had.length ? `c-${catId}-${had[0]}` : `c-${catId}`)} label={`Edit home meal on ${d}`} />}</span>
            </li>
          );
        })}
      </ul>
    </StatCard>
  );
}
