"use client";

import { ButtonHTMLAttributes, forwardRef } from "react";

/**
 * A round pencil (edit) or trash (remove) button. The pencil scribbles on hover; the trash can's lid hops up and
 * the can gives a little shake. Pressed, both squish. The label is read out, not shown.
 */
export const IconAction = forwardRef<
  HTMLButtonElement,
  { kind: "edit" | "remove"; label: string; busy?: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">
>(function IconAction({ kind, label, busy, className, ...rest }, ref) {
  return (
    <button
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
  );
});
