import { redirect } from "next/navigation";
import { signupNeedsCode } from "@/lib/auth";
import { getCurrentUser } from "@/lib/session";
import { SignInForm } from "@/components/AuthButtons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in · Accountability" };

export default async function SignInPage() {
  if (await getCurrentUser()) redirect("/");

  return (
    <div className="narrow signin">
      <h1>Stay on track, one day at a time</h1>
      <p>Tick off your daily habits and see your progress on a calendar. Your data is yours alone.</p>
      <div className="card">
        <SignInForm needsCode={signupNeedsCode} />
      </div>
    </div>
  );
}
