"use client";

import { getExercise, QUICK_WORKOUTS, QuickWorkout } from "@/lib/workouts";

type Props = {
  isFavorite: (quickId: string) => boolean;
  onToggleFavorite: (w: QuickWorkout) => void;
  onStart: (w: QuickWorkout) => void;
};

const EMOJI: Record<string, string> = { "leg-day": "🦵", "push-day": "💥", "pull-day": "🚣", "core-day": "🍩" };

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
      <p>
        Pick a routine and follow it step by step. Each one starts with a short warm-up, and every exercise says which
        weight or band to use and has a how-to video.
      </p>
      <ul className="routine-list">
        {QUICK_WORKOUTS.map((w) => {
          const fav = isFavorite(w.id);
          return (
            <li key={w.id} className="routine">
              <h3>
                <span aria-hidden="true">{EMOJI[w.id] ?? "💪"} </span>
                {w.name}
              </h3>
              <p>{w.summary}</p>
              <p className="hint">
                About {w.minutes} min · {w.items.length} exercises · {equipmentOf(w)}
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
