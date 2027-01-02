// Data calls for the calendar and categories. They go straight to the Sheet's script from the browser,
// and only ever touch the rows of the person using this browser.
import { cleanDisplayName, nameProblem, nameToId } from "./auth";
import { isDate, requireUser } from "./session";
import { getStore } from "./store";
import { withSources, type HandEntry } from "./handLogs";
import { newId } from "./id";
import { addLog, readLog, removeLog, updateLog, type LogEntry } from "./quickLog";
import { parseWeight, type WeightEntry } from "./weight";
import { STEPS_CATEGORY, categoryName, isRetiredCategory, isWeightName, type Category, type CheckIn, type Finisher, type HealthRows, type User } from "./store/types";

// Once per page load per person: give people who joined before Steps or the Weight item existed
// those items. One they removed stays removed (both checks also look at removed ones).
const ensured = new Map<string, Promise<void>>();
function ensureItems(userId: string) {
  if (!ensured.has(userId)) {
    const store = getStore();
    ensured.set(
      userId,
      store
        .ensureCategory(userId, STEPS_CATEGORY)
        .then(() => store.ensureWeightItem(userId))
        .catch(() => {
          ensured.delete(userId);
        }),
    );
  }
  return ensured.get(userId)!;
}

export const MAX_STEPS = 200000;

export const api = {
  async categories(): Promise<Category[]> {
    const id = requireUser().id;
    await ensureItems(id);
    return (await getStore().listCategories(id)).filter((c) => !isRetiredCategory(c.name));
  },

  category: (id: string): Promise<Category | null> => getStore().getCategory(requireUser().id, id),

  async addCategory(raw: string, counts = false): Promise<Category> {
    const user = requireUser();
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) throw new Error("Enter a category name.");
    if (name.length > 40) throw new Error("Keep the name to 40 characters or fewer.");
    const store = getStore();
    const existing = await store.listCategories(user.id);
    if (existing.some((c) => c.name.toLowerCase() === categoryName(name).toLowerCase())) {
      throw new Error(`You already have a category called ${name}.`);
    }
    // "Weight" brings back the Weight item (with its weigh-ins) rather than making a plain tick box.
    if (isWeightName(name)) return store.restoreWeightItem(user.id, counts);
    return store.addCategory(user.id, name, counts);
  },

  async removeCategory(id: string): Promise<void> {
    if (!(await getStore().removeCategory(requireUser().id, id))) throw new Error("Category not found.");
  },

  async setCategoryCounts(id: string, counts: boolean): Promise<void> {
    if (!(await getStore().setCategoryCounts(requireUser().id, id, counts))) throw new Error("Category not found.");
  },

  checkIns(from: string, to: string): Promise<CheckIn[]> {
    if (!isDate(from) || !isDate(to)) return Promise.reject(new Error("Dates must be YYYY-MM-DD."));
    return getStore().listCheckIns(requireUser().id, from, to);
  },

  /**
   * People this person added to watch who finished their day in this range: names and dates only,
   * no items. Nobody added means no marks.
   */
  async othersFinished(from: string, to: string): Promise<Finisher[]> {
    if (!isDate(from) || !isDate(to)) throw new Error("Dates must be YYYY-MM-DD.");
    const me = requireUser().id;
    const watching = await getStore().listWatching(me);
    if (watching.length === 0) return [];
    const ids = new Set(watching.map((u) => u.id));
    return (await getStore().listFinishers(from, to)).filter((f) => f.userId !== me && ids.has(f.userId));
  },

  /** The people this person added to watch on their calendar. */
  watching: (): Promise<User[]> => getStore().listWatching(requireUser().id),

  /** Adds someone who already uses the app, by name. Their list stays theirs; only their finished days show. */
  async addWatch(raw: string): Promise<User> {
    const me = requireUser().id;
    const display = cleanDisplayName(raw);
    const problem = nameProblem(display);
    if (problem) throw new Error(problem === "Type your name to continue." ? "Type their name." : problem);
    const id = nameToId(display);
    if (id === me) throw new Error("That's you. Type someone else's name.");
    const store = getStore();
    const other = await store.getUser(id);
    if (!other) throw new Error(`No one called ${display} uses the app yet. Check the spelling, or add them after they've signed in once.`);
    if ((await store.listWatching(me)).some((u) => u.id === id)) {
      throw new Error(`${other.name} is already on your friends list.`);
    }
    await store.watch(me, id);
    return other;
  },

  async removeWatch(otherId: string): Promise<void> {
    await getStore().unwatch(requireUser().id, otherId);
  },

  async setCheckIn(date: string, categoryId: string, done: boolean): Promise<{ checkIn: CheckIn }> {
    if (!isDate(date)) throw new Error("date must be YYYY-MM-DD.");
    return { checkIn: await getStore().setCheckIn(requireUser().id, date, categoryId, done) };
  },

  /** This person's own weigh-ins. Never shared with people who follow them. */
  weights(from: string, to: string): Promise<WeightEntry[]> {
    if (!isDate(from) || !isDate(to)) return Promise.reject(new Error("Dates must be YYYY-MM-DD."));
    return getStore().listWeights(requireUser().id, from, to);
  },

  /** Saves the day's weight from what was typed (pounds). Returns the saved entry. */
  async setWeight(date: string, raw: string | number): Promise<WeightEntry> {
    if (!isDate(date)) throw new Error("date must be YYYY-MM-DD.");
    const parsed = parseWeight(String(raw));
    if ("error" in parsed) throw new Error(parsed.error);
    return (await getStore().setWeight(requireUser().id, date, parsed.lb))!;
  },

  async removeWeight(date: string): Promise<void> {
    if (!isDate(date)) throw new Error("date must be YYYY-MM-DD.");
    await getStore().setWeight(requireUser().id, date, null);
  },

  /** This person's step counts from Apple Health (sent by the Health Sync iPhone app). Never shared. */
  healthSteps(from: string, to: string) {
    if (!isDate(from) || !isDate(to)) return Promise.reject(new Error("Dates must be YYYY-MM-DD."));
    return getStore().listHealthSteps(requireUser().id, from, to);
  },

  /** Everything Health Sync sent for these dates, for the Apple Health page's day view. Never shared. */
  healthRows(from: string, to: string) {
    if (!isDate(from) || !isDate(to)) return Promise.reject(new Error("Dates must be YYYY-MM-DD."));
    return getStore().listHealthRows(requireUser().id, from, to);
  },

  /** Only the daily Apple Health numbers (and water and meals typed by hand) for these dates. Never shared. */
  async healthDaily(from: string, to: string): Promise<HealthRows["daily"]> {
    if (!isDate(from) || !isDate(to)) throw new Error("Dates must be YYYY-MM-DD.");
    const store = getStore();
    const id = requireUser().id;
    return store.listHealthDaily ? store.listHealthDaily(id, from, to) : (await store.listHealthRows(id, from, to)).daily;
  },

  /** The oldest date anything was logged in the app itself (no Apple Health tab is read for it). Null when nothing was. */
  async typedFirstDate(): Promise<string | null> {
    const store = getStore();
    const id = requireUser().id;
    if (store.firstTypedDate) return store.firstTypedDate(id);
    const today = new Date().toISOString().slice(0, 10);
    const [c, w, l] = await Promise.all([store.listCheckIns(id, "2000-01-01", today), store.listWeights(id, "2000-01-01", today), store.listWorkoutLogs(id, Number.POSITIVE_INFINITY)]);
    return [...c, ...w, ...l].map((x) => x.date).filter((d) => isDate(d)).sort()[0] ?? null;
  },

  /** The oldest date Health Sync sent anything for (null when nothing came yet), without loading every row. */
  async healthFirstDate(): Promise<string | null> {
    const store = getStore();
    const id = requireUser().id;
    if (store.firstHealthDate) return store.firstHealthDate(id);
    const h = await store.listHealthRows(id, "2000-01-01", new Date().toISOString().slice(0, 10));
    const dates = [...h.daily.map((r) => r.date), ...h.workouts.map((r) => r.date), ...h.sleep.map((r) => r.night)];
    return dates.filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d ?? "")).sort()[0]?.slice(0, 10) ?? null;
  },

  // Water and meals logged by hand on Log a goal. On the Sheet they're kept in its quick_logs tab; in the demo, in
  // the browser tab (lib/quickLog.ts). Either way they add to the day's Apple Health rows by lib/handLogs.ts.

  /** Whether hand entries are kept for this person (false on the real page until the script has quick_logs). */
  async canSaveHandLogs(): Promise<boolean> {
    const store = getStore();
    return store.canSaveHandLogs ? store.canSaveHandLogs() : true;
  },

  /** Hand entries dated from..to, newest first, each with src: "both" when matched with an Apple Health meal. */
  async handLogs(from: string, to: string): Promise<HandEntry[]> {
    if (!isDate(from) || !isDate(to)) throw new Error("Dates must be YYYY-MM-DD.");
    const store = getStore();
    const id = requireUser().id;
    const entries = store.listHandLogs ? await store.listHandLogs(id, from, to) : readLog().filter((e) => e.date >= from && e.date <= to);
    const { daily } = await store.listHealthRows(id, from, to);
    return withSources(entries, daily);
  },

  /** Adds a hand entry (water or a meal), stamped with the time it was logged. */
  async addHandLog(e: Omit<LogEntry, "id" | "at">): Promise<LogEntry> {
    if (!isDate(e.date)) throw new Error("date must be YYYY-MM-DD.");
    const store = getStore();
    if (!store.saveHandLog) return addLog(e);
    const entry: LogEntry = { ...e, id: newId(), at: new Date().toISOString() };
    await store.saveHandLog(requireUser().id, entry);
    return entry;
  },

  /** Changes a hand entry's label, detail or amounts, keeping its day and when it was logged. */
  async updateHandLog(id: string, patch: Partial<Pick<LogEntry, "label" | "detail" | "health">>): Promise<void> {
    const store = getStore();
    if (!store.saveHandLog || !store.listHandLogs) return updateLog(id, patch);
    const uid = requireUser().id;
    const e = (await store.listHandLogs(uid, "2000-01-01", "2999-12-31")).find((x) => x.id === id);
    if (e) await store.saveHandLog(uid, { ...e, ...patch });
  },

  /** Removes a hand entry. */
  async removeHandLog(id: string): Promise<void> {
    const store = getStore();
    if (!store.removeHandLog) return removeLog(id);
    await store.removeHandLog(requireUser().id, id);
  },

  /** Saves the day's step count. null clears it. */
  /** Saves a number for the day on an item (such as minutes of meditation); the day counts as done when it's above 0. */
  async setAmount(date: string, categoryId: string, amount: number, done?: boolean): Promise<{ checkIn: CheckIn }> {
    if (!isDate(date)) throw new Error("date must be YYYY-MM-DD.");
    if (!Number.isFinite(amount) || amount < 0 || amount > 200000) throw new Error("Enter a number from 0 to 200,000.");
    // Whole numbers: the Sheet reads a number cell only when it is a whole number.
    const value = Math.round(amount);
    return { checkIn: await getStore().setCheckIn(requireUser().id, date, categoryId, done ?? value > 0, value) };
  },

  async setSteps(date: string, categoryId: string, steps: number | null): Promise<{ checkIn: CheckIn }> {
    if (!isDate(date)) throw new Error("date must be YYYY-MM-DD.");
    const value = steps ?? 0;
    if (!Number.isInteger(value) || value < 0 || value > MAX_STEPS) {
      throw new Error(`Enter a whole number of steps from 0 to ${MAX_STEPS.toLocaleString()}.`);
    }
    return { checkIn: await getStore().setCheckIn(requireUser().id, date, categoryId, value > 0, value) };
  },
};
