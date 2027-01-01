"use client";

import { useEffect, useState } from "react";
import { checkScriptSignIn } from "@/lib/googleAuth";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import { SkipIfSignedIn } from "@/components/RequireUser";

/** The sign-in page: Google's when Google sign-in is on (real page only), otherwise the name page as before. */
export function SignInChoice({ name }: { name: React.ReactNode }) {
  // No client ID built in: the name page, exactly as before, with no wait.
  const [google, setGoogle] = useState<boolean | null>(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? null : false);
  useEffect(() => {
    checkScriptSignIn().then(setGoogle);
  }, []);
  if (google === null) return null;
  return google ? (
    <>
      <SkipIfSignedIn />
      <GoogleSignIn />
    </>
  ) : (
    <>{name}</>
  );
}
