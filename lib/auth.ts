import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { getStore } from "./store";

/**
 * People get in by typing their name. "Manas", "manas " and "MANAS" are the same person.
 * The id stored on every row is the trimmed, lowercased name.
 */
export function nameToId(name: string) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export const authOptions: NextAuthOptions = {
  // Remember the person on this device for a year, until they switch person.
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 365 },
  pages: { signIn: "/signin", error: "/signin" },
  providers: [
    CredentialsProvider({
      id: "name",
      name: "Name",
      credentials: { name: { type: "text" } },
      async authorize(c) {
        const display = c?.name?.trim().replace(/\s+/g, " ") ?? "";
        if (!display) throw new Error("Type your name to continue.");
        if (display.length > 40) throw new Error("Keep your name to 40 characters or fewer.");
        const id = nameToId(display);
        const store = getStore();
        const user = (await store.getUser(id)) ?? (await store.createUser(id, display));
        return { id, name: user.name || display };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.name = user.name;
      }
      return token;
    },
    async session({ session, token }) {
      session.user = { id: token.sub ?? "", name: (token.name as string) ?? token.sub ?? "" };
      return session;
    },
  },
};
