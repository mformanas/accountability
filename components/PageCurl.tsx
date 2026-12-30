"use client";
import { useEffect, useRef } from "react";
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
  useEffect(() => {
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
    el.style.perspective = `${Math.max(2400, W * 3.4)}px`;
    el.style.perspectiveOrigin = `${spine}px ${top + H / 2}px`;
    if (phone) el.style.overflow = "clip";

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
      el.appendChild(cover);
    }
    const ground = document.createElement("div");
    ground.className = manga.curlGround;
    ground.style.cssText = `left:${spine - W}px;top:${top}px;width:${W * 2}px;height:${H}px`;
    el.appendChild(ground);

    const N = Math.max(22, Math.min(40, Math.round(W / 16)));
    const w = W / N;
    type Strip = { el: HTMLElement; front: HTMLElement; back: HTMLElement };
    const sheets: { box: HTMLElement; strips: Strip[] }[] = [];
    for (let k = 0; k < count; k++) {
      const box = document.createElement("div");
      box.className = manga.curlSheet;
      const strips: Strip[] = [];
      for (let i = 0; i < N; i++) {
        const s = document.createElement("div");
        s.className = manga.curlStrip;
        s.style.cssText = `top:${top}px;left:${fwd ? spine : spine - w}px;width:${w + 0.8}px;height:${H}px;transform-origin:${fwd ? "left" : "right"} center`;
        const f = document.createElement("div");
        f.className = manga.curlFace;
        // Where this strip sits on the page it was cut from, and on the facing page it lands on.
        const fromOuter = W - (i + 1) * w;
        f.appendChild(k === 0 ? clone(old[turning], fwd ? i * w : fromOuter) : paper());
        const fs = document.createElement("i");
        f.appendChild(fs);
        const b = document.createElement("div");
        b.className = `${manga.curlFace} ${manga.curlBack}`;
        const last = k === count - 1 && !phone && fresh[other];
        b.appendChild(last ? clone(fresh[other], fwd ? fromOuter : i * w) : paper());
        const bs = document.createElement("i");
        b.appendChild(bs);
        s.append(f, b);
        box.appendChild(s);
        strips.push({ el: s, front: fs, back: bs });
      }
      el.appendChild(box);
      sheets.push({ box, strips });
    }

    // Demo only: &slow=N plays the turn N times slower, to look at it closely.
    const slow = isDemo() ? Math.max(1, Math.min(20, Number(new URLSearchParams(window.location.search).get("slow")) || 1)) : 1;
    const dur = (count === 1 ? 950 : 700) * slow;
    const gap = (count === 1 ? 0 : 150) * slow;
    const total = dur + gap * (count - 1);
    const B = 0.75;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const el2 = now - t0;
      let lift = 0;
      sheets.forEach((sh, k) => {
        const t = Math.max(0, Math.min(1, (el2 - k * gap) / dur));
        const e = ease(t);
        lift = Math.max(lift, Math.sin(Math.PI * e));
        // A little sag in the middle of the turn, as paper does when it is held only at the spine.
        sh.box.style.transform = `rotateX(${(-Math.sin(Math.PI * e) * 4).toFixed(2)}deg)`;
        let X = 0;
        let Z = 0;
        sh.strips.forEach((s, i) => {
          const p = (i + 0.5) / N;
          const th = Math.PI * Math.max(0, Math.min(1, e * (1 + B) - (1 - p) * B));
          const c = Math.cos(th);
          const zOff = (c >= 0 ? -k : k + 1) * 0.7;
          s.el.style.transform = fwd
            ? `translate3d(${X.toFixed(2)}px,0,${(Z + zOff).toFixed(2)}px) rotateY(${(-th).toFixed(4)}rad)`
            : `translate3d(${(-X).toFixed(2)}px,0,${(Z + zOff).toFixed(2)}px) rotateY(${th.toFixed(4)}rad)`;
          // Light from the front: the paper darkens as it turns away, and the bend catches a soft shadow.
          s.front.style.opacity = (0.55 * (1 - Math.max(0, c))).toFixed(3);
          s.back.style.opacity = (0.55 * (1 - Math.max(0, -c))).toFixed(3);
          X += w * c;
          Z += w * Math.sin(th);
        });
      });
      ground.style.opacity = (lift * 0.9).toFixed(3);
      if (el2 < total) raf = requestAnimationFrame(frame);
      else done.current();
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      el.replaceChildren();
    };
  }, [dir, count, old, fresh, book, page]);
  return <div ref={host} className={manga.curl} aria-hidden="true" {...{ inert: "" }} />;
}
