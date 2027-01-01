import { Welcome } from "@/components/Welcome";

export const metadata = { title: "Welcome · Accountability" };

/** First-time setup. Demo only for now (?demo=new); anyone else goes to their dashboard. */
export default function WelcomePage() {
  return <Welcome />;
}
