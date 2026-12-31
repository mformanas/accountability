"use client";

import { useEffect, useRef, useState } from "react";
import { fromISO } from "@/lib/dates";
import { emitLogChange } from "@/lib/logEvents";
import { workoutApi } from "@/lib/workoutApi";
import { cardioExtras, describeItem, getExercise, type WorkoutItem, WorkoutLog } from "@/lib/workouts";
import { healthLabel, isHealthLog } from "@/lib/healthLink";
import type { HealthChoice } from "@/lib/store/types";
import { formatMinutes, parseMinutes } from "@/lib/duration";
import { IconAction } from "./IconAction";
import { TIME_ERROR, TotalTime } from "./TotalTime";

/** "Mon, Dec 1", plus the year when it isn't this year. */
const dayLabel = (d: string) => {
  const date = fromISO(d);
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year });
};

/** "logged 9:41 AM", so two entries with the same name have different button names. */
const loggedAt = (createdAt: string) => {
  const t = new Date(createdAt);
  return Number.isNaN(t.getTime()) ? "" : `, logged ${t.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
};

/** A Health workout's numbers: "56 min", heart rate, calories, zones and the rest. */
const healthNumbers = (item: WorkoutItem) => [describeItem(item), ...cardioExtras(item)].filter(Boolean);

type Picker = { id: string; choices?: HealthChoice[]; error?: string; busy?: string };

type Notice = {
  log: WorkoutLog;
  state: "removing" | "removed" | "failed" | "restoring" | "restored" | "undoFailed";
  /** Removing took the day's Workout tick off, so Undo puts it back. */
  unticked?: boolean;
  message?: string;
};

function noticeText(n: Notice, showDate: boolean) {
  const name = showDate ? `${n.log.name} (${dayLabel(n.log.date)})` : n.log.name;
  switch (n.state) {
    case "removing":
      return `Removed ${name}. Saving…`;
    case "removed":
      return `Removed ${name}.${n.unticked ? " Workout is unticked for that day." : ""}`;
    case "failed":
      return `Couldn't remove ${name}, so it's back. ${n.message ?? ""}`.trim();
    case "restoring":
      return `Bringing back ${name}…`;
    case "restored":
      return `${name} is back.`;
    case "undoFailed":
      return `Couldn't bring back ${name}. ${n.message ?? ""}`.trim();
  }
}

/**
 * Logged workouts, each with a Remove button for one logged by mistake. Removing hides it at once and
 * saves in the background, with Undo, the same way removing a favorite works. The parent keeps the list
 * and follows changes through useLogChanges, so other lists on the page update too.
 */
export function LogList({
  logs,
  categoryId,
  idPrefix,
  showDate = false,
}: {
  logs: WorkoutLog[];
  categoryId: string;
  /** Keeps element ids unique when two lists are on the page. */
  idPrefix: string;
  showDate?: boolean;
}) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const pending = useRef(new Map<string, Promise<{ unticked: boolean }>>());
  const undoButton = useRef<HTMLButtonElement>(null);
  // One entry's total time can be added or changed at a time, in a small form under it.
  const [editing, setEditing] = useState<{ id: string; text: string; error?: string; saving?: boolean } | null>(null);
  const [timeStatus, setTimeStatus] = useState("");
  // One logged workout's list of that day's Apple Health workouts, to link one by hand.
  const [picker, setPicker] = useState<Picker | null>(null);
  const [linkStatus, setLinkStatus] = useState("");

  async function openPicker(log: WorkoutLog) {
    if (picker?.id === log.id) return setPicker(null);
    setPicker({ id: log.id });
    try {
      const choices = await workoutApi.healthChoices(log.date);
      setPicker((p) => (p?.id === log.id ? { id: log.id, choices } : p));
    } catch (e) {
      setPicker((p) => (p?.id === log.id ? { id: log.id, error: (e as Error).message } : p));
    }
  }

  async function setLink(log: WorkoutLog, h: { healthId: string; name: string }, link: boolean) {
    setPicker((p) => (p?.id === log.id ? { ...p, busy: h.healthId, error: undefined } : p));
    setLinkStatus(link ? `Linking ${h.name}…` : `Unlinking ${h.name}…`);
    try {
      const logs = await workoutApi.setHealthLink(log, h.healthId, link);
      emitLogChange({ type: "reload", logs });
      setPicker(null);
      setLinkStatus(link ? `Linked ${h.name} to ${log.name}.` : `Unlinked ${h.name} from ${log.name}. It shows as its own entry again.`);
    } catch (e) {
      setPicker((p) => (p?.id === log.id ? { ...p, busy: undefined, error: (e as Error).message } : p));
      setLinkStatus(`Couldn't save that. ${(e as Error).message}`);
    }
  }

  function closeEditor(id: string) {
    setEditing(null);
    // Back to the button that opened it (its id stays the same whether it says Add or Edit).
    setTimeout(() => document.getElementById(`${idPrefix}-time-${id}`)?.focus(), 0);
  }

  async function saveTime(log: WorkoutLog) {
    if (!editing) return;
    const minutes = parseMinutes(editing.text);
    if (Number.isNaN(minutes)) {
      setEditing({ ...editing, error: TIME_ERROR });
      document.getElementById(`${idPrefix}-time-input-${log.id}`)?.focus();
      return;
    }
    if ((minutes ?? undefined) === log.minutes) return closeEditor(log.id);
    setEditing({ ...editing, error: undefined, saving: true });
    try {
      const saved = await workoutApi.setLogMinutes(log, minutes);
      emitLogChange({ type: "changed", log: saved });
      setTimeStatus(minutes ? `Saved ${formatMinutes(minutes)} for ${log.name}.` : `Took the time off ${log.name}.`);
      closeEditor(log.id);
    } catch (e) {
      setEditing((ed) => (ed && ed.id === log.id ? { ...ed, saving: false, error: (e as Error).message } : ed));
    }
  }

  // After an entry leaves or comes back, put focus on an entry's name so keyboard and screen reader
  // users aren't dropped at the top of the page.
  useEffect(() => {
    if (!focusId) return;
    const target = focusId === "undo" ? undoButton.current : document.getElementById(`${idPrefix}-${focusId}`);
    target?.focus();
    setFocusId(null);
  }, [focusId, idPrefix]);

  async function remove(log: WorkoutLog) {
    const index = logs.findIndex((l) => l.id === log.id);
    if (index < 0) return;
    const rest = logs.filter((l) => l.id !== log.id);
    setFocusId(rest[index]?.id ?? rest[index - 1]?.id ?? "undo");
    setNotice({ log, state: "removing" });
    emitLogChange({ type: "removed", log });
    const saving = workoutApi.removeLog(log, categoryId);
    pending.current.set(log.id, saving);
    try {
      const { unticked } = await saving;
      if (unticked) emitLogChange({ type: "tick", date: log.date, done: false });
      setNotice((n) => (n?.log.id === log.id && n.state === "removing" ? { ...n, state: "removed", unticked } : n));
    } catch (e) {
      emitLogChange({ type: "restored", log });
      setFocusId(log.id);
      setNotice({ log, state: "failed", message: (e as Error).message });
    } finally {
      pending.current.delete(log.id);
    }
  }

  async function undo(n: Notice) {
    setNotice({ ...n, state: "restoring" });
    let unticked = Boolean(n.unticked);
    try {
      unticked = (await pending.current.get(n.log.id))?.unticked ?? unticked;
    } catch {
      return; // The removal failed, so the entry is already back and the notice says so.
    }
    try {
      await workoutApi.restoreLog(n.log, categoryId, unticked);
      emitLogChange({ type: "restored", log: n.log });
      if (unticked) emitLogChange({ type: "tick", date: n.log.date, done: true });
      setFocusId(n.log.id);
      setNotice({ ...n, state: "restored" });
    } catch (e) {
      setNotice({ ...n, state: "undoFailed", message: (e as Error).message });
    }
  }

  const canUndo = notice && (notice.state === "removing" || notice.state === "removed");
  const busy = notice && (notice.state === "removing" || notice.state === "restoring");
  const bad = notice && (notice.state === "failed" || notice.state === "undoFailed");

  return (
    <>
      {logs.length > 0 && (
        <ul className="log-list">
          {logs.map((l) => (
            <li key={l.id} className="log-entry">
              <div className="log-entry-text">
                <strong id={`${idPrefix}-${l.id}`} tabIndex={-1}>
                  {l.name}
                </strong>
                {showDate && <span className="hint"> · {dayLabel(l.date)}</span>}
                {l.open && <span className="log-open-badge"> In progress</span>}
                {l.loose && <span className="log-open-badge is-loose"> Not in a workout</span>}
                <div className="hint">
                  {l.items
                    .map((i) => `${getExercise(i.exerciseId)?.name ?? i.exerciseId} ${describeItem(i)}`.trim())
                    .join("; ")}
                </div>
                {l.items.map((i, k) => {
                  const extras = cardioExtras(i);
                  if (!extras.length) return null;
                  const name = getExercise(i.exerciseId)?.name ?? i.exerciseId;
                  return (
                    <div key={k} className="hint log-extras">
                      <span aria-hidden="true">📊 </span>
                      {l.items.length > 1 ? `${name}: ` : <span className="visually-hidden">{name}: </span>}
                      {extras.join(" · ")}
                    </div>
                  );
                })}
                {l.health?.map((h) => (
                  <div key={h.healthId} className="hint log-extras">
                    <span aria-hidden="true">❤️ </span>
                    Apple Health: {healthLabel(h)} ({h.auto ? "matched by time" : "linked by you"})
                    {healthNumbers(h.item).length > 0 && <div>{healthNumbers(h.item).join(" · ")}</div>}
                    <button type="button" className="text-button" onClick={() => setLink(l, h, false)}>
                      Unlink<span className="visually-hidden"> {h.name} from {l.name}</span>
                    </button>
                  </div>
                ))}
                {!isHealthLog(l) && (
                  <div>
                    <button
                      type="button"
                      className="text-button"
                      aria-expanded={picker?.id === l.id}
                      onClick={() => openPicker(l)}
                    >
                      Link to Health workout
                      <span className="visually-hidden">
                        {" "}
                        for {l.name}
                        {showDate ? `, ${dayLabel(l.date)}` : ""}
                        {loggedAt(l.createdAt)}
                      </span>
                    </button>
                    {picker?.id === l.id && (
                      <div className="hint">
                        {!picker.choices && !picker.error && <p role="status">Looking for Apple Health workouts that day…</p>}
                        {picker.error && <p role="alert" className="error">{picker.error}</p>}
                        {picker.choices && picker.choices.length === 0 && <p>No Apple Health workouts that day.</p>}
                        {picker.choices && picker.choices.length > 0 && (
                          <ul className="log-list">
                            {picker.choices.map((c) => {
                              const here = c.linkedTo === l.id;
                              return (
                                <li key={c.healthId}>
                                  {healthLabel(c)}
                                  {healthNumbers(c.item).length > 0 && <div>{healthNumbers(c.item).join(" · ")}</div>}
                                  {c.linkedTo && !here && <div>Now with {c.linkedToName ?? "another workout"}.</div>}
                                  {here ? (
                                    <div>Linked to this workout.</div>
                                  ) : (
                                    <button
                                      type="button"
                                      className="text-button"
                                      disabled={Boolean(picker.busy)}
                                      onClick={() => setLink(l, c, true)}
                                    >
                                      {picker.busy === c.healthId ? "Linking…" : "Link"}
                                      <span className="visually-hidden"> {healthLabel(c)}</span>
                                    </button>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )}
                {editing?.id === l.id ? (
                  <form
                    className="log-time-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveTime(l);
                    }}
                  >
                    <TotalTime
                      id={`${idPrefix}-time-input-${l.id}`}
                      value={editing.text}
                      onChange={(text) => setEditing({ ...editing, text, error: undefined })}
                      hint="Minutes, like 45, or 1:15. Clear it to take the time off."
                      error={editing.error}
                      autoFocus
                    />
                    <div className="row">
                      <button type="submit" className="primary-button" disabled={editing.saving}>
                        {editing.saving ? "Saving…" : "Save time"}
                      </button>
                      <button type="button" className="text-button" onClick={() => closeEditor(l.id)} disabled={editing.saving}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="log-time">
                    {l.minutes ? (
                      <span>
                        <span aria-hidden="true">⏱️ </span>
                        <span className="visually-hidden">Total time </span>
                        {formatMinutes(l.minutes)}
                      </span>
                    ) : null}
                    {l.minutes ? (
                      <IconAction
                        id={`${idPrefix}-time-${l.id}`}
                        kind="edit"
                        className="log-time-icon"
                        label={`Edit time for ${l.name}${showDate ? `, ${dayLabel(l.date)}` : ""}${loggedAt(l.createdAt)}`}
                        onClick={() => setEditing({ id: l.id, text: String(l.minutes) })}
                      />
                    ) : (
                      <button
                        id={`${idPrefix}-time-${l.id}`}
                        type="button"
                        className="text-button log-time-button"
                        onClick={() => setEditing({ id: l.id, text: "" })}
                      >
                        Add time
                        <span className="visually-hidden">
                          {" "}
                          for {l.name}
                          {showDate ? `, ${dayLabel(l.date)}` : ""}
                          {loggedAt(l.createdAt)}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
              <IconAction
                kind="remove"
                className="log-remove"
                label={`Remove ${l.name}${showDate ? `, ${dayLabel(l.date)}` : ""}${loggedAt(l.createdAt)}`}
                onClick={() => remove(l)}
              />
            </li>
          ))}
        </ul>
      )}

      <p role="status" className="visually-hidden">
        {timeStatus}
      </p>
      <p role="status" className="visually-hidden">
        {linkStatus}
      </p>

      {/* Same notice as removing a favorite. The status line is always in the page so screen readers pick up each change. */}
      <div className={`fav-notice${notice ? " is-shown" : ""}${bad ? " is-bad" : ""}`} aria-busy={busy || undefined}>
        <p role="status" className="fav-notice-text">
          {notice && (
            <>
              {busy && <span className="spinner" aria-hidden="true" />}
              {noticeText(notice, showDate)}
            </>
          )}
        </p>
        {notice && (
          <div className="fav-notice-actions">
            {(canUndo || notice.state === "restoring") && (
              <button
                ref={undoButton}
                type="button"
                className="text-button"
                aria-disabled={!canUndo || undefined}
                onClick={() => canUndo && undo(notice)}
              >
                Undo<span className="visually-hidden"> removing {notice.log.name}</span>
              </button>
            )}
            {!busy && (
              <button type="button" className="icon-button" onClick={() => setNotice(null)} aria-label="Dismiss message">
                <span aria-hidden="true">✕</span>
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
