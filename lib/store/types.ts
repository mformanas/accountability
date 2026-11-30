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
  updatedAt: string;
};

/**
 * Every method takes the signed-in user's email and only ever reads or
 * writes that user's rows, so each person's data stays separate.
 */
export interface Store {
  ensureUser(email: string, name: string): Promise<void>;
  listCategories(email: string): Promise<Category[]>;
  getCategory(email: string, id: string): Promise<Category | null>;
  addCategory(email: string, name: string): Promise<Category>;
  removeCategory(email: string, id: string): Promise<boolean>;
  listCheckIns(email: string, from: string, to: string): Promise<CheckIn[]>;
  setCheckIn(email: string, date: string, categoryId: string, done: boolean): Promise<CheckIn>;

  // Workout page
  listFavorites(email: string): Promise<FavoriteWorkout[]>;
  addFavorite(email: string, fav: Omit<FavoriteWorkout, "id" | "createdAt">): Promise<FavoriteWorkout>;
  removeFavorite(email: string, id: string): Promise<boolean>;
  /** Newest first. */
  listWorkoutLogs(email: string, limit: number): Promise<WorkoutLog[]>;
  addWorkoutLog(email: string, log: Omit<WorkoutLog, "id" | "createdAt">): Promise<WorkoutLog>;
}

export const DEFAULT_CATEGORIES = ["Workout", "Career", "Protein", "Cooking"];
