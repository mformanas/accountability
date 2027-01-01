"use client";

import { useState } from "react";
import { todayISO } from "@/lib/dates";
import { DAILY_MOVES, GOAL_FIELDS, type Goals } from "@/lib/goals";
import type { MoveKey, SavedPlan } from "@/lib/racePlan";
import goalsCss from "./SetGoalsCalendar.module.css";
import css from "./Welcome.module.css";
import { Box, described, Step } from "./WelcomeStep";

// The setup's screen for the daily moves (Jan 1, his call): "Daily moves should also get suggested during the onboarding,
// if selected yes, it should show up on the dashboard. if no, then it should show up in the set goals under strength as
// inactive." Nothing is picked for them: each one is answered, or the whole screen is skipped, which is a no to all.
// A yes brings a suggested amount that can be changed right there.

type Answer = { yes: boolean | null; n: string };
type Off = SavedPlan["movesOff"];

export function MovesStep({ goals, off, save }: { goals: Goals; off: Off; save: (g: Partial<Record<MoveKey, number | undefined>>, off: Off) => Promise<void> }) {
  const [a, setA] = useState<Record<MoveKey, Answer>>(
    () => Object.fromEntries(DAILY_MOVES.map((m) => [m.key, { yes: off?.[m.key] ? false : goals[m.key] ? true : null, n: String(goals[m.key] ?? m.suggest) }])) as Record<MoveKey, Answer>,
  );
  const set = (k: MoveKey, p: Partial<Answer>) => setA((x) => ({ ...x, [k]: { ...x[k], ...p } }));
  const store = (picked: Partial<Record<MoveKey, number>>) =>
    save(Object.fromEntries(DAILY_MOVES.map((m) => [m.key, picked[m.key]])), Object.fromEntries(DAILY_MOVES.filter((m) => !picked[m.key]).map((m) => [m.key, off?.[m.key] ?? todayISO()])));
  const read = () => {
    if (DAILY_MOVES.some((m) => a[m.key].yes === null)) return "Pick yes or no for each one, or press Skip.";
    const picked: Partial<Record<MoveKey, number>> = {};
    for (const m of DAILY_MOVES) {
      if (!a[m.key].yes) continue;
      const max = GOAL_FIELDS.find((f) => f.key === m.key)!.max;
      const n = m.unit === "min" ? Math.round(Number(a[m.key].n) * 10) / 10 : Math.round(Number(a[m.key].n));
      if (!(n > 0) || n > max) return `${m.label} needs a number above 0, up to ${max.toLocaleString("en-US")}.`;
      picked[m.key] = n;
    }
    return () => store(picked);
  };
  return (
    <Step title="Daily moves" line="Which of these do you want to do every day?" read={read} skip={() => store({})}>
      {(ids) => (
        <div className={css.moves}>
          {DAILY_MOVES.map((m) => (
            <div key={m.key} className={css.moveAsk} role="group" aria-label={m.label} data-split="moves">
              <span className={goalsCss.splitName}>{m.label}</span>
              <div className={css.yesNo}>
                {([true, false] as const).map((v) => (
                  <button key={String(v)} type="button" aria-label={`${v ? "Yes" : "No"} to ${m.label.toLowerCase()}`} aria-pressed={a[m.key].yes === v} className={goalsCss.dayToggle} onClick={() => set(m.key, { yes: v })}>
                    {v ? "Yes" : "No"}
                  </button>
                ))}
              </div>
              {a[m.key].yes && <Box label={`${m.label} a day`} unit={m.unit === "min" ? "minutes a day" : "reps a day"} value={a[m.key].n} onChange={(n) => set(m.key, { n })} by={described(ids)} />}
            </div>
          ))}
        </div>
      )}
    </Step>
  );
}
