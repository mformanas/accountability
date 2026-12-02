"use client";

import { useRef } from "react";
import {
  DistanceUnit,
  elevationUnit,
  getExercise,
  hasElevation,
  MAX_EFFORT,
  SetEntry,
  setsOf,
  UNIT_NAME,
  UNITS,
  unitOf,
  withSets,
  WorkoutItem,
} from "@/lib/workouts";

const num = (v: string) => (v === "" ? undefined : Number(v));

/**
 * Labelled number boxes for one exercise: a row per set with its reps (or seconds) and weight, or for cardio the minutes,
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
  return <SetRows idPrefix={idPrefix} item={item} name={name} timed={ex?.measure === "time"} onChange={onChange} />;
}

/**
 * One row per set, each with its own reps (or seconds) and weight. "Add set" copies the last set, so a
 * new set is one tap when nothing changed, and a quick edit when reps or weight did.
 */
function SetRows({
  idPrefix,
  item,
  name,
  timed,
  onChange,
}: {
  idPrefix: string;
  item: WorkoutItem;
  name: string;
  timed: boolean;
  onChange: (patch: Partial<WorkoutItem>) => void;
}) {
  const list = setsOf(item);
  const addButton = useRef<HTMLButtonElement>(null);
  const amountKey = timed ? "seconds" : "reps";
  const save = (next: SetEntry[]) => {
    const { exerciseId: _, ...patch } = withSets(item, next);
    onChange(patch);
  };
  const focusBox = (k: number) =>
    requestAnimationFrame(() => document.getElementById(`${idPrefix}-s${k}-${timed ? "sec" : "reps"}`)?.focus());

  const setValue = (k: number, key: keyof SetEntry, v: string) =>
    save(list.map((s, j) => (j === k ? { ...s, [key]: num(v) } : s)));
  const add = () => {
    const prev = list[list.length - 1];
    // Effort starts blank on a new set: it rarely matches the last one, and it's optional.
    const copy = prev ? { ...prev, effort: undefined } : timed ? { seconds: 30 } : { reps: 10 };
    save([...list, copy]);
    focusBox(list.length);
  };
  const remove = (k: number) => {
    save(list.filter((_, j) => j !== k));
    if (list.length - 1 > 0) focusBox(Math.min(k, list.length - 2));
    else requestAnimationFrame(() => addButton.current?.focus());
  };

  return (
    <div className="set-rows">
      {list.length > 0 && (
        <div className="set-row set-head" aria-hidden="true">
          <span>Set</span>
          <span>{timed ? "Sec" : "Reps"}</span>
          <span>lb</span>
          <span>RPE</span>
        </div>
      )}
      <ol className="set-list" aria-label={`Sets for ${name}`}>
        {list.map((s, k) => (
          <li key={k} className="set-row">
            <span className="set-num" aria-hidden="true">
              {k + 1}
            </span>
            <SetBox
              id={`${idPrefix}-s${k}-${timed ? "sec" : "reps"}`}
              label={`Set ${k + 1} ${timed ? "seconds" : "reps"} for ${name}`}
              value={s[amountKey]}
              onChange={(v) => setValue(k, amountKey, v)}
            />
            <SetBox
              id={`${idPrefix}-s${k}-wt`}
              label={`Set ${k + 1} weight in pounds for ${name}`}
              value={s.weight}
              step="0.5"
              onChange={(v) => setValue(k, "weight", v)}
            />
            <EffortBox
              id={`${idPrefix}-s${k}-rpe`}
              label={`Set ${k + 1} effort for ${name}, RPE 1 to 10, optional`}
              value={s.effort}
              onChange={(v) => setValue(k, "effort", v)}
            />
            {list.length > 1 ? (
              <button type="button" className="icon-button set-remove" onClick={() => remove(k)}>
                <span aria-hidden="true">✕</span>
                <span className="visually-hidden">
                  Remove set {k + 1} of {name}
                </span>
              </button>
            ) : (
              <span />
            )}
          </li>
        ))}
      </ol>
      <button ref={addButton} type="button" className="text-button add-set" onClick={add}>
        <span aria-hidden="true">+ </span>Add set<span className="visually-hidden"> to {name}</span>
      </button>
      {list.length > 0 && <p className="hint set-hint">RPE (optional): 10 = nothing left, 8 = 2 more reps left.</p>}
    </div>
  );
}

/** Effort for one set: blank, or RPE 10 (hardest) down to 1, picked from a list so it's one tap and a choice. */
function EffortBox({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value?: number;
  onChange: (v: string) => void;
}) {
  return (
    <span className="set-box">
      <label htmlFor={id} className="visually-hidden">
        {label}
      </label>
      <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">–</option>
        {Array.from({ length: MAX_EFFORT }, (_, j) => MAX_EFFORT - j).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </span>
  );
}

function SetBox({
  id,
  label,
  value,
  step = "1",
  onChange,
}: {
  id: string;
  label: string;
  value?: number;
  step?: string;
  onChange: (v: string) => void;
}) {
  return (
    <span className="set-box">
      <label htmlFor={id} className="visually-hidden">
        {label}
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
