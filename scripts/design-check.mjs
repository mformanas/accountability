// The design guard (Jan 2, Manas: "Why are you making so many mistakes after creating a design system?").
// Every font, colour and text size the app uses has to be in docs/design-list.json, and everything in that list has to be
// in use. So a font, colour or size that slips in, or one that goes missing, stops the build, and so does a part of the
// app changing its font. It needs nothing installed:
//   node scripts/design-check.mjs            checks (npm run build does this first)
//   node scripts/design-check.mjs --accept   writes the list again. Only for a change Manas asked for, in the same commit.
// It reads the code, not the screen: the look check (scripts/look-check.mjs) compares the pages themselves.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const LIST = "docs/design-list.json";
const files = (dir, ends) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name), ends) : ends.test(e.name) ? [join(dir, e.name)] : [])).sort();
const tidy = (s) => s.replace(/\s+/g, " ").trim();

const COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgb|hsl)a?\(\s*[\d.][^()]*\)/gi;
/** One spelling per colour: #FFF, #ffffff and rgb(255,255,255) are the same one. */
function color(c) {
  c = c.toLowerCase().replace(/\s+/g, "");
  if (c[0] === "#") {
    let h = c.slice(1);
    if (h.length < 5) h = [...h].map((x) => x + x).join("");
    return "#" + (h.length === 8 && h.endsWith("ff") ? h.slice(0, 6) : h);
  }
  return c.replace(/([(,])\./g, "$10.").replace(/(\.\d*?)0+(?=[,)])/g, "$1").replace(/\.(?=[,)])/g, "").replace(/,/g, ", ");
}

const now = { fonts: {}, colors: {}, sizes: {} };
const add = (kind, key, file) => ((now[kind][key] ??= new Set()).add(file));

/** The rules of a style sheet: calls each(selector, property, value) for every line of every rule. */
function css(text, each) {
  text = text.replace(/\/\*[^]*?\*\//g, " ");
  const stack = [];
  let from = 0, quote = "", depth = 0;
  const line = (s) => {
    const m = /^\s*([\w-]+)\s*:([^]*)$/.exec(s);
    if (m) each(stack.join(" "), m[1].toLowerCase(), tidy(m[2]));
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === "\\") i++; else if (c === quote) quote = ""; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (depth) continue;
    else if (c === "{") { stack.push(tidy(text.slice(from, i))); from = i + 1; }
    else if (c === ";") { line(text.slice(from, i)); from = i + 1; }
    else if (c === "}") { line(text.slice(from, i)); stack.pop(); from = i + 1; }
  }
}

for (const f of [...files("app", /\.css$/), ...files("components", /\.css$/)])
  css(readFileSync(f, "utf8"), (sel, p, v) => {
    for (const c of v.match(COLOR) ?? []) add("colors", color(c), f);
    if (p === "font-size") add("sizes", v.replace(/ ?!important/, ""), f);
    if (p === "font" && !/^(inherit|var\()/.test(v)) add("sizes", v, f);
    if (p === "font-family" || p === "font" || /^--(ds-)?font/.test(p)) add("fonts", `${f} | ${sel} | ${p}: ${v}`, f);
  });
for (const f of [...files("app", /\.tsx?$/), ...files("components", /\.tsx?$/), ...files("lib", /\.tsx?$/)]) {
  const t = readFileSync(f, "utf8").replace(/\/\*[^]*?\*\//g, " ").replace(/(^|[\s;{}(,])\/\/.*$/gm, "$1");
  for (const c of t.match(COLOR) ?? []) add("colors", color(c), f);
  for (const m of t.matchAll(/\bfontSize\s*[=:]\s*[{"'`]*\s*([\w.]+(?:px|rem|em|%)?)/g)) add("sizes", `drawing ${m[1]}`, f);
  for (const m of t.matchAll(/\bfontFamily\s*[=:]\s*[{]?\s*["'`]([^"'`]+)|family=([\w+]+[^&"'`]*)/g)) add("fonts", `${f} | ${m[1] ?? "loads " + m[2]}`, f);
}

const sorted = Object.fromEntries(Object.entries(now).map(([k, o]) => [k, k === "fonts" ? Object.keys(o).sort() : Object.fromEntries(Object.keys(o).sort().map((x) => [x, [...o[x]].sort().join(", ")]))]));
if (process.argv.includes("--accept")) {
  writeFileSync(LIST, JSON.stringify(sorted, null, 1) + "\n");
  console.log(`Design list written: ${sorted.fonts.length} font uses, ${Object.keys(sorted.colors).length} colors, ${Object.keys(sorted.sizes).length} text sizes.`);
} else {
  const list = JSON.parse(readFileSync(LIST, "utf8"));
  const bad = [];
  for (const [kind, name] of [["fonts", "font"], ["colors", "color"], ["sizes", "text size"]]) {
    const was = new Set(Array.isArray(list[kind]) ? list[kind] : Object.keys(list[kind])), is = new Set(Object.keys(now[kind]));
    for (const x of is) if (!was.has(x)) bad.push(`new ${name}, not in the design list: ${x}${kind === "fonts" ? "" : ` (${[...now[kind][x]].join(", ")})`}`);
    for (const x of was) if (!is.has(x)) bad.push(`${name} gone from the code: ${x}${kind === "fonts" ? "" : ` (was in ${list[kind][x]})`}`);
  }
  if (bad.length) {
    console.error(`\nThe design changed in ${bad.length} place${bad.length > 1 ? "s" : ""} (docs/DESIGN-SYSTEMS.md, "The guard"):\n`);
    for (const b of bad) console.error("  " + b);
    console.error("\nUse a font, color or size from the list instead. If Manas asked for this change, run\n  node scripts/design-check.mjs --accept\nand commit docs/design-list.json with it.\n");
    process.exit(1);
  }
  console.log(`Design check passed: ${sorted.fonts.length} font uses, ${Object.keys(sorted.colors).length} colors, ${Object.keys(sorted.sizes).length} text sizes, all in the list.`);
}
