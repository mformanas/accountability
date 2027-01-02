import type { CSSProperties, ReactNode } from "react";
import { NinjaGuide } from "./NinjaGuide";
import log from "./QuickLogPage.module.css";
import css from "./Welcome.module.css";

/**
 * The first screen (Jan 1, his call): "i want google sign in". The ninja's welcome and one card with one button, the
 * same on the real sign-in page (components/GoogleSignIn.tsx, with Google's own button) and in the demo's setup
 * (components/Welcome.tsx, where nobody signs in).
 */
export function SignInCard({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <section className={`${log.card} ${css.card}`} aria-labelledby="signin-google">
      <h2 id="signin-google" tabIndex={-1}>
        Sign in
      </h2>
      <p className={css.line}>Your goals and everything you log stay with your Google account. There&apos;s no new password or code to remember.</p>
      {note}
      <div className={`${log.saveRow} ${css.actions}`}>{children}</div>
    </section>
  );
}

const HUE = "#ffa04a";

/** The real sign-in page around its card: the setup's first screen, with the ninja's welcome. */
export function SignInScreen({ children }: { children: ReactNode }) {
  return (
    <div className={`goals-page ${css.page}`}>
      <div className={css.column}>
        <div className="goals-page-head visually-hidden">
          <h1 className="goals-page-title">Welcome</h1>
        </div>
        <div className={`${log.wrap} ${css.wrap}`} style={{ "--title-hue": HUE } as CSSProperties}>
          <WelcomeNinja hue={HUE} />
          {children}
        </div>
      </div>
    </div>
  );
}

/** The ninja runs in and says hello. */
export function WelcomeNinja({ hue }: { hue: string }) {
  return (
    <NinjaGuide arrive hue={hue}>
      <p>
        <strong>Welcome!</strong>
      </p>
      <p>Let&apos;s crush your goals. Log a little every day, stay consistent, and it adds up.</p>
    </NinjaGuide>
  );
}
