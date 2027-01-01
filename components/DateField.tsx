"use client";

import { useId } from "react";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { PeriodCal } from "./PeriodCal";

/**
 * A date to fill in, with the dashboard's own calendar (Jan 1, his call). It reaches ahead as well as back: a tap on the
 * month's name shows a year of months, so a race far off is a few taps away. `onClear`: the date can be taken out again.
 */
export function DateField({ label, value, min, max, onChange, onClear, by, className }: { label: string; value: string; min?: string; max?: string; onChange: (d: string) => void; onClear?: () => void; by?: string; className?: string }) {
  const id = useId();
  const today = todayISO();
  return (
    <div className={`field-box ${className ?? ""}`}>
      <label id={`${id}-l`} htmlFor={`${id}-b`}>
        {label}
      </label>
      <PeriodCal
        mode="day"
        value={value || (min && min > today ? min : today)}
        min={min}
        max={max ?? addDays(today, 730)}
        onPick={onChange}
        label={value ? fromISO(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Pick a day"}
        name={label}
        field={{ id: `${id}-b`, labelId: `${id}-l`, by, empty: !value, today, onClear: value ? onClear : undefined }}
      />
    </div>
  );
}
