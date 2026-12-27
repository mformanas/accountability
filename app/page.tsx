import { RequireUser } from "@/components/RequireUser";
import { Tracker } from "@/components/Tracker";

export default function Home() {
  return (
    <RequireUser>
      <Tracker />
    </RequireUser>
  );
}
