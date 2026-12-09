import { useMemo, useState } from "react";
import structure from "./structure.json";
import ObjectSearch from "./ObjectSearch.jsx";
import { renderMilSymPreviewToSvg } from "../../lib/scid-delta-symbols-min.js";

/* Заголовки секцій (у structure.json їх немає, лише id) */
const SECTION_TITLES = {
  0: "Основне",
  1: "Статус та ідентифікація",
  2: "Джерело інформації",
  3: "Формування",
  4: "Додаткові параметри",
};

const PREVIEW_SIZE = 256;

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/* ---------- допоміжні функції ---------- */

const defaultCode = (f) =>
  f.modifiers.find((m) => /^0+$/.test(m.code))?.code ?? f.modifiers[0].code;

const initialValues = () => {
  const v = {};
  for (const s of structure.sections)
    for (const f of s.fields) v[f.key] = f.t === "S" ? defaultCode(f) : "";
  return v;
};

/** "2026-12-09T14:30" -> "091430ZDEC26" */
function formatDtg(local) {
  const m = local?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return "";
  const [, y, mo, d, h, mi] = m;
  return `${d}${h}${mi}Z${MONTHS[+mo - 1]}${y.slice(2)}`;
}

/**
 * Складає SIDC (20 цифр). Набір символів (поз. 5–6) і об'єкт (поз. 11–16)
 * беруться з обраного об'єкта дерева; без нього — нулі.
 */
function buildSidcParts(v, titles, obj) {
  const o = obj?.sidc;
  return [
    { label: "Версія", value: o ? o.slice(0, 2) : "10", fixed: true },
    { label: "Контекст", value: o ? o.slice(2, 3) : "0", fixed: true },
    { label: titles.HO, value: v.HO },
    { label: "Набір символів", value: o ? o.slice(4, 6) : "00", fixed: !o },
    { label: titles.ST, value: v.ST },
    { label: titles.HQ, value: v.HQ },
    { label: titles.ADR, value: v.ADR },
    { label: "Об'єкт", value: o ? o.slice(10, 16) : "000000", fixed: !o },
    { label: titles.S1, value: v.S1 },
    { label: titles.S2, value: v.S2 },
  ];
}

const allFields = structure.sections.flatMap((s) => s.fields);
const titles = Object.fromEntries(allFields.map((f) => [f.key, f.title]));

const inputCls =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 " +
  "placeholder:text-stone-400 focus:border-moss-600 focus:outline-none focus:ring-2 " +
  "focus:ring-moss-600/25 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400";

/* ---------- поле форми ---------- */

function Field({ field, value, onChange }) {
  const id = `f-${field.key}`;
  const disabled = field.t === "A" && field.enabled === false;
  const res = field.res ?? {};
  let control;

  if (field.t === "S") {
    control = (
      <select id={id} className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
        {field.modifiers.map((m) => (
          <option key={m.code} value={m.code}>
            {m.title} ({m.code})
          </option>
        ))}
      </select>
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

  const wide = field.type === "TEXT" || field.title.length > 28;
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-stone-700">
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

function Preview({ svg, parts, filled, onReset }) {
  const [copied, setCopied] = useState(false);
  const sidc = parts.map((p) => p.value).join("");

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
    <aside className="lg:sticky lg:top-6 lg:self-start">
      <div className="rounded-xl border border-stone-300 bg-white p-5">
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-dashed border-stone-300 bg-moss-50">
          {svg ? (
            <div
              className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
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
        <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 font-mono text-base">
          {parts.map((p, i) => (
            <span
              key={i}
              title={p.label}
              className={
                p.fixed
                  ? "rounded bg-stone-100 px-1.5 py-0.5 text-stone-400"
                  : "rounded bg-moss-100 px-1.5 py-0.5 font-semibold text-moss-900"
              }
            >
              {p.value}
            </span>
          ))}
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

export default function App() {
  const [values, setValues] = useState(initialValues);
  const [object, setObject] = useState(null);
  const set = (key) => (val) => setValues((v) => ({ ...v, [key]: val }));

  const parts = useMemo(() => buildSidcParts(values, titles, object), [values, object]);
  const sidc = parts.map((p) => p.value).join("");

  /* значення модифікаторів (не SIDC) для рендера */
  const modifiers = useMemo(() => {
    const out = {};
    for (const f of allFields) {
      if (f.t === "S" || values[f.key] === "") continue;
      out[f.key] = f.type === "DTG" ? formatDtg(values[f.key]) : values[f.key];
    }
    return out;
  }, [values]);

  const svg = useMemo(() => {
    const options = {
      width: PREVIEW_SIZE,
      height: PREVIEW_SIZE,
      padding: 0,
      sidc,
      coordinates: [[10, 10]],
    };
    const padding = 10;
    const iconContent = renderMilSymPreviewToSvg(options, padding);
    return iconContent;
  }, [sidc]);

  /* підписи для списку «заповнені поля» */
  const filled = useMemo(() => {
    const rows = Object.entries(modifiers).map(([key, val]) => {
      const f = allFields.find((x) => x.key === key);
      const item = f.items?.find((i) => i.id === val);
      return [f.title, item ? item.acronym || item.name : val];
    });
    return object ? [["Об’єкт", object.nameUa], ...rows] : rows;
  }, [modifiers, object]);

  return (
    <div className="min-h-screen bg-stone-100 font-sans text-stone-900">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Конструктор тактичного знака</h1>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <form
            onSubmit={(e) => e.preventDefault()}
            className="divide-y divide-stone-200 rounded-xl border border-stone-300 bg-white"
          >
            <fieldset className="p-5">
              <legend className="float-left mb-4 w-full text-base font-semibold text-moss-700">
                Об’єкт
              </legend>
              <div className="clear-both">
                <ObjectSearch value={object} onChange={setObject} />
              </div>
            </fieldset>
            {structure.sections.map((section) => (
              <fieldset key={section.id} className="p-5">
                <legend className="float-left mb-4 w-full text-base font-semibold text-moss-700">
                  {SECTION_TITLES[section.id] ?? `Секція ${section.id}`}
                </legend>
                <div className="clear-both grid gap-x-4 gap-y-4 sm:grid-cols-2">
                  {section.fields.map((field) => (
                    <Field
                      key={field.key}
                      field={field}
                      value={values[field.key]}
                      onChange={set(field.key)}
                    />
                  ))}
                </div>
              </fieldset>
            ))}
          </form>

          <Preview svg={svg} parts={parts} filled={filled} onReset={() => {
            setValues(initialValues());
            setObject(null);
          }} />
        </div>
      </div>
    </div>
  );
}
