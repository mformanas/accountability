import { Welcome } from "@/components/Welcome";

export const metadata = { title: "Welcome · Accountability" };

/** First-time setup (lib/onboarding.ts says who it is for); anyone else goes to their dashboard. */
export default function WelcomePage() {
  return <Welcome />;
}
