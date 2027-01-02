// A workout's total time: typed by hand in Manual, or taken from the clock in a guided workout.

/** Longest total time a workout can carry: 10 hours. */
export const MAX_WORKOUT_MINUTES = 600;

/** A saved total time, kept only when it's a whole number of minutes in range. */
export function cleanMinutes(v: unknown): number | undefined {
  const n = typeof v === "number" ? Math.round(v) : NaN;
  return n >= 1 && n <= MAX_WORKOUT_MINUTES ? n : undefined;
}
