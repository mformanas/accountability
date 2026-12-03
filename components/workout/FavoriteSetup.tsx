"use client";

import { useEffect, useRef, useState } from "react";
import { LastTime, nextStep, numbersOf, prefill, sameNumbers, weightsOf, withoutWeights } from "@/lib/progression";
import { describeItem, getExercise, WorkoutItem, WorkoutLog } from "@/lib/workouts";
import { ExerciseHistory } from "./ExerciseHistory";
import { ItemNumbers } from "./ItemNumbers";

type Props = {
  name: string;
  /** The favorite's own exercises and numbers. */
  items: WorkoutItem[];
  /** Whether the favorite has its own saved numbers (a starred guided routine has none until you save some). */
  hasOwnNumbers: boolean;
  /** Newest logged entry of each exercise; null while still loading. */
  last: Map<string, LastTime> | null;
  /** Recent logs, newest first, for each exercise's past sessions; null while loading. */
  logs: WorkoutLog[] | null;
  onStart: (items: WorkoutItem[]) => void;
  onSave: (items: WorkoutItem[]) => Promise<void>;
  onBack: () => void;
};

/**
 * "Today's numbers" before a favorite starts. Each exercise shows what you did last time and a small step
 * up you can take with one tap. You can change any number for today, and save them as the favorite's own.
 */
export function FavoriteSetup({ name, items: favItems, hasOwnNumbers, last, logs, onStart, onSave, onBack }: Props) {
  // A favorite with its own saved numbers starts from them (they follow your last session from it);
  // a starred routine with none starts from the last time you logged each exercise.
  // Weight boxes start empty either way: the weight is typed fresh each time, with last time's shown faintly.
  const startFrom = (l: Map<string, LastTime> | null) =>
    (hasOwnNumbers || !l ? favItems.map((i) => ({ ...i })) : prefill(favItems, l)).map(withoutWeights);
  const [items, setItems] = useState<WorkoutItem[]>(() => startFrom(last));
  const touched = useRef(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => heading.current?.focus(), []);

  // Past sessions may arrive after this opens; fill them in unless you've already changed something.
  useEffect(() => {
    if (last && !touched.current) setItems(startFrom(last));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last]);

  const update = (i: number, patch: Partial<WorkoutItem>) => {
    touched.current = true;
    setStatus("");
    setItems((list) => list.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  };

  async function save() {
    setSaving(true);
    setError(null);
    setStatus("");
    try {
      await onSave(items);
      setStatus(`Saved. ${name} now starts with these numbers.`);
    } catch (e) {
      setError(`Couldn't save the numbers. ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card setup" aria-labelledby="setup-title">
      <div className="player-top">
        <button type="button" className="text-button back-button" onClick={onBack}>
          <span aria-hidden="true">← </span>Favorites
        </button>
      </div>
      <h2 id="setup-title" ref={heading} tabIndex={-1}>
        {name}: today&apos;s numbers
      </h2>
      <p className="hint setup-intro">
        {last === null
          ? "Checking your last session…"
          : "Type today's weights; the faint numbers are last time's. Tap Use to take the small step up."}
      </p>

      <ol className="setup-list">
        {items.map((it, i) => {
          const ex = getExercise(it.exerciseId);
          const exName = ex?.name ?? it.exerciseId;
          const prev = last?.get(it.exerciseId);
          const step = prev ? nextStep(prev.item) : null;
          const stepText = step ? describeItem(step) : "";
          const atStep = step ? sameNumbers(it, step) : false;
          return (
            <li key={i}>
              <fieldset>
                <legend>{exName}</legend>
                <ExerciseHistory exerciseId={it.exerciseId} logs={logs} />
                {step && stepText && (
                  <p className="nudge">
                    {atStep ? (
                      <>
                        <span aria-hidden="true">✓ </span>Set to the next step: {stepText}
                      </>
                    ) : (
                      <>
                        <span>
                          <span aria-hidden="true">📈 </span>Next step: <strong>{stepText}</strong>
                        </span>
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => {
                            update(i, numbersOf(step));
                            setStatus(`${exName} set to ${stepText}.`);
                            // This button goes away once used, so land on the number that changed.
                            const box = step.weight !== prev?.item.weight ? "wt" : step.seconds ? "sec" : "reps";
                            requestAnimationFrame(() => document.getElementById(`setup-${i}-s0-${box}`)?.focus());
                          }}
                        >
                          Use<span className="visually-hidden"> {stepText} for {exName}</span>
                        </button>
                      </>
                    )}
                  </p>
                )}
                <ItemNumbers
                  idPrefix={`setup-${i}`}
                  item={it}
                  onChange={(p) => update(i, p)}
                  cardioData={false}
                  weightHints={weightsOf(prev?.item).some(Boolean) ? weightsOf(prev?.item) : weightsOf(favItems[i])}
                />
                {it.load && <p className="hint setup-load">{it.load}</p>}
              </fieldset>
            </li>
          );
        })}
      </ol>

      <p role="status" className="success">
        {status}
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="row setup-actions">
        <button type="button" className="primary-button" onClick={() => onStart(items)}>
          Start workout
        </button>
        <button type="button" className="text-button" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save without starting"}
        </button>
      </div>
      <p className="hint">Finishing the workout saves the numbers you used to {name}, so next time starts from there.</p>
    </section>
  );
}
