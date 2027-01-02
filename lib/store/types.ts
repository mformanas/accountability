import type { FavoriteWorkout, WorkoutLog } from "../workouts";
import type { HealthRecord } from "../healthLink";

/** An Apple Health workout someone can link a log to, and the log it's with now, if any. */
export type HealthChoice = HealthRecord & { linkedTo?: string; linkedToName?: string };
import { WEIGHT_ROW_ID, type WeightEntry } from "../weight";
import type { HealthSteps } from "../steps";

/** Rows Health Sync wrote, one record per row, keyed by the tab's column names (see SCHEMA in sheets.ts). */
export type HealthRows = {
  daily: Record<string, string>[];
  workouts: Record<string, string>[];
  sleep: Record<string, string>[];
};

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
  /**
   * Dec 31 (his call): where the day's number came from. Absent: typed in the app. "health": Apple Health (Health
   * Sync). "both": typed in the app, then Apple Health synced the same day (the synced number is the one shown).
   */
  src?: "health" | "both";
};

/** Someone who finished their day on this date. */
export type Finisher = { date: string; userId: string; name: string };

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
import type { LogEntry } from "../quickLog";

export interface Store {
  getUser(id: string): Promise<User | null>;
  /** Creates the user and their default categories. */
  createUser(id: string, name: string): Promise<User>;
  /** Changes the name shown for someone; their id and everything kept under it stay as they are. */
  setUserName(id: string, name: string): Promise<void>;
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
  /**
   * Adds the Weight item (id "weight", an other item) unless the person has, or once had and
   * removed, one. Its done state for a day is whether a weight was saved that day.
   */
  ensureWeightItem(userId: string): Promise<void>;
  /** Brings the Weight item back (or adds it) with this type. Returns it. */
  restoreWeightItem(userId: string, counts: boolean): Promise<Category>;
  /**
   * Everyone who finished their day (ticked every item that counts) between these dates.
   * Only names and dates come back, never which items anyone ticked.
   */
  listFinishers(from: string, to: string): Promise<Finisher[]>;

  // Body weight, one entry per day. Private: nothing here is shown to anyone else.
  /** This person's weigh-ins between these dates, oldest first. */
  listWeights(userId: string, from: string, to: string): Promise<WeightEntry[]>;
  /** Saves the day's weight in pounds, replacing any earlier entry that day. null removes it. */
  setWeight(userId: string, date: string, lb: number | null): Promise<WeightEntry | null>;

  /** Step counts sent from Apple Health by the person's Health Sync iPhone app, oldest first. Private. */
  listHealthSteps(userId: string, from: string, to: string): Promise<HealthSteps[]>;
  /**
   * Everything Health Sync sent for these dates (health_daily, health_workouts, health_sleep), as each tab's
   * columns after user_id, keyed by column name. Private. Empty outside the Sheet.
   */
  listHealthRows(userId: string, from: string, to: string): Promise<HealthRows>;
  /** The oldest date Health Sync sent anything for, or null. Optional: a store without it is asked for every row. */
  firstHealthDate?(userId: string): Promise<string | null>;
  /**
   * Only the health_daily rows (plus water and meals typed by hand) for these dates, without the day's Apple Health
   * workouts and sleep, for the many pages that use just the daily numbers. Optional: listHealthRows().daily otherwise.
   */
  listHealthDaily?(userId: string, from: string, to: string): Promise<HealthRows["daily"]>;
  /**
   * The oldest date the person logged anything in the app itself (a check-in, a weigh-in, a workout, water or a meal),
   * read without any Apple Health tab. Optional: the check-ins and weigh-ins from 2000 on are read otherwise.
   */
  firstTypedDate?(userId: string): Promise<string | null>;
  // Water and meals logged by hand on Log a goal (lib/handLogs.ts). Optional: a store without them keeps the entries
  // in the browser tab (lib/quickLog.ts), as the demo does.
  /** This person's hand entries dated from..to, newest first (removed ones left out). */
  listHandLogs?(userId: string, from: string, to: string): Promise<LogEntry[]>;
  /** Whether hand entries can be saved (the Sheet's script has the quick_logs tab). */
  canSaveHandLogs?(): Promise<boolean>;
  /** Adds a hand entry, or replaces the one with the same id. */
  saveHandLog?(userId: string, entry: LogEntry): Promise<void>;
  /** Marks a hand entry removed (its row stays, marked). */
  removeHandLog?(userId: string, id: string): Promise<void>;

  /**
   * Whether the Sheet holds anything this person logged or saved themselves: ticks, weights, workouts, favorites, water
   * and meals. What Apple Health sent doesn't count, nor do their name and the items everyone starts with. Throws when
   * any of it can't be read, so an unreadable Sheet never looks empty. Optional: only the Sheet's store has it.
   */
  hasOwnData?(userId: string): Promise<boolean>;

  // People this person added to watch on their calendar. Each person keeps their own list.
  /** The people this person added, oldest first. */
  listWatching(userId: string): Promise<User[]>;
  /** Adds someone to this person's list (no-op if already there). */
  watch(userId: string, otherId: string): Promise<void>;
  unwatch(userId: string, otherId: string): Promise<boolean>;

  // Workout page
  listFavorites(userId: string): Promise<FavoriteWorkout[]>;
  addFavorite(userId: string, fav: Omit<FavoriteWorkout, "id" | "createdAt">): Promise<FavoriteWorkout>;
  removeFavorite(userId: string, id: string): Promise<boolean>;
  /** Saves new exercises and numbers for a favorite. For a starred guided routine they replace the routine's own. */
  updateFavoriteItems(userId: string, id: string, items: FavoriteWorkout["items"]): Promise<boolean>;
  /** Dec 31 (his call): change a favorite's name only; its exercises stay. */
  renameFavorite(userId: string, id: string, name: string): Promise<boolean>;
  /** Undo for removeFavorite: brings the same favorite back (same id), adding it again if it's gone. */
  restoreFavorite(userId: string, fav: FavoriteWorkout): Promise<void>;
  /** Newest first. */
  listWorkoutLogs(userId: string, limit: number): Promise<WorkoutLog[]>;
  /** This person's logs dated from..to, newest first. Optional: listWorkoutLogs' every log, filtered, otherwise. */
  listWorkoutLogsBetween?(userId: string, from: string, to: string): Promise<WorkoutLog[]>;
  addWorkoutLog(userId: string, log: Omit<WorkoutLog, "id" | "createdAt">): Promise<WorkoutLog>;
  /** Hides one of this person's logs (kept in the Sheet, marked removed). False if it isn't theirs or is gone. */
  removeWorkoutLog(userId: string, id: string): Promise<boolean>;
  /** Undo for removeWorkoutLog: brings the same log back (same id), adding it again if it's gone. */
  restoreWorkoutLog(userId: string, log: WorkoutLog): Promise<void>;
  /**
   * Saves a log's name, exercises, total time and whether it's still open (date, mode and created_at stay).
   * False if it isn't theirs or is gone.
   */
  updateWorkoutLog(
    userId: string,
    id: string,
    log: Pick<WorkoutLog, "name" | "items" | "minutes" | "open" | "startedAt" | "reopenedAt" | "loose" | "note">,
  ): Promise<boolean>;
  /** Sets (or, with null, clears) a log's total time in minutes. False if it isn't theirs or is gone. */
  setWorkoutLogMinutes(userId: string, id: string, minutes: number | null): Promise<boolean>;
  /**
   * Apple Health workouts on a date, each with the log it's joined with now (by time or by hand), for linking
   * by hand. Empty outside the Sheet.
   */
  listHealthWorkouts(userId: string, date: string): Promise<HealthChoice[]>;
  /**
   * Links (true) or unlinks (false) an Apple Health workout and one of this person's typed logs, by hand. Saved
   * with the log, and always wins over the match by time. False if the log isn't theirs or is gone.
   */
  setHealthLink(userId: string, logId: string, healthId: string, link: boolean): Promise<boolean>;

  // Settings that follow the person to any device (the settings tab), such as workout_tab.
  /** This person's value for the key, or null if they never saved one. */
  getSetting(userId: string, key: string): Promise<string | null>;
  setSetting(userId: string, key: string, value: string): Promise<void>;
}

export const STEPS_CATEGORY = "7k steps";
// Dec 31 (his call): Career was a habit from the first version; "there is no career. It's old code. Remove that."
export const DEFAULT_CATEGORIES = ["Workout", "Protein", "Cooking", STEPS_CATEGORY];
/** Old Career rows stay in the Sheet (his data) but no page shows them. */
export const isRetiredCategory = (name: string) => /^\s*career\s*$/i.test(name);

/** The daily steps item, under its old name "Steps" or the current "7k steps". */
export const isStepsCategory = (name: string) => /^(\d+k\s+)?steps?$/i.test(name.trim());

/** Shown name: the steps item always reads "7k steps". */
export const categoryName = (name: string) => (isStepsCategory(name) ? STEPS_CATEGORY : name);

/** The Weight item: a real checklist item whose id matches the weight rows in checkins. */
export const WEIGHT_ITEM_NAME = "Weight";
export const isWeightItem = (c: { id: string }) => c.id === WEIGHT_ROW_ID;
export const isWeightName = (name: string) => /^weight$/i.test(name.trim());

/** Items that count toward the day unless the person chose otherwise: Workout, Protein and steps. */
export const countsByDefault = (name: string) => /^(workout|protein)$/i.test(name.trim()) || isStepsCategory(name);

/**
 * Who finished which day: a person finishes a day when every item that counts for them is ticked.
 * People with no counting items never finish. Only finished days and names come out.
 */
export function finishersFrom(
  users: { id: string; name: string }[],
  countingIds: Map<string, Set<string>>,
  doneRows: { userId: string; date: string; categoryId: string }[],
): Finisher[] {
  const ticked = new Map<string, Set<string>>();
  for (const r of doneRows) {
    const k = `${r.userId}|${r.date}`;
    if (!ticked.has(k)) ticked.set(k, new Set());
    ticked.get(k)!.add(r.categoryId);
  }
  const names = new Map(users.map((u) => [u.id, u.name || u.id]));
  const out: Finisher[] = [];
  ticked.forEach((ids, k) => {
    const [userId, date] = k.split("|");
    const need = countingIds.get(userId);
    if (!need || need.size === 0) return;
    for (const id of need) if (!ids.has(id)) return;
    out.push({ date, userId, name: names.get(userId) ?? userId });
  });
  return out;
}
