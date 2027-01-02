// Dates are plain YYYY-MM-DD strings in the user's local time zone.

const pad = (n: number) => String(n).padStart(2, "0");

export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function fromISO(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number) {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export const todayISO = () => toISO(new Date());

export type Month = { year: number; month: number }; // month is 0-11

export const monthOf = (s: string): Month => {
  const d = fromISO(s);
  return { year: d.getFullYear(), month: d.getMonth() };
};

export function shiftMonth({ year, month }: Month, delta: number): Month {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

export const formatLong = (s: string) =>
  fromISO(s).toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

export const formatMonth = ({ year, month }: Month) =>
  new Date(year, month, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
