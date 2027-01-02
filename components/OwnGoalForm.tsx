"use client";

import { useId, useState } from "react";
import { isHomeMeal } from "@/lib/activity";
import { todayISO } from "@/lib/dates";
import { allOptions, MAX_OPTIONS, MEAL_OPTIONS, nextBit, OPTION_LABEL_MAX, type GoalOption } from "@/lib/goalOptions";
import { goalKind, isStrengthGoal, type CustomGoal } from "@/lib/racePlan";
import { IconAction } from "./workout/IconAction";
import styles from "./SetGoalsCalendar.module.css";

/**
 * "Add your own goal", on Set goals and in the first-time setup. Jan 1 (his call): "there should be two type of goals.
 * One is where it's tracking, or one is like yes or no, basically. I did this today." The type comes first and decides
 * the fields: tracking asks for a daily amount and its unit, yes or no asks only for the name. A saved goal keeps its
 * type, because older entries were logged that way; to switch, delete it and add it again. Jan 1 (his call): "or option
 * type just like home meal where i can create my own options". A third type, Options: they name the choices, each logged
 * once a day as a box, the goal done once any one is logged (Jan 2). Home meal is the options goal with Breakfast, Lunch and Dinner; its name stays, its
 * options can change. A saved option keeps what was logged under it: renaming keeps it under the new name, removing
 * (asked first) only stops it being offered.
 */
export function OwnGoalForm({ start, isNew, taken = [], onSave, onCancel }: { start: CustomGoal; isNew: boolean; taken?: string[]; onSave: (g: CustomGoal) => void; onCancel: () => void }) {
  const [g, setGoal] = useState(start);
  const id = useId();
  const setG = (p: Partial<CustomGoal>) => setGoal((x) => ({ ...x, ...p }));
  // Jan 1 (his call): a strength goal's number is reps or minutes, like the daily moves.
  const strength = isStrengthGoal(start);
  const meal = isHomeMeal(start.name);
  const kind = meal ? "options" : goalKind(g);
  const check = kind === "check";
  const options = kind === "options";
  // The options as saved, removed ones included, so a removed option keeps its place and its bit.
  const [opts, setOpts] = useState<GoalOption[]>(() => allOptions(start).map((o) => ({ ...o })));
  const saved = new Set(allOptions(start).map((o) => o.bit));
  const live = opts.filter((o) => !o.removed);
  const setLabel = (bit: number, label: string) => setOpts((l) => l.map((o) => (o.bit === bit ? { ...o, label } : o)));
  // A saved option is kept, marked removed, so the days it was logged still show it; one added here just goes.
  const drop = (bit: number) => setOpts((l) => (saved.has(bit) ? l.map((o) => (o.bit === bit ? { ...o, removed: true as const } : o)) : l.filter((o) => o.bit !== bit)));
  const add = () => setOpts((l) => {
    const bit = nextBit(l);
    return bit === null ? l : [...l, { bit, label: "" }];
  });
  const named = live.filter((o) => o.label.trim());
  const sameOption = new Set(named.map((o) => o.label.trim().toLowerCase())).size < named.length;
  const canAdd = live.length < MAX_OPTIONS && nextBit(opts) !== null;
  // Two goals of one name would log to the same place.
  const twice = !!g.name.trim() && taken.some((n) => n.trim().toLowerCase() === g.name.trim().toLowerCase());
  const canSave = !!g.name.trim() && !twice && (options ? named.length >= 2 && !sameOption : check || !!g.target);
  const save = () => {
    const kept = opts.filter((o) => o.removed || o.label.trim()).map((o) => ({ ...o, label: o.label.trim() }));
    onSave({
      ...g,
      name: g.name.trim(),
      unit: check || options ? "" : g.unit.trim(),
      kind,
      target: check || options ? undefined : g.target,
      ...(options ? { options: kept, count: g.count } : { options: undefined, count: undefined }),
      ...(isNew ? { since: todayISO() } : {}),
    });
  };
  return (
    <div className={styles.editBox}>
      {/* Jan 2 (his call): "In the strength, setting up new goal, it should not be just only by rep or time. It can be yes
          or no. It can be options." Strength keeps By reps and By time for a number, and adds the same Yes or no and
          Options as a daily goal. */}
      {!meal &&
        (isNew ? (
          <div role="tablist" aria-label="Kind of goal" className={styles.kindTabs}>
            {strength ? (
              <>
                <button type="button" role="tab" aria-selected={kind === "track" && g.unit !== "min"} onClick={() => setG({ kind: "track", unit: "reps" })}>
                  By reps
                </button>
                <button type="button" role="tab" aria-selected={kind === "track" && g.unit === "min"} onClick={() => setG({ kind: "track", unit: "min" })}>
                  By time
                </button>
              </>
            ) : (
              <button type="button" role="tab" aria-selected={kind === "track"} onClick={() => setG({ kind: "track" })}>
                Track a number
              </button>
            )}
            <button type="button" role="tab" aria-selected={kind === "check"} onClick={() => setG({ kind: "check", target: undefined, unit: "" })}>
              Yes or no
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kind === "options"}
              onClick={() => {
                setG({ kind: "options", target: undefined, unit: "" });
                if (!live.length) setOpts([{ bit: 0, label: "" }, { bit: 1, label: "" }]);
              }}
            >
              Options
            </button>
          </div>
        ) : (
          <p className={styles.note}>
            {kind === "check" ? "Yes or no each day." : kind === "options" ? "Options you pick each day." : strength ? `Counted ${g.unit === "min" ? "in minutes" : "in reps"}.` : "Tracks a number each day."} To change the type, delete this goal and add a new one.
          </p>
        ))}
      <div className={styles.customRow} data-kind={check || options ? "check" : strength ? "strength" : undefined} role="group" aria-label={g.name || "Your goal"}>
        <label>
          <span>Goal</span>
          <input type="text" value={g.name} readOnly={meal} placeholder={strength ? (check ? "Like Stretch" : options ? "Like Warm-up" : g.unit === "min" ? "Like Plank" : "Like Sit-ups") : check ? "Like Meditate or Floss" : options ? "Like Workout time" : "Like Water or Read"} maxLength={40} autoFocus={!meal} aria-describedby={twice ? id : undefined} onChange={(e) => setG({ name: e.target.value })} />
        </label>
        {!check && !options && (
          <>
            <label>
              <span>{strength ? (g.unit === "min" ? "Minutes a day" : "Reps a day") : "Daily amount"}</span>
              <input type="number" inputMode="decimal" min="0" step="any" value={g.target ?? ""} placeholder={strength && g.unit === "min" ? "Like 2" : "Like 20"} onChange={(e) => setG({ target: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })} />
            </label>
            {!strength && (
              <label>
                <span>Unit</span>
                <input type="text" value={g.unit} placeholder="L, min, pages" maxLength={16} onChange={(e) => setG({ unit: e.target.value })} />
              </label>
            )}
          </>
        )}
      </div>
      {options && (
        <div className={styles.optionList} role="group" aria-label="Options">
          <span className={styles.optionHead}>Options</span>
          {live.map((o, i) => (
            <div key={o.bit} className={styles.optionRow}>
              <input
                type="text"
                value={o.label}
                maxLength={OPTION_LABEL_MAX}
                placeholder={meal ? MEAL_OPTIONS[i]?.label ?? "Like Snack" : ["Like Morning", "Like Evening", "Like Night"][i] ?? "Another option"}
                aria-label={`Option ${i + 1}`}
                onChange={(e) => setLabel(o.bit, e.target.value)}
              />
              <IconAction kind="remove" label={`Remove ${o.label.trim() || `option ${i + 1}`}`} disabled={live.length <= 2} onClick={() => drop(o.bit)} />
            </div>
          ))}
          {canAdd && (
            <button type="button" className={`text-button ${styles.optionAdd}`} onClick={add}>
              Add option
            </button>
          )}
          {/* Jan 2 (his call): "there should be an option that if you mark it once, like any of the option, should it mark
              as done, or when you mark all of the option, only then it should mark done." Any one is the default, as
              Home meal ("Any meal"). */}
          <div className={styles.showsIn}>
            <span id={`${id}-when`}>Done for the day when</span>
            <div role="tablist" aria-labelledby={`${id}-when`} className={styles.kindTabs}>
              <button type="button" role="tab" aria-selected={g.count !== "all"} onClick={() => setG({ count: undefined })}>
                Any one is logged
              </button>
              <button type="button" role="tab" aria-selected={g.count === "all"} onClick={() => setG({ count: "all" })}>
                All are logged
              </button>
            </div>
          </div>
          <p className={styles.note}>{sameOption ? "Two options have the same name." : "Each is logged once a day and shows as a box."}</p>
        </div>
      )}
      {twice && (
        <p id={id} className={styles.note} role="status">
          You already have a goal with this name.
        </p>
      )}
      <div className={styles.saveRow}>
        <button type="button" className="primary-button" disabled={!canSave} onClick={save}>
          {isNew ? "Save goal" : "Save changes"}
        </button>
        <button type="button" className="text-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
