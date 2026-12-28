/**
 * The kind of habit a card or stats page is about, read from its emoji. The manga theme gives each kind its own
 * color (app/theme-manga.css, data-kind). Nothing else depends on it, and unknown habits fall back to "other".
 */
const KINDS: Record<string, string> = {
  "👟": "steps",
  "💪": "workouts",
  "🏃": "run",
  "🚴": "ride",
  "🏊": "swim",
  "🥚": "protein",
  "💧": "water",
  "🧘": "meditation",
  "🍳": "cooking",
};

export const habitKind = (emoji: string | null | undefined): string => (emoji && KINDS[emoji]) || "other";
