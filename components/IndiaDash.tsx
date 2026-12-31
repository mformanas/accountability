/**
 * Dec 31 (his call, demo only): the home page as a KPI dashboard with Indian colors and structure. A marigold toran
 * hangs across the top; the day's score is a rangoli, one petal per goal, filled when the goal is met; each section
 * sits under a jharokha arch with a block-print band; numbers are set in an Indian display serif.
 */
import type { CSSProperties } from "react";
import type { Row } from "./GoalProgressView";
import s from "./IndiaDash.module.css";

const num = (n: number, fine = false) => (fine ? (Math.round(n * 10) / 10).toLocaleString("en-US") : Math.round(n).toLocaleString("en-US"));
type W = { now?: number; start: number; target: number };
type Open = (el: HTMLElement, d: Row) => void;

/** Section colours: saffron, peacock teal, rani pink, turmeric, with indigo ink throughout. */
const HUE = { daily: "#e2711d", cardio: "#0f7c7c", strength: "#c2185b", food: "#d99a00", weight: "#2b3a8c" };
/** His macro colours stay: protein green, carbs purple, fat yellow, calories orange. */
const MACRO: Record<string, string> = { kcal: "#e2711d", protein: "#2e8b57", carbs: "#6a4fc9", fat: "#d4a106" };

const unitOf = (d: Row) => (d.unit === "days" || d.unit === "steps" || d.unit === "reps" ? (d.unit === "days" ? "" : d.unit) : d.unit);
const met = (d: Row) => !!d.target && !d.limit && d.done >= d.target;
const over = (d: Row) => !!d.target && !!d.limit && d.done > d.target;

function Rangoli({ total, done }: { total: number; done: number }) {
  const n = Math.max(total, 1);
  const petals = Array.from({ length: n }, (_, i) => {
    const a = (360 / n) * i;
    return (
      <g key={i} transform={`rotate(${a} 60 60)`}>
        <path d="M60 10 C69 22 69 34 60 44 C51 34 51 22 60 10 Z" fill={i < done ? "#e2711d" : "#fff7e8"} stroke="#2b3a8c" strokeWidth="1.2" />
        <circle cx="60" cy="6" r="1.8" fill={i < done ? "#c2185b" : "#2b3a8c"} />
      </g>
    );
  });
  return (
    <svg className={s.rangoli} viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="57" fill="none" stroke="#d99a00" strokeWidth="1" strokeDasharray="2 4" />
      {petals}
      <circle cx="60" cy="60" r="17" fill="#fff7e8" stroke="#2b3a8c" strokeWidth="1.2" />
      <circle cx="60" cy="60" r="13" fill="none" stroke="#0f7c7c" strokeWidth="1" strokeDasharray="1.5 2.5" />
    </svg>
  );
}

function Bar({ d, color }: { d: Row; color: string }) {
  const t = d.target ?? 0;
  const pct = t ? Math.min(100, (d.done / t) * 100) : 0;
  return (
    <span className={s.bar} aria-hidden="true">
      <span className={s.fill} style={{ width: `${pct}%`, background: color }} />
    </span>
  );
}

function GoalRow({ d, color, open, week }: { d: Row; color: string; open: Open; week?: Row }) {
  const t = d.target;
  const u = unitOf(d);
  const yesno = t === 1 && d.unit === "days";
  const wk = week?.target ? Math.round((week.done / week.target) * 100) : null;
  const note = !t ? "Rest day" : yesno ? (met(d) ? "Done" : "Not yet") : over(d) ? `${num(d.done - t, d.fine)} over` : met(d) ? "Goal met" : `${num(t - d.done, d.fine)} ${d.limit ? "left" : "to go"}`;
  return (
    <button type="button" className={s.row} onClick={(e) => open(e.currentTarget, d)} data-met={met(d) || undefined}>
      <span className={s.rowTop}>
        <span className={s.label}>{d.label}</span>
        {wk !== null && <span className={s.week}>Week {wk}%</span>}
        {over(d) ? <span className={s.stamp}>Over</span> : met(d) ? <span className={s.flower} aria-label="Done">✿</span> : null}
      </span>
      {t && !yesno ? (
        <span className={s.value}>
          <b>{num(d.done, d.fine)}</b> / {num(t, d.fine)} {u} <i>· {note}</i>
        </span>
      ) : (
        <span className={s.value}>
          <i>{note}</i>
        </span>
      )}
      {t && !yesno ? <Bar d={d} color={color} /> : null}
    </button>
  );
}

function Card({ title, hue, score, children, wide }: { title: string; hue: string; score: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <section className={s.card} style={{ "--hue": hue } as CSSProperties} data-wide={wide || undefined}>
      <header className={s.arch}>
        <h2 className={s.cardTitle}>{title}</h2>
        <span className={s.score}>{score}</span>
      </header>
      <div className={s.print} aria-hidden="true" />
      <div className={s.rows}>{children}</div>
    </section>
  );
}

export function IndiaDash({ pairs, weight, open, openWeight, openRest }: { pairs: { d: Row; w: Row }[]; weight?: W; open: Open; openWeight: (el: HTMLElement) => void; openRest: (el: HTMLElement) => void }) {
  const day = pairs.map((p) => p.d);
  const set = day.filter((r) => r.target && !r.limit);
  const done = set.filter(met).length;
  const g = (gs: string[]) => pairs.filter(({ d, w }) => gs.includes(d.group) && (d.target || (d.group === "cardio" && w?.target)));
  const daily = g(["daily"]);
  const cardio = g(["cardio"]);
  const food = g(["calories", "macros"]);
  const str = g(["workouts"]);
  const dayPlan = str.filter(({ d }) => ["legs", "push", "pull"].includes(d.id));
  const reps = str.filter(({ d }) => !["legs", "push", "pull"].includes(d.id));
  const scoreOf = (rows: { d: Row }[]) => {
    const t = rows.filter(({ d }) => d.target);
    const ok = t.filter(({ d }) => (d.limit ? !over(d) : met(d))).length;
    return t.length ? `${ok}/${t.length}` : "Rest";
  };
  const cardioAvg = cardio.filter(({ w }) => w?.target).map(({ w }) => Math.min(100, (w.done / w.target!) * 100));
  const cheer = !set.length ? "" : done === set.length ? "Every goal met. Shabash!" : done * 2 >= set.length ? "More than halfway there." : "Every bit counts.";
  const gap = weight?.now !== undefined ? Math.round(Math.abs(weight.now - weight.target) * 10) / 10 : null;
  const dayName = (id: string) => (id === "legs" ? "Leg day" : id === "push" ? "Push day" : "Pull day");
  return (
    <div className={s.dash}>
      <div className={s.toran} aria-hidden="true" />
      <div className={s.hero}>
        <div className={s.scoreBox}>
          <Rangoli total={set.length} done={done} />
          <div className={s.scoreText}>
            <span className={s.big}>
              {done}
              <small>/{set.length}</small>
            </span>
            <span className={s.sub}>goals met</span>
            <span className={s.cheer}>{cheer}</span>
          </div>
        </div>
        <div className={s.kpis}>
          <Kpi hue={HUE.daily} label="Daily goals" value={scoreOf(daily)} />
          <Kpi hue={HUE.cardio} label="Cardio this week" value={cardioAvg.length ? `${Math.round(cardioAvg.reduce((a, b) => a + b, 0) / cardioAvg.length)}%` : "–"} />
          <Kpi hue={HUE.strength} label="Strength" value={scoreOf(str)} />
          <Kpi hue={HUE.food} label="Nutrition in range" value={scoreOf(food)} />
          {weight && (
            <button type="button" className={s.kpi} style={{ "--hue": HUE.weight } as CSSProperties} onClick={(e) => openWeight(e.currentTarget)}>
              <span className={s.kpiLabel}>Weight</span>
              <span className={s.kpiValue}>{weight.now !== undefined ? num(weight.now, true) : "–"}</span>
              <span className={s.kpiSub}>{gap !== null ? `goal ${num(weight.target, true)} lb · ${num(gap, true)} to go` : "no weigh-in today"}</span>
            </button>
          )}
        </div>
      </div>
      <div className={s.grid}>
        {daily.length > 0 && (
          <Card title="Daily goals" hue={HUE.daily} score={scoreOf(daily)}>
            {daily.map(({ d }) => (
              <GoalRow key={d.id} d={d} color={(d.id === "steps" && "#e2711d") || HUE.daily} open={open} />
            ))}
          </Card>
        )}
        {food.length > 0 && (
          <Card title="Nutrition" hue={HUE.food} score={scoreOf(food)}>
            {food.map(({ d }) => (
              <GoalRow key={d.id} d={d} color={MACRO[d.id] ?? HUE.food} open={open} />
            ))}
          </Card>
        )}
        {cardio.length > 0 && (
          <Card title="Cardio" hue={HUE.cardio} score={cardioAvg.length ? `${Math.round(cardioAvg.reduce((a, b) => a + b, 0) / cardioAvg.length)}%` : "–"}>
            {cardio.map(({ d, w }) => (
              <GoalRow key={d.id} d={d} week={w} color={HUE.cardio} open={open} />
            ))}
          </Card>
        )}
        {str.length > 0 && (
          <Card title="Strength" hue={HUE.strength} score={scoreOf(str)}>
            {dayPlan.length ? (
              dayPlan.map(({ d }) => (
                <button key={d.id} type="button" className={s.dayRow} data-met={d.done >= 1 || undefined} onClick={(e) => open(e.currentTarget, d)}>
                  <span className={s.label}>{dayName(d.id)}</span>
                  <i>{d.done >= 1 ? "Done ✿" : "Planned today"}</i>
                </button>
              ))
            ) : (
              <button type="button" className={s.dayRow} onClick={(e) => openRest(e.currentTarget)}>
                <span className={s.label}>Rest day</span>
                <i>No split planned</i>
              </button>
            )}
            {reps.map(({ d }) => (
              <GoalRow key={d.id} d={d} color={HUE.strength} open={open} />
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}

function Kpi({ hue, label, value }: { hue: string; label: string; value: string }) {
  return (
    <div className={s.kpi} style={{ "--hue": hue } as CSSProperties}>
      <span className={s.kpiLabel}>{label}</span>
      <span className={s.kpiValue}>{value}</span>
    </div>
  );
}
