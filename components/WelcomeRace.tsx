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
// The rest (priority, each day) is on Set goals, where the race is from then on.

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
  // Jan 2 (his call): "it's not asking from when I should start." Today unless they pick a later day.
  const [start, setStart] = useState(race?.start && race.start > today ? race.start : today);
  const [run, setRun] = useState(str(race?.now?.run));
  const [ride, setRide] = useState(str(race?.now?.ride));
  const [swim, setSwim] = useState(str(race?.now?.swim));
  const week = useId();
  const tri = !!kind && RACES[kind as RaceKind].tri;
  const read = () => {
    if (!kind) return "Pick which race it is.";
    if (!date) return "Pick the day of the race.";
    if (date <= today) return "Pick a day after today.";
    if (date > addDays(today, 730)) return "Pick a day in the next two years.";
    if (start > date) return "Pick a plan start before race day.";
    // An empty box counts as 0, as the line above the boxes says.
    const now = { run: Number(run || 0), ride: tri ? Number(ride || 0) : 0, swim: tri ? Number(swim || 0) : 0 };
    if (!(now.run >= 0 && now.run <= 200)) return "Type your weekly running from 0 to 200 miles.";
    if (!(now.ride >= 0 && now.ride <= 1000)) return "Type your weekly biking from 0 to 1,000 miles.";
    if (!(now.swim >= 0 && now.swim <= 50000)) return "Type your weekly swimming from 0 to 50,000 meters.";
    return () => next(raceFrom({ kind: kind as RaceKind, name, date, now, start }, race, today));
  };
  return (
    <Step title="Your race" line="Which race is it, when is it, and when do you want to start training?" read={read} skip={skip} next="Suggest a plan">
      {(ids) => (
        <>
          <div className={css.raceAsk}>
            <div className={css.full}><Pick label="Race" value={kind} onChange={setKind} by={described(ids)} options={RACE_ORDER.map((k) => [k, RACES[k].label])} /></div>
            <div className={css.full}><Box type="text" label="Name (optional)" value={name} onChange={setName} maxLength={60} /></div>
            <DateField className={log.field} label="Race day" min={addDays(today, 1)} value={date} onChange={setDate} by={described(ids)} />
            <DateField className={log.field} label="Plan starts" min={today} max={date || undefined} value={start} onChange={setStart} by={described(ids)} />
          </div>
          <div className={css.now} role="group" aria-labelledby={`${week}-t`} aria-describedby={`${week}-l`}>
            <div>
              <h3 id={`${week}-t`} className={css.weekTitle}>
                What you do in a normal week now
              </h3>
              <p id={`${week}-l`} className={css.line}>
                Your plan builds up from here. 0 is fine if you haven&apos;t started yet.
              </p>
            </div>
            <div className={css.three}>
              <Box label="Running now" unit="miles a week" placeholder="0" value={run} onChange={setRun} by={described({ line: `${week}-l`, error: ids.error })} />
              {tri && <Box label="Biking now" unit="miles a week" placeholder="0" value={ride} onChange={setRide} by={described({ line: `${week}-l`, error: ids.error })} />}
              {tri && <Box label="Swimming now" unit="meters a week" placeholder="0" value={swim} onChange={setSwim} by={described({ line: `${week}-l`, error: ids.error })} />}
            </div>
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
  const less = (join: string) =>
    short && short.reaches < short.needs
      ? `This easier plan adds about a mile a week to your long run${join} gets to ${fmt(short.reaches)} ${short.reaches === 1 ? "mile" : "miles"}, not ${fmt(short.needs)}.`
      : "This plan stays easy, so you'll have less practice than usual before the day.";
  // Said for what starts from 0, so short first weeks make sense.
  const none = race.now ? [!race.now.run && "running", r.tri && !race.now.ride && "biking", r.tri && !race.now.swim && "swimming"].filter((x): x is string => !!x) : [];
  const walk = none.includes("running") ? " Mix walking into your runs whenever you need to." : "";
  const fromZero = !none.length ? null : none.length === (r.tri ? 3 : 1) ? `You're starting from 0, so the first weeks are short and easy.${walk}` : `Your ${none.join(" and ")} ${none.length > 1 ? "start" : "starts"} from 0, so ${none.length > 1 ? "they begin" : "it begins"} short and easy.${walk}`;
  const later = look.start > today;
  const thisWeek = look.week[0].date === mondayOf(today);
  return (
    <Step title="Your plan" line={`For ${forRace(race)} on ${dayOf(race.date)}.`} read={() => save} skip={skip} next="Use this plan">
      {() => (
        <>
          {short && (
            <div className={css.soon} role="note">
              <p>
                <b>{later ? "That's a short plan." : "That's soon."}</b>{" "}
                {look.weeks <= 1
                  ? `There's no time left to build up to ${a(r.label)}, so this is only an easy week before the race. Take it slow on the day, and walk when you need to.`
                  : look.weeks < short.usual
                    ? `A safe build-up to ${a(r.label)} takes ${short.usual} weeks or more, and you have ${look.weeks}. ${less(", so it")} Take it slow on the day, and walk when you need to.`
                    : `From where you are now, ${look.weeks} weeks isn't quite enough to build up to ${a(r.label)} safely. ${less(" and")} Take it slow on the day, and walk when you need to.`}
                {later && " Starting sooner would give you more time."}
              </p>
              {short.instead && (
                <button type="button" onClick={() => change(raceFrom({ kind: short.instead!, name: race.name, date: race.date, now: race.now!, start: race.start }, race, today))}>
                  Plan for {a(RACES[short.instead].label)} instead
                </button>
              )}
            </div>
          )}
          {fromZero && !short && <p className={css.line}>{fromZero}</p>}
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
                  <span>{d.sessions.map(sessionLine).join(", ") || "Before your plan starts"}</span>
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
