/* Temporary check, test site only (Jan 2): shows a page with another set of the app's styles put in place of its own. */
window.Swap = (() => {
  const un = (s) => s.replace(/\\([0-9a-f]{1,6})\s?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\(.)/g, "$1");
  const TOK = /^(_?[\w-]{6})_([A-Za-z][\w-]*)$/;
  const toks = (sel) => { const r = []; for (const m of sel.matchAll(/\.((?:\\[0-9a-f]{1,6}\s?|\\.|[\w-])+)/gi)) { const x = TOK.exec(un(m[1])); if (x) r.push([x[1], x[2]]); } return r; };
  const names = new Map(); // hash -> names
  const fileOf = new Map(); // hash -> file
  const allSel = (rule, out = []) => { if (rule.selectorText) out.push(rule.selectorText); if (rule.cssRules) for (const r of rule.cssRules) if (!rule.selectorText || r.selectorText) allSel(r, out); return out; };
  function sheets(doc) {
    const r = [];
    for (const sh of doc.styleSheets) { const n = sh.ownerNode; if (!n || n.localName !== "link" || n.dataset.swap) continue; let rs; try { rs = [...sh.cssRules]; } catch { continue; }
      r.push({ n, sh, rules: rs.map((x) => { const ts = allSel(x).flatMap(toks); for (const [h, k] of ts) { if (!names.has(h)) names.set(h, new Set()); names.get(h).add(k); } return { text: x.cssText, ts, kf: x instanceof doc.defaultView.CSSKeyframesRule }; }) }); }
    return r;
  }
  function files(C) { const hash = {}; for (const [h, ks] of names) { let best = null, bs = -1; for (const F in C) { const c = new Set(C[F]); let n = 0; for (const k of ks) n += c.has(k) ? 1 : -2; if (n > bs) { bs = n; best = F; } } if (best && bs > 0) { fileOf.set(h, best); hash[best] = h; } } return hash; }
  /** The same page with the styles of `set` ({g,m,c}) in place of its own; returns the way back. null = its own, as text. */
  function put(win, set, change = (x) => x) {
    const doc = win.document, S = sheets(doc), made = [], hash = set ? files(set.c) : {};
    for (const s of S) {
      let text;
      if (!set) text = s.rules.map((r) => r.text).join("\n");
      else {
        const parts = [], had = new Set(); let g = false;
        for (const r of s.rules) { const f = r.ts.map(([h]) => fileOf.get(h)).find(Boolean); if (f) { if (!had.has(f)) { had.add(f); parts.push(set.m[f] || ""); } } else if (!r.ts.length && /data-dtheme|data-demo|data-theme/.test(r.text)) g = true; }
        if (g) parts.unshift(set.g.join("\n"));
        text = parts.join("\n").replace(/(\.?)@@(\w+)@@([\w-]+)/g, (_, d, F, k) => d + win.CSS.escape(`${hash[F] || "nohash"}_${k}`));
      }
      const e = doc.createElement("style"); e.dataset.swap = "1"; e.textContent = change(text); s.n.after(e); made.push(e); s.sh.disabled = true;
    }
    return () => { for (const s of S) s.sh.disabled = false; made.forEach((e) => e.remove()); };
  }
  return { put, info: () => [...fileOf].map(([h, f]) => h + "=" + f).join(" ") };
})();
