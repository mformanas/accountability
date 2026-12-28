/**
 * SVG patterns the poster theme's charts fill with: comic-book halftone dots in each of the six poster inks,
 * and a fade so shaded areas thin out toward the baseline. Hidden and unused unless the poster theme is on
 * (app/theme-poster.css refers to them by id). Colors come from the theme's --ink-N and --tint-N.
 */
const INKS = [1, 2, 3, 4, 5, 6];

export function PosterDefs() {
  return (
    <svg className="poster-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {INKS.map((n) => (
          <pattern key={`d${n}`} id={`pd-dots-${n}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" style={{ fill: `var(--tint-${n})` }} />
            <circle cx="3" cy="3" r="1.55" style={{ fill: `var(--ink-${n})` }} />
          </pattern>
        ))}
        {INKS.map((n) => (
          <pattern key={`h${n}`} id={`pd-hatch-${n}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" style={{ fill: `var(--tint-${n})` }} />
            <rect width="2.2" height="6" style={{ fill: `var(--ink-${n})` }} />
          </pattern>
        ))}
        <linearGradient id="pd-fade-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.15" />
        </linearGradient>
        <mask id="pd-fade" maskContentUnits="objectBoundingBox">
          <rect width="1" height="1" fill="url(#pd-fade-grad)" />
        </mask>
      </defs>
    </svg>
  );
}
