"use client";

import { isDemo } from "./demo";
import { withBase } from "./paths";

/**
 * Google sign-in for the real page. Off until NEXT_PUBLIC_GOOGLE_CLIENT_ID is set at build time (the repository
 * variable GOOGLE_CLIENT_ID), and never on the demo, which keeps working with no sign-in.
 *
 * Signing in sends the whole page to Google and back (OpenID Connect, response_type=id_token): Google returns an ID
 * token for the person's Google account in the address's #fragment on /signin/, which a static site can read. Jan 2
 * (his call): Google's popup button left a white page on his phone ("It should not take go to blank page"), and a
 * popup can't report back from a home screen icon or another app's browser at all. Every call to the Sheet script
 * carries the token, and the script checks it itself (apps-script/SignIn.gs, verifyIdToken_), so the script address
 * alone opens nobody's data. A token lasts about an hour; a new one comes silently from Google (Google Identity
 * Services, no popup) while the person stays signed in to Google in this browser, and otherwise they press the
 * button again.
 *
 * Needs the sign-in page's address in the Google client's Authorized redirect URIs, exactly, with its last slash
 * (docs/google-sign-in.md).
 */

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
// Jan 2: new names, so every browser starts signed out with the full-page sign-in (the popup's sign-ins are dropped).
const TOKEN_KEY = "accountability:google-id-token";
const LIVE_KEY = "accountability:google-live";
const ACCOUNT_KEY = "accountability:google-person";
const PENDING_KEY = "accountability:google-pending";
const OLD_KEYS = ["accountability:google-token", "accountability:google-account"];
if (typeof window !== "undefined") {
  try {
    OLD_KEYS.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Storage blocked: nothing was kept either.
  }
}

export type GoogleAccount = { id: string; name: string; email: string };

type Gis = {
  accounts: {
    id: {
      initialize(o: Record<string, unknown>): void;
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

/** What the token says about itself (unchecked; the script checks the signature). */
function claims(token: string): Record<string, unknown> | null {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const o = JSON.parse(atob(part + "===".slice((part.length + 3) % 4)));
    return o && typeof o === "object" ? o : null;
  } catch {
    return null;
  }
}

function expiry(token: string): number {
  return Number(claims(token)?.exp) * 1000 || 0;
}

function keepToken(token: string) {
  try {
    localStorage.setItem(TOKEN_KEY, JSON.stringify(token));
  } catch {
    // Storage blocked: the token still serves this page.
  }
}

function keptToken(): string | null {
  const t = read<string>(TOKEN_KEY);
  return typeof t === "string" && expiry(t) - Date.now() > 2 * 60 * 1000 ? t : null;
}

let gisLoad: Promise<Gis> | null = null;
let waiting: ((token: string | null) => void)[] = [];

/** Loads Google's sign-in script once and sets it up, for the silent renewal only (no button, no popup). */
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
  if (token) keepToken(token);
  const list = waiting;
  waiting = [];
  list.forEach((f) => f(token));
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

function random(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** The address Google sends the person back to. It must be in the client's Authorized redirect URIs, exactly. */
export function signInReturnAddress(): string {
  return window.location.origin + withBase("/signin/");
}

/**
 * Sends this page to Google to sign in (the button's press). A one-time nonce and state stay in this tab until
 * Google sends the person back, so a token that this page didn't ask for is never used.
 */
export function startSignIn(): void {
  const nonce = random();
  const state = random();
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({ nonce, state }));
  } catch {
    throw new Error("This browser won't let the app remember you. Allow site data and try again.");
  }
  const q = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: signInReturnAddress(),
    response_type: "id_token",
    scope: "openid email profile",
    nonce,
    state,
    prompt: "select_account",
  });
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${q.toString()}`);
}

export type SignInReturn = { token: string } | { error: string };

/**
 * On the sign-in page after Google sends the person back: takes the token (or Google's error) out of the address
 * at once, so it never stays in the address bar or the history, and checks it belongs to the sign-in this tab
 * started. Null when the page wasn't opened by Google.
 */
export function takeSignInReturn(): SignInReturn | null {
  const hash = window.location.hash;
  if (!/^#(.*&)?(id_token|error|state)=/.test(hash)) return null;
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  const p = new URLSearchParams(hash.slice(1));
  let pending: { nonce?: unknown; state?: unknown } | null = null;
  try {
    pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null");
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    pending = null;
  }
  const error = p.get("error");
  if (error) {
    return { error: error === "access_denied" ? "Sign-in was cancelled. Press Continue with Google to try again." : "Google couldn't sign you in. Please try again." };
  }
  const token = p.get("id_token");
  if (!token || !pending || typeof pending.state !== "string" || p.get("state") !== pending.state) {
    return { error: "That sign-in didn't start on this page. Please try again." };
  }
  const c = claims(token);
  const iss = c?.iss;
  if (!c || c.nonce !== pending.nonce || c.aud !== CLIENT_ID || (iss !== "https://accounts.google.com" && iss !== "accounts.google.com") || expiry(token) < Date.now()) {
    return { error: "That sign-in couldn't be checked. Please try again." };
  }
  keepToken(token);
  return { token };
}

/** Another app's built-in browser, where Google turns sign-in away (it allows only real browsers). */
export function inAppBrowser(): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Snapchat|musical_ly|TikTok|LinkedInApp|Twitter|Pinterest/i.test(navigator.userAgent);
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
