import { useEffect, useState } from "react";

// What the detail pages add up is kept until a refresh (his Dec 27 rule), and nothing is fetched again on its own. A
// goal he changes or something he logs is his own change, though, so this number moves and the next page adds up afresh.
let version = 0;
export const bumpData = () => {
  version++;
  // Jan 2: a log or goal change can land after its page was left (it finishes in the background), so a page that is
  // open then hears about it and adds up afresh.
  if (typeof window !== "undefined") window.dispatchEvent(new Event("data-changed"));
};
export const dataVersion = () => version;

/**
 * A number that moves each time data changes while the page is open (a log finished in the background, or Apple
 * Health workouts added beside the page), so a page can add up again while it keeps showing what it has.
 */
export function useDataChanged() {
  const [changed, setChanged] = useState(0);
  useEffect(() => {
    const on = () => setChanged((n) => n + 1);
    window.addEventListener("data-changed", on);
    return () => window.removeEventListener("data-changed", on);
  }, []);
  return changed;
}
