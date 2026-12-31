"use client";

import { useEffect, useState } from "react";

/** Temporary (Dec 31): ?trace=1 records layout shifts and a frame-by-frame log after each tap, shown in a box. */
type Line = string;
const KEY = "shift-trace";

export function ShiftTrace() {
  const [on, setOn] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("trace");
    if (q === "1") sessionStorage.setItem(KEY, "1");
    if (q === "0") sessionStorage.removeItem(KEY);
    if (sessionStorage.getItem(KEY) !== "1") return;
    setOn(true);
    let t0 = performance.now();
    const add = (s: string) => setLines((l) => [...l.slice(-60), `${Math.round(performance.now() - t0)}ms ${s}`]);
    const desc = (n: Node | null) => {
      if (!n || !(n instanceof Element)) return "?";
      const c = typeof n.className === "string" ? n.className.split(" ").map((x) => x.replace(/__.*$/, "")).slice(0, 2).join(".") : "";
      return `${n.tagName.toLowerCase()}${c ? "." + c : ""}`;
    };
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & { value: number; sources?: { node: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[] })[]) {
        const srcs = (e.sources ?? []).filter((s) => !(s.node instanceof Element && s.node.closest(".shift-trace")));
        if (!srcs.length) continue;
        const src = srcs.slice(0, 3).map((s) => `${desc(s.node)} y${Math.round(s.previousRect.y)}→${Math.round(s.currentRect.y)} h${Math.round(s.previousRect.height)}→${Math.round(s.currentRect.height)}`).join(" | ");
        add(`SHIFT ${e.value.toFixed(3)} ${src}`);
      }
    });
    try {
      po.observe({ type: "layout-shift", buffered: false });
    } catch {}
    let raf = 0;
    const sample = (until: number, last: string) => {
      const main = document.getElementById("main");
      const kids = main ? Array.from(main.children).map(desc).join(",") : "";
      const hero = document.querySelector(".habit-hero");
      const loader = document.querySelector(".ink-loader");
      const s = `scroll${Math.round(window.scrollY)} ${location.pathname.replace("/accountability", "")} main[${kids}] hero${hero ? Math.round(hero.getBoundingClientRect().top) : "-"} loader${loader ? "Y" : "-"} h${document.documentElement.scrollHeight}`;
      if (s !== last) add(s);
      if (performance.now() < until) raf = requestAnimationFrame(() => sample(until, s));
    };
    const tap = (e: Event) => {
      const t = e.target as Element;
      if (t.closest?.(".shift-trace")) return;
      t0 = performance.now();
      setLines([]);
      add(`TAP ${desc(t.closest("button,a"))}`);
      cancelAnimationFrame(raf);
      sample(performance.now() + 4000, "");
    };
    document.addEventListener("click", tap, true);
    return () => {
      po.disconnect();
      document.removeEventListener("click", tap, true);
      cancelAnimationFrame(raf);
    };
  }, []);
  if (!on) return null;
  return (
    <pre className="shift-trace" style={{ position: "fixed", left: 0, bottom: 0, zIndex: 99999, height: "34vh", width: "100%", overflow: "auto", margin: 0, padding: 6, font: "10px/1.25 monospace", background: "rgba(255,255,255,0.93)", color: "#000", whiteSpace: "pre-wrap", pointerEvents: "none" }}>
      {lines.join("\n")}
    </pre>
  );
}
