"use client";

import { useEffect, useState } from "react";
import { addDays, fromISO } from "@/lib/dates";
import { timeOf } from "@/lib/quickLog";
import type { HealthChoice } from "@/lib/store/types";
import { workoutApi } from "@/lib/workoutApi";
import type { WorkoutLog } from "@/lib/workouts";
import { InkLoader } from "@/components/InkLoader";
import { SidePanel } from "./DetailPanel";

/*
 * Jan 2 (Manas: "Yes, bring it back", about linking by hand; his Dec 27 words: "I should have option to manually link
 * those two as well"). The button went with the old Stats tab's list of logged workouts when the demo's design became
 * the main one (Jan 1), not by his choice. It now sits on each typed workout in the detail pages' lists, next to the
 * pencil, and opens this panel: the Apple Health workouts from the day before to the day after, to link or unlink.
 * A link by hand wins over the match by time, and an unlinked pair stays apart (lib/healthLink.ts). A linked pair is
 * one entry everywhere, so nothing is counted twice; every open page adds up again at once.
 */

const dayText = (d: string) => fromISO(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

function lengthText(min?: number) {
  if (!min) return "";
  const m = Math.round(min);
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`;
}

/** What one Apple Health workout was: its type, when, and how long. */
const facts = (c: HealthChoice) => [dayText(c.date), c.start ? timeOf(c.start) : "", lengthText(c.item.minutes)].filter(Boolean).join(" · ");

export function HealthLinkPanel({ log, onClose }: { log: Pick<WorkoutLog, "id" | "name" | "date"> | null; onClose: () => void }) {
  const [choices, setChoices] = useState<HealthChoice[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState("");
  const from = log ? addDays(log.date, -1) : "";
  const to = log ? addDays(log.date, 1) : "";

  useEffect(() => {
    if (!log) return;
    let live = true;
    setChoices(null);
    setError("");
    setStatus("");
    workoutApi.healthChoices(from, to).then(
      (c) => live && setChoices(c),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [log, from, to]);

  async function change(c: HealthChoice, link: boolean) {
    if (!log) return;
    setBusy(c.healthId);
    setError("");
    setStatus(link ? `Linking ${c.name}…` : `Unlinking ${c.name}…`);
    try {
      await workoutApi.setHealthLink(log, c.healthId, link);
      setChoices(await workoutApi.healthChoices(from, to));
      setStatus(link ? `Linked ${c.name} to ${log.name}. They count once.` : `Unlinked ${c.name}. It counts as its own workout again.`);
    } catch (e) {
      setStatus("");
      setError(`Couldn't save that. ${(e as Error).message}`);
    } finally {
      setBusy("");
    }
  }

  const mine = (choices ?? []).filter((c) => c.linkedTo === log?.id);
  const others = (choices ?? []).filter((c) => c.linkedTo !== log?.id);

  return (
    <SidePanel open={!!log} title={log ? `Link ${log.name}` : ""} onClose={onClose}>
      {log && (
        <>
          <p className="hint">
            Pick the Apple Health workout that was the same session as {log.name} on {dayText(log.date)}. A linked pair counts once.
          </p>
          {!choices && !error && <InkLoader label="Finding Apple Health workouts" />}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {choices && (
            <>
              <h3>Linked now</h3>
              {mine.length === 0 ? (
                <p className="hint">Nothing is linked to this workout.</p>
              ) : (
                <ul className="detail-list link-choices">
                  {mine.map((c) => (
                    <li key={c.healthId}>
                      <strong>{c.name}</strong>
                      <span>
                        {facts(c)} · {c.auto ? "Matched by time" : "Linked by you"}
                      </span>
                      <button type="button" disabled={!!busy} onClick={() => change(c, false)}>
                        {busy === c.healthId ? "Unlinking…" : "Unlink"}
                        <span className="visually-hidden"> {c.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <h3>Apple Health workouts near this day</h3>
              {others.length === 0 ? (
                <p className="hint">
                  No other Apple Health workouts from {dayText(from)} to {dayText(to)}.
                </p>
              ) : (
                <ul className="detail-list link-choices">
                  {others.map((c) => (
                    <li key={c.healthId}>
                      <strong>{c.name}</strong>
                      <span>{facts(c)}</span>
                      {c.linkedTo && <span>Now with {c.linkedToName ?? "another workout"}. Linking moves it here.</span>}
                      <button type="button" disabled={!!busy} onClick={() => change(c, true)}>
                        {busy === c.healthId ? "Linking…" : "Link"}
                        <span className="visually-hidden"> {c.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <p role="status" className="hint">
            {status}
          </p>
        </>
      )}
    </SidePanel>
  );
}
