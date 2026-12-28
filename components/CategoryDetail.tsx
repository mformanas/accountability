"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BackToCalendar } from "@/components/BackToCalendar";
import { HabitTrend } from "@/components/HabitTrend";
import { WorkoutPanel } from "@/components/workout/WorkoutPanel";
import { api } from "@/lib/api";
import { readCached } from "@/lib/localCache";
import { isStepsCategory, type Category } from "@/lib/store/types";
import { isWorkoutCategory } from "@/lib/workouts";
import { categoryEmoji } from "@/lib/fun";
import { InkLoader } from "@/components/InkLoader";

/** Detail page for one category, picked by ?id= in the address. */
export function CategoryDetail() {
  const id = useSearchParams().get("id") ?? "";
  const [category, setCategory] = useState<Category | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return setCategory(null);
    // This device's copy of the list opens the page at once; the Sheet's answer follows.
    const copy = readCached<Category[]>("categories")?.find((c) => c.id === id);
    if (copy) setCategory(copy);
    let live = true;
    api.category(id).then(
      (c) => live && setCategory(c),
      (e: Error) => live && !copy && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [id]);

  useEffect(() => {
    if (category) document.title = `${category.name} · Accountability`;
  }, [category]);

  if (error) return <p role="alert" className="error">{error}</p>;
  if (category === undefined) return <InkLoader />;
  if (category === null) {
    return (
      <>
        <h1>Not found</h1>
        <p>
          That category doesn&apos;t exist, or it belongs to someone else. <Link href="/">Go home</Link>.
        </p>
      </>
    );
  }

  return (
    <>
      <div className="title-row">
        <BackToCalendar />
        <h1>
          {!isWorkoutCategory(category.name) && (
            <span className="cat-emoji big" aria-hidden="true">
              {categoryEmoji(category.name)}
            </span>
          )}
          {category.name}
        </h1>
      </div>

      {isWorkoutCategory(category.name) ? (
        // Workout goes straight to the routines; its trend is on the Stats tab.
        <WorkoutPanel categoryId={category.id} />
      ) : (
        <>
        {isStepsCategory(category.name) && (
          <p className="card health-card">
            <Link href="/health/">Connect Apple Health</Link> to fill this in from your iPhone&apos;s step count.
          </p>
        )}
        <section aria-label={`${category.name} trend`} className="card">
          <HabitTrend categoryId={category.id} name={category.name} createdAt={category.createdAt} />
        </section>
        </>
      )}
    </>
  );
}
