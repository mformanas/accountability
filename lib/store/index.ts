import { memoryStore } from "./memory";
import { withStartOver } from "./healthFrom";
import { forgetSheetRead, setStartDay, sheetsStore, startChecking } from "./sheets";
import type { Store } from "./types";
import { watched } from "./watch";

/**
 * On the test site (lib/site.ts): made-up sample data kept in this tab only, never the Sheet.
 * Otherwise uses the Google Sheet (through its Apps Script web app) when NEXT_PUBLIC_APPS_SCRIPT_URL is set at
 * build time, or, in development only, keeps data in this browser so the app can be tried without any Google setup.
 */
/** The real page's store: the Sheet, with a person's start-over day applied (lib/store/healthFrom.ts). */
const realStore = withStartOver(sheetsStore, () => forgetSheetRead("settings"), setStartDay, startChecking);

export function getStore(): Store {
  // Written out (not IS_TEST from lib/site.ts) so the real build drops the sample data altogether.
  if (process.env.NEXT_PUBLIC_SITE === "test") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { demoStore } = require("./demo") as typeof import("./demo");
    return watched(demoStore, true);
  }
  if (process.env.NEXT_PUBLIC_APPS_SCRIPT_URL) return watched(realStore, false);
  if (process.env.NODE_ENV !== "production") return watched(memoryStore, false);
  throw new Error("This copy of the app was built without the Sheet's script address. See README: Setup.");
}
