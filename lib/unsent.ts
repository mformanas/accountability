// Settings that outlive the page (Jan 2). A change to Set goals is kept on this device the moment it's saved and
// sent from there, so leaving the page while it says "Saving…", a reload, or a slow or lost connection never loses
// it. Until the Sheet has it, every page reads the kept copy, and the next page that reads it sends it again.
// If a send fails, a note says so on whatever page is open, with Try again. Demo changes are kept with the demo's
// own data, in this tab only.
import { CACHE_PREFIX, requireUser } from "./session";
import { demoSessionStorage, isDemo } from "./demo";
import { getStore } from "./store";
import { START_CHECKED } from "./store/healthFrom";

const checkedHere = () => {
  try {
    return !!sessionStorage.getItem(START_CHECKED);
  } catch {
    return true;
  }
};

const PREFIX = `${CACHE_PREFIX}unsent:`;
const box = (): Storage | undefined => {
  if (isDemo()) return demoSessionStorage();
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
};
const slot = (user: string, key: string) => `${PREFIX}${user}:${key}`;
const read = (k: string) => {
  try {
    return box()?.getItem(k) ?? null;
  } catch {
    return null;
  }
};
const forget = (k: string) => {
  try {
    box()?.removeItem(k);
  } catch {
    // Nothing kept.
  }
};

/** One send at a time per setting, so an older value can never land after a newer one. */
const queue = new Map<string, Promise<void>>();

/** Keeps the setting on this device, then sends it. Resolves once the Sheet (or the demo) has it. */
export function keepAndSend(key: string, value: string): Promise<void> {
  const user = requireUser().id;
  const k = slot(user, key);
  try {
    box()?.setItem(k, value);
  } catch {
    // Storage full or blocked: the send below still goes.
  }
  const next = (queue.get(k) ?? Promise.resolve()).catch(() => {}).then(() => send(user, key, k, value));
  queue.set(k, next);
  void next.finally(() => queue.get(k) === next && queue.delete(k)).catch(() => {});
  return next;
}

async function send(user: string, key: string, k: string, fallback: string) {
  // The newest kept value goes, so changes made while a send was on its way go in one more send.
  const value = read(k) ?? fallback;
  try {
    await getStore().setSetting(user, key, value);
  } catch (e) {
    showProblem(`Couldn't save your goal changes. ${(e as Error).message || ""} They're kept on this device.`.replace(/\s+/g, " "), resendAll);
    throw e;
  }
  if (read(k) === value) forget(k);
  if (!hasUnsent()) hideProblem(true);
}

/** The kept copy of a setting that hasn't reached the Sheet yet, if any. Sends it again when nothing is sending it. */
export function keptSetting(key: string): string | null {
  // Until the start-over check has run in this tab, nothing kept is shown or sent (lib/store/healthFrom.ts).
  if (!isDemo() && !checkedHere()) return null;
  const k = slot(requireUser().id, key);
  const v = read(k);
  if (v !== null && !queue.has(k)) void keepAndSend(key, v).catch(() => {});
  return v;
}

function hasUnsent() {
  let user: string;
  try {
    user = requireUser().id;
  } catch {
    return false;
  }
  return keptKeys(user).length > 0;
}
function keptKeys(user: string) {
  const s = box();
  const out: string[] = [];
  if (!s) return out;
  const start = `${PREFIX}${user}:`;
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k?.startsWith(start)) out.push(k.slice(start.length));
  }
  return out;
}

/** Sends every kept setting of the signed-in person again. */
function resendAll() {
  let user: string;
  try {
    user = requireUser().id;
  } catch {
    return;
  }
  for (const key of keptKeys(user)) {
    const k = slot(user, key);
    if (!queue.has(k)) void keepAndSend(key, read(k) ?? "").catch(() => {});
  }
}
if (typeof window !== "undefined") window.addEventListener("online", resendAll);

// ---------------------------------------------------------------------------------------------------------------
// The note at the bottom of the screen. Plain page elements, so it shows on any page, even after the page that
// saved has gone.

let note: HTMLDivElement | null = null;

/** Shows a problem with a save on whatever page is open. With `retry`, a Try again button; otherwise a close button. */
export function showProblem(message: string, retry?: () => void) {
  if (typeof document === "undefined") return;
  if (!note) {
    note = document.createElement("div");
    note.className = "save-note";
    note.setAttribute("role", "alert");
    document.body.appendChild(note);
  }
  note.replaceChildren();
  const text = document.createElement("span");
  text.textContent = message;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "text-button";
  button.textContent = retry ? "Try again" : "Close";
  button.onclick = () => {
    hideProblem();
    retry?.();
  };
  note.append(text, button);
  note.hidden = false;
}

function hideProblem(onlySaveProblem = false) {
  if (!note) return;
  if (onlySaveProblem && !note.textContent?.startsWith("Couldn't save your goal changes")) return;
  note.hidden = true;
}
