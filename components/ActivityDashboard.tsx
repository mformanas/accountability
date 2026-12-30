"use client";

import { habitKind } from "@/lib/habitKind";
import { HabitScene } from "@/components/HabitScene";
import { habitHeat } from "@/lib/heat";
import { HabitArt } from "./HabitArt";
import { PeriodPicker } from "./PeriodPicker";
import { useDismiss } from "@/lib/useDismiss";
import { getPick, PERIOD_KEY, setPick } from "@/lib/sessionPick";
import { mergedForStats } from "@/lib/healthLink";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { currentTheme, isAnime } from "@/lib/theme";
import { describeGoal, goalLines, loadGoals, type GoalLine, type Goals, type HabitGoalKind } from "@/lib/goals";
import { api } from "@/lib/api";
import { workoutApi } from "@/lib/workoutApi";
import {
  isCookingName,
  finishedDays,
  leaderboard,
  realBoard,
  type Player,
  lineOfTheDay,
  loadStart,
  RANGES,
  rangeStart,
  standing,
  totals,
  weekPoints,
  type Range,
} from "@/lib/activity";
import { categoryEmoji } from "@/lib/fun";
import { categoryName, isWeightItem, type Category, type CheckIn, type Finisher, type User } from "@/lib/store/types";
import { isDemo } from "@/lib/demo";
import { habitHref } from "@/lib/habitStats";
import { amountOf, loadHidden, minimumFor, saveHidden, saveMinimums, type Minimums } from "@/lib/minimums";
import { isWorkoutCategory, type WorkoutLog } from "@/lib/workouts";
import { InkLoader } from "@/components/InkLoader";

type Props = {
  today: string;
  categories: Category[];
  /** The list of tracked items changed here (one was added): the page should load it again. */
  onItemsChanged: () => void;
  userName: string;
  /** Changes whenever something was ticked or logged elsewhere on the page, so the numbers reload. */
  refreshKey: number;
  /** Daily minimums for number items, and how to change them (kept by the page so the checklist follows them). */
  mins: Minimums;
  onMinsChange: (next: Minimums) => void;
  /** Something was logged here: the page's checklist should reload. */
  onLogged: () => void;
  /** Dec 30: the Log page shows only the quick log. */
  logOnly?: boolean;
};

/** Positive running totals, a quick way to log, and a friendly board with friends. The home page. */
export function ActivityDashboard({ today, categories, onItemsChanged, userName, refreshKey, mins, onMinsChange, onLogged, logOnly }: Props) {
  const [range, setRange] = useState<Range>("month");
  const [checkIns, setCheckIns] = useState<CheckIn[] | null>(null);
  const [logs, setLogs] = useState<WorkoutLog[] | null>(null);
  const [mine, setMine] = useState(0);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [friends, setFriends] = useState<{ people: User[]; finished: Finisher[] } | null>(null);
  // Comic preview: Week is the default period, and each strip shows its goals (set on the Set goals page).
  const [comic, setComic] = useState(false);
  const [goals, setGoals] = useState<Goals | null>(null);
  const [healthDaily, setHealthDaily] = useState<Record<string, string>[]>([]);
  useEffect(() => {
    loadHidden().then(setHidden, () => {});
    const c = currentTheme() === "manga" && !isAnime();
    setComic(c);
    if (c) {
      const kept = getPick(PERIOD_KEY);
      setRange(RANGES.some((r) => r.id === kept) ? (kept as Range) : "week");
      loadGoals().then((g) => setGoals(g.goals), () => setGoals({}));
    }
  }, []);
  useEffect(() => {
    if (!comic) return;
    let live = true;
    api.healthRows(rangeStart("year", today), today).then((h) => live && setHealthDaily(h.daily), () => {});
    return () => {
      live = false;
    };
  }, [comic, today, refreshKey]);
  // The friends board: sample friends in the demo, the people you follow otherwise (their finished days only).
  useEffect(() => {
    if (isDemo()) return;
    let live = true;
    const from = rangeStart("week", today);
    Promise.all([api.watching(), api.othersFinished(from, today)]).then(
      ([people, finished]) => live && setFriends({ people, finished }),
      () => live && setFriends({ people: [], finished: [] }),
    );
    return () => {
      live = false;
    };
  }, [today, refreshKey]);

  useEffect(() => {
    let live = true;
    Promise.all([api.checkIns(loadStart(today), today), workoutApi.history()]).then(
      ([c, l]) => {
        if (!live) return;
        setCheckIns(c);
        // Workouts joined with Apple Health count once, with Health's numbers filled in.
        setLogs(mergedForStats(l));
      },
      () => {
        if (!live) return;
        setCheckIns((c) => c ?? []);
        setLogs((l) => l ?? []);
      },
    );
    return () => {
      live = false;
    };
  }, [today, refreshKey, mine]);

  const logged = () => {
    setMine((n) => n + 1);
    onLogged();
  };

  const all = checkIns && logs ? totals(categories, checkIns, logs, rangeStart(range, today), today) : null;
  const list = all?.filter((t) => !hidden.has(t.key)) ?? null;
  const goalKind = (t: { key: string; emoji: string }): HabitGoalKind | null => {
    const k = habitKind(t.emoji);
    return k === "steps" || k === "workouts" || k === "run" || k === "ride" || k === "swim" || k === "protein" ? k : null;
  };
  const goalsFor = (t: { key: string; emoji: string }): GoalLine[] => {
    const k = goalKind(t);
    if (!comic || !goals || !k || !checkIns || !logs) return [];
    return goalLines(k, goals, range, rangeStart(range, today), today, { categories, checkIns, logs, healthDaily });
  };
  const goalStrip = (t: { key: string; emoji: string }) => {
    const lines = goalsFor(t);
    if (!lines.length) return null;
    return (
      <span className="total-goal">
        {lines.map((l) => (
          <span key={l.key} className={l.met ? "goal-chip met" : "goal-chip"}>
            {l.met && <span aria-hidden="true">✓ </span>}
            {lines.length > 1 ? `${l.label} ` : ""}
            {describeGoal(l)}
          </span>
        ))}
      </span>
    );
  };
  // Comic preview: protein becomes Nutrients, with calories as its number (from Apple Health).
  const shown = (t: { key: string; emoji: string; value: string; label: string }) => {
    if (!comic || goalKind(t) !== "protein") return t;
    const from = rangeStart(range, today);
    const kcal = healthDaily.filter((r) => r.metric === "dietary_energy" && r.date >= from && r.date <= today).reduce((s, r) => s + (Number(r.value) || 0), 0);
    return { ...t, value: Math.round(kcal).toLocaleString("en-US"), label: "Nutrients · kcal" };
  };
  // Comic theme: each strip's color is this period's intensity against the habit's own usual.
  const heat = checkIns && logs ? habitHeat(categories, checkIns, logs, range, today) : {};
  // Each card opens that habit's own stats page, in the range picked here.
  const statsHref = (key: string) => {
    if (categories.some((c) => c.id === key)) return habitHref(key, null, range);
    const m = key.match(/^(.*)-(workouts|run|ride|swim)$/);
    return m ? habitHref(m[1], m[2] as "workouts" | "run" | "ride" | "swim", range) : habitHref(key, null, range);
  };
  const cardLink = (t: { key: string; value: string; label: string }) => (
    <Link className="total-link" href={statsHref(t.key)}>
      <span className="visually-hidden">
        {t.value} {t.label}: see all stats
      </span>
      <span className="total-chevron" aria-hidden="true">
        ›
      </span>
    </Link>
  );
  const demo = isDemo();
  const board = !checkIns
    ? null
    : demo
      ? leaderboard(userName || "You", weekPoints(categories, checkIns, today), today)
      : friends && friends.people.length > 0
        ? realBoard(userName || "You", finishedDays(categories, checkIns, mins, rangeStart("week", today), today), friends.people, friends.finished)
        : null;

  if (logOnly)
    return (
      <div className="activity">
        <QuickLog today={today} categories={categories} checkIns={checkIns ?? []} mins={mins} onLogged={logged} />
      </div>
    );
  return (
    <div className="activity">
      <section className="activity-card" aria-labelledby="totals-heading">
        <div className="activity-head">
          <h2 id="totals-heading">Your habits</h2>
          <NumbersMenu
            categories={categories}
            mins={mins}
            onMins={async (next) => {
              onMinsChange(next);
              await saveMinimums(next);
              // In the demo, today's stored tick follows each item's minimum. On the Sheet nothing is rewritten:
              // the page works out "done" from the number and the minimum.
              if (isDemo()) for (const c of categories) {
                if (!amountOf(c)) continue;
                const v = checkIns?.find((r) => r.date === today && r.categoryId === c.id)?.value;
                if (typeof v === "number") await api.setAmount(today, c.id, v, v >= minimumFor(c, next));
              }
              logged();
            }}
            totals={all ?? []}
            hidden={hidden}
            onHidden={(next) => {
              setHidden(next);
              saveHidden(next).catch(() => {});
            }}
            onItemsChanged={onItemsChanged}
          />
        </div>
        <PeriodPicker
          className="range-switch"
          label="Show totals for"
          options={RANGES}
          value={range}
          onPick={(r) => {
            setRange(r);
            setPick(PERIOD_KEY, r);
          }}
        />
        {list === null ? (
          <InkLoader label="Adding up your habits" />
        ) : list.length === 0 ? (
          <p className="hint">All your habits are hidden. Use the ⋯ menu to show them again.</p>
        ) : (
          <ul className="totals">
            {list.map((t) => {
              const c = categories.find((x) => x.id === t.key);
              const am = c ? amountOf(c) : null;
              if (!c || !am) {
                return (
                  <li key={t.key} className="has-link" data-kind={habitKind(t.emoji)} data-emoji={t.emoji} data-heat={heat[t.key] ?? 3}>
                    <HabitScene kind={habitKind(t.emoji)} />
                    <HabitArt kind={habitKind(t.emoji)} />
                    <span className="total-emoji" aria-hidden="true">
                      {t.emoji}
                    </span>
                    <strong>{shown(t).value}</strong>
                    <span className="total-label">{shown(t).label}</span>
                    {cardLink(t)}
                  </li>
                );
              }
              const min = minimumFor(c, mins);
              const todayValue = checkIns?.find((r) => r.date === today && r.categoryId === c.id)?.value ?? 0;
              const met = !comic && todayValue >= min;
              return (
                <li key={t.key} className={met ? "met has-link" : "has-link"} data-kind={habitKind(t.emoji)} data-emoji={t.emoji} data-heat={heat[t.key] ?? 3}>
                  <HabitScene kind={habitKind(t.emoji)} />
                    <HabitArt kind={habitKind(t.emoji)} />
                  <span className="total-top">
                    <span className="total-emoji" aria-hidden="true">
                      {t.emoji}
                    </span>
                    {met && (
                      <span className="total-done">
                        <span aria-hidden="true">✅</span> Done today
                      </span>
                    )}
                  </span>
                  <strong>{shown(t).value}</strong>
                  <span className="total-label">{shown(t).label}</span>
                  {/* Dec 29 (his call): no goals or minimums on Home for now; they live on the Set goals page. */}
                  {!comic && (
                    <span className="total-min">
                      Min {min.toLocaleString()} {am.unit} a day
                      {range !== "day" && !met ? `, ${todayValue.toLocaleString()} today` : ""}
                    </span>
                  )}
                  {cardLink(t)}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <QuickLog today={today} categories={categories} checkIns={checkIns ?? []} mins={mins} onLogged={logged} />

      {!board && !demo && friends && (
        <section className="activity-card" aria-labelledby="board-heading">
          <div className="activity-head">
            <h2 id="board-heading">Friends this week</h2>
          </div>
          <p className="quote">
            <span aria-hidden="true">✨ </span>
            {lineOfTheDay(today)}
          </p>
          <p className="hint">Add a friend and you&apos;ll see who finishes the most days this week.</p>
          <Link href="/people/" className="quick-chip">
            <span aria-hidden="true">＋</span> Add a friend
          </Link>
        </section>
      )}
      {board && (
        <section className="activity-card" aria-labelledby="board-heading">
          <div className="activity-head">
            <h2 id="board-heading">Friends this week</h2>
            <span className="activity-note">{demo ? "Sample friends" : "Finished days"}</span>
          </div>
          <p className="quote">
            <span aria-hidden="true">✨ </span>
            {lineOfTheDay(today)}
          </p>
          <Board board={board} unit={demo ? "pts" : "days"} />
          <p className="standing">{standing(board, demo ? "point" : "day")}</p>
        </section>
      )}
    </div>
  );
}

function Board({ board, unit }: { board: Player[]; unit: string }) {
  const [cheered, setCheered] = useState<string | null>(null);
  const top = Math.max(1, ...board.map((p) => p.points));
  return (
    <>
      <ol className="board">
        {board.map((p, i) => (
          <li key={p.name} className={p.you ? "you" : undefined}>
            <span className="board-rank" aria-hidden="true">
              {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}
            </span>
            <span className="board-name">
              <span aria-hidden="true">{p.emoji} </span>
              {p.you ? `${p.name} (you)` : p.name}
            </span>
            <span className="board-bar" aria-hidden="true">
              <span style={{ width: `${Math.round((p.points / top) * 100)}%` }} />
            </span>
            <span className="board-points">
              {p.points} <span className="visually-hidden">{unit === "pts" ? "points" : "finished days"}</span>
              <span aria-hidden="true">{unit}</span>
            </span>
            {!p.you && (
              <button type="button" className="cheer" onClick={() => setCheered(p.name)} aria-label={`Cheer ${p.name}`}>
                <span aria-hidden="true">👏</span>
              </button>
            )}
          </li>
        ))}
      </ol>
      <p role="status" className="cheer-note">
        {cheered ? `You cheered ${cheered} on. 🎉` : ""}
      </p>
    </>
  );
}

/** One tap for yes-or-no items, a small form for workouts and number items. */
function QuickLog({
  today,
  categories,
  checkIns,
  mins,
  onLogged,
}: {
  today: string;
  categories: Category[];
  checkIns: CheckIn[];
  mins: Minimums;
  onLogged: () => void;
}) {
  const uid = useId();
  // "run", "ride", "walk" or a number item's id.
  const [open, setOpen] = useState<string | null>(null);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const workout = categories.find((c) => isWorkoutCategory(c.name));
  const numbers = categories.filter((c) => amountOf(c));
  const ticks = categories.filter((c) => c !== workout && !amountOf(c) && !isWeightItem(c));
  const todays = (id: string) => checkIns.find((r) => r.date === today && r.categoryId === id);
  const openItem = numbers.find((c) => c.id === open);

  function show(f: string) {
    setOpen((o) => (o === f ? null : f));
    setA("");
    setB("");
    setNote(null);
  }

  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    setNote(null);
    try {
      await work();
      setNote(message);
      setOpen(null);
      onLogged();
    } catch (e) {
      setNote(`Couldn't log that. ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const x = Number(a);
    const y = Number(b);
    if (open === "walk") {
      if (!workout) return;
      if (!(x > 0)) return setNote("Enter the minutes you walked.");
      return run(
        () => workoutApi.log({ date: today, name: "Walk", mode: "manual", items: [{ exerciseId: "walk", minutes: x }], minutes: x, categoryId: workout.id }),
        `Walk logged: ${x} min. Workout is checked off for today.`,
      );
    }
    if (open === "swim") {
      if (!workout) return;
      if (!(x > 0) && !(y > 0)) return setNote("Enter the meters, the minutes or both.");
      const item = { exerciseId: "swim-pool", unit: "m" as const, ...(x > 0 ? { distance: x } : {}), ...(y > 0 ? { minutes: y } : {}) };
      return run(
        () => workoutApi.log({ date: today, name: "Swim", mode: "manual", items: [item], minutes: y > 0 ? y : null, categoryId: workout.id }),
        `Swim logged${x > 0 ? `: ${x.toLocaleString()} m` : ""}${y > 0 ? `${x > 0 ? "," : ":"} ${y} min` : ""}. Workout is checked off for today.`,
      );
    }
    if (open === "run" || open === "ride") {
      if (!workout) return;
      if (!(x > 0) && !(y > 0)) return setNote("Enter the miles, the minutes or both.");
      const name = open === "run" ? "Run" : "Ride";
      const exerciseId = open === "run" ? "run" : "cycle";
      const item = { exerciseId, unit: "mi" as const, ...(x > 0 ? { distance: x } : {}), ...(y > 0 ? { minutes: y } : {}) };
      return run(
        () => workoutApi.log({ date: today, name, mode: "manual", items: [item], minutes: y > 0 ? y : null, categoryId: workout.id }),
        `${name} logged${x > 0 ? `: ${x} mi` : ""}${y > 0 ? `${x > 0 ? "," : ":"} ${y} min` : ""}. Workout is checked off for today.`,
      );
    }
    if (openItem) {
      const am = amountOf(openItem)!;
      if (!(x > 0)) return setNote(`Enter a number of ${am.unit}.`);
      const before = todays(openItem.id)?.value ?? 0;
      const total = Math.round(am.adds ? before + x : x);
      const min = minimumFor(openItem, mins);
      const met = total >= min;
      return run(
        () => api.setAmount(today, openItem.id, total, met),
        `${am.adds ? `Added ${x.toLocaleString()} ${am.unit}. ` : ""}Today: ${total.toLocaleString()} of ${min.toLocaleString()} ${am.unit}${met ? ". Minimum reached ✅" : "."}`,
      );
    }
  }

  const form = (label: string, first: string, second?: string) => (
    <form
      className="quick-form"
      aria-label={label}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="quick-field">
        <label htmlFor={`${uid}-a`}>{first}</label>
        <input id={`${uid}-a`} type="number" inputMode="decimal" min="0" step="any" value={a} onChange={(e) => setA(e.target.value)} autoFocus />
      </div>
      {second && (
        <div className="quick-field">
          <label htmlFor={`${uid}-b`}>{second}</label>
          <input id={`${uid}-b`} type="number" inputMode="numeric" min="0" step="1" value={b} onChange={(e) => setB(e.target.value)} />
        </div>
      )}
      <button type="submit" className="primary-button" disabled={busy}>
        {busy ? "Saving…" : "Log it"}
      </button>
    </form>
  );

  const chip = (f: string, emoji: string, text: string) => (
    <button key={f} type="button" className="quick-chip" aria-expanded={open === f} onClick={() => show(f)}>
      <span aria-hidden="true">{emoji}</span> {text}
    </button>
  );

  const numberLabel = (c: Category) => {
    const am = amountOf(c)!;
    return am.kind === "steps" ? "Steps today" : am.kind === "protein" ? "Grams of protein to add" : am.kind === "water" ? "Glasses to add" : "Minutes to add";
  };

  return (
    <section className="activity-card" aria-labelledby="log-heading">
      <div className="activity-head">
        <h2 id="log-heading">Log something</h2>
      </div>
      <div className="quick-chips">
        {workout && (
          <>
            {chip("run", "🏃", "Run")}
            {chip("ride", "🚴", "Ride")}
            {chip("swim", "🏊", "Swim")}
            {chip("walk", "🚶", "Walk")}
            <Link className="quick-chip" href={`/category/?id=${encodeURIComponent(workout.id)}`}>
              <span aria-hidden="true">🏋️</span> Strength
            </Link>
          </>
        )}
        {numbers.map((c) => chip(c.id, categoryEmoji(c.name), amountOf(c)!.kind === "steps" ? "Steps" : categoryName(c.name)))}
        {ticks.map((c) => {
          const done = !!todays(c.id)?.done;
          return (
            <button
              key={c.id}
              type="button"
              className={`quick-chip${done ? " done" : ""}`}
              aria-pressed={done}
              disabled={busy}
              onClick={() =>
                run(
                  () => api.setCheckIn(today, c.id, !done),
                  done ? `${c.name} unchecked for today.` : isCookingName(c.name) ? "Home-cooked day logged. Enjoy!" : `${c.name} done for today.`,
                )
              }
            >
              <span aria-hidden="true">{done ? "✅" : categoryEmoji(c.name)}</span> {isCookingName(c.name) ? "Cooked at home" : c.name}
            </button>
          );
        })}
      </div>
      {open === "run" && form("Log a run", "Miles", "Minutes")}
      {open === "ride" && form("Log a ride", "Miles", "Minutes")}
      {open === "swim" && form("Log a swim", "Meters", "Minutes")}
      {open === "walk" && form("Log a walk", "Minutes")}
      {openItem && form(`Log ${categoryName(openItem.name)}`, numberLabel(openItem))}
      <p role="status" className="quick-note">
        {note}
      </p>
    </section>
  );
}

/** The ⋯ menu on Your habits: show or hide habits, add something to track, edit or remove items. */
function NumbersMenu({
  categories,
  mins,
  onMins,
  totals: list,
  hidden,
  onHidden,
  onItemsChanged,
}: {
  categories: Category[];
  mins: Minimums;
  onMins: (next: Minimums) => Promise<void>;
  totals: { key: string; emoji: string; label: string }[];
  hidden: Set<string>;
  onHidden: (next: Set<string>) => void;
  onItemsChanged: () => void;
}) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<"hide" | "add" | "edit" | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Comic preview (Dec 28, his call): the habits stay fixed, so the menu is just "Set goals" (the daily minimums).
  const [goalsOnly, setGoalsOnly] = useState(false);
  useEffect(() => setGoalsOnly(currentTheme() === "manga" && !isAnime()), []);

  useEffect(() => {
    if (!open && !panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setPanel(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, panel]);

  const pick = (p: "hide" | "add" | "edit") => {
    setPanel(p);
    setOpen(false);
    setError(null);
    setNote(null);
    if (p === "edit") setDrafts(Object.fromEntries(categories.filter((c) => amountOf(c)).map((c) => [c.id, String(minimumFor(c, mins))])));
  };
  const items = categories.filter((c) => !isWeightItem(c) && (!goalsOnly || amountOf(c)));

  const menuBox = useRef<HTMLDivElement | null>(null);
  useDismiss(open || !!panel, () => {
    setOpen(false);
    setPanel(null);
  }, [menuBox]);

  return (
    <div className="numbers-menu" ref={menuBox}>
      {goalsOnly ? (
        <>
          <Link href="/progress/" className="dots dots-goals">
            Progress
          </Link>
          <Link href="/goals/" className="dots dots-goals">
            Goals
          </Link>
          <button
            type="button"
            className="dots dots-more"
            aria-expanded={open}
            aria-controls={`${uid}-menu`}
            aria-label="Settings"
            onClick={() => setOpen((o) => !o)}
          >
            <span aria-hidden="true">⋯</span>
          </button>
          {open && <ThemeMenu id={`${uid}-menu`} />}
        </>
      ) : (
      <button
        type="button"
        className="dots"
        aria-expanded={open}
        aria-controls={`${uid}-menu`}
        aria-label="Options for your habits"
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      )}
      {open && !goalsOnly && (
        <ul id={`${uid}-menu`} className="dots-list">
          <li>
            <button type="button" onClick={() => pick("hide")}>
              <span aria-hidden="true">👁️ </span>Show or hide habits
            </button>
          </li>
          <li>
            <button type="button" onClick={() => pick("add")}>
              <span aria-hidden="true">＋ </span>Add something to track
            </button>
          </li>
          <li>
            <button type="button" onClick={() => pick("edit")}>
              <span aria-hidden="true">✏️ </span>Edit items and minimums
            </button>
          </li>
        </ul>
      )}
      {panel === "hide" && (
        <div className="dots-panel" role="group" aria-labelledby={`${uid}-hide`}>
          <p id={`${uid}-hide`} className="dots-panel-title">
            Show these habits
          </p>
          <ul>
            {list.map((t) => (
              <li key={t.key}>
                <label>
                  <input
                    type="checkbox"
                    checked={!hidden.has(t.key)}
                    onChange={(e) => {
                      const next = new Set(hidden);
                      if (e.target.checked) next.delete(t.key);
                      else next.add(t.key);
                      onHidden(next);
                    }}
                  />
                  <span aria-hidden="true">{t.emoji} </span>
                  {t.label.charAt(0).toUpperCase() + t.label.slice(1)}
                </label>
              </li>
            ))}
          </ul>
          <button type="button" className="text-button" onClick={() => setPanel(null)}>
            Done
          </button>
        </div>
      )}
      {panel === "edit" && (
        <form
          className="dots-panel dots-edit"
          aria-labelledby={`${uid}-edit`}
          onSubmit={async (e) => {
            e.preventDefault();
            const next: Minimums = { ...mins };
            for (const c of items) {
              const am = amountOf(c);
              if (!am) continue;
              const n = Number(drafts[c.id]);
              if (!(n > 0) || n > am.max) return setError(`Enter a minimum for ${categoryName(c.name)} from 1 to ${am.max.toLocaleString()}.`);
              next[c.id] = Math.round(n);
            }
            setError(null);
            setBusy(true);
            try {
              await onMins(next);
              setPanel(null);
            } catch (err) {
              setError(`Saved on this device only. ${(err as Error).message}`);
            } finally {
              setBusy(false);
            }
          }}
        >
          <p id={`${uid}-edit`} className="dots-panel-title">
            {goalsOnly ? "Your daily goals" : "Your items"}
          </p>
          <ul>
            {items.map((c) => {
              const am = amountOf(c);
              const name = am?.kind === "steps" ? "Steps" : categoryName(c.name);
              return (
                <li key={c.id} className="edit-row">
                  <span className="edit-name">
                    <span aria-hidden="true">{categoryEmoji(c.name)} </span>
                    {name}
                  </span>
                  {am && (
                    <label className="edit-min">
                      <span>{goalsOnly ? "Goal" : "Min"} a day ({am.unit})</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        value={drafts[c.id] ?? ""}
                        onChange={(e) => setDrafts((d) => ({ ...d, [c.id]: e.target.value }))}
                      />
                    </label>
                  )}
                  {!goalsOnly && <button
                    type="button"
                    className="edit-remove"
                    disabled={busy}
                    aria-label={`Remove ${name}`}
                    onClick={async () => {
                      setBusy(true);
                      setError(null);
                      try {
                        await api.removeCategory(c.id);
                        setNote(`Removed ${name}. Add it again any time from this menu.`);
                        onItemsChanged();
                      } catch (err) {
                        setError((err as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Remove
                  </button>}
                </li>
              );
            })}
          </ul>
          {error && <p className="error">{error}</p>}
          <p role="status" className="quick-note">
            {note}
          </p>
          <div className="dots-actions">
            <button type="submit" className="primary-button" disabled={busy}>
              Save
            </button>
            <button type="button" className="text-button" onClick={() => setPanel(null)}>
              Close
            </button>
          </div>
          {!goalsOnly && <Link href="/categories/" className="edit-more">
            More item settings
          </Link>}
        </form>
      )}
      {panel === "add" && (
        <form
          className="dots-panel"
          aria-labelledby={`${uid}-add`}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await api.addCategory(name, true);
              setName("");
              setPanel(null);
              onItemsChanged();
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label id={`${uid}-add`} htmlFor={`${uid}-name`} className="dots-panel-title">
            What else do you want to track?
          </label>
          <input id={`${uid}-name`} type="text" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="For example, Water" autoFocus />
          {error && <p className="error">{error}</p>}
          <div className="dots-actions">
            <button type="submit" className="primary-button" disabled={busy || !name.trim()}>
              {busy ? "Adding…" : "Add"}
            </button>
            <button type="button" className="text-button" onClick={() => setPanel(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/** Dec 29 (his call): the ⋯ menu's settings. The look follows the device unless he picks Light or Dark here;
 *  the pick is kept on this device (the boot script in lib/theme.ts applies it before the page paints). */
const MODE_KEY = "accountability:mode";
function ThemeMenu({ id }: { id: string }) {
  const [mode, setMode] = useState<"auto" | "light" | "dark">("auto");
  useEffect(() => {
    const m = localStorage.getItem(MODE_KEY);
    setMode(m === "light" || m === "dark" ? m : "auto");
  }, []);
  const choose = (m: "auto" | "light" | "dark") => {
    if (m === mode) return;
    if (m === "auto") localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, m);
    const u = new URL(location.href);
    u.searchParams.delete("mode");
    location.replace(u.toString());
  };
  const opts: { id: "auto" | "light" | "dark"; label: string }[] = [
    { id: "auto", label: "Follow my device" },
    { id: "light", label: "Light" },
    { id: "dark", label: "Dark" },
  ];
  return (
    <div id={id} className="dots-list theme-menu" role="group" aria-label="Theme">
      <p className="theme-menu-title">Theme</p>
      {opts.map((o) => (
        <button key={o.id} type="button" aria-pressed={mode === o.id} onClick={() => choose(o.id)}>
          <span aria-hidden="true">{mode === o.id ? "● " : "○ "}</span>
          {o.label}
        </button>
      ))}
    </div>
  );
}
