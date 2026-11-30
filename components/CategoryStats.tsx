"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { addDays, formatLong, fromISO, todayISO } from "@/lib/dates";

/** Simple history for one category. A starting point for the real detail page. */
export function CategoryStats({ categoryId }: { categoryId: string }) {
  const [days, setDays] = useState<Set<string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = todayISO();

  useEffect(() => {
    api.checkIns(addDays(todayISO(), -365), todayISO()).then(
      (rows) => setDays(new Set(rows.filter((r) => r.done && r.categoryId === categoryId).map((r) => r.date))),
      (e: Error) => setError(e.message),
    );
  }, [categoryId]);

  if (error) return <p role="alert" className="error">{error}</p>;
  if (!days) return <p role="status">Loading history…</p>;

  // Streak counts back from today, or from yesterday if today isn't ticked yet.
  let streak = 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  while (days.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  const last30 = Array.from({ length: 30 }, (_, i) => addDays(today, -i)).filter((d) => days.has(d)).length;
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));

  return (
    <>
      <dl className="stats">
        <div>
          <dt>Current streak</dt>
          <dd>{streak} {streak === 1 ? "day" : "days"}</dd>
        </div>
        <div>
          <dt>Last 30 days</dt>
          <dd>{last30} of 30</dd>
        </div>
        <div>
          <dt>Past year</dt>
          <dd>{days.size} {days.size === 1 ? "day" : "days"}</dd>
        </div>
      </dl>

      <h2>Last two weeks</h2>
      <ol className="strip">
        {last14.map((d) => (
          <li key={d} className={days.has(d) ? "on" : undefined}>
            <span aria-hidden="true">{fromISO(d).toLocaleDateString(undefined, { weekday: "narrow" })}</span>
            <span className="visually-hidden">
              {formatLong(d)}: {days.has(d) ? "done" : "not done"}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
