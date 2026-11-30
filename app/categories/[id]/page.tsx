import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getStore } from "@/lib/store";
import { CategoryStats } from "@/components/CategoryStats";
import { WorkoutPanel } from "@/components/workout/WorkoutPanel";
import { isWorkoutCategory } from "@/lib/workouts";

export const dynamic = "force-dynamic";

export default async function CategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { id } = await params;
  const category = await getStore().getCategory(user.email, id);
  if (!category) notFound();

  return (
    <div className="narrow">
      <p>
        <Link href="/">← Back to calendar</Link>
      </p>
      <h1>{category.name}</h1>

      {/*
        Detail page for one category. What goes here is still to be decided;
        add category-specific sections below. `category.id` and `category.name`
        are available, and /api/checkins gives the day-by-day history.
      */}
      <section aria-labelledby="history" className="card">
        <h2 id="history" className="visually-hidden">
          History
        </h2>
        <CategoryStats categoryId={category.id} />
      </section>

      {isWorkoutCategory(category.name) ? (
        <WorkoutPanel categoryId={category.id} />
      ) : (
        <section aria-labelledby="more" className="card placeholder">
          <h2 id="more">More details</h2>
          <p>This space is for {category.name}-specific details. It&apos;s coming soon.</p>
        </section>
      )}
    </div>
  );
}
