import { Suspense } from "react";
import { CategoryDetail } from "@/components/CategoryDetail";
import { RequireUser } from "@/components/RequireUser";

export const metadata = { title: "Category · Accountability" };

export default function CategoryPage() {
  return (
    <div className="narrow">
      <RequireUser>
        <Suspense fallback={<p role="status">Loading…</p>}>
          <CategoryDetail />
        </Suspense>
      </RequireUser>
    </div>
  );
}
