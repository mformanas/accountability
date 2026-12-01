import { BackToCalendar } from "@/components/BackToCalendar";
import { HealthView } from "@/components/HealthView";
import { RequireUser } from "@/components/RequireUser";

export const metadata = { title: "Apple Health · Accountability" };

export default function HealthPage() {
  return (
    <div className="narrow">
      <div className="title-row">
        <BackToCalendar />
        <h1>Apple Health</h1>
      </div>
      <RequireUser>
        <HealthView />
      </RequireUser>
    </div>
  );
}
