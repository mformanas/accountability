"use client";

import type { CSSProperties } from "react";
import { categoryName, type Category } from "@/lib/store/types";
import { categoryEmoji } from "@/lib/fun";
import { fromISO } from "@/lib/dates";
import { GOALS, goalStatus, monthRange, periodGoal, weekOf, type PeriodGoal } from "@/lib/goals";

type Props = {
  today: string;
  categories: Category[];
  isDone: (date: string, categoryId: string) => boolean;
};

const short = (s: string) => fromISO(s).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const pct = (n: number, of: number) => `${of > 0 ? Math.min(100, Math.round((n / of) * 100)) : 0}%`;

/** Today's, this week's and this month's goal, each with how far along it is. Replaces the calendar in the demo. */
export function GoalsDashboard({ today, categories, isDone }: Props) {
  const counted = categories.filter((c) => c.counts);
  const ids = counted.map((c) => c.id);
  const nameOf = new Map(counted.map((c) => [c.id, categoryName(c.name)]));

  if (counted.length === 0) {
    return (
      <section className="goals card" aria-labelledby="goals-heading">
        <h2 id="goals-heading">Your goals</h2>
        <p className="hint">Mark at least one item as counting toward the day to see your goals here.</p>
      </section>
    );
  }

  const doneToday = counted.filter((c) => isDone(today, c.id));
  const left = counted.filter((c) => !isDone(today, c.id));
  const dayMet = left.length === 0;
  const week = periodGoal(weekOf(today), today, GOALS.weekDays, ids, isDone);
  const month = periodGoal(monthRange(today), today, GOALS.monthDays, ids, isDone);
  const monthName = fromISO(today).toLocaleDateString(undefined, { month: "long" });

  return (
    <section className="goals" aria-labelledby="goals-heading">
      <h2 id="goals-heading" className="visually-hidden">
        Your goals
      </h2>
      <article className={`goal-card${dayMet ? " met" : ""}`} aria-labelledby="goal-day">
        <header>
          <h3 id="goal-day">Today</h3>
          <span className="goal-target">Finish all {counted.length}</span>
        </header>
        <p className="goal-number">
          <strong>{doneToday.length}</strong> of {counted.length} done
        </p>
        <Bar value={doneToday.length} of={counted.length} met={dayMet} />
        <p className={`goal-status ${dayMet ? "met" : "on"}`}>
          {dayMet ? (
            <>
              Day finished <span aria-hidden="true">🎉</span>
            </>
          ) : (
            <>Left: {left.map((c) => categoryName(c.name)).join(", ")}</>
          )}
        </p>
      </article>
      <PeriodCard
        id="goal-week"
        title="This week"
        range={`${short(week.from)} to ${short(week.to)}`}
        goal={week}
        period="week"
        nameOf={nameOf}
      />
      <PeriodCard id="goal-month" title={monthName} range={`${month.length} days`} goal={month} period="month" nameOf={nameOf} />
    </section>
  );
}

function PeriodCard({
  id,
  title,
  range,
  goal,
  period,
  nameOf,
}: {
  id: string;
  title: string;
  range: string;
  goal: PeriodGoal;
  period: "week" | "month";
  nameOf: Map<string, string>;
}) {
  const status = goalStatus(goal, period);
  const met = status.tone === "met";
  return (
    <article className={`goal-card${met ? " met" : ""}`} aria-labelledby={id}>
      <header>
        <h3 id={id}>{title}</h3>
        <span className="goal-target">
          {goal.goal} finished days · {range}
        </span>
      </header>
      <p className="goal-number">
        <strong>{goal.finished}</strong> of {goal.goal} days
      </p>
      <Bar value={goal.finished} of={goal.goal} met={met} pace={goal.pace} />
      <p className={`goal-status ${status.tone}`}>
        {status.text}
        {met && <span aria-hidden="true"> 🎉</span>}
      </p>
      <p className="goal-items-head" aria-hidden="true">
        Days done so far
      </p>
      <ul className="goal-items" aria-label={`Days each item was done, ${title.toLowerCase()}`}>
        {goal.items.map((it) => {
          const name = nameOf.get(it.id) ?? it.id;
          return (
            <li key={it.id}>
              <span className="goal-item-name">
                <span aria-hidden="true">{categoryEmoji(name)} </span>
                {name}
              </span>
              <span className="goal-item-bar" aria-hidden="true">
                <span style={{ width: pct(it.days, goal.elapsed) }} />
              </span>
              <span className="goal-item-days">
                {it.days} of {goal.elapsed}
              </span>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

/** A progress bar. With a pace, a thin mark shows where an even pace toward the goal would be by today. */
function Bar({ value, of, met, pace }: { value: number; of: number; met: boolean; pace?: number }) {
  return (
    <div className={`goal-bar${met ? " met" : ""}`} aria-hidden="true">
      <span className="goal-bar-fill" style={{ width: pct(value, of) }} />
      {pace !== undefined && !met && pace > 0 && (
        <span className="goal-bar-pace" style={{ left: pct(pace, of) } as CSSProperties} title="Pace for today" />
      )}
    </div>
  );
}
