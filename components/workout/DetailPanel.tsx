"use client";

import { useEffect, useId, useRef } from "react";

/** What a tapped chart point opens: facts as label and value, then a list (say, the workouts that week). */
export type ChartDetail = {
  title: string;
  rows?: { label: string; value: string }[];
  /** A heading for the list, e.g. "Workouts". */
  listTitle?: string;
  items?: { title: string; meta?: string }[];
  /** Shown when the list is empty, e.g. "No workouts this week." */
  empty?: string;
};

/**
 * A panel with every detail of one chart point. A side panel on wide screens, a sheet from the bottom on phones.
 * Built on <dialog>, so focus stays inside, Escape closes it and focus goes back to where it was. Tapping outside
 * closes it too.
 */
export function DetailPanel({ detail, onClose }: { detail: ChartDetail | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (detail && !d.open) d.showModal();
    if (!detail && d.open) d.close();
  }, [detail]);

  return (
    <dialog
      ref={ref}
      className="detail-panel"
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // A click on the dialog itself (not its contents) is a click on the backdrop.
        if (e.target === ref.current) onClose();
      }}
    >
      {detail && (
        <div className="detail-panel-body">
          <div className="detail-panel-head">
            <h2 id={titleId}>{detail.title}</h2>
            <button type="button" className="icon-button detail-panel-close" aria-label="Close details" onClick={onClose} autoFocus>
              ×
            </button>
          </div>
          {detail.rows && detail.rows.length > 0 && (
            <dl className="detail-rows">
              {detail.rows.map((r) => (
                <div key={r.label}>
                  <dt>{r.label}</dt>
                  <dd>{r.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {(detail.items || detail.empty) && (
            <>
              {detail.listTitle && <h3>{detail.listTitle}</h3>}
              {detail.items && detail.items.length > 0 ? (
                <ul className="detail-list">
                  {detail.items.map((it, i) => (
                    <li key={i}>
                      <strong>{it.title}</strong>
                      {it.meta && <span>{it.meta}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                detail.empty && <p className="hint">{detail.empty}</p>
              )}
            </>
          )}
          <button type="button" className="text-button detail-panel-done" onClick={onClose}>
            Close
          </button>
        </div>
      )}
    </dialog>
  );
}
