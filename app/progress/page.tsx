import { BackToCalendar } from "@/components/BackToCalendar";
import { GoalProgressView } from "@/components/GoalProgressView";
import { RequireUser } from "@/components/RequireUser";

export const metadata = { title: "Goal progress · Accountability" };

export default function GoalProgressPage() {
  return (
    <div className="narrow">
      <div className="title-row">
        <BackToCalendar />
        <h1>Goal progress</h1>
      </div>
      <RequireUser>
        <GoalProgressView />
      </RequireUser>
    </div>
  );
}
