"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { isDemo } from "@/lib/demo";
import { useCurrentUser } from "@/lib/session";
import { STEPS_GOAL, type HealthSteps } from "@/lib/steps";

const dayName = (d: string) => fromISO(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const timeAgo = (iso: string) => {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 2) return "just now";
  if (min < 60) return `${min} minutes ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  return new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
};

/**
 * Apple Health can't be read by a website, so the Health Sync iPhone app (ios/ in this repo) reads it and
 * sends it to the Sheet: daily steps for the 7k steps item, plus activity, workouts, heart, sleep, body,
 * nutrition and mindful minutes in the health_* tabs. Its workouts show up in the workout log (healthImport.ts).
 * This page shows the steps that have arrived and walks through connecting Health Sync once.
 */
export function HealthView() {
  const user = useCurrentUser();
  const [rows, setRows] = useState<HealthSteps[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tz, setTz] = useState("");
  const today = todayISO();

  const load = useCallback(() => {
    setError(null);
    api.healthSteps(addDays(today, -13), today).then(setRows, (e: Error) => setError(e.message));
  }, [today]);

  useEffect(() => {
    load();
    setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "");
    // Coming back to this tab (say, after opening Health Sync) shows the new count without a reload.
    const onShow = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [load]);

  const connected = !!rows && rows.length > 0;
  const latest = rows?.[rows.length - 1];
  const todayRow = rows?.find((r) => r.date === today);
  const week = rows?.filter((r) => r.date > addDays(today, -7)).reverse() ?? [];
  // Health Sync reads the script link and user id from this; it adds count and date itself (see apps-script/Code.gs doGet).
  const syncLink =
    // No sync link in the demo: it would send real step counts to the Sheet under the demo's name.
    user && process.env.NEXT_PUBLIC_APPS_SCRIPT_URL && tz && !isDemo()
      ? `${process.env.NEXT_PUBLIC_APPS_SCRIPT_URL}?action=steps&user=${encodeURIComponent(user.id)}&tz=${encodeURIComponent(tz)}&count=`
      : "";

  return (
    <div className="health-view">
      <section className="card" aria-labelledby="health-status">
        <h2 id="health-status">Steps from Apple Health</h2>
        {error && (
          <div role="alert" className="error">
            Couldn&apos;t load your steps. {error}{" "}
            <button type="button" className="text-button" onClick={load}>
              Try again
            </button>
          </div>
        )}
        {rows === null && !error && <p role="status">Checking for steps from your iPhone…</p>}
        {rows !== null && !connected && (
          <p>Not connected yet. Set up Health Sync on your iPhone below, then open it to send your Apple Health data.</p>
        )}
        {connected && latest && (
          <div role="status">
            <p className="health-big">
              {todayRow ? (
                <>
                  <strong>{todayRow.steps.toLocaleString()}</strong> steps today
                  {todayRow.steps >= STEPS_GOAL && <span aria-hidden="true"> 🎉</span>}
                </>
              ) : (
                <>
                  No steps sent yet today. Last: <strong>{latest.steps.toLocaleString()}</strong> on {dayName(latest.date)}
                </>
              )}
            </p>
            <p className="hint">
              Last sent {timeAgo(latest.updatedAt)}. 7k steps ticks itself at {STEPS_GOAL.toLocaleString()}.
            </p>
          </div>
        )}

        <p className="hint health-when">
          Health Sync sends your steps, workouts, sleep and the rest of Apple Health each time you open it on your
          iPhone, and a few times a day on its own. Its workouts show up in your workout log.
        </p>

        {week.length > 0 && (
          <>
            <h3 className="health-sub">Last 7 days</h3>
            <ul className="health-days">
              {week.map((r) => (
                <li key={r.date}>
                  <span>{dayName(r.date)}</span>
                  <span>
                    {r.steps.toLocaleString()}
                    {r.steps >= STEPS_GOAL ? <span className="visually-hidden">, goal met</span> : null}
                    <span aria-hidden="true">{r.steps >= STEPS_GOAL ? " ✓" : ""}</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card">
        <details className="health-setup" open={rows !== null && !connected}>
          <summary>
            <h2>Set up Health Sync on your iPhone (once)</h2>
          </summary>
          <ol className="health-steps">
            <li>
              Install <strong>Health Sync</strong> on your iPhone from Xcode on your Mac. The steps are in{" "}
              <code>ios/README.md</code> in this app&apos;s code.
            </li>
            <li>
              On your iPhone, copy your sync link:{" "}
              <CopyButton value={syncLink} label="Copy my sync link" />
              <span className="hint"> It&apos;s made for {user?.id ?? "you"}, so don&apos;t share it.</span>
            </li>
            <li>
              Open <strong>Health Sync</strong>, tap the gear, paste the link, tap <strong>Use this link</strong>, then{" "}
              <strong>Done</strong>.
            </li>
            <li>
              When Apple Health asks, tap <strong>Turn On All</strong>, then <strong>Sync now</strong>. Come back here
              and today&apos;s steps show at the top. To fill in older days, use <strong>History</strong> in its Settings.
            </li>
            <li>
              For syncs on its own, keep <strong>Background App Refresh</strong> on in iPhone Settings, and don&apos;t
              swipe Health Sync away in the app switcher.
            </li>
          </ol>
          <p className="hint">
            With a free Apple ID, Health Sync stops opening 7 days after you install it. Plug your iPhone into your
            Mac and press Run in Xcode again; your settings stay.
          </p>
        </details>
      </section>

      <p className="hint strava-link">
        Workouts come from Strava instead: <Link href="/strava/">see Strava workouts</Link>.
      </p>
    </div>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [note, setNote] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNote("Copied");
    } catch {
      setNote("Couldn't copy. Try again in Safari.");
    }
    setTimeout(() => setNote(""), 2500);
  }
  return (
    <>
      <button type="button" className="primary-button health-copy-button" onClick={copy} disabled={!value}>
        {label}
      </button>{" "}
      <span className="hint" role="status">
        {note}
      </span>
    </>
  );
}
