"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { todayISO } from "@/lib/dates";
import { applyLogChange, emitLogChange, LogChange, useLogChanges } from "@/lib/logEvents";
import { lastTimes } from "@/lib/progression";
import { workoutApi } from "@/lib/workoutApi";
import { loadWithCache, writeCached } from "@/lib/localCache";
import {
  cachedTabOrder,
  initialWorkoutTab,
  loadTabOrder,
  sameOrder,
  saveTabOrder,
  tabFromUrl,
} from "@/lib/workoutTab";
import { defaultLogName, FavoriteWorkout, getExercise, getQuickWorkout, WorkoutItem, WorkoutLog } from "@/lib/workouts";
import { FavoriteSetup } from "./FavoriteSetup";
import { CustomMode } from "./CustomMode";
import { Player } from "./Player";
import { StatsTab } from "./StatsTab";
import { Tabs } from "./Tabs";
import { FinishInput, TodayLogged } from "./TodayLogged";

type Running = {
  name: string;
  items: WorkoutItem[];
  restSeconds?: number;
  warmup?: string[];
  step?: number;
  /** Set when started from a favorite: finishing saves the numbers used back to it. */
  favId?: string;
  /** When it was started (ms since 1970), for the total time. */
  startedAt?: number;
};

/** Marks the browser history entry added while a workout is open, so the phone's back gesture returns here. */
const PLAYER_STATE = "workoutPlayer";
const inPlayerEntry = () => typeof window !== "undefined" && Boolean(window.history.state?.[PLAYER_STATE]);
/** Same for the "today's numbers" screen shown before a favorite starts. */
const SETUP_STATE = "workoutSetup";
const inSetupEntry = () => typeof window !== "undefined" && Boolean(window.history.state?.[SETUP_STATE]);

function pausedAt(r: Running) {
  if (r.step === undefined || r.step < 0) return r.warmup?.length ? "the warm-up" : "the start";
  return `exercise ${r.step + 1} of ${r.items.length}`;
}

/** Starred guided routines keep the name they had when starred; show the routine's current name instead. */
const withCurrentName = (f: FavoriteWorkout) =>
  f.source === "quick" ? { ...f, name: getQuickWorkout(f.quickId ?? "")?.name ?? f.name } : f;

type FavNotice = {
  fav: FavoriteWorkout;
  /** Where the card sat, so Undo or a failed save puts it back in the same place. */
  index: number;
  state: "removing" | "removed" | "failed" | "restoring" | "restored" | "undoFailed";
  message?: string;
};

const insertAt = <T,>(list: T[], item: T, index: number) => [...list.slice(0, index), item, ...list.slice(index)];

function noticeText(n: FavNotice) {
  const name = n.fav.name;
  switch (n.state) {
    case "removing":
      return `Removed ${name}. Saving…`;
    case "removed":
      return `Removed ${name}.`;
    case "failed":
      return `Couldn't remove ${name}, so it's back in your list. ${n.message ?? ""}`.trim();
    case "restoring":
      return `Bringing back ${name}…`;
    case "restored":
      return `${name} is back in your favorites.`;
    case "undoFailed":
      return `Couldn't bring back ${name}. ${n.message ?? ""}`.trim();
  }
}

const defaultName = defaultLogName;

/** A starred guided routine uses the routine's numbers until you save your own. */
const hasOwnItems = (f: FavoriteWorkout) => f.source === "custom" || f.items.length > 0;
const itemsOf = (f: FavoriteWorkout) => (hasOwnItems(f) ? f.items : getQuickWorkout(f.quickId ?? "")?.items ?? []);

export function WorkoutPanel({ categoryId, onLogged }: { categoryId: string; onLogged?: () => void }) {
  // Opens on the tab named in the address, else the first tab in the person's order.
  const [tab, setTab] = useState(initialWorkoutTab);
  const tabPicked = useRef(false);
  const pickTab = useCallback((id: string) => {
    tabPicked.current = true;
    setTab(id);
  }, []);
  // The person's tab order: this device's copy at once, then the one saved in the Sheet.
  const [tabOrder, setTabOrder] = useState<string[]>(cachedTabOrder);
  const orderMoved = useRef(false);
  useEffect(
    () =>
      loadTabOrder((order) => {
        // A drag made while the Sheet was being read wins over what the read brought back.
        if (orderMoved.current) return;
        setTabOrder((prev) => (sameOrder(prev, order) ? prev : order));
        // Open on the saved first tab, unless the address named a tab or one was already picked.
        if (!tabPicked.current && !tabFromUrl()) setTab(order[0]);
      }),
    [],
  );
  const reorderTabs = useCallback((order: string[]) => {
    orderMoved.current = true;
    setTabOrder(order);
    saveTabOrder(order).catch(() => setError("Couldn't save the new tab order to your Sheet. It's kept on this device."));
  }, []);
  const [favorites, setFavorites] = useState<FavoriteWorkout[]>([]);
  // Recent logs, newest first: they give "last time" and the quick history for each exercise.
  const [recent, setRecent] = useState<WorkoutLog[] | null>(null);
  const [setupFav, setSetupFav] = useState<FavoriteWorkout | null>(null);
  const setupRef = useRef<FavoriteWorkout | null>(null);
  setupRef.current = setupFav;
  const [running, setRunning] = useState<Running | null>(null);
  // A started workout can sit paused on the home view; `playing` says whether its player is showing.
  const [playing, setPlaying] = useState(false);
  const resumeButton = useRef<HTMLButtonElement>(null);
  // The workout being built on the Workouts tab.
  const [draft, setDraft] = useState<WorkoutItem[]>([]);
  const [draftName, setDraftName] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [favNotice, setFavNotice] = useState<FavNotice | null>(null);
  const [favFocus, setFavFocus] = useState<string | null>(null);
  const pendingRemovals = useRef(new Map<string, Promise<void>>());

  // Favorites and recent logs show this device's last copy at once, then the Sheet's lists. A list
  // changed here in the meantime keeps its change (the Sheet's read may have begun before it).
  const loadedFavs = useRef<FavoriteWorkout[] | null>(null);
  const loadedRecent = useRef<WorkoutLog[] | null>(null);
  useEffect(() => {
    const stopFavs = loadWithCache(
      "favorites",
      workoutApi.favorites,
      (fs) => {
        const list = fs.map(withCurrentName);
        const before = loadedFavs.current;
        loadedFavs.current = list;
        setFavorites((prev) => (before === null || prev === before ? list : prev));
      },
      (e, hadCopy) => !hadCopy && setError(e.message),
    );
    const stopRecent = loadWithCache(
      "recentLogs",
      () => workoutApi.logs(100),
      (ls) => {
        const before = loadedRecent.current;
        loadedRecent.current = ls;
        setRecent((prev) => (before === null || prev === before ? ls : prev));
      },
      (e, hadCopy) => !hadCopy && setError(e.message),
    );
    return () => {
      stopFavs();
      stopRecent();
    };
  }, []);
  // Keep this device's copies in step with changes made here.
  useEffect(() => {
    if (loadedFavs.current) writeCached("favorites", favorites);
  }, [favorites]);
  useEffect(() => {
    if (loadedRecent.current && recent) writeCached("recentLogs", recent);
  }, [recent]);

  const last = useMemo(() => (recent ? lastTimes(recent) : null), [recent]);

  // A log removed (or brought back) on the Stats tab: "last time" and the history follow.
  useLogChanges(useCallback((c: LogChange) => setRecent((ls) => (ls || c.type === "restored" ? applyLogChange(ls ?? [], c) : ls)), []));

  // Exercises logged one at a time go into the open workout (even one started before midnight). Writes run one after another, each reading the
  // latest copy of the logs, so quick taps can't overwrite each other.
  const recentRef = useRef<WorkoutLog[] | null>(null);
  recentRef.current = recent;
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const enqueue = <T,>(fn: () => Promise<T>): Promise<T> => {
    const p = queue.current.then(fn);
    queue.current = p.catch(() => {});
    return p;
  };
  /** Applies a change here at once (for the next queued write) and on every list on the page. */
  const change = (c: LogChange) => {
    if (recentRef.current || c.type === "restored") recentRef.current = applyLogChange(recentRef.current ?? [], c);
    emitLogChange(c);
  };
  const findLog = (id: string) => recentRef.current?.find((l) => l.id === id);

  /** Starts a new workout for today (one at a time: the one in progress has to be finished first). */
  const startWorkout = (name = "") =>
    enqueue(async () => {
      const today = todayISO();
      if (recentRef.current?.some((l) => l.open)) throw new Error("Finish the workout in progress first.");
      const saved = await workoutApi.startWorkout({
        date: today,
        name: name.trim() || "Workout",
        items: [],
        startedAt: new Date().toISOString(),
        categoryId,
      });
      change({ type: "restored", log: saved });
      return saved;
    });

  /** Takes away a workout that was started but has nothing in it. */
  const cancelWorkout = (log: WorkoutLog) =>
    enqueue(async () => {
      const cur = findLog(log.id);
      if (!cur) return;
      if (cur.items.length) throw new Error("This workout has exercises in it now. Finish it, or remove them first.");
      const { unticked } = await workoutApi.removeLog(cur, categoryId);
      change({ type: "removed", log: cur });
      if (unticked) change({ type: "tick", date: cur.date, done: false });
    });

  /** Logs these exercises into the workout in progress (kept on the day it started). Exercises only go into a workout. */
  const logExercises = (items: WorkoutItem[]) =>
    enqueue(async () => {
      const target = recentRef.current?.find((l) => l.open);
      if (!target) throw new Error("Start a workout first, then add exercises to it.");
      const saved = await workoutApi.saveWorkout(target, {
        name: target.name,
        items: [...target.items, ...items],
        minutes: target.minutes ?? null,
        open: true,
      });
      change({ type: "changed", log: saved });
      // A started workout ticks the day with its first exercise.
      if (target.items.length === 0) {
        await workoutApi.setTick(target.date, categoryId, true);
        change({ type: "tick", date: target.date, done: true });
        onLogged?.();
      }
      const ids = new Set(items.map((i) => i.exerciseId));
      setDraft((d) => d.filter((x) => !ids.has(x.exerciseId)));
      return { saved, intoWorkout: true };
    });

  /** Where this exercise sits in the latest copy of the log: the same entry, or one with the same numbers. */
  const indexIn = (log: WorkoutLog, item: WorkoutItem) => {
    const at = log.items.indexOf(item);
    if (at >= 0) return at;
    const text = JSON.stringify(item);
    return log.items.findIndex((x) => JSON.stringify(x) === text);
  };

  const changeLoggedItem = (log: WorkoutLog, item: WorkoutItem, next: WorkoutItem) =>
    enqueue(async () => {
      const cur = findLog(log.id);
      if (!cur) throw new Error("That workout was removed in Stats.");
      const at = indexIn(cur, item);
      if (at < 0) throw new Error("That exercise changed or was removed meanwhile. Try again.");
      const saved = await workoutApi.saveWorkout(cur, {
        name: cur.name,
        items: cur.items.map((x, j) => (j === at ? next : x)),
        minutes: cur.minutes ?? null,
        open: !!cur.open,
      });
      change({ type: "changed", log: saved });
    });

  /**
   * Takes one exercise out of a logged workout; the last one out removes a finished workout (a workout in progress
   * stays, empty). Returns an undo.
   */
  const removeLoggedItem = (log: WorkoutLog, item: WorkoutItem) =>
    enqueue(async (): Promise<() => Promise<void>> => {
      const cur = findLog(log.id);
      if (!cur) throw new Error("That workout was removed in Stats.");
      const at = indexIn(cur, item);
      if (at < 0) throw new Error("That exercise was already removed.");
      if (cur.items.length === 1 && cur.open) {
        const saved = await workoutApi.saveWorkout(cur, { name: cur.name, items: [], minutes: cur.minutes ?? null, open: true });
        change({ type: "changed", log: saved });
        const { unticked } = await workoutApi.untickIfNothingLeft(cur, categoryId);
        if (unticked) change({ type: "tick", date: cur.date, done: false });
        return () =>
          enqueue(async () => {
            const now = findLog(log.id);
            if (!now) throw new Error("That workout was removed in Stats, so the exercise can't go back.");
            const back = await workoutApi.saveWorkout(now, {
              name: now.name,
              items: [item, ...now.items],
              minutes: now.minutes ?? null,
              open: !!now.open,
            });
            change({ type: "changed", log: back });
            if (unticked) {
              await workoutApi.setTick(now.date, categoryId, true);
              change({ type: "tick", date: now.date, done: true });
            }
          });
      }
      if (cur.items.length === 1) {
        const { unticked } = await workoutApi.removeLog(cur, categoryId);
        change({ type: "removed", log: cur });
        if (unticked) change({ type: "tick", date: cur.date, done: false });
        return () =>
          enqueue(async () => {
            await workoutApi.restoreLog(cur, categoryId, unticked);
            change({ type: "restored", log: cur });
            if (unticked) change({ type: "tick", date: cur.date, done: true });
          });
      }
      const saved = await workoutApi.saveWorkout(cur, {
        name: cur.name,
        items: cur.items.filter((_, j) => j !== at),
        minutes: cur.minutes ?? null,
        open: !!cur.open,
      });
      change({ type: "changed", log: saved });
      return () =>
        enqueue(async () => {
          const now = findLog(log.id);
          if (!now) throw new Error("That workout was removed in Stats, so the exercise can't go back.");
          const back = await workoutApi.saveWorkout(now, {
            name: now.name,
            items: [...now.items.slice(0, at), item, ...now.items.slice(at)],
            minutes: now.minutes ?? null,
            open: !!now.open,
          });
          change({ type: "changed", log: back });
        });
    });

  /**
   * Renames the workout in progress and sets (or, with null, clears) its total time; it stays open. In a reopened
   * workout, a blank time keeps its earlier total plus the time since it was reopened; a typed time replaces both.
   */
  const editOpenWorkout = (log: WorkoutLog, next: { name: string; minutes: number | null }) =>
    enqueue(async () => {
      const cur = findLog(log.id);
      if (!cur) throw new Error("That workout was removed in Stats.");
      const keepCounting = !!cur.reopenedAt && next.minutes === null;
      const saved = await workoutApi.saveWorkout(cur, {
        name: next.name,
        items: cur.items,
        minutes: keepCounting ? cur.minutes ?? null : next.minutes,
        open: true,
        ...(keepCounting ? {} : { reopenedAt: null }),
      });
      change({ type: "changed", log: saved });
    });

  /**
   * Opens a finished workout again to add more exercises: same row, name, day and start time. Its total so far stays
   * in minutes, and finishing again adds the time since now.
   */
  const reopenWorkout = (log: WorkoutLog) =>
    enqueue(async () => {
      if (recentRef.current?.some((l) => l.open)) throw new Error("Finish the workout in progress first.");
      const cur = findLog(log.id);
      if (!cur) throw new Error("That workout was removed in Stats.");
      if (cur.open) return;
      const saved = await workoutApi.saveWorkout(cur, {
        name: cur.name,
        items: cur.items,
        minutes: cur.minutes ?? null,
        open: true,
        reopenedAt: new Date().toISOString(),
      });
      change({ type: "changed", log: saved });
    });

  const finishWorkout = (log: WorkoutLog, input: FinishInput) =>
    enqueue(async () => {
      const cur = findLog(log.id);
      if (!cur) throw new Error("That workout was removed in Stats.");
      const saved = await workoutApi.saveWorkout(cur, { name: input.name, items: cur.items, minutes: input.minutes, open: false });
      change({ type: "changed", log: saved });
      const done = `${saved.name} is saved: ${saved.items.length} ${saved.items.length === 1 ? "exercise" : "exercises"}${
        saved.minutes ? `, ${saved.minutes} min` : ""
      }.`;
      if (!input.favorite) return done;
      try {
        await saveAsFavorite(saved);
        return `${done} It's in your favorites too.`;
      } catch (e) {
        return `${done} It wasn't saved as a favorite: ${(e as Error).message}`;
      }
    });

  async function saveAsFavorite(log: WorkoutLog) {
    const f = await workoutApi.saveCustom(log.name, log.items);
    setFavorites((fs) => [...fs, f]);
  }

  // Today's workouts (and any left open on an earlier day): the open one first, then the finished ones, newest
  // first. Exercises logged outside a workout (from before they always went into one) stay in Stats only.
  const todayLogs = useMemo(() => {
    const today = todayISO();
    const list = (recent ?? []).filter((l) => (l.date === today || l.open) && !l.loose);
    return [...list.filter((l) => l.open), ...list.filter((l) => !l.open)];
  }, [recent]);
  const hasOpenWorkout = todayLogs.some((l) => l.open);

  // The phone's back gesture (or the browser's Back) leaves the player for this page's home, not the calendar.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      setPlaying(Boolean(e.state?.[PLAYER_STATE]));
      if (!e.state?.[SETUP_STATE] && setupRef.current) {
        // Back from the numbers screen: land on that favorite's card.
        setFavFocus(setupRef.current.id);
        setSetupFav(null);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // After going back, land on the Resume button so keyboard and screen reader users know where they are.
  useEffect(() => {
    if (running && !playing) resumeButton.current?.focus();
  }, [running, playing]);

  function openPlayer() {
    if (!inPlayerEntry()) window.history.pushState({ ...window.history.state, [PLAYER_STATE]: true }, "");
    setPlaying(true);
    window.scrollTo(0, 0);
  }

  function start(r: Running) {
    setStatus("");
    setRunning({ ...r, startedAt: r.startedAt ?? Date.now() });
    openPlayer();
  }

  function openSetup(f: FavoriteWorkout) {
    setStatus("");
    setError(null);
    if (!inSetupEntry()) window.history.pushState({ ...window.history.state, [SETUP_STATE]: true }, "");
    setSetupFav(f);
    window.scrollTo(0, 0);
  }

  function leaveSetup() {
    const id = setupFav?.id;
    if (inSetupEntry()) window.history.back(); // popstate closes it and focuses the card
    else {
      setSetupFav(null);
      if (id) setFavFocus(id);
    }
  }

  function startFromSetup(f: FavoriteWorkout, items: WorkoutItem[]) {
    // The player takes the setup screen's place in history, so Back from the player returns to Favorites.
    window.history.replaceState({ ...window.history.state, [SETUP_STATE]: false, [PLAYER_STATE]: true }, "");
    setSetupFav(null);
    const quick = f.quickId ? getQuickWorkout(f.quickId) : undefined;
    start({ name: f.name, items, restSeconds: quick?.restSeconds, warmup: quick?.warmup, favId: f.id });
  }

  async function saveFavoriteItems(id: string, items: WorkoutItem[]) {
    const saved = await workoutApi.updateFavorite(id, items);
    setFavorites((fs) => fs.map((f) => (f.id === id ? { ...f, items: saved } : f)));
  }

  function leavePlayer() {
    // Step back over the entry we added, so history stays tidy; popstate then hides the player.
    if (inPlayerEntry()) window.history.back();
    else setPlaying(false);
  }

  const rememberStep = useCallback((step: number) => setRunning((r) => (r && r.step !== step ? { ...r, step } : r)), []);

  /**
   * Removing a favorite takes a few seconds to reach the Sheet, so the card leaves the list at once and a
   * notice under the list says what's happening, with Undo. If the save fails, the card comes back.
   */
  async function removeFavorite(f: FavoriteWorkout) {
    setError(null);
    setStatus("");
    const index = favorites.findIndex((x) => x.id === f.id);
    if (index < 0) return;
    const rest = favorites.filter((x) => x.id !== f.id);
    setFavorites(rest);
    // Focus goes to the card that slid into this spot, else the one above, else Undo.
    setFavFocus(rest[index]?.id ?? rest[index - 1]?.id ?? "undo");
    setFavNotice({ fav: f, index, state: "removing" });
    const saving = workoutApi.removeFavorite(f.id);
    pendingRemovals.current.set(f.id, saving);
    try {
      await saving;
      setFavNotice((n) => (n?.fav.id === f.id && n.state === "removing" ? { ...n, state: "removed" } : n));
    } catch (e) {
      setFavorites((fs) => (fs.some((x) => x.id === f.id) ? fs : insertAt(fs, f, index)));
      setFavFocus(f.id);
      setFavNotice({ fav: f, index, state: "failed", message: (e as Error).message });
    } finally {
      pendingRemovals.current.delete(f.id);
    }
  }

  async function undoRemove(n: FavNotice) {
    setFavNotice({ ...n, state: "restoring" });
    try {
      await pendingRemovals.current.get(n.fav.id);
    } catch {
      return; // The removal failed, so the card is already back and the notice says so.
    }
    try {
      await workoutApi.restoreFavorite(n.fav);
      setFavorites((fs) => (fs.some((x) => x.id === n.fav.id) ? fs : insertAt(fs, n.fav, n.index)));
      setFavFocus(n.fav.id);
      setFavNotice({ ...n, state: "restored" });
    } catch (e) {
      setFavNotice({ ...n, state: "undoFailed", message: (e as Error).message });
    }
  }

  async function log(date: string, name: string, mode: "quick" | "manual", items: WorkoutItem[], minutes: number | null) {
    const entry = await workoutApi.log({ date, name, mode, items, minutes, categoryId });
    setRecent((ls) => [entry, ...(ls ?? [])]);
    onLogged?.();
  }

  if (running && playing) {
    return (
      <Player
        name={running.name}
        items={running.items}
        restSeconds={running.restSeconds}
        warmup={running.warmup}
        initialStep={running.step}
        onStepChange={rememberStep}
        logs={recent}
        startedAt={running.startedAt}
        onChangeItem={(i, patch) =>
          setRunning((r) => (r ? { ...r, items: r.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) } : r))
        }
        onBack={leavePlayer}
        onFinish={async (minutes) => {
          const r = running;
          // Save the numbers used back to the favorite at the same time, so next time starts from them.
          const [, kept] = await Promise.all([
            log(todayISO(), r.name, "quick", r.items, minutes),
            r.favId
              ? saveFavoriteItems(r.favId, r.items).then(
                  () => true,
                  () => false,
                )
              : Promise.resolve(true),
          ]);
          setRunning(null);
          leavePlayer();
          setStatus(
            `Nice work. ${r.name} is logged and today's Workout is ticked off.` +
              (kept ? "" : ` Your new numbers weren't saved to the favorite, so check them next time.`),
          );
        }}
      />
    );
  }

  if (setupFav) {
    const f = setupFav;
    return (
      <FavoriteSetup
        key={f.id}
        name={f.name}
        items={itemsOf(f)}
        hasOwnNumbers={hasOwnItems(f)}
        last={last}
        logs={recent}
        onBack={leaveSetup}
        onStart={(items) => startFromSetup(f, items)}
        onSave={(items) => saveFavoriteItems(f.id, items)}
      />
    );
  }

  return (
    <>
      <p role="status" className="success">
        {status}
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {running && (
        <div className="paused-run">
          <p>
            <span aria-hidden="true">⏸️ </span>
            <strong>{running.name}</strong> is paused at {pausedAt(running)}.
          </p>
          <div className="row">
            <button ref={resumeButton} type="button" className="primary-button" onClick={openPlayer}>
              Resume<span className="visually-hidden"> {running.name}</span>
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setStatus(`Ended ${running.name}. Nothing was logged.`);
                setRunning(null);
              }}
            >
              End workout
            </button>
          </div>
        </div>
      )}

      <Tabs
        label="Workout modes"
        active={tab}
        onChange={pickTab}
        order={tabOrder}
        onReorder={reorderTabs}
        tabs={[
          {
            id: "exercises",
            label: "Workouts",
            content: (
              <CustomMode
                items={draft}
                setItems={setDraft}
                name={draftName}
                setName={setDraftName}
                logs={recent}
                onLog={async (date, minutes) => {
                  await log(date, draftName.trim() || defaultName(draft), "manual", draft, minutes);
                }}
                onSaveFavorite={async () => {
                  const f = await workoutApi.saveCustom(draftName, draft);
                  setFavorites((fs) => [...fs, f]);
                }}
                onLogExercises={async (items) => (await logExercises(items)).intoWorkout}
                onStartWorkout={async (name) => {
                  await startWorkout(name);
                }}
                hasOpenWorkout={hasOpenWorkout}
                today={(inside) => (
                  <TodayLogged
                    logs={todayLogs}
                    canStart={!hasOpenWorkout}
                    onStart={async (name) => {
                      await startWorkout(name);
                    }}
                    inside={inside}
                    onCancel={cancelWorkout}
                    favorites={favorites}
                    onChangeItem={changeLoggedItem}
                    onRemoveItem={removeLoggedItem}
                    onFinish={finishWorkout}
                    onEditOpen={editOpenWorkout}
                    onReopen={reopenWorkout}
                    onFavorite={saveAsFavorite}
                    loaded={recent !== null}
                  />
                )}
              />
            ),
          },
          {
            id: "favorites",
            label: `Favorites (${favorites.length})`,
            content: (
              <Favorites
                favorites={favorites}
                onStart={openSetup}
                onEdit={(f) => {
                  const items = itemsOf(f).map((i) => ({ ...i }));
                  const name = f.source === "custom" ? f.name : `${f.name} (my version)`;
                  setDraft(items);
                  setDraftName(name);
                  pickTab("exercises");
                  setStatus(`Loaded ${f.name} into Workouts. Change anything, then log it.`);
                }}
                onRemove={removeFavorite}
                notice={favNotice}
                onUndo={undoRemove}
                onDismiss={() => setFavNotice(null)}
                focusId={favFocus}
                onFocused={() => setFavFocus(null)}
              />
            ),
          },
          {
            id: "stats",
            label: "Stats",
            content: <StatsTab categoryId={categoryId} />,
          },
        ]}
      />

    </>
  );
}

function Favorites({
  favorites,
  onStart,
  onEdit,
  onRemove,
  notice,
  onUndo,
  onDismiss,
  focusId,
  onFocused,
}: {
  favorites: FavoriteWorkout[];
  onStart: (f: FavoriteWorkout) => void;
  onEdit: (f: FavoriteWorkout) => void;
  onRemove: (f: FavoriteWorkout) => void;
  notice: FavNotice | null;
  onUndo: (n: FavNotice) => void;
  onDismiss: () => void;
  focusId: string | null;
  onFocused: () => void;
}) {
  const undoButton = useRef<HTMLButtonElement>(null);
  const emptyNote = useRef<HTMLParagraphElement>(null);

  // After a card leaves or comes back, put focus on a card heading so keyboard and screen reader users
  // aren't dropped at the top of the page.
  useEffect(() => {
    if (!focusId) return;
    const target =
      focusId === "undo" ? undoButton.current ?? emptyNote.current : document.getElementById(`fav-${focusId}`);
    target?.focus();
    onFocused();
  }, [focusId, onFocused]);

  const canUndo = notice && (notice.state === "removing" || notice.state === "removed");
  const busy = notice && (notice.state === "removing" || notice.state === "restoring");
  const bad = notice && (notice.state === "failed" || notice.state === "undoFailed");

  return (
    <>
      {favorites.length === 0 ? (
        <p ref={emptyNote} tabIndex={-1}>
          No favorites yet. Pick exercises in Workouts and save them as a favorite.
        </p>
      ) : (
        <ul className="routine-list">
          {favorites.map((f) => {
            const items = itemsOf(f);
            return (
              <li key={f.id} className="routine">
                <h3 id={`fav-${f.id}`} tabIndex={-1}>
                  {f.name}
                </h3>
                <p className="hint">
                  {f.source === "quick" ? "Guided routine" : "Your workout"} ·{" "}
                  {items.map((i) => getExercise(i.exerciseId)?.name).join(", ")}
                </p>
                <div className="row">
                  <button type="button" className="primary-button" onClick={() => onStart(f)} disabled={!items.length}>
                    Start<span className="visually-hidden"> {f.name}</span>
                  </button>
                  <button type="button" className="text-button" onClick={() => onEdit(f)}>
                    Edit and log<span className="visually-hidden"> {f.name}</span>
                  </button>
                  <button type="button" className="danger-button" onClick={() => onRemove(f)}>
                    Remove<span className="visually-hidden"> {f.name}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Stays on screen at the bottom while the list scrolls. The status line is always in the page so
          screen readers pick up each change. */}
      <div className={`fav-notice${notice ? " is-shown" : ""}${bad ? " is-bad" : ""}`} aria-busy={busy || undefined}>
        <p role="status" className="fav-notice-text">
          {notice && (
            <>
              {busy && <span className="spinner" aria-hidden="true" />}
              {noticeText(notice)}
            </>
          )}
        </p>
        {notice && (
          <div className="fav-notice-actions">
            {(canUndo || notice.state === "restoring") && (
              // Stays in place (marked unavailable) while restoring, so keyboard focus isn't lost.
              <button
                ref={undoButton}
                type="button"
                className="text-button"
                aria-disabled={!canUndo || undefined}
                onClick={() => canUndo && onUndo(notice)}
              >
                Undo<span className="visually-hidden"> removing {notice.fav.name}</span>
              </button>
            )}
            {!busy && (
              <button type="button" className="icon-button" onClick={onDismiss} aria-label="Dismiss message">
                <span aria-hidden="true">✕</span>
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
