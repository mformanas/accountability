"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const user = useCurrentUser();

  useEffect(() => {
    api.categories().then(setCategories, (e: Error) => setError(e.message));
  }, []);

  // Load check-ins for every day shown in the visible month grid.
  useEffect(() => {
    const days = monthGrid(month).flat();
    const from = days[0];
    const to = days[days.length - 1];
    let cancelled = false;
    api.checkIns(from, to).then(
      (rows) => {
        if (cancelled) return;
        setDone((prev) => {
          const next = new Set([...prev].filter((k) => k.slice(0, 10) < from || k.slice(0, 10) > to));
          rows.filter((r) => r.done).forEach((r) => next.add(key(r.date, r.categoryId)));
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

  async function toggle(categoryId: string, value: boolean) {
    const k = key(selected, categoryId);
    const date = selected;
    setError(null);
    setDone((prev) => {
      const next = new Set(prev);
      if (value) next.add(k);
      else next.delete(k);
      return next;
    });
    setPending((p) => new Set(p).add(categoryId));
    try {
      await api.setCheckIn(date, categoryId, value);
    } catch (e) {
      // Put the box back the way it was and say why.
      setDone((prev) => {
        const next = new Set(prev);
        if (value) next.delete(k);
        else next.add(k);
        return next;
      });
      setError(`Couldn't save that change. ${(e as Error).message}`);
    } finally {
      setPending((p) => {
        const next = new Set(p);
        next.delete(categoryId);
        return next;
      });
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
        total={categories?.length ?? 0}
      />
      {categories === null ? (
        <p className="day-panel" role="status">
          Loading your checklist…
        </p>
      ) : (
        <DayChecklist
          date={selected}
          categories={categories}
          isDone={(id) => done.has(key(selected, id))}
          onToggle={toggle}
          pending={pending}
        />
      )}
    </div>
  );
}
