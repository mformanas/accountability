"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";

/** What a tapped chart point opens: facts as label and value, then a list (say, the workouts that week). */
export type ChartDetail = {
  title: string;
  rows?: { label: string; value: string }[];
  /** A heading for the list, e.g. "Workouts". */
  listTitle?: string;
  items?: { title: string; meta?: string; detail?: ChartDetail }[];
  /** Bars with a share of the whole, e.g. time in each heart rate zone. */
  bars?: { label: string; value: string; pct: number }[];
  barsTitle?: string;
  /** The rows say it all: the chart adds no value row of its own. */
  ownRows?: boolean;
  /** A quiet line, e.g. what this workout didn't record. */
  note?: string;
  /** Shown when the list is empty, e.g. "No workouts this week." */
  empty?: string;
};

/**
 * The one side panel: on wide screens it slides in from the right, on phones it is a sheet from the bottom. Built on
 * <dialog>, so focus stays inside, Escape closes it and focus goes back to where it was. Tapping outside closes it,
 * unless onClose decides not to (the edit panel keeps typed changes, see DayHistory).
 */
export function SidePanel({ open, title, onClose, back, children }: { open: boolean; title: string; onClose: () => void; back?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="detail-panel"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // A click on the dialog itself (not its contents) is a click on the backdrop.
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="detail-panel-body">
          <div className="detail-panel-head">
            {back && (
              <button type="button" className="icon-button detail-panel-back" aria-label="Back to the list" onClick={back}>
                ←
              </button>
            )}
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="icon-button detail-panel-close" aria-label="Close" onClick={onClose} autoFocus>
              ×
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** A panel with every detail of one chart point. */
export function DetailPanel({ detail: top, onClose }: { detail: ChartDetail | null; onClose: () => void }) {
  // Dec 30 (his call): picking one workout in the list opens its own details, with a way back to the list.
  const [sub, setSub] = useState<ChartDetail | null>(null);
  useEffect(() => setSub(null), [top]);
  const detail = sub ?? top;

  return (
    <SidePanel open={!!detail} title={detail?.title ?? ""} onClose={onClose} back={sub ? () => setSub(null) : undefined}>
      {detail && (
        <>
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
          {detail.bars && detail.bars.length > 0 && (
            <>
              {detail.barsTitle && <h3>{detail.barsTitle}</h3>}
              <ul className="detail-bars">
                {detail.bars.map((b) => (
                  <li key={b.label}>
                    <span className="detail-bar-label">{b.label}</span>
                    <span className="detail-bar-track" aria-hidden="true">
                      <span className="detail-bar-fill" style={{ width: `${Math.max(0, Math.min(100, b.pct))}%` }} />
                    </span>
                    <span className="detail-bar-value">{b.value}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {detail.note && <p className="hint">{detail.note}</p>}
          {(detail.items || detail.empty) && (
            <>
              {detail.listTitle && <h3>{detail.listTitle}</h3>}
              {detail.items && detail.items.length > 0 ? (
                <ul className="detail-list">
                  {detail.items.map((it, i) => (
                    <li key={i}>
                      {it.detail ? (
                        <button type="button" className="detail-list-open" onClick={() => setSub(it.detail!)}>
                          <strong>{it.title}</strong>
                          {it.meta && <span>{it.meta}</span>}
                          <span className="detail-list-more" aria-hidden="true">
                            ›
                          </span>
                        </button>
                      ) : (
                        <>
                          <strong>{it.title}</strong>
                          {it.meta && <span>{it.meta}</span>}
                        </>
                      )}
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
        </>
      )}
    </SidePanel>
  );
}
