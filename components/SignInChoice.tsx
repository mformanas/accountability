"use client";

import { useEffect, useState } from "react";
import { checkScriptSignIn, takeSignInReturn, type SignInReturn } from "@/lib/googleAuth";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import { NameSignIn } from "@/components/NameSignIn";
import { SkipIfSignedIn } from "@/components/RequireUser";

/** The real page's sign-in: with Google once that is on, and until then by typing a name. */
export function SignInChoice() {
  // No client ID built in: the name card, with no wait.
  const [google, setGoogle] = useState<boolean | null>(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? null : false);
  const [back, setBack] = useState<SignInReturn | null>(null);
  useEffect(() => {
    // First, before anything else runs: take Google's answer out of the address.
    if (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID) setBack(takeSignInReturn());
    checkScriptSignIn().then(setGoogle);
  }, []);
  if (google === null) return null;
  return (
    <>
      {!(back && "token" in back) && <SkipIfSignedIn />}
      {google ? <GoogleSignIn back={back} /> : <NameSignIn />}
    </>
  );
}
