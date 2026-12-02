"use client";

import { useEffect, useState } from "react";
import { getExercise } from "@/lib/workouts";
import { ExerciseFigure } from "./ExerciseFigure";
import { MuscleMap } from "./MuscleMap";

let motionIds: Promise<Set<string>> | null = null;
const loadMotionIds = () =>
  (motionIds ??= import("@/lib/skeleton/motions").then((m) => new Set(Object.keys(m.MOTIONS))));

/**
 * Tells whether an exercise has something to show in its demo: a 3D animation or a how-to video.
 * The animations load lazily, so this answers false for everything until they have loaded,
 * which keeps a Demo button from showing on an exercise that turns out to have no demo.
 */
export function useHasDemo(): (exerciseId: string) => boolean {
  const [ids, setIds] = useState<Set<string> | null>(null);
  useEffect(() => {
    let live = true;
    loadMotionIds().then(
      (s) => live && setIds(s),
      () => live && setIds(new Set()),
    );
    return () => {
      live = false;
    };
  }, []);
  return (exerciseId) => {
    if (!ids) return false;
    return ids.has(exerciseId) || !!getExercise(exerciseId)?.videoUrl;
  };
}

/**
 * The turnable 3D muscled figure for one exercise, with the Main/Helpers key under it.
 * Falls back to the how-to video link when there is no animation for the exercise.
 */
export function ExerciseDemo({ exerciseId }: { exerciseId: string }) {
  const ex = getExercise(exerciseId);
  return (
    <div className="exercise-visuals">
      {ex && (
        <ExerciseFigure
          key={ex.id}
          exerciseId={ex.id}
          name={ex.name}
          fallback={
            ex.videoUrl ? (
              <p>
                <a href={ex.videoUrl} target="_blank" rel="noopener noreferrer">
                  Watch the how-to video<span className="visually-hidden"> for {ex.name} (opens in a new tab)</span>
                </a>
              </p>
            ) : null
          }
        />
      )}
      <MuscleMap exerciseId={exerciseId} />
    </div>
  );
}
