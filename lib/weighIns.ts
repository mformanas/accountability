// Jan 2 (his call): "that weight tracking should be able to match with Apple Health." A weigh-in is what was typed that
// day, or else the weight Health Sync sent from Apple Health for that day (kept there in kg). Nothing from Apple Health
// is written into the typed weight rows; this only reads the two together.
import { api } from "./api";
import type { WeightEntry } from "./weight";

/** A weigh-in and where it came from. */
export type WeighIn = WeightEntry & { source?: "health" };

const KG_TO_LB = 2.20462;

/** The day's weigh-ins between two dates: a typed one wins on its day, as a hand-logged entry does elsewhere. */
export async function weighIns(from: string, to: string): Promise<WeighIn[]> {
  const [typed, health] = await Promise.all([
    api.weights(from, to),
    api.healthRows(from, to).then((h) => h.daily, () => []),
  ]);
  const have = new Set(typed.map((w) => w.date));
  const synced: WeighIn[] = [];
  for (const r of health) {
    const kg = Number(r.value);
    if (r.metric !== "weight" || !(kg > 0) || have.has(r.date)) continue;
    have.add(r.date);
    synced.push({ date: r.date, lb: Math.round(kg * KG_TO_LB * 10) / 10, updatedAt: "", source: "health" });
  }
  return [...typed, ...synced].sort((a, b) => a.date.localeCompare(b.date));
}
