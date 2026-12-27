"use client";

import { useId, useState } from "react";
import { api } from "@/lib/api";
import { categoryEmoji } from "@/lib/fun";
import { fromISO } from "@/lib/dates";
import { GOALS } from "@/lib/goals";
import { saveGoals } from "@/lib/goalSettings";
import { isWeightName, STEPS_CATEGORY, type Category } from "@/lib/store/types";
import { GoalsEditor } from "./GoalsDashboard";

type Choice = { name: string; hint: string; custom?: boolean };

/** Things people often track. Names match the app's special items (Workout, 7k steps, Weight). */
const SUGGESTED: Choice[] = [
  { name: "Workout", hint: "Log workouts and see your stats" },
  { name: STEPS_CATEGORY, hint: "Walk 7,000 steps, from Apple Health or by hand" },
  { name: "Healthy eating", hint: "Eat the way you planned" },
  { name: "Protein", hint: "Hit your protein for the day" },
  { name: "Water", hint: "Drink enough water" },
  { name: "Sleep", hint: "Get a full night's sleep" },
  { name: "Weight", hint: "Log your weight and see the trend" },
  { name: "Books", hint: "Read a little every day" },
  { name: "Meditation", hint: "Take a few quiet minutes" },
  { name: "Cooking", hint: "Cook at home" },
];

/**
 * First run: pick what to track from a list (or add your own), then set goals. The picked items become the
 * daily checklist; every one counts toward the day except Weight, which is a log of its own.
 */
export function Onboarding({ today, onDone }: { today: string; onDone: (categories: Category[]) => void }) {
  const uid = useId();
  const [choices, setChoices] = useState<Choice[]>(SUGGESTED);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [own, setOwn] = useState("");
  const [ownError, setOwnError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<Category[] | null>(null);

  const key = (n: string) => n.trim().toLowerCase();
  const toggle = (name: string, on: boolean) =>
    setPicked((p) => {
      const next = new Set(p);
      if (on) next.add(key(name));
      else next.delete(key(name));
      return next;
    });

  function addOwn() {
    const name = own.trim().replace(/\s+/g, " ");
    if (!name) return setOwnError("Type what you want to track.");
    if (name.length > 40) return setOwnError("Keep it to 40 characters or fewer.");
    setOwnError(null);
    if (!choices.some((c) => key(c.name) === key(name))) setChoices((cs) => [...cs, { name, hint: "Your own item", custom: true }]);
    toggle(name, true);
    setOwn("");
  }

  async function create() {
    setBusy(true);
    setError(null);
    try {
      for (const c of choices) {
        if (!picked.has(key(c.name))) continue;
        await api.addCategory(c.name, !isWeightName(c.name));
      }
      setMade(await api.categories());
    } catch (e) {
      setError(`Couldn't save your list. ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  if (made) {
    const counting = made.filter((c) => c.counts).length;
    const finish = () => onDone(made);
    return (
      <section className="onboarding" aria-labelledby={`${uid}-goals`}>
        <p className="onboarding-step">Step 2 of 2</p>
        <h2 id={`${uid}-goals`}>Set your goals</h2>
        {counting === 0 ? (
          <>
            <p className="hint">Nothing you picked counts toward the day, so there are no goals to set yet.</p>
            <button type="button" className="primary-button" onClick={finish}>
              Go to my dashboard
            </button>
          </>
        ) : (
          <GoalsEditor
            goals={GOALS}
            items={counting}
            today={today}
            monthName={fromISO(today).toLocaleDateString(undefined, { month: "long" })}
            title={null}
            labelledBy={`${uid}-goals`}
            saveLabel="Save and start"
            cancelLabel="Skip for now"
            onCancel={finish}
            onSave={(g) => {
              saveGoals(g).catch(() => {});
              finish();
            }}
          />
        )}
      </section>
    );
  }

  return (
    <section className="onboarding" aria-labelledby={`${uid}-pick`}>
      <p className="onboarding-step">Step 1 of 2</p>
      <h2 id={`${uid}-pick`}>What do you want to track?</h2>
      <p className="hint">Pick as many as you like. You can change the list later.</p>
      <ul className="onboarding-list">
        {choices.map((c) => {
          const on = picked.has(key(c.name));
          const id = `${uid}-${key(c.name).replace(/\W+/g, "-")}`;
          return (
            <li key={c.name} className={on ? "on" : undefined}>
              <input id={id} type="checkbox" checked={on} onChange={(e) => toggle(c.name, e.target.checked)} />
              <label htmlFor={id}>
                <span className="onboarding-emoji" aria-hidden="true">
                  {categoryEmoji(c.name)}
                </span>
                <span className="onboarding-text">
                  <strong>{c.name}</strong>
                  <small>{c.hint}</small>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <form
        className="onboarding-own"
        onSubmit={(e) => {
          e.preventDefault();
          addOwn();
        }}
      >
        <label htmlFor={`${uid}-own`}>Something else?</label>
        <div className="onboarding-own-row">
          <input
            id={`${uid}-own`}
            type="text"
            value={own}
            maxLength={60}
            placeholder="For example, Stretching"
            aria-describedby={ownError ? `${uid}-own-error` : undefined}
            onChange={(e) => setOwn(e.target.value)}
          />
          <button type="submit" className="text-button">
            Add
          </button>
        </div>
        {ownError && (
          <p id={`${uid}-own-error`} className="error">
            {ownError}
          </p>
        )}
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="onboarding-actions">
        <button type="button" className="primary-button" disabled={picked.size === 0 || busy} onClick={create}>
          {busy ? "Saving…" : picked.size === 0 ? "Pick at least one" : `Track ${picked.size} ${picked.size === 1 ? "item" : "items"}`}
        </button>
      </div>
    </section>
  );
}
