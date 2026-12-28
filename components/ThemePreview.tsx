"use client";

import { useEffect, useState } from "react";
import { currentTheme } from "@/lib/theme";

/** A thin strip that shows only while a theme preview is on, with a way back to the current look. */
export function ThemePreview() {
  const [theme, setTheme] = useState<"classic" | "manga" | "motion">("classic");
  useEffect(() => setTheme(currentTheme()), []);
  if (theme === "classic") return null;
  return (
    <p className="theme-preview" role="note">
      <span>You&rsquo;re previewing {theme === "manga" ? "the manga theme" : "the motion look"}.</span>
      <a href="?theme=classic">Back to the current look</a>
    </p>
  );
}
