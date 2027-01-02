import { isDemo } from "./demo";

/**
 * Jan 2 (his call): "make sure exact this demo code and flow is on the main code." The first-time setup and the tour are
 * on for the real page. needsWelcome (lib/onboarding.ts) says who the setup is for. `false` keeps both on the demo only.
 */
export const SETUP_ON_REAL: boolean = true;

/** Whether the ninja's tour can run on this page. */
export const tourHere = () => isDemo() || SETUP_ON_REAL;
