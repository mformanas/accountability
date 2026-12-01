"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { burst } from "@/lib/confetti";
import { fromISO } from "@/lib/dates";

type Props = {
  /** The day being edited, or null when the box is closed. */
  date: string | null;
  value: number | undefined;
  onSave: (steps: number | null) => Promise<void>;
  onClose: () => void;
};

/** A small pop-up for typing one day's total steps. Opens from the shoe on a calendar day. */
export function StepsDialog({ date, value, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (date) {
      setText(value ? String(value) : "");
      setMsg(null);
      if (!d.open) d.showModal();
      input.current?.select();
    } else if (d.open) {
      d.close();
    }
    // Only react to opening and closing, not to value changes while open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  async function save(e: FormEvent) {
    e.preventDefault();
    const clean = text.replace(/[,\s]/g, "");
    const n = clean === "" ? null : Number(clean);
    if (n !== null && (!Number.isInteger(n) || n < 0)) {
      setMsg("Enter a whole number, like 8500.");
      return;
    }
    if ((n ?? 0) === (value ?? 0)) {
      onClose();
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await onSave(n);
      if ((n ?? 0) > 0 && !(value && value > 0)) burst(input.current, 12);
      onClose();
    } catch (err) {
      setMsg(`Couldn't save your steps. ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const label = date
    ? fromISO(date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })
    : "";

  return (
    <dialog ref={dialog} className="steps-dialog" aria-labelledby="steps-title" onClose={onClose}>
      <form onSubmit={save}>
        <h2 id="steps-title">
          <span aria-hidden="true">👟 </span>Steps for {label}
        </h2>
        <label htmlFor="steps-box" className="visually-hidden">
          Total steps
        </label>
        <input
          ref={input}
          id="steps-box"
          className="steps-input"
          type="text"
          inputMode="numeric"
          pattern="[0-9,]*"
          autoComplete="off"
          placeholder="e.g. 8500"
          value={text}
          aria-describedby="steps-msg"
          onChange={(e) => setText(e.target.value)}
        />
        <p id="steps-msg" className="steps-msg" role="status">
          {msg}
        </p>
        <div className="steps-actions">
          <button type="button" className="text-button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary-button" disabled={busy} aria-busy={busy || undefined}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
