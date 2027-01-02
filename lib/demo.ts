// Demo mode: the app shows made-up sample data kept in this browser tab only, so the screens (Stats above
// all) can be seen full. It never reads or writes the Google Sheet or the person's own copies on this device.
//
// Jan 2: only the test site (built from the test branch, lib/site.ts) has it, always on; the real app has none.
// ?demo=empty opens an empty demo instead: the same checklist with no workouts, ticks or weigh-ins, to try
// things from scratch. ?demo=1 brings the sample data back. Switching between the two starts the demo afresh.
// ?demo=new (Jan 1) walks through the app as someone who has never used it: the name page, the first-time setup, then
// their own dashboard. It keeps its data beside the sample's, so going back with ?demo=1 finds the sample as it was.

import { IS_TEST } from "./site";

const FLAG = "accountability:demo";
/** Set while the demo is the empty one. */
const EMPTY = "accountability:demo-empty";
/** The demo's own data, kept in this tab's session storage (lib/store/demo.ts). */
export const DEMO_DATA_KEY = "accountability:demo-data-v8";

/** Set while the demo shows the app to someone new. */
const NEW = "accountability:demo-new";
/** What that new person typed and set, apart from the sample data. */
export const NEW_DATA_KEY = "accountability:demo-new-data";
/** The name they typed. */
const NEW_NAME = "accountability:demo-new-name";
/** The new person's quick logs (lib/quickLog.ts). */
const NEW_LOG = "accountability:demo-quicklog:new";

/** Where the ninja's tour of the app is (lib/guidedTour.ts). */
export const TOUR_KEY = "accountability:demo-tour";

/** The made-up person the demo shows. */
export const DEMO_USER = { id: "demo", name: "Demo" } as const;
/** Fixed id of the demo's Workout item, so a link can open its page straight away. */
export const DEMO_WORKOUT_ID = "demo-workout";

const session = (): Storage | undefined => {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
};

/** Whether this tab is showing the demo. Reads ?demo=1 / ?demo=0 in the address first. */
export function isDemo(): boolean {
  // Jan 2 (his call): no demo on the real app; the test site (built from the test branch) is always sample data.
  if (!IS_TEST) return false;
  if (typeof window === "undefined") return false;
  let asked: string | null = null;
  try {
    asked = new URLSearchParams(window.location.search).get("demo");
  } catch {
    // No address to read.
  }
  const s = session();
  if (asked === "new") {
    try {
      s?.setItem(NEW, "1");
      s?.setItem(FLAG, "1");
    } catch {
      // Storage blocked: the demo shows while ?demo=new stays in the address.
    }
    return true;
  }
  if (asked === "1" || asked === "empty") {
    try {
      s?.removeItem(NEW);
      const wantEmpty = asked === "empty";
      if ((s?.getItem(EMPTY) === "1") !== wantEmpty) {
        // Switching between the sample and the empty demo: start afresh.
        s?.removeItem(DEMO_DATA_KEY);
        dropUnsent(s);
        if (wantEmpty) s?.setItem(EMPTY, "1");
        else s?.removeItem(EMPTY);
      }
      s?.setItem(FLAG, "1");
    } catch {
      // Storage blocked: the demo shows while ?demo=1 stays in the address.
    }
    return true;
  }
  // The test site has no way out of the sample data: it never reads or writes the Sheet.
  try {
    s?.setItem(FLAG, "1");
  } catch {
    // Storage blocked: still sample data.
  }
  return true;
}

/** Demo goal changes not yet saved (lib/unsent.ts keeps them under this start) go with the demo's data. */
function dropUnsent(s: Storage | undefined) {
  if (!s) return;
  const keys: string[] = [];
  for (let i = 0; i < s.length; i++) if (s.key(i)?.startsWith("accountability:cache:unsent:")) keys.push(s.key(i)!);
  for (const k of keys) s.removeItem(k);
}

/** Ends the demo in this tab and throws away its sample data. */
export function leaveDemo() {
  const s = session();
  try {
    s?.removeItem(FLAG);
    s?.removeItem(EMPTY);
    s?.removeItem(DEMO_DATA_KEY);
    s?.removeItem(NEW);
    dropUnsent(s);
  } catch {
    // Nothing stored.
  }
  forgetNewPerson();
}

/** Whether the demo is showing the app to someone new (?demo=new). */
export function isNewDemo(): boolean {
  if (!isDemo()) return false;
  try {
    if (new URLSearchParams(window.location.search).get("demo") === "new") return true;
  } catch {
    // No address to read.
  }
  try {
    return session()?.getItem(NEW) === "1";
  } catch {
    return false;
  }
}

/** The name the new person typed in the demo, or "" before they have. */
export function newDemoName(): string {
  try {
    return session()?.getItem(NEW_NAME) ?? "";
  } catch {
    return "";
  }
}

export function setNewDemoName(name: string) {
  session()?.setItem(NEW_NAME, name);
}

/** Throws away what the new person typed and set, so the walk-through starts from the name page again. */
export function forgetNewPerson() {
  const s = session();
  try {
    s?.removeItem(NEW_DATA_KEY);
    s?.removeItem(NEW_NAME);
    s?.removeItem(NEW_LOG);
    s?.removeItem(TOUR_KEY);
    dropUnsent(s);
  } catch {
    // Nothing stored.
  }
  try {
    for (const k of ["strength-draft", "workout-tab"]) localStorage.removeItem(`accountability:${k}:demo-new`);
  } catch {
    // Nothing stored.
  }
}

/** The ?demo= value for links inside the demo, so a tap never switches from one kind of demo to another. */
export function demoParam(): "1" | "empty" | "new" {
  return isNewDemo() ? "new" : isEmptyDemo() ? "empty" : "1";
}

/** For keys of things kept on this device: one set for real use, one for the demo, one for the demo's new person. */
export const deviceScope = () => (!isDemo() ? "real" : isNewDemo() ? "demo-new" : "demo");
/** Where an unfinished strength workout, and the Log a workout tab last used, are kept on this device. */
export const strengthDraftKey = (scope = deviceScope()) => `accountability:strength-draft:${scope}`;
export const workoutTabKey = (scope = deviceScope()) => `accountability:workout-tab:${scope}`;

/** Whether the demo is the empty one (?demo=empty). */
export function isEmptyDemo(): boolean {
  if (!isDemo()) return false;
  try {
    if (new URLSearchParams(window.location.search).get("demo") === "empty") return true;
  } catch {
    // No address to read.
  }
  try {
    return session()?.getItem(EMPTY) === "1";
  } catch {
    return false;
  }
}

export const demoSessionStorage = session;
