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
  pending: Set<string>;
};

export function DayChecklist({ date, categories, isDone, onToggle, pending }: Props) {
  const done = categories.filter((c) => isDone(c.id)).length;
  const total = categories.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const allDone = total > 0 && done >= total;
  const ring = useRef<HTMLDivElement>(null);
  const isToday = date === todayISO();

  return (
    <section className={`day-panel${allDone ? " all-done" : ""}`} aria-labelledby="day-heading">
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

      {total === 0 ? (
        <p>
          You have no categories yet. <Link href="/categories/">Add one</Link> to start tracking.
        </p>
      ) : (
        <>
          <p className="progress-text" aria-live="polite">
            <strong>
              {done} of {total} done.
            </strong>{" "}
            {cheer(done, total)}
          </p>
          <ul className="checklist">
            {categories.map((c) => {
              const id = `check-${c.id}`;
              const checked = isDone(c.id);
              return (
                <li key={c.id} className={checked ? "checked" : undefined}>
                  <input
                    id={id}
                    type="checkbox"
                    checked={checked}
                    aria-busy={pending.has(c.id) || undefined}
                    onChange={(e) => {
                      const value = e.target.checked;
                      if (value) {
                        burst(e.target, 12);
                        if (done + 1 >= total) setTimeout(() => burst(ring.current, 28), 150);
                      }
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
