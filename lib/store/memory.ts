import { randomUUID } from "crypto";
import { Category, CheckIn, DEFAULT_CATEGORIES, Store } from "./types";
import type { FavoriteWorkout, WorkoutLog } from "../workouts";

type StoredCategory = Category & { userEmail: string; archived: boolean };
type StoredCheckIn = CheckIn & { userEmail: string };

type Data = {
  users: Map<string, { name: string; createdAt: string }>;
  categories: StoredCategory[];
  checkIns: StoredCheckIn[];
  favorites: (FavoriteWorkout & { userEmail: string })[];
  logs: (WorkoutLog & { userEmail: string })[];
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

const own = <T extends { userEmail: string }>({ userEmail: _, ...rest }: T) => rest;

const strip = ({ id, name, sortOrder, createdAt }: StoredCategory): Category => ({
  id,
  name,
  sortOrder,
  createdAt,
});

/** In-memory store for local development without a Google Sheet. Data is lost on restart. */
export const memoryStore: Store = {
  async ensureUser(email, name) {
    if (data.users.has(email)) return;
    const now = new Date().toISOString();
    data.users.set(email, { name, createdAt: now });
    DEFAULT_CATEGORIES.forEach((n, i) =>
      data.categories.push({
        id: randomUUID(),
        userEmail: email,
        name: n,
        sortOrder: i,
        archived: false,
        createdAt: now,
      }),
    );
  },

  async listCategories(email) {
    return data.categories
      .filter((c) => c.userEmail === email && !c.archived)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(strip);
  },

  async getCategory(email, id) {
    const c = data.categories.find((x) => x.userEmail === email && x.id === id && !x.archived);
    return c ? strip(c) : null;
  },

  async addCategory(email, name) {
    const mine = data.categories.filter((c) => c.userEmail === email);
    const c: StoredCategory = {
      id: randomUUID(),
      userEmail: email,
      name,
      sortOrder: mine.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0),
      archived: false,
      createdAt: new Date().toISOString(),
    };
    data.categories.push(c);
    return strip(c);
  },

  async removeCategory(email, id) {
    const c = data.categories.find((x) => x.userEmail === email && x.id === id && !x.archived);
    if (!c) return false;
    c.archived = true;
    return true;
  },

  async listCheckIns(email, from, to) {
    return data.checkIns
      .filter((c) => c.userEmail === email && c.date >= from && c.date <= to)
      .map(({ date, categoryId, done, updatedAt }) => ({ date, categoryId, done, updatedAt }));
  },

  async setCheckIn(email, date, categoryId, done) {
    const updatedAt = new Date().toISOString();
    const existing = data.checkIns.find(
      (c) => c.userEmail === email && c.date === date && c.categoryId === categoryId,
    );
    if (existing) {
      existing.done = done;
      existing.updatedAt = updatedAt;
    } else {
      data.checkIns.push({ userEmail: email, date, categoryId, done, updatedAt });
    }
    return { date, categoryId, done, updatedAt };
  },

  async listFavorites(email) {
    return data.favorites.filter((f) => f.userEmail === email).map(own);
  },

  async addFavorite(email, fav) {
    const f = { ...fav, id: randomUUID(), createdAt: new Date().toISOString(), userEmail: email };
    data.favorites.push(f);
    return own(f);
  },

  async removeFavorite(email, id) {
    const i = data.favorites.findIndex((f) => f.userEmail === email && f.id === id);
    if (i < 0) return false;
    data.favorites.splice(i, 1);
    return true;
  },

  async listWorkoutLogs(email, limit) {
    return data.logs
      .filter((l) => l.userEmail === email)
      .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
      .slice(0, limit)
      .map(own);
  },

  async addWorkoutLog(email, log) {
    const l = { ...log, id: randomUUID(), createdAt: new Date().toISOString(), userEmail: email };
    data.logs.push(l);
    return own(l);
  },
};
