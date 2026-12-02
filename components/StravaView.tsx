"use client";

import { useCallback, useEffect, useState } from "react";
import { fromISO } from "@/lib/dates";
import { importStrava } from "@/lib/stravaApi";
import { readActivities } from "@/lib/stravaImport";
import { workoutApi } from "@/lib/workoutApi";
import { describeItem, type WorkoutLog } from "@/lib/workouts";

const dayName = (d: string) => fromISO(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

type Summary = Awaited<ReturnType<typeof importStrava>>;

/**
 * Strava workouts reach the app through Claude: Strava's connector works only with Claude, so Claude reads
 * the activities and pastes them here (on its evening run, or when asked to "sync Strava"). This page shows
 * what has arrived and has the box Claude pastes into.
 */
export function StravaView() {
  const [logs, setLogs] = useState<WorkoutLog[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Summary | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    workoutApi.history().then(
      (all) => setLogs(all.filter((l) => l.id.startsWith("strava-")).slice(0, 10)),
      (e: Error) => setError(e.message),
    );
  }, []);
  useEffect(load, [load]);

  async function runImport(e: React.FormEvent) {
    e.preventDefault();
    setImportError(null);
    setResult(null);
    let activities;
    try {
      activities = readActivities(text);
    } catch (err) {
      setImportError((err as Error).message);
      return;
    }
    setBusy(true);
    try {
      setResult(await importStrava(activities));
      setText("");
      load();
    } catch (err) {
      setImportError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="health-view">
      <section className="card" aria-labelledby="strava-status">
        <h2 id="strava-status">Workouts from Strava</h2>
        <p className="hint">
          Claude adds your Strava workouts every evening. To sync now, tell Claude &quot;sync Strava&quot; in your app
          channel. A workout you also typed here isn&apos;t added twice; Strava&apos;s numbers fill its blank boxes.
        </p>
        {error && (
          <div role="alert" className="error">
            Couldn&apos;t load your workouts. {error}{" "}
            <button type="button" className="text-button" onClick={load}>
              Try again
            </button>
          </div>
        )}
        {logs === null && !error && <p role="status">Checking for Strava workouts…</p>}
        {logs !== null && logs.length === 0 && <p>None yet. They show here, and in Stats, once the first sync runs.</p>}
        {logs !== null && logs.length > 0 && (
          <>
            <h3 className="health-sub">Latest</h3>
            <ul className="health-days">
              {logs.map((l) => (
                <li key={l.id}>
                  <span>
                    {dayName(l.date)}: {l.name.replace(/ · Strava$/, "")}
                  </span>
                  <span>{l.items[0] ? describeItem(l.items[0]) : ""}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card">
        <details className="health-setup">
          <summary>
            <h2>Add activities (for Claude)</h2>
          </summary>
          <form onSubmit={runImport} className="strava-import">
            <label htmlFor="strava-json">Strava activities, as JSON</label>
            <textarea
              id="strava-json"
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
              aria-describedby="strava-json-hint"
            />
            <p id="strava-json-hint" className="hint">
              A list of activities with Strava&apos;s field names (id, name, sport_type, start_date_local, moving_time,
              distance, average_heartrate and so on).
            </p>
            <button type="submit" className="primary-button" disabled={busy || !text.trim()}>
              {busy ? "Adding…" : "Add to my workouts"}
            </button>
          </form>
          {importError && (
            <p role="alert" className="error">
              {importError}
            </p>
          )}
          {result && (
            <div role="status" className="strava-result">
              <p>
                <strong>Import done.</strong> Added {result.added.length}, filled {result.filled.length}, already there{" "}
                {result.already.length}, skipped {result.skipped.length}.
              </p>
              <ul>
                {result.added.map((s) => (
                  <li key={"a" + s}>Added: {s}</li>
                ))}
                {result.filled.map((s) => (
                  <li key={"f" + s}>Filled: {s}</li>
                ))}
                {result.skipped.map((s) => (
                  <li key={"s" + s}>Skipped: {s}</li>
                ))}
              </ul>
            </div>
          )}
        </details>
      </section>
    </div>
  );
}
