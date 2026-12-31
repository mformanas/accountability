import { LogRoute } from "@/components/LogRoute";

export const metadata = { title: "Log today · Accountability" };

/** Dec 31 (his call): the demo's Log today page (steps, water, weight, cooking, meals, cardio, strength). Real data
 *  keeps the old logging until he says to switch. */
export default function LogPage() {
  return <LogRoute />;
}
