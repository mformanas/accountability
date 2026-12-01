"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import type { Category } from "@/lib/store/types";
import { isStepsCategory } from "@/lib/store/types";
import { formatLong, todayISO } from "@/lib/dates";
import { burst } from "@/lib/confetti";
import { categoryEmoji, cheer } from "@/lib/fun";

type Props = {
  date: string;
  categories: Category[];
  isDone: (categoryId: string) => boolean;
  valueOf: (categoryId: string) => number | undefined;
  onToggle: (categoryId: string, done: boolean) => void;
  /** Saves the step count; rejects if it couldn't be saved. */
  onSaveSteps: (categoryId: string, steps: number | null) => Promise<void>;
  isPending: (categoryId: string) => boolean;
  /** Changes each time the calendar asks for the step box to take focus. */
  focusSteps: number;
};

export function DayChecklist({
  date,
  categories,
  isDone,
  valueOf,
  onToggle,
  onSaveSteps,
  isPending,
  focusSteps,
}: Props) {
  const done = categories.filter((c) => isDone(c.id)).length;
  const total = categories.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const allDone = total > 0 && done >= total;
  const ring = useRef<HTMLDivElement>(null);
  const isToday = date === todayISO();

  function celebrate(from: Element | null) {
    burst(from, 12);
    if (done + 1 >= total) setTimeout(() => burst(ring.current, 28), 150);
  }

  return (
    <section
      className={`day-panel${allDone ? " all-done" : ""}`}
      aria-labelledby="day-heading"
    >
      <div className="day-panel-top">
        <h2 id="day-heading">
          {formatLong(date)}
          {isToday && <span className="badge">Today</span>}
        </h2>
        {total > 0 && (
          <div
            ref={ring}
            className="ring"
            style={{ "--pct": `${pct}%` } as React.CSSProperties}
            aria-hidden="true"
          >
            <span>{allDone ? "🏆" : `${pct}%`}</span>
          </div>
        )}
      </div>

      {total === 0 ? (
        <p>
          You have no categories yet. <Link href="/categories/">Add one</Link>{" "}
          to start tracking.
        </p>
      ) : (
        <>
          <p className="progress-text" aria-live="polite">
            <strong>
              {done} of {total} done.
            </strong>{" "}
            {cheer(done, total)}
          </p>
          <ul className="checklist">
            {categories.map((c) => {
              const checked = isDone(c.id);
              if (isStepsCategory(c.name)) {
                return (
                  <li
                    key={c.id}
                    className={`steps-row${checked ? " checked" : ""}`}
                  >
                    <StepsEntry
                      key={date}
                      category={c}
                      value={valueOf(c.id)}
                      done={checked}
                      busy={isPending(c.id)}
                      focusSignal={focusSteps}
                      onSave={async (n, from) => {
                        const wasDone = checked;
                        await onSaveSteps(c.id, n);
                        if (!wasDone && (n ?? 0) > 0) celebrate(from);
                      }}
                    />
                  </li>
                );
              }
              const id = `check-${c.id}`;
              return (
                <li key={c.id} className={checked ? "checked" : undefined}>
                  <input
                    id={id}
                    type="checkbox"
                    checked={checked}
                    aria-busy={isPending(c.id) || undefined}
                    onChange={(e) => {
                      const value = e.target.checked;
                      if (value) celebrate(e.target);
                      onToggle(c.id, value);
                    }}
                  />
                  <label htmlFor={id}>
                    <span className="cat-emoji" aria-hidden="true">
                      {categoryEmoji(c.name)}
                    </span>
                    {c.name}
                  </label>
                  <Link
                    href={`/category/?id=${encodeURIComponent(c.id)}`}
                    className="details-link"
                    aria-label={`${c.name} details`}
                  >
                    Details
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="panel-foot">
        <Link href="/categories/">Add or remove categories</Link>
      </p>
    </section>
  );
}

type StepsProps = {
  category: Category;
  value: number | undefined;
  done: boolean;
  busy: boolean;
  focusSignal: number;
  onSave: (steps: number | null, from: Element | null) => Promise<void>;
};

/** The day's step count: a number box that saves on Enter, on the Save button or when you leave it. */
function StepsEntry({
  category,
  value,
  done,
  busy,
  focusSignal,
  onSave,
}: StepsProps) {
  const [text, setText] = useState(value ? String(value) : "");
  const [msg, setMsg] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const firstSignal = useRef(focusSignal);
  const id = `steps-${category.id}`;

  // Pick up a value that loads after the box first shows.
  useEffect(() => {
    if (document.activeElement !== input.current)
      setText(value ? String(value) : "");
  }, [value]);

  useEffect(() => {
    if (focusSignal !== firstSignal.current) input.current?.focus();
  }, [focusSignal]);

  async function save(e?: FormEvent) {
    e?.preventDefault();
    const clean = text.replace(/[,\s]/g, "");
    const n = clean === "" ? null : Number(clean);
    if (n !== null && (!Number.isInteger(n) || n < 0)) {
      setMsg("Enter a whole number, like 8500.");
      return;
    }
    if ((n ?? 0) === (value ?? 0)) return;
    setMsg(null);
    try {
      await onSave(n, input.current);
      setMsg(n ? `Saved ${n.toLocaleString()} steps.` : "Cleared.");
    } catch {
      // The tracker shows why above the calendar.
      setText(value ? String(value) : "");
    }
  }

  return (
    <form className="steps-form" onSubmit={save}>
      <span className={`steps-badge${done ? " on" : ""}`} aria-hidden="true">
        {done ? "✓" : ""}
      </span>
      <label htmlFor={id}>
        <span className="cat-emoji" aria-hidden="true">
          👟
        </span>
        {category.name}
      </label>
      <span className="steps-controls">
        <input
          ref={input}
          id={id}
          className="steps-input"
          type="text"
          inputMode="numeric"
          pattern="[0-9,]*"
          autoComplete="off"
          placeholder="0"
          value={text}
          aria-busy={busy || undefined}
          aria-describedby={`${id}-msg`}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => save()}
        />
        <button type="submit" className="text-button steps-save">
          Save<span className="visually-hidden"> steps</span>
        </button>
      </span>
      <span id={`${id}-msg`} className="steps-msg" role="status">
        {msg}
      </span>
    </form>
  );
}
