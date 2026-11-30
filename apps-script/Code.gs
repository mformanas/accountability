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
 * Every value is stored as plain text, never as a formula.
 *
 * @OnlyCurrentDoc  Limits the script's access to this one spreadsheet.
 */

var SCHEMA = {
  users: ["user_id", "display_name", "created_at"],
  categories: ["id", "user_id", "name", "sort_order", "archived", "created_at"],
  checkins: ["user_id", "date", "category_id", "done", "updated_at"],
  favorite_workouts: ["id", "user_id", "name", "source", "quick_id", "items_json", "archived", "created_at"],
  workout_logs: ["id", "user_id", "date", "name", "mode", "items_json", "created_at"],
};

function doGet() {
  return json_({ ok: true, app: "accountability" });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    lock.waitLock(20000);
    return json_(handle_(req));
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  } finally {
    lock.releaseLock();
  }
}

function handle_(req) {
  var tab = req.tab;
  if (!SCHEMA.hasOwnProperty(tab)) throw new Error("Unknown tab: " + tab);
  var sheet = sheet_(tab);
  var width = SCHEMA[tab].length;

  switch (req.action) {
    case "read":
      return { ok: true, rows: readRows_(sheet, width) };

    case "append": {
      var rows = (req.rows || []).map(function (r) { return cleanRow_(r, width); });
      if (rows.length) writeRows_(sheet, sheet.getLastRow() + 1, rows);
      return { ok: true };
    }

    case "update": {
      var row = Number(req.row);
      if (!(row >= 2) || row > sheet.getLastRow()) throw new Error("No such row: " + req.row);
      writeRows_(sheet, row, [cleanRow_(req.values, width)]);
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
      writeRows_(sheet, target, [values]);
      return { ok: true, row: target };
    }

    default:
      throw new Error("Unknown action: " + req.action);
  }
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
