/* Temporary check, test site only (Jan 2): walks every page in both looks and two widths, notes which style rules are used
   and whether anything looks different from the last saved walk. Taken out again when the clean-up is done. */
(async () => {
  const B = location.pathname.replace(/\/audit\/.*$/, "");
  const Q = new URLSearchParams(location.search), MODE = Q.get("save") ? "save:" + Q.get("save") : Q.get("cmp") ? "cmp:" + Q.get("cmp") : Q.get("swap") ? "swap" : "cover";
  const ONLY = Q.get("only"), CAP = +(Q.get("cap") || 40), LANES = +(Q.get("lanes") || 3);
  const out = document.getElementById("out"), log = (s) => (out.textContent += s + "\n");
  const sleep = (n) => new Promise((r) => setTimeout(r, n));
  const db = await new Promise((ok, no) => { const r = indexedDB.open("audit", 1); r.onupgradeneeded = () => r.result.createObjectStore("k"); r.onsuccess = () => ok(r.result); r.onerror = no; });
  const put = (k, v) => new Promise((ok) => { const t = db.transaction("k", "readwrite"); t.objectStore("k").put(v, k); t.oncomplete = ok; });
  const get = (k) => new Promise((ok) => { const r = db.transaction("k").objectStore("k").get(k); r.onsuccess = () => ok(r.result); });
  const rules = await (await fetch("rules.json?" + Date.now())).json();
  const probe = document.createElement("i").style;
  for (const r of rules) {
    r.l = r.d.map(([p, v]) => { if (p.startsWith("--")) return { imp: /!\s*important/.test(v), q: [p] }; probe.cssText = ""; probe.cssText = `${p}:${v}`; const q = []; for (let i = 0; i < probe.length; i++) q.push(probe[i]); return { imp: /!\s*important/.test(v), q }; });
    r.l.forEach((x, j) => { if (!x.q.length) r.bad = (r.bad || []).concat(r.d[j][0]); });
  }
  const need = new Set(), seen = new Set(), modSeen = new Set(), modAll = new Set(), errs = new Set();
  const PROPS = "display position top right bottom left float z-index width height min-width min-height max-width max-height margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left border-top-width border-right-width border-bottom-width border-left-width border-top-style border-right-style border-bottom-style border-left-style border-top-color border-right-color border-bottom-color border-left-color border-top-left-radius border-top-right-radius border-bottom-left-radius border-bottom-right-radius border-image-source background-color background-image background-size background-position background-repeat background-clip background-origin background-blend-mode color font-family font-size font-weight font-style font-variant-numeric line-height letter-spacing text-align text-transform text-decoration-line text-decoration-color text-decoration-thickness text-underline-offset text-shadow text-overflow text-indent white-space word-break overflow-wrap overflow-x overflow-y opacity visibility transform transform-origin transform-box translate rotate scale filter backdrop-filter mix-blend-mode isolation clip-path mask-image mask-size mask-position box-shadow box-sizing outline-width outline-style outline-color outline-offset cursor pointer-events user-select appearance list-style-type vertical-align flex-grow flex-shrink flex-basis flex-direction flex-wrap justify-content justify-items justify-self align-content align-items align-self order gap row-gap column-gap grid-template-columns grid-template-rows grid-column-start grid-column-end grid-row-start grid-row-end grid-auto-flow grid-auto-columns fill fill-opacity stroke stroke-width stroke-dasharray stroke-linecap stroke-linejoin stroke-opacity paint-order -webkit-text-stroke-width -webkit-text-stroke-color animation-name animation-duration animation-timing-function animation-delay animation-iteration-count animation-direction animation-fill-mode transition-property transition-duration transition-delay content touch-action object-fit aspect-ratio container-type scrollbar-width accent-color".split(" ");
  if (Q.get("props")) PROPS.splice(0, PROPS.length, ...Q.get("props").split(",")); // only these
  const hash = (s) => { let h = 5381, g = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = (h * 33) ^ c; g = (g * 31) ^ c; } return (h >>> 0).toString(36) + (g >>> 0).toString(36); };
  const DICT = {}, PRINTS = {}, OLD = MODE.startsWith("cmp:") ? await get("prints:" + MODE.slice(4)) : null, OLDD = OLD ? await get("dict:" + MODE.slice(4)) : null;
  const diffs = new Map(); let nd = 0, missing = 0, states = 0;
  const path = (el) => { const p = []; for (; el && el.parentElement; el = el.parentElement) p.push(el.localName + ([].indexOf.call(el.parentElement.children, el) + 1)); return p.reverse().join(">"); };
  const sig = (el) => `${el.localName}|${(el.getAttribute("aria-label") || el.textContent || "").replace(/\d+/g, "#").trim().slice(0, 50)}|${(el.getAttribute("class") || "").replace(/_[\w-]{5,8}__/g, "__").slice(0, 60)}`;
  const print = (win, el) => { const S = [["", el], ["::before", el], ["::after", el]], r = []; for (const [pe, e] of S) { const c = win.getComputedStyle(e, pe || null); if (pe && (c.content === "none" || c.content === "normal")) continue; r.push(pe + PROPS.map((p) => (Q.get("props") && p === "font-family" ? c.getPropertyValue(p).split(",")[0] : c.getPropertyValue(p))).join("\u0001")); } return r.join("\u0002"); };
  /* swap=new: in every state, the page as it is next to the same page with the styles of new.json put in its place.
     Twice: at rest, and with every :hover, :focus and :active rule forced on. */
  if (Q.get("swap")) await new Promise((r) => { const e = document.createElement("script"); e.src = "swap.js?" + Date.now(); e.onload = r; document.head.append(e); });
  const NEW = Q.get("swap") ? await (await fetch(Q.get("swap") + ".json?" + Date.now())).json() : null;
  const STS = /:(hover|active|focus-visible|focus-within|focus)(?![\w-])/g, force = (s) => s.replace(STS, ":not(.zz)");
  function swapPrint(win, list, kind, f) {
    const doc = win.document, still = () => { win.getComputedStyle(doc.body).color; for (const a of doc.getAnimations()) try { a instanceof win.CSSTransition ? a.finish() : a.cancel(); } catch {} };
    const back = kind === "new" || f ? window.Swap.put(win, kind === "new" ? NEW : null, f ? force : undefined) : null;
    still(); const r = list.map((e) => print(win, e)); back?.(); still(); return r;
  }
  const GEO = /^(width|height|top|left|right|bottom|transform-origin|grid-template-columns|grid-template-rows)$/; let geo = 0;
  const cls = (e) => (e.classList.length || !e.parentElement ? "" : [...e.parentElement.classList].map((c) => "." + c.replace(/^_?[\w-]{6}_/, "~")).join("") + ">") + e.localName + [...e.classList].map((c) => "." + c.replace(/^_?[\w-]{6}_/, "~")).join("") + (e.closest("dialog") ? "@" + (e.closest("dialog").getAttribute("aria-label") || "dialog") : "") + (Q.get("props") ? `"${[...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(" ").trim().slice(0, 22)}"` : "");
  function swapCompare(win, list, key) {
    if (Q.get("props")) list = list.filter((e) => /^(input|select|textarea)$/.test(e.localName) || [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || e.localName === "text");
    list = list.filter((e) => e.nodeType === 1 && !/^(script|style|link|defs|stop|pattern|br|linearGradient|radialGradient|clipPath|mask)$/.test(e.localName));
    for (const f of [false, true]) {
      const A = swapPrint(win, list, "old", f), Z = swapPrint(win, list, "new", f);
      const D = new Map(); // element -> its changed properties
      A.forEach((x, i) => { if (x === Z[i]) return; const a = new Map(x.split("\u0002").map((v) => { const m = /^(::\w+)?([^]*)$/.exec(v); return [m[1] || "", m[2].split("\u0001")]; })), b = new Map(Z[i].split("\u0002").map((v) => { const m = /^(::\w+)?([^]*)$/.exec(v); return [m[1] || "", m[2].split("\u0001")]; })), d = new Set();
        for (const k of new Set([...a.keys(), ...b.keys()])) { const p = a.get(k), q = b.get(k); if (!p || !q) { d.add(`${k} ${p ? "gone" : "new"}`); continue; } PROPS.forEach((n, j) => { if (p[j] !== q[j] && !GEO.test(n)) d.add(`${k}${k ? " " : ""}${n}: ${p[j].slice(0, 90)} => ${q[j].slice(0, 90)}`); }); }
        if (!d.size) { geo++; return; } D.set(list[i], d); });
      for (const [e, d] of D) for (const c of d) { const up = D.get(e.parentElement); if (up && up.has(c)) continue; nd++; const k = (f ? "[forced] " : "") + c; if (f && diffs.has(c) && [...diffs.get(c)[2]].includes(cls(e))) continue; if (!diffs.has(k)) diffs.set(k, [0, key, new Set()]); const r = diffs.get(k); r[0]++; { const s = cls(e), b = s.split('"')[0]; if (![...r[2]].some((x) => x.split('"')[0] === b && (x === s || r[2].size > 40 ))) r[2].add(s); } }
    }
  }
  function cover(win, doc, only) {
    const act = rules.filter((r) => r.at.every((a) => (a.startsWith("@media") ? win.matchMedia(a.slice(7)).matches : true)));
    const by = new Map();
    for (const r of act) for (const s of r.sels) {
      let els; try { els = doc.querySelectorAll(s.s); } catch (e) { errs.add(r.i + " " + s.s); continue; }
      if (els.length) seen.add(r.i);
      for (const e of els) { if (only && !only.has(e)) continue; let m = by.get(e); if (!m) by.set(e, (m = new Map())); const k = s.pe; if (!m.has(k)) m.set(k, []); m.get(k).push([r, s]); }
    }
    for (const m of by.values()) for (const list of m.values()) {
      const pp = new Map();
      for (const [r, s] of list) r.l.forEach((x, j) => { for (const q of x.q) { if (!pp.has(q)) pp.set(q, []); pp.get(q).push([x.imp ? 1 : 0, s.sp[0], s.sp[1], s.sp[2], r.i, j, r, s]); } });
      for (const c of pp.values()) {
        c.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2] || b[3] - a[3] || b[4] - a[4] || b[5] - a[5]);
        for (let i = 0; i < c.length; i++) {
          const D = c[i], id = D[4] + ":" + D[5]; if (need.has(id)) continue;
          let over = false; for (let k = 0; k < i; k++) { const O = c[k]; if (O[4] === D[4] && O[5] === D[5]) { over = true; break; } if (!O[7].hard && O[7].st.every((z) => D[7].st.includes(z)) && O[6].at.every((z) => D[6].at.includes(z))) { over = true; break; } }
          if (!over || D[7].hard) need.add(id);
        }
      }
    }
  }
  function modules(doc) {
    for (const sh of doc.styleSheets) { let rs; try { rs = sh.cssRules; } catch { continue; }
      const walk = (x) => { for (const r of x) { if (r.cssRules && r.cssRules.length && !r.selectorText) walk(r.cssRules); else if (r.selectorText && /__/.test(r.selectorText) && /module/.test(r.selectorText)) { const k = r.selectorText; if (modSeen.has(k)) continue; modAll.add(k); const q = k.replace(/::[\w-]+(\([^)]*\))?|:(hover|active|focus-visible|focus-within|focus|before|after)\b/g, "").replace(/([>+~\s(,])(?=[),]|$)/g, "$1*"); try { if (doc.querySelector(q)) modSeen.add(k); } catch { errs.add("M " + q); } } } }; walk(rs); }
  }
  const VAR = [["poster", 1440], ["wood", 1440], ["poster", 390], ["wood", 390]];
  async function snap(fr, key, only) {
    states++;
    for (const [st, w] of VAR) {
      const win = fr.contentWindow, doc = win.document;
      if (fr.width != w) { fr.width = w; await sleep(60); }
      if (doc.documentElement.dataset.dtheme !== st) { doc.documentElement.setAttribute("data-dtheme", st); win.dispatchEvent(new win.CustomEvent("demo-style", { detail: st })); await sleep(60); }
      const before = new Set(only || []);
      cover(win, doc, only);
      if (MODE === "swap") swapCompare(win, only ? [...only].filter((e) => e.isConnected) : [doc.documentElement, doc.body, ...doc.body.querySelectorAll("*")], `${key}|${st}${w}`);
      else if (MODE !== "cover") {
        for (const a of doc.getAnimations()) try { a.cancel(); } catch {}
        const P = (PRINTS[`${key}|${st}${w}`] = {});
        const list = only ? [...only].filter((e) => e.isConnected) : [doc.documentElement, doc.body, ...doc.body.querySelectorAll("*")];
        for (const e of list) { if (/^(script|style|link|defs|stop|pattern|br)$/.test(e.localName)) continue; const t = print(win, e), h = hash(t); if (!DICT[h]) DICT[h] = t; P[path(e)] = h; }
        if (OLD) {
          const O = OLD[`${key}|${st}${w}`]; if (!O) { missing++; if (missing < 12) log("no old state " + key); }
          else for (const k in P) if (O[k] && O[k] !== P[k]) { const a = OLDD[O[k]].split("\u0002"), b = DICT[P[k]].split("\u0002"); const d = []; for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = (a[i] || "").split("\u0001"), y = (b[i] || "").split("\u0001"); PROPS.forEach((p, j) => { if (x[j] !== y[j]) d.push(`${i ? "pe" + i + " " : ""}${p}: ${(x[j] || "-").slice(0, 70)} => ${(y[j] || "-").slice(0, 70)}`); }); }
            nd++; const e = doc.querySelector(k.split(">").map((z) => z.replace(/(\d+)$/, ":nth-child($1)")).join(">")) ; const c = d.join("; ").slice(0, 400); if (!diffs.has(c)) diffs.set(c, [0, `${key}|${st}${w}`, e ? sig(e) : k]); diffs.get(c)[0]++; }
        }
      }
    }
    modules(fr.contentWindow.document);
  }
  const SKIP = /sign out|take the tour|new person|refill|^button\|empty|copy my|continue with google|skip the tour/i;
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.disabled && el.ownerDocument.defaultView.getComputedStyle(el).visibility !== "hidden"; };
  async function open(fr, url) {
    fr.width = 1440; await new Promise((r) => { fr.onload = r; fr.src = B + url; });
    for (let i = 0; i < 80; i++) { await sleep(150); const d = fr.contentWindow.document; if (d.documentElement?.hasAttribute("data-up") && !d.querySelector(".page-loading")) break; }
    await sleep(1100);
  }
  async function walk(name, url, cap = CAP, steps = []) {
    const fr = document.createElement("iframe"); fr.height = 900; fr.setAttribute("aria-hidden", "true"); fr.style.cssText = "position:absolute;left:0;top:0;opacity:.01;pointer-events:none;border:0"; document.body.appendChild(fr);
    await open(fr, url); for (const t of steps) { const d = fr.contentWindow.document; const e = [...d.querySelectorAll("button,a,[role=tab],[role=menuitem]")].find((x) => vis(x) && new RegExp(t, "i").test(x.getAttribute("aria-label") || x.textContent)); if (e) { e.click(); await sleep(700); } else log(`${name}: no "${t}"`); }
    await snap(fr, name + "#0");
    const done = new Set(); let n = 0;
    while (n < cap) {
      let win = fr.contentWindow, doc = win.document; const from = win.location.pathname;
      const scope = [...doc.querySelectorAll("dialog[open],[role=dialog],[role=menu],[role=listbox],[popover]")].filter(vis).pop();
      const pool = [...(scope || doc).querySelectorAll("button,[role=tab],[role=option],summary,.tc-chart-col,.tc-chart-dot,tr.row-open,[data-hit]")].filter((e) => vis(e) && !doc.querySelector("#first-paint")?.contains(e) && !SKIP.test(sig(e)) && !done.has(sig(e)));
      if (!pool.length) { if (scope) { const c = [...scope.querySelectorAll("button")].find((b) => /close|cancel|keep/i.test(sig(b))); const s0 = scope; if (c) c.click(); else doc.activeElement.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await sleep(250); if (s0.isConnected && vis(s0)) { doc.body.dispatchEvent(new win.MouseEvent("mousedown", { bubbles: true })); doc.body.click(); s0.close?.(); await sleep(150); if (s0.isConnected && vis(s0)) await open(fr, url); } continue; } break; }
      for (const i of (scope || doc).querySelectorAll('input[type=number],input:not([type]),input[type=text]')) if (!i.value && vis(i)) { Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set.call(i, i.type === "number" ? "5" : "Test"); i.dispatchEvent(new win.Event("input", { bubbles: true })); }
      const el = pool[0], s = sig(el); done.add(s); n++;
      const ch = new Set(); const mo = new win.MutationObserver((rs) => { for (const r of rs) { if (r.type === "attributes") { ch.add(r.target); r.target.querySelectorAll?.("*").forEach((x) => ch.size < 1500 && ch.add(x)); } else r.addedNodes.forEach((x) => { if (x.nodeType === 1) { ch.add(x); x.querySelectorAll("*").forEach((y) => ch.add(y)); } }); } });
      mo.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "open", "hidden", "aria-selected", "aria-pressed", "aria-expanded", "aria-checked", "data-on", "data-open", "data-kind", "disabled"] });
      try { el.scrollIntoView({ block: "center" }); el.click ? el.click() : el.dispatchEvent(new win.MouseEvent("click", { bubbles: true })); } catch (e) { errs.add(String(e)); }
      await sleep(420); mo.disconnect();
      let gone = false; try { gone = fr.contentWindow !== win || fr.contentWindow.location.pathname !== from || fr.contentWindow.document !== doc; } catch { gone = true; }
      if (gone) { await open(fr, url); continue; }
      if (ch.size) await snap(fr, `${name}#${n} ${s}`, new Set([...ch].filter((x) => x.isConnected)));
      bar();
    }
    fr.remove(); log(`${name}: ${n} taps`);
  }
  const bar = () => (document.title = `${states} states, ${need.size} needed, ${nd} diffs`);
  const day = (n) => { const d = new Date(Date.now() - n * 864e5); return d.toISOString().slice(0, 10); };
  const main = [["dash", "/?demo=1"], ["dash-old", `/?demo=1&day=${day(3)}`, 6], ["daily", "/progress/section/?s=daily&item=steps"], ["water", "/progress/section/?s=daily", CAP], ["cardio", "/progress/section/?s=cardio&item=run"], ["ride", "/progress/section/?s=cardio&item=ride", 14], ["swim", "/progress/section/?s=cardio&item=swim", 14], ["strength", "/progress/section/?s=strength"], ["nutrition", "/progress/section/?s=nutrition"],
    ["log-daily", "/log/?tab=daily"], ["log-meal", "/log/?tab=meal"], ["log-cardio", "/log/?tab=cardio"], ["log-strength", "/log/?tab=strength", CAP * 2], ["goals", "/goals/", CAP * 2], ["health", "/health/", 8], ["signin", "/signin/", 8], ["missing", "/nope/", 3], ["design", "/design/", CAP * 2]].filter((x) => !ONLY || ONLY.split(",").includes(x[0]));
  const solo = [["empty", "/?demo=empty", 4], ["empty-day", "/progress/section/?s=daily&demo=empty", 4], ["empty-log", "/log/?tab=strength&demo=empty", 10], ["empty-goals", "/goals/?demo=empty", 10], ["tour", "/?demo=1", 14, ["^More$", "take the tour"]], ["welcome", "/welcome/?demo=new", CAP * 3]].filter((x) => !ONLY || ONLY.split(",").includes(x[0]));
  const t0 = Date.now(); const q = main.slice();
  await Promise.all(Array.from({ length: LANES }, async () => { while (q.length) { const x = q.shift(); try { await walk(...x); } catch (e) { log(`${x[0]} failed: ${e}`); } } }));
  for (const x of solo) { try { await walk(...x); } catch (e) { log(`${x[0]} failed: ${e}`); } }
  if (MODE.startsWith("save:")) { await put("prints:" + MODE.slice(5), PRINTS); await put("dict:" + MODE.slice(5), DICT); }
  const hex = (n, f) => { let s = ""; for (let i = 0; i < n; i += 4) s += ((f(i) ? 8 : 0) | (f(i + 1) ? 4 : 0) | (f(i + 2) ? 2 : 0) | (f(i + 3) ? 1 : 0)).toString(16); return s; };
  const ids = []; for (const r of rules) r.d.forEach((_, j) => ids.push(r.i + ":" + j));
  if (Q.get("keep")) { const o = (await get("need")) || []; const o2 = (await get("seenr")) || []; o.forEach((x) => need.add(x)); o2.forEach((x) => seen.add(x)); const o3 = (await get("mods")) || []; o3.forEach((x) => modSeen.add(x)); }
  await put("need", [...need]); await put("seenr", [...seen]); await put("mods", [...modSeen]);
  out.textContent += `DONE ${MODE} ${Math.round((Date.now() - t0) / 1000)}s ${states} states\nerrors ${[...errs].slice(0, 20).join(" ## ")}\nbad ${rules.filter((r) => r.bad).map((r) => r.i + ":" + r.bad).join(" ")}\n`;
  if (MODE === "cover" || Q.get("keep")) out.textContent += `need=${hex(ids.length, (i) => need.has(ids[i]))}\nseen=${hex(rules.length, (i) => seen.has(i))}\n`;
  if (Q.get("swap")) out.textContent += window.Swap.info() + "\n";
  if (Q.get("mods")) out.textContent += `MODS unseen\n${[...modAll].filter((x) => !modSeen.has(x)).join("\n")}\n`;
  if (OLD || MODE === "swap") out.textContent += MODE === "swap" ? `${nd} different, ${geo} only in size or place\n` + [...diffs].sort((a, b) => b[1][0] - a[1][0]).slice(0, +(Q.get("max") || 250)).map(([d, [n, k, s]]) => `${n}x ${d} | ${[...s].slice(0, +(Q.get("ex") || 7)).join(" ")}${s.size > +(Q.get("ex") || 7) ? " +" + (s.size - +(Q.get("ex") || 7)) : ""} | ${k.slice(0, 40)}`).join("\n") : `${nd} different, ${missing} states with no old one\n` + [...diffs].sort((a, b) => b[1][0] - a[1][0]).slice(0, 60).map(([d, [n, k, s]]) => `${n}x ${k} ${s}\n    ${d}`).join("\n");
  document.title = "DONE";
})();
