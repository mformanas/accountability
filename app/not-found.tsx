import Link from "next/link";
import { BackToCalendar } from "@/components/BackToCalendar";

/** An old or mistyped address (such as the removed /habit/ and /library/ pages). Back arrow and the title on its plate, top left, like every page. */
export default function NotFound() {
  return (
    <div className="goals-page">
      <div className="goals-page-head">
        <BackToCalendar />
        <h1 className="goals-page-title">Not found</h1>
      </div>
      <p>
        That page doesn&apos;t exist, or it belongs to someone else. <Link href="/">Go home</Link>.
      </p>
    </div>
  );
}
