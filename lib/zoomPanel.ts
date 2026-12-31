/**
 * Goal progress demo (his Dec 30 calls): tapping a comic panel flies into it. The panel grows from its spot
 * until it fills the screen, then its detail page shows. Going back reverses it: the screen shrinks back into
 * the very panel it came from, from the back arrow or the browser's back button.
 */
import { isDemo } from "./demo";

const KEY = "zoom-panel";
const PAPER = "#fffdf7";
const MS = 460;
const EASE = "cubic-bezier(0.65, 0, 0.25, 1)";

type Saved = { key: string; t: number; back?: boolean };
const read = (): Saved | null => {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || "null") as Saved | null;
    return s && Date.now() - s.t < 60 * 60 * 1000 ? s : null;
  } catch {
    return null;
  }
};
const write = (s: Saved | null) => {
  try {
    if (s) sessionStorage.setItem(KEY, JSON.stringify(s));
    else sessionStorage.removeItem(KEY);
  } catch {}
};
// Dec 31 (his call): "I don't like the zoom in zoom out animation anymore." The demo opens and closes detail pages
// with a plain switch; the real-data pages keep the zoom until he moves them over.
const still = () => typeof window !== "undefined" && (isDemo() || window.matchMedia("(prefers-reduced-motion: reduce)").matches);

/** Scale and shift that make a box of this size cover the whole screen from its center. */
function cover(r: DOMRect) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const s = Math.max(vw / r.width, vh / r.height) * 1.08;
  return `translate(${vw / 2 - (r.left + r.width / 2)}px, ${vh / 2 - (r.top + r.height / 2)}px) scale(${s})`;
}

function cloneAt(el: HTMLElement, r: DOMRect) {
  const c = el.cloneNode(true) as HTMLElement;
  c.removeAttribute("data-tap");
  c.setAttribute("aria-hidden", "true");
  c.tabIndex = -1;
  Object.assign(c.style, {
    position: "fixed",
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    margin: "0",
    zIndex: "10001",
    transformOrigin: "center center",
    pointerEvents: "none",
    animation: "none",
    willChange: "transform",
  });
  return c;
}

function paper(start = 1) {
  const p = document.createElement("div");
  p.setAttribute("data-zoom-paper", "");
  Object.assign(p.style, { position: "fixed", inset: "0", background: PAPER, zIndex: "10000", opacity: String(start), pointerEvents: "none", transition: "opacity 0.3s ease" });
  document.body.appendChild(p);
  return p;
}

/** Fly into a panel, then open its page. */
export function zoomInto(el: HTMLElement, key: string, open: () => void) {
  write({ key, t: Date.now() });
  if (still()) return open();
  const r = el.getBoundingClientRect();
  const c = cloneAt(el, r);
  const inside = Array.from(c.children) as HTMLElement[];
  document.body.appendChild(c);
  el.style.visibility = "hidden";
  const from = window.location.pathname;
  requestAnimationFrame(() => {
    c.style.transition = `transform ${MS}ms ${EASE}`;
    c.style.transform = cover(r);
    for (const k of inside) {
      k.style.transition = `opacity ${MS * 0.6}ms ease ${MS * 0.3}ms`;
      k.style.opacity = "0";
    }
  });
  window.setTimeout(() => {
    const p = paper();
    c.remove();
    open();
    // Once the detail page is in, the paper fades away to show it.
    const began = Date.now();
    const wait = window.setInterval(() => {
      if (window.location.pathname === from && Date.now() - began < 3000) return;
      window.clearInterval(wait);
      window.setTimeout(() => {
        p.style.opacity = "0";
        window.setTimeout(() => p.remove(), 320);
      }, 140);
    }, 40);
  }, MS);
}

/** The detail page is closing: cover the screen so the way back starts from a full page. */
export function leavingPanelPage() {
  const s = read();
  if (!s || still()) return;
  write({ ...s, back: true, t: Date.now() });
  const p = paper();
  const lift = () => {
    if (!p.isConnected) return;
    p.style.opacity = "0";
    window.setTimeout(() => p.remove(), 320);
  };
  // Only the way back to the comic pages zooms; anywhere else, take the paper away at once.
  window.setTimeout(() => {
    // The dashboard lives at the app's root and at /progress/.
    if (!/^(\/accountability)?\/(progress\/?)?$/.test(window.location.pathname)) {
      write({ key: s.key, t: s.t });
      lift();
    }
  }, 60);
  // Safety: never leave the paper up if the comic page doesn't come back.
  window.setTimeout(lift, 2500);
}

/** The detail page now shows another goal of the section; the way back lands on that goal's panel. */
export function zoomPanelIs(key: string) {
  const s = read();
  if (s) write({ ...s, key });
}

/** Back on the comic pages: shrink from the full screen into the panel it came from. */
export function zoomBackIfReturning(root: HTMLElement | null) {
  const s = read();
  const papers = Array.from(document.querySelectorAll<HTMLElement>("[data-zoom-paper]"));
  const done = () => papers.forEach((p) => p.remove());
  if (!s?.back) return done();
  write({ key: s.key, t: s.t });
  const el = root?.querySelector<HTMLElement>(`[data-zoom="${CSS.escape(s.key)}"]`);
  if (!el || still()) {
    papers.forEach((p) => (p.style.opacity = "0"));
    return window.setTimeout(done, 320);
  }
  // On a phone the panel may sit on the other page of the spread: show that page first, with no slide.
  const page = el.closest("article");
  if (root && page) {
    const shift = page.getBoundingClientRect().left - root.getBoundingClientRect().left;
    if (Math.abs(shift) > 2) root.scrollTo({ left: root.scrollLeft + shift, behavior: "instant" as ScrollBehavior });
  }
  const r = el.getBoundingClientRect();
  const c = cloneAt(el, r);
  const inside = Array.from(c.children) as HTMLElement[];
  c.style.transform = cover(r);
  for (const k of inside) k.style.opacity = "0";
  document.body.appendChild(c);
  el.style.visibility = "hidden";
  done();
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      c.style.transition = `transform ${MS}ms ${EASE}`;
      c.style.transform = "none";
      for (const k of inside) {
        k.style.transition = `opacity ${MS * 0.5}ms ease ${MS * 0.4}ms`;
        k.style.opacity = "";
      }
    }),
  );
  window.setTimeout(() => {
    el.style.visibility = "";
    c.remove();
  }, MS + 40);
}
