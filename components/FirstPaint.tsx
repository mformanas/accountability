"use client";

import { useEffect } from "react";
import { FIRST_PAINT_SCRIPT } from "@/lib/firstPaint";
import { withBase } from "@/lib/paths";
import { InkLoader } from "./InkLoader";
import { NinjaMark } from "./NinjaGuide";

/**
 * The waiting sign that every page starts with, already in its HTML (lib/firstPaint.ts), so nothing is ever blank. It
 * stays until the page has something of its own to show. It's the app's only page loader: PageLoader keeps it up while a
 * page gets its numbers, and the ninja's tour puts it back up while a page is slow to come.
 */
export function FirstPaint() {
  useEffect(() => {
    const root = document.documentElement;
    const main = document.querySelector<HTMLElement>("body > main");
    const began = performance.now();
    /** Something to read or look at that isn't the page's own loader. Parts laid out out of sight don't count. */
    const ready = () => {
      if (!main) return true;
      const said = [...main.querySelectorAll(".ink-loader, .page-loading")].map((l) => l.textContent ?? "").join("");
      return main.innerText.replace(/\s/g, "").length > said.replace(/\s/g, "").length;
    };
    const check = () => {
      if (!ready() && performance.now() - began < 15000) return;
      root.setAttribute("data-up", "");
      window.clearInterval(t);
    };
    const t = window.setInterval(check, 50);
    check();
    return () => window.clearInterval(t);
  }, []);
  return (
    <>
      <div id="first-paint" suppressHydrationWarning>
        <InkLoader id="fp" />
        {/* A plain link: it works before the scripts are in. */}
        <a className="fp-back" href={withBase("/")} aria-label="Back to Goal progress" suppressHydrationWarning>
          <span aria-hidden="true">←</span>
        </a>
        <div className="fp-box">
          <div className="fp-ninja">
            <NinjaMark />
          </div>
          {/* Filled in by the script below, before React gets here. */}
          <p className="fp-count" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: "" }} />
          <p className="fp-title" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: "" }} />
          <p>One moment.</p>
          <button type="button">Skip the tour</button>
        </div>
      </div>
      <script id="first-paint-script" dangerouslySetInnerHTML={{ __html: FIRST_PAINT_SCRIPT }} />
    </>
  );
}
