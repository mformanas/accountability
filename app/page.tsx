import { GoalProgressView } from "@/components/GoalProgressView";
import { RequireUser } from "@/components/RequireUser";

/**
 * Dec 30 (his call): the manga Goal progress page, on his real data, is the app's dashboard and first page. The old
 * Home (Tracker) is gone from here; its logging lives at /log/, reached from the page's three-dot menu. Home's code
 * stays in git (components/Tracker.tsx).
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
