# Google sign-in

**On for the real app since Jan 2, 2027.** The steps below are how it was switched on, kept for a new copy or a change.
In this repository the client ID in `SignIn.gs` stays empty; the live copy on the Sheet has it filled in, so never paste
this file over the live one without putting that line back.

With it on, the real page asks people to continue with Google, every call to the Sheet
script carries their Google ID token, and the script checks it itself (`verifyIdToken_` in `apps-script/SignIn.gs`),
so each person reads and changes only their own rows. The test site never asks to sign in.

Health Sync doesn't sign in. Its sync link carries a private code, made by the script the first time the signed-in
person opens Connect Apple Health, and handed only to them. The page shows only a Copy link button. Health Sync
keeps the code in the iPhone's Keychain and sends it with every sync; those calls can save that person's health
data and read nothing. A link made before codes keeps working until the first sync with the new link, then stops.

## 1. Get a client ID (free, once, in Google Cloud)

1. Open https://console.cloud.google.com/auth/clients and create a project (any name) or pick one.
2. If it asks to set up the Google Auth Platform first: app name (e.g. Accountability), support email, audience
   **External**, contact email, agree, Create.
3. **Create client**: type **Web application**, any name.
4. **Authorized JavaScript origins**: add `https://mformanas.github.io` (no path; Google refuses a path here).
   **Authorized redirect URIs**: add `https://mformanas.github.io/accountability/signin/`, exactly, with the last slash.
   The button sends the whole page to Google and Google sends it back to that address with the sign-in in the
   address's `#` part (OpenID Connect, `response_type=id_token`), which a static site can read. No popup: Google's
   popup left a white page on a phone (Jan 2). A wrong or missing address shows Google's `Error 400:
   redirect_uri_mismatch` after the press. The page checks a one-time nonce and state and takes the sign-in out of the
   address at once; the script checks Google's signature, the client ID and the expiry as before, so this needed no
   script change.
5. Create, and copy the **Client ID** (ends in `.apps.googleusercontent.com`). No secret is needed.

Sign in with Google asks only for name, email and profile picture, so no Google review is needed and it works
while the app is still in Testing, without adding test users.

## 2. Switch it on: web first, then the script

First tie everyone who already uses the app to their Google address (section 3). Without that row they sign in as
someone new, and the first-time setup starts.

1. Web: in the repo, Settings > Secrets and variables > Actions > Variables, add `GOOGLE_CLIENT_ID` with the client
   ID, then re-run the Pages workflow and wait for it to finish. The page now has sign-in built in but keeps working
   the old way: on each load it asks the script once whether it checks sign-in, and the current script doesn't.
2. Script: in the Sheet's Apps Script, add a second file named SignIn (next to Code.gs, which stays as it is), paste
   `apps-script/SignIn.gs`, set `var GOOGLE_CLIENT_ID = "<client ID>";` there (not in this repository), save, run **authorizeSignIn** once from the editor and allow the new permission ("Connect to an external
   service", used to fetch Google's sign-in keys), then Deploy > Manage deployments > edit > New version > Deploy.
3. Reload the page. It sees the script checking sign-in and opens the sign-in page: Continue with Google, pick the
   account, allow sharing name, email and profile picture with the site. The first sign-in with the address in the
   `accounts` tab lands on that person's existing data. Then open Connect Apple Health, tap Copy link and paste it
   into Health Sync once.

Doing the script first would lock the current page out until the web step finishes, so keep this order. A page left
open from before step 1 shows errors after step 2 until it is reloaded.

## Going back

1. Script: Deploy > Manage deployments > edit > pick the previous version (the one before SignIn was added) > Deploy. Everything opens up as before;
   browsers already signed in keep working, and a new sign-in sees the older script and falls back to the name page.
2. Web: delete the `GOOGLE_CLIENT_ID` variable and re-run the Pages workflow.

The `accounts` and `sync_codes` tabs can stay; the older script never reads them. A Health Sync link with a code
keeps syncing on the older script, which ignores the code.

## 3. Existing people

A new Google account always gets a new random user id, never one picked from a name. To tie an existing person
to their Google account, the Sheet's owner adds one row to the `accounts` tab before they sign in:
`google_sub` empty, `user_id` = the existing id, `email` = their Google address. The first sign-in with that
verified address fills in `google_sub`; after that only that Google account is that person. The app itself can't
read or write the `accounts` or `sync_codes` tabs.
