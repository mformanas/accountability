/** Small stick figures for routines that have no fitting emoji. They follow the text color, so they work in dark mode too. */
const svgProps = {
  className: "routine-icon",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.4,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: false,
};

function PushUp() {
  return (
    <svg viewBox="0 0 34 22" {...svgProps}>
      <line x1="1.5" y1="20" x2="32.5" y2="20" stroke="var(--accent)" />
      <circle cx="27" cy="7" r="2.8" fill="var(--pink-soft)" />
      <polyline points="23,10 4,17.5" />
      <polyline points="22.5,10.5 24,14.5 23.5,19" />
    </svg>
  );
}

function PullUp() {
  return (
    <svg viewBox="0 0 26 30" {...svgProps}>
      <line x1="1.5" y1="3" x2="24.5" y2="3" stroke="var(--accent)" />
      <polyline points="6.5,3 5,8.5 10,12" />
      <polyline points="19.5,3 21,8.5 16,12" />
      <circle cx="13" cy="8.2" r="2.8" fill="var(--pink-soft)" />
      <polyline points="10,12 16,12" />
      <polyline points="13,12 13,21" />
      <polyline points="13,21 10.5,27.5" />
      <polyline points="13,21 15.5,27.5" />
    </svg>
  );
}

const EMOJI: Record<string, string> = { "leg-day": "🦵", "core-day": "🍩" };

export function RoutineIcon({ id }: { id: string }) {
  if (id === "push-day") return <PushUp />;
  if (id === "pull-day") return <PullUp />;
  return <span aria-hidden="true">{EMOJI[id] ?? "💪"}</span>;
}
