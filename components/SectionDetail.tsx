"use client";

import Link from "next/link";
import { type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { Block, BLOCKS, PerBlock, SportBlocks } from "@/components/BlockStats";
import { INK, loadDayRows, num, type Row } from "@/components/GoalProgressView";
import { HabitHero } from "@/components/HabitScene";
import { AmountStats, BlockDay, DayStats, OnlyBlocks, useData, WorkoutStats } from "@/components/HabitStatsView";
import { InkLoader } from "@/components/InkLoader";
import { PeriodPicker } from "@/components/PeriodPicker";
import { api } from "@/lib/api";
import { isDemo } from "@/lib/demo";
import { leavingPanelPage, zoomPanelIs } from "@/lib/zoomPanel";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { categoryEmoji } from "@/lib/fun";
import { habitKind } from "@/lib/habitKind";
import { bucketsFor, type StatsRange, windowFor } from "@/lib/habitStats";
import { TrendChart } from "@/components/workout/TrendChart";
import { amountOf } from "@/lib/minimums";
import { getCurrentUser, rememberedName } from "@/lib/session";
import { categoryName, isStepsCategory } from "@/lib/store/types";
import type { WeightEntry } from "@/lib/weight";
import { withoutSports } from "@/lib/workouts";
import css from "./SectionDetail.module.css";

/**
 * One section of the manga Goal progress demo in full (his Dec 29 and 30 calls): the habit pages' banner, then each
 * goal's KPI cards and every chart, each block with its own Day, Week, Month, Year or All. Opened by tapping the
 * section's name on the Goal progress pages. Demo only for now.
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
  const [rows, setRows] = useState<Record<string, Row[]> | null>(null);
  const [name, setName] = useState("");
  const [item, setItem] = useState("all");
  useEffect(() => {
    setName(rememberedName() || getCurrentUser()?.name || "");
    const q = new URLSearchParams(window.location.search);
    const asked = q.get("item") ?? q.get("sport");
    if (asked) setItem(asked);
  }, []);
  // The banner's number is this week's goal days met.
  const win = windowFor("week", day, day);
  useEffect(() => {
    let live = true;
    loadDayRows(win.start, win.end, realToday).then((r) => live && setRows(r));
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
  // Leaving this page (back arrow or the browser's back): the comic page shrinks back into its panel.
  useEffect(() => () => leavingPanelPage(), []);
  const pickItem = (x: string) => {
    setItem(x);
    if (x !== "all") zoomPanelIs(x);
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
    return [...byId.values()].filter((s) => s.points.some((p) => p.target) || (s.row.group === "cardio" && s.points.some((p) => p.done > 0)));
  }, [rows, sec]);
  // The goals this section's filter offers; Nutrition always shows as a whole (his Dec 30 call).
  const items = useMemo<Item[]>(() => {
    if (id === "nutrition") return [];
    // Dec 30 (his call): no All here; the page is always one goal.
    const list: Item[] = series.map((x) => ({ id: x.row.id, label: x.row.label }));
    if (id === "daily") list.push({ id: "weight", label: "Weight" });
    return list;
  }, [id, series]);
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

  // Everything the habit pages read, so each goal gets all of their KPI cards and charts.
  const { data } = useData(true, 0);
  const ready = !!(rows && data.categories && data.checkIns && data.logs && data.mins && data.health);

  // Each goal of the section, in order: its title, its color and its blocks.
  const goals = useMemo<{ key: string; label: string; body: ReactNode }[]>(() => {
    if (!ready) return [];
    const cats = data.categories!;
    const out: { key: string; label: string; body: ReactNode }[] = [];
    const forCat = (c: (typeof cats)[number], kind: string) =>
      amountOf(c) ? (
        <PerBlock kind={kind} blocks={BLOCKS.amount}>
          {(r) => <AmountStats category={c} checkIns={data.checkIns!} mins={data.mins!} health={data.health} today={day} range={r} />}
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
        if (pick !== "all" && pick !== s.row.id) continue;
        const c = s.row.id === "steps" ? cats.find((x) => isStepsCategory(x.name)) : cats.find((x) => x.name.trim().toLowerCase() === s.row.label.trim().toLowerCase());
        out.push({
          key: s.row.id,
          label: s.row.id === "steps" ? "Steps" : c ? categoryName(c.name) : s.row.label,
          body: c ? forCat(c, s.row.id === "steps" ? "steps" : habitKind(categoryEmoji(c.name))) : goalBody(s.row),
        });
      }
    if (id === "strength" && pick !== "all" && one) out.push({ key: one.row.id, label: one.row.label, body: goalBody(one.row) });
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
    if (id === "nutrition") {
      const c = cats.find((x) => /protein/i.test(x.name));
      if (c) out.push({ key: "nutrients", label: "Nutrients", body: forCat(c, "protein") });
    }
    return out;
  }, [ready, data, id, series, day, pick, one]);

  // The banner: the goal's own habit drawing, or the section's (Cardio's three when showing all).
  const bannerKind =
    pick === "all" || pick === "weight"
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
  const bannerLabel = pick === "all" ? sec.title : (SPORT_NAME[pick] ?? items.find((x) => x.id === pick)?.label ?? sec.title);

  return (
    <div className={`${css.wrap} ${ready ? css.onBanner : ""}`}>
      {/* Dec 30 (his call): the banner starts the page; his name, the back arrow and the switcher sit on it. */}
      <div className={css.head}>
        <Link href={`/progress/?day=${day}${isDemo() ? "&demo=1" : ""}`} className={`back-icon ${css.back}`} aria-label="Back to Goal progress">
          <span aria-hidden="true">←</span>
        </Link>
        <h1 className={`app-tabs-name ${css.name}`}>{name || "You"}!</h1>
        <div className={css.filters}>
          {/* Dec 30 (his call): every block carries its own period, so the page has none. */}
          {items.length > 1 && <PeriodPicker className={`range-switch ${css.range} item-switch`} label="Show" options={items} value={pick} onPick={pickItem} />}
        </div>
      </div>
      {!ready ? (
        <InkLoader label="Adding up your goals" />
      ) : (
        <div className="habit-stats" data-kind={bannerKind}>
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
          {goals.map((g) => (
            <section key={g.key} className={css.goal} aria-label={g.label}>
              {goals.length > 1 && <h2 className={css.chapter}>{g.label}</h2>}
              {g.body}
            </section>
          ))}
          {id === "daily" && (pick === "all" || pick === "weight") && <WeightBlock day={day} titled={pick === "all"} />}
          {!goals.length && pick !== "weight" && <p className={css.empty}>No goals here yet.</p>}
        </div>
      )}
    </div>
  );
}

/**
 * A goal with no habit page of its own (a strength goal like push days or squats, or water): its KPI cards and its
 * chart, each with its own period, dotted in the goal's color.
 */
function GoalBlocks({ row, day }: { row: Row; day: string }) {
  return (
    <PerBlock kind={row.group === "workouts" ? "workouts" : row.kind} blocks={[{ key: "tiles", filter: true }, { key: "chart", filter: true }]}>
      {(r) => <GoalStats row={row} day={day} range={r} />}
    </PerBlock>
  );
}
function GoalStats({ row, day: dayProp, range }: { row: Row; day: string; range: StatsRange }) {
  const day = useContext(BlockDay) ?? dayProp;
  const only = useContext(OnlyBlocks);
  const w = windowFor(range, day, addDays(day, -400));
  const [pts, setPts] = useState<Point[] | null>(null);
  useEffect(() => {
    let live = true;
    setPts(null);
    loadDayRows(w.start, w.end, todayISO()).then((r) => {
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
  }, [w.start, w.end, row.id]);
  if (!pts) return <InkLoader label="Adding it up" />;
  const show = (k: string) => !only || only.includes(k);
  const total = pts.reduce((a, p) => a + p.done, 0);
  const goalDays = pts.filter((p) => p.target);
  const hit = goalDays.filter((p) => (row.limit ? p.done > 0 && p.done <= p.target! : p.done >= p.target!)).length;
  const planned = goalDays.reduce((a, p) => a + (p.target ?? 0), 0);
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
        { label: "Daily average", value: `${num(total / Math.max(1, pts.length), row.fine)} ${u}` },
        { label: row.limit ? "Within the limit" : "Goal met", value: `${hit} of ${goalDays.length}`, sub: "days" },
        ...(best && best.done > 0 ? [{ label: "Best day", value: `${num(best.done, row.fine)} ${u}`, sub: short(best.day) }] : []),
      ];
  const buckets = bucketsFor(w, day);
  const per = range === "year" || range === "all" ? "month" : "day";
  return (
    <>
      {show("tiles") && (
        <section aria-label={`${row.label} ${w.within}`}>
          <dl className="stats habit-tiles">
            {tiles.map((t) => (
              <div key={t.label}>
                <dt>{t.label}</dt>
                <dd>{t.value}</dd>
                {t.sub && <dd className="stat-sub">{t.sub}</dd>}
              </div>
            ))}
          </dl>
        </section>
      )}
      {show("chart") && pts.length > 0 && (
        <TrendChart
          title={row.label}
          summary={days ? `${num(total)} ${total === 1 ? "day" : "days"} done ${w.within}.` : `${num(total, row.fine)} ${u} ${w.within}. ${row.limit ? "Within the limit" : "Goal met"} on ${hit} of ${goalDays.length} days.`}
          kind="columns"
          points={buckets.map((b) => {
            const inB = pts.filter((p) => p.day >= b.start && p.day <= b.end);
            const done = inB.reduce((a, p) => a + p.done, 0);
            const tgt = inB.reduce((a, p) => a + (p.target ?? 0), 0);
            const met = inB.filter((p) => p.target && (row.limit ? p.done > 0 && p.done <= p.target : p.done >= p.target)).length;
            return {
              key: b.start,
              label: b.label,
              fullLabel: b.full,
              value: b.future ? null : Math.round(done * 10) / 10,
              detail: {
                rows: [
                  ...(tgt ? [{ label: row.limit ? "Limit" : "Goal", value: `${num(tgt, row.fine)} ${u}` }] : []),
                  ...(inB.length > 1 && !days ? [{ label: row.limit ? "Days within the limit" : "Days goal met", value: `${met} of ${inB.filter((p) => p.target).length}` }] : []),
                ],
              },
            };
          })}
          format={(v) => `${num(v, row.fine)} ${u}`}
          axisFormat={(v) => num(v, row.fine)}
          columnLabel={per === "month" ? "Month" : "Day"}
          valueLabel={u}
          wholeNumbers={days || u === "reps"}
        />
      )}
    </>
  );
}

/** Weight on Daily goals, with its own period like every other block. */
function WeightBlock({ day, titled }: { day: string; titled: boolean }) {
  return (
    <section className={css.goal} aria-label="Weight">
      {titled && <h2 className={css.chapter}>Weight</h2>}
      <Block kind="weight" filter>
        {(r) => <WeightFor day={day} range={r} />}
      </Block>
    </section>
  );
}
function WeightFor({ day: dayProp, range }: { day: string; range: StatsRange }) {
  const day = useContext(BlockDay) ?? dayProp;
  const [list, setList] = useState<WeightEntry[] | null>(null);
  const w = windowFor(range, day, "2024-01-01");
  useEffect(() => {
    let live = true;
    setList(null);
    api.weights(w.start, w.end).then(
      (x) => live && setList(x),
      () => live && setList([]),
    );
    return () => {
      live = false;
    };
  }, [w.start, w.end]);
  if (!list) return <InkLoader label="Loading weigh-ins" />;
  return <WeightDetail list={list} range={range} />;
}

const short = (d: string) => fromISO(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });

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
