"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isNewDemo } from "@/lib/demo";
import { needsWelcome, setupIsFor } from "@/lib/onboarding";
import { useCurrentUser } from "@/lib/session";
import { PageLoader } from "@/components/PageLoader";

/** Shows its content only once someone has typed a name in this browser; otherwise goes to the name page. */
export function RequireUser({ children }: { children: React.ReactNode }) {
  const user = useCurrentUser();
  const router = useRouter();
  // Someone new goes through the first-time setup before any page opens: the demo's new person, and a new Google
  // account once the setup is on the real page (lib/onboarding.ts).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (user === undefined) return;
    if (!setupIsFor()) {
      if (user === null) router.replace("/signin/");
      return;
    }
    let live = true;
    needsWelcome().then(
      (needs) => {
        if (!live) return;
        if (needs) router.replace(isNewDemo() ? "/welcome/?demo=new" : "/welcome/");
        else setReady(true);
      },
      // Couldn't tell (no connection): the page opens and says what it can't load.
      () => live && setReady(true),
    );
    return () => {
      live = false;
    };
  }, [user, router]);
  if (!user || (setupIsFor() && !ready)) return <PageLoader />;
  return <>{children}</>;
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
