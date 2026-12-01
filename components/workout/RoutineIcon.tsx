/** Small stick figures for routines that have no fitting emoji. They follow the text color, so they work in dark mode too. */
const svgProps = {
  className: "routine-icon",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.4,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": "true" as const,
  focusable: false,
};

function PushUp() {
  return (
    <svg viewBox="0 0 34 22" {...svgProps}>
      <line x1="1.5" y1="20" x2="32.5" y2="20" stroke="var(--accent)" />
      <circle cx="27.5" cy="8.5" r="2.8" fill="var(--pink-soft)" />
      <polyline points="3.5,17.5 23.5,11" />
      <polyline points="23.5,11 23.5,19" />
    </svg>
  );
}

function PullUp() {
  return (
    <svg viewBox="0 0 26 30" {...svgProps}>
      <line x1="1.5" y1="3" x2="24.5" y2="3" stroke="var(--accent)" />
      <polyline points="5,3 3.5,9 9,13 17,13 22.5,9 21,3" />
      <circle cx="13" cy="8.6" r="2.7" fill="var(--pink-soft)" />
      <polyline points="13,13 13,21" />
      <polyline points="10.5,28 13,21 15.5,28" />
    </svg>
  );
}

const EMOJI: Record<string, string> = { "leg-day": "🦵", "core-day": "🍩" };

export function RoutineIcon({ id }: { id: string }) {
  if (id === "push-day") return <PushUp />;
  if (id === "pull-day") return <PullUp />;
  return <span aria-hidden="true">{EMOJI[id] ?? "💪"}</span>;
}
