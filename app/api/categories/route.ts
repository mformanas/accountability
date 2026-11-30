import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { badRequest, getCurrentUser, unauthorized } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  return NextResponse.json({ categories: await getStore().listCategories(user.email) });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  if (!name) return badRequest("Enter a category name.");
  if (name.length > 40) return badRequest("Keep the name to 40 characters or fewer.");
  const store = getStore();
  const existing = await store.listCategories(user.email);
  if (existing.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    return badRequest(`You already have a category called ${name}.`);
  }
  const category = await store.addCategory(user.email, name);
  return NextResponse.json({ category }, { status: 201 });
}
