"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { demoParam, isDemo } from "@/lib/demo";
import { tourHere } from "@/lib/setupOn";
import { keepInStep } from "@/lib/firstPaint";
import { keepTour, onTourStart, tourSpot, type TourSpot } from "@/lib/guidedTour";
import css from "./GuidedTour.module.css";
import { NinjaMark } from "./NinjaGuide";

/**
 * The ninja's tour (lib/guidedTour.ts). Jan 1, his words on the first one: "it felt disconnected, it was difficult to
 * follow that when and how the new page is loading. directly showing the page confuses the user". So a page never opens
 * by itself. A step is one of two kinds:
 *   - it explains one part of the page that's up, with a ring on that part, or
 *   - (`go`) the ring is on the very thing they'd tap to get to the next page, menu or tab, and the words say what it
 *     opens. It opens when they tap it, or the button in the box that says the same ("Open Steps"). Both press the real
 *     control on the page.
 * While another page opens the ninja runs on the spot and the count stays as it was. Once the page is up he stops, the
 * count moves on and he says which page this is. A page that's slow to come shows the app's loader until it's there
 * (components/FirstPaint.tsx). A page that the browser has to fetch whole starts out with the same picture, so something
 * is always on screen. His box stays at the bottom of the screen the whole time. The page behind takes no taps or
 * typing, so nothing gets logged by accident. Skip and Esc end it on the page that's up.
 */
type Ctx = { bare: boolean; goal: string; nolog?: boolean };
type Say = string | ((c: Ctx) => string);
type Step = {
  path: string;
  /** Which of the six stops it counts toward. */
  stop: number;
  /** The first of these that shows on the page. */
  target: string[];
  title: Say;
  line: Say;
  /** The button's words, when this step leads somewhere. The target is pressed and the next step follows. */
  go?: Say;
  /** Only makes sense with the menu open, or with this tab picked. */
  menu?: boolean;
  tab?: string;
  /** Seen from the top of the page. */
  top?: boolean;
  /** Left out for someone with no goals. */
  goal?: boolean;
  /** Left out for someone with nothing to log, who isn't offered Log a goal (Jan 2, his call). */
  log?: boolean;
  /** About the whole page, so nothing is ringed. */
  whole?: boolean;
  /** Left out when the page has no such part, like a chart before anything is logged. */
  ifThere?: boolean;
  /** Too tall to show whole above his box: the ring closes after the last of these that fits. */
  rows?: string;
};

const MENU = '[aria-haspopup="menu"][aria-label="More"]';
const BACK = 'a.back-icon[aria-label^="Back to"]';
const ROW = '[data-tour="dashboard"] [data-row]';
const item = (href: string) => `[role="menu"] a[href*="${href}"]`;
const goalName = (c: Ctx) => c.goal || "your goal";
const STEPS: Step[] = [
  { path: "/", stop: 1, top: true, whole: true, target: ['[data-tour="dashboard"] [data-look="banner"]', '[data-tour="dashboard"] section'], title: "This is your dashboard", line: (c) => (c.bare && $("#no-goals") ? "Your goals will show here once you set one, and fill up as you log." : "Your goals show here, and each one fills up as you log.") },
  { path: "/", stop: 1, goal: true, target: [ROW], title: "A page for each goal", line: (c) => `Tap ${goalName(c)} here and its page opens.`, go: (c) => `Open ${goalName(c)}` },
  { path: "/progress/section", stop: 2, goal: true, top: true, target: [".habit-stats .habit-hero"], title: (c) => (c.goal ? `This is the ${c.goal} page` : "This is the goal's page"), line: "Everything on it is about this one goal." },
  { path: "/progress/section", stop: 2, goal: true, target: [".habit-stats .stats-empty", ".habit-stats [data-block]"], title: () => ($(".habit-stats .stats-empty") ? "Your totals and charts" : "Your totals"), line: "They build up here as you log." },
  { path: "/progress/section", stop: 2, goal: true, ifThere: true, target: ['.habit-stats [data-block] section:has([aria-label="Chart type"])'], title: "Your charts", line: "Each one can show a week, a month or a year." },
  { path: "/progress/section", stop: 2, goal: true, top: true, target: [BACK], title: "Going back", line: "On every page, this arrow takes you back to the dashboard.", go: "Back to dashboard" },
  { path: "/", stop: 3, top: true, target: [MENU], title: (c) => (c.bare ? "The menu" : "Back on the dashboard"), line: "These three dots open the menu. The rest of the app is in there.", go: "Open the menu" },
  { path: "/", stop: 3, top: true, menu: true, target: ['[role="menu"]'], title: "This is the menu", line: (c) => `${c.nolog ? "Set goals" : "Log a goal, set goals"}, connect Apple Health or change the style.` },
  { path: "/", stop: 3, log: true, top: true, menu: true, target: [item("/log/")], title: "First, logging", line: "Tap Log a goal whenever you've done something.", go: "Open Log a goal" },
  { path: "/log", stop: 4, log: true, top: true, target: ['[aria-label="What to log"]'], title: "This is Log a goal", line: "Pick the kind of thing you did in this row." },
  { path: "/log", stop: 4, log: true, target: [".goals-page section"], title: "Type it in and log it", line: "Press Log, and it counts on your dashboard right away." },
  { path: "/log", stop: 4, log: true, top: true, target: [BACK], title: "Back again", line: "The same arrow takes you to the dashboard.", go: "Back to dashboard" },
  { path: "/", stop: 5, log: true, top: true, target: [MENU], title: "Now your goals", line: "You can change them any time. That's in the menu too.", go: "Open the menu" },
  { path: "/", stop: 5, top: true, menu: true, target: [item("/goals/")], title: (c) => (c.nolog ? "First, set a goal" : "Set goals"), line: (c) => (c.nolog ? "This is where you start. It opens the page where you add your goals." : "This opens the page with all your goals."), go: "Open Set goals" },
  { path: "/goals", stop: 5, top: true, tab: "#tab-setup", target: ["#tab-setup"], title: "This is Set goals", line: "You're on Setup, where your goals are listed." },
  { path: "/goals", stop: 5, tab: "#tab-setup", target: ['#goals-setup [aria-labelledby="daily-title"]'], title: "Your goals for every day", line: "Change a goal with its pencil, or add one here. Weekly goals are below." },
  { path: "/goals", stop: 5, top: true, tab: "#tab-setup", target: ["#tab-calendar"], title: "Next to it, the calendar", line: "This tab shows your plan day by day.", go: "Open Calendar" },
  { path: "/goals", stop: 6, top: true, tab: "#tab-calendar", target: ["#goals-calendar [role=grid]", "#goals-calendar section"], rows: "[role=gridcell]", title: "This is your calendar", line: () => ($("#goals-calendar [role=grid]") ? "It shows what's planned for each day. Tap a day to change it." : "Your plan shows here once you set a race or your workout days.") },
  { path: "/goals", stop: 6, top: true, tab: "#tab-calendar", target: [BACK], title: "That's the last page", line: "The arrow takes you back to the dashboard once more.", go: "Back to dashboard" },
  { path: "/", stop: 6, top: true, target: [MENU], title: "That's the tour", line: "To see it again, open this menu and tap Take the tour." },
];

/** What a page is called in his words. */
const called = (path: string, c: Ctx) => ({ "/": "your dashboard", "/log": "Log a goal", "/goals": "Set goals" } as Record<string, string>)[path] ?? goalName(c);

/** What this person has no part for: a goal's page with no goals, Log a goal with nothing to log. */
const skips = (s: Step | undefined, c: Ctx) => !!s && ((!!s.goal && c.bare) || (!!s.log && !!c.nolog));
/** "3 of 6", or fewer with a stop left out. */
const countOf = (spot: TourSpot) => {
  const stops = [...new Set(STEPS.filter((s) => !skips(s, spot)).map((s) => s.stop))];
  return `${stops.filter((n) => n <= STEPS[spot.at].stop).length || 1} of ${stops.length}`;
};

/** The count that's up: while a page opens, still that of the page they're leaving. */
const shownCount = (spot: TourSpot) => countOf(spot.was !== undefined && STEPS[spot.was] ? { ...spot, at: spot.was } : spot);
const say = (s: Say, c: Ctx) => (typeof s === "string" ? s : s(c));
const clean = (p: string) => p.replace(/\/+$/, "") || "/";
const isOn = (el: Element | null) => !!el && (el.getAttribute("aria-selected") === "true" || el.getAttribute("aria-expanded") === "true");
const $ = (q: string) => document.querySelector<HTMLElement>(q);
/** On the page and ready: a goal's page is laid out out of sight until all of it is. (The waiting sign only fades the page.) */
const shows = (el: HTMLElement) => el.offsetWidth >= 8 && el.offsetHeight >= 8 && (el.checkVisibility?.({ visibilityProperty: true }) ?? true);
const find = (s: Step) => {
  for (const q of s.target) for (const el of document.querySelectorAll<HTMLElement>(q)) if (shows(el)) return el;
  return null;
};
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The step after or before this one, leaving out what this person has no page for or the page has no part for. */
const step = (from: number, by: 1 | -1, c: Ctx) => {
  let n = from + by;
  while (skips(STEPS[n], c) || (STEPS[n]?.ifThere && !find(STEPS[n]))) n += by;
  return n;
};

type Rect = { left: number; top: number; width: number; height: number };
/** What he's doing: standing on the box, about to open the next page (running on the spot, like "wait"), not there yet,
 *  running in at the start, or running on the spot while a page opens. */
type Ninja = "stand" | "go" | "away" | "in" | "wait";
const RUN = 520;
const GAP = 12;

/** A page's address, in the demo when this is the demo. */
const pageAt = (path: string) => `${path === "/" ? "/" : `${path}/`}${isDemo() ? `?demo=${demoParam()}` : ""}`;

export function GuidedTour() {
  const router = useRouter();
  const pathname = clean(usePathname() ?? "/");
  const path = useRef(pathname);
  path.current = pathname;
  const [spot, setSpot] = useState<TourSpot | null>(null);
  const [ring, setRing] = useState<Rect | null>(null);
  const [ninja, setNinja] = useState<Ninja>("wait");
  /** What's opening, while a page is on its way. */
  const [opening, setOpening] = useState<string | null>("your dashboard");
  const box = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  /** The page the tour is waiting for. Any other change of page is the person's own. */
  const waits = useRef<string | null>(null);
  const timers = useRef<number[]>([]);
  const id = useId();
  const at = spot?.at ?? null;
  const on = at !== null;

  const put = useCallback((s: TourSpot) => {
    keepTour(s, { to: called(STEPS[s.at].path, s), count: shownCount(s) });
    setSpot(s);
  }, []);
  const stopTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  useEffect(() => {
    const begin = (first = false) => {
      stopTimers();
      const s = tourSpot();
      if (!s || s.at >= STEPS.length) return;
      // A refresh closes the menu, so a step inside it starts again from the three dots.
      while (STEPS[s.at].menu || skips(STEPS[s.at], s)) s.at--;
      if (s.was !== undefined && !STEPS[s.was]) s.was = undefined;
      // Another address typed midway: the tour goes on from the page that's here, and doesn't wait for the one it was on.
      // A page it doesn't visit ends it.
      const here = first && STEPS[s.at].path !== path.current ? path.current : null;
      if (here && !STEPS.some((x) => x.path === here)) {
        keepTour(null);
        document.documentElement.removeAttribute("data-tour-box");
        return;
      }
      if (here) s.was = undefined;
      waits.current = here ? null : STEPS[s.at].path;
      setRing(null);
      // On a page that has just loaded he's already there, running on the spot (lib/firstPaint.ts).
      setNinja(calm() ? "stand" : first ? "wait" : "away");
      setOpening(called(here ?? STEPS[s.at].path, s));
      put(s);
    };
    begin(true);
    const off = onTourStart(() => begin());
    return () => {
      off();
      stopTimers();
    };
  }, [put]);

  // His own box is up: the first paint's stand-in goes, unless the page is out of sight while a fresh copy comes
  // (lib/staleFiles.ts).
  useLayoutEffect(() => {
    const root = document.documentElement;
    if ((spot || !tourSpot()) && root.style.visibility !== "hidden") root.removeAttribute("data-tour-box");
  }, [spot]);

  const end = useCallback(() => {
    stopTimers();
    keepTour(null);
    waits.current = null;
    const menu = $(MENU);
    if (menu && isOn(menu)) menu.click();
    setSpot(null);
    setRing(null);
    setOpening(null);
  }, []);

  // The address and the step go together. Started from another page: the dashboard opens first. They used the browser's
  // own Back or Forward: the tour goes with them, to the last thing said about that page, or the first thing it will say.
  useEffect(() => {
    if (!spot || STEPS[spot.at].path === pathname) return;
    if (waits.current) {
      if (spot.at === 0 && !timers.current.length) router.push(pageAt("/"));
      return;
    }
    const fits = (i: number) => STEPS[i].path === pathname && !STEPS[i].menu && !skips(STEPS[i], spot);
    let n = spot.at - 1;
    while (n >= 0 && !fits(n)) n--;
    if (n < 0) n = STEPS.findIndex((_, i) => i > spot.at && fits(i));
    if (n < 0) return end();
    setRing(null);
    put({ ...spot, at: n, was: undefined });
  }, [pathname, spot, router, end, put]);

  /** Says what's opening, with him running on the spot, then opens it. The step changes at once, so a refresh on the way
   *  carries on there. */
  const travel = (n: number, name: string, open: () => void) => {
    if (!spot) return;
    waits.current = STEPS[n].path;
    setRing(null);
    setOpening(name);
    setNinja(calm() ? "stand" : "go");
    const leave = () => {
      timers.current = [];
      if (!calm()) setNinja("wait");
      put({ ...spot, at: n, was: spot.at });
      open();
    };
    if (calm()) leave();
    else timers.current.push(window.setTimeout(leave, RUN));
  };

  const forward = () => {
    if (!spot || opening) return;
    const s = STEPS[spot.at];
    const n = step(spot.at, 1, spot);
    if (n >= STEPS.length) return end();
    if (!s.go) return put({ ...spot, at: n });
    const el = find(s);
    if (STEPS[n].path === s.path) {
      // The menu or the other tab: it opens right here.
      if (!STEPS[n].menu || !isOn($(MENU))) el?.click();
      return put({ ...spot, at: n });
    }
    travel(n, called(STEPS[n].path, spot), () => {
      if (el?.isConnected) el.click();
      else router.push(pageAt(STEPS[n].path));
    });
  };

  /** One step back. Across pages it lands on the last thing said there that doesn't need the menu open. */
  const before = (() => {
    if (!spot || spot.at === 0) return null;
    let n = step(spot.at, -1, spot);
    const away = STEPS[n].path !== STEPS[spot.at].path;
    while (away && (STEPS[n].menu || skips(STEPS[n], spot))) n--;
    return { n, away, name: called(STEPS[n].path, spot) };
  })();
  const backward = () => {
    if (!spot || !before || opening) return;
    if (before.away)
      return travel(before.n, before.name, () => {
        const p = STEPS[before.n].path;
        // A goal's page opens from its row, like it did the first time.
        if (p === "/progress/section") document.querySelector<HTMLElement>(ROW)?.click();
        else router.push(pageAt(p));
      });
    if (!STEPS[before.n].menu && isOn($(MENU))) $(MENU)?.click();
    put({ ...spot, at: before.n });
  };

  // The page behind waits while the tour runs; the menu stays open when a tap lands on the tour.
  useEffect(() => {
    if (!on) return;
    const behind = [...document.querySelectorAll<HTMLElement>("body > main, body > .demo-banner, body > .skip-link")];
    behind.forEach((el) => el.setAttribute("inert", ""));
    const back = document.activeElement as HTMLElement | null;
    const hold = (e: Event) => e.stopPropagation();
    const el = layer.current;
    el?.addEventListener("pointerdown", hold);
    return () => {
      behind.forEach((x) => x.removeAttribute("inert"));
      el?.removeEventListener("pointerdown", hold);
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, [on]);

  useEffect(() => {
    if (!on) return;
    return () => {
      document.body.style.paddingBottom = "";
    };
  }, [on, pathname]);

  // A page that takes a while: the old one gives way to the app's loader and he comes back to run on the spot, until the
  // new page has its part to show.
  const late = on && !!opening && ninja !== "go";
  useEffect(() => {
    if (!late) return;
    const t = [
      window.setTimeout(() => {
        document.documentElement.setAttribute("data-opening", "");
        keepInStep();
        setNinja((n) => (n === "away" ? "in" : n));
      }, 300),
      window.setTimeout(() => setNinja((n) => (n === "in" ? "wait" : n)), 300 + RUN),
    ];
    return () => {
      t.forEach((x) => window.clearTimeout(x));
      document.documentElement.removeAttribute("data-opening");
    };
  }, [late]);

  // The button to go on has the focus, also after a page opened (it's out of reach while one does).
  useEffect(() => {
    if (on && !opening) main.current?.focus({ preventScroll: true });
  }, [on, opening]);

  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && end();
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [on, end]);

  // Wait for the step's part to really show, bring it up above his box, and keep the ring on it.
  useLayoutEffect(() => {
    if (!spot || STEPS[spot.at].path !== pathname || ninja === "go") return;
    const s = STEPS[spot.at];
    const began = performance.now();
    let raf = 0;
    let seen = 0;
    let spotOn = "";
    let drawn = "";
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const b = box.current;
      const m = mark.current;
      if (!b || !m) return;
      if (s.tab && !isOn($(s.tab))) $(s.tab)?.click();
      if (s.menu && !isOn($(MENU))) {
        let n = spot.at;
        while (STEPS[n].menu || skips(STEPS[n], spot)) n--;
        return put({ ...spot, at: n });
      }
      // No goals yet, or only a race plan that starts later: there's no goal page to open.
      const bare = spot.at < 2 && s.path === "/" ? !!$("#no-goals") || (!!$('[data-tour="dashboard"] [data-look="banner"]') && !$(ROW)) : spot.bare;
      const nolog = spot.at < 2 && s.path === "/" ? !!$("[data-nolog]") : !!spot.nolog;
      const goal = (spot.at < 2 && $(ROW)?.dataset.row) || spot.goal;
      if (bare !== spot.bare || goal !== spot.goal || nolog !== !!spot.nolog) return put({ ...spot, at: bare && s.goal ? 0 : spot.at, bare, goal, nolog });
      const el = find(s);
      if (!el) {
        // Still opening. If it never comes, his words stand on their own.
        if (now - began > 15000 && opening) {
          waits.current = null;
          setOpening(null);
          setNinja("stand");
          if (spot.was !== undefined) put({ ...spot, was: undefined });
        }
        return;
      }
      if (!seen) {
        seen = now;
        waits.current = null;
        if (opening) {
          // The page is up: now the count moves on, and he says where this is and shows the first part.
          setOpening(null);
          if (spot.was !== undefined) put({ ...spot, was: undefined });
          if (calm() || ninja !== "away") setNinja((n) => (n === "in" ? n : "stand"));
          else setNinja("in");
          if (!calm() && ninja !== "wait") timers.current.push(window.setTimeout(() => { timers.current = []; setNinja("stand"); }, RUN));
          return;
        }
      }
      const [W, H] = [document.documentElement.clientWidth, window.innerHeight];
      const floor = H - b.offsetHeight - m.offsetHeight - 16; // where he and his box begin
      const r = el.getBoundingClientRect();
      const where = [r.top + window.scrollY, r.height, floor].map((x) => Math.round(x / 4)).join();
      if (where !== spotOn) {
        spotOn = where;
        const tall = r.height > floor - GAP * 2;
        // On a phone the page moves up as far as its title allows, to fit one whole row. Only on a very short screen,
        // where no row would show, does the title go too.
        const row = s.rows && el.querySelector(s.rows);
        const head = row ? ($(BACK)?.getBoundingClientRect().top ?? 0) + window.scrollY - 8 : 0;
        const need = row ? row.getBoundingClientRect().bottom + window.scrollY + 8 - floor : 0;
        const lift = need > head + 8 ? need : Math.min(head, need);
        const top = s.top ? Math.max(0, lift) : window.scrollY + r.top - (tall ? GAP * 2 : (floor - r.height) / 2);
        // Already in clear view: the page stays put.
        const clear = !s.top && r.top >= GAP * 2 && r.bottom <= floor - GAP;
        // A part near the page's end gets just enough room under it to come up above his box.
        const short = clear ? 0 : top - (document.documentElement.scrollHeight - H);
        if (short > 1) document.body.style.paddingBottom = `${(parseFloat(document.body.style.paddingBottom) || 0) + short}px`;
        if (!clear && Math.abs(top - window.scrollY) > 2) window.scrollTo({ top, behavior: calm() ? "auto" : "smooth" });
      }
      if (ninja !== "stand" || s.whole) return;
      const left = Math.max(4, r.left - 6);
      const up = Math.max(4, r.top - 6);
      let down = Math.min(r.bottom + 6, floor);
      if (s.rows && r.bottom + 6 > floor) {
        const ends = [...el.querySelectorAll(s.rows)].map((x) => x.getBoundingClientRect().bottom).filter((y) => y > up + 40 && y <= floor + 2);
        if (ends.length) down = Math.max(...ends) + 6;
      }
      const next: Rect | null = down - up < 12 ? null : { left, top: up, width: Math.min(W - 4, r.right + 6) - left, height: down - up };
      const k = JSON.stringify(next);
      if (k === drawn) return;
      drawn = k;
      setRing(next);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [spot, pathname, ninja, opening, put]);

  if (!spot || !tourHere()) return null;
  const s = STEPS[spot.at];
  const last = spot.at === STEPS.length - 1;
  const go = s.go && say(s.go, spot);
  return (
    <div ref={layer} className={css.tour} onMouseDown={(e) => !box.current?.contains(e.target as Node) && e.preventDefault()}>
      {/* The thing to tap is the real one on the page; this lies on top of it and presses it. */}
      {ring && (go ? <div className={`${css.ring} ${css.tap}`} style={ring} onClick={forward} data-tour-tap="" /> : <div className={css.ring} style={ring} />)}
      <div ref={box} className={`ninja-guide ${css.box}`} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-l`}>
        <div ref={mark} className={css.mark} data-run={ninja}>
          <NinjaMark className={css.ninja} />
        </div>
        <div className={css.words} aria-live="polite" aria-atomic="true">
          <p className={css.count}>{shownCount(spot)}</p>
          <h2 id={`${id}-t`}>{opening ? `Opening ${opening}` : say(s.title, spot)}</h2>
          <p id={`${id}-l`} className={css.line}>
            {opening ? "One moment." : say(s.line, spot)}
          </p>
        </div>
        {!last && (
          <button type="button" className={css.skip} onClick={end}>
            Skip the tour
          </button>
        )}
        <div className={css.buttons} data-wait={opening ? "" : undefined}>
          {before && (
            <button type="button" className={css.step} aria-disabled={!!opening} onClick={backward}>
              {before.away ? `Back to ${before.name === "your dashboard" ? "dashboard" : before.name}` : "Back"}
            </button>
          )}
          <button ref={main} type="button" className={`${css.step} ${css.main}`} aria-disabled={!!opening} onClick={forward}>
            {last ? "Done" : go || "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
