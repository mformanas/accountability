import Link from "next/link";
import { BackToCalendar } from "@/components/BackToCalendar";

/** An old or mistyped address (such as the removed /habit/ and /library/ pages). Back arrow top left, like every page. */
export default function NotFound() {
  return (
    <div className="narrow">
      <div className="title-row detail-title">
        <BackToCalendar />
        <h1>Not found</h1>
      </div>
      <p>
        That page doesn&apos;t exist, or it belongs to someone else. <Link href="/">Go home</Link>.
      </p>
    </div>
  );
}
