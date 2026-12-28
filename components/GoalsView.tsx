"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { GOAL_FIELDS, loadGoals, saveGoals, type GoalKey, type Goals } from "@/lib/goals";
import { InkLoader } from "@/components/InkLoader";

const SECTIONS: { title: string; note: string; keys: GoalKey[] }[] = [
  { title: "Steps", note: "A day. Your week and month goals follow from it.", keys: ["steps"] },
  { title: "Workouts, each week", note: "Days count from the moves you log: mostly leg, push or pull moves.", keys: ["legsWeek", "pushWeek", "pullWeek"] },
  { title: "Workouts, each day", note: "Log these as moves in the Workout tab. Dead hang is a timed move.", keys: ["pushups", "pullups", "squats", "hangMin"] },
  { title: "Cardio, each week", note: "Weekly only; there is no daily goal for these.", keys: ["runWeek", "rideWeek", "swimWeek"] },
  { title: "Nutrients, each day", note: "From Apple Health. Your week goal follows from it.", keys: ["kcal", "protein", "carbs", "fat"] },
];

/** The Set goals page: one field per goal, typed by him. Empty means no goal. */
export function GoalsView() {
  const [drafts, setDrafts] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadGoals().then(
      ({ goals }) => setDrafts(Object.fromEntries(Object.entries(goals).map(([k, v]) => [k, String(v)]))),
      () => setDrafts({}),
    );
  }, []);

  if (!drafts) return <InkLoader label="Loading your goals" />;

  return (
    <form
      className="goals-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const next: Goals = {};
        for (const f of GOAL_FIELDS) {
          const raw = (drafts[f.key] ?? "").trim();
          if (!raw) continue;
          const n = Number(raw);
          if (!(n > 0) || n > f.max) return setError(`Enter ${f.label.toLowerCase()} from 1 to ${f.max.toLocaleString()}, or leave it empty.`);
          next[f.key] = f.unit === "mi" || f.unit === "min" ? Math.round(n * 10) / 10 : Math.round(n);
        }
        setError(null);
        setBusy(true);
        try {
          await saveGoals(next);
          setMsg("Saved. Home and each habit's page now show these goals.");
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {SECTIONS.map((s) => (
        <fieldset key={s.title} className="goals-group">
          <legend>{s.title}</legend>
          <p className="hint">{s.note}</p>
          {s.keys.map((k) => {
            const f = GOAL_FIELDS.find((x) => x.key === k)!;
            return (
              <label key={k} className="goals-row">
                <span className="goals-name">{f.label}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step={f.unit === "mi" || f.unit === "min" ? "0.1" : "1"}
                  value={drafts[k] ?? ""}
                  placeholder="No goal"
                  onChange={(e) => {
                    setMsg(null);
                    setDrafts((d) => ({ ...d, [k]: e.target.value }));
                  }}
                />
                <span className="goals-unit">
                  {f.unit} a {f.per}
                </span>
              </label>
            );
          })}
        </fieldset>
      ))}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <p role="status" className="quick-note">
        {msg}
      </p>
      <div className="dots-actions">
        <button type="submit" className="primary-button" disabled={busy}>
          {busy ? "Saving…" : "Save goals"}
        </button>
        <Link href="/" className="text-button">
          Back to Home
        </Link>
      </div>
    </form>
  );
}
