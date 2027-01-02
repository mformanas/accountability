"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { withBase } from "@/lib/paths";
import { enterName } from "@/lib/session";
import { SignInScreen } from "./SignInCard";
import { Box, described, Step } from "./WelcomeStep";
import css from "./Welcome.module.css";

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

/**
 * The sign-in page until Google sign-in is on (docs/google-sign-in.md): type a name to get in. Anyone with no goals
 * and nothing logged then goes to the setup (RequireUser). Names used on this device show as one-tap buttons.
 */
export function NameSignIn() {
  const [name, setName] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => setRecent(readRecent()), []);

  const enter = async () => {
    const typed = name.trim().replace(/\s+/g, " ");
    await enterName(typed);
    rememberName(typed);
    window.location.assign(withBase("/"));
    // The form stays busy while the dashboard opens.
    await new Promise(() => {});
  };

  return (
    <SignInScreen>
      <Step title="Your name" line="Use the same name each time to see your own goals." next="Continue" read={() => (name.trim() ? enter : "Type your name to continue.")}>
        {(ids) => (
          <>
            {recent.length > 0 && (
              <div className={css.ideas} role="group" aria-label="Continue as">
                {recent.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={(e) => {
                      const form = e.currentTarget.form;
                      flushSync(() => setName(n));
                      form?.requestSubmit();
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
            <Box type="text" label="Name" value={name} onChange={setName} by={described(ids)} bad={!!ids.error} maxLength={40} autoComplete="given-name" />
          </>
        )}
      </Step>
    </SignInScreen>
  );
}
