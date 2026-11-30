/**
 * People get in by typing their name. "Manas", "manas " and "MANAS" are the same person.
 * The id stored on every row is the trimmed, lowercased name.
 */
export function nameToId(name: string) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/** The name as it will be shown, with extra spaces removed. */
export function cleanDisplayName(name: unknown) {
  return typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
}

/** Why a name can't be used, or null if it's fine. */
export function nameProblem(display: string) {
  if (!display) return "Type your name to continue.";
  if (display.length > 40) return "Keep your name to 40 characters or fewer.";
  return null;
}

/** The cookie that remembers who's using this device. */
export const WHO_COOKIE = "who";
export const WHO_MAX_AGE = 60 * 60 * 24 * 365; // a year, until they switch person
