/**
 * Dec 31 (his call): the dashboard Style pick (Poster or Woodblock) carries to every demo page until a refresh.
 * It lives in memory only, so a page refresh starts again on Poster, as he asked for every pick.
 */
let current: "poster" | "wood" = "poster";

export function demoStyle() {
  return current;
}

export function applyDemoStyle() {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-dtheme", current);
}

export function setDemoStyle(v: "poster" | "wood") {
  current = v;
  applyDemoStyle();
}
