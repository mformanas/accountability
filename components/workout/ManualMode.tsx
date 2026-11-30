"use client";

import { FormEvent, useMemo, useState } from "react";
import { todayISO } from "@/lib/dates";
import { EXERCISES, getExercise, WorkoutItem } from "@/lib/workouts";

type Props = {
  items: WorkoutItem[];
  setItems: (items: WorkoutItem[]) => void;
  name: string;
  setName: (name: string) => void;
  onLog: (date: string) => Promise<void>;
  onSaveFavorite: () => Promise<void>;
};

const GROUPS = [...new Set(EXERCISES.map((e) => e.group))];

const defaults = (exerciseId: string): WorkoutItem => {
  const m = getExercise(exerciseId)?.measure;
  if (m === "cardio") return { exerciseId, minutes: 20 };
  if (m === "time") return { exerciseId, sets: 3, seconds: 30 };
  return { exerciseId, sets: 3, reps: 10 };
};

export function ManualMode({ items, setItems, name, setName, onLog, onSaveFavorite }: Props) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [date, setDate] = useState(todayISO);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const matches = useMemo(
    () =>
      EXERCISES.filter(
        (e) =>
          (!group || e.group === group) &&
          (!query || `${e.name} ${e.equipment}`.toLowerCase().includes(query.toLowerCase())),
      ),
    [query, group],
  );

  const update = (i: number, patch: Partial<WorkoutItem>) =>
    setItems(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));

  async function run(action: () => Promise<void>, ok: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ kind: "ok", text: ok });
    } catch (e) {
      setMessage({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    run(() => onLog(date), "Workout logged and ticked off for that day.");
  }

  const num = (v: string) => (v === "" ? undefined : Number(v));

  return (
    <div className="manual">
      <section aria-labelledby="pick-heading">
        <h3 id="pick-heading">Choose exercises</h3>
        <div className="filters">
          <div>
            <label htmlFor="ex-search">Search</label>
            <input id="ex-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div>
            <label htmlFor="ex-group">Body area</label>
            <select id="ex-group" value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="">All</option>
              {GROUPS.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </div>
        </div>
        <p className="hint" role="status">
          {matches.length} {matches.length === 1 ? "exercise" : "exercises"}
        </p>
        <ul className="exercise-list">
          {matches.map((e) => (
            <li key={e.id}>
              <span>
                {e.name} <span className="hint">· {e.equipment}</span>
              </span>
              <button type="button" className="text-button" onClick={() => setItems([...items, defaults(e.id)])}>
                Add<span className="visually-hidden"> {e.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={submit} aria-labelledby="your-workout-heading" className="your-workout">
        <h3 id="your-workout-heading">Your workout</h3>
        {items.length === 0 ? (
          <p>Add exercises from the list to build your workout.</p>
        ) : (
          <ol className="builder">
            {items.map((it, i) => {
              const ex = getExercise(it.exerciseId);
              const id = `it-${i}`;
              return (
                <li key={i}>
                  <fieldset>
                    <legend>{ex?.name}</legend>
                    {ex?.measure === "cardio" ? (
                      <Field id={`${id}-min`} label="Minutes" value={it.minutes} onChange={(v) => update(i, { minutes: num(v) })} />
                    ) : (
                      <>
                        <Field id={`${id}-sets`} label="Sets" value={it.sets} onChange={(v) => update(i, { sets: num(v) })} />
                        {ex?.measure === "time" ? (
                          <Field id={`${id}-sec`} label="Seconds" value={it.seconds} onChange={(v) => update(i, { seconds: num(v) })} />
                        ) : (
                          <Field id={`${id}-reps`} label="Reps" value={it.reps} onChange={(v) => update(i, { reps: num(v) })} />
                        )}
                        <Field id={`${id}-wt`} label="Weight (lb)" value={it.weight} onChange={(v) => update(i, { weight: num(v) })} />
                      </>
                    )}
                    <button type="button" className="danger-button" onClick={() => setItems(items.filter((_, j) => j !== i))}>
                      Remove<span className="visually-hidden"> {ex?.name}</span>
                    </button>
                  </fieldset>
                </li>
              );
            })}
          </ol>
        )}

        <div className="filters">
          <div>
            <label htmlFor="wk-name">Name (needed to save as a favorite)</label>
            <input id="wk-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Leg day" />
          </div>
          <div>
            <label htmlFor="wk-date">Date</label>
            <input id="wk-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
        </div>

        {message && (
          <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "error" : "success"}>
            {message.text}
          </p>
        )}
        <div className="row">
          <button type="submit" className="primary-button" disabled={busy || items.length === 0}>
            Log workout
          </button>
          <button
            type="button"
            className="text-button"
            disabled={busy || items.length === 0}
            onClick={() => run(onSaveFavorite, `Saved ${name.trim() || "workout"} to your favorites.`)}
          >
            <span aria-hidden="true">☆ </span>Save as favorite
          </button>
          {items.length > 0 && (
            <button type="button" className="text-button" onClick={() => setItems([])}>
              Clear
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function Field({ id, label, value, onChange }: { id: string; label: string; value?: number; onChange: (v: string) => void }) {
  return (
    <span className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="number" inputMode="decimal" min={0} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
    </span>
  );
}
