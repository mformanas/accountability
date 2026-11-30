import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { badRequest, getCurrentUser, isDate, unauthorized } from "@/lib/session";

export const dynamic = "force-dynamic";

/** GET /api/checkins?from=YYYY-MM-DD&to=YYYY-MM-DD */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const url = new URL(req.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if (!isDate(from) || !isDate(to)) return badRequest("from and to must be YYYY-MM-DD dates.");
  return NextResponse.json({ checkIns: await getStore().listCheckIns(user.email, from, to) });
}

/** PUT /api/checkins  { date, categoryId, done } */
export async function PUT(req: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const body = await req.json().catch(() => null);
  const { date, categoryId, done } = body ?? {};
  if (!isDate(date)) return badRequest("date must be YYYY-MM-DD.");
  if (typeof categoryId !== "string" || typeof done !== "boolean") {
    return badRequest("categoryId and done are required.");
  }
  const store = getStore();
  if (!(await store.getCategory(user.email, categoryId))) {
    return NextResponse.json({ error: "Category not found" }, { status: 404 });
  }
  const checkIn = await store.setCheckIn(user.email, date, categoryId, done);
  return NextResponse.json({ checkIn });
}
