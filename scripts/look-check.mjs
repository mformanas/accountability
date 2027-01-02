// The before-and-after picture check (Jan 2, Manas: "Why are you making so many mistakes after creating a design system?").
// Opens every page and every pop-up of two builds side by side, in Poster and Woodblock, at laptop and phone width (and
// the pages once more in between), and keeps a picture of every place where the two look different.
// .github/workflows/look.yml runs it on every push to test, against what the real app has, and docs/DESIGN-SYSTEMS.md says
// how to read it. It uses the Chrome that is already on GitHub's machines and adds no package:
//   node scripts/look-check.mjs <before/out> <after/out> <folder for the pictures> [base path]
//   node scripts/look-check.mjs --report <that folder>     writes the report once every part is in
// LOOK_PART=2/6 takes every sixth page, so several machines can share the work.
// Both builds have to be test-site builds (sample data). The clock, the random numbers and the moving drawings are held
// still, so two builds of the same code give the same pictures.
import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";

if (process.argv[2] === "--report") {
  report(process.argv[3]);
  process.exit(0);
}
const [BEFORE, AFTER, OUT, BASE = ""] = process.argv.slice(2);
const [PART, PARTS] = (process.env.LOOK_PART || "1/1").split("/").map(Number);
const LANES = +(process.env.LOOK_LANES || 6);
const ONLY = process.env.LOOK_ONLY ? new RegExp(process.env.LOOK_ONLY) : null;
const NOW = "2027-01-02T15:30:00";
const SIZES = { laptop: [1440, 900], phone: [390, 844], narrow: [768, 1024] };
const VARIANTS = ["poster", "wood"].flatMap((style) => Object.keys(SIZES).map((size) => ({ style, size, key: `${style}-${size}` })));

/** Every page. `then`: what to press first, by its words. `deep`: also press every control on it and keep each pop-up,
 *  panel and form that opens. New pages and steps go here. (?demo= also works on builds from before Jan 2.) */
const PAGES = [
  { name: "Dashboard", url: "/?demo=1", deep: true },
  { name: "Dashboard, an older day", url: "/?demo=1&day=2026-12-29" },
  { name: "Dashboard, empty", url: "/?demo=empty" },
  ...["steps", "weight", "homemeal", "rings"].map((i) => ({ name: `Daily goals, ${i}`, url: `/progress/section/?s=daily&item=${i}&demo=1`, deep: i === "steps" })),
  ...["run", "ride", "swim"].map((i) => ({ name: `Cardio, ${i}`, url: `/progress/section/?s=cardio&item=${i}&demo=1`, deep: i === "run" })),
  { name: "Strength", url: "/progress/section/?s=strength&demo=1", deep: true },
  { name: "Nutrition", url: "/progress/section/?s=nutrition&demo=1", deep: true },
  { name: "Daily goals, empty", url: "/progress/section/?s=daily&demo=empty" },
  ...["daily", "meal", "cardio", "strength"].map((t) => ({ name: `Log a goal, ${t}`, url: `/log/?tab=${t}&demo=1`, deep: true })),
  { name: "Log a goal, new workout", url: "/log/?tab=strength&demo=1", then: ["^(start|log) a new workout|^new workout"], deep: true },
  { name: "Set goals", url: "/goals/?demo=1", deep: true },
  { name: "Set goals, calendar", url: "/goals/?demo=1#calendar", then: ["^calendar$"], deep: true },
  { name: "Connect Apple Health", url: "/health/?demo=1" },
  { name: "Sign in", url: "/signin/?plain=1" },
  { name: "Page not found", url: "/nope/?demo=1" },
  { name: "Setup, start", url: "/welcome/?demo=new", deep: true },
  ...[1, 2, 3, 4, 5].map((n) => ({ name: `Setup, ${n} on`, url: "/welcome/?demo=new", then: Array(n).fill("continue with google|^next$|^skip$|^not now$|^i don't|^no race") })),
  { name: "Tour", url: "/?demo=1", then: ["^more$", "take the tour"] },
  ...[1, 2, 3, 4].map((n) => ({ name: `Tour, ${n} on`, url: "/?demo=1", then: ["^more$", "take the tour", ...Array(n).fill("^next$")] })),
  { name: "Components", url: "/design/?demo=1", deep: true },
].filter((p) => !ONLY || ONLY.test(p.name)).filter((_, i) => i % PARTS === PART - 1);

/* ---------- the two sites ---------- */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".txt": "text/plain", ".glb": "model/gltf-binary", ".ico": "image/x-icon" };
const serve = (root) =>
  new Promise((ok) => {
    const s = createServer((q, r) => {
      let p = decodeURIComponent(new URL(q.url, "http://x").pathname);
      p = p.startsWith(BASE) ? p.slice(BASE.length) : p;
      let f = join(root, normalize(p));
      if (!f.startsWith(normalize(root))) return r.writeHead(403).end();
      if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
      let code = 200;
      if (!existsSync(f)) { f = join(root, "404.html"); code = 404; }
      r.writeHead(code, { "content-type": TYPES[extname(f)] ?? "application/octet-stream", "cache-control": "max-age=600" });
      createReadStream(f).pipe(r);
    }).listen(0, "127.0.0.1", () => ok(`http://127.0.0.1:${s.address().port}${BASE}`));
  });

/* ---------- Chrome ---------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${mkdtempSync(join(tmpdir(), "look-"))}`, "--no-first-run", "--hide-scrollbars", "--force-device-scale-factor=1", "--font-render-hinting=none", "--disable-lcd-text", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((ok, no) => {
  let t = "";
  chrome.stderr.on("data", (d) => { t += d; const m = /ws:\/\/\S+/.exec(t); if (m) ok(m[0]); });
  chrome.on("error", no);
  setTimeout(() => no(new Error("Chrome did not start: " + t.slice(0, 400))), 20000);
});
const ws = new WebSocket(wsUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0;
const waiting = new Map(), heard = new Set();
/** A page that asks before it is left ("unsaved changes") is let go, or nothing else on it would answer. */
heard.add((m) => { if (m.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: true }, m.sessionId).catch(() => {}); });
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); }
  else for (const h of heard) h(m);
};
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const late = setTimeout(() => no(new Error(`${method} took too long`)), 60000); waiting.set(++id, [(r) => { clearTimeout(late); ok(r); }, (e) => { clearTimeout(late); no(e); }]); ws.send(JSON.stringify({ id, method, params, sessionId })); });

/** In the page before anything else: the clock and the random numbers start the same every time. */
const STILL = `(()=>{const D=Date,at=new D("${NOW}").getTime(),t0=D.now(),now=()=>at+(D.now()-t0);window.Date=class extends D{constructor(...a){a.length?super(...a):super(now())}static now(){return now()}};let s=7;Math.random=()=>(s=(s*16807)%2147483647)/2147483647;
addEventListener("DOMContentLoaded",()=>{const e=document.createElement("style");e.textContent="canvas{visibility:hidden!important}*{caret-color:transparent!important;scroll-behavior:auto!important}";document.head.append(e)})})()`;
/** In the page: what every control is called, and pressing one. */
const TOOLS = `window.__look??=(()=>{const vis=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>1&&r.height>1&&!e.disabled&&c.visibility!=="hidden"&&!e.closest("#first-paint,.demo-banner,[inert]")};
const name=e=>(e.getAttribute("aria-label")||e.innerText||e.textContent||"").replace(/\\s+/g," ").trim().slice(0,70);
const top=()=>[...document.querySelectorAll("dialog[open],[role=dialog],[role=menu],[role=listbox],[popover]")].filter(e=>{const r=e.getBoundingClientRect();return r.width>1&&r.height>1}).pop();
const all=(w)=>[...(w||document).querySelectorAll("button,[role=tab],[role=option],[role=menuitem],[role=menuitemradio],summary,input[type=date],.tc-chart-col,tr.row-open")].filter(vis);
const sig=()=>{const t=top();return (t?name(t).slice(0,40)+t.className:"")+"|"+document.querySelectorAll("main *").length};
const html=()=>document.querySelector("main").innerHTML.length+document.body.innerText;
return{vis,name,top,sig,html,list:()=>{const seen=new Set(),r=[];for(const e of all()){const n=name(e),k=n.replace(/\\d+/g,"#");if(!n||seen.has(k)||/sign out|take the tour|^show:|continue with google/i.test(n))continue;seen.add(k);r.push(n)}return r},
press:(t,exact)=>{const re=exact?null:new RegExp(t,"i"),w=top(),hit=x=>[...x].find(e=>vis(e)&&(exact?name(e)===t:re.test(name(e)))),e=hit((w||document).querySelectorAll("button,a,[role=tab],[role=option],[role=menuitem],[role=menuitemradio],summary,.tc-chart-col,tr.row-open"))||hit(document.querySelectorAll("button,a,[role=tab],[role=menuitem]"));if(!e)return false;e.scrollIntoView({block:"center"});e.click?e.click():e.dispatchEvent(new MouseEvent("click",{bubbles:true}));return true},
rest:async()=>{await document.fonts.ready;for(const a of document.getAnimations())try{const t=a.effect.getComputedTiming();if(t.endTime===Infinity){a.pause();a.currentTime=0}else a.finish()}catch{}document.activeElement?.blur?.();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}}})();`;

class Tab {
  static async open() {
    const t = new Tab();
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId, width: 1440, height: 900 });
    t.ctx = browserContextId;
    t.s = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
    await t.do("Page.enable");
    await t.do("Emulation.setTimezoneOverride", { timezoneId: "America/Los_Angeles" });
    await t.do("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }, { name: "prefers-color-scheme", value: "light" }] });
    await t.do("Page.addScriptToEvaluateOnNewDocument", { source: STILL });
    return t;
  }
  do(m, p) { return send(m, p, this.s); }
  async eval(expression) {
    const r = await this.do("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.slice(0, 300) ?? "page error");
    return r.result.value;
  }
  async size(w, h) { await this.do("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 }); }
  async go(url) {
    const loaded = new Promise((ok) => { const h = (m) => { if (m.sessionId === this.s && m.method === "Page.loadEventFired") { heard.delete(h); ok(); } }; heard.add(h); setTimeout(() => { heard.delete(h); ok(); }, 15000); });
    await this.do("Page.navigate", { url });
    await loaded;
    await this.ready();
  }
  async ready() {
    for (let i = 0; i < 80; i++) {
      if (await this.eval(`document.readyState==="complete"&&document.documentElement.hasAttribute("data-up")&&!document.querySelector(".page-loading")`).catch(() => false)) break;
      await sleep(100);
    }
    await this.settle();
  }
  /** Until nothing on the page changes for a moment (numbers roll, charts draw). */
  async settle() {
    await this.eval(`new Promise(ok=>{let t=setTimeout(done,350);const end=setTimeout(done,3000),m=new MutationObserver(()=>{clearTimeout(t);t=setTimeout(done,350)});function done(){clearTimeout(t);clearTimeout(end);m.disconnect();ok(1)}m.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true})})`).catch(() => {});
    await this.eval(TOOLS).catch(() => {});
  }
  async press(words, exact = false) {
    await this.eval(TOOLS);
    const ok = await this.eval(`window.__look.press(${JSON.stringify(words)},${exact})`);
    await sleep(120);
    await this.ready();
    return ok;
  }
  /** The whole page, or only the window while a pop-up is open (it is placed in the window). */
  async shot() {
    await this.eval(`${TOOLS}window.__look.rest()`);
    const whole = await this.eval(`!window.__look.top()`);
    // Charts take their card's width just after they appear; a picture before that shows a short chart.
    await this.eval(`new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(ok,60))))`);
    const r = await this.do("Page.captureScreenshot", whole ? { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, scale: 1, ...(await this.eval(`({width:innerWidth,height:Math.min(9000,Math.max(innerHeight,document.documentElement.scrollHeight))})`)) } } : { format: "png" });
    return r.data;
  }
  close() { return send("Target.disposeBrowserContext", { browserContextId: this.ctx }).catch(() => {}); }
}

async function pool(list, n, job) {
  const q = list.map((x, i) => [x, i]);
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const [x, i] = q.shift(); await job(x, i); } }));
}

const sites = { before: await serve(BEFORE), after: await serve(AFTER) };
mkdirSync(OUT, { recursive: true });
const t0 = Date.now(), problems = [];
const at = (site, url, style) => sites[site] + url.replace("?", `?style=${style}&`);

/* 1. What opens what, found on the newer build: every control of a deep page is pressed once, and each that opens or
      changes something becomes a view of its own. */
const views = PAGES.map((p) => ({ ...p, press: [] }));
await pool(PAGES.filter((p) => p.deep), LANES, async (p) => {
  const t = await Tab.open();
  try {
    await t.size(...SIZES.laptop);
    const start = async () => { await t.go(at("after", p.url, "poster")); for (const w of p.then ?? []) await t.press(w); };
    await start();
    const from = await t.eval("location.pathname"), names = (await t.eval("window.__look.list()")).slice(0, 45);
    for (const n of names) {
      const was = await t.eval("[window.__look.sig(),window.__look.html()]");
      if (!(await t.press(n, true))) continue;
      const here = (await t.eval("location.pathname")) === from, is = here ? await t.eval(`${TOOLS}[window.__look.sig(),window.__look.html()]`) : was;
      if (here && is[0] !== was[0]) views.push({ ...p, name: `${p.name} > ${n}`, press: [n] });
      if (!here || is[0] !== was[0] || is[1] !== was[1]) await start();
    }
  } catch (e) { problems.push(`${p.name}: could not be walked (${e.message})`); }
  await t.close();
});
console.log(`${views.length} views found in ${Math.round((Date.now() - t0) / 1000)}s`);

/* 2. A picture of every view, in every style and width, on both builds, and the two compared inside Chrome. */
const COMPARE = `async(a,b)=>{const img=async d=>createImageBitmap(await(await fetch("data:image/png;base64,"+d)).blob()),A=await img(a),B=await img(b),W=Math.max(A.width,B.width),H=Math.max(A.height,B.height),px=i=>{const c=new OffscreenCanvas(W,H),x=c.getContext("2d",{willReadFrequently:true});x.fillStyle="#808080";x.fillRect(0,0,W,H);x.drawImage(i,0,0);return x.getImageData(0,0,W,H)},P=px(A),Q=px(B),p=P.data,q=Q.data;let n=0,x0=W,y0=H,x1=0,y1=0;const mark=new Uint8Array(W*H);
for(let i=0,j=0;i<p.length;i+=4,j++){if(Math.abs(p[i]-q[i])>28||Math.abs(p[i+1]-q[i+1])>28||Math.abs(p[i+2]-q[i+2])>28){n++;mark[j]=1;const x=j%W,y=(j/W)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
const web=async(c,k)=>{const u=new Uint8Array(await(await c.convertToBlob({type:"image/webp",quality:k})).arrayBuffer());let s="";for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const full=new OffscreenCanvas(B.width,B.height);full.getContext("2d").drawImage(B,0,0);const after=await web(full,.6);
if(n<25)return{n,after};x0=Math.max(0,x0-30);y0=Math.max(0,y0-30);x1=Math.min(W,x1+30);y1=Math.min(H,y1+30,y0+1600);const w=x1-x0,h=y1-y0,c=new OffscreenCanvas(w*3+32,h+22),x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.fillStyle="#000";x.font="14px sans-serif";["before","after","what changed"].forEach((t,i)=>x.fillText(t,i*(w+16)+4,16));
x.drawImage(A,x0,y0,w,h,0,22,w,h);x.drawImage(B,x0,y0,w,h,w+16,22,w,h);const M=new ImageData(w,h);for(let r=0;r<h;r++)for(let s=0;s<w;s++){const j=(y0+r)*W+x0+s,k=(r*w+s)*4,g=mark[j]?0:235;M.data[k]=mark[j]?220:g;M.data[k+1]=g;M.data[k+2]=g;M.data[k+3]=255}x.putImageData(M,2*(w+16),22);
return{n,box:[x0,y0,w,h],after,pair:await web(c,.72)}}`;
/** The width between a phone and a laptop: the pages as they open, without every pop-up. */
const jobs = views.flatMap((v) => VARIANTS.filter((k) => k.size !== "narrow" || !v.press.length).map((k) => ({ v, k }))), diffs = [];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
const sheet = {};
await pool(jobs, LANES, async ({ v, k }) => {
  const label = `${v.name} | ${k.key}`;
  const take = async (site) => {
    const t = await Tab.open();
    try {
      await t.size(...SIZES[k.size]);
      await t.go(at(site, v.url, k.style));
      let miss = "";
      for (const w of v.then ?? []) if (!(await t.press(w))) miss ||= w;
      for (const w of v.press) if (!(await t.press(w, true))) miss ||= w;
      return { miss, data: await t.shot() };
    } finally { await t.close(); }
  };
  try {
    let a, b, r;
    // A difference has to show again in a second picture: one taken a moment too early is not one. Past eight minutes
    // the rest is taken once, so the machine finishes in time.
    for (let go = 0; go < 3 && (!r || r.pair) && !(go && Date.now() - t0 > 480000); go++) {
      [a, b] = await Promise.all([take("before"), take("after")]);
      const t = await Tab.open();
      const now = await t.eval(`(${COMPARE})(${JSON.stringify(a.data)},${JSON.stringify(b.data)})`);
      await t.close();
      const same = r && Math.abs(now.n - r.n) < 5;
      if (!r || now.n < r.n) r = now;
      if (same) break;
    }
    if (b.miss && k.size === "laptop" && !v.then) problems.push(`${label}: nothing called "${b.miss}" to press`);
    const f = `${k.key}/${slug(v.name)}.webp`;
    mkdirSync(join(OUT, "all", k.key), { recursive: true });
    writeFileSync(join(OUT, "all", f), Buffer.from(r.after, "base64"));
    (sheet[k.key] ??= []).push([v.name, `all/${f}`]);
    if (r.pair) {
      mkdirSync(join(OUT, "changed", k.key), { recursive: true });
      writeFileSync(join(OUT, "changed", f), Buffer.from(r.pair, "base64"));
      diffs.push({ view: v.name, variant: k.key, pixels: r.n, box: r.box, file: `changed/${f}`, onlyIn: a.miss && !b.miss ? "after" : !a.miss && b.miss ? "before" : undefined });
    }
  } catch (e) { problems.push(`${label}: no picture (${e.message})`); }
});

writeFileSync(join(OUT, `part-${PART}.json`), JSON.stringify({ views: views.map((v) => v.name), pictures: jobs.length, diffs, problems, sheet }));
console.log(`${jobs.length} pictures, ${diffs.length} differ, ${problems.length} problems, ${Math.round((Date.now() - t0) / 1000)}s`);
chrome.kill();
process.exit(0);

/* 3. The report: report.md and report.json, a page of the changed places, and a page of everything. */
function report(dir) {
  const parts = readdirSync(dir).filter((f) => /^part-\d+\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
  const views = parts.flatMap((p) => p.views), problems = parts.flatMap((p) => p.problems), pictures = parts.reduce((n, p) => n + p.pictures, 0), sheet = {};
  for (const p of parts) for (const k in p.sheet) (sheet[k] ??= []).push(...p.sheet[k]);
  const diffs = parts.flatMap((p) => p.diffs).sort((x, y) => x.view.localeCompare(y.view) || x.variant.localeCompare(y.variant)), byView = {};
  for (const d of diffs) (byView[d.view] ??= []).push(d);
  const md = ["# Look check", "", `${views.length} views, in both styles and ${Object.keys(sheet).length / 2} widths (${Object.keys(sheet).sort().join(", ")}). ${diffs.length} of ${pictures} pictures differ, in ${Object.keys(byView).length} views.`, "", ...Object.entries(byView).map(([v, l]) => `- **${v}**: ${l.map((d) => `[${d.variant}](${d.file}) ${d.pixels} px at ${d.box.join(",")}${d.onlyIn ? ` (only ${d.onlyIn})` : ""}`).join("; ")}`), ...(problems.length ? ["", "## Could not be checked", "", ...problems.map((p) => `- ${p}`)] : []), ""].join("\n");
  writeFileSync(join(dir, "report.md"), md);
  writeFileSync(join(dir, "report.json"), JSON.stringify({ views, diffs, problems }, null, 1));
  const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), page = (t, b) => `<!doctype html><meta charset="utf-8"><title>${t}</title><style>body{font:14px system-ui;margin:16px}img{max-width:100%;border:1px solid #999}figure{margin:0 0 24px}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}</style>${b}`;
  writeFileSync(join(dir, "index.html"), page("What changed", `<h1>What changed</h1><p>${diffs.length} of ${pictures} pictures differ. <a href="all.html">Every picture</a></p>` + diffs.map((d) => `<figure><figcaption>${esc(d.view)}, ${d.variant}</figcaption><img loading="lazy" src="${d.file}"></figure>`).join("")));
  writeFileSync(join(dir, "all.html"), page("Every picture", Object.entries(sheet).map(([k, l]) => `<h2>${k}</h2><div class="g">${l.sort().map(([n, f]) => `<figure><figcaption>${esc(n)}</figcaption><a href="${f}"><img loading="lazy" src="${f}"></a></figure>`).join("")}</div>`).join("")));
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: "a" });
  console.log(md);
}
