"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isDemo } from "@/lib/demo";

export function GoalsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace(`/?goals=1${isDemo() ? "&demo=1" : ""}`);
  }, [router]);
  return <p className="hint">Opening your goals…</p>;
}
