"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { api } from "@/lib/api";
import { workoutApi } from "@/lib/workoutApi";
import {
  isCookingName,
  isMeditationName,
  leaderboard,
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
import { isStepsCategory, isWeightItem, type Category, type CheckIn } from "@/lib/store/types";
import { isWorkoutCategory, type WorkoutLog } from "@/lib/workouts";

type Props = {
  today: string;
  categories: Category[];
  userName: string;
  /** Changes whenever something was ticked or logged elsewhere on the page, so the numbers reload. */
  refreshKey: number;
  /** Something was logged here: the page's checklist should reload. */
  onLogged: () => void;
};

/** Positive running totals, a quick way to log, and a friendly board with friends. Replaces the calendar in the demo. */
export function ActivityDashboard({ today, categories, userName, refreshKey, onLogged }: Props) {
  const [range, setRange] = useState<Range>("month");
  const [checkIns, setCheckIns] = useState<CheckIn[] | null>(null);
  const [logs, setLogs] = useState<WorkoutLog[] | null>(null);
  const [mine, setMine] = useState(0);

  useEffect(() => {
    let live = true;
    Promise.all([api.checkIns(loadStart(today), today), workoutApi.history()]).then(
      ([c, l]) => {
        if (!live) return;
        setCheckIns(c);
        setLogs(l);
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

  const list = checkIns && logs ? totals(categories, checkIns, logs, rangeStart(range, today), today) : null;
  const board = checkIns ? leaderboard(userName || "You", weekPoints(categories, checkIns, today), today) : null;

  return (
    <div className="activity">
      <section className="activity-card" aria-labelledby="totals-heading">
        <div className="activity-head">
          <h2 id="totals-heading">Your numbers</h2>
        </div>
        <div className="range-switch" role="group" aria-label="Show totals for">
          {RANGES.map((r) => (
            <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
        {list === null ? (
          <p role="status">Adding up your numbers…</p>
        ) : (
          <ul className="totals">
            {list.map((t) => (
              <li key={t.key}>
                <span className="total-emoji" aria-hidden="true">
                  {t.emoji}
                </span>
                <strong>{t.value}</strong>
                <span>{t.label}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <QuickLog today={today} categories={categories} checkIns={checkIns ?? []} onLogged={logged} />

      {board && (
        <section className="activity-card" aria-labelledby="board-heading">
          <div className="activity-head">
            <h2 id="board-heading">Friends this week</h2>
            <span className="activity-note">Sample friends</span>
          </div>
          <p className="quote">
            <span aria-hidden="true">✨ </span>
            {lineOfTheDay(today)}
          </p>
          <Board board={board} />
          <p className="standing">{standing(board)}</p>
        </section>
      )}
    </div>
  );
}

function Board({ board }: { board: ReturnType<typeof leaderboard> }) {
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
              {p.points} <span className="visually-hidden">points</span>
              <span aria-hidden="true">pts</span>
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

type Form = "run" | "ride" | "walk" | "steps" | "meditation" | null;

/** One tap for yes-or-no items, a small form for the ones with a number. */
function QuickLog({
  today,
  categories,
  checkIns,
  onLogged,
}: {
  today: string;
  categories: Category[];
  checkIns: CheckIn[];
  onLogged: () => void;
}) {
  const uid = useId();
  const [open, setOpen] = useState<Form>(null);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const workout = categories.find((c) => isWorkoutCategory(c.name));
  const steps = categories.find((c) => isStepsCategory(c.name));
  const meditation = categories.find((c) => isMeditationName(c.name));
  const ticks = categories.filter((c) => c !== workout && c !== steps && c !== meditation && !isWeightItem(c));
  const todays = (id: string) => checkIns.find((r) => r.date === today && r.categoryId === id);

  function show(f: Form) {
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
    if (open === "steps" && steps) {
      if (!Number.isInteger(x) || x <= 0) return setNote("Enter today's steps as a whole number.");
      return run(() => api.setSteps(today, steps.id, x), `${x.toLocaleString()} steps saved for today.`);
    }
    if (open === "meditation" && meditation) {
      if (!(x > 0)) return setNote("Enter the minutes you meditated.");
      const before = todays(meditation.id)?.value ?? 0;
      return run(() => api.setAmount(today, meditation.id, before + x), `${x} minutes of meditation added. Nice and calm.`);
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

  const chip = (f: Form, emoji: string, text: string) => (
    <button type="button" className="quick-chip" aria-expanded={open === f} onClick={() => show(f)}>
      <span aria-hidden="true">{emoji}</span> {text}
    </button>
  );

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
            {chip("walk", "🚶", "Walk")}
            <Link className="quick-chip" href={`/category/?id=${encodeURIComponent(workout.id)}`}>
              <span aria-hidden="true">🏋️</span> Strength
            </Link>
          </>
        )}
        {steps && chip("steps", "👟", "Steps")}
        {meditation && chip("meditation", "🧘", "Meditation")}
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
      {open === "walk" && form("Log a walk", "Minutes")}
      {open === "steps" && form("Log today's steps", "Steps today")}
      {open === "meditation" && form("Log meditation", "Minutes")}
      <p role="status" className="quick-note">
        {note}
      </p>
    </section>
  );
}
