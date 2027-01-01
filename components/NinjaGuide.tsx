import type { CSSProperties, ReactNode } from "react";
import { NinjaFigure } from "./RunArt";
import css from "./NinjaGuide.module.css";

/** The running ninja from the Cardio banner, on his own, feet on the bottom edge. `flip` faces him left. */
export function NinjaMark({ flip, className = "" }: { flip?: boolean; className?: string }) {
  return (
    <svg className={`${css.ninja} ${className}`} viewBox="100 92 338 162" aria-hidden="true" focusable="false" style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <g className={css.figure}>
        <NinjaFigure />
      </g>
    </svg>
  );
}

/**
 * The helper on every first-time setup screen (Jan 1, his calls): "use the running ninja, that welcomes you" / "it should
 * be on every onboarding screen as a helper, telling you what this step is about." He stands on the card below, with
 * his words in a speech bubble. Only the welcome moves (`arrive`): he runs in, stops, and then speaks. His words are
 * plain text on the page from the start, so nobody waits for the animation to read or hear them.
 */
export function NinjaGuide({ children, arrive = false, hue }: { children: ReactNode; arrive?: boolean; hue?: string }) {
  return (
    <div className={`ninja-guide ${css.guide}`} data-arrive={arrive || undefined} style={{ "--tc": hue } as CSSProperties}>
      <NinjaMark />
      <div className={css.bubble}>{children}</div>
    </div>
  );
}
