import tree from "./objects.json";

/** Нормалізація для пошуку: регістр + різні апострофи */
export const norm = (s) =>
  String(s ?? "")
    .toLocaleLowerCase("uk")
    .replace(/[ʼ'`´]/g, "’");

/** Плоский список позначуваних об'єктів (вузли без sidc — лише групи) */
export const OBJECTS = [];

(function walk(nodes, path) {
  for (const n of nodes) {
    if (n.sidc) {
      OBJECTS.push({
        sidc: n.sidc,
        nameUa: n.name_ua,
        nameEn: n.name_en,
        geometry: n.geojson_geometry,
        path,
        nameNorm: norm(n.name_ua),
        haystack: norm(`${n.name_ua} ${n.name_en} ${path.join(" ")} ${n.sidc}`),
      });
    }
    if (n.children) walk(n.children, [...path, n.name_ua]);
  }
})(tree, []);

/** Усі слова запиту мають зустрітися (у назвах, шляху або SIDC) */
export function searchObjects(query, limit = 50) {
  const tokens = norm(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return { items: [], total: 0 };

  const hits = [];
  for (const o of OBJECTS) {
    if (!tokens.every((t) => o.haystack.includes(t))) continue;
    const rank = o.nameNorm.startsWith(tokens[0]) ? 0 : o.nameNorm.includes(` ${tokens[0]}`) ? 1 : 2;
    hits.push([rank, o]);
  }
  hits.sort((a, b) => a[0] - b[0] || a[1].nameUa.length - b[1].nameUa.length);
  return { items: hits.slice(0, limit).map((h) => h[1]), total: hits.length };
}
