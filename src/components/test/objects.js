import tree from "../delta_objects_tree.json";

/** Нормалізація для пошуку: регістр + різні апострофи */
export const norm = (s) =>
  String(s ?? "")
    .toLocaleLowerCase("uk")
    .replace(/[ʼ'`´]/g, "’");

/** Плоский список позначуваних об'єктів (вузли без sidc — лише групи) */
export const OBJECTS = [];

/** Набори символів (поз. 5–6): кореневі вузли дерева, код береться з першого нащадка з sidc */
export const SYMBOL_SETS = [];

const firstSidc = (n) => {
  if (n.sidc) return n.sidc;
  for (const c of n.children ?? []) {
    const s = firstSidc(c);
    if (s) return s;
  }
  return null;
};

(function walk(nodes, path) {
  for (const n of nodes) {
    if (n.sidc) {
      OBJECTS.push({
        sidc: n.sidc,
        ss: n.sidc.slice(4, 6),
        entity: n.sidc.slice(10, 16),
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

for (const root of tree) {
  const s = firstSidc(root);
  if (s) SYMBOL_SETS.push({ code: s.slice(4, 6), nameUa: root.name_ua, nameEn: root.name_en });
}
SYMBOL_SETS.sort((a, b) => a.code.localeCompare(b.code));

/** Об'єкти за набором символів */
const BY_SET = new Map();
/** «набір+значок» → об'єкт (для зворотного пошуку за SIDC) */
const BY_KEY = new Map();
for (const o of OBJECTS) {
  if (!BY_SET.has(o.ss)) BY_SET.set(o.ss, []);
  BY_SET.get(o.ss).push(o);
  if (!BY_KEY.has(o.ss + o.entity)) BY_KEY.set(o.ss + o.entity, o);
}

/** Знаходить об'єкт за SIDC (береться набір символів і значок: поз. 5–6 та 11–16) */
export const findObject = (sidc) => BY_KEY.get(sidc.slice(4, 6) + sidc.slice(10, 16)) ?? null;

export const getSymbolSet = (code) => SYMBOL_SETS.find((s) => s.code === code) ?? null;

/**
 * Усі слова запиту мають зустрітися (у назвах, шляху або SIDC).
 * symbolSet: код набору — шукати лише в ньому; "00"/порожньо — по всіх наборах.
 * Без запиту й з обраним набором повертає початок списку (перегляд набору).
 */
export function searchObjects(query, { symbolSet = "00", limit = 50 } = {}) {
  const tokens = norm(query).split(/\s+/).filter(Boolean);
  const pool = symbolSet && symbolSet !== "00" ? BY_SET.get(symbolSet) ?? [] : OBJECTS;
  if (!tokens.length) {
    return symbolSet && symbolSet !== "00"
      ? { items: pool.slice(0, limit), total: pool.length }
      : { items: [], total: 0 };
  }

  const hits = [];
  for (const o of pool) {
    if (!tokens.every((t) => o.haystack.includes(t))) continue;
    const rank = o.nameNorm.startsWith(tokens[0]) ? 0 : o.nameNorm.includes(` ${tokens[0]}`) ? 1 : 2;
    hits.push([rank, o]);
  }
  hits.sort((a, b) => a[0] - b[0] || a[1].nameUa.length - b[1].nameUa.length);
  return { items: hits.slice(0, limit).map((h) => h[1]), total: hits.length };
}
