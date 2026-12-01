"use client";

import { getExercise, QUICK_WORKOUTS, QuickWorkout } from "@/lib/workouts";
import { RoutineIcon } from "./RoutineIcon";

type Props = {
  isFavorite: (quickId: string) => boolean;
  onToggleFavorite: (w: QuickWorkout) => void;
  onStart: (w: QuickWorkout) => void;
};

/** "Dumbbell" and "Dumbbells" read as one piece of kit; bodyweight isn't equipment. */
function equipmentOf(w: QuickWorkout) {
  const kit = new Set<string>();
  for (const i of w.items) {
    const e = getExercise(i.exerciseId)?.equipment ?? "";
    if (/dumbbell/i.test(e)) kit.add("Dumbbells");
    else if (/band|tubing/i.test(e)) kit.add("Bands");
    else if (e && !/bodyweight|none/i.test(e)) kit.add(e);
  }
  return kit.size ? [...kit].join(", ") : "No equipment";
}

export function QuickMode({ isFavorite, onToggleFavorite, onStart }: Props) {
  return (
    <>
      <ul className="routine-list quick-routines">
        {QUICK_WORKOUTS.map((w) => {
          const fav = isFavorite(w.id);
          return (
            <li key={w.id} className="routine">
              <h3>
                <RoutineIcon id={w.id} /> {w.name}
              </h3>
              <p className="routine-summary">{w.summary}</p>
              <p className="hint">
                {w.minutes} min · {w.items.length} exercises · {equipmentOf(w)}
              </p>
              <div className="row">
                <button type="button" className="primary-button" onClick={() => onStart(w)}>
                  Start<span className="visually-hidden"> {w.name}</span>
                </button>
                <button
                  type="button"
                  className="icon-button fav-star"
                  aria-pressed={fav}
                  aria-label={`Favorite ${w.name}`}
                  title={fav ? "In favorites" : "Add to favorites"}
                  onClick={() => onToggleFavorite(w)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" />
                  </svg>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
