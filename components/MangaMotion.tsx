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

  // Home fits every habit on one screen: tell the CSS where the habit list starts and how many habits it holds.
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        // The period switch and the ⋯ menu sit on the title row: say where that row is, from the habits panel.
        const card = document.getElementById("totals-heading")?.closest(".activity-card");
        const row = document.querySelector(".app-tabs-row");
        const refresh = document.querySelector(".data-refresh-button") ?? document.querySelector(".data-refresh");
        if (card && row && refresh) {
          const cr = card.getBoundingClientRect();
          const rr = row.getBoundingClientRect();
          const fr = refresh.getBoundingClientRect();
          root.style.setProperty("--hdr-y", `${Math.round(rr.top + rr.height / 2 - cr.top)}px`);
          root.style.setProperty("--hdr-right", `${Math.round(cr.right - fr.left + 8)}px`);
        }
        const list = document.querySelector(".totals");
        if (!list) return;
        const top = Math.round(list.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(list).translate.split(" ")[1] || "0") || 0));
        if (root.style.getPropertyValue("--totals-top") !== `${top}px`) root.style.setProperty("--totals-top", `${top}px`);
        root.style.setProperty("--habit-count", String(list.children.length));
      });
    };
    fit();
    const mo = new MutationObserver(fit);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(raf);
      mo.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [pathname]);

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
      // A number drawn by a habit scene flies in as dots instead (lib/mangaScenes.ts).
      if (el.matches(".totals li > strong")) return;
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

    // An ink trail: the pointer leaves a fading brush stroke, like a sword swing in a panel.
    const trail = document.createElement("canvas");
    trail.className = "m-trail";
    trail.setAttribute("aria-hidden", "true");
    document.body.appendChild(trail);
    const tctx = trail.getContext("2d")!;
    const pts: { x: number; y: number; t: number }[] = [];
    let trailRaf = 0;
    const sizeTrail = () => {
      const d = Math.min(2, window.devicePixelRatio || 1);
      trail.width = Math.round(window.innerWidth * d);
      trail.height = Math.round(window.innerHeight * d);
      tctx.setTransform(d, 0, 0, d, 0, 0);
    };
    sizeTrail();
    const drawTrail = () => {
      const now = performance.now();
      while (pts.length && now - pts[0].t > 260) pts.shift();
      tctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const ink = getComputedStyle(document.documentElement).getPropertyValue("--m-red").trim() || "#c8102e";
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const life = 1 - (now - b.t) / 260;
        tctx.strokeStyle = i % 3 ? ink : "#ffc400";
        tctx.globalAlpha = Math.max(0, life) * 0.85;
        tctx.lineWidth = 1 + (i / pts.length) * 7 * life;
        tctx.lineCap = "round";
        tctx.beginPath();
        tctx.moveTo(a.x, a.y);
        tctx.lineTo(b.x, b.y);
        tctx.stroke();
      }
      tctx.globalAlpha = 1;
      trailRaf = pts.length ? requestAnimationFrame(drawTrail) : 0;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" && e.buttons === 0) return;
      pts.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (pts.length > 24) pts.shift();
      if (!trailRaf) trailRaf = requestAnimationFrame(drawTrail);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", sizeTrail);

    return () => {
      observer.disconnect();
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", sizeTrail);
      if (trailRaf) cancelAnimationFrame(trailRaf);
      trail.remove();
    };
  }, []);

  return null;
}
