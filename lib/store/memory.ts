import { newId as randomUUID } from "../id";
import { Category, CheckIn, DEFAULT_CATEGORIES, Store, User, categoryName, countsByDefault, WEIGHT_ITEM_NAME } from "./types";
import type { FavoriteWorkout, WorkoutLog } from "../workouts";
import { WEIGHT_ROW_ID, type WeightEntry } from "../weight";
import { choicesFrom, isHealthLog, kindOf, linkHealth, type HealthRecord } from "../healthLink";

type StoredCategory = Category & { userId: string; archived: boolean };
type StoredCheckIn = CheckIn & { userId: string };

export type MemoryData = {
  users: Map<string, User>;
  categories: StoredCategory[];
  checkIns: StoredCheckIn[];
  favorites: (FavoriteWorkout & { userId: string })[];
  logs: (WorkoutLog & { userId: string })[];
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

/**
 * The Apple Health workouts kept in this store: every log whose id starts "health-", as a record to pair with. Its
 * time is when it started, or when it was saved if that was on its own day.
 */
function healthRecordsOf(logs: WorkoutLog[]): HealthRecord[] {
  const out: HealthRecord[] = [];
  for (const l of logs) {
    const item = l.items[0];
    if (!isHealthLog(l) || !item) continue;
    const start = l.startedAt ?? (l.createdAt.slice(0, 10) === l.date ? l.createdAt : undefined);
    const minutes = l.minutes ?? item.minutes ?? 0;
    const end = start && minutes ? new Date(Date.parse(start) + minutes * 60_000).toISOString() : undefined;
    out.push({ healthId: l.id.slice("health-".length), date: l.date, start, end, name: l.name, kind: kindOf(item.exerciseId), item });
  }
  return out;
}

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

  async listCheckIns(userId, from, to) {
    return db().checkIns
      .filter((c) => c.userId === userId && c.date >= from && c.date <= to)
      .map(own);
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

  async listWorkoutLogs(userId, limit) {
    const logs = db().logs
      .filter((l) => l.userId === userId)
      .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
      .map(own);
    // Typed workouts joined with Apple Health ones the same way as on the real page (lib/healthLink.ts), so a linked
    // pair is one entry here too.
    return linkHealth(logs.map((log) => ({ log })), healthRecordsOf(logs)).logs.slice(0, limit);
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

  async listHealthWorkouts(userId, from, to = from) {
    const logs = db().logs.filter((l) => l.userId === userId).map(own);
    const records = healthRecordsOf(logs);
    const joined = linkHealth(logs.map((log) => ({ log })), records);
    return choicesFrom(records, joined.owner, joined.logs, from, to);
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
