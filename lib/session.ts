import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "./auth";
import { getStore } from "./store";

export type CurrentUser = { id: string; name: string };

// Users confirmed to exist in this server process, to save a Sheet read per request.
const known = new Set<string>();

/** The signed-in user, or null if not signed in (or the account no longer exists). */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return null;
  if (!known.has(id)) {
    if (!(await getStore().getUser(id))) return null;
    known.add(id);
  }
  return { id, name: session.user.name || id };
}

export const unauthorized = () =>
  NextResponse.json({ error: "Not signed in" }, { status: 401 });

export const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });

export const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
