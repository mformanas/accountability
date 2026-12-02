"use client";

import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { todayISO } from "@/lib/dates";
import { applyLogChange, LogChange, useLogChanges } from "@/lib/logEvents";
import { lastTimes } from "@/lib/progression";
import { workoutApi } from "@/lib/workoutApi";
import { loadWithCache, writeCached } from "@/lib/localCache";
import {
  FALLBACK_TAB,
  getDefaultTab,
  initialWorkoutTab,
  setDefaultTab,
  strengthViewFromUrl,
  syncDefaultTab,
  tabFromUrl,
  tabName,
} from "@/lib/workoutTab";
import {
  FavoriteWorkout,
  getExercise,
  getQuickWorkout,
  isCardio,
  QuickWorkout,
  WorkoutItem,
  WorkoutLog,
} from "@/lib/workouts";
import { FavoriteSetup } from "./FavoriteSetup";
import { CustomMode } from "./CustomMode";
import { Player } from "./Player";
import { QuickMode } from "./QuickMode";
import { StatsTab } from "./StatsTab";
import { Tabs } from "./Tabs";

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

/** A starred guided routine uses the routine's numbers until you save your own. */
const hasOwnItems = (f: FavoriteWorkout) => f.source === "custom" || f.items.length > 0;
const itemsOf = (f: FavoriteWorkout) => (hasOwnItems(f) ? f.items : getQuickWorkout(f.quickId ?? "")?.items ?? []);

export function WorkoutPanel({ categoryId, onLogged }: { categoryId: string; onLogged?: () => void }) {
  // Opens on the tab named in the address, else the one this person made their default, else Strength.
  const [tab, setTab] = useState(initialWorkoutTab);
  // Strength holds two ways to train: pick exercises yourself, or follow a guided home workout.
  const [strengthView, setStrengthView] = useState<"pick" | "home">(() => strengthViewFromUrl() ?? "pick");
  const [defaultTab, setDefaultTabState] = useState(() => getDefaultTab() ?? FALLBACK_TAB);
  // Strength shows its "make default" box only once another tab has been made the default, and then keeps it
  // for the visit, so ticking it doesn't make the box (and keyboard focus) disappear.
  const [showStrengthDefault, setShowStrengthDefault] = useState(() => getDefaultTab() !== null);
  // Set once the person picks a tab here, so the saved choice arriving from the Sheet doesn't move them.
  const pickedTab = useRef(false);
  const pickTab = useCallback((id: string) => {
    pickedTab.current = true;
    setTab(id);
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
  // What's being built on Strength and on Cardio, kept apart so switching tabs loses neither.
  const [draft, setDraft] = useState<WorkoutItem[]>([]);
  const [draftName, setDraftName] = useState("");
  const [cardioDraft, setCardioDraft] = useState<WorkoutItem[]>([]);
  const [cardioName, setCardioName] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [favNotice, setFavNotice] = useState<FavNotice | null>(null);
  const [favFocus, setFavFocus] = useState<string | null>(null);
  const pendingRemovals = useRef(new Map<string, Promise<void>>());

  // The choice saved in the Sheet (it may have been made on another device). This device's copy opened the page;
  // if the Sheet says otherwise, follow it unless the address named a tab or the person already picked one.
  useEffect(() => {
    let live = true;
    syncDefaultTab().then((saved) => {
      if (!live || saved === undefined) return;
      const next = saved ?? FALLBACK_TAB;
      setDefaultTabState(next);
      if (next !== FALLBACK_TAB) setShowStrengthDefault(true);
      if (!pickedTab.current && !tabFromUrl()) setTab(next);
    });
    return () => {
      live = false;
    };
  }, []);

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
  useLogChanges(useCallback((c: LogChange) => setRecent((ls) => (ls ? applyLogChange(ls, c) : ls)), []));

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

  const quickFavorite = (quickId: string) => favorites.find((f) => f.quickId === quickId);

  async function toggleQuickFavorite(w: QuickWorkout) {
    setError(null);
    try {
      const existing = quickFavorite(w.id);
      if (existing) {
        await workoutApi.removeFavorite(existing.id);
        setFavorites((fs) => fs.filter((f) => f.id !== existing.id));
        setStatus(`Removed ${w.name} from favorites.`);
      } else {
        const f = await workoutApi.favoriteQuick(w.id);
        setFavorites((fs) => [...fs, f]);
        setStatus(`Added ${w.name} to favorites.`);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }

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

  async function chooseDefault(id: string, on: boolean) {
    const next = on ? id : FALLBACK_TAB;
    const previous = defaultTab;
    pickedTab.current = true;
    setError(null);
    setDefaultTabState(next);
    if (next !== FALLBACK_TAB) setShowStrengthDefault(true);
    const done = `Workout now opens on ${tabName(next)}`;
    setStatus(`${done}. Saving…`);
    const saved = await setDefaultTab(next);
    if (saved.sheet) {
      setStatus(`${done} on all your devices.`);
    } else if (saved.device) {
      setStatus(`${done} on this device. Couldn't save it to your Sheet, so other devices won't follow yet.`);
    } else {
      setDefaultTabState(previous);
      setStatus("");
      setError(`Couldn't save your default tab. ${saved.error ?? ""}`.trim());
    }
  }

  /** "Make this my default tab", at the top of each tab's content. Hidden on Strength until another tab is the default. */
  const withDefaultToggle = (id: string, content: ReactNode) => (
    <>
      {(id !== FALLBACK_TAB || showStrengthDefault) && (
        <label className="default-tab">
          <input
            type="checkbox"
            checked={defaultTab === id}
            onChange={(e) => chooseDefault(id, e.target.checked)}
          />
          Make {tabName(id)} my default tab
        </label>
      )}
      {content}
    </>
  );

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
        tabs={[
          {
            id: "strength",
            label: "Strength",
            content: withDefaultToggle(
              "strength",
              <>
                <div className="type-switch strength-view" role="group" aria-label="How to train">
                  <button
                    type="button"
                    aria-pressed={strengthView === "pick"}
                    className={strengthView === "pick" ? "on" : undefined}
                    onClick={() => setStrengthView("pick")}
                  >
                    <span aria-hidden="true">🏋️ </span>Pick exercises
                  </button>
                  <button
                    type="button"
                    aria-pressed={strengthView === "home"}
                    className={strengthView === "home" ? "on" : undefined}
                    onClick={() => setStrengthView("home")}
                  >
                    <span aria-hidden="true">🏠 </span>Home workout
                  </button>
                </div>
                {strengthView === "home" ? (
                  <>
                    <h2 className="visually-hidden">Home workout</h2>
                    <p className="hint">Guided routines for dumbbells, bands or just you. Tap Start and follow along.</p>
                    <QuickMode
                      isFavorite={(id) => Boolean(quickFavorite(id))}
                      onToggleFavorite={toggleQuickFavorite}
                      onStart={(w) => start({ name: w.name, items: w.items, restSeconds: w.restSeconds, warmup: w.warmup })}
                    />
                  </>
                ) : (
                  <CustomMode
                    kind="strength"
                    items={draft}
                    setItems={setDraft}
                    name={draftName}
                    setName={setDraftName}
                    logs={recent}
                    onLog={(date, minutes) => log(date, draftName.trim() || "Workout", "manual", draft, minutes)}
                    onSaveFavorite={async () => {
                      const f = await workoutApi.saveCustom(draftName, draft);
                      setFavorites((fs) => [...fs, f]);
                    }}
                  />
                )}
              </>,
            ),
          },
          {
            id: "cardio",
            label: "Cardio",
            content: withDefaultToggle(
              "cardio",
              <CustomMode
                kind="cardio"
                items={cardioDraft}
                setItems={setCardioDraft}
                name={cardioName}
                setName={setCardioName}
                logs={recent}
                onLog={(date, minutes) => log(date, cardioName.trim() || "Cardio", "manual", cardioDraft, minutes)}
                onSaveFavorite={async () => {
                  const f = await workoutApi.saveCustom(cardioName, cardioDraft);
                  setFavorites((fs) => [...fs, f]);
                }}
              />,
            ),
          },
          {
            id: "favorites",
            label: `Favorites (${favorites.length})`,
            content: withDefaultToggle(
              "favorites",
              <Favorites
                favorites={favorites}
                onStart={openSetup}
                onEdit={(f) => {
                  const items = itemsOf(f).map((i) => ({ ...i }));
                  const name = f.source === "custom" ? f.name : `${f.name} (my version)`;
                  // All cardio opens on Cardio; anything with a strength move opens on Strength's picker.
                  const toCardio = items.length > 0 && items.every((i) => {
                    const e = getExercise(i.exerciseId);
                    return !!e && isCardio(e);
                  });
                  if (toCardio) {
                    setCardioDraft(items);
                    setCardioName(name);
                    pickTab("cardio");
                  } else {
                    setDraft(items);
                    setDraftName(name);
                    setStrengthView("pick");
                    pickTab("strength");
                  }
                  setStatus(`Loaded ${f.name} into ${toCardio ? "Cardio" : "Strength"}. Change anything, then log it.`);
                }}
                onRemove={removeFavorite}
                notice={favNotice}
                onUndo={undoRemove}
                onDismiss={() => setFavNotice(null)}
                focusId={favFocus}
                onFocused={() => setFavFocus(null)}
              />,
            ),
          },
          {
            id: "stats",
            label: "Stats",
            content: withDefaultToggle("stats", <StatsTab categoryId={categoryId} />),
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
          No favorites yet. Star a home workout in Strength, or pick exercises in Strength or Cardio and save them.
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
