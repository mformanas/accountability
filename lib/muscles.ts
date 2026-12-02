// Which muscles each exercise works, for the 3D figure and its key in the workout player.
// Each exercise lists specific muscles (front delt, brachialis, vastus medialis...): "main" muscles do most of the
// work, "also" muscles help or hold you steady. The broad areas below (MuscleId) are worked out from those, for the
// Manual tab's muscle filter and the flat fallback drawing.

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

/** Broad areas: display name, and which side of the body they sit on. */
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

/** Specific muscles. Each one is a part of the 3D model, except where `deep` says it sits under others and isn't drawn. */
export type SpecificId =
  | "pec-upper"
  | "pec-mid"
  | "pec-lower"
  | "serratus"
  | "delt-front"
  | "delt-side"
  | "delt-rear"
  | "rotator-cuff"
  | "biceps"
  | "brachialis"
  | "brachioradialis"
  | "triceps-long"
  | "triceps-lateral"
  | "triceps-medial"
  | "forearm-flexors"
  | "forearm-extensors"
  | "traps-upper"
  | "traps-mid"
  | "traps-lower"
  | "rhomboids"
  | "lats"
  | "teres-major"
  | "erectors"
  | "rectus-abdominis"
  | "obliques"
  | "iliopsoas"
  | "sartorius"
  | "glute-max"
  | "glute-med"
  | "rectus-femoris"
  | "vastus-lateralis"
  | "vastus-medialis"
  | "adductors"
  | "biceps-femoris"
  | "semis"
  | "gastrocnemius"
  | "soleus"
  | "tibialis-anterior";

export const SPECIFIC: Record<SpecificId, { name: string; region: MuscleId; deep?: true }> = {
  "pec-upper": { name: "Upper chest", region: "chest" },
  "pec-mid": { name: "Mid chest", region: "chest" },
  "pec-lower": { name: "Lower chest", region: "chest" },
  serratus: { name: "Serratus anterior", region: "chest" },
  "delt-front": { name: "Front delt", region: "front-delts" },
  "delt-side": { name: "Side delt", region: "side-delts" },
  "delt-rear": { name: "Rear delt", region: "rear-delts" },
  "rotator-cuff": { name: "Rotator cuff", region: "rear-delts" },
  biceps: { name: "Biceps brachii", region: "biceps" },
  brachialis: { name: "Brachialis", region: "biceps" },
  brachioradialis: { name: "Brachioradialis", region: "forearms" },
  "triceps-long": { name: "Triceps long head", region: "triceps" },
  "triceps-lateral": { name: "Triceps lateral head", region: "triceps" },
  "triceps-medial": { name: "Triceps medial head", region: "triceps" },
  "forearm-flexors": { name: "Wrist flexors", region: "forearms" },
  "forearm-extensors": { name: "Wrist extensors", region: "forearms" },
  "traps-upper": { name: "Upper traps", region: "traps" },
  "traps-mid": { name: "Mid traps", region: "upper-back" },
  "traps-lower": { name: "Lower traps", region: "upper-back" },
  rhomboids: { name: "Rhomboids", region: "upper-back" },
  lats: { name: "Lats", region: "lats" },
  "teres-major": { name: "Teres major", region: "lats" },
  erectors: { name: "Spinal erectors", region: "lower-back" },
  "rectus-abdominis": { name: "Rectus abdominis", region: "abs" },
  obliques: { name: "Obliques", region: "obliques" },
  iliopsoas: { name: "Iliopsoas", region: "hip-flexors", deep: true },
  sartorius: { name: "Sartorius", region: "hip-flexors" },
  "glute-max": { name: "Glute max", region: "glutes" },
  "glute-med": { name: "Glute med", region: "glute-med" },
  "rectus-femoris": { name: "Rectus femoris", region: "quads" },
  "vastus-lateralis": { name: "Vastus lateralis", region: "quads" },
  "vastus-medialis": { name: "Vastus medialis", region: "quads" },
  adductors: { name: "Adductors", region: "adductors" },
  "biceps-femoris": { name: "Biceps femoris", region: "hamstrings" },
  semis: { name: "Inner hamstrings", region: "hamstrings" },
  gastrocnemius: { name: "Gastrocnemius", region: "calves" },
  soleus: { name: "Soleus", region: "calves" },
  "tibialis-anterior": { name: "Tibialis anterior", region: "calves" },
};

export type SpecificWork = { main: SpecificId[]; also: SpecificId[] };

const w = (main: SpecificId[], also: SpecificId[] = []): SpecificWork => ({ main, also });

// Groups that many exercises share.
const QUADS: SpecificId[] = ["vastus-lateralis", "vastus-medialis", "rectus-femoris"];
const VASTI: SpecificId[] = ["vastus-lateralis", "vastus-medialis"];
const HAMS: SpecificId[] = ["biceps-femoris", "semis"];
const CALF: SpecificId[] = ["gastrocnemius", "soleus"];
const TRI: SpecificId[] = ["triceps-lateral", "triceps-medial"];
const TRI_ALL: SpecificId[] = ["triceps-long", "triceps-lateral", "triceps-medial"];
const MID_BACK: SpecificId[] = ["traps-mid", "rhomboids"];
const ELBOW_FLEX: SpecificId[] = ["biceps", "brachialis"];

const squat = w([...QUADS, "glute-max"], ["adductors", "erectors", "soleus"]);
const gobletSquat = w([...QUADS, "glute-max"], ["adductors", "rectus-abdominis", "erectors"]);
const lunge = w([...VASTI, "glute-max"], ["rectus-femoris", "glute-med", "adductors", "semis"]);
const rdl = w([...HAMS, "glute-max"], ["erectors", "adductors", "forearm-flexors"]);
const bridge = w(["glute-max"], [...HAMS, "erectors"]);
const legCurl = w(HAMS, ["gastrocnemius"]);
const pushup = w(["pec-mid", ...TRI], ["pec-upper", "pec-lower", "delt-front", "serratus", "rectus-abdominis"]);
const flatPress = w(["pec-mid", ...TRI], ["pec-upper", "pec-lower", "delt-front", "triceps-long"]);
const inclinePress = w(["pec-upper", "delt-front"], ["pec-mid", ...TRI]);
const declinePress = w(["pec-lower", "pec-mid"], [...TRI, "delt-front"]);
const fly = w(["pec-mid"], ["pec-upper", "pec-lower", "delt-front"]);
const inclineFly = w(["pec-upper"], ["delt-front", "pec-mid"]);
const ohp = w(["delt-front"], ["delt-side", ...TRI, "traps-upper", "serratus"]);
const ohpHeavy = w(["delt-front", "triceps-lateral"], ["delt-side", "triceps-medial", "traps-upper", "serratus", "rectus-abdominis"]);
const lateralRaise = w(["delt-side"], ["traps-upper", "delt-front"]);
const rearDelt = w(["delt-rear", ...MID_BACK], ["traps-lower", "rotator-cuff"]);
const bentRow = w(["lats", ...MID_BACK], ["delt-rear", "teres-major", ...ELBOW_FLEX, "erectors"]);
const seatedRow = w([...MID_BACK, "lats"], ["delt-rear", "teres-major", ...ELBOW_FLEX]);
const pulldown = w(["lats", "teres-major"], [...ELBOW_FLEX, "traps-lower", "rhomboids", "delt-rear"]);
const neutralPull = w(["lats", "teres-major"], [...ELBOW_FLEX, "brachioradialis", "traps-lower", "rhomboids"]);
const curl = w(["biceps"], ["brachialis", "brachioradialis", "forearm-flexors"]);
const strictCurl = w(["biceps", "brachialis"], ["brachioradialis"]);
const hammer = w(["brachialis", "brachioradialis"], ["biceps"]);
const overheadExt = w(["triceps-long"], ["triceps-lateral", "triceps-medial"]);
const pushdown = w(TRI, ["triceps-long"]);
const shrug = w(["traps-upper"], ["forearm-flexors", "traps-mid"]);
const crunch = w(["rectus-abdominis"], ["obliques"]);
const plank = w(["rectus-abdominis"], ["obliques", "delt-front", "serratus", "glute-max"]);
const legRaise = w(["rectus-abdominis", "iliopsoas"], ["rectus-femoris", "obliques"]);
const calfRaise = w(CALF);
const run = w([...QUADS, "glute-max", ...HAMS, ...CALF], ["glute-med", "tibialis-anterior", "rectus-abdominis", "iliopsoas"]);
const cycle = w([...QUADS, "glute-max"], [...HAMS, ...CALF, "tibialis-anterior"]);
const swim = w(["lats", "teres-major", "delt-front", "triceps-long"], ["pec-mid", "delt-side", "rectus-abdominis", "glute-max", "rectus-femoris", "vastus-lateralis"]);

const BY_EXERCISE: Record<string, SpecificWork> = {
  // Legs
  squat,
  "dumbbell-squat": squat,
  "band-squat": squat,
  "smith-squat": squat,
  "goblet-squat": gobletSquat,
  "kettlebell-goblet-squat": gobletSquat,
  "barbell-back-squat": w([...QUADS, "glute-max"], ["adductors", "erectors", "rectus-abdominis"]),
  "front-squat": w([...QUADS, "glute-max"], ["rectus-abdominis", "erectors", ...MID_BACK, "adductors"]),
  "sumo-squat": w(["glute-max", "adductors", ...VASTI], ["rectus-femoris", "semis"]),
  "jump-squat": w([...QUADS, "glute-max"], CALF),
  "wall-sit": w(QUADS, ["glute-max"]),
  "hack-squat": w(QUADS, ["glute-max", "adductors"]),
  "leg-press": w([...VASTI, "glute-max"], ["rectus-femoris", "adductors", "semis"]),
  "leg-extension": w(QUADS),
  lunge,
  "walking-lunge": lunge,
  "bulgarian-split-squat": lunge,
  "reverse-lunge": w(["glute-max", ...VASTI], ["rectus-femoris", "glute-med", "adductors"]),
  "lateral-lunge": w(["glute-max", "adductors", ...VASTI], ["glute-med", "semis"]),
  "step-up": w([...VASTI, "glute-max"], ["rectus-femoris", "glute-med", "gastrocnemius"]),
  "dumbbell-rdl": rdl,
  "barbell-rdl": rdl,
  "single-leg-rdl": w([...HAMS, "glute-max"], ["glute-med", "erectors"]),
  "barbell-deadlift": w(["glute-max", ...HAMS, "erectors"], [...VASTI, "adductors", "lats", "traps-upper", "forearm-flexors"]),
  "sumo-deadlift": w(["glute-max", "adductors", ...VASTI], [...HAMS, "erectors", "traps-upper", "forearm-flexors"]),
  "trap-bar-deadlift": w([...VASTI, "glute-max"], [...HAMS, "erectors", "traps-upper", "forearm-flexors"]),
  "kettlebell-deadlift": w(["glute-max", ...HAMS], [...VASTI, "erectors", "forearm-flexors"]),
  "kettlebell-swing": w(["glute-max", ...HAMS], ["erectors", "rectus-abdominis", "delt-front", "forearm-flexors"]),
  "good-morning": w([...HAMS, "erectors"], ["glute-max"]),
  "back-extension": w(["erectors", "glute-max"], HAMS),
  superman: w(["erectors", "glute-max"], ["traps-lower", "traps-mid", "delt-rear", "biceps-femoris"]),
  "glute-bridge": bridge,
  "ball-bridge": bridge,
  "hip-thrust": w(["glute-max"], [...HAMS, "glute-med"]),
  "single-leg-glute-bridge": w(["glute-max"], ["glute-med", ...HAMS]),
  "cable-kickback": w(["glute-max"], HAMS),
  "hip-abduction": w(["glute-med"], ["glute-max"]),
  "band-hip-walk": w(["glute-med"], ["glute-max"]),
  "hip-adduction": w(["adductors"]),
  "band-hamstring-curl": legCurl,
  "leg-curl": legCurl,
  "lying-leg-curl": legCurl,
  "calf-raise": calfRaise,
  "smith-calf-raise": calfRaise,
  "seated-calf-raise": w(["soleus"], ["gastrocnemius"]),
  // Chest
  pushup,
  "modified-pushup": pushup,
  "wide-pushup": w(["pec-mid"], ["pec-lower", "pec-upper", "delt-front", "triceps-lateral", "serratus", "rectus-abdominis"]),
  "diamond-pushup": w([...TRI_ALL, "pec-mid"], ["delt-front", "pec-upper", "rectus-abdominis"]),
  "incline-pushup": w(["pec-lower", "pec-mid"], [...TRI, "delt-front", "rectus-abdominis"]),
  "decline-pushup": w(["pec-upper", "delt-front"], ["pec-mid", ...TRI, "serratus"]),
  "chest-dip": w(["pec-lower", "pec-mid", ...TRI], ["delt-front", "triceps-long"]),
  "chest-press": flatPress,
  "dumbbell-bench-press": flatPress,
  "barbell-bench-press": flatPress,
  "smith-bench-press": flatPress,
  "machine-chest-press": flatPress,
  "floor-press": w(["pec-mid", ...TRI], ["delt-front", "pec-upper"]),
  "incline-dumbbell-press": inclinePress,
  "incline-barbell-bench-press": inclinePress,
  "smith-incline-press": inclinePress,
  "decline-dumbbell-press": declinePress,
  "decline-barbell-bench-press": declinePress,
  "close-grip-press": w(TRI_ALL, ["pec-mid", "delt-front"]),
  "close-grip-bench-press": w([...TRI_ALL, "pec-mid"], ["delt-front"]),
  "dumbbell-fly": fly,
  "cable-fly-mid": fly,
  "pec-deck": fly,
  "cable-fly": w(["pec-lower", "pec-mid"], ["pec-upper", "delt-front"]),
  "incline-dumbbell-fly": inclineFly,
  "cable-fly-low-to-high": inclineFly,
  "dumbbell-pullover": w(["pec-mid", "lats"], ["pec-lower", "teres-major", "triceps-long", "serratus"]),
  // Shoulders
  "shoulder-press": ohp,
  "seated-dumbbell-press": ohp,
  "machine-shoulder-press": ohp,
  "smith-shoulder-press": ohp,
  "barbell-overhead-press": ohpHeavy,
  "kettlebell-press": ohpHeavy,
  "arnold-press": w(["delt-front", "delt-side"], [...TRI, "pec-upper"]),
  "lateral-raise": lateralRaise,
  "cable-lateral-raise": lateralRaise,
  "front-raise": w(["delt-front"], ["pec-upper", "delt-side", "serratus"]),
  "upright-row": w(["delt-side", "traps-upper"], ["delt-front", ...ELBOW_FLEX]),
  "reverse-fly": rearDelt,
  "reverse-pec-deck": rearDelt,
  "band-pull-apart": rearDelt,
  "face-pull": w(["delt-rear", "rotator-cuff", "traps-mid"], ["rhomboids", "traps-lower", "delt-side"]),
  // Back
  "bent-over-row": bentRow,
  "band-row": bentRow,
  "barbell-row": bentRow,
  "t-bar-row": bentRow,
  "underhand-barbell-row": w(["lats", ...MID_BACK], [...ELBOW_FLEX, "delt-rear", "teres-major", "erectors"]),
  "band-seated-row": seatedRow,
  "cable-seated-row": seatedRow,
  "machine-row": seatedRow,
  "chest-supported-row": seatedRow,
  "wide-grip-cable-row": w([...MID_BACK, "delt-rear"], ["lats", ...ELBOW_FLEX]),
  "inverted-row": w([...MID_BACK, "lats"], [...ELBOW_FLEX, "delt-rear", "rectus-abdominis"]),
  "lat-pulldown": pulldown,
  "wide-grip-lat-pulldown": pulldown,
  "close-grip-lat-pulldown": neutralPull,
  "neutral-grip-pull-up": neutralPull,
  "reverse-grip-lat-pulldown": w(["lats", "biceps"], ["teres-major", "brachialis", "traps-lower", "rhomboids"]),
  "chin-up": w(["lats", "biceps"], ["teres-major", "brachialis", "traps-lower", "rhomboids", "forearm-flexors", "rectus-abdominis"]),
  "pull-up": w(["lats", "teres-major"], [...ELBOW_FLEX, "traps-lower", "rhomboids", "forearm-flexors", "rectus-abdominis"]),
  "assisted-pull-up": pulldown,
  "straight-arm-pulldown": w(["lats", "teres-major"], ["triceps-long", "rectus-abdominis"]),
  "barbell-shrug": shrug,
  "dumbbell-shrug": shrug,
  "farmers-hold": w(["forearm-flexors", "traps-upper"], ["rectus-abdominis", "obliques"]),
  // Arms
  "biceps-curl": curl,
  "barbell-curl": curl,
  "ez-bar-curl": curl,
  "cable-curl": curl,
  "incline-dumbbell-curl": curl,
  "preacher-curl": strictCurl,
  "concentration-curl": strictCurl,
  "hammer-curl": hammer,
  "rope-hammer-curl": hammer,
  "reverse-curl": w(["brachioradialis", "brachialis"], ["forearm-extensors", "biceps"]),
  "wrist-curl": w(["forearm-flexors"]),
  "reverse-wrist-curl": w(["forearm-extensors"]),
  "triceps-extension": overheadExt,
  "overhead-cable-extension": overheadExt,
  "skull-crusher": w(["triceps-long", "triceps-lateral"], ["triceps-medial"]),
  "triceps-pushdown": pushdown,
  "rope-pushdown": pushdown,
  "reverse-grip-pushdown": w(["triceps-medial", "triceps-lateral"], ["triceps-long", "forearm-extensors"]),
  "triceps-kickback": w(TRI_ALL, ["delt-rear"]),
  "triceps-dip": w(TRI_ALL, ["pec-lower", "delt-front"]),
  "bench-dip": w(TRI, ["triceps-long", "delt-front", "pec-lower"]),
  // Core
  crunch,
  "cable-crunch": crunch,
  "sit-up": w(["rectus-abdominis"], ["iliopsoas", "rectus-femoris", "obliques"]),
  "v-up": w(["rectus-abdominis", "iliopsoas"], ["rectus-femoris", "obliques"]),
  plank,
  "ball-plank": plank,
  "hollow-hold": w(["rectus-abdominis"], ["obliques", "iliopsoas", "rectus-femoris"]),
  "mountain-climbers": w(["rectus-abdominis", "iliopsoas"], ["rectus-femoris", "obliques", "delt-front", "serratus"]),
  "ab-wheel-rollout": w(["rectus-abdominis"], ["obliques", "lats", "serratus", "iliopsoas"]),
  "pallof-press": w(["obliques", "rectus-abdominis"]),
  "side-plank": w(["obliques"], ["rectus-abdominis", "glute-med"]),
  "ball-reverse-crunch": w(["rectus-abdominis"], ["obliques", "iliopsoas"]),
  "dead-bug": w(["rectus-abdominis"], ["obliques", "iliopsoas"]),
  "bird-dog": w(["erectors", "glute-max"], ["rectus-abdominis", "obliques", "delt-front"]),
  "lying-leg-raise": legRaise,
  "flutter-kicks": legRaise,
  "hanging-knee-raise": w(["rectus-abdominis", "iliopsoas"], ["obliques", "rectus-femoris", "forearm-flexors"]),
  "hanging-leg-raise": w(["rectus-abdominis", "iliopsoas"], ["rectus-femoris", "obliques", "forearm-flexors", "lats"]),
  "russian-twist": w(["obliques"], ["rectus-abdominis", "iliopsoas"]),
  "cable-woodchop": w(["obliques"], ["rectus-abdominis", "delt-front", "serratus"]),
  "bicycle-crunch": w(["obliques", "rectus-abdominis"], ["iliopsoas", "rectus-femoris"]),
  // Cardio
  walk: w(["glute-max", ...VASTI, ...CALF], [...HAMS, "tibialis-anterior", "glute-med"]),
  run,
  "run-indoor": run,
  cycle,
  "cycle-indoor": cycle,
  "swim-pool": swim,
  "swim-open-water": swim,
  "rowing-machine": w([...VASTI, "glute-max", "lats", ...MID_BACK], [...HAMS, ...ELBOW_FLEX, "delt-rear", "erectors", "rectus-abdominis"]),
  elliptical: w([...VASTI, "glute-max"], [...HAMS, ...CALF, "delt-front", "lats"]),
  "stair-climber": w(["glute-max", ...VASTI], [...HAMS, ...CALF, "glute-med"]),
  "jumping-jacks": w([...CALF, "delt-side"], ["glute-med", "adductors", ...VASTI, "traps-upper"]),
  "jump-rope": w(CALF, [...VASTI, "forearm-flexors", "delt-front", "tibialis-anterior"]),
  // HIIT
  burpee: w([...QUADS, "glute-max", "pec-mid"], [...TRI, "delt-front", "rectus-abdominis", ...CALF]),
  "high-knees": w(["iliopsoas", "rectus-femoris"], [...CALF, "rectus-abdominis", "glute-max"]),
  "skater-jump": w(["glute-max", "glute-med", ...VASTI], ["adductors", ...CALF]),
  "plank-jack": w(["rectus-abdominis"], ["obliques", "glute-med", "adductors", "delt-front", "serratus"]),
  "tuck-jump": w([...QUADS, "glute-max"], [...CALF, "iliopsoas", "rectus-abdominis"]),
  "jumping-lunge": w([...VASTI, "glute-max"], ["rectus-femoris", "glute-med", ...CALF]),
  // Yoga
  "downward-dog": w([...HAMS, "delt-front"], [...CALF, "lats", "triceps-long", "erectors"]),
  "cobra-pose": w(["erectors"], ["glute-max", "triceps-lateral", "traps-lower"]),
  "cat-cow": w(["erectors", "rectus-abdominis"], ["obliques"]),
  "child-pose": w(["erectors", "lats"], ["glute-max"]),
  "warrior-one": w([...VASTI, "glute-max"], ["delt-front", "iliopsoas", "rectus-abdominis"]),
  "warrior-two": w([...VASTI, "glute-med"], ["adductors", "delt-side"]),
  "tree-pose": w(["glute-med"], [...CALF, "tibialis-anterior", "rectus-abdominis"]),
  "chair-pose": w([...QUADS, "glute-max"], ["delt-front", "erectors"]),
  "boat-pose": w(["rectus-abdominis", "iliopsoas"], ["obliques", "rectus-femoris"]),
  "bridge-pose": bridge,
  "pigeon-pose": w(["glute-max", "glute-med"], ["iliopsoas"]),
};

/** The specific muscles an exercise works. */
export const specificFor = (exerciseId: string): SpecificWork | undefined => BY_EXERCISE[exerciseId];

const regionCache = new Map<string, MuscleWork>();
/** The broad areas an exercise works, from its specific muscles: an area is "main" if any of its muscles is. */
export const musclesFor = (exerciseId: string): MuscleWork | undefined => {
  const s = BY_EXERCISE[exerciseId];
  if (!s) return undefined;
  let r = regionCache.get(exerciseId);
  if (!r) {
    const main = [...new Set(s.main.map((m) => SPECIFIC[m].region))];
    const also = [...new Set(s.also.map((m) => SPECIFIC[m].region))].filter((m) => !main.includes(m));
    r = { main, also };
    regionCache.set(exerciseId, r);
  }
  return r;
};
