// Look-and-feel themes. The current look is the default. Two previews are off unless asked for, both built on
// the manga theme's styles: "manga" (the comic version, also opened with ?theme=comic) and "anime" (the TV anime
// version, which adds data-anime to <html>). Opening any page with ?theme=comic, ?theme=manga or ?theme=anime
// turns one on in this browser, ?theme=classic turns it off. The choice is kept in this browser's storage.
// While a preview is on, every address the app moves to carries ?theme=comic or ?theme=anime, so the address
// bar always shows what is on screen and a reload or a copied link opens the same look.

export const THEME_KEY = "accountability:theme";
/** Which running drawing is being tried in the comic preview (?run=spike|serpent|watch; ?run=current clears it). */
export const RUN_ART_KEY = "accountability:runart";
export type Theme = "classic" | "manga";

/** Fonts the manga theme needs, loaded only when it is on. Both are under the SIL Open Font License. */
export const MANGA_FONTS =
  "https://fonts.googleapis.com/css2?family=Bangers&family=Dela+Gothic+One&family=M+PLUS+Rounded+1c:wght@400;500;700;800&display=swap";

/** Runs in <head> before the page paints, so the chosen theme shows with no flash. Kept tiny and dependency free. */
export const THEME_BOOT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_KEY)};var q=new URLSearchParams(location.search).get("theme");if(q==="comic")q="manga";if(q==="manga"||q==="classic"||q==="anime")localStorage.setItem(k,q);var v=localStorage.getItem(k);if(v==="manga"||v==="anime"){document.documentElement.setAttribute("data-theme","manga");if(v==="anime")document.documentElement.setAttribute("data-anime","");var t=v==="anime"?"anime":"comic",h=history,rk=${JSON.stringify("accountability:runart")},rq=new URLSearchParams(location.search).get("run");if(/^(spike|serpent|watch|blur|road|beat|dash|tape|ninja)$/.test(rq||""))localStorage.setItem(rk,rq);if(rq==="current")localStorage.removeItem(rk);var r=localStorage.getItem(rk),f=function(u){try{var x=new URL(u,location.href);if(x.origin!==location.origin)return u;x.searchParams.set("theme",t);if(r)x.searchParams.set("run",r);else x.searchParams.delete("run");return x.pathname+x.search+x.hash}catch(e){return u}};["pushState","replaceState"].forEach(function(m){var o=h[m];h[m]=function(s,n,u){return o.call(h,s,n,u==null?u:f(u))}});h.replaceState(h.state,"",location.href);var l=document.createElement("link");l.rel="stylesheet";l.href=${JSON.stringify(MANGA_FONTS)};document.head.appendChild(l);}}catch(e){}})();`;

export function currentTheme(): Theme {
  if (typeof document === "undefined") return "classic";
  const v = document.documentElement.getAttribute("data-theme");
  return v === "manga" ? "manga" : "classic";
}

/** True when the anime version of the manga theme is on. */
export function isAnime(): boolean {
  return typeof document !== "undefined" && document.documentElement.hasAttribute("data-anime");
}
