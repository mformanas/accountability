"use client";

import { KeyboardEvent, useEffect, useRef } from "react";
import type { Category } from "@/lib/store/types";
import { isStepsCategory } from "@/lib/store/types";
import { categoryEmoji } from "@/lib/fun";
import { burst } from "@/lib/confetti";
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
  categories: Category[];
  isDone: (date: string, categoryId: string) => boolean;
  valueOf: (date: string, categoryId: string) => number | undefined;
  /** Keys "date|categoryId" that are saving. */
  pending: Set<string>;
  onToggle: (date: string, categoryId: string, done: boolean) => void;
  /** The Steps chip on a day: opens that day's step box. */
  onStepsPress: (date: string, categoryId: string) => void;
};

/** 8200 -> "8.2k", 12000 -> "12k", 950 -> "950". */
export function shortSteps(n: number) {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return `${k >= 10 ? Math.round(k) : Math.round(k * 10) / 10}k`;
}

export function Calendar({
  month,
  selected,
  onSelect,
  onMonthChange,
  doneCount,
  categories,
  isDone,
  valueOf,
  pending,
  onToggle,
  onStepsPress,
}: Props) {
  const total = categories.length;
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
                const canTick = inMonth && date <= today && total > 0;
                // Only the selected day's boxes are in the Tab order; arrow keys move between days.
                const tickTab = isSelected ? 0 : -1;
                const short = formatLong(date).replace(/^\w+, /, "");
                return (
                  <td
                    key={date}
                    className={[inMonth ? null : "outside", isToday ? "today-cell" : null].filter(Boolean).join(" ") || undefined}
                  >
                    <div
                      className={[
                        "day",
                        isSelected && "selected",
                        isToday && "today",
                        complete && "complete",
                        inMonth && date > today && "future",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <button
                        type="button"
                        className="day-pick"
                        ref={(el) => {
                          if (el) buttons.current.set(date, el);
                          else buttons.current.delete(date);
                        }}
                        tabIndex={date === tabbable ? 0 : -1}
                        aria-label={label}
                        aria-pressed={isSelected}
                        aria-current={isToday ? "date" : undefined}
                        onClick={() => {
                          if (!inMonth) onMonthChange(monthOf(date));
                          onSelect(date);
                        }}
                        onKeyDown={(e) => onKeyDown(e, date)}
                      />
                      {isToday && (
                        <span className="today-sticker" aria-hidden="true">
                          Today
                        </span>
                      )}
                      <span className="day-number" aria-hidden="true">
                        {fromISO(date).getDate()}
                      </span>
                      {complete && (
                        <span className="day-star" aria-hidden="true">
                          🌟
                        </span>
                      )}
                      {canTick && (
                        <div className="day-ticks">
                          {categories.map((c) => {
                            const k = `${date}|${c.id}`;
                            const on = isDone(date, c.id);
                            if (isStepsCategory(c.name)) {
                              const steps = valueOf(date, c.id);
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  tabIndex={tickTab}
                                  className={`tick tick-steps${on ? " on" : ""}`}
                                  aria-label={`${c.name} on ${short}: ${
                                    steps ? `${steps.toLocaleString()} steps` : "not entered"
                                  }. Enter steps`}
                                  aria-busy={pending.has(k) || undefined}
                                  onClick={() => onStepsPress(date, c.id)}
                                >
                                  <span aria-hidden="true">
                                    👟{steps ? <span className="tick-num"> {shortSteps(steps)}</span> : null}
                                  </span>
                                </button>
                              );
                            }
                            return (
                              <span key={c.id} className={`tick${on ? " on" : ""}`} title={c.name}>
                                <input
                                  type="checkbox"
                                  tabIndex={tickTab}
                                  checked={on}
                                  aria-label={`${c.name} on ${short}`}
                                  aria-busy={pending.has(k) || undefined}
                                  onChange={(e) => {
                                    if (e.target.checked) burst(e.target, 8);
                                    onToggle(date, c.id, e.target.checked);
                                  }}
                                />
                                <span className="tick-face" aria-hidden="true">
                                  {categoryEmoji(c.name)}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p id="cal-help" className="visually-hidden">
        Tap a little box on any day to tick it off. With a keyboard, arrow keys move between days, Tab moves into
        that day&apos;s boxes, and Page Up and Page Down change the month.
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
