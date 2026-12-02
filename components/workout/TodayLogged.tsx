"use client";

import { FormEvent, useEffect, useState } from "react";
import { todayISO } from "@/lib/dates";
import { formatMinutes, parseMinutes } from "@/lib/duration";
import { defaultLogName, describeItem, FavoriteWorkout, getExercise, WorkoutItem, WorkoutLog } from "@/lib/workouts";
import { ItemNumbers } from "./ItemNumbers";
import { TIME_ERROR, TotalTime } from "./TotalTime";

export type FinishInput = { name: string; minutes: number; favorite: boolean };

type Props = {
  /** Today's logged workouts and any workout still open, newest first. */
  logs: WorkoutLog[];
  favorites: FavoriteWorkout[];
  onChangeItem: (log: WorkoutLog, item: WorkoutItem, next: WorkoutItem) => Promise<void>;
  /** Takes one exercise out. Returns a way to put it back. */
  onRemoveItem: (log: WorkoutLog, item: WorkoutItem) => Promise<() => Promise<void>>;
  /** Saves the workout as finished. Returns the message to show. */
  onFinish: (log: WorkoutLog, input: FinishInput) => Promise<string>;
  onFavorite: (log: WorkoutLog) => Promise<void>;
};

/** When the workout began: its start time, or when it was first saved. */
const startOf = (l: WorkoutLog) => new Date(l.startedAt ?? l.createdAt).getTime();
const minutesSince = (ms: number) => Math.min(600, Math.max(1, Math.round((Date.now() - ms) / 60000)));
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
const exName = (i: WorkoutItem) => getExercise(i.exerciseId)?.name ?? i.exerciseId;

/**
 * The Exercises tab's "Logged today": each workout logged today, with every exercise in it editable and removable
 * on its own. A workout still going (exercises logged one at a time) shows its running time and a Finish form that
 * names it, sets its total time and can save it as a favorite.
 */
export function TodayLogged({ logs, favorites, onChangeItem, onRemoveItem, onFinish, onFavorite }: Props) {
  // Redraw every 30 seconds so a workout in progress shows its time so far.
  const [, setTick] = useState(0);
  const anyOpen = logs.some((l) => l.open);
  useEffect(() => {
    if (!anyOpen) return;
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, [anyOpen]);

  const [editing, setEditing] = useState<{ logId: string; index: number; item: WorkoutItem } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string; undo?: () => Promise<void> } | null>(null);

  if (logs.length === 0) return null;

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

  const today = todayISO();

  return (
    <section className="today-logged" aria-labelledby="today-logged-title">
      <h3 id="today-logged-title" className="today-title">
        Logged today
      </h3>
      {logs.map((l) => {
        const id = `tl-${l.id}`;
        const fav = favorites.some((f) => f.name.toLowerCase() === l.name.toLowerCase());
        return (
          <div key={l.id} className={`today-log${l.open ? " is-open" : ""}`}>
            <div className="today-log-head">
              <h4 id={`${id}-name`} tabIndex={-1}>
                {l.open ? "Workout in progress" : l.name}
                {l.date !== today && <span className="hint"> · {dayLabel(l.date)}</span>}
              </h4>
              <p className="hint today-log-meta">
                {l.open ? (
                  <>
                    Started {clock(startOf(l))} · {formatMinutes(minutesSince(startOf(l)))} so far ·{" "}
                    {l.items.length} {l.items.length === 1 ? "exercise" : "exercises"} logged
                  </>
                ) : (
                  <>
                    {l.minutes ? (
                      <>
                        <span aria-hidden="true">⏱️ </span>
                        <span className="visually-hidden">Total time </span>
                        {formatMinutes(l.minutes)} ·{" "}
                      </>
                    ) : null}
                    {l.items.length} {l.items.length === 1 ? "exercise" : "exercises"}
                  </>
                )}
              </p>
            </div>

            <ul className="today-items" aria-label={`Exercises in ${l.open ? "the workout in progress" : l.name}`}>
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
                          <button
                            type="button"
                            className="text-button"
                            disabled={!!busy}
                            onClick={() => {
                              setMessage(null);
                              setEditing({ logId: l.id, index: i, item: { ...it } });
                            }}
                          >
                            Edit<span className="visually-hidden"> {exName(it)}</span>
                          </button>
                          <button
                            type="button"
                            className="danger-button"
                            disabled={!!busy}
                            onClick={() =>
                              act(key, async () => {
                                const undo = await onRemoveItem(l, it);
                                setMessage({ kind: "ok", text: `Removed ${exName(it)}.`, undo });
                                document.getElementById(`${id}-name`)?.focus();
                              })
                            }
                          >
                            {busy === key ? "Removing…" : "Remove"}
                            <span className="visually-hidden"> {exName(it)}</span>
                          </button>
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

            {l.open ? (
              <FinishForm log={l} busy={busy === `finish:${l.id}`} disabled={!!busy} onFinish={(input) =>
                act(`finish:${l.id}`, async () => {
                  setEditing(null);
                  const text = await onFinish(l, input);
                  setMessage({ kind: "ok", text });
                })
              } />
            ) : (
              <div className="row today-log-actions">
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
    </section>
  );
}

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
  const [name, setName] = useState("");
  const [timeText, setTimeText] = useState("");
  const [timeError, setTimeError] = useState<string | null>(null);
  const [favorite, setFavorite] = useState(false);
  const id = `fin-${log.id}`;
  const elapsed = minutesSince(startOf(log));
  const fallbackName = defaultLogName(log.items);

  function submit(e: FormEvent) {
    e.preventDefault();
    const typed = parseMinutes(timeText);
    if (Number.isNaN(typed)) {
      setTimeError(TIME_ERROR);
      document.getElementById(`${id}-time`)?.focus();
      return;
    }
    setTimeError(null);
    onFinish({ name: name.trim() || fallbackName, minutes: typed ?? elapsed, favorite });
  }

  return (
    <form className="today-finish" onSubmit={submit} aria-label="Finish this workout">
      <div className="filters">
        <div>
          <label htmlFor={`${id}-name`}>Name</label>
          <input
            id={`${id}-name`}
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder={`e.g. Leg day (blank: ${fallbackName})`}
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
          hint={`Left blank, it uses the time since you started (${formatMinutes(elapsed)}).`}
          error={timeError}
        />
      </div>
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
