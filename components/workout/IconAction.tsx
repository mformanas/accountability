"use client";

import { ButtonHTMLAttributes, forwardRef, useEffect, useRef, useState } from "react";

/**
 * A round pencil (edit) or trash (remove) button. The trash always asks in a pop-up before its action runs. The pencil scribbles on hover; the trash can's lid hops up and
 * the can gives a little shake. Pressed, both squish. The label is read out, not shown.
 */
export const IconAction = forwardRef<
  HTMLButtonElement,
  { kind: "edit" | "remove" | "calendar" | "link"; label: string; busy?: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">
>(function IconAction({ kind, label, busy, className, onClick, ...rest }, ref) {
  // Dec 31 (his call): "whenever there is a delete icon and I click it, there should be a pop-up to confirm the delete.
  // It should not just delete anything." Every trash asks first; Cancel, Escape or a click outside changes nothing.
  const [ask, setAsk] = useState<React.MouseEvent<HTMLButtonElement> | null>(null);
  const what = label.replace(/^(remove|delete)\s+/i, "");
  return (
    <>
    {kind === "remove" && (
      <ConfirmDelete
        open={!!ask}
        text={`Delete ${what}?`}
        onNo={() => setAsk(null)}
        onYes={() => {
          const e = ask;
          setAsk(null);
          if (e) onClick?.(e);
        }}
      />
    )}
    <button
      onClick={(e) => {
        if (kind === "remove") {
          e.persist?.();
          setAsk(e);
        } else onClick?.(e);
      }}
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={`icon-action is-${kind}${busy ? " is-busy" : ""}${className ? ` ${className}` : ""}`}
      {...rest}
    >
      {kind === "edit" ? (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" className="ia-pencil">
          <path
            d="M4 20l1-4.2L15.6 5.2a2 2 0 012.8 0l.4.4a2 2 0 010 2.8L8.2 19 4 20z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M13.8 7l3.2 3.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      ) : kind === "calendar" ? (
        // Dec 31 (his call): the race row's calendar button is the same shared icon button as edit and trash.
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" className="ia-cal" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="5" width="17" height="15" rx="2" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
          <circle cx="15.5" cy="15" r="1.6" />
        </svg>
      ) : kind === "link" ? (
        // Jan 2: link a typed workout with its Apple Health one by hand (HealthLinkPanel), the shared icon button too.
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" className="ia-link" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.2 1.2" />
          <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.2-1.2" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" className="ia-trash">
          <g className="ia-lid">
            <path d="M4 6.5h16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M9.5 6.5V4.8c0-.7.5-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2v1.7" fill="none" stroke="currentColor" strokeWidth="2" />
          </g>
          <g className="ia-can">
            <path d="M6 9l1 10.2c.1.9.8 1.6 1.7 1.6h6.6c.9 0 1.6-.7 1.7-1.6L18 9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M10 11.5v6M14 11.5v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </g>
        </svg>
      )}
    </button>
    </>
  );
});

/** The app-wide delete confirm. Also used to throw away an unfinished workout (yes/no labels change, look stays). */
export function ConfirmDelete({ open, text, onYes, onNo, yes = "Delete", no = "Cancel" }: { open: boolean; text: string; onYes: () => void; onNo: () => void; yes?: string; no?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="detail-panel confirm-pop"
      aria-label={text}
      onCancel={(e) => {
        e.preventDefault();
        onNo();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === ref.current) onNo();
      }}
    >
      {open && (
        <div className="detail-panel-body">
          <p className="confirm-pop-text">{text}</p>
          <div className="confirm-pop-row">
            <button type="button" onClick={onNo} autoFocus>
              {no}
            </button>
            <button type="button" className="primary-button confirm-pop-delete" onClick={onYes}>
              {yes}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
