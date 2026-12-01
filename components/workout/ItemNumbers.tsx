"use client";

import { getExercise, WorkoutItem } from "@/lib/workouts";

const num = (v: string) => (v === "" ? undefined : Number(v));

/**
 * Labelled number boxes for one exercise: sets and reps (or seconds, or minutes for cardio) and weight.
 * Each label names the exercise for screen readers, so the boxes make sense on their own.
 */
export function ItemNumbers({
  idPrefix,
  item,
  onChange,
}: {
  idPrefix: string;
  item: WorkoutItem;
  onChange: (patch: Partial<WorkoutItem>) => void;
}) {
  const ex = getExercise(item.exerciseId);
  const name = ex?.name ?? item.exerciseId;
  if (ex?.measure === "cardio") {
    return (
      <div className="item-numbers">
        <NumberBox id={`${idPrefix}-min`} label="Minutes" name={name} value={item.minutes} onChange={(v) => onChange({ minutes: num(v) })} />
      </div>
    );
  }
  return (
    <div className="item-numbers">
      <NumberBox id={`${idPrefix}-sets`} label="Sets" name={name} value={item.sets} onChange={(v) => onChange({ sets: num(v) })} />
      {ex?.measure === "time" ? (
        <NumberBox id={`${idPrefix}-sec`} label="Seconds" name={name} value={item.seconds} onChange={(v) => onChange({ seconds: num(v) })} />
      ) : (
        <NumberBox id={`${idPrefix}-reps`} label="Reps" name={name} value={item.reps} onChange={(v) => onChange({ reps: num(v) })} />
      )}
      <NumberBox
        id={`${idPrefix}-wt`}
        label="Weight (lb)"
        name={name}
        value={item.weight}
        step="0.5"
        onChange={(v) => onChange({ weight: num(v) })}
      />
    </div>
  );
}

function NumberBox({
  id,
  label,
  name,
  value,
  step = "1",
  onChange,
}: {
  id: string;
  label: string;
  name: string;
  value?: number;
  step?: string;
  onChange: (v: string) => void;
}) {
  return (
    <span className="field">
      <label htmlFor={id}>
        {label}
        <span className="visually-hidden"> for {name}</span>
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  );
}
