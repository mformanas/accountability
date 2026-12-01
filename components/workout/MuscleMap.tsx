import { MUSCLES, MuscleId, musclesFor } from "@/lib/muscles";

/*
 * A small front and back body diagram with the worked muscles colored in and labeled.
 * Shapes are drawn for the right half of a 100-unit-wide body (x 50 to 85) and mirrored for the left half.
 * The picture is decorative for screen readers: the caption under it lists the same muscles as text.
 */

type Shape = { id: MuscleId | null; d: string };

const HEAD = "M41,12 a9,9 0 1,0 18,0 a9,9 0 1,0 -18,0 Z";
const NECK = "M50,20 L54,20 L54,30 L50,30 Z";
const DELT_INNER = "M64,31 Q71,29 75,34 L72,45 Q70,37 64,31 Z";
const SIDE_DELT = "M75,34 Q78,33 80,38 Q81,43 78,47 L72,45 Z";
const UPPER_ARM = "M72,47 L78,48 Q81,52 81,58 L80,66 Q76,71 73,67 Q71,57 72,47 Z";
const FOREARM = "M73,70 Q78,68 81,70 Q84,78 82,96 L77,98 Q74,86 73,70 Z";
const HAND = "M76.5,104 a3.5,5.5 0 1,0 7,0 a3.5,5.5 0 1,0 -7,0 Z";
const KNEE = "M59,152 a4,4.5 0 1,0 8,0 a4,4.5 0 1,0 -8,0 Z";
const FOOT = "M58,196 a5,3 0 1,0 10,0 a5,3 0 1,0 -10,0 Z";

const FRONT: Shape[] = [
  { id: null, d: HEAD },
  { id: null, d: NECK },
  { id: "traps", d: "M54,23 L64,31 L54,31 Z" },
  { id: "chest", d: "M50,33 L64,31 Q70,37 72,45 Q64,52 50,50 Z" },
  { id: "front-delts", d: DELT_INNER },
  { id: "side-delts", d: SIDE_DELT },
  { id: "biceps", d: UPPER_ARM },
  { id: "forearms", d: FOREARM },
  { id: null, d: HAND },
  { id: "abs", d: "M50,52 L60,52 L61,90 Q56,95 50,95 Z" },
  { id: "obliques", d: "M61,52 Q69,50 71,56 Q70,74 67,90 Q64,93 61,90 Z" },
  { id: "hip-flexors", d: "M56,95 Q61,93 67,91 Q70,98 68,104 L58,107 Z" },
  { id: null, d: "M50,95 L56,95 L58,107 L52,110 L50,110 Z" },
  { id: "quads", d: "M58,107 L68,104 Q71,112 70,124 Q69,138 67,146 Q62,150 59,147 Q56,128 58,107 Z" },
  { id: "adductors", d: "M52,110 L58,107 Q56,128 59,147 Q55,140 53,130 Q52,120 52,110 Z" },
  { id: null, d: KNEE },
  { id: null, d: "M59,158 Q64,155 68,159 Q68,175 66,190 L61,190 Q58,174 59,158 Z" },
  { id: null, d: FOOT },
];

const BACK: Shape[] = [
  { id: null, d: HEAD },
  { id: null, d: NECK },
  { id: "traps", d: "M50,20 L54,21 L55,27 Q60,30 65,31 L58,38 L50,54 Z" },
  { id: "rear-delts", d: "M65,31 Q71,29 75,34 L72,45 Q70,37 65,31 Z" },
  { id: "side-delts", d: SIDE_DELT },
  { id: "upper-back", d: "M58,38 L65,31 Q70,37 72,45 L69,47 L60,50 L54,46 Z" },
  { id: "lats", d: "M50,54 L54,46 L60,50 L69,47 Q72,58 68,74 Q63,84 57,88 L55,70 L50,66 Z" },
  { id: "lower-back", d: "M50,66 L55,70 L57,88 L58,97 L50,98 Z" },
  { id: "obliques", d: "M68,74 Q70,86 68,94 L58,97 L57,88 Q63,84 68,74 Z" },
  { id: "triceps", d: UPPER_ARM },
  { id: "forearms", d: FOREARM },
  { id: null, d: HAND },
  { id: "glute-med", d: "M58,97 L68,94 Q71,99 71,106 Q65,102 59,100 Z" },
  { id: "glutes", d: "M50,98 L58,97 L59,100 Q65,102 71,106 Q71,114 66,118 Q58,122 50,118 Z" },
  { id: "hamstrings", d: "M51,120 Q58,123 66,119 L69,121 Q70,134 67,146 Q62,150 59,147 Q53,134 51,120 Z" },
  { id: null, d: KNEE },
  { id: "calves", d: "M59,157 Q64,154 68,158 Q70,168 66,182 L61,183 Q57,170 59,157 Z" },
  { id: null, d: "M61,183 L66,182 L66,191 L61,191 Z" },
  { id: null, d: FOOT },
];

/** Where each label's line points, in the right-half coordinates above. */
const ANCHOR: Record<MuscleId, [number, number]> = {
  chest: [62, 41],
  "front-delts": [69, 36],
  "side-delts": [78, 40],
  biceps: [76, 58],
  forearms: [77, 84],
  abs: [55, 72],
  obliques: [66, 70],
  "hip-flexors": [62, 100],
  quads: [64, 126],
  adductors: [55, 125],
  traps: [54, 32],
  "rear-delts": [69, 36],
  "upper-back": [63, 42],
  lats: [64, 62],
  "lower-back": [53, 82],
  triceps: [76, 58],
  glutes: [60, 110],
  "glute-med": [65, 101],
  hamstrings: [61, 134],
  calves: [63, 168],
};

// Layout of the whole picture: front labels | front body | back body | back labels.
const WIDTH = 316;
const HEIGHT = 212;
const FRONT_X = 65; // the front body's 100-unit box starts here
const BACK_X = 147;
const LABEL_GAP = 15;
const TOP = 12;
const BOTTOM = 196;

type Level = "main" | "also";
type Label = { id: MuscleId; level: Level; ax: number; ay: number; y: number };

/** Stacks labels near their muscle without overlapping. */
function placeLabels(list: Omit<Label, "y">[]): Label[] {
  const sorted = [...list].sort((a, b) => a.ay - b.ay);
  const out: Label[] = [];
  for (const l of sorted) {
    const prev = out[out.length - 1];
    out.push({ ...l, y: Math.max(l.ay + 4, prev ? prev.y + LABEL_GAP : TOP) });
  }
  // If the stack ran off the bottom, push it back up.
  for (let i = out.length - 1; i >= 0; i--) {
    const limit = i === out.length - 1 ? BOTTOM : out[i + 1].y - LABEL_GAP;
    if (out[i].y > limit) out[i].y = limit;
  }
  return out;
}

function Body({ shapes, x, levels }: { shapes: Shape[]; x: number; levels: Map<MuscleId, Level> }) {
  const paths = shapes.map((s, i) => {
    const level = s.id ? levels.get(s.id) : undefined;
    const cls = s.id ? `mm-muscle${level ? ` mm-${level}` : ""}` : "mm-body";
    return <path key={i} d={s.d} className={cls} />;
  });
  return (
    <g transform={`translate(${x},0)`}>
      <g>{paths}</g>
      <g transform="matrix(-1,0,0,1,100,0)">{paths}</g>
    </g>
  );
}

export function MuscleMap({ exerciseId }: { exerciseId: string }) {
  const work = musclesFor(exerciseId);
  if (!work) return null;

  const levels = new Map<MuscleId, Level>();
  work.also.forEach((m) => levels.set(m, "also"));
  work.main.forEach((m) => levels.set(m, "main"));

  const front: Omit<Label, "y">[] = [];
  const back: Omit<Label, "y">[] = [];
  for (const [id, level] of levels) {
    const [lx, ly] = ANCHOR[id];
    if (MUSCLES[id].view === "front") front.push({ id, level, ax: FRONT_X + (100 - lx), ay: ly });
    else back.push({ id, level, ax: BACK_X + lx, ay: ly });
  }

  const names = (ids: MuscleId[]) => ids.map((m) => MUSCLES[m].name).join(", ");

  return (
    <figure className="muscle-map">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" focusable="false">
        <Body shapes={FRONT} x={FRONT_X} levels={levels} />
        <Body shapes={BACK} x={BACK_X} levels={levels} />
        <text x={FRONT_X + 50} y={HEIGHT - 2} className="mm-view">
          Front
        </text>
        <text x={BACK_X + 50} y={HEIGHT - 2} className="mm-view">
          Back
        </text>
        {placeLabels(front).map((l) => (
          <g key={l.id} className={`mm-label mm-label-${l.level}`}>
            <polyline points={`79,${l.y - 4} ${l.ax - 3},${l.y - 4} ${l.ax},${l.ay}`} />
            <circle cx={l.ax} cy={l.ay} r={1.8} />
            <text x={76} y={l.y} textAnchor="end">
              {MUSCLES[l.id].name}
            </text>
          </g>
        ))}
        {placeLabels(back).map((l) => (
          <g key={l.id} className={`mm-label mm-label-${l.level}`}>
            <polyline points={`${WIDTH - 79},${l.y - 4} ${l.ax + 3},${l.y - 4} ${l.ax},${l.ay}`} />
            <circle cx={l.ax} cy={l.ay} r={1.8} />
            <text x={WIDTH - 76} y={l.y}>
              {MUSCLES[l.id].name}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        <span className="mm-key">
          <span className="mm-swatch mm-main" aria-hidden="true" />
          <strong>Main:</strong> {names(work.main)}
        </span>
        {work.also.length > 0 && (
          <span className="mm-key">
            <span className="mm-swatch mm-also" aria-hidden="true" />
            <strong>Also:</strong> {names(work.also)}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
