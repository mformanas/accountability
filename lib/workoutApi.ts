// Client-side helpers for the Workout page.
import type { FavoriteWorkout, WorkoutItem, WorkoutLog } from "./workouts";

async function json<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    window.location.href = "/signin";
    throw new Error("Your session ended. Please sign in again.");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Something went wrong (${res.status}).`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const workoutApi = {
  favorites: () =>
    fetch("/api/workouts/favorites").then((r) => json<{ favorites: FavoriteWorkout[] }>(r)).then((r) => r.favorites),
  favoriteQuick: (quickId: string) =>
    post("/api/workouts/favorites", { quickId }).then((r) => json<{ favorite: FavoriteWorkout }>(r)).then((r) => r.favorite),
  saveCustom: (name: string, items: WorkoutItem[]) =>
    post("/api/workouts/favorites", { name, items }).then((r) => json<{ favorite: FavoriteWorkout }>(r)).then((r) => r.favorite),
  removeFavorite: (id: string) =>
    fetch(`/api/workouts/favorites/${encodeURIComponent(id)}`, { method: "DELETE" }).then((r) => json<void>(r)),
  logs: (limit = 10) =>
    fetch(`/api/workouts/logs?limit=${limit}`).then((r) => json<{ logs: WorkoutLog[] }>(r)).then((r) => r.logs),
  log: (body: { date: string; name: string; mode: "quick" | "manual"; items: WorkoutItem[]; categoryId: string }) =>
    post("/api/workouts/logs", body).then((r) => json<{ log: WorkoutLog }>(r)).then((r) => r.log),
};
