"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { api } from "@/lib/api";
import { fromISO, todayISO } from "@/lib/dates";
import { setLocalWeight, useWeights } from "@/lib/useWeights";
import { formatChange, formatLb, parseWeight, sayChange, trendChange, withTrend, type WeightEntry } from "@/lib/weight";

const dayLabel = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });

type Notice =
  | { kind: "saving" }
  | { kind: "saved"; lb: number }
  | { kind: "same" }
  | { kind: "error"; message: string }
  | { kind: "removed"; entry: WeightEntry; saving: boolean }
  | { kind: "restoring"; entry: WeightEntry }
  | { kind: "restored"; entry: WeightEntry };

/**
 * Log, change or remove one day's body weight, in pounds. Only today and past days.
 * Weight is private: it's never shown to people who follow you.
 */
export function WeightDay({ date, showTrendLink = true }: { date: string; showTrendLink?: boolean }) {
  const { entries } = useWeights();
  const current = entries?.find((e) => e.date === date) ?? null;
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const removing = useRef<Promise<void> | null>(null);
  const uid = useId();
  const inputId = `${uid}-weight`;
  const msgId = `${uid}-msg`;
  const isToday = date === todayISO();

  // Show the saved number when the day changes or the entry changes (saved, removed, loaded).
  const currentLb = current?.lb ?? null;
  useEffect(() => {
    setDraft(currentLb === null ? "" : currentLb.toFixed(1));
    setInvalid(false);
  }, [date, currentLb]);

  // A new day starts with a clean message.
  useEffect(() => setNotice(null), [date]);

  if (date > todayISO()) return null;

  const saving = notice?.kind === "saving";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const parsed = parseWeight(draft);
    if ("error" in parsed) {
      setInvalid(true);
      setNotice({ kind: "error", message: parsed.error });
      input.current?.focus();
      return;
    }
    setInvalid(false);
    if (current && current.lb === parsed.lb) {
      setNotice({ kind: "same" });
      return;
    }
    setNotice({ kind: "saving" });
    try {
      const entry = await api.setWeight(date, parsed.lb);
      setLocalWeight(date, entry);
      setNotice({ kind: "saved", lb: entry.lb });
    } catch (err) {
      setNotice({ kind: "error", message: `Couldn't save your weight. ${(err as Error).message}` });
    }
  }

  async function remove() {
    if (!current) return;
    const entry = current;
    setLocalWeight(date, null);
    setNotice({ kind: "removed", entry, saving: true });
    // Focus moves to Undo so keyboard and screen reader users stay in place.
    requestAnimationFrame(() => undoButton.current?.focus());
    const run = api.removeWeight(date);
    removing.current = run;
    try {
      await run;
      setNotice((n) => (n?.kind === "removed" && n.entry === entry ? { ...n, saving: false } : n));
    } catch (err) {
      setLocalWeight(date, entry);
      setNotice({ kind: "error", message: `Couldn't remove it, so it's back. ${(err as Error).message}` });
    } finally {
      if (removing.current === run) removing.current = null;
    }
  }

  async function undo(entry: WeightEntry) {
    setNotice({ kind: "restoring", entry });
    try {
      await removing.current;
    } catch {
      return; // The removal failed, so the entry is already back and the message says so.
    }
    try {
      const back = await api.setWeight(entry.date, entry.lb);
      setLocalWeight(entry.date, back);
      setNotice({ kind: "restored", entry: back });
      input.current?.focus();
    } catch (err) {
      setNotice({ kind: "error", message: `Couldn't bring it back. ${(err as Error).message}` });
    }
  }

  const week = entries && current ? trendChange(withTrend(entries.filter((e) => e.date <= date)), 7) : null;

  let message: React.ReactNode = null;
  switch (notice?.kind) {
    case "saving":
      message = (
        <>
          <span className="spinner" aria-hidden="true" />
          Saving…
        </>
      );
      break;
    case "saved":
      message = `Saved ${formatLb(notice.lb)}${isToday ? " for today" : ` for ${dayLabel(date)}`}.`;
      break;
    case "same":
      message = `${formatLb(current!.lb)} is already saved.`;
      break;
    case "error":
      message = notice.message;
      break;
    case "removed":
      message = `Removed ${formatLb(notice.entry.lb)}${notice.saving ? ". Saving…" : "."}`;
      break;
    case "restoring":
      message = `Bringing back ${formatLb(notice.entry.lb)}…`;
      break;
    case "restored":
      message = `${formatLb(notice.entry.lb)} is back.`;
      break;
  }

  const canUndo = notice?.kind === "removed";

  return (
    <div className="weight-day">
      <form className="weight-row" onSubmit={save} noValidate>
        <label htmlFor={inputId} className="weight-label">
          <span className="cat-emoji" aria-hidden="true">
            ⚖️
          </span>
          Weight<span className="visually-hidden"> in pounds{isToday ? ", today" : `, ${dayLabel(date)}`}</span>
        </label>
        <span className="weight-input">
          <input
            ref={input}
            id={inputId}
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            placeholder={entries === null ? "…" : "0.0"}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-invalid={invalid || undefined}
            aria-describedby={msgId}
          />
          <span className="weight-unit" aria-hidden="true">
            lb
          </span>
        </span>
        <button type="submit" className="primary-button weight-save" aria-disabled={saving || undefined}>
          Save
        </button>
      </form>

      <div className="weight-meta">
        <p id={msgId} role="status" className={`weight-msg${notice?.kind === "error" ? " field-error" : ""}`}>
          {message}
        </p>
        {(canUndo || notice?.kind === "restoring") && (
          <button
            ref={undoButton}
            type="button"
            className="text-button weight-small-button"
            aria-disabled={!canUndo || undefined}
            onClick={() => canUndo && undo(notice.entry)}
          >
            Undo<span className="visually-hidden"> removing {notice.entry.lb.toFixed(1)} pounds</span>
          </button>
        )}
      </div>

      {(current || showTrendLink) && (
        <div className="weight-foot">
          {current && week !== null && (
            <span className="hint-inline">
              <span aria-hidden="true">7 days: {formatChange(week)}</span>
              <span className="visually-hidden">Trend over 7 days: {sayChange(week)}.</span>
            </span>
          )}
          {current && !canUndo && (
            <button type="button" className="text-button weight-small-button" onClick={remove}>
              Remove<span className="visually-hidden"> weight for {isToday ? "today" : dayLabel(date)}</span>
            </button>
          )}
          {showTrendLink && (
            <Link href="/weight/" className="weight-trend-link">
              Weight trend<span aria-hidden="true"> ›</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
