import { randomBytes, scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

/** Hash format stored in the Sheet: scrypt$<salt hex>$<hash hex>. The passcode itself is never stored. */
export async function hashPasscode(passcode: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(passcode, salt, 32);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPasscode(passcode: string, stored: string): Promise<boolean> {
  const [algo, saltHex, hashHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scryptAsync(passcode, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export const USERNAME_RULE = /^[a-z0-9][a-z0-9._-]{2,29}$/;
export const MIN_PASSCODE = 6;

// Simple per-username lockout after repeated wrong passcodes. Kept in memory,
// so it resets when the server restarts; enough to slow down casual guessing.
const failures = new Map<string, { count: number; until: number }>();
const MAX_FAILURES = 8;
const LOCK_MS = 15 * 60 * 1000;

export function isLocked(id: string) {
  const f = failures.get(id);
  return Boolean(f && f.until > Date.now());
}

export function recordFailure(id: string) {
  const f = failures.get(id) ?? { count: 0, until: 0 };
  f.count += 1;
  if (f.count >= MAX_FAILURES) {
    f.until = Date.now() + LOCK_MS;
    f.count = 0;
  }
  failures.set(id, f);
}

export function clearFailures(id: string) {
  failures.set(id, { count: 0, until: 0 });
}
