import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { nameToId, WHO_COOKIE } from "./auth";
import { getStore } from "./store";

export type CurrentUser = { id: string; name: string };

// People confirmed to exist in this server process, to save a Sheet read per request.
const known = new Map<string, string>();

/** The person using this device, or null if nobody has typed a name yet. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const raw = (await cookies()).get(WHO_COOKIE)?.value;
  if (!raw) return null;
  const id = nameToId(raw);
  if (!id) return null;
  let name = known.get(id);
  if (name === undefined) {
    const user = await getStore().getUser(id);
    if (!user) return null;
    name = user.name || raw;
    known.set(id, name);
  }
  return { id, name };
}

/** Note a person who was just found or created, so later requests skip the Sheet read. */
export function rememberUser(id: string, name: string) {
  known.set(id, name);
}

export const unauthorized = () =>
  NextResponse.json({ error: "Type your name first" }, { status: 401 });

export const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });

export const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
