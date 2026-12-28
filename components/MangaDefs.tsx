/**
 * SVG patterns the manga theme's charts fill with: screentone dots and hatching in the theme's blue and red,
 * a fade so toned areas thin out toward the baseline, and the energy gradients the charts fill with. Hidden, and unused unless the manga theme is on
 * (app/theme-manga.css refers to them by id). Colors come from the theme's CSS variables.
 */
const TONES = [
  { id: "blue", ink: "var(--m-blue)", bg: "var(--m-blue-tint)" },
  { id: "red", ink: "var(--m-red)", bg: "var(--m-red-tint)" },
];

export function MangaDefs() {
  return (
    <svg className="theme-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {TONES.map((t) => (
          <pattern key={`t${t.id}`} id={`md-tone-${t.id}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" style={{ fill: t.bg }} />
            <circle cx="2.5" cy="2.5" r="1.25" style={{ fill: t.ink }} />
          </pattern>
        ))}
        {TONES.map((t) => (
          <pattern key={`h${t.id}`} id={`md-hatch-${t.id}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" style={{ fill: t.bg }} />
            <rect width="1.6" height="5" style={{ fill: t.ink }} />
          </pattern>
        ))}
        <linearGradient id="md-fade-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.1" />
        </linearGradient>
        {/* Energy fills: hot at the top, the habit's color below (--hc), and a glow for areas under a line. */}
        <linearGradient id="md-power" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--m-gold)" }} />
          <stop offset="0.45" style={{ stopColor: "var(--hc)" }} />
          <stop offset="1" style={{ stopColor: "var(--hc)" }} />
        </linearGradient>
        <linearGradient id="md-power-hot" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--m-gold)" }} />
          <stop offset="0.5" style={{ stopColor: "var(--m-orange)" }} />
          <stop offset="1" style={{ stopColor: "var(--m-red)" }} />
        </linearGradient>
        <linearGradient id="md-glow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--hc)", stopOpacity: 0.55 }} />
          <stop offset="1" style={{ stopColor: "var(--hc)", stopOpacity: 0.04 }} />
        </linearGradient>
        <mask id="md-fade" maskContentUnits="objectBoundingBox">
          <rect width="1" height="1" fill="url(#md-fade-grad)" />
        </mask>
      </defs>
    </svg>
  );
}
