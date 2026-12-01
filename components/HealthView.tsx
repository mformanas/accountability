"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { addDays, fromISO, todayISO } from "@/lib/dates";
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
 * through setting it up once.
 */
export function HealthView() {
  const user = useCurrentUser();
  const [rows, setRows] = useState<HealthSteps[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [iPhone, setIPhone] = useState(false);
  const [back, setBack] = useState("");
  const [justSynced, setJustSynced] = useState(false);
  const today = todayISO();

  const load = useCallback(() => {
    setError(null);
    api.healthSteps(addDays(today, -13), today).then(setRows, (e: Error) => setError(e.message));
  }, [today]);

  useEffect(() => {
    load();
    setIPhone(/iPhone|iPod/.test(navigator.userAgent));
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
          <p className="hint">You&apos;ll copy two things into the Shortcut:</p>
          <ul className="health-copy">
            <CopyRow label="Your name in the app" value={user?.id ?? ""} shown={user?.id ?? ""} />
            <CopyRow
              label="The Sheet's link"
              value={process.env.NEXT_PUBLIC_APPS_SCRIPT_URL ?? ""}
              shown="script.google.com link"
            />
          </ul>
          <ol className="health-steps">
            <li>
              In the Shortcuts app, make a new shortcut named exactly <strong>{SHORTCUT_NAME}</strong>.
            </li>
            <li>
              Add <strong>Adjust Date</strong>: Subtract 1 days from Current Date. Then add a second{" "}
              <strong>Adjust Date</strong>: Get Start of Day of the first Adjusted Date. Together they mean
              &ldquo;yesterday at midnight&rdquo;.
            </li>
            <li>
              Add <strong>Find Health Samples</strong>: Type is Steps, Start Date <em>is between</em> the second Adjusted
              Date and Current Date, Group By Day, Fill Missing off. Avoid &ldquo;is in the last 7 days&rdquo;: its oldest day is only
              partly counted and would replace that day&apos;s real total.
            </li>
            <li>
              Add <strong>Repeat with Each</strong> over Health Samples, and inside it:
              <ul>
                <li>
                  <strong>Format Date</strong>: Repeat Item&apos;s Start Date, custom format <code>yyyy-MM-dd</code>.
                </li>
                <li>
                  <strong>Round Number</strong>: Repeat Item&apos;s Value.
                </li>
                <li>
                  <strong>Get Contents of URL</strong>: paste the Sheet&apos;s link, Method POST, Request Body JSON with
                  four fields: <code>action</code> (Text) upsert, <code>tab</code> (Text) checkins,{" "}
                  <code>keyColumns</code> (Array) the numbers 0, 1 and 2, and <code>values</code> (Array) the text: your
                  name, Formatted Date, steps, Rounded Number.
                </li>
              </ul>
            </li>
            <li>Run it once and allow Health access. Your count shows at the top of this page.</li>
            <li>
              In the Automation tab, add two Time of Day automations set to Run Immediately, one in the evening and one
              in the morning. Health is locked while your phone is locked, so the morning run fills in yesterday&apos;s
              final total.
            </li>
          </ol>
        </details>
      </section>
    </div>
  );
}

function CopyRow({ label, value, shown }: { label: string; value: string; shown: string }) {
  const [note, setNote] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNote("Copied");
    } catch {
      setNote("Couldn't copy. Long-press to select it instead.");
    }
    setTimeout(() => setNote(""), 2500);
  }
  return (
    <li>
      <span className="health-copy-label">{label}</span>
      <span className="health-copy-value">{shown}</span>
      <button type="button" className="text-button" onClick={copy} disabled={!value} aria-label={`Copy ${label.toLowerCase()}`}>
        Copy
      </button>
      <span className="hint" role="status">
        {note}
      </span>
    </li>
  );
}
