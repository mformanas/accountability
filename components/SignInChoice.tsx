"use client";

import { useEffect, useState } from "react";
import { checkScriptSignIn } from "@/lib/googleAuth";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import { NameSignIn } from "@/components/NameSignIn";
import { SkipIfSignedIn } from "@/components/RequireUser";

/** The real page's sign-in: with Google once that is on, and until then by typing a name. */
export function SignInChoice() {
  // No client ID built in: the name card, with no wait.
  const [google, setGoogle] = useState<boolean | null>(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? null : false);
  useEffect(() => {
    checkScriptSignIn().then(setGoogle);
  }, []);
  if (google === null) return null;
  return (
    <>
      <SkipIfSignedIn />
      {google ? <GoogleSignIn /> : <NameSignIn />}
    </>
  );
}
