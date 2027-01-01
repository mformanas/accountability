"use client";

/**
 * Dec 30 (his calls): a date picker for a chart's period. He sees the calendar and picks a day, a whole week, a
 * month of the year or a year, past ones only. Used by each chart's own Day/Week/Month/Year filter and by the
 * week-over-week and month-over-month comparisons. No red outline anywhere, only an ink cue for the keyboard.
 */
import { type KeyboardEvent as ReactKey, useEffect, useLayoutEffect, useRef, useState } from "react";
import { addDays, fromISO, toISO } from "@/lib/dates";
import { useFloat } from "@/lib/useFloat";
import { weekStart } from "@/lib/workoutStats";
import fieldCss from "./FieldPop.module.css";
import css from "./PeriodCal.module.css";

export type CalMode = "day" | "week" | "month" | "year";
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function PeriodCal({
  mode,
  value,
  min,
  max,
  onPick,
  label,
  name,
  align = "right",
  nowLabel,
  marked,
  selected,
  progress,
  field,
}: {
  mode: CalMode;
  /** Any day inside the period shown now. */
  value: string;
  min?: string;
  /** The last day that can be picked, usually today. */
  max: string;
  /** Gets the first day of the period picked (the day itself in day mode). */
  onPick: (day: string) => void;
  label: string;
  /** What the picker is for, read out to screen readers, e.g. "Week to show". */
  name: string;
  align?: "left" | "right";
  /** Dec 30 (his call): a one-tap way back to the current period, e.g. "This week". */
  nowLabel?: string;
  /** Dec 30 (his call): the days that have data; periods with data get a dot, empty ones are faded. */
  marked?: Set<string> | null;
  /** Dec 31 (his call): days already picked (compare), shown as selected when the picker opens. */
  selected?: Set<string> | null;
  /** Dec 31 (his call): how much of each day's goals got done, drawn as a small bar under each day. */
  progress?: (month: string) => Promise<Record<string, { done: number; set: number }>>;
  /** Jan 1 (his call): the same calendar as a field to fill in (components/DateField.tsx). Days ahead can be picked, the
   *  month's name opens the year's months, and the arrow keys move from day to day. */
  field?: { id: string; labelId: string; by?: string; empty: boolean; today: string; onClear?: () => void };
}) {
  const [open, setOpen] = useState(false);
  const v = fromISO(value);
  const [view, setView] = useState({ y: v.getFullYear(), m: v.getMonth() });
  const box = useRef<HTMLDivElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [months, setMonths] = useState(false);
  const [cur, setCur] = useState(value);
  useFloat(open && !!field, trigger, popRef);
  // As a field, the keyboard goes to the picked day when it opens, and follows the arrow keys.
  useEffect(() => {
    if (open && field && !months) popRef.current?.querySelector<HTMLElement>(`[data-day="${cur}"]`)?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cur, months]);
  // Jan 1: on a phone the picker opens from a button near the middle, so keep it inside the screen (8px margin).
  useLayoutEffect(() => {
    const el = popRef.current;
    if (!open || !el || field) return;
    el.style.translate = "";
    const r = el.getBoundingClientRect();
    const room = document.documentElement.clientWidth - 8;
    const dx = r.left < 8 ? 8 - r.left : r.right > room ? room - r.right : 0;
    if (dx) el.style.translate = `${Math.round(dx)}px 0`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const [prog, setProg] = useState<Record<string, { done: number; set: number }>>({});
  useEffect(() => {
    if (!open || !progress || mode !== "day") return;
    let live = true;
    const month = `${view.y}-${String(view.m + 1).padStart(2, "0")}`;
    const prev = view.m === 0 ? `${view.y - 1}-12` : `${view.y}-${String(view.m).padStart(2, "0")}`;
    const next = view.m === 11 ? `${view.y + 1}-01` : `${view.y}-${String(view.m + 2).padStart(2, "0")}`;
    Promise.all([prev, month, next].map((m) => progress(m).catch(() => ({})))).then((parts) => live && setProg(Object.assign({}, ...parts)));
    return () => {
      live = false;
    };
  }, [open, progress, mode, view.y, view.m]);
  useEffect(() => {
    if (!open) return;
    const t = fromISO(value);
    setView({ y: t.getFullYear(), m: t.getMonth() });
    setCur(value);
    setMonths(false);
    const away = (e: Event) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, value]);

  const lo = min ?? "2000-01-01";
  const sets = (() => {
    if (!marked) return null;
    const wk = new Set<string>();
    const mo = new Set<string>();
    const yr = new Set<string>();
    for (const d of marked) {
      wk.add(weekStart(d));
      mo.add(d.slice(0, 7));
      yr.add(d.slice(0, 4));
    }
    return { wk, mo, yr };
  })();
  const has = (kind: "day" | "week" | "month" | "year", d: string) =>
    !sets ? undefined : kind === "day" ? marked!.has(d) : kind === "week" ? sets.wk.has(weekStart(d)) : kind === "month" ? sets.mo.has(d.slice(0, 7)) : sets.yr.has(d.slice(0, 4));
  const pick = (d: string) => {
    onPick(d);
    setOpen(false);
    if (field) trigger.current?.focus({ preventScroll: true });
  };
  /** The arrow keys, as a field: a day, a week, or with Page Up and Page Down a month. */
  const move = (e: ReactKey) => {
    const by = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    const month = e.key === "PageUp" ? -1 : e.key === "PageDown" ? 1 : 0;
    if (!by && !month) return;
    e.preventDefault();
    const c = fromISO(cur);
    const d = by ? addDays(cur, by) : toISO(new Date(c.getFullYear(), c.getMonth() + month, Math.min(c.getDate(), new Date(c.getFullYear(), c.getMonth() + month + 1, 0).getDate())));
    const to = d < lo ? lo : d > max ? max : d;
    setCur(to);
    setView({ y: fromISO(to).getFullYear(), m: fromISO(to).getMonth() });
  };
  const maxD = fromISO(max);

  /** As a field: from the year's months to that month's days. */
  const toMonth = (m: number) => {
    const s = toISO(new Date(view.y, m, 1));
    setView((x) => ({ ...x, m }));
    setCur(s < lo ? lo : s);
    setMonths(false);
  };

  let body: React.ReactNode = null;
  if ((mode === "day" && !(field && months)) || mode === "week") {
    const first = new Date(view.y, view.m, 1);
    const start = addDays(toISO(first), -first.getDay());
    const rows: string[][] = [];
    for (let r = 0; r < 6; r++) {
      const row = Array.from({ length: 7 }, (_, i) => addDays(start, r * 7 + i));
      if (r > 3 && fromISO(row[0]).getMonth() !== view.m) break;
      rows.push(row);
    }
    const selWeek = weekStart(value);
    // One day takes the Tab key: the one the keyboard is on, or the month's first once he has moved on to another month.
    const stop = rows.flat().includes(cur) ? cur : toISO(first) < lo ? lo : toISO(first);
    body = (
      <>
        <Head
          title={first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          onTitle={field && (() => setMonths(true))}
          prev={toISO(new Date(view.y, view.m, 0)) >= lo ? () => setView(({ y, m }) => (m ? { y, m: m - 1 } : { y: y - 1, m: 11 })) : undefined}
          next={toISO(new Date(view.y, view.m + 1, 1)) <= max ? () => setView(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 })) : undefined}
        />
        <div className={css.grid} role="grid" data-mode={mode} onKeyDown={field && move}>
          {DAYS.map((d) => (
            <span key={d} className={css.dow} aria-hidden="true">
              {d.slice(0, 2)}
            </span>
          ))}
          {rows.map((row) => {
            const ws = row[0];
            const on = mode === "week" && ws === selWeek;
            return (
              <div key={ws} className={css.week} data-on={on || undefined} data-has={mode === "week" ? has("week", ws) : undefined} role="row">
                {row.map((d) => {
                  const off = d > max || (mode === "day" ? d < lo : addDays(d, 6 - fromISO(d).getDay()) < lo);
                  const out = fromISO(d).getMonth() !== view.m;
                  return (
                    <button
                      key={d}
                      type="button"
                      className={css.day}
                      data-out={out || undefined}
                      data-on={(mode === "day" && (selected ? selected.has(d) : d === value && !field?.empty)) || undefined}
                      data-today={d === (field?.today ?? max) || undefined}
                      data-day={d}
                      tabIndex={field ? (d === stop ? 0 : -1) : undefined}
                      onFocus={field && (() => setCur(d))}
                      data-has={has(mode === "day" ? "day" : "day", d)}
                      disabled={off}
                      onClick={() => pick(mode === "week" ? weekStart(d) : d)}
                      aria-label={
                        mode === "week"
                          ? `Week of ${fromISO(weekStart(d)).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}`
                          : fromISO(d).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }) +
                            (prog[d]?.set ? `, ${prog[d].done} of ${prog[d].set} goals done` : "")
                      }
                    >
                      {fromISO(d).getDate()}
                      {mode === "day" && prog[d]?.set ? (
                        <span className={css.prog} data-full={prog[d].done >= prog[d].set || undefined} style={{ ["--p" as string]: Math.min(1, prog[d].done / prog[d].set) }} aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </>
    );
  } else if (mode === "month" || (field && months)) {
    body = (
      <>
        <Head
          title={String(view.y)}
          prev={`${view.y - 1}-12-31` >= lo ? () => setView((x) => ({ ...x, y: x.y - 1 })) : undefined}
          next={view.y < maxD.getFullYear() ? () => setView((x) => ({ ...x, y: x.y + 1 })) : undefined}
        />
        <div className={css.months}>
          {MONTHS.map((m, i) => {
            const s = toISO(new Date(view.y, i, 1));
            const e = toISO(new Date(view.y, i + 1, 0));
            return (
              <button key={m} type="button" className={css.cell} data-has={has("month", s)} disabled={s > max || e < lo} data-on={(value.slice(0, 7) === s.slice(0, 7) && !field?.empty) || undefined} onClick={() => (field ? toMonth(i) : pick(s))} aria-label={new Date(view.y, i, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" })}>
                {m}
              </button>
            );
          })}
        </div>
      </>
    );
  } else {
    const years: number[] = [];
    for (let y = maxD.getFullYear(); y >= Math.max(fromISO(lo).getFullYear(), maxD.getFullYear() - 11); y--) years.push(y);
    body = (
      <div className={css.months}>
        {years.map((y) => (
          <button key={y} type="button" className={css.cell} data-has={has("year", `${y}-01-01`)} data-on={value.slice(0, 4) === String(y) || undefined} onClick={() => pick(`${y}-01-01`)}>
            {y}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`${css.wrap} ${field ? fieldCss.wrap : ""}`}
      ref={box}
      onKeyDown={
        field &&
        ((e) => {
          // Esc closes only the calendar, not the panel the field is in.
          if (e.key !== "Escape" || !open) return;
          e.preventDefault();
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        })
      }
    >
      <button
        ref={trigger}
        type="button"
        className={field ? fieldCss.field : css.trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        {...(field ? { id: field.id, "aria-labelledby": `${field.labelId} ${field.id}-v`, "aria-describedby": field.by, "data-empty": field.empty || undefined } : { "aria-label": `${name}: ${label}` })}
        onClick={() => setOpen((o) => !o)}
      >
        <span id={field && `${field.id}-v`}>{label}</span>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <rect x="1.5" y="2.5" width="13" height="12" rx="1" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M1.5 6h13M5 1v3M11 1v3" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      {open && (
        <div ref={popRef} className={`${css.pop} ${field ? fieldCss.pop : ""}`} data-align={field ? undefined : align} popover={field ? "manual" : undefined} role="dialog" aria-label={name}>
          {body}
          {sets && (
            <p className={css.legend}>
              <i aria-hidden="true" /> has data
            </p>
          )}
          {nowLabel && (
            <button type="button" className={css.now} onClick={() => pick(max)}>
              {nowLabel}
            </button>
          )}
          {field?.onClear && (
            <button
              type="button"
              className={css.now}
              onClick={() => {
                field.onClear?.();
                setOpen(false);
                trigger.current?.focus({ preventScroll: true });
              }}
            >
              Clear the date
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Head({ title, prev, next, onTitle }: { title: string; prev?: () => void; next?: () => void; onTitle?: () => void }) {
  return (
    <div className={css.head}>
      <button type="button" className={css.arrow} onClick={prev} disabled={!prev} aria-label="Earlier">
        ‹
      </button>
      {onTitle ? (
        <button type="button" className={css.title} onClick={onTitle} aria-label={`${title}. Pick another month`}>
          {title}
          <svg viewBox="0 0 12 8" width="10" height="7" aria-hidden="true">
            <path d="M1.5 1.5 6 6l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>
      ) : (
        <strong>{title}</strong>
      )}
      <button type="button" className={css.arrow} onClick={next} disabled={!next} aria-label="Later">
        ›
      </button>
    </div>
  );
}
