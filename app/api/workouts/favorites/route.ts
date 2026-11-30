import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { badRequest, getCurrentUser, unauthorized } from "@/lib/session";
import { cleanName, getQuickWorkout, parseItems } from "@/lib/workouts";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  return NextResponse.json({ favorites: await getStore().listFavorites(user.email) });
}

/** POST { quickId } to favorite a guided routine, or { name, items } to save a custom workout. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const body = await req.json().catch(() => null);
  const store = getStore();
  const existing = await store.listFavorites(user.email);
  if (existing.length >= 100) return badRequest("You can save up to 100 favorites.");

  if (typeof body?.quickId === "string") {
    const quick = getQuickWorkout(body.quickId);
    if (!quick) return badRequest("Unknown workout.");
    const already = existing.find((f) => f.quickId === quick.id);
    if (already) return NextResponse.json({ favorite: already });
    const favorite = await store.addFavorite(user.email, {
      name: quick.name,
      source: "quick",
      quickId: quick.id,
      items: [],
    });
    return NextResponse.json({ favorite }, { status: 201 });
  }

  const name = cleanName(body?.name);
  if (!name) return badRequest("Give the workout a name of up to 60 characters.");
  const items = parseItems(body?.items);
  if (!items) return badRequest("Add at least one exercise from the list.");
  if (existing.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
    return badRequest(`You already have a favorite called ${name}.`);
  }
  const favorite = await store.addFavorite(user.email, { name, source: "custom", quickId: null, items });
  return NextResponse.json({ favorite }, { status: 201 });
}
