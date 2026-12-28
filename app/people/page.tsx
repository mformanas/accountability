import { BackToCalendar } from "@/components/BackToCalendar";
import { PeopleManager } from "@/components/PeopleManager";
import { RequireUser } from "@/components/RequireUser";

export const metadata = { title: "People you follow · Accountability" };

export default function PeoplePage() {
  return (
    <div className="narrow">
      <div className="title-row">
        <BackToCalendar />
        <h1>People you follow</h1>
      </div>
      <p>
        Add someone to see how many days they finish each week on your friends board. You won't see their checklist, and
        they can't change yours.
      </p>
      <RequireUser>
        <PeopleManager />
      </RequireUser>
    </div>
  );
}
