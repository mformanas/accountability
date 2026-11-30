import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { Tracker } from "@/components/Tracker";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return (
    <>
      <h1 className="visually-hidden">Your calendar</h1>
      <Tracker />
    </>
  );
}
