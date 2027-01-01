import { isDemo } from "./demo";

/**
 * Jan 1: the first-time setup and the tour run only on the demo until Manas says to move them. Moving them is this one
 * switch: change the next line to `true`. They then show on the real page too, and only to a brand-new Google account
 * (needsWelcome in lib/onboarding.ts). A build can also switch them on for a test with NEXT_PUBLIC_FIRST_SETUP=on.
 */
export const SETUP_ON_REAL: boolean = process.env.NEXT_PUBLIC_FIRST_SETUP === "on";

/** Whether the ninja's tour can run on this page. */
export const tourHere = () => isDemo() || SETUP_ON_REAL;
