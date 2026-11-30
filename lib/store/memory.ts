import { randomUUID } from "crypto";
import { Category, CheckIn, DEFAULT_CATEGORIES, Store, User } from "./types";
import type { FavoriteWorkout, WorkoutLog } from "../workouts";

type StoredCategory = Category & { userId: string; archived: boolean };
type StoredCheckIn = CheckIn & { userId: string };

type Data = {
  users: Map<string, User>;
  categories: StoredCategory[];
  checkIns: StoredCheckIn[];
  favorites: (FavoriteWorkout & { userId: string })[];
  logs: (WorkoutLog & { userId: string })[];
};

// Kept on globalThis so data survives hot reloads in `next dev`.
const g = globalThis as unknown as { __accountabilityMemory?: Data };
const data: Data = (g.__accountabilityMemory ??= {
  users: new Map(),
  categories: [],
  checkIns: [],
  favorites: [],
  logs: [],
});
data.favorites ??= [];
data.logs ??= [];

const own = <T extends { userId: string }>({ userId: _, ...rest }: T) => rest;

const strip = ({ id, name, sortOrder, createdAt }: StoredCategory): Category => ({
  id,
  name,
  sortOrder,
  createdAt,
});

/** In-memory store for local development without a Google Sheet. Data is lost on restart. */
export const memoryStore: Store = {
  async getUser(id) {
    return data.users.get(id) ?? null;
  },

  async createUser(id, name, passcodeHash) {
    const now = new Date().toISOString();
    const user: User = { id, name, passcodeHash, createdAt: now };
    data.users.set(id, user);
    DEFAULT_CATEGORIES.forEach((n, i) =>
      data.categories.push({
        id: randomUUID(),
        userId: id,
        name: n,
        sortOrder: i,
        archived: false,
        createdAt: now,
      }),
    );
    return user;
  },

  async setPasscode(id, passcodeHash) {
    const u = data.users.get(id);
    if (u) u.passcodeHash = passcodeHash;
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

  async addCategory(userId, name) {
    const mine = data.categories.filter((c) => c.userId === userId);
    const c: StoredCategory = {
      id: randomUUID(),
      userId: userId,
      name,
      sortOrder: mine.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0),
      archived: false,
      createdAt: new Date().toISOString(),
    };
    data.categories.push(c);
    return strip(c);
  },

  async removeCategory(userId, id) {
    const c = data.categories.find((x) => x.userId === userId && x.id === id && !x.archived);
    if (!c) return false;
    c.archived = true;
    return true;
  },

  async listCheckIns(userId, from, to) {
    return data.checkIns
      .filter((c) => c.userId === userId && c.date >= from && c.date <= to)
      .map(({ date, categoryId, done, updatedAt }) => ({ date, categoryId, done, updatedAt }));
  },

  async setCheckIn(userId, date, categoryId, done) {
    const updatedAt = new Date().toISOString();
    const existing = data.checkIns.find(
      (c) => c.userId === userId && c.date === date && c.categoryId === categoryId,
    );
    if (existing) {
      existing.done = done;
      existing.updatedAt = updatedAt;
    } else {
      data.checkIns.push({ userId: userId, date, categoryId, done, updatedAt });
    }
    return { date, categoryId, done, updatedAt };
  },

  async listFavorites(userId) {
    return data.favorites.filter((f) => f.userId === userId).map(own);
  },

  async addFavorite(userId, fav) {
    const f = { ...fav, id: randomUUID(), createdAt: new Date().toISOString(), userId: userId };
    data.favorites.push(f);
    return own(f);
  },

  async removeFavorite(userId, id) {
    const i = data.favorites.findIndex((f) => f.userId === userId && f.id === id);
    if (i < 0) return false;
    data.favorites.splice(i, 1);
    return true;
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
    return own(l);
  },
};
