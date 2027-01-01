"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { demoParam, isDemo } from "@/lib/demo";
import { RequireUser } from "@/components/RequireUser";
import { SetGoalsCalendar } from "@/components/SetGoalsCalendar";

/**
 * Dec 31 (his call): "The set goal should open in a new page. So that there is enough space." The Set goals page,
 * with the back arrow top left like the detail pages.
 */
export function GoalsRedirect() {
  // The back arrow keeps the demo on the demo.
  const [back, setBack] = useState("/");
  useEffect(() => setBack(isDemo() ? `/?demo=${demoParam()}` : "/"), []);
  return (
    <RequireUser>
      <div className="goals-page">
        <div className="goals-page-head">
          <Link href={back} className="back-icon" aria-label="Back to Goal progress">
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
