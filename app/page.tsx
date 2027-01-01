import { GoalProgressView } from "@/components/GoalProgressView";
import { RequireUser } from "@/components/RequireUser";

/**
 * The dashboard, his first page (Dec 30 call). Jan 1 (his words): "make sure the new design on demo is the main
 * design", "not the old comic style". His real data uses the demo's dashboard; logging is at /log/ from the menu.
 */
export default function Dashboard() {
  return (
    <div className="narrow">
      <RequireUser>
        <GoalProgressView />
      </RequireUser>
    </div>
  );
}
