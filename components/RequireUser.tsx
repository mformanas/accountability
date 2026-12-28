"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useCurrentUser } from "@/lib/session";
import { InkLoader } from "@/components/InkLoader";

/** Shows its content only once someone has typed a name in this browser; otherwise goes to the name page. */
export function RequireUser({ children }: { children: React.ReactNode }) {
  const user = useCurrentUser();
  const router = useRouter();
  useEffect(() => {
    if (user === null) router.replace("/signin/");
  }, [user, router]);
  if (!user) return <InkLoader />;
  return <>{children}</>;
}

/** On the name page: someone already in goes straight to the calendar. */
export function SkipIfSignedIn() {
  const user = useCurrentUser();
  const router = useRouter();
  useEffect(() => {
    if (user) router.replace("/");
  }, [user, router]);
  return null;
}
