// Look-and-feel themes. The current look is the default; "manga" (a shonen manga and anime look) is a preview
// that's off unless asked for. Opening any page with ?theme=manga turns it on in this browser,
// ?theme=classic turns it off. The choice is kept in this browser's storage.

export const THEME_KEY = "accountability:theme";
export type Theme = "classic" | "manga";

/** Fonts the manga theme needs, loaded only when it is on. Both are under the SIL Open Font License. */
export const MANGA_FONTS =
  "https://fonts.googleapis.com/css2?family=Bangers&family=M+PLUS+Rounded+1c:wght@400;500;700;800&display=swap";

/** Runs in <head> before the page paints, so the chosen theme shows with no flash. Kept tiny and dependency free. */
export const THEME_BOOT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_KEY)};var q=new URLSearchParams(location.search).get("theme");if(q==="manga"||q==="classic")localStorage.setItem(k,q);if(localStorage.getItem(k)==="manga"){document.documentElement.setAttribute("data-theme","manga");var l=document.createElement("link");l.rel="stylesheet";l.href=${JSON.stringify(MANGA_FONTS)};document.head.appendChild(l);}}catch(e){}})();`;

export function currentTheme(): Theme {
  if (typeof document === "undefined") return "classic";
  return document.documentElement.getAttribute("data-theme") === "manga" ? "manga" : "classic";
}
