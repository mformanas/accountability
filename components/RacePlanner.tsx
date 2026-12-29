"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildPlan,
  defaultSettings,
  isoToday,
  LEVELS,
  loadRacePlan,
  minDays,
  mondayOf,
  RACE_ORDER,
  RACES,
  saveRacePlan,
  sessionLine,
  SPORT_LABEL,
  unitOf,
  type PlanDay,
  type RacePlanStore,
  type RaceSettings,
  type Session,
  type Sport,
} from "@/lib/racePlan";
import { addDays, toISO, formatLong, fromISO, monthOf, shiftMonth, formatMonth, type Month } from "@/lib/dates";
import { InkLoader } from "@/components/InkLoader";
import styles from "./RacePlanner.module.css";

const SPORTS: Sport[] = ["run", "bike", "swim", "brick", "strength", "rest", "race"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const short = (iso: string) => fromISO(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** Weeks (Monday first) covering the whole month. */
function monthWeeks({ year, month }: Month): string[][] {
  const first = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const last = toISO(new Date(year, month + 1, 0));
  const weeks: string[][] = [];
  for (let mon = mondayOf(first); mon <= last; mon = addDays(mon, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(mon, i)));
  return weeks;
}

/** Race training: pick a race, a date and a few conditions; the calendar below updates as you change them. */
export function RacePlanner() {
  const [store, setStore] = useState<RacePlanStore | null>(null);
  const [status, setStatus] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState<Month>(monthOf(isoToday()));
  const [picked, setPicked] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    loadRacePlan().then(
      (s) => {
        setStore(s);
        if (s.settings) setMonth(monthOf(s.settings.start > isoToday() ? s.settings.start : isoToday()));
      },
      () => setStore({ settings: null, edits: {} }),
    );
  }, []);

  // Save a moment after the last change, so typing doesn't send a save per key.
  useEffect(() => {
    if (!store) return;
    if (!loaded.current) {
      loaded.current = true;
      return;
    }
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setStatus("Saving…");
    saveTimer.current = setTimeout(() => {
      saveRacePlan(store).then(
        () => {
          setStatus("Saved");
          setError(null);
        },
        (e) => {
          setStatus("");
          setError((e as Error).message);
        },
      );
    }, 900);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [store]);

  const plan = useMemo(() => (store?.settings ? buildPlan(store.settings, store.edits) : null), [store]);

  if (!store) return <InkLoader label="Loading your race plan" />;

  const s = store.settings;
  const set = (patch: Partial<RaceSettings>) =>
    setStore((st) => {
      if (!st?.settings) return st;
      const next = { ...st.settings, ...patch };
      next.days = Math.min(6, Math.max(minDays(next.kind), next.days));
      return { ...st, settings: next };
    });
  const setEdit = (date: string, sessions: Session[] | null) =>
    setStore((st) => {
      if (!st) return st;
      const edits = { ...st.edits };
      if (sessions) edits[date] = sessions;
      else delete edits[date];
      return { ...st, edits };
    });
  const editCount = Object.keys(store.edits).length;

  if (!s)
    return (
      <section className={styles.panel} aria-labelledby="race-title">
        <h2 id="race-title" className={styles.title}>
          Race training
        </h2>
        <p className={styles.note}>Pick a race and its date, and a day-by-day training calendar is built for you. You can change any day by hand.</p>
        <button
          type="button"
          className={`primary-button ${styles.start}`}
          onClick={() => {
            const d = defaultSettings();
            setStore((st) => ({ edits: st?.edits ?? {}, settings: d }));
            setMonth(monthOf(d.start));
          }}
        >
          Plan a race
        </button>
      </section>
    );

  const race = RACES[s.kind];
  const today = isoToday();
  const pickedDay: PlanDay | undefined = picked ? plan?.days.get(picked) ?? { date: picked, sessions: [], generated: [], phase: "Base", edited: false } : undefined;

  return (
    <section className={styles.panel} aria-labelledby="race-title">
      <h2 id="race-title" className={styles.title}>
        Race training
      </h2>

      <div className={styles.inputs}>
        <label>
          <span>Training for</span>
          <select value={s.kind} onChange={(e) => set({ kind: e.target.value as RaceSettings["kind"] })}>
            {RACE_ORDER.map((k) => (
              <option key={k} value={k}>
                {RACES[k].label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Race name</span>
          <input type="text" value={s.name} placeholder="Optional" maxLength={60} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label>
          <span>Race day</span>
          <input type="date" value={s.date} min={today} onChange={(e) => e.target.value && set({ date: e.target.value })} />
        </label>
        <label>
          <span>Plan starts</span>
          <input type="date" value={s.start} max={s.date} onChange={(e) => e.target.value && set({ start: e.target.value })} />
        </label>
        <label>
          <span>Days a week</span>
          <select value={s.days} onChange={(e) => set({ days: Number(e.target.value) })}>
            {[3, 4, 5, 6]
              .filter((n) => n >= minDays(s.kind))
              .map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
          </select>
        </label>
        <label>
          <span>Level</span>
          <select value={s.level} onChange={(e) => set({ level: e.target.value as RaceSettings["level"] })}>
            {LEVELS.map((l) => (
              <option key={l.key} value={l.key}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Goal</span>
          <select value={s.goal} onChange={(e) => set({ goal: e.target.value as RaceSettings["goal"] })}>
            <option value="finish">Finish feeling good</option>
            <option value="time">Chase a time</option>
          </select>
        </label>
        <label>
          <span>Long day</span>
          <select value={s.longDay} onChange={(e) => set({ longDay: Number(e.target.value) === 5 ? 5 : 6 })}>
            <option value={5}>Saturday</option>
            <option value={6}>Sunday</option>
          </select>
        </label>
      </div>

      {plan && (
        <div className={styles.summary}>
          <p className={styles.headline}>
            {s.name.trim() || race.label} · {formatLong(s.date)} · {plan.weeks} {plan.weeks === 1 ? "week" : "weeks"} of training
          </p>
          <ul className={styles.phases}>
            {plan.phases.map((p) => (
              <li key={p.from} data-phase={p.phase}>
                <b>{p.phase}</b> {short(p.from)} to {short(p.to)}
              </li>
            ))}
          </ul>
          {plan.warning && (
            <p className={styles.warning} role="note">
              {plan.warning}
            </p>
          )}
        </div>
      )}

      <div className={styles.calHead}>
        <button type="button" className="icon-button" aria-label="Previous month" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
          ‹
        </button>
        <h3>{formatMonth(month)}</h3>
        <button type="button" className="icon-button" aria-label="Next month" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
          ›
        </button>
        <button type="button" className="text-button" onClick={() => setMonth(monthOf(s.date))}>
          Race month
        </button>
      </div>

      <div className={styles.cal} role="grid" aria-label={`Training plan, ${formatMonth(month)}`}>
        {WEEKDAYS.map((w) => (
          <div key={w} className={styles.dow} role="columnheader">
            {w}
          </div>
        ))}
        {monthWeeks(month).flat().map((date) => {
          const day = plan?.days.get(date);
          const inMonth = fromISO(date).getMonth() === month.month;
          const training = day?.sessions.filter((x) => x.sport !== "rest") ?? [];
          return (
            <button
              key={date}
              type="button"
              role="gridcell"
              className={styles.cell}
              data-out={!inMonth || undefined}
              data-today={date === today || undefined}
              data-race={date === s.date || undefined}
              data-picked={date === picked || undefined}
              data-phase={day?.phase}
              aria-label={`${formatLong(date)}: ${day ? day.sessions.map(sessionLine).join("; ") || "nothing planned" : "no plan"}${day?.edited ? ", edited" : ""}`}
              onClick={() => setPicked((p) => (p === date ? null : date))}
            >
              <span className={styles.num}>
                {fromISO(date).getDate()}
                {day?.edited && <i className={styles.editedMark} aria-hidden="true" />}
              </span>
              {training.map((x, i) => (
                <span key={i} className={styles.chip} data-sport={x.sport}>
                  {chipText(x)}
                </span>
              ))}
              {day && !training.length && <span className={styles.rest}>{day.sessions[0]?.title ?? "Rest"}</span>}
            </button>
          );
        })}
      </div>

      {pickedDay && (
        <DayEditor
          key={pickedDay.date}
          day={pickedDay}
          onSave={(list) => setEdit(pickedDay.date, list)}
          onReset={() => setEdit(pickedDay.date, null)}
          onMove={(to) => {
            setStore((st) => {
              if (!st) return st;
              const edits = { ...st.edits };
              const target = plan?.days.get(to);
              edits[to] = [...(target?.sessions.filter((x) => x.sport !== "rest") ?? []), ...pickedDay.sessions.filter((x) => x.sport !== "rest")];
              edits[pickedDay.date] = [{ sport: "rest", title: "Rest" }];
              return { ...st, edits };
            });
            setPicked(to);
            setMonth(monthOf(to));
          }}
          onClose={() => setPicked(null)}
        />
      )}

      <p className={styles.note}>
        Tap a day to change it. Days you change keep your version when you change the race or settings above; reset a day to go back to the plan.
      </p>

      <div className={styles.actions}>
        <span role="status" className="quick-note">
          {status}
        </span>
        {error && (
          <span role="alert" className="error">
            {error}
          </span>
        )}
        {editCount > 0 && (
          <button type="button" className="text-button" onClick={() => setStore((st) => (st ? { ...st, edits: {} } : st))}>
            Reset {editCount} edited {editCount === 1 ? "day" : "days"}
          </button>
        )}
        <button
          type="button"
          className="text-button"
          onClick={() => {
            if (!confirmRemove) return setConfirmRemove(true);
            setConfirmRemove(false);
            setPicked(null);
            setStore({ settings: null, edits: {} });
          }}
          onBlur={() => setConfirmRemove(false)}
        >
          {confirmRemove ? "Tap again to remove the race" : "Remove race"}
        </button>
      </div>
    </section>
  );
}

function chipText(x: Session) {
  const t = x.title;
  const n = x.distance ? ` ${x.distance.toLocaleString("en-US")} ${unitOf(x.sport)}` : x.minutes ? ` ${x.minutes} min` : "";
  return `${t}${n}`;
}

function DayEditor({
  day,
  onSave,
  onReset,
  onMove,
  onClose,
}: {
  day: PlanDay;
  onSave: (list: Session[]) => void;
  onReset: () => void;
  onMove: (to: string) => void;
  onClose: () => void;
}) {
  const [list, setList] = useState<Session[]>(day.sessions.filter((x) => x.sport !== "rest"));
  const [moveTo, setMoveTo] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  const commit = (next: Session[]) => {
    setList(next);
    onSave(next.length ? next : [{ sport: "rest", title: "Rest" }]);
  };
  const update = (i: number, patch: Partial<Session>) => commit(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <div ref={box} className={styles.editor} aria-label={`Edit ${formatLong(day.date)}`} role="group">
      <div className={styles.editorHead}>
        <h3>
          {formatLong(day.date)}
          {day.edited && <span className={styles.editedTag}>Edited</span>}
        </h3>
        <button type="button" className="text-button" onClick={onClose}>
          Done
        </button>
      </div>
      {!list.length && <p className={styles.note}>Rest day. Add a session to train this day.</p>}
      {list.map((x, i) => (
        <div key={i} className={styles.session} data-sport={x.sport}>
          <label>
            <span>Type</span>
            <select
              value={x.sport}
              onChange={(e) => {
                const sport = e.target.value as Sport;
                // A new unit (miles vs yards) makes the old number wrong, so it is cleared.
                update(i, unitOf(sport) === unitOf(x.sport) ? { sport } : { sport, distance: undefined });
              }}
            >
              {SPORTS.filter((sp) => sp !== "rest").map((sp) => (
                <option key={sp} value={sp}>
                  {SPORT_LABEL[sp]}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.wide}>
            <span>Workout</span>
            <input type="text" value={x.title} maxLength={80} onChange={(e) => update(i, { title: e.target.value })} />
          </label>
          {unitOf(x.sport) && (
            <label>
              <span>Distance ({unitOf(x.sport)})</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step={x.sport === "swim" ? "50" : "0.5"}
                value={x.distance ?? ""}
                onChange={(e) => update(i, { distance: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })}
              />
            </label>
          )}
          <label>
            <span>Minutes</span>
            <input
              type="number"
              inputMode="numeric"
              min="0"
              step="5"
              value={x.minutes ?? ""}
              onChange={(e) => update(i, { minutes: Number(e.target.value) > 0 ? Math.round(Number(e.target.value)) : undefined })}
            />
          </label>
          <label className={styles.full}>
            <span>Notes</span>
            <input type="text" value={x.note ?? ""} maxLength={300} onChange={(e) => update(i, { note: e.target.value || undefined })} />
          </label>
          <button type="button" className="text-button" onClick={() => commit(list.filter((_, j) => j !== i))}>
            Delete session
          </button>
        </div>
      ))}
      <div className={styles.editorActions}>
        <button type="button" className="text-button" onClick={() => commit([...list, { sport: "run", title: "Easy run", distance: 3 }])}>
          Add session
        </button>
        {list.length > 0 && (
          <span className={styles.move}>
            <label>
              <span>Move to</span>
              <input type="date" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} />
            </label>
            <button type="button" className="text-button" disabled={!moveTo || moveTo === day.date} onClick={() => onMove(moveTo)}>
              Move
            </button>
          </span>
        )}
        {day.edited && (
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setList(day.generated.filter((x) => x.sport !== "rest"));
              onReset();
            }}
          >
            Reset to plan
          </button>
        )}
      </div>
      {day.edited && day.generated.length > 0 && (
        <p className={styles.note}>The plan had: {day.generated.map(sessionLine).join("; ")}.</p>
      )}
    </div>
  );
}
