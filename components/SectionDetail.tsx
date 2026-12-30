"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Block, BLOCKS, PerBlock, SportBlocks } from "@/components/BlockStats";
import { INK, loadDayRows, num, type Row } from "@/components/GoalProgressView";
import { HabitHero } from "@/components/HabitScene";
import { AmountStats, DayStats, useData, WorkoutStats } from "@/components/HabitStatsView";
import { InkLoader } from "@/components/InkLoader";
import { PeriodPicker } from "@/components/PeriodPicker";
import { api } from "@/lib/api";
import { fromISO, todayISO } from "@/lib/dates";
import { categoryEmoji } from "@/lib/fun";
import { habitKind } from "@/lib/habitKind";
import { type StatsRange, windowFor } from "@/lib/habitStats";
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
/** Cardio's first filter (his Dec 30 call): All, or one sport, and the whole page shows only that. */
type Sport = "all" | "run" | "ride" | "swim";
const SPORTS: { id: Sport; label: string }[] = [
  { id: "all", label: "All" },
  { id: "run", label: "Run" },
  { id: "ride", label: "Bike" },
  { id: "swim", label: "Swim" },
];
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
  const [sport, setSport] = useState<Sport>("all");
  useEffect(() => {
    setName(rememberedName() || getCurrentUser()?.name || "");
    const asked = new URLSearchParams(window.location.search).get("sport");
    if (SPORTS.some((x) => x.id === asked)) setSport(asked as Sport);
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
  const pickSport = (x: Sport) => {
    setSport(x);
    const u = new URL(window.location.href);
    if (x === "all") u.searchParams.delete("sport");
    else u.searchParams.set("sport", x);
    window.history.replaceState(window.history.state, "", u.toString());
  };
  const oneSport = id === "cardio" && sport !== "all" ? sport : null;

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
    return [...byId.values()]
      .filter((s) => s.points.some((p) => p.target) || (s.row.group === "cardio" && s.points.some((p) => p.done > 0)))
      .filter((s) => !oneSport || s.row.id === oneSport);
  }, [rows, sec, oneSport]);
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
    if (id === "cardio")
      for (const x of ["run", "ride", "swim"] as const)
        if (oneSport ? x === oneSport : series.some((s) => s.row.id === x)) out.push({ key: x, label: SPORT_TITLE[x], body: <SportBlocks sport={x} logs={data.logs!} today={day} /> });
    if (id === "daily")
      for (const s of series) {
        const c = s.row.id === "steps" ? cats.find((x) => isStepsCategory(x.name)) : cats.find((x) => x.name.trim().toLowerCase() === s.row.label.trim().toLowerCase());
        if (c) out.push({ key: s.row.id, label: s.row.id === "steps" ? "Steps" : categoryName(c.name), body: forCat(c, s.row.id === "steps" ? "steps" : habitKind(categoryEmoji(c.name))) });
      }
    if (id === "strength") {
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
  }, [ready, data, id, series, day, oneSport]);

  return (
    <div className={css.wrap}>
      <div className={css.head}>
        <Link href={`/progress/?day=${day}&demo=1`} className={`back-icon ${css.back}`} aria-label="Back to Goal progress">
          <span aria-hidden="true">←</span>
        </Link>
        <h1 className={`app-tabs-name ${css.name}`}>{name || "You"}!</h1>
        <div className={css.filters}>
          {/* Dec 30 (his call): every block carries its own period, so the page has none. */}
          {id === "cardio" && <PeriodPicker className={`range-switch ${css.range} sport-switch`} label="Show" options={SPORTS} value={sport} onPick={pickSport} />}
        </div>
      </div>
      {!ready ? (
        <InkLoader label="Adding up your goals" />
      ) : (
        <div className="habit-stats" data-kind={oneSport ?? BANNER[id].kind}>
          {/* One sport picked: that sport's own banner, as on its habit page. */}
          <HabitHero key={oneSport ?? id} kind={oneSport ?? BANNER[id].kind} kinds={oneSport ? undefined : BANNER[id].kinds} />
          {/* The banner reads its number from here; it is the same number in words for screen readers. */}
          <dl className="stats visually-hidden">
            <div>
              <dt>{`${oneSport ? SPORTS.find((x) => x.id === oneSport)!.label : sec.title} goals met ${win.within}`}</dt>
              <dd>
                {headline.met}/{headline.set}
              </dd>
            </div>
          </dl>
          {goals.map((g) => (
            <section key={g.key} className={css.goal} aria-label={g.label}>
              {goals.length > 1 && <h2 className={css.chapter}>{g.label}</h2>}
              {g.body}
            </section>
          ))}
          {id === "daily" && <WeightBlock day={day} />}
          {!goals.length && <p className={css.empty}>No goals here yet.</p>}
        </div>
      )}
    </div>
  );
}

/** Weight on Daily goals, with its own period like every other block. */
function WeightBlock({ day }: { day: string }) {
  return (
    <section className={css.goal} aria-label="Weight">
      <h2 className={css.chapter}>Weight</h2>
      <Block kind="weight" filter>
        {(r) => <WeightFor day={day} range={r} />}
      </Block>
    </section>
  );
}
function WeightFor({ day, range }: { day: string; range: StatsRange }) {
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
