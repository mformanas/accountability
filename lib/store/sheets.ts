import { randomUUID } from "crypto";
import { sheets as sheetsApi, sheets_v4 } from "@googleapis/sheets";
import { JWT } from "google-auth-library";
import { Category, CheckIn, DEFAULT_CATEGORIES, Store } from "./types";
import type { FavoriteWorkout, WorkoutItem, WorkoutLog } from "../workouts";

/**
 * Google Sheets schema. One spreadsheet, three tabs, row 1 is the header.
 * Every data row carries user_email, and every query filters on it.
 */
export const SCHEMA = {
  users: ["email", "name", "created_at"],
  categories: ["id", "user_email", "name", "sort_order", "archived", "created_at"],
  checkins: ["user_email", "date", "category_id", "done", "updated_at"],
  favorite_workouts: ["id", "user_email", "name", "source", "quick_id", "items_json", "archived", "created_at"],
  workout_logs: ["id", "user_email", "date", "name", "mode", "items_json", "created_at"],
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

type CategoryRow = Category & { userEmail: string; archived: boolean; rowNumber: number };

function toCategory({ rowNumber, cells }: Row): CategoryRow {
  const [id, userEmail, name, sortOrder, archived, createdAt] = cells;
  return {
    rowNumber,
    id,
    userEmail: userEmail.toLowerCase(),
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

async function userCategories(email: string) {
  return (await readTab("categories")).map(toCategory).filter((c) => c.userEmail === email);
}

const knownUsers = new Set<string>();

export const sheetsStore: Store = {
  async ensureUser(email, name) {
    if (knownUsers.has(email)) return;
    const users = await readTab("users");
    if (!users.some((u) => u.cells[0]?.toLowerCase() === email)) {
      const now = new Date().toISOString();
      await appendRows("users", [[email, name, now]]);
      await appendRows(
        "categories",
        DEFAULT_CATEGORIES.map((n, i) => [randomUUID(), email, n, i, "FALSE", now]),
      );
    }
    knownUsers.add(email);
  },

  async listCategories(email) {
    return (await userCategories(email))
      .filter((c) => !c.archived)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(publicCategory);
  },

  async getCategory(email, id) {
    const c = (await userCategories(email)).find((x) => x.id === id && !x.archived);
    return c ? publicCategory(c) : null;
  },

  async addCategory(email, name) {
    const mine = await userCategories(email);
    const c: Category = {
      id: randomUUID(),
      name,
      sortOrder: mine.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0),
      createdAt: new Date().toISOString(),
    };
    await appendRows("categories", [[c.id, email, c.name, c.sortOrder, "FALSE", c.createdAt]]);
    return c;
  },

  async removeCategory(email, id) {
    // Soft delete: the row is kept (archived = TRUE) so past check-ins still make sense.
    const c = (await userCategories(email)).find((x) => x.id === id && !x.archived);
    if (!c) return false;
    await updateRow("categories", c.rowNumber, [
      c.id,
      email,
      c.name,
      c.sortOrder,
      "TRUE",
      c.createdAt,
    ]);
    return true;
  },

  async listCheckIns(email, from, to) {
    return (await readTab("checkins"))
      .map(({ cells: [userEmail, date, categoryId, done, updatedAt] }) => ({
        userEmail: (userEmail ?? "").toLowerCase(),
        date: date ?? "",
        categoryId: categoryId ?? "",
        done: bool(done ?? ""),
        updatedAt: updatedAt ?? "",
      }))
      .filter((c) => c.userEmail === email && c.date >= from && c.date <= to)
      .map(({ date, categoryId, done, updatedAt }) => ({ date, categoryId, done, updatedAt }));
  },

  async setCheckIn(email, date, categoryId, done) {
    const updatedAt = new Date().toISOString();
    const row = [email, date, categoryId, done ? "TRUE" : "FALSE", updatedAt];
    const existing = (await readTab("checkins")).find(
      ({ cells }) =>
        cells[0]?.toLowerCase() === email && cells[1] === date && cells[2] === categoryId,
    );
    if (existing) await updateRow("checkins", existing.rowNumber, row);
    else await appendRows("checkins", [row]);
    return { date, categoryId, done, updatedAt } satisfies CheckIn;
  },

  async listFavorites(email) {
    return (await readTab("favorite_workouts"))
      .filter(({ cells }) => cells[1].toLowerCase() === email && !bool(cells[6]))
      .map(({ cells: [id, , name, source, quickId, itemsJson, , createdAt] }) => ({
        id,
        name,
        source: source === "quick" ? "quick" : "custom",
        quickId: quickId || null,
        items: parseJson(itemsJson),
        createdAt,
      }));
  },

  async addFavorite(email, fav) {
    const f: FavoriteWorkout = { ...fav, id: randomUUID(), createdAt: new Date().toISOString() };
    await appendRows("favorite_workouts", [
      [f.id, email, f.name, f.source, f.quickId ?? "", JSON.stringify(f.items), "FALSE", f.createdAt],
    ]);
    return f;
  },

  async removeFavorite(email, id) {
    const row = (await readTab("favorite_workouts")).find(
      ({ cells }) => cells[0] === id && cells[1].toLowerCase() === email && !bool(cells[6]),
    );
    if (!row) return false;
    const cells = [...row.cells];
    cells[6] = "TRUE";
    await updateRow("favorite_workouts", row.rowNumber, cells);
    return true;
  },

  async listWorkoutLogs(email, limit) {
    return (await readTab("workout_logs"))
      .filter(({ cells }) => cells[1].toLowerCase() === email)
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

  async addWorkoutLog(email, log) {
    const l: WorkoutLog = { ...log, id: randomUUID(), createdAt: new Date().toISOString() };
    await appendRows("workout_logs", [
      [l.id, email, l.date, l.name, l.mode, JSON.stringify(l.items), l.createdAt],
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
