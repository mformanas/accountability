"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { demoParam, isDemo } from "@/lib/demo";
import { BackToCalendar } from "@/components/BackToCalendar";
import { HealthView, CopyButton } from "@/components/HealthView";
import { RequireUser } from "@/components/RequireUser";
import s from "./QuickLogPage.module.css";

/** Demo: Connect Apple Health, with only the link and the steps. Real data: the Apple Health page as before. */
export function HealthRoute() {
  const [demo, setDemo] = useState<boolean | null>(null);
  useEffect(() => setDemo(isDemo()), []);
  if (demo === null) return null;
  if (demo) return <ConnectHealth />;
  return (
    <div className="narrow">
      <div className="title-row">
        <BackToCalendar />
        <h1>Apple Health</h1>
      </div>
      <RequireUser>
        <HealthView />
      </RequireUser>
    </div>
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
  return (
    <div className="goals-page">
      <div className="goals-page-head">
        <Link href={`/?demo=${demoParam()}`} className="back-icon" aria-label="Back to Goal progress">
          <span aria-hidden="true">←</span>
        </Link>
        <h1 className="goals-page-title">Connect Apple Health</h1>
      </div>
      <div className={s.wrap} data-tab="health">
        <p className={s.connectLead}>
          Once you connect, your activity will be automatically logged here. For example, the workouts, runs and steps
          your Apple Watch records, and food you log in an app like MyFitnessPal.
        </p>
        <ConnectHealthSteps />
      </div>
    </div>
  );
}

/** The link and the steps, shared with the first-time setup (components/Welcome.tsx). */
export function ConnectHealthSteps() {
  return (
    <>
      <section className={s.card} aria-labelledby="connect-link">
        <h2 id="connect-link">Your sync link</h2>
        <p className={s.connectNote}>Example link for the demo. The real page shows your own link.</p>
        <code className={s.connectLink}>{EXAMPLE_LINK}</code>
        <div className={s.connectCopy}>
          <CopyButton value={EXAMPLE_LINK} label="Copy link" />
        </div>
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
