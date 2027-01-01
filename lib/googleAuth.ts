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

/** True on the real page once a Google client ID is built in. */
export function googleSignInOn(): boolean {
  return !!CLIENT_ID && !isDemo();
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

/** Forgets a token the script turned away, so the next call asks Google for a new one. */
export function dropToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Nothing kept.
  }
}
