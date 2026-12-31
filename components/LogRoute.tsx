"use client";

import { useEffect, useState } from "react";
import { isDemo } from "@/lib/demo";
import { BackToCalendar } from "@/components/BackToCalendar";
import { QuickLogPage } from "@/components/QuickLogPage";
import { RequireUser } from "@/components/RequireUser";
import { Tracker } from "@/components/Tracker";

/** Demo: the new Log today page. Real data: the old logging from Home, as before. */
export function LogRoute() {
  const [demo, setDemo] = useState<boolean | null>(null);
  useEffect(() => setDemo(isDemo()), []);
  if (demo === null) return null;
  if (demo) return <QuickLogPage />;
  return (
    <div className="narrow">
      <div className="title-row detail-title">
        <BackToCalendar />
        <h1>Log today</h1>
      </div>
      <RequireUser>
        <Tracker logOnly />
      </RequireUser>
    </div>
  );
}
