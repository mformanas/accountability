import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions, isAllowed } from "./auth";
import { getStore } from "./store";

export type CurrentUser = { email: string; name: string };

/** The signed-in user, with their default categories created on first visit. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.toLowerCase();
  if (!email || !isAllowed(email)) return null;
  const name = session?.user?.name ?? email;
  await getStore().ensureUser(email, name);
  return { email, name };
}

export const unauthorized = () =>
  NextResponse.json({ error: "Not signed in" }, { status: 401 });

export const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });

export const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
