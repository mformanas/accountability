"use client";

import { useEffect, useRef, useState } from "react";
import { describeItem, getExercise, WorkoutItem, WorkoutLog } from "@/lib/workouts";
import { ExerciseDemo } from "./ExerciseDemo";
import { ExerciseHistory } from "./ExerciseHistory";
import { ItemNumbers } from "./ItemNumbers";
import { Timer } from "./Timer";

type Props = {
  name: string;
  items: WorkoutItem[];
  restSeconds?: number;
  /** Warm-up moves, shown as a first step before the exercises. */
  warmup?: string[];
  onFinish: () => Promise<void>;
  /** Back to the Workout page's home. The parent keeps the run so it can be resumed. */
  onBack: () => void;
  /** Step to open on, for a resumed run. */
  initialStep?: number;
  onStepChange?: (step: number) => void;
  /** Change this exercise's numbers mid-workout, so the log says what you really did. */
  onChangeItem?: (index: number, patch: Partial<WorkoutItem>) => void;
  /** Recent logs, newest first, for this exercise's past sessions; null while loading. */
  logs?: WorkoutLog[] | null;
};

/** Guided, step-by-step run through a workout. Step -1 is the warm-up, when there is one. */
export function Player({ name, items, restSeconds, warmup, onFinish, onBack, initialStep, onStepChange, onChangeItem, logs }: Props) {
  const hasWarmup = !!warmup?.length;
  const first = hasWarmup ? -1 : 0;
  const [step, setStep] = useState(initialStep ?? first);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The number boxes stay closed until asked for, so the exercise still fits on one phone screen.
  const [editing, setEditing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  // Move focus to the new step so keyboard and screen reader users land on it.
  useEffect(() => {
    heading.current?.focus();
    setEditing(false);
  }, [step]);
  useEffect(() => onStepChange?.(step), [step, onStepChange]);

  const inWarmup = step < 0;
  const item = inWarmup ? undefined : items[step];
  const ex = item ? getExercise(item.exerciseId) : undefined;
  const last = step === items.length - 1;
  const totalSteps = items.length + (hasWarmup ? 1 : 0);
  const position = step + (hasWarmup ? 2 : 1);

  async function finish() {
    setSaving(true);
    setError(null);
    try {
      await onFinish();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <section className="card player" aria-labelledby="player-title">
      <div className="player-top">
        <button type="button" className="text-button back-button" onClick={onBack}>
          <span aria-hidden="true">← </span>Workouts
        </button>
        <p id="player-title" className="eyebrow">
          {name} · {inWarmup ? "Warm-up" : `Exercise ${step + 1} of ${items.length}`}
        </p>
      </div>
      <progress max={totalSteps} value={position} aria-label="Workout progress" />

      {inWarmup ? (
        <div className="player-body">
          <h2 ref={heading} tabIndex={-1}>
            <span aria-hidden="true">🔥 </span>Warm up first
          </h2>
          <p className="target">About 4 minutes, at an easy pace</p>
          <ul className="instructions warmup-list">
            {warmup!.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      ) : (
        item && (
          <div className="player-body">
            <h2 ref={heading} tabIndex={-1}>
              {ex?.name ?? item.exerciseId}
            </h2>
            <div className="player-meta">
              <p className="target">
                {describeItem(item)}
                {item.note ? ` · ${item.note}` : ""}
                {restSeconds ? ` · rest ${restSeconds} sec between sets` : ""}
              </p>
              {/* A typed weight replaces the routine's suggested dumbbells; band and setup notes still show. */}
              {item.load && !(item.weight && /\blb\b/i.test(item.load)) && (
                <p className="load-pill">
                  <span aria-hidden="true">🏋️ </span>
                  {item.load}
                </p>
              )}
              {onChangeItem && (
                <button
                  type="button"
                  className="text-button change-numbers"
                  aria-expanded={editing}
                  aria-controls="player-numbers"
                  onClick={() => setEditing((v) => !v)}
                >
                  {editing ? "Done" : "Change"}
                  <span className="visually-hidden">
                    {editing ? " changing numbers" : " sets, reps and weight"} for {ex?.name ?? "this exercise"}
                  </span>
                </button>
              )}
            </div>
            {logs !== undefined && <ExerciseHistory exerciseId={item.exerciseId} logs={logs} />}
            <div id="player-numbers" className="player-numbers">
              {editing && onChangeItem && (
                <ItemNumbers idPrefix={`player-${step}`} item={item} onChange={(p) => onChangeItem(step, p)} />
              )}
            </div>
            <ExerciseDemo exerciseId={item.exerciseId} />
            {ex && ex.instructions.length > 0 && (
              // Open on every exercise (key resets it as the workout moves on); the figure shrinks to make room.
              // The list scrolls inside itself on short screens so the timer and buttons stay in view.
              <details className="how-to" key={step} open>
                <summary>How to do it</summary>
                <ol className="instructions" tabIndex={0} aria-label={`How to do ${ex.name}`}>
                  {ex.instructions.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </details>
            )}
            {item.seconds ? <Timer key={step} seconds={item.seconds} /> : null}
          </div>
        )
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="player-nav">
        <button type="button" className="text-button" onClick={() => setStep(step - 1)} disabled={step === first}>
          Previous
        </button>
        {last ? (
          <button type="button" className="primary-button" onClick={finish} disabled={saving}>
            {saving ? "Saving…" : "Finish and log"}
          </button>
        ) : (
          <button type="button" className="primary-button" onClick={() => setStep(step + 1)}>
            {inWarmup ? "Start exercises" : "Next exercise"}
          </button>
        )}
      </div>
    </section>
  );
}
