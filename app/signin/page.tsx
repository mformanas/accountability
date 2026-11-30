import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions, devLoginEnabled, googleEnabled } from "@/lib/auth";
import { DevSignInForm, GoogleSignInButton } from "@/components/AuthButtons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in · Accountability" };

const ERRORS: Record<string, string> = {
  AccessDenied: "That account isn't allowed to use this app. Ask the owner to add your email.",
  CredentialsSignin: "Enter a valid email address.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await getServerSession(authOptions)) redirect("/");
  const { error } = await searchParams;

  return (
    <div className="narrow signin">
      <h1>Stay on track, one day at a time</h1>
      <p>Tick off your daily habits and see your progress on a calendar. Your data is yours alone.</p>
      {error && (
        <p role="alert" className="error">
          {ERRORS[error] ?? "Sign-in didn't work. Please try again."}
        </p>
      )}
      <div className="card">
        {googleEnabled && <GoogleSignInButton />}
        {devLoginEnabled && <DevSignInForm />}
        {!googleEnabled && !devLoginEnabled && (
          <p>
            Sign-in isn&apos;t set up yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (see the README), or set
            DEV_LOGIN=true for local development.
          </p>
        )}
      </div>
    </div>
  );
}
