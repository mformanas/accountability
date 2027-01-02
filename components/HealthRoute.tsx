"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { demoParam, isDemo } from "@/lib/demo";
import { useCurrentUser } from "@/lib/session";
import { RequireUser } from "@/components/RequireUser";
import { checkScriptSignIn } from "@/lib/googleAuth";
import { googleSyncCode } from "@/lib/store/sheets";
import { fromISO } from "@/lib/dates";
import { useHealthConnected } from "@/lib/healthConnected";
import s from "./QuickLogPage.module.css";

/** Connect Apple Health, with only the link and the steps (his Dec 31 words). */
export function HealthRoute() {
  return (
    <RequireUser>
      <ConnectHealth />
    </RequireUser>
  );
}

// The demo never shows a real sync link: this one is made up and marked as an example.
const EXAMPLE_LINK = "https://script.google.com/macros/s/EXAMPLE-ONLY/exec?action=steps&user=example&count=";

/**
 * Dec 31 (his words): "Instead of saying Apple Health, say connect with Apple Health." / "have the link that one have to
 * paste in the HealthSync app. And any other steps, but do not have anything else there." / "once you connect, your
 * activity will be automatically logged here." Steps follow the Health Sync app in ios/ as it works today.
 */
function ConnectHealth() {
  const latest = useHealthConnected();
  const [back, setBack] = useState("/");
  useEffect(() => setBack(isDemo() ? `/?demo=${demoParam()}` : "/"), []);
  return (
    <div className="goals-page">
      <div className="goals-page-head">
        <Link href={back} className="back-icon" aria-label="Back to Goal progress">
          <span aria-hidden="true">←</span>
        </Link>
        <h1 className="goals-page-title" data-long>{latest ? "Apple Health connected" : "Connect Apple Health"}</h1>
      </div>
      <div className={s.wrap} data-tab="health">
        {/* Jan 2 (his call): once his Apple Health data is coming in, the page says so. The link and steps stay, for
            setting Health Sync up again on a new phone. */}
        {latest ? (
          <p className={s.connectLead}>
            Your Apple Health activity is coming in. The latest day that came is {fromISO(latest).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}.
            The link and steps below are for setting up Health Sync again, for example on a new phone.
          </p>
        ) : (
          <p className={s.connectLead}>
            Once you connect, your activity will be automatically logged here. For example, the workouts, runs and steps
            your Apple Watch records, and food you log in an app like MyFitnessPal.
          </p>
        )}
        <ConnectHealthSteps />
      </div>
    </div>
  );
}

/** The link and the steps, shared with the first-time setup (components/Welcome.tsx). */
export function ConnectHealthSteps() {
  const user = useCurrentUser();
  const [link, setLink] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [tries, setTries] = useState(0);
  // The id, not the person object: the object is made anew after the first render, which ran this twice (Jan 2).
  const id = user === undefined ? undefined : (user?.id ?? "");
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    // Health Sync reads the script link and user id from this; it adds count and date itself (apps-script/Code.gs doGet).
    // The demo shows a made-up link, so no real step counts go to the Sheet under the demo's name.
    const base = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const make = (who: string, code: string) =>
      `${base}?action=steps&user=${encodeURIComponent(who)}${code ? `&code=${encodeURIComponent(code)}` : ""}&tz=${encodeURIComponent(tz)}&count=`;
    let gone = false;
    const show = (l: string | null, why = "") => {
      if (gone) return;
      setLink(l);
      setProblem(why);
    };
    if (isDemo()) show(EXAMPLE_LINK);
    else if (id === undefined) show(null);
    else if (!id) show("", "Sign in to see your link.");
    else if (!base || !tz) show("", !base ? "This app has no Sheet address set up yet." : "Your browser didn't say which time zone you're in.");
    // Signed in with Google: the link carries the person's private code, which only the script hands out, and only
    // to them. Health Sync keeps it hidden; nobody types or sees it.
    else {
      show(null);
      checkScriptSignIn().then((on) =>
        on
          ? googleSyncCode().then(
              (r) => show(make(r.id, r.code)),
              (err) =>
                show(
                  "",
                  err instanceof TypeError
                    ? "Your link couldn't be made because the Sheet didn't answer. Check the connection and try again."
                    : `Your link couldn't be made. ${err instanceof Error ? err.message : "Please try again."}`,
                ),
            )
          : show(make(id, "")),
      );
    }
    return () => {
      gone = true;
    };
  }, [id, tries]);
  const demo = link === EXAMPLE_LINK;
  return (
    <>
      <section className={s.card} aria-labelledby="connect-link">
        <h2 id="connect-link" tabIndex={-1}>Your sync link</h2>
        {demo && <p className={s.connectNote}>Example link for the test site. The real app shows your own link.</p>}
        {link ? (
          <>
            <p className={s.connectNote}>{demo ? "Copy it to try the steps." : "It's private to you, so paste it only into your own phone."}</p>
            <div className={s.connectCopy}>
              <CopyButton value={link} label="Copy link" />
            </div>
          </>
        ) : (
          <>
            <p className={s.connectNote} role={link === null ? "status" : "alert"}>
              {link === null ? "Making your link…" : problem}
            </p>
            {link === "" && id && (
              <div className={s.connectCopy}>
                <button type="button" className="primary-button" onClick={() => setTries((n) => n + 1)}>
                  Try again
                </button>
              </div>
            )}
          </>
        )}
      </section>
      <section className={s.card} aria-labelledby="connect-steps">
        <h2 id="connect-steps">Steps</h2>
        <ol className={s.connectSteps}>
          <li>Install the Health Sync app on your iPhone. For now it goes on from Xcode on a Mac.</li>
          <li>On your iPhone, open this page and tap <strong>Copy link</strong>.</li>
          <li>
            Open Health Sync and tap the gear at the top right. Paste the link under <strong>Quick setup</strong>, tap{" "}
            <strong>Use this link</strong>, then <strong>Done</strong>.
          </li>
          <li>
            When Apple Health asks what to share, tap <strong>Turn On All</strong>, then <strong>Allow</strong>.
          </li>
          <li>
            Tap <strong>Sync now</strong>. Your activity shows here.
          </li>
          <li>
            To keep it syncing on its own, leave <strong>Background App Refresh</strong> on in iPhone Settings and
            don&apos;t swipe Health Sync away in the app switcher. It also syncs each time you open it.
          </li>
        </ol>
      </section>
    </>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [note, setNote] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNote("Copied");
    } catch {
      setNote("Couldn't copy. Try again in Safari.");
    }
    setTimeout(() => setNote(""), 2500);
  }
  return (
    <>
      <button type="button" className="primary-button health-copy-button" onClick={copy} disabled={!value}>
        {label}
      </button>{" "}
      <span className="hint" role="status">
        {note}
      </span>
    </>
  );
}
