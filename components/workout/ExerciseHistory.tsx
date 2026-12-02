"use client";

import { useMemo } from "react";
import { todayISO } from "@/lib/dates";
import { describeBest, exerciseHistory } from "@/lib/exerciseHistory";
import { shortDate } from "@/lib/progression";
import { describeItem, getExercise, WorkoutLog } from "@/lib/workouts";

const SHOWN = 5;
const when = (iso: string) => (iso === todayISO() ? "Today" : shortDate(iso));

/**
 * What you did on this exercise before, shown where you log or do it. One line says last time and your best;
 * tapping it opens the last few sessions with each set's numbers. `logs` is null while they're still loading.
 */
export function ExerciseHistory({ exerciseId, logs }: { exerciseId: string; logs: WorkoutLog[] | null }) {
  const h = useMemo(() => (logs ? exerciseHistory(logs, exerciseId, SHOWN) : null), [logs, exerciseId]);
  if (!h) return <p className="ex-history hint">Checking past sessions…</p>;
  const lastOne = h.sessions[0];
  if (!lastOne) return <p className="ex-history hint">No log yet for this one.</p>;

  const name = getExercise(exerciseId)?.name ?? exerciseId;
  const lastLine = (
    <span>
      Last time ({when(lastOne.date)}): <strong>{describeItem(lastOne.item) || "no numbers"}</strong>
    </span>
  );
  const bestLine =
    h.best && h.count > 1 ? (
      <span className="ex-history-best">
        <span aria-hidden="true">🏆 </span>Best: {describeBest(exerciseId, h.best.set)} ({when(h.best.date)})
      </span>
    ) : null;

  if (h.sessions.length < 2) return <p className="ex-history">{lastLine}</p>;
  return (
    <details className="ex-history">
      <summary>
        {lastLine}
        {bestLine}
        <span className="ex-history-more">
          Past {h.sessions.length}
          <span className="visually-hidden"> sessions of {name}</span>
        </span>
      </summary>
      <ol className="ex-history-list" aria-label={`Past sessions of ${name}, newest first`}>
        {h.sessions.map((s, i) => (
          <li key={i}>
            <span className="ex-history-date">{when(s.date)}</span>
            <span>{describeItem(s.item) || "no numbers"}</span>
          </li>
        ))}
      </ol>
      {h.count > SHOWN && (
        <p className="hint ex-history-note">
          Your last {SHOWN} sessions. Stats has the full history.
        </p>
      )}
    </details>
  );
}
