import { memoryStore } from "./memory";
import { sheetsStore } from "./sheets";
import type { Store } from "./types";

export * from "./types";

/**
 * Uses the Google Sheet (through its Apps Script web app) when APPS_SCRIPT_URL is set. Otherwise, in development only,
 * falls back to an in-memory store so the app can be tried without any Google setup.
 */
export function getStore(): Store {
  if (process.env.APPS_SCRIPT_URL) return sheetsStore;
  if (process.env.NODE_ENV !== "production") return memoryStore;
  throw new Error("APPS_SCRIPT_URL is not set. See README: Setup.");
}
