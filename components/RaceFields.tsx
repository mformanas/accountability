"use client";

import { LEVELS, minDays, PRIORITY_LABEL, RACE_ORDER, RACES, type Level, type Priority, type RaceGoal, type RaceKind } from "@/lib/racePlan";
import { DateField } from "./DateField";
import { SelectField } from "./SelectField";

// The questions asked about a race, with their names and choices, shared by the first-time setup and Set goals (Jan 2,
// his call: "Onboarding should ask all these questions as well"), so the two always ask the same thing.

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

type Values = { kind: RaceKind | ""; date: string; priority: Priority; goal: RaceGoal; start: string; days: number; level: Level; longDay: number };
type Field = keyof Values;

export function RaceField({ field, race, change, min, by, className }: { field: Field; race: Values; change: (p: Partial<Values>) => void; min?: string; by?: string; className?: string }) {
  const pick = (label: string, value: string, options: (readonly [string, string])[], set: (v: string) => Partial<Values>) => <SelectField className={className} label={label} value={value} options={options} by={by} onChange={(v) => v && change(set(v))} />;
  switch (field) {
    case "kind":
      return pick("Race", race.kind, RACE_ORDER.map((k) => [k, RACES[k].label]), (v) => ({ kind: v as RaceKind }));
    case "date":
      return <DateField className={className} label="Race day" min={min} value={race.date} by={by} onChange={(date) => change({ date })} />;
    case "start":
      return <DateField className={className} label="Plan starts" min={min} max={race.date || undefined} value={race.start} by={by} onChange={(start) => change({ start })} />;
    case "priority":
      return pick("Priority", race.priority, (["A", "B", "C"] as Priority[]).map((p) => [p, PRIORITY_LABEL[p]]), (v) => ({ priority: v as Priority }));
    case "goal":
      return pick("Goal", race.goal, [["finish", "Finish feeling good"], ["time", "Chase a time"]], (v) => ({ goal: v as RaceGoal }));
    case "days":
      return pick("Run, bike, swim days a week", String(race.days), [3, 4, 5, 6].filter((n) => n >= (race.kind ? minDays(race.kind) : 3)).map((n) => [String(n), `${n} days`]), (v) => ({ days: Number(v) }));
    case "level":
      return pick("Level", race.level, LEVELS.map((l) => [l.key, l.label]), (v) => ({ level: v as Level }));
    case "longDay":
      return pick("Long day", String(race.longDay), DAY_NAMES.map((n, i) => [String(i), n]), (v) => ({ longDay: Number(v) }));
  }
}

/** What they do now, asked for each sport the race has. */
export const NOW_TITLE = "The longest you do in one go now";
export const NOW_LINE = "Think of the past few weeks. Your plan starts from here. Type 0 if you haven't started, or leave it empty to go by your level.";
export const nowAsk = (kind: RaceKind | "") =>
  ([
    { key: "run", label: "Longest run", unit: "miles", hint: "Like 3" },
    { key: "ride", label: "Longest ride", unit: "miles", hint: "Like 10" },
    { key: "swim", label: "Longest swim", unit: "meters", hint: "Like 400" },
  ] as const).filter((f) => f.key === "run" || (!!kind && RACES[kind].tri));
