// Data calls for the calendar and categories. They go straight to the Sheet's script from the browser,
// and only ever touch the rows of the person using this browser.
import { isDate, requireUser } from "./session";
import { getStore } from "./store";
import type { Category, CheckIn } from "./store/types";

export const api = {
  categories: (): Promise<Category[]> => getStore().listCategories(requireUser().id),

  category: (id: string): Promise<Category | null> => getStore().getCategory(requireUser().id, id),

  async addCategory(raw: string): Promise<Category> {
    const user = requireUser();
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) throw new Error("Enter a category name.");
    if (name.length > 40) throw new Error("Keep the name to 40 characters or fewer.");
    const store = getStore();
    const existing = await store.listCategories(user.id);
    if (existing.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      throw new Error(`You already have a category called ${name}.`);
    }
    return store.addCategory(user.id, name);
  },

  async removeCategory(id: string): Promise<void> {
    if (!(await getStore().removeCategory(requireUser().id, id))) throw new Error("Category not found.");
  },

  checkIns(from: string, to: string): Promise<CheckIn[]> {
    if (!isDate(from) || !isDate(to)) return Promise.reject(new Error("Dates must be YYYY-MM-DD."));
    return getStore().listCheckIns(requireUser().id, from, to);
  },

  async setCheckIn(date: string, categoryId: string, done: boolean): Promise<{ checkIn: CheckIn }> {
    if (!isDate(date)) throw new Error("date must be YYYY-MM-DD.");
    return { checkIn: await getStore().setCheckIn(requireUser().id, date, categoryId, done) };
  },
};
