/**
 * Dec 31 (his journal pictures, demo only): soft watercolor stickers with a white die-cut edge, one per goal, in a
 * muted warm palette. The paint is grainy and its edges wobble (the shared #wcPaint filter); the fine ink lines sit
 * on top, unfiltered. CSS shows them only in the watercolor journal look.
 */
import type { ReactNode } from "react";

const C = {
  peach: "#f4b183",
  blush: "#eeb4a8",
  sage: "#a9b98f",
  leaf: "#7f9a5a",
  terra: "#c8724f",
  mustard: "#e3b25a",
  sky: "#9fc1d6",
  slate: "#7d8fa8",
  cream: "#f6ead2",
  brown: "#9a6a45",
  apple: "#d9675a",
  ink: "#4a3a30",
};

type Art = { paint: ReactNode; ink?: ReactNode };

const ART: Record<string, Art> = {
  shoe: {
    paint: (
      <>
        <path d="M6 36 C6 27 10 21 16 20 L24 19 C28 25 34 27 40 27 L50 28 C57 29 60 33 60 38 L60 41 L6 41 Z" fill={C.terra} />
        <path d="M44 27.5 L50 28 C57 29 60 33 60 38 L60 41 L48 41 C46 35 45 31 44 27.5 Z" fill={C.peach} />
        <path d="M5 41 L61 41 L61 44 C61 46 59 47 57 47 L8 47 C6 47 5 46 5 44 Z" fill={C.cream} />
      </>
    ),
    ink: <path d="M6 36 C6 27 10 21 16 20 L24 19 C28 25 34 27 40 27 L50 28 C57 29 60 33 60 38 L60 41 M5 41 L61 41 M21 22 L26 25 M23 20.5 L29 24 M18 23.5 L23 26.5" />,
  },
  bike: {
    paint: (
      <>
        <circle cx="16" cy="34" r="10" fill="none" stroke={C.slate} strokeWidth="3.5" />
        <circle cx="48" cy="34" r="10" fill="none" stroke={C.slate} strokeWidth="3.5" />
        <path d="M16 34 L27 18 L44 18 L48 34 M27 18 L33 34 L16 34 M33 34 L44 18" fill="none" stroke={C.sage} strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M22 14 L31 14" stroke={C.mustard} strokeWidth="4" strokeLinecap="round" />
        <path d="M41 13 L48 12" stroke={C.terra} strokeWidth="3.5" strokeLinecap="round" />
      </>
    ),
    ink: <path d="M27 18 L26 14 M44 18 L43 13" />,
  },
  wave: {
    paint: (
      <>
        <path d="M2 30 C10 22 18 22 24 30 C30 38 38 38 44 30 C50 22 58 22 62 30 L62 40 L2 40 Z" fill={C.sky} />
        <path d="M2 38 C10 32 18 32 24 38 C30 44 38 44 44 38 C50 32 58 32 62 38 L62 47 L2 47 Z" fill={C.slate} opacity="0.85" />
        <circle cx="38" cy="20" r="4.5" fill={C.peach} />
        <path d="M30 27 C34 22 42 22 48 18" stroke={C.peach} strokeWidth="3.5" fill="none" strokeLinecap="round" />
      </>
    ),
    ink: <path d="M2 30 C10 22 18 22 24 30 C30 38 38 38 44 30 C50 22 58 22 62 30" />,
  },
  scale: {
    paint: (
      <>
        <rect x="6" y="8" width="52" height="40" rx="9" fill={C.blush} />
        <path d="M20 14 H44 A3 3 0 0 1 47 17 V25 H17 V17 A3 3 0 0 1 20 14 Z" fill={C.cream} />
        <rect x="13" y="36" width="12" height="7" rx="3" fill={C.cream} opacity="0.8" />
        <rect x="39" y="36" width="12" height="7" rx="3" fill={C.cream} opacity="0.8" />
      </>
    ),
    ink: <path d="M20 14 H44 A3 3 0 0 1 47 17 V25 H17 V17 A3 3 0 0 1 20 14 Z M32 24 L36 16 M24 19 v2 M40 19 v2" />,
  },
  dumbbell: {
    paint: (
      <>
        <rect x="14" y="23" width="36" height="6" rx="2" fill="#c3bcae" />
        <rect x="8" y="12" width="9" height="28" rx="2.5" fill={C.slate} />
        <rect x="47" y="12" width="9" height="28" rx="2.5" fill={C.slate} />
        <rect x="3" y="17" width="6" height="18" rx="2" fill={C.sky} />
        <rect x="55" y="17" width="6" height="18" rx="2" fill={C.sky} />
      </>
    ),
    ink: <path d="M17 23 H47 M17 29 H47" />,
  },
  bottle: {
    paint: (
      <>
        <path d="M24 14 H40 V18 C44 20 46 24 46 28 V44 C46 47 44 49 41 49 H23 C20 49 18 47 18 44 V28 C18 24 20 20 24 18 Z" fill={C.sky} opacity="0.55" />
        <path d="M18 32 C24 30 30 34 46 31 V44 C46 47 44 49 41 49 H23 C20 49 18 47 18 44 Z" fill={C.sky} />
        <rect x="25" y="5" width="14" height="9" rx="2" fill={C.sage} />
      </>
    ),
    ink: <path d="M24 14 H40 V18 C44 20 46 24 46 28 V44 C46 47 44 49 41 49 H23 C20 49 18 47 18 44 V28 C18 24 20 20 24 18 Z" />,
  },
  pan: {
    paint: (
      <>
        <rect x="40" y="25" width="22" height="6" rx="3" fill={C.brown} />
        <circle cx="25" cy="28" r="18" fill="#8d8a86" />
        <circle cx="25" cy="28" r="14" fill="#a7a39d" />
        <path d="M14 27 C14 21 22 18 26 21 C31 18 38 22 36 28 C38 33 32 37 27 35 C23 38 15 36 14 27 Z" fill="#fffaf0" />
        <circle cx="26" cy="28" r="4.5" fill={C.mustard} />
      </>
    ),
    ink: <circle cx="25" cy="28" r="18" />,
  },
  apple: {
    paint: (
      <>
        <path d="M32 17 C26 13 12 14 11 29 C10 41 20 50 26 49 C29 49 30 48 32 48 C34 48 35 49 38 49 C44 50 54 41 53 29 C52 14 38 13 32 17 Z" fill={C.apple} />
        <path d="M33 16 C35 9 42 7 46 9 C43 14 38 16 33 16 Z" fill={C.sage} />
        <ellipse cx="21" cy="27" rx="3" ry="5" fill={C.cream} opacity="0.55" />
      </>
    ),
    ink: <path d="M32 17 C32 13 31 10 29 7 M33 16 C35 9 42 7 46 9 C43 14 38 16 33 16" />,
  },
  drumstick: {
    paint: (
      <>
        <path d="M32 6 C43 4 53 13 50 24 C48 32 40 36 33 36 L23 42 C19 36 13 27 15 18 C17 10 24 7 32 6 Z" fill="#d39a55" />
        <path d="M24 41 L17 48" stroke={C.cream} strokeWidth="6" strokeLinecap="round" />
        <circle cx="14" cy="47" r="3.6" fill={C.cream} />
        <circle cx="18" cy="51" r="3.6" fill={C.cream} />
        <path d="M30 12 C38 11 44 16 43 22" stroke={C.mustard} strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.8" />
      </>
    ),
    ink: <path d="M32 6 C43 4 53 13 50 24 C48 32 40 36 33 36 L23 42 C19 36 13 27 15 18 C17 10 24 7 32 6 Z" />,
  },
  bread: {
    paint: (
      <>
        <path d="M12 22 C6 12 18 6 32 6 C46 6 58 12 52 22 V45 C52 47 50 48 48 48 H16 C14 48 12 47 12 45 Z" fill="#c98f55" />
        <path d="M17 23 C13 16 22 11 32 11 C42 11 51 16 47 23 V43 H17 Z" fill="#f3dcae" />
      </>
    ),
    ink: <path d="M12 22 C6 12 18 6 32 6 C46 6 58 12 52 22 V45 C52 47 50 48 48 48 H16 C14 48 12 47 12 45 Z M25 26 l2 1 M35 33 l2 1 M28 37 l2 1" />,
  },
  avocado: {
    paint: (
      <>
        <path d="M32 4 C41 4 45 14 47 22 C50 35 43 49 32 49 C21 49 14 35 17 22 C19 14 23 4 32 4 Z" fill="#6e8a4c" />
        <path d="M32 8 C39 8 42 16 44 23 C46 34 41 45 32 45 C23 45 18 34 20 23 C22 16 25 8 32 8 Z" fill="#c9d68f" />
        <circle cx="32" cy="32" r="7.5" fill={C.brown} />
      </>
    ),
    ink: <path d="M32 4 C41 4 45 14 47 22 C50 35 43 49 32 49 C21 49 14 35 17 22 C19 14 23 4 32 4 Z" />,
  },
  star: {
    paint: <path d="M32 5 L38 19 L54 20 L42 30 L46 46 L32 37 L18 46 L22 30 L10 20 L26 19 Z" fill={C.mustard} />,
    ink: <path d="M32 5 L38 19 L54 20 L42 30 L46 46 L32 37 L18 46 L22 30 L10 20 L26 19 Z" />,
  },
  latte: {
    paint: (
      <>
        <ellipse cx="32" cy="46" rx="26" ry="6" fill={C.slate} opacity="0.75" />
        <path d="M14 18 H50 V34 C50 42 44 46 32 46 C20 46 14 42 14 34 Z" fill={C.sky} />
        <path d="M50 22 C60 22 60 36 49 36" stroke={C.sky} strokeWidth="4.5" fill="none" />
        <ellipse cx="32" cy="18" rx="18" ry="5" fill="#d8b08a" />
        <path d="M27 18 C30 14 34 14 37 18 C34 21 30 21 27 18 Z" fill={C.cream} />
        <path d="M20 26 V40 M26 27 V43 M38 27 V43 M44 26 V40" stroke={C.cream} strokeWidth="2.4" opacity="0.8" />
      </>
    ),
    ink: <path d="M14 18 H50 V34 C50 42 44 46 32 46 C20 46 14 42 14 34 Z" />,
  },
  sprig: {
    paint: (
      <>
        <path d="M22 60 C20 50 22 42 28 40 H36 C42 42 44 50 42 60 Z" fill={C.peach} opacity="0.85" />
        <path d="M32 40 C32 30 30 20 26 8" stroke={C.leaf} strokeWidth="2.2" fill="none" />
        <path d="M31 30 C40 26 46 28 48 32 C42 34 36 34 31 30 Z M30 22 C22 16 16 17 14 20 C20 24 26 24 30 22 Z M28 14 C34 8 40 8 42 10 C38 15 32 16 28 14 Z M31 36 C24 32 18 33 16 36 C22 39 27 39 31 36 Z" fill={C.sage} />
      </>
    ),
    ink: <path d="M22 60 C20 50 22 42 28 40 H36 C42 42 44 50 42 60 M27 40 V36 H37 V40" />,
  },
  butterfly: {
    paint: (
      <>
        <path d="M32 26 C24 10 8 8 7 18 C6 26 16 30 30 30 Z M32 30 C20 32 12 40 16 46 C20 50 28 44 32 34 Z" fill={C.sky} />
        <path d="M32 26 C40 10 56 8 57 18 C58 26 48 30 34 30 Z M32 30 C44 32 52 40 48 46 C44 50 36 44 32 34 Z" fill={C.slate} opacity="0.85" />
      </>
    ),
    ink: <path d="M32 22 V40 M32 22 C30 16 28 13 26 12 M32 22 C34 16 36 13 38 12" />,
  },
};

/** The filter the paint uses: wobbly edges and a grainy, uneven wash. Rendered once on the page. */
export function WatercolorDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
      <filter id="wcPaint" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="3" result="wob" />
        <feDisplacementMap in="SourceGraphic" in2="wob" scale="2.6" xChannelSelector="R" yChannelSelector="G" result="paint" />
        <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" seed="9" result="grain" />
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -1.1 1.35" result="mask" />
        <feComposite in="paint" in2="mask" operator="in" />
      </filter>
    </svg>
  );
}

export function WatercolorSticker({ kind, className }: { kind: string; className?: string }) {
  const a = ART[kind] ?? ART.star;
  const tall = kind === "sprig";
  return (
    <svg className={className} viewBox={tall ? "0 0 64 64" : "0 0 64 54"} aria-hidden="true" data-kind={kind}>
      <g filter="url(#wcPaint)">{a.paint}</g>
      {a.ink && (
        <g fill="none" stroke={C.ink} strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" opacity="0.75">
          {a.ink}
        </g>
      )}
    </svg>
  );
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty"];
/** 0 to 59 spelled out, like a journal's day heading ("thirty-one"). */
export function numberWord(n: number) {
  if (n < 20) return ONES[n] ?? String(n);
  if (n < 60) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
  return String(n);
}
