"use client";

import { type CSSProperties, type ReactNode, useEffect, useId, useState } from "react";
import { categoryName, type Category } from "@/lib/store/types";
import { categoryEmoji } from "@/lib/fun";
import { fromISO } from "@/lib/dates";
import {
  dayNeed,
  GOALS,
  goalStatus,
  monthRange,
  periodGoal,
  suggestedMonth,
  weekOf,
  type Goals,
  type PeriodGoal,
} from "@/lib/goals";
import { cachedGoals, loadGoals, saveGoals } from "@/lib/goalSettings";

type Props = {
  today: string;
  categories: Category[];
  isDone: (date: string, categoryId: string) => boolean;
};

const short = (s: string) => fromISO(s).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const pct = (n: number, of: number) => `${of > 0 ? Math.min(100, Math.round((n / of) * 100)) : 0}%`;
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** Today's, this week's and this month's goal, each with how far along it is, and a way to set them. */
export function GoalsDashboard({ today, categories, isDone }: Props) {
  const [goals, setGoals] = useState<Goals>(GOALS);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    setGoals(cachedGoals());
    return loadGoals(setGoals);
  }, []);

  async function save(next: Goals, message: string) {
    setGoals(next);
    setNote(null);
    try {
      await saveGoals(next);
      setNote(message);
    } catch (e) {
      setNote(`Saved on this device only. ${(e as Error).message}`);
    }
  }

  const counted = categories.filter((c) => c.counts);
  const ids = counted.map((c) => c.id);
  const nameOf = new Map(counted.map((c) => [c.id, categoryName(c.name)]));
  const monthName = fromISO(today).toLocaleDateString(undefined, { month: "long" });

  const head = (
    <div className="goals-head">
      <h2 id="goals-heading">Your goals</h2>
      {counted.length > 0 && !editing && (
        <button type="button" className="text-button" onClick={() => setEditing(true)}>
          Set goals
        </button>
      )}
    </div>
  );

  if (counted.length === 0) {
    return (
      <section className="goals" aria-labelledby="goals-heading">
        {head}
        <p className="hint">Mark at least one item as counting toward the day to see your goals here.</p>
      </section>
    );
  }

  const need = dayNeed(goals, counted.length);
  const doneToday = counted.filter((c) => isDone(today, c.id));
  const left = counted.filter((c) => !isDone(today, c.id));
  const dayMet = doneToday.length >= need;
  const week = periodGoal(weekOf(today), today, goals.week, ids, isDone, need);
  const month = periodGoal(monthRange(today), today, goals.month, ids, isDone, need);
  const suggestion = suggestedMonth(goals.week, today);

  return (
    <section className="goals" aria-labelledby="goals-heading">
      {head}
      <p role="status" className="goals-note" hidden={!note}>
        {note}
      </p>
      {editing && (
        <GoalsEditor
          goals={goals}
          items={counted.length}
          today={today}
          monthName={monthName}
          onCancel={() => setEditing(false)}
          onSave={(g) => {
            setEditing(false);
            save(g, "Goals saved.");
          }}
        />
      )}
      <div className="goals-cards">
        <article className={`goal-card${dayMet ? " met" : ""}`} aria-labelledby="goal-day">
          <header>
            <h3 id="goal-day">Today</h3>
            <span className="goal-target">
              {need === counted.length ? `Finish all ${counted.length}` : `Finish ${need} of ${counted.length}`}
            </span>
          </header>
          <p className="goal-number">
            <strong>{Math.min(doneToday.length, need)}</strong> of {need} done
          </p>
          <Bar value={doneToday.length} of={need} met={dayMet} />
          <p className={`goal-status ${dayMet ? "met" : "on"}`}>
            {dayMet ? (
              <>
                Day finished <span aria-hidden="true">🎉</span>
              </>
            ) : (
              <>
                {need - doneToday.length} to go. Left: {left.map((c) => categoryName(c.name)).join(", ")}
              </>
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
        <PeriodCard id="goal-month" title={monthName} range={days(month.length)} goal={month} period="month" nameOf={nameOf}>
          {suggestion.value !== goals.month && !editing && (
            <div className="goal-suggest">
              <p>
                Your weekly goal of {days(goals.week)} works out to <strong>{days(suggestion.value)}</strong> in {monthName}.
              </p>
              <button
                type="button"
                className="text-button"
                onClick={() => save({ ...goals, month: suggestion.value }, `Monthly goal set to ${days(suggestion.value)}.`)}
              >
                Accept {suggestion.value}
              </button>
            </div>
          )}
        </PeriodCard>
      </div>
    </section>
  );
}

/** Set the three goals. The monthly one is suggested from the weekly one; it changes only when accepted. */
export function GoalsEditor({
  goals,
  items,
  today,
  monthName,
  onCancel,
  onSave,
  title = "Set your goals",
  saveLabel = "Save goals",
  cancelLabel = "Cancel",
  labelledBy,
}: {
  goals: Goals;
  items: number;
  today: string;
  monthName: string;
  onCancel: () => void;
  onSave: (g: Goals) => void;
  /** null leaves the heading out (the caller has one; pass its id as labelledBy). */
  title?: string | null;
  labelledBy?: string;
  saveLabel?: string;
  cancelLabel?: string;
}) {
  const uid = useId();
  const [day, setDay] = useState(dayNeed(goals, items));
  const [week, setWeek] = useState(goals.week);
  const [month, setMonth] = useState(goals.month);
  const suggestion = suggestedMonth(week, today);
  const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

  return (
    <form
      className="goals-editor"
      aria-labelledby={labelledBy ?? `${uid}-h`}
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ day: day >= items ? null : day, week, month });
      }}
    >
      {title !== null && <h3 id={`${uid}-h`}>{title}</h3>}
      <div className="goals-fields">
        <label htmlFor={`${uid}-day`}>
          <span>Daily</span>
          <small>Items to finish each day, out of the {items} that count</small>
        </label>
        <select id={`${uid}-day`} value={day} onChange={(e) => setDay(Number(e.target.value))}>
          {range(items).map((n) => (
            <option key={n} value={n}>
              {n === items ? `All ${items}` : n}
            </option>
          ))}
        </select>

        <label htmlFor={`${uid}-week`}>
          <span>Weekly</span>
          <small>Days to finish each week</small>
        </label>
        <select id={`${uid}-week`} value={week} onChange={(e) => setWeek(Number(e.target.value))}>
          {range(7).map((n) => (
            <option key={n} value={n}>
              {days(n)}
            </option>
          ))}
        </select>

        <label htmlFor={`${uid}-month`}>
          <span>Monthly</span>
          <small>Days to finish each month</small>
        </label>
        <select id={`${uid}-month`} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {range(31).map((n) => (
            <option key={n} value={n}>
              {days(n)}
            </option>
          ))}
        </select>
      </div>
      {suggestion.value !== month && (
        <div className="goal-suggest">
          <p>
            {days(week)} a week works out to <strong>{days(suggestion.value)}</strong> in {monthName}.
          </p>
          <button type="button" className="text-button" onClick={() => setMonth(suggestion.value)}>
            Accept {suggestion.value}
          </button>
        </div>
      )}
      <div className="goals-actions">
        <button type="submit" className="primary-button">
          {saveLabel}
        </button>
        <button type="button" className="text-button" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    </form>
  );
}

function PeriodCard({
  id,
  title,
  range,
  goal,
  period,
  nameOf,
  children,
}: {
  id: string;
  title: string;
  range: string;
  goal: PeriodGoal;
  period: "week" | "month";
  nameOf: Map<string, string>;
  children?: ReactNode;
}) {
  const status = goalStatus(goal, period);
  const met = status.tone === "met";
  return (
    <article className={`goal-card${met ? " met" : ""}`} aria-labelledby={id}>
      <header>
        <h3 id={id}>{title}</h3>
        <span className="goal-target">{range}</span>
      </header>
      <p className="goal-number">
        <strong>{goal.finished}</strong> of {days(goal.goal)}
      </p>
      <Bar value={goal.finished} of={goal.goal} met={met} pace={goal.pace} />
      <p className={`goal-status ${status.tone}`}>
        {status.text}
        {met && <span aria-hidden="true"> 🎉</span>}
      </p>
      {children}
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
