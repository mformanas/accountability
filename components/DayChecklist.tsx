"use client";

import Link from "next/link";
import type { Category } from "@/lib/store/types";
import { formatLong, todayISO } from "@/lib/dates";

type Props = {
  date: string;
  categories: Category[];
  isDone: (categoryId: string) => boolean;
  onToggle: (categoryId: string, done: boolean) => void;
  pending: Set<string>;
};

export function DayChecklist({ date, categories, isDone, onToggle, pending }: Props) {
  const done = categories.filter((c) => isDone(c.id)).length;
  return (
    <section className="day-panel" aria-labelledby="day-heading">
      <h2 id="day-heading">
        {formatLong(date)}
        {date === todayISO() && <span className="badge">Today</span>}
      </h2>
      {categories.length === 0 ? (
        <p>
          You have no categories yet. <Link href="/categories/">Add one</Link> to start tracking.
        </p>
      ) : (
        <>
          <p className="progress-text">
            {done} of {categories.length} done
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
                    onChange={(e) => onToggle(c.id, e.target.checked)}
                  />
                  <label htmlFor={id}>{c.name}</label>
                  <Link href={`/category/?id=${encodeURIComponent(c.id)}`} className="details-link" aria-label={`${c.name} details`}>
                    Details
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p>
        <Link href="/categories/">Add or remove categories</Link>
      </p>
    </section>
  );
}
