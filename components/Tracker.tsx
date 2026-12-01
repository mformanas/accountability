"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calendar } from "./Calendar";
import { DayChecklist } from "./DayChecklist";
import { api } from "@/lib/api";
import type { Category } from "@/lib/store/types";
import { Month, monthGrid, monthOf, todayISO } from "@/lib/dates";
import { greeting } from "@/lib/fun";
import { useCurrentUser } from "@/lib/session";

const key = (date: string, categoryId: string) => `${date}|${categoryId}`;

export function Tracker() {
  const [selected, setSelected] = useState(todayISO);
  const [month, setMonth] = useState<Month>(() => monthOf(todayISO()));
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  /** Numbers entered for a day, such as the step count, by date|category. */
  const [values, setValues] = useState<Map<string, number>>(new Map());
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const user = useCurrentUser();
  /** Set when a calendar Steps chip is pressed, so the panel's step box takes focus. */
  const [focusSteps, setFocusSteps] = useState(0);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.categories().then(setCategories, (e: Error) => setError(e.message));
  }, []);

  // Load check-ins for every day shown in the visible month grid.
  useEffect(() => {
    const days = monthGrid(month).flat();
    const from = days[0];
    const to = days[days.length - 1];
    const outside = (k: string) => k.slice(0, 10) < from || k.slice(0, 10) > to;
    let cancelled = false;
    api.checkIns(from, to).then(
      (rows) => {
        if (cancelled) return;
        setDone((prev) => {
          const next = new Set([...prev].filter(outside));
          rows.filter((r) => r.done).forEach((r) => next.add(key(r.date, r.categoryId)));
          return next;
        });
        setValues((prev) => {
          const next = new Map([...prev].filter(([k]) => outside(k)));
          rows.forEach((r) => typeof r.value === "number" && next.set(key(r.date, r.categoryId), r.value));
          return next;
        });
      },
      (e: Error) => !cancelled && setError(e.message),
    );
    return () => {
      cancelled = true;
    };
  }, [month]);

  const activeIds = useMemo(() => new Set(categories?.map((c) => c.id)), [categories]);

  const doneCount = useCallback(
    (date: string) => {
      let n = 0;
      activeIds.forEach((id) => done.has(key(date, id)) && n++);
      return n;
    },
    [done, activeIds],
  );

  const isDone = useCallback((date: string, id: string) => done.has(key(date, id)), [done]);
  const valueOf = useCallback((date: string, id: string) => values.get(key(date, id)), [values]);

  function markPending(k: string, on: boolean) {
    setPending((p) => {
      const next = new Set(p);
      if (on) next.add(k);
      else next.delete(k);
      return next;
    });
  }

  function setDoneKey(k: string, on: boolean) {
    setDone((prev) => {
      const next = new Set(prev);
      if (on) next.add(k);
      else next.delete(k);
      return next;
    });
  }

  async function toggle(date: string, categoryId: string, value: boolean) {
    const k = key(date, categoryId);
    setError(null);
    setDoneKey(k, value);
    markPending(k, true);
    try {
      await api.setCheckIn(date, categoryId, value);
    } catch (e) {
      // Put the box back the way it was and say why.
      setDoneKey(k, !value);
      setError(`Couldn't save that change. ${(e as Error).message}`);
    } finally {
      markPending(k, false);
    }
  }

  async function saveSteps(date: string, categoryId: string, steps: number | null) {
    const k = key(date, categoryId);
    const before = values.get(k);
    const wasDone = done.has(k);
    setError(null);
    setValues((m) => {
      const next = new Map(m);
      if (steps === null) next.delete(k);
      else next.set(k, steps);
      return next;
    });
    setDoneKey(k, (steps ?? 0) > 0);
    markPending(k, true);
    try {
      await api.setSteps(date, categoryId, steps);
    } catch (e) {
      setValues((m) => {
        const next = new Map(m);
        if (before === undefined) next.delete(k);
        else next.set(k, before);
        return next;
      });
      setDoneKey(k, wasDone);
      setError(`Couldn't save your steps. ${(e as Error).message}`);
      throw e;
    } finally {
      markPending(k, false);
    }
  }

  const today = todayISO();
  const total = categories?.length ?? 0;
  const doneToday = doneCount(today);

  return (
    <div className="tracker">
      <div className="hello">
        <p className="hello-line">
          {greeting()}
          {user ? `, ${user.name}` : ""}! <span aria-hidden="true">🌼</span>
        </p>
        {total > 0 && (
          <p className="hello-sub">
            Today: {doneToday} of {total} done
            <span aria-hidden="true"> {doneToday >= total ? "🎉" : doneToday > 0 ? "🔥" : "🌱"}</span>
          </p>
        )}
      </div>
      <div role="alert" className="error" hidden={!error}>
        {error}
      </div>
      <Calendar
        month={month}
        selected={selected}
        onSelect={setSelected}
        onMonthChange={setMonth}
        doneCount={doneCount}
        categories={categories ?? []}
        isDone={isDone}
        valueOf={valueOf}
        pending={pending}
        onToggle={toggle}
        onStepsPress={(date) => {
          setSelected(date);
          setFocusSteps((n) => n + 1);
          panel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }}
      />
      <div ref={panel} className="day-panel-wrap">
        {categories === null ? (
          <p className="day-panel" role="status">
            Loading your checklist…
          </p>
        ) : (
          <DayChecklist
            date={selected}
            categories={categories}
            isDone={(id) => isDone(selected, id)}
            valueOf={(id) => valueOf(selected, id)}
            onToggle={(id, v) => toggle(selected, id, v)}
            onSaveSteps={(id, n) => saveSteps(selected, id, n)}
            isPending={(id) => pending.has(key(selected, id))}
            focusSteps={focusSteps}
          />
        )}
      </div>
    </div>
  );
}
