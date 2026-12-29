import { BackToCalendar } from "@/components/BackToCalendar";
import { RequireUser } from "@/components/RequireUser";
import { SetGoalsCalendar } from "@/components/SetGoalsCalendar";

export const metadata = { title: "Set goals · Accountability" };

export default function GoalsPage() {
  return (
    <div className="narrow">
      <div className="title-row detail-title">
        <BackToCalendar />
        <h1>Set goals</h1>
      </div>
      <RequireUser>
        <SetGoalsCalendar />
      </RequireUser>
    </div>
  );
}
