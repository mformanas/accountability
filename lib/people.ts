/** A steady color for each person, so the same friend always has the same dot. */
export function personHue(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return h;
}

/** The first letter of a name, for a person's round face. */
export const initial = (name: string) => Array.from(name.trim())[0]?.toUpperCase() ?? "?";
