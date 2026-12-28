// Look-and-feel themes. The current look is the default; "poster" (old Indian cinema posters) is a preview
// that's off unless asked for. Opening any page with ?theme=poster turns it on in this browser,
// ?theme=classic turns it off. The choice is kept in this browser's storage.

export const THEME_KEY = "accountability:theme";
export type Theme = "classic" | "poster";

/** Fonts the poster theme needs, loaded only when it is on. All three are under the SIL Open Font License. */
export const POSTER_FONTS =
  "https://fonts.googleapis.com/css2?family=Hind:wght@400;500;600;700&family=Rozha+One&family=Yatra+One&display=swap";

/** Runs in <head> before the page paints, so the chosen theme shows with no flash. Kept tiny and dependency free. */
export const THEME_BOOT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_KEY)};var q=new URLSearchParams(location.search).get("theme");if(q==="poster"||q==="classic")localStorage.setItem(k,q);if(localStorage.getItem(k)==="poster"){document.documentElement.setAttribute("data-theme","poster");var l=document.createElement("link");l.rel="stylesheet";l.href=${JSON.stringify(POSTER_FONTS)};document.head.appendChild(l);}}catch(e){}})();`;

export function currentTheme(): Theme {
  if (typeof document === "undefined") return "classic";
  return document.documentElement.getAttribute("data-theme") === "poster" ? "poster" : "classic";
}
