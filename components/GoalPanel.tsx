"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { rangeStart } from "@/lib/activity";
import { describeGoal, goalLines, loadGoals, type Goals, type HabitGoalKind } from "@/lib/goals";
import type { Category, CheckIn } from "@/lib/store/types";
import type { WorkoutLog } from "@/lib/workouts";
import { currentTheme, isAnime } from "@/lib/theme";

const KINDS = new Set(["steps", "workouts", "run", "ride", "swim", "protein"]);

/** A habit page's goals for the picked period (comic preview): one row per goal with a bar, ticked when met. */
export function GoalPanel({ kind, range, today, categories, checkIns, logs }: { kind: string; range: string; today: string; categories: Category[]; checkIns: CheckIn[]; logs: WorkoutLog[] }) {
  const [goals, setGoals] = useState<Goals | null>(null);
  const [daily, setDaily] = useState<Record<string, string>[]>([]);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const c = currentTheme() === "manga" && !isAnime();
    setOn(c);
    if (c) loadGoals().then((g) => setGoals(g.goals), () => setGoals({}));
  }, []);
  useEffect(() => {
    if (!on || kind !== "protein") return;
    let live = true;
    api.healthRows(rangeStart("year", today), today).then((h) => live && setDaily(h.daily), () => {});
    return () => {
      live = false;
    };
  }, [on, kind, today]);
  if (!on || !goals || !KINDS.has(kind) || range === "all") return null;
  const r = range as "week" | "month" | "year";
  const lines = goalLines(kind as HabitGoalKind, goals, r, rangeStart(r, today), today, { categories, checkIns, logs, healthDaily: daily });
  const period = r === "week" ? "this week" : r === "month" ? "this month" : "this year";
  return (
    <section className="goal-panel" aria-label={`Goals ${period}`}>
      <h2 className="goal-panel-title">Goals {period}</h2>
      {lines.length === 0 ? (
        <p className="hint">
          No goals set for this yet. <Link href="/goals/">Set goals</Link>
        </p>
      ) : (
        <ul>
          {lines.map((l) => (
            <li key={l.key} className={l.met ? "met" : undefined}>
              <span className="goal-name">
                {l.met && <span aria-hidden="true">✓ </span>}
                {l.label}
              </span>
              <span className="goal-bar" aria-hidden="true">
                <span style={{ width: `${Math.min(100, Math.round((l.done / l.target) * 100))}%` }} />
              </span>
              <span className="goal-num">{describeGoal(l)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
