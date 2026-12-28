"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StatsTab } from "@/components/workout/StatsTab";
import { api } from "@/lib/api";
import { readCached } from "@/lib/localCache";
import type { Category } from "@/lib/store/types";
import { isWorkoutCategory } from "@/lib/workouts";
import { InkLoader } from "@/components/InkLoader";

const findWorkout = (cs: Category[] | null | undefined) => cs?.find((c) => isWorkoutCategory(c.name)) ?? null;

/** The Workout page's Stats tab on a page of its own, one tap from Home (top tab "Workout stats"). */
export function WorkoutStatsView() {
  // This device's copy of the list opens the page at once; the Sheet's answer follows.
  const [workout, setWorkout] = useState<Category | null | undefined>(() => findWorkout(readCached<Category[]>("categories")) ?? undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api.categories().then(
      (cs) => live && setWorkout(findWorkout(cs)),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, []);

  if (workout === undefined && error) return <p role="alert" className="error">Couldn&apos;t load your workouts. {error}</p>;
  if (workout === undefined) return <InkLoader label="Loading your stats" />;
  if (workout === null)
    return (
      <p>
        You don&apos;t track Workout yet. Add it from <Link href="/">Home</Link> and your stats will show here.
      </p>
    );
  return (
    <>
      <p>
        <Link href={`/category/?id=${encodeURIComponent(workout.id)}&tab=exercises`}>Log or start a workout</Link>
      </p>
      <StatsTab categoryId={workout.id} />
    </>
  );
}
