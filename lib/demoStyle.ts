/**
 * Dec 31 (his call): the dashboard Style pick (Poster or Woodblock) carries to every demo page.
 * His words: "once the style is selected and when I'm refreshing the page, it's getting back to the poster style.
 * Once I select the style, it should fix it." So unlike his other picks, this one is kept in localStorage.
 */
import { BAR } from "./theme";

type Look = "poster" | "wood";
const KEY = "demo-style";
let current: Look | null = null;

function read(): Look {
  if (current) return current;
  try {
    // A link can carry the pick (?style=wood or ?style=poster), which is then kept like a pick from the menu.
    const q = typeof location !== "undefined" ? new URLSearchParams(location.search).get("style") : null;
    if (q === "wood" || q === "poster") localStorage.setItem(KEY, q);
    const v = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    current = v === "wood" ? "wood" : "poster";
  } catch {
    current = "poster";
  }
  return current;
}

export function demoStyle(): Look {
  return read();
}

export function applyDemoStyle() {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-dtheme", read());
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[read()]);
}

export function setDemoStyle(v: Look) {
  current = v;
  try { localStorage.setItem(KEY, v); } catch { /* private mode: keep it in memory */ }
  applyDemoStyle();
  // Dec 31: the pick now lives in the three-dot menu, so tell the dashboard it changed.
  try { window.dispatchEvent(new CustomEvent("demo-style", { detail: v })); } catch { /* no window */ }
}
