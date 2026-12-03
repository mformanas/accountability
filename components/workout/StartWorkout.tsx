"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

const POP_MS = 320;
const SPARKS = [1, 2, 3, 4, 5, 6];

/**
 * The Start workout button: a round plus that wiggles and sparkles on hover and pops when pressed. Pressed, it opens a name field (optional) with Start, so the workout can be named
 * before any exercise goes in.
 */
export function StartWorkout({
  idPrefix,
  label = "Start workout",
  disabled,
  onStart,
  className,
  floating,
}: {
  idPrefix: string;
  label?: string;
  disabled?: boolean;
  /** Starts the workout with this name (blank for none). */
  onStart: (name: string) => Promise<void>;
  className?: string;
  /** On a phone, float at the bottom center of the screen (the name field then docks at the bottom too). */
  floating?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const [popping, setPopping] = useState(false);
  const popTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const cls = `${className ? ` ${className}` : ""}${floating ? " is-floating" : ""}`;
  useEffect(() => () => {
    if (popTimer.current) clearTimeout(popTimer.current);
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
    else if (wasOpen.current) button.current?.focus();
    wasOpen.current = open;
  }, [open]);

  // Docked at the bottom of a phone, the name field stays just above the keyboard (fixed parts don't move with it).
  useEffect(() => {
    const el = form.current;
    if (!open || !floating || !el) return;
    const vv = window.visualViewport;
    const place = () => {
      const covered = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      el.style.setProperty("--kb", `${Math.round(covered)}px`);
    };
    place();
    vv?.addEventListener("resize", place);
    vv?.addEventListener("scroll", place);
    return () => {
      vv?.removeEventListener("resize", place);
      vv?.removeEventListener("scroll", place);
    };
  }, [open, floating]);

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

  /** A quick pop (and a burst of sparkles) before the name field opens; straight away with reduced motion. */
  function press() {
    if (popping) return;
    const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still) return setOpen(true);
    setPopping(true);
    popTimer.current = setTimeout(() => {
      setPopping(false);
      setOpen(true);
    }, POP_MS);
  }

  if (!open)
    return (
      <button
        ref={button}
        type="button"
        className={`plus-start${popping ? " is-popping" : ""}${cls}`}
        disabled={disabled}
        onClick={press}
      >
        <span className="plus-start-orb" aria-hidden="true">
          <svg className="plus-start-plus" viewBox="0 0 24 24" width="22" height="22" focusable="false">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          </svg>
          {SPARKS.map((n) => (
            <span key={n} className={`plus-start-spark s${n}`} />
          ))}
        </span>
        <span className="plus-start-label">{label}</span>
      </button>
    );

  return (
    <form ref={form} className={`start-workout${cls}`} onSubmit={submit} aria-label="Start a workout">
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
