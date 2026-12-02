// A workout's total time: typed by hand in Manual, or taken from the clock in a guided workout.

/** Longest total time a workout can carry: 10 hours. */
export const MAX_WORKOUT_MINUTES = 600;

/**
 * Minutes from what was typed. A plain number is minutes ("45"); "1:15", "1h 15m", "1 hr 15 min", "90 min"
 * and "1.5 h" work too. Blank gives null (no time). Anything else, or a time outside 1 minute to 10 hours,
 * gives NaN so the form can say so.
 */
export function parseMinutes(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  let minutes = NaN;
  let m: RegExpExecArray | null;
  if ((m = /^(\d+(?:\.\d+)?)\s*(m|min|mins|minutes?)?$/.exec(t))) minutes = Number(m[1]);
  else if ((m = /^(\d+):(\d{1,2})$/.exec(t))) minutes = Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  else if ((m = /^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\s*(?:(\d+)\s*(?:m|min|mins|minutes?)?)?$/.exec(t)))
    minutes = Number(m[1]) * 60 + Number(m[2] ?? 0);
  minutes = Math.round(minutes);
  return minutes >= 1 && minutes <= MAX_WORKOUT_MINUTES ? minutes : NaN;
}

/** A saved total time, kept only when it's a whole number of minutes in range. */
export function cleanMinutes(v: unknown): number | undefined {
  const n = typeof v === "number" ? Math.round(v) : NaN;
  return n >= 1 && n <= MAX_WORKOUT_MINUTES ? n : undefined;
}

/** "45 min", "1 hr", "1 hr 5 min". */
export function formatMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h} hr${m ? ` ${m} min` : ""}` : `${m} min`;
}
