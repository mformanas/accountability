import { BackToCalendar } from "@/components/BackToCalendar";
import { RequireUser } from "@/components/RequireUser";
import { GoalsView } from "@/components/GoalsView";
import { RacePlanner } from "@/components/RacePlanner";

export const metadata = { title: "Set goals · Accountability" };

export default function GoalsPage() {
  return (
    <div className="narrow">
      <div className="title-row detail-title">
        <BackToCalendar />
        <h1>Set goals</h1>
      </div>
      <RequireUser>
        <RacePlanner />
        <GoalsView />
      </RequireUser>
    </div>
  );
}
