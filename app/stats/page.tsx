import { BackToCalendar } from "@/components/BackToCalendar";
import { RequireUser } from "@/components/RequireUser";
import { WorkoutStatsView } from "@/components/WorkoutStatsView";

export const metadata = { title: "Workout stats · Accountability" };

export default function WorkoutStatsPage() {
  return (
    <div className="narrow">
      <div className="title-row">
        <BackToCalendar />
        <h1>Workout stats</h1>
      </div>
      <RequireUser>
        <WorkoutStatsView />
      </RequireUser>
    </div>
  );
}
