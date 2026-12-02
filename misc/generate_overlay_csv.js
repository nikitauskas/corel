#!/usr/bin/env node
/**
 * Generates an overlay CSV with one object per Point-SIDC from delta_all_objects.csv.
 * Objects are laid out on a grid starting at TOP_LEFT_MGRS:
 *   - STEP meters to the right per object
 *   - after SCENE_WIDTH meters -> move STEP meters down and start again from the left edge
 *
 * Usage: node generate_overlay_csv.js [input.csv] [output.csv]
 * No dependencies (MGRS <-> UTM handled inline).
 */
import fs from 'fs';
import crypto from 'crypto';

// ===================== HARDCODED PARAMS =====================
const TOP_LEFT_MGRS = '37UBP9860742294';
const STEP = 1000;            // meters
const SCENE_WIDTH = 37000;   // meters
const OVERLAY_NAME = 'НІКІТА';
const HIGHER_FORMATION = '78 одшб';      //'78 одшб';      // "Вище формування" for all entries
const PRESENCE_STATUS = 'Повністю боєздатний'; // "status of presence" for all entries

// APP-6D SIDC, 7th digit = status. Pick one key (or put the raw digit, e.g. '2').
const STATUS_DIGITS = {
  PRESENT: '0',
  PLANNED_ANTICIPATED: '1', // Planned / Anticipated / Suspect
  PRESENT_FULLY_CAPABLE: '2',
  PRESENT_DAMAGED: '3',
  PRESENT_DESTROYED: '4',
  PRESENT_FULL_TO_CAPACITY: '5',
};
const OBJECTS_STATUS = 'PRESENT_FULLY_CAPABLE';

// APP-6D SIDC, 4th digit = standard identity. Pick one key (or the raw digit).
const IDENTITY_DIGITS = {
  PENDING: { digit: '0', label: 'Очікує визначення' },
  UNKNOWN: { digit: '1', label: 'Невідомий' },
  ASSUMED_FRIEND: { digit: '2', label: 'Імовірно дружній' },
  FRIEND: { digit: '3', label: 'Дружній' },
  NEUTRAL: { digit: '4', label: 'Нейтральний' },
  SUSPECT: { digit: '5', label: 'Підозрілий' },
  HOSTILE: { digit: '6', label: 'Ворожий' },
};
const STANDARD_IDENTITY = 'PENDING';

const INPUT = process.argv[2] || 'delta_all_objects.csv';
const OUTPUT = process.argv[3] || 'generated_objects.csv';
// ============================================================

const HEADER = ["app6d type", "overlay name", "object id", "app6d sidc", "objects count", "name", "status of presence", "coordinates(mgrs)", "observation date/time", "updating datetime", "closest settlement", "distance from FLT (km)", "comments", "object creator", "object last editor", "object creation date/time", "Додаткова інформація", "Ідентифікація", "Час виявлення", "Вище формування", "Штаб / тактична група / індикатор хибності", "Ешелон", "Сектор 1", "Сектор 2", "Категорія", "Показник стану експлуатації", "Клас", "Мобільність", "Зауваження штабу", "Надійність / достовірність", "dd_asset", "dd_munition", "dd_munition_quantity", "dd_auto_guidance", "Класифікатор стану експлуатації", "Пілотований", "Висота", "Тип джерела", "area", "Тривалість готовності"];

// ---------- resolve SIDC settings ----------
const statusDigit = STATUS_DIGITS[OBJECTS_STATUS] ?? (/^\d$/.test(OBJECTS_STATUS) ? OBJECTS_STATUS : null);
if (statusDigit === null) throw new Error('Unknown OBJECTS_STATUS: ' + OBJECTS_STATUS);
const identity = IDENTITY_DIGITS[STANDARD_IDENTITY] ??
  Object.values(IDENTITY_DIGITS).find(v => v.digit === STANDARD_IDENTITY);
if (!identity) throw new Error('Unknown STANDARD_IDENTITY: ' + STANDARD_IDENTITY);

// 4th digit (index 3) = standard identity, 7th digit (index 6) = status
function applySidc(sidc) {
  if (sidc.length !== 20) throw new Error('SIDC must be 20 digits: ' + sidc);
  const a = sidc.split('');
  a[3] = identity.digit;
  a[6] = statusDigit;
  return a.join('');
}
const noDoubleQuotes = v => String(v).replace(/"/g, "'");

// ---------- CSV parse / stringify ----------
function parseCsv(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = ''; rows.push(row); row = [];
    } else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;

// ---------- MGRS <-> UTM (pure arithmetic) ----------
const E_LETTERS = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'];
const N_LETTERS = 'ABCDEFGHJKLMNPQRSTUV';
const BAND_MIN_N = { C: 1100000, D: 2000000, E: 2800000, F: 3700000, G: 4600000, H: 5500000, J: 6400000, K: 7300000, L: 8200000, M: 9100000, N: 0, P: 800000, Q: 1700000, R: 2600000, S: 3500000, T: 4400000, U: 5300000, V: 6200000, W: 7000000, X: 7900000 };

function mgrsToUtm(s) {
  const m = /^(\d{1,2})([C-X])([A-Z])([A-Z])(\d+)$/.exec(s.replace(/\s+/g, '').toUpperCase());
  if (!m) throw new Error('Bad MGRS: ' + s);
  const zone = +m[1], band = m[2], eL = m[3], nL = m[4], digits = m[5];
  const h = digits.length / 2, scale = Math.pow(10, 5 - h);
  const e = (E_LETTERS[(zone - 1) % 3].indexOf(eL) + 1) * 100000 + parseInt(digits.slice(0, h), 10) * scale;
  let n100 = N_LETTERS.indexOf(nL) - (zone % 2 === 0 ? 5 : 0);
  n100 = ((n100 % 20) + 20) % 20;
  let n = n100 * 100000 + parseInt(digits.slice(h), 10) * scale;
  while (n < BAND_MIN_N[band]) n += 2000000;
  return { zone, band, e, n };
}

function utmToMgrs({ zone, band, e, n }) {
  e = Math.round(e); n = Math.round(n);
  const eL = E_LETTERS[(zone - 1) % 3][Math.floor(e / 100000) - 1];
  const nIdx = (Math.floor(n / 100000) + (zone % 2 === 0 ? 5 : 0)) % 20;
  const pad = v => String(v % 100000).padStart(5, '0');
  return `${zone}${band}${eL}${N_LETTERS[nIdx]}${pad(e)}${pad(n)}`;
}

// ---------- mock helpers ----------
const pick = a => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const MONTHS = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const fmtDate = d => `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const randDate = () => new Date(2026, rnd(4, 8), rnd(1, 28), rnd(0, 23), rnd(0, 59));

const USERS = ['Chapa', 'Gor', 'Operator1', 'Analyst2'];
const SETTLEMENTS = [
  'н.п. ДОВГЕ, Дубовиківська громада, Синельниківський район, Дніпропетровська область',
  'ВОЛОДИМИРІВКА, Межівська громада, Синельниківський район, Дніпропетровська область',
  'н.п. ТЕРНІВКА, Терно́вська громада, Павлоградський район, Дніпропетровська область'];
const ECHELONS = ['Відділення', 'Взвод', 'Рота', 'Батальйон', 'Бригада'];
const CLASSES = ['Клас I', 'Клас II', 'Клас III'];
const MOBILITY = ['Колісний', 'Гусеничний', 'Пішки', 'Стаціонарний'];
const DIRS = ['півн.', 'півд.', 'сх.', 'зх.'];

function buildRow(typeName, sidc, idx, mgrs) {
  const obs = randDate(), upd = new Date(obs.getTime() + rnd(1, 90) * 86400000);
  const rowN = idx + 1;
  return [
    typeName, OVERLAY_NAME, crypto.randomUUID(), sidc, rnd(1, 10),
    `Об'єкт ${rowN}`, PRESENCE_STATUS, mgrs, fmtDate(obs), fmtDate(upd),
    `${(Math.random() * 3).toFixed(1)} км ${pick(DIRS)} ${pick(SETTLEMENTS)}`,
    (Math.random() * 40).toFixed(2), `Коментар для ${typeName}`,
    pick(USERS), pick(USERS), fmtDate(upd), `Додаткова інформація ${rowN}`,
    identity.label, fmtDate(obs), HIGHER_FORMATION, `ШТАБ-${rnd(1, 99)}`, pick(ECHELONS),
    `Сектор-${rnd(1, 9)}`, `Сектор-${rnd(1, 9)}`, `Категорія-${rnd(1, 5)}`,
    `${rnd(0, 100)}%`, pick(CLASSES), pick(MOBILITY), `Зауваження штабу ${rowN}`,
    pick(['A', 'B', 'C', 'D']) + rnd(1, 6), `asset_${rnd(1, 50)}`, `munition_${rnd(1, 50)}`,
    rnd(1, 20), pick(['Так', 'Ні']), pick(['Справний', 'Несправний']),
    pick(['Так', 'Ні']), rnd(0, 5000), pick(['Розвідка', 'Супутник', 'БпЛА', 'Агентура']),
    rnd(100, 5000), `${rnd(5, 120)} хв`
  ];
}

// ---------- main ----------
const rows = parseCsv(fs.readFileSync(INPUT, 'utf8'));
const head = rows[0];
const iSidc = head.indexOf('SIDC');
const iGeo = head.indexOf('GeoJsonGeometryType');
const iUa = head.findIndex(h => h.includes('[UA]'));
if (iSidc < 0 || iGeo < 0 || iUa < 0) throw new Error('Required columns not found');

const items = [];
for (const r of rows.slice(1)) {
  if (!r[iSidc] || !/Point/.test(r[iGeo] || '')) continue;
  const parts = r[iUa].split('->').map(s => s.trim()).filter(Boolean);
  items.push({ sidc: applySidc(r[iSidc].trim()), name: noDoubleQuotes(parts[parts.length - 1] || r[iSidc]) });
}

const origin = mgrsToUtm(TOP_LEFT_MGRS);
const perRow = Math.floor(SCENE_WIDTH / STEP);
const out = [HEADER.map(esc).join(',')];

items.forEach((it, i) => {
  const col = i % perRow, line = Math.floor(i / perRow);
  const mgrs = utmToMgrs({ ...origin, e: origin.e + col * STEP, n: origin.n - line * STEP });
  out.push(buildRow(it.name, it.sidc, i, mgrs).map(esc).join(','));
});

fs.writeFileSync(OUTPUT, '\uFEFF' + out.join('\r\n') + '\r\n', 'utf8');
console.log(`Objects: ${items.length}, per row: ${perRow}, rows: ${Math.ceil(items.length / perRow)} -> ${OUTPUT}`);
