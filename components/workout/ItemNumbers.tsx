"use client";

import { useId, useRef, useState } from "react";
import {
  baseSet,
  DEFAULT_PYRAMID,
  dropAfter,
  makeDropSet,
  makePyramid,
  PYRAMID_SHAPES,
  PyramidShape,
  removeDrops,
  sameSets,
  shapeOf,
  startingSets,
} from "@/lib/setStyles";
import {
  cardioFields,
  DistanceUnit,
  elevationUnit,
  getExercise,
  hasElevation,
  MAX_EFFORT,
  paceText,
  SetEntry,
  SetStyle,
  setsOf,
  UNIT_NAME,
  UNITS,
  unitOf,
  withSets,
  WorkoutItem,
  workingSets,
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
  cardioData = true,
  weightHints,
}: {
  idPrefix: string;
  item: WorkoutItem;
  onChange: (patch: Partial<WorkoutItem>) => void;
  /** Show the optional heart rate, power and similar boxes (off for favorites, which keep plans). */
  cardioData?: boolean;
  /** Last time's weight for each set, shown faintly in an empty weight box as a guide. */
  weightHints?: (number | undefined)[];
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
        {cardioData && <CardioData idPrefix={idPrefix} item={item} name={name} onChange={onChange} />}
      </div>
    );
  }
  return (
    <SetRows idPrefix={idPrefix} item={item} name={name} timed={ex?.measure === "time"} onChange={onChange} weightHints={weightHints} />
  );
}

/**
 * Heart rate, power, cadence, calories and the like, tucked under a "More data" toggle so the card stays short
 * on a phone. Blank by default; opens by itself when the item already has any of these numbers.
 * Pace or speed shows above it once minutes and distance are both in.
 */
function CardioData({
  idPrefix,
  item,
  name,
  onChange,
}: {
  idPrefix: string;
  item: WorkoutItem;
  name: string;
  onChange: (patch: Partial<WorkoutItem>) => void;
}) {
  const fields = cardioFields(item.exerciseId);
  const filled = fields.filter((f) => item[f.key] !== undefined).length;
  const [open, setOpen] = useState(filled > 0);
  const panelId = useId();
  const pace = paceText(item);
  if (!fields.length) return null;
  const what = fields
    .filter((f) => f.key !== "hrMax" && f.key !== "powerMax" && f.key !== "powerNorm")
    .map((f) => f.label.replace("Avg ", "").toLowerCase())
    .join(", ");
  return (
    <div className="cardio-data">
      {pace && (
        <p className="hint cardio-pace" aria-live="polite">
          {pace.includes("/") ? "Pace" : "Speed"}: <strong>{pace}</strong>
        </p>
      )}
      <button
        type="button"
        className="text-button cardio-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden="true">{open ? "▾ " : "▸ "}</span>
        More data<span className="visually-hidden"> for {name}</span>
        <span className="hint-inline"> ({filled ? `${filled} filled` : what})</span>
      </button>
      <div id={panelId} className="cardio-fields" hidden={!open}>
        {fields.map((f) => (
          <NumberBox
            key={f.key}
            id={`${idPrefix}-${f.key}`}
            label={f.unit ? `${f.label} (${f.unit})` : f.label}
            name={name}
            value={item[f.key]}
            step={f.decimals ? "any" : "1"}
            inputMode={f.decimals ? "decimal" : "numeric"}
            onChange={(v) => onChange({ [f.key]: num(v) } as Partial<WorkoutItem>)}
          />
        ))}
        <p className="hint cardio-hint">All optional. Copy them from your watch, bike computer or machine.</p>
      </div>
    </div>
  );
}

const STYLE_CHOICES: { id: SetStyle | "straight"; label: string }[] = [
  { id: "straight", label: "Straight" },
  { id: "drop", label: "Drop set" },
  { id: "pyramid", label: "Pyramid" },
];

/**
 * One row per set, each with its own reps (or seconds) and weight. "Add set" copies the last set, so a
 * new set is one tap when nothing changed, and a quick edit when reps or weight did.
 *
 * Set type: Straight, Drop set or Pyramid. Picking one fills in starting numbers to edit: a drop set adds
 * two drops (about 20% lighter each) after the last set, and a pyramid steps 5 lb and 2 reps a set, up,
 * down, or up and down. Drops show indented under their set and count toward volume.
 *
 * Until a number is typed (the rows are still the starting ones, or a set type's own starting rows), picking a
 * set type swaps in that type's starting rows, so the number of sets always matches the type: 3 straight
 * sets, 3 sets with 2 drops, or a 5-set pyramid. Once anything is typed, picking a type works from those numbers.
 */
function SetRows({
  idPrefix,
  item,
  name,
  timed,
  onChange,
  weightHints,
}: {
  idPrefix: string;
  item: WorkoutItem;
  name: string;
  timed: boolean;
  onChange: (patch: Partial<WorkoutItem>) => void;
  weightHints?: (number | undefined)[];
}) {
  // A set past the end of last time's list (one added today) takes the last weight as its guide.
  const hintFor = (k: number) => (weightHints?.length ? weightHints[Math.min(k, weightHints.length - 1)] : undefined);
  const list = setsOf(item);
  const style: SetStyle | "straight" = item.style ?? "straight";
  const [shape, setShape] = useState<PyramidShape>(() => (style === "pyramid" ? shapeOf(list) : DEFAULT_PYRAMID));
  const [said, setSaid] = useState("");
  // The rows as they first showed (fresh defaults, or last time's numbers), to tell whether anything was typed since.
  const start = useRef(list);
  const addButton = useRef<HTMLButtonElement>(null);
  const amountKey = timed ? "seconds" : "reps";
  const amountId = timed ? "sec" : "reps";
  const save = (next: SetEntry[], nextStyle?: SetStyle | "straight") => {
    const { exerciseId: _, ...patch } = withSets(item, next);
    if (nextStyle !== undefined) patch.style = nextStyle === "straight" ? undefined : nextStyle;
    onChange(patch);
  };
  const focusBox = (k: number, box: "amount" | "wt" = "amount") =>
    requestAnimationFrame(() => document.getElementById(`${idPrefix}-s${k}-${box === "wt" ? "wt" : amountId}`)?.focus());

  const setValue = (k: number, key: keyof SetEntry, v: string) =>
    save(list.map((s, j) => (j === k ? { ...s, [key]: num(v) } : s)));
  const add = () => {
    const prev = workingSets(list).at(-1);
    // Effort starts blank on a new set: it rarely matches the last one, and it's optional.
    const fresh: SetEntry = prev ? { ...prev, effort: undefined } : timed ? { seconds: 30 } : { reps: 10 };
    delete fresh.drop;
    save([...list, fresh]);
    focusBox(list.length);
  };
  const addDrop = () => {
    const prev = list.at(-1);
    save([...list, prev ? dropAfter(prev) : { ...(timed ? { seconds: 30 } : { reps: 10 }) }]);
    focusBox(list.length, "wt");
  };
  const remove = (k: number) => {
    // A set takes its drops with it; a drop goes on its own.
    let end = k + 1;
    if (!list[k].drop) while (end < list.length && list[end].drop) end++;
    const next = list.filter((_, j) => j < k || j >= end);
    save(next);
    if (next.length > 0) focusBox(Math.min(k, next.length - 1));
    else requestAnimationFrame(() => addButton.current?.focus());
  };
  const base = baseSet(list, timed);
  const untouched =
    sameSets(list, start.current) || sameSets(list, startingSets(style, style === "pyramid" ? shape : DEFAULT_PYRAMID, base, timed));
  const pickStyle = (next: SetStyle | "straight") => {
    if (next === style) return;
    if (untouched) {
      const filled = startingSets(next, DEFAULT_PYRAMID, base, timed);
      if (next === "pyramid") setShape(DEFAULT_PYRAMID);
      save(filled, next);
      const working = workingSets(filled).length;
      setSaid(
        next === "straight"
          ? `Straight sets for ${name}: ${working} sets.`
          : next === "drop"
            ? `Drop set for ${name}: ${working} sets, with two drops after the last, about 20% lighter each. Edit any number.`
            : `Pyramid up and down for ${name}: ${filled.length} sets filled in. Edit any number.`,
      );
      if (next === "drop") focusBox(filled.findIndex((s) => s.drop), "wt");
      return;
    }
    if (next === "straight") {
      save(removeDrops(list), "straight");
      setSaid(`Straight sets for ${name}.`);
    } else if (next === "drop") {
      const filled = makeDropSet(removeDrops(list), timed);
      save(filled, "drop");
      setSaid(`Drop set for ${name}: two drops added after the last set, about 20% lighter each. Edit any number.`);
      focusBox(filled.findIndex((s) => s.drop), "wt");
    } else {
      // Up and down is the starting shape every time Pyramid is picked.
      setShape(DEFAULT_PYRAMID);
      const filled = makePyramid(list, DEFAULT_PYRAMID, timed);
      save(filled, "pyramid");
      setSaid(`Pyramid up and down for ${name}: ${filled.length} sets filled in. Edit any number.`);
    }
  };
  const pickShape = (next: PyramidShape) => {
    setShape(next);
    const filled = makePyramid(untouched ? [base] : list, next, timed);
    save(filled, "pyramid");
    setSaid(`Pyramid ${PYRAMID_SHAPES.find((p) => p.id === next)?.label.toLowerCase()} for ${name}: ${filled.length} sets filled in.`);
  };

  let setNo = 0;
  let dropNo = 0;
  return (
    <div className="set-rows">
      <div className="set-style">
        <span className="set-style-label" id={`${idPrefix}-style`}>
          Set type
        </span>
        <span id={`${idPrefix}-style-for`} hidden>
          for {name}
        </span>
        <div className="type-switch" role="group" aria-labelledby={`${idPrefix}-style ${idPrefix}-style-for`}>
          {STYLE_CHOICES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={style === c.id ? "on" : ""}
              aria-pressed={style === c.id}
              onClick={() => pickStyle(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
      {style === "pyramid" && (
        <div className="set-style">
          <span className="set-style-label" id={`${idPrefix}-shape`}>
            Weight goes
          </span>
          <div className="type-switch" role="group" aria-labelledby={`${idPrefix}-shape ${idPrefix}-style-for`}>
            {PYRAMID_SHAPES.map((p) => (
              <button
                key={p.id}
                type="button"
                className={shape === p.id ? "on" : ""}
                aria-pressed={shape === p.id}
                onClick={() => pickShape(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="visually-hidden" role="status">
        {said}
      </p>
      {list.length > 0 && (
        <div className="set-row set-head" aria-hidden="true">
          <span>Set</span>
          <span>{timed ? "Sec" : "Reps"}</span>
          <span>lb</span>
          <span>RPE</span>
        </div>
      )}
      <ol className="set-list" aria-label={`Sets for ${name}`}>
        {list.map((s, k) => {
          const drop = !!s.drop;
          if (drop) dropNo++;
          else {
            setNo++;
            dropNo = 0;
          }
          const what = drop ? `Set ${setNo} drop ${dropNo}` : `Set ${setNo}`;
          return (
            <li key={k} className={drop ? "set-row set-drop" : "set-row"}>
              <span className="set-num" aria-hidden="true">
                {drop ? "↳" : setNo}
              </span>
              <SetBox
                id={`${idPrefix}-s${k}-${amountId}`}
                label={`${what} ${timed ? "seconds" : "reps"} for ${name}`}
                value={s[amountKey]}
                onChange={(v) => setValue(k, amountKey, v)}
              />
              <SetBox
                id={`${idPrefix}-s${k}-wt`}
                label={`${what} weight in pounds for ${name}${hintFor(k) ? `, ${hintFor(k)} last time` : ""}`}
                value={s.weight}
                placeholder={hintFor(k) ? String(hintFor(k)) : undefined}
                step="0.5"
                onChange={(v) => setValue(k, "weight", v)}
              />
              <EffortBox
                id={`${idPrefix}-s${k}-rpe`}
                label={`${what} effort for ${name}, RPE 1 to 10, optional`}
                value={s.effort}
                onChange={(v) => setValue(k, "effort", v)}
              />
              {list.length > 1 ? (
                <button type="button" className="icon-button set-remove" onClick={() => remove(k)}>
                  <span aria-hidden="true">✕</span>
                  <span className="visually-hidden">
                    Remove {what.toLowerCase()} of {name}
                  </span>
                </button>
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ol>
      <div className="set-actions">
        <button ref={addButton} type="button" className="text-button add-set" onClick={add}>
          <span aria-hidden="true">+ </span>Add set<span className="visually-hidden"> to {name}</span>
        </button>
        {style === "drop" && list.length > 0 && (
          <button type="button" className="text-button add-set" onClick={addDrop}>
            <span aria-hidden="true">+ </span>Add drop<span className="visually-hidden"> after the last set of {name}</span>
          </button>
        )}
      </div>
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
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value?: number;
  step?: string;
  placeholder?: string;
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
        placeholder={placeholder}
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
