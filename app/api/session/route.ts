import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { cleanDisplayName, nameProblem, nameToId, WHO_COOKIE, WHO_MAX_AGE } from "@/lib/auth";
import { badRequest, rememberUser } from "@/lib/session";
import { getStore } from "@/lib/store";

/** Type a name to get in. A name not seen before becomes a new person with the default categories. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const display = cleanDisplayName(body?.name);
  const problem = nameProblem(display);
  if (problem) return badRequest(problem);

  const id = nameToId(display);
  const store = getStore();
  const user = (await store.getUser(id)) ?? (await store.createUser(id, display));
  rememberUser(id, user.name || display);

  (await cookies()).set(WHO_COOKIE, display, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: WHO_MAX_AGE,
    path: "/",
  });
  return NextResponse.json({ id, name: user.name || display });
}

/** Switch person: forget who's using this device. */
export async function DELETE() {
  (await cookies()).delete(WHO_COOKIE);
  return NextResponse.json({ ok: true });
}
