// Look and feel. The comic ("manga") look is the app's base look: data-theme="manga" on <html>, styled by
// app/theme-manga.css on top of app/globals.css. His real data at the root shows it as is. The demo (?demo=1) adds
// one of the two design systems, Poster or Woodblock, on top (lib/demoStyle.ts, docs/DESIGN-SYSTEMS.md).
// ?mode=light or ?mode=dark forces that colour scheme (kept while browsing); ?mode=auto goes back to the device.

/** The looks' fonts, all under the SIL Open Font License. Added by the script below, so the first paint doesn't wait for
 *  them (lib/firstPaint.ts). */
const FONTS = [
  "https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800;900&family=Rajdhani:wght@600;700&family=Orbitron:wght@600;800&family=Exo+2:wght@500;700&display=swap",
  "https://fonts.googleapis.com/css2?family=Bangers&family=M+PLUS+Rounded+1c:wght@400;500;700;800&display=swap",
];

/** Runs in <head> before the page paints, so the look and colour scheme show with no flash. Kept tiny and dependency free. */
export const THEME_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;d.setAttribute("data-theme","manga");var u=new URL(location.href);d.setAttribute("data-demo","");var ds=u.searchParams.get("style");if(ds!=="wood"&&ds!=="poster")try{ds=localStorage.getItem("demo-style")}catch(e){}d.setAttribute("data-dtheme",ds==="wood"?"wood":"poster");var mk="accountability:mode",qm=u.searchParams.get("mode");if(qm==="light"||qm==="dark")localStorage.setItem(mk,qm);else if(qm==="auto")localStorage.removeItem(mk);var m=localStorage.getItem(mk);if(m==="light"||m==="dark"){d.setAttribute("data-mode",m);d.style.colorScheme=m;var fix=function(){for(var i=0;i<document.styleSheets.length;i++){var r;try{r=document.styleSheets[i].cssRules}catch(e){continue}(function walk(rs){for(var j=0;j<rs.length;j++){var x=rs[j];if(x.media&&x.media.mediaText.indexOf("prefers-color-scheme")>-1){var t=x.media.mediaText;var dk=t.indexOf("dark")>-1;x.media.mediaText=(dk===(m==="dark"))?"all":"not all"}if(x.cssRules)walk(x.cssRules)}})(r)}};fix();document.addEventListener("DOMContentLoaded",fix);window.addEventListener("load",fix);document.addEventListener("load",fix,true);new MutationObserver(fix).observe(document.head,{childList:true})}${JSON.stringify(FONTS)}.forEach(function(h){var l=document.createElement("link");l.rel="stylesheet";l.href=h;document.head.appendChild(l)});}catch(e){}})();`;

/** "manga" once the boot script has run (always, in a browser); "classic" while the page is built on the server. */
export function currentTheme(): "classic" | "manga" {
  if (typeof document === "undefined") return "classic";
  return document.documentElement.getAttribute("data-theme") === "manga" ? "manga" : "classic";
}
