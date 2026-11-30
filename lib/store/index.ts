import { memoryStore } from "./memory";
import { sheetsStore } from "./sheets";
import type { Store } from "./types";

export * from "./types";

/**
 * Uses the Google Sheet (through its Apps Script web app) when NEXT_PUBLIC_APPS_SCRIPT_URL is set at build time.
 * Otherwise, in development only, keeps data in this browser so the app can be tried without any Google setup.
 */
export function getStore(): Store {
  if (process.env.NEXT_PUBLIC_APPS_SCRIPT_URL) return sheetsStore;
  if (process.env.NODE_ENV !== "production") return memoryStore;
  throw new Error("This copy of the app was built without the Sheet's script address. See README: Setup.");
}
