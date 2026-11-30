"use client";

import { getExercise, QUICK_WORKOUTS, QuickWorkout } from "@/lib/workouts";

type Props = {
  isFavorite: (quickId: string) => boolean;
  onToggleFavorite: (w: QuickWorkout) => void;
  onStart: (w: QuickWorkout) => void;
};

export function QuickMode({ isFavorite, onToggleFavorite, onStart }: Props) {
  return (
    <>
      <p>Pick a routine and follow it step by step. Each exercise has instructions and a how-to video.</p>
      <ul className="routine-list">
        {QUICK_WORKOUTS.map((w) => {
          const equipment = [...new Set(w.items.map((i) => getExercise(i.exerciseId)?.equipment).filter(Boolean))];
          const fav = isFavorite(w.id);
          return (
            <li key={w.id} className="routine">
              <h3>{w.name}</h3>
              <p>{w.summary}</p>
              <p className="hint">
                About {w.minutes} min · {w.items.length} exercises · {equipment.join(", ")}
              </p>
              <div className="row">
                <button type="button" className="primary-button" onClick={() => onStart(w)}>
                  Start<span className="visually-hidden"> {w.name}</span>
                </button>
                <button type="button" className="text-button" aria-pressed={fav} onClick={() => onToggleFavorite(w)}>
                  <span aria-hidden="true">{fav ? "★ " : "☆ "}</span>
                  Favorite<span className="visually-hidden"> {w.name}</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
