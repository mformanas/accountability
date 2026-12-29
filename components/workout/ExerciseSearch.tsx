"use client";

import { useDismiss } from "@/lib/useDismiss";
import { KeyboardEvent, useEffect, useRef, useState, ReactNode } from "react";

export type FilterOption = { value: string; label: string };
export type SearchFilter = {
  /** Short key used in ids, like "group". */
  key: string;
  /** Name shown over its choices, like "Body area". */
  label: string;
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
  /** Narrower choices shown under the picked option, like the muscles of a body area. */
  sub?: {
    key: string;
    label: string;
    /** The label when it depends on the picked option, like Activity under Cardio and Muscle under Legs. */
    labelFor?: (parent: string) => string;
    optionsFor: (parent: string) => FilterOption[];
    value: string;
    onChange: (value: string) => void;
  };
};

type Props = {
  id: string;
  query: string;
  onQuery: (query: string) => void;
  filters: SearchFilter[];
  /** Bump this number to close the Filters panel, like after an exercise is picked. */
  closeSignal?: number;
  placeholder?: string;
  /** Read out by screen readers with the box. */
  hint?: string;
  /** How many exercises match, for the Done button on a phone ("Show 12 exercises"), where results wait behind Filters. */
  resultCount?: number;
  /** Something to show at the start of the search row, before the search icon (Finish on a phone in a workout). */
  lead?: ReactNode;
};

const SearchIcon = () => (
  <svg className="search-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
    <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
    <path d="M15.5 15.5 21 21" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

const SlidersIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="16" cy="7" r="2.3" fill="none" stroke="currentColor" strokeWidth="2.2" />
    <circle cx="10" cy="17" r="2.3" fill="none" stroke="currentColor" strokeWidth="2.2" />
  </svg>
);

/**
 * One search box with its filters inside it: type to search, tap Filters to pick a body area, equipment or
 * muscle, and the picks sit in the box as chips that a tap removes.
 */
export function ExerciseSearch({
  id,
  query,
  onQuery,
  filters,
  closeSignal = 0,
  placeholder = "Search, like incline dumbbell",
  hint = "Matches name, equipment or muscle. Use the Filters button for focus, equipment and main muscle.",
  resultCount,
  lead,
}: Props) {
  const hasFilters = filters.length > 0;
  const [open, setOpen] = useState(false);
  // Closes without moving focus, so the caller can send focus where it wants (like the added exercise).
  useEffect(() => {
    if (closeSignal) setOpen(false);
  }, [closeSignal]);
  const toggle = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panelId = `${id}-filters`;
  type Chip = { key: string; label: string; text: string; clear: () => void };
  const active: Chip[] = filters.flatMap((f) => {
    const o = f.options.find((x) => x.value === f.value);
    if (!o) return [];
    const chips: Chip[] = [
      {
        key: f.key,
        label: f.label,
        text: o.label,
        clear: () => {
          f.onChange("");
          f.sub?.onChange("");
        },
      },
    ];
    const s = f.sub && f.sub.optionsFor(f.value).find((x) => x.value === f.sub!.value);
    if (f.sub && s)
      chips.push({ key: f.sub.key, label: f.sub.labelFor?.(f.value) ?? f.sub.label, text: s.label, clear: () => f.sub!.onChange("") });
    return chips;
  });
  const any = active.length > 0 || !!query;

  const close = () => {
    setOpen(false);
    toggle.current?.focus();
  };
  const clearAll = () => {
    onQuery("");
    filters.forEach((f) => {
      f.onChange("");
      f.sub?.onChange("");
    });
    input.current?.focus();
  };
  const onPanelKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };

  const boxRef = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), [boxRef]);

  return (
    <div ref={boxRef} className={`search-box${open ? " is-open" : ""}`}>
      <div className="search-row">
        {lead}
        <SearchIcon />
        <label htmlFor={id} className="visually-hidden">
          Search exercises
        </label>
        <input
          ref={input}
          id={id}
          type="search"
          value={query}
          placeholder={placeholder}
          aria-describedby={`${id}-hint`}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => onQuery(e.target.value)}
        />
        <span id={`${id}-hint`} className="visually-hidden">
          {hint}
        </span>
        {hasFilters && (
          <button
            ref={toggle}
            type="button"
            className="search-filter-toggle"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
          >
            <SlidersIcon />
            <span className="search-filter-label">Filters</span>
            {active.length > 0 && (
              <span className="search-filter-count">
                {active.length}
                <span className="visually-hidden"> on</span>
              </span>
            )}
          </button>
        )}
      </div>

      {active.length > 0 && (
        <ul className="search-chips" aria-label="Filters on">
          {active.map((c) => (
            <li key={c.key}>
              <button
                type="button"
                className="search-chip"
                onClick={() => {
                  c.clear();
                  input.current?.focus();
                }}
              >
                <span className="visually-hidden">Remove {c.label}: </span>
                {c.text}
                <span aria-hidden="true" className="search-chip-x">
                  ×
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {hasFilters && (
        <div id={panelId} className="search-panel" hidden={!open} onKeyDown={onPanelKey}>
          {filters.map((f) => {
            const subOptions = f.sub && f.value ? f.sub.optionsFor(f.value) : [];
            const picked = f.options.find((o) => o.value === f.value);
            return (
              <fieldset key={f.key} className="search-group">
                <legend>{f.label}</legend>
                <div className="search-options">
                  {f.options.map((o) => {
                    const on = f.value === o.value;
                    return (
                      <button
                        key={o.value}
                        type="button"
                        className="search-option"
                        aria-pressed={on}
                        onClick={() => {
                          f.onChange(on ? "" : o.value);
                          f.sub?.onChange("");
                        }}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
                {f.sub && picked && subOptions.length > 0 && (
                  <fieldset className="search-sub">
                    <legend>
                      {f.sub.labelFor?.(picked.value) ?? f.sub.label} in {picked.label}
                    </legend>
                    <div className="search-options">
                      <button
                        type="button"
                        className="search-option"
                        aria-pressed={!f.sub.value}
                        onClick={() => f.sub!.onChange("")}
                      >
                        All {picked.label.toLowerCase()}
                      </button>
                      {subOptions.map((o) => {
                        const on = f.sub!.value === o.value;
                        return (
                          <button
                            key={o.value}
                            type="button"
                            className="search-option"
                            aria-pressed={on}
                            onClick={() => f.sub!.onChange(on ? "" : o.value)}
                          >
                            {o.label}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}
              </fieldset>
            );
          })}
          <div className="search-panel-actions">
            {any && (
              <button type="button" className="text-button" onClick={clearAll}>
                Clear all
              </button>
            )}
            <button type="button" className="primary-button" onClick={close}>
              {resultCount === undefined ? (
                "Done"
              ) : (
                <>
                  <span className="done-plain">Done</span>
                  <span className="done-count">
                    {resultCount === 0 ? "No matches" : `Show ${resultCount} ${resultCount === 1 ? "exercise" : "exercises"}`}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
