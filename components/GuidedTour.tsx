"use client";

import { usePathname, useRouter } from "next/navigation";
import { type CSSProperties, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { demoParam, isDemo } from "@/lib/demo";
import { loadGoals } from "@/lib/goals";
import { isHomeMeal } from "@/lib/activity";
import { loadRacePlan } from "@/lib/racePlan";
import { coveredByRaces } from "@/lib/raceSetup";
import { keepTourAt, onTourStart, tourAt } from "@/lib/guidedTour";
import css from "./GuidedTour.module.css";
import { NinjaMark } from "./NinjaGuide";

/**
 * The ninja's tour (lib/guidedTour.ts). Each stop opens the real page, points at the real control with a ring, and says
 * one line about it. The page behind takes no taps or typing while it runs, so nothing gets logged by accident. Skip,
 * Esc and Done all end on the dashboard. It starts by itself after the first-time setup, and from the three-dot menu.
 */
type Stop = {
  path: string;
  /** The rest of the address after ?demo=…, when the page needs more than its path. */
  query?: () => Promise<string>;
  /** Pressed first when it isn't picked or open yet: a tab, or the three-dot menu. */
  press?: string;
  /** The first of these found on the page. */
  target: string[];
  title: string;
  line: string;
};

/** The detail page to show: the first goal they have, or steps. */
async function detailQuery() {
  const plan = await loadRacePlan().catch(() => null);
  const g = await loadGoals().then((r) => (r.saved ? r.goals : {}), () => ({}) as Awaited<ReturnType<typeof loadGoals>>["goals"]);
  if (plan && coveredByRaces(plan.races).length) return "&s=cardio&item=run";
  if (g.steps) return "&s=daily&item=steps";
  if (g.runWeek) return "&s=cardio&item=run";
  if (g.rideWeek) return "&s=cardio&item=ride";
  if (g.swimWeek) return "&s=cardio&item=swim";
  if (g.kcal || g.protein || g.carbs || g.fat) return "&s=nutrition";
  if (g.legsWeek || g.pushWeek || g.pullWeek) return "&s=strength";
  const own = plan?.custom?.find((c) => c.name.trim());
  return own ? `&s=daily&item=${isHomeMeal(own.name) ? "homemeal" : `custom-${own.id}`}` : "&s=daily&item=steps";
}

const MENU = '[aria-haspopup="menu"][aria-label="More"]';
const STOPS: Stop[] = [
  { path: "/", target: ['[data-tour="dashboard"] [data-look="banner"] > div', '[data-tour="dashboard"]'], title: "Your dashboard", line: "This is home. Your goals show here, and each one fills up as you log." },
  { path: "/progress/section", query: detailQuery, target: [".habit-stats .habit-hero"], title: "A goal up close", line: "Tap a goal on the dashboard and its own page opens, with your history and charts." },
  { path: "/log", target: ['[aria-label="What to log"]'], title: "Log your day", line: "Pick what you did and type it in. A little every day is how you get there." },
  { path: "/goals", press: "#tab-setup", target: ["#tab-setup"], title: "Set your goals", line: "Add, change or remove any goal here, under Setup." },
  { path: "/goals", press: "#tab-calendar", target: ["#goals-calendar [role=grid]", "#tab-calendar"], title: "Your calendar", line: "Calendar shows what's planned for each day. Tap a day to change it." },
  { path: "/", press: MENU, target: ['[role="menu"]'], title: "Settings", line: "The three dots hold your style and Apple Health. You can take this tour again here, too." },
];
const clean = (p: string) => p.replace(/\/+$/, "") || "/";
const isOn = (el: Element) => el.getAttribute("aria-selected") === "true" || el.getAttribute("aria-expanded") === "true";

type Rect = { left: number; top: number; right: number; bottom: number };
const NINJA = 58; // how far he stands above the box
const GAP = 14;

export function GuidedTour() {
  const router = useRouter();
  const pathname = clean(usePathname() ?? "/");
  const [at, setAt] = useState<number | null>(null);
  const [ring, setRing] = useState<Rect | null>(null);
  const [place, setPlace] = useState<{ left: number; top: number; arrow: number | null; up: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  /** The stop whose page this tour has asked for, so leaving that page another way ends the tour. */
  const asked = useRef<{ at: number; here: boolean } | null>(null);
  const id = useId();

  useEffect(() => {
    const start = tourAt();
    if (start !== null && start < STOPS.length) setAt(start);
    return onTourStart(() => {
      asked.current = null;
      setAt(0);
    });
  }, []);

  const end = useCallback(() => {
    keepTourAt(null);
    asked.current = null;
    const menu = document.querySelector<HTMLElement>(MENU);
    if (menu && isOn(menu)) menu.click();
    setAt(null);
    setRing(null);
    setPlace(null);
    if (pathname !== "/") router.replace(`/?demo=${demoParam()}`);
    window.scrollTo({ top: 0 });
  }, [pathname, router]);

  const to = (n: number) => {
    keepTourAt(n);
    setRing(null);
    setAt(n);
  };

  // Open the stop's page.
  useEffect(() => {
    if (at === null) return;
    const s = STOPS[at];
    if (pathname === s.path) {
      asked.current = { at, here: true };
      return;
    }
    // They went somewhere else themselves (the browser's Back): leave them there.
    if (asked.current?.at === at && asked.current.here) {
      keepTourAt(null);
      setAt(null);
      return;
    }
    asked.current = { at, here: false };
    let live = true;
    (async () => {
      const q = (await s.query?.()) ?? "";
      if (live) router.replace(`${s.path === "/" ? "/" : `${s.path}/`}?demo=${demoParam()}${q}`);
    })();
    return () => {
      live = false;
    };
  }, [at, pathname, router]);

  // The page behind waits while the tour runs; the menu stays open when a tap lands on the tour.
  useEffect(() => {
    if (at === null) return;
    const behind = [...document.querySelectorAll<HTMLElement>("body > main, body > .demo-banner, body > .skip-link")];
    behind.forEach((el) => el.setAttribute("inert", ""));
    const back = document.activeElement as HTMLElement | null;
    const hold = (e: Event) => e.stopPropagation();
    const parts = [box.current, shade.current];
    parts.forEach((el) => el?.addEventListener("pointerdown", hold));
    return () => {
      behind.forEach((el) => el.removeAttribute("inert"));
      parts.forEach((el) => el?.removeEventListener("pointerdown", hold));
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
    // Once per tour, not per stop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at === null]);

  // Its first button once the box is up (it can't take the cursor while it's being placed).
  const up = at !== null && !!place;
  useEffect(() => {
    if (up) next.current?.focus({ preventScroll: true });
  }, [up]);

  useEffect(() => {
    if (at === null) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && end();
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [at, end]);

  // Find the stop's control once its page is up, bring it into view, and keep the ring and box on it.
  useLayoutEffect(() => {
    if (at === null) return;
    const s = STOPS[at];
    let raf = 0;
    let shown = false;
    let last = "";
    const began = performance.now();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const b = box.current;
      if (!b) return;
      const [W, H] = [document.documentElement.clientWidth, window.innerHeight];
      const [w, h] = [b.offsetWidth, b.offsetHeight];
      let el: Element | null = null;
      if (pathname === s.path) {
        const press = s.press ? document.querySelector<HTMLElement>(s.press) : null;
        if (press && !isOn(press)) press.click();
        el = s.target.map((t) => document.querySelector(t)).find(Boolean) ?? null;
      }
      const r0 = el?.getBoundingClientRect();
      if (!r0 || r0.width < 8 || r0.height < 8) {
        // Still opening: the box waits in the middle the first time, and stays put after that. If the control never
        // comes, his words still stand on their own.
        if (performance.now() - began > 4000) setRing(null);
        setPlace((p) => p ?? { left: (W - w) / 2, top: (H - h) / 2, arrow: null, up: false });
        return;
      }
      if (!shown) {
        shown = true;
        const tall = r0.height > H * 0.5;
        window.scrollTo({ top: window.scrollY + r0.top - (tall ? GAP * 2 : (H - r0.height) / 3) });
        return;
      }
      const r: Rect = { left: Math.max(4, r0.left - 6), top: Math.max(4, r0.top - 6), right: Math.min(W - 4, r0.right + 6), bottom: Math.min(H - 4, r0.bottom + 6) };
      const key = [r.left, r.top, r.right, r.bottom, w, h, W, H].map(Math.round).join();
      if (key === last) return;
      last = key;
      const mid = (r.left + r.right) / 2;
      const left = Math.min(Math.max(12, mid - w / 2), W - w - 12);
      const below = r.bottom + GAP + NINJA;
      const above = r.top - GAP - h;
      const arrow = Math.min(Math.max(20, mid - left), w - 20);
      setRing(r);
      if (below + h <= H - 12) setPlace({ left, top: below, arrow, up: true });
      else if (above >= NINJA + 12) setPlace({ left, top: above, arrow, up: false });
      else setPlace({ left, top: H - h - 16, arrow: null, up: false });
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [at, pathname]);

  if (at === null || !isDemo()) return null;
  const s = STOPS[at];
  const last = at === STOPS.length - 1;
  // Below its control, the arrow on top points up at it; he stands to the side of the arrow.
  const right = place?.up && place.arrow !== null && place.arrow < 190;
  return (
    <div className={css.tour}>
      <div ref={shade} className={css.shade} data-plain={!ring || undefined} />
      {ring && <div className={css.ring} style={{ left: ring.left, top: ring.top, width: ring.right - ring.left, height: ring.bottom - ring.top }} />}
      <div
        ref={box}
        className={`ninja-guide ${css.box}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-l`}
        style={{ left: place?.left ?? 0, top: place?.top ?? 0, visibility: place ? undefined : "hidden", "--arrow": `${place?.arrow ?? 0}px` } as CSSProperties}
        data-arrow={place?.arrow == null ? undefined : place.up ? "up" : "down"}
      >
        <NinjaMark flip={right} className={`${css.mark} ${right ? css.right : ""}`} />
        <div aria-live="polite" aria-atomic="true">
          <p className={css.count}>
            {at + 1} of {STOPS.length}
          </p>
          <h2 id={`${id}-t`}>{s.title}</h2>
          <p id={`${id}-l`} className={css.line}>
            {s.line}
          </p>
        </div>
        <div className={css.buttons}>
          {!last && (
            <button type="button" className={css.skip} onClick={end}>
              Skip the tour
            </button>
          )}
          {at > 0 && (
            <button type="button" onClick={() => to(at - 1)}>
              Back
            </button>
          )}
          <button ref={next} type="button" className={css.main} onClick={() => (last ? end() : to(at + 1))}>
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
