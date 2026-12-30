import { RequireUser } from "@/components/RequireUser";
import { SectionDetail } from "@/components/SectionDetail";

export const metadata = { title: "Goal progress · Accountability" };

/** One section of Goal progress in full, opened by tapping its name on the Goal progress pages (demo for now). */
export default function GoalSectionPage() {
  return (
    <div className="narrow">
      <RequireUser>
        <SectionDetail />
      </RequireUser>
    </div>
  );
}
