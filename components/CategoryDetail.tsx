"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BackToCalendar } from "@/components/BackToCalendar";
import { CategoryStats } from "@/components/CategoryStats";
import { WorkoutPanel } from "@/components/workout/WorkoutPanel";
import { api } from "@/lib/api";
import type { Category } from "@/lib/store/types";
import { isWorkoutCategory } from "@/lib/workouts";
import { categoryEmoji } from "@/lib/fun";

/** Detail page for one category, picked by ?id= in the address. */
export function CategoryDetail() {
  const id = useSearchParams().get("id") ?? "";
  const [category, setCategory] = useState<Category | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return setCategory(null);
    api.category(id).then(setCategory, (e: Error) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (category) document.title = `${category.name} · Accountability`;
  }, [category]);

  if (error) return <p role="alert" className="error">{error}</p>;
  if (category === undefined) return <p role="status">Loading…</p>;
  if (category === null) {
    return (
      <>
        <h1>Not found</h1>
        <p>
          That category doesn&apos;t exist, or it belongs to someone else. <Link href="/">Go to your calendar</Link>.
        </p>
      </>
    );
  }

  return (
    <>
      <div className="title-row">
        <BackToCalendar />
        <h1>
          <span className="cat-emoji big" aria-hidden="true">
            {categoryEmoji(category.name)}
          </span>
          {category.name}
        </h1>
      </div>

      {/*
        Detail page for one category. What goes here is still to be decided;
        add category-specific sections below. `category.id` and `category.name`
        are available, and api.checkIns gives the day-by-day history.
      */}
      {isWorkoutCategory(category.name) ? (
        // Workout goes straight to the routines, without the streak card.
        <WorkoutPanel categoryId={category.id} />
      ) : (
        <>
          <section aria-labelledby="history" className="card">
            <h2 id="history" className="visually-hidden">
              History
            </h2>
            <CategoryStats categoryId={category.id} />
          </section>
          <section aria-labelledby="more" className="card placeholder">
            <h2 id="more">More details</h2>
            <p>This space is for {category.name}-specific details. It&apos;s coming soon.</p>
          </section>
        </>
      )}
    </>
  );
}
