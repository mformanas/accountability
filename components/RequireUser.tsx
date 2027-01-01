"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isNewDemo } from "@/lib/demo";
import { needsWelcome } from "@/lib/onboarding";
import { useCurrentUser } from "@/lib/session";
import { PageLoader } from "@/components/PageLoader";

/** Shows its content only once someone has typed a name in this browser; otherwise goes to the name page. */
export function RequireUser({ children }: { children: React.ReactNode }) {
  const user = useCurrentUser();
  const router = useRouter();
  // The demo's new person goes through the first-time setup before any page opens (lib/onboarding.ts).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (user === undefined) return;
    if (!isNewDemo()) {
      if (user === null) router.replace("/signin/");
      return;
    }
    let live = true;
    needsWelcome().then((needs) => {
      if (!live) return;
      if (needs) router.replace("/welcome/?demo=new");
      else setReady(true);
    });
    return () => {
      live = false;
    };
  }, [user, router]);
  if (!user || (isNewDemo() && !ready)) return <PageLoader />;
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
