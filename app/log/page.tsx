import { BackToCalendar } from "@/components/BackToCalendar";
import { RequireUser } from "@/components/RequireUser";
import { Tracker } from "@/components/Tracker";

export const metadata = { title: "Log today · Accountability" };

/** Dec 30: logging from the old Home (quick log and today's checklist), opened from the dashboard's three-dot menu. */
export default function LogPage() {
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
