"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import { todayISO } from "@/lib/dates";
import { formatMinutes, parseMinutes } from "@/lib/duration";
import { defaultLogName, describeItem, FavoriteWorkout, getExercise, WorkoutItem, WorkoutLog } from "@/lib/workouts";
import { IconAction } from "./IconAction";
import { ItemNumbers } from "./ItemNumbers";
import { StartWorkout } from "./StartWorkout";
import { TIME_ERROR, TotalTime } from "./TotalTime";

export type FinishInput = { name: string; minutes: number; favorite: boolean };

type Props = {
  /** Today's logged workouts and any workout still open, newest first. */
  logs: WorkoutLog[];
  /** Whether a new workout can start now (none is in progress today). */
  canStart: boolean;
  /** Starts a workout with this name (blank for none), so the exercises logged next go into it. */
  onStart: (name: string) => Promise<void>;
  /** The search and exercise cards, shown inside today's workout in progress. */
  inside?: ReactNode;
  /** Takes away a workout that was started but has nothing in it. */
  onCancel: (log: WorkoutLog) => Promise<void>;
  favorites: FavoriteWorkout[];
  onChangeItem: (log: WorkoutLog, item: WorkoutItem, next: WorkoutItem) => Promise<void>;
  /** Takes one exercise out. Returns a way to put it back. */
  onRemoveItem: (log: WorkoutLog, item: WorkoutItem) => Promise<() => Promise<void>>;
  /** Saves the workout as finished. Returns the message to show. */
  onFinish: (log: WorkoutLog, input: FinishInput) => Promise<string>;
  /** Renames a workout in progress and sets (or clears) its total time. */
  onEditOpen: (log: WorkoutLog, next: { name: string; minutes: number | null }) => Promise<void>;
  /** Opens a finished workout again so more exercises can go into it. */
  onReopen: (log: WorkoutLog) => Promise<void>;
  onFavorite: (log: WorkoutLog) => Promise<void>;
  /** Whether the logs have loaded, so the empty state doesn't flash before they arrive. */
  loaded: boolean;
};

/** When the workout began: its start time, or when it was first saved. */
const startOf = (l: WorkoutLog) => new Date(l.startedAt ?? l.createdAt).getTime();
const minutesSince = (ms: number) => Math.min(600, Math.max(1, Math.round((Date.now() - ms) / 60000)));
/**
 * A workout in progress's time so far: a typed total, or the minutes since it started. A reopened workout adds the
 * time since it was reopened to its earlier total.
 */
const runningMinutes = (l: WorkoutLog) => {
  if (l.reopenedAt) {
    const since = Math.max(0, Math.round((Date.now() - new Date(l.reopenedAt).getTime()) / 60000));
    return Math.min(600, Math.max(1, (l.minutes ?? 0) + since));
  }
  return l.minutes ?? minutesSince(startOf(l));
};
/**
 * When a finished workout was done, as a clock time ("7:05 AM"): its start, or for one saved all at once at the end
 * (a guided workout), its save time less its total. Synced workouts (Strava, Apple Health) carry no start here, so they show none.
 */
const doneAt = (l: WorkoutLog) => {
  if (l.id.startsWith("strava-") || l.id.startsWith("health-")) return null;
  const ms = l.startedAt ? new Date(l.startedAt).getTime() : new Date(l.createdAt).getTime() - (l.minutes ?? 0) * 60000;
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};
const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
const exName = (i: WorkoutItem) => getExercise(i.exerciseId)?.name ?? i.exerciseId;

/**
 * The Workouts tab's "Logged today": each workout logged today (there can be several), and the exercises logged
 * outside a workout, with every exercise editable and removable on its own. Start workout opens a new one; a
 * workout still going shows its name and running time in its top line (the pencil changes them) and a Finish button.
 */
export function TodayLogged({
  logs,
  canStart,
  onStart,
  inside,
  onCancel,
  favorites,
  onChangeItem,
  onRemoveItem,
  onFinish,
  onEditOpen,
  onReopen,
  onFavorite,
  loaded,
}: Props) {
  // Redraw every 30 seconds so a workout in progress shows its time so far.
  const [, setTick] = useState(0);
  const anyOpen = logs.some((l) => l.open);
  useEffect(() => {
    if (!anyOpen) return;
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, [anyOpen]);

  const [editing, setEditing] = useState<{ logId: string; index: number; item: WorkoutItem } | null>(null);
  /** The workout whose name and time are being changed in its card's top line. */
  const [editingHead, setEditingHead] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string; undo?: () => Promise<void> } | null>(null);

  async function act(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  const start = async (name: string) => {
    setEditing(null);
    setMessage(null);
    await onStart(name);
    setMessage({ kind: "ok", text: "Workout started. Search for an exercise in it and tap Log exercise to add it." });
    // Land on the search inside the new workout, ready for the first exercise.
    setTimeout(() => document.getElementById("ex-search")?.focus(), 0);
  };

  const startButton = canStart && (
    <StartWorkout
      idPrefix="today-start"
      className="today-start"
      floating
      label={logs.some((l) => !l.loose) ? "Start another workout" : "Start workout"}
      disabled={!!busy}
      onStart={start}
    />
  );

  const messageLine = (
    <div className="today-message">
      <p role={message?.kind === "error" ? "alert" : "status"} className={message?.kind === "error" ? "error" : "success"}>
        {message?.text}
      </p>
      {message?.undo && (
        <button
          type="button"
          className="text-button"
          disabled={!!busy}
          onClick={() => {
            const undo = message.undo!;
            act("undo", async () => {
              await undo();
              setMessage({ kind: "ok", text: "Put it back." });
            });
          }}
        >
          Undo
        </button>
      )}
    </div>
  );

  if (logs.length === 0)
    return loaded ? (
      <TodayEmpty>
        {startButton}
        {messageLine}
      </TodayEmpty>
    ) : null;

  const today = todayISO();
  // While a workout is going, show only it: the day's finished workouts and the exercises logged on their own
  // come back once it's finished (or cancelled).
  const focused = anyOpen;
  const shownLogs = focused ? logs.filter((l) => l.open) : logs;

  return (
    <section className={`today-logged${focused ? " is-focused" : ""}`} aria-labelledby="today-logged-title">
      <div className={focused ? "visually-hidden" : "today-top"}>
        <h3 id="today-logged-title" className="today-title">
          {focused ? "Workout in progress" : "Logged today"}
        </h3>
        {startButton}
      </div>
      {shownLogs.map((l) => {
        const id = `tl-${l.id}`;
        const fav = favorites.some((f) => f.name.toLowerCase() === l.name.toLowerCase());
        const named = l.name !== "Workout";
        const title = l.open ? (named ? l.name : "Workout in progress") : l.loose ? "Exercises on their own" : l.name;
        const showInside = l.open && inside;
        return (
          <div key={l.id} className={`today-log${l.open ? " is-open" : ""}${l.loose ? " is-loose" : ""}`}>
            {l.open && editingHead === l.id ? (
              <HeadForm
                log={l}
                busy={busy === `head:${l.id}`}
                onCancel={() => {
                  setEditingHead(null);
                  setTimeout(() => document.getElementById(`${id}-head-edit`)?.focus(), 0);
                }}
                onSave={(next) =>
                  act(`head:${l.id}`, async () => {
                    await onEditOpen(l, next);
                    setEditingHead(null);
                    setMessage({ kind: "ok", text: "Saved the workout's name and time." });
                    setTimeout(() => document.getElementById(`${id}-name`)?.focus(), 0);
                  })
                }
              />
            ) : (
            <div className="today-log-head">
              <div className="today-log-title">
                <h4 id={`${id}-name`} tabIndex={-1}>
                  {title}
                  {l.date !== today && <span className="hint"> · {dayLabel(l.date)}</span>}
                  {!l.open && !l.loose && doneAt(l) && (
                    <span className="today-when">
                      <span className="visually-hidden">, done at </span>
                      <span aria-hidden="true"> · </span>
                      {doneAt(l)}
                    </span>
                  )}
                </h4>
                {l.open && (
                  <IconAction
                    id={`${id}-head-edit`}
                    kind="edit"
                    label={named ? `Rename ${l.name} or change its time` : "Name this workout or change its time"}
                    disabled={!!busy}
                    onClick={() => {
                      setMessage(null);
                      setEditingHead(l.id);
                    }}
                  />
                )}
                {l.open && l.items.length === 0 && (
                  <IconAction
                    kind="remove"
                    label={named ? `Cancel ${l.name}` : "Cancel this workout"}
                    busy={busy === `cancel:${l.id}`}
                    disabled={!!busy}
                    onClick={() =>
                      act(`cancel:${l.id}`, async () => {
                        await onCancel(l);
                        setMessage({ kind: "ok", text: "Cancelled that workout. Nothing was logged." });
                      })
                    }
                  />
                )}
              </div>
              {l.open ? (
                <span className="today-clock">
                  <span aria-hidden="true">⏱️ </span>
                  <span className="visually-hidden">Time so far </span>
                  {formatMinutes(runningMinutes(l))}
                </span>
              ) : l.loose ? null : l.minutes ? (
                <span className="today-clock">
                  <span aria-hidden="true">⏱️ </span>
                  <span className="visually-hidden">Total time </span>
                  {formatMinutes(l.minutes)}
                </span>
              ) : null}
              {l.loose && (
                <p className="hint today-log-meta">
                  {l.items.length} {l.items.length === 1 ? "exercise" : "exercises"} · not in a workout
                </p>
              )}
            </div>
            )}

            <ul className="today-items" aria-label={l.loose ? "Exercises logged on their own" : `Exercises in ${l.open ? "the workout in progress" : l.name}`}>
              {l.items.map((it, i) => {
                const key = `${l.id}:${i}`;
                const isEditing = editing?.logId === l.id && editing.index === i;
                return (
                  <li key={`${it.exerciseId}-${i}`} className="today-item">
                    <div className="today-item-row">
                      <div className="today-item-text">
                        <strong id={`${id}-${i}`} tabIndex={-1}>
                          {exName(it)}
                        </strong>
                        {!isEditing && <div className="hint">{describeItem(it) || "No numbers"}</div>}
                      </div>
                      {!isEditing && (
                        <span className="row-actions">
                          <IconAction
                            kind="edit"
                            label={`Edit ${exName(it)}`}
                            disabled={!!busy}
                            onClick={() => {
                              setMessage(null);
                              setEditing({ logId: l.id, index: i, item: { ...it } });
                            }}
                          />
                          <IconAction
                            kind="remove"
                            label={busy === key ? `Removing ${exName(it)}` : `Remove ${exName(it)}`}
                            busy={busy === key}
                            disabled={!!busy}
                            onClick={() =>
                              act(key, async () => {
                                const undo = await onRemoveItem(l, it);
                                setMessage({ kind: "ok", text: `Removed ${exName(it)}.`, undo });
                                document.getElementById(`${id}-name`)?.focus();
                              })
                            }
                          />
                        </span>
                      )}
                    </div>
                    {isEditing && editing && (
                      <form
                        className="today-edit"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const next = editing.item;
                          act(key, async () => {
                            await onChangeItem(l, it, next);
                            setEditing(null);
                            setMessage({ kind: "ok", text: `Saved ${exName(it)}.` });
                            document.getElementById(`${id}-${i}`)?.focus();
                          });
                        }}
                      >
                        <ItemNumbers
                          idPrefix={`${id}-${i}-edit`}
                          item={editing.item}
                          onChange={(p) => setEditing((ed) => (ed ? { ...ed, item: { ...ed.item, ...p } } : ed))}
                        />
                        <div className="row">
                          <button type="submit" className="primary-button" disabled={!!busy}>
                            {busy === key ? "Saving…" : "Save changes"}
                          </button>
                          <button
                            type="button"
                            className="text-button"
                            disabled={!!busy}
                            onClick={() => {
                              setEditing(null);
                              document.getElementById(`${id}-${i}`)?.focus();
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>

            {showInside && <div className="today-builder">{inside}</div>}

            {l.open && l.items.length === 0 ? null : l.loose ? null : l.open ? (
              <FinishForm log={l} busy={busy === `finish:${l.id}`} disabled={!!busy} onFinish={(input) =>
                act(`finish:${l.id}`, async () => {
                  setEditing(null);
                  const text = await onFinish(l, input);
                  setMessage({ kind: "ok", text });
                })
              } />
            ) : (
              <div className="row today-log-actions">
                <button
                  type="button"
                  className="text-button today-reopen"
                  disabled={!!busy || !canStart}
                  onClick={() =>
                    act(`reopen:${l.id}`, async () => {
                      setEditing(null);
                      await onReopen(l);
                      setMessage({
                        kind: "ok",
                        text: `${l.name} is open again. Add exercises, then tap Finish workout. The time you spend now adds to its total.`,
                      });
                      setTimeout(() => document.getElementById("ex-search")?.focus(), 0);
                    })
                  }
                >
                  <span aria-hidden="true">＋ </span>
                  {busy === `reopen:${l.id}` ? "Opening…" : "Add exercises"}
                  <span className="visually-hidden"> to {l.name}</span>
                </button>
                {fav ? (
                  <span className="hint">
                    <span aria-hidden="true">★ </span>In your favorites
                  </span>
                ) : (
                  <button
                    type="button"
                    className="text-button"
                    disabled={!!busy}
                    onClick={() =>
                      act(`fav:${l.id}`, async () => {
                        await onFavorite(l);
                        setMessage({ kind: "ok", text: `Saved ${l.name} to your favorites.` });
                      })
                    }
                  >
                    <span aria-hidden="true">☆ </span>
                    {busy === `fav:${l.id}` ? "Saving…" : "Save as favorite"}
                    <span className="visually-hidden"> {l.name}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      {messageLine}
    </section>
  );
}

/**
 * Under a workout in progress: Finish, with the name and time from its top line (time so far, unless one was set
 * there), and an option to save it as a favorite.
 */
function FinishForm({
  log,
  busy,
  disabled,
  onFinish,
}: {
  log: WorkoutLog;
  busy: boolean;
  disabled: boolean;
  onFinish: (input: FinishInput) => void;
}) {
  const [favorite, setFavorite] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    const name = log.name === "Workout" ? defaultLogName(log.items) : log.name;
    onFinish({ name, minutes: runningMinutes(log), favorite });
  }

  return (
    <form id="finish-workout" className="today-finish" onSubmit={submit} aria-label="Finish this workout">
      <label className="check-label">
        <input type="checkbox" checked={favorite} onChange={(e) => setFavorite(e.target.checked)} />
        <span aria-hidden="true">☆ </span>Also save it as a favorite
      </label>
      <div className="row">
        <button type="submit" className="primary-button" disabled={disabled || log.items.length === 0}>
          {busy ? "Finishing…" : "Finish workout"}
        </button>
      </div>
    </form>
  );
}

/** The top line of a workout in progress, opened by its pencil: its name and, if wanted, a set total time. */
function HeadForm({
  log,
  busy,
  onSave,
  onCancel,
}: {
  log: WorkoutLog;
  busy: boolean;
  onSave: (next: { name: string; minutes: number | null }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(log.name === "Workout" ? "" : log.name);
  // A reopened workout keeps counting on top of its earlier total unless a time is typed.
  const [timeText, setTimeText] = useState(log.minutes && !log.reopenedAt ? String(log.minutes) : "");
  const [timeError, setTimeError] = useState<string | null>(null);
  const id = `head-${log.id}`;
  const elapsed = log.reopenedAt ? runningMinutes(log) : minutesSince(startOf(log));

  useEffect(() => {
    document.getElementById(`${id}-name`)?.focus();
  }, [id]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const typed = parseMinutes(timeText);
    if (Number.isNaN(typed)) {
      setTimeError(TIME_ERROR);
      document.getElementById(`${id}-time`)?.focus();
      return;
    }
    setTimeError(null);
    onSave({ name: name.trim() || "Workout", minutes: typed ?? null });
  }

  return (
    <form
      className="today-head-form"
      onSubmit={submit}
      aria-label="Workout name and time"
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <div className="filters">
        <div>
          <label htmlFor={`${id}-name`}>Name</label>
          <input
            id={`${id}-name`}
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Leg day"
          />
        </div>
        <TotalTime
          id={`${id}-time`}
          value={timeText}
          onChange={(t) => {
            setTimeError(null);
            setTimeText(t);
          }}
          placeholder={String(elapsed)}
          hint={
            log.reopenedAt
              ? `Left blank, it adds the time since you reopened it to its earlier total (${formatMinutes(elapsed)} so far).`
              : `Left blank, it keeps counting from when you started (${formatMinutes(elapsed)} so far).`
          }
          error={timeError}
        />
      </div>
      <div className="row">
        <button type="submit" className="primary-button" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="text-button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Shown under the list when nothing is logged today: a picture, a nudge and the Start workout button. */
function TodayEmpty({ children }: { children: ReactNode }) {
  return (
    <section className="today-logged today-empty" aria-labelledby="today-empty-title">
      <EmptyArt />
      <h3 id="today-empty-title" className="today-title">
        No workout logged today
      </h3>
      <p className="hint today-empty-text">Start a workout, then add exercises to it.</p>
      {children}
    </section>
  );
}

/** A dumbbell with a few sparkles, drawn in the app's colors so it suits light and dark mode. */
function EmptyArt() {
  return (
    <svg className="today-empty-art" viewBox="0 0 160 120" width="160" height="120" aria-hidden="true" focusable="false">
      <ellipse className="ea-shadow" cx="80" cy="104" rx="52" ry="7" />
      <circle className="ea-blob" cx="80" cy="58" r="44" />
      <g transform="rotate(-18 80 60)">
        <rect className="ea-bar" x="34" y="56" width="92" height="8" rx="4" />
        <rect className="ea-plate" x="30" y="38" width="14" height="44" rx="6" />
        <rect className="ea-plate" x="116" y="38" width="14" height="44" rx="6" />
        <rect className="ea-plate-soft" x="20" y="45" width="11" height="30" rx="5" />
        <rect className="ea-plate-soft" x="129" y="45" width="11" height="30" rx="5" />
      </g>
      <path className="ea-spark" d="M131 14 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" />
      <path className="ea-spark-pink" d="M28 18 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" />
      <circle className="ea-spark-pink" cx="140" cy="86" r="3.5" />
      <circle className="ea-spark" cx="20" cy="88" r="2.5" />
    </svg>
  );
}
