import type { FavoriteWorkout, WorkoutLog } from "../workouts";

export type Category = {
  id: string;
  name: string;
  sortOrder: number;
  /** Whether ticking it counts toward the day being done (the star and the "x of y" count). */
  counts: boolean;
  createdAt: string;
};

export type CheckIn = {
  /** Calendar day in the user's own time zone, as YYYY-MM-DD. */
  date: string;
  categoryId: string;
  done: boolean;
  /** A number entered for the day, such as the step count. Present only for number items. */
  value?: number;
  updatedAt: string;
};

export type User = {
  /** The name, trimmed and lowercased; the key on every row this person owns. */
  id: string;
  /** The name as first typed, for display. */
  name: string;
  createdAt: string;
};

/**
 * Every data method takes the signed-in user's id and only ever reads or
 * writes that user's rows, so each person's data stays separate.
 */
export interface Store {
  getUser(id: string): Promise<User | null>;
  /** Creates the user and their default categories. */
  createUser(id: string, name: string): Promise<User>;
  listCategories(userId: string): Promise<Category[]>;
  getCategory(userId: string, id: string): Promise<Category | null>;
  addCategory(userId: string, name: string, counts: boolean): Promise<Category>;
  removeCategory(userId: string, id: string): Promise<boolean>;
  /** Switches whether a category counts toward the day (an essential). */
  setCategoryCounts(userId: string, id: string, counts: boolean): Promise<boolean>;
  listCheckIns(userId: string, from: string, to: string): Promise<CheckIn[]>;
  /** With a value (for Steps), the value is saved and the day counts as done when it's above 0. */
  setCheckIn(userId: string, date: string, categoryId: string, done: boolean, value?: number | null): Promise<CheckIn>;
  /** Adds a category with this name unless the person has (or once had and removed) one. */
  ensureCategory(userId: string, name: string): Promise<void>;

  // Workout page
  listFavorites(userId: string): Promise<FavoriteWorkout[]>;
  addFavorite(userId: string, fav: Omit<FavoriteWorkout, "id" | "createdAt">): Promise<FavoriteWorkout>;
  removeFavorite(userId: string, id: string): Promise<boolean>;
  /** Newest first. */
  listWorkoutLogs(userId: string, limit: number): Promise<WorkoutLog[]>;
  addWorkoutLog(userId: string, log: Omit<WorkoutLog, "id" | "createdAt">): Promise<WorkoutLog>;
}

export const STEPS_CATEGORY = "7k steps";
export const DEFAULT_CATEGORIES = ["Workout", "Career", "Protein", "Cooking", STEPS_CATEGORY];

/** The daily steps item, under its old name "Steps" or the current "7k steps". */
export const isStepsCategory = (name: string) => /^(\d+k\s+)?steps?$/i.test(name.trim());

/** Shown name: the steps item always reads "7k steps". */
export const categoryName = (name: string) => (isStepsCategory(name) ? STEPS_CATEGORY : name);

/** Items that count toward the day unless the person chose otherwise: Workout, Protein and steps. */
export const countsByDefault = (name: string) => /^(workout|protein)$/i.test(name.trim()) || isStepsCategory(name);
