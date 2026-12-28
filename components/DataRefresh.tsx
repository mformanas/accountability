"use client";

import { useEffect, useState } from "react";
import { refreshData, useDataState } from "@/lib/dataRefresh";

const ago = (at: number, now: number) => {
  const min = Math.floor((now - at) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  return `${h} hr ago`;
};

/**
 * Pages reuse the data already loaded, so this says how old it is and gets fresh data on a press.
 * Shown beside the main tabs on every page but sign-in.
 */
export function DataRefresh() {
  const { loadedAt, pending } = useDataState();
  const [asked, setAsked] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  // "Getting fresh data…" from the press until the reads it started (and any that follow them) are back.
  useEffect(() => {
    if (!asked || pending > 0) return;
    const t = setTimeout(() => setAsked(false), 400);
    return () => clearTimeout(t);
  }, [asked, pending]);
  const busy = asked;
  return (
    <div className="data-refresh">
      {loadedAt !== null && !busy && (
        <span className="data-refresh-age">
          Updated {ago(loadedAt, Math.max(now, loadedAt))}
        </span>
      )}
      {busy && (
        <span className="data-refresh-age" role="status">
          Getting fresh data…
        </span>
      )}
      <button
        type="button"
        className="data-refresh-button"
        onClick={() => {
          setAsked(true);
          setNow(Date.now());
          refreshData();
        }}
        disabled={busy}
      >
        <span aria-hidden="true" className={busy ? "data-refresh-spin" : undefined}>
          ↻
        </span>{" "}
        Refresh
      </button>
    </div>
  );
}
