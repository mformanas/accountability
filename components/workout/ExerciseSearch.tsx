"use client";

import { KeyboardEvent, useRef, useState } from "react";

export type FilterOption = { value: string; label: string };
export type SearchFilter = {
  /** Short key used in ids, like "group". */
  key: string;
  /** Name shown over its choices, like "Body area". */
  label: string;
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
};

type Props = {
  id: string;
  query: string;
  onQuery: (query: string) => void;
  filters: SearchFilter[];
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
export function ExerciseSearch({ id, query, onQuery, filters }: Props) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panelId = `${id}-filters`;
  const active = filters.flatMap((f) => {
    const o = f.options.find((x) => x.value === f.value);
    return o ? [{ filter: f, option: o }] : [];
  });
  const any = active.length > 0 || !!query;

  const close = () => {
    setOpen(false);
    toggle.current?.focus();
  };
  const clearAll = () => {
    onQuery("");
    filters.forEach((f) => f.onChange(""));
    input.current?.focus();
  };
  const onPanelKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };

  return (
    <div className={`search-box${open ? " is-open" : ""}`}>
      <div className="search-row">
        <SearchIcon />
        <label htmlFor={id} className="visually-hidden">
          Search exercises
        </label>
        <input
          ref={input}
          id={id}
          type="search"
          value={query}
          placeholder="Search, like incline dumbbell"
          aria-describedby={`${id}-hint`}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => onQuery(e.target.value)}
        />
        <span id={`${id}-hint`} className="visually-hidden">
          Matches name, equipment or muscle. Use the Filters button for body area, equipment and main muscle.
        </span>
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
      </div>

      {active.length > 0 && (
        <ul className="search-chips" aria-label="Filters on">
          {active.map(({ filter, option }) => (
            <li key={filter.key}>
              <button
                type="button"
                className="search-chip"
                onClick={() => {
                  filter.onChange("");
                  input.current?.focus();
                }}
              >
                <span className="visually-hidden">Remove {filter.label}: </span>
                {option.label}
                <span aria-hidden="true" className="search-chip-x">
                  ×
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div id={panelId} className="search-panel" hidden={!open} onKeyDown={onPanelKey}>
        {filters.map((f) => (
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
                    onClick={() => f.onChange(on ? "" : o.value)}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        <div className="search-panel-actions">
          {any && (
            <button type="button" className="text-button" onClick={clearAll}>
              Clear all
            </button>
          )}
          <button type="button" className="primary-button" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
