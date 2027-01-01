"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { currentTheme } from "@/lib/theme";

/**
 * Numbers count up when they appear or change. Jan 1 (his rule: "only the number should roll... Do not do any other
 * animation" and "don't show pow or anything like that"): the old tap hits, sound-effect words, page flash, shakes
 * and ink trail are gone. Does nothing unless the person allows motion.
 */

const NUMBER_SELECTOR =
  ".totals strong, .stats dd:not(.stat-sub), .record-list strong, .health-big strong, .detail-rows dd, .trend-value, .bar-value";
const SIMPLE_NUMBER = /^([\d,]*\d)(\.\d+)?(\D*)$/;
const COUNT_MS = 650;

type Count = { written: string; frame: number; timer: number };

const motionOn = () => currentTheme() === "manga" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function MangaMotion() {
  const pathname = usePathname();

  // Home fits every habit on one screen: tell the CSS where the habit list starts and how many habits it holds.
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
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

  useEffect(() => {
    if (!motionOn()) return;

    const counts = new WeakMap<Element, Count>();
    const settled = new WeakMap<Element, string>();
    // Jan 1 (second look): the real number must never wait on the roll. A roll starts from the number shown before
    // (not from 0), a timer puts the real text back even when frames stall, and when the app writes a new value
    // mid-roll the new value shows at once instead of the roll starting over from 0.
    const parse = (text: string) => {
      const m = SIMPLE_NUMBER.exec(text);
      if (!m) return null;
      const n = Number(m[1].replace(/,/g, "") + (m[2] ?? ""));
      return Number.isFinite(n) ? { m, n } : null;
    };

    const countUp = (el: Element) => {
      if (el.childNodes.length !== 1 || el.firstChild?.nodeType !== Node.TEXT_NODE) return;
      // A number drawn by a habit scene flies in as dots instead (lib/mangaScenes.ts).
      if (el.matches(".totals li > strong")) return;
      const original = el.textContent ?? "";
      const text = original.trim();
      const running = counts.get(el);
      if (running && running.written === el.textContent) return; // our own write
      if (!running && settled.get(el) === text) return; // already shown, unchanged
      if (running) {
        // The app changed the value mid-roll: show it as it is.
        cancelAnimationFrame(running.frame);
        clearTimeout(running.timer);
        counts.delete(el);
        settled.set(el, text);
        return;
      }
      const parsed = parse(text);
      if (!parsed || parsed.n === 0) {
        settled.set(el, text);
        return;
      }
      const { m, n: target } = parsed;
      const before = settled.get(el);
      // Jan 1 (last list): a side panel or pop-up shows its numbers as they are the moment it opens. A roll from 0
      // there read as "0 mi, 0 bpm" on a run that had both. Numbers in a panel still roll when they change in place.
      if (before == null && el.closest('dialog, [role="dialog"], [role="complementary"]')) {
        settled.set(el, text);
        return;
      }
      const from = before != null ? parse(before)?.n ?? 0 : 0;
      settled.set(el, text);
      if (from === target) return;
      const whole = m[1];
      const decimals = m[2] ? m[2].length - 1 : 0;
      const grouped = whole.includes(",");
      const suffix = m[3];
      const node = el.firstChild as Text;
      const format = (v: number) =>
        (grouped
          ? v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
          : v.toFixed(decimals)) + suffix;
      const start = performance.now();
      const state: Count = { written: "", frame: 0, timer: 0 };
      counts.set(el, state);
      const finish = () => {
        cancelAnimationFrame(state.frame);
        clearTimeout(state.timer);
        if (counts.get(el) !== state) return;
        counts.delete(el);
        if (node.nodeValue === state.written) node.nodeValue = original;
      };
      state.timer = window.setTimeout(finish, COUNT_MS + 120);
      const step = (now: number) => {
        // Someone else (the app) changed the text: let it win.
        if (state.written && node.nodeValue !== state.written) {
          clearTimeout(state.timer);
          counts.delete(el);
          return;
        }
        const t = Math.max(0, Math.min(1, (now - start) / COUNT_MS));
        if (t >= 1) return finish();
        const eased = 1 - Math.pow(1 - t, 3);
        state.written = format(from + (target - from) * eased);
        node.nodeValue = state.written;
        state.frame = requestAnimationFrame(step);
      };
      state.frame = requestAnimationFrame(step);
    };

    const scan = (root: ParentNode) => {
      if (root instanceof Element && root.matches(NUMBER_SELECTOR)) countUp(root);
      root.querySelectorAll?.(NUMBER_SELECTOR).forEach(countUp);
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

    return () => observer.disconnect();
  }, []);

  return null;
}
