"use client";

import { useRouter } from "next/navigation";
import { SOURCE_LABEL, type EntrySource } from "@/lib/entrySource";
import { IconAction } from "./workout/IconAction";

/** Dec 31 (his call): a small tag on a listed entry saying where it came from. Shared by every detail page list. */
export function SourceTag({ src }: { src?: EntrySource }) {
  if (!src) return null;
  return (
    <span className="src-tag" data-src={src}>
      {SOURCE_LABEL[src]}
    </span>
  );
}

/** The shared edit icon that opens an entry on the Log a goal page (only typed entries have one). */
export function EditEntry({ href, label }: { href: string; label: string }) {
  const router = useRouter();
  return <IconAction kind="edit" label={label} className="entry-edit" onClick={() => router.push(href)} />;
}
