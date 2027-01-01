"use client";

import { isDemo } from "./demo";

/**
 * Google sign-in for the real page. Off until NEXT_PUBLIC_GOOGLE_CLIENT_ID is set at build time (the repository
 * variable GOOGLE_CLIENT_ID), and never on the demo, which keeps working with no sign-in.
 *
 * Sign in with Google (Google Identity Services) gives the page an ID token for the person's Google account. Every
 * call to the Sheet script carries it, and the script checks it itself (apps-script/Code.gs, verifyIdToken_), so
 * the script address alone no longer opens anyone's data. A token lasts about an hour; a new one comes silently
 * from Google while the person stays signed in to Google in this browser.
 */

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
const TOKEN_KEY = "accountability:google-token";
const LIVE_KEY = "accountability:google-live";
const ACCOUNT_KEY = "accountability:google-account";

export type GoogleAccount = { id: string; name: string; email: string };

type Gis = {
  accounts: {
    id: {
      initialize(o: Record<string, unknown>): void;
      renderButton(el: HTMLElement, o: Record<string, unknown>): void;
      prompt(cb?: (n: { isNotDisplayed?: () => boolean; isSkippedMoment?: () => boolean }) => void): void;
      disableAutoSelect(): void;
    };
  };
};
declare global {
  interface Window {
    google?: Gis;
  }
}

/** True on the real page once a Google client ID is built in (the script may not check sign-in yet). */
export function googleBuiltIn(): boolean {
  return !!CLIENT_ID && !isDemo();
}

/**
 * True once the Sheet script has been seen checking sign-in. Until then the page keeps working the old way, so the
 * web setting can go live before the script and the real page is never locked out in between.
 */
export function googleSignInOn(): boolean {
  if (!googleBuiltIn()) return false;
  try {
    return localStorage.getItem(LIVE_KEY) === "1";
  } catch {
    return false;
  }
}

function setLive(on: boolean) {
  try {
    if (on) localStorage.setItem(LIVE_KEY, "1");
    else localStorage.removeItem(LIVE_KEY);
  } catch {
    // Storage blocked: the page asks the script again next time.
  }
}

let probe: Promise<boolean> | null = null;

/**
 * Asks the script once per page load, with no token, whether it checks sign-in: a script that does answers
 * "Sign in again."; one that doesn't (switched off, or an older version) answers something else. Skipped once seen on.
 */
export function checkScriptSignIn(): Promise<boolean> {
  if (!googleBuiltIn()) return Promise.resolve(false);
  if (googleSignInOn()) return Promise.resolve(true);
  if (probe) return probe;
  const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL || "";
  probe = fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "whoami" }),
    redirect: "follow",
    cache: "no-store",
  })
    .then((r) => r.json())
    .then((d: { ok?: boolean; error?: unknown }) => {
      const on = d.ok === false && d.error === "Sign in again.";
      setLive(on);
      return on;
    })
    .catch(() => false);
  return probe;
}

/** The script turned out not to check sign-in (it was rolled back): back to the old way on this browser. */
export function scriptSignInGone() {
  setLive(false);
  probe = null;
}

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

/** The person signed in on this browser, as the script named them (null when nobody is). */
export function googleAccount(): GoogleAccount | null {
  const a = read<GoogleAccount>(ACCOUNT_KEY);
  return a && typeof a.id === "string" && a.id ? a : null;
}

function expiry(token: string): number {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return Number(JSON.parse(atob(part)).exp) * 1000 || 0;
  } catch {
    return 0;
  }
}

function keptToken(): string | null {
  const t = read<string>(TOKEN_KEY);
  return typeof t === "string" && expiry(t) - Date.now() > 2 * 60 * 1000 ? t : null;
}

let gisLoad: Promise<Gis> | null = null;
let waiting: ((token: string | null) => void)[] = [];
let onButton: ((token: string) => void) | null = null;

/** Loads Google's sign-in script once and sets it up. */
function loadGis(): Promise<Gis> {
  if (gisLoad) return gisLoad;
  gisLoad = new Promise<Gis>((resolve, reject) => {
    const ready = () => {
      const g = window.google as Gis;
      g.accounts.id.initialize({
        client_id: CLIENT_ID,
        auto_select: true,
        use_fedcm_for_prompt: true,
        callback: (r: { credential?: string }) => gotToken(r.credential ?? null),
      });
      resolve(g);
    };
    if (window.google?.accounts?.id) return ready();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = ready;
    s.onerror = () => {
      gisLoad = null;
      reject(new Error("Google sign-in didn't load. Check the connection and try again."));
    };
    document.head.appendChild(s);
  });
  return gisLoad;
}

function gotToken(token: string | null) {
  if (token) {
    try {
      localStorage.setItem(TOKEN_KEY, JSON.stringify(token));
    } catch {
      // Storage blocked: the token still serves this page.
    }
  }
  const list = waiting;
  waiting = [];
  list.forEach((f) => f(token));
  if (token && onButton) onButton(token);
}

/**
 * A current ID token: the kept one, or a new one from Google without asking (auto sign-in) when the person is
 * still signed in to Google here. Null when Google needs them to press the button again.
 */
export async function idToken(): Promise<string | null> {
  const kept = keptToken();
  if (kept) return kept;
  if (!googleAccount()) return null;
  try {
    const g = await loadGis();
    return await new Promise<string | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), 8000);
      waiting.push((t) => {
        clearTimeout(timer);
        resolve(t);
      });
      g.accounts.id.prompt((n) => {
        if (n.isNotDisplayed?.() || n.isSkippedMoment?.()) gotToken(null);
      });
    });
  } catch {
    return null;
  }
}

/** Draws Google's own button; a press signs in and calls back with the new token. */
export async function drawButton(el: HTMLElement, onToken: (token: string) => void): Promise<void> {
  const g = await loadGis();
  onButton = onToken;
  g.accounts.id.renderButton(el, { type: "standard", theme: "filled_black", size: "large", text: "continue_with", shape: "rectangular" });
}

/** Keeps who the script says this is, after a first sign-in. */
export function keepAccount(a: GoogleAccount) {
  try {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a));
  } catch {
    throw new Error("This browser won't let the app remember you. Allow site data and try again.");
  }
}

/** Signs this browser out: forgets the token and the person, and stops Google from signing in by itself. */
export function signOut() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    // Nothing kept.
  }
  window.google?.accounts?.id?.disableAutoSelect();
}

/**
 * No usable token (Google couldn't renew it, or the script turned it away): forget it and who this was, so the
 * sign-in page shows Google's button instead of sending the person straight back.
 */
export function needSignIn() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    // Nothing kept.
  }
}
