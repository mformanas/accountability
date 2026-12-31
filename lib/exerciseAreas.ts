/**
 * Dec 31 (his words): "the category of the exercises should get further categorized such as upper chest, lower chest,
 * lower back, etc." A fixed list, one area per exercise, by the main area it works. Only for the exercise picker:
 * it changes no name, no saved data, and not which day (leg, push, pull) a workout counts toward.
 * An exercise not listed here shows under its muscle with no area heading.
 */
const AREAS: Record<string, string[]> = {
  // Chest
  "Upper chest": ["incline-dumbbell-press", "incline-dumbbell-fly", "incline-barbell-bench-press", "smith-incline-press", "cable-fly-low-to-high", "decline-pushup"],
  "Middle chest": ["modified-pushup", "pushup", "wide-pushup", "diamond-pushup", "chest-press", "dumbbell-bench-press", "dumbbell-fly", "dumbbell-pullover", "floor-press", "barbell-bench-press", "close-grip-bench-press", "smith-bench-press", "machine-chest-press", "cable-fly-mid", "pec-deck"],
  "Lower chest": ["decline-dumbbell-press", "decline-barbell-bench-press", "chest-dip", "cable-fly", "incline-pushup"],
  // Shoulders
  "Front shoulders": ["shoulder-press", "seated-dumbbell-press", "arnold-press", "machine-shoulder-press", "smith-shoulder-press", "kettlebell-press", "front-raise", "barbell-overhead-press"],
  "Side shoulders": ["lateral-raise", "cable-lateral-raise", "upright-row"],
  "Rear shoulders": ["reverse-pec-deck"],
  // Back
  Lats: ["lat-pulldown", "wide-grip-lat-pulldown", "close-grip-lat-pulldown", "reverse-grip-lat-pulldown", "straight-arm-pulldown", "pull-up", "chin-up", "neutral-grip-pull-up", "assisted-pull-up"],
  "Upper back": ["bent-over-row", "reverse-fly", "band-row", "band-seated-row", "band-pull-apart", "barbell-row", "underhand-barbell-row", "t-bar-row", "chest-supported-row", "cable-seated-row", "wide-grip-cable-row", "machine-row", "face-pull", "inverted-row"],
  "Lower back": ["barbell-deadlift", "good-morning", "back-extension", "superman"],
  Traps: ["barbell-shrug", "dumbbell-shrug"],
  // Arms
  Biceps: ["biceps-curl", "incline-dumbbell-curl", "concentration-curl", "hammer-curl", "barbell-curl", "ez-bar-curl", "preacher-curl", "cable-curl", "rope-hammer-curl"],
  Triceps: ["triceps-extension", "triceps-kickback", "close-grip-press", "triceps-pushdown", "rope-pushdown", "reverse-grip-pushdown", "overhead-cable-extension", "skull-crusher", "triceps-dip", "bench-dip"],
  Forearms: ["reverse-curl", "wrist-curl", "reverse-wrist-curl"],
  // Legs
  Quads: ["squat", "lunge", "step-up", "dumbbell-squat", "band-squat", "goblet-squat", "kettlebell-goblet-squat", "reverse-lunge", "walking-lunge", "bulgarian-split-squat", "lateral-lunge", "barbell-back-squat", "front-squat", "smith-squat", "sumo-squat", "jump-squat", "leg-press", "hack-squat", "leg-extension"],
  Hamstrings: ["dumbbell-rdl", "single-leg-rdl", "barbell-rdl", "kettlebell-deadlift", "sumo-deadlift", "trap-bar-deadlift", "band-hamstring-curl", "leg-curl", "lying-leg-curl"],
  Glutes: ["glute-bridge", "hip-thrust", "single-leg-glute-bridge", "cable-kickback", "hip-abduction", "ball-bridge", "band-hip-walk", "kettlebell-swing"],
  "Inner thighs": ["hip-adduction"],
  Calves: ["calf-raise", "seated-calf-raise", "smith-calf-raise"],
  // Core
  "Upper abs": ["crunch", "sit-up", "cable-crunch", "v-up"],
  "Lower abs": ["ball-reverse-crunch", "lying-leg-raise", "hanging-knee-raise", "hanging-leg-raise"],
  Obliques: ["russian-twist", "cable-woodchop", "bicycle-crunch", "pallof-press"],
  "Deep core": ["dead-bug", "bird-dog", "ab-wheel-rollout"],
};

const BY_ID = new Map<string, string>(Object.entries(AREAS).flatMap(([area, ids]) => ids.map((id) => [id, area] as [string, string])));

/** The area an exercise mainly works, like "Upper chest", or "" when its muscle has no useful split. */
export const areaOf = (id: string): string => BY_ID.get(id) ?? "";
/** Areas in the order they show in the picker. */
export const AREA_ORDER = Object.keys(AREAS);
