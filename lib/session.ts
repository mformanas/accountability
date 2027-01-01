"use client";

import { useEffect, useState } from "react";
import { cleanDisplayName, nameProblem, nameToId } from "./auth";
import { useLive } from "./live";
import { DEMO_USER, isDemo, isNewDemo, newDemoName, setNewDemoName, strengthDraftKey, workoutTabKey } from "./demo";
import { withBase } from "./paths";
import { getStore } from "./store";
import { clearPicks } from "./sessionPick";
import { googleAccount, googleSignInOn, keepAccount, signOut } from "./googleAuth";

export type CurrentUser = { id: string; name: string };

// This browser remembers who's using it until they tap Switch person.
const WHO_KEY = "accountability:who";

/** The person using this browser, or null if nobody has typed a name yet. */
export function getCurrentUser(): CurrentUser | null {
  // The demo's new person is nobody until they type a name, like anyone opening the app for the first time.
  if (isNewDemo()) return newDemoName() ? { id: DEMO_USER.id, name: newDemoName() } : null;
  // The demo shows its made-up person; whoever uses this browser stays remembered for after it.
  if (isDemo()) return { ...DEMO_USER };
  // With Google sign-in on, the person is whoever the script says this Google account is (never a typed name).
  if (googleSignInOn()) {
    const a = googleAccount();
    return a ? { id: a.id, name: a.name } : null;
  }
  try {
    const v = JSON.parse(localStorage.getItem(WHO_KEY) ?? "null");
    if (v && typeof v.typed === "string") {
      const id = nameToId(v.typed);
      if (id) return { id, name: typeof v.shown === "string" && v.shown ? v.shown : v.typed };
    }
  } catch {
    // Storage blocked or garbled: treat as nobody.
  }
  return null;
}

/** The name of the person who uses this browser, even while the demo is on (the demo's Goal progress page shows it). */
export function rememberedName(): string {
  if (isNewDemo()) return newDemoName();
  // Signed in with Google, a name typed here before (or by someone else on this device) no longer counts.
  const g = googleAccount();
  if (googleSignInOn() || (isDemo() && g)) return g?.name ?? "";
  try {
    const v = JSON.parse(localStorage.getItem(WHO_KEY) ?? "null");
    if (v && typeof v.typed === "string") return typeof v.shown === "string" && v.shown ? v.shown : v.typed;
  } catch {
    // Storage blocked or garbled.
  }
  return "";
}

/** Type a name to get in. A name not seen before becomes a new person with the default categories. */
export async function enterName(raw: string): Promise<CurrentUser> {
  const display = cleanDisplayName(raw);
  const problem = nameProblem(display);
  if (problem) throw new Error(problem);
  const id = nameToId(display);
  const store = getStore();
  if (isNewDemo()) {
    // Kept in this tab only: whoever really uses this browser stays remembered.
    if (!(await store.getUser(DEMO_USER.id))) await store.createUser(DEMO_USER.id, display);
    setNewDemoName(display);
    return { id: DEMO_USER.id, name: display };
  }
  const user = (await store.getUser(id)) ?? (await store.createUser(id, display));
  const name = user.name || display;
  try {
    localStorage.setItem(WHO_KEY, JSON.stringify({ typed: display, shown: name }));
  } catch {
    throw new Error("This browser won't let the app remember you. Allow site data and try again.");
  }
  return { id, name };
}

/** The id the script gives a Google account it hasn't seen (apps-script/Code.gs, claimAccount_). Someone from before
 *  Google sign-in keeps the id made from their name, also once their Google account is tied to it. */
const NEW_ACCOUNT = /^u-[0-9a-f]{12}$/;

/** Whether the person here came in as a new Google account, with nothing from before it. */
export function isNewAccount(): boolean {
  return googleSignInOn() && NEW_ACCOUNT.test(googleAccount()?.id ?? "");
}

/** Someone who sees only what they set up themselves: the demo's new person, or a new Google account. */
export const isNewPerson = (): boolean => isNewDemo() || isNewAccount();

/** The setup's name screen: the name came from Google, and this keeps the one they'd rather go by. */
export async function setMyName(raw: string): Promise<void> {
  if (isNewDemo()) return void (await enterName(raw));
  const name = cleanDisplayName(raw);
  const problem = nameProblem(name);
  if (problem) throw new Error(problem);
  const me = googleAccount();
  if (!me) throw new Error("Sign in with Google to continue.");
  if (name === me.name) return;
  await getStore().setUserName(me.id, name);
  keepAccount({ ...me, name });
}

/** Start of every key that holds a copy of someone's data on this device (see lib/localCache.ts). */
export const CACHE_PREFIX = "accountability:cache:";

/** The signed-in person, for data calls. Sends anyone without a name to the name page. */
export function requireUser(): CurrentUser {
  const user = getCurrentUser();
  if (!user) {
    window.location.assign(withBase("/signin/"));
    throw new Error("Type your name first.");
  }
  return user;
}

/** The person using this browser, read after the page loads (undefined until then). */
export function useCurrentUser(): CurrentUser | null | undefined {
  const live = useLive();
  const [user, setUser] = useState<CurrentUser | null | undefined>(() => (live ? getCurrentUser() : undefined));
  useEffect(() => setUser(getCurrentUser()), []);
  return user;
}

export const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/**
 * Sign out with Google sign-in on: forgets the Google account and its token, and everything this browser kept for
 * that person (their copies of data, an unfinished strength workout, the Log a workout tab, the picked periods).
 * The demo's data and the chosen style stay.
 */
export function signOutHere() {
  const id = googleAccount()?.id;
  try {
    const mine = [strengthDraftKey("real"), workoutTabKey("real")];
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && (mine.includes(k) || (id && k.startsWith(CACHE_PREFIX) && k.includes(`:${id}:`)))) localStorage.removeItem(k);
    }
  } catch {
    // Storage blocked: nothing was kept.
  }
  clearPicks();
  signOut();
}
