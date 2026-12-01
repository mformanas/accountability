"use client";

import { useEffect, useRef, useState } from "react";
import { describeItem, getExercise, WorkoutItem } from "@/lib/workouts";
import { MuscleMap } from "./MuscleMap";
import { ExerciseFigure } from "./ExerciseFigure";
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
};

/** Guided, step-by-step run through a workout. Step -1 is the warm-up, when there is one. */
export function Player({ name, items, restSeconds, warmup, onFinish, onBack, initialStep, onStepChange }: Props) {
  const hasWarmup = !!warmup?.length;
  const first = hasWarmup ? -1 : 0;
  const [step, setStep] = useState(initialStep ?? first);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // Move focus to the new step so keyboard and screen reader users land on it.
  useEffect(() => heading.current?.focus(), [step]);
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
        <>
          <h2 ref={heading} tabIndex={-1}>
            <span aria-hidden="true">🔥 </span>Warm up first
          </h2>
          <p className="target">About 4 minutes, at an easy pace</p>
          <ul className="instructions warmup-list">
            {warmup!.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </>
      ) : (
        item && (
          <>
            <h2 ref={heading} tabIndex={-1}>
              {ex?.name ?? item.exerciseId}
            </h2>
            <p className="target">
              {describeItem(item)}
              {item.note ? ` · ${item.note}` : ""}
              {restSeconds ? ` · rest ${restSeconds} sec between sets` : ""}
            </p>
            {item.load && (
              <p className="load-pill">
                <span aria-hidden="true">🏋️ </span>
                {item.load}
              </p>
            )}
            <div className="exercise-visuals">
              {ex && (
                <ExerciseFigure
                  key={ex.id}
                  exerciseId={ex.id}
                  name={ex.name}
                  fallback={
                    ex.videoUrl ? (
                      <p>
                        <a href={ex.videoUrl} target="_blank" rel="noopener noreferrer">
                          Watch the how-to video<span className="visually-hidden"> for {ex.name} (opens in a new tab)</span>
                        </a>
                      </p>
                    ) : null
                  }
                />
              )}
              <MuscleMap exerciseId={item.exerciseId} />
            </div>
            {ex && (
              <ol className="instructions">
                {ex.instructions.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            )}
            {item.seconds ? <Timer key={step} seconds={item.seconds} /> : null}
          </>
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
