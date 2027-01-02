// The comic theme's heat scale (visual library, section 1): color means intensity, cooler is less, warmer is
// more, always measured against the person's own usual. Steps 1 to 5; 0 means nothing logged.

/** Step from how a value compares with the usual: a normal amount is step 3. */
export function stepFor(ratio: number) {
  if (!(ratio > 0)) return 1;
  return ratio < 0.5 ? 1 : ratio < 0.85 ? 2 : ratio < 1.15 ? 3 : ratio < 1.6 ? 4 : 5;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** A value's step against the other values on the same chart (their median is "usual"). 0 for nothing. */
export function heatOf(v: number | null | undefined, values: (number | null | undefined)[]) {
  if (!v) return 0;
  const xs = values.filter((x): x is number => typeof x === "number" && x > 0);
  if (!xs.length) return 3;
  return stepFor(v / median(xs));
}
