// Small bits of cheer: an emoji for each category and friendly lines for the day's progress.

const KEYWORDS: [RegExp, string][] = [
  [/^\s*(\d+k\s+)?steps?\s*$|pedometer/i, "👟"],
  [/work ?out|gym|exercise|fitness|lift|yoga|run|walk|cardio/i, "💪"],
  [/career|work|job|study|learn|read|course|code/i, "💼"],
  [/protein|food|eat|meal|nutrition|diet|veg/i, "🥚"],
  [/cook|bake|kitchen|recipe/i, "🍳"],
  [/^\s*weight\s*$|weigh-?in/i, "⚖️"],
  [/water|hydrat|drink/i, "💧"],
  [/sleep|rest|bed/i, "😴"],
  [/meditat|mind|journal|gratitude|calm/i, "🧘"],
  [/read|book/i, "📚"],
  [/money|budget|save|finance/i, "🪙"],
  [/clean|tidy|chore|laundry/i, "🧹"],
  [/friend|family|call|social/i, "💌"],
  [/music|guitar|piano|sing/i, "🎵"],
  [/art|draw|paint|craft/i, "🎨"],
  [/dog|cat|pet/i, "🐾"],
];

const FALLBACK = ["🌟", "🌈", "🍀", "🌸", "🦄", "🐝", "🍓", "🎈"];

export function categoryEmoji(name: string) {
  for (const [re, emoji] of KEYWORDS) if (re.test(name)) return emoji;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length];
}

/** A friendly line for how the day is going. */
export function cheer(done: number, total: number) {
  if (total === 0) return "Add a few things to track and let's go!";
  if (done === 0) return "A fresh day! Pick one thing to start with.";
  if (done >= total) return "You did it all! Amazing work 🎉";
  if (done / total >= 0.5) return "Over halfway there, keep it up!";
  return "Nice start, you're on a roll!";
}

/** Greeting that fits the time of day. */
export function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 5) return "Up late";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
