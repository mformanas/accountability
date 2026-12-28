"use client";

import { heatOf } from "@/lib/heat";
import { useId, useMemo, useState } from "react";
import { todayISO } from "@/lib/dates";
import { shortDate } from "@/lib/progression";
import { exerciseHistory, Metric, METRIC_LABEL, metricValue } from "@/lib/workoutStats";
import { describeItem, getExercise, WorkoutLog } from "@/lib/workouts";

/** Days shown in the quick graph. Stats has every day. */
const DAYS_SHOWN = 10;
const when = (iso: string) => (iso === todayISO() ? "Today" : shortDate(iso));
const round1 = (n: number) => Math.round(n * 10) / 10;

const UNIT: Record<Metric, string> = {
  weight: "lb",
  volume: "lb",
  reps: "reps",
  seconds: "sec",
  distance: "",
  minutes: "min",
  hr: "bpm",
  power: "W",
  calories: "kcal",
};

/**
 * Last time's numbers for one exercise, with a History button that opens a quick graph of the days it was
 * logged (top weight, or reps, time or distance when there's no weight) and what was done each day.
 * `logs` is null while they're still loading.
 */
export function ExerciseTrend({ exerciseId, logs }: { exerciseId: string; logs: WorkoutLog[] | null }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const h = useMemo(() => (logs ? exerciseHistory(logs, exerciseId) : null), [logs, exerciseId]);
  const lastItem = useMemo(() => {
    for (const l of logs ?? []) {
      const item = l.items.find((i) => i.exerciseId === exerciseId);
      if (item) return { date: l.date, item };
    }
    return null;
  }, [logs, exerciseId]);

  if (!h) return <p className="trend-last hint">Checking past sessions…</p>;
  if (!lastItem) return <p className="trend-last hint">First time logging this one.</p>;

  const name = getExercise(exerciseId)?.name ?? exerciseId;
  const metric = h.metric;
  const unit = metric === "distance" ? h.unit ?? "" : metric ? UNIT[metric] : "";
  const charted = metric ? h.sessions.filter((s) => metricValue(s, metric) > 0).slice(-DAYS_SHOWN) : [];
  const top = Math.max(1, ...charted.map((s) => metricValue(s, metric!)));
  const best = charted.length ? charted.reduce((a, b) => (metricValue(b, metric!) > metricValue(a, metric!) ? b : a)) : null;
  const label = metric ? (metric === "distance" && unit ? `${METRIC_LABEL.distance} (${unit})` : METRIC_LABEL[metric]) : "";
  const value = (n: number) => `${round1(n)}${unit ? ` ${unit}` : ""}`;

  return (
    <div className="trend">
      <div className="trend-row">
        <p className="trend-last">
          <span className="trend-when">Last time · {when(lastItem.date)}</span>
          <strong>{describeItem(lastItem.item) || "Logged, no numbers"}</strong>
        </p>
        {h.sessions.length > 1 && (
          <button
            type="button"
            className="trend-toggle"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
          >
            <MiniBars values={charted.slice(-6).map((s) => metricValue(s, metric!))} />
            History<span className="visually-hidden"> of {name}</span>
          </button>
        )}
      </div>

      <div id={panelId} className="trend-panel" hidden={!open}>
        {open && (
          <>
            {charted.length > 1 && metric ? (
              <>
                <p className="trend-title">
                  {label}
                  {best && (
                    <span className="hint">
                      {" "}
                      · best {value(metricValue(best, metric))} on {shortDate(best.date)}
                    </span>
                  )}
                </p>
                <div
                  className="trend-chart"
                  aria-hidden="true"
                  style={{ gridTemplateColumns: `repeat(${charted.length}, minmax(0, 1fr))` }}
                >
                  {charted.map((s) => {
                    const v = metricValue(s, metric);
                    return (
                      <div key={s.date} className="trend-col">
                        <span className="trend-value">{round1(v)}</span>
                        <span className="trend-track">
                          <span className="trend-bar" data-heat={heatOf(v, charted.map((c) => metricValue(c, metric)))} style={{ height: `${Math.max(6, (v / top) * 100)}%` }} />
                        </span>
                        <span className="trend-label">{shortDate(s.date)}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="hint trend-title">Not enough numbers yet for a graph.</p>
            )}
            <ol className="trend-list" aria-label={`Past sessions of ${name}, newest first`}>
              {[...h.sessions]
                .reverse()
                .slice(0, DAYS_SHOWN)
                .map((s) => (
                  <li key={s.date}>
                    <span className="trend-list-date">{when(s.date)}</span>
                    <span>{s.detail || "Logged"}</span>
                  </li>
                ))}
            </ol>
            {h.sessions.length > DAYS_SHOWN && <p className="hint trend-note">Stats has every day.</p>}
          </>
        )}
      </div>
    </div>
  );
}

/** A tiny bar picture on the History button, so the trend shows at a glance. */
function MiniBars({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const top = Math.max(...values, 1);
  return (
    <span className="mini-bars" aria-hidden="true">
      {values.map((v, i) => (
        <span key={i} style={{ height: `${Math.max(15, (v / top) * 100)}%` }} />
      ))}
    </span>
  );
}
