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

function Abs() {
  return (
    <svg viewBox="0 0 26 30" {...svgProps}>
      <circle cx="13" cy="4.2" r="2.7" fill="var(--pink-soft)" />
      <path d="M5.5,10 Q13,7.8 20.5,10 L18.5,27.5 L7.5,27.5 Z" />
      <g fill="var(--accent)" stroke="none">
        <rect x="9" y="12.2" width="3.3" height="3.6" rx="1.1" />
        <rect x="13.7" y="12.2" width="3.3" height="3.6" rx="1.1" />
        <rect x="9.2" y="16.9" width="3.1" height="3.6" rx="1.1" />
        <rect x="13.7" y="16.9" width="3.1" height="3.6" rx="1.1" />
        <rect x="9.5" y="21.6" width="2.8" height="3.6" rx="1.1" />
        <rect x="13.7" y="21.6" width="2.8" height="3.6" rx="1.1" />
      </g>
    </svg>
  );
}

function FlexedArm() {
  return (
    <svg viewBox="0 0 30 28" {...svgProps}>
      <path d="M2.5,14.5 Q9.5,5.5 16,14 L18.2,14.6 L18.6,8.4 M23.4,8.4 L24.6,19.5 Q24.8,25 19.5,25 L2.5,25" />
      <path d="M7.5,17.5 Q10.5,13.5 13.5,17" stroke="var(--accent)" />
      <circle cx="21" cy="6.2" r="3.3" fill="var(--pink-soft)" />
    </svg>
  );
}

const EMOJI: Record<string, string> = { "leg-day": "🦵" };

export function RoutineIcon({ id }: { id: string }) {
  if (id === "push-day") return <PushUp />;
  if (id === "pull-day") return <PullUp />;
  if (id === "core-day") return <Abs />;
  if (id === "arms-day") return <FlexedArm />;
  return <span aria-hidden="true">{EMOJI[id] ?? "💪"}</span>;
}
