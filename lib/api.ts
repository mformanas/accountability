// Small client-side fetch helpers.
import type { Category, CheckIn } from "./store/types";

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

export const api = {
  categories: () =>
    fetch("/api/categories").then((r) => json<{ categories: Category[] }>(r)).then((r) => r.categories),
  addCategory: (name: string) =>
    fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    })
      .then((r) => json<{ category: Category }>(r))
      .then((r) => r.category),
  removeCategory: (id: string) =>
    fetch(`/api/categories/${encodeURIComponent(id)}`, { method: "DELETE" }).then((r) => json<void>(r)),
  checkIns: (from: string, to: string) =>
    fetch(`/api/checkins?from=${from}&to=${to}`)
      .then((r) => json<{ checkIns: CheckIn[] }>(r))
      .then((r) => r.checkIns),
  setCheckIn: (date: string, categoryId: string, done: boolean) =>
    fetch("/api/checkins", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, categoryId, done }),
    }).then((r) => json<{ checkIn: CheckIn }>(r)),
};
