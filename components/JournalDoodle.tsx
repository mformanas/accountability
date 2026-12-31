/**
 * Dec 30 (his call, journal demo): rough pen sketches beside each goal. Loose lines drawn twice, slightly offset,
 * so they read as a quick sketch rather than an icon. Shown in the journal and diary looks (CSS hides them otherwise).
 */
const PATHS: Record<string, string> = {
  shoe: "M4 22 C4 16 8 14 12 15 L18 9 C20 7 23 8 24 10 L26 14 C30 15 35 17 36 21 C37 24 35 25 32 25 L6 25 C4.5 25 4 24 4 22 Z M17 12 l3 2 M15 14 l3 2 M5 25 L35 25",
  bike: "M4 22 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0 M24 22 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0 M10 22 L16 12 L26 12 L30 22 M16 12 L20 22 L26 12 M14 9 L19 9 M26 12 L25 8 L28 7",
  wave: "M2 17 C6 13 10 13 14 17 S22 21 26 17 S34 13 38 17 M2 25 C6 21 10 21 14 25 S22 29 26 25 S34 21 38 25 M25 9 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0",
  bottle: "M16 3 L24 3 M17 3 L17 8 C13 10 13 12 13 14 L13 28 C13 29 14 30 15 30 L25 30 C26 30 27 29 27 28 L27 14 C27 12 27 10 23 8 L23 3 M13 18 C17 16 22 20 27 17",
  pan: "M4 18 L26 18 C26 24 22 27 15 27 C8 27 4 24 4 18 Z M26 20 L37 17 M11 13 C9 10 13 9 11 6 M17 13 C15 10 19 9 17 6",
  scale: "M6 10 C6 7 8 6 11 6 L29 6 C32 6 34 7 34 10 L34 26 C34 28 32 29 29 29 L11 29 C8 29 6 28 6 26 Z M14 16 C15 12 25 12 26 16 M20 16 L22 12",
  apple: "M20 10 C14 6 6 9 7 18 C8 26 14 30 20 27 C26 30 32 26 33 18 C34 9 26 6 20 10 Z M20 10 C20 7 21 5 23 3 M21 6 C24 4 27 5 28 6",
  dumbbell: "M4 13 L4 19 M8 10 L8 22 M8 16 L32 16 M32 10 L32 22 M36 13 L36 19",
  drumstick: "M24 8 C31 6 36 12 33 19 C31 24 25 25 21 22 L13 30 C11 32 8 31 9 28 C6 29 5 26 7 25 L15 18 C14 14 18 9 24 8 Z M26 12 C28 13 29 15 29 17",
  bread: "M6 16 C4 10 9 6 14 8 C17 4 25 4 27 8 C32 6 36 10 34 16 L32 16 L32 29 L8 29 L8 16 Z M14 20 l1.5 1 M20 24 l1.5 1 M26 19 l1.5 1",
  avocado: "M20 3 C26 3 28 10 31 15 C35 22 32 30 20 30 C8 30 5 22 9 15 C12 10 14 3 20 3 Z M15 20 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0",
  star: "M20 4 L24 14 L35 14 L26 20 L30 31 L20 24 L10 31 L14 20 L5 14 L16 14 Z",
};

export function doodleFor(id: string, kind: string, label: string): keyof typeof PATHS {
  // The goal's own name decides first; its kind (macros share one) only when the name says nothing.
  const own = `${id} ${label}`.toLowerCase();
  const hit = pick(own);
  return hit !== "star" ? hit : pick(kind.toLowerCase());
}

function pick(s: string): keyof typeof PATHS {
  if (/ride|bike|cycl/.test(s)) return "bike";
  if (/swim/.test(s)) return "wave";
  if (/run|step|walk/.test(s)) return "shoe";
  if (/water|drink/.test(s)) return "bottle";
  if (/cook/.test(s)) return "pan";
  if (/weight/.test(s)) return "scale";
  if (/protein/.test(s)) return "drumstick";
  if (/carb/.test(s)) return "bread";
  if (/\bfat\b/.test(s)) return "avocado";
  if (/kcal|calor|nutri/.test(s)) return "apple";
  if (/push|pull|squat|hang|leg|workout|strength/.test(s)) return "dumbbell";
  return "star";
}

export function JournalDoodle({ kind, className }: { kind: keyof typeof PATHS; className?: string }) {
  const d = PATHS[kind] ?? PATHS.star;
  return (
    <svg className={className} viewBox="0 0 40 32" aria-hidden="true" focusable="false">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="currentColor" strokeWidth="0.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.45" transform="translate(0.9 0.6) rotate(-1.2 20 16)" />
    </svg>
  );
}
