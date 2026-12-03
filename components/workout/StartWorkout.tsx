"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

/**
 * The Start workout button. Pressed, it opens a name field (optional) with Start, so the workout can be named
 * before any exercise goes in.
 */
export function StartWorkout({
  idPrefix,
  label = "Start workout",
  disabled,
  onStart,
  className,
}: {
  idPrefix: string;
  label?: string;
  disabled?: boolean;
  /** Starts the workout with this name (blank for none). */
  onStart: (name: string) => Promise<void>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) input.current?.focus();
    else if (wasOpen.current) button.current?.focus();
    wasOpen.current = open;
  }, [open]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onStart(name.trim());
      setName("");
      setOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <button
        ref={button}
        type="button"
        className={`primary-button${className ? ` ${className}` : ""}`}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
    );

  return (
    <form className={`start-workout${className ? ` ${className}` : ""}`} onSubmit={submit} aria-label="Start a workout">
      <label htmlFor={`${idPrefix}-name`}>Workout name</label>
      <div className="start-workout-row">
        <input
          ref={input}
          id={`${idPrefix}-name`}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Leg day (optional)"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
        />
        <button type="submit" className="primary-button" disabled={busy || disabled}>
          {busy ? "Starting…" : "Start"}
        </button>
        <button type="button" className="text-button" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </form>
  );
}
