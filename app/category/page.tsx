import { Suspense } from "react";
import { CategoryDetail } from "@/components/CategoryDetail";
import { RequireUser } from "@/components/RequireUser";
import { InkLoader } from "@/components/InkLoader";

export const metadata = { title: "Category · Accountability" };

export default function CategoryPage() {
  return (
    <div className="narrow">
      <RequireUser>
        <Suspense fallback={<InkLoader />}>
          <CategoryDetail />
        </Suspense>
      </RequireUser>
    </div>
  );
}
