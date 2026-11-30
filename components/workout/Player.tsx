"use client";

import { useEffect, useRef, useState } from "react";
import { describeItem, getExercise, WorkoutItem } from "@/lib/workouts";
import { Timer } from "./Timer";

type Props = {
  name: string;
  items: WorkoutItem[];
  restSeconds?: number;
  onFinish: () => Promise<void>;
  onExit: () => void;
};

/** Guided, step-by-step run through a workout. */
export function Player({ name, items, restSeconds, onFinish, onExit }: Props) {
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // Move focus to the new exercise so keyboard and screen reader users land on it.
  useEffect(() => heading.current?.focus(), [step]);

  const item = items[step];
  const ex = getExercise(item.exerciseId);
  const last = step === items.length - 1;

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
        <p id="player-title" className="eyebrow">
          {name} · Exercise {step + 1} of {items.length}
        </p>
        <button type="button" className="text-button" onClick={onExit}>
          Exit workout
        </button>
      </div>
      <progress max={items.length} value={step + 1} aria-label="Workout progress" />

      <h2 ref={heading} tabIndex={-1}>
        {ex?.name ?? item.exerciseId}
      </h2>
      <p className="target">
        {describeItem(item)}
        {item.note ? ` · ${item.note}` : ""}
        {restSeconds ? ` · rest ${restSeconds} sec between sets` : ""}
      </p>
      {ex && (
        <>
          <ol className="instructions">
            {ex.instructions.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          {ex.videoUrl ? (
            <p>
              <a href={ex.videoUrl} target="_blank" rel="noopener noreferrer">
                Watch the how-to video<span className="visually-hidden"> for {ex.name} (opens in a new tab)</span>
              </a>
            </p>
          ) : (
            <p className="hint">No video for this one yet.</p>
          )}
        </>
      )}
      {item.seconds ? <Timer key={step} seconds={item.seconds} /> : null}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="player-nav">
        <button type="button" className="text-button" onClick={() => setStep(step - 1)} disabled={step === 0}>
          Previous
        </button>
        {last ? (
          <button type="button" className="primary-button" onClick={finish} disabled={saving}>
            {saving ? "Saving…" : "Finish and log"}
          </button>
        ) : (
          <button type="button" className="primary-button" onClick={() => setStep(step + 1)}>
            Next exercise
          </button>
        )}
      </div>
    </section>
  );
}
