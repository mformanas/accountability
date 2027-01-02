/**
 * Accountability app: the script attached to the "Accountability app data" Sheet.
 *
 * Paste this whole file into Extensions > Apps Script in that Sheet, then
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * The web app URL goes in the repo's Actions variable APPS_SCRIPT_URL (see README: Setup).
 *
 * The app sends one JSON request per call (POST) and gets JSON back:
 *   { action: "read",   tab }                         -> { ok, rows }
 *   { action: "append", tab, rows }                   -> { ok }
 *   { action: "update", tab, row, values }            -> { ok }
 *   { action: "upsert", tab, keyColumns, values }     -> { ok, row }
 *   { action: "upsertMany", tab, keyColumns, rows }    -> { ok, changed }
 * A read of a Health tab can also take user, from, to, ids and omit (see readAnswer_).
 * Every value is stored as plain text, never as a formula.
 *
 * Apple Health steps (from the Health Sync iPhone app) use a plain link instead:
 *   GET ?action=steps&user=<user_id>&tz=<IANA time zone>&count=<steps>[&date=YYYY-MM-DD][&code=<private code>]
 * It saves that day's count in checkins (category_id "steps"); with no date, today in tz is used.
 * The rest of Apple Health comes as one POST: { action: "health", user, code, daily, workouts, sleep }
 * code is the person's private code from their sync link (see checkSyncCode_).
 * (see saveHealth_), into the health_daily, health_workouts and health_sleep tabs.
 *
 * Times: the script stamps them itself, in UTC (ISO 8601, e.g. 2026-12-01T19:10:00.000Z).
 *   updated_at  is set to now on every write of that row.
 *   created_at  keeps the existing row's value on upsert/update (blank stays blank for rows made
 *               before the column existed); a new row uses the time the app sent, or now.
 * New columns are added at the end of a tab, so older rows still read the same.
 *
 * @OnlyCurrentDoc  Limits the script's access to this one spreadsheet.
 */

var SCHEMA = {
  users: ["user_id", "display_name", "created_at"],
  categories: ["id", "user_id", "name", "sort_order", "archived", "created_at", "updated_at"],
  checkins: ["user_id", "date", "category_id", "done", "updated_at", "created_at"],
  favorite_workouts: ["id", "user_id", "name", "source", "quick_id", "items_json", "archived", "created_at", "updated_at"],
  workout_logs: ["id", "user_id", "date", "name", "mode", "items_json", "created_at", "updated_at"],
  // One row per person and setting, such as key workout_tab (the tab the Workout page opens on).
  settings: ["user_id", "key", "value", "created_at", "updated_at"],
  // Apple Health data sent by the Health Sync iPhone app (action "health", see saveHealth_).
  // One row per person, day and metric, e.g. active_energy 512 kcal. Units are in the unit column.
  health_daily: ["user_id", "date", "metric", "value", "unit", "updated_at", "created_at"],
  // One row per Apple Health workout, keyed by its Health id. SI units; everything else in details_json.
  health_workouts: [
    "user_id", "workout_id", "date", "start", "end", "type", "indoor", "duration_min", "distance_m",
    "active_kcal", "total_kcal", "avg_hr", "max_hr", "elevation_m", "avg_power_w", "max_power_w",
    "avg_cadence", "avg_speed_mps", "laps", "strokes", "pool_length_m", "source", "details_json",
    "updated_at", "created_at",
  ],
  // Water and meals logged by hand on Log a goal: one row per entry. health_json holds the amounts it adds, in Health
  // Sync's row shape, e.g. [{"metric":"water","value":500,"unit":"mL"}]. removed is TRUE once deleted.
  quick_logs: ["id", "user_id", "date", "kind", "label", "detail", "health_json", "removed", "created_at", "updated_at"],
  // One row per person and night (the date the night ends on). Minutes.
  health_sleep: [
    "user_id", "night", "start", "end", "in_bed_min", "asleep_min", "core_min", "deep_min", "rem_min",
    "awake_min", "source", "updated_at", "created_at",
  ],
};

/**
 * Private codes for the Apple Health link, one per person. Kept out of SCHEMA on purpose: the app's read, append,
 * update and upsert calls can't reach this tab, so no code is ever sent back by them.
 *   required  TRUE once a sync has arrived with the right code. From then on that person's Health Sync calls
 *             must carry it. Until then an install set up from an older link (no code) keeps working.
 */
var CODES_TAB = "sync_codes";
var CODES_HEADER = ["user_id", "code", "required", "created_at", "updated_at"];

/**
 * Google sign-in lives in its own file, SignIn.gs, pasted only when it is switched on (docs/google-sign-in.md).
 * Without that file this script needs no new Google permission and answers as before.
 */

/** Key columns per Health tab: rows with the same keys are replaced, not added again. */
var HEALTH_KEYS = { health_daily: [0, 1, 2], health_workouts: [0, 1], health_sleep: [0, 1] };

/** The date column of each tab a read can narrow (health_sleep files a night under the date it ends on). */
var DATE_COL = { health_daily: 1, health_workouts: 2, health_sleep: 1, workout_logs: 2 };
/** The same, under its old name: SignIn.gs uses it to pin these reads to the signed-in person. */
var HEALTH_DATE_COL = DATE_COL;
/** The column a read's ids pick by: the Health workout id, or the log id. */
var ID_COL = { health_workouts: 1, workout_logs: 0 };
/** Past this many separate runs of matching rows, a narrowed read reads the whole tab instead (one call is faster). */
var NARROW_MAX_RUNS = 40;
/** The most rows healthNew sends at once; more: true says there are more. */
var HEALTH_NEW_MAX = 300;

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action !== "steps") return json_({ ok: true, app: "accountability" });
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    return json_(saveSteps_(p));
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  } finally {
    lock.releaseLock();
  }
}

/** Saves one day's step count sent by the Shortcut. Replaces that day's earlier count. */
function saveSteps_(p) {
  var user = String(p.user || "").trim().replace(/\s+/g, " ").toLowerCase();
  if (!user) throw new Error("Missing user.");
  checkSyncCode_(user, p.code);
  // Shortcuts may send "8,123", "8123.0" or "8123 count"; a list of days keeps the last line (today).
  var lines = String(p.count || "").split(/[\r\n]+/).filter(function (l) { return l.trim(); });
  var m = /^\s*(\d[\d,]*(\.\d+)?)/.exec(lines.length ? lines[lines.length - 1] : "");
  if (!m) return { ok: true, saved: false, reason: "No steps yet today." };
  var steps = Math.round(Number(m[1].replace(/,/g, "")));
  if (!(steps >= 0 && steps <= 200000)) throw new Error("Step count out of range.");
  var date = /^\d{4}-\d{2}-\d{2}$/.test(p.date || "") ? p.date : todayIn_(p.tz);
  var sheet = sheet_("checkins");
  var width = SCHEMA.checkins.length;
  var values = cleanRow_([user, date, "steps", String(steps)], width);
  var all = readRows_(sheet, width);
  var found = -1;
  for (var i = 0; i < all.length && found < 0; i++) {
    if (all[i][0].toLowerCase() === user && all[i][1] === date && all[i][2] === "steps") found = i + 2;
  }
  var target = found > 0 ? found : sheet.getLastRow() + 1;
  writeRows_(sheet, target, [stamp_("checkins", values, found > 0 ? all[found - 2] : null, nowIso_())]);
  return { ok: true, saved: true, user: user, date: date, steps: steps };
}

/** Today's date (YYYY-MM-DD) in this time zone, or in the script's own if it's missing or unknown. */
function todayIn_(tz) {
  var zone = Session.getScriptTimeZone();
  if (tz && /^[A-Za-z_]+(\/[A-Za-z0-9_+\-]+)*$/.test(tz)) zone = tz;
  try {
    return Utilities.formatDate(new Date(), zone, "yyyy-MM-dd");
  } catch (err) {
    return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (typeof GOOGLE_CLIENT_ID === "string" && GOOGLE_CLIENT_ID && req.action !== "health") {
      return json_(signedIn_(req, lock));
    }
    // Reads don't wait behind other calls, so screens load faster. Writes still go one at a time.
    if (req.action === "healthNew") return json_(healthNew_(req.user));
    if (req.action === "read") {
      var fast = readNoLock_(req);
      if (fast) return json_(fast);
    }
    lock.waitLock(20000);
    locked = true;
    if (req.action === "health") return json_(saveHealth_(req));
    return json_(handle_(req));
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  } finally {
    if (locked) lock.releaseLock();
  }
}

/**
 * Reads a tab without taking the lock, when it already exists with the right header.
 * Returns null otherwise, so the locked path can create the tab or fix its header first.
 */
function readNoLock_(req) {
  var tab = req.tab;
  if (!SCHEMA.hasOwnProperty(tab)) throw new Error("Unknown tab: " + tab);
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tab);
  if (!sheet || sheet.getLastRow() < 1) return null;
  var header = SCHEMA[tab];
  var current = sheet.getRange(1, 1, 1, header.length).getDisplayValues()[0];
  if (current.join("\u0001") !== header.join("\u0001")) return null;
  return readAnswer_(tab, sheet, req);
}

/**
 * The answer to a read. A read of a Health tab or of workout_logs may ask for only part of it, so the web app loads
 * recent days first and older years only when a page needs them:
 *   user   only this person's rows (case ignored)
 *   from   only rows dated on or after this day (YYYY-MM-DD)
 *   to     only rows dated on or before this day
 *   ids    only these ids: Health workout ids in health_workouts, log ids in workout_logs
 *   omit   column names sent blank, such as ["details_json"] (rows keep every column, so nothing shifts)
 * Such an answer carries filtered: true, and first and last: the person's oldest and newest date in the tab,
 * whatever the dates asked for. A read with none of these, or of another tab, answers exactly as before.
 *
 * A narrowed read reads only the columns it narrows by, then only the matching rows, in runs of rows next to each
 * other (Jan 2: a whole-tab read of ten years took seconds). Past NARROW_MAX_RUNS runs it reads the whole tab once
 * instead. Either way the answer is the same rows, in Sheet order, as reading everything and filtering it.
 */
function readAnswer_(tab, sheet, req) {
  var width = SCHEMA[tab].length;
  var asked = req.user || req.from || req.to || req.ids || req.omit;
  if (!DATE_COL.hasOwnProperty(tab) || !asked) return { ok: true, rows: readRows_(sheet, width) };
  var userCol = SCHEMA[tab].indexOf("user_id");
  var at = DATE_COL[tab];
  var user = req.user ? String(req.user).trim().toLowerCase() : "";
  var from = /^\d{4}-\d{2}-\d{2}$/.test(req.from || "") ? req.from : "";
  var to = /^\d{4}-\d{2}-\d{2}$/.test(req.to || "") ? req.to : "";
  var ids = null;
  if (req.ids && ID_COL.hasOwnProperty(tab)) {
    ids = {};
    for (var k = 0; k < req.ids.length; k++) ids[String(req.ids[k])] = true;
  }
  var blank = [];
  var omit = req.omit || [];
  for (var c = 0; c < omit.length; c++) {
    var col = SCHEMA[tab].indexOf(String(omit[c]));
    if (col > 0) blank.push(col);
  }
  var n = sheet.getLastRow() - 1;
  if (n < 1) return { ok: true, rows: [], filtered: true, first: "", last: "" };
  var column = function (i) {
    return sheet.getRange(2, i + 1, n, 1).getDisplayValues().map(function (r) { return String(r[0]); });
  };
  // Only omit was asked: every row is in the answer, blank rows too, as before.
  var all = !user && !from && !to && !ids;
  var users = user ? column(userCol) : null;
  var days = column(at);
  var idsAt = ids ? column(ID_COL[tab]) : null;
  var keep = [];
  var first = "";
  var last = "";
  for (var i = 0; i < n; i++) {
    if (users && users[i].toLowerCase() !== user) continue;
    var day = days[i].slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      if (!first || day < first) first = day;
      if (!last || day > last) last = day;
    }
    if (!all) {
      if (from && !(day >= from)) continue;
      if (to && !(day <= to)) continue;
      if (ids && !ids[idsAt[i]]) continue;
    }
    keep.push(i);
  }
  var rows = rowsAt_(sheet, width, keep, blank, n);
  return { ok: true, rows: rows, filtered: true, first: first, last: last };
}

/**
 * The rows at these positions (0 = the first row under the header), in order, as text. Reads each run of rows next
 * to each other with one call, leaving the blank columns out of the read, or the whole tab (total rows) when there
 * are too many runs or more than half the rows are wanted anyway.
 */
function rowsAt_(sheet, width, keep, blank, total) {
  if (!keep.length) return [];
  var runs = [];
  for (var i = 0; i < keep.length; i++) {
    var r = runs[runs.length - 1];
    if (r && keep[i] === r.start + r.length) r.length++;
    else runs.push({ start: keep[i], length: 1 });
  }
  var parts = [];
  var from = 0;
  var cuts = blank.slice().sort(function (a, b) { return a - b; });
  for (var b = 0; b < cuts.length; b++) {
    if (cuts[b] > from) parts.push([from, cuts[b] - from]);
    from = cuts[b] + 1;
  }
  if (from < width) parts.push([from, width - from]);
  var blankRow = function () {
    var out = [];
    for (var j = 0; j < width; j++) out.push("");
    return out;
  };
  if (runs.length * parts.length > NARROW_MAX_RUNS || keep.length * 2 > total) {
    var whole = readRows_(sheet, width);
    return keep.map(function (p) {
      var row = whole[p];
      for (var q = 0; q < blank.length; q++) row[blank[q]] = "";
      return row;
    });
  }
  var out = [];
  runs.forEach(function (run) {
    var rows = [];
    for (var j = 0; j < run.length; j++) rows.push(blankRow());
    parts.forEach(function (part) {
      var got = sheet.getRange(run.start + 2, part[0] + 1, run.length, part[1]).getDisplayValues();
      for (var j = 0; j < run.length; j++) for (var c = 0; c < part[1]; c++) rows[j][part[0] + c] = String(got[j][c]);
    });
    out.push.apply(out, rows);
  });
  return out;
}

/**
 * The person's Apple Health workouts that aren't in their workout log yet, for the web app to add (lib/healthImport.ts).
 * Read-only and without the lock, like read. A log row with id "health-<workout id>" counts as there even when it was
 * removed in the app, so a removed one stays removed. Rows come whole (details_json too), at most HEALTH_NEW_MAX at a
 * time, in Sheet order; more: true when there are more, so the web app asks again after saving these. Saving twice is
 * harmless: the web app upserts by log id.
 */
function healthNew_(who) {
  var user = String(who || "").trim().toLowerCase();
  if (!user) throw new Error("Missing user.");
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var health = ss.getSheetByName("health_workouts");
  if (!health || health.getLastRow() < 2) return { ok: true, rows: [], more: false, total: 0 };
  var head = SCHEMA.health_workouts;
  var top = health.getRange(1, 1, 1, head.length).getDisplayValues()[0];
  if (top.join("\u0001") !== head.join("\u0001")) throw new Error("The health_workouts tab's header isn't as expected.");
  var have = {};
  var logs = ss.getSheetByName("workout_logs");
  if (logs && logs.getLastRow() >= 2) {
    var logHead = logs.getRange(1, 1, 1, 2).getDisplayValues()[0];
    if (logHead[0] !== "id" || logHead[1] !== "user_id") throw new Error("The workout_logs tab's header isn't as expected.");
    logs.getRange(2, 1, logs.getLastRow() - 1, 2).getDisplayValues().forEach(function (r) {
      if (String(r[1]).toLowerCase() === user) have[String(r[0])] = true;
    });
  }
  var from = healthFrom_(ss, user);
  // user_id, workout_id, date: the same three the web app's import checks (lib/healthImport.ts).
  var keys = health.getRange(2, 1, health.getLastRow() - 1, 3).getDisplayValues();
  var found = [];
  var seen = {};
  for (var i = 0; i < keys.length; i++) {
    var id = String(keys[i][1]);
    var date = String(keys[i][2]);
    if (String(keys[i][0]).toLowerCase() !== user || !id || have["health-" + id] || seen[id]) continue;
    // The web app never logs these, so sending them would only crowd out newer ones.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (from && date < from)) continue;
    seen[id] = true;
    found.push({ at: i, date: date });
  }
  // Newest first when there are more than fit, so new workouts always come through; sent in Sheet order.
  var pick = found.slice();
  if (pick.length > HEALTH_NEW_MAX) {
    pick.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : a.at - b.at; });
    pick = pick.slice(0, HEALTH_NEW_MAX);
  }
  var keep = pick.map(function (p) { return p.at; }).sort(function (a, b) { return a - b; });
  return { ok: true, rows: rowsAt_(health, head.length, keep, [], keys.length), more: found.length > HEALTH_NEW_MAX, total: found.length };
}

/** The person's start-over day (settings key health_from, YYYY-MM-DD), or "". The last matching row wins, as on the web. */
function healthFrom_(ss, user) {
  var sheet = ss.getSheetByName("settings");
  if (!sheet || sheet.getLastRow() < 2) return "";
  var day = "";
  sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getDisplayValues().forEach(function (r) {
    if (String(r[0]).toLowerCase() === user && r[1] === "health_from") day = String(r[2]);
  });
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : "";
}

function handle_(req) {
  var tab = req.tab;
  if (!SCHEMA.hasOwnProperty(tab)) throw new Error("Unknown tab: " + tab);
  var sheet = sheet_(tab);
  var width = SCHEMA[tab].length;

  switch (req.action) {
    case "read":
      return readAnswer_(tab, sheet, req);

    case "append": {
      var now = nowIso_();
      var rows = (req.rows || []).map(function (r) { return stamp_(tab, cleanRow_(r, width), null, now); });
      if (rows.length) writeRows_(sheet, sheet.getLastRow() + 1, rows);
      return { ok: true };
    }

    case "update": {
      var row = Number(req.row);
      if (!(row >= 2) || row > sheet.getLastRow()) throw new Error("No such row: " + req.row);
      var before = sheet.getRange(row, 1, 1, width).getDisplayValues()[0];
      writeRows_(sheet, row, [stamp_(tab, cleanRow_(req.values, width), before, nowIso_())]);
      return { ok: true };
    }

    case "upsert": {
      // Replace the row whose key columns match (user_id ignores case), or add one.
      var values = cleanRow_(req.values, width);
      var keys = req.keyColumns || [];
      var all = readRows_(sheet, width);
      var found = -1;
      for (var i = 0; i < all.length && found < 0; i++) {
        var match = keys.every(function (k) {
          return SCHEMA[tab][k] === "user_id"
            ? all[i][k].toLowerCase() === values[k].toLowerCase()
            : all[i][k] === values[k];
        });
        if (match) found = i + 2;
      }
      var target = found > 0 ? found : sheet.getLastRow() + 1;
      writeRows_(sheet, target, [stamp_(tab, values, found > 0 ? all[found - 2] : null, nowIso_())]);
      return { ok: true, row: target };
    }

    case "upsertMany": {
      // Many upserts in one read and one write: { tab, keyColumns, rows: [[…], …] }.
      var many = req.rows || [];
      if (many.length > 5000) throw new Error("Send at most 5000 rows at a time.");
      return { ok: true, changed: upsertMany_(tab, req.keyColumns || [], many, nowIso_()) };
    }

    default:
      throw new Error("Unknown action: " + req.action);
  }
}

/**
 * Saves a batch from the Health Sync iPhone app:
 *   { action: "health", user, daily: [[date, metric, value, unit]], workouts: [[workout_id, date, …, details_json]],
 *     sleep: [[night, start, …, source]] }
 * Each row is the tab's columns after user_id, without the time columns. A row whose keys are already there
 * replaces it (only when something changed); others are added. Answers how many rows changed per tab.
 */
function saveHealth_(req) {
  var user = String(req.user || "").trim().replace(/\s+/g, " ").toLowerCase();
  if (!user) throw new Error("Missing user.");
  checkSyncCode_(user, req.code);
  var now = nowIso_();
  var out = { ok: true };
  var parts = { daily: "health_daily", workouts: "health_workouts", sleep: "health_sleep" };
  for (var name in parts) {
    var rows = req[name];
    if (!rows || !rows.length) { out[name] = 0; continue; }
    if (rows.length > 5000) throw new Error("Send at most 5000 " + name + " rows at a time.");
    out[name] = upsertMany_(parts[name], HEALTH_KEYS[parts[name]], rows.map(function (r) {
      return [user].concat(r || []);
    }), now);
  }
  return out;
}

/**
 * Checks the private code on a Health Sync call (steps or health), under the lock. Throws when it doesn't fit:
 *   a code is sent but isn't this person's, or this person's code is required and none is sent.
 * The right code marks it required, so an older link stops working once the person has moved to the new one.
 * A person with no code yet, sending none, is let through as before.
 */
function checkSyncCode_(user, sent) {
  var code = String(sent || "").trim();
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CODES_TAB);
  var rows = sheet ? readRows_(sheet, CODES_HEADER.length) : [];
  var at = -1;
  for (var i = 0; i < rows.length && at < 0; i++) if (rows[i][0].toLowerCase() === user) at = i;
  var mine = at >= 0 ? rows[at] : null;
  if (!code) {
    if (mine && mine[2] === "TRUE") throw new Error("This sync link is out of date. Copy your sync link again.");
    return;
  }
  if (!mine || !mine[1] || !sameText_(mine[1], code)) throw new Error("This sync link doesn't match. Copy your sync link again.");
  if (mine[2] !== "TRUE") {
    var row = mine.slice();
    row[2] = "TRUE";
    row[4] = nowIso_();
    writeRows_(sheet, at + 2, [row]);
  }
}

/** Compares two texts without stopping at the first difference. */
function sameText_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Upserts many rows in one read and one write. Returns how many rows were added or changed. */
function upsertMany_(tab, keys, rows, now) {
  var sheet = sheet_(tab);
  var header = SCHEMA[tab];
  var width = header.length;
  var timeCols = [header.indexOf("created_at"), header.indexOf("updated_at")];
  var all = readRows_(sheet, width);
  var keyOf = function (r) {
    return keys.map(function (k) { return header[k] === "user_id" ? r[k].toLowerCase() : r[k]; }).join("\u0001");
  };
  var same = function (a, b) {
    for (var i = 0; i < width; i++) if (timeCols.indexOf(i) < 0 && a[i] !== b[i]) return false;
    return true;
  };
  var index = {};
  for (var i = 0; i < all.length; i++) index[keyOf(all[i])] = i;
  var first = -1;
  var changed = 0;
  rows.forEach(function (raw) {
    var v = cleanRow_(raw, width);
    var k = keyOf(v);
    var at = index.hasOwnProperty(k) ? index[k] : -1;
    if (at >= 0) {
      if (same(all[at], v)) return;
      all[at] = stamp_(tab, v, all[at], now);
    } else {
      at = all.length;
      all.push(stamp_(tab, v, null, now));
      index[k] = at;
    }
    if (first < 0 || at < first) first = at;
    changed++;
  });
  if (first >= 0) writeRows_(sheet, first + 2, all.slice(first));
  return changed;
}

function nowIso_() {
  return new Date().toISOString();
}

/**
 * Sets the row's time columns. before is the row being replaced (null for a new row).
 * updated_at is always now. created_at is kept from the row being replaced, even when that is blank
 * (an old row's creation time is unknown, so none is made up); a new row keeps the time sent, or now.
 */
function stamp_(tab, values, before, now) {
  var header = SCHEMA[tab];
  var c = header.indexOf("created_at");
  var u = header.indexOf("updated_at");
  if (c >= 0) values[c] = before ? String(before[c] || "") : values[c] || now;
  if (u >= 0) values[u] = now;
  return values;
}

/** The tab, created with its header row if it's missing. */
function sheet_(tab) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(tab) || ss.insertSheet(tab);
  var header = SCHEMA[tab];
  var current = sheet.getLastRow() > 0
    ? sheet.getRange(1, 1, 1, header.length).getDisplayValues()[0]
    : [];
  if (current.join("\u0001") !== header.join("\u0001")) {
    writeRows_(sheet, 1, [header.slice()]);
  }
  return sheet;
}

/** Every row below the header, as text, padded to the tab's width. */
function readRows_(sheet, width) {
  var last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, width).getDisplayValues().map(function (r) {
    return r.map(String);
  });
}

function cleanRow_(row, width) {
  var out = [];
  for (var i = 0; i < width; i++) {
    var v = row && row[i] != null ? String(row[i]) : "";
    out.push(v);
  }
  return out;
}

/** Writes rows as plain text. A leading apostrophe stops =, +, - and @ from becoming formulas. */
function writeRows_(sheet, startRow, rows) {
  var width = rows[0].length;
  var range = sheet.getRange(startRow, 1, rows.length, width);
  range.setNumberFormat("@");
  range.setValues(rows.map(function (r) {
    return r.map(function (v) { return /^[=+\-@']/.test(v) ? "'" + v : v; });
  }));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
