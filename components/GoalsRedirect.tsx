"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { demoParam, isDemo } from "@/lib/demo";
import { RequireUser } from "@/components/RequireUser";
import { SetGoalsCalendar } from "@/components/SetGoalsCalendar";

/**
 * Dec 31 (his call): "The set goal should open in a new page. So that there is enough space." On the demo this
 * route is the Set goals page, with the back arrow and his name top left like the detail pages. Real data still
 * opens goals from the dashboard's three-dot menu until he says to switch.
 */
export function GoalsRedirect() {
  const router = useRouter();
  const [demo, setDemo] = useState<boolean | null>(null);
  useEffect(() => {
    const d = isDemo();
    setDemo(d);
    if (!d) router.replace("/?goals=1");
  }, [router]);
  if (demo !== true) return <p className="hint">Opening your goals…</p>;
  return (
    <RequireUser>
      <div className="goals-page">
        <div className="goals-page-head">
          <Link href={`/?demo=${demoParam()}`} className="back-icon" aria-label="Back to Goal progress">
            <span aria-hidden="true">←</span>
          </Link>
          {/* Dec 31 (his call): the name shows only on the dashboard. */}
          <h1 className="goals-page-title">Set goals</h1>
        </div>
        <SetGoalsCalendar />
      </div>
    </RequireUser>
  );
}
