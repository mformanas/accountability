/**
 * A weekly email to the script's owner when the Sheet is 90% full (Jan 2, his call: "Maybe when it's like at 90%").
 * Paste this as its own file (SheetSize.gs) next to Code.gs. It runs only from its own weekly trigger: doPost and
 * doGet never call it, so a failure here can't touch the app's calls, and it needs no Deploy (a trigger runs the
 * saved code). The warning goes to the developer only, never to the app's users.
 *
 * Google counts every cell of every tab's grid, empty ones too, so this adds up rows x columns of each tab.
 * The limit is 20 million cells per spreadsheet (Google doubled it from 10 million in September 2026).
 * After a warning it stays quiet for 30 days, and starts over once the Sheet is back under 90%.
 *
 * Set-up, once, by the owner in the editor: pick setUpSheetSizeCheck and press Run, then allow Google's box
 * (send email as you, run when you're not there, see your email address). It makes the weekly trigger and logs
 * how full the Sheet is now. dryRunSheetSize logs what would be sent at a made-up low threshold, and sends nothing.
 */
var CELL_LIMIT = 20000000;
var CELL_WARN_SHARE = 0.9;
var CELL_WARN_QUIET_DAYS = 30;
var CELL_WARN_KEY = "sheetSizeWarnedAt";

/** The weekly check (run by the trigger). */
function checkSheetSize() {
  return sheetSizeCheck_(CELL_WARN_SHARE, false);
}

/** Logs what the weekly check would send at a made-up 0.01% threshold. Sends nothing and changes nothing. */
function dryRunSheetSize() {
  return sheetSizeCheck_(0.0001, true);
}

/** Once, from the editor: the weekly trigger (Mondays, 9 AM in the project's time zone), then a look at today's size. */
function setUpSheetSizeCheck() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "checkSheetSize") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("checkSheetSize").timeBased().everyWeeks(1).onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(9).create();
  Logger.log("Weekly Sheet size check is on (Mondays around 9 AM).");
  return sheetSizeCheck_(CELL_WARN_SHARE, true);
}

/** Every cell Google counts: each tab's full grid, empty cells included. */
function sheetCells_(book) {
  return book.getSheets().reduce(function (sum, s) {
    return sum + s.getMaxRows() * s.getMaxColumns();
  }, 0);
}

function sheetSizeCheck_(share, dry) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var used = sheetCells_(book);
  var pct = Math.round((used / CELL_LIMIT) * 1000) / 10;
  var line = used.toLocaleString("en-US") + " of " + CELL_LIMIT.toLocaleString("en-US") + " cells (" + pct + "%)";
  var props = PropertiesService.getScriptProperties();
  if (used < CELL_LIMIT * share) {
    if (!dry) props.deleteProperty(CELL_WARN_KEY);
    Logger.log("Under the line: " + line + ". No email.");
    return { sent: false, used: used, pct: pct };
  }
  var last = Number(props.getProperty(CELL_WARN_KEY) || 0);
  if (!dry && last && Date.now() - last < CELL_WARN_QUIET_DAYS * 86400000) {
    Logger.log("Over the line (" + line + "), but a warning went out less than " + CELL_WARN_QUIET_DAYS + " days ago. No email.");
    return { sent: false, used: used, pct: pct };
  }
  var subject = "Accountability app: the Google Sheet is " + pct + "% full";
  var body =
    "The accountability app's Sheet \"" + book.getName() + "\" uses " + line + ".\n\n" +
    "Google stops a spreadsheet at " + CELL_LIMIT.toLocaleString("en-US") + " cells, empty cells included. " +
    "Deleting empty rows and columns at the bottom and right of each tab, or moving old rows to another spreadsheet, frees room.\n\n" +
    "Sheet: " + book.getUrl() + "\n\n" +
    "You'll hear again in " + CELL_WARN_QUIET_DAYS + " days if it's still over 90%.";
  var to = Session.getEffectiveUser().getEmail();
  if (dry) {
    Logger.log("Dry run, nothing sent. Would email the script's owner" + (to ? "" : " (no address found)") + ".\nSubject: " + subject + "\n\n" + body);
    return { sent: false, dry: true, used: used, pct: pct, subject: subject };
  }
  if (!to) throw new Error("No address for the script's owner.");
  MailApp.sendEmail(to, subject, body);
  props.setProperty(CELL_WARN_KEY, String(Date.now()));
  Logger.log("Warning sent: " + line + ".");
  return { sent: true, used: used, pct: pct };
}
