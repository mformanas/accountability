"use client";

import Link from "next/link";
import { useRef } from "react";
import type { Category } from "@/lib/store/types";
import { formatLong, todayISO } from "@/lib/dates";
import { burst } from "@/lib/confetti";
import { categoryEmoji, cheer } from "@/lib/fun";

type Props = {
  date: string;
  categories: Category[];
  isDone: (categoryId: string) => boolean;
  onToggle: (categoryId: string, done: boolean) => void;
  isPending: (categoryId: string) => boolean;
};

export function DayChecklist({
  date,
  categories,
  isDone,
  onToggle,
  isPending,
}: Props) {
  // Only items that count toward the day go into the "x of y" and the ring.
  const counted = categories.filter((c) => c.counts);
  const done = counted.filter((c) => isDone(c.id)).length;
  const total = counted.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const allDone = total > 0 && done >= total;
  const ring = useRef<HTMLDivElement>(null);
  const isToday = date === todayISO();

  function celebrate(from: Element | null, c: Category) {
    burst(from, 12);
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
          {total > 0 ? (
            <>
              <p className="progress-text" aria-live="polite">
                <strong>
                  {done} of {total} done.
                </strong>{" "}
                {cheer(done, total)}
              </p>
              <p className="counts-note">
                <span aria-hidden="true">⭐ </span>
                {listNames(counted.map((c) => c.name))} {counted.length === 1 ? "counts" : "count"} toward your day.
              </p>
            </>
          ) : (
            <p className="counts-note">
              Nothing counts toward your day yet. You can choose this when you{" "}
              <Link href="/categories/">add a category</Link>.
            </p>
          )}
          <ul className="checklist">
            {categories.map((c) => {
              const checked = isDone(c.id);
              const id = `check-${c.id}`;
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
                  </label>
                  <Link
                    href={`/category/?id=${encodeURIComponent(c.id)}`}
                    className="details-link"
                    aria-label={`${c.name} details`}
                  >
                    Details
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="panel-foot">
        <Link href="/categories/">Add or remove categories</Link>
      </p>
    </section>
  );
}

/** ["A"] -> "A", ["A", "B"] -> "A and B", ["A", "B", "C"] -> "A, B and C". */
function listNames(names: string[]) {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
