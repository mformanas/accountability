"use client";

import { type FormEvent, type ReactNode, useId, useRef, useState } from "react";
import { SelectField } from "./SelectField";
import log from "./QuickLogPage.module.css";
import css from "./Welcome.module.css";

// The parts every first-time setup screen is made of (components/Welcome.tsx).

/**
 * One screen: a card with its title, one line on what it asks, its fields, what went wrong if anything, and the buttons.
 * `read` checks what was typed and returns what to do, or a line saying what's missing. Enter goes on, like the button.
 */
export function Step({ title, line, children, read, skip, next = "Next" }: { title: string; line: ReactNode; children?: (ids: { line: string; error?: string }) => ReactNode; read: () => string | (() => Promise<void>); skip?: () => Promise<void>; next?: string }) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  // What's missing stops showing once it's filled in; a failed save stays until the next try.
  const [unread, setUnread] = useState(false);
  const shown = error && unread && typeof read() !== "string" ? null : error;
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setUnread(false);
    setError(null);
    try {
      await work();
    } catch (e) {
      // A lost connection is a TypeError with a technical message.
      setError(e instanceof Error && !(e instanceof TypeError) && e.message ? e.message : "That didn't save. Check your connection and try again.");
    }
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const r = read();
    if (typeof r !== "string") return void run(r);
    setUnread(true);
    setError(r);
    form.current?.querySelector<HTMLElement>("input, .field-box > button, .field-box [aria-haspopup]")?.focus();
  };
  return (
    <form ref={form} onSubmit={submit} noValidate>
      <section className={`${log.card} ${css.card}`} aria-labelledby={`${id}-t`}>
        <h2 id={`${id}-t`} tabIndex={-1}>
          {title}
        </h2>
        <p id={`${id}-l`} className={css.line}>
          {line}
        </p>
        {children?.({ line: `${id}-l`, error: shown ? `${id}-e` : undefined })}
        {shown && (
          <p id={`${id}-e`} role="alert" className={`${log.err} ${css.err}`}>
            {shown}
          </p>
        )}
        <div className={`${log.saveRow} ${css.actions}`}>
          {skip && (
            <button type="button" disabled={busy} onClick={() => run(skip)}>
              Skip
            </button>
          )}
          <button type="submit" className="primary-button" disabled={busy}>
            {next}
          </button>
        </div>
      </section>
    </form>
  );
}

/** A labelled box with its unit beside it, as on Log a goal. */
export function Box({ label, unit, value, onChange, by, bad, type = "number", ...rest }: { label: string; unit?: string; value: string; onChange: (v: string) => void; by?: string; bad?: boolean; type?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "type">) {
  return (
    <label className={log.field}>
      <span>{label}</span>
      <span className={log.input}>
        <input type={type} autoComplete="off" {...(type === "number" ? { inputMode: "decimal" as const, min: 0, step: "any" } : {})} value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={by} aria-invalid={bad || undefined} {...rest} />
        {unit && <em>{unit}</em>}
      </span>
    </label>
  );
}

export const described = (ids: { line: string; error?: string }) => [ids.line, ids.error].filter(Boolean).join(" ");
/** A labelled list to pick from, drawn like the boxes. */
export function Pick(p: { label: string; value: string; onChange: (v: string) => void; options: (readonly [string, string])[]; by?: string }) {
  return <SelectField {...p} className={log.field} />;
}
