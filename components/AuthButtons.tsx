"use client";

import { signIn, signOut } from "next-auth/react";
import { FormEvent, useRef, useState } from "react";

type Mode = "signin" | "signup";

/** One form for both signing in and creating an account. */
export function SignInForm({ needsCode }: { needsCode: boolean }) {
  const [mode, setMode] = useState<Mode>("signin");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const res = await signIn("passcode", {
      redirect: false,
      mode,
      username: String(f.get("username") ?? ""),
      passcode: String(f.get("passcode") ?? ""),
      name: String(f.get("name") ?? ""),
      signupCode: String(f.get("signupCode") ?? ""),
    });
    if (res?.ok && !res.error) {
      window.location.href = "/";
      return;
    }
    setBusy(false);
    setError(res?.error && res.error !== "CredentialsSignin" ? res.error : "Sign-in didn't work. Please try again.");
    requestAnimationFrame(() => errorRef.current?.focus());
  }

  const signup = mode === "signup";

  return (
    <form onSubmit={submit} className="auth-form" aria-labelledby="auth-heading">
      <h2 id="auth-heading">{signup ? "Create your account" : "Sign in"}</h2>
      {error && (
        <p role="alert" className="error" ref={errorRef} tabIndex={-1} id="auth-error">
          {error}
        </p>
      )}
      <div className="field-stack">
        <label htmlFor="username">Username</label>
        <input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          minLength={3}
          maxLength={30}
          aria-describedby={signup ? "username-help" : undefined}
        />
        {signup && (
          <p id="username-help" className="hint">
            3 to 30 characters: letters, numbers, dots, dashes or underscores.
          </p>
        )}
      </div>
      <div className="field-stack">
        <label htmlFor="passcode">Passcode</label>
        <input
          id="passcode"
          name="passcode"
          type="password"
          autoComplete={signup ? "new-password" : "current-password"}
          required
          minLength={6}
          maxLength={128}
          aria-describedby={signup ? "passcode-help" : undefined}
        />
        {signup && (
          <p id="passcode-help" className="hint">
            At least 6 characters. It&apos;s stored scrambled, so nobody can read it back.
          </p>
        )}
      </div>
      {signup && (
        <div className="field-stack">
          <label htmlFor="name">Display name (optional)</label>
          <input id="name" name="name" autoComplete="nickname" maxLength={40} />
        </div>
      )}
      {signup && needsCode && (
        <div className="field-stack">
          <label htmlFor="signupCode">Sign-up code</label>
          <input id="signupCode" name="signupCode" required autoComplete="off" aria-describedby="code-help" />
          <p id="code-help" className="hint">
            Ask the person who runs this app for it.
          </p>
        </div>
      )}
      <button type="submit" className="primary-button" disabled={busy}>
        {busy ? "One moment…" : signup ? "Create account" : "Sign in"}
      </button>
      <p>
        {signup ? "Already have an account? " : "New here? "}
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setMode(signup ? "signin" : "signup");
            setError(null);
          }}
        >
          {signup ? "Sign in" : "Create an account"}
        </button>
      </p>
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
