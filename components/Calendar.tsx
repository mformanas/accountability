"use client";

import { CSSProperties, KeyboardEvent, useEffect, useRef } from "react";
import { burst, STAR_COLORS } from "@/lib/confetti";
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
import type { Finisher } from "@/lib/store/types";

/** One tick or untick on a day's checklist, so that day's square can react. */
export type DayPulse = {
  date: string;
  /** Ticked (true) or unticked (false). */
  up: boolean;
  /** The item counts toward the day's star. */
  counts: boolean;
  /** This tick finished the day. */
  completed: boolean;
  /** Goes up by one on every tick, so the same day can react again. */
  n: number;
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Props = {
  month: Month;
  selected: string;
  onSelect: (date: string) => void;
  onMonthChange: (month: Month) => void;
  /** Number of categories done on each date. */
  doneCount: (date: string) => number;
  /** How many items are on the checklist. */
  total: number;
  /** The latest tick, if any. */
  pulse?: DayPulse | null;
  /** Other people who finished this day: shown as small initials, never their items. */
  others?: (date: string) => Finisher[];
};

const MAX_FACES = 3;

/** A steady color for each person, so the same friend always has the same dot. */
export function personHue(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return h;
}

export const initial = (name: string) => Array.from(name.trim())[0]?.toUpperCase() ?? "?";

function listNames(names: string[]) {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function Calendar({
  month,
  selected,
  onSelect,
  onMonthChange,
  doneCount,
  total,
  pulse,
  others,
}: Props) {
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

  // When an item is ticked, the day's square bounces, and a tick that counts sends up a few sparkles.
  useEffect(() => {
    if (!pulse) return;
    const square = buttons.current.get(pulse.date)?.parentElement;
    if (!square) return;
    const kind = pulse.completed ? "pulse-done" : pulse.up ? "pulse-up" : "pulse-down";
    const all = ["pulse-up", "pulse-down", "pulse-done", "pulse-extra"];
    square.classList.remove(...all);
    void square.offsetWidth; // restart the animation if it is already running
    square.classList.add(kind);
    if (pulse.up && !pulse.counts) square.classList.add("pulse-extra");
    if (pulse.up) {
      if (pulse.counts) {
        burst(square, pulse.completed ? 14 : 7, {
          bits: pulse.completed ? ["🌟", "⭐", "✨", "💚"] : ["✨", "💚"],
          colors: STAR_COLORS,
          emojiEvery: 2,
          reach: pulse.completed ? 42 : 24,
        });
      } else {
        burst(square, 4, { colors: ["#8f7bff", "#b9a0ff"], emojiEvery: 0, reach: 18 });
      }
    }
    const done = (e: AnimationEvent) => e.target === square && square.classList.remove(...all);
    square.addEventListener("animationend", done, { once: true });
    return () => square.removeEventListener("animationend", done);
  }, [pulse]);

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
                const friends = inMonth ? others?.(date) ?? [] : [];
                const label = [
                  formatLong(date),
                  total ? `${done} of ${total} done` : null,
                  friends.length ? `${listNames(friends.map((f) => f.name))} finished their day` : null,
                  isToday ? "today" : null,
                ]
                  .filter(Boolean)
                  .join(", ");
                const complete = total > 0 && done >= total;
                // How full the square is: it fills up like a glass as items that count get ticked.
                const fill = total > 0 ? Math.min(done / total, 1) : 0;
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
                      <span className="day-fill-clip" aria-hidden="true">
                        <span
                          className={`day-fill${fill > 0 ? " on" : ""}`}
                          style={{ "--fill": fill } as CSSProperties}
                        />
                      </span>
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
                      {friends.length > 0 && (
                        <span className="day-people" aria-hidden="true">
                          {friends.slice(0, friends.length > MAX_FACES ? MAX_FACES - 1 : MAX_FACES).map((f) => (
                            <span
                              key={f.userId}
                              className="face"
                              style={{ ["--hue" as string]: personHue(f.userId) }}
                              title={f.name}
                            >
                              {initial(f.name)}
                            </span>
                          ))}
                          {friends.length > MAX_FACES && (
                            <span className="face more">+{friends.length - (MAX_FACES - 1)}</span>
                          )}
                        </span>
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
        Tap a day to see its checklist. With a keyboard, arrow keys move between days, and Page Up and Page Down
        change the month.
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
