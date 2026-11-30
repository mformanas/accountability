import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { getStore } from "./store";
import {
  clearFailures,
  hashPasscode,
  isLocked,
  MIN_PASSCODE,
  recordFailure,
  USERNAME_RULE,
  verifyPasscode,
} from "./passcode";

/** Optional: when set, creating an account needs this code, so strangers can't sign up. */
const signupCode = process.env.SIGNUP_CODE?.trim() || null;
export const signupNeedsCode = Boolean(signupCode);

/**
 * Sign-in is a username plus a passcode, checked against the users tab in the Sheet.
 * Errors thrown here are shown to the person on the sign-in page.
 */
export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 90 },
  pages: { signIn: "/signin", error: "/signin" },
  providers: [
    CredentialsProvider({
      id: "passcode",
      name: "Username and passcode",
      credentials: {
        mode: { type: "text" },
        username: { type: "text" },
        passcode: { type: "password" },
        name: { type: "text" },
        signupCode: { type: "text" },
      },
      async authorize(c) {
        const id = c?.username?.trim().toLowerCase() ?? "";
        const passcode = c?.passcode ?? "";
        if (!USERNAME_RULE.test(id)) {
          throw new Error("Usernames are 3 to 30 characters: letters, numbers, dots, dashes or underscores.");
        }
        if (passcode.length < MIN_PASSCODE || passcode.length > 128) {
          throw new Error(`Passcodes are at least ${MIN_PASSCODE} characters.`);
        }
        if (isLocked(id)) throw new Error("Too many wrong tries. Wait 15 minutes and try again.");

        const store = getStore();
        const user = await store.getUser(id);

        if (c?.mode === "signup") {
          if (signupCode && c?.signupCode?.trim() !== signupCode) {
            throw new Error("That sign-up code isn't right. Ask the person who runs this app.");
          }
          if (user) throw new Error("That username is taken. Pick another, or sign in instead.");
          const name = c?.name?.trim().slice(0, 40) || id;
          await store.createUser(id, name, await hashPasscode(passcode));
          return { id, name };
        }

        if (!user) {
          recordFailure(id);
          throw new Error("That username and passcode don't match.");
        }
        // A blank hash means the owner cleared it in the Sheet: this sign-in sets the new passcode.
        if (!user.passcodeHash) {
          await store.setPasscode(id, await hashPasscode(passcode));
        } else if (!(await verifyPasscode(passcode, user.passcodeHash))) {
          recordFailure(id);
          throw new Error("That username and passcode don't match.");
        }
        clearFailures(id);
        return { id, name: user.name || id };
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
