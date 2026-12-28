"use client";

import { useEffect, useState } from "react";
import { currentTheme } from "@/lib/theme";

/** A thin strip that shows only while the poster theme preview is on, with a way back to the current look. */
export function ThemePreview() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(currentTheme() === "poster"), []);
  if (!on) return null;
  return (
    <p className="theme-preview" role="note">
      <span>You&rsquo;re previewing the poster theme.</span>
      <a href="?theme=classic">Back to the current look</a>
    </p>
  );
}
