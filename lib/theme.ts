// Look and feel. Since Dec 28 the comic look (the "manga" theme's styles, data-theme="manga" on <html>) is the
// app's only look. The earlier classic look is kept in git: commit 7c79286 is the last version where it is the default.
// Dec 29 preview: ?mode=light or ?mode=dark forces that look (kept while browsing); ?mode=auto goes back to
// following the device. The anime preview was removed. Old ?theme= and ?run= addresses still open, and the boot script tidies them away.

export const THEME_KEY = "accountability:theme";
/** Which running drawing is being tried in the comic preview (?run=spike|serpent|watch; ?run=current clears it). */
export const RUN_ART_KEY = "accountability:runart";
export type Theme = "classic" | "manga";

/** Fonts the manga theme needs, loaded only when it is on. Both are under the SIL Open Font License. */
export const MANGA_FONTS =
  "https://fonts.googleapis.com/css2?family=Bangers&family=Dela+Gothic+One&family=M+PLUS+Rounded+1c:wght@400;500;700;800&display=swap";

/** Runs in <head> before the page paints, so the chosen theme shows with no flash. Kept tiny and dependency free. */
export const THEME_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;d.setAttribute("data-theme","manga");localStorage.removeItem(${JSON.stringify(THEME_KEY)});localStorage.removeItem(${JSON.stringify("accountability:runart")});var u=new URL(location.href);if(u.searchParams.has("theme")||u.searchParams.has("run")){u.searchParams.delete("theme");u.searchParams.delete("run");history.replaceState(history.state,"",u.pathname+u.search+u.hash)}var mk="accountability:mode",qm=u.searchParams.get("mode");if(qm==="light"||qm==="dark")localStorage.setItem(mk,qm);else if(qm==="auto")localStorage.removeItem(mk);var m=localStorage.getItem(mk);if(m==="light"||m==="dark"){d.setAttribute("data-mode",m);d.style.colorScheme=m;var fix=function(){for(var i=0;i<document.styleSheets.length;i++){var r;try{r=document.styleSheets[i].cssRules}catch(e){continue}(function walk(rs){for(var j=0;j<rs.length;j++){var x=rs[j];if(x.media&&x.media.mediaText.indexOf("prefers-color-scheme")>-1){var t=x.media.mediaText;var dk=t.indexOf("dark")>-1;x.media.mediaText=(dk===(m==="dark"))?"all":"not all"}if(x.cssRules)walk(x.cssRules)}})(r)}};fix();document.addEventListener("DOMContentLoaded",fix);window.addEventListener("load",fix);document.addEventListener("load",fix,true);new MutationObserver(fix).observe(document.head,{childList:true})}var l=document.createElement("link");l.rel="stylesheet";l.href=${JSON.stringify(MANGA_FONTS)};document.head.appendChild(l);}catch(e){}})();`;

export function currentTheme(): Theme {
  if (typeof document === "undefined") return "classic";
  const v = document.documentElement.getAttribute("data-theme");
  return v === "manga" ? "manga" : "classic";
}

/** The anime preview was removed on Dec 28; kept so older callers read false. */
export function isAnime(): boolean {
  return false;
}
