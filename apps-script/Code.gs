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
 * Google sign-in. Empty = off: the script answers exactly as before. Set to the web app's Google client ID
 * (public, it's also in the web page) to switch it on. Then every read and write from the web app must carry
 * a Google ID token (idToken), which this script checks itself, and each person sees and changes only their
 * own rows. Health Sync keeps sending with its private code and reads nothing.
 */
var GOOGLE_CLIENT_ID = "";

/**
 * Who each Google account is in the Sheet. Also kept out of SCHEMA, so the app's calls can't read or change it.
 * A row with a user_id and email but no google_sub ties an existing person to the Google account with that
 * verified email the first time it signs in (written by the Sheet's owner, never by the app).
 */
var ACCOUNTS_TAB = "accounts";
var ACCOUNTS_HEADER = ["google_sub", "user_id", "email", "created_at", "updated_at"];

/** Key columns per Health tab: rows with the same keys are replaced, not added again. */
var HEALTH_KEYS = { health_daily: [0, 1, 2], health_workouts: [0, 1], health_sleep: [0, 1] };

/** The date column of each Health tab (health_sleep files a night under the date it ends on). */
var HEALTH_DATE_COL = { health_daily: 1, health_workouts: 2, health_sleep: 1 };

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
    if (GOOGLE_CLIENT_ID && req.action !== "health") return json_(signedIn_(req, lock));
    // Reads don't wait behind other calls, so screens load faster. Writes still go one at a time.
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
  return readAnswer_(tab, readRows_(sheet, header.length), req);
}

/**
 * The answer to a read. A Health tab's read may ask for only part of it, so the web app loads recent days first
 * and older years only when a page needs them:
 *   user   only this person's rows (case ignored)
 *   from   only rows dated on or after this day (YYYY-MM-DD)
 *   to     only rows dated on or before this day
 *   ids    health_workouts only: only these workout ids
 *   omit   column names sent blank, such as ["details_json"] (rows keep every column, so nothing shifts)
 * Such an answer carries filtered: true, and first and last: the person's oldest and newest date in the tab,
 * whatever the dates asked for. A read with none of these, or of another tab, answers exactly as before.
 */
function readAnswer_(tab, rows, req) {
  var asked = req.user || req.from || req.to || req.ids || req.omit;
  if (!HEALTH_DATE_COL.hasOwnProperty(tab) || !asked) return { ok: true, rows: rows };
  var at = HEALTH_DATE_COL[tab];
  var user = req.user ? String(req.user).trim().toLowerCase() : "";
  var from = /^\d{4}-\d{2}-\d{2}$/.test(req.from || "") ? req.from : "";
  var to = /^\d{4}-\d{2}-\d{2}$/.test(req.to || "") ? req.to : "";
  var ids = null;
  if (req.ids && tab === "health_workouts") {
    ids = {};
    for (var k = 0; k < req.ids.length; k++) ids[String(req.ids[k])] = true;
  }
  var blank = [];
  var omit = req.omit || [];
  for (var c = 0; c < omit.length; c++) {
    var col = SCHEMA[tab].indexOf(String(omit[c]));
    if (col > 0) blank.push(col);
  }
  var out = [];
  var first = "";
  var last = "";
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (user && r[0].toLowerCase() !== user) continue;
    var day = r[at].slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      if (!first || day < first) first = day;
      if (!last || day > last) last = day;
    }
    if (from && !(day >= from)) continue;
    if (to && !(day <= to)) continue;
    if (ids && !ids[r[1]]) continue;
    if (blank.length) {
      r = r.slice();
      for (var b = 0; b < blank.length; b++) r[blank[b]] = "";
    }
    out.push(r);
  }
  return { ok: true, rows: out, filtered: true, first: first, last: last };
}

function handle_(req) {
  var tab = req.tab;
  if (!SCHEMA.hasOwnProperty(tab)) throw new Error("Unknown tab: " + tab);
  var sheet = sheet_(tab);
  var width = SCHEMA[tab].length;

  switch (req.action) {
    case "read":
      return readAnswer_(tab, readRows_(sheet, width), req);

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

// ---------- Google sign-in (on only when GOOGLE_CLIENT_ID is set) ----------

/**
 * Answers a web app call when sign-in is on. The ID token decides who is asking; the request's own user ids are
 * replaced by that person's, so nobody can read or change another person's rows.
 *   { action: "whoami", idToken }   -> { ok, user_id, name, email }
 *   { action: "syncCode", idToken } -> { ok, user_id, code }   (made the first time; only ever sent to its owner)
 *   read, append, update, upsert, upsertMany as before, limited to the person's own rows.
 */
function signedIn_(req, lock) {
  var who = verifyIdToken_(req.idToken);
  var me = findAccount_(who);
  if (req.action === "read" && me) {
    var fast = readNoLock_(ownReq_(req, me));
    if (fast) return ownRows_(req.tab, fast, me);
  }
  lock.waitLock(20000);
  try {
    if (!me) me = claimAccount_(who);
    if (req.action === "whoami") return { ok: true, user_id: me, name: displayName_(me, who), email: who.email };
    if (req.action === "syncCode") return { ok: true, user_id: me, code: syncCodeFor_(me) };
    var tab = req.tab;
    if (!SCHEMA.hasOwnProperty(tab)) throw new Error("Unknown tab: " + tab);
    var col = SCHEMA[tab].indexOf("user_id");
    if (col < 0) throw new Error("Unknown tab: " + tab);
    var mine = function (row) {
      var r = (row || []).slice();
      r[col] = me;
      return r;
    };
    var keys = (req.keyColumns || []).slice();
    if (keys.indexOf(col) < 0) keys.push(col);
    switch (req.action) {
      case "read":
        return ownRows_(tab, handle_(ownReq_(req, me)), me);
      case "append":
        return handle_({ action: "append", tab: tab, rows: (req.rows || []).map(mine) });
      case "update": {
        var sheet = sheet_(tab);
        var row = Number(req.row);
        if (!(row >= 2) || row > sheet.getLastRow()) throw new Error("No such row: " + req.row);
        var owner = sheet.getRange(row, col + 1, 1, 1).getDisplayValues()[0][0];
        if (String(owner).toLowerCase() !== me) throw new Error("No such row: " + req.row);
        return handle_({ action: "update", tab: tab, row: row, values: mine(req.values) });
      }
      case "upsert":
        return handle_({ action: "upsert", tab: tab, keyColumns: keys, values: mine(req.values) });
      case "upsertMany":
        return handle_({ action: "upsertMany", tab: tab, keyColumns: keys, rows: (req.rows || []).map(mine) });
      default:
        throw new Error("Unknown action: " + req.action);
    }
  } finally {
    lock.releaseLock();
  }
}

/** The read asked for, limited to this person (Health tabs filter by user in readAnswer_). */
function ownReq_(req, me) {
  var out = {};
  for (var k in req) if (req.hasOwnProperty(k) && k !== "idToken") out[k] = req[k];
  if (HEALTH_DATE_COL.hasOwnProperty(req.tab)) out.user = me;
  return out;
}

/** Drops every row that isn't this person's from a read's answer. */
function ownRows_(tab, answer, me) {
  var col = SCHEMA[tab].indexOf("user_id");
  if (col < 0) throw new Error("Unknown tab: " + tab);
  answer.rows = answer.rows.filter(function (r) { return String(r[col]).toLowerCase() === me; });
  return answer;
}

/** The person's user_id for this Google account, or "" when it has no row yet. */
function findAccount_(who) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ACCOUNTS_TAB);
  var rows = sheet ? readRows_(sheet, ACCOUNTS_HEADER.length) : [];
  for (var i = 0; i < rows.length; i++) if (rows[i][0] && rows[i][0] === who.sub) return rows[i][1].toLowerCase();
  return "";
}

/**
 * Under the lock: ties this Google account to a person. First a row the Sheet's owner prepared (same verified
 * email, no google_sub yet), else a brand-new person with a random id, so a typed or Google name never reaches
 * anyone else's rows.
 */
function claimAccount_(who) {
  var sheet = namedSheet_(ACCOUNTS_TAB, ACCOUNTS_HEADER);
  var rows = readRows_(sheet, ACCOUNTS_HEADER.length);
  var now = nowIso_();
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][0] === who.sub) return rows[i][1].toLowerCase();
  }
  for (var j = 0; j < rows.length; j++) {
    var r = rows[j];
    if (!r[0] && r[1] && who.emailVerified && r[2].trim().toLowerCase() === who.email) {
      writeRows_(sheet, j + 2, [[who.sub, r[1], r[2], r[3] || now, now]]);
      return r[1].toLowerCase();
    }
  }
  var id = "u-" + Utilities.getUuid().replace(/-/g, "").slice(0, 12).toLowerCase();
  writeRows_(sheet, sheet.getLastRow() + 1, [[who.sub, id, who.email, now, now]]);
  var users = sheet_("users");
  writeRows_(users, users.getLastRow() + 1, [cleanRow_([id, who.name || who.email.split("@")[0], now], SCHEMA.users.length)]);
  return id;
}

function displayName_(me, who) {
  var users = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("users");
  var rows = users ? readRows_(users, SCHEMA.users.length) : [];
  for (var i = 0; i < rows.length; i++) if (rows[i][0].toLowerCase() === me && rows[i][1]) return rows[i][1];
  return who.name || me;
}

/** Under the lock: the person's private code for their Apple Health link, made the first time it's asked for. */
function syncCodeFor_(me) {
  var sheet = namedSheet_(CODES_TAB, CODES_HEADER);
  var rows = readRows_(sheet, CODES_HEADER.length);
  for (var i = 0; i < rows.length; i++) if (rows[i][0].toLowerCase() === me && rows[i][1]) return rows[i][1];
  var code = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "").slice(0, 32);
  var now = nowIso_();
  writeRows_(sheet, sheet.getLastRow() + 1, [[me, code, "", now, now]]);
  return code;
}

/** A tab outside SCHEMA, created with its header row if it's missing. */
function namedSheet_(name, header) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sheet.getLastRow() < 1) writeRows_(sheet, 1, [header.slice()]);
  return sheet;
}

/**
 * Checks a Google ID token here in the script: Google's signature (RS256, keys from Google, kept for six
 * hours), issuer, audience = GOOGLE_CLIENT_ID, and not expired. Returns { sub, email, emailVerified, name }.
 */
function verifyIdToken_(token) {
  var again = "Sign in again.";
  if (typeof token !== "string" || token.split(".").length !== 3) throw new Error(again);
  var parts = token.split(".");
  var header, claims;
  try {
    header = JSON.parse(b64Text_(parts[0]));
    claims = JSON.parse(b64Text_(parts[1]));
  } catch (err) {
    throw new Error(again);
  }
  if (header.alg !== "RS256" || !header.kid) throw new Error(again);
  var key = googleKey_(header.kid);
  if (!key || !rsaOk_(parts[0] + "." + parts[1], parts[2], key)) throw new Error(again);
  var now = Math.floor(Date.now() / 1000);
  if (claims.iss !== "accounts.google.com" && claims.iss !== "https://accounts.google.com") throw new Error(again);
  if (claims.aud !== GOOGLE_CLIENT_ID) throw new Error(again);
  if (!(Number(claims.exp) > now - 30)) throw new Error(again);
  if (!claims.sub) throw new Error(again);
  return {
    sub: String(claims.sub),
    email: String(claims.email || "").trim().toLowerCase(),
    emailVerified: claims.email_verified === true || claims.email_verified === "true",
    name: String(claims.name || claims.given_name || "").slice(0, 60),
  };
}

/** Google's public key with this id, from a six-hour copy or fresh from Google. */
function googleKey_(kid) {
  var cache = CacheService.getScriptCache();
  var saved = cache.get("google_keys");
  var keys = saved ? JSON.parse(saved) : null;
  var find = function () {
    for (var i = 0; keys && i < keys.length; i++) if (keys[i].kid === kid) return keys[i];
    return null;
  };
  if (find()) return find();
  var res = UrlFetchApp.fetch("https://www.googleapis.com/oauth2/v3/certs", { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return null;
  keys = JSON.parse(res.getContentText()).keys || [];
  cache.put("google_keys", JSON.stringify(keys), 21600);
  return find();
}

/** RS256 (RSASSA-PKCS1-v1_5 with SHA-256) check of a signature against a Google key { n, e }. */
function rsaOk_(signed, sigB64, key) {
  var n = bytesToBig_(b64Bytes_(key.n));
  var e = bytesToBig_(b64Bytes_(key.e));
  var sigBytes = b64Bytes_(sigB64);
  var len = b64Bytes_(key.n).length;
  if (sigBytes.length !== len) return false;
  var m = modPow_(bytesToBig_(sigBytes), e, n);
  var hex = m.toString(16);
  while (hex.length < len * 2) hex = "0" + hex;
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, signed, Utilities.Charset.UTF_8);
  var hash = digest.map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join("");
  var info = "3031300d060960864801650304020105000420" + hash;
  var pad = "";
  for (var i = 0; i < len - 3 - info.length / 2; i++) pad += "ff";
  return sameText_(hex, "0001" + pad + "00" + info);
}

function modPow_(base, exp, mod) {
  var result = BigInt(1);
  base = base % mod;
  while (exp > BigInt(0)) {
    if (exp & BigInt(1)) result = (result * base) % mod;
    exp = exp >> BigInt(1);
    base = (base * base) % mod;
  }
  return result;
}

function bytesToBig_(bytes) {
  var hex = "";
  for (var i = 0; i < bytes.length; i++) hex += ("0" + (bytes[i] & 255).toString(16)).slice(-2);
  return BigInt("0x" + (hex || "0"));
}

function b64Bytes_(text) {
  var t = String(text).replace(/-/g, "+").replace(/_/g, "/");
  while (t.length % 4) t += "=";
  return Utilities.base64Decode(t);
}

function b64Text_(text) {
  return Utilities.newBlob(b64Bytes_(text)).getDataAsString("UTF-8");
}

/**
 * Run this once from the script editor after pasting, before deploying: it asks for the one new permission
 * sign-in needs ("Connect to an external service", to fetch Google's sign-in keys). It changes nothing.
 */
function authorizeSignIn() {
  var res = UrlFetchApp.fetch("https://www.googleapis.com/oauth2/v3/certs", { muteHttpExceptions: true });
  Logger.log("Google sign-in keys: HTTP " + res.getResponseCode());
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
