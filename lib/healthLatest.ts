// Jan 2 (his call, once the full Apple Health history came): "it will load only 1 year data at time". The latest
// value of a few daily Apple Health numbers (weight, body fat…) is looked for one year at a time, newest year first.
// The search stops once the ones in `until` have been found (all of them when none is named) or his first Apple Health
// day is reached; `whole` says whether every year was looked at, so a number not found can be called missing.
import { api } from "./api";
import { addDays, todayISO } from "./dates";

export type Latest<K extends string> = Partial<Record<K, { value: number; date: string }>>;

export async function latestDaily<K extends string>(metrics: readonly K[], until: readonly K[] = metrics): Promise<{ found: Latest<K>; whole: boolean }> {
  const out: Latest<K> = {};
  const first = await api.healthFirstDate();
  if (!first) return { found: out, whole: true };
  let to = todayISO();
  while (to >= first && until.some((m) => !out[m])) {
    const from = addDays(to, -364) < first ? first : addDays(to, -364);
    for (const r of await api.healthDaily(from, to)) {
      const m = r.metric as K;
      const v = Number(r.value);
      if (r.source === "manual" || !metrics.includes(m) || !(v > 0)) continue;
      const had = out[m];
      if (!had || r.date > had.date) out[m] = { value: v, date: r.date };
    }
    to = addDays(from, -1);
  }
  return { found: out, whole: to < first };
}
