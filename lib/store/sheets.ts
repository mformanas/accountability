import { newId as randomUUID } from "../id";
import {
  Category,
  CheckIn,
  DEFAULT_CATEGORIES,
  Store,
  User,
  categoryName,
  countsByDefault,
  finishersFrom,
  isStepsCategory,
  WEIGHT_ITEM_NAME,
} from "./types";
import type { FavoriteWorkout, WorkoutItem, WorkoutLog } from "../workouts";
import { HEALTH_WORKOUT_COLUMNS, planHealthImport } from "../healthImport";
import { healthRecords, isHealthLog, linkHealth, type HealthRecord } from "../healthLink";
import { cleanMinutes } from "../duration";
import { readWeightCell, WEIGHT_ROW_ID, type WeightEntry } from "../weight";
import { onRefresh, trackRead } from "../dataRefresh";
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
  if (!data.ok) throw new Error(`The Sheet script said: ${String(data.error ?? "unknown error")}`);
  return data;
}

let call: Caller = callScript;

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
}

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
    rows: trackRead(call({ action: "read", tab }).then(({ rows }) => (rows as unknown[][]) ?? [])),
  };
  tabReads.set(tab, entry);
  // A failed read isn't kept, so the next one tries again.
  entry.rows.catch(() => {
    if (tabReads.get(tab) === entry) tabReads.delete(tab);
  });
  return entry.rows;
}

/**
 * One raw call to the Sheet's script (read, append, upsert), for code that works on rows.
 * Its reads are always fresh, so it never adds a workout twice.
 */
export const scriptCall = (body: Record<string, unknown>) => send(body);

/** Test hook: swap in a fake script. */
export function __setScriptForTests(fake: Caller | null) {
  call = fake ?? callScript;
  tabReads.clear();
  healthChecks.clear();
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
    for (const { cells } of await readTab("health_daily")) {
      const [rowUser, date, metric, value, , updatedAt] = cells;
      if (metric !== "steps" || rowUser.toLowerCase() !== userId || date < from || date > to) continue;
      const steps = readStepsCell(value);
      if (steps !== null) out.set(date, { steps, updatedAt });
    }
  } catch {}
  return out;
}

/*
 * Apple Health workouts (health_workouts, from the Health Sync iPhone app) become workout logs the first time
 * the logs are read after they arrive (see healthImport.ts): once per page load per person, and again after
 * Refresh. Its reads share the kept tab copies, so it adds no calls of its own unless it has rows to save.
 * A script deployed before the Health tabs existed answers "Unknown tab"; the logs then load as before.
 */
const healthChecks = new Map<string, Promise<void>>();

function importHealthWorkouts(userId: string): Promise<void> {
  const last = healthChecks.get(userId);
  if (last) return last;
  const run = (async () => {
    const rowsOf = (rows: unknown[][]) => rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "")) : []));
    const healthRows = rowsOf(await readRows("health_workouts")).filter((r) => String(r[0]).toLowerCase() === userId);
    if (!healthRows.length) return;
    const [logs, cats] = await Promise.all([readRows("workout_logs"), readRows("categories")]);
    const { writes } = planHealthImport({
      healthRows,
      logRows: rowsOf(logs),
      categoryRows: rowsOf(cats),
      userId,
    });
    await saveWrites(writes);
  })().catch(() => {});
  healthChecks.set(userId, run);
  return run;
}

onRefresh(() => {
  tabReads.clear();
  healthChecks.clear();
});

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
async function linkedLogs(userId: string): Promise<{ logs: WorkoutLog[]; records: HealthRecord[]; owner: Map<string, string> }> {
  await importHealthWorkouts(userId);
  const input = (await readTab("workout_logs"))
    .filter(({ cells }) => cells[1].toLowerCase() === userId && !isRemovedLog(cells[4]))
    .map(({ cells: [id, , date, name, mode, itemsJson, createdAt, updatedAt] }) => ({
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
    records = healthRecords((await readTab("health_workouts")).map((r) => r.cells), userId);
  } catch {}
  if (!records.length) return { logs: input.map((i) => i.log), records, owner: new Map() };
  return { ...linkHealth(input, records), records };
}

const REMOVED = "REMOVED ";
const isRemovedLog = (mode: string) => mode.toUpperCase().startsWith(REMOVED);
const logRow = (userId: string, l: WorkoutLog, updatedAt: string): Cell[] => [
  l.id, userId, l.date, l.name, l.mode, logCell(l.items, l.minutes, l), l.createdAt, updatedAt,
];

type LogMeta = { open?: boolean; startedAt?: string; reopenedAt?: string; loose?: boolean; healthLinks?: string[]; healthOff?: string[] };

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
  if (!m && !meta.open && !meta.startedAt && !meta.loose && !links.length && !off.length) return JSON.stringify(items);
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
    const read = async (tab: "health_daily" | "health_workouts" | "health_sleep", dateCol: string) => {
      try {
        const cols = SCHEMA[tab] as readonly string[];
        const at = cols.indexOf(dateCol);
        return (await readTab(tab))
          .filter(({ cells }) => cells[0].toLowerCase() === userId && cells[at] >= from && cells[at] <= to)
          .map(({ cells }) => Object.fromEntries(cols.slice(1).map((c, i) => [c, cells[i + 1]])));
      } catch {
        return [];
      }
    };
    const [daily, workouts, sleep] = await Promise.all([
      read("health_daily", "date"),
      read("health_workouts", "date"),
      read("health_sleep", "night"),
    ]);
    return { daily, workouts, sleep };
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
    const { logs } = await linkedLogs(userId);
    return logs.slice(0, limit);
  },

  async listHealthWorkouts(userId, date) {
    const { records, owner, logs } = await linkedLogs(userId);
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
