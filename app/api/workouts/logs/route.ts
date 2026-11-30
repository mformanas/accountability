import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { badRequest, getCurrentUser, isDate, unauthorized } from "@/lib/session";
import { cleanName, parseItems } from "@/lib/workouts";

export const dynamic = "force-dynamic";

/** GET /api/workouts/logs?limit=20 — newest first. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const limit = Math.min(100, Math.max(1, Number(new URL(req.url).searchParams.get("limit")) || 20));
  return NextResponse.json({ logs: await getStore().listWorkoutLogs(user.email, limit) });
}

/**
 * POST { date, name, mode, items, categoryId? }
 * Saves the workout and, when categoryId is given, ticks that category for the day.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const body = await req.json().catch(() => null);
  if (!isDate(body?.date)) return badRequest("date must be YYYY-MM-DD.");
  const mode = body?.mode === "quick" ? "quick" : "manual";
  const name = cleanName(body?.name, mode === "manual" ? "Workout" : "");
  if (!name) return badRequest("Give the workout a name of up to 60 characters.");
  const items = parseItems(body?.items);
  if (!items) return badRequest("Add at least one exercise from the list.");

  const store = getStore();
  const log = await store.addWorkoutLog(user.email, { date: body.date, name, mode, items });
  if (typeof body?.categoryId === "string" && (await store.getCategory(user.email, body.categoryId))) {
    await store.setCheckIn(user.email, body.date, body.categoryId, true);
  }
  return NextResponse.json({ log }, { status: 201 });
}
