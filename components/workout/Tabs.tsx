"use client";

import { KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode, useEffect, useRef, useState } from "react";

type Tab = { id: string; label: string; content: ReactNode };

/** How long a finger rests on a tab before it lifts for dragging, and how far it may wander meanwhile. */
const HOLD_MS = 350;
const HOLD_SLOP = 10;
/** A mouse drag starts once the pointer has moved this far with the button down. */
const MOUSE_START = 6;

type Drag = {
  id: string;
  /** Where the press began, to tell a drag from a tap or a swipe. */
  x: number;
  y: number;
  started: boolean;
  timer: number | null;
  kind: "touch" | "mouse";
};

/**
 * Accessible tabs (WAI-ARIA pattern): arrow keys move between tabs, Tab moves into the panel.
 * With `onReorder`, the tabs can be put in another order: press and hold a tab, then drag it (touch),
 * drag it with the mouse, or press Alt with the left or right arrow key. A tap or click still switches tabs.
 */
export function Tabs({
  label,
  tabs,
  active,
  onChange,
  order,
  onReorder,
}: {
  label: string;
  tabs: Tab[];
  active: string;
  onChange: (id: string) => void;
  /** Tab ids in the order to show them. Tabs left out keep their place after the listed ones. */
  order?: string[];
  /** Called once a drag (or Alt+arrow) leaves the tabs in a new order. */
  onReorder?: (order: string[]) => void;
}) {
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const listRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  // The order while a drag is under way; it becomes the real order when the finger or button lifts.
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);
  const dragOrderRef = useRef<string[] | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  // The click that follows a drag is not a tap on the tab.
  const skipClick = useRef(false);

  const byId = new Map(tabs.map((t) => [t.id, t]));
  const listed = (order ?? []).filter((id) => byId.has(id));
  const baseOrder = [...listed, ...tabs.map((t) => t.id).filter((id) => !listed.includes(id))];
  const shown = (dragOrder ?? baseOrder).map((id) => byId.get(id)).filter((t): t is Tab => Boolean(t));
  const baseRef = useRef(baseOrder);
  baseRef.current = baseOrder;
  const reorderRef = useRef(onReorder);
  reorderRef.current = onReorder;
  const labelsRef = useRef(byId);
  labelsRef.current = byId;

  function setLive(next: string[] | null) {
    dragOrderRef.current = next;
    setDragOrder(next);
  }

  function position(id: string, list: string[]) {
    return `${labelsRef.current.get(id)?.label ?? id} moved to position ${list.indexOf(id) + 1} of ${list.length}.`;
  }

  /** Moves the lifted tab to wherever the pointer is over the row of tabs. */
  function moveTo(x: number) {
    const d = drag.current;
    const current = dragOrderRef.current;
    if (!d || !current) return;
    const others = current.filter((id) => id !== d.id);
    let index = others.length;
    for (let i = 0; i < others.length; i++) {
      const r = refs.current.get(others[i])?.getBoundingClientRect();
      if (r && x < r.left + r.width / 2) {
        index = i;
        break;
      }
    }
    const next = [...others.slice(0, index), d.id, ...others.slice(index)];
    if (next.some((id, i) => id !== current[i])) setLive(next);
    // Keep the lifted tab in view when the row scrolls sideways on a narrow screen.
    const list = listRef.current;
    if (list) {
      const r = list.getBoundingClientRect();
      if (x < r.left + 24) list.scrollLeft -= 12;
      else if (x > r.right - 24) list.scrollLeft += 12;
    }
  }

  function lift(d: Drag) {
    d.started = true;
    setLive(baseRef.current);
    setLifted(d.id);
    try {
      navigator.vibrate?.(10);
    } catch {
      // No vibration on this device.
    }
  }

  function finish(cancelled = false) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.timer !== null) window.clearTimeout(d.timer);
    if (!d.started) return;
    skipClick.current = true;
    window.setTimeout(() => (skipClick.current = false), 400);
    const next = dragOrderRef.current;
    setLive(null);
    setLifted(null);
    if (!cancelled && next && next.some((id, i) => id !== baseRef.current[i])) {
      reorderRef.current?.(next);
      setAnnounce(position(d.id, next));
    }
  }

  // Touch: press and hold to lift, so a quick tap switches tabs and a swipe still scrolls.
  // Touch events (not pointer events) are used so a lifted drag can stop the page from scrolling.
  const canReorder = Boolean(onReorder);
  useEffect(() => {
    const list = listRef.current;
    if (!list || !canReorder) return;
    const tabIdOf = (t: EventTarget | null) =>
      t instanceof Element ? t.closest<HTMLElement>('[role="tab"]')?.dataset.tabId ?? null : null;

    function onStart(e: TouchEvent) {
      if (e.touches.length !== 1) return finish(true);
      const id = tabIdOf(e.target);
      if (!id) return;
      const t = e.touches[0];
      const d: Drag = { id, x: t.clientX, y: t.clientY, started: false, timer: null, kind: "touch" };
      d.timer = window.setTimeout(() => {
        d.timer = null;
        if (drag.current === d) lift(d);
      }, HOLD_MS);
      drag.current = d;
    }
    function onMove(e: TouchEvent) {
      const d = drag.current;
      if (!d || d.kind !== "touch") return;
      const t = e.touches[0];
      if (!d.started) {
        // Moved before the hold finished: it's a scroll or a swipe, not a drag.
        if (Math.hypot(t.clientX - d.x, t.clientY - d.y) > HOLD_SLOP) finish(true);
        return;
      }
      if (e.cancelable) e.preventDefault();
      moveTo(t.clientX);
    }
    function onEnd(e: TouchEvent) {
      const d = drag.current;
      if (!d || d.kind !== "touch") return;
      if (d.started && e.cancelable) e.preventDefault(); // no tap after a drag
      finish(e.type === "touchcancel");
    }
    list.addEventListener("touchstart", onStart, { passive: true });
    list.addEventListener("touchmove", onMove, { passive: false });
    list.addEventListener("touchend", onEnd);
    list.addEventListener("touchcancel", onEnd);
    return () => {
      list.removeEventListener("touchstart", onStart);
      list.removeEventListener("touchmove", onMove);
      list.removeEventListener("touchend", onEnd);
      list.removeEventListener("touchcancel", onEnd);
    };
    // finish, lift and moveTo read only refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canReorder]);

  // Mouse and pen: drag once the pointer has moved a little with the button down.
  function onPointerDown(e: ReactPointerEvent<HTMLButtonElement>, id: string) {
    if (!onReorder || e.pointerType === "touch" || e.button !== 0) return;
    drag.current = { id, x: e.clientX, y: e.clientY, started: false, timer: null, kind: "mouse" };
  }
  function onPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.kind !== "mouse") return;
    if (!d.started) {
      if (Math.abs(e.clientX - d.x) < MOUSE_START) return;
      lift(d);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Capture isn't essential; the drag still follows the pointer over the tabs.
      }
    }
    moveTo(e.clientX);
  }
  function onPointerEnd(e: ReactPointerEvent<HTMLButtonElement>) {
    if (drag.current?.kind === "mouse") finish(e.type === "pointercancel");
  }

  function onKeyDown(e: KeyboardEvent, i: number) {
    const ids = shown.map((t) => t.id);
    if (onReorder && e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      // Alt + arrow moves the focused tab one place.
      e.preventDefault();
      const to = i + (e.key === "ArrowRight" ? 1 : -1);
      if (to < 0 || to >= ids.length) return;
      const next = [...ids];
      [next[i], next[to]] = [next[to], next[i]];
      onReorder(next);
      setAnnounce(position(ids[i], next));
      // Moving the button in the page can drop focus; keep it on the tab that moved.
      const moved = ids[i];
      requestAnimationFrame(() => refs.current.get(moved)?.focus());
      return;
    }
    const moves: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: shown.length - 1 };
    if (!(e.key in moves)) return;
    e.preventDefault();
    const next = shown[(moves[e.key] + shown.length) % shown.length];
    onChange(next.id);
    refs.current.get(next.id)?.focus();
  }

  return (
    <div className="tabs">
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        className={`tablist${onReorder ? " reorderable" : ""}${lifted ? " dragging" : ""}`}
      >
        {shown.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              if (el) refs.current.set(t.id, el);
            }}
            role="tab"
            id={`tab-${t.id}`}
            data-tab-id={t.id}
            aria-selected={t.id === active}
            aria-controls={`panel-${t.id}`}
            aria-describedby={onReorder ? "tab-move-help" : undefined}
            tabIndex={t.id === active ? 0 : -1}
            className={lifted === t.id ? "lifted" : undefined}
            onClick={() => {
              if (skipClick.current) return;
              onChange(t.id);
            }}
            onKeyDown={(e) => onKeyDown(e, i)}
            onPointerDown={(e) => onPointerDown(e, t.id)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onContextMenu={(e) => {
              // A long press on a phone lifts the tab; don't open the browser's menu over it.
              if (onReorder && drag.current) e.preventDefault();
            }}
            type="button"
          >
            {t.label}
          </button>
        ))}
      </div>
      {onReorder && (
        <>
          <p id="tab-move-help" className="visually-hidden">
            To move this tab, press Alt with the left or right arrow key, or press and hold it, then drag.
          </p>
          <p className="visually-hidden" role="status" aria-live="polite">
            {announce}
          </p>
        </>
      )}
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`panel-${t.id}`}
          aria-labelledby={`tab-${t.id}`}
          hidden={t.id !== active}
          tabIndex={0}
          className="tabpanel"
        >
          {t.id === active && t.content}
        </div>
      ))}
    </div>
  );
}
