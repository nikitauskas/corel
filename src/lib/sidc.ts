/**
 * Returns the canonical matching key for a 20-char APP-6D SIDC, ignoring
 * wildcard fields: Version [0..1], Standard Identity [2..3] (friend/enemy),
 * Status [6] (present/damaged/destroyed), HQ/TF [7], and Amplifier [8..9].
 * Matches on Symbol Set (SS [4..5]), Entity/Type/Subtype (EEEEEE [10..15]),
 * Modifier 1 (M1 [16..17]), and Modifier 2 (M2 [18..19]).
 */
export function getSidcMatchKey(sidc: string): string {
  const s = sidc.trim();
  if (s.length !== 20) return s;
  return s.slice(4, 6) + s.slice(10, 20);
}

/**
 * Replaces SS [4..5] and EEEEEE+M1+M2 [10..19] of `csvSidc` with those from
 * `replacementTemplateSidc`, preserving `csvSidc`'s own Standard Identity
 * (friend/enemy), Status (present/damaged), HQ, and Amplifier fields.
 */
export function applySidcReplacement(
  csvSidc: string,
  replacementTemplateSidc: string,
): string {
  const orig = csvSidc.trim();
  const repl = replacementTemplateSidc.trim();
  if (orig.length !== 20 || repl.length !== 20) return repl;
  return orig.slice(0, 4) + repl.slice(4, 6) + orig.slice(6, 10) + repl.slice(10, 20);
}

export function buildSidcReplacementMap(
  replacements: [string, string][],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const [orig, repl] of replacements) {
    if (orig && repl) {
      map.set(getSidcMatchKey(orig), repl);
    }
  }
  return map;
}
