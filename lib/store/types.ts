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

export type User = {
  /** Lowercase username; the key on every row this person owns. */
  id: string;
  name: string;
  /** scrypt hash of the passcode, or "" when it has been cleared for a reset. */
  passcodeHash: string;
  createdAt: string;
};

/**
 * Every data method takes the signed-in user's id and only ever reads or
 * writes that user's rows, so each person's data stays separate.
 */
export interface Store {
  getUser(id: string): Promise<User | null>;
  /** Creates the user and their default categories. */
  createUser(id: string, name: string, passcodeHash: string): Promise<User>;
  setPasscode(id: string, passcodeHash: string): Promise<void>;
  listCategories(userId: string): Promise<Category[]>;
  getCategory(userId: string, id: string): Promise<Category | null>;
  addCategory(userId: string, name: string): Promise<Category>;
  removeCategory(userId: string, id: string): Promise<boolean>;
  listCheckIns(userId: string, from: string, to: string): Promise<CheckIn[]>;
  setCheckIn(userId: string, date: string, categoryId: string, done: boolean): Promise<CheckIn>;

  // Workout page
  listFavorites(userId: string): Promise<FavoriteWorkout[]>;
  addFavorite(userId: string, fav: Omit<FavoriteWorkout, "id" | "createdAt">): Promise<FavoriteWorkout>;
  removeFavorite(userId: string, id: string): Promise<boolean>;
  /** Newest first. */
  listWorkoutLogs(userId: string, limit: number): Promise<WorkoutLog[]>;
  addWorkoutLog(userId: string, log: Omit<WorkoutLog, "id" | "createdAt">): Promise<WorkoutLog>;
}

export const DEFAULT_CATEGORIES = ["Workout", "Career", "Protein", "Cooking"];
