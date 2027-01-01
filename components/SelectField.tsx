"use client";

import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { useDismiss } from "@/lib/useDismiss";
import { useFloat } from "@/lib/useFloat";
import css from "./FieldPop.module.css";

/**
 * A field with a list to pick from, drawn in the app's own look when it's open (Jan 1, his call: an opened picker "is not
 * following the design system style"). Used in place of the browser's <select> in the first-time setup and Set goals. On
 * the keyboard it works the same way: arrows, Home, End, typing a word, Enter, Esc.
 */
export function SelectField({ label, value, options, onChange, by, className, empty = "Pick one" }: { label: string; value: string; options: (readonly [string, string])[]; onChange: (v: string) => void; by?: string; className?: string; empty?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  useDismiss(open, () => setOpen(false), [btn, list]);
  useFloat(open, btn, list, true);
  const at = options.findIndex(([k]) => k === value);
  useEffect(() => {
    if (open) list.current?.children[on]?.scrollIntoView({ block: "nearest" });
  }, [open, on]);
  const show = () => {
    setOn(Math.max(0, at));
    setOpen(true);
  };
  const pick = (i: number) => {
    if (options[i]) onChange(options[i][0]);
    setOpen(false);
    btn.current?.focus({ preventScroll: true });
  };
  const key = (e: KeyboardEvent) => {
    const last = options.length - 1;
    if (e.key === "Tab") return setOpen(false);
    // Esc closes only the list, not the panel it's in.
    if (e.key === "Escape" && open) {
      e.preventDefault();
      return setOpen(false);
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      if (!open) return show();
      return setOn((i) => (e.key === "Home" ? 0 : e.key === "End" ? last : Math.min(last, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))));
    }
    if (e.key === "Enter" || (e.key === " " && !typed.current.text)) {
      e.preventDefault();
      return open ? pick(on) : show();
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
      const i = options.findIndex(([, name]) => name.toLowerCase().startsWith(typed.current.text));
      if (i < 0) return;
      e.preventDefault();
      if (!open) setOpen(true);
      setOn(i);
    }
  };
  return (
    <div className={`field-box ${className ?? ""}`}>
      <label id={`${id}-l`} htmlFor={`${id}-b`}>
        {label}
      </label>
      <button
        ref={btn}
        id={`${id}-b`}
        type="button"
        role="combobox"
        className={css.field}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-o`}
        aria-activedescendant={open ? `${id}-${on}` : undefined}
        aria-labelledby={`${id}-l ${id}-v`}
        aria-describedby={by}
        data-empty={at < 0 || undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={key}
      >
        <span id={`${id}-v`}>{at < 0 ? empty : options[at][1]}</span>
        <svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true">
          <path d="M1.5 1.5 6 6l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
      {open && (
        <ul ref={list} id={`${id}-o`} popover="manual" role="listbox" aria-labelledby={`${id}-l`} className={css.list}>
          {options.map(([k, name], i) => (
            <li key={k} id={`${id}-${i}`} role="option" aria-selected={k === value} data-on={i === on || undefined} onPointerMove={() => i !== on && setOn(i)} onClick={() => pick(i)}>
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
