"use client";

import { useEffect, useRef, useState } from "react";
import { inAppBrowser, keepAccount, scriptSignInGone, signOut, startSignIn, type SignInReturn } from "@/lib/googleAuth";
import { withBase } from "@/lib/paths";
import { googleWhoAmI } from "@/lib/store/sheets";
import { SignInCard, SignInScreen } from "./SignInCard";
import log from "./QuickLogPage.module.css";
import css from "./Welcome.module.css";

/**
 * The sign-in page when Google sign-in is on: the first-time setup's welcome, with a Continue with Google button. No
 * name to type and no code: the Google account decides whose data this is, and the Sheet script checks it on every
 * call. The press sends this page to Google and Google sends it back here (lib/googleAuth.ts, no popup); then a new
 * account goes to the setup (RequireUser), anyone else to their dashboard.
 */
export function GoogleSignIn({ back }: { back: SignInReturn | null }) {
  const [busy, setBusy] = useState(!!back && "token" in back);
  const [error, setError] = useState(back && "error" in back ? back.error : "");
  const [inApp, setInApp] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => setInApp(inAppBrowser()), []);

  useEffect(() => {
    if (error) requestAnimationFrame(() => errorRef.current?.focus());
  }, [error]);

  useEffect(() => {
    if (!back || !("token" in back)) return;
    googleWhoAmI()
      .then((who) => {
        keepAccount(who);
        window.location.assign(withBase("/"));
      })
      .catch((err) => {
        signOut();
        // The script no longer checks sign-in (it was put back to an older version): use the page the old way.
        if (err instanceof Error && /Unknown (tab|action)/.test(err.message)) {
          scriptSignInGone();
          window.location.assign(withBase("/"));
          return;
        }
        setBusy(false);
        setError(err instanceof Error && !(err instanceof TypeError) ? err.message : "That didn't work. Please try again.");
      });
  }, [back]);

  const press = () => {
    setError("");
    setBusy(true);
    try {
      startSignIn();
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "That didn't work. Please try again.");
    }
  };

  return (
    <SignInScreen>
      <SignInCard
        note={
          <>
            {inApp && <p className={css.line}>Google only allows sign-in in a browser. Open this page in Safari or Chrome.</p>}
            {busy ? (
              <p className={log.connectNote} role="status">
                Signing you in…
              </p>
            ) : error ? (
              <p ref={errorRef} tabIndex={-1} className={`${log.err} ${css.err}`} role="alert">
                {error}
              </p>
            ) : null}
          </>
        }
      >
        <div className={css.google}>
          <button type="button" className={css.googleButton} onClick={press} disabled={busy} aria-busy={busy}>
            <GoogleMark />
            <span>Continue with Google</span>
          </button>
        </div>
      </SignInCard>
    </SignInScreen>
  );
}

/** Google's "G", as its sign-in branding rules ask for on the button. */
function GoogleMark() {
  return (
    <svg className={css.googleMark} viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
