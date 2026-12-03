import { newId as randomUUID } from "../id";
import {
  Category,
  CheckIn,
  DEFAULT_CATEGORIES,
  Store,
  User,
  categoryName,
  countsByDefault,
  finishersFrom,
  WEIGHT_ITEM_NAME,
} from "./types";
import type { FavoriteWorkout, WorkoutLog } from "../workouts";
import { WEIGHT_ROW_ID, type WeightEntry } from "../weight";

type StoredCategory = Category & { userId: string; archived: boolean };
type StoredCheckIn = CheckIn & { userId: string };

type Data = {
  users: Map<string, User>;
  categories: StoredCategory[];
  checkIns: StoredCheckIn[];
  favorites: (FavoriteWorkout & { userId: string })[];
  logs: (WorkoutLog & { userId: string })[];
  watching: { userId: string; otherId: string; createdAt: string }[];
  weights: (WeightEntry & { userId: string })[];
  settings: { userId: string; key: string; value: string }[];
};

const KEY = "accountability:dev-data";

/** Kept in this browser's storage so it survives page reloads while you try the app. */
function load(): Data {
  const empty: Data = { users: new Map(), categories: [], checkIns: [], favorites: [], logs: [], watching: [], weights: [], settings: [] };
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    if (!raw) return empty;
    const v = JSON.parse(raw);
    return { ...empty, ...v, users: new Map(v.users ?? []) };
  } catch {
    return empty;
  }
}

const data: Data = load();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...data, users: [...data.users] }));
  } catch {
    // Storage blocked: data lasts until the page reloads.
  }
}

const own = <T extends { userId: string }>({ userId: _, ...rest }: T) => rest;

const strip = ({ id, name, sortOrder, counts, createdAt }: StoredCategory): Category => ({
  id,
  name: categoryName(name),
  sortOrder,
  counts: counts ?? countsByDefault(name),
  createdAt,
});

/** Store for local development without a Google Sheet. Data stays in this browser only. */
export const memoryStore: Store = {
  async getUser(id) {
    return data.users.get(id) ?? null;
  },

  async createUser(id, name) {
    const now = new Date().toISOString();
    const user: User = { id, name, createdAt: now };
    data.users.set(id, user);
    DEFAULT_CATEGORIES.forEach((n, i) =>
      data.categories.push({
        id: randomUUID(),
        userId: id,
        name: n,
        sortOrder: i,
        archived: false,
        counts: countsByDefault(n),
        createdAt: now,
      }),
    );
    save();
    return user;
  },

  async listCategories(userId) {
    return data.categories
      .filter((c) => c.userId === userId && !c.archived)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(strip);
  },

  async getCategory(userId, id) {
    const c = data.categories.find((x) => x.userId === userId && x.id === id && !x.archived);
    return c ? strip(c) : null;
  },

  async addCategory(userId, name, counts) {
    const mine = data.categories.filter((c) => c.userId === userId);
    const c: StoredCategory = {
      id: randomUUID(),
      userId: userId,
      name,
      sortOrder: mine.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0),
      archived: false,
      counts,
      createdAt: new Date().toISOString(),
    };
    data.categories.push(c);
    save();
    return strip(c);
  },

  async removeCategory(userId, id) {
    const c = data.categories.find((x) => x.userId === userId && x.id === id && !x.archived);
    if (!c) return false;
    c.archived = true;
    save();
    return true;
  },

  async setCategoryCounts(userId, id, counts) {
    const c = data.categories.find((x) => x.userId === userId && x.id === id && !x.archived);
    if (!c) return false;
    c.counts = counts;
    save();
    return true;
  },

  async listCheckIns(userId, from, to) {
    return data.checkIns
      .filter((c) => c.userId === userId && c.date >= from && c.date <= to)
      .map(own);
  },

  async listFinishers(from, to) {
    const counting = new Map<string, Set<string>>();
    for (const c of data.categories) {
      if (c.archived || !(c.counts ?? countsByDefault(c.name))) continue;
      if (!counting.has(c.userId)) counting.set(c.userId, new Set());
      counting.get(c.userId)!.add(c.id);
    }
    const doneRows = [
      ...data.checkIns.filter((c) => c.done && c.date >= from && c.date <= to),
      // A saved weight marks the Weight item done that day (only that, never the pounds).
      ...data.weights
        .filter((w) => w.date >= from && w.date <= to)
        .map((w) => ({ userId: w.userId, date: w.date, categoryId: WEIGHT_ROW_ID })),
    ];
    return finishersFrom([...data.users.values()], counting, doneRows);
  },

  async setCheckIn(userId, date, categoryId, done, value) {
    const updatedAt = new Date().toISOString();
    const checkIn: CheckIn = { date, categoryId, done, updatedAt };
    if (typeof value === "number") {
      checkIn.value = value;
      checkIn.done = value > 0;
    }
    const i = data.checkIns.findIndex((c) => c.userId === userId && c.date === date && c.categoryId === categoryId);
    if (i >= 0) data.checkIns[i] = { ...checkIn, userId };
    else data.checkIns.push({ ...checkIn, userId });
    save();
    return checkIn;
  },

  async listHealthSteps() {
    // Only the Sheet receives counts from the iPhone Shortcut.
    return [];
  },

  async listWeights(userId, from, to) {
    return data.weights
      .filter((w) => w.userId === userId && w.date >= from && w.date <= to)
      .map(own)
      .sort((a, b) => a.date.localeCompare(b.date));
  },

  async setWeight(userId, date, lb) {
    data.weights = data.weights.filter((w) => !(w.userId === userId && w.date === date));
    const entry = lb === null ? null : { date, lb, updatedAt: new Date().toISOString() };
    if (entry) data.weights.push({ ...entry, userId });
    save();
    return entry;
  },

  async ensureCategory(userId, name) {
    const mine = data.categories.filter((c) => c.userId === userId);
    if (mine.some((c) => categoryName(c.name).toLowerCase() === categoryName(name).toLowerCase())) return;
    await this.addCategory(userId, name, countsByDefault(name));
  },

  async ensureWeightItem(userId) {
    if (data.categories.some((c) => c.userId === userId && c.id === WEIGHT_ROW_ID)) return;
    const mine = data.categories.filter((c) => c.userId === userId);
    data.categories.push({
      id: WEIGHT_ROW_ID,
      userId,
      name: WEIGHT_ITEM_NAME,
      sortOrder: mine.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0),
      archived: false,
      counts: false,
      createdAt: new Date().toISOString(),
    });
    save();
  },

  async restoreWeightItem(userId, counts) {
    let c = data.categories.find((x) => x.userId === userId && x.id === WEIGHT_ROW_ID);
    if (!c) {
      await this.ensureWeightItem(userId);
      c = data.categories.find((x) => x.userId === userId && x.id === WEIGHT_ROW_ID)!;
    }
    c.archived = false;
    c.counts = counts;
    save();
    return strip(c);
  },

  async listWatching(userId) {
    return data.watching
      .filter((w) => w.userId === userId && data.users.has(w.otherId))
      .map((w) => data.users.get(w.otherId)!);
  },

  async watch(userId, otherId) {
    if (data.watching.some((w) => w.userId === userId && w.otherId === otherId)) return;
    data.watching.push({ userId, otherId, createdAt: new Date().toISOString() });
    save();
  },

  async unwatch(userId, otherId) {
    const i = data.watching.findIndex((w) => w.userId === userId && w.otherId === otherId);
    if (i < 0) return false;
    data.watching.splice(i, 1);
    save();
    return true;
  },

  async listFavorites(userId) {
    return data.favorites.filter((f) => f.userId === userId).map(own);
  },

  async addFavorite(userId, fav) {
    const f = { ...fav, id: randomUUID(), createdAt: new Date().toISOString(), userId: userId };
    data.favorites.push(f);
    save();
    return own(f);
  },

  async removeFavorite(userId, id) {
    const i = data.favorites.findIndex((f) => f.userId === userId && f.id === id);
    if (i < 0) return false;
    data.favorites.splice(i, 1);
    save();
    return true;
  },

  async updateFavoriteItems(userId, id, items) {
    const f = data.favorites.find((x) => x.userId === userId && x.id === id);
    if (!f) return false;
    f.items = items;
    save();
    return true;
  },

  async restoreFavorite(userId, fav) {
    if (data.favorites.some((f) => f.userId === userId && f.id === fav.id)) return;
    data.favorites.push({ ...fav, userId });
    save();
  },

  async listWorkoutLogs(userId, limit) {
    return data.logs
      .filter((l) => l.userId === userId)
      .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
      .slice(0, limit)
      .map(own);
  },

  async addWorkoutLog(userId, log) {
    const l = { ...log, id: randomUUID(), createdAt: new Date().toISOString(), userId: userId };
    data.logs.push(l);
    save();
    return own(l);
  },

  async removeWorkoutLog(userId, id) {
    const i = data.logs.findIndex((l) => l.userId === userId && l.id === id);
    if (i < 0) return false;
    data.logs.splice(i, 1);
    save();
    return true;
  },

  async restoreWorkoutLog(userId, log) {
    if (data.logs.some((l) => l.userId === userId && l.id === log.id)) return;
    data.logs.push({ ...log, userId });
    save();
  },

  async updateWorkoutLog(userId, id, log) {
    const l = data.logs.find((x) => x.userId === userId && x.id === id);
    if (!l) return false;
    l.name = log.name;
    l.items = log.items;
    for (const k of ["minutes", "open", "startedAt", "reopenedAt", "loose"] as const) {
      if (log[k]) (l as Record<string, unknown>)[k] = log[k];
      else delete l[k];
    }
    save();
    return true;
  },

  async setWorkoutLogMinutes(userId, id, minutes) {
    const l = data.logs.find((x) => x.userId === userId && x.id === id);
    if (!l) return false;
    if (minutes) l.minutes = minutes;
    else delete l.minutes;
    save();
    return true;
  },

  async getSetting(userId, key) {
    return data.settings.find((r) => r.userId === userId && r.key === key)?.value ?? null;
  },

  async setSetting(userId, key, value) {
    const row = data.settings.find((r) => r.userId === userId && r.key === key);
    if (row) row.value = value;
    else data.settings.push({ userId, key, value });
    save();
  },
};
