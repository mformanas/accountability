import Link from "next/link";
import { CategoriesView } from "@/components/CategoriesView";
import { RequireUser } from "@/components/RequireUser";

export const metadata = { title: "Your items · Accountability" };

export default function CategoriesPage() {
  return (
    <div className="narrow">
      <p className="back-link">
        <Link href="/">← Back to calendar</Link>
      </p>
      <h1>Your items</h1>
      <p>Switch any item between Essential and Other, or delete it. Deleting keeps its past check-ins.</p>
      <RequireUser>
        <CategoriesView />
      </RequireUser>
    </div>
  );
}
