import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getStore } from "@/lib/store";
import { CategoryManager } from "@/components/CategoryManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Categories · Accountability" };

export default async function CategoriesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const categories = await getStore().listCategories(user.email);
  return (
    <div className="narrow">
      <h1>Categories</h1>
      <p>These show up on every day&apos;s checklist. Removing one keeps its past check-ins.</p>
      <CategoryManager initial={categories} />
    </div>
  );
}
