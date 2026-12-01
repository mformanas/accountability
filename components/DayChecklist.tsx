"use client";

import Link from "next/link";
import { useRef } from "react";
import { isStepsCategory, isWeightItem, type Category } from "@/lib/store/types";
import { WeightDay } from "./WeightDay";
import { formatLong, todayISO } from "@/lib/dates";
import { burst, STAR_BITS, STAR_COLORS } from "@/lib/confetti";
import { categoryEmoji } from "@/lib/fun";
import { isWorkoutCategory } from "@/lib/workouts";

type Props = {
  date: string;
  categories: Category[];
  isDone: (categoryId: string) => boolean;
  onToggle: (categoryId: string, done: boolean) => void;
  isPending: (categoryId: string) => boolean;
  /** The number saved for an item that day, such as the step count from Apple Health. */
  valueOf?: (categoryId: string) => number | undefined;
  /** A weight was saved for a day that had none (the Weight item is now done). */
  onWeightLogged?: () => void;
};

export function DayChecklist({
  date,
  categories,
  isDone,
  onToggle,
  isPending,
  valueOf,
  onWeightLogged,
}: Props) {
  // Only items that count toward the day go into the "x of y" and the ring.
  const counted = categories.filter((c) => c.counts);
  const others = categories.filter((c) => !c.counts);
  const done = counted.filter((c) => isDone(c.id)).length;
  const total = counted.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const allDone = total > 0 && done >= total;
  const ring = useRef<HTMLDivElement>(null);
  const isToday = date === todayISO();

  function celebrate(from: Element | null, c: Category) {
    if (c.counts) {
      // Items that count get a big burst of green and stars.
      burst(from, 18, { bits: STAR_BITS, colors: STAR_COLORS, emojiEvery: 2, reach: 70 });
    } else {
      // Everything else gets a small, quiet puff of purple dots.
      burst(from, 6, { colors: ["#8f7bff", "#b9a0ff"], emojiEvery: 0, reach: 28 });
    }
    if (c.counts && done + 1 >= total) setTimeout(() => burst(ring.current, 28), 150);
  }

  return (
    <section
      className={`day-panel${allDone ? " all-done" : ""}`}
      aria-labelledby="day-heading"
    >
      <div className="day-panel-top">
        <h2 id="day-heading">
          {formatLong(date)}
          {isToday && <span className="badge">Today</span>}
        </h2>
        {total > 0 && (
          <div
            ref={ring}
            className="ring"
            style={{ "--pct": `${pct}%` } as React.CSSProperties}
            aria-hidden="true"
          >
            <span>{allDone ? "🏆" : `${pct}%`}</span>
          </div>
        )}
      </div>

      {categories.length === 0 ? (
        <p>
          You have no categories yet. <Link href="/categories/">Add one</Link>{" "}
          to start tracking.
        </p>
      ) : (
        <>
          <p className="visually-hidden" aria-live="polite">
            {total > 0 ? `${done} of ${total} done.` : ""}
          </p>
          {counted.length > 0 && (
            <div className="check-group goals">
              <h3 className="visually-hidden">Counts toward your day</h3>
              <ItemList items={counted} {...{ date, isDone, onToggle, isPending, valueOf, celebrate, onWeightLogged }} />
            </div>
          )}
          {others.length > 0 && (
            <div className="check-group extras">
              <h3 className="visually-hidden">Other items</h3>
              <ItemList items={others} {...{ date, isDone, onToggle, isPending, valueOf, celebrate, onWeightLogged }} />
            </div>
          )}
        </>
      )}
      <p className="panel-foot">
        <Link href="/categories/">Edit, add or delete items</Link>
      </p>
    </section>
  );
}

type ListProps = {
  date: string;
  items: Category[];
  isDone: (categoryId: string) => boolean;
  onToggle: (categoryId: string, done: boolean) => void;
  isPending: (categoryId: string) => boolean;
  valueOf?: (categoryId: string) => number | undefined;
  celebrate: (from: Element | null, c: Category) => void;
  onWeightLogged?: () => void;
};

function ItemList({ date, items, isDone, onToggle, isPending, valueOf, celebrate, onWeightLogged }: ListProps) {
  return (
    <ul className="checklist">
      {items.map((c) => {
        const checked = isDone(c.id);
        if (isWeightItem(c)) {
          // Weight is done for the day once a weight is saved; its row is the one-line weight entry.
          // It shows nothing for days still to come, as there's no weight to log yet.
          if (date > todayISO()) return null;
          return (
            <li key={c.id} className={`weight-item${checked ? " checked" : ""}`}>
              <WeightDay
                date={date}
                onLogged={(from) => {
                  celebrate(from, c);
                  onWeightLogged?.();
                }}
              />
            </li>
          );
        }
        const id = `check-${c.id}`;
        const steps = isStepsCategory(c.name) ? valueOf?.(c.id) : undefined;
        return (
          <li key={c.id} className={checked ? "checked" : undefined}>
            <input
              id={id}
              type="checkbox"
              checked={checked}
              aria-busy={isPending(c.id) || undefined}
              onChange={(e) => {
                const value = e.target.checked;
                if (value) celebrate(e.target, c);
                onToggle(c.id, value);
              }}
            />
            <label htmlFor={id}>
              <span className="cat-emoji" aria-hidden="true">
                {categoryEmoji(c.name)}
              </span>
              {c.name}
              {steps !== undefined && (
                <span className="item-count">
                  <span className="visually-hidden">, </span>
                  {steps.toLocaleString()} steps
                </span>
              )}
            </label>
            {isStepsCategory(c.name) && (
              <Link href="/health/" className="open-arrow is-quiet health-link" aria-label="Apple Health steps">
                <span aria-hidden="true">♥</span>
              </Link>
            )}
            {isWorkoutCategory(c.name) ? (
              <Link
                href={`/category/?id=${encodeURIComponent(c.id)}`}
                className="open-arrow"
                aria-label={`Open ${c.name}`}
              >
                <span aria-hidden="true">›</span>
              </Link>
            ) : (
              // Every other item opens its trend over time.
              <Link
                href={`/category/?id=${encodeURIComponent(c.id)}`}
                className="open-arrow is-quiet"
                aria-label={`${c.name} trend`}
              >
                <span aria-hidden="true">›</span>
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
