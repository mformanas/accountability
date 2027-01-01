import { NameForm } from "@/components/AuthButtons";
import { SignInChoice } from "@/components/SignInChoice";
import { SkipIfSignedIn } from "@/components/RequireUser";

export const metadata = { title: "Who's here? · Accountability" };

export default function SignInPage() {
  return (
    <SignInChoice
      name={
        <div className="narrow signin">
          <SkipIfSignedIn />
          <p className="mascot" aria-hidden="true">
            🐣
          </p>
          <h1>Stay on track, one day at a time</h1>
          <p>Track your daily habits, see your totals add up and cheer on friends. Each name keeps its own list.</p>
          <div className="card">
            <NameForm />
          </div>
        </div>
      }
    />
  );
}
