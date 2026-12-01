// Data calls for the calendar and categories. They go straight to the Sheet's script from the browser,
// and only ever touch the rows of the person using this browser.
import { isDate, requireUser } from "./session";
import { getStore } from "./store";
import { STEPS_CATEGORY, categoryName, type Category, type CheckIn, type Finisher } from "./store/types";

// Once per page load per person: give people who joined before Steps existed a Steps item.
// A Steps item they removed stays removed (ensureCategory also looks at removed ones).
const ensured = new Map<string, Promise<void>>();
function ensureSteps(userId: string) {
  if (!ensured.has(userId)) {
    ensured.set(
      userId,
      getStore()
        .ensureCategory(userId, STEPS_CATEGORY)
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
    await ensureSteps(id);
    return getStore().listCategories(id);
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

  /** Other people who finished their day in this range: names and dates only, no items. */
  async othersFinished(from: string, to: string): Promise<Finisher[]> {
    if (!isDate(from) || !isDate(to)) throw new Error("Dates must be YYYY-MM-DD.");
    const me = requireUser().id;
    return (await getStore().listFinishers(from, to)).filter((f) => f.userId !== me);
  },

  async setCheckIn(date: string, categoryId: string, done: boolean): Promise<{ checkIn: CheckIn }> {
    if (!isDate(date)) throw new Error("date must be YYYY-MM-DD.");
    return { checkIn: await getStore().setCheckIn(requireUser().id, date, categoryId, done) };
  },

  /** Saves the day's step count. null clears it. */
  async setSteps(date: string, categoryId: string, steps: number | null): Promise<{ checkIn: CheckIn }> {
    if (!isDate(date)) throw new Error("date must be YYYY-MM-DD.");
    const value = steps ?? 0;
    if (!Number.isInteger(value) || value < 0 || value > MAX_STEPS) {
      throw new Error(`Enter a whole number of steps from 0 to ${MAX_STEPS.toLocaleString()}.`);
    }
    return { checkIn: await getStore().setCheckIn(requireUser().id, date, categoryId, value > 0, value) };
  },
};
