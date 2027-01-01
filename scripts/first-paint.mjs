// After the build: a browser draws nothing until every style file named in <head> has come in. This moves them from <head>
// to just below the waiting sign at the top of <body> (components/FirstPaint.tsx), so the sign shows first and everything
// after it still waits for its styles. They keep their order, and a preload in <head> starts them as early as before.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Next's own style files. React looks these up anywhere on the page; any other tag has to stay where it was. */
const SHEET = /<link rel="stylesheet"[^>]*data-precedence[^>]*>/g;
const MARK = /<script id="first-paint-script">.*?<\/script>/s;
let done = 0;
for (const file of readdirSync("out", { recursive: true })) {
  if (!String(file).endsWith(".html")) continue;
  const path = join("out", String(file));
  const html = readFileSync(path, "utf8");
  const cut = html.indexOf("</head>");
  const head = html.slice(0, cut);
  const body = html.slice(cut);
  const sheets = head.match(SHEET) ?? [];
  const mark = body.match(MARK);
  if (/<link [^>]*rel="stylesheet"/.test(head.replace(SHEET, "").replace(/<script.*?<\/script>/gs, ""))) throw new Error(`${path}: a style file in <head> still holds up the first paint`);
  if (!sheets.length || !mark) throw new Error(`${path}: no waiting sign or no style files to move`);
  const early = sheets.map((s) => `<link rel="preload" as="style" href="${s.match(/href="([^"]+)"/)[1]}"/>`).join("");
  const at = mark.index + mark[0].length;
  writeFileSync(path, head.replace(SHEET, "") + early + body.slice(0, at) + sheets.join("") + body.slice(at));
  done++;
}
console.log(`The waiting sign comes first on ${done} pages.`);
