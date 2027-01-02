"use client";

import { heatOf } from "@/lib/heat";
import { createContext, type CSSProperties, type ReactNode, useCallback, useContext, useEffect, useId, useMemo, useState } from "react";
import { DetailPanel, type ChartDetail } from "@/components/workout/DetailPanel";
import { HealthLinkPanel } from "@/components/workout/HealthLinkPanel";
import { IconAction } from "@/components/workout/IconAction";
import { monthFigures, TrendChart } from "@/components/workout/TrendChart";
import { PeriodCal } from "@/components/PeriodCal";
import { OverTime } from "@/components/OverTime";
import { api } from "@/lib/api";
import { useDataChanged } from "@/lib/changes";
import { useFirstEntry } from "@/lib/firstEntry";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { mergedForStats } from "@/lib/healthLink";
import {
  amountTotals,
  type Bucket,
  bucketsFor,
  byWeekday,
  change,
  type Outing,
  outingRecords,
  outings,
  outingTotals,
  type StatsRange,
  WEEKDAYS,
  type Window,
  windowFor,
  workoutCalories,
  workoutKind,
  workoutTotals } from "@/lib/habitStats";
import { amountOf, loadMinimums, minimumFor, type Amount, type Minimums } from "@/lib/minimums";
import { loadGoals, type Goals } from "@/lib/goals";
import { categoryName, type Category, type CheckIn, type HealthRows } from "@/lib/store/types";
import { workoutApi } from "@/lib/workoutApi";
import { HR_ZONES, rollingAverage, streaks, workoutMinutes } from "@/lib/workoutStats";
import { cardioExtras, describeItem, getExercise, setsOf, type Sport, watchExtras, type WorkoutLog } from "@/lib/workouts";
import { InkLoader } from "@/components/InkLoader";
import { PeriodEmpty, StatsEmpty } from "@/components/StatsEmpty";
import { KpiTiles as Tiles, type Kpi } from "@/components/KpiTiles";
import { EditEntry, SourceTag } from "@/components/SourceTag";
import { editHref, logSource, type EntrySource } from "@/lib/entrySource";
import { getPick, pickScope, setPick, useKept } from "@/lib/sessionPick";

// ---------------------------------------------------------------------------------------------------------
// Words and numbers.

const whole = (n: number) => Math.round(n).toLocaleString();
const one = (n: number) => (Math.round(n * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 });
const plural = (n: number, word: string, many = `${word}s`) => `${whole(n)} ${Math.round(n) === 1 ? word : many}`;
const dayDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const mediumDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const longDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function hoursMinutes(min: number) {
  const m = Math.round(min);
  const h = Math.floor(m / 60);
  return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`;
}
/** Long totals in whole hours: "235 h". */
const timeTotal = (min: number) => (min >= 600 ? `${whole(min / 60)} h` : hoursMinutes(min));
/** A duration as a race time: "52:10", "1:58:03". */
function raceTime(min: number) {
  const total = Math.round(min * 60);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
const mmss = (sec: number) => { const t = Math.round(sec); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
const clock = (min: number) => mmss(min * 60);

const SPORT: Record<Sport, { title: string; noun: string; plural: string; emoji: string }> = {
  run: { title: "Running", noun: "run", plural: "runs", emoji: "🏃" },
  ride: { title: "Biking", noun: "ride", plural: "rides", emoji: "🚴" },
  swim: { title: "Swimming", noun: "swim", plural: "swims", emoji: "🏊" },
};
const distText = (sport: Sport, v: number) => (sport === "swim" ? `${whole(v)} m` : `${one(v)} mi`);
const distUnit = (sport: Sport) => (sport === "swim" ? "m" : "mi");
const paceText = (sport: Sport, v: number) => (sport === "ride" ? `${one(v)} mph` : `${clock(v)} ${sport === "swim" ? "/100\u00a0m" : "/mi"}`);

/** What the page shows for an item's numbers: the unit in words, and how a total reads. */
function amountWords(a: Amount) {
  if (a.kind === "steps") return { what: "steps", noun: "steps", show: (v: number) => whole(v), axis: (v: number) => (v >= 1000 ? `${one(v / 1000)}k` : whole(v)), total: (v: number) => whole(v) };
  if (a.kind === "protein") return { what: "protein (g)", noun: "grams", show: (v: number) => `${whole(v)} g`, axis: whole, total: (v: number) => `${whole(v)} g` };
  if (a.kind === "water") return { what: "water (glasses)", noun: "glasses", show: (v: number) => plural(v, "glass", "glasses"), axis: whole, total: (v: number) => plural(v, "glass", "glasses") };
  return { what: "minutes", noun: "minutes", show: (v: number) => `${whole(v)} min`, axis: whole, total: hoursMinutes };
}

// ---------------------------------------------------------------------------------------------------------
// Loading.

type Data = { categories: Category[] | null; checkIns: CheckIn[] | null; logs: WorkoutLog[] | null; mins: Minimums | null; health: HealthRows | null };

/**
 * Jan 2 (his call, once the full Apple Health history came): "it will load only 1 year data at time". The daily numbers
 * (steps, nutrients, typed check-ins) load from Jan 1 of last year, which covers every block's default Year and what it
 * is compared with. A block set to All, or to an older day, week, month or year, asks for older days through DataSpan;
 * only the days not kept yet are fetched, and the block waits for them, so a total never comes from part of a period.
 * What has come stays until a browser refresh.
 */
export type Span = {
  /** The oldest day loaded (null while the first load runs). */
  from: string | null;
  /** The person's first entry, from lib/firstEntry (null while it is found). */
  first: string | null;
  /** Ask for every day from `day` on; the span grows once they have come. */
  ask: (day: string) => void;
};
export const DataSpan = createContext<Span | null>(null);

/** Whether the loaded days reach back to `day` (always true outside a page that loads by span). */
export function useCovers(day: string | null): boolean {
  const span = useContext(DataSpan);
  const ok = !span || (!!day && span.from !== null && day >= span.from);
  useEffect(() => {
    if (span && day && !ok) span.ask(day);
  }, [span, day, ok]);
  return ok;
}

/**
 * Whether "nothing logged yet" can be said of a goal with nothing in the loaded days: true once the loaded days reach
 * back to the first entry. Older days are asked for only when `empty` is true, so a goal with numbers loads nothing more.
 */
export function useSureEmpty(empty: boolean): boolean {
  const span = useContext(DataSpan);
  const covered = useCovers(empty && span ? span.first : null);
  return !span || covered;
}

/** Asks for older days and renders nothing (for a figure found to reach past the loaded days). */
function NeedOlder({ day }: { day: string }) {
  useCovers(day);
  return null;
}

/**
 * The all-time figures on a page that loads by span (a best streak, the Over time average) cover only the loaded days
 * until older ones are asked for; this says from when, as "since Jan 2026". Empty when every day is loaded.
 */
function sinceWords(span: Span | null): string {
  if (!span || !span.from || !span.first || span.from <= span.first) return "";
  return `since ${fromISO(span.from).toLocaleDateString(undefined, { month: "short", year: "numeric" })}`;
}

/**
 * A current streak that reaches back to the oldest loaded day may be longer: the day a year before it is asked for,
 * so the count shown is never cut short. Null when the streak is whole.
 */
function streakNeeds(span: Span | null, days: Set<string>, today: string, current: number): string | null {
  if (!current || !span || !span.from || !span.first || span.from <= span.first) return null;
  const runStart = addDays(days.has(today) ? today : addDays(today, -1), -(current - 1));
  return runStart <= span.from ? addDays(span.from, -366) : null;
}

/** Everything a habit page reads. The daily numbers load by span (above); the rest once when the page opens. */
export function useData(withHealth: boolean, attempt: number) {
  const today = todayISO();
  const first = useFirstEntry();
  const [data, setData] = useState<Data>(() => ({
    categories: null,
    checkIns: null,
    logs: null,
    mins: null,
    health: null,
  }));
  const [error, setError] = useState<string | null>(null);
  // The oldest day asked for, and the oldest day whose numbers have come.
  const [want, setWant] = useState(() => `${Number(today.slice(0, 4)) - 1}-01-01`);
  const [from, setFrom] = useState<string | null>(null);
  // Data that changes while the page is open (Apple Health workouts added beside it) is added up again, in place.
  const changed = useDataChanged();
  useEffect(() => {
    let live = true;
    const set = (patch: Partial<Data>) => live && setData((d) => ({ ...d, ...patch }));
    const fail = (e: Error) => live && setError(e.message);
    setError(null);
    api.categories().then((categories) => set({ categories }), fail);
    Promise.all([loadMinimums().catch(() => ({}) as Minimums), loadGoals().then((g) => g.goals, () => ({}) as Goals)]).then(([m, g]) =>
      set({ mins: { ...m, ...(g.steps ? { "goal:steps": g.steps } : {}), ...(g.protein ? { "goal:protein": g.protein } : {}) } }),
    );
    return () => {
      live = false;
    };
  }, [today, attempt]);
  useEffect(() => {
    let live = true;
    // Check-ins (with Apple Health's steps), for steps and Nutrients the rest of the daily numbers, and the workouts.
    // All come together, so the span moves only once everything for its days is in.
    Promise.all([
      api.checkIns(want, today),
      withHealth ? api.healthDaily(want, today).catch(() => []) : Promise.resolve([]),
      workoutApi.between(want, today),
    ]).then(
      ([checkIns, daily, ls]) => {
        if (!live) return;
        setData((d) => ({ ...d, checkIns, health: { daily, workouts: [], sleep: [] }, logs: mergedForStats(ls.filter((l) => l.items.length > 0 && !l.open)) }));
        setFrom(want);
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [want, withHealth, today, attempt, changed]);
  const ask = useCallback((day: string) => setWant((w) => (day < w ? day : w)), []);
  const span = useMemo<Span>(() => ({ from, first, ask }), [from, first, ask]);
  return { data, error, today, span };
}

// ---------------------------------------------------------------------------------------------------------
// Pieces shared by every page.

/**
 * Dec 30 (his call): a page can show one block of a stats body at a time, so each block gets its own period.
 * Wrap a body in OnlyBlocks with the keys to show; with none, every block shows.
 */
export const OnlyBlocks = createContext<string[] | null>(null);
/** The day a block looks back from, when its own date picker moved it to a past day, week, month or year. */
export const BlockDay = createContext<string | null>(null);
/** Dec 30 (his call): each chart tells its date picker which days have data, so the picker can mark them. */
export const BlockDates = createContext<((d: Set<string>) => void) | null>(null);
export function useMarkDates(dates: string[]) {
  const set = useContext(BlockDates);
  const key = `${dates.length}|${dates[0] ?? ""}|${dates[dates.length - 1] ?? ""}`;
  useEffect(() => {
    set?.(new Set(dates));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set, key]);
}
function Part({ k, children }: { k: string; children: ReactNode }) {
  const only = useContext(OnlyBlocks);
  return !only || only.includes(k) ? <>{children}</> : null;
}

type Tile = Kpi;


function BandBests({ rows, since }: { rows: { label: string; time: string; sub: string; detail: ChartDetail }[]; since?: string }) {
  const [open, setOpen] = useState<ChartDetail | null>(null);
  if (!rows.length) return null;
  return (
    <>
      <h3 className="band-bests-title">Your best times{since ? ` ${since}` : ""}</h3>
      <ul className="record-list band-bests">
        {rows.map((r) => (
          <li key={r.label}>
            <button type="button" className="band-best" onClick={() => setOpen(r.detail)}>
              <span>{r.label}</span>
              <strong>{r.time}</strong>
              <span className="hint-inline">{r.sub}</span>
            </button>
          </li>
        ))}
      </ul>
      <DetailPanel detail={open} onClose={() => setOpen(null)} />
    </>
  );
}

/** "Up 12% on the same days last month (40.2 mi)." */
function Compare({ w, now, before, show, what }: { w: Window; now: number; before: number; show: (v: number) => string; what: string }) {
  if (!w.prev) return null;
  const c = change(now, before);
  if (!c) return before <= 0 && now > 0 ? <p className="habit-compare">Nothing logged {w.prev.words}, so this is all new.</p> : null;
  return (
    <p className={`habit-compare${c.up === true ? " up" : c.up === false ? " down" : ""}`}>
      <span aria-hidden="true">{c.up === true ? "▲ " : c.up === false ? "▼ " : "● "}</span>
      {cap(what)} is {c.text} on {w.prev.words} ({show(before)}).
    </p>
  );
}

/** A real table whose number cells also draw a bar, so it reads the same with or without sight. */
function Bars({ caption, rows }: { caption: string; rows: { label: string; value: number; shown: string; tag?: string; detail?: ChartDetail }[] }) {
  const top = Math.max(1e-9, ...rows.map((r) => r.value));
  // Dec 30 (his call): a bar with details opens them in the side panel.
  const [open, setOpen] = useState<ChartDetail | null>(null);
  return (
    <>
    <table className="row-bars">
      <caption className="visually-hidden">{caption}</caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className={r.detail ? "row-open" : undefined} onClick={r.detail ? () => setOpen(r.detail!) : undefined}>
            <th scope="row">
              {r.detail ? (
                <button type="button" className="row-open-btn" onClick={(e) => { e.stopPropagation(); setOpen(r.detail!); }}>
                  {r.label}
                  {r.tag && <span className="row-tag"> · {r.tag}</span>}
                </button>
              ) : (
                <>
                  {r.label}
                  {r.tag && <span className="row-tag"> · {r.tag}</span>}
                </>
              )}
            </th>
            <td>
              <span className="row-bar-wrap">
                <span className="row-bar" data-heat={/^Zone (\d)/.test(r.label) ? Number(r.label.match(/^Zone (\d)/)![1]) : heatOf(r.value, rows.map((x) => x.value))} style={{ width: `${(r.value / top) * 100}%` }} aria-hidden="true" />
                <span className="row-value">{r.shown}</span>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    {rows.some((r) => r.detail) && <DetailPanel detail={open} onClose={() => setOpen(null)} />}
    </>
  );
}

export function Card({ title, children, id }: { title: string; children: ReactNode; id: string }) {
  return (
    <section className="card stat-card" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

const bucketWord = (b: Bucket[], w: Window) => (w.range === "day" || w.range === "week" || (w.range === "month" && b.length > 6) ? "day" : w.range === "month" ? "week" : b[0] && b[0].label.length === 4 ? "year" : "month");

/** A newest-first list of sessions that opens each one in the details panel, ten at a time. */
export function SessionList<T>({
  items,
  title,
  empty,
  row,
  detail,
  link,
}: {
  items: T[];
  title: string;
  empty: string;
  /** src: where the entry came from (demo, Dec 31). edit: where its edit icon goes; typed entries only. */
  row: (t: T) => { title: string; meta: string; src?: EntrySource; edit?: string };
  detail: (t: T) => ChartDetail;
  /** Jan 2: the typed workout a row can link with Apple Health by hand (HealthLinkPanel); none for other rows. */
  link?: (t: T) => Pick<WorkoutLog, "id" | "name" | "date"> | undefined;
}) {
  const [shown, setShown] = useState(10);
  const [open, setOpen] = useState<T | null>(null);
  const [linking, setLinking] = useState<Pick<WorkoutLog, "id" | "name" | "date"> | null>(null);
  return (
    <>
      {items.length === 0 ? (
        <p className="hint">{empty}</p>
      ) : (
        <ul className={link ? "habit-sessions has-link" : "habit-sessions"} aria-label={title}>
          {items.slice(0, shown).map((t, i) => {
            const r = row(t);
            const linkable = link?.(t);
            return (
              <li key={i} className={r.src ? "has-src" : undefined}>
                <button type="button" onClick={() => setOpen(t)}>
                  <span className="habit-session-title">{r.title}</span>
                  <span className="habit-session-meta">{r.meta}</span>
                  <SourceTag src={r.src} />
                </button>
                {r.src && (
                  <span className="entry-edit-slot">
                    {linkable && <IconAction kind="link" className="entry-edit" label={`Link ${r.title} with Apple Health`} onClick={() => setLinking(linkable)} />}
                    {r.edit && <EditEntry href={r.edit} label={`Edit ${r.title}`} />}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {items.length > shown && (
        <button type="button" className="text-button" onClick={() => setShown((n) => n + 20)}>
          Show more ({items.length - shown} left)
        </button>
      )}
      <DetailPanel detail={open ? detail(open) : null} onClose={() => setOpen(null)} />
      {link && <HealthLinkPanel log={linking} onClose={() => setLinking(null)} />}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Running, biking, swimming.

export type Place = "all" | "outdoor" | "indoor";
export const PLACES: { id: Place; label: string }[] = [
  { id: "all", label: "All" },
  { id: "outdoor", label: "Outdoor" },
  { id: "indoor", label: "Indoor" },
];
/** Indoors as the watch recorded it, or as picked when typed in (Treadmill run, Indoor cycling). */
const isIndoor = (o: Outing) => o.item.indoor ?? /-indoor$/.test(o.item.exerciseId);

/**
 * only: show just these blocks (tiles, overtime, distance, pace, hr, zones, bands, bests, list), so a page can give
 * each block its own period (his Dec 30 call on the Cardio page). placeAs: indoor/outdoor set from outside, with no
 * switch of its own.
 */
export function SportStats({ sport, logs, today: todayProp, range, only, placeAs }: { sport: Sport; logs: WorkoutLog[]; today: string; range: StatsRange; only?: string[]; placeAs?: Place }) {
  const today = useContext(BlockDay) ?? todayProp;
  const ctx = useContext(OnlyBlocks);
  const pickOnly = only ?? ctx;
  const show = (k: string) => !pickOnly || pickOnly.includes(k);
  // Dec 29 (his call): runs and rides can be seen all together, outdoors only or indoors only.
  const placed = sport === "run" || sport === "ride";
  const [place, setPlaceState] = useState<Place>("all");
  useEffect(() => {
    const k = getPick(`place-${sport}`);
    if (k === "outdoor" || k === "indoor") setPlaceState(k);
  }, [sport]);
  const setPlace = (p: Place) => {
    setPlaceState(p);
    setPick(`place-${sport}`, p);
  };
  const every = useMemo(() => outings(logs, sport), [logs, sport]);
  const shownPlace = placeAs ?? place;
  const all = useMemo(() => (!placed || shownPlace === "all" ? every : every.filter((o) => (shownPlace === "indoor") === isIndoor(o))), [every, shownPlace, placed]);
  useMarkDates(useMemo(() => all.map((o) => o.date).sort(), [all]));
  const placeSwitch = placed && every.length > 0 && !placeAs && (
    <div className="range-switch place-switch" role="group" aria-label="Indoor or outdoor">
      {PLACES.map((p) => (
        <button key={p.id} type="button" aria-pressed={place === p.id} onClick={() => setPlace(p.id)}>
          {p.label}
        </button>
      ))}
    </div>
  );
  const names = SPORT[sport];
  const span = useContext(DataSpan);
  const sure = useSureEmpty(!all.length);
  if (!all.length && !sure) return <InkLoader label="Adding it up" />;
  if (!all.length)
    return (
      <>
      {placeSwitch}
      <StatsEmpty how={`${cap(names.plural)} you log, and the ones Health Sync brings in from your Apple Watch, show up here with their distance, pace, heart rate and more.`} />
      </>
    );

  const w = windowFor(range, today, all[0].date);
  const since = sinceWords(span);
  const inW = all.filter((o) => o.date >= w.start && o.date <= w.end);
  const t = outingTotals(sport, inW);
  const before = w.prev ? outingTotals(sport, all.filter((o) => o.date >= w.prev!.start && o.date <= w.prev!.end)) : null;
  const buckets = bucketsFor(w, today);
  const per = bucketWord(buckets, w);
  const speed = sport === "ride";
  const paced = inW.filter((o) => o.pace > 0);
  const withHr = inW.filter((o) => o.hr > 0);
  const zoned = inW.filter((o) => o.zones);
  const rec = outingRecords(sport, all);
  const allTime = outingTotals(sport, all);

  const tiles: Tile[] = [
    { label: "Distance", value: distText(sport, t.distance) },
    { label: cap(names.plural), value: whole(t.count) },
    ...(t.minutes ? [{ label: "Time", value: timeTotal(t.minutes) }] : []),
    ...(t.pace ? [{ label: speed ? "Average speed" : "Average pace", value: paceText(sport, t.pace) }] : []),
    ...(t.hr ? [{ label: "Avg heart rate", value: `${t.hr} bpm` }] : []),
    ...(t.longest ? [{ label: `Longest ${names.noun}`, value: distText(sport, t.longest.distance), sub: dayDate(t.longest.date) }] : []),
    ...(t.climb >= 1 ? [{ label: "Climb", value: `${whole(t.climb)} ft` }] : []),
    ...(t.calories ? [{ label: "Active calories", value: `${whole(t.calories)} kcal` }] : []),
  ];

  const detailFor = (o: Outing): ChartDetail => {
    const i = o.item;
    const rows = [
      { label: "Type", value: getExercise(i.exerciseId)?.name ?? names.title },
      ...(o.distance ? [{ label: "Distance", value: distText(sport, o.distance) }] : []),
      ...(o.minutes ? [{ label: "Time", value: raceTime(o.minutes) }] : []),
      ...(o.pace ? [{ label: speed ? "Speed" : "Pace", value: paceText(sport, o.pace) }] : []),
      ...(o.hr ? [{ label: "Avg heart rate", value: `${o.hr} bpm` }] : []),
      ...(o.hrMax ? [{ label: "Max heart rate", value: `${o.hrMax} bpm` }] : []),
      ...(o.climb >= 1 ? [{ label: "Climb", value: `${whole(o.climb)} ft` }] : []),
      ...(o.calories ? [{ label: "Active calories", value: `${whole(o.calories)} kcal` }] : []),
      ...(i.cadence ? [{ label: "Cadence", value: `${whole(i.cadence)} ${sport === "ride" ? "rpm" : sport === "run" ? "spm" : ""}`.trim() }] : []),
      ...(i.powerAvg ? [{ label: "Avg power", value: `${whole(i.powerAvg)} W` }] : []),
      ...(i.strokeRate ? [{ label: "Stroke rate", value: `${one(i.strokeRate)} a min` }] : []),
      ...(i.swolf ? [{ label: "SWOLF", value: (i.swolf).toLocaleString("en-US") }] : []),
    ];
    // Dec 30 (his call): the zone split as bars, and a quiet word for what this one didn't record.
    const zoneTotal = o.zones ? o.zones.reduce((a, b) => a + b, 0) : 0;
    const bars = o.zones && zoneTotal ? o.zones.map((sec, k) => ({ label: `Zone ${k + 1}`, value: `${mmss(sec)} · ${Math.round((sec / zoneTotal) * 100)}%`, pct: (sec / zoneTotal) * 100 })) : undefined;
    const missing = [!o.pace && (speed ? "speed" : "pace"), o.climb < 1 && sport !== "swim" && "elevation", !bars && "heart rate zones"].filter(Boolean) as string[];
    const extras = watchExtras(i).filter((x) => !/^(Heart rate zones|Mile splits)/.test(x));
    if (extras.length) rows.push({ label: "Also recorded", value: extras.join(", ") });
    if (i.note) rows.push({ label: "Note", value: i.note });
    // Dec 31 (his call): the run, ride or swim's own quick note.
    if (o.logNote) rows.push({ label: "Your note", value: o.logNote });
    const splits = i.splits ?? [];
    const fastest = splits.length ? Math.min(...splits) : 0;
    return {
      title: `${dayDate(o.date)}: ${o.logName}`,
      rows,
      ...(bars ? { bars, barsTitle: "Heart rate zones" } : {}),
      ...(missing.length ? { note: `This ${names.noun} didn't record ${missing.join(" or ")}.` } : {}),
      ...(splits.length
        ? {
            listTitle: "Mile splits",
            items: splits.map((s, k) => ({ title: `Mile ${k + 1}: ${mmss(s)}`, meta: s === fastest && splits.length > 1 ? "Fastest mile" : undefined })),
          }
        : {}),
    };
  };

  // Dec 30 (his call): several runs together: totals, averages and zones, then each run to open.
  const summaryOf = (list: Outing[], title: string): ChartDetail => {
    // Dec 30 (his call): one session is that session, never an "average".
    if (list.length === 1) return { ...detailFor(list[0]), ownRows: true };
    const dist = list.reduce((a, o) => a + o.distance, 0);
    const timed = list.filter((o) => o.minutes);
    const paced = list.filter((o) => o.pace && o.distance);
    const pd = paced.reduce((a, o) => a + o.distance, 0);
    const avgPace = pd ? paced.reduce((a, o) => a + o.pace! * o.distance, 0) / pd : 0;
    const climbs = list.filter((o) => o.climb >= 1);
    const zoneSum = [0, 0, 0, 0, 0];
    for (const o of list) o.zones?.forEach((v, z) => (zoneSum[z] = (zoneSum[z] ?? 0) + v));
    const zt = zoneSum.reduce((a, b) => a + b, 0);
    const zc = Math.max(1, list.filter((o) => o.zones).length);
    return {
      title,
      ownRows: true,
      rows: [
        { label: cap(names.plural), value: (list.length).toLocaleString("en-US") },
        { label: "Total distance", value: distText(sport, dist) },
        ...(timed.length ? [{ label: "Average time", value: raceTime(timed.reduce((a, o) => a + o.minutes!, 0) / timed.length) }] : []),
        ...(avgPace ? [{ label: speed ? "Average speed" : "Average pace", value: paceText(sport, avgPace) }] : []),
        ...(climbs.length && sport !== "swim" ? [{ label: `Average climb a ${names.noun}`, value: `${whole(climbs.reduce((a, o) => a + o.climb, 0) / climbs.length)} ft` }] : []),
      ],
      ...(zt ? { barsTitle: "Heart rate zones, average", bars: zoneSum.map((v, z) => ({ label: `Zone ${z + 1}`, value: `${mmss(v / zc)} · ${Math.round((v / zt) * 100)}%`, pct: (v / zt) * 100 })) } : {}),
      listTitle: cap(names.plural),
      items: [...list].reverse().map((o) => ({ title: `${distText(sport, o.distance)}, ${dayDate(o.date)}`, meta: [o.minutes ? raceTime(o.minutes) : "", o.pace ? paceText(sport, o.pace) : "", o.hr ? `${o.hr} bpm` : ""].filter(Boolean).join(" · "), detail: detailFor(o) })),
    };
  };

  const distances = buckets.map((b) => (b.future ? null : inW.filter((o) => o.date >= b.start && o.date <= b.end).reduce((n, o) => n + o.distance, 0)));
  const busiest = distances.reduce<number>((k, v, i) => ((v ?? 0) > (distances[k] ?? 0) ? i : k), 0);

  return (
    <>
      {placeSwitch}
      {show("tiles") && <Tiles tiles={tiles} label={`${names.title} ${w.within}`} />}
      {show("tiles") && before && <Compare w={w} now={t.distance} before={before.distance} show={(v) => distText(sport, v)} what="distance" />}
      {show("overtime") && (
        <OverTime
          entries={all.map((o) => [o.date, o.distance] as [string, number])}
          today={today}
          what={`Distance (${distUnit(sport)})`}
          format={(v) => distText(sport, v)}
          axisFormat={(v) => (sport === "swim" ? whole(v) : String(v))}
          since={since}
          // Dec 30 (his call): switch the comparison between distance and pace (speed on a bike).
          alt={{
            label: speed ? "Speed" : "Pace",
            entries: all.filter((o) => o.pace).map((o) => [o.date, o.pace!] as [string, number]),
            what: speed ? "Speed (mph)" : `Pace (${sport === "swim" ? "/100 m" : "/mi"})`,
            format: (v) => paceText(sport, v),
            axisFormat: (v) => (speed ? one(v) : clock(v)),
            perDay: true,
            lowerBetter: !speed,
            since,
          }}
        />
      )}
      {show("distance") && inW.length === 0 && <PeriodEmpty within={w.within} range={range} />}

      {show("distance") && inW.length > 0 && (
        <TrendChart
          title={w.range === "all" ? "Distance, all time" : w.within.startsWith("the ") ? `Distance, ${w.within.slice(4)}` : `Distance ${w.within}`}
          summary={`${distText(sport, t.distance)} ${w.within} over ${plural(t.count, names.noun, names.plural)}. Most in one ${per}: ${distText(sport, distances[busiest] ?? 0)}, ${buckets[busiest].full}.`}
          kind="columns"
          points={buckets.map((b, k) => {
            const list = inW.filter((o) => o.date >= b.start && o.date <= b.end);
            return {
              key: b.start,
              label: b.label,
              fullLabel: b.full,
              value: distances[k] == null ? null : Math.round(distances[k]! * 100) / 100,
              // Dec 30 (his calls): the bar's totals and averages (or the one session itself), then each to open.
              detail: list.length ? summaryOf(list, b.full) : { title: b.full, ownRows: true, rows: [], empty: `No ${names.plural}.` },
            };
          })}
          format={(v) => distText(sport, v)}
          axisFormat={(v) => (sport === "swim" ? whole(v) : String(v))}
          columnLabel={cap(per)}
          valueLabel={`Distance (${distUnit(sport)})`}
        />
      )}

      {show("pace") && paced.length > 1 && (
        <TrendChart
          title={speed ? "Speed per ride" : `Pace per ${names.noun}`}
          summary={`Average ${speed ? "speed" : "pace"} ${w.within}: ${paceText(sport, t.pace)}.${rec.fastest ? ` Your best ever is ${paceText(sport, rec.fastest.pace)} on ${longDate(rec.fastest.date)}.` : ""}`}
          kind="dots"
          domain={[w.start, today]}
          points={paced.map((o) => ({ key: o.key, label: dayDate(o.date), fullLabel: `${longDate(o.date)}, ${distText(sport, o.distance)}`, date: o.date, value: o.pace, detail: detailFor(o) }))}
          format={(v) => paceText(sport, v)}
          axisFormat={(v) => (speed ? one(v) : clock(v))}
          invert={!speed}
          average={rollingAverage(paced.map((o) => o.pace), 5)}
          seriesLabel={`Each ${names.noun}`}
          averageLabel={`Last 5 ${names.plural}`}
          legendNote={speed ? "Higher is faster" : "Higher is faster"}
          columnLabel={cap(names.noun)}
          valueLabel={speed ? "Speed (mph)" : "Pace"}
        />
      )}

      {show("hr") && withHr.length > 1 && (
        <TrendChart
          title={`Heart rate per ${names.noun}`}
          summary={`Average heart rate ${w.within}: ${t.hr} bpm over ${plural(withHr.length, names.noun, names.plural)}.`}
          kind="dots"
          domain={[w.start, today]}
          zeroBased={false}
          wholeNumbers
          points={withHr.map((o) => ({ key: o.key, label: dayDate(o.date), fullLabel: `${longDate(o.date)}, ${distText(sport, o.distance)}`, date: o.date, value: o.hr, detail: detailFor(o) }))}
          format={(v) => `${whole(v)} bpm`}
          average={rollingAverage(withHr.map((o) => o.hr), 5)}
          seriesLabel={`Each ${names.noun}`}
          averageLabel={`Last 5 ${names.plural}`}
          columnLabel={cap(names.noun)}
          valueLabel="Avg heart rate (bpm)"
        />
      )}

      {show("zones") && zoned.length > 0 && (
        <Card title="Time in heart rate zones" id="habit-zones">
          {(() => {
            const totals = [0, 1, 2, 3, 4].map((k) => zoned.reduce((n, o) => n + (o.zones?.[k] ?? 0), 0));
            const sum = totals.reduce((a, b) => a + b, 0) || 1;
            return (
              <>
                <p className="stat-summary">
                  {hoursMinutes(sum / 60)} in zones over {plural(zoned.length, names.noun, names.plural)} {w.within}: {Math.round(((totals[0] + totals[1]) / sum) * 100)}% easy (zones 1 and
                  2), {Math.round(((totals[3] + totals[4]) / sum) * 100)}% hard (zones 4 and 5).
                </p>
                <Bars
                  caption="Time in each heart rate zone"
                  rows={totals.map((s, k) => ({
                    label: `Zone ${k + 1}`,
                    tag: HR_ZONES[k],
                    value: s,
                    shown: `${hoursMinutes(s / 60)} · ${Math.round((s / sum) * 100)}%`,
                    // Dec 30 (his call): a zone opens the sessions that spent time in it, each to open.
                    detail: {
                      title: `Zone ${k + 1} ${w.within}`,
                      ownRows: true,
                      rows: [
                        { label: "Time in zone", value: hoursMinutes(s / 60) },
                        { label: "Share of all zones", value: `${Math.round((s / sum) * 100)}%` },
                        { label: cap(names.plural), value: String(zoned.filter((o) => (o.zones?.[k] ?? 0) > 0).length) },
                      ],
                      listTitle: cap(names.plural),
                      items: zoned
                        .filter((o) => (o.zones?.[k] ?? 0) > 0)
                        .sort((a, b) => (b.zones![k] ?? 0) - (a.zones![k] ?? 0))
                        .map((o) => ({ title: `${distText(sport, o.distance)}, ${dayDate(o.date)}`, meta: `${mmss(o.zones![k])} in zone ${k + 1}${o.hr ? ` · ${o.hr} bpm avg` : ""}`, detail: detailFor(o) })),
                      empty: `No time in zone ${k + 1}.`,
                    },
                  }))}
                />
              </>
            );
          })()}
        </Card>
      )}

      {show("bands") && inW.some((o) => o.distance > 0) && (() => {
        // Dec 30 (his calls): sessions by distance for runs, rides and swims; each bar opens its runs, and his best
        // time for each distance comes with its date.
        const BANDS: Record<Sport, { label: string; tag?: string; min: number; max: number }[]> = {
          run: [
            { label: "Under 3 mi", min: 0, max: 3 },
            { label: "3 to 5 mi", tag: "5K", min: 3, max: 5 },
            { label: "5 to 9 mi", tag: "10K", min: 5, max: 9 },
            { label: "9 to 20 mi", tag: "Half", min: 9, max: 20 },
            { label: "20 mi and up", tag: "Marathon", min: 20, max: Infinity },
          ],
          ride: [
            { label: "Under 10 mi", min: 0, max: 10 },
            { label: "10 to 25 mi", min: 10, max: 25 },
            { label: "25 to 50 mi", min: 25, max: 50 },
            { label: "50 to 100 mi", min: 50, max: 100 },
            { label: "100 mi and up", tag: "Century", min: 100, max: Infinity },
          ],
          swim: [
            { label: "Under 500 m", min: 0, max: 500 },
            { label: "500 to 1,000 m", min: 500, max: 1000 },
            { label: "1,000 to 1,500 m", min: 1000, max: 1500 },
            { label: "1,500 to 2,500 m", min: 1500, max: 2500 },
            { label: "2,500 m and up", min: 2500, max: Infinity },
          ],
        };
        // Jan 1: each best time is a whole session in that distance range, so it is named by the range. "5K 42:00"
        // for a 4.9 mile run read as a 5K race time.
        const BESTS: Record<Sport, { label: string; min: number; max: number }[]> = {
          run: [
            { label: "3 to 5 mi", min: 3, max: 5 },
            { label: "5 to 9 mi", min: 5, max: 9 },
            { label: "9 to 20 mi", min: 9, max: 20 },
            { label: "20 mi and up", min: 20, max: Infinity },
          ],
          ride: [
            { label: "10 to 25 mi", min: 10, max: 25 },
            { label: "25 to 50 mi", min: 25, max: 50 },
            { label: "50 to 100 mi", min: 50, max: 100 },
            { label: "100 mi and up", min: 100, max: Infinity },
          ],
          swim: [
            { label: "500 to 1,000 m", min: 500, max: 1000 },
            { label: "1,000 to 1,500 m", min: 1000, max: 1500 },
            { label: "1,500 to 2,500 m", min: 1500, max: 2500 },
            { label: "2,500 m and up", min: 2500, max: Infinity },
          ],
        };
        const better = (a: Outing, b: Outing) => (speed ? a.pace! > b.pace! : a.pace! < b.pace!);
        return (
          <Card title={`${cap(names.plural)} by distance`} id="habit-bands">
            <Bars
              caption={`${cap(names.plural)} by distance`}
              rows={BANDS[sport]
                .map((b) => {
                  const list = inW.filter((o) => o.distance > 0 && o.distance >= b.min && o.distance < b.max);
                  const n = list.length;
                  return { label: b.label, tag: b.tag, value: n, shown: plural(n, names.noun, names.plural), detail: n === 1 ? detailFor(list[0]) : summaryOf(list, `${b.label} ${w.within}`) };
                })
                .filter((r) => r.value > 0)}
            />
            <BandBests
              rows={BESTS[sport]
                .map((b) => {
                  const fits = all.filter((o) => o.distance >= b.min && o.distance < b.max && o.pace && o.minutes);
                  if (!fits.length) return null;
                  const best = fits.reduce((x, o) => (better(o, x) ? o : x));
                  return { label: b.label, time: raceTime(best.minutes!), sub: `${distText(sport, best.distance)} at ${paceText(sport, best.pace!)}, ${mediumDate(best.date)}`, detail: detailFor(best) };
                })
                .filter((r): r is NonNullable<typeof r> => !!r)}
              since={since}
            />
          </Card>
        );
      })()}

      {show("bests") && (
      <Card title={`Your bests${since ? ` ${since}` : ""}`} id="habit-records">
        {/* Jan 2: until older years are loaded, these cover the loaded ones and say so. */}
        <p className="hint">
          {since ? `${cap(since)}: ` : "All time: "}
          {distText(sport, allTime.distance)} over {plural(allTime.count, names.noun, names.plural)}
          {since ? "" : ` since ${mediumDate(all[0].date)}`}.
        </p>
        <ul className="record-list">
          {rec.longest && (
            <li>
              <span>Longest {names.noun}</span>
              <strong>{distText(sport, rec.longest.distance)}</strong>
              <span className="hint-inline">{mediumDate(rec.longest.date)}</span>
            </li>
          )}
          {rec.fastest && (
            <li>
              <span>{speed ? "Fastest ride" : "Best pace"}</span>
              <strong>{paceText(sport, rec.fastest.pace)}</strong>
              <span className="hint-inline">
                {distText(sport, rec.fastest.distance)}, {mediumDate(rec.fastest.date)}
              </span>
            </li>
          )}
          {rec.mile && (
            <li>
              <span>Fastest mile</span>
              <strong>{mmss(rec.mile.seconds)}</strong>
              <span className="hint-inline">{mediumDate(rec.mile.date)}</span>
            </li>
          )}
          {rec.longestTime && rec.longestTime.minutes > 0 && (
            <li>
              <span>Longest time</span>
              <strong>{raceTime(rec.longestTime.minutes)}</strong>
              <span className="hint-inline">{mediumDate(rec.longestTime.date)}</span>
            </li>
          )}
          {rec.mostClimb && rec.mostClimb.climb >= 1 && (
            <li>
              <span>Most climb</span>
              <strong>{whole(rec.mostClimb.climb)} ft</strong>
              <span className="hint-inline">{mediumDate(rec.mostClimb.date)}</span>
            </li>
          )}
          {rec.bestWeek && rec.bestWeek[1] > 0 && (
            <li>
              <span>Biggest week</span>
              <strong>{distText(sport, rec.bestWeek[1])}</strong>
              <span className="hint-inline">week of {mediumDate(rec.bestWeek[0])}</span>
            </li>
          )}
          {rec.bestMonth && rec.bestMonth[1] > 0 && (
            <li>
              <span>Biggest month</span>
              <strong>{distText(sport, rec.bestMonth[1])}</strong>
              <span className="hint-inline">{fromISO(`${rec.bestMonth[0]}-01`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
            </li>
          )}
        </ul>
      </Card>
      )}

      {show("list") && (
      <Card title={`Your ${names.plural} ${w.within}`} id="habit-list">
        <SessionList
          items={[...inW].reverse()}
          title={`${cap(names.plural)} ${w.within}, newest first`}
          empty={`No ${names.plural} ${w.within}.`}
          row={(o) => {
            const src = o.src;
            return {
              title: `${o.distance ? distText(sport, o.distance) : names.title}, ${dayDate(o.date)}`,
              meta: [o.minutes ? raceTime(o.minutes) : "", o.pace ? paceText(sport, o.pace) : "", o.hr ? `${o.hr} bpm` : "", o.climb >= 1 ? `${whole(o.climb)} ft climb` : ""].filter(Boolean).join(" · "),
              src,
              edit: src && src !== "health" ? editHref(o.date, "cardio", `w-${o.logId}`) : undefined,
            };
          }}
          detail={detailFor}
          link={(o) => (o.src && o.src !== "health" ? logs.find((l) => l.id === o.logId) : undefined)}
        />
      </Card>
      )}

      {show("compare") && every.length > 1 && <CompareSessions sport={sport} list={all} names={names} speed={speed} detail={detailFor} since={since} />}
    </>
  );
}

/**
 * Dec 30 (his call): pick any number of runs (or rides, or swims) and see them side by side, with bars for the
 * measure he picks. Only sessions of this one sport. The picks stay until a browser refresh.
 */
function CompareSessions({ sport, list, names, speed, detail, since }: { sport: "run" | "ride" | "swim"; list: Outing[]; names: { noun: string; plural: string; title: string }; speed: boolean; detail: (o: Outing) => ChartDetail; since?: string }) {
  // Dec 30 (his calls): add sessions with the date picker (days with one are marked), any number of them, shown in
  // the same dotted chart as the rest of the page. Picks stay until a browser refresh.
  const [scope] = useState(pickScope);
  const [kept, setKept] = useKept<string>(`cmp:${scope}:${sport}`, "");
  const [metric, setMetric] = useKept<string>(`cmp:${scope}:${sport}:m`, "distance");
  const [day, setDay] = useState<string | null>(null);
  const picked = new Set(kept ? kept.split("~") : []);
  const chosen = list.filter((o) => picked.has(o.key)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const set = (next: Set<string>) => setKept([...next].join("~"));
  const add = (k: string) => set(new Set([...picked, k]));
  const remove = (k: string) => {
    const next = new Set(picked);
    next.delete(k);
    set(next);
  };
  const marked = new Set(list.map((o) => o.date));
  const onDay = day ? list.filter((o) => o.date === day) : [];
  const pick = (d: string) => {
    const that = list.filter((o) => o.date === d);
    if (that.length === 1) {
      add(that[0].key);
      setDay(null);
    } else setDay(d);
  };
  const METRICS = [
    { id: "distance", label: "Distance", of: (o: Outing) => o.distance, show: (v: number) => distText(sport, v), high: true },
    { id: "time", label: "Time", of: (o: Outing) => o.minutes, show: (v: number) => raceTime(v), high: true },
    { id: "pace", label: speed ? "Speed" : "Pace", of: (o: Outing) => o.pace, show: (v: number) => paceText(sport, v), high: speed },
    { id: "hr", label: "Heart rate", of: (o: Outing) => o.hr, show: (v: number) => `${v} bpm`, high: false },
    ...(sport !== "swim" ? [{ id: "climb", label: "Climb", of: (o: Outing) => o.climb, show: (v: number) => `${whole(v)} ft`, high: true }] : []),
  ];
  const m = METRICS.find((x) => x.id === metric) ?? METRICS[0];
  const vals = chosen.map((o) => m.of(o)).filter((v) => v > 0);
  const best = vals.length ? (m.high ? Math.max(...vals) : Math.min(...vals)) : null;
  const bestOne = best != null ? chosen.find((o) => m.of(o) === best) : undefined;
  const short = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const today = list.length ? list.reduce((a, o) => (o.date > a ? o.date : a), list[0].date) : "";
  const last = chosen[chosen.length - 1]?.date ?? today;
  return (
    <section className="card stat-card compare-card" aria-labelledby={`cmp-${sport}`}>
      <div className="cmp-head">
        <h2 id={`cmp-${sport}`}>Compare {names.plural}{since ? ` ${since}` : ""}</h2>
        <PeriodCal mode="day" value={last || today} max={todayISO()} onPick={pick} label={`Add a ${names.noun}`} name={`Add a ${names.noun} to compare`} marked={marked} selected={new Set(chosen.map((o) => o.date))} />
      </div>
      {day && onDay.length > 1 && (
        <div className="cmp-which" role="group" aria-label={`${names.plural} on ${short(day)}`}>
          <span>{cap(names.plural)} on {short(day)}:</span>
          {onDay.map((o) => (
            <button key={o.key} type="button" className="quick-chip" onClick={() => { add(o.key); setDay(null); }} disabled={picked.has(o.key)}>
              {o.distance ? distText(sport, o.distance) : o.logName}
              {o.minutes ? `, ${raceTime(o.minutes)}` : ""}
            </button>
          ))}
        </div>
      )}
      {chosen.length === 0 ? (
        <p className="hint">Pick days in the calendar to add {names.plural}. Days with a {names.noun} have a dot.</p>
      ) : (
        <>
          <ul className="cmp-chips" aria-label={`${cap(names.plural)} being compared`}>
            {chosen.map((o) => (
              <li key={o.key}>
                <span>{short(o.date)}{o.distance ? ` · ${distText(sport, o.distance)}` : ""}</span>
                <button type="button" onClick={() => remove(o.key)} aria-label={`Take out ${short(o.date)}`}>
                  ×
                </button>
              </li>
            ))}
            <li>
              <button type="button" className="link-button" onClick={() => setKept("")}>
                Clear all
              </button>
            </li>
          </ul>
          <div className="range-switch cmp-metric" role="group" aria-label="Compare by">
            {METRICS.map((x) => (
              <button key={x.id} type="button" aria-pressed={x.id === m.id} onClick={() => setMetric(x.id)}>
                {x.label}
              </button>
            ))}
          </div>
          <TrendChart
            plain
            title={m.label}
            summary={bestOne && chosen.length > 1 ? `Best ${m.label.toLowerCase()}: ${m.show(best!)} on ${longDate(bestOne.date)}.` : `${chosen.length} ${chosen.length === 1 ? names.noun : names.plural} picked.`}
            kind="columns"
            points={chosen.map((o) => ({ key: o.key, label: short(o.date), fullLabel: longDate(o.date), value: m.of(o) || null, detail: detail(o) }))}
            format={m.show}
            axisFormat={(v) => (m.id === "pace" && !speed ? clock(v) : m.id === "time" ? raceTime(v) : String(Math.round(v * 10) / 10))}
            columnLabel={cap(names.noun)}
            valueLabel={m.label}
          />
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Workouts of every kind.

export function WorkoutStats({ logs, today: todayProp, range }: { logs: WorkoutLog[]; today: string; range: StatsRange }) {
  const today = useContext(BlockDay) ?? todayProp;
  const sorted = useMemo(() => [...logs].sort((a, b) => a.date.localeCompare(b.date)), [logs]);
  useMarkDates(useMemo(() => sorted.map((l) => l.date), [sorted]));
  const span = useContext(DataSpan);
  const sure = useSureEmpty(!sorted.length);
  if (!sorted.length && !sure) return <InkLoader label="Adding it up" />;
  if (!sorted.length)
    return (
      <StatsEmpty how="Log a workout from Log a goal, or let Health Sync bring them in from your Apple Watch, and your numbers show up here." />
    );
  const w = windowFor(range, today, sorted[0].date);
  const inW = sorted.filter((l) => l.date >= w.start && l.date <= w.end);
  const t = workoutTotals(inW);
  const before = w.prev ? workoutTotals(sorted.filter((l) => l.date >= w.prev!.start && l.date <= w.prev!.end)) : null;
  const allDays = new Set(sorted.map((l) => l.date));
  const st = streaks(allDays, today);
  const older = streakNeeds(span, allDays, today, st.current);
  if (older)
    return (
      <>
        <NeedOlder day={older} />
        <InkLoader label="Adding it up" />
      </>
    );
  const since = sinceWords(span);
  const weeks = Math.max(1, w.days / 7);
  const buckets = bucketsFor(w, today);
  const per = bucketWord(buckets, w);

  const kinds = new Map<string, { n: number; min: number }>();
  for (const l of inW) {
    const k = workoutKind(l);
    const v = kinds.get(k) ?? { n: 0, min: 0 };
    v.n++;
    v.min += workoutMinutes(l) ?? 0;
    kinds.set(k, v);
  }
  const perWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const l of inW) perWeekday[fromISO(l.date).getDay()]++;

  const detailFor = (l: WorkoutLog): ChartDetail => {
    const m = workoutMinutes(l);
    const cal = workoutCalories(l);
    const hr = l.items.find((i) => i.hrAvg)?.hrAvg;
    return {
      title: `${dayDate(l.date)}: ${l.name}`,
      rows: [
        { label: "Kind", value: workoutKind(l) },
        ...(m ? [{ label: "Time", value: hoursMinutes(m) }] : []),
        ...(cal ? [{ label: "Active calories", value: `${whole(cal)} kcal` }] : []),
        ...(hr ? [{ label: "Avg heart rate", value: `${hr} bpm` }] : []),
        // Dec 31 (his call): the workout's quick note.
        ...(l.note ? [{ label: "Your note", value: l.note }] : []),
      ],
      listTitle: "What you did",
      // Dec 31 (his call): each set reads on its own with its effort out of 10, like "45 lb × 12, effort 8/10".
      items: l.items.map((i) => {
        const list = setsOf(i);
        if (list.length && !getExercise(i.exerciseId)?.sport)
          return {
            title: getExercise(i.exerciseId)?.name ?? i.exerciseId,
            meta: list.map((x) => `${x.weight ? `${x.weight} lb × ` : ""}${x.reps ? `${x.reps}` : x.seconds ? `${x.seconds} s` : ""}${x.effort ? `, effort ${x.effort}/10` : ""}`).join(" · "),
          };
        return { title: describeItem(i), meta: cardioExtras(i).join(" · ") || undefined };
      }),
    };
  };

  return (
    <>
      <Part k="tiles">
      <Tiles
        label={`Workouts ${w.within}`}
        tiles={[
          { label: "Workouts", value: whole(t.count) },
          { label: "Active days", value: whole(t.days), sub: `of ${plural(w.days, "day")}` },
          ...(t.minutes ? [{ label: "Time", value: timeTotal(t.minutes) }] : []),
          ...(t.calories ? [{ label: "Active calories", value: `${whole(t.calories)} kcal` }] : []),
          ...(w.range !== "week" ? [{ label: "Per week", value: one(t.count / weeks), sub: "workouts on average" }] : []),
          { label: "Streak", value: plural(st.current, "day"), sub: `Best ${plural(st.best, "day")}${since ? ` ${since}` : ""}` },
        ]}
      />
      </Part>
      <Part k="overtime">
      <OverTime entries={sorted.map((l) => [l.date, 1] as [string, number])} today={today} what="Workouts" format={(v) => plural(Math.round(v * 10) / 10, "workout")} axisFormat={(v) => String(v)} since={since} />
      </Part>
      <Part k="tiles">
      {before && <Compare w={w} now={t.count} before={before.count} show={(v) => plural(v, "workout")} what="workouts" />}
      </Part>
      <Part k="chart">
      {inW.length === 0 && <PeriodEmpty within={w.within} range={range} />}

      {inW.length > 0 && (
        <TrendChart
          title="Workouts"
          summary={`${plural(t.count, "workout")} ${w.within} on ${plural(t.days, "day")}${t.minutes ? `, ${hoursMinutes(t.minutes)} in all` : ""}.`}
          kind="columns"
          wholeNumbers
          points={buckets.map((b) => {
            const list = inW.filter((l) => l.date >= b.start && l.date <= b.end);
            const min = list.reduce((n, l) => n + (workoutMinutes(l) ?? 0), 0);
            return {
              key: b.start,
              label: b.label,
              fullLabel: b.full,
              value: b.future ? null : list.length,
              detail: {
                rows: min ? [{ label: "Time", value: hoursMinutes(min) }] : [],
                listTitle: "Workouts",
                items: list.map((l) => ({ title: l.name, meta: [dayDate(l.date), workoutMinutes(l) ? hoursMinutes(workoutMinutes(l)!) : ""].filter(Boolean).join(" · "), detail: detailFor(l) })),
                empty: "No workouts.",
              },
            };
          })}
          format={(v) => plural(v, "workout")}
          axisFormat={whole}
          columnLabel={cap(per)}
          valueLabel="Workouts"
        />
      )}
      </Part>

      <Part k="kinds">
      {kinds.size > 0 && (
        <Card title="What you did" id="habit-kinds">
          <Bars
            caption={`Workouts by kind ${w.within}`}
            rows={[...kinds]
              .sort((a, b) => b[1].n - a[1].n)
              .map(([k, v]) => ({ label: k, tag: v.min ? timeTotal(v.min) : undefined, value: v.n, shown: whole(v.n) }))}
          />
        </Card>
      )}
      </Part>

      <Part k="weekdays">
      {inW.length > 2 && (
        <Card title="Busiest days of the week" id="habit-weekdays">
          <Bars caption={`Workouts by weekday ${w.within}`} rows={WEEKDAYS.map((d, k) => ({ label: d, value: perWeekday[k], shown: whole(perWeekday[k]) }))} />
        </Card>
      )}
      </Part>

      <Part k="list">
      <Card title={`Your workouts ${w.within}`} id="habit-list">
        <SessionList
          items={[...inW].reverse()}
          title={`Workouts ${w.within}, newest first`}
          empty={`No workouts ${w.within}.`}
          row={(l) => {
            const src = logSource(l);
            return {
              title: `${l.name}, ${dayDate(l.date)}`,
              meta: [workoutKind(l), workoutMinutes(l) ? hoursMinutes(workoutMinutes(l)!) : "", workoutCalories(l) ? `${whole(workoutCalories(l))} kcal` : ""].filter(Boolean).join(" · "),
              src,
              edit: src && src !== "health" ? editHref(l.date, "strength", `w-${l.id}`) : undefined,
            };
          }}
          detail={detailFor}
          link={(l) => (logSource(l) !== "health" ? l : undefined)}
        />
      </Card>
      </Part>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Numbers per day: steps, protein, water, meditation.

/** One Apple Health daily metric as date -> value. */
function healthByDay(rows: HealthRows | null, metric: string) {
  const m = new Map<string, number>();
  for (const r of rows?.daily ?? []) {
    if (r.metric !== metric || !r.date) continue;
    const v = Number(r.value);
    if (Number.isFinite(v)) m.set(r.date, (m.get(r.date) ?? 0) + v);
  }
  return m;
}

/** Calories, protein, carbs and fat from Apple Health in a range: the total and the average over days with food logged. */
function nutrientTiles(rows: HealthRows | null, from: string, to: string): Tile[] {
  const kcal = [...healthByDay(rows, "dietary_energy")].filter(([d, v]) => d >= from && d <= to && v > 0);
  if (!kcal.length) return [];
  const days = kcal.length;
  const sumOf = (metric: string) => [...healthByDay(rows, metric)].filter(([d]) => d >= from && d <= to).reduce((s, [, v]) => s + v, 0);
  const totalKcal = kcal.reduce((s, [, v]) => s + v, 0);
  const sub = `${whole(totalKcal / days)} kcal a day over ${plural(days, "day")} logged`;
  const grams = (label: string, metric: string) => {
    const g = sumOf(metric);
    return { label, value: `${whole(g)} g`, sub: `${whole(g / days)} g a day` };
  };
  return [{ label: "Calories eaten", value: `${whole(totalKcal)} kcal`, sub }, grams("Protein", "protein"), grams("Carbs", "carbs"), grams("Fat", "fat")];
}

const healthSum = (rows: HealthRows | null, metric: string, from: string, to: string) => {
  if (!rows) return null;
  let n = 0;
  let any = false;
  for (const r of rows.daily) {
    if (r.metric !== metric || !r.date || r.date < from || r.date > to) continue;
    const v = Number(r.value);
    if (Number.isFinite(v)) {
      n += v;
      any = true;
    }
  }
  return any ? n : null;
};

export function AmountStats({
  category,
  checkIns,
  mins,
  health,
  today: todayProp,
  range,
  limits,
}: {
  category: Category;
  checkIns: CheckIn[];
  mins: Minimums;
  health: HealthRows | null;
  today: string;
  range: StatsRange;
  /** Nutrition page (demo): today's carb and fat limits, for their own trend charts under protein's. */
  limits?: { carbs: number | null; fat: number | null };
}) {
  const today = useContext(BlockDay) ?? todayProp;
  const a = amountOf(category)!;
  const words = amountWords(a);
  const min = minimumFor(category, mins);
  const nutrients = a.kind === "protein";
  const values = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of checkIns) if (r.categoryId === category.id && typeof r.value === "number" && r.value > 0) m.set(r.date, r.value);
    // Nutrients: Apple Health's protein for a day (from MyFitnessPal or any app that writes to Health) wins over grams typed on Home.
    if (nutrients && health)
      for (const [d, v] of healthByDay(health, "protein")) if (v > 0) m.set(d, Math.round(v));
    return m;
  }, [checkIns, category.id, nutrients, health]);
  const dates = [...values.keys()].sort();
  useMarkDates(dates.filter((d) => (values.get(d) ?? 0) > 0));
  // Dec 31 (his call): where each day's number came from, for the list at the bottom (demo only for now).
  const healthProtein = useMemo(() => (nutrients ? healthByDay(health, "protein") : new Map<string, number>()), [nutrients, health]);
  const sourceOf = (d: string): EntrySource => {
    const typed = checkIns.find((r) => r.categoryId === category.id && r.date === d && (r.value ?? 0) > 0);
    if (nutrients) {
      const fromHealth = (healthProtein.get(d) ?? 0) > 0;
      return typed && fromHealth ? "both" : fromHealth ? "health" : "manual";
    }
    return typed?.src ?? "manual";
  };
  const name = a.kind === "steps" ? "steps" : categoryName(category.name).toLowerCase();
  const span = useContext(DataSpan);
  const kcalDays = nutrients && health ? healthByDay(health, "dietary_energy") : new Map<string, number>();
  const sure = useSureEmpty(!dates.length && !kcalDays.size);
  if (nutrients && !health) return <InkLoader label="Loading your nutrients" />;
  if (!dates.length && !kcalDays.size && !sure) return <InkLoader label="Adding it up" />;
  if (!dates.length && !kcalDays.size)
    return (
      <StatsEmpty
        how={
          a.kind === "steps"
            ? "Your daily steps show up here once Health Sync sends them from your iPhone, or once you log them."
            : nutrients
              ? "Log food in MyFitnessPal (or any app that writes to Apple Health), then open Health Sync on your iPhone. Your calories, protein, carbs and fat show up here."
              : `Log ${name} from Log a goal and your totals, averages and best days show up here.`
        }
      />
    );
  const firstDate = [...dates, ...kcalDays.keys()].sort()[0];

  const w = windowFor(range, today, firstDate);
  const t = amountTotals(values, w.start, w.end, min);
  const before = w.prev ? amountTotals(values, w.prev.start, w.prev.end, min) : null;
  const metDays = new Set([...values].filter(([, v]) => v >= min).map(([d]) => d));
  const st = streaks(metDays, today);
  const older = streakNeeds(span, metDays, today, st.current);
  if (older)
    return (
      <>
        <NeedOlder day={older} />
        <InkLoader label="Adding it up" />
      </>
    );
  const since = sinceWords(span);
  const buckets = bucketsFor(w, today);
  const daily = buckets[0] && buckets[0].start === buckets[0].end;
  const per = bucketWord(buckets, w);
  const points = buckets.map((b) => {
    const s = amountTotals(values, b.start, b.end, min);
    const value = b.future ? null : daily ? s.total : s.logged ? Math.round(s.average) : 0;
    return {
      key: b.start,
      label: b.label,
      fullLabel: daily ? b.full : `${b.full}, average a day`,
      value,
      detail: daily
        ? { rows: [{ label: "Minimum", value: words.show(min) }, { label: "Reached it", value: s.atMin ? "Yes" : "No" }] }
        : {
            rows: [
              { label: "Total", value: words.total(s.total) },
              { label: "Days logged", value: whole(s.logged) },
              { label: "Days at your minimum", value: whole(s.atMin) },
              ...(s.best ? [{ label: "Best day", value: `${words.show(s.best.value)}, ${dayDate(s.best.date)}` }] : []),
            ],
          },
    };
  });
  const wd = byWeekday(values, w.start, w.end, "average");
  const top = [...values].filter(([d]) => d >= w.start && d <= w.end).sort((x, y) => y[1] - x[1]).slice(0, 5);
  const walk = a.kind === "steps" ? healthSum(health, "walk_run_distance", w.start, w.end) : null;
  const flights = a.kind === "steps" ? healthSum(health, "flights_climbed", w.start, w.end) : null;
  const best = dates.length ? amountTotals(values, dates[0], today, min).best : null;
  const food = nutrients ? nutrientTiles(health, w.start, w.end) : [];

  return (
    <>
      <Part k="tiles">
      {food.length > 0 && <Tiles label={`Nutrients from Apple Health ${w.within}`} tiles={food} />}
      {nutrients && !food.length && <p className="hint">No calories from Apple Health {w.within}. Log food in MyFitnessPal, then open Health Sync on your iPhone.</p>}
      <Tiles
        label={`${cap(name)} ${w.within}`}
        tiles={[
          // Jan 1: on Nutrition the Protein tile above already gives the total and the amount a day.
          ...(food.length ? [] : [
            { label: "Total", value: words.total(t.total) },
            { label: `Daily average ${words.what}`, value: words.show(t.average), sub: `over ${plural(t.logged, "day")} logged` },
          ]),
          // Jan 1 (second look): on Nutrition these are about protein, so they say so. Jan 1 (last list): out of the days
          // with a number, the same rule as the charts.
          { label: food.length ? "Days at your protein minimum" : "Days at your minimum", value: `${whole(t.atMin)} of ${whole(t.logged)}`, sub: `Days logged · minimum ${words.show(min)} a day` },
          ...(t.best ? [{ label: food.length ? "Best protein day" : "Best day", value: words.show(t.best.value), sub: dayDate(t.best.date) }] : []),
          { label: food.length ? "Protein streak at minimum" : "Streak at minimum", value: plural(st.current, "day"), sub: `Best ${plural(st.best, "day")}${since ? ` ${since}` : ""}` },
          ...(walk != null ? [{ label: "Walking and running", value: `${one(walk / 1609.344)} mi` }] : []),
          ...(flights != null ? [{ label: "Flights climbed", value: whole(flights) }] : []),
        ]}
      />
      {before && <Compare w={w} now={t.total} before={before.total} show={words.total} what={food.length ? "total protein" : `total ${words.noun}`} />}
      </Part>
      <Part k="overtime">
      {nutrients && kcalDays.size > 0 ? (
        <OverTime entries={[...kcalDays].filter(([, v]) => v > 0)} today={today} what="Calories, average a day" format={(v) => `${whole(v)} kcal`} axisFormat={(v) => whole(v)} perDay since={since} />
      ) : (
        <OverTime entries={[...values]} today={today} what={`${cap(words.noun)}, average a day`} format={words.show} axisFormat={words.axis} perDay since={since} />
      )}
      </Part>
      <Part k="chart">
      {t.logged === 0 && <PeriodEmpty within={w.within} range={range} />}

      {t.logged > 0 && (
        <TrendChart
          title={daily ? cap(words.noun) : `Daily average ${words.what}`}
          summary={`${words.total(t.total)} ${w.within}, ${words.show(t.average)} a day on average. You reached your minimum of ${words.show(min)} on ${plural(t.atMin, "day")}.`}
          kind="columns"
          points={points}
          average={points.map((p) => (p.value == null ? null : min))}
          seriesLabel={daily ? cap(words.noun) : "Daily average"}
          averageLabel="Your daily minimum"
          format={words.show}
          axisFormat={words.axis}
          columnLabel={daily ? "Day" : cap(per)}
          valueLabel={cap(words.noun)}
          figures={daily ? undefined : monthFigures(buckets.map((b) => amountTotals(values, b.start, b.end, min)).map((x) => (x.logged ? { day: x.average, total: x.total } : null)))}
        />
      )}
      </Part>

      {nutrients && limits && (
        <>
          <Part k="carbs">
            <MacroTrend health={health} metric="carbs" limit={limits.carbs} today={today} range={range} />
          </Part>
          <Part k="fat">
            <MacroTrend health={health} metric="fat" limit={limits.fat} today={today} range={range} />
          </Part>
        </>
      )}

      <Part k="weekdays">
      {/* Jan 1: shown from the first logged day; with none, the block says nothing was logged. */}
      {t.logged > 0 && (
        <Card title="By day of the week" id="habit-weekdays">
          <p className="stat-summary">Your average on each day of the week, {w.within}.</p>
          <Bars caption={`Average ${words.noun} by weekday`} rows={WEEKDAYS.map((d, k) => ({ label: d, value: wd[k], shown: wd[k] ? words.show(Math.round(wd[k] * 10) / 10) : "None" }))} />
        </Card>
      )}
      </Part>

      <Part k="best">
      {top.length > 0 && (
        <Card title={`Best days by ${words.what} ${w.within}`} id="habit-best">
          <ul className="record-list">
            {top.map(([d, v]) => (
              <li key={d}>
                <span>{dayDate(d)}</span>
                <strong>{words.show(v)}</strong>
                {best && best.date === d && <span className="hint-inline">Best ever</span>}
              </li>
            ))}
          </ul>
          {best && !top.some(([d]) => d === best.date) && (
            <p className="hint">
              Best day ever: {words.show(best.value)} on {longDate(best.date)}.
            </p>
          )}
        </Card>
      )}
      </Part>

      <Part k="list">
      <Card title={`Every day ${w.within}`} id="habit-list">
        <SessionList
          items={[...values].filter(([d]) => d >= w.start && d <= w.end).sort((x, y) => y[0].localeCompare(x[0]))}
          title={`${cap(words.noun)} each day ${w.within}, newest first`}
          empty={`Nothing logged ${w.within}.`}
          row={([d, v]) => {
            const src = sourceOf(d);
            return {
              title: `${words.show(v)}, ${dayDate(d)}`,
              meta: v >= min ? "Reached your minimum" : `${words.show(min - v)} under your minimum`,
              src,
              edit: src && src !== "health" ? editHref(d, nutrients ? "meal" : "daily", `c-${category.id}`) : undefined,
            };
          }}
          detail={([d, v]) => ({
            title: longDate(d),
            rows: [
              { label: cap(words.noun), value: words.show(v) },
              { label: "Your minimum", value: words.show(min) },
              { label: "Reached it", value: v >= min ? "Yes" : "No" },
            ],
          })}
        />
      </Card>
      </Part>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Yes-or-no days: home-cooked days and anything else.

export function DayStats({ category, checkIns, today: todayProp, range }: { category: Category; checkIns: CheckIn[]; today: string; range: StatsRange }) {
  const today = useContext(BlockDay) ?? todayProp;
  const done = useMemo(() => new Set(checkIns.filter((r) => r.categoryId === category.id && r.done).map((r) => r.date)), [checkIns, category.id]);
  const dates = [...done].sort();
  useMarkDates(dates);
  const cooking = /cook/i.test(category.name);
  const noun = cooking ? "home-cooked day" : `day of ${category.name}`;
  const nouns = cooking ? "home-cooked days" : `days of ${category.name}`;
  const span = useContext(DataSpan);
  const sure = useSureEmpty(!dates.length);
  if (!dates.length && !sure) return <InkLoader label="Adding it up" />;
  if (!dates.length)
    return (
      <StatsEmpty how={`Mark ${category.name} done in Log a goal and your days, streaks and favorite days of the week show up here.`} />
    );
  const w = windowFor(range, today, dates[0]);
  const inW = dates.filter((d) => d >= w.start && d <= w.end);
  const before = w.prev ? dates.filter((d) => d >= w.prev!.start && d <= w.prev!.end).length : 0;
  const st = streaks(done, today);
  const older = streakNeeds(span, done, today, st.current);
  if (older)
    return (
      <>
        <NeedOlder day={older} />
        <InkLoader label="Adding it up" />
      </>
    );
  const since = sinceWords(span);
  const buckets = bucketsFor(w, today, true);
  const per = bucketWord(buckets, w);
  const wd = byWeekday(
    inW.map((d) => [d, 1] as [string, number]),
    w.start,
    w.end,
    "count",
  );

  return (
    <>
      <Part k="tiles">
      <Tiles
        label={`${category.name} ${w.within}`}
        tiles={[
          { label: cap(nouns.replace(` of ${category.name}`, "")), value: whole(inW.length), sub: `of ${plural(w.days, "day")}` },
          { label: "Share of days", value: `${Math.round((inW.length / w.days) * 100)}%` },
          { label: "Streak", value: plural(st.current, "day"), sub: `Best ${plural(st.best, "day")}${since ? ` ${since}` : ""}` },
          { label: since ? "Total" : "All time", value: whole(dates.length), sub: `since ${mediumDate(dates[0])}` },
        ]}
      />
      {w.prev && <Compare w={w} now={inW.length} before={before} show={(v) => plural(v, "day")} what={nouns} />}
      </Part>
      <Part k="overtime">
      <OverTime entries={dates.map((d) => [d, 1] as [string, number])} today={today} what="Days" format={(v) => plural(v, "day")} axisFormat={(v) => String(v)} since={since} />
      </Part>
      <Part k="chart">
      <TrendChart
        title={cap(nouns)}
        summary={`${plural(inW.length, noun, nouns)} ${w.within}.`}
        kind="columns"
        wholeNumbers
        points={buckets.map((b) => {
          const list = inW.filter((d) => d >= b.start && d <= b.end);
          return {
            key: b.start,
            label: b.label,
            fullLabel: b.full,
            value: b.future ? null : list.length,
            detail: { listTitle: "Days", items: list.map((d) => ({ title: dayDate(d) })), empty: "None." },
          };
        })}
        format={(v) => plural(v, "day")}
        axisFormat={whole}
        columnLabel={cap(per)}
        valueLabel="Days"
      />
      </Part>
      <Part k="weekdays">
      {inW.length > 2 && (
        <Card title="By day of the week" id="habit-weekdays">
          <Bars caption={`${cap(nouns)} by weekday`} rows={WEEKDAYS.map((d, k) => ({ label: d, value: wd[k], shown: whole(wd[k]) }))} />
        </Card>
      )}
      </Part>
    </>
  );
}

/**
 * Dec 31 (his call): "In nutrition, along with protein, I also want to see carb and fat trend." The same chart as
 * protein's, in the macro's own colour (carbs purple, fat yellow). Carbs and fat are limits: the dashed line is the
 * daily limit, and a day over it counts as over, never as a win (no red, as everywhere).
 */
const MACRO = {
  carbs: { name: "Carbs", color: "#7c5cff" },
  fat: { name: "Fat", color: "#e6b400" },
} as const;
export function MacroTrend({ health, metric, limit, today: todayProp, range }: { health: HealthRows | null; metric: "carbs" | "fat"; limit: number | null; today: string; range: StatsRange }) {
  const today = useContext(BlockDay) ?? todayProp;
  const id = `macro-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const m = MACRO[metric];
  const values = useMemo(() => {
    const out = new Map<string, number>();
    for (const [d, v] of healthByDay(health, metric)) if (v > 0) out.set(d, Math.round(v));
    return out;
  }, [health, metric]);
  if (!health) return <InkLoader label="Loading your nutrients" />;
  const dates = [...values.keys()].sort();
  if (!dates.length) return <StatsEmpty how={`Log food in MyFitnessPal (or any app that writes to Apple Health), then open Health Sync on your iPhone. Your ${m.name.toLowerCase()} shows up here.`} />;
  const w = windowFor(range, today, dates[0]);
  const inW = [...values].filter(([d]) => d >= w.start && d <= w.end);
  if (!inW.length) return <PeriodEmpty within={w.within} range={range} />;
  const show = (v: number) => `${whole(v)} g`;
  const total = inW.reduce((a, [, v]) => a + v, 0);
  const avg = inW.length ? total / inW.length : 0;
  const over = limit ? inW.filter(([, v]) => v > limit).length : 0;
  const buckets = bucketsFor(w, today);
  const daily = buckets[0] && buckets[0].start === buckets[0].end;
  const per = bucketWord(buckets, w);
  const points = buckets.map((b) => {
    const days = inW.filter(([d]) => d >= b.start && d <= b.end);
    const sum = days.reduce((a, [, v]) => a + v, 0);
    const value = b.future ? null : daily ? sum : days.length ? Math.round(sum / days.length) : 0;
    const overN = limit ? days.filter(([, v]) => v > limit).length : 0;
    return {
      key: b.start,
      label: b.label,
      fullLabel: daily ? b.full : `${b.full}, average a day`,
      value,
      detail: daily
        ? { rows: [...(limit ? [{ label: "Limit", value: show(limit) }, { label: "Over the limit", value: value != null && value > limit ? "Yes" : "No" }] : [])] }
        : {
            rows: [
              { label: "Total", value: show(sum) },
              { label: "Days logged", value: whole(days.length) },
              ...(limit ? [{ label: "Days over the limit", value: whole(overN) }] : []),
            ],
          },
    };
  });
  return (
    <div className="macro-trend" data-macro={metric} style={{ "--sport": m.color, "--hc": m.color, "--dot-fill": `url(#${id})` } as CSSProperties}>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
        <defs>
          <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill={m.color} />
            <circle cx="3" cy="3" r="1.3" fill="rgba(0,0,0,0.35)" />
          </pattern>
        </defs>
      </svg>
      {(
        <TrendChart
          title={daily ? `${m.name} (g)` : `Daily average ${m.name.toLowerCase()} (g)`}
          summary={`${show(total)} ${w.within}, ${show(avg)} a day on average.${limit ? ` Over your limit of ${show(limit)} on ${plural(over, "day")}.` : ""}`}
          kind="columns"
          points={points}
          average={limit ? points.map((p) => (p.value == null ? null : limit)) : undefined}
          seriesLabel={daily ? m.name : "Daily average"}
          averageLabel={limit ? "Your daily limit" : undefined}
          format={show}
          axisFormat={(v) => whole(v)}
          columnLabel={daily ? "Day" : cap(per)}
          valueLabel="Grams"
          figures={
            daily
              ? undefined
              : monthFigures(
                  buckets.map((b) => {
                    const d = inW.filter(([x]) => x >= b.start && x <= b.end);
                    return d.length ? { day: d.reduce((a, [, v]) => a + v, 0) / d.length, total: d.reduce((a, [, v]) => a + v, 0) } : null;
                  }),
                )
          }
        />
      )}
    </div>
  );
}
