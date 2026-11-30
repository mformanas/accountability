import { randomUUID } from "crypto";
import { sheets as sheetsApi, sheets_v4 } from "@googleapis/sheets";
import { JWT } from "google-auth-library";
import { Category, CheckIn, DEFAULT_CATEGORIES, Store, User } from "./types";
import type { FavoriteWorkout, WorkoutItem, WorkoutLog } from "../workouts";

/**
 * Google Sheets schema. One spreadsheet, three tabs, row 1 is the header.
 * Every data row carries user_id, and every query filters on it.
 */
export const SCHEMA = {
  users: ["user_id", "display_name", "passcode_hash", "created_at"],
  categories: ["id", "user_id", "name", "sort_order", "archived", "created_at"],
  checkins: ["user_id", "date", "category_id", "done", "updated_at"],
  favorite_workouts: ["id", "user_id", "name", "source", "quick_id", "items_json", "archived", "created_at"],
  workout_logs: ["id", "user_id", "date", "name", "mode", "items_json", "created_at"],
} as const;

type Tab = keyof typeof SCHEMA;

function client(): sheets_v4.Sheets {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!email || !key) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY must be set.");
  }
  const auth = new JWT({
    email,
    key,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return sheetsApi({ version: "v4", auth });
}

const spreadsheetId = () => {
  const id = process.env.SPREADSHEET_ID;
  if (!id) throw new Error("SPREADSHEET_ID must be set.");
  return id;
};

let api: sheets_v4.Sheets | null = null;
const getApi = () => (api ??= client());

/** Test hook: swap in a fake Sheets client. */
export function __setSheetsApiForTests(fake: unknown) {
  api = fake as sheets_v4.Sheets;
  schemaReady = null;
}

let schemaReady: Promise<void> | null = null;

/** Creates any missing tabs and writes their header rows. Runs once per server process. */
function ensureSchema(): Promise<void> {
  schemaReady ??= (async () => {
    const s = getApi();
    const meta = await s.spreadsheets.get({
      spreadsheetId: spreadsheetId(),
      fields: "sheets.properties.title",
    });
    const existing = new Set(meta.data.sheets?.map((x) => x.properties?.title) ?? []);
    const missing = (Object.keys(SCHEMA) as Tab[]).filter((t) => !existing.has(t));
    if (missing.length) {
      await s.spreadsheets.batchUpdate({
        spreadsheetId: spreadsheetId(),
        requestBody: { requests: missing.map((title) => ({ addSheet: { properties: { title } } })) },
      });
    }
    // (Re)write headers so a hand-made tab still gets the right columns.
    await s.spreadsheets.values.batchUpdate({
      spreadsheetId: spreadsheetId(),
      requestBody: {
        valueInputOption: "RAW",
        data: (Object.keys(SCHEMA) as Tab[]).map((t) => ({
          range: `${t}!A1`,
          values: [[...SCHEMA[t]]],
        })),
      },
    });
  })().catch((e) => {
    schemaReady = null; // retry on the next request
    throw e;
  });
  return schemaReady;
}

type Row = { rowNumber: number; cells: string[] };

async function readTab(tab: Tab): Promise<Row[]> {
  await ensureSchema();
  const res = await getApi().spreadsheets.values.get({
    spreadsheetId: spreadsheetId(),
    range: `${tab}!A2:Z`,
  });
  const width = SCHEMA[tab].length;
  return (res.data.values ?? []).map((cells, i) => ({
    rowNumber: i + 2,
    // Pad short or blank rows so every column is a string.
    cells: Array.from({ length: width }, (_, j) => String(cells[j] ?? "")),
  }));
}

async function appendRows(tab: Tab, rows: (string | number)[][]) {
  await ensureSchema();
  // RAW: values are stored as typed, never evaluated as formulas.
  await getApi().spreadsheets.values.append({
    spreadsheetId: spreadsheetId(),
    range: `${tab}!A1`,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: rows },
  });
}

async function updateRow(tab: Tab, rowNumber: number, row: (string | number)[]) {
  await getApi().spreadsheets.values.update({
    spreadsheetId: spreadsheetId(),
    range: `${tab}!A${rowNumber}`,
    valueInputOption: "RAW",
    requestBody: { values: [row] },
  });
}

const bool = (v: string) => v.toUpperCase() === "TRUE";

type CategoryRow = Category & { userId: string; archived: boolean; rowNumber: number };

function toCategory({ rowNumber, cells }: Row): CategoryRow {
  const [id, userId, name, sortOrder, archived, createdAt] = cells;
  return {
    rowNumber,
    id,
    userId: userId.toLowerCase(),
    name,
    sortOrder: Number(sortOrder) || 0,
    archived: bool(archived ?? ""),
    createdAt: createdAt ?? "",
  };
}

const publicCategory = ({ id, name, sortOrder, createdAt }: CategoryRow): Category => ({
  id,
  name,
  sortOrder,
  createdAt,
});

async function userCategories(userId: string) {
  return (await readTab("categories")).map(toCategory).filter((c) => c.userId === userId);
}

const toUser = ({ cells: [id, name, passcodeHash, createdAt] }: Row): User => ({
  id: id.toLowerCase(),
  name,
  passcodeHash,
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

  async createUser(id, name, passcodeHash) {
    const now = new Date().toISOString();
    await appendRows("users", [[id, name, passcodeHash, now]]);
    await appendRows(
      "categories",
      DEFAULT_CATEGORIES.map((n, i) => [randomUUID(), id, n, i, "FALSE", now]),
    );
    return { id, name, passcodeHash, createdAt: now };
  },

  async setPasscode(id, passcodeHash) {
    const row = await findUserRow(id);
    if (!row) return;
    const cells = [...row.cells];
    cells[2] = passcodeHash;
    await updateRow("users", row.rowNumber, cells);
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

  async addCategory(userId, name) {
    const mine = await userCategories(userId);
    const c: Category = {
      id: randomUUID(),
      name,
      sortOrder: mine.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0),
      createdAt: new Date().toISOString(),
    };
    await appendRows("categories", [[c.id, userId, c.name, c.sortOrder, "FALSE", c.createdAt]]);
    return c;
  },

  async removeCategory(userId, id) {
    // Soft delete: the row is kept (archived = TRUE) so past check-ins still make sense.
    const c = (await userCategories(userId)).find((x) => x.id === id && !x.archived);
    if (!c) return false;
    await updateRow("categories", c.rowNumber, [
      c.id,
      userId,
      c.name,
      c.sortOrder,
      "TRUE",
      c.createdAt,
    ]);
    return true;
  },

  async listCheckIns(userId, from, to) {
    return (await readTab("checkins"))
      .map(({ cells: [userId, date, categoryId, done, updatedAt] }) => ({
        userId: (userId ?? "").toLowerCase(),
        date: date ?? "",
        categoryId: categoryId ?? "",
        done: bool(done ?? ""),
        updatedAt: updatedAt ?? "",
      }))
      .filter((c) => c.userId === userId && c.date >= from && c.date <= to)
      .map(({ date, categoryId, done, updatedAt }) => ({ date, categoryId, done, updatedAt }));
  },

  async setCheckIn(userId, date, categoryId, done) {
    const updatedAt = new Date().toISOString();
    const row = [userId, date, categoryId, done ? "TRUE" : "FALSE", updatedAt];
    const existing = (await readTab("checkins")).find(
      ({ cells }) =>
        cells[0]?.toLowerCase() === userId && cells[1] === date && cells[2] === categoryId,
    );
    if (existing) await updateRow("checkins", existing.rowNumber, row);
    else await appendRows("checkins", [row]);
    return { date, categoryId, done, updatedAt } satisfies CheckIn;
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
    const f: FavoriteWorkout = { ...fav, id: randomUUID(), createdAt: new Date().toISOString() };
    await appendRows("favorite_workouts", [
      [f.id, userId, f.name, f.source, f.quickId ?? "", JSON.stringify(f.items), "FALSE", f.createdAt],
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
    await updateRow("favorite_workouts", row.rowNumber, cells);
    return true;
  },

  async listWorkoutLogs(userId, limit) {
    return (await readTab("workout_logs"))
      .filter(({ cells }) => cells[1].toLowerCase() === userId)
      .map(({ cells: [id, , date, name, mode, itemsJson, createdAt] }) => ({
        id,
        date,
        name,
        mode: mode === "quick" ? ("quick" as const) : ("manual" as const),
        items: parseJson(itemsJson),
        createdAt,
      }))
      .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
      .slice(0, limit);
  },

  async addWorkoutLog(userId, log) {
    const l: WorkoutLog = { ...log, id: randomUUID(), createdAt: new Date().toISOString() };
    await appendRows("workout_logs", [
      [l.id, userId, l.date, l.name, l.mode, JSON.stringify(l.items), l.createdAt],
    ]);
    return l;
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
