"use client";

import { getExercise } from "@/lib/workouts";
import { ExerciseFigure } from "./ExerciseFigure";
import { MuscleMap } from "./MuscleMap";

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
