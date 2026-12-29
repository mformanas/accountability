"use client";

import { useId, useRef, useState } from "react";
import { useDismiss } from "@/lib/useDismiss";

/**
 * The Day / Week / Month / Year switch. On wide screens it is the row of buttons; on phones (Dec 29, his call) it
 * folds into one filter button at the top right, showing the period picked, that opens the choices.
 */
export function PeriodPicker<T extends string>({
  options,
  value,
  onPick,
  label,
  className,
}: {
  options: { id: T; label: string }[];
  value: T;
  onPick: (id: T) => void;
  label: string;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  const uid = useId();
  useDismiss(open, () => setOpen(false), [box]);
  const current = options.find((o) => o.id === value)?.label ?? "";
  return (
    <>
      <div className={`${className} period-row`} role="group" aria-label={label}>
        {options.map((r) => (
          <button key={r.id} type="button" aria-pressed={value === r.id} onClick={() => onPick(r.id)}>
            {r.label}
          </button>
        ))}
      </div>
      <div className={`period-menu ${className.split(" ").pop()}-menu`} ref={box}>
        <button type="button" className="period-toggle" aria-expanded={open} aria-controls={`${uid}-list`} aria-label={`${label}: ${current}`} onClick={() => setOpen((o) => !o)}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
            <path d="M3 5h18l-7 8v6l-4 2v-8z" fill="currentColor" />
          </svg>
          <span>{current}</span>
        </button>
        {open && (
          <ul id={`${uid}-list`} className="period-list">
            {options.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  aria-pressed={value === r.id}
                  onClick={() => {
                    onPick(r.id);
                    setOpen(false);
                  }}
                >
                  {r.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
