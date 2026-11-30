import { memoryStore } from "./memory";
import { sheetsStore } from "./sheets";
import type { Store } from "./types";

export * from "./types";

/**
 * Uses Google Sheets when SPREADSHEET_ID is set. Otherwise, in development only,
 * falls back to an in-memory store so the app can be tried without any Google setup.
 */
export function getStore(): Store {
  if (process.env.SPREADSHEET_ID) return sheetsStore;
  if (process.env.NODE_ENV !== "production") return memoryStore;
  throw new Error("SPREADSHEET_ID is not set. See README: Google Sheets setup.");
}
