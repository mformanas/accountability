import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { NameForm } from "@/components/AuthButtons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Who's here? · Accountability" };

export default async function SignInPage() {
  if (await getCurrentUser()) redirect("/");

  return (
    <div className="narrow signin">
      <h1>Stay on track, one day at a time</h1>
      <p>Tick off your daily habits and see your progress on a calendar. Each name keeps its own checklist.</p>
      <div className="card">
        <NameForm />
      </div>
    </div>
  );
}
