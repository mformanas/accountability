"use client";

import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { isNewDemo } from "@/lib/demo";
import { knownStanding, needsWelcome } from "@/lib/onboarding";
import { useCurrentUser } from "@/lib/session";
import { PageLoader } from "@/components/PageLoader";

/** Shows its content only once someone is signed in on this browser; otherwise goes to the sign-in page. */
export function RequireUser({ children }: { children: React.ReactNode }) {
  const user = useCurrentUser();
  const router = useRouter();
  // Anyone with no goals and nothing logged goes through the first-time setup before any page opens (lib/onboarding.ts).
  // Someone who has been here before sees the page at once, while the Sheet is asked again behind it.
  const [stands, setStands] = useState(() => (user ? knownStanding() : undefined));
  useEffect(() => {
    if (user === undefined) return;
    if (user === null && !isNewDemo()) {
      router.replace("/signin/");
      return;
    }
    setStands(knownStanding());
    let live = true;
    needsWelcome().then(
      (needs) => {
        if (!live) return;
        if (needs) router.replace(isNewDemo() ? "/welcome/?demo=new" : "/welcome/");
        else setStands(knownStanding() ?? "done");
      },
      // Couldn't tell (no connection): the page opens and says what it can't load.
      () => live && setStands((s) => s ?? "before"),
    );
    return () => {
      live = false;
    };
  }, [user, router]);
  if (!user || !stands) return <PageLoader />;
  // Drawn afresh if the Sheet says otherwise than this device remembered.
  return <Fragment key={stands}>{children}</Fragment>;
}

/** On the name page: someone already in goes straight to the calendar. */
export function SkipIfSignedIn() {
  const user = useCurrentUser();
  const router = useRouter();
  useEffect(() => {
    if (user) router.replace("/");
    else if (user === null && isNewDemo()) router.replace("/welcome/?demo=new");
  }, [user, router]);
  return null;
}
