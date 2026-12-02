import { BackToCalendar } from "@/components/BackToCalendar";
import { RequireUser } from "@/components/RequireUser";
import { StravaView } from "@/components/StravaView";

export const metadata = { title: "Strava · Accountability" };

export default function StravaPage() {
  return (
    <div className="narrow">
      <div className="title-row">
        <BackToCalendar />
        <h1>Strava</h1>
      </div>
      <RequireUser>
        <StravaView />
      </RequireUser>
    </div>
  );
}
