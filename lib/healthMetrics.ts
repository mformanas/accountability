// How the Apple Health page shows what Health Sync sent: a label, a group and a value in everyday units.

export type HealthGroup = "Activity" | "Heart and breathing" | "Body" | "Nutrition and water" | "Mindfulness";

type MetricInfo = { label: string; group: HealthGroup; show: (v: number) => string };

const n = (v: number, digits = 0) => v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
const miles = (m: number) => `${n(m / 1609.344, 2)} mi`;

const METRICS: Record<string, MetricInfo> = {
  steps: { label: "Steps", group: "Activity", show: (v) => n(v) },
  walk_run_distance: { label: "Walking and running distance", group: "Activity", show: miles },
  cycling_distance: { label: "Cycling distance", group: "Activity", show: miles },
  swimming_distance: { label: "Swimming distance", group: "Activity", show: (v) => `${n(v / 0.9144)} yd` },
  swimming_strokes: { label: "Swim strokes", group: "Activity", show: (v) => n(v) },
  flights_climbed: { label: "Flights climbed", group: "Activity", show: (v) => n(v) },
  active_energy: { label: "Active calories (Move)", group: "Activity", show: (v) => `${n(v)} kcal` },
  resting_energy: { label: "Resting calories", group: "Activity", show: (v) => `${n(v)} kcal` },
  exercise_minutes: { label: "Exercise minutes", group: "Activity", show: (v) => `${n(v)} min` },
  stand_minutes: { label: "Stand minutes", group: "Activity", show: (v) => `${n(v)} min` },
  walking_speed: { label: "Walking speed", group: "Activity", show: (v) => `${n(v * 2.23694, 1)} mph` },
  walking_step_length: { label: "Step length", group: "Activity", show: (v) => `${n(v * 39.3701, 1)} in` },
  heart_rate: { label: "Heart rate, average", group: "Heart and breathing", show: (v) => `${n(v)} bpm` },
  heart_rate_min: { label: "Heart rate, lowest", group: "Heart and breathing", show: (v) => `${n(v)} bpm` },
  heart_rate_max: { label: "Heart rate, highest", group: "Heart and breathing", show: (v) => `${n(v)} bpm` },
  resting_heart_rate: { label: "Resting heart rate", group: "Heart and breathing", show: (v) => `${n(v)} bpm` },
  walking_heart_rate: { label: "Walking heart rate", group: "Heart and breathing", show: (v) => `${n(v)} bpm` },
  hrv: { label: "Heart rate variability", group: "Heart and breathing", show: (v) => `${n(v)} ms` },
  vo2_max: { label: "VO2 max", group: "Heart and breathing", show: (v) => `${n(v, 1)} ml/kg/min` },
  blood_oxygen: { label: "Blood oxygen", group: "Heart and breathing", show: (v) => `${n(v)}%` },
  respiratory_rate: { label: "Breathing rate", group: "Heart and breathing", show: (v) => `${n(v, 1)} per min` },
  weight: { label: "Weight", group: "Body", show: (v) => `${n(v * 2.20462, 1)} lb` },
  body_fat: { label: "Body fat", group: "Body", show: (v) => `${n(v, 1)}%` },
  bmi: { label: "BMI", group: "Body", show: (v) => n(v, 1) },
  lean_mass: { label: "Lean body mass", group: "Body", show: (v) => `${n(v * 2.20462, 1)} lb` },
  dietary_energy: { label: "Calories eaten", group: "Nutrition and water", show: (v) => `${n(v)} kcal` },
  protein: { label: "Protein", group: "Nutrition and water", show: (v) => `${n(v)} g` },
  carbs: { label: "Carbs", group: "Nutrition and water", show: (v) => `${n(v)} g` },
  fat: { label: "Fat", group: "Nutrition and water", show: (v) => `${n(v)} g` },
  fiber: { label: "Fiber", group: "Nutrition and water", show: (v) => `${n(v)} g` },
  sugar: { label: "Sugar", group: "Nutrition and water", show: (v) => `${n(v)} g` },
  water: { label: "Water", group: "Nutrition and water", show: (v) => `${n(v / 29.5735, 1)} fl oz` },
  caffeine: { label: "Caffeine", group: "Nutrition and water", show: (v) => `${n(v)} mg` },
  mindful_minutes: { label: "Mindful minutes", group: "Mindfulness", show: (v) => `${n(v)} min` },
};

export const HEALTH_GROUPS: HealthGroup[] = ["Activity", "Heart and breathing", "Body", "Nutrition and water", "Mindfulness"];
const ORDER = Object.keys(METRICS);

/** One health_daily row as the page shows it. Unknown metrics keep their own name and unit. */
export function describeMetric(metric: string, value: string, unit: string) {
  const info = METRICS[metric];
  const v = Number(value);
  if (!info || !Number.isFinite(v)) {
    return { label: metric.replace(/_/g, " "), group: "Activity" as HealthGroup, value: `${value} ${unit}`.trim(), order: 999 };
  }
  return { label: info.label, group: info.group, value: info.show(v), order: ORDER.indexOf(metric) };
}

/** "7 h 32 min" from minutes. */
export function hoursMinutes(minutes: number) {
  const m = Math.round(minutes);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}
