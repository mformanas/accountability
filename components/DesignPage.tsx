"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { SessionList } from "@/components/HabitStatsView";
import { HabitHero } from "@/components/HabitScene";
import { IndiaDash } from "@/components/IndiaDash";
import { InkLoader } from "@/components/InkLoader";
import { KpiTiles } from "@/components/KpiTiles";
import { DateField } from "@/components/DateField";
import { type Row, DayPicker, NoGoalsCard } from "@/components/GoalProgressView";
import { NinjaGuide } from "@/components/NinjaGuide";
import { PerBlock } from "@/components/BlockStats";
import { OverTime } from "@/components/OverTime";
import { PeriodCal } from "@/components/PeriodCal";
import { PeriodPicker } from "@/components/PeriodPicker";
import { SelectField } from "@/components/SelectField";
import { SignInCard } from "@/components/SignInCard";
import { PeriodEmpty, StatsEmpty } from "@/components/StatsEmpty";
import { WarningBox } from "@/components/WarningBox";
import { Box, Step } from "@/components/WelcomeStep";
import { SidePanel } from "@/components/workout/DetailPanel";
import { ConfirmDelete, IconAction } from "@/components/workout/IconAction";
import { TrendChart } from "@/components/workout/TrendChart";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import type { StatsRange } from "@/lib/habitStats";
import { demoStyle, setDemoStyle } from "@/lib/demoStyle";
import log from "./QuickLogPage.module.css";
import welcome from "./Welcome.module.css";
import css from "./DesignPage.module.css";

/**
 * Every part of the design system, live and in the style picked (Jan 2, Manas's call: "create a design system for this
 * whole application. Every component, every button, font, color theme, everything is there"). Test site only. It uses the
 * app's own components, so what it shows is what the pages show. docs/DESIGN-SYSTEMS.md has the rules, in the same order.
 */

/** The tokens of app/design-tokens.css, with what each is for. */
const COLORS: Record<"poster" | "wood", [string, string][]> = {
  poster: [
    ["--poster-ink", "Text, outlines, title plates, picked tabs, main buttons"],
    ["--poster-paper", "Text on ink, boxes to type in"],
    ["--poster-cream", "KPI cards, bar tracks, side panel, pickers, buttons"],
    ["--poster-mustard", "The page's ground"],
    ["--poster-mustard-card", "Cards and chart panels"],
    ["--poster-sand", "The far end of a detail banner"],
  ],
  wood: [
    ["--wood-indigo", "Text, outlines, title plates, picked tabs, main buttons"],
    ["--wood-indigo-deep", "Deeper washes, the pencil on hover"],
    ["--wood-paper", "Paper, and text on indigo"],
    ["--wood-paper-panel", "Panels, side panel, pickers"],
    ["--wood-paper-light", "Buttons, light text on indigo"],
    ["--wood-seal", "Today's ring, scores, warnings"],
    ["--wood-stamp", "The Done stamp and a logged Home meal"],
  ],
};
const HUES: [string, string][] = [
  ["#ff8a1f", "Daily goals, steps and calories"],
  ["#1e88e5", "Water"],
  ["#2e9e4f", "Protein"],
  ["#7c5cff", "Carbs"],
  ["#e6b400", "Fat"],
  ["#ff5a36", "Running"],
  ["#1fb89a", "Biking"],
  ["#12b5d8", "Swimming"],
  ["#d6409f", "Strength"],
];

const row = (r: Partial<Row> & Pick<Row, "id" | "label" | "group">): Row => ({ kind: r.id, unit: "", done: 0, target: null, ...r });
const PAIRS: { d: Row; w: Row }[] = [
  row({ id: "move", kind: "ring", group: "daily", label: "Move", unit: "kcal", done: 420, target: 600 }),
  row({ id: "exercise", kind: "ring", group: "daily", label: "Exercise", unit: "min", done: 32, target: 30 }),
  row({ id: "stand", kind: "ring", group: "daily", label: "Stand", unit: "h", done: 6, target: 12 }),
  row({ id: "steps", group: "daily", label: "Steps", unit: "steps", done: 9240, target: 8000 }),
  row({ id: "water", group: "daily", label: "Water", unit: "L", done: 1.4, target: 3, fine: true }),
  row({ id: "kcal", group: "calories", label: "Calories", unit: "kcal", done: 1980, target: 2300, limit: true }),
  row({ id: "protein", group: "macros", label: "Protein", unit: "g", done: 146, target: 140 }),
  row({ id: "carbs", group: "macros", label: "Carbs", unit: "g", done: 268, target: 250, limit: true }),
  row({ id: "run", group: "cardio", label: "Run", unit: "mi", done: 3.1, target: 5, fine: true }),
  row({ id: "pushups", group: "workouts", label: "Push-ups", unit: "reps", done: 65, target: 50 }),
].map((d) => ({ d, w: { ...d, done: d.done * 4, target: d.target && d.target * 7 } }));

const nothing = () => {};
/** A detail page takes its goal's color for the whole page; here each part has its own. */
const hue = (kind: string) => ({ "--hc": `var(--id-${kind})`, "--tc": `var(--id-${kind})` }) as CSSProperties;

/** `form`: shown as on Log a goal, Set goals and the setup (.goals-page); otherwise as on a detail page. */
function Part({ id, name, use, form, children }: { id: string; name: string; use: ReactNode; form?: boolean; children: ReactNode }) {
  const shown = <div className={css.show}>{children}</div>;
  return (
    <div className={css.part} id={id}>
      <h2 className={css.name}>{name}</h2>
      <p className={css.use}>{use}</p>
      {form ? <div className={`goals-page ${css.form}`}><div className={log.wrap} data-tab="daily">{shown}</div></div> : shown}
    </div>
  );
}

/** The dashboard marks <html> as its own (data-bannerdash), and its banners and page color follow that mark, so it's shown
 *  in a frame: this same page with ?part=dashboard. */
function DashboardPart() {
  const [look, setLook] = useState<"poster" | "wood">("poster");
  useEffect(() => {
    setLook(demoStyle());
    const root = document.documentElement;
    root.setAttribute("data-manga-progress", "");
    root.setAttribute("data-bannerdash", "");
    return () => {
      root.removeAttribute("data-manga-progress");
      root.removeAttribute("data-bannerdash");
    };
  }, []);
  return (
    <div data-theme={look} className={css.alone}>
      <IndiaDash pairs={PAIRS} weight={{ now: 174.7, start: 180, target: 168 }} open={nothing} openWeight={nothing} openRest={nothing} openPlan={nothing} openSection={nothing} />
    </div>
  );
}
function DashboardFrame({ look }: { look: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(520);
  const fit = () => {
    const main = frame.current?.contentDocument?.querySelector("main");
    if (main) new ResizeObserver(() => setHeight(Math.ceil(main.getBoundingClientRect().bottom) + 12)).observe(main);
  };
  return <iframe key={look} ref={frame} className={css.frame} title="Dashboard sections" src="?part=dashboard" style={{ height }} onLoad={fit} />;
}

const PARTS: [string, string][] = [
  ["colors", "Colors"], ["fonts", "Fonts"], ["buttons", "Buttons"], ["icons", "Icon buttons"], ["titles", "Titles and panels"], ["tabs", "Tabs and switches"], ["dates", "Date pickers"],
  ["fields", "Fields"], ["lists", "Lists and tags"], ["dashboard", "Dashboard sections"], ["banners", "Detail banners"], ["kpis", "KPI cards"], ["charts", "Charts"],
  ["empty", "Nothing to show"], ["popups", "Pop-ups and side panel"], ["warning", "Warning box"], ["loader", "Loading"], ["setup", "Sign-in and setup"],
];

export function DesignPage() {
  const [alone, setAlone] = useState<boolean>();
  useEffect(() => setAlone(new URLSearchParams(window.location.search).get("part") === "dashboard"), []);
  return alone === undefined ? null : alone ? <DashboardPart /> : <AllParts />;
}

function AllParts() {
  const today = todayISO();
  const [look, setLook] = useState<"poster" | "wood">("poster");
  const [values, setValues] = useState<Record<string, string>>({});
  const [tab, setTab] = useState("daily");
  const [range, setRange] = useState("week");
  const [day, setDay] = useState(today);
  const [date, setDate] = useState("");
  const [pick, setPick] = useState("");
  const [text, setText] = useState("");
  const [panel, setPanel] = useState(false);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    setLook(demoStyle());
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);
  useEffect(() => {
    const c = getComputedStyle(document.documentElement);
    setValues(Object.fromEntries(COLORS[look].map(([t]) => [t, c.getPropertyValue(t).trim()])));
  }, [look]);
  /** Made-up bars for the chart, one per day or per month of the period picked on it. */
  const points = (range: StatsRange) => {
    const months = range === "year" || range === "all", n = range === "day" ? 1 : range === "week" ? 7 : range === "month" ? 30 : 12;
    return Array.from({ length: n }, (_, i) => {
      const d = addDays(today, (i + 1 - n) * (months ? 30 : 1)), label = fromISO(d).toLocaleDateString("en-US", months ? { month: "short" } : { month: "short", day: "numeric" });
      return { key: d, label, fullLabel: label, date: d, value: [7200, 8800, 4100, 10620, 9240, 6900, 8130][i % 7] };
    });
  };
  return (
    <div className={css.page}>
      <div className={`goals-page ${css.form}`}>
        <div className="goals-page-head">
          <h1 className="goals-page-title">Design system</h1>
        </div>
        <div className="tab-row">
          <div role="tablist" aria-label="Style" className="range-switch page-tabs">
            {([["poster", "Poster"], ["wood", "Woodblock"]] as const).map(([k, name]) => (
              <button key={k} type="button" role="tab" aria-selected={look === k} onClick={() => { setDemoStyle(k); setLook(k); }}>
                {name}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className={css.use}>
        Every part of the app, live, in the style picked above. The rules for each are in the design guide on GitHub, docs/DESIGN-SYSTEMS.md, in the same order.
      </p>
      <ul className={css.toc}>
        {PARTS.map(([id, name]) => (
          <li key={id}>
            <a href={`#${id}`}>{name}</a>
          </li>
        ))}
      </ul>

      <Part id="colors" name="Colors" use={<>The colors of the style, by their names in <code>app/design-tokens.css</code>. Each section and goal also has its own color, the same in both styles.</>}>
        <ul className={`${css.swatches} ${css.wide}`}>
          {COLORS[look].map(([t, use]) => (
            <li key={t}>
              <i style={{ background: `var(${t})` }} />
              <span>
                <strong>{t}</strong> <small>{values[t]}</small>
                <small>{use}</small>
              </span>
            </li>
          ))}
          {HUES.map(([c, use]) => (
            <li key={c}>
              <i style={{ background: c }} />
              <span>
                <strong>{c}</strong>
                <small>{use}</small>
              </span>
            </li>
          ))}
        </ul>
      </Part>

      <Part id="fonts" name="Fonts" use="Orbitron for titles and numbers, Exo 2 for everything else. The comic lettering is only for the dashboard's top row, Poster's fold-out filter buttons and Woodblock's KPI titles.">
        <div className={css.half}>
          <p className={css.face}><span style={{ fontFamily: "var(--ds-font-display)" }}>Daily average 9,240</span>Orbitron</p>
          <p className={css.face}><span style={{ fontFamily: "var(--ds-font-body)" }}>Daily average 9,240</span>Exo 2</p>
          <p className={css.face}><span style={{ fontFamily: "var(--ds-font-comic)" }}>Today 10/16 done</span>Bangers, with digits from Luckiest Guy</p>
        </div>
      </Part>

      <Part form id="buttons" name="Buttons" use="One main button per group, filled, last and at the right. Other choices are plain. Buttons side by side share one height. Pointer over, pressed, keyboard focus and off each have their own look.">
        <div className={log.saveRow}>
          <button type="button">Save to my favorites</button>
          <button type="button" className="primary-button">Log workout</button>
        </div>
        <div className={log.saveRow}>
          <button type="button" disabled>Save to my favorites</button>
          <button type="button" className="primary-button" disabled>Log workout</button>
        </div>
      </Part>

      <Part form id="icons" name="Icon buttons" use={<>Edit, link, delete and calendar are always icons, never words: <code>IconAction</code>. Only the color changes under the pointer. Delete always asks first. The back button is top left on every page but the dashboard.</>}>
        <button type="button" className="back-icon" aria-label="Back"><span aria-hidden="true">←</span></button>
        <IconAction kind="edit" label="Edit Steps" />
        <IconAction kind="link" label="Link with Apple Health" />
        <IconAction kind="calendar" label="See it in the calendar" />
        <IconAction kind="remove" label="Delete Steps" onClick={nothing} />
        <IconAction kind="edit" label="Edit Steps, off" disabled />
      </Part>

      <Part form id="titles" name="Titles and panels" use="A panel has one title on a slanted plate that meets its left edge, with the section's color in the corner.">
        <section className={log.card}>
          <h2>Steps</h2>
          <p>A panel with its title plate, as on Log a goal and Set goals.</p>
        </section>
      </Part>

      <Part id="tabs" name="Tabs and switches" use={<>Tabs change what the page shows. <code>PeriodPicker</code> changes a period or an item; on a phone it folds into one button. The date picker sits at the right end of the same row.</>}>
        <div className={`goals-page ${css.form}`}><div role="tablist" aria-label="Tabs" className="range-switch page-tabs">
          {[["daily", "Daily goals"], ["meal", "Meal"], ["strength", "Strength"]].map(([k, name]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{name}</button>
          ))}
        </div></div>
        <div className="habit-stats">
          <PeriodPicker className="range-switch chart-range" label="Show" options={[{ id: "week", label: "Week" }, { id: "month", label: "Month" }, { id: "year", label: "Year" }]} value={range} onPick={setRange} />
        </div>
      </Part>

      <Part id="dates" name="Date pickers" use={<>One calendar everywhere, <code>PeriodCal</code>: a day, a week, a month or a year. With arrows on the dashboard and Log a goal (<code>DayPicker</code>).</>}>
        <DayPicker date={day} today={today} onPick={setDay} />
        {(["week", "month", "year"] as const).map((m) => (
          <PeriodCal key={m} mode={m} value={day} max={today} onPick={setDay} label={`Pick a ${m}`} name={`Pick a ${m}`} align="left" />
        ))}
      </Part>

      <Part form id="fields" name="Fields" use={<>A label above, the unit beside. <code>SelectField</code> and <code>DateField</code> in place of the browser&apos;s own.</>}>
        <section className={log.card}>
          <h2>Weight goal</h2>
          <div className={css.show}>
            <Box label="Weight now" unit="lb" value={text} onChange={setText} />
            <DateField className={log.field} label="By" min={today} value={date} onChange={setDate} />
            <SelectField className={log.field} label="Activity" value={pick} onChange={setPick} options={[["low", "Mostly sitting"], ["mid", "Active"], ["high", "Very active"]]} />
          </div>
        </section>
      </Part>

      <Part id="lists" name="Lists and tags" use={<>Newest first, a tag for where it came from, and the pencil on what was typed: <code>SessionList</code>, <code>SourceTag</code>. A tap opens it in the side panel.</>}>
        <div className={`habit-stats ${css.wide}`} data-kind="run" style={hue("run")}>
          <section className="card stat-card">
            <h2>Your runs</h2>
            <SessionList
              items={["manual", "health", "both"] as const}
              title="Your runs"
              empty="No runs yet."
              row={(src) => ({ title: "3.1 mi run", meta: "28:30, 9:12 /mi", src, edit: src === "health" ? undefined : "/log/?tab=cardio" })}
              detail={() => ({ title: "3.1 mi run", rows: [{ label: "Distance", value: "3.1 mi" }, { label: "Pace", value: "9:12 /mi" }] })}
            />
          </section>
        </div>
      </Part>

      <Part id="dashboard" name="Dashboard sections" use={<>Banner, score, rings, goal rows with their progress bars, and the Done and Over stamps: <code>IndiaDash</code>. Over a limit says Over, never red.</>}>
        <DashboardFrame look={look} />
      </Part>

      <Part id="banners" name="Detail banners" use={<>One drawing per goal, moving slowly, with the goal&apos;s name on its plate: <code>HabitHero</code>.</>}>
        {[["steps", "Steps"], ["run", "Running"], ["protein", "Nutrition"]].map(([kind, name]) => (
          <div key={kind} className={`habit-stats ${css.wide}`} data-kind={kind} style={hue(kind)}>
            <HabitHero kind={kind} noNumber />
            <dl className="stats visually-hidden"><div><dt>{name}</dt><dd>0/1</dd></div></dl>
          </div>
        ))}
      </Part>

      <Part id="kpis" name="KPI cards" use={<>The numbers at the top of a detail page: <code>KpiTiles</code>. One with nothing to show drops out. Two across on a phone.</>}>
        <div className={`habit-stats ${css.wide}`} data-kind="steps" style={hue("steps")}>
          <KpiTiles label="Steps" tiles={[{ label: "Total", value: "54,990" }, { label: "Daily average steps", value: "7,856", sub: "over 7 days logged" }, { label: "Best day", value: "10,620", sub: "Wed, Dec 30" }]} />
        </div>
      </Part>

      <Part id="charts" name="Charts" use={<>Each chart has its own period: <code>PerBlock</code>. Bars, dots or a line, picked with the icons beside the title, never an area: <code>TrendChart</code>. A dashed line for the goal or limit. <code>OverTime</code> lays this period over the last one and the average.</>}>
        <div className={`habit-stats ${css.wide}`} data-kind="steps" style={hue("steps")}>
          <PerBlock kind="steps" blocks={[{ key: "steps", filter: true }]}>
            {(r) => <TrendChart title="Daily average steps" summary="Your steps in the period picked here." points={points(r)} kind="columns" format={(v) => `${Math.round(v).toLocaleString("en-US")} steps`} axisFormat={(v) => `${v / 1000}k`} average={points(r).map(() => 8000)} averageLabel="Your daily minimum" seriesLabel="Steps" zeroBased columnLabel="Day" valueLabel="Steps" />}
          </PerBlock>
        </div>
        <div className={`habit-stats ${css.wide}`} data-kind="run" style={hue("run")}>
          <PerBlock kind="run" blocks={[{ key: "overtime", filter: false }]}>
            {() => <OverTime entries={Array.from({ length: 60 }, (_, i) => [addDays(today, -i), 2 + (i % 5)] as [string, number])} today={today} what="Distance (mi)" format={(v) => `${Math.round(v * 10) / 10} mi`} />}
          </PerBlock>
        </div>
      </Part>

      <Part id="empty" name="Nothing to show" use={<>One message per page that says how to log the first one: <code>StatsEmpty</code>, <code>PeriodEmpty</code>, <code>NoGoalsCard</code>.</>}>
        <div className={`habit-stats ${css.wide}`} data-kind="run" style={hue("run")}>
          <StatsEmpty how="Log a run from Log a goal and it shows here." />
          <PeriodEmpty within="this week" range="week" />
        </div>
        <div className={`goals-page ${css.form} ${css.wide}`}><div className={log.wrap}><NoGoalsCard canLog line="Set a goal and it shows here, with how far along you are." /></div></div>
      </Part>

      <Part form id="popups" name="Pop-ups and side panel" use={<>A small pop-up asks before anything is deleted: <code>ConfirmDelete</code>. Editing and details open in the side panel, a sheet from the bottom on a phone: <code>SidePanel</code>.</>}>
        <div className={log.saveRow}>
          <button type="button" onClick={() => setAsking(true)}>Open the pop-up</button>
          <button type="button" onClick={() => setPanel(true)}>Open the side panel</button>
        </div>
        <ConfirmDelete open={asking} text="Delete Steps?" onYes={() => setAsking(false)} onNo={() => setAsking(false)} />
        <SidePanel open={panel} title="Sat, Jan 2" onClose={() => setPanel(false)}>
          <dl className="detail-rows">
            <div><dt>Steps</dt><dd>9,240</dd></div>
            <div><dt>Against your minimum</dt><dd>1,240 over</dd></div>
          </dl>
        </SidePanel>
      </Part>

      <Part form id="warning" name="Warning box" use={<>For a message that warns, in place of a plain sentence: <code>WarningBox</code>.</>}>
        <div className={css.half}>
          <WarningBox title="2 sets aren't marked done">They won&apos;t be saved. Go back and mark them, or log the rest.</WarningBox>
        </div>
      </Part>

      <Part id="loader" name="Loading" use={<>The same drawing everywhere. A whole page uses <code>PageLoader</code>, a part of a page <code>InkLoader</code>.</>}>
        <div className={css.loader}><InkLoader label="Loading" id="design" /></div>
      </Part>

      <Part form id="setup" name="Sign-in and setup" use={<>One card per screen, at most 760px wide, with the ninja saying what the step is about: <code>NinjaGuide</code>, <code>Step</code>, <code>SignInCard</code>. Skip, then Next, at the right.</>}>
        <div className={css.half}>
          <div className={welcome.progress}>
            <span className={welcome.count}>3 of 10</span>
            <div className={welcome.track} role="progressbar" aria-label="Goals" aria-valuemin={1} aria-valuemax={10} aria-valuenow={3}>
              {Array.from({ length: 10 }, (_, i) => <span key={i} data-on={i < 3 || undefined} />)}
            </div>
          </div>
          <NinjaGuide hue="#ffa04a"><p>How many steps do you want to walk each day?</p></NinjaGuide>
          <Step title="Steps" line="Pick a number you can reach on most days." read={() => async () => {}} skip={async () => {}}>
            {() => <Box label="Steps a day" value={text} onChange={setText} />}
          </Step>
        </div>
        <div className={css.half}>
          <SignInCard><button type="button" className="primary-button">Continue</button></SignInCard>
        </div>
      </Part>
    </div>
  );
}
