import { GoalsRedirect } from "@/components/GoalsRedirect";

export const metadata = { title: "Goals · Accountability" };

/** Dec 30 (his call): goals live in the dashboard's three-dot menu now; this old link opens them there. */
export default function GoalsPage() {
  return <GoalsRedirect />;
}
