import Link from "next/link";

export default function NotFound() {
  return (
    <div className="narrow">
      <h1>Not found</h1>
      <p>
        That page doesn&apos;t exist, or it belongs to someone else. <Link href="/">Go to your calendar</Link>.
      </p>
    </div>
  );
}
