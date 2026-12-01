import { BackToCalendar } from "@/components/BackToCalendar";
import { CategoriesView } from "@/components/CategoriesView";
import { RequireUser } from "@/components/RequireUser";

export const metadata = { title: "Your items · Accountability" };

export default function CategoriesPage() {
  return (
    <div className="narrow">
      <div className="title-row">
        <BackToCalendar />
        <h1>Your items</h1>
      </div>
      <p>Switch any item between Essential and Other, or delete it. Deleting keeps its past check-ins.</p>
      <RequireUser>
        <CategoriesView />
      </RequireUser>
    </div>
  );
}
