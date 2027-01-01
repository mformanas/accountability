"use client";

import { useId, useState } from "react";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { mondayOf, RACE_ORDER, RACES, sessionLine, type RaceEntry, type RaceGoal, type RaceKind } from "@/lib/racePlan";
import { lookAt, raceFrom } from "@/lib/raceSetup";
import { DateField } from "./DateField";
import log from "./QuickLogPage.module.css";
import css from "./Welcome.module.css";
import { Box, described, Pick, Step } from "./WelcomeStep";

// The setup's race screens: is one coming, its details, then the plan it suggests, with what can be changed right there.
// The rest (priority, plan start, each day) is on Set goals, where the race is from then on.

const dayOf = (iso: string) => fromISO(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const shortDay = (iso: string) => fromISO(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
/** "Golden Gate Half", or "your half marathon" when it has no name. */
const forRace = (r: RaceEntry) => r.name.trim() || `your ${lower(RACES[r.kind].label)}`;
const fmt = (n: number) => n.toLocaleString("en-US");
const lower = (label: string) => (/^(Half marathon|Marathon|Sprint triathlon)$/.test(label) ? label.toLowerCase() : label);
const a = (label: string) => `${/^[aeiou]/i.test(label) ? "an" : "a"} ${lower(label)}`;

export function RaceChoice({ race, add, next, skip, remove }: { race?: RaceEntry; add: () => Promise<void>; next: () => Promise<void>; skip: () => Promise<void>; remove: () => Promise<void> }) {
  const id = useId();
  return (
    <section className={`${log.card} ${css.card}`} aria-labelledby={id}>
      <h2 id={id} tabIndex={-1}>
        Race
      </h2>
      {race ? (
        <>
          <p className={css.line}>
            You&apos;re training for <b>{forRace(race)}</b> on {dayOf(race.date)}.
          </p>
          <div className={`${log.saveRow} ${css.actions}`}>
            <button type="button" onClick={remove}>
              Remove it
            </button>
            <button type="button" onClick={add}>
              Change it
            </button>
            <button type="button" className="primary-button" onClick={next}>
              Next
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={css.line}>Are you training for a race? A run or a triathlon, from 5K to half Ironman.</p>
          <div className={`${log.saveRow} ${css.actions}`}>
            <button type="button" onClick={skip}>
              Skip
            </button>
            <button type="button" className="primary-button" onClick={add}>
              Yes, add my race
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export function RaceDetails({ race, next, skip }: { skip: () => Promise<void>; race?: RaceEntry; next: (r: RaceEntry) => Promise<void> }) {
  const today = todayISO();
  const str = (n?: number) => (n === undefined ? "" : String(n));
  const [kind, setKind] = useState<string>(race?.kind ?? "");
  const [name, setName] = useState(race?.name ?? "");
  const [date, setDate] = useState(race?.date ?? "");
  const [run, setRun] = useState(str(race?.now?.run));
  const [ride, setRide] = useState(str(race?.now?.ride));
  const [swim, setSwim] = useState(str(race?.now?.swim));
  const tri = !!kind && RACES[kind as RaceKind].tri;
  const read = () => {
    if (!kind) return "Pick which race it is.";
    if (!date) return "Pick the day of the race.";
    if (date <= today) return "Pick a day after today.";
    if (date > addDays(today, 730)) return "Pick a day in the next two years.";
    const now = { run: Number(run || 0), ride: tri ? Number(ride || 0) : 0, swim: tri ? Number(swim || 0) : 0 };
    if (!run.trim()) return "Type how far you run in a usual week. 0 is fine.";
    if (!(now.run >= 0 && now.run <= 200)) return "Type your weekly running from 0 to 200 miles.";
    if (!(now.ride >= 0 && now.ride <= 1000)) return "Type your weekly biking from 0 to 1,000 miles.";
    if (!(now.swim >= 0 && now.swim <= 50000)) return "Type your weekly swimming from 0 to 50,000 meters.";
    return () => next(raceFrom({ kind: kind as RaceKind, name, date, now }, race, today));
  };
  return (
    <Step title="Your race" line="Which race is it, when is it, and how much do you train now?" read={read} skip={skip} next="Suggest a plan">
      {(ids) => (
        <>
          <div className={css.three}>
            <div className={css.full}><Pick label="Race" value={kind} onChange={setKind} by={described(ids)} options={RACE_ORDER.map((k) => [k, RACES[k].label])} /></div>
            <DateField className={log.field} label="Race day" min={addDays(today, 1)} value={date} onChange={setDate} by={described(ids)} />
            <Box type="text" label="Name (optional)" value={name} onChange={setName} maxLength={60} />
          </div>
          <div className={css.three} role="group" aria-label="In a usual week now">
            <Box label="Miles you run a week" value={run} onChange={setRun} by={described(ids)} />
            {tri && <Box label="Miles you bike a week" value={ride} onChange={setRide} by={described(ids)} />}
            {tri && <Box label="Meters you swim a week" value={swim} onChange={setSwim} by={described(ids)} />}
          </div>
        </>
      )}
    </Step>
  );
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function RacePlanStep({ race, change, save, skip }: { race: RaceEntry; change: (r: RaceEntry) => void; save: () => Promise<void>; skip: () => Promise<void> }) {
  const today = todayISO();
  const look = lookAt(race, today);
  const r = RACES[race.kind];
  const amounts = (w: { run: number; ride: number; swim: number }) => (r.tri ? `${fmt(w.run)} mi run, ${fmt(w.ride)} mi bike, ${fmt(w.swim)} m swim` : `${fmt(w.run)} miles`);
  const facts: [string, string][] = [
    ["Training", look.weeks === 1 ? "This week only" : `${look.weeks} weeks, from ${look.start <= today ? "today" : shortDay(look.start)}`],
    ...(look.longest ? [["Longest run", `${fmt(look.longest.miles)} miles, on ${shortDay(look.longest.date)}`] as [string, string]] : []),
    ["Rest days", `${look.rest} a week`],
    ...(look.weeks > 1 ? (r.tri ? [["First week", amounts(look.first)], ["Biggest week", amounts(look.biggest)]] : [["Each week", `${fmt(look.first.run)} miles at first, ${fmt(look.biggest.run)} at most`]]) as [string, string][] : []),
  ];
  const short = look.short;
  const thisWeek = look.week[0].date === mondayOf(today);
  return (
    <Step title="Your plan" line={`For ${forRace(race)} on ${dayOf(race.date)}.`} read={() => save} skip={skip} next="Use this plan">
      {() => (
        <>
          {short && (
            <div className={css.soon} role="note">
              <p>
                <b>That&apos;s soon.</b>{" "}
                {look.weeks <= 1
                  ? `There's no time left to build up to ${a(r.label)}, so this is only an easy week before the race. Take it slow on the day, and walk when you need to.`
                  : look.weeks < short.usual
                    ? `A safe build-up to ${a(r.label)} takes ${short.usual} weeks or more, and you have ${look.weeks}. This easier plan adds no more than a mile a week to your long run, so it gets to ${fmt(short.reaches)} miles, not ${fmt(short.needs)}. Take it slow on the day, and walk when you need to.`
                    : `From where you are now, ${look.weeks} weeks isn't quite enough to build up to ${a(r.label)} safely. This easier plan gets your long run to ${fmt(short.reaches)} miles, not ${fmt(short.needs)}. Take it slow on the day, and walk when you need to.`}
              </p>
              {short.instead && (
                <button type="button" onClick={() => change(raceFrom({ kind: short.instead!, name: race.name, date: race.date, now: race.now! }, race, today))}>
                  Plan for {a(RACES[short.instead].label)} instead
                </button>
              )}
            </div>
          )}
          <dl className={css.facts} aria-live="polite">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div className={css.three}>
            <Pick label="Training days" value={String(race.days)} onChange={(v) => v && change({ ...race, days: Number(v) })} options={[3, 4, 5, 6].filter((n) => n >= (r.tri ? 4 : 3)).map((n) => [String(n), `${n} days a week`])} />
            <Pick label="Long day" value={String(race.longDay)} onChange={(v) => v && change({ ...race, longDay: Number(v) })} options={DAYS.map((d, i) => [String(i), d])} />
            <div className={css.full}><Pick label="Goal" value={race.goal} onChange={(v) => v && change({ ...race, goal: v as RaceGoal })} options={[["finish", "Finish feeling good"], ["time", "Chase a time"]]} /></div>
          </div>
          <div>
            <h3 className={css.weekTitle}>{thisWeek ? "This week" : `Week of ${shortDay(look.week[0].date)}`}</h3>
            <ul className={css.week}>
              {look.week.map((d, i) => (
                <li key={d.date} data-rest={d.sessions.every((x) => x.sport === "rest") || undefined}>
                  <b>{DAYS[i].slice(0, 3)}</b>
                  <span>{d.sessions.map(sessionLine).join(", ")}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className={css.small}>You can change any day, or add another race, in Set goals.</p>
        </>
      )}
    </Step>
  );
}
