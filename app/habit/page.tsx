import { Suspense } from "react";
import { HabitStatsView } from "@/components/HabitStatsView";
import { RequireUser } from "@/components/RequireUser";

export const metadata = { title: "Habit stats · Accountability" };

/** One habit's stats, opened by tapping its card under Your habits on Home. */
export default function HabitPage() {
  return (
    <div className="narrow">
      <RequireUser>
        <Suspense fallback={<p role="status">Loading…</p>}>
          <HabitStatsView />
        </Suspense>
      </RequireUser>
    </div>
  );
}
