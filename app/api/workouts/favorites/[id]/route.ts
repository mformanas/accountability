import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { getCurrentUser, unauthorized } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!(await getStore().removeFavorite(user.email, id))) {
    return NextResponse.json({ error: "Favorite not found" }, { status: 404 });
  }
  return new NextResponse(null, { status: 204 });
}
