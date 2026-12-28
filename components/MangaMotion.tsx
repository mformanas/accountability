"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { currentTheme } from "@/lib/theme";

/**
 * Anime-style motion for the manga theme: big numbers count up and land with a punch; taps on the main controls
 * are hits (a slash, an impact ring and a sound-effect word); each page opens with one impact flash; and big
 * moments (a goal met, the main button, a tick, a refresh) shake the page. Does nothing unless the manga theme
 * is on and the person allows motion. The CSS side (panels, lettering, charts) lives in app/theme-manga.css.
 */

const NUMBER_SELECTOR =
  ".totals strong, .stats dd:not(.stat-sub), .record-list strong, .health-big strong, .detail-rows dd, .trend-value, .bar-value";
const TAP_SELECTOR =
  ".primary-button, .quick-chip, .range-switch button, .type-switch button, .app-tab, .checklist input, .cheer, .text-button, .zone-row, .data-refresh-button, .habit-sessions button";
/** Taps that count as a big moment and shake the page. */
const QUAKE_SELECTOR = ".primary-button, .checklist input, .data-refresh-button";
const SFX = ["POW!", "BAM!", "WHAM!", "ZOOM!", "SMASH!", "BOOM!"];
/** A single number, then optional words with no more digits: "215,950", "36.8", "144 bpm avg". */
const SIMPLE_NUMBER = /^([\d,]*\d)(\.\d+)?(\D*)$/;
const COUNT_MS = 650;

type Count = { written: string; frame: number };

const motionOn = () => currentTheme() === "manga" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Adds a short-lived effect element to the page, gone once its animation is over. */
const spawn = (className: string, ms: number, setup?: (el: HTMLElement) => void) => {
  const el = document.createElement("span");
  el.className = className;
  el.setAttribute("aria-hidden", "true");
  setup?.(el);
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), ms);
  return el;
};

let lastQuake = 0;
/** Shakes the page once; quakes closer than a second apart are skipped so it never rattles. */
const quake = (delay = 0) => {
  const now = performance.now();
  if (now - lastQuake < 1000) return;
  lastQuake = now;
  window.setTimeout(() => {
    const main = document.getElementById("main");
    if (!main) return;
    main.classList.remove("m-quake");
    void main.offsetWidth;
    main.classList.add("m-quake");
    window.setTimeout(() => main.classList.remove("m-quake"), 420);
  }, delay);
};

export function MangaMotion() {
  const pathname = usePathname();

  // Each page opens with one impact flash and a slash across the screen.
  useEffect(() => {
    if (!motionOn()) return;
    spawn("m-flash", 450);
  }, [pathname]);

  useEffect(() => {
    if (!motionOn()) return;

    const counts = new WeakMap<Element, Count>();
    const settled = new WeakMap<Element, string>();

    const countUp = (el: Element) => {
      if (el.childNodes.length !== 1 || el.firstChild?.nodeType !== Node.TEXT_NODE) return;
      const original = el.textContent ?? "";
      const text = original.trim();
      const running = counts.get(el);
      if (running && running.written === el.textContent) return; // our own write
      if (!running && settled.get(el) === text) return; // already shown, unchanged
      const m = SIMPLE_NUMBER.exec(text);
      if (!m) return;
      const whole = m[1];
      const decimals = m[2] ? m[2].length - 1 : 0;
      const grouped = whole.includes(",");
      const target = Number(whole.replace(/,/g, "") + (m[2] ?? ""));
      if (!Number.isFinite(target) || target === 0) {
        settled.set(el, text);
        return;
      }
      const suffix = m[3];
      const node = el.firstChild as Text;
      const format = (v: number) =>
        (grouped
          ? v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
          : v.toFixed(decimals)) + suffix;
      if (running) cancelAnimationFrame(running.frame);
      const start = performance.now();
      const state: Count = { written: "", frame: 0 };
      counts.set(el, state);
      const step = (now: number) => {
        // Someone else (the app) changed the text: let it win.
        if (state.written && node.nodeValue !== state.written) {
          counts.delete(el);
          countUp(el);
          return;
        }
        const t = Math.max(0, Math.min(1, (now - start) / COUNT_MS));
        const eased = 1 - Math.pow(1 - t, 3);
        const value = t < 1 ? target * eased : target;
        state.written = t < 1 ? format(value) : original;
        node.nodeValue = state.written;
        if (t < 1) {
          state.frame = requestAnimationFrame(step);
        } else {
          counts.delete(el);
          settled.set(el, text);
          el.classList.remove("m-punch");
          void (el as HTMLElement).offsetWidth;
          el.classList.add("m-punch");
        }
      };
      state.frame = requestAnimationFrame(step);
    };

    const scan = (root: ParentNode) => {
      if (root instanceof Element && root.matches(NUMBER_SELECTOR)) countUp(root);
      root.querySelectorAll?.(NUMBER_SELECTOR).forEach(countUp);
      // A goal met on screen is a big moment: shake as its burst lands.
      if ((root instanceof Element && root.matches(".total-done")) || root.querySelector?.(".total-done")) quake(750);
    };
    scan(document);

    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "characterData") {
          const el = r.target.parentElement;
          if (el?.matches(NUMBER_SELECTOR)) countUp(el);
        } else {
          r.addedNodes.forEach((n) => {
            if (n.nodeType === Node.ELEMENT_NODE) scan(n as Element);
            else if (n.parentElement?.matches(NUMBER_SELECTOR)) countUp(n.parentElement);
          });
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    const onClick = (e: MouseEvent) => {
      const target = (e.target as Element | null)?.closest(TAP_SELECTOR);
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const x = e.clientX || rect.left + rect.width / 2;
      const y = e.clientY || rect.top + rect.height / 2;
      const word =
        target instanceof HTMLInputElement && target.type === "checkbox"
          ? target.checked
            ? "DONE!"
            : "UNDO!"
          : SFX[Math.floor(Math.random() * SFX.length)];
      spawn("m-slash", 380, (el) => {
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        el.style.setProperty("--ang", `${Math.round(-35 + Math.random() * 25)}deg`);
      });
      spawn("m-ring", 450, (el) => {
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
      });
      spawn("m-sfx", 650, (el) => {
        el.textContent = word;
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        el.style.setProperty("--tilt", `${Math.round(Math.random() * 24 - 12)}deg`);
      });
      if (target.matches(QUAKE_SELECTOR) && !(target instanceof HTMLInputElement && !target.checked)) quake();
    };
    document.addEventListener("click", onClick, true);

    return () => {
      observer.disconnect();
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  return null;
}
