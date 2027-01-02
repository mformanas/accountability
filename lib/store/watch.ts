// Every write the app sends goes through here (Jan 2).
// - While one is on its way, closing or reloading the tab asks first, so a log can't be cut off halfway.
//   Settings (Set goals) don't ask: they're kept on this device and sent again from there (lib/unsent.ts).
// - In the demo only, ?net=slow makes each write take 4 seconds and ?net=fail makes it fail after 2, so both
//   can be tried without touching real data. ?net=ok goes back to normal. The pick lasts while the tab is open.
import { demoSessionStorage } from "../demo";
import type { Store } from "./types";

const WRITE = /^(add|create|remove|rename|restore|set|update|watch|unwatch)/;
const NET_KEY = "demo-net";

let sending = 0;
const askBeforeLeaving = (e: BeforeUnloadEvent) => {
  e.preventDefault();
  e.returnValue = "";
};
function begin() {
  if (sending++ === 0 && typeof window !== "undefined") window.addEventListener("beforeunload", askBeforeLeaving);
}
function end() {
  if (--sending === 0 && typeof window !== "undefined") window.removeEventListener("beforeunload", askBeforeLeaving);
}

/** The demo's pretend connection, read from the address when the page loads (not at the first write, which may come
 *  after the page has moved on): "slow", "fail" or "" (normal). */
function readNet() {
  if (typeof window === "undefined") return;
  const s = demoSessionStorage();
  try {
    const asked = new URLSearchParams(window.location.search).get("net");
    if (asked === "slow" || asked === "fail") s?.setItem(NET_KEY, asked);
    else if (asked !== null) s?.removeItem(NET_KEY);
  } catch {
    // Storage blocked: normal connection.
  }
}
readNet();
function demoNet(): string {
  try {
    return demoSessionStorage()?.getItem(NET_KEY) ?? "";
  } catch {
    return "";
  }
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const cache = new WeakMap<Store, Store>();
export function watched(store: Store, demo: boolean): Store {
  const had = cache.get(store);
  if (had) return had;
  const out = new Proxy(store, {
    get(target, prop) {
      const v = Reflect.get(target, prop, target);
      if (typeof v !== "function" || typeof prop !== "string" || !WRITE.test(prop)) return v;
      return async (...args: unknown[]) => {
        const kept = prop === "setSetting";
        if (!kept) begin();
        try {
          const net = demo ? demoNet() : "";
          if (net === "slow") await wait(4000);
          if (net === "fail") {
            await wait(2000);
            throw new Error("The connection dropped (demo test).");
          }
          return await (v as (...a: unknown[]) => unknown).apply(target, args);
        } finally {
          if (!kept) end();
        }
      };
    },
  });
  cache.set(store, out);
  return out;
}
