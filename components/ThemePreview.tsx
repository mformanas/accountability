"use client";

import { useEffect, useState } from "react";
import { currentTheme, isAnime } from "@/lib/theme";

/** A thin strip that shows only while a theme preview is on, with a way back to the current look. */
export function ThemePreview() {
  const [theme, setTheme] = useState<"classic" | "manga" | "anime">("classic");
  useEffect(() => setTheme(currentTheme() === "manga" ? (isAnime() ? "anime" : "manga") : "classic"), []);
  if (theme === "classic") return null;
  return (
    <p className="theme-preview" role="note">
      <span>You&rsquo;re previewing {theme === "anime" ? "the anime theme" : "the comic theme"}.</span>
      <a href="?theme=classic">Back to the current look</a>
    </p>
  );
}
