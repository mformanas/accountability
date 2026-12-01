// Which muscles each exercise works, for the body diagram in the workout player.
// "main" muscles do most of the work; "also" muscles help or hold you steady.

export type MuscleId =
  | "chest"
  | "front-delts"
  | "side-delts"
  | "rear-delts"
  | "biceps"
  | "triceps"
  | "forearms"
  | "traps"
  | "upper-back"
  | "lats"
  | "lower-back"
  | "abs"
  | "obliques"
  | "hip-flexors"
  | "glutes"
  | "glute-med"
  | "quads"
  | "adductors"
  | "hamstrings"
  | "calves";

/** Display name, and which side of the body the label sits on. */
export const MUSCLES: Record<MuscleId, { name: string; view: "front" | "back" }> = {
  chest: { name: "Chest", view: "front" },
  "front-delts": { name: "Front delts", view: "front" },
  "side-delts": { name: "Side delts", view: "front" },
  "rear-delts": { name: "Rear delts", view: "back" },
  biceps: { name: "Biceps", view: "front" },
  triceps: { name: "Triceps", view: "back" },
  forearms: { name: "Forearms", view: "front" },
  traps: { name: "Traps", view: "back" },
  "upper-back": { name: "Upper back", view: "back" },
  lats: { name: "Lats", view: "back" },
  "lower-back": { name: "Lower back", view: "back" },
  abs: { name: "Abs", view: "front" },
  obliques: { name: "Obliques", view: "front" },
  "hip-flexors": { name: "Hip flexors", view: "front" },
  glutes: { name: "Glutes", view: "back" },
  "glute-med": { name: "Outer glutes", view: "back" },
  quads: { name: "Quads", view: "front" },
  adductors: { name: "Inner thighs", view: "front" },
  hamstrings: { name: "Hamstrings", view: "back" },
  calves: { name: "Calves", view: "back" },
};

export type MuscleWork = { main: MuscleId[]; also: MuscleId[] };

const squat: MuscleWork = { main: ["quads", "glutes"], also: ["adductors", "hamstrings"] };
const plank: MuscleWork = { main: ["abs"], also: ["obliques", "front-delts", "glutes"] };
const pushup: MuscleWork = { main: ["chest", "triceps"], also: ["front-delts", "abs"] };
const bridge: MuscleWork = { main: ["glutes"], also: ["hamstrings", "lower-back"] };
const row: MuscleWork = { main: ["lats", "upper-back"], also: ["rear-delts", "biceps"] };

const BY_EXERCISE: Record<string, MuscleWork> = {
  squat,
  "dumbbell-squat": squat,
  "band-squat": squat,
  "goblet-squat": { main: ["quads", "glutes"], also: ["adductors", "abs"] },
  lunge: { main: ["quads", "glutes"], also: ["hamstrings", "adductors", "calves"] },
  "reverse-lunge": { main: ["glutes", "quads"], also: ["hamstrings", "adductors"] },
  "step-up": { main: ["quads", "glutes"], also: ["hamstrings", "calves"] },
  "dumbbell-rdl": { main: ["hamstrings", "glutes"], also: ["lower-back"] },
  "glute-bridge": bridge,
  "ball-bridge": bridge,
  "band-hamstring-curl": { main: ["hamstrings"], also: ["calves"] },
  "band-hip-walk": { main: ["glute-med"], also: ["glutes"] },
  "calf-raise": { main: ["calves"], also: [] },
  pushup,
  "modified-pushup": pushup,
  "chest-press": { main: ["chest"], also: ["triceps", "front-delts"] },
  "floor-press": { main: ["chest", "triceps"], also: ["front-delts"] },
  "shoulder-press": { main: ["front-delts"], also: ["side-delts", "triceps"] },
  "lateral-raise": { main: ["side-delts"], also: ["traps"] },
  "triceps-extension": { main: ["triceps"], also: [] },
  "bent-over-row": row,
  "band-row": row,
  "band-seated-row": { main: ["upper-back", "lats"], also: ["rear-delts", "biceps"] },
  "reverse-fly": { main: ["rear-delts", "upper-back"], also: ["traps"] },
  "band-pull-apart": { main: ["rear-delts", "upper-back"], also: ["traps"] },
  "biceps-curl": { main: ["biceps"], also: ["forearms"] },
  "hammer-curl": { main: ["biceps", "forearms"], also: [] },
  "reverse-curl": { main: ["forearms", "biceps"], also: [] },
  "triceps-kickback": { main: ["triceps"], also: ["rear-delts"] },
  "close-grip-press": { main: ["triceps"], also: ["chest", "front-delts"] },
  "wrist-curl": { main: ["forearms"], also: [] },
  "reverse-wrist-curl": { main: ["forearms"], also: [] },
  "farmers-hold": { main: ["forearms", "traps"], also: ["abs"] },
  crunch: { main: ["abs"], also: ["obliques"] },
  plank,
  "ball-plank": plank,
  "side-plank": { main: ["obliques"], also: ["abs", "glute-med"] },
  "ball-reverse-crunch": { main: ["abs"], also: ["obliques", "hip-flexors"] },
  "dead-bug": { main: ["abs"], also: ["obliques", "hip-flexors"] },
  "russian-twist": { main: ["obliques"], also: ["abs"] },
  "bicycle-crunch": { main: ["obliques", "abs"], also: ["hip-flexors"] },
  walk: { main: ["quads", "glutes", "calves"], also: ["hamstrings"] },
  run: { main: ["quads", "hamstrings", "glutes", "calves"], also: ["abs"] },
  cycle: { main: ["quads", "glutes"], also: ["hamstrings", "calves"] },
  // Gym equipment
  "barbell-back-squat": { main: ["quads", "glutes"], also: ["adductors", "hamstrings", "lower-back", "abs"] },
  "barbell-deadlift": { main: ["glutes", "hamstrings", "lower-back"], also: ["quads", "traps", "lats", "forearms"] },
  "barbell-bench-press": { main: ["chest", "triceps"], also: ["front-delts"] },
  "barbell-row": { main: ["lats", "upper-back"], also: ["rear-delts", "biceps", "lower-back"] },
  "barbell-overhead-press": { main: ["front-delts", "triceps"], also: ["side-delts", "traps", "abs"] },
  "barbell-curl": { main: ["biceps"], also: ["forearms"] },
  "lat-pulldown": { main: ["lats"], also: ["biceps", "upper-back", "rear-delts"] },
  "cable-seated-row": { main: ["upper-back", "lats"], also: ["rear-delts", "biceps"] },
  "cable-fly": { main: ["chest"], also: ["front-delts"] },
  "triceps-pushdown": { main: ["triceps"], also: [] },
  "leg-press": { main: ["quads", "glutes"], also: ["hamstrings", "adductors"] },
  "leg-extension": { main: ["quads"], also: [] },
  "leg-curl": { main: ["hamstrings"], also: ["calves"] },
  "pull-up": { main: ["lats", "biceps"], also: ["upper-back", "rear-delts", "forearms", "abs"] },
};

export const musclesFor = (exerciseId: string): MuscleWork | undefined => BY_EXERCISE[exerciseId];
