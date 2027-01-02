/**
 * Google sign-in for the accountability Sheet script. Paste this as a second file (SignIn.gs) next to Code.gs only
 * when switching sign-in on: it uses UrlFetchApp to fetch Google's sign-in keys, which needs one new permission
 * ("Connect to an external service"). Run authorizeSignIn once from the editor to allow it before deploying.
 * Steps and the way back: docs/google-sign-in.md.
 */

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
  // Always the signed-in person's own workouts, whatever user the request names.
  if (req.action === "healthNew" && me) return healthNew_(me);
  lock.waitLock(20000);
  try {
    if (!me) me = claimAccount_(who);
    if (req.action === "whoami") return { ok: true, user_id: me, name: displayName_(me, who), email: who.email };
    if (req.action === "syncCode") return { ok: true, user_id: me, code: syncCodeFor_(me) };
    if (req.action === "healthNew") return healthNew_(me);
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

