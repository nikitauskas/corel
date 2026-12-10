/**
 * SIDC (APP-6D / MIL-STD-2525D, 20 цифр) — єдине джерело істини для форми.
 *
 *  поз.   0-1   2     3        4-5          6       7        8-9       10-15    16-17  18-19
 *         версія контекст ідентиф. набір симв. статус  HQ/TF/D  ешелон    об'єкт   мод.1  мод.2
 */

export const SIDC_LENGTH = 20;
export const DEFAULT_SIDC = "10000000000000000000";

/** [початок, кінець) для кожного сегмента */
export const POS = {
  VERSION: [0, 2],
  CTX: [2, 3],
  HO: [3, 4], // ідентифікація (standard identity)
  SS: [4, 6], // набір символів
  ST: [6, 7], // статус / боєздатність
  HQ: [7, 8], // штаб / тактична група / хибний
  ADR: [8, 10], // ешелон
  ENTITY: [10, 16], // головний значок
  S1: [16, 18], // сектор 1 (модифікатор 1)
  S2: [18, 20], // сектор 2 (модифікатор 2)
};

export const CONTEXTS = [
  { code: "0", title: "Реальність" },
  { code: "1", title: "Навчання" },
  { code: "2", title: "Моделювання" },
];

export const EMPTY_ENTITY = "000000";

/** Символ-заповнювач шаблону: «взяти цей знак з оригінального SIDC» */
export const X = "X";

/** Шаблон: 20 символів, кожен — цифра або X */
export const isValidSidc = (s) => typeof s === "string" && /^[\dX]{20}$/.test(s);

export const hasX = (s) => String(s).includes(X);
export const isAllX = (s) => s.length > 0 && /^X+$/.test(s);

/** Шаблон -> SIDC для відмальовки: X замінюємо на 0 */
export const toRenderSidc = (template) => template.replace(/X/g, "0");

/** Залишає лише цифри та X (для вставки з пробілами/дефісами), обрізає до 20 */
export const cleanDigits = (s) =>
  String(s ?? "").toUpperCase().replace(/[^0-9X]/g, "").slice(0, SIDC_LENGTH);

export const getSeg = (sidc, key) => sidc.slice(POS[key][0], POS[key][1]);

/** Повертає новий SIDC із підміненим сегментом */
export function setSeg(sidc, key, value) {
  const [a, b] = POS[key];
  const v = String(value).padStart(b - a, "0").slice(0, b - a);
  return sidc.slice(0, a) + v + sidc.slice(b);
}