// Data calls for the Workout page, straight to the Sheet's script from the browser.
import { cleanMinutes } from "./duration";
import { isDate, requireUser } from "./session";
import { bumpData } from "./changes";
import { getStore } from "./store";
import { cleanName, LOOSE_NAME, parseItems, NOTE_MAX } from "./workouts";
import type { FavoriteWorkout, WorkoutItem, WorkoutLog } from "./workouts";

const MAX_FAVORITES = 100;
/** Every workout he logged, with no cut-off (Jan 1, his words: "access all the data available"). */
const ALL_LOGS = Number.POSITIVE_INFINITY;

/** A workout note as typed: trimmed, at most NOTE_MAX characters, nothing for an empty one. */
const cleanNote = (v?: string) => (typeof v === "string" ? v.trim().slice(0, NOTE_MAX) : "") || undefined;

export const workoutApi = {
  favorites: (): Promise<FavoriteWorkout[]> => getStore().listFavorites(requireUser().id),

  /** Save a custom workout as a favorite. */
  async saveCustom(rawName: string, rawItems: WorkoutItem[]): Promise<FavoriteWorkout> {
    const user = requireUser();
    const store = getStore();
    const name = cleanName(rawName);
    if (!name) throw new Error("Give the workout a name of up to 60 characters.");
    const items = parseItems(rawItems, { cardioData: false });
    if (!items) throw new Error("Add at least one exercise from the list.");
    const existing = await store.listFavorites(user.id);
    if (existing.length >= MAX_FAVORITES) throw new Error("You can save up to 100 favorites.");
    if (existing.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
      throw new Error(`You already have a favorite called ${name}.`);
    }
    return store.addFavorite(user.id, { name, source: "custom", quickId: null, items });
  },

  async removeFavorite(id: string): Promise<void> {
    if (!(await getStore().removeFavorite(requireUser().id, id))) throw new Error("Favorite not found.");
  },

  /** New numbers (or exercises) for a saved favorite. Returns the cleaned items that were saved. */
  async updateFavorite(id: string, rawItems: WorkoutItem[]): Promise<WorkoutItem[]> {
    const items = parseItems(rawItems, { cardioData: false });
    if (!items) throw new Error("Each exercise needs numbers between 0 and the usual limits.");
    if (!(await getStore().updateFavoriteItems(requireUser().id, id, items))) throw new Error("Favorite not found.");
    return items;
  },

  /** Dec 31 (his call): "there should be a way to change the name of the workout." Names are unique, any case. */
  async renameFavorite(id: string, rawName: string): Promise<string> {
    const name = cleanName(rawName);
    if (!name) throw new Error("Give the workout a name of up to 60 characters.");
    const key = (n: string) => n.trim().replace(/\s+/g, " ").toLowerCase();
    const all = await getStore().listFavorites(requireUser().id);
    if (all.some((f) => f.id !== id && key(f.name) === key(name))) throw new Error("taken");
    if (!(await getStore().renameFavorite(requireUser().id, id, name))) throw new Error("Favorite not found.");
    return name;
  },

  /** Newest first. */
  logs: (limit = 10): Promise<WorkoutLog[]> =>
    getStore().listWorkoutLogs(requireUser().id, Math.min(100, Math.max(1, limit))),

  /** Every logged workout, newest first, for the Stats tab. */
  history: (): Promise<WorkoutLog[]> => getStore().listWorkoutLogs(requireUser().id, ALL_LOGS),

  /** The workouts dated from..to, newest first (Jan 2: a page reads the days it shows, not every workout). */
  async between(from: string, to: string): Promise<WorkoutLog[]> {
    const store = getStore();
    const id = requireUser().id;
    if (store.listWorkoutLogsBetween) return store.listWorkoutLogsBetween(id, from, to);
    return (await store.listWorkoutLogs(id, ALL_LOGS)).filter((l) => l.date >= from && l.date <= to);
  },

  /** Saves the workout and ticks the workout category for that day. */
  async log(body: {
    date: string;
    name: string;
    mode: "quick" | "manual";
    items: WorkoutItem[];
    /** Total time in minutes, if typed or timed. */
    minutes?: number | null;
    categoryId: string;
    /** Dec 31 (his call): a quick note about the workout. */
    note?: string;
  }): Promise<WorkoutLog> {
    const user = requireUser();
    if (!isDate(body.date)) throw new Error("date must be YYYY-MM-DD.");
    const mode = body.mode === "quick" ? "quick" : "manual";
    const name = cleanName(body.name, mode === "manual" ? "Workout" : "");
    if (!name) throw new Error("Give the workout a name of up to 60 characters.");
    const items = parseItems(body.items);
    if (!items) throw new Error("Add at least one exercise from the list.");
    const store = getStore();
    const minutes = cleanMinutes(body.minutes);
    const note = cleanNote(body.note);
    const log = await store.addWorkoutLog(user.id, { date: body.date, name, mode, items, ...(minutes ? { minutes } : {}), ...(note ? { note } : {}) });
    if (body.categoryId) await store.setCheckIn(user.id, body.date, body.categoryId, true);
    return log;
  },

  /**
   * Removes one of this person's logs. If it was the last workout logged that day, the day's Workout
   * tick comes off too (logging put it there). Says whether it did, so Undo can put it back.
   */
  async removeLog(log: WorkoutLog, categoryId: string): Promise<{ unticked: boolean }> {
    const user = requireUser();
    const store = getStore();
    // Each script call takes a second or two, so the reads run alongside the removal.
    const [removed, logs, ticks] = await Promise.all([
      store.removeWorkoutLog(user.id, log.id),
      // Only that day's logs matter for the day's tick.
      categoryId ? workoutApi.between(log.date, log.date) : Promise.resolve([]),
      categoryId ? store.listCheckIns(user.id, log.date, log.date) : Promise.resolve([]),
    ]);
    if (!removed) throw new Error("That workout was already removed.");
    if (!categoryId) return { unticked: false };
    // A workout started but with nothing in it yet doesn't keep the day ticked.
    if (logs.some((l) => l.id !== log.id && l.date === log.date && l.items.length > 0)) return { unticked: false };
    if (!ticks.some((c) => c.categoryId === categoryId && c.done)) return { unticked: false };
    await store.setCheckIn(user.id, log.date, categoryId, false);
    return { unticked: true };
  },

  /** Logs exercises outside any workout: starts the day's log of them and ticks the workout category for that day. */
  async logLoose(body: { date: string; items: WorkoutItem[]; categoryId: string }): Promise<WorkoutLog> {
    const user = requireUser();
    if (!isDate(body.date)) throw new Error("date must be YYYY-MM-DD.");
    const items = parseItems(body.items);
    if (!items) throw new Error("Check this exercise's numbers.");
    const store = getStore();
    const log = await store.addWorkoutLog(user.id, { date: body.date, name: LOOSE_NAME, mode: "manual", items, loose: true });
    if (body.categoryId) await store.setCheckIn(user.id, body.date, body.categoryId, true);
    return log;
  },

  /**
   * Saves a logged workout's exercises, name and total time, and whether it's still open. Used to add, change or
   * take out one exercise, and to finish a workout. Returns the log as saved.
   */
  async saveWorkout(
    log: WorkoutLog,
    next: {
      name: string;
      items: WorkoutItem[];
      minutes?: number | null;
      open: boolean;
      /** A time marks the workout as reopened since then; null clears the mark; left out keeps it while it stays open. */
      reopenedAt?: string | null;
      /** The workout's quick note: a string sets it ("" clears it); left out keeps it. */
      note?: string;
    },
  ): Promise<WorkoutLog> {
    const user = requireUser();
    // A workout still open can be empty (started, or its last exercise taken out).
    const items = next.open && next.items.length === 0 ? [] : parseItems(next.items);
    if (!items) throw new Error("Each exercise needs numbers between 0 and the usual limits.");
    const name = cleanName(next.name, "Workout");
    if (!name) throw new Error("Give the workout a name of up to 60 characters.");
    const minutes = next.minutes === null ? undefined : cleanMinutes(next.minutes);
    if (next.minutes != null && minutes === undefined) throw new Error("Total time must be between 1 minute and 10 hours.");
    const saved: WorkoutLog = { ...log, name, items };
    delete saved.minutes;
    delete saved.open;
    if (minutes) saved.minutes = minutes;
    if (next.open) saved.open = true;
    if (next.note !== undefined) {
      const note = cleanNote(next.note);
      if (note) saved.note = note;
      else delete saved.note;
    }
    if (!next.open || next.reopenedAt === null) delete saved.reopenedAt;
    else if (next.reopenedAt) saved.reopenedAt = next.reopenedAt;
    const ok = await getStore().updateWorkoutLog(user.id, log.id, saved);
    if (!ok) throw new Error("That workout was removed in Stats, so it can't be changed here.");
    return saved;
  },

  /** Apple Health workouts dated from..to, for linking one to a logged workout by hand. */
  healthChoices: (from: string, to?: string) => getStore().listHealthWorkouts(requireUser().id, from, to),

  /**
   * Links (or unlinks) an Apple Health workout and a logged workout, by hand; that always wins over the match by
   * time, and an unlinked pair stays apart. Open pages add up again at once (the Health workout's own entry hides or
   * comes back), whatever year the workout is in.
   */
  async setHealthLink(log: Pick<WorkoutLog, "id">, healthId: string, link: boolean): Promise<void> {
    const user = requireUser();
    if (!(await getStore().setHealthLink(user.id, log.id, healthId, link))) throw new Error("That workout was removed, so it can't be linked.");
    bumpData();
  },
};
