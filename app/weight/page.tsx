import { BackToCalendar } from "@/components/BackToCalendar";
import { RequireUser } from "@/components/RequireUser";
import { WeightView } from "@/components/WeightView";

export const metadata = { title: "Weight · Accountability" };

export default function WeightPage() {
  return (
    <div className="narrow">
      <div className="title-row">
        <BackToCalendar />
        <h1>Weight</h1>
      </div>
      <RequireUser>
        <WeightView />
      </RequireUser>
    </div>
  );
}
