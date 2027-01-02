// The test site's sample data ("demo" in the code): made-up data kept in this browser tab only, so the screens (Stats
// above all) can be seen full. It never reads or writes the Google Sheet or the person's own copies on this device.
//
// Jan 2: only the test site (built from the test branch, lib/site.ts) has it, always on; the real app has none.
// Jan 2 (his words): "remove the demo from the test link... there is no need to put demo as well. It's confusing." So no
// link says it: the plain address shows the sample data, and the Test box's pick is kept in this tab (showSample below).
// - empty: the same checklist with no workouts, ticks or weigh-ins, to try things from scratch. Switching between the
//   sample and the empty one starts afresh.
// - new (Jan 1): walks through the app as someone who has never used it: the name page, the first-time setup, then their
//   own dashboard. It keeps its data beside the sample's, so going back finds the sample as it was.
// An address can still ask for one (?show=sample, ?show=empty, ?show=new, or an old ?demo=1, empty or new link):
// TEST_LINK_SCRIPT takes it out of the address before the page starts.

import { IS_TEST } from "./site";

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

/** Goal changes not yet saved start with this (lib/unsent.ts). */
const UNSENT = "accountability:cache:unsent:";

/** Where the ninja's tour of the app is (lib/guidedTour.ts). */
export const TOUR_KEY = "accountability:demo-tour";

/** The made-up person the demo shows. */
export const DEMO_USER = { id: "demo", name: "Test" } as const;
/** Fixed id of the demo's Workout item, so a link can open its page straight away. */
export const DEMO_WORKOUT_ID = "demo-workout";

const session = (): Storage | undefined => {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
};

/** Whether this copy shows the sample data. Jan 2 (his call): the test site always does, the real app never does. */
export const isDemo = (): boolean => IS_TEST && typeof window !== "undefined";

export type Sample = "sample" | "empty" | "new";

/** Which of the three the tab shows from now on. Storage blocked: it stays the sample. */
export function showSample(kind: Sample) {
  const s = session();
  try {
    if (kind === "new") return s?.setItem(NEW, "1");
    s?.removeItem(NEW);
    const wantEmpty = kind === "empty";
    if ((s?.getItem(EMPTY) === "1") === wantEmpty) return;
    // Switching between the sample and the empty one: start afresh.
    s?.removeItem(DEMO_DATA_KEY);
    dropUnsent(s);
    if (wantEmpty) s?.setItem(EMPTY, "1");
    else s?.removeItem(EMPTY);
  } catch {
    // Storage blocked.
  }
}

/** Runs in <head> on the test site only: does what showSample does for an address that asks for one, then takes the ask
 *  out of the address, so the links and the address bar stay plain. */
export const TEST_LINK_SCRIPT = `(function(){try{var u=new URL(location.href),p=u.searchParams,q=p.get("show")||p.get("demo"),s=sessionStorage;if(!q)return;if(q==="new")s.setItem("${NEW}","1");else if(q!=="0"){s.removeItem("${NEW}");var e=q==="empty";if((s.getItem("${EMPTY}")==="1")!==e){s.removeItem("${DEMO_DATA_KEY}");Object.keys(s).forEach(function(k){if(k.indexOf("${UNSENT}")===0)s.removeItem(k)});if(e)s.setItem("${EMPTY}","1");else s.removeItem("${EMPTY}")}}p.delete("show");p.delete("demo");history.replaceState(history.state,"",u.pathname+u.search+u.hash)}catch(e){}})();`;

/** Demo goal changes not yet saved (lib/unsent.ts keeps them under this start) go with the demo's data. */
function dropUnsent(s: Storage | undefined) {
  if (!s) return;
  const keys: string[] = [];
  for (let i = 0; i < s.length; i++) if (s.key(i)?.startsWith(UNSENT)) keys.push(s.key(i)!);
  for (const k of keys) s.removeItem(k);
}

/** Whether the demo is showing the app to someone new. */
export function isNewDemo(): boolean {
  if (!isDemo()) return false;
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

/** For keys of things kept on this device: one set for real use, one for the demo, one for the demo's new person. */
export const deviceScope = () => (!isDemo() ? "real" : isNewDemo() ? "demo-new" : "demo");
/** Where an unfinished strength workout, and the Log a workout tab last used, are kept on this device. */
export const strengthDraftKey = (scope = deviceScope()) => `accountability:strength-draft:${scope}`;
export const workoutTabKey = (scope = deviceScope()) => `accountability:workout-tab:${scope}`;

/** Whether the demo is the empty one. */
export function isEmptyDemo(): boolean {
  if (!isDemo()) return false;
  try {
    return session()?.getItem(EMPTY) === "1";
  } catch {
    return false;
  }
}

export const demoSessionStorage = session;
