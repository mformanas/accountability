"use client";

import {
  DistanceUnit,
  elevationUnit,
  getExercise,
  hasElevation,
  UNIT_NAME,
  UNITS,
  unitOf,
  WorkoutItem,
} from "@/lib/workouts";

const num = (v: string) => (v === "" ? undefined : Number(v));

/**
 * Labelled number boxes for one exercise: sets and reps (or seconds) and weight, or for cardio the minutes,
 * plus distance (with its unit) for running, riding and swimming, and elevation gain for running and riding.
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
    const sport = ex.sport;
    const unit = unitOf(item);
    return (
      <div className="item-numbers">
        <NumberBox id={`${idPrefix}-min`} label="Minutes" name={name} value={item.minutes} step="any" onChange={(v) => onChange({ minutes: num(v) })} />
        {sport && unit && (
          <>
            <NumberBox
              id={`${idPrefix}-dist`}
              label={`Distance (${unit})`}
              name={name}
              value={item.distance}
              step="any"
              onChange={(v) => onChange({ distance: num(v), unit })}
            />
            <span className="field">
              <label htmlFor={`${idPrefix}-unit`}>
                Unit<span className="visually-hidden"> for {name} distance</span>
              </label>
              <select
                id={`${idPrefix}-unit`}
                value={unit}
                onChange={(e) => onChange({ unit: e.target.value as DistanceUnit })}
              >
                {UNITS[sport].map((u) => (
                  <option key={u} value={u}>
                    {UNIT_NAME[u]}
                  </option>
                ))}
              </select>
            </span>
            {hasElevation(sport) && (
              <NumberBox
                id={`${idPrefix}-elev`}
                label={`Elevation gain (${elevationUnit(unit)})`}
                name={name}
                value={item.elevation}
                inputMode="numeric"
                onChange={(v) => onChange({ elevation: num(v), unit })}
              />
            )}
          </>
        )}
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
  inputMode = "decimal",
  onChange,
}: {
  id: string;
  label: string;
  name: string;
  value?: number;
  step?: string;
  inputMode?: "decimal" | "numeric";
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
        inputMode={inputMode}
        min={0}
        step={step}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  );
}
