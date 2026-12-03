"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { isDemo } from "@/lib/demo";
import { withBase } from "@/lib/paths";
import { useCurrentUser } from "@/lib/session";
import { SHORTCUT_NAME, STEPS_GOAL, type HealthSteps } from "@/lib/steps";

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
 * Apple Health can't be read by a website, so an iPhone Shortcut reads the steps and sends them to the
 * Sheet. This page shows what has arrived, runs the Shortcut from the iPhone (Sync now), and walks
 * through setting it up once: Find Health Samples, then Get Contents of URL with the count on the end.
 */
export function HealthView() {
  const user = useCurrentUser();
  const [rows, setRows] = useState<HealthSteps[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [iPhone, setIPhone] = useState(false);
  const [back, setBack] = useState("");
  const [justSynced, setJustSynced] = useState(false);
  const [tz, setTz] = useState("");
  const today = todayISO();

  const load = useCallback(() => {
    setError(null);
    api.healthSteps(addDays(today, -13), today).then(setRows, (e: Error) => setError(e.message));
  }, [today]);

  useEffect(() => {
    load();
    setIPhone(/iPhone|iPod/.test(navigator.userAgent));
    setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "");
    setBack(window.location.origin + withBase("/health/?synced=1"));
    setJustSynced(new URLSearchParams(window.location.search).get("synced") === "1");
    // Coming back from the Shortcuts app shows the new count without a manual reload.
    const onShow = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [load]);

  const connected = !!rows && rows.length > 0;
  const latest = rows?.[rows.length - 1];
  const todayRow = rows?.find((r) => r.date === today);
  const week = rows?.filter((r) => r.date > addDays(today, -7)).reverse() ?? [];
  // The Shortcut pastes Health's step count onto the end of this link (see apps-script/Code.gs doGet).
  const syncLink =
    // No Shortcut link in the demo: it would send real step counts to the Sheet under the demo's name.
    user && process.env.NEXT_PUBLIC_APPS_SCRIPT_URL && tz && !isDemo()
      ? `${process.env.NEXT_PUBLIC_APPS_SCRIPT_URL}?action=steps&user=${encodeURIComponent(user.id)}&tz=${encodeURIComponent(tz)}&count=`
      : "";
  const runUrl =
    `shortcuts://x-callback-url/run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}` +
    (back ? `&x-success=${encodeURIComponent(back)}` : "");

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
          <p>Not connected yet. Set up the Shortcut below once on your iPhone, then tap Sync now.</p>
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
              {justSynced && Date.now() - Date.parse(latest.updatedAt) < 3 * 60000 ? "Synced. " : ""}
              Last sent {timeAgo(latest.updatedAt)}. 7k steps ticks itself at {STEPS_GOAL.toLocaleString()}.
            </p>
          </div>
        )}

        {iPhone ? (
          <p className="health-actions">
            <a className="primary-button" href={runUrl}>
              Sync now
            </a>
            <span className="hint">Opens Shortcuts, sends your steps, then comes back here.</span>
          </p>
        ) : (
          <p className="hint">Sync now works on your iPhone. Open this page there.</p>
        )}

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
            <h2>Set up on your iPhone (once)</h2>
          </summary>
          <p className="hint">Two actions, about two minutes. Do this on your iPhone.</p>
          <ol className="health-steps">
            <li>
              Copy your sync link:{" "}
              <CopyButton value={syncLink} label="Copy my sync link" />
              <span className="hint"> It&apos;s made for {user?.id ?? "you"}, so don&apos;t share it.</span>
            </li>
            <li>
              Open the <strong>Shortcuts</strong> app, tap <strong>+</strong>, and name the shortcut{" "}
              <strong>{SHORTCUT_NAME}</strong>, spelled exactly like that.
            </li>
            <li>
              Tap <strong>Add Action</strong>, search for <strong>Find Health Samples</strong> and add it. Set it to:
              <ul>
                <li>
                  <strong>Type</strong> is <strong>Steps</strong>
                </li>
                <li>
                  Tap <strong>Add Filter</strong>, then set <strong>Start Date</strong> to <strong>is today</strong>
                </li>
                <li>
                  <strong>Group by</strong>: <strong>Day</strong>
                </li>
              </ul>
            </li>
            <li>
              Search for <strong>Get Contents of URL</strong> and add it under the first action. Tap the blue{" "}
              <strong>URL</strong> and paste your sync link.
            </li>
            <li>
              With the cursor still at the very end of the link (right after <code>count=</code>), tap{" "}
              <strong>Health Samples</strong> in the bar above the keyboard. It joins the end of the link as a blue
              bubble. Leave the rest of that action as it is.
            </li>
            <li>
              Tap <strong>▶</strong> to run it. Allow anything it asks, like reading Steps and connecting to
              script.google.com. Come back here and today&apos;s steps show at the top.
            </li>
            <li>
              To send them by itself every day: in Shortcuts, open the <strong>Automation</strong> tab, tap{" "}
              <strong>+</strong>, choose <strong>Time of Day</strong>, pick an evening time like 9 PM and{" "}
              <strong>Daily</strong>, choose <strong>Run Immediately</strong>, tap <strong>Next</strong> and pick{" "}
              <strong>{SHORTCUT_NAME}</strong>.
            </li>
          </ol>
          <p className="hint">
            It sends today&apos;s total each time it runs and replaces the earlier one, so running it more often is fine.
            Tap Sync now whenever you want a fresher count.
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
