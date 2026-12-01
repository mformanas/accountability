import type { FavoriteWorkout, WorkoutLog } from "../workouts";

export type Category = {
  id: string;
  name: string;
  sortOrder: number;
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
  addCategory(userId: string, name: string): Promise<Category>;
  removeCategory(userId: string, id: string): Promise<boolean>;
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

export const STEPS_CATEGORY = "Steps";
export const DEFAULT_CATEGORIES = ["Workout", "Career", "Protein", "Cooking", STEPS_CATEGORY];

/** The Steps item takes a number (the day's step count) instead of a plain tick. */
export const isStepsCategory = (name: string) => /^steps?$/i.test(name.trim());
