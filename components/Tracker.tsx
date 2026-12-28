"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calendar, DayPulse, initial, personHue } from "./Calendar";
import { DayChecklist } from "./DayChecklist";
import { ActivityDashboard } from "./ActivityDashboard";
import { Onboarding } from "./Onboarding";
import { api } from "@/lib/api";
import type { Category, CheckIn, Finisher, User } from "@/lib/store/types";
import { loadWithCache, writeCached } from "@/lib/localCache";
import { Month, monthGrid, monthOf, todayISO } from "@/lib/dates";
import { greeting } from "@/lib/fun";
import { useCurrentUser } from "@/lib/session";
import { useWeights } from "@/lib/useWeights";
import { WEIGHT_ROW_ID } from "@/lib/weight";
import { isDemo } from "@/lib/demo";

const key = (date: string, categoryId: string) => `${date}|${categoryId}`;

export function Tracker() {
  const [selected, setSelected] = useState(todayISO);
  const [month, setMonth] = useState<Month>(() => monthOf(todayISO()));
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  // Numbers saved for a day, such as the step count from Apple Health, keyed like done.
  const [values, setValues] = useState<Map<string, number>>(new Map());
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  // The last tick or untick, so that day's calendar square can react to it.
  const [pulse, setPulse] = useState<DayPulse | null>(null);
  const [others, setOthers] = useState<Map<string, Finisher[]>>(new Map());
  const [following, setFollowing] = useState<User[] | null>(null);
  const user = useCurrentUser();
  // The demo shows its dashboard (totals, quick log, friends) in place of the calendar, always on today.
  const [goalsView, setGoalsView] = useState(false);
  // Bumped by a tick or a log, so the dashboard's numbers and the month's check-ins load again.
  const [changes, setChanges] = useState(0);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!isDemo()) return;
    setGoalsView(true);
    setSelected(todayISO());
    setMonth(monthOf(todayISO()));
  }, []);
  // The Weight item is done on days with a saved weight. Only whether it's done is used here.
  const { entries: weights } = useWeights();
  const weightDays = useMemo(() => new Set(weights?.map((w) => w.date)), [weights]);

  // Each list shows this device's last copy at once, then the Sheet's fresh one.
  useEffect(
    () =>
      loadWithCache("categories", api.categories, (cs) => setCategories(cs), (e, hadCopy) => !hadCopy && setError(e.message)),
    [],
  );
  useEffect(() => loadWithCache("watching", api.watching, (us) => setFollowing(us), (_, hadCopy) => !hadCopy && setFollowing([])), []);

  // Boxes ticked or unticked on this page. A load that began before a tick mustn't undo it.
  const touched = useRef(new Set<string>());
  // The month whose check-ins came fresh from the Sheet, so its copy on this device can be kept up to date.
  const [freshRange, setFreshRange] = useState<{ from: string; to: string } | null>(null);

  // Load check-ins for every day shown in the visible month grid.
  useEffect(() => {
    const days = monthGrid(month).flat();
    const from = days[0];
    const to = days[days.length - 1];
    const outside = (k: string) => k.slice(0, 10) < from || k.slice(0, 10) > to;
    setFreshRange(null);
    return loadWithCache(
      `checkins:${from}:${to}`,
      () => api.checkIns(from, to),
      (rows, fresh) => {
        setDone((prev) => {
          const next = new Set([...prev].filter(outside));
          rows.filter((r) => r.done).forEach((r) => next.add(key(r.date, r.categoryId)));
          touched.current.forEach((k) => {
            if (outside(k)) return;
            if (prev.has(k)) next.add(k);
            else next.delete(k);
          });
          return next;
        });
        setValues((prev) => {
          const next = new Map([...prev].filter(([k]) => outside(k)));
          rows.forEach((r) => typeof r.value === "number" && next.set(key(r.date, r.categoryId), r.value));
          return next;
        });
        if (fresh) setFreshRange({ from, to });
      },
      (e) => setError(e.message),
    );
  }, [month, reload]);

  // Keep this device's copy of the month in step with ticks made here.
  useEffect(() => {
    if (!freshRange) return;
    const { from, to } = freshRange;
    const inRange = (k: string) => k.slice(0, 10) >= from && k.slice(0, 10) <= to;
    const rows: CheckIn[] = [];
    done.forEach((k) => {
      if (!inRange(k)) return;
      const v = values.get(k);
      rows.push({ date: k.slice(0, 10), categoryId: k.slice(11), done: true, updatedAt: "", ...(v === undefined ? {} : { value: v }) });
    });
    values.forEach((v, k) => {
      if (inRange(k) && !done.has(k)) rows.push({ date: k.slice(0, 10), categoryId: k.slice(11), done: false, value: v, updatedAt: "" });
    });
    writeCached(`checkins:${from}:${to}`, rows);
  }, [done, values, freshRange]);

  // Other people's finished days for the visible month: names only. Loaded on its own so the
  // person's own ticks never wait for it, and a failure just leaves the marks off.
  useEffect(() => {
    const days = monthGrid(month).flat();
    return loadWithCache(
      `others:${days[0]}:${days[days.length - 1]}`,
      () => api.othersFinished(days[0], days[days.length - 1]),
      (list) => {
        const byDate = new Map<string, Finisher[]>();
        [...list]
          .sort((a, b) => a.name.localeCompare(b.name))
          .forEach((f) => byDate.set(f.date, [...(byDate.get(f.date) ?? []), f]));
        setOthers(byDate);
      },
      () => {},
    );
  }, [month]);

  const othersOn = useCallback((date: string) => others.get(date) ?? [], [others]);

  // Only items that count toward the day decide the "x of y" and the star.
  const activeIds = useMemo(() => new Set(categories?.filter((c) => c.counts).map((c) => c.id)), [categories]);

  const isDone = useCallback(
    (date: string, id: string) => (id === WEIGHT_ROW_ID ? weightDays.has(date) : done.has(key(date, id))),
    [done, weightDays],
  );

  const doneCount = useCallback(
    (date: string) => {
      let n = 0;
      activeIds.forEach((id) => isDone(date, id) && n++);
      return n;
    },
    [isDone, activeIds],
  );

  /** Lets that day's calendar square react to a tick, an untick or a logged weight. */
  function pulseDay(date: string, categoryId: string, value: boolean) {
    const counts = activeIds.has(categoryId);
    const before = doneCount(date);
    const after = counts ? before + (value ? 1 : -1) : before;
    setPulse((p) => ({
      date,
      up: value,
      counts,
      completed: counts && value && total > 0 && after >= total,
      n: (p?.n ?? 0) + 1,
    }));
  }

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
    touched.current.add(k);
    setDoneKey(k, value);
    pulseDay(date, categoryId, value);
    markPending(k, true);
    try {
      await api.setCheckIn(date, categoryId, value);
      setChanges((n) => n + 1);
    } catch (e) {
      // Put the box back the way it was and say why.
      setDoneKey(k, !value);
      setError(`Couldn't save that change. ${(e as Error).message}`);
    } finally {
      markPending(k, false);
    }
  }

  const today = todayISO();
  const total = activeIds.size;
  const doneToday = doneCount(today);

  return (
    <div className={`tracker${goalsView ? " goals-view" : ""}`}>
      <h1 className="visually-hidden">{goalsView ? "Your dashboard" : "Your calendar"}</h1>
      <div className="hello">
        <p className="hello-line">
          {greeting()}
          {user ? `, ${user.name}` : ""}! <span aria-hidden="true">🌼</span>
        </p>
        {total > 0 && !goalsView && (
          <p className="hello-sub">
            Today: {doneToday} of {total} done
            <span aria-hidden="true"> {doneToday >= total ? "🎉" : doneToday > 0 ? "🔥" : "🌱"}</span>
          </p>
        )}
        {following !== null && (
          <Link href="/people/" className="people-link">
            {following.length === 0 ? (
              <>
                <span aria-hidden="true">＋ </span>Add a person
              </>
            ) : (
              <>
                <span className="people-faces" aria-hidden="true">
                  {following.slice(0, 3).map((u) => (
                    <span key={u.id} className="person-face" style={{ ["--hue" as string]: personHue(u.id) }}>
                      {initial(u.name)}
                    </span>
                  ))}
                </span>
                Following{" "}
                {following.length <= 2 ? following.map((u) => u.name).join(" and ") : `${following.length} people`}
              </>
            )}
          </Link>
        )}
      </div>
      <div role="alert" className="error" hidden={!error}>
        {error}
      </div>
      {goalsView ? (
        categories !== null &&
        (categories.length === 0 ? (
          <Onboarding onDone={setCategories} />
        ) : (
          <ActivityDashboard
            today={today}
            categories={categories}
            onItemsChanged={() => api.categories().then(setCategories, () => {})}
            userName={user?.name ?? ""}
            refreshKey={changes}
            onLogged={() => setReload((n) => n + 1)}
          />
        ))
      ) : (
        <Calendar
          month={month}
          selected={selected}
          onSelect={setSelected}
          onMonthChange={setMonth}
          doneCount={doneCount}
          total={total}
          pulse={pulse}
          others={othersOn}
        />
      )}
      <div className="day-panel-wrap" hidden={goalsView && categories?.length === 0}>
        {categories === null ? (
          <p className="day-panel" role="status">
            Loading your checklist…
          </p>
        ) : (
          <DayChecklist
            date={selected}
            categories={categories}
            isDone={(id) => isDone(selected, id)}
            valueOf={(id) => values.get(key(selected, id))}
            onToggle={(id, v) => toggle(selected, id, v)}
            isPending={(id) => pending.has(key(selected, id))}
            onWeightLogged={() => {
              pulseDay(selected, WEIGHT_ROW_ID, true);
              setChanges((n) => n + 1);
            }}
          />
        )}
      </div>
    </div>
  );
}
