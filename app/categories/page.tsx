import { CategoriesView } from "@/components/CategoriesView";
import { RequireUser } from "@/components/RequireUser";

export const metadata = { title: "Categories · Accountability" };

export default function CategoriesPage() {
  return (
    <div className="narrow">
      <h1>Categories</h1>
      <p>These show up on every day&apos;s checklist. Removing one keeps its past check-ins.</p>
      <RequireUser>
        <CategoriesView />
      </RequireUser>
    </div>
  );
}
