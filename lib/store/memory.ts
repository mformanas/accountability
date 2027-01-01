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

export type MemoryData = {
  users: Map<string, User>;
  categories: StoredCategory[];
  checkIns: StoredCheckIn[];
  favorites: (FavoriteWorkout & { userId: string })[];
  logs: (WorkoutLog & { userId: string })[];
  watching: { userId: string; otherId: string; createdAt: string }[];
  weights: (WeightEntry & { userId: string })[];
  settings: { userId: string; key: string; value: string }[];
};
type Data = MemoryData;
export type { StoredCategory, StoredCheckIn };

export const emptyData = (): Data => ({
  users: new Map(),
  categories: [],
  checkIns: [],
  favorites: [],
  logs: [],
  watching: [],
  weights: [],
  settings: [],
});

/** Where a browser-only store keeps its data: which storage, under which key, and what to start with. */
type Keep = { storage: () => Storage | undefined; key: string; start?: () => Data };

function loadFrom({ storage, key, start }: Keep): Data {
  try {
    const raw = storage()?.getItem(key);
    if (raw) {
      const v = JSON.parse(raw);
      return { ...emptyData(), ...v, users: new Map(v.users ?? []) };
    }
  } catch {
    // Storage blocked or garbled: start over.
  }
  return start ? start() : emptyData();
}

function saveTo({ storage, key }: Keep, data: Data) {
  try {
    storage()?.setItem(key, JSON.stringify({ ...data, users: [...data.users] }));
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

/** A store whose data lives only in this browser (read on first use, written after each change). */
export function browserStore(keep: Keep): Store {
  let held: Data | null = null;
  const db = () => (held ??= loadFrom(keep));
  const save = () => saveTo(keep, db());
  return {
  async getUser(id) {
    return db().users.get(id) ?? null;
  },

  async createUser(id, name) {
    const now = new Date().toISOString();
    const user: User = { id, name, createdAt: now };
    db().users.set(id, user);
    DEFAULT_CATEGORIES.forEach((n, i) =>
      db().categories.push({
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

  async setUserName(id, name) {
    const u = db().users.get(id);
    if (u) u.name = name;
  },

  async listCategories(userId) {
    return db().categories
      .filter((c) => c.userId === userId && !c.archived)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(strip);
  },

  async getCategory(userId, id) {
    const c = db().categories.find((x) => x.userId === userId && x.id === id && !x.archived);
    return c ? strip(c) : null;
  },

  async addCategory(userId, name, counts) {
    const mine = db().categories.filter((c) => c.userId === userId);
    const c: StoredCategory = {
      id: randomUUID(),
      userId: userId,
      name,
      sortOrder: mine.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0),
      archived: false,
      counts,
      createdAt: new Date().toISOString(),
    };
    db().categories.push(c);
    save();
    return strip(c);
  },

  async removeCategory(userId, id) {
    const c = db().categories.find((x) => x.userId === userId && x.id === id && !x.archived);
    if (!c) return false;
    c.archived = true;
    save();
    return true;
  },

  async setCategoryCounts(userId, id, counts) {
    const c = db().categories.find((x) => x.userId === userId && x.id === id && !x.archived);
    if (!c) return false;
    c.counts = counts;
    save();
    return true;
  },

  async listCheckIns(userId, from, to) {
    return db().checkIns
      .filter((c) => c.userId === userId && c.date >= from && c.date <= to)
      .map(own);
  },

  async listFinishers(from, to) {
    const counting = new Map<string, Set<string>>();
    for (const c of db().categories) {
      if (c.archived || !(c.counts ?? countsByDefault(c.name))) continue;
      if (!counting.has(c.userId)) counting.set(c.userId, new Set());
      counting.get(c.userId)!.add(c.id);
    }
    const doneRows = [
      ...db().checkIns.filter((c) => c.done && c.date >= from && c.date <= to),
      // A saved weight marks the Weight item done that day (only that, never the pounds).
      ...db().weights
        .filter((w) => w.date >= from && w.date <= to)
        .map((w) => ({ userId: w.userId, date: w.date, categoryId: WEIGHT_ROW_ID })),
    ];
    return finishersFrom([...db().users.values()], counting, doneRows);
  },

  async setCheckIn(userId, date, categoryId, done, value) {
    const updatedAt = new Date().toISOString();
    const checkIn: CheckIn = { date, categoryId, done, updatedAt };
    if (typeof value === "number") {
      checkIn.value = value;
      // A number counts the day done when it's above 0, unless the caller says not done yet (a daily
      // minimum not reached, in the demo).
      checkIn.done = done && value > 0;
    }
    const i = db().checkIns.findIndex((c) => c.userId === userId && c.date === date && c.categoryId === categoryId);
    if (i >= 0) db().checkIns[i] = { ...checkIn, userId };
    else db().checkIns.push({ ...checkIn, userId });
    save();
    return checkIn;
  },

  async listHealthSteps() {
    // Only the Sheet receives counts from the Health Sync iPhone app.
    return [];
  },

  async listHealthRows() {
    return { daily: [], workouts: [], sleep: [] };
  },

  async listWeights(userId, from, to) {
    return db().weights
      .filter((w) => w.userId === userId && w.date >= from && w.date <= to)
      .map(own)
      .sort((a, b) => a.date.localeCompare(b.date));
  },

  async setWeight(userId, date, lb) {
    db().weights = db().weights.filter((w) => !(w.userId === userId && w.date === date));
    const entry = lb === null ? null : { date, lb, updatedAt: new Date().toISOString() };
    if (entry) db().weights.push({ ...entry, userId });
    save();
    return entry;
  },

  async ensureCategory(userId, name) {
    const mine = db().categories.filter((c) => c.userId === userId);
    if (mine.some((c) => categoryName(c.name).toLowerCase() === categoryName(name).toLowerCase())) return;
    await this.addCategory(userId, name, countsByDefault(name));
  },

  async ensureWeightItem(userId) {
    if (db().categories.some((c) => c.userId === userId && c.id === WEIGHT_ROW_ID)) return;
    const mine = db().categories.filter((c) => c.userId === userId);
    db().categories.push({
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
    let c = db().categories.find((x) => x.userId === userId && x.id === WEIGHT_ROW_ID);
    if (!c) {
      await this.ensureWeightItem(userId);
      c = db().categories.find((x) => x.userId === userId && x.id === WEIGHT_ROW_ID)!;
    }
    c.archived = false;
    c.counts = counts;
    save();
    return strip(c);
  },

  async listWatching(userId) {
    return db().watching
      .filter((w) => w.userId === userId && db().users.has(w.otherId))
      .map((w) => db().users.get(w.otherId)!);
  },

  async watch(userId, otherId) {
    if (db().watching.some((w) => w.userId === userId && w.otherId === otherId)) return;
    db().watching.push({ userId, otherId, createdAt: new Date().toISOString() });
    save();
  },

  async unwatch(userId, otherId) {
    const i = db().watching.findIndex((w) => w.userId === userId && w.otherId === otherId);
    if (i < 0) return false;
    db().watching.splice(i, 1);
    save();
    return true;
  },

  async listFavorites(userId) {
    return db().favorites.filter((f) => f.userId === userId).map(own);
  },

  async addFavorite(userId, fav) {
    const f = { ...fav, id: randomUUID(), createdAt: new Date().toISOString(), userId: userId };
    db().favorites.push(f);
    save();
    return own(f);
  },

  async removeFavorite(userId, id) {
    const i = db().favorites.findIndex((f) => f.userId === userId && f.id === id);
    if (i < 0) return false;
    db().favorites.splice(i, 1);
    save();
    return true;
  },

  async updateFavoriteItems(userId, id, items) {
    const f = db().favorites.find((x) => x.userId === userId && x.id === id);
    if (!f) return false;
    f.items = items;
    save();
    return true;
  },

  async renameFavorite(userId, id, name) {
    const f = db().favorites.find((x) => x.userId === userId && x.id === id);
    if (!f) return false;
    f.name = name;
    save();
    return true;
  },

  async restoreFavorite(userId, fav) {
    if (db().favorites.some((f) => f.userId === userId && f.id === fav.id)) return;
    db().favorites.push({ ...fav, userId });
    save();
  },

  async listWorkoutLogs(userId, limit) {
    return db().logs
      .filter((l) => l.userId === userId)
      .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
      .slice(0, limit)
      .map(own);
  },

  async addWorkoutLog(userId, log) {
    const l = { ...log, id: randomUUID(), createdAt: new Date().toISOString(), userId: userId };
    db().logs.push(l);
    save();
    return own(l);
  },

  async removeWorkoutLog(userId, id) {
    const i = db().logs.findIndex((l) => l.userId === userId && l.id === id);
    if (i < 0) return false;
    db().logs.splice(i, 1);
    save();
    return true;
  },

  async restoreWorkoutLog(userId, log) {
    if (db().logs.some((l) => l.userId === userId && l.id === log.id)) return;
    db().logs.push({ ...log, userId });
    save();
  },

  async updateWorkoutLog(userId, id, log) {
    const l = db().logs.find((x) => x.userId === userId && x.id === id);
    if (!l) return false;
    l.name = log.name;
    l.items = log.items;
    for (const k of ["minutes", "open", "startedAt", "reopenedAt", "loose", "note"] as const) {
      if (log[k]) (l as Record<string, unknown>)[k] = log[k];
      else delete l[k];
    }
    save();
    return true;
  },

  async setWorkoutLogMinutes(userId, id, minutes) {
    const l = db().logs.find((x) => x.userId === userId && x.id === id);
    if (!l) return false;
    if (minutes) l.minutes = minutes;
    else delete l.minutes;
    save();
    return true;
  },

  async listHealthWorkouts() {
    return [];
  },

  async setHealthLink(userId, logId, healthId, link) {
    const l = db().logs.find((x) => x.userId === userId && x.id === logId);
    if (!l) return false;
    const without = (list?: string[]) => (list ?? []).filter((x) => x !== healthId);
    if (link) {
      for (const o of db().logs) if (o.userId === userId && o.id !== logId) o.healthLinks = without(o.healthLinks);
      l.healthLinks = [...without(l.healthLinks), healthId];
      l.healthOff = without(l.healthOff);
    } else {
      l.healthLinks = without(l.healthLinks);
      l.healthOff = [...without(l.healthOff), healthId];
    }
    save();
    return true;
  },

  async getSetting(userId, key) {
    return db().settings.find((r) => r.userId === userId && r.key === key)?.value ?? null;
  },

  async setSetting(userId, key, value) {
    const row = db().settings.find((r) => r.userId === userId && r.key === key);
    if (row) row.value = value;
    else db().settings.push({ userId, key, value });
    save();
  },
};
}

/** Store for local development without a Google Sheet. Data stays in this browser only. */
export const memoryStore: Store = browserStore({
  storage: () => (typeof localStorage === "undefined" ? undefined : localStorage),
  key: "accountability:dev-data",
});
