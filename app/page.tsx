import { RequireUser } from "@/components/RequireUser";
import { Tracker } from "@/components/Tracker";

export default function Home() {
  return (
    <RequireUser>
      <h1 className="visually-hidden">Your calendar</h1>
      <Tracker />
    </RequireUser>
  );
}
