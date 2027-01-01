"use client";

import { useEffect, useRef, useState } from "react";
import { drawButton, keepAccount, scriptSignInGone, signOut } from "@/lib/googleAuth";
import { withBase } from "@/lib/paths";
import { googleWhoAmI } from "@/lib/store/sheets";
import s from "./QuickLogPage.module.css";

/**
 * The sign-in page when Google sign-in is on: one plain card with Google's own button, in the app's page layout
 * (the same title row and card as Connect Apple Health). No name to type and no code: the Google account decides
 * whose data this is, and the Sheet script checks it on every call.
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
    <div className="goals-page">
      <div className="goals-page-head">
        <h1 className="goals-page-title">Sign in</h1>
      </div>
      <div className={s.wrap}>
        <section className={s.card} aria-labelledby="signin-google">
          <h2 id="signin-google">Continue with Google</h2>
          <p className={s.connectNote}>Your goals and Apple Health data stay with your Google account.</p>
          <div ref={box} aria-busy={busy} />
          {busy && <p className={s.connectNote} role="status">Signing you in…</p>}
          {error && (
            <p ref={errorRef} tabIndex={-1} className={s.connectNote} role="alert">
              {error}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
