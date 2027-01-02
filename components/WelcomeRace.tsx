"use client";

import { useId } from "react";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { mondayOf, RACES, sessionLine, type RaceEntry, type RaceKind } from "@/lib/racePlan";
import { daysFor, lookAt, nowOf, nowProblem, raceFrom, suggestFor, type RaceDraft } from "@/lib/raceSetup";
import log from "./QuickLogPage.module.css";
import css from "./Welcome.module.css";
import { DAY_NAMES, NOW_LINE, NOW_TITLE, nowAsk, RaceField } from "./RaceFields";
import { Box, described, Step } from "./WelcomeStep";

// The setup's race screens: is one coming, its details, how they train, then the plan it suggests, with what can be
// changed right there. They ask everything Set goals asks, with the same fields (components/RaceFields.tsx), and every
// answer is kept in the draft as it's given, so going back loses none of it. The race is on Set goals from then on.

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

/** Whether a draft has what the plan needs: which race, on a day that can still be trained for. */
export const draftReady = (d: RaceDraft): d is RaceDraft & { kind: RaceKind } => !!d.kind && d.date > todayISO() && d.start <= d.date;

/** Days and level as they stand: what was picked, or what's suggested from what they do now. */
const fieldsOf = (d: RaceDraft) => {
  const s = suggestFor(d.kind || "half", nowOf(d));
  return { ...d, level: d.level ?? s.level, days: daysFor(d.kind, d.days ?? s.days) };
};

type Ask = { draft: RaceDraft; change: (p: Partial<RaceDraft>) => void; next: () => Promise<void>; skip: () => Promise<void> };

/** Which race and when (Jan 2, his calls: "it's not asking from when I should start" / "Onboarding should ask all these
 *  questions as well"). */
export function RaceDetails({ draft, change, next, skip }: Ask) {
  const today = todayISO();
  const read = () => {
    if (!draft.kind) return "Pick which race it is.";
    if (!draft.date) return "Pick the day of the race.";
    if (draft.date <= today) return "Pick a day after today.";
    if (draft.date > addDays(today, 730)) return "Pick a day in the next two years.";
    if (draft.start > draft.date) return "Pick a plan start before race day.";
    return next;
  };
  const f = { race: fieldsOf(draft), change, className: log.field };
  return (
    <Step title="Your race" line="Which race is it, when is it, and when do you want to start training?" read={read} skip={skip}>
      {(ids) => (
        <div className={css.raceAsk}>
          <div className={css.full}><RaceField {...f} field="kind" by={described(ids)} /></div>
          <div className={css.full}><Box type="text" label="Name (optional)" value={draft.name} onChange={(name) => change({ name })} maxLength={60} /></div>
          <RaceField {...f} field="date" min={addDays(today, 1)} by={described(ids)} />
          <RaceField {...f} field="start" min={today} by={described(ids)} />
          <div className={css.full}><RaceField {...f} field="priority" /></div>
          <div className={css.full}><RaceField {...f} field="goal" /></div>
        </div>
      )}
    </Step>
  );
}

/** What they do now, and how they want to train. Level and days follow what they type until they pick their own. */
export function RaceTraining({ draft, change, next, skip }: Ask) {
  const week = useId();
  const f = { race: fieldsOf(draft), change, className: log.field };
  return (
    <Step title="Your training" line="Where are you now, and how do you want to train? Your plan follows these answers." read={() => nowProblem(nowOf(draft)) ?? next} skip={skip} next="Suggest a plan">
      {(ids) => (
        <>
          <div className={css.now} role="group" aria-labelledby={`${week}-t`} aria-describedby={`${week}-l`}>
            <div>
              <h3 id={`${week}-t`} className={css.weekTitle}>
                {NOW_TITLE}
              </h3>
              <p id={`${week}-l`} className={css.line}>
                {NOW_LINE}
              </p>
            </div>
            <div className={css.three}>
              {nowAsk(draft.kind).map((a) => (
                <Box key={a.key} label={a.label} unit={a.unit} placeholder={a.hint} value={draft[a.key]} onChange={(v) => change({ [a.key]: v })} by={described({ line: `${week}-l`, error: ids.error })} />
              ))}
            </div>
          </div>
          <div className={css.now} role="group" aria-labelledby={`${week}-h`} aria-describedby={`${week}-s`}>
            <div>
              <h3 id={`${week}-h`} className={css.weekTitle}>
                How you&apos;ll train
              </h3>
              <p id={`${week}-s`} className={css.line}>
                These are filled in to fit what you typed above. Change any of them.
              </p>
            </div>
            <div className={css.three}>
              <RaceField {...f} field="level" />
              <RaceField {...f} field="days" />
              <RaceField {...f} field="longDay" />
            </div>
          </div>
        </>
      )}
    </Step>
  );
}

export function RacePlanStep({ draft, change, save, skip }: { draft: RaceDraft & { kind: RaceKind }; change: (p: Partial<RaceDraft>) => void; save: (r: RaceEntry) => Promise<void>; skip: () => Promise<void> }) {
  const today = todayISO();
  const race = raceFrom(draft, today);
  const look = lookAt(race, today, draft);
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
  const none = [race.now?.run === 0 && "running", r.tri && race.now?.ride === 0 && "biking", r.tri && race.now?.swim === 0 && "swimming"].filter((x): x is string => !!x);
  const walk = none.includes("running") ? " Mix walking into your runs whenever you need to." : "";
  const fromZero = !none.length ? null : none.length === (r.tri ? 3 : 1) ? `You're starting from 0, so the first weeks are short and easy.${walk}` : `Your ${none.join(" and ")} ${none.length > 1 ? "start" : "starts"} from 0, so ${none.length > 1 ? "they begin" : "it begins"} short and easy.${walk}`;
  const later = look.start > today;
  const thisWeek = look.week[0].date === mondayOf(today);
  return (
    <Step title="Your plan" line={`For ${forRace(race)} on ${dayOf(race.date)}.`} read={() => () => save(race)} skip={skip} next="Use this plan">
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
                <button type="button" onClick={() => change({ kind: short.instead! })}>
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
            {(["days", "longDay", "goal"] as const).map((k) => (
              <RaceField key={k} field={k} race={fieldsOf(draft)} change={change} className={log.field} />
            ))}
          </div>
          <div>
            <h3 className={css.weekTitle}>{thisWeek ? "This week" : `Week of ${shortDay(look.week[0].date)}`}</h3>
            <ul className={css.week}>
              {look.week.map((d, i) => (
                <li key={d.date} data-rest={d.sessions.every((x) => x.sport === "rest") || undefined}>
                  <b>{DAY_NAMES[i].slice(0, 3)}</b>
                  <span>{d.sessions.map(sessionLine).join(", ") || "Before your plan starts"}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className={css.small}>See each day&apos;s training in the Calendar tab, in Set goals. You can change any day there, or add another race.</p>
        </>
      )}
    </Step>
  );
}
