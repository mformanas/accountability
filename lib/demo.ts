// Demo mode: the app shows made-up sample data kept in this browser tab only, so the screens (Stats above
// all) can be seen full. It never reads or writes the Google Sheet or the person's own copies on this device.
//
// Turned on by opening any page with ?demo=1 (it then stays on in this tab as you move around),
// turned off with ?demo=0 or the "Leave demo" button. Closing the tab ends it too.
// ?demo=empty opens an empty demo instead: the same checklist with no workouts, ticks or weigh-ins, to try
// things from scratch. ?demo=1 brings the sample data back. Switching between the two starts the demo afresh.

const FLAG = "accountability:demo";
/** Set while the demo is the empty one. */
const EMPTY = "accountability:demo-empty";
/** The demo's own data, kept in this tab's session storage (lib/store/demo.ts). */
export const DEMO_DATA_KEY = "accountability:demo-data-v4";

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
  if (typeof window === "undefined") return false;
  let asked: string | null = null;
  try {
    asked = new URLSearchParams(window.location.search).get("demo");
  } catch {
    // No address to read.
  }
  const s = session();
  if (asked === "1" || asked === "empty") {
    try {
      const wantEmpty = asked === "empty";
      if ((s?.getItem(EMPTY) === "1") !== wantEmpty) {
        // Switching between the sample and the empty demo: start afresh.
        s?.removeItem(DEMO_DATA_KEY);
        if (wantEmpty) s?.setItem(EMPTY, "1");
        else s?.removeItem(EMPTY);
      }
      s?.setItem(FLAG, "1");
    } catch {
      // Storage blocked: the demo shows while ?demo=1 stays in the address.
    }
    return true;
  }
  if (asked === "0") {
    leaveDemo();
    return false;
  }
  try {
    return s?.getItem(FLAG) === "1";
  } catch {
    return false;
  }
}

/** Ends the demo in this tab and throws away its sample data. */
export function leaveDemo() {
  const s = session();
  try {
    s?.removeItem(FLAG);
    s?.removeItem(EMPTY);
    s?.removeItem(DEMO_DATA_KEY);
  } catch {
    // Nothing stored.
  }
}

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
