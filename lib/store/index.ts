import { isDemo } from "../demo";
import { demoStore } from "./demo";
import { memoryStore } from "./memory";
import { withStartOver } from "./healthFrom";
import { forgetSheetRead, setStartDay, sheetsStore } from "./sheets";
import type { Store } from "./types";
import { watched } from "./watch";

/**
 * In demo mode (?demo=1, see lib/demo.ts): made-up sample data kept in this tab only, never the Sheet.
 * Otherwise uses the Google Sheet (through its Apps Script web app) when NEXT_PUBLIC_APPS_SCRIPT_URL is set at
 * build time, or, in development only, keeps data in this browser so the app can be tried without any Google setup.
 */
/** The real page's store: the Sheet, with a person's start-over day applied (lib/store/healthFrom.ts). */
const realStore = withStartOver(sheetsStore, () => forgetSheetRead("settings"), setStartDay);

export function getStore(): Store {
  if (isDemo()) return watched(demoStore, true);
  if (process.env.NEXT_PUBLIC_APPS_SCRIPT_URL) return watched(realStore, false);
  if (process.env.NODE_ENV !== "production") return watched(memoryStore, false);
  throw new Error("This copy of the app was built without the Sheet's script address. See README: Setup.");
}
