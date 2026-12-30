"use client";
import { useLayoutEffect, useRef } from "react";
import manga from "./MangaPages.module.css";
import { isDemo } from "@/lib/demo";

/**
 * A real page turn for the manga Goal progress demo (his Dec 29 calls). The page is cut into thin vertical strips
 * that bend around the spine one after another, so the paper curls from its outer edge and the panels printed on it
 * bend with it. The back of the turning page carries the next day's facing page, so it lands exactly where that page
 * sits. A day further away riffles through several sheets in a row.
 */
export function PageCurl({
  dir,
  count,
  old,
  fresh,
  book,
  page,
  onDone,
}: {
  dir: "fwd" | "back";
  count: number;
  old: string[];
  fresh: string[];
  book: React.RefObject<HTMLDivElement | null>;
  page: number;
  onDone: () => void;
}) {
  const host = useRef<HTMLDivElement | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  // Built before paint, so the turning page covers the new day from the very first frame.
  useLayoutEffect(() => {
    const el = host.current;
    const bk = book.current;
    if (!el || !bk) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      done.current();
      return;
    }
    const arts = Array.from(bk.querySelectorAll<HTMLElement>(":scope > article"));
    const phone = window.matchMedia("(max-width: 899px)").matches;
    const fwd = dir === "fwd";
    const turning = phone ? page : fwd ? 1 : 0;
    const other = fwd ? 0 : 1;
    const page0 = arts[turning];
    if (!page0 || !old[turning]) {
      done.current();
      return;
    }
    const wr = el.getBoundingClientRect();
    const r = page0.getBoundingClientRect();
    const W = r.width;
    const H = r.height;
    const top = r.top - wr.top;
    const left = r.left - wr.left;
    const spine = fwd ? left : left + W;
    if (phone) el.style.overflow = "clip";
    // One shared 3D stage, so every sheet sorts by depth: the top sheet turns first and the sheets under it show
    // through as it lifts, and each landed sheet lies on the one before (a phone clips it to the screen above).
    const host2 = el;
    const stage = document.createElement("div");
    stage.className = manga.curlStage;
    stage.style.perspective = `${Math.max(2400, W * 3.4)}px`;
    stage.style.perspectiveOrigin = `${spine}px ${top + H / 2}px`;
    host2.appendChild(stage);

    const clone = (html: string, offset: number) => {
      const inner = document.createElement("div");
      inner.className = manga.curlInner;
      inner.style.cssText = `left:${-offset}px;width:${W}px;height:${H}px`;
      inner.innerHTML = html;
      return inner;
    };
    const paper = () => {
      const p = document.createElement("div");
      p.className = manga.curlPaper;
      return p;
    };

    // On a laptop the facing page keeps yesterday's look until the turned sheet lands on it.
    if (!phone && old[other] && arts[other]) {
      const o = arts[other].getBoundingClientRect();
      const cover = document.createElement("div");
      cover.className = manga.curlCover;
      cover.style.cssText = `left:${o.left - wr.left}px;top:${o.top - wr.top}px;width:${o.width}px;height:${o.height}px`;
      cover.appendChild(clone(old[other], 0));
      stage.appendChild(cover);
    }
    const ground = document.createElement("div");
    ground.className = manga.curlGround;
    ground.style.cssText = `left:${spine - W}px;top:${top}px;width:${W * 2}px;height:${H}px`;
    stage.appendChild(ground);

    const N = Math.max(22, Math.min(40, Math.round(W / 16)));
    type Strip = { el: HTMLElement; front: HTMLElement; back: HTMLElement };
    const sheets: { box: HTMLElement; strips: Strip[]; w: number }[] = [];
    for (let k = 0; k < count; k++) {
      const box = document.createElement("div");
      box.className = manga.curlSheet;
      const strips: Strip[] = [];
      const first = k === 0;
      const last = k === count - 1;
      const n = first || last ? N : Math.max(10, Math.round(N / 2.5));
      const w = W / n;
      // Pages riffled through on the way look like real, different comic pages (his Dec 29 calls): each sheet
      // swaps layouts (Daily goals and Nutrition, then Cardio and Strength) and days, on both its front and back,
      // so both sides of the spread keep changing as the sheets pass. The last sheet's back is the new day's
      // facing page, so it lands exactly where that page sits.
      const side = (x: number) => ((x % 2) + 2) % 2;
      const frontHtml = first ? old[turning] : (k % 2 ? fresh : old)[side(turning + k)] || old[turning];
      const backHtml =
        last && !phone && fresh[other] ? fresh[other] : (k % 2 ? old : fresh)[side(other + k + 1)] || fresh[turning];
      for (let i = 0; i < n; i++) {
        const s = document.createElement("div");
        s.className = manga.curlStrip;
        s.style.cssText = `top:${top}px;left:${fwd ? spine : spine - w}px;width:${w + 0.8}px;height:${H}px;transform-origin:${fwd ? "left" : "right"} center`;
        const f = document.createElement("div");
        f.className = manga.curlFace;
        // Where this strip sits on the page it was cut from, and on the facing page it lands on.
        const fromOuter = W - (i + 1) * w;
        f.appendChild(frontHtml ? clone(frontHtml, fwd ? i * w : fromOuter) : paper());
        const fs = document.createElement("i");
        f.appendChild(fs);
        const b = document.createElement("div");
        b.className = `${manga.curlFace} ${manga.curlBack}`;
        b.appendChild(backHtml ? clone(backHtml, fwd ? fromOuter : i * w) : paper());
        const bs = document.createElement("i");
        b.appendChild(bs);
        s.append(f, b);
        box.appendChild(s);
        strips.push({ el: s, front: fs, back: bs });
      }
      stage.appendChild(box);
      sheets.push({ box, strips, w });
    }

    // Demo only: &slow=N plays the turn N times slower, to look at it closely.
    const slow = isDemo() ? Math.max(1, Math.min(20, Number(new URLSearchParams(window.location.search).get("slow")) || 1)) : 1;
    const dur = (count === 1 ? 950 : 700) * slow;
    const gap = (count === 1 ? 0 : 150) * slow;
    const total = dur + gap * (count - 1);
    const B = 0.75;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    let raf = 0;
    let t0 = performance.now();
    const frame = (now: number, once = false) => {
      const el2 = now - t0;
      let lift = 0;
      sheets.forEach((sh, k) => {
        const t = Math.max(0, Math.min(1, (el2 - k * gap) / dur));
        const e = ease(t);
        lift = Math.max(lift, Math.sin(Math.PI * e));
        // Dec 30 (his call): no sag. Tilting the sheet pushed half of it behind the page underneath, so its shadow
        // showed on only part of the page; the sheet now turns flat, and every shadow spans the full page height.
        let X = 0;
        let Z = 0;
        const n = sh.strips.length;
        sh.strips.forEach((s, i) => {
          const p = (i + 0.5) / n;
          const th = Math.PI * Math.max(0, Math.min(1, e * (1 + B) - (1 - p) * B));
          const c = Math.cos(th);
          const zOff = (c >= 0 ? -k : k + 1) * 0.7;
          s.el.style.transform = fwd
            ? `translate3d(${X.toFixed(2)}px,0,${(Z + zOff).toFixed(2)}px) rotateY(${(-th).toFixed(4)}rad)`
            : `translate3d(${(-X).toFixed(2)}px,0,${(Z + zOff).toFixed(2)}px) rotateY(${th.toFixed(4)}rad)`;
          // Light from the front: the paper darkens as it turns away, and the bend catches a soft shadow.
          s.front.style.opacity = (0.55 * (1 - Math.max(0, c))).toFixed(3);
          s.back.style.opacity = (0.55 * (1 - Math.max(0, -c))).toFixed(3);
          X += sh.w * c;
          Z += sh.w * Math.sin(th);
        });
      });
      ground.style.opacity = (lift * 0.9).toFixed(3);
      if (once) return;
      if (el2 < total) raf = requestAnimationFrame((t) => frame(t));
      else done.current();
    };
    // Place every strip now, flat on the page, so the first painted frame already looks like the page itself.
    frame(t0, true);
    t0 = performance.now();
    raf = requestAnimationFrame((t) => frame(t));
    return () => {
      cancelAnimationFrame(raf);
      el.replaceChildren();
    };
  }, [dir, count, old, fresh, book, page]);
  return <div ref={host} className={manga.curl} aria-hidden="true" inert />;
}
