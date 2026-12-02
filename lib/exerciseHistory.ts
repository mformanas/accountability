// Past sessions of one exercise, for showing while you log or do it.
import { getExercise, SetEntry, setsOf, topSet, WorkoutItem, WorkoutLog } from "./workouts";

export type Session = { date: string; item: WorkoutItem };
export type ExerciseHistory = {
  /** Newest first, at most `limit`. */
  sessions: Session[];
  /** How many logged sessions include this exercise. */
  count: number;
  /** The heaviest set (most reps or seconds among equals), or none for cardio. */
  best?: { date: string; set: SetEntry };
};

/** Every logged session of an exercise among `logs` (newest first), plus the best set across them. */
export function exerciseHistory(logs: WorkoutLog[], exerciseId: string, limit = 5): ExerciseHistory {
  const sessions: Session[] = [];
  let best: ExerciseHistory["best"];
  for (const log of logs) {
    for (const item of log.items) {
      if (item.exerciseId !== exerciseId) continue;
      sessions.push({ date: log.date, item });
      const top = topSet(setsOf(item));
      // Newest first, and topSet keeps the first of equals, so a tie keeps the most recent date.
      if (top && (top.reps || top.seconds || top.weight) && (!best || topSet([best.set, top]) === top))
        best = { date: log.date, set: top };
    }
  }
  return { sessions: sessions.slice(0, limit), count: sessions.length, best };
}

/** "30 lb × 8", "15 reps", "45 sec" or "20 lb × 45 sec". */
export function describeBest(exerciseId: string, s: SetEntry): string {
  const timed = getExercise(exerciseId)?.measure === "time";
  const amount = timed ? (s.seconds ? `${s.seconds} sec` : "") : s.reps ? `${s.reps}` : "";
  if (s.weight) return amount ? `${s.weight} lb × ${amount}` : `${s.weight} lb`;
  return timed ? amount : `${amount} reps`;
}
