"use client";

import { weighIns } from "@/lib/weighIns";
import { EditEntry, SourceTag } from "@/components/SourceTag";
import { editHref, type LogTabId } from "@/lib/entrySource";
import Link from "next/link";
import { type CSSProperties, type ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Block, BLOCKS, PageDay, PerBlock, SportBlocks } from "@/components/BlockStats";
import { INK, loadDayRows, num, type Row } from "@/components/GoalProgressView";
import { HabitHero } from "@/components/HabitScene";
import { AmountStats, BlockDay, Card as StatCard, DataSpan, DayStats, OnlyBlocks, SessionList, useData, useSureEmpty, WorkoutStats } from "@/components/HabitStatsView";
import { InkLoader } from "@/components/InkLoader";
import { PeriodEmpty, StatsEmpty } from "@/components/StatsEmpty";
import { PageLoader } from "@/components/PageLoader";
import { KpiTiles } from "@/components/KpiTiles";
import { PeriodPicker } from "@/components/PeriodPicker";
import { api } from "@/lib/api";
import { demoParam, isDemo } from "@/lib/demo";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { categoryEmoji } from "@/lib/fun";
import { habitKind } from "@/lib/habitKind";
import { bucketsFor, type StatsRange, windowFor } from "@/lib/habitStats";
import { useFirstEntry } from "@/lib/firstEntry";
import { latestDaily } from "@/lib/healthLatest";
import { monthFigures, TrendChart } from "@/components/workout/TrendChart";
import { OverTime } from "@/components/OverTime";
import { amountOf } from "@/lib/minimums";
import { categoryName, isStepsCategory } from "@/lib/store/types";
import type { WeightEntry } from "@/lib/weight";
import type { WeightGoal } from "@/lib/weightGoal";
import { loadGoals } from "@/lib/goals";
import { dataVersion } from "@/lib/changes";
import { isOff, isStrengthGoal, loadRacePlan, type CustomGoal } from "@/lib/racePlan";
import { coveredByRaces } from "@/lib/raceSetup";
import { withoutSports } from "@/lib/workouts";
import { OtherWorkouts, SplitBlocks } from "@/components/SplitExercises";
import { splitsOf } from "@/lib/goals";
import { HOME_MEAL, isCookingName, isMealGoal, mealItem } from "@/lib/activity";
import { allOptions, isOptionsGoal, liveOptions, optionsIn, optionsItem, optionsName, type GoalOption } from "@/lib/goalOptions";
import { isNewPerson } from "@/lib/session";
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
  const key = `${dataVersion()}|${from}|${last}|${today}`;
  let p = DAY_ROWS.get(key);
  if (!p) {
    p = loadDayRows(from, last, today);
    p.catch(() => DAY_ROWS.delete(key));
    DAY_ROWS.set(key, p);
  }
  return p;
}
/**
 * Jan 1 (his call): a goal that has never had a number shows the one "Nothing logged yet" card, as Steps does, not a
 * line for each block. Null while it is being found. Jan 2 (his call, "it will load only 1 year data at time"): it looks
 * one calendar year at a time, this year first, and stops at the first year with a number, so a goal he logs doesn't
 * load his older years for it (the current year is the one every block opens on, so it is usually loaded already).
 */
function useEverLogged(ids: string[]): boolean | null {
  const first = useFirstEntry();
  const key = ids.join(",");
  const [ever, setEver] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    if (!first) return;
    const t = todayISO();
    const want = new Set(key.split(","));
    (async () => {
      for (let y = Number(t.slice(0, 4)); y >= Number(first.slice(0, 4)); y--) {
        const r = await dayRows(`${y}-01-01`, `${y}-12-31` > t ? t : `${y}-12-31`, t);
        if (Object.values(r).some((rows) => rows.some((x) => want.has(x.id) && x.done > 0))) return true;
      }
      return false;
    })().then(
      (v) => live && setEver(v),
      () => live && setEver(true),
    );
    return () => {
      live = false;
    };
  }, [first, key]);
  return ever;
}
const howToLog = (row: Row) =>
  row.kind === "ring"
    ? `${row.label} shows up here once Health Sync sends it from your Apple Watch.`
    : row.group === "workouts"
      ? row.unit === "days"
        ? `Log a ${row.label.toLowerCase().replace(/s$/, "")} workout from Log a goal and your days show up here.`
        : `Log ${row.label.toLowerCase()} from Log a goal and your totals and best days show up here.`
      : row.unit === "days"
        ? `Mark ${row.label} done in Log a goal and your days and streaks show up here.`
        : `Log ${row.label.toLowerCase()} from Log a goal and your totals, averages and best days show up here.`;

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
        <div className={css.head}>
          <Link href="/" className={`back-icon ${css.back}`} aria-label="Back to Goal progress">
            <span aria-hidden="true">←</span>
          </Link>
        </div>
        <PageLoader label="Adding up your goals" />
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
  // Jan 1 (his call): a strength goal that is inactive on this day has no page; what was logged comes back with it.
  const [off, setOff] = useState<string[]>([]);
  // Jan 2 (his call): weight is tracked once a weight goal is set up.
  const [weightGoal, setWeightGoal] = useState(false);
  useEffect(() => {
    Promise.all([loadRacePlan().catch(() => null), loadGoals().catch(() => null)]).then(([p, g]) => {
      setOwn(p?.custom ?? []);
      setWeightGoal(!!p?.weight?.target);
      const moves = { pushups: "pushups", pullups: "pullups", squats: "squats", hangMin: "hang" } as const;
      setOff([
        ...(Object.keys(moves) as (keyof typeof moves)[]).filter((k) => isOff(p?.movesOff?.[k], day)).map((k) => moves[k]),
        ...(p?.custom ?? []).filter((c) => isOff(c.off, day)).map((c) => `custom-${c.id}`),
      ]);
      setCardio(["run", "ride", "swim"].filter((x) => coveredByRaces(p?.races ?? []).includes(x as "run") || !!(g?.saved && g.goals[`${x}Week` as "runWeek"])));
    });
  }, [day]);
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
    weighIns(addDays(day, -90), day).then(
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
    return [...byId.values()].filter((s) => !off.includes(s.row.id)).filter((s) => s.points.some((p) => p.target) || (s.row.group === "cardio" && (!isNewPerson() || cardio.includes(s.row.id))) || ((s.row.group === "cardio" || s.row.show) && s.points.some((p) => p.done > 0)));
  }, [rows, sec, cardio, off]);
  // Everything the habit pages read, so each goal gets all of their KPI cards and charts.
  const { data, span } = useData(true, 0);
  // Dec 30 (his ask): Strength's Others holds every workout that is no leg, push or pull day (core, yoga, mobility…).
  const others = useMemo(() => (id === "strength" && data.logs ? withoutSports(data.logs).filter((l) => splitsOf(l).size === 0) : []), [id, data.logs]);
  // The goals this section's filter offers; Nutrition always shows as a whole (his Dec 30 call).
  const items = useMemo<Item[]>(() => {
    // Jan 2 (his call): "all of these goal should have a detail page where you can track them. With history." An own
    // goal added under Nutrition gets its page beside the nutrients, which stay one page.
    const mine = (own ?? []).filter((c) => (c.section ?? "daily") === id);
    if (id === "nutrition") {
      const extra = [...series.filter((x) => x.row.id.startsWith("custom-")).map((x) => ({ id: x.row.id, label: x.row.label })), ...mine.filter((c) => isOptionsGoal(c)).map((c) => ({ id: `custom-${c.id}`, label: c.name.trim() }))];
      return extra.length ? [{ id: "nutrients", label: "Nutrients" }, ...extra] : [];
    }
    // Dec 30 (his call): no All here; the page is always one goal.
    const list: Item[] = [];
    for (const x of series) {
      if (x.row.kind !== "ring") list.push({ id: x.row.id, label: x.row.label });
      else if (!list.some((y) => y.id === "rings")) list.push({ id: "rings", label: RINGS_LABEL });
    }
    // With no weight goal the page stays for someone who has weighed in, so their history is still there.
    if (id === "daily" && (weightGoal || lastWeight)) list.push({ id: "weight", label: "Weight" });
    // Dec 31 (his call): Home meal is a record, not a goal, so it has no target row; it still gets its page.
    // Someone new has it only when they picked it, as on their dashboard.
    const meal = id === "daily" && own && own.some(isMealGoal) ? mealItem(data.categories ?? [], own) : undefined;
    if (meal) list.push({ id: "homemeal", label: HOME_MEAL });
    // Jan 1 (his call): each options goal of their own gets its page too, like Home meal.
    for (const c of mine) if (isOptionsGoal(c) && !isMealGoal(c) && !isOff(c.off, day)) list.push({ id: `custom-${c.id}`, label: c.name.trim() });
    if (others.length) list.push({ id: "others", label: "Others" });
    return list;
  }, [id, series, others, data.categories, own, day, weightGoal, lastWeight]);
  const pick = items.some((x) => x.id === item) ? item : (items[0]?.id ?? "all");
  const one = pick === "all" ? null : series.find((x) => x.row.id === pick) ?? null;
  const shown = pick === "all" ? series : pick === "nutrients" ? series.filter((x) => !x.row.id.startsWith("custom-")) : one ? [one] : [];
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
    // An options goal (Home meal among them) has no target row: it counts once any option is logged, as on the dashboard.
    for (const day of Object.values(rows ?? {}))
      for (const r of day)
        if (r.kind === "options" && r.score && (pick === "homemeal" ? r.label === HOME_MEAL : r.id === pick)) {
          met += r.score.done;
          set += r.score.set;
        }
    for (const s of shown)
      for (const p of s.points)
        if (p.target) {
          set++;
          if (s.row.limit ? p.done > 0 && p.done <= p.target : p.done >= p.target) met++;
        }
    return { met, set };
  }, [shown, one, rows, pick]);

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
    // Jan 2 (his call): these read the daily numbers, which load a year at a time (DataSpan in HabitStatsView).
    const forCat = (c: (typeof cats)[number], kind: string) => (
      <DataSpan.Provider value={span}>
        {amountOf(c) ? (
          <PerBlock kind={kind} blocks={id === "nutrition" ? nutritionBlocks : BLOCKS.amount}>
            {(r) => <AmountStats category={c} checkIns={data.checkIns!} mins={data.mins!} health={data.health} today={day} range={r} limits={id === "nutrition" ? macroLimits : undefined} />}
          </PerBlock>
        ) : (
          <PerBlock kind={kind} blocks={BLOCKS.days}>
            {(r) => <DayStats category={c} checkIns={data.checkIns!} today={day} range={r} />}
          </PerBlock>
        )}
      </DataSpan.Provider>
    );
    // Jan 2 (his call, "With history."): an own goal's page lists every day it was logged, each with its edit icon.
    const catOf = (r: Row) => (r.kind === "custom" ? cats.find((x) => x.name.trim().toLowerCase() === r.label.trim().toLowerCase())?.id : undefined);
    const goalBody = (r: Row) => <GoalBlocks row={r} day={day} catId={catOf(r)} />;
    if (id === "cardio")
      for (const x of ["run", "ride", "swim"] as const)
        if ((pick === "all" || pick === x) && series.some((s) => s.row.id === x)) out.push({ key: x, label: SPORT_TITLE[x], body: <DataSpan.Provider value={span}><SportBlocks sport={x} logs={data.logs!} today={day} /></DataSpan.Provider> });
    // Jan 2 (his call): own goals in Cardio and Nutrition, a number or a yes or no, with the same blocks as a daily one.
    if (id === "cardio" || id === "nutrition")
      for (const x of series) if (x.row.id.startsWith("custom-") && (pick === x.row.id || (id === "cardio" && pick === "all"))) out.push({ key: x.row.id, label: x.row.label, body: goalBody(x.row) });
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
      out.push({ key: "others", label: "Others", body: <DataSpan.Provider value={span}><OtherWorkouts logs={others} categoryId={c?.id ?? ""} day={day} /></DataSpan.Provider> });
    }
    if (id === "strength" && pick !== "all" && one)
      out.push({
        key: one.row.id,
        label: one.row.label,
        // Dec 30 (his call): leg, push and pull days can narrow to one exercise.
        body: ["legs", "push", "pull"].includes(one.row.id) && data.logs ? <DataSpan.Provider value={span}><SplitBlocks split={one.row.id as "legs" | "push" | "pull"} logs={withoutSports(data.logs)} day={day} /></DataSpan.Provider> : goalBody(one.row),
      });
    if (id === "strength" && pick === "all") {
      const c = cats.find((x) => /^\s*workout\s*$/i.test(x.name));
      if (c)
        out.push({
          key: "workouts",
          label: "Workouts",
          body: (
            <DataSpan.Provider value={span}>
              <PerBlock kind="workouts" blocks={BLOCKS.workouts}>
                {(r) => <WorkoutStats logs={withoutSports(data.logs!)} categoryId={c.id} today={day} range={r} />}
              </PerBlock>
            </DataSpan.Provider>
          ),
        });
    }
    {
      const goal = pick === "homemeal" ? (id === "daily" ? (own ?? []).find(isMealGoal) ?? { id: "homemeal", name: HOME_MEAL, unit: "" } : undefined) : (own ?? []).find((c) => `custom-${c.id}` === pick && isOptionsGoal(c));
      const c = goal && optionsItem(cats, goal, own ?? []);
      if (goal) out.push({ key: pick, label: optionsName(goal), body: (
            <DataSpan.Provider value={span}>
              <OptionsHistory goal={goal} catId={c?.id} checkIns={c ? data.checkIns!.filter((r) => r.categoryId === c.id && r.done) : []} day={day} />
            </DataSpan.Provider>
          ),
        });
    }
    if (id === "nutrition" && (pick === "all" || pick === "nutrients")) {
      const c = cats.find((x) => /protein/i.test(x.name));
      if (c) out.push({ key: "nutrients", label: "Nutrients", body: forCat(c, "protein") });
    }
    return out;
  }, [ready, data, id, series, day, pick, one, others, rows, own, span]);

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
        ? (["run", "ride", "swim"].includes(pick) ? pick : "run")
        : id === "nutrition"
          ? "protein"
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
          stays where it ends up, and nothing moves when the page swaps in. */}
      {!(ready && revealed) && <PageLoader label="Adding up your goals" />}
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
            <section key={g.key} className={css.goal} aria-label={g.label} data-tight={pick === "rings" || undefined}>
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
function GoalBlocks({ row, day, only, catId }: { row: Row; day: string; only?: string[]; catId?: string }) {
  const keys = row.kind === "custom" ? ["tiles", "chart", "list"] : ["tiles", "chart"];
  return (
    <PerBlock kind={row.group === "workouts" ? "workouts" : row.kind === "ring" ? row.id : row.kind} blocks={keys.filter((k) => !only || only.includes(k)).map((key) => ({ key, filter: true }))}>
      {(r) => <GoalStats row={row} day={day} range={r} catId={catId} />}
    </PerBlock>
  );
}
function GoalStats({ row, day: dayProp, range, catId }: { row: Row; day: string; range: StatsRange; catId?: string }) {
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
  const ever = useEverLogged([row.id]);
  if (!pts) return <InkLoader label="Adding it up" />;
  const show = (k: string) => !only || only.includes(k);
  const total = pts.reduce((a, p) => a + p.done, 0);
  if (total === 0 && ever === null) return <InkLoader label="Adding it up" />;
  if (total === 0 && ever === false) return <StatsEmpty how={howToLog(row)} />;
  const withData = pts.filter((p) => p.done > 0);
  // Jan 1 (last list): "x of y days" counts only days with a number, the same rule as the charts and averages.
  const goalDays = pts.filter((p) => p.target && p.done > 0);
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
      {show("chart") && pts.length > 0 && total === 0 && <PeriodEmpty within={w.within} range={range} />}
      {show("chart") && pts.length > 0 && total > 0 && (
        <TrendChart
          title={grouped ? `Daily average ${row.label.toLowerCase()}` : row.label}
          summary={days ? `${num(total)} ${total === 1 ? "day" : "days"} done ${w.within}.` : `${num(total, row.fine)} ${u} ${w.within}.${goalDays.length ? ` ${row.limit ? "Within the limit" : "Done"} on ${hit} of ${goalDays.length} ${goalDays.length === 1 ? "day" : "days"}.` : ""}`}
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
      {show("list") && (
        <StatCard title={`Every day ${w.within}`} id={`${row.id}-list`}>
          <SessionList
            items={pts.filter((p) => p.done > 0 && p.day >= w.start && p.day <= w.end).reverse()}
            title={`${row.label} each day ${w.within}, newest first`}
            empty={`Nothing logged ${w.within}.`}
            row={(p) => ({
              title: days ? `Done, ${weekdayDate(p.day)}` : `${num(p.done, row.fine)} ${u}, ${weekdayDate(p.day)}`,
              meta: days ? "Marked done" : !p.target ? "Before this goal was set" : p.done >= p.target ? "Reached your goal" : `${num(p.target - p.done, row.fine)} ${u} short of your goal`,
              src: "manual",
              edit: catId ? editHref(p.day, LOG_TAB[row.group] ?? "daily", `c-${catId}`) : undefined,
            })}
            detail={(p) => ({
              title: fromISO(p.day).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }),
              rows: days
                ? [{ label: row.label, value: "Done" }]
                : [
                    { label: row.label, value: `${num(p.done, row.fine)} ${u}` },
                    ...(p.target ? [{ label: "Your goal", value: `${num(p.target, row.fine)} ${u}` }, { label: "Reached it", value: p.done >= p.target ? "Yes" : "No" }] : []),
                  ],
            })}
          />
        </StatCard>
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
  const ever = useEverLogged(RING_IDS);
  if (!days || ever === null) return <InkLoader label="Adding it up" />;
  if (!ever) return <StatsEmpty how="Move, Exercise and Stand show up here once Health Sync sends them from your Apple Watch." />;
  const inW = days.filter((d) => d.day >= w.start && d.day <= w.end);
  // A ring with nothing synced in the period (stand on the real page for now) leaves the closed count to the others.
  const live = RING_IDS.filter((id) => inW.some((d) => (d.rings.find((x) => x.id === id)?.done ?? 0) > 0));
  const closed = (d: { rings: Row[] }) => live.length > 0 && live.every((id) => {
    const x = d.rings.find((y) => y.id === id);
    return !!x?.target && x.done >= x.target;
  });
  // Jan 1 (last list): only days the rings have numbers for count, as everywhere else.
  const withGoal = inW.filter((d) => d.rings.some((x) => x.target) && d.rings.some((x) => x.done > 0));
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
    weighIns(w.start, w.end).then(
      (x) => live && setList(x),
      () => live && setList([]),
    );
    return () => {
      live = false;
    };
  }, [w.start, w.end, waiting]);
  // Jan 1 (his call): never weighed in shows the one card Steps shows; weighed in before shows one line for the period.
  // Jan 2: typed weigh-ins come from one small read; Apple Health's are looked for a year at a time, newest first.
  const [ever, setEver] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    if (!first) return;
    (async () => {
      if ((await api.weights(first, todayISO())).some((e) => e.lb > 0)) return true;
      return !!(await latestDaily(["weight"] as const)).found.weight;
    })().then(
      (v) => live && setEver(v),
      () => live && setEver(true),
    );
    return () => {
      live = false;
    };
  }, [first]);
  if (!list || ever === null) return <InkLoader label="Loading weigh-ins" />;
  if (!ever) return <StatsEmpty how="Log a weigh-in from Log a goal and your weight over time shows up here." />;
  if (!list.some((e) => e.lb > 0)) return <PeriodEmpty within={w.within} range={range} />;
  return <WeightDetail list={list} range={range} />;
}

const short = (d: string) => fromISO(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const weekdayDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
/** Where an own goal's entry is edited in Log a goal, by the section it lives in. */
const LOG_TAB: Partial<Record<Row["group"], LogTabId>> = { macros: "meal", calories: "meal", cardio: "cardio", workouts: "strength" };

function WeightDetail({ list, range }: { list: WeightEntry[]; range: StatsRange }) {
  const [goal, setGoal] = useState<WeightGoal | null>(null);
  const only = useContext(OnlyBlocks);
  useEffect(() => {
    loadRacePlan().then((rp) => setGoal(rp?.weight ?? null), () => {});
  }, []);
  const pts = [...list].filter((x) => x.lb > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!pts.length) return null;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const target = goal?.target;
  const losing = target != null && goal?.current != null ? target < goal.current : target != null && target < first.lb;
  const reached = target != null ? pts.find((p) => (losing ? p.lb <= target : p.lb >= target)) : undefined;
  const diff = last.lb - first.lb;
  // Dec 31 (his call): "the number seems not to be following design system." The numbers are the shared KPI tiles
  // and the chart sits in the shared chart card with its slanted title, like every other detail page.
  const tiles = [
    { label: "Latest weigh-in", value: `${num(last.lb, true)} lb`, sub: short(last.date) },
    ...(target != null ? [{ label: "Goal", value: `${num(target, true)} lb`, sub: goal?.date ? `by ${short(goal.date)}` : undefined }] : []),
    ...(range !== "day" && pts.length > 1 ? [{ label: diff <= 0 ? "Down" : "Up", value: `${num(Math.abs(diff), true)} lb`, sub: `since ${short(first.date)}` }] : []),
    ...(target != null ? [reached ? { label: "Goal reached", value: short(reached.date), sub: `${num(target, true)} lb` } : { label: "To your goal", value: `${num(Math.abs(last.lb - target), true)} lb` }] : []),
    ...(range !== "day" ? [{ label: "Weigh-ins", value: (pts.length).toLocaleString("en-US") }] : []),
  ];
  const showPart = (k: string) => !only || only.includes(k);
  return (
    <div style={{ "--ink": INK.weight, "--hc": INK.weight } as React.CSSProperties}>
      {showPart("tiles") && <KpiTiles tiles={tiles} label="Weight" />}
      {showPart("chart") && (
      // Jan 1 (second look): the shared chart, so the axis, labels and dots match every other detail page. The goal
      // is its guide line (Woodblock leaves a line that crosses the data out, as on every chart).
      <TrendChart
        title="Weight"
        summary={`${num(last.lb, true)} lb on ${short(last.date)}${target != null ? `, goal ${num(target, true)} lb` : ""}.`}
        kind="dots"
        domain={[first.date, last.date]}
        zeroBased={false}
        points={pts.map((p) => ({
          key: p.date,
          label: short(p.date),
          fullLabel: fromISO(p.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }),
          date: p.date,
          value: p.lb,
          detail: target != null ? { rows: [{ label: "To your goal", value: Math.abs(p.lb - target) < 0.05 ? "At your goal" : `${num(Math.abs(p.lb - target), true)} lb ${p.lb > target ? "above" : "below"}` }] } : undefined,
        }))}
        format={(v) => `${num(v, true)} lb`}
        axisFormat={(v) => num(v)}
        average={target != null ? pts.map(() => target) : undefined}
        seriesLabel="Each weigh-in"
        averageLabel={target != null ? `Goal ${num(target, true)} lb` : undefined}
        columnLabel="Weigh-in"
        valueLabel="Weight (lb)"
      />
      )}
    </div>
  );
}

/**
 * Dec 31 (his calls): Home meal's page. "it should also have week over week and month over month data": the tiles and
 * the chart follow the filter, the over-time block compares this week with last and this month with last; then the
 * last two weeks day by day. Jan 1 (his call): every options goal of their own has the same page, with its own options
 * in the legend. Older days ticked with no option named count in no bar.
 */
function OptionsHistory({ goal, catId, checkIns, day }: { goal: CustomGoal; catId?: string; checkIns: { date: string; value?: number }[]; day: string }) {
  const all = allOptions(goal);
  const named = checkIns.filter((r) => r.date <= day && optionsIn(all, r.value).length);
  return (
    <div className={css.meals}>
      <PerBlock kind="homemeal" blocks={[{ key: "tiles", filter: true }, { key: "chart", filter: true }, { key: "overtime", filter: false }]}>
        {(r) => <OptionsStats goal={goal} checkIns={named} day={day} range={r} />}
      </PerBlock>
      {named.length > 0 && catId && <OptionsDays goal={goal} catId={catId} checkIns={checkIns} day={day} />}
    </div>
  );
}
/** Each option's colour, by its place: Home meal's three are the meal colours (Dec 31), more come from the same set. */
const optionColor = (goal: CustomGoal, o: GoalOption) => `var(--opt-${(allOptions(goal).indexOf(o) % 6) + 1})`;
function OptionsStats({ goal, checkIns, day: dayProp, range }: { goal: CustomGoal; checkIns: { date: string; value?: number }[]; day: string; range: StatsRange }) {
  const day = useContext(BlockDay) ?? dayProp;
  const only = useContext(OnlyBlocks);
  const show = (k: string) => !only || only.includes(k);
  const meal = isMealGoal(goal);
  const name = optionsName(goal);
  const all = allOptions(goal);
  const sure = useSureEmpty(!checkIns.length);
  if (!checkIns.length && !sure) return <InkLoader label="Adding it up" />;
  if (!checkIns.length) return <StatsEmpty how={meal ? "Log breakfast, lunch or dinner at home from Log a goal and your home meals show up here." : `Log ${name} from Log a goal and it shows up here.`} />;
  const first = checkIns.map((r) => r.date).sort()[0] ?? day;
  const w = windowFor(range, day, first);
  const inW = checkIns.filter((r) => r.date >= w.start && r.date <= w.end);
  const count = (list: typeof checkIns, o?: GoalOption) => list.reduce((n, r) => n + optionsIn(all, r.value).filter((x) => !o || x === o).length, 0);
  const total = count(inW);
  // A removed option shows only where it was logged in the window.
  const opts = all.filter((o) => !o.removed || count(inW, o) > 0);
  const unit = (v: number) => (meal ? `${num(v)} ${Math.round(v) === 1 ? "meal" : "meals"}` : `${num(v)} ${Math.round(v) === 1 ? "time" : "times"}`);
  const what = meal ? "Meals at home" : `${name} logged`;
  const tiles = [
    { label: meal ? "Meals at home" : "Times logged", value: total.toLocaleString("en-US"), sub: `${inW.length} ${inW.length === 1 ? "day" : "days"}` },
    ...opts.map((o) => ({ label: o.label, value: count(inW, o).toLocaleString("en-US") })),
  ];
  const buckets = bucketsFor(w, day);
  const per = range === "year" || range === "all" ? "month" : "day";
  const parts = opts.map((o) => ({
    label: o.label,
    color: optionColor(goal, o),
    values: buckets.map((b) => (b.future ? null : count(inW.filter((r) => r.date >= b.start && r.date <= b.end), o))),
  }));
  return (
    <>
      {show("tiles") && <KpiTiles tiles={tiles} label={`${meal ? "Home meals" : name} ${w.within}`} />}
      {show("chart") && total === 0 && <PeriodEmpty within={w.within} range={range} />}
      {show("chart") && total > 0 && (
        <TrendChart
          // Jan 1 (second look): the total is in the tile and the line under the title, so the title names the chart.
          title={`${meal ? "Meals at home" : name} by ${per}`}
          summary={`${unit(total)} ${meal ? "at home " : ""}${w.within}: ${opts.map((o) => `${count(inW, o)} ${meal ? o.label.toLowerCase() : o.label}`).join(", ")}.`}
          kind="columns"
          stack={parts}
          points={buckets.map((b, i) => ({
            key: b.start,
            label: b.label,
            fullLabel: b.full,
            value: b.future ? null : parts.reduce((n, p) => n + (p.values[i] ?? 0), 0),
            detail: { rows: parts.map((p) => ({ label: p.label, value: unit(p.values[i] ?? 0) })) },
          }))}
          format={(v) => unit(v)}
          axisFormat={(v) => num(v)}
          columnLabel={per === "month" ? "Month" : "Day"}
          valueLabel={what}
          wholeNumbers
        />
      )}
      {show("overtime") && (
        <OverTime entries={checkIns.map((r) => [r.date, optionsIn(all, r.value).length] as [string, number])} today={day} what={what} format={(v) => unit(v)} axisFormat={(v) => num(v)} />
      )}
    </>
  );
}
function OptionsDays({ goal, catId, checkIns, day }: { goal: CustomGoal; catId: string; checkIns: { date: string; value?: number }[]; day: string }) {
  const meal = isMealGoal(goal);
  const all = allOptions(goal);
  const live = liveOptions(goal);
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
          const had = optionsIn(all, r?.value);
          // The options offered now, plus a removed one where it was logged that day.
          const marks = all.filter((o) => live.includes(o) || had.includes(o));
          return (
            <li key={d}>
              <div className={css.mealRow}>
                <span>{new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span>
                <span className={css.mealMarks}>
                  {marks.map((o) => (
                    <span key={o.bit} className={css.mealMark} data-had={had.includes(o) || undefined}>
                      {o.label}
                    </span>
                  ))}
                  {r && !had.length && <em>{meal ? "Meal not noted" : "Not noted"}</em>}
                </span>
                {/* Dec 31 (his call): where it came from (these are always typed). */}
                {/* Jan 1 (second look): the tag's place is kept on every row, so the boxes line up. */}
                <span className={css.mealSrc}>{r && <SourceTag src="manual" />}</span>
              </div>
              {/* Jan 1: the edit icon sits in its own column at the right, like every other entry list. */}
              <span className="entry-edit-slot">{r && <EditEntry href={editHref(d, "daily", had.length ? `c-${catId}-${had[0].label}` : `c-${catId}`)} label={`Edit ${optionsName(goal).toLowerCase()} on ${d}`} />}</span>
            </li>
          );
        })}
      </ul>
    </StatCard>
  );
}
