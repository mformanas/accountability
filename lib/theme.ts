// Look and feel, the same on the demo and the real page: data-theme="manga" on <html> is the shared base
// (app/theme-manga.css on top of app/globals.css), and data-dtheme is the chosen design system, Poster or Woodblock
// (lib/demoStyle.ts, app/design-tokens.css, app/demo-styles.css, docs/DESIGN-SYSTEMS.md).
// There is one colour scheme, light, whatever the device is set to (Jan 2, his call): <meta name="color-scheme"> in
// app/layout.tsx, `color-scheme: only light` in the styles, and no prefers-color-scheme rules anywhere.

/** The browser's own bar takes the page's ground, so a phone in dark mode doesn't turn it black. */
export const BAR = { poster: "#f1c40f", wood: "#dcd0b8" } as const;

/** The Game HUD fonts that Poster and Woodblock share (Orbitron, Exo 2), and Bangers, the comic lettering of the
 *  dashboard's top row and nothing else (--ds-font-comic in app/design-tokens.css). All under the SIL Open Font
 *  License. Added by the script below, so the first paint doesn't wait for them (lib/firstPaint.ts). */
const FONTS = [
  "https://fonts.googleapis.com/css2?family=Orbitron:wght@600;800&family=Exo+2:wght@500;700&family=Bangers&display=swap",
];

/** Runs in <head> before the page paints, so the look shows with no flash. Kept tiny and dependency free. */
export const THEME_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;d.setAttribute("data-theme","manga");var u=new URL(location.href);d.setAttribute("data-demo","");var ds=u.searchParams.get("style");if(ds!=="wood"&&ds!=="poster")try{ds=localStorage.getItem("demo-style")}catch(e){}d.setAttribute("data-dtheme",ds==="wood"?"wood":"poster");var mt=document.createElement("meta");mt.name="theme-color";mt.content=ds==="wood"?"${BAR.wood}":"${BAR.poster}";document.head.appendChild(mt);${JSON.stringify(FONTS)}.forEach(function(h){var l=document.createElement("link");l.rel="stylesheet";l.href=h;document.head.appendChild(l)});}catch(e){}})();`;

/** "manga" once the boot script has run (always, in a browser); "classic" while the page is built on the server. */
export function currentTheme(): "classic" | "manga" {
  if (typeof document === "undefined") return "classic";
  return document.documentElement.getAttribute("data-theme") === "manga" ? "manga" : "classic";
}
