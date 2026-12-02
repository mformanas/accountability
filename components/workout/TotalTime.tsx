"use client";

/**
 * Box for a workout's total time. A number is minutes (the phone shows its number pad); "1:15" or "1h 15m"
 * also work from a keyboard. The parent keeps the text and reads it with parseMinutes.
 */
export function TotalTime({
  id,
  value,
  onChange,
  hint,
  error,
  placeholder = "e.g. 45",
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (text: string) => void;
  hint?: string;
  error?: string | null;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const described = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="total-time">
      <label htmlFor={id}>
        <span aria-hidden="true">⏱️ </span>Total time <span className="hint-inline">(minutes)</span>
      </label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={12}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={described}
        aria-invalid={error ? true : undefined}
        autoFocus={autoFocus}
      />
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="error">
          {error}
        </p>
      )}
    </div>
  );
}

export const TIME_ERROR = "Type minutes, like 45, or hours and minutes, like 1:15 (up to 10 hours).";
