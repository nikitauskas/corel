#!/usr/bin/env node
/**
 * Builds the object tree JSON from the Delta objects CSV (no dependencies).
 *
 * Usage:  node generate-tree.js <input.csv> [output.json]
 *         (defaults: delta_all_objects_orig.csv -> delta_objects_tree.json)
 *
 * Hierarchy comes from the "[EN] Name" / "[UA] Назва" columns, whose levels are
 * separated by "->". Missing intermediate parents are created as grouping nodes.
 */
const fs = require('fs');

// Minimal RFC-4180 CSV parser (quotes, escaped quotes, CRLF, BOM).
function parseCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

// "->A ->B ->C" => ["A","B","C"]  (also tolerates "→" and a stray leading apostrophe)
const splitPath = (s) =>
  String(s || '')
    .replace(/→/g, '->')
    .split('->')
    .map((x) => x.trim().replace(/^'+/, '').trim())
    .filter(Boolean);

// "['Point']" => "Point"
const clean = (s) => String(s || '').replace(/^\[|\]$|'/g, '').trim();

function buildTree(csvText) {
  const rows = parseCsv(csvText);
  const header = rows.shift();
  const col = (name) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error('Column not found: ' + name);
    return i;
  };
  const iSidc = col('SIDC'), iDelta = col('DeltaGeometryType'), iGeo = col('GeoJsonGeometryType');
  const iEn = col('[EN] Name'), iUa = col('[UA] Назва');

  const root = new Map();
  const getNode = (en, ua) => {
    let level = root, node = null;
    en.forEach((name, i) => {
      node = level.get(name);
      if (!node) {
        node = { name_en: name, name_ua: i < ua.length ? ua[i] : name, _c: new Map() };
        level.set(name, node);
      }
      level = node._c;
    });
    return node;
  };

  for (const r of rows) {
    const en = splitPath(r[iEn]), ua = splitPath(r[iUa]);
    if (!en.length) continue;
    const node = getNode(en, ua);
    if (ua.length >= en.length) node.name_ua = ua[en.length - 1];
    node.sidc = r[iSidc] || '';
    node.delta_geometry = clean(r[iDelta]);
    node.geojson_geometry = clean(r[iGeo]);
  }

  const finish = (map) =>
    [...map.values()].map((n) => {
      const out = {
        name_en: n.name_en, name_ua: n.name_ua,
        ...(n.sidc !== undefined && {
          sidc: n.sidc, delta_geometry: n.delta_geometry, geojson_geometry: n.geojson_geometry,
        }),
      };
      const children = finish(n._c);
      if (children.length) out.children = children;
      return out;
    });
  return finish(root);
}

module.exports = { buildTree, parseCsv };

if (require.main === module) {
  const [input = 'delta_all_objects_orig.csv', output = 'delta_objects_tree.json'] = process.argv.slice(2);
  const tree = buildTree(fs.readFileSync(input, 'utf8'));
  fs.writeFileSync(output, JSON.stringify(tree, null, 2));
  const count = (l) => l.reduce((s, n) => s + 1 + count(n.children || []), 0);
  console.log(`${output}: ${tree.length} top-level groups, ${count(tree)} nodes`);
}
