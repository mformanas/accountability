"use client";

import { signIn, signOut } from "next-auth/react";
import { FormEvent, useEffect, useRef, useState } from "react";

const RECENT_KEY = "accountability:recent-names";

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

function rememberName(name: string) {
  try {
    const rest = readRecent().filter((n) => n.toLowerCase() !== name.toLowerCase());
    localStorage.setItem(RECENT_KEY, JSON.stringify([name, ...rest].slice(0, 6)));
  } catch {
    // Storage blocked: the shortcut list just won't show.
  }
}

/** Type a name to get in. Names used on this device show as one-tap buttons. */
export function NameForm() {
  const [name, setName] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => setRecent(readRecent()), []);

  async function go(value: string) {
    const trimmed = value.trim().replace(/\s+/g, " ");
    if (!trimmed) {
      setError("Type your name to continue.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    setBusy(true);
    setError(null);
    const res = await signIn("name", { redirect: false, name: trimmed });
    if (res?.ok && !res.error) {
      rememberName(trimmed);
      window.location.href = "/";
      return;
    }
    setBusy(false);
    setError(res?.error && res.error !== "CredentialsSignin" ? res.error : "That didn't work. Please try again.");
    requestAnimationFrame(() => errorRef.current?.focus());
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    go(name);
  }

  return (
    <>
      {recent.length > 0 && (
        <section aria-labelledby="recent-names" className="recent-names">
          <h2 id="recent-names">Continue as</h2>
          <ul className="row">
            {recent.map((n) => (
              <li key={n}>
                <button type="button" className="text-button" onClick={() => go(n)} disabled={busy}>
                  {n}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <form onSubmit={submit} className="auth-form" noValidate>
        {error && (
          <p role="alert" className="error" ref={errorRef} tabIndex={-1}>
            {error}
          </p>
        )}
        <div className="field-stack">
          <label htmlFor="name">{recent.length ? "Or type a name" : "Your name"}</label>
          <div className="row">
            <input
              id="name"
              name="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="given-name"
              maxLength={40}
              required
            />
            <button type="submit" className="primary-button" disabled={busy}>
              {busy ? "One moment…" : "Continue"}
            </button>
          </div>
          <p className="hint">Use the same name each time to see your own checklist.</p>
        </div>
      </form>
    </>
  );
}

export function SignOutButton() {
  return (
    <button type="button" className="text-button" onClick={() => signOut({ callbackUrl: "/signin" })}>
      Switch person
    </button>
  );
}
