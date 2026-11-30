import { NameForm } from "@/components/AuthButtons";
import { SkipIfSignedIn } from "@/components/RequireUser";

export const metadata = { title: "Who's here? · Accountability" };

export default function SignInPage() {
  return (
    <div className="narrow signin">
      <SkipIfSignedIn />
      <p className="mascot" aria-hidden="true">
        🐣
      </p>
      <h1>Stay on track, one day at a time</h1>
      <p>Tick off your daily habits and see your progress on a calendar. Each name keeps its own checklist.</p>
      <div className="card">
        <NameForm />
      </div>
    </div>
  );
}
