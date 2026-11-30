"use client";

import { signIn, signOut } from "next-auth/react";
import { FormEvent, useState } from "react";

export function GoogleSignInButton() {
  return (
    <button type="button" className="primary-button" onClick={() => signIn("google", { callbackUrl: "/" })}>
      Sign in with Google
    </button>
  );
}

export function DevSignInForm() {
  const [email, setEmail] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    signIn("dev", { email, callbackUrl: "/" });
  }
  return (
    <form onSubmit={submit} className="add-form">
      <label htmlFor="dev-email">Email (local development only)</label>
      <div className="row">
        <input id="dev-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <button type="submit" className="text-button">Sign in</button>
      </div>
    </form>
  );
}

export function SignOutButton() {
  return (
    <button type="button" className="text-button" onClick={() => signOut({ callbackUrl: "/signin" })}>
      Sign out
    </button>
  );
}
