"use client";

import { useEffect, useState } from "react";
import { currentTheme, isAnime } from "@/lib/theme";

/**
 * A thin strip that showed while a theme preview was on, with a way back to the current look. Turned off on
 * Dec 28 at his ask so the previews look exactly like the real thing; ?theme=classic still goes back.
 */
const SHOW_STRIP = false;

export function ThemePreview() {
  const [theme, setTheme] = useState<"classic" | "manga" | "anime">("classic");
  useEffect(() => setTheme(currentTheme() === "manga" ? (isAnime() ? "anime" : "manga") : "classic"), []);
  if (!SHOW_STRIP || theme === "classic") return null;
  return (
    <p className="theme-preview" role="note">
      <span>You&rsquo;re previewing {theme === "anime" ? "the anime theme" : "the comic theme"}.</span>
      <a href="?theme=classic">Back to the current look</a>
    </p>
  );
}
