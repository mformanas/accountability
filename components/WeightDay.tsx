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
 * One compact row to log, change or remove one day's body weight, in pounds. Only today and past days.
 * Once saved it collapses to the value; tap the value to edit (and to reach Remove).
 * Weight is private: it's never shown to people who follow you.
 */
export function WeightDay({
  date,
  showTrendLink = true,
  onLogged,
}: {
  date: string;
  showTrendLink?: boolean;
  /** Called when a day with no weight gets one, with the element to celebrate from. */
  onLogged?: (from: Element | null) => void;
}) {
  const { entries } = useWeights();
  const current = entries?.find((e) => e.date === date) ?? null;
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const valueButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const removing = useRef<Promise<void> | null>(null);
  // Where focus goes after the next render, so it lands on the control that now exists.
  const focusNext = useRef<"input" | "value" | "undo" | null>(null);
  const uid = useId();
  const inputId = `${uid}-weight`;
  const msgId = `${uid}-msg`;
  const isToday = date === todayISO();
  const dayWords = isToday ? "today" : dayLabel(date);

  // Show the saved number when the day changes or the entry changes (saved, removed, loaded).
  const currentLb = current?.lb ?? null;
  useEffect(() => {
    setDraft(currentLb === null ? "" : currentLb.toFixed(1));
    setInvalid(false);
  }, [date, currentLb]);

  // A new day starts collapsed with a clean message.
  useEffect(() => {
    setNotice(null);
    setEditing(false);
  }, [date]);

  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    const el = target === "input" ? input.current : target === "value" ? valueButton.current : undoButton.current;
    if (!el) return;
    focusNext.current = null;
    el.focus();
    if (target === "input") input.current?.select();
  });

  if (date > todayISO()) return null;

  const saving = notice?.kind === "saving";
  const showForm = current === null || editing;

  function startEdit() {
    if (!current) return;
    setDraft(current.lb.toFixed(1));
    setInvalid(false);
    if (notice?.kind === "error") setNotice(null);
    setEditing(true);
    focusNext.current = "input";
  }

  function stopEdit() {
    setEditing(false);
    setInvalid(false);
    if (current) setDraft(current.lb.toFixed(1));
    if (notice?.kind === "error") setNotice(null);
    focusNext.current = "value";
  }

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
      setEditing(false);
      focusNext.current = "value";
      return;
    }
    setNotice({ kind: "saving" });
    const form = e.currentTarget;
    const wasEmpty = current === null;
    try {
      const entry = await api.setWeight(date, parsed.lb);
      if (wasEmpty) onLogged?.(form);
      setLocalWeight(date, entry);
      setNotice({ kind: "saved", lb: entry.lb });
      setEditing(false);
      focusNext.current = "value";
    } catch (err) {
      setNotice({ kind: "error", message: `Couldn't save your weight. ${(err as Error).message}` });
    }
  }

  async function remove() {
    if (!current) return;
    const entry = current;
    setEditing(false);
    setLocalWeight(date, null);
    setNotice({ kind: "removed", entry, saving: true });
    // Focus moves to Undo so keyboard and screen reader users stay in place.
    focusNext.current = "undo";
    const run = api.removeWeight(date);
    removing.current = run;
    try {
      await run;
      setNotice((n) => (n?.kind === "removed" && n.entry === entry ? { ...n, saving: false } : n));
    } catch (err) {
      setLocalWeight(date, entry);
      focusNext.current = "value";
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
      if (entry.date === date) onLogged?.(undoButton.current);
      setLocalWeight(entry.date, back);
      setNotice({ kind: "restored", entry: back });
      focusNext.current = "value";
    } catch (err) {
      setNotice({ kind: "error", message: `Couldn't bring it back. ${(err as Error).message}` });
    }
  }

  const week = entries && current ? trendChange(withTrend(entries.filter((e) => e.date <= date)), 7) : null;

  let message: React.ReactNode = null;
  switch (notice?.kind) {
    case "saving":
      message = "Saving…";
      break;
    case "saved":
      message = `Saved ${formatLb(notice.lb)}${isToday ? " for today" : ` for ${dayLabel(date)}`}.`;
      break;
    case "same":
      message = `${formatLb(current?.lb ?? 0)} is already saved.`;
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
  // Confirmations are spoken only: the collapsed value already shows the result.
  const visibleMessage = notice?.kind === "error" || notice?.kind === "removed" || notice?.kind === "restoring";

  // The word "Weight" itself opens the Weight page (no separate icon), so the row fits one line on a phone.
  const weightLink = (
    <Link href="/weight/" className="weight-label weight-label-link">
      Weight<span className="visually-hidden"> trend</span>
      <span className="weight-label-chevron" aria-hidden="true">
        ›
      </span>
    </Link>
  );

  return (
    <div className="weight-day">
      {showForm ? (
        <form
          className="weight-row"
          onSubmit={save}
          noValidate
          onKeyDown={(e) => {
            if (e.key === "Escape" && editing) {
              e.preventDefault();
              stopEdit();
            }
          }}
        >
          {showTrendLink ? (
            <>
              {weightLink}
              <label htmlFor={inputId} className="visually-hidden">
                Weight in pounds, {dayWords}
              </label>
            </>
          ) : (
            <label htmlFor={inputId} className="weight-label">
              Weight<span className="visually-hidden"> in pounds, {dayWords}</span>
            </label>
          )}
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
            {saving ? (
              <>
                <span className="spinner" aria-hidden="true" />
                <span className="visually-hidden">Saving</span>
              </>
            ) : (
              "Save"
            )}
          </button>
          {editing && current ? (
            <button
              type="button"
              className="weight-icon-button"
              onClick={remove}
              aria-label={`Remove weight for ${dayWords}`}
              title="Remove"
            >
              <span aria-hidden="true">🗑️</span>
            </button>
          ) : null}
        </form>
      ) : (
        <div className="weight-row">
          {showTrendLink ? weightLink : <span className="weight-label">Weight</span>}
          <button ref={valueButton} type="button" className="weight-value" onClick={startEdit}>
            <span className="visually-hidden">Edit weight for {dayWords}: </span>
            <span className="weight-value-number">{current!.lb.toFixed(1)}</span>
            <span className="weight-value-unit"> lb</span>
            {week !== null && (
              <>
                <span className="weight-value-change" aria-hidden="true">
                  {formatChange(week) === "no change" ? "±0" : formatChange(week).replace(" lb", "")}
                </span>
                <span className="visually-hidden">, 7 days: {sayChange(week)}</span>
              </>
            )}
            <span className="weight-value-edit" aria-hidden="true">
              ✎
            </span>
          </button>
        </div>
      )}

      <div className={`weight-meta${visibleMessage ? "" : " visually-hidden"}`}>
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
    </div>
  );
}
