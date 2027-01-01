"use client";

import { useId, useState } from "react";
import { isHomeMeal } from "@/lib/activity";
import { todayISO } from "@/lib/dates";
import { goalKind, isStrengthGoal, type CustomGoal } from "@/lib/racePlan";
import styles from "./SetGoalsCalendar.module.css";

/**
 * "Add your own goal", on Set goals and in the first-time setup. Jan 1 (his call): "there should be two type of goals.
 * One is where it's tracking, or one is like yes or no, basically. I did this today." The type comes first and decides
 * the fields: tracking asks for a daily amount and its unit, yes or no asks only for the name. A saved goal keeps its
 * type, because older entries were logged that way; to switch, delete it and add it again. Home meal is its own kind
 * (breakfast, lunch, dinner, view only), so it has no type to pick.
 */
export function OwnGoalForm({ start, isNew, taken = [], onSave, onCancel }: { start: CustomGoal; isNew: boolean; taken?: string[]; onSave: (g: CustomGoal) => void; onCancel: () => void }) {
  const [g, setGoal] = useState(start);
  const id = useId();
  const setG = (p: Partial<CustomGoal>) => setGoal((x) => ({ ...x, ...p }));
  // Jan 1 (his call): a strength goal is counted by reps or by time, like the daily moves; there is no yes or no kind.
  const strength = isStrengthGoal(start);
  const typed = !isHomeMeal(start.name);
  const kind = goalKind(g);
  const check = typed && kind === "check";
  // Two goals of one name would log to the same place.
  const twice = !!g.name.trim() && taken.some((n) => n.trim().toLowerCase() === g.name.trim().toLowerCase());
  const canSave = !!g.name.trim() && !twice && (!typed || check || !!g.target);
  const save = () => onSave({ ...g, name: g.name.trim(), unit: check ? "" : g.unit.trim(), ...(typed ? { kind, target: check ? undefined : g.target } : {}), ...(isNew ? { since: todayISO() } : {}) });
  return (
    <div className={styles.editBox}>
      {strength &&
        (isNew ? (
          <div role="tablist" aria-label="How to count it" className={styles.kindTabs}>
            <button type="button" role="tab" aria-selected={g.unit !== "min"} onClick={() => setG({ unit: "reps" })}>
              By reps
            </button>
            <button type="button" role="tab" aria-selected={g.unit === "min"} onClick={() => setG({ unit: "min" })}>
              By time
            </button>
          </div>
        ) : (
          <p className={styles.note}>Counted {g.unit === "min" ? "in minutes" : "in reps"}. To change that, delete this goal and add a new one.</p>
        ))}
      {typed && !strength &&
        (isNew ? (
          <div role="tablist" aria-label="Kind of goal" className={styles.kindTabs}>
            <button type="button" role="tab" aria-selected={kind === "track"} onClick={() => setG({ kind: "track" })}>
              Track a number
            </button>
            <button type="button" role="tab" aria-selected={kind === "check"} onClick={() => setG({ kind: "check", target: undefined, unit: "" })}>
              Yes or no
            </button>
          </div>
        ) : (
          <p className={styles.note}>{kind === "check" ? "Yes or no each day." : "Tracks a number each day."} To change the type, delete this goal and add a new one.</p>
        ))}
      <div className={styles.customRow} data-kind={check ? "check" : strength ? "strength" : undefined} role="group" aria-label={g.name || "Your goal"}>
        <label>
          <span>Goal</span>
          <input type="text" value={g.name} placeholder={strength ? (g.unit === "min" ? "Like Plank" : "Like Sit-ups") : check ? "Like Meditate or Floss" : "Like Water or Read"} maxLength={40} autoFocus aria-describedby={twice ? id : undefined} onChange={(e) => setG({ name: e.target.value })} />
        </label>
        {!check && (
          <>
            <label>
              <span>{strength ? (g.unit === "min" ? "Minutes a day" : "Reps a day") : typed ? "Daily amount" : "Target"}</span>
              <input type="number" inputMode="decimal" min="0" step="any" value={g.target ?? ""} placeholder={strength && g.unit === "min" ? "Like 2" : typed ? "Like 20" : undefined} onChange={(e) => setG({ target: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })} />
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
