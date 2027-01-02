// What a page shows from its very first paint until its own content is up (Jan 1). On a slow connection, and right after
// an update, a page used to start out blank: the browser draws nothing before the style files are in, and the ninja's box
// came only with the scripts. So the waiting sign (components/FirstPaint.tsx) is in the page itself, with the few styles
// it needs right here, and scripts/first-paint.mjs moves the style files below it. During the ninja's tour his box is
// there too, saying which page is opening.
//
// It's also the app's one loading animation (Jan 1: a detail page showed two, one after the other, in two places). A page
// that isn't ready asks for it with components/PageLoader.tsx, so it never changes place, also when the browser opens the
// same page a second time, as it does when the app was updated since the dashboard was opened. The pages with a back
// button have that here too, right where the page's own will be.
//
// Jan 2 (his call): the loading drawing is black ink, as in light mode, also when a phone is in dark mode (it used to
// follow the old dark-mode colours and turn white).
import { TOUR_KEY } from "./demo";
import { BASE_PATH } from "./paths";

const W = ':root[data-dtheme="wood"]';

/** The colours are the Poster and Woodblock ones from app/design-tokens.css, written out: that file isn't in yet. */
export const FIRST_PAINT_CSS = `
html{background:#f1c40f;color-scheme:only light}${W}{background:#dcd0b8}
#first-paint{--card:#fffaf0;--ink:#111;--round:0;--back:#fbf3dc;--edge:1.5px;--drop:2px 2px 0 rgba(0,0,0,.2);display:none;visibility:visible;position:fixed;inset:0;z-index:150;pointer-events:none;color:var(--ink)}
${W} #first-paint{--card:#f6eddb;--ink:#22314d;--round:4px 10px 5px 9px;--back:#f3e9d2;--edge:2px;--drop:none}
:root:not([data-up]) #first-paint,:root[data-opening] #first-paint,:root:has(.page-loading) #first-paint{display:block}
:root:not([data-up]) body>main,:root[data-opening] body>main:not(:has(.page-loading)){opacity:0}
:root[data-back="banner"]:not([data-up]),:root:has(.back-icon):has(.page-loading){overflow-y:scroll}
.page-loading{min-height:calc(100vh - 220px)}
#first-paint .fp-back{display:none;position:absolute;top:32px;left:calc((100% - min(1240px,100vw - 32px))/2);width:44px;height:44px;box-sizing:border-box;align-items:center;justify-content:center;font:800 1.3rem/1 "Exo 2",system-ui,sans-serif;text-decoration:none;color:var(--ink);background:var(--back);border:var(--edge) solid var(--ink);border-radius:var(--round);box-shadow:var(--drop);pointer-events:auto}
:root[data-back]:not([data-up]) #first-paint .fp-back{display:flex}
:root[data-back="banner"] #first-paint .fp-back{top:21px}
@media (max-width:640px){#first-paint .fp-back{left:16px}:root[data-back="banner"] #first-paint .fp-back{top:10px}}
#first-paint .visually-hidden{display:none}
#first-paint .ink-loader{position:absolute;inset:0 0 auto;height:min(calc(100vh - 220px),620px);min-height:0}
.ink-loader{display:grid;place-items:center;min-height:calc(100vh - 220px);min-height:calc(100dvh - 220px);color:#141414;--m-paper:#fffdf7}
.ink-loader svg{width:min(340px,84vw);height:auto}
.ink-loader .il-scarf{fill:#ff5a36}
.ink-loader .il-legB,.ink-loader .il-scene{opacity:0}
.ink-loader .il-s1{opacity:1}
.ink-loader .il-spin{transform-box:fill-box;transform-origin:center}
.ink-loader .il-ripple{opacity:0;transform-box:fill-box;transform-origin:center}
.ink-loader .il-sway{transform-box:view-box;transform-origin:140px 80px}
#first-paint .fp-box{display:none;position:absolute;left:50%;bottom:16px;transform:translateX(-50%);box-sizing:border-box;width:min(560px,calc(100vw - 24px));min-height:186px;padding:14px 16px;background:var(--card);border:2px solid var(--ink);border-radius:var(--round);font:600 1.02rem/1.45 "Exo 2",system-ui,sans-serif;pointer-events:auto}
:root[data-tour-box] #first-paint .fp-box{display:block}
#first-paint .fp-box p{margin:0}
#first-paint .fp-box .fp-count{font-size:.88rem;line-height:1.5;font-weight:800;font-variant-numeric:tabular-nums}
#first-paint .fp-box .fp-title{margin:2px 0 4px;padding-right:130px;font:800 1.1rem/1.25 "Orbitron",sans-serif;letter-spacing:.04em;text-transform:uppercase}
#first-paint .fp-box button{position:absolute;top:8px;right:8px;min-height:44px;padding:8px 12px;font:700 .92rem/1.2 "Exo 2",system-ui,sans-serif;letter-spacing:.02em;color:var(--ink);background:var(--card);border:1.5px solid var(--ink);border-radius:var(--round);cursor:pointer}
#first-paint .fp-ninja{--tc:#ffa04a;position:absolute;left:14px;bottom:100%;width:118px}
#first-paint .fp-ninja svg{display:block;width:100%;height:auto;overflow:visible}
#first-paint .fp-ninja .art-legB{opacity:0}
@media (max-width:560px){#first-paint .fp-box{bottom:12px;min-height:202px;padding:12px 14px}#first-paint .fp-box .fp-title{margin-top:21px;padding-right:0}#first-paint .fp-ninja{width:96px}}
@media (prefers-reduced-motion:no-preference){
.ink-loader .il-scene{animation:il-scene 3.6s steps(1) infinite}
.ink-loader .il-s1{animation-delay:0s}
.ink-loader .il-s2{animation-delay:-2.4s}
.ink-loader .il-s3{animation-delay:-1.2s}
.ink-loader .il-lines{animation:il-lines .4s linear infinite}
.ink-loader .il-legA,#first-paint .fp-ninja .art-legA{animation:il-step .24s steps(1) infinite}
.ink-loader .il-legB,#first-paint .fp-ninja .art-legB{animation:il-step .24s steps(1) infinite reverse}
.ink-loader .il-spin{animation:il-spin .3s linear infinite}
.ink-loader .il-bob{animation:il-bob .2s ease-in-out infinite alternate}
.ink-loader .il-sway{animation:il-sway .6s ease-in-out infinite alternate}
.ink-loader .il-ripple{animation:il-ripple .72s ease-out infinite}
}
@keyframes il-scene{0%{opacity:1}33.33%{opacity:0}100%{opacity:0}}
@keyframes il-lines{from{transform:translateX(40px)}to{transform:translateX(-40px)}}
@keyframes il-step{0%{opacity:1}50%{opacity:0}}
@keyframes il-spin{to{transform:rotate(360deg)}}
@keyframes il-bob{from{transform:translateY(0)}to{transform:translateY(-1.5px)}}
@keyframes il-sway{from{transform:rotate(-4deg)}to{transform:rotate(4deg) translateY(-3px)}}
@keyframes il-ripple{from{opacity:.8;transform:scale(.4)}to{opacity:0;transform:scale(1.5)}}
`.trim();

/** Every loop in the sign starts over within this many ms. */
const LOOP = 3600;
const STEP = `var s=document.getElementById("first-paint");if(s&&s.getAnimations)s.getAnimations({subtree:true}).forEach(function(a){a.currentTime=Date.now()%${LOOP}})`;

/** Puts the sign's loops where the clock says, so they carry on from one load of the page to the next. */
export function keepInStep() {
  const sign = document.getElementById("first-paint");
  sign?.getAnimations?.({ subtree: true }).forEach((a) => (a.currentTime = Date.now() % LOOP));
}

/** Runs right after the sign. With the tour on, its box names the page that's opening. Same demo rule as isDemo(). */
export const FIRST_PAINT_SCRIPT = `(function(){var K=${JSON.stringify(TOUR_KEY)},d=document.documentElement;function box(){try{var q=new URLSearchParams(location.search).get("demo"),v=JSON.parse(sessionStorage.getItem(K)||"null");if(!v||!v.to||!(q?q!=="0":sessionStorage.getItem("accountability:demo")==="1"))return;var b=document.querySelector("#first-paint .fp-box");b.querySelector(".fp-count").textContent=v.count||"";b.querySelector(".fp-title").textContent="Opening "+v.to;b.querySelector("button").onclick=function(){sessionStorage.removeItem(K);d.removeAttribute("data-tour-box")};d.setAttribute("data-tour-box","")}catch(e){}}function back(){var p=location.pathname.slice(${BASE_PATH.length}),k=p.indexOf("/progress/")===0?"banner":/^\\/(log|goals|health)(\\/|$)/.test(p)?"page":"";if(!k)return d.removeAttribute("data-back");d.setAttribute("data-back",k);var q=new URLSearchParams(location.search).get("demo");if(q)document.querySelector("#first-paint .fp-back").href=${JSON.stringify(BASE_PATH)}+"/?demo="+encodeURIComponent(q)}function on(){back();box();try{${STEP}}catch(e){}}window.__firstPaint=function(){d.removeAttribute("data-up");on()};on()})();`;
