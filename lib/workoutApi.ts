// Data calls for the Workout page, straight to the Sheet's script from the browser.
import { isDate, requireUser } from "./session";
import { getStore } from "./store";
import { cleanName, getQuickWorkout, parseItems } from "./workouts";
import type { FavoriteWorkout, WorkoutItem, WorkoutLog } from "./workouts";

const MAX_FAVORITES = 100;

export const workoutApi = {
  favorites: (): Promise<FavoriteWorkout[]> => getStore().listFavorites(requireUser().id),

  /** Favorite a guided routine. */
  async favoriteQuick(quickId: string): Promise<FavoriteWorkout> {
    const user = requireUser();
    const store = getStore();
    const quick = getQuickWorkout(quickId);
    if (!quick) throw new Error("Unknown workout.");
    const existing = await store.listFavorites(user.id);
    const already = existing.find((f) => f.quickId === quick.id);
    if (already) return already;
    if (existing.length >= MAX_FAVORITES) throw new Error("You can save up to 100 favorites.");
    return store.addFavorite(user.id, { name: quick.name, source: "quick", quickId: quick.id, items: [] });
  },

  /** Save a custom workout as a favorite. */
  async saveCustom(rawName: string, rawItems: WorkoutItem[]): Promise<FavoriteWorkout> {
    const user = requireUser();
    const store = getStore();
    const name = cleanName(rawName);
    if (!name) throw new Error("Give the workout a name of up to 60 characters.");
    const items = parseItems(rawItems);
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
    const items = parseItems(rawItems);
    if (!items) throw new Error("Each exercise needs numbers between 0 and the usual limits.");
    if (!(await getStore().updateFavoriteItems(requireUser().id, id, items))) throw new Error("Favorite not found.");
    return items;
  },

  /** Undo a removal. */
  restoreFavorite: (fav: FavoriteWorkout): Promise<void> => getStore().restoreFavorite(requireUser().id, fav),

  /** Newest first. */
  logs: (limit = 10): Promise<WorkoutLog[]> =>
    getStore().listWorkoutLogs(requireUser().id, Math.min(100, Math.max(1, limit))),

  /** Every logged workout, newest first, for the Stats tab. */
  history: (): Promise<WorkoutLog[]> => getStore().listWorkoutLogs(requireUser().id, 5000),

  /** Saves the workout and ticks the workout category for that day. */
  async log(body: {
    date: string;
    name: string;
    mode: "quick" | "manual";
    items: WorkoutItem[];
    categoryId: string;
  }): Promise<WorkoutLog> {
    const user = requireUser();
    if (!isDate(body.date)) throw new Error("date must be YYYY-MM-DD.");
    const mode = body.mode === "quick" ? "quick" : "manual";
    const name = cleanName(body.name, mode === "manual" ? "Workout" : "");
    if (!name) throw new Error("Give the workout a name of up to 60 characters.");
    const items = parseItems(body.items);
    if (!items) throw new Error("Add at least one exercise from the list.");
    const store = getStore();
    const log = await store.addWorkoutLog(user.id, { date: body.date, name, mode, items });
    if (body.categoryId) await store.setCheckIn(user.id, body.date, body.categoryId, true);
    return log;
  },
};
