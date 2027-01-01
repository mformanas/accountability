"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { drawButton, keepAccount, scriptSignInGone, signOut } from "@/lib/googleAuth";
import { withBase } from "@/lib/paths";
import { googleWhoAmI } from "@/lib/store/sheets";
import { SignInCard, WelcomeNinja } from "./SignInCard";
import log from "./QuickLogPage.module.css";
import css from "./Welcome.module.css";

const HUE = "#ffa04a";

/**
 * The sign-in page when Google sign-in is on: the first-time setup's welcome, with Google's own button. No name to type
 * and no code: the Google account decides whose data this is, and the Sheet script checks it on every call. A new
 * account then goes to the setup (RequireUser), anyone else to their dashboard.
 */
export function GoogleSignIn() {
  const box = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!box.current) return;
    drawButton(box.current, async () => {
      setBusy(true);
      setError("");
      try {
        keepAccount(await googleWhoAmI());
        window.location.assign(withBase("/"));
      } catch (err) {
        signOut();
        // The script no longer checks sign-in (it was put back to an older version): use the page the old way.
        if (err instanceof Error && /Unknown (tab|action)/.test(err.message)) {
          scriptSignInGone();
          window.location.assign(withBase("/"));
          return;
        }
        setBusy(false);
        setError(err instanceof Error && !(err instanceof TypeError) ? err.message : "That didn't work. Please try again.");
        requestAnimationFrame(() => errorRef.current?.focus());
      }
    }).catch((err) => setError(err instanceof Error ? err.message : "Google sign-in didn't load."));
  }, []);

  return (
    <div className={`goals-page ${css.page}`}>
      <div className={css.column}>
        <div className="goals-page-head visually-hidden">
          <h1 className="goals-page-title">Welcome</h1>
        </div>
        <div className={`${log.wrap} ${css.wrap}`} style={{ "--title-hue": HUE } as CSSProperties}>
          <WelcomeNinja hue={HUE} />
          <SignInCard
            note={
              busy ? (
                <p className={log.connectNote} role="status">
                  Signing you in…
                </p>
              ) : error ? (
                <p ref={errorRef} tabIndex={-1} className={`${log.err} ${css.err}`} role="alert">
                  {error}
                </p>
              ) : null
            }
          >
            <div ref={box} className={css.google} aria-busy={busy} />
          </SignInCard>
        </div>
      </div>
    </div>
  );
}
