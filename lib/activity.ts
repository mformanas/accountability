// The demo home page's numbers: running totals for what the person tracks, this week's points for the
// friends board, sample friends and a line of encouragement for the day. Pure functions, no loading.
import { addDays, fromISO, toISO } from "./dates";
import { categoryEmoji } from "./fun";
import { distanceTotals } from "./workoutStats";
import { isStepsCategory, isWeightItem, type Category, type CheckIn } from "./store/types";
import { amountOf, minimumFor } from "./minimums";
import { isWorkoutCategory, withoutSports, type WorkoutLog } from "./workouts";

export type Range = "day" | "week" | "month" | "year";
export const RANGES: { id: Range; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

export const isCookingName = (name: string) => /cook|home meal/i.test(name);
/** Dec 31 (his call): Home meal, logged as breakfast, lunch or dinner; more than one a day, and any one is the day done.
 *  Saved as one number on the day: breakfast 1, lunch 2, dinner 4, added up. An older day ticked with no number is done
 *  with no meal named. */
export const HOME_MEAL = "Home meal";
/** Dec 31 (his call): Home meal is a record, not a goal: no done or not done, no part in any score. */
export const isHomeMeal = (name: string) => /^\s*home meals?\s*$/i.test(name);
type OwnGoal = { name: string; kind?: string };
/** Whether one of their own goals is the home meals record. A cooking goal saved before goals had a type (Jan 1) is too. */
export const isMealGoal = (c: OwnGoal) => isHomeMeal(c.name) || (c.kind === undefined && isCookingName(c.name));
/** The checklist item that home meals are kept on: Home meal, or Cooking from before. An item that one of their own
 *  goals logs to ("Cook dinner", or a goal they named Cooking) is that goal's, never this (Jan 1). */
export const mealItem = (cats: Category[], own: OwnGoal[]) => {
  const theirs = new Set(own.filter((c) => !isMealGoal(c)).map((c) => c.name.trim().toLowerCase()));
  return cats.find((c) => isHomeMeal(c.name)) ?? cats.find((c) => isCookingName(c.name) && !theirs.has(c.name.trim().toLowerCase()));
};
export const MEALS = ["Breakfast", "Lunch", "Dinner"] as const;
export const mealBit = (m: string) => 1 << MEALS.indexOf(m as (typeof MEALS)[number]);
export const mealsIn = (mask?: number) => MEALS.filter((_, i) => ((mask ?? 0) >> i) & 1);
/** Items that stay on the checklist but get no total (Manas, Dec 27: remove these from the numbers). */
const NO_TOTAL = /^\s*(healthy eating|books|sleep)\s*$/i;
export const isMeditationName = (name: string) => /meditat/i.test(name);

/** First day of the range holding today (weeks start on Sunday). */
export function rangeStart(range: Range, today: string) {
  const d = fromISO(today);
  if (range === "day") return today;
  if (range === "week") return addDays(today, -d.getDay());
  if (range === "month") return toISO(new Date(d.getFullYear(), d.getMonth(), 1));
  return toISO(new Date(d.getFullYear(), 0, 1));
}

/** Earliest day any range needs, so one load covers them all. */
export const loadStart = (today: string) => [rangeStart("week", today), rangeStart("year", today)].sort()[0];

export type Total = {
  key: string;
  emoji: string;
  value: string;
  label: string;
};

const whole = (n: number) => Math.round(n).toLocaleString();
const oneDecimal = (n: number) => (Math.round(n * 10) / 10).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const plural = (shown: string, one: string, many: string) => (shown === "1" || shown === "1.0" ? one : many);

/** Totals for the items the person tracks, between from and to (inclusive), biggest wins first in a fixed order. */
export function totals(
  categories: Category[],
  checkIns: CheckIn[],
  logs: WorkoutLog[],
  from: string,
  to: string,
): Total[] {
  const inRange = (d: string) => d >= from && d <= to;
  const rows = checkIns.filter((c) => inRange(c.date));
  const out: Total[] = [];
  // Steps, workouts, meditation and cooking first, then the rest in the person's order.
  const rank = (c: Category) =>
    isStepsCategory(c.name) ? 0 : isWorkoutCategory(c.name) ? 1 : /protein|water|hydrat/i.test(c.name) ? 2 : isMeditationName(c.name) ? 3 : isCookingName(c.name) ? 4 : 5;
  for (const c of [...categories].sort((a, b) => rank(a) - rank(b))) {
    if (isWeightItem(c) || NO_TOTAL.test(c.name)) continue;
    const mine = rows.filter((r) => r.categoryId === c.id);
    const doneDays = new Set(mine.filter((r) => r.done).map((r) => r.date)).size;
    if (isStepsCategory(c.name)) {
      const steps = mine.reduce((s, r) => s + (typeof r.value === "number" ? r.value : 0), 0);
      out.push({ key: c.id, emoji: "👟", value: whole(steps), label: plural(whole(steps), "step", "steps") });
    } else if (isWorkoutCategory(c.name)) {
      const range = logs.filter((l) => inRange(l.date) && !l.open);
      const count = withoutSports(range).length;
      const miles = distanceTotals(range);
      out.push({ key: `${c.id}-workouts`, emoji: "💪", value: whole(count), label: plural(whole(count), "workout", "workouts") });
      out.push({ key: `${c.id}-run`, emoji: "🏃", value: oneDecimal(miles.run), label: "miles run" });
      out.push({ key: `${c.id}-ride`, emoji: "🚴", value: oneDecimal(miles.ride), label: "miles biked" });
      out.push({ key: `${c.id}-swim`, emoji: "🏊", value: whole(miles.swim), label: "meters swum" });
    } else if (/protein/i.test(c.name)) {
      const grams = mine.reduce((s, r) => s + (typeof r.value === "number" ? r.value : 0), 0);
      out.push({ key: c.id, emoji: "🥚", value: whole(grams), label: "grams of protein" });
    } else if (/water|hydrat/i.test(c.name)) {
      const glasses = mine.reduce((s, r) => s + (typeof r.value === "number" ? r.value : 0), 0);
      out.push({ key: c.id, emoji: "💧", value: whole(glasses), label: `${plural(whole(glasses), "glass", "glasses")} of water` });
    } else if (isMeditationName(c.name)) {
      const minutes = mine.reduce((s, r) => s + (typeof r.value === "number" ? r.value : 0), 0);
      const hours = minutes / 60;
      out.push({ key: c.id, emoji: "🧘", value: oneDecimal(hours), label: `${plural(oneDecimal(hours), "hour", "hours")} of meditation` });
    } else if (isCookingName(c.name)) {
      out.push({ key: c.id, emoji: "🍳", value: whole(doneDays), label: `${plural(whole(doneDays), "day", "days")} cooked at home` });
    } else {
      out.push({ key: c.id, emoji: categoryEmoji(c.name), value: whole(doneDays), label: `${plural(whole(doneDays), "day", "days")} of ${c.name}` });
    }
  }
  return out;
}

/** This week's points: one for every item checked off each day (Weight aside). */
export function weekPoints(categories: Category[], checkIns: CheckIn[], today: string) {
  const from = rangeStart("week", today);
  const ids = new Set(categories.filter((c) => !isWeightItem(c)).map((c) => c.id));
  return checkIns.filter((r) => r.done && ids.has(r.categoryId) && r.date >= from && r.date <= today).length;
}

/** Made-up friends for the demo's board. Their points grow through the week, the same every time for a day. */
const SAMPLE_FRIENDS = [
  { name: "Maya", perDay: 3.4, emoji: "🦊" },
  { name: "Jordan", perDay: 2.9, emoji: "🐻" },
  { name: "Sam", perDay: 2.3, emoji: "🐢" },
  { name: "Priya", perDay: 1.8, emoji: "🦉" },
];

export type Player = { name: string; emoji: string; points: number; you?: boolean };

export function leaderboard(yourName: string, yourPoints: number, today: string): Player[] {
  const days = fromISO(today).getDay() + 1; // Sunday is day 1 of the week
  const friends: Player[] = SAMPLE_FRIENDS.map((f, i) => ({
    name: f.name,
    emoji: f.emoji,
    points: Math.max(0, Math.round(f.perDay * days + ((i * 7 + days * 3) % 3) - 1)),
  }));
  const players: Player[] = [...friends, { name: yourName, emoji: "⭐", points: yourPoints, you: true }];
  return players.sort(
    (a, b) => b.points - a.points || (a.you ? -1 : b.you ? 1 : a.name.localeCompare(b.name)),
  );
}

/** Days between from and to (inclusive) on which every item that counts was done; number items count once they reach their minimum. */
export function finishedDays(categories: Category[], checkIns: CheckIn[], mins: Record<string, number>, from: string, to: string) {
  const counted = categories.filter((c) => c.counts && !isWeightItem(c));
  if (counted.length === 0) return 0;
  const byDay = new Map<string, Map<string, CheckIn>>();
  for (const r of checkIns) {
    if (r.date < from || r.date > to) continue;
    if (!byDay.has(r.date)) byDay.set(r.date, new Map());
    byDay.get(r.date)!.set(r.categoryId, r);
  }
  let n = 0;
  byDay.forEach((rows) => {
    const all = counted.every((c) => {
      const r = rows.get(c.id);
      if (!r) return false;
      const am = amountOf(c);
      if (am && typeof r.value === "number") return r.value >= minimumFor(c, mins);
      return r.done;
    });
    if (all) n++;
  });
  return n;
}

/** The real board: you and the people you follow, by finished days this week (all anyone shares). */
export function realBoard(yourName: string, yourDays: number, people: { id: string; name: string }[], finished: { userId: string }[]): Player[] {
  const count = new Map<string, number>();
  for (const f of finished) count.set(f.userId, (count.get(f.userId) ?? 0) + 1);
  const players: Player[] = people.map((p, i) => ({ name: p.name || p.id, emoji: FRIEND_EMOJI[i % FRIEND_EMOJI.length], points: count.get(p.id) ?? 0 }));
  players.push({ name: yourName, emoji: "⭐", points: yourDays, you: true });
  return players.sort((a, b) => b.points - a.points || (a.you ? -1 : b.you ? 1 : a.name.localeCompare(b.name)));
}

const FRIEND_EMOJI = ["🦊", "🐻", "🐢", "🦉", "🐝", "🐼", "🦁", "🐙"];

/** One friendly line on where you stand. */
export function standing(board: Player[], unit: "point" | "day" = "point") {
  const i = board.findIndex((p) => p.you);
  if (i === 0) {
    if (board.length === 1) return "You're in first place.";
    const lead = board[0].points - board[1].points;
    return lead === 0 ? `You're tied for first with ${board[1].name}. Keep it up!` : `You're in first place, ${lead} ${lead === 1 ? unit : unit + "s"} ahead of ${board[1].name}.`;
  }
  const ahead = board[i - 1];
  const gap = ahead.points - board[i].points;
  return gap === 0
    ? `You're tied with ${ahead.name}. ${unit === "day" ? "Finish today to pull ahead." : "One more check-off puts you ahead."}`
    : `${gap} ${gap === 1 ? unit : unit + "s"} behind ${ahead.name}. ${unit === "day" ? "Each day you finish counts." : "Each item you check off is a point."}`;
}

const LINES = [
  "Small steps still move you forward.",
  "You don't have to be fast. You just have to keep going.",
  "Show up today. Future you is already grateful.",
  "Progress you can count beats perfect plans you can't.",
  "One good day starts with one checked box.",
  "Consistency is quiet, and it wins anyway.",
  "Every mile, rep and home-cooked meal adds up.",
  "Rest days count too. Coming back counts most.",
  "Do it for the streak, stay for how good it feels.",
  "Your only competition is yesterday, and your friends, a little.",
  "A short walk is still a walk. Log it.",
  "Strong habits are built on ordinary Tuesdays.",
];

/** The day's line, the same all day. */
export function lineOfTheDay(today: string) {
  const d = fromISO(today);
  const start = new Date(d.getFullYear(), 0, 0);
  const day = Math.round((d.getTime() - start.getTime()) / 86_400_000);
  return LINES[day % LINES.length];
}
