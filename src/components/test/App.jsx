import { useMemo, useRef, useState } from "react";
import structure from "./structure.json";
import ObjectSearch from "./ObjectSearch.jsx";
import IconSelect from "./IconSelect.jsx";
import { SYMBOL_SETS, findObject, getSymbolSet } from "./objects";
import {
  CONTEXTS,
  DEFAULT_SIDC,
  EMPTY_ENTITY,
  POS,
  SIDC_LENGTH,
  cleanDigits,
  getSeg,
  hasX,
  isAllX,
  isValidSidc,
  setSeg,
  toRenderSidc,
} from "./sidc";
import { renderMilSymPreviewToSvg } from "../../lib/scid-delta-symbols-min.js";

const PREVIEW_SIZE = 256;

/** Шаблон -> SVG (X малюємо як 0). Кеш, бо в списках десятки мініатюр. */
const iconCache = new Map();
function renderIcon(template) {
  if (iconCache.has(template)) return iconCache.get(template);
  let svg = "";
  try {
    const out = renderMilSymPreviewToSvg(
      { width: PREVIEW_SIZE, height: PREVIEW_SIZE, padding: 0, sidc: toRenderSidc(template), coordinates: [[10, 10]] },
      10,
    );
    svg =
      typeof out === "string"
        ? out.replace(/<svg([^>]*?)\swidth="[^"]*"\sheight="[^"]*"/, '<svg$1 width="100%" height="100%"')
        : "";
  } catch {
    svg = "";
  }
  iconCache.set(template, svg);
  return svg;
}

/** Підпис значення X у списках */
const X_LABEL = "X - так само як в оригіналі";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/* ---------- допоміжні функції ---------- */

/** Поля форми, значення яких живуть у SIDC (ключ -> сегмент) */
const SIDC_FIELDS = ["HO", "ST", "HQ", "ADR", "S1", "S2"];

const defaultCode = (f) =>
  f.modifiers.find((m) => /^0+$/.test(m.code))?.code ?? f.modifiers[0].code;

/** Значення полів, яких немає в SIDC (дата, текст, число…) */
const initialExtras = () => {
  const v = {};
  for (const s of structure.sections)
    for (const f of s.fields) if (f.t !== "S") v[f.key] = "";
  return v;
};

/** Початковий SIDC: типові значення полів зі structure.json */
const initialSidc = () => {
  let sidc = DEFAULT_SIDC;
  for (const s of structure.sections)
    for (const f of s.fields)
      if (f.t === "S" && SIDC_FIELDS.includes(f.key)) sidc = setSeg(sidc, f.key, defaultCode(f));
  return sidc;
};

/** "2026-12-09T14:30" -> "091430ZDEC26" */
function formatDtg(local) {
  const m = local?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return "";
  const [, y, mo, d, h, mi] = m;
  return `${d}${h}${mi}Z${MONTHS[+mo - 1]}${y.slice(2)}`;
}

/** Сегменти SIDC: VV-C-A-SS-S-H-EE-EEEEEE-M1-M2 */
/** Версія стандарту фіксована й не редагується */
const FIXED_VERSION = "10";

const SIDC_ABBR = [
  { abbr: "VV", key: "VERSION", len: 2, name: "Версія", hint: "Версія стандарту" },
  { abbr: "C", key: "CTX", len: 1, name: "Контекст", hint: "Реальність, навчання, моделювання" },
  { abbr: "A", key: "HO", len: 1, name: "Ідентифікація", hint: "Дружній, ворожий, нейтральний тощо" },
  { abbr: "SS", key: "SS", len: 2, name: "Набір символів", hint: "Повітря, суша, море…" },
  { abbr: "S", key: "ST", len: 1, name: "Статус", hint: "Присутній, пошкоджений, знищений" },
  { abbr: "H", key: "HQ", len: 1, name: "Штаб / тактична група / хибний", hint: "Індикатор штабу, тактичної групи або хибної цілі" },
  { abbr: "EE", key: "ADR", len: 2, name: "Ешелон", hint: "Ешелон / мобільність / буксирована антена" },
  { abbr: "EEEEEE", key: "ENTITY", len: 6, name: "Код об'єкта", hint: "Головний значок" },
  { abbr: "M1", key: "S1", len: 2, name: "Модифікатор 1", hint: "Дрібний текст у значку, над значком" },
  { abbr: "M2", key: "S2", len: 2, name: "Модифікатор 2", hint: "Дрібний текст у значку, під значком" },
];

/** Позначки полів форми: ключ сегмента -> абревіатура */
const FIELD_TAGS = {
  CTX: "C",
  HO: "A",
  SS: "SS",
  ST: "S",
  HQ: "H",
  ADR: "EE",
  ENTITY: "EEEEEE",
  S1: "M1",
  S2: "M2",
};

/** Порядок полів — як у SIDC */
const FORM_ORDER = ["CTX", "HO", "SS", "ST", "HQ", "ADR", "ENTITY", "S1", "S2"];

const allFields = structure.sections.flatMap((s) => s.fields);
const fieldByKey = Object.fromEntries(allFields.map((f) => [f.key, f]));

const inputCls =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 " +
  "placeholder:text-stone-400 focus:border-moss-600 focus:outline-none focus:ring-2 " +
  "focus:ring-moss-600/25 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400";

/* ---------- поле форми ---------- */

function Field({ field, value, onChange, preview, allowX = true }) {
  const tag = FIELD_TAGS[field.key];
  const id = `f-${field.key}`;
  const disabled = field.t === "A" && field.enabled === false;
  const res = field.res ?? {};
  let control;

  if (field.t === "S") {
    const len = POS[field.key][1] - POS[field.key][0];
    const options = [
      ...(allowX ? [{ value: "X".repeat(len), label: X_LABEL }] : []),
      ...field.modifiers.map((m) => ({ value: m.code, label: `${m.title} (${m.code})` })),
    ];
    /* код, введений у SIDC вручну, якого немає в довіднику */
    if (!options.some((o) => o.value === value))
      options.push({
        value,
        label: hasX(value) ? `Власне значення (${value})` : `Невідоме значення (${value})`,
      });
    control = (
      <IconSelect
        id={id}
        value={value}
        onChange={onChange}
        options={options.map((o) => ({ ...o, preview: preview ? () => preview(o.value) : undefined }))}
      />
    );
  } else if (field.type === "ENUM") {
    control = (
      <select
        id={id}
        className={inputCls}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">— не вибрано —</option>
        {field.items.map((it) => (
          <option key={it.id} value={it.id}>
            {it.fullDisplayName || it.name}
          </option>
        ))}
      </select>
    );
  } else if (field.type === "DTG") {
    control = (
      <input
        id={id}
        type="datetime-local"
        className={inputCls}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  } else if (["SIGNED_NUMBER", "DECIMAL_NUMBER", "ANGLE"].includes(field.type)) {
    const isAngle = field.type === "ANGLE";
    const step = res.fr === 0 ? 1 : res.fr ? 10 ** -res.fr : "any";
    control = (
      <input
        id={id}
        type="number"
        className={inputCls}
        value={value}
        disabled={disabled}
        min={isAngle ? 0 : res.min}
        max={isAngle ? 360 : res.max}
        step={isAngle ? 1 : step}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  } else {
    control = (
      <input
        id={id}
        type="text"
        className={inputCls}
        value={value}
        disabled={disabled}
        maxLength={res.max}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-stone-700">
          {tag && <span className="font-mono text-stone-500">[{tag}] </span>}
          {field.title}
        </label>
        {field.type === "TEXT" && res.max ? (
          <span className="text-xs tabular-nums text-stone-400">
            {value.length}/{res.max}
          </span>
        ) : null}
      </div>
      {control}
    </div>
  );
}

/* ---------- попередній перегляд ---------- */

/** Абревіатура сегмента з підказкою при наведенні (на стані, без залежності від CSS-варіантів) */
function Abbr({ p, align }) {
  const [open, setOpen] = useState(false);
  const pos =
    align === "left"
      ? { left: 0 }
      : align === "right"
        ? { right: 0 }
        : { left: "50%", transform: "translateX(-50%)" };
  return (
    <span
      className="relative cursor-help text-[11px] leading-none text-stone-500"
      style={{ position: "relative" }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <span className="border-b border-dotted border-stone-400" style={{ color: open ? "#15803d" : undefined }}>
        {p.abbr}
      </span>
      {open && (
        <span
          role="tooltip"
          className="rounded bg-stone-800 px-2 py-1 text-left font-sans text-xs leading-snug text-white shadow-lg"
          style={{
            position: "absolute",
            bottom: "100%",
            marginBottom: 6,
            zIndex: 50,
            width: "max-content",
            maxWidth: 220,
            pointerEvents: "none",
            background: "#292524",
            color: "#fff",
            ...pos,
          }}
        >
          <span style={{ display: "block", fontWeight: 600 }}>{p.name}</span>
          <span style={{ display: "block", color: "#d6d3d1" }}>{p.hint}</span>
        </span>
      )}
    </span>
  );
}

/**
 * Редактор SIDC: 10 окремих полів без рамок, кожне під своєю абревіатурою.
 * Поки сегмент неповний, зміни лишаються в чернетці й не ламають решту коду;
 * повний сегмент застосовується одразу й переносить фокус на наступний.
 */
function SidcInput({ sidc, onChange }) {
  const [drafts, setDrafts] = useState({});
  const refs = useRef([]);

  const setDraft = (key, v) =>
    setDrafts((d) => {
      const n = { ...d };
      if (v === null) delete n[key];
      else n[key] = v;
      return n;
    });

  const focusSeg = (i) => {
    if (i < 1) return; // версія (VV) недоступна для фокуса
    const el = refs.current[i];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const handleChange = (i, e) => {
    const { key, len } = SIDC_ABBR[i];
    const allowed = key === "SS" ? /[^0-9]/g : /[^0-9X]/g; // у наборі символів X недопустимий
    const d = e.target.value.toUpperCase().replace(allowed, "").slice(0, len);
    if (d.length === len) {
      setDraft(key, null);
      onChange(setSeg(sidc, key, d));
      if (i < SIDC_ABBR.length - 1) focusSeg(i + 1);
    } else {
      setDraft(key, d);
    }
  };

  const handleBlur = (i) => {
    const { key, len } = SIDC_ABBR[i];
    const d = drafts[key];
    if (d) onChange(setSeg(sidc, key, /^X+$/.test(d) ? "X".repeat(len) : d.padStart(len, "0")));
    setDraft(key, null);
  };

  const handleKeyDown = (i, e) => {
    const { key } = SIDC_ABBR[i];
    const el = e.target;
    if (e.key === "Backspace" && (drafts[key] === "" || el.value === "") && i > 1) {
      e.preventDefault();
      focusSeg(i - 1);
    } else if (e.key === "ArrowLeft" && el.selectionStart === 0 && i > 1) {
      e.preventDefault();
      focusSeg(i - 1);
    } else if (e.key === "ArrowRight" && el.selectionEnd === el.value.length && i < SIDC_ABBR.length - 1) {
      e.preventDefault();
      focusSeg(i + 1);
    }
  };

  /* вставка: цифри заповнюють код починаючи з поточного сегмента (20 цифр — весь код) */
  const handlePaste = (i, e) => {
    const digits = cleanDigits(e.clipboardData.getData("text"));
    if (!digits) return;
    e.preventDefault();
    const start = POS[SIDC_ABBR[i].key][0];
    const next = (sidc.slice(0, start) + digits + sidc.slice(start + digits.length)).slice(0, SIDC_LENGTH);
    setDrafts({});
    onChange(next);
  };

  return (
    <div>
      <div className="flex justify-between gap-1 rounded-md border border-stone-300 bg-white px-1 py-1.5 font-mono">
        {SIDC_ABBR.map((p, i) => {
          const pos = i < 3 ? "left-0" : i > 6 ? "right-0" : "left-1/2 -translate-x-1/2";
          return (
            <div key={p.key} className="flex flex-col items-center">
              <Abbr p={p} align={i < 3 ? "left" : i > 6 ? "right" : "center"} />
              <input
                ref={(el) => (refs.current[i] = el)}
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                aria-label={`${p.abbr} — ${p.name}`}
                value={p.key === "VERSION" ? FIXED_VERSION : (drafts[p.key] ?? getSeg(sidc, p.key))}
                readOnly={p.key === "VERSION"}
                tabIndex={p.key === "VERSION" ? -1 : undefined}
                title={p.key === "VERSION" ? "Версія фіксована" : undefined}
                style={{ width: `calc(${p.len}ch + 0.6rem)`, ...(p.key === "VERSION" ? { cursor: "default", color: "#78716c", pointerEvents: "none" } : {}) }}
                className={
                  "mt-1 rounded border border-transparent bg-transparent px-0 py-0.5 text-center text-sm " +
                  "text-stone-900 hover:border-stone-300 focus:border-moss-600 focus:bg-moss-50 " +
                  "focus:outline-none focus:ring-2 focus:ring-moss-600/25 " +
                  (drafts[p.key] !== undefined ? "bg-amber-50" : "")
                }
                onFocus={(e) => p.key !== "VERSION" && e.target.select()}
                onChange={(e) => handleChange(i, e)}
                onBlur={() => handleBlur(i)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                onPaste={(e) => handlePaste(i, e)}
              />
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-stone-500">
        Цифри або X (X — взяти цю частину з оригінального SIDC). Можна вставити весь шаблон із 20 символів
      </p>
    </div>
  );
}

function Preview({ svg, sidc, filled, onSidcChange, onReset }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sidc);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* буфер обміну недоступний */
    }
  };

  return (
    <aside style={{ flex: "0 0 400px", maxWidth: "100%", position: "sticky", top: 16 }}>
      <div className="rounded-xl border border-stone-300 bg-white p-5">
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-dashed border-stone-300 bg-moss-50">
          {svg ? (
            <div
              className="h-full w-full"
              style={{ width: "100%", height: "100%" }}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          ) : (
            <div className="px-6 text-center text-sm text-stone-500">
              <p className="font-medium text-stone-700">Тут буде SVG</p>
              <p className="mt-1 font-mono text-xs">renderMilSymPreviewToSvg()</p>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-stone-800">SIDC</h2>
          <button
            type="button"
            onClick={copy}
            className="rounded-md px-2 py-1 text-xs font-medium text-moss-700 hover:bg-moss-100 focus-visible:outline-2 focus-visible:outline-moss-600"
          >
            {copied ? "Скопійовано" : "Копіювати"}
          </button>
        </div>
        <div className="mt-2">
          <SidcInput sidc={sidc} onChange={onSidcChange} />
        </div>
        {filled.length > 0 && (
          <dl className="mt-5 space-y-1.5 border-t border-stone-200 pt-4 text-sm">
            {filled.map(([label, val]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-stone-500">{label}</dt>
                <dd className="text-right font-medium text-stone-800 break-words">{val}</dd>
              </div>
            ))}
          </dl>
        )}

        <button
          type="button"
          onClick={onReset}
          className="mt-5 w-full rounded-md border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-moss-600"
        >
          Скинути
        </button>
      </div>
    </aside>
  );
}

/* ---------- застосунок ---------- */

/* Поля секції «Основне»: контекст і набір символів — звичайні списки */
const CONTEXT_FIELD = {
  key: "CTX",
  t: "S",
  title: "Контекст",
  modifiers: CONTEXTS,
};
const SYMBOL_SET_FIELD = {
  key: "SS",
  t: "S",
  title: "Набір символів",
  modifiers: SYMBOL_SETS.map((s) => ({ code: s.code, title: s.nameUa })),
};

/** Версія завжди 10; у наборі символів X не допускається */
const normalizeSidc = (v) =>
  setSeg(setSeg(v, "VERSION", FIXED_VERSION), "SS", getSeg(v, "SS").replace(/X/g, "0"));

export default function App() {
  const [sidc, setSidc] = useState(() => normalizeSidc(initialSidc()));
  const [extras, setExtras] = useState(initialExtras);
  const setExtra = (key) => (val) => setExtras((v) => ({ ...v, [key]: val }));

  /** Змінює один сегмент SIDC */
  const setPart = (key) => (val) => setSidc((s) => setSeg(s, key, val));

  const symbolSet = getSeg(sidc, "SS");
  /* пошук значків: якщо набір символів — X, шукаємо по всіх наборах */
  const searchSet = hasX(symbolSet) ? "00" : symbolSet;
  const object = useMemo(() => findObject(sidc), [sidc]);
  const entity = getSeg(sidc, "ENTITY");

  /* зміна набору: значок лишається, лише якщо такий самий існує в новому наборі */
  const changeSymbolSet = (code) =>
    setSidc((s) => {
      const next = setSeg(s, "SS", code);
      /* з X значок перевірити неможливо — лишаємо як є */
      if (hasX(code) || hasX(getSeg(s, "ENTITY"))) return next;
      return findObject(next) ? next : setSeg(next, "ENTITY", EMPTY_ENTITY);
    });

  /* вибір значка підтягує і його набір символів */
  const pickObject = (o) => setSidc((s) => setSeg(setSeg(s, "SS", o.ss), "ENTITY", o.entity));

  /* значення модифікаторів (не SIDC) для рендера */
  const modifiers = useMemo(() => {
    const out = {};
    for (const f of allFields) {
      if (f.t === "S" || !extras[f.key]) continue;
      out[f.key] = f.type === "DTG" ? formatDtg(extras[f.key]) : extras[f.key];
    }
    return out;
  }, [extras]);

  /* Мініатюра для пункту списку: лише рамка (контекст, ідентифікація, набір)
     + той параметр, що змінюється. Решта (статус, штаб, ешелон, значок, модифікатори) — порожні. */
  const bareSidc = (over = {}) => {
    let b = DEFAULT_SIDC;
    for (const k of ["VERSION", "CTX", "HO", "SS"]) b = setSeg(b, k, getSeg(sidc, k));
    for (const [k, v] of Object.entries(over)) b = setSeg(b, k, v);
    return b;
  };
  const previewFor = (key) => (code) =>
    renderIcon(
      bareSidc(
        /* модифікатори M1/M2 малюються лише разом зі значком — беремо поточний */
        key === "S1" || key === "S2" ? { ENTITY: getSeg(sidc, "ENTITY"), [key]: code } : { [key]: code },
      ),
    );

  const svg = useMemo(() => renderIcon(sidc), [sidc]);

  /* підписи для списку «заповнені поля» */
  const filled = useMemo(() => {
    const rows = Object.entries(modifiers).map(([key, val]) => {
      const f = allFields.find((x) => x.key === key);
      const item = f.items?.find((i) => i.id === val);
      return [f.title, item ? item.acronym || item.name : val];
    });
    const asIs = "Як в оригіналі (X)";
    const ctx = getSeg(sidc, "CTX");
    const head = [
      ["Контекст", isAllX(ctx) ? asIs : (CONTEXTS.find((c) => c.code === ctx)?.title ?? "—")],
      [
        "Набір символів",
        isAllX(symbolSet) ? asIs : (getSymbolSet(symbolSet)?.nameUa ?? `Невідомий (${symbolSet})`),
      ],
    ];
    if (object) head.push(["Значок", object.nameUa]);
    else if (isAllX(entity)) head.push(["Значок", asIs]);
    else if (entity !== EMPTY_ENTITY) head.push(["Значок", `Невідомий код (${entity})`]);
    return [...head, ...rows];
  }, [modifiers, object, sidc, symbolSet, entity]);

  return (
    <div className="min-h-screen bg-stone-100 font-sans text-stone-900">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Конструктор тактичного знака</h1>

        <div className="mt-6" style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 24 }}>
          <form
            onSubmit={(e) => e.preventDefault()}
            className="space-y-4 rounded-xl border border-stone-300 bg-white p-5"
            style={{ flex: "1 1 360px", minWidth: 0 }}
          >
            {FORM_ORDER.map((key) => {
              if (key === "CTX")
                return <Field key={key} field={CONTEXT_FIELD} value={getSeg(sidc, "CTX")} onChange={setPart("CTX")} preview={previewFor("CTX")} />;
              if (key === "SS")
                return <Field key={key} field={SYMBOL_SET_FIELD} value={symbolSet} onChange={changeSymbolSet} preview={previewFor("SS")} allowX={false} />;
              if (key === "ENTITY")
                return (
                  <div key={key}>
                    <p className="mb-1 text-sm font-medium text-stone-700">
                      <span className="font-mono text-stone-500">[{FIELD_TAGS.ENTITY}] </span>
                      Головний значок
                    </p>
                    <ObjectSearch
                      value={object}
                      symbolSet={searchSet}
                      onChange={pickObject}
                      renderPreview={(o) => renderIcon(bareSidc({ SS: o.ss, ENTITY: o.entity }))}
                      onReset={
                        entity !== EMPTY_ENTITY ? () => setSidc((s) => setSeg(s, "ENTITY", EMPTY_ENTITY)) : undefined
                      }
                    />
                    {isAllX(entity) ? (
                      <div className="mt-3 flex items-center justify-between gap-3 rounded-md border border-moss-600/30 bg-moss-50 px-3 py-2.5">
                        <p className="text-sm font-medium text-stone-900">{X_LABEL}</p>
                        <button
                          type="button"
                          onClick={() => setSidc((s) => setSeg(s, "ENTITY", EMPTY_ENTITY))}
                          className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-stone-600 hover:bg-white"
                        >
                          Скинути
                        </button>
                      </div>
                    ) : null}
                    {!object && entity !== EMPTY_ENTITY && !hasX(entity) && (
                      <p className="mt-2 text-xs text-amber-700">
                        Код значка {entity} відсутній у довіднику вибраного набору символів.
                      </p>
                    )}
                    {symbolSet === "00" && (
                      <p className="mt-2 text-xs text-stone-500">
                        Набір символів не вибрано — пошук іде по всіх наборах, а вибраний значок сам
                        встановить потрібний набір.
                      </p>
                    )}
                  </div>
                );
              const field = fieldByKey[key];
              return field ? (
                <Field key={key} field={field} value={getSeg(sidc, key)} onChange={setPart(key)} preview={previewFor(key)} />
              ) : null;
            })}
            {/* поля поза SIDC (якщо з'являться у structure.json) */}
            {allFields
              .filter((f) => f.t !== "S")
              .map((f) => (
                <Field key={f.key} field={f} value={extras[f.key] ?? ""} onChange={setExtra(f.key)} />
              ))}
          </form>

          <Preview
            svg={svg}
            sidc={sidc}
            filled={filled}
            onSidcChange={(v) => isValidSidc(v) && setSidc(normalizeSidc(v))}
            onReset={() => {
              setSidc(initialSidc());
              setExtras(initialExtras());
            }}
          />
        </div>
      </div>
    </div>
  );
}