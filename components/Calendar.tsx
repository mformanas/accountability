"use client";

import { KeyboardEvent, useEffect, useRef } from "react";
import {
  addDays,
  formatLong,
  formatMonth,
  fromISO,
  Month,
  monthGrid,
  monthOf,
  sameMonth,
  shiftMonth,
  toISO,
  todayISO,
} from "@/lib/dates";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Props = {
  month: Month;
  selected: string;
  onSelect: (date: string) => void;
  onMonthChange: (month: Month) => void;
  /** Number of categories done on each date. */
  doneCount: (date: string) => number;
  total: number;
};

export function Calendar({ month, selected, onSelect, onMonthChange, doneCount, total }: Props) {
  const today = todayISO();
  const weeks = monthGrid(month);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const wantFocus = useRef(false);

  // After a keyboard move, put focus on the newly selected day.
  useEffect(() => {
    if (wantFocus.current) {
      buttons.current.get(selected)?.focus();
      wantFocus.current = false;
    }
  }, [selected, month]);

  function moveTo(date: string) {
    wantFocus.current = true;
    if (!sameMonth(monthOf(date), month)) onMonthChange(monthOf(date));
    onSelect(date);
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, date: string) {
    const dow = fromISO(date).getDay();
    const keys: Record<string, () => string> = {
      ArrowLeft: () => addDays(date, -1),
      ArrowRight: () => addDays(date, 1),
      ArrowUp: () => addDays(date, -7),
      ArrowDown: () => addDays(date, 7),
      Home: () => addDays(date, -dow),
      End: () => addDays(date, 6 - dow),
      PageUp: () => shiftDay(date, -1),
      PageDown: () => shiftDay(date, 1),
    };
    const next = keys[e.key];
    if (!next) return;
    e.preventDefault();
    moveTo(next());
  }

  // When the selected day isn't in view (e.g. after paging months), keep one day tabbable.
  const tabbable = sameMonth(monthOf(selected), month)
    ? selected
    : weeks.flat().find((d) => sameMonth(monthOf(d), month))!;

  const headingId = `cal-${month.year}-${month.month}`;

  return (
    <div className="calendar">
      <div className="calendar-header">
        <button
          type="button"
          className="icon-button"
          onClick={() => onMonthChange(shiftMonth(month, -1))}
          aria-label={`Previous month, ${formatMonth(shiftMonth(month, -1))}`}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <h2 id={headingId} aria-live="polite">
          {formatMonth(month)}
        </h2>
        <button
          type="button"
          className="icon-button"
          onClick={() => onMonthChange(shiftMonth(month, 1))}
          aria-label={`Next month, ${formatMonth(shiftMonth(month, 1))}`}
        >
          <span aria-hidden="true">›</span>
        </button>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            onMonthChange(monthOf(today));
            onSelect(today);
          }}
        >
          Today
        </button>
      </div>

      <table aria-labelledby={headingId} aria-describedby="cal-help">
        <thead>
          <tr>
            {WEEKDAYS.map((d) => (
              <th key={d} scope="col" abbr={d}>
                {d.slice(0, 3)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((date) => {
                const inMonth = sameMonth(monthOf(date), month);
                const done = doneCount(date);
                const isToday = date === today;
                const isSelected = date === selected;
                const label = [
                  formatLong(date),
                  total ? `${done} of ${total} done` : null,
                  isToday ? "today" : null,
                ]
                  .filter(Boolean)
                  .join(", ");
                const complete = total > 0 && done >= total;
                return (
                  <td key={date} className={[inMonth ? null : "outside", isToday ? "today-cell" : null].filter(Boolean).join(" ") || undefined}>
                    <button
                      type="button"
                      ref={(el) => {
                        if (el) buttons.current.set(date, el);
                        else buttons.current.delete(date);
                      }}
                      tabIndex={date === tabbable ? 0 : -1}
                      aria-label={label}
                      aria-pressed={isSelected}
                      aria-current={isToday ? "date" : undefined}
                      className={[
                        "day",
                        isSelected && "selected",
                        isToday && "today",
                        complete && "complete",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => {
                        if (!inMonth) onMonthChange(monthOf(date));
                        onSelect(date);
                      }}
                      onKeyDown={(e) => onKeyDown(e, date)}
                    >
                      {isToday && (
                        <span className="today-sticker" aria-hidden="true">
                          Today
                        </span>
                      )}
                      <span className="day-number" aria-hidden="true">
                        {fromISO(date).getDate()}
                      </span>
                      {complete ? (
                        <span className="day-star" aria-hidden="true">
                          🌟
                        </span>
                      ) : total > 0 && total <= 6 ? (
                        <span className="day-dots" aria-hidden="true">
                          {Array.from({ length: total }, (_, i) => (
                            <span key={i} className={i < done ? "on" : undefined} />
                          ))}
                        </span>
                      ) : (
                        total > 0 &&
                        done > 0 && (
                          <span className="day-progress" aria-hidden="true">
                            <span style={{ width: `${Math.min(100, (done / total) * 100)}%` }} />
                          </span>
                        )
                      )}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p id="cal-help" className="hint">
        Arrow keys move between days. Page Up and Page Down change the month.
      </p>
    </div>
  );
}

/** Same day of month in the next/previous month, clamped to that month's length. */
function shiftDay(date: string, delta: number) {
  const d = fromISO(date);
  const target = new Date(d.getFullYear(), d.getMonth() + delta, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), lastDay));
  return toISO(target);
}
