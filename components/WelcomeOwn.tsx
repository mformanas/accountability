"use client";

import { useId, useRef, useState } from "react";
import { HOME_MEAL, isHomeMeal } from "@/lib/activity";
import { todayISO } from "@/lib/dates";
import { isOptionsGoal, optionNames } from "@/lib/goalOptions";
import { goalKind, newRaceId, type CustomGoal } from "@/lib/racePlan";
import { OwnGoalForm } from "./OwnGoalForm";
import log from "./QuickLogPage.module.css";
import goalsCss from "./SetGoalsCalendar.module.css";
import css from "./Welcome.module.css";
import { IconAction } from "./workout/IconAction";

// The setup's screen for their own daily goals. The form is the one behind "Add your own goal" on Set goals, and the
// examples open it filled in. Home meals is the exception: its options (Breakfast, Lunch and Dinner) are there already, so
// a tap adds it, and its pencil changes them. Each goal is saved as it's added.

const IDEAS: { label: string; goal: Omit<CustomGoal, "id"> }[] = [
  { label: "Meditation", goal: { name: "Meditate", unit: "", kind: "check" } },
  { label: "Home meals", goal: { name: HOME_MEAL, unit: "" } },
  { label: "Reading", goal: { name: "Read", target: 20, unit: "pages", kind: "track" } },
  { label: "Water", goal: { name: "Water", target: 2, unit: "L", kind: "track" } },
  { label: "Stretching", goal: { name: "Stretch", unit: "", kind: "check" } },
];
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function OwnGoals({ goals, change, next }: { goals: CustomGoal[]; change: (g: CustomGoal[]) => Promise<void>; next: () => Promise<void> }) {
  const id = useId();
  const title = useRef<HTMLHeadingElement>(null);
  const [form, setForm] = useState<{ goal: CustomGoal; isNew: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = async (list: CustomGoal[]) => {
    try {
      await change(list);
      setError(null);
      setForm(null);
      title.current?.focus({ preventScroll: true });
    } catch {
      setError("That didn't save. Check your connection and try again.");
    }
  };
  const start = (g: Omit<CustomGoal, "id">) => {
    setError(null);
    const goal: CustomGoal = { id: newRaceId(), ...g };
    if (isHomeMeal(g.name)) void save([...goals, { ...goal, since: todayISO() }]);
    else setForm({ goal, isNew: true });
  };
  const ideas = IDEAS.filter((x) => !goals.some((g) => same(g.name, x.goal.name)));
  const on = () => {
    if (form) return setError("Save or cancel the goal you're adding first.");
    void next();
  };
  const sets = goals.filter(isOptionsGoal);
  const all = sets.some((g) => g.count === "all");
  const any = sets.some((g) => g.count !== "all");
  const about = (g: CustomGoal) =>
    isOptionsGoal(g) ? `${optionNames(g)}${g.count === "all" ? ", all of them" : ""}` : goalKind(g) === "check" ? "yes or no, each day" : `${(g.target ?? 0).toLocaleString("en-US")}${g.unit.trim() ? ` ${g.unit.trim()}` : ""} a day`;
  return (
    <section className={`${log.card} ${css.card}`} aria-labelledby={id}>
      <h2 id={id} ref={title} tabIndex={-1}>
        Your own goals
      </h2>
      <p className={css.line}>Start from one of these, or make your own with Something else.</p>
      {goals.length > 0 && (
        <div className={`${goalsCss.customList} ${css.own}`}>
          {goals.map((g) =>
            form && !form.isNew && form.goal.id === g.id ? null : (
              <div key={g.id} className={goalsCss.raceRow} data-priority="W">
                <span className={goalsCss.raceLine}>
                  <b>{g.name}</b> · {about(g)}
                </span>
                <span className={goalsCss.raceIcons}>
                  <IconAction kind="edit" label={`Edit ${g.name}`} className={goalsCss.iconAct} onClick={() => setForm({ goal: g, isNew: false })} />
                  <IconAction kind="remove" label={`Delete ${g.name}`} className={goalsCss.iconAct} onClick={() => save(goals.filter((x) => x.id !== g.id))} />
                </span>
              </div>
            ),
          )}
        </div>
      )}
      {!form && sets.length > 0 && <p className={css.small}>Options show as boxes on your dashboard. The goal is done for the day once you log {any && all ? "any one of them, or all where it says so" : all ? "all of them" : "any one of them"}.</p>}
      {form ? (
        <OwnGoalForm
          key={form.goal.id}
          start={form.goal}
          isNew={form.isNew}
          taken={goals.filter((x) => x.id !== form.goal.id).map((x) => x.name)}
          onSave={(g) => save(form.isNew ? [...goals, g] : goals.map((x) => (x.id === g.id ? g : x)))}
          onCancel={() => {
            setForm(null);
            setError(null);
          }}
        />
      ) : (
        <div className={css.ideas} role="group" aria-label="Add a goal">
          {ideas.map((x) => (
            <button key={x.label} type="button" onClick={() => start(x.goal)}>
              <span aria-hidden="true">+ </span>
              {x.label}
            </button>
          ))}
          <button type="button" onClick={() => start({ name: "", unit: "", kind: "track" })}>
            <span aria-hidden="true">+ </span>
            Something else
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className={`${log.err} ${css.err}`}>
          {error}
        </p>
      )}
      <div className={`${log.saveRow} ${css.actions}`}>
        {goals.length || form ? (
          <button type="button" className="primary-button" onClick={on}>
            Next
          </button>
        ) : (
          <button type="button" onClick={on}>
            Skip
          </button>
        )}
      </div>
    </section>
  );
}
