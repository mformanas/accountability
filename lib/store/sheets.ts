import { newId as randomUUID } from "../id";
import {
  Category,
  CheckIn,
  DEFAULT_CATEGORIES,
  type HealthRows,
  Store,
  User,
  categoryName,
  countsByDefault,
  finishersFrom,
  isStepsCategory,
  WEIGHT_ITEM_NAME,
} from "./types";
import { NOTE_MAX, type FavoriteWorkout, type WorkoutItem, type WorkoutLog } from "../workouts";
import { HEALTH_WORKOUT_COLUMNS, planHealthImport } from "../healthImport";
import { healthRecords, isHealthLog, linkHealth, type HealthRecord } from "../healthLink";
import { handRows } from "../handLogs";
import type { LogEntry } from "../quickLog";
import { cleanMinutes } from "../duration";
import { bumpData } from "../changes";
import { checkScriptSignIn, googleBuiltIn, idToken, needSignIn } from "../googleAuth";
import { withBase } from "../paths";
import { readWeightCell, WEIGHT_ROW_ID, type WeightEntry } from "../weight";
import { mergeSyncedSteps, readStepsCell, STEPS_GOAL, STEPS_ROW_ID, type SyncedSteps } from "../steps";

/**
 * Google Sheets schema. One spreadsheet, six tabs, row 1 is the header.
 * Every data row carries user_id, and every query filters on it.
 * apps-script/Code.gs has the same list and creates missing tabs and headers itself.
 *
 * The categories tab also holds each person's list of people they watch on their calendar:
 * a row whose archived cell is WATCH (or UNWATCH once removed), with the watched person's
 * user_id in the name column. Those rows are never items. This avoids a new tab, which would
 * need the Apps Script redeployed.
 *
 * checkins.done holds TRUE or FALSE for a tick, or a whole number for a number item such as
 * Steps (the day's step count; above 0 counts as done). That keeps the script and columns unchanged.
 *
 * Step counts from Apple Health (the Health Sync iPhone app, see README) are kept in checkins too:
 * category_id is "steps" and the done cell holds the day's count. They mark the person's
 * steps item done when the count reaches 7,000, and the count shows beside it.
 *
 * Body weight is kept in checkins too: category_id is "weight" and the done cell holds the pounds
 * (blank once removed). The Weight item is a categories row whose id is "weight", so those rows are
 * its check-ins: a day with a weight is done. They count toward the day only if Weight is an essential.
 *
 * A removed workout log stays in workout_logs with "REMOVED " before its mode (REMOVED quick,
 * REMOVED manual), so Undo can bring it back and no column or script change is needed.
 *
 * A workout log's total time rides in its items_json cell too: a log with a time stores
 * {"items":[...],"minutes":45}; a log without one stores the plain list of items, as every older log does.
 *
 * Times: every row has created_at, and every row that can change has updated_at (UTC ISO 8601).
 * The day key (date) is unchanged; times sit beside it. Newer columns sit at the end of each tab,
 * so rows written before they existed simply have them blank. The app fills them on every write,
 * and the script (Code.gs) stamps them too, using its own clock, once redeployed. An older script
 * drops the extra cells, so writes still work before it is redeployed.
 *
 * settings holds one row per person and key (for example workout_tab = manual), so a choice follows
 * the person to any device. It is the one tab added after launch: a script deployed before it existed
 * answers "Unknown tab: settings", and the app then keeps the choice on the device only.
 */
export const SCHEMA = {
  users: ["user_id", "display_name", "created_at"],
  categories: ["id", "user_id", "name", "sort_order", "archived", "created_at", "updated_at"],
  checkins: ["user_id", "date", "category_id", "done", "updated_at", "created_at"],
  favorite_workouts: ["id", "user_id", "name", "source", "quick_id", "items_json", "archived", "created_at", "updated_at"],
  workout_logs: ["id", "user_id", "date", "name", "mode", "items_json", "created_at", "updated_at"],
  settings: ["user_id", "key", "value", "created_at", "updated_at"],
  // Apple Health, written by the Health Sync iPhone app through the script's "health" action.
  health_daily: ["user_id", "date", "metric", "value", "unit", "updated_at", "created_at"],
  health_workouts: HEALTH_WORKOUT_COLUMNS,
  health_sleep: [
    "user_id", "night", "start", "end", "in_bed_min", "asleep_min", "core_min", "deep_min", "rem_min",
    "awake_min", "source", "updated_at", "created_at",
  ],
  // Water and meals logged by hand on Log a goal (lib/quickLog.ts, lib/handLogs.ts). Added Jan 1: a script deployed
  // before it answers "Unknown tab: quick_logs", and the app then keeps those entries off the real page.
  quick_logs: ["id", "user_id", "date", "kind", "label", "detail", "health_json", "removed", "created_at", "updated_at"],
} as const;

type Tab = keyof typeof SCHEMA;
type Cell = string | number;

const nowIso = () => new Date().toISOString();

/**
 * The Sheet is reached through the Apps Script web app attached to it (apps-script/Code.gs),
 * so no Google Cloud project or key is needed. Called straight from the browser.
 */
type Caller = (body: Record<string, unknown>) => Promise<Record<string, unknown>>;

async function callScript(body: Record<string, unknown>) {
  const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
  if (!url) throw new Error("NEXT_PUBLIC_APPS_SCRIPT_URL must be set.");
  // With Google sign-in on, every call carries the person's Google ID token; the script checks it itself.
  // Sign-in counts as on only once the script is seen checking it (checkScriptSignIn), so the order of switching
  // the script and the web setting on can't lock the page out.
  if (await checkScriptSignIn()) {
    const token = await idToken();
    if (!token) {
      needSignIn();
      window.location.assign(withBase("/signin/"));
      throw new Error("Sign in with Google to continue.");
    }
    body = { ...body, idToken: token };
  }
  // Apps Script answers a POST with a redirect to the result; fetch follows it. The body is JSON,
  // but it's sent as text/plain so the browser makes a "simple" request that Apps Script accepts
  // (it can't answer the extra CORS check a JSON content type would trigger).
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(body),
    redirect: "follow",
    cache: "no-store",
  });
  const text = await res.text();
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      `The Sheet script didn't answer with data (HTTP ${res.status}). Check that the script address is the web app URL ending in /exec and that the deployment's access is "Anyone".`,
    );
  }
  if (!data.ok) {
    if (googleBuiltIn() && data.error === "Sign in again.") {
      needSignIn();
      window.location.assign(withBase("/signin/"));
      throw new Error("Sign in with Google to continue.");
    }
    throw new Error(`The Sheet script said: ${String(data.error ?? "unknown error")}`);
  }
  return data;
}

const call: Caller = callScript;

/** Who the script says the signed-in Google account is (sign-in on only). */
export async function googleWhoAmI(): Promise<{ id: string; name: string; email: string }> {
  const r = await callScript({ action: "whoami" });
  return { id: String(r.user_id ?? ""), name: String(r.name ?? ""), email: String(r.email ?? "") };
}

/** The signed-in person's private Apple Health code, made by the script the first time (sign-in on only). */
export function googleSyncCode(): Promise<{ id: string; code: string }> {
  // One request at a time for the whole page (Jan 2: the page asked twice at once; the first made the code and the
  // second, which couldn't see the new tab yet, failed). A failure clears it, so Try again asks afresh.
  if (!syncCodeAsk) {
    syncCodeAsk = askSyncCode().catch((err) => {
      syncCodeAsk = null;
      throw err;
    });
  }
  return syncCodeAsk;
}

let syncCodeAsk: Promise<{ id: string; code: string }> | null = null;

/** Asks the script, and again up to twice when it fails for a reason other than sign-in (a slow or busy script). */
async function askSyncCode(): Promise<{ id: string; code: string }> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await callScript({ action: "syncCode" });
      const out = { id: String(r.user_id ?? ""), code: String(r.code ?? "") };
      if (!out.id || !out.code) throw new Error("The Sheet script sent back no code.");
      return out;
    } catch (err) {
      const signIn = err instanceof Error && /Sign in/.test(err.message);
      if (signIn || attempt >= 2) throw err;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
}

/*
 * Reads of a tab are shared and kept. The script handles one call at a time (it locks the Sheet for each),
 * and each call takes a second or more, so a tab read once is kept for as long as the page stays open:
 * moving between pages reuses it with no new call. Any write to a tab drops its copy, before and after
 * the write, so the person's own changes show at once. Fresh data otherwise comes only when they press
 * Refresh (lib/dataRefresh.ts), which drops every copy, or reload the page.
 */
const tabReads = new Map<string, { rows: Promise<unknown[][]> }>();

function forgetTab(tab: unknown) {
  if (typeof tab === "string") tabReads.delete(tab);
  // The workout log's date reads too, so a workout logged or removed on any day shows at once (below).
  if (tab === "workout_logs") logSpans.clear();
}
/** Drops the kept copy of one tab, so its next read asks the Sheet (lib/store/healthFrom.ts, before a write). */
export const forgetSheetRead = (tab: "settings") => forgetTab(tab);

/** Every call goes through here, so writes always drop the copy of the tab they change. */
async function send(body: Record<string, unknown>) {
  if (body.action === "read") return call(body);
  forgetTab(body.tab);
  try {
    return await call(body);
  } finally {
    forgetTab(body.tab);
  }
}

function readRows(tab: Tab): Promise<unknown[][]> {
  const hit = tabReads.get(tab);
  if (hit) return hit.rows;
  const entry = {
    rows: call({ action: "read", tab }).then(({ rows }) => (rows as unknown[][]) ?? []),
  };
  tabReads.set(tab, entry);
  // A failed read isn't kept, so the next one tries again.
  entry.rows.catch(() => {
    if (tabReads.get(tab) === entry) tabReads.delete(tab);
  });
  return entry.rows;
}

type Row = { rowNumber: number; cells: string[] };

async function readTab(tab: Tab): Promise<Row[]> {
  const rows = await readRows(tab);
  const width = SCHEMA[tab].length;
  return rows.map((cells, i) => ({
    rowNumber: i + 2,
    // Pad short or blank rows so every column is a string.
    cells: Array.from({ length: width }, (_, j) => String(cells?.[j] ?? "")),
  }));
}

/** Set once the script answered that it has no quick_logs tab (deployed before it), so it isn't asked again until a refresh. */
let noQuickLogs = false;

async function quickLogRows(): Promise<Row[]> {
  if (noQuickLogs) throw new Error("Unknown tab: quick_logs");
  try {
    return await readTab("quick_logs");
  } catch (e) {
    if (/Unknown tab/i.test(String(e))) noQuickLogs = true;
    throw e;
  }
}

/** This person's hand entries (not removed), as the app keeps them. Empty when the script predates quick_logs. */
async function handEntries(userId: string): Promise<LogEntry[]> {
  try {
    const out: LogEntry[] = [];
    for (const { cells } of await quickLogRows()) {
      const [id, rowUser, date, kind, label, detail, healthJson, removed, createdAt] = cells;
      if (rowUser.toLowerCase() !== userId || bool(removed) || !id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      let health: LogEntry["health"];
      try {
        const v = JSON.parse(healthJson || "[]");
        if (Array.isArray(v))
          health = v
            .filter((h) => h && typeof h.metric === "string" && Number.isFinite(Number(h.value)))
            .map((h) => ({ metric: String(h.metric), value: Number(h.value), unit: String(h.unit ?? "") }));
      } catch {}
      out.push({ id, at: createdAt, date, kind: kind as LogEntry["kind"], label, detail, ...(health?.length ? { health } : {}) });
    }
    return out.sort((a, b) => b.at.localeCompare(a.at));
  } catch {
    return [];
  }
}

const handRow = (userId: string, e: LogEntry, removed: boolean): Cell[] => [
  e.id, userId, e.date, e.kind, e.label.slice(0, 60), e.detail.slice(0, 200), JSON.stringify(e.health ?? []), removed ? "TRUE" : "FALSE", e.at, nowIso(),
];

/*
 * Apple Health tabs grow by years once Health Sync has sent a whole history, so they aren't read whole. A page asks
 * for the dates it shows; the script (Code.gs, readAnswer_) sends only this person's rows for those dates, and what
 * has come is kept until the browser is refreshed. A later ask for older dates fetches only the days not kept yet,
 * and waits for them, so a total never comes from part of the range. A script deployed before these reads answers
 * with the whole tab (no "filtered"); that answer is kept as covering every date, which is how reads worked before.
 */
type HealthTab = "health_daily" | "health_workouts" | "health_sleep";
const HEALTH_DATE_AT: Record<HealthTab, number> = { health_daily: 1, health_workouts: 2, health_sleep: 1 };

type Span = {
  /** This person's rows kept so far, as padded cell arrays. */
  rows: string[][];
  /** The dates they cover (both ends kept); null before the first read. */
  lo: string | null;
  hi: string | null;
  /** The whole tab came (an older script): every date is covered. */
  whole: boolean;
  /** The person's oldest date in the tab, as the script reported it. */
  first: string;
};

const spans = new Map<string, Promise<Span>>();
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dayShift = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const padCells = (tab: Tab, r: unknown) => {
  const width = SCHEMA[tab].length;
  return Array.from({ length: width }, (_, j) => String((Array.isArray(r) ? r[j] : "") ?? ""));
};

/** One read of a Health tab, narrowed to this person (and dates or ids). */
/**
 * Jan 2: a person's start-over day (settings key health_from, set by lib/store/healthFrom.ts before any read). Every
 * Health row dated before it is dropped right here, so it never shows, counts, or becomes a workout log.
 */
const startDays = new Map<string, string>();
/*
 * Jan 2 (his call, a faster opening): reads go out while the start-over check is still being asked, instead of after
 * it. What comes back is held until the check has answered, so a Health row dated before the start day is still never
 * kept or shown. startChecking marks the check as asked; setStartDay, its answer, lets the held rows through. A check
 * that ends in a reload (a new start day) never answers, so nothing held is used.
 */
const startChecks = new Map<string, { asked: Promise<void>; answered: () => void }>();
export function startChecking(userId: string) {
  const id = userId.toLowerCase();
  if (startChecks.has(id)) return;
  let answered = () => {};
  const asked = new Promise<void>((done) => (answered = done));
  startChecks.set(id, { asked, answered });
}
const startKnown = (userId: string) => startChecks.get(userId.toLowerCase())?.asked ?? Promise.resolve();
export function setStartDay(userId: string, day: string | null) {
  if (day) startDays.set(userId.toLowerCase(), day);
  else startDays.delete(userId.toLowerCase());
  startChecking(userId);
  startChecks.get(userId.toLowerCase())!.answered();
}

async function healthRead(tab: HealthTab, userId: string, extra: Record<string, unknown>) {
  const [data] = await Promise.all([call({ action: "read", tab, user: userId, ...extra }), startKnown(userId)]);
  const start = startDays.get(userId) ?? "";
  const at = HEALTH_DATE_AT[tab];
  const rows = ((data.rows as unknown[][]) ?? [])
    .map((r) => padCells(tab, r))
    .filter((r) => r[0].toLowerCase() === userId && (!start || r[at].slice(0, 10) >= start));
  const first = typeof data.first === "string" ? data.first : "";
  return { rows, filtered: data.filtered === true, first: start && first && first < start ? start : first };
}

const keyOfRow = (tab: HealthTab, r: string[]) =>
  tab === "health_daily" ? `${r[1]}|${r[2]}` : tab === "health_workouts" ? r[1] : r[1];

/** The days of each Health tab asked for so far this page load, reads still on their way included. */
const askedDays = new Map<string, { lo: string; hi: string }>();

/**
 * This person's rows of a Health tab dated from..to, fetching only the days not kept yet. Jan 2: days that no read has
 * asked for go out at once, even while another read is still on its way (the dashboard asks for a week and for 60
 * days together), and the two are put together when both are back.
 */
function healthRange(tab: HealthTab, userId: string, from: string, to: string): Promise<string[][]> {
  const key = `${tab}|${userId}`;
  const at = HEALTH_DATE_AT[tab];
  const within = (span: Span) => span.rows.filter((r) => r[at].slice(0, 10) >= from && r[at].slice(0, 10) <= to);
  const before = spans.get(key) ?? Promise.resolve<Span>({ rows: [], lo: null, hi: null, whole: false, first: "" });
  const had = askedDays.get(key);
  const asks: [string, string][] = !had
    ? [[from, to]]
    : [
        ...(from < had.lo ? [[from, dayShift(had.lo, -1)] as [string, string]] : []),
        ...(to > had.hi ? [[dayShift(had.hi, 1), to] as [string, string]] : []),
      ];
  if (!asks.length) return before.then(within);
  askedDays.set(key, { lo: had && had.lo < from ? had.lo : from, hi: had && had.hi > to ? had.hi : to });
  const reads = Promise.all(asks.map(([f, t]) => healthRead(tab, userId, { from: f, to: t })));
  const next = Promise.all([before, reads]).then(([span, got]): Span => {
    if (span.whole) return span;
    if (got.some((g) => !g.filtered)) {
      const all = got.find((g) => !g.filtered)!;
      return { rows: all.rows, lo: null, hi: null, whole: true, first: "" };
    }
    const byKey = new Map(span.rows.map((r) => [keyOfRow(tab, r), r]));
    for (const g of got) for (const r of g.rows) byKey.set(keyOfRow(tab, r), r);
    return {
      rows: [...byKey.values()],
      lo: span.lo === null || from < span.lo ? from : span.lo,
      hi: span.hi === null || to > span.hi ? to : span.hi,
      whole: false,
      first: got.find((g) => g.first)?.first ?? span.first,
    };
  });
  spans.set(key, next);
  // A failed read isn't kept: the next ask starts again from nothing, so it never waits on a failed one.
  next.catch(() => {
    if (spans.get(key) === next) {
      spans.delete(key);
      askedDays.delete(key);
    }
  });
  return next.then(within);
}

/** The person's oldest date in a Health tab, without reading the tab whole (a one-day read reports it). */
async function healthFirst(tab: HealthTab, userId: string): Promise<string> {
  const key = `${tab}|${userId}`;
  let span = spans.has(key) ? await spans.get(key)! : null;
  if (!span || (!span.whole && !span.first)) {
    const today = new Date().toISOString().slice(0, 10);
    await healthRange(tab, userId, today, today);
    span = await spans.get(key)!;
  }
  if (span.first) return span.first;
  const at = HEALTH_DATE_AT[tab];
  return span.rows.reduce((m, r) => {
    const d = r[at].slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(d) && (!m || d < m) ? d : m;
  }, "");
}

/*
 * Jan 2 (his call, "it will load only 1 year data at time"): the workout log is read by dates too, once the script
 * narrows workout_logs (docs/NARROW-READS.md). A read asks for this person's logs dated from..to; what has come is
 * kept, and an older period fetches only the days not kept yet. A script that doesn't narrow this tab answers with
 * the whole tab, which is then kept as covering every date, as before. Any write to the tab drops what is kept.
 */
type LogSpan = { rows: string[][]; lo: string | null; hi: string | null; whole: boolean; first: string };
const logSpans = new Map<string, Promise<LogSpan>>();

function logRange(userId: string, from: string, to: string): Promise<{ rows: string[][]; whole: boolean; first: string }> {
  // The whole tab already read this page load (a write's check, or the import with a script that has no healthNew)
  // is used as it is, so the tab is never read twice.
  const kept = tabReads.get("workout_logs");
  const start = kept
    ? kept.rows.then((rows): LogSpan => ({ rows: rows.map((r) => padCells("workout_logs", r)).filter((r) => r[1].toLowerCase() === userId), lo: null, hi: null, whole: true, first: "" }))
    : null;
  const before = logSpans.get(userId) ?? start ?? Promise.resolve<LogSpan>({ rows: [], lo: null, hi: null, whole: false, first: "" });
  const next = before.then(async (span) => {
    if (span.whole || (span.lo !== null && span.hi !== null && from >= span.lo && to <= span.hi)) return span;
    const asks: [string, string][] =
      span.lo === null || span.hi === null
        ? [[from, to]]
        : [...(from < span.lo ? [[from, dayShift(span.lo, -1)] as [string, string]] : []), ...(to > span.hi ? [[dayShift(span.hi, 1), to] as [string, string]] : [])];
    const got = await Promise.all(
      asks.map(async ([f, t]) => {
        const data = await call({ action: "read", tab: "workout_logs", user: userId, from: f, to: t });
        const raw = (data.rows as unknown[][]) ?? [];
        const rows = raw.map((r) => padCells("workout_logs", r)).filter((r) => r[1].toLowerCase() === userId);
        return { raw, rows, filtered: data.filtered === true, first: typeof data.first === "string" ? data.first : "" };
      }),
    );
    const all = got.find((g) => !g.filtered);
    if (all) {
      // A script that doesn't narrow this tab sent all of it: keep it as the tab's read too, for the checks that read it.
      tabReads.set("workout_logs", { rows: Promise.resolve(all.raw) });
      return { rows: all.rows, lo: null, hi: null, whole: true, first: "" };
    }
    const byId = new Map(span.rows.map((r) => [r[0], r]));
    for (const g of got) for (const r of g.rows) byId.set(r[0], r);
    return {
      rows: [...byId.values()],
      lo: span.lo === null || from < span.lo ? from : span.lo,
      hi: span.hi === null || to > span.hi ? to : span.hi,
      whole: false,
      first: got.find((g) => g.first)?.first ?? span.first,
    };
  });
  logSpans.set(userId, next);
  next.catch(() => {
    if (logSpans.get(userId) === next) logSpans.set(userId, before);
  });
  return next.then((span) => ({
    rows: span.whole ? span.rows : span.rows.filter((r) => r[2] >= from && r[2] <= to),
    whole: span.whole,
    first: span.first,
  }));
}

/** Apple Health workouts without their details for a period (to pick which to pair), kept until a refresh. */
const liteReads = new Map<string, Promise<string[][]>>();
function healthLiteIn(userId: string, from: string, to: string): Promise<string[][]> {
  const key = `${userId}|${from}|${to}`;
  let p = liteReads.get(key);
  if (!p) {
    p = healthRead("health_workouts", userId, { from, to, omit: ["details_json"] }).then(({ rows }) => rows.filter((r) => r[2].slice(0, 10) >= from && r[2].slice(0, 10) <= to));
    p.catch(() => liteReads.delete(key));
    liteReads.set(key, p);
  }
  return p;
}

/** Full health_workouts rows by id, fetching only those not kept yet. */
const fullById = new Map<string, Map<string, string[]>>();

/** A short period's Apple Health workouts with their details, kept by id too, so pairing needs no second call. */
const fullReads = new Map<string, Promise<string[][]>>();
function healthFullIn(userId: string, from: string, to: string): Promise<string[][]> {
  const key = `${userId}|${from}|${to}`;
  let p = fullReads.get(key);
  if (!p) {
    p = healthRead("health_workouts", userId, { from, to }).then(({ rows }) => {
      const kept = fullById.get(userId) ?? new Map<string, string[]>();
      fullById.set(userId, kept);
      for (const r of rows) kept.set(r[1], r);
      return rows.filter((r) => r[2].slice(0, 10) >= from && r[2].slice(0, 10) <= to);
    });
    p.catch(() => fullReads.delete(key));
    fullReads.set(key, p);
  }
  return p;
}
async function healthFullByIds(userId: string, ids: string[]): Promise<string[][]> {
  const kept = fullById.get(userId) ?? new Map<string, string[]>();
  fullById.set(userId, kept);
  const missing = [...new Set(ids)].filter((id) => !kept.has(id));
  for (let i = 0; i < missing.length; i += 300) {
    const { rows } = await healthRead("health_workouts", userId, { ids: missing.slice(i, i + 300) });
    for (const r of rows) kept.set(r[1], r);
  }
  return [...new Set(ids)].map((id) => kept.get(id)).filter((r): r is string[] => !!r);
}

/*
 * Apple Health workouts carry a long details cell (zones, splits, laps, route…), which made up most of the
 * health_workouts read. The app reads the tab once without it ("lite": ids, dates, times and totals), then the full
 * rows only for the workouts it uses: ones not yet in the workout log (to add them), ones on a day with a workout
 * typed in the app or linked to one by hand (to pair them, see healthLink.ts), and a day opened to pick a link.
 * Pairing only ever looks at those, so the result is the same as reading every row. With an older script the lite
 * read answers with every full row, which is then used for everything, as before.
 */
type WorkoutRows = { lite: string[][]; whole: boolean; full: Map<string, string[]> };
const workoutRows = new Map<string, Promise<WorkoutRows>>();

function healthWorkoutLite(userId: string): Promise<WorkoutRows> {
  const hit = workoutRows.get(userId);
  if (hit) return hit;
  const p = healthRead("health_workouts", userId, { omit: ["details_json"] }).then(({ rows, filtered }) => {
    // An older script sent every full row: keep them for date reads of the tab too, so it isn't read twice.
    const key = `health_workouts|${userId}`;
    if (!filtered && !spans.has(key)) {
      spans.set(key, Promise.resolve({ rows, lo: null, hi: null, whole: true, first: "" }));
      askedDays.set(key, { lo: "0000-01-01", hi: "9999-12-31" });
    }
    return { lite: rows, whole: !filtered, full: filtered ? new Map<string, string[]>() : new Map(rows.map((r) => [r[1], r])) };
  });
  workoutRows.set(userId, p);
  p.catch(() => {
    if (workoutRows.get(userId) === p) workoutRows.delete(userId);
  });
  return p;
}

/** Full health_workouts rows for the workouts that pass `want` (by their lite row), fetching only those not kept. */
async function healthWorkoutsFull(userId: string, want: (lite: string[]) => boolean): Promise<string[][]> {
  const w = await healthWorkoutLite(userId);
  const ids = w.lite.filter(want).map((r) => r[1]);
  const missing = ids.filter((id) => !w.full.has(id));
  for (let i = 0; i < missing.length; i += 300) {
    const { rows } = await healthRead("health_workouts", userId, { ids: missing.slice(i, i + 300) });
    for (const r of rows) w.full.set(r[1], r);
  }
  return ids.map((id) => w.full.get(id)).filter((r): r is string[] => !!r);
}

async function appendRows(tab: Tab, rows: Cell[][]) {
  await send({ action: "append", tab, rows: rows.map((r) => r.map(String)) });
}

/**
 * Saves a changed row of this person's (categories, favorite_workouts, workout_logs). The script finds the row by its
 * id and user_id at write time, under its lock, rather than by a row number read earlier. A row number
 * can point at someone else's row by then (rows deleted in the Sheet, or another write in between),
 * so one person's edit could overwrite another person's item. Matching on id + user_id can't.
 */
async function saveOwnRow(tab: "categories" | "favorite_workouts" | "workout_logs", row: Cell[]) {
  await upsertRow(tab, [0, 1], row);
}

/** Replaces the row whose key columns match, or adds it, in one locked step on the script's side. */
async function upsertRow(tab: Tab, keyColumns: number[], row: Cell[]) {
  await send({ action: "upsert", tab, keyColumns, values: row.map(String) });
}

const bool = (v: string) => v.toUpperCase() === "TRUE";

/**
 * Daily step totals from health_daily (Health Sync), by date. Empty when the tab doesn't exist yet or the script
 * predates it, so steps still come from checkins alone.
 */
async function healthSteps(userId: string, from: string, to: string): Promise<Map<string, SyncedSteps>> {
  const out = new Map<string, SyncedSteps>();
  try {
    for (const cells of await healthRange("health_daily", userId, from, to)) {
      const [, date, metric, value, , updatedAt] = cells;
      if (metric !== "steps") continue;
      const steps = readStepsCell(value);
      if (steps !== null) out.set(date, { steps, updatedAt });
    }
  } catch {}
  return out;
}

/*
 * Apple Health workouts (health_workouts, from the Health Sync iPhone app) become workout logs (see healthImport.ts):
 * once per page load per person. Jan 2 (his call, a faster opening): the check runs beside the page, not in front
 * of it. It starts with the first read of the logs, waits for the start-over check (so nothing from before the start
 * day is ever added), and when it added something, the open page adds up again (lib/changes.ts), keeping what it
 * shows until the new numbers are in. Two tabs of the same browser take turns, so the second finds nothing left to
 * add; the log ids are fixed by the Apple Health id anyway, so a row can only ever be saved once. A failed check
 * changes nothing on the page and is tried again on the next page load.
 * A script deployed before the Health tabs existed answers "Unknown tab"; the logs then load as before.
 */
const healthChecks = new Map<string, Promise<void>>();

/** Runs `job` while holding this browser's lock for the import, so two tabs never import at the same time. */
async function oneTabAtATime(userId: string, job: () => Promise<boolean>): Promise<boolean> {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  if (!locks) return job();
  return (await locks.request(`accountability:health-import:${userId}`, job)) as unknown as boolean;
}

function importHealthWorkouts(userId: string): Promise<void> {
  const last = healthChecks.get(userId);
  if (last) return last;
  const run = (async () => {
    await startKnown(userId);
    const added = await oneTabAtATime(userId, async () => {
      const rowsOf = (rows: unknown[][]) => rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "")) : []));
      // A script with healthNew (docs/NARROW-READS.md) sends only the Apple Health workouts not in the log yet, so
      // nothing else is read. Without it, every Apple Health workout is compared with the log, as before.
      const viaNew = await importNew(userId, rowsOf);
      if (viaNew !== null) return viaNew;
      const { lite } = await healthWorkoutLite(userId);
      if (!lite.length) return false;
      // Every log, through the same read the pages use (a script that doesn't narrow the tab sends it whole once).
      const [logs, cats] = await Promise.all([logRange(userId, "0000-01-01", "9999-12-31"), readRows("categories")]);
      // Only the Health workouts not in the log yet need their full row (planHealthImport skips the rest anyway).
      const logged = new Set(logs.rows.map((r) => r[0]));
      const healthRows = await healthWorkoutsFull(userId, (r) => !logged.has(`health-${r[1]}`));
      if (!healthRows.length) return false;
      const { writes } = planHealthImport({ healthRows, logRows: logs.rows, categoryRows: rowsOf(cats), userId });
      await saveWrites(writes);
      return writes.length > 0;
    });
    if (added) bumpData();
  })().catch(() => {});
  healthChecks.set(userId, run);
  return run;
}

/** The import through the script's healthNew: whether it added anything, or null when the script doesn't have it. */
async function importNew(userId: string, rowsOf: (rows: unknown[][]) => string[][]): Promise<boolean | null> {
  let cats: string[][] | null = null;
  let added = false;
  const start = startDays.get(userId) ?? "";
  // At most 300 come per answer; after a big history send, a few rounds bring the rest in.
  for (let round = 0; round < 20; round++) {
    let data: Record<string, unknown>;
    try {
      data = await call({ action: "healthNew", tab: "health_workouts", user: userId });
    } catch (e) {
      if (/Unknown (action|tab)/i.test(String(e))) return null;
      throw e;
    }
    const sent = rowsOf((data.rows as unknown[][]) ?? []).map((r) => padCells("health_workouts", r));
    // Workouts from before the start-over day are never added (healthNew keeps sending them, as they have no log).
    const rows = sent.filter((r) => !start || r[HEALTH_DATE_AT.health_workouts].slice(0, 10) >= start);
    if (rows.length) {
      cats ??= rowsOf(await readRows("categories"));
      const { writes } = planHealthImport({ healthRows: rows, logRows: [], categoryRows: cats, userId });
      await saveWrites(writes);
      added ||= writes.length > 0;
    }
    // Rows from before the start day come back every time (they never get a log), so a round with none left stops.
    if (data.more !== true || !rows.length) return added;
  }
  return added;
}

/**
 * Saves the import's upserts: one upsertMany call per tab (a year of workouts takes a few seconds). A script
 * deployed before upsertMany existed gets them one at a time instead, without holding up the page.
 */
async function saveWrites(writes: { action: "upsert"; tab: string; keyColumns: number[]; values: string[] }[]) {
  const groups = new Map<string, { tab: string; keyColumns: number[]; rows: string[][] }>();
  for (const w of writes) {
    const k = `${w.tab}|${w.keyColumns.join(",")}`;
    if (!groups.has(k)) groups.set(k, { tab: w.tab, keyColumns: w.keyColumns, rows: [] });
    groups.get(k)!.rows.push(w.values);
  }
  try {
    for (const g of groups.values())
      for (let i = 0; i < g.rows.length; i += 1000)
        await send({ action: "upsertMany", tab: g.tab, keyColumns: g.keyColumns, rows: g.rows.slice(i, i + 1000) });
  } catch (e) {
    if (!/Unknown action/i.test(String(e))) throw e;
    void (async () => {
      for (const w of writes) await send(w);
    })().catch(() => {});
  }
}

/**
 * This person's logs, newest first, each typed workout joined with the Apple Health workouts recorded at the same
 * time (healthLink.ts), plus the Health workouts themselves. Without the Health tab, the logs come back as they are.
 */
async function linkedLogs(userId: string, alsoDate?: string, period?: [string, string]): Promise<{ logs: WorkoutLog[]; records: HealthRecord[]; owner: Map<string, string> }> {
  void importHealthWorkouts(userId);
  // With a period, only that period's logs are read (and paired), so a page reads a year, not every workout. The
  // period's Apple Health workouts are asked for at the same time: whole rows for a month or less (the dashboard's
  // week, a calendar month), rows without details for longer, with the full rows then fetched for the days paired.
  const short = !!period && dayShift(period[0], 31) >= period[1];
  const [ranged, periodHealth] = await Promise.all([
    period ? logRange(userId, period[0], period[1]) : null,
    period ? (short ? healthFullIn(userId, period[0], period[1]) : healthLiteIn(userId, period[0], period[1])).catch(() => null) : null,
  ]);
  const cells = ranged ? ranged.rows : (await readTab("workout_logs")).map((r) => r.cells);
  const input = cells
    .filter((cells) => cells[1].toLowerCase() === userId && !isRemovedLog(cells[4]))
    .map(([id, , date, name, mode, itemsJson, createdAt, updatedAt]) => ({
      log: {
        id,
        date,
        name,
        mode: mode === "quick" ? ("quick" as const) : ("manual" as const),
        ...readLogCell(itemsJson),
        createdAt,
      } as WorkoutLog,
      updatedAt,
    }))
    .sort((a, b) => (b.log.date + b.log.createdAt).localeCompare(a.log.date + a.log.createdAt));
  let records: HealthRecord[] = [];
  try {
    // Pairing looks only at Health workouts on a day with a typed workout, or linked to one by hand.
    const typed = input.filter(({ log }) => !isHealthLog(log)).map(({ log }) => log);
    const days = new Set(typed.map((l) => l.date));
    if (alsoDate) days.add(alsoDate);
    const linkedIds = new Set(typed.flatMap((l) => l.healthLinks ?? []));
    // A period pairs from that period's Apple Health workouts (and any linked by hand), never every one.
    let rows: string[][];
    if (period && ranged && !ranged.whole && periodHealth) {
      const onDays = periodHealth.filter((r) => days.has(r[2].slice(0, 10))).map((r) => r[1]);
      // Whole rows already in hand need no second call; only hand links outside them are fetched by id.
      rows = await healthFullByIds(userId, [...onDays, ...linkedIds]);
    } else rows = await healthWorkoutsFull(userId, (r) => days.has(r[2].slice(0, 10)) || linkedIds.has(r[1]));
    records = healthRecords(rows, userId);
  } catch {}
  if (!records.length) return { logs: input.map((i) => i.log), records, owner: new Map() };
  return { ...linkHealth(input, records), records };
}

const REMOVED = "REMOVED ";
const isRemovedLog = (mode: string) => mode.toUpperCase().startsWith(REMOVED);
const logRow = (userId: string, l: WorkoutLog, updatedAt: string): Cell[] => [
  l.id, userId, l.date, l.name, l.mode, logCell(l.items, l.minutes, l), l.createdAt, updatedAt,
];

type LogMeta = { open?: boolean; startedAt?: string; reopenedAt?: string; loose?: boolean; healthLinks?: string[]; healthOff?: string[]; note?: string };

/** A workout's quick note as kept in its items_json cell (trimmed, at most NOTE_MAX characters, none when empty). */
const noteOf = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, NOTE_MAX) : undefined);

const idList = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length > 0))] : [];

/**
 * A log's items_json cell: the plain list of items, or, when the log has a total time or is a workout logged
 * one exercise at a time, {"items":[...],"minutes":45,"open":true,"startedAt":"..."} (only the parts it has).
 * Exercises logged outside a workout are {"items":[...],"loose":true}. Apple Health workouts linked or unlinked by
 * hand ride along as "healthLinks" and "healthOff" (lists of Health workout ids, see healthLink.ts).
 */
const logCell = (items: WorkoutItem[], minutes?: number, meta: LogMeta = {}) => {
  const m = cleanMinutes(minutes);
  const links = idList(meta.healthLinks);
  const off = idList(meta.healthOff);
  const note = noteOf(meta.note);
  if (!m && !meta.open && !meta.startedAt && !meta.loose && !links.length && !off.length && !note) return JSON.stringify(items);
  // reopenedAt only means something while the workout is open again.
  const reopenedAt = meta.open ? meta.reopenedAt : undefined;
  return JSON.stringify({
    items,
    ...(m ? { minutes: m } : {}),
    ...(meta.open ? { open: true } : {}),
    ...(meta.startedAt ? { startedAt: meta.startedAt } : {}),
    ...(reopenedAt ? { reopenedAt } : {}),
    ...(meta.loose ? { loose: true } : {}),
    ...(links.length ? { healthLinks: links } : {}),
    ...(off.length ? { healthOff: off } : {}),
    ...(note ? { note } : {}),
  });
};

/** Reads a log's items_json cell, old (a plain list) or new (items with total time and the rest). */
function readLogCell(s: string): { items: WorkoutItem[]; minutes?: number } & LogMeta {
  try {
    const v = JSON.parse(s);
    if (Array.isArray(v)) return { items: v };
    if (v && typeof v === "object" && Array.isArray(v.items)) {
      const minutes = cleanMinutes(v.minutes);
      return {
        items: v.items,
        ...(minutes ? { minutes } : {}),
        ...(v.open === true ? { open: true } : {}),
        ...(typeof v.startedAt === "string" && v.startedAt ? { startedAt: v.startedAt } : {}),
        ...(v.open === true && typeof v.reopenedAt === "string" && v.reopenedAt ? { reopenedAt: v.reopenedAt } : {}),
        ...(v.loose === true ? { loose: true } : {}),
        ...(idList(v.healthLinks).length ? { healthLinks: idList(v.healthLinks) } : {}),
        ...(idList(v.healthOff).length ? { healthOff: idList(v.healthOff) } : {}),
        ...(noteOf(v.note) ? { note: noteOf(v.note) } : {}),
      };
    }
  } catch {}
  return { items: [] };
}

/** A done cell is TRUE/FALSE for a tick, or a whole number for a number item like Steps. */
function readDone(v: string): { done: boolean; value?: number } {
  const t = v.trim();
  if (/^\d+$/.test(t)) {
    const value = Number(t);
    return { done: value > 0, value };
  }
  return { done: bool(t) };
}

type CategoryRow = Category & { userId: string; archived: boolean; rowNumber: number };

/**
 * The categories "archived" cell also says whether the item counts toward the day:
 * TRUE = removed, COUNTS = counts, NO = doesn't count. Older rows say FALSE or are blank;
 * those count only if they are Workout, Protein or steps.
 */
const statusCell = (archived: boolean, counts: boolean) => (archived ? "TRUE" : counts ? "COUNTS" : "NO");
function readCounts(cell: string, name: string) {
  const v = cell.trim().toUpperCase();
  if (v === "COUNTS") return true;
  if (v === "NO") return false;
  return countsByDefault(name);
}

const WATCH = "WATCH";
const UNWATCH = "UNWATCH";
const isWatchRow = ({ cells }: Row) => {
  const v = (cells[4] ?? "").trim().toUpperCase();
  return v === WATCH || v === UNWATCH;
};

function toCategory({ rowNumber, cells }: Row): CategoryRow {
  const [id, userId, name, sortOrder, archived, createdAt] = cells;
  return {
    rowNumber,
    id,
    userId: userId.toLowerCase(),
    name: categoryName(name),
    sortOrder: Number(sortOrder) || 0,
    archived: bool(archived ?? ""),
    counts: readCounts(archived ?? "", name),
    createdAt: createdAt ?? "",
  };
}

const publicCategory = ({ id, name, sortOrder, counts, createdAt }: CategoryRow): Category => ({
  id,
  name,
  sortOrder,
  counts,
  createdAt,
});

const itemRows = (rows: Row[]) => rows.filter((r) => !isWatchRow(r)).map(toCategory);

async function userCategories(userId: string) {
  return itemRows(await readTab("categories")).filter((c) => c.userId === userId);
}

/** This person's watch rows, newest state per watched person. */
async function watchRows(userId: string) {
  return (await readTab("categories"))
    .filter((r) => isWatchRow(r) && r.cells[1].toLowerCase() === userId)
    .map(({ cells: [id, , otherId, , status, createdAt] }) => ({
      id,
      otherId: otherId.toLowerCase(),
      active: status.trim().toUpperCase() === WATCH,
      createdAt,
    }));
}

const toUser = ({ cells: [id, name, createdAt] }: Row): User => ({
  id: id.toLowerCase(),
  name,
  createdAt,
});

async function findUserRow(id: string) {
  return (await readTab("users")).find((r) => r.cells[0].toLowerCase() === id);
}

export const sheetsStore: Store = {
  async getUser(id) {
    const row = await findUserRow(id);
    return row ? toUser(row) : null;
  },

  async createUser(id, name) {
    const now = new Date().toISOString();
    await appendRows("users", [[id, name, now]]);
    await appendRows(
      "categories",
      DEFAULT_CATEGORIES.map((n, i) => [randomUUID(), id, n, i, statusCell(false, countsByDefault(n)), now, now]),
    );
    return { id, name, createdAt: now };
  },

  async setUserName(id, name) {
    const row = await findUserRow(id);
    await upsertRow("users", [0], [id, name, row?.cells[2] || nowIso()]);
  },

  async listCategories(userId) {
    return (await userCategories(userId))
      .filter((c) => !c.archived)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(publicCategory);
  },

  async getCategory(userId, id) {
    const c = (await userCategories(userId)).find((x) => x.id === id && !x.archived);
    return c ? publicCategory(c) : null;
  },

  async addCategory(userId, name, counts) {
    const mine = await userCategories(userId);
    const c: Category = {
      id: randomUUID(),
      name,
      sortOrder: mine.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0),
      counts,
      createdAt: new Date().toISOString(),
    };
    await appendRows("categories", [[c.id, userId, c.name, c.sortOrder, statusCell(false, counts), c.createdAt, c.createdAt]]);
    return c;
  },

  async removeCategory(userId, id) {
    // Soft delete: the row is kept (archived = TRUE) so past check-ins still make sense.
    const c = (await userCategories(userId)).find((x) => x.id === id && !x.archived);
    if (!c) return false;
    await saveOwnRow("categories", [
      c.id,
      userId,
      c.name,
      c.sortOrder,
      "TRUE",
      c.createdAt,
      nowIso(),
    ]);
    return true;
  },

  async setCategoryCounts(userId, id, counts) {
    const c = (await userCategories(userId)).find((x) => x.id === id && !x.archived);
    if (!c) return false;
    await saveOwnRow("categories", [
      c.id,
      userId,
      c.name,
      c.sortOrder,
      statusCell(false, counts),
      c.createdAt,
      nowIso(),
    ]);
    return true;
  },

  async listCheckIns(userId, from, to) {
    const [rows, mine, health] = await Promise.all([readTab("checkins"), userCategories(userId), healthSteps(userId, from, to)]);
    const list: CheckIn[] = [];
    // Steps from Health Sync's health_daily tab first (it holds the full history), then the checkins rows
    // (the last week, also sent by Health Sync, or older Shortcut rows) on top.
    const synced = new Map<string, SyncedSteps>(health);
    for (const { cells } of rows) {
      const [rowUser, date, categoryId, done, updatedAt] = cells;
      if (rowUser.toLowerCase() !== userId || date < from || date > to || categoryId === WEIGHT_ROW_ID) continue;
      if (categoryId === STEPS_ROW_ID) {
        const steps = readStepsCell(done);
        if (steps !== null) synced.set(date, { steps, updatedAt });
        continue;
      }
      list.push({ date, categoryId, ...readDone(done), updatedAt });
    }
    const stepsItem = mine.find((c) => !c.archived && isStepsCategory(c.name));
    return mergeSyncedSteps(list, synced, stepsItem?.id);
  },

  async listHealthSteps(userId, from, to) {
    const byDate = await healthSteps(userId, from, to);
    for (const { cells } of await readTab("checkins")) {
      const [rowUser, date, categoryId, cell, updatedAt] = cells;
      if (categoryId !== STEPS_ROW_ID || rowUser.toLowerCase() !== userId || date < from || date > to) continue;
      const steps = readStepsCell(cell);
      if (steps !== null) byDate.set(date, { steps, updatedAt });
    }
    return [...byDate].map(([date, s]) => ({ date, ...s })).sort((a, b) => a.date.localeCompare(b.date));
  },

  async listHealthRows(userId, from, to) {
    const read = async (tab: HealthTab) => {
      try {
        const cols = SCHEMA[tab] as readonly string[];
        return (await healthRange(tab, userId, from, to)).map((cells) => Object.fromEntries(cols.slice(1).map((c, i) => [c, cells[i + 1]])));
      } catch {
        return [];
      }
    };
    const [daily, workouts, sleep, hand] = await Promise.all([read("health_daily"), read("health_workouts"), read("health_sleep"), handEntries(userId)]);
    // Water and meals typed on Log a goal add to the day, a meal matched with an Apple Health meal once (handLogs.ts).
    return { daily: [...daily, ...handRows(hand, daily, from, to)], workouts, sleep };
  },

  async listHealthDaily(userId, from, to) {
    let daily: HealthRows["daily"] = [];
    let hand: Promise<LogEntry[]> | null = null;
    try {
      const cols = SCHEMA.health_daily as readonly string[];
      // The hand-logged entries are asked for at the same time, not after.
      hand = handEntries(userId);
      daily = (await healthRange("health_daily", userId, from, to)).map((cells) => Object.fromEntries(cols.slice(1).map((c, i) => [c, cells[i + 1]])));
    } catch {}
    return [...daily, ...handRows(await (hand ?? handEntries(userId)), daily, from, to)];
  },

  async firstTypedDate(userId) {
    const ok = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
    let first = "";
    const see = (d: string) => {
      if (ok(d) && (!first || d < first)) first = d;
    };
    for (const { cells } of await readTab("checkins")) if (cells[0].toLowerCase() === userId) see(cells[1]);
    // A one-day read of the workout log reports the person's oldest log date (a script that doesn't narrow the tab
    // sends it whole, and the oldest is found in it).
    const today = localToday();
    const logs = await logRange(userId, today, today);
    if (logs.first) see(logs.first);
    for (const r of logs.rows) if (!isRemovedLog(r[4])) see(r[2]);
    for (const e of await handEntries(userId)) see(e.date);
    return first || null;
  },

  async listHandLogs(userId, from, to) {
    return (await handEntries(userId)).filter((e) => e.date >= from && e.date <= to);
  },

  async canSaveHandLogs() {
    try {
      await quickLogRows();
      return true;
    } catch {
      return false;
    }
  },

  async saveHandLog(userId, e) {
    await upsertRow("quick_logs", [0, 1], handRow(userId, e, false));
  },

  async removeHandLog(userId, id) {
    const e = (await handEntries(userId)).find((x) => x.id === id);
    if (e) await upsertRow("quick_logs", [0, 1], handRow(userId, e, true));
  },

  async firstHealthDate(userId) {
    const dates = await Promise.all(
      (["health_daily", "health_workouts", "health_sleep"] as const).map((t) => healthFirst(t, userId).catch(() => "")),
    );
    return dates.filter(Boolean).sort()[0] ?? null;
  },

  async listWeights(userId, from, to) {
    const out: WeightEntry[] = [];
    for (const { cells } of await readTab("checkins")) {
      const [rowUser, date, categoryId, cell, updatedAt] = cells;
      if (categoryId !== WEIGHT_ROW_ID || rowUser.toLowerCase() !== userId || date < from || date > to) continue;
      const lb = readWeightCell(cell);
      if (lb !== null) out.push({ date, lb, updatedAt });
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  },

  async hasOwnData(userId) {
    // A person always has a row here, so without it this isn't an answer about them.
    if (!(await findUserRow(userId))) throw new Error("This person isn't in the Sheet.");
    const own = (r: Row, col: number) => r.cells[col].toLowerCase() === userId;
    const typed = quickLogRows().catch((e) => {
      // A script from before quick_logs has none to read. Anything else is a failed read.
      if (/Unknown tab/i.test(String(e))) return [];
      throw e;
    });
    const [checkins, logs, favorites, quick, cats] = await Promise.all([readTab("checkins"), readTab("workout_logs"), readTab("favorite_workouts"), typed, readTab("categories")]);
    const myLogs = logs.filter((r) => own(r, 1));
    // Importing a workout from Apple Health also ticks Workout that day (lib/healthImport.ts).
    const imported = new Set(myLogs.filter((r) => isHealthLog({ id: r.cells[0] })).map((r) => r.cells[2]));
    const workout = new Set(cats.filter((r) => own(r, 1) && /^workout$/i.test(r.cells[2].trim())).map((r) => r.cells[0]));
    return (
      checkins.some((r) => own(r, 0) && r.cells[2] !== STEPS_ROW_ID && !/^(false|0)?$/i.test(r.cells[3].trim()) && !(workout.has(r.cells[2]) && imported.has(r.cells[1]))) ||
      myLogs.some((r) => !isRemovedLog(r.cells[4]) && !isHealthLog({ id: r.cells[0] })) ||
      favorites.some((r) => own(r, 1) && !bool(r.cells[6])) ||
      quick.some((r) => own(r, 1) && !bool(r.cells[7]))
    );
  },

  async setWeight(userId, date, lb) {
    // The last cell is created_at. For a day that already has a row, the script keeps that row's
    // created_at (blank on rows older than the column), so only a new row takes this time.
    const updatedAt = nowIso();
    await upsertRow("checkins", [0, 1, 2], [userId, date, WEIGHT_ROW_ID, lb === null ? "" : lb.toFixed(1), updatedAt, updatedAt]);
    return lb === null ? null : { date, lb, updatedAt };
  },

  async setCheckIn(userId, date, categoryId, done, value) {
    const updatedAt = nowIso();
    const hasValue = typeof value === "number";
    const cell = hasValue ? String(value) : done ? "TRUE" : "FALSE";
    await upsertRow("checkins", [0, 1, 2], [userId, date, categoryId, cell, updatedAt, updatedAt]);
    const checkIn: CheckIn = { date, categoryId, done: hasValue ? value > 0 : done, updatedAt };
    if (hasValue) checkIn.value = value;
    return checkIn;
  },

  async ensureCategory(userId, name) {
    const mine = await userCategories(userId);
    if (mine.some((c) => c.name.toLowerCase() === categoryName(name).toLowerCase())) return;
    await appendRows("categories", [
      [
        randomUUID(),
        userId,
        name,
        mine.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0),
        statusCell(false, countsByDefault(name)),
        nowIso(),
        nowIso(),
      ],
    ]);
  },

  async ensureWeightItem(userId) {
    // Any Weight row, even a removed one, means the person already has (or chose to remove) it.
    const mine = await userCategories(userId);
    if (mine.some((c) => c.id === WEIGHT_ROW_ID)) return;
    const now = nowIso();
    await saveOwnRow("categories", [
      WEIGHT_ROW_ID,
      userId,
      WEIGHT_ITEM_NAME,
      mine.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0),
      statusCell(false, false),
      now,
      now,
    ]);
  },

  async restoreWeightItem(userId, counts) {
    const mine = await userCategories(userId);
    const old = mine.find((c) => c.id === WEIGHT_ROW_ID);
    const now = nowIso();
    const c: Category = {
      id: WEIGHT_ROW_ID,
      name: WEIGHT_ITEM_NAME,
      sortOrder: old?.sortOrder ?? mine.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0),
      counts,
      createdAt: old?.createdAt || now,
    };
    await saveOwnRow("categories", [c.id, userId, c.name, c.sortOrder, statusCell(false, counts), c.createdAt, now]);
    return c;
  },

  async listFinishers(from, to) {
    const [users, categories, checkins] = await Promise.all([
      readTab("users"),
      readTab("categories"),
      readTab("checkins"),
    ]);
    const counting = new Map<string, Set<string>>();
    for (const c of itemRows(categories)) {
      if (c.archived || !c.counts) continue;
      if (!counting.has(c.userId)) counting.set(c.userId, new Set());
      counting.get(c.userId)!.add(c.id);
    }
    // A synced step count of 7,000 or more marks that person's steps item done (only that, never the count).
    const stepsItem = new Map<string, string>();
    for (const c of itemRows(categories)) {
      if (!c.archived && isStepsCategory(c.name)) stepsItem.set(c.userId, c.id);
    }
    const doneRows = checkins
      .map(({ cells: [userId, date, categoryId, done] }) => {
        const user = userId.toLowerCase();
        if (categoryId === STEPS_ROW_ID) {
          const steps = readStepsCell(done);
          return { userId: user, date, categoryId: stepsItem.get(user) ?? STEPS_ROW_ID, done: steps !== null && steps >= STEPS_GOAL };
        }
        return {
          userId: user,
          date,
          categoryId,
          // A weight row is done when it holds a weight. Only that it's done is used, never the pounds.
          done: categoryId === WEIGHT_ROW_ID ? readWeightCell(done) !== null : readDone(done).done,
        };
      })
      .filter((r) => r.done && r.date >= from && r.date <= to);
    return finishersFrom(users.map(toUser), counting, doneRows);
  },

  async listWatching(userId) {
    const [rows, users] = await Promise.all([watchRows(userId), readTab("users")]);
    const byId = new Map(users.map(toUser).map((u) => [u.id, u]));
    return rows
      .filter((w) => w.active && byId.has(w.otherId))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((w) => byId.get(w.otherId)!);
  },

  async watch(userId, otherId) {
    const rows = await watchRows(userId);
    const existing = rows.find((w) => w.otherId === otherId);
    if (existing?.active) return;
    const now = nowIso();
    if (existing) {
      await saveOwnRow("categories", [existing.id, userId, otherId, 0, WATCH, existing.createdAt, now]);
    } else {
      await appendRows("categories", [[randomUUID(), userId, otherId, 0, WATCH, now, now]]);
    }
  },

  async unwatch(userId, otherId) {
    const w = (await watchRows(userId)).find((x) => x.otherId === otherId && x.active);
    if (!w) return false;
    await saveOwnRow("categories", [w.id, userId, otherId, 0, UNWATCH, w.createdAt, nowIso()]);
    return true;
  },

  async listFavorites(userId) {
    return (await readTab("favorite_workouts"))
      .filter(({ cells }) => cells[1].toLowerCase() === userId && !bool(cells[6]))
      .map(({ cells: [id, , name, source, quickId, itemsJson, , createdAt] }) => ({
        id,
        name,
        source: source === "quick" ? "quick" : "custom",
        quickId: quickId || null,
        items: parseJson(itemsJson),
        createdAt,
      }));
  },

  async addFavorite(userId, fav) {
    const f: FavoriteWorkout = { ...fav, id: randomUUID(), createdAt: nowIso() };
    await appendRows("favorite_workouts", [
      [f.id, userId, f.name, f.source, f.quickId ?? "", JSON.stringify(f.items), "FALSE", f.createdAt, f.createdAt],
    ]);
    return f;
  },

  async removeFavorite(userId, id) {
    const row = (await readTab("favorite_workouts")).find(
      ({ cells }) => cells[0] === id && cells[1].toLowerCase() === userId && !bool(cells[6]),
    );
    if (!row) return false;
    const cells = [...row.cells];
    cells[6] = "TRUE";
    cells[8] = nowIso();
    await saveOwnRow("favorite_workouts", cells);
    return true;
  },

  async updateFavoriteItems(userId, id, items) {
    const row = (await readTab("favorite_workouts")).find(
      ({ cells }) => cells[0] === id && cells[1].toLowerCase() === userId && !bool(cells[6]),
    );
    if (!row) return false;
    const cells = [...row.cells];
    cells[5] = JSON.stringify(items);
    cells[8] = nowIso();
    await saveOwnRow("favorite_workouts", cells);
    return true;
  },

  async renameFavorite(userId, id, name) {
    const row = (await readTab("favorite_workouts")).find(
      ({ cells }) => cells[0] === id && cells[1].toLowerCase() === userId && !bool(cells[6]),
    );
    if (!row) return false;
    const cells = [...row.cells];
    cells[2] = name;
    cells[8] = nowIso();
    await saveOwnRow("favorite_workouts", cells);
    return true;
  },

  async restoreFavorite(userId, fav) {
    const row = (await readTab("favorite_workouts")).find(
      ({ cells }) => cells[0] === fav.id && cells[1].toLowerCase() === userId,
    );
    if (!row) {
      await appendRows("favorite_workouts", [
        [fav.id, userId, fav.name, fav.source, fav.quickId ?? "", JSON.stringify(fav.items), "FALSE", fav.createdAt, nowIso()],
      ]);
      return;
    }
    if (!bool(row.cells[6])) return;
    const cells = [...row.cells];
    cells[6] = "FALSE";
    cells[8] = nowIso();
    await saveOwnRow("favorite_workouts", cells);
  },

  async listWorkoutLogs(userId, limit) {
    if (!Number.isFinite(limit)) return (await linkedLogs(userId)).logs;
    // The newest `limit` logs (Log a goal's last-used weights and "Done before"): a year at a time, newest first,
    // until there are enough or the first log is reached, so the usual case reads one year.
    const today = localToday();
    for (let from = dayShift(today, -364); ; from = dayShift(from, -365)) {
      const { logs } = await linkedLogs(userId, undefined, [from, today]);
      const span = await logRange(userId, from, today);
      if (logs.length >= limit || span.whole || !span.first || from <= span.first) return logs.slice(0, limit);
    }
  },

  async listWorkoutLogsBetween(userId, from, to) {
    const { logs } = await linkedLogs(userId, undefined, [from, to]);
    return logs.filter((l) => l.date >= from && l.date <= to);
  },

  async listHealthWorkouts(userId, date) {
    const { records, owner, logs } = await linkedLogs(userId, date);
    const names = new Map(logs.map((l) => [l.id, l.name]));
    return records
      .filter((r) => r.date === date)
      .sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""))
      .map((r) => ({ ...r, linkedTo: owner.get(r.healthId), linkedToName: names.get(owner.get(r.healthId) ?? "") }));
  },

  async setHealthLink(userId, logId, healthId, link) {
    const rows = (await readTab("workout_logs")).filter(
      ({ cells }) => cells[1].toLowerCase() === userId && !isRemovedLog(cells[4]) && !isHealthLog({ id: cells[0] }),
    );
    const row = rows.find(({ cells }) => cells[0] === logId);
    if (!row) return false;
    const saveMeta = async (cells: string[], change: (m: LogMeta) => LogMeta) => {
      const { items, minutes, ...meta } = readLogCell(cells[5]);
      const next = [...cells];
      next[5] = logCell(items, minutes, change(meta));
      next[7] = nowIso();
      await saveOwnRow("workout_logs", next);
    };
    const without = (list: string[] | undefined) => (list ?? []).filter((x) => x !== healthId);
    if (link) {
      // One Health workout joins one log: a link by hand elsewhere comes off first.
      for (const other of rows)
        if (other.cells[0] !== logId && readLogCell(other.cells[5]).healthLinks?.includes(healthId))
          await saveMeta(other.cells, (m) => ({ ...m, healthLinks: without(m.healthLinks) }));
      await saveMeta(row.cells, (m) => ({ ...m, healthLinks: [...without(m.healthLinks), healthId], healthOff: without(m.healthOff) }));
    } else {
      await saveMeta(row.cells, (m) => ({ ...m, healthLinks: without(m.healthLinks), healthOff: [...without(m.healthOff), healthId] }));
    }
    return true;
  },

  async addWorkoutLog(userId, log) {
    const l: WorkoutLog = { ...log, id: randomUUID(), createdAt: nowIso() };
    await appendRows("workout_logs", [logRow(userId, l, l.createdAt)]);
    return l;
  },

  async removeWorkoutLog(userId, id) {
    const row = (await readTab("workout_logs")).find(
      ({ cells }) => cells[0] === id && cells[1].toLowerCase() === userId && !isRemovedLog(cells[4]),
    );
    if (!row) return false;
    const cells = [...row.cells];
    cells[4] = REMOVED + cells[4];
    cells[7] = nowIso();
    await saveOwnRow("workout_logs", cells);
    return true;
  },

  async restoreWorkoutLog(userId, log) {
    const row = (await readTab("workout_logs")).find(
      ({ cells }) => cells[0] === log.id && cells[1].toLowerCase() === userId,
    );
    if (!row) return appendRows("workout_logs", [logRow(userId, log, nowIso())]);
    if (!isRemovedLog(row.cells[4])) return;
    const cells = [...row.cells];
    cells[4] = cells[4].slice(REMOVED.length);
    cells[7] = nowIso();
    await saveOwnRow("workout_logs", cells);
  },

  async setWorkoutLogMinutes(userId, id, minutes) {
    const row = (await readTab("workout_logs")).find(
      ({ cells }) => cells[0] === id && cells[1].toLowerCase() === userId && !isRemovedLog(cells[4]),
    );
    if (!row) return false;
    const cells = [...row.cells];
    const { items, minutes: _old, ...meta } = readLogCell(cells[5]);
    cells[5] = logCell(items, minutes ?? undefined, meta);
    cells[7] = nowIso();
    await saveOwnRow("workout_logs", cells);
    return true;
  },

  async updateWorkoutLog(userId, id, log) {
    const row = (await readTab("workout_logs")).find(
      ({ cells }) => cells[0] === id && cells[1].toLowerCase() === userId && !isRemovedLog(cells[4]),
    );
    if (!row) return false;
    const cells = [...row.cells];
    // Links to Apple Health workouts made by hand stay as they were.
    const { healthLinks, healthOff } = readLogCell(cells[5]);
    cells[3] = log.name;
    cells[5] = logCell(log.items, log.minutes, { ...log, healthLinks, healthOff });
    cells[7] = nowIso();
    await saveOwnRow("workout_logs", cells);
    return true;
  },

  async getSetting(userId, key) {
    const rows = (await readTab("settings")).filter(
      ({ cells }) => cells[0].toLowerCase() === userId && cells[1] === key,
    );
    return rows.length ? rows[rows.length - 1].cells[2] : null;
  },

  async setSetting(userId, key, value) {
    const now = nowIso();
    // One row per person and key; the script keeps created_at from the first save.
    await upsertRow("settings", [0, 1], [userId, key, value, now, now]);
  },
};

function parseJson(s: string): WorkoutItem[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
