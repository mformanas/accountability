// Checks the Sheet script's healthNew on made-up data, with a fake Sheet (no Google needed).
// Run: node scripts/script-check.cjs. No real rows belong here.
const fs = require("fs"), vm = require("vm"), path = require("path");
const sheet = (rows) => ({
  rows,
  getLastRow() { return this.rows.length; },
  getRange(r, c, nr, nc) {
    const s = this;
    return { getDisplayValues() { return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => String((s.rows[r - 1 + i] || [])[c - 1 + j] ?? ""))); } };
  },
});
let tabs = {};
const ctx = { SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (n) => tabs[n] || null }) }, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../apps-script/Code.gs"), "utf8"), ctx);
const S = ctx.SCHEMA, W = S.health_workouts.length;
const day = (d) => new Date(Date.UTC(2019, 0, 1) + d * 864e5).toISOString().slice(0, 10);
const workout = (user, id, date) => { const r = Array(W).fill(""); r[0] = user; r[1] = id; r[2] = date; return r; };
const mine = Array.from({ length: 800 }, (_, i) => workout("ana", "A" + i, day(i * 2)));
let failed = 0;
const check = (name, ok) => { console.log((ok ? "PASS " : "FAIL ") + name); if (!ok) failed++; };
const setUp = (logs, settings) => {
  tabs = {
    health_workouts: sheet([S.health_workouts, ...mine, workout("bo", "B1", day(5)), workout("ana", "A0", day(0)), workout("ana", "ODD", "3/4/2024")]),
    workout_logs: sheet([S.workout_logs, ...logs]),
    settings: sheet([S.settings, ...settings]),
  };
};
const ids = (a) => a.rows.map((r) => r[1]);

setUp([], []);
let a = ctx.healthNew_("ana");
const newest = mine.slice(-ctx.HEALTH_NEW_MAX).map((r) => r[1]);
check("past the cap, the newest are sent, in Sheet order", JSON.stringify(ids(a)) === JSON.stringify(newest) && a.more === true && a.total === 800);
check("never another person's, never a repeated id, never a date the web skips", a.rows.every((r) => r[0] === "ana") && !ids(a).includes("ODD"));

setUp([], [["ana", "health_from", day(10), "", ""], ["ana", "health_from", day(1500), "", ""]]);
a = ctx.healthNew_("ana");
check("the last start day counts, and nothing before it is sent", a.rows.every((r) => r[2] >= day(1500)) && a.total === mine.filter((r) => r[2] >= day(1500)).length && !a.more);

setUp(mine.slice(0, 799).map((r, i) => ["health-" + r[1], "ana", r[2], "", i % 3 ? "health" : "REMOVED health", "", "", ""]), []);
a = ctx.healthNew_("ana");
check("logged and removed logs count as there", JSON.stringify(ids(a)) === JSON.stringify(["A799"]) && a.total === 1);
check("Bo gets only Bo's", JSON.stringify(ids(ctx.healthNew_("BO"))) === JSON.stringify(["B1"]));

console.log(failed ? failed + " FAILED" : "ALL PASS");
process.exit(failed ? 1 : 0);
